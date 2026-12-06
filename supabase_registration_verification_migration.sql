-- ============================================================================
-- RN-TECH Independent Registration Verification Code Management System
-- ============================================================================
-- Final, transactional, idempotent, non-destructive PostgreSQL migration for
-- Supabase SQL Editor.
--
-- Verified Target Schema Compatibility:
-- - `pgcrypto` installed under `extensions` schema
-- - Admin role stored in server-controlled `auth.users.raw_app_meta_data`
-- - `public.courses` has all expected columns (`id` UUID, `course_name`, `active`, ...)
-- - `public.students.id` is UUID; `student_id`, `registration_no`, `course` are TEXT
-- - `public.students.course_id` is added safely by this migration
-- - Verification remains disabled (`enabled = false`) by default for deployment
--
-- Preserves all existing student records, courses, admin auth, and site features.
-- ============================================================================

BEGIN;

-- Ensure pgcrypto exists in the expected `extensions` schema
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Private Global Registration Verification Settings (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.registration_verification_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled BOOLEAN NOT NULL DEFAULT false,
    code_hash TEXT DEFAULT NULL,
    code_version INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by UUID DEFAULT NULL
);

-- Keep verification disabled by default on initial deployment
INSERT INTO public.registration_verification_settings (id, enabled, code_hash, code_version)
VALUES (1, false, NULL, 0)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.registration_verification_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_verification_settings FROM anon, authenticated, PUBLIC;

-- 2. Private Single-Use Course-Bound Registration Authorization Tokens
CREATE TABLE IF NOT EXISTS public.registration_verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash TEXT NOT NULL UNIQUE,
    code_version INTEGER NOT NULL,
    course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    course_name TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ DEFAULT NULL,
    consumed_student_id UUID DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reg_verif_tokens_expires
    ON public.registration_verification_tokens (expires_at);

CREATE INDEX IF NOT EXISTS idx_reg_verif_tokens_course_id
    ON public.registration_verification_tokens (course_id);

CREATE INDEX IF NOT EXISTS idx_reg_verif_tokens_unconsumed_hash
    ON public.registration_verification_tokens (token_hash)
    WHERE consumed_at IS NULL;

ALTER TABLE public.registration_verification_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_verification_tokens FROM anon, authenticated, PUBLIC;

-- 3. Private Brute-Force Rate Limiting Table (SHA-256 hashed client keys only)
CREATE TABLE IF NOT EXISTS public.registration_verification_attempts (
    client_key TEXT PRIMARY KEY,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    locked_until TIMESTAMPTZ DEFAULT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reg_verif_attempts_locked_until
    ON public.registration_verification_attempts (locked_until)
    WHERE locked_until IS NOT NULL;

ALTER TABLE public.registration_verification_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_verification_attempts FROM anon, authenticated, PUBLIC;

-- 4. Non-destructive Schema Extensions on `public.students`
--    Creates `students.course_id` (FK -> public.courses.id ON DELETE SET NULL)
--    and transient `registration_verification_token`, preserving all existing rows.
ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_students_course_id
    ON public.students (course_id);

ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS registration_verification_token TEXT DEFAULT NULL;


-- 5. Fail-Closed Trusted Admin Authorization Helper
--    Validates active admin users solely via server-controlled
--    `auth.users.raw_app_meta_data->>'role' = 'admin'` or `is_super_admin = true`.
--    Never relies on client-modifiable metadata (`user_metadata`) and always fails closed.
CREATE OR REPLACE FUNCTION public.rntech_is_verified_admin(
    p_uid UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_is_admin BOOLEAN := false;
BEGIN
    IF p_uid IS NULL THEN
        RETURN false;
    END IF;

    SELECT (
        au.deleted_at IS NULL
        AND (au.banned_until IS NULL OR au.banned_until <= NOW())
        AND (
            lower(btrim(COALESCE(au.raw_app_meta_data->>'role', ''))) = 'admin'
            OR COALESCE(au.is_super_admin, false) = true
        )
    )
    INTO v_is_admin
    FROM auth.users au
    WHERE au.id = p_uid
    LIMIT 1;

    RETURN COALESCE(v_is_admin, false);
EXCEPTION
    WHEN OTHERS THEN
        RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_is_verified_admin(UUID) FROM PUBLIC, anon, authenticated;


-- 6. Hardened Client Rate-Limit Key Helper
--    Parses and validates IP literals from server-injected proxy headers / socket IP
--    so attackers cannot fragment rate-limit buckets via spoofed headers or fingerprints.
CREATE OR REPLACE FUNCTION public.rntech_resolve_rate_limit_key(
    p_client_fingerprint TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_req_headers JSONB := '{}'::jsonb;
    v_candidate TEXT;
    v_xff_last TEXT;
    v_parsed_ip INET := NULL;
    v_source TEXT;
BEGIN
    BEGIN
        v_req_headers := COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb;
    EXCEPTION WHEN OTHERS THEN
        v_req_headers := '{}'::jsonb;
    END;

    -- Prefer ingress-overwritten x-real-ip, then cf-connecting-ip, then rightmost XFF hop, then peer addr.
    v_xff_last := NULL;
    IF COALESCE(v_req_headers->>'x-forwarded-for', '') <> '' THEN
        v_xff_last := NULLIF(btrim(
            (regexp_split_to_array(v_req_headers->>'x-forwarded-for', '\s*,\s*'))[
                array_length(regexp_split_to_array(v_req_headers->>'x-forwarded-for', '\s*,\s*'), 1)
            ]
        ), '');
    END IF;

    FOREACH v_candidate IN ARRAY ARRAY[
        NULLIF(btrim(COALESCE(v_req_headers->>'x-real-ip', '')), ''),
        NULLIF(btrim(COALESCE(v_req_headers->>'cf-connecting-ip', '')), ''),
        v_xff_last,
        NULLIF(inet_client_addr()::TEXT, '')
    ]
    LOOP
        IF v_candidate IS NOT NULL THEN
            BEGIN
                -- Strips optional CIDR suffix and strictly validates IPv4/IPv6 syntax
                v_parsed_ip := host(v_candidate::INET)::INET;
                EXIT;
            EXCEPTION WHEN OTHERS THEN
                v_parsed_ip := NULL;
            END;
        END IF;
    END LOOP;

    IF v_parsed_ip IS NOT NULL THEN
        -- Bucket strictly by validated network IP (ignores spoofed client fingerprints / User-Agent)
        v_source := 'reg-code-ip:' || host(v_parsed_ip);
    ELSE
        -- When no validated IP exists (e.g., stripped proxy metadata), lock into a single shared
        -- fallback bucket so callers cannot rotate random fingerprints to escape throttling.
        v_source := 'reg-code-ip-unverified';
    END IF;

    RETURN encode(extensions.digest(convert_to(v_source, 'UTF8'), 'sha256'), 'hex');
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_resolve_rate_limit_key(TEXT) FROM PUBLIC, anon, authenticated;


-- 7. RPC: Get public-safe verification status (NEVER exposes plaintext code or bcrypt hash)
CREATE OR REPLACE FUNCTION public.rntech_get_registration_verification_status()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_settings RECORD;
BEGIN
    SELECT enabled, (code_hash IS NOT NULL AND code_hash <> '') AS code_configured, code_version, updated_at
    INTO v_settings
    FROM public.registration_verification_settings
    WHERE id = 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'enabled', false,
            'code_configured', false,
            'code_version', 0,
            'updated_at', NULL
        );
    END IF;

    RETURN jsonb_build_object(
        'enabled', v_settings.enabled,
        'code_configured', v_settings.code_configured,
        'code_version', v_settings.code_version,
        'updated_at', v_settings.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_get_registration_verification_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rntech_get_registration_verification_status() TO anon, authenticated;


-- 8. RPC: Admin-only Save Verification Settings (Concurrency-Safe, Fail-Closed app_metadata Auth)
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
    v_existing RECORD;
    v_next_hash TEXT;
    v_next_version INTEGER;
    v_updated RECORD;
BEGIN
    v_uid := auth.uid();
    IF auth.role() <> 'authenticated' OR NOT public.rntech_is_verified_admin(v_uid) THEN
        RAISE EXCEPTION 'Unauthorized: Verified administrator privileges are required to update registration verification settings.'
            USING ERRCODE = '42501';
    END IF;

    -- Serialize concurrent admin setting updates and coordinate with token issuance/consumption
    PERFORM pg_advisory_xact_lock(hashtextextended('rntech_reg_verif_settings_lock', 0));

    SELECT enabled, code_hash, code_version
    INTO v_existing
    FROM public.registration_verification_settings
    WHERE id = 1
    FOR UPDATE;

    v_clean_code := NULLIF(btrim(COALESCE(p_new_code, '')), '');

    IF v_clean_code IS NOT NULL THEN
        IF length(v_clean_code) < 8 OR length(v_clean_code) > 64 OR v_clean_code !~ '^[A-Za-z0-9]+$' THEN
            RAISE EXCEPTION 'Verification code must be 8 to 64 alphanumeric characters (letters and numbers only).'
                USING ERRCODE = '22023';
        END IF;

        v_next_hash := extensions.crypt(v_clean_code, extensions.gen_salt('bf', 10));
        v_next_version := COALESCE(v_existing.code_version, 0) + 1;

        -- Immediately invalidate any unused authorization tokens issued under older codes
        DELETE FROM public.registration_verification_tokens
        WHERE consumed_at IS NULL;
    ELSE
        v_next_hash := v_existing.code_hash;
        v_next_version := COALESCE(v_existing.code_version, 0);

        IF COALESCE(p_enabled, false) = true AND (v_next_hash IS NULL OR v_next_hash = '') THEN
            RAISE EXCEPTION 'Please set a registration verification code (minimum 8 characters) before enabling verification.'
                USING ERRCODE = '22023';
        END IF;

        IF COALESCE(p_enabled, false) = false AND COALESCE(v_existing.enabled, false) = true THEN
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

    RETURN jsonb_build_object(
        'saved', true,
        'enabled', v_updated.enabled,
        'code_configured', v_updated.code_configured,
        'code_version', v_updated.code_version,
        'updated_at', v_updated.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_save_registration_verification_settings(BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rntech_save_registration_verification_settings(BOOLEAN, TEXT) TO authenticated;


-- 9. RPC: Public Verification Code Check + Concurrency-Safe Rate Limiting + Course-Bound Token
CREATE OR REPLACE FUNCTION public.rntech_verify_registration_code(
    p_code TEXT,
    p_course_id UUID DEFAULT NULL,
    p_course_name TEXT DEFAULT NULL,
    p_client_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_now TIMESTAMPTZ := NOW();
    v_settings RECORD;
    v_settings_latest RECORD;
    v_clean_code TEXT;
    v_course RECORD;
    v_norm_target TEXT;
    v_norm_course_name TEXT;
    v_norm_course_code TEXT;
    v_client_key TEXT;
    v_attempt RECORD;
    v_retry_seconds INTEGER;
    v_window_expired BOOLEAN;
    v_next_attempts INTEGER;
    v_locked_until TIMESTAMPTZ;
    v_raw_token TEXT;
    v_token_hash TEXT;
    v_expires_at TIMESTAMPTZ;
BEGIN
    SELECT enabled, code_hash, code_version
    INTO v_settings
    FROM public.registration_verification_settings
    WHERE id = 1
    FOR SHARE;

    -- Resolve target active course strictly without cross-course fallback
    v_norm_target := regexp_replace(lower(btrim(COALESCE(p_course_name, ''))), '\s+', ' ', 'g');

    IF p_course_id IS NOT NULL THEN
        SELECT id, course_name, course_code, active
        INTO v_course
        FROM public.courses
        WHERE id = p_course_id
        LIMIT 1;

        IF v_course.id IS NULL OR v_course.active IS NOT TRUE THEN
            RETURN jsonb_build_object(
                'verified', false,
                'code', 'COURSE_UNAVAILABLE',
                'error', 'Selected course is currently inactive or unavailable for registration.'
            );
        END IF;

        IF v_norm_target <> '' THEN
            v_norm_course_name := regexp_replace(lower(btrim(COALESCE(v_course.course_name, ''))), '\s+', ' ', 'g');
            v_norm_course_code := regexp_replace(lower(btrim(COALESCE(v_course.course_code, ''))), '\s+', ' ', 'g');

            IF v_norm_target <> v_norm_course_name
               AND (v_norm_course_code = '' OR v_norm_target <> v_norm_course_code) THEN
                RETURN jsonb_build_object(
                    'verified', false,
                    'code', 'COURSE_MISMATCH',
                    'error', 'Selected course details do not match. Please refresh the Courses page and try again.'
                );
            END IF;
        END IF;
    ELSIF v_norm_target <> '' THEN
        SELECT id, course_name, course_code, active
        INTO v_course
        FROM public.courses
        WHERE active = true
          AND regexp_replace(lower(btrim(course_name)), '\s+', ' ', 'g') = v_norm_target
        ORDER BY created_at ASC
        LIMIT 1;

        IF v_course.id IS NULL THEN
            -- Fallback only when course_code uniquely identifies a single active course
            SELECT id, course_name, course_code, active
            INTO v_course
            FROM public.courses
            WHERE active = true
              AND course_code IS NOT NULL
              AND regexp_replace(lower(btrim(course_code)), '\s+', ' ', 'g') = v_norm_target
              AND (
                  SELECT COUNT(*)
                  FROM public.courses c2
                  WHERE c2.active = true
                    AND c2.course_code IS NOT NULL
                    AND regexp_replace(lower(btrim(c2.course_code)), '\s+', ' ', 'g') = v_norm_target
              ) = 1
            LIMIT 1;
        END IF;

        IF v_course.id IS NULL THEN
            RETURN jsonb_build_object(
                'verified', false,
                'code', 'COURSE_UNAVAILABLE',
                'error', 'Selected course is currently inactive or unavailable for registration.'
            );
        END IF;
    ELSE
        RETURN jsonb_build_object(
            'verified', false,
            'code', 'COURSE_UNAVAILABLE',
            'error', 'Please select a valid active course before verifying.'
        );
    END IF;

    -- If verification is disabled, allow immediately without requiring a token
    IF v_settings IS NULL OR v_settings.enabled IS NOT TRUE THEN
        RETURN jsonb_build_object(
            'verified', true,
            'verification_required', false,
            'course_id', v_course.id,
            'course_name', v_course.course_name
        );
    END IF;

    IF v_settings.code_hash IS NULL OR v_settings.code_hash = '' THEN
        RETURN jsonb_build_object(
            'verified', false,
            'code', 'VERIFICATION_UNCONFIGURED',
            'error', 'Registration verification is temporarily unavailable. Please contact the administrator.'
        );
    END IF;

    v_client_key := public.rntech_resolve_rate_limit_key(p_client_fingerprint);

    -- Serialize concurrent verification attempts per validated client bucket
    PERFORM pg_advisory_xact_lock(hashtextextended(v_client_key, 0));

    SELECT client_key, failed_attempts, window_started_at, locked_until
    INTO v_attempt
    FROM public.registration_verification_attempts
    WHERE client_key = v_client_key
    FOR UPDATE;

    IF v_attempt.locked_until IS NOT NULL AND v_attempt.locked_until > v_now THEN
        v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_attempt.locked_until - v_now)))::INTEGER);
        RETURN jsonb_build_object(
            'verified', false,
            'code', 'RATE_LIMITED',
            'retry_after_seconds', v_retry_seconds,
            'error', format('Too many incorrect attempts. Please try again in %s minute(s).', GREATEST(1, CEIL(v_retry_seconds / 60.0)::INTEGER))
        );
    END IF;

    v_clean_code := NULLIF(btrim(COALESCE(p_code, '')), '');
    IF v_clean_code IS NULL THEN
        RETURN jsonb_build_object(
            'verified', false,
            'code', 'MISSING_CODE',
            'error', 'Please enter the verification code.'
        );
    END IF;

    -- Reject oversized or non-alphanumeric inputs early as invalid attempts (avoids bcrypt DoS)
    IF length(v_clean_code) > 64
       OR v_clean_code !~ '^[A-Za-z0-9]+$'
       OR extensions.crypt(v_clean_code, v_settings.code_hash) <> v_settings.code_hash THEN
        v_window_expired := v_attempt.client_key IS NULL
            OR (v_now - v_attempt.window_started_at) > INTERVAL '15 minutes'
            OR (v_attempt.locked_until IS NOT NULL AND v_attempt.locked_until <= v_now);

        v_next_attempts := CASE WHEN v_window_expired THEN 1 ELSE COALESCE(v_attempt.failed_attempts, 0) + 1 END;
        v_locked_until := CASE WHEN v_next_attempts >= 5 THEN v_now + INTERVAL '5 minutes' ELSE NULL END;

        INSERT INTO public.registration_verification_attempts (client_key, failed_attempts, window_started_at, locked_until, updated_at)
        VALUES (
            v_client_key,
            v_next_attempts,
            CASE WHEN v_window_expired THEN v_now ELSE v_attempt.window_started_at END,
            v_locked_until,
            v_now
        )
        ON CONFLICT (client_key) DO UPDATE
        SET failed_attempts = EXCLUDED.failed_attempts,
            window_started_at = EXCLUDED.window_started_at,
            locked_until = EXCLUDED.locked_until,
            updated_at = EXCLUDED.updated_at;

        IF v_locked_until IS NOT NULL THEN
            RETURN jsonb_build_object(
                'verified', false,
                'code', 'RATE_LIMITED',
                'retry_after_seconds', 300,
                'error', 'Too many incorrect attempts. Verification temporarily paused for 5 minutes.'
            );
        END IF;

        RETURN jsonb_build_object(
            'verified', false,
            'code', 'INVALID_CODE',
            'remaining_attempts', GREATEST(0, 5 - v_next_attempts),
            'error', 'Incorrect verification code. Please try again.'
        );
    END IF;

    -- Re-check latest committed settings version to prevent stale token issuance across rotations
    SELECT enabled, code_version
    INTO v_settings_latest
    FROM public.registration_verification_settings
    WHERE id = 1
    FOR SHARE;

    IF v_settings_latest.enabled IS NOT TRUE THEN
        DELETE FROM public.registration_verification_attempts WHERE client_key = v_client_key;
        RETURN jsonb_build_object(
            'verified', true,
            'verification_required', false,
            'course_id', v_course.id,
            'course_name', v_course.course_name
        );
    END IF;

    IF v_settings_latest.code_version <> v_settings.code_version THEN
        RETURN jsonb_build_object(
            'verified', false,
            'code', 'CODE_ROTATED',
            'error', 'The verification code was recently updated. Please enter the current code.'
        );
    END IF;

    -- Clear brute-force counter for this client and purge stale unlocked attempt rows
    DELETE FROM public.registration_verification_attempts
    WHERE client_key = v_client_key
       OR (updated_at < (v_now - INTERVAL '24 hours') AND (locked_until IS NULL OR locked_until <= v_now));

    v_raw_token := encode(extensions.gen_random_bytes(32), 'hex');
    v_token_hash := encode(extensions.digest(convert_to(v_raw_token, 'UTF8'), 'sha256'), 'hex');
    v_expires_at := v_now + INTERVAL '15 minutes';

    INSERT INTO public.registration_verification_tokens (
        token_hash, code_version, course_id, course_name, expires_at
    )
    VALUES (
        v_token_hash, v_settings_latest.code_version, v_course.id, v_course.course_name, v_expires_at
    );

    -- Clean up stale expired tokens older than 24h
    DELETE FROM public.registration_verification_tokens
    WHERE expires_at < (v_now - INTERVAL '24 hours');

    RETURN jsonb_build_object(
        'verified', true,
        'verification_required', true,
        'authorization_token', v_raw_token,
        'expires_at', v_expires_at,
        'ttl_seconds', 900,
        'course_id', v_course.id,
        'course_name', v_course.course_name
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_verify_registration_code(TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rntech_verify_registration_code(TEXT, UUID, TEXT, TEXT) TO anon, authenticated;


-- 10. RPC: Non-consuming Token Check for register.html (Strictly enforces course match)
CREATE OR REPLACE FUNCTION public.rntech_check_registration_verification_token(
    p_token TEXT DEFAULT NULL,
    p_course_id UUID DEFAULT NULL,
    p_course_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_settings RECORD;
    v_clean_token TEXT;
    v_token_hash TEXT;
    v_tok RECORD;
    v_course RECORD;
    v_norm_req TEXT;
    v_norm_tok TEXT;
    v_norm_live TEXT;
BEGIN
    SELECT enabled, code_hash, code_version
    INTO v_settings
    FROM public.registration_verification_settings
    WHERE id = 1;

    IF NOT FOUND OR v_settings.enabled IS NOT TRUE THEN
        RETURN jsonb_build_object(
            'valid', true,
            'verification_required', false
        );
    END IF;

    v_clean_token := NULLIF(btrim(COALESCE(p_token, '')), '');
    IF v_clean_token IS NULL THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'MISSING_TOKEN',
            'reason', 'Registration verification is required. Please select a course and enter the verification code.'
        );
    END IF;

    v_token_hash := encode(extensions.digest(convert_to(v_clean_token, 'UTF8'), 'sha256'), 'hex');

    SELECT id, code_version, course_id, course_name, expires_at, consumed_at
    INTO v_tok
    FROM public.registration_verification_tokens
    WHERE token_hash = v_token_hash
    LIMIT 1;

    IF v_tok.id IS NULL THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'UNAUTHORIZED',
            'reason', 'Verification authorization is invalid or missing. Please verify again.'
        );
    END IF;

    IF v_tok.consumed_at IS NOT NULL THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'UNAUTHORIZED',
            'reason', 'This registration authorization has already been used. Please verify again.'
        );
    END IF;

    IF v_tok.expires_at <= NOW() THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'UNAUTHORIZED',
            'reason', 'Registration verification expired. Please enter the verification code again.'
        );
    END IF;

    IF v_tok.code_version <> v_settings.code_version THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'UNAUTHORIZED',
            'reason', 'The verification code was recently updated. Please verify using the latest code.'
        );
    END IF;

    -- Strict lookup of the exact course referenced by the token (never cross-fallback by name)
    SELECT id, course_name, active
    INTO v_course
    FROM public.courses
    WHERE id = v_tok.course_id
      AND active = true
    LIMIT 1;

    IF v_course.id IS NULL THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'COURSE_UNAVAILABLE',
            'reason', 'Selected course is currently inactive or unavailable.'
        );
    END IF;

    v_norm_tok := regexp_replace(lower(btrim(COALESCE(v_tok.course_name, ''))), '\s+', ' ', 'g');
    v_norm_live := regexp_replace(lower(btrim(COALESCE(v_course.course_name, ''))), '\s+', ' ', 'g');
    v_norm_req := regexp_replace(lower(btrim(COALESCE(p_course_name, ''))), '\s+', ' ', 'g');

    IF p_course_id IS NOT NULL AND p_course_id <> v_tok.course_id THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'UNAUTHORIZED',
            'reason', 'Verification does not match the selected course.'
        );
    END IF;

    IF v_norm_req <> '' AND v_norm_req <> v_norm_tok AND v_norm_req <> v_norm_live THEN
        RETURN jsonb_build_object(
            'valid', false,
            'verification_required', true,
            'code', 'UNAUTHORIZED',
            'reason', 'Verification does not match the selected course.'
        );
    END IF;

    RETURN jsonb_build_object(
        'valid', true,
        'verification_required', true,
        'expires_at', v_tok.expires_at,
        'course_id', v_course.id,
        'course_name', v_course.course_name
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_check_registration_verification_token(TEXT, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rntech_check_registration_verification_token(TEXT, UUID, TEXT) TO anon, authenticated;


-- 11. Database Trigger Enforcing & Atomically Consuming Single-Use Tokens on `public.students`
--     Only verified app_metadata admins or `service_role` bypass verification;
--     non-admin authenticated users and anonymous visitors cannot bypass.
CREATE OR REPLACE FUNCTION public.rntech_enforce_student_registration_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_raw_token TEXT;
    v_settings RECORD;
    v_token_hash TEXT;
    v_norm_course TEXT;
    v_consumed RECORD;
BEGIN
    v_raw_token := NULLIF(btrim(COALESCE(NEW.registration_verification_token, '')), '');
    -- Always scrub transient token column immediately so secrets are never stored in students table
    NEW.registration_verification_token := NULL;

    -- Bypass allowed strictly for verified app_metadata admins or server-side service_role
    IF auth.role() = 'service_role'
       OR (auth.role() = 'authenticated' AND public.rntech_is_verified_admin(auth.uid())) THEN
        RETURN NEW;
    END IF;

    -- Shared lock ensures consistent read against concurrent admin code/toggle changes
    SELECT enabled, code_version
    INTO v_settings
    FROM public.registration_verification_settings
    WHERE id = 1
    FOR SHARE;

    -- If verification is disabled (or not configured enabled), allow registration normally
    IF NOT FOUND OR v_settings.enabled IS NOT TRUE THEN
        RETURN NEW;
    END IF;

    IF v_raw_token IS NULL THEN
        RAISE EXCEPTION 'Registration verification is required before submitting student registration.'
            USING ERRCODE = '42501';
    END IF;

    v_token_hash := encode(extensions.digest(convert_to(v_raw_token, 'UTF8'), 'sha256'), 'hex');
    v_norm_course := regexp_replace(lower(btrim(COALESCE(NEW.course, ''))), '\s+', ' ', 'g');

    -- Atomically consume the unconsumed token ONLY if it strictly matches BOTH
    -- the verified course_id (if supplied) AND course name (if supplied), and the course is active.
    UPDATE public.registration_verification_tokens t
    SET consumed_at = NOW(),
        consumed_student_id = NEW.id
    FROM public.courses c
    WHERE t.token_hash = v_token_hash
      AND t.consumed_at IS NULL
      AND t.expires_at > NOW()
      AND t.code_version = v_settings.code_version
      AND c.id = t.course_id
      AND c.active = true
      AND (NEW.course_id IS NOT NULL OR v_norm_course <> '')
      AND (NEW.course_id IS NULL OR NEW.course_id = t.course_id)
      AND (
          v_norm_course = ''
          OR regexp_replace(lower(btrim(COALESCE(c.course_name, ''))), '\s+', ' ', 'g') = v_norm_course
          OR regexp_replace(lower(btrim(COALESCE(t.course_name, ''))), '\s+', ' ', 'g') = v_norm_course
      )
    RETURNING t.id, c.id AS verified_course_id, c.course_name AS verified_course_name
    INTO v_consumed;

    IF v_consumed.id IS NULL THEN
        RAISE EXCEPTION 'Registration verification is invalid, expired, already used, or does not match the selected course. Please verify again.'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.course_id IS NULL THEN
        NEW.course_id := v_consumed.verified_course_id;
    END IF;

    IF NEW.course IS NULL OR btrim(NEW.course) = '' THEN
        NEW.course := v_consumed.verified_course_name;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.rntech_enforce_student_registration_verification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_students_enforce_registration_verification ON public.students;
CREATE TRIGGER trg_students_enforce_registration_verification
    BEFORE INSERT
    ON public.students
    FOR EACH ROW
    EXECUTE FUNCTION public.rntech_enforce_student_registration_verification();

-- Refresh PostgREST schema cache inside transaction so RPCs are exposed cleanly upon COMMIT
NOTIFY pgrst, 'reload schema';

COMMIT;
