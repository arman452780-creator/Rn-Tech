-- ============================================================================
-- RN-TECH Registration Verification Enhancements (Incremental Migration)
-- ============================================================================
-- Safe, transactional, idempotent incremental upgrade on top of the existing
-- `supabase_registration_verification_migration.sql` deployment.
--
-- Preserves all existing verification settings, bcrypt hashes, rate limiting,
-- admin authorization, single-use course-bound tokens, and student/course rows.
--
-- What this migration adds/updates:
-- 1. Attempts to enable `supabase_vault` for server-side encrypted copy storage
--    (gracefully degrades without storing plaintext if Vault is unavailable).
-- 2. Adds `vault_secret_id` reference column to `public.registration_verification_settings`
--    while keeping `code_hash` (bcrypt) intact for registration verification.
-- 3. Removes the fixed 8-character minimum in `rntech_save_registration_verification_settings`
--    (accepts 1 to 64 alphanumeric characters; rejects empty/whitespace-only)
--    and keeps `code_hash` + `vault_secret_id` synchronized cleanly.
-- 4. Exposes `code_retrievable` and `vault_available` metadata booleans in
--    `rntech_get_registration_verification_status()` (never exposing codes/hashes).
-- 5. Adds `rntech_get_admin_current_registration_code()` restricted strictly to
--    verified `app_metadata` admins with a fresh (< 5 min) password sign-in.
-- ============================================================================

BEGIN;

-- 1. Enable Supabase Vault cleanly if supported by this database instance
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE;
EXCEPTION
    WHEN OTHERS THEN
        -- Do not abort migration or fall back to plaintext if Vault cannot be enabled
        NULL;
END $$;

-- 2. Add Vault secret reference column (NEVER stores plaintext code)
ALTER TABLE public.registration_verification_settings
    ADD COLUMN IF NOT EXISTS vault_secret_id UUID DEFAULT NULL;


-- 3. Internal Helper: Detect whether Supabase Vault server-side encryption is usable
--    Checks pg_proc by function name rather than strict arg-list so both 3-arg and 4-arg
--    (`key_id uuid DEFAULT NULL`) versions of `vault.create_secret` are detected accurately.
CREATE OR REPLACE FUNCTION public.rntech_vault_is_available()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, vault, pg_temp
AS $$
BEGIN
    RETURN (
        to_regclass('vault.secrets') IS NOT NULL
        AND to_regclass('vault.decrypted_secrets') IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM pg_proc p
            JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'vault'
              AND p.proname = 'create_secret'
        )
    );
EXCEPTION
    WHEN OTHERS THEN
        RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_vault_is_available() FROM PUBLIC, anon, authenticated;


-- 4. Updated Status RPC: Adds non-sensitive `code_retrievable` & `vault_available` flags
CREATE OR REPLACE FUNCTION public.rntech_get_registration_verification_status()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, vault, pg_temp
AS $$
DECLARE
    v_settings RECORD;
    v_vault_ok BOOLEAN := false;
    v_code_configured BOOLEAN := false;
BEGIN
    v_vault_ok := public.rntech_vault_is_available();

    SELECT
        enabled,
        (code_hash IS NOT NULL AND code_hash <> '') AS code_configured,
        vault_secret_id,
        code_version,
        updated_at
    INTO v_settings
    FROM public.registration_verification_settings
    WHERE id = 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'enabled', false,
            'code_configured', false,
            'code_retrievable', false,
            'vault_available', v_vault_ok,
            'code_version', 0,
            'updated_at', NULL
        );
    END IF;

    v_code_configured := COALESCE(v_settings.code_configured, false);

    RETURN jsonb_build_object(
        'enabled', v_settings.enabled,
        'code_configured', v_code_configured,
        'code_retrievable', (v_code_configured AND v_vault_ok AND v_settings.vault_secret_id IS NOT NULL),
        'vault_available', v_vault_ok,
        'code_version', v_settings.code_version,
        'updated_at', v_settings.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_get_registration_verification_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rntech_get_registration_verification_status() TO anon, authenticated;


-- 5. Updated Save Settings RPC: Variable-length codes (1-64 alphanumeric) + bcrypt + Vault copy
CREATE OR REPLACE FUNCTION public.rntech_save_registration_verification_settings(
    p_enabled BOOLEAN,
    p_new_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, vault, auth, pg_temp
AS $$
DECLARE
    v_uid UUID;
    v_clean_code TEXT;
    v_existing RECORD;
    v_next_hash TEXT;
    v_next_version INTEGER;
    v_next_vault_id UUID;
    v_vault_ok BOOLEAN := false;
    v_vault_store_failed BOOLEAN := false;
    v_updated RECORD;
BEGIN
    v_uid := auth.uid();
    IF auth.role() <> 'authenticated' OR NOT public.rntech_is_verified_admin(v_uid) THEN
        RAISE EXCEPTION 'Unauthorized: Verified administrator privileges are required to update registration verification settings.'
            USING ERRCODE = '42501';
    END IF;

    -- Serialize concurrent admin updates and coordinate with token issuance/consumption
    PERFORM pg_advisory_xact_lock(hashtextextended('rntech_reg_verif_settings_lock', 0));

    SELECT enabled, code_hash, code_version, vault_secret_id
    INTO v_existing
    FROM public.registration_verification_settings
    WHERE id = 1
    FOR UPDATE;

    v_vault_ok := public.rntech_vault_is_available();
    v_clean_code := NULLIF(btrim(COALESCE(p_new_code, '')), '');

    IF p_new_code IS NOT NULL AND v_clean_code IS NULL THEN
        RAISE EXCEPTION 'Verification code cannot be empty.'
            USING ERRCODE = '22023';
    END IF;

    IF v_clean_code IS NOT NULL THEN
        IF length(v_clean_code) < 1 OR length(v_clean_code) > 64 OR v_clean_code !~ '^[A-Za-z0-9]+$' THEN
            RAISE EXCEPTION 'Verification code must be 1 to 64 alphanumeric characters (letters and numbers only).'
                USING ERRCODE = '22023';
        END IF;

        -- Preserve salted bcrypt hash as the sole credential used by public verification
        v_next_hash := extensions.crypt(v_clean_code, extensions.gen_salt('bf', 10));
        v_next_version := COALESCE(v_existing.code_version, 0) + 1;
        v_next_vault_id := NULL;

        -- Store a separate server-encrypted copy via Supabase Vault when available
        IF v_vault_ok THEN
            BEGIN
                v_next_vault_id := vault.create_secret(
                    v_clean_code,
                    'rntech_reg_verif_code_v' || v_next_version::TEXT || '_' || encode(extensions.gen_random_bytes(4), 'hex'),
                    'RN-TECH registration verification code (admin view/copy only)'
                );

                IF v_next_vault_id IS NULL THEN
                    v_vault_store_failed := true;
                ELSIF v_existing.vault_secret_id IS NOT NULL THEN
                    BEGIN
                        DELETE FROM vault.secrets WHERE id = v_existing.vault_secret_id;
                    EXCEPTION WHEN OTHERS THEN
                        NULL;
                    END;
                END IF;
            EXCEPTION WHEN OTHERS THEN
                v_next_vault_id := NULL;
                v_vault_store_failed := true;
            END;
        ELSE
            v_vault_store_failed := true;
        END IF;

        -- Immediately invalidate any unused authorization tokens issued under older codes
        DELETE FROM public.registration_verification_tokens
        WHERE consumed_at IS NULL;
    ELSE
        v_next_hash := v_existing.code_hash;
        v_next_version := COALESCE(v_existing.code_version, 0);
        v_next_vault_id := v_existing.vault_secret_id;

        IF COALESCE(p_enabled, false) = true AND (v_next_hash IS NULL OR v_next_hash = '') THEN
            RAISE EXCEPTION 'Please set a registration verification code before enabling verification.'
                USING ERRCODE = '22023';
        END IF;

        IF COALESCE(p_enabled, false) = false AND COALESCE(v_existing.enabled, false) = true THEN
            -- Clean up unused tokens when verification is toggled off
            DELETE FROM public.registration_verification_tokens
            WHERE consumed_at IS NULL;
        END IF;
    END IF;

    INSERT INTO public.registration_verification_settings (
        id, enabled, code_hash, code_version, vault_secret_id, updated_at, updated_by
    )
    VALUES (
        1, COALESCE(p_enabled, false), v_next_hash, v_next_version, v_next_vault_id, NOW(), v_uid
    )
    ON CONFLICT (id) DO UPDATE
    SET enabled = EXCLUDED.enabled,
        code_hash = EXCLUDED.code_hash,
        code_version = EXCLUDED.code_version,
        vault_secret_id = EXCLUDED.vault_secret_id,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by
    RETURNING
        enabled,
        (code_hash IS NOT NULL AND code_hash <> '') AS code_configured,
        vault_secret_id,
        code_version,
        updated_at
    INTO v_updated;

    RETURN jsonb_build_object(
        'saved', true,
        'enabled', v_updated.enabled,
        'code_configured', v_updated.code_configured,
        'code_retrievable', (v_updated.code_configured AND v_vault_ok AND NOT v_vault_store_failed AND v_updated.vault_secret_id IS NOT NULL),
        'vault_available', v_vault_ok,
        'vault_stored', (NOT v_vault_store_failed),
        'vault_error', CASE
            WHEN v_vault_store_failed THEN 'Verification code saved for registration checks, but Vault encryption failed so the code cannot be retrieved or copied.'
            ELSE NULL
        END,
        'code_version', v_updated.code_version,
        'updated_at', v_updated.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_save_registration_verification_settings(BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rntech_save_registration_verification_settings(BOOLEAN, TEXT) TO authenticated;


-- 6. New RPC: Secure Admin-Only Current Verification Code Retrieval
--    Requires:
--    1. Verified `app_metadata` administrator (`rntech_is_verified_admin`)
--    2. Active, unrevoked, unexpired current session (`auth.sessions` + JWT `exp`)
--    3. Recent password re-authentication in THIS session's JWT `amr` claims (<= 5 min)
--    4. Active Supabase Vault encrypted copy verified against stored bcrypt `code_hash`
CREATE OR REPLACE FUNCTION public.rntech_get_admin_current_registration_code()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, vault, auth, pg_temp
AS $$
DECLARE
    v_uid UUID;
    v_claims JSONB := '{}'::jsonb;
    v_exp_epoch DOUBLE PRECISION := 0;
    v_session_id UUID := NULL;
    v_session_active BOOLEAN := false;
    v_amr_item JSONB;
    v_amr_password_ts DOUBLE PRECISION := 0;
    v_settings RECORD;
    v_plain_code TEXT;
BEGIN
    v_uid := auth.uid();
    IF auth.role() <> 'authenticated' OR NOT public.rntech_is_verified_admin(v_uid) THEN
        RAISE EXCEPTION 'Unauthorized: Verified administrator privileges are required.'
            USING ERRCODE = '42501';
    END IF;

    BEGIN
        v_claims := COALESCE(auth.jwt(), '{}'::jsonb);
    EXCEPTION WHEN OTHERS THEN
        v_claims := '{}'::jsonb;
    END;

    -- Reject expired JWTs immediately
    BEGIN
        v_exp_epoch := COALESCE(NULLIF(v_claims ->> 'exp', '')::DOUBLE PRECISION, 0);
    EXCEPTION WHEN OTHERS THEN
        v_exp_epoch := 0;
    END;

    IF v_exp_epoch <= EXTRACT(EPOCH FROM NOW()) THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'SESSION_EXPIRED',
            'reauth_required', true,
            'error', 'Your admin session has expired. Please sign in again.'
        );
    END IF;

    -- Require an active, unrevoked, unexpired session row in auth.sessions for this JWT
    BEGIN
        v_session_id := NULLIF(btrim(COALESCE(v_claims ->> 'session_id', '')), '')::UUID;
    EXCEPTION WHEN OTHERS THEN
        v_session_id := NULL;
    END;

    IF v_session_id IS NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'SESSION_EXPIRED',
            'reauth_required', true,
            'error', 'Current session could not be verified. Please re-authenticate.'
        );
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM auth.sessions s
        JOIN auth.users au ON au.id = s.user_id
        WHERE s.id = v_session_id
          AND s.user_id = v_uid
          AND (s.not_after IS NULL OR s.not_after > NOW())
          AND au.deleted_at IS NULL
          AND (au.banned_until IS NULL OR au.banned_until <= NOW())
    )
    INTO v_session_active;

    IF v_session_active IS NOT TRUE THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'SESSION_EXPIRED',
            'reauth_required', true,
            'error', 'Your session has expired or been revoked. Please sign in again.'
        );
    END IF;

    -- Require recent password authentication specifically in the current session's JWT `amr` claim
    IF jsonb_typeof(v_claims -> 'amr') = 'array' THEN
        FOR v_amr_item IN SELECT * FROM jsonb_array_elements(v_claims -> 'amr')
        LOOP
            IF lower(COALESCE(v_amr_item ->> 'method', '')) = 'password' THEN
                BEGIN
                    v_amr_password_ts := GREATEST(
                        v_amr_password_ts,
                        COALESCE(NULLIF(v_amr_item ->> 'timestamp', '')::DOUBLE PRECISION, 0)
                    );
                EXCEPTION WHEN OTHERS THEN
                    NULL;
                END;
            END IF;
        END LOOP;
    END IF;

    IF v_amr_password_ts <= 0 OR v_amr_password_ts < (EXTRACT(EPOCH FROM NOW()) - 300) THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'REAUTH_REQUIRED',
            'reauth_required', true,
            'error', 'Please re-enter your admin password to view or copy the current verification code.'
        );
    END IF;

    SELECT code_hash, vault_secret_id, code_version, updated_at
    INTO v_settings
    FROM public.registration_verification_settings
    WHERE id = 1;

    IF NOT FOUND OR v_settings.code_hash IS NULL OR v_settings.code_hash = '' THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'NO_CODE_SET',
            'error', 'No verification code has been configured yet.'
        );
    END IF;

    IF v_settings.vault_secret_id IS NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'HASH_ONLY_LEGACY',
            'message', 'Code configured — update code to enable secure viewing'
        );
    END IF;

    IF NOT public.rntech_vault_is_available() THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'VAULT_UNAVAILABLE',
            'error', 'Secure server-side encryption (Supabase Vault) is unavailable on this database.'
        );
    END IF;

    SELECT ds.decrypted_secret
    INTO v_plain_code
    FROM vault.decrypted_secrets ds
    WHERE ds.id = v_settings.vault_secret_id
    LIMIT 1;

    -- Integrity verification: only return decrypted secret if it still matches active bcrypt hash
    IF v_plain_code IS NULL OR extensions.crypt(v_plain_code, v_settings.code_hash) <> v_settings.code_hash THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'HASH_ONLY_LEGACY',
            'message', 'Code configured — update code to enable secure viewing'
        );
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'verification_code', v_plain_code,
        'code_version', v_settings.code_version,
        'updated_at', v_settings.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_get_admin_current_registration_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rntech_get_admin_current_registration_code() TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
