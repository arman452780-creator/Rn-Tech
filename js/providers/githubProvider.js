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
     * Fetches all published releases from the official GitHub API.
     */
    async fetchAllReleases(owner = CONFIG.GITHUB.OWNER, repo = CONFIG.GITHUB.REPO, pat = CONFIG.GITHUB.PAT) {
        try {
            const headers = {
                'Accept': 'application/vnd.github.v3+json'
            };
            if (pat) {
                headers['Authorization'] = `token ${pat}`;
            }

            const [releasesRes, latestRes] = await Promise.all([
                fetch(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=100`, { headers }),
                fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, { headers }).catch(() => null)
            ]);

            if (!releasesRes.ok) {
                const errData = await releasesRes.json().catch(() => ({}));
                throw new Error(`GitHub API Error: ${errData.message || releasesRes.statusText}`);
            }

            const releases = await releasesRes.json();
            let latestId = null;
            if (latestRes && latestRes.ok) {
                const latestData = await latestRes.json().catch(() => null);
                if (latestData && latestData.id) latestId = latestData.id;
            }

            const seenTags = new Set();
            const published = [];

            for (const rel of (Array.isArray(releases) ? releases : [])) {
                if (rel.draft) continue;
                const tag = rel.tag_name || String(rel.id);
                if (seenTags.has(tag)) continue;
                seenTags.add(tag);

                const apkAsset = Array.isArray(rel.assets)
                    ? rel.assets.find(asset => asset.name && asset.name.toLowerCase().endsWith('.apk'))
                    : null;

                let status = 'Old Version';
                if (latestId !== null ? rel.id === latestId : (!rel.prerelease && published.every(p => p.status !== 'Latest'))) {
                    status = 'Latest';
                } else if (rel.prerelease) {
                    status = 'Pre-release';
                }

                published.push({
                    id: rel.id,
                    tag_name: tag,
                    version: tag,
                    created_at: rel.published_at || rel.created_at,
                    published_at: rel.published_at || rel.created_at,
                    provider: 'GitHub Releases',
                    download_count: apkAsset ? (apkAsset.download_count || 0) : 0,
                    apk_size: apkAsset && apkAsset.size > 0
                        ? (apkAsset.size / (1024 * 1024)).toFixed(1) + ' MB'
                        : '-',
                    status,
                    direct_download_link: apkAsset ? apkAsset.browser_download_url : rel.html_url,
                    html_url: rel.html_url
                });
            }

            return { isValid: true, releases: published };
        } catch (error) {
            console.error("githubProvider.fetchAllReleases Error:", error);
            return { isValid: false, error: error.message };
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
