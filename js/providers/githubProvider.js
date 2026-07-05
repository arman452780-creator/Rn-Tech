import CONFIG from '../config.js';

export const githubProvider = {
    /**
     * Fetches the latest release from the official GitHub API.
     */
    async fetchLatestRelease(owner = CONFIG.GITHUB.OWNER, repo = CONFIG.GITHUB.REPO, pat = CONFIG.GITHUB.PAT) {
        try {
            const url = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
            
            const headers = {
                'Accept': 'application/vnd.github.v3+json'
            };
            if (pat) {
                headers['Authorization'] = `token ${pat}`;
            }

            const response = await fetch(url, { headers });

            if (!response.ok) {
                if (response.status === 404) {
                    throw new Error("Repository or latest release not found. Ensure the repository is public and a release is published.");
                }
                const errData = await response.json().catch(() => ({}));
                throw new Error(`GitHub API Error: ${errData.message || response.statusText}`);
            }

            const data = await response.json();

            // Find the APK asset
            const apkAsset = data.assets.find(asset => asset.name.toLowerCase().endsWith('.apk'));
            
            if (!apkAsset) {
                throw new Error("No .apk asset found in the latest release. Please upload the APK file to GitHub Releases.");
            }
            
            if (apkAsset.size === 0) {
                throw new Error("The .apk asset found is empty (0 bytes).");
            }

            // Convert size to MB
            const sizeInMB = (apkAsset.size / (1024 * 1024)).toFixed(1) + ' MB';

            return {
                isValid: true,
                version: data.tag_name,
                release_notes: data.body,
                apk_size: sizeInMB,
                download_count: apkAsset.download_count || 0,
                provider: 'GitHub Releases',
                direct_download_link: apkAsset.browser_download_url,
                original_link: data.html_url,
                github_release_id: data.id,
                published_at: data.published_at,
                asset_name: apkAsset.name
            };
        } catch (error) {
            console.error("githubProvider Error:", error);
            return {
                isValid: false,
                error: error.message
            };
        }
    },

    /**
     * Verifies if a given GitHub repository is reachable.
     */
    async checkConnection(owner = CONFIG.GITHUB.OWNER, repo = CONFIG.GITHUB.REPO, pat = CONFIG.GITHUB.PAT) {
        try {
            const url = `https://api.github.com/repos/${owner}/${repo}`;
            const headers = { 'Accept': 'application/vnd.github.v3+json' };
            if (pat) headers['Authorization'] = `token ${pat}`;

            const response = await fetch(url, { headers });
            
            if (!response.ok) {
                if (response.status === 404) {
                    return { connected: false, message: "Repository not found. Check Owner/Repo names or permissions." };
                }
                return { connected: false, message: `Status: ${response.status}` };
            }
            return { connected: true, message: "Connected successfully." };
        } catch (e) {
            return { connected: false, message: e.message };
        }
    }
};
