/**
 * downloadService.js
 * Universal Modular Download Engine for RN-TECH App
 * Handles Provider routing, direct download, analytics, and fallbacks.
 */

export const downloadService = {
    
    /**
     * Triggers the download process with 3-second UI lock, analytics, and fallback.
     * @param {HTMLElement} btnElement The download button DOM element
     * @param {object} release The active release object
     */
    async startDownload(btnElement, release) {
        if (btnElement.disabled) return;

        try {
            // 1. Lock Button for 3 Seconds
            this._lockButton(btnElement, 3000);

            // 2. State: Preparing
            this._updateButtonState(btnElement, "Preparing Download...", "fa-spinner fa-spin");

            // 3. Analytics (Stubbed)
            this._recordDownloadAnalytics(release);

            if (!release || !release.direct_download_link) {
                throw new Error("No active release found or missing download link.");
            }

            let downloadUrl = release.direct_download_link;
            const ghMatch = downloadUrl.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/(?:download\/([^/]+)\/|tag\/([^/?#]+)|latest)/i);
            if (ghMatch) {
                const [, owner, repo, dlTag, tagName] = ghMatch;
                const resolvedTag = dlTag || tagName;
                const apiEndpoint = resolvedTag
                    ? `https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(resolvedTag)}`
                    : `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
                const apiRes = await fetch(apiEndpoint, {
                    headers: { 'Accept': 'application/vnd.github.v3+json' }
                });
                if (apiRes.ok) {
                    const relData = await apiRes.json();
                    const apkAsset = (relData.assets || []).find(a => a.name && a.name.toLowerCase().endsWith('.apk'));
                    if (apkAsset && apkAsset.browser_download_url) {
                        downloadUrl = apkAsset.browser_download_url;
                    }
                }
            }

            // 4. Smooth UX delay
            await new Promise(resolve => setTimeout(resolve, 800)); 
            
            if (release.provider === 'Play Store') {
                this._updateButtonState(btnElement, "Redirecting to Play Store...", "fa-external-link-alt");
                window.open(downloadUrl, '_blank');
                this._showToast("Opening Play Store...", "success");
            } else {
                this._updateButtonState(btnElement, "Starting Download...", "fa-download");
                this._attemptDirectDownload(downloadUrl);
            }

        } catch (error) {
            console.error("Download failed:", error);
            this._showToast(error.message || "Failed to start download.", "error");
            this._updateButtonState(btnElement, "Download Failed", "fa-exclamation-triangle");
        } finally {
            // 5. Restore original button state after 3 seconds
            setTimeout(() => {
                this._updateButtonState(btnElement, "Download APK", "fa-download");
                btnElement.disabled = false;
            }, 3000);
        }
    },

    _attemptDirectDownload(url) {
        this._forceBrowserDownload(url);
        this._showToast("Download started!", "success");
    },

    /**
     * Bypasses Android OS Intents by using a sub-frame navigation (hidden iframe).
     * This forces the native browser download manager to handle the file.
     */
    _forceBrowserDownload(url) {
        const a = document.createElement('a');
        a.href = url;
        a.setAttribute('download', '');
        a.rel = 'noopener noreferrer';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    },

    handleDownloadFallback(url) {
        this._showToast("Direct download failed. Falling back.", "warning");
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    },

    /**
     * Copies the download link to the clipboard.
     * @param {string} url 
     */
    async copyDownloadLink(url) {
        try {
            await navigator.clipboard.writeText(url);
            this._showToast("Download link copied to clipboard!", "success");
        } catch (err) {
            this._showToast("Failed to copy link.", "error");
        }
    },

    _recordDownloadAnalytics(release) {
        // Prevent duplicate counting within 10 seconds
        const now = Date.now();
        const lastDownload = sessionStorage.getItem('last_download_time');
        
        if (lastDownload && (now - parseInt(lastDownload, 10)) < 10000) {
            console.log("Analytics: Skipped duplicate download event.");
            return;
        }
        sessionStorage.setItem('last_download_time', now.toString());

        // Analytics Architecture Ready
        const analyticsData = {
            timestamp: new Date(now).toISOString(),
            version: release.version,
            provider: release.provider,
            browser: navigator.userAgent,
            platform: navigator.platform
        };
        console.log("Analytics Recorded:", analyticsData);
        // Future: Supabase insert into `app_downloads` table
    },

    _lockButton(btn, timeMs) {
        if(btn) btn.disabled = true;
    },

    _updateButtonState(btn, text, iconClass) {
        if (!btn) return;
        btn.innerHTML = `<i class="fas ${iconClass}"></i> ${text}`;
    },

    _showToast(message, type = 'info') {
        let toast = document.getElementById('toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'toast';
            toast.className = 'rn-toast';
            document.body.appendChild(toast);
        }

        toast.innerHTML = `<i class="fas fa-info-circle rn-toast-icon"></i> <span style="margin-left: 10px;">${message}</span>`;
        toast.className = `rn-toast show ${type}`;
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }
};
