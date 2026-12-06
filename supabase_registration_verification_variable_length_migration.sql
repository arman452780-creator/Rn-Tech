-- ============================================================================
-- RN-TECH Registration Verification Variable-Length Code Fix (Incremental)
-- ============================================================================
-- Focused, transactional, idempotent incremental migration for Supabase SQL Editor.
--
-- What this fixes:
-- - Removes the minimum 8-character restriction from
--   `public.rntech_save_registration_verification_settings(BOOLEAN, TEXT)`.
-- - Allows 1 to 64 character numeric, alphabetic, and alphanumeric codes.
-- - Preserves leading zeros (e.g. '007', '012345') cleanly as TEXT.
-- - Rejects empty or whitespace-only codes when setting a new code.
-- - Updates outdated minimum-length validation messages.
-- - Preserves existing verification settings, bcrypt hashing, rate limiting,
--   admin authorization, single-use tokens, Vault encrypted copy (if present),
--   and all student/course records.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.rntech_save_registration_verification_settings(
    p_enabled BOOLEAN,
    p_new_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth, pg_temp
AS $$
DECLARE
    v_uid UUID;
    v_clean_code TEXT;
    v_existing_enabled BOOLEAN := false;
    v_existing_hash TEXT := NULL;
    v_existing_version INTEGER := 0;
    v_has_vault_col BOOLEAN := false;
    v_existing_vault_id UUID := NULL;
    v_vault_ok BOOLEAN := false;
    v_vault_updated_exists BOOLEAN := false;
    v_next_hash TEXT;
    v_next_version INTEGER;
    v_next_vault_id UUID := NULL;
    v_updated RECORD;
BEGIN
    v_uid := auth.uid();
    IF auth.role() <> 'authenticated' OR NOT public.rntech_is_verified_admin(v_uid) THEN
        RAISE EXCEPTION 'Unauthorized: Verified administrator privileges are required to update registration verification settings.'
            USING ERRCODE = '42501';
    END IF;

    -- Serialize concurrent admin updates and coordinate with token issuance/consumption
    PERFORM pg_advisory_xact_lock(hashtextextended('rntech_reg_verif_settings_lock', 0));

    SELECT enabled, code_hash, code_version
    INTO v_existing_enabled, v_existing_hash, v_existing_version
    FROM public.registration_verification_settings
    WHERE id = 1
    FOR UPDATE;

    -- Preserve Vault encrypted-code storage if already implemented on this database
    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'registration_verification_settings'
          AND column_name = 'vault_secret_id'
    )
    INTO v_has_vault_col;

    IF v_has_vault_col THEN
        EXECUTE 'SELECT vault_secret_id FROM public.registration_verification_settings WHERE id = 1'
            INTO v_existing_vault_id;

        v_vault_ok := (
            to_regclass('vault.secrets') IS NOT NULL
            AND to_regclass('vault.decrypted_secrets') IS NOT NULL
            AND to_regprocedure('vault.create_secret(text,text,text)') IS NOT NULL
        );
    END IF;

    -- Trim outer whitespace only; keep leading zeros and exact casing intact
    v_clean_code := NULLIF(btrim(COALESCE(p_new_code, '')), '');

    -- Reject explicit empty/whitespace-only string when setting a new code (non-NULL empty input)
    IF p_new_code IS NOT NULL AND v_clean_code IS NULL THEN
        RAISE EXCEPTION 'Verification code cannot be empty.'
            USING ERRCODE = '22023';
    END IF;

    IF v_clean_code IS NOT NULL THEN
        IF length(v_clean_code) < 1 OR length(v_clean_code) > 64 OR v_clean_code !~ '^[A-Za-z0-9]+$' THEN
            RAISE EXCEPTION 'Verification code must be 1 to 64 alphanumeric characters (letters and numbers only).'
                USING ERRCODE = '22023';
        END IF;

        v_next_hash := extensions.crypt(v_clean_code, extensions.gen_salt('bf', 10));
        v_next_version := COALESCE(v_existing_version, 0) + 1;
        v_next_vault_id := NULL;

        IF v_has_vault_col AND v_vault_ok THEN
            IF v_existing_vault_id IS NOT NULL THEN
                BEGIN
                    EXECUTE 'SELECT vault.update_secret($1, $2)' USING v_existing_vault_id, v_clean_code;
                    EXECUTE 'SELECT EXISTS (SELECT 1 FROM vault.secrets WHERE id = $1)'
                        INTO v_vault_updated_exists
                        USING v_existing_vault_id;
                    IF v_vault_updated_exists THEN
                        v_next_vault_id := v_existing_vault_id;
                    END IF;
                EXCEPTION WHEN OTHERS THEN
                    v_next_vault_id := NULL;
                END;
            END IF;

            IF v_next_vault_id IS NULL THEN
                BEGIN
                    EXECUTE 'SELECT vault.create_secret($1, $2, $3)'
                        INTO v_next_vault_id
                        USING
                            v_clean_code,
                            'rntech_reg_verif_code_v' || v_next_version::TEXT || '_' || encode(extensions.gen_random_bytes(4), 'hex'),
                            'RN-TECH registration verification code (admin view/copy only)';
                EXCEPTION WHEN OTHERS THEN
                    v_next_vault_id := NULL;
                END;
            END IF;
        END IF;

        -- Immediately invalidate any unused authorization tokens issued under older codes
        DELETE FROM public.registration_verification_tokens
        WHERE consumed_at IS NULL;
    ELSE
        v_next_hash := v_existing_hash;
        v_next_version := COALESCE(v_existing_version, 0);
        v_next_vault_id := v_existing_vault_id;

        IF COALESCE(p_enabled, false) = true AND (v_next_hash IS NULL OR v_next_hash = '') THEN
            RAISE EXCEPTION 'Please set a registration verification code before enabling verification.'
                USING ERRCODE = '22023';
        END IF;

        IF COALESCE(p_enabled, false) = false AND COALESCE(v_existing_enabled, false) = true THEN
            -- Clean up unused tokens when verification is toggled off
            DELETE FROM public.registration_verification_tokens
            WHERE consumed_at IS NULL;
        END IF;
    END IF;

    INSERT INTO public.registration_verification_settings (id, enabled, code_hash, code_version, updated_at, updated_by)
    VALUES (1, COALESCE(p_enabled, false), v_next_hash, v_next_version, NOW(), v_uid)
    ON CONFLICT (id) DO UPDATE
    SET enabled = EXCLUDED.enabled,
        code_hash = EXCLUDED.code_hash,
        code_version = EXCLUDED.code_version,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by
    RETURNING enabled, (code_hash IS NOT NULL AND code_hash <> '') AS code_configured, code_version, updated_at
    INTO v_updated;

    IF v_has_vault_col THEN
        EXECUTE 'UPDATE public.registration_verification_settings SET vault_secret_id = $1 WHERE id = 1'
            USING v_next_vault_id;
    END IF;

    RETURN jsonb_build_object(
        'saved', true,
        'enabled', v_updated.enabled,
        'code_configured', v_updated.code_configured,
        'code_retrievable', (v_updated.code_configured AND v_has_vault_col AND v_vault_ok AND v_next_vault_id IS NOT NULL),
        'vault_available', v_vault_ok,
        'code_version', v_updated.code_version,
        'updated_at', v_updated.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_save_registration_verification_settings(BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rntech_save_registration_verification_settings(BOOLEAN, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
