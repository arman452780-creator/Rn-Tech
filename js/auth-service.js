import { getSupabase } from './supabase-client.js';
import { adminCache } from './adminCache.js';

const supabase = getSupabase();

export const authService = {
    async signUp(email, password, fullName) {
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName
                }
            }
        });
        if (error) throw error;
        return data;
    },

    async signIn(email, password) {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });
        if (error) throw error;
        return data;
    },

    async signOut() {
        adminCache.clearSession();
        console.log("Logout Clicked");
        try {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            
            // Clear all local storage/session storage
            localStorage.clear();
            sessionStorage.clear();
            
            // Remove specific Supabase keys if any remain
            Object.keys(localStorage).forEach(key => {
                if (key.includes('sb-') || key.includes('supabase')) {
                    localStorage.removeItem(key);
                }
            });

            console.log("Supabase Session Cleared");
        } catch (err) {
            console.error("Logout failed:", err);
            // Even if it fails, try to clear local data
            localStorage.clear();
            sessionStorage.clear();
            throw err;
        }
    },

    async getCurrentUser() {
        const client = supabase || getSupabase();
        if (!client) throw new Error('Supabase client is not initialized.');
        const { data: { session } } = await client.auth.getSession();
        if (session && session.user) {
            // Revalidate session with server in background; redirect if revoked/expired
            supabase.auth.getUser().then(({ data, error }) => {
                if (error || !data?.user) {
                    supabase.auth.signOut().finally(() => {
                        if (!location.pathname.endsWith('admin-login.html')) {
                            window.location.replace('admin-login.html');
                        }
                    });
                }
            }).catch(() => {});
            return session.user;
        }
        const { data: { user } } = await supabase.auth.getUser();
        return user;
    },

    onAuthStateChange(callback) {
        return supabase.auth.onAuthStateChange((event, session) => {
            callback(event, session);
        });
    }
};

// Direct in-page PDF Design Studio launcher across all admin pages (prevents Student page redirect flash)
if (typeof document !== 'undefined' && !window.__rnTechPdfDesignListenerBound) {
    window.__rnTechPdfDesignListenerBound = true;
    document.addEventListener('click', async (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
            return;
        }
        const trigger = e.target.closest('[data-open-pdf-design], #openPdfDesignBtn, a[href*="pdfDesign=1"]');
        if (!trigger) return;

        e.preventDefault();
        if (trigger.dataset.loading === '1') return;
        const originalHtml = trigger.innerHTML;
        try {
            trigger.dataset.loading = '1';
            trigger.style.pointerEvents = 'none';
            trigger.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span>Loading...</span>';
            const { pdfService } = await import('./pdfService.js');
            await pdfService.openGlobalDesignEditor();
        } catch (err) {
            console.error('Failed to open PDF design editor:', err);
            window.alert('Error opening PDF design editor. Please try again.');
        } finally {
            delete trigger.dataset.loading;
            trigger.style.pointerEvents = '';
            trigger.innerHTML = originalHtml;
        }
    });
}
