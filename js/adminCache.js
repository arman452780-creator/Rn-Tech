// js/adminCache.js
// Shared UID/access-scoped cache-first helper for RN-TECH Admin Portal.
// Never stores credentials, tokens, verification codes, or private join codes.

const PREFIX = 'rntech_admin_v1:';
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const SENSITIVE_KEY_RE = /^(join_?code|verification_?code|password|secret|token|access_?token|refresh_?token)$/i;

let activeUid = null;
let sessionGen = 0;

function sanitize(value) {
    if (Array.isArray(value)) {
        return value.map(sanitize);
    }
    if (value && typeof value === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            if (SENSITIVE_KEY_RE.test(k)) continue;
            out[k] = sanitize(v);
        }
        return out;
    }
    return value;
}

function makeKey(uid, scope) {
    return `${PREFIX}${uid}:${scope}`;
}

export const adminCache = {
    setSession(uid) {
        const nextUid = uid ? String(uid) : null;
        if (!nextUid) {
            this.clearSession();
            return;
        }
        if (activeUid && activeUid !== nextUid) {
            this.clearAll();
        }
        activeUid = nextUid;
        sessionGen += 1;
    },

    clearSession() {
        activeUid = null;
        sessionGen += 1;
        this.clearAll();
    },

    beginRequest(uid) {
        return { uid: uid ? String(uid) : null, gen: sessionGen };
    },

    isCurrent(token) {
        return Boolean(token && token.uid && activeUid === token.uid && sessionGen === token.gen);
    },

    read(uid, scope, maxAgeMs = DEFAULT_TTL_MS) {
        if (!uid || !scope || uid !== activeUid) return null;
        try {
            const raw = localStorage.getItem(makeKey(uid, scope));
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || parsed.uid !== uid || parsed.scope !== scope) return null;
            if (typeof parsed.updatedAt !== 'number' || (Date.now() - parsed.updatedAt) > maxAgeMs) {
                localStorage.removeItem(makeKey(uid, scope));
                return null;
            }
            return parsed.data ?? null;
        } catch {
            return null;
        }
    },

    write(uid, scope, data, token = null) {
        if (!uid || !scope || uid !== activeUid) return false;
        if (token && !this.isCurrent(token)) return false;
        try {
            const payload = {
                uid,
                scope,
                updatedAt: Date.now(),
                data: sanitize(data)
            };
            localStorage.setItem(makeKey(uid, scope), JSON.stringify(payload));
            return true;
        } catch {
            return false;
        }
    },

    writeIfChanged(uid, scope, data, token = null) {
        if (!uid || !scope || uid !== activeUid) return { changed: false, written: false };
        if (token && !this.isCurrent(token)) return { changed: false, written: false };
        try {
            const sanitized = sanitize(data);
            const nextJson = JSON.stringify(sanitized);
            const key = makeKey(uid, scope);
            const raw = localStorage.getItem(key);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.uid === uid && parsed.scope === scope) {
                    const prevJson = JSON.stringify(parsed.data ?? null);
                    if (prevJson === nextJson) {
                        return { changed: false, written: false };
                    }
                }
            }
            const payload = {
                uid,
                scope,
                updatedAt: Date.now(),
                data: sanitized
            };
            localStorage.setItem(key, JSON.stringify(payload));
            return { changed: true, written: true };
        } catch {
            return { changed: true, written: this.write(uid, scope, data, token) };
        }
    },

    invalidate(uid, scope) {
        if (!uid || !scope) return;
        try {
            localStorage.removeItem(makeKey(uid, scope));
        } catch { /* ignore */ }
    },

    clearAll() {
        try {
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i += 1) {
                const k = localStorage.key(i);
                if (k && k.startsWith(PREFIX)) keysToRemove.push(k);
            }
            keysToRemove.forEach((k) => localStorage.removeItem(k));
        } catch { /* ignore */ }
    }
};
