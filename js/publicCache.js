// js/publicCache.js
// Separate cache-first helper for safe, non-sensitive public website data only.
const PUBLIC_PREFIX = 'rntech_public_v1:';
const PUBLIC_TTL_MS = 30 * 60 * 1000; // 30 minutes

export const publicCache = {
    read(key, maxAgeMs = PUBLIC_TTL_MS) {
        try {
            const raw = localStorage.getItem(`${PUBLIC_PREFIX}${key}`);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed.updatedAt !== 'number' || (Date.now() - parsed.updatedAt) > maxAgeMs) {
                localStorage.removeItem(`${PUBLIC_PREFIX}${key}`);
                return null;
            }
            return parsed.data ?? null;
        } catch {
            return null;
        }
    },

    write(key, data) {
        try {
            localStorage.setItem(`${PUBLIC_PREFIX}${key}`, JSON.stringify({
                updatedAt: Date.now(),
                data
            }));
            return true;
        } catch {
            return false;
        }
    }
};
