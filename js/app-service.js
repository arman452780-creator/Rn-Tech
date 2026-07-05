import { getSupabase } from './supabase-client.js';

const supabase = getSupabase();

export const appService = {
    /**
     * Get the currently active (latest) release
     */
    async getLatestRelease() {
        try {
            const { data, error } = await supabase
                .from('app_releases')
                .select('*')
                .eq('status', 'Active')
                .order('created_at', { ascending: false })
                .limit(1);

            if (error) throw error;
            return data && data.length > 0 ? data[0] : null;
        } catch (err) {
            console.error("Error in getLatestRelease:", err);
            return null;
        }
    },

    /**
     * Get the full release history
     */
    async getReleaseHistory() {
        try {
            const { data, error } = await supabase
                .from('app_releases')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                console.error("Supabase error fetching history:", error);
                return { error: error.message, code: error.code };
            }
            return data || [];
        } catch (err) {
            console.error("Error in getReleaseHistory:", err);
            return { error: err.message };
        }
    },

    /**
     * Upload an image to Supabase Storage
     */
    async uploadImage(file, folder = '') {
        try {
            const fileExt = file.name.split('.').pop();
            const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
            const filePath = folder ? `${folder}/${fileName}` : fileName;

            const { data, error } = await supabase.storage
                .from('app-media')
                .upload(filePath, file, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (error) {
                console.error("Storage upload error:", error);
                throw error;
            }

            const { data: publicUrlData } = supabase.storage
                .from('app-media')
                .getPublicUrl(filePath);

            return publicUrlData.publicUrl;
        } catch (err) {
            console.error("Error in uploadImage:", err);
            throw err;
        }
    },

    /**
     * Save a new release and mark it as Active
     */
    async saveRelease(releaseData) {
        // First, set all active releases to Archived
        const { error: updateError } = await supabase
            .from('app_releases')
            .update({ status: 'Archived', is_latest: false })
            .eq('status', 'Active');
            
        if (updateError) console.error("Warning: Failed to update old releases:", updateError);

        // Then insert the new release
        const { data, error } = await supabase
            .from('app_releases')
            .insert([{ ...releaseData, status: 'Active', is_latest: true }])
            .select();

        if (error) throw error;
        return data && data.length > 0 ? data[0] : null;
    },

    /**
     * Rollback to a previous release
     */
    async rollbackRelease(releaseId) {
        // Archive current active
        await supabase
            .from('app_releases')
            .update({ status: 'Archived', is_latest: false })
            .eq('status', 'Active');

        // Set the chosen one to Active
        const { data, error } = await supabase
            .from('app_releases')
            .update({ status: 'Active', is_latest: true })
            .eq('id', releaseId)
            .select();

        if (error) throw error;
        return data && data.length > 0 ? data[0] : null;
    },

    /**
     * Delete a release
     */
    async deleteRelease(releaseId) {
        const { error } = await supabase
            .from('app_releases')
            .delete()
            .eq('id', releaseId);

        if (error) throw error;
        return true;
    },

    /**
     * Update an existing release
     */
    async updateRelease(releaseId, updates) {
        const { data, error } = await supabase
            .from('app_releases')
            .update(updates)
            .eq('id', releaseId)
            .select();

        if (error) throw error;
        return data && data.length > 0 ? data[0] : null;
    },

    /**
     * Note: validateGoogleDriveLink moved to downloadService.js
     */
};
