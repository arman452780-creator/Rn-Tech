import { getSupabase } from './supabase-client.js';

const ALPHANUMERIC_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function isNetworkFailure(err) {
    const msg = String(err?.message || err || '').toLowerCase();
    return msg.includes('failed to fetch') ||
        msg.includes('networkerror') ||
        msg.includes('network disconnected') ||
        msg.includes('load failed') ||
        msg.includes('fetch failed');
}

function getClientFingerprint() {
    if (typeof navigator === 'undefined') return null;
    return [navigator.userAgent || '', navigator.language || '', navigator.platform || '']
        .filter(Boolean)
        .join('|')
        .slice(0, 180) || null;
}

function logSanitizedDiagnostic(scope, err) {
    console.error(`[RN-TECH RegVerification:${scope}]`, {
        code: err?.code ?? null,
        status: err?.status ?? null,
        message: err?.message || String(err || 'Unknown error')
    });
}

/**
 * Generates a cryptographically random alphanumeric verification code.
 * @param {number} [length=10]
 * @returns {string}
 */
export function generateRandomVerificationCode(length = 10) {
    const safeLen = Math.max(4, Math.min(32, Number(length) || 10));
    const bytes = new Uint8Array(safeLen);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < safeLen; i++) {
            bytes[i] = Math.floor(Math.random() * 256);
        }
    }
    let result = '';
    for (let i = 0; i < safeLen; i++) {
        result += ALPHANUMERIC_CHARS[bytes[i] % ALPHANUMERIC_CHARS.length];
    }
    return result;
}

const WEAK_COMMON_CODES = new Set([
    '1234', '12345', '123456', '1234567', '12345678', '123456789',
    '0000', '00000', '000000', '1111', '111111', '9999',
    'abcd', 'abcde', 'abcdef', 'qwerty', 'password', 'pass123',
    'admin', 'admin123', 'test', 'test123', 'rntech'
]);

/**
 * Evaluates a non-blocking security warning for short or easily guessable codes.
 * Returns null when the code is reasonably strong.
 */
export function getVerificationCodeStrengthWarning(rawCode) {
    const trimmed = String(rawCode ?? '').trim();
    if (!trimmed) return null;

    if (WEAK_COMMON_CODES.has(trimmed.toLowerCase()) || /^(.)\1+$/.test(trimmed)) {
        return 'Security notice: This code follows a predictable pattern. Consider generating a stronger random code.';
    }
    if (trimmed.length < 6) {
        return 'Security notice: Short codes under 6 characters are easier to guess.';
    }
    if (/^\d+$/.test(trimmed) && trimmed.length < 8) {
        return 'Security notice: Short numeric-only codes are easier to guess. Mixing letters and numbers improves protection.';
    }
    return null;
}

/**
 * Validates an admin-entered variable-length verification code.
 * Supports numeric and alphanumeric codes (1-64 chars); rejects empty/whitespace-only unless allowEmpty=true.
 */
export function validateVerificationCodeInput(rawCode, { allowEmpty = false } = {}) {
    const trimmed = String(rawCode ?? '').trim();
    if (!trimmed) {
        if (allowEmpty) return { valid: true, code: null, warning: null, error: null };
        return { valid: false, code: null, warning: null, error: 'Verification code cannot be empty.' };
    }
    if (trimmed.length > 64) {
        return { valid: false, code: null, warning: null, error: 'Verification code must be 64 characters or fewer.' };
    }
    if (!/^[A-Za-z0-9]+$/.test(trimmed)) {
        return { valid: false, code: null, warning: null, error: 'Verification code must contain only letters and numbers (no spaces or symbols).' };
    }
    return {
        valid: true,
        code: trimmed,
        warning: getVerificationCodeStrengthWarning(trimmed),
        error: null
    };
}

/**
 * Builds the navigation URL for register.html, attaching single-use token cleanly
 * inside the URL hash fragment (never sent to HTTP servers or stored in localStorage).
 */
export function buildVerifiedRegisterUrl({ courseName, courseId = null, authorizationToken = null }) {
    const params = new URLSearchParams();
    if (courseName) params.set('course', String(courseName));
    if (courseId !== null && courseId !== undefined && String(courseId).trim() !== '') {
        params.set('course_id', String(courseId));
    }
    const query = params.toString();
    const hash = authorizationToken ? `#reg_auth=${encodeURIComponent(String(authorizationToken))}` : '';
    return `register.html${query ? `?${query}` : ''}${hash}`;
}

/**
 * Reads `#reg_auth=<token>` from window.location.hash and immediately removes
 * it from the address bar so the single-use token lives strictly in memory.
 */
export function extractAndScrubVerificationToken() {
    if (typeof window === 'undefined' || !window.location) return null;
    const rawHash = window.location.hash || '';
    if (!rawHash.startsWith('#')) return null;

    const hashParams = new URLSearchParams(rawHash.slice(1));
    const token = hashParams.get('reg_auth');
    if (!token) return null;

    hashParams.delete('reg_auth');
    const remaining = hashParams.toString();
    const cleanUrl = `${window.location.pathname}${window.location.search}${remaining ? `#${remaining}` : ''}`;
    try {
        window.history.replaceState(null, '', cleanUrl);
    } catch {
        // Ignore sandboxed frame restrictions
    }
    return token.trim() || null;
}

export const registrationVerificationService = {
    generateRandomVerificationCode,
    getVerificationCodeStrengthWarning,
    validateVerificationCodeInput,
    buildVerifiedRegisterUrl,
    extractAndScrubVerificationToken,

    /**
     * Fetches current public-safe verification settings (`enabled`, `codeConfigured`, `updatedAt`).
     * Never retrieves plaintext code or code hash.
     */
    async getVerificationStatus(options = {}) {
        const supabase = options.client !== undefined ? options.client : getSupabase();
        if (!supabase || typeof supabase.rpc !== 'function') {
            return {
                ok: false,
                code: 'SERVICE_UNAVAILABLE',
                error: 'Verification service is temporarily unavailable.'
            };
        }

        try {
            const { data, error } = await supabase.rpc('rntech_get_registration_verification_status');
            if (error || !data || typeof data !== 'object') {
                const netDown = isNetworkFailure(error);
                logSanitizedDiagnostic('status', error);
                return {
                    ok: false,
                    code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                    error: netDown
                        ? 'Connection failed. Please try again.'
                        : 'Verification service is temporarily unavailable.'
                };
            }

            return {
                ok: true,
                enabled: Boolean(data.enabled),
                codeConfigured: Boolean(data.code_configured),
                codeRetrievable: Boolean(data.code_retrievable),
                vaultAvailable: data.vault_available === true,
                codeVersion: Number(data.code_version || 0),
                updatedAt: data.updated_at || null
            };
        } catch (err) {
            const netDown = isNetworkFailure(err);
            logSanitizedDiagnostic('status', err);
            return {
                ok: false,
                code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                error: netDown
                    ? 'Connection failed. Please try again.'
                    : 'Verification service is temporarily unavailable.'
            };
        }
    },

    /**
     * Saves verification enabled flag and optional new alphanumeric code (Admin only).
     */
    async saveVerificationSettings({ enabled, newCode = null }, options = {}) {
        const supabase = options.client !== undefined ? options.client : getSupabase();
        if (!supabase || typeof supabase.rpc !== 'function') {
            throw new Error('Verification service is unavailable.');
        }

        // Toggle-only updates pass explicit null; any provided string must be non-empty & valid
        const isToggleOnly = newCode === null || newCode === undefined;
        let normalizedCode = null;
        if (!isToggleOnly) {
            const validation = validateVerificationCodeInput(newCode, { allowEmpty: false });
            if (!validation.valid) {
                throw new Error(validation.error);
            }
            normalizedCode = validation.code;
        }

        const { data, error } = await supabase.rpc('rntech_save_registration_verification_settings', {
            p_enabled: Boolean(enabled),
            p_new_code: normalizedCode
        });

        if (error) {
            logSanitizedDiagnostic('save', error);
            throw new Error(error.message || 'Unable to save verification settings.');
        }

        return {
            saved: true,
            enabled: Boolean(data?.enabled),
            codeConfigured: Boolean(data?.code_configured),
            codeRetrievable: Boolean(data?.code_retrievable),
            vaultAvailable: data?.vault_available === true,
            vaultStored: data?.vault_stored !== false,
            vaultError: data?.vault_error || null,
            codeVersion: Number(data?.code_version || 0),
            updatedAt: data?.updated_at || null
        };
    },

    /**
     * Retrieves the currently saved verification code for verified admins who
     * have recently re-authenticated. Never retrieves plaintext when only a
     * legacy bcrypt hash exists or when Supabase Vault is unavailable.
     */
    async getCurrentCodeForAdmin(options = {}) {
        const supabase = options.client !== undefined ? options.client : getSupabase();
        if (!supabase || typeof supabase.rpc !== 'function') {
            return {
                ok: false,
                code: 'SERVICE_UNAVAILABLE',
                error: 'Verification service is temporarily unavailable.'
            };
        }

        try {
            const { data, error } = await supabase.rpc('rntech_get_admin_current_registration_code');
            if (error || !data || typeof data !== 'object') {
                const netDown = isNetworkFailure(error);
                logSanitizedDiagnostic('retrieve-current', error);
                if (error?.code === 'PGRST202') {
                    return {
                        ok: false,
                        code: 'MIGRATION_REQUIRED',
                        error: 'Run the incremental SQL enhancement migration to enable secure code viewing.'
                    };
                }
                return {
                    ok: false,
                    code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                    error: netDown
                        ? 'Connection failed. Please try again.'
                        : (error?.message || 'Unable to retrieve the current verification code.')
                };
            }

            if (data.ok === true && typeof data.verification_code === 'string') {
                return {
                    ok: true,
                    verificationCode: data.verification_code,
                    codeVersion: Number(data.code_version || 0),
                    updatedAt: data.updated_at || null
                };
            }

            if (data.code === 'REAUTH_REQUIRED' || data.reauth_required === true) {
                return {
                    ok: false,
                    reauthRequired: true,
                    code: 'REAUTH_REQUIRED',
                    error: data.error || 'Please re-enter your admin password to view or copy the current code.'
                };
            }

            if (data.code === 'HASH_ONLY_LEGACY') {
                return {
                    ok: false,
                    hashOnlyLegacy: true,
                    code: 'HASH_ONLY_LEGACY',
                    message: data.message || 'Code configured — update code to enable secure viewing'
                };
            }

            if (data.code === 'VAULT_UNAVAILABLE') {
                return {
                    ok: false,
                    vaultUnavailable: true,
                    code: 'VAULT_UNAVAILABLE',
                    error: data.error || 'Secure server-side Vault encryption is unavailable on this database.'
                };
            }

            return {
                ok: false,
                code: data.code || 'SERVICE_UNAVAILABLE',
                error: data.error || data.message || 'Unable to retrieve the current verification code.'
            };
        } catch (err) {
            const netDown = isNetworkFailure(err);
            logSanitizedDiagnostic('retrieve-current', err);
            return {
                ok: false,
                code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                error: netDown
                    ? 'Connection failed. Please try again.'
                    : 'Unable to retrieve the current verification code.'
            };
        }
    },

    /**
     * Verifies user-entered registration code securely against salted hash in Supabase.
     * Issues a single-use, 15-minute, course-bound authorization token when correct.
     */
    async verifyRegistrationCode({ code, courseId = null, courseName = null }, options = {}) {
        const cleanCode = String(code ?? '').trim();
        if (!cleanCode) {
            return {
                verified: false,
                code: 'MISSING_CODE',
                error: 'Please enter the verification code.'
            };
        }

        const supabase = options.client !== undefined ? options.client : getSupabase();
        if (!supabase || typeof supabase.rpc !== 'function') {
            return {
                verified: false,
                code: 'SERVICE_UNAVAILABLE',
                error: 'Verification service is temporarily unavailable.'
            };
        }

        try {
            const { data, error } = await supabase.rpc('rntech_verify_registration_code', {
                p_code: cleanCode,
                p_course_id: courseId || null,
                p_course_name: courseName || null,
                p_client_fingerprint: getClientFingerprint()
            });

            if (error || !data || typeof data !== 'object') {
                const netDown = isNetworkFailure(error);
                logSanitizedDiagnostic('verify', error);
                return {
                    verified: false,
                    code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                    error: netDown
                        ? 'Connection failed. Please try again.'
                        : 'Verification service is temporarily unavailable.'
                };
            }

            if (data.verified === true) {
                return {
                    verified: true,
                    verificationRequired: data.verification_required !== false,
                    authorizationToken: data.authorization_token ? String(data.authorization_token) : null,
                    expiresAt: data.expires_at || null,
                    courseId: data.course_id || courseId || null,
                    courseName: data.course_name || courseName || null
                };
            }

            if (data.code === 'INVALID_CODE') {
                return {
                    verified: false,
                    code: 'INVALID_CODE',
                    remainingAttempts: data.remaining_attempts ?? null,
                    error: 'Incorrect verification code. Please try again.'
                };
            }

            if (data.code === 'RATE_LIMITED') {
                return {
                    verified: false,
                    code: 'RATE_LIMITED',
                    retryAfterSeconds: data.retry_after_seconds || 300,
                    error: data.error || 'Too many incorrect attempts. Please try again later.'
                };
            }

            return {
                verified: false,
                code: data.code || 'SERVICE_UNAVAILABLE',
                error: data.error || 'Verification service is temporarily unavailable.'
            };
        } catch (err) {
            const netDown = isNetworkFailure(err);
            logSanitizedDiagnostic('verify', err);
            return {
                verified: false,
                code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                error: netDown
                    ? 'Connection failed. Please try again.'
                    : 'Verification service is temporarily unavailable.'
            };
        }
    },

    /**
     * Checks whether the current registration page session holds a valid,
     * unexpired, unused authorization token (or whether verification is disabled).
     */
    async checkRegistrationToken({ token = null, courseId = null, courseName = null } = {}, options = {}) {
        const supabase = options.client !== undefined ? options.client : getSupabase();
        if (!supabase || typeof supabase.rpc !== 'function') {
            return {
                valid: false,
                verificationRequired: true,
                code: 'SERVICE_UNAVAILABLE',
                reason: 'Unable to confirm registration verification status right now. Please try again.'
            };
        }

        try {
            const { data, error } = await supabase.rpc('rntech_check_registration_verification_token', {
                p_token: token ? String(token).trim() : null,
                p_course_id: courseId || null,
                p_course_name: courseName || null
            });

            if (error || !data || typeof data !== 'object') {
                const netDown = isNetworkFailure(error);
                logSanitizedDiagnostic('check', error);
                return {
                    valid: false,
                    verificationRequired: true,
                    networkError: true,
                    code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                    reason: netDown
                        ? 'Connection failed. Please try again.'
                        : 'Verification service is temporarily unavailable.'
                };
            }

            if (data.valid === true) {
                return {
                    valid: true,
                    verificationRequired: Boolean(data.verification_required),
                    expiresAt: data.expires_at || null,
                    courseId: data.course_id || courseId || null,
                    courseName: data.course_name || courseName || null
                };
            }

            return {
                valid: false,
                verificationRequired: data.verification_required !== false,
                code: data.code || 'UNAUTHORIZED',
                reason: data.reason || 'Registration verification is required. Please select a course and verify.'
            };
        } catch (err) {
            const netDown = isNetworkFailure(err);
            logSanitizedDiagnostic('check', err);
            return {
                valid: false,
                verificationRequired: true,
                networkError: true,
                code: netDown ? 'NETWORK_ERROR' : 'SERVICE_UNAVAILABLE',
                reason: netDown
                    ? 'Connection failed. Please try again.'
                    : 'Verification service is temporarily unavailable.'
            };
        }
    }
};
