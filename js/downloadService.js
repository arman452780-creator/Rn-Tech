/**
 * downloadService.js
 * Universal Modular Download Engine for RN-TECH App
 * Handles Provider routing, Google Drive direct download, analytics, and fallbacks.
 */

export const downloadService = {
    SUPPORTED_PROVIDERS: ['Google Drive', 'Supabase Storage', 'Cloudflare R2', 'GitHub Releases', 'AWS S3', 'Play Store'],
    
    /**
     * Master Validation Function. Validates a link against a specific provider.
     * @param {string} provider 
     * @param {string} url 
     * @returns {object} { isValid: boolean, originalLink: string, directLink: string, error?: string }
     */
    validateLink(provider, url) {
        if (!url) return { isValid: false, error: "URL cannot be empty." };
        if (!this.SUPPORTED_PROVIDERS.includes(provider)) {
            return { isValid: false, error: `Provider ${provider} is not supported.` };
        }

        switch (provider) {
            case 'Google Drive':
                return this._validateGoogleDrive(url);
            case 'Supabase Storage':
            case 'Cloudflare R2':
            case 'AWS S3':
            case 'GitHub Releases':
                return this._validateDirectLink(url);
            case 'Play Store':
                return this._validatePlayStore(url);
            default:
                return { isValid: false, error: "Unknown validation error." };
        }
    },

    /**
     * Extracts Google Drive File ID
     * @param {string} link 
     * @returns {string|null} File ID
     */
    extractGoogleDriveFileId(link) {
        if (!link) return null;
        // Matches /file/d/ID, /open?id=ID, /uc?id=ID, /uc?export=download&id=ID
        const regex = /(?:file\/d\/|open\?id=|uc\?id=|id=)([-\w]{25,})/;
        const match = link.match(regex);
        return match && match[1] ? match[1] : null;
    },

    /**
     * Generates a Direct Download Link for Google Drive
     * @param {string} fileId 
     * @returns {string} Direct URL
     */
    generateDirectDownloadLink(fileId) {
        if (!fileId) return null;
        return `https://drive.google.com/uc?export=download&id=${fileId}`;
    },

    _validateGoogleDrive(link) {
        if (!link.includes('drive.google.com')) {
            return { isValid: false, error: "Not a valid Google Drive link." };
        }
        
        const fileId = this.extractGoogleDriveFileId(link);
        if (!fileId) {
            return { isValid: false, error: "Could not extract File ID. Please use a valid sharing link." };
        }

        return {
            isValid: true,
            originalLink: link,
            directLink: this.generateDirectDownloadLink(fileId)
        };
    },

    _validateDirectLink(link) {
        try {
            new URL(link);
            return { isValid: true, originalLink: link, directLink: link };
        } catch (e) {
            return { isValid: false, error: "Invalid URL format." };
        }
    },

    _validatePlayStore(link) {
        if (!link.includes('play.google.com/store/apps/details?id=')) {
            return { isValid: false, error: "Invalid Play Store URL." };
        }
        return { isValid: true, originalLink: link, directLink: link };
    },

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

            // 4. Provider specific execution
            await new Promise(resolve => setTimeout(resolve, 800)); // Smooth UX delay
            
            if (release.provider === 'Play Store') {
                this._updateButtonState(btnElement, "Redirecting to Play Store...", "fa-external-link-alt");
                window.open(release.direct_download_link, '_blank');
                this._showToast("Opening Play Store...", "success");
            } else if (release.provider === 'Google Drive') {
                this._updateButtonState(btnElement, "Connecting to Google Drive...", "fa-google-drive fab");
                await this._handleGoogleDriveDownload(release.direct_download_link, release.original_link);
            } else {
                this._updateButtonState(btnElement, "Starting Download...", "fa-download");
                this._attemptDirectDownload(release.direct_download_link);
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

    async _handleGoogleDriveDownload(directLink, fallbackLink) {
        try {
            this._forceBrowserDownload(directLink, fallbackLink);
            this._showToast("Starting secure browser download...", "info");
        } catch (e) {
            this.handleDownloadFallback(fallbackLink);
        }
    },

    /**
     * Opens Google's confirmation page in a new tab if direct download fails or requires a large file virus scan.
     */
    openConfirmationPage(url) {
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    },

    _attemptDirectDownload(url) {
        this._forceBrowserDownload(url, url);
        this._showToast("Download started!", "success");
    },

    /**
     * Bypasses Android OS Intents by using a sub-frame navigation (hidden iframe).
     * This forces the native browser download manager to handle the file.
     */
    _forceBrowserDownload(url, fallbackLink) {
        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        
        // If the iframe fully loads a document, it means the provider (e.g. Google Drive)
        // served an HTML confirmation page (like a virus scan warning) instead of a direct file attachment.
        iframe.onload = () => {
            console.log("Confirmation page detected. Opening in new tab.");
            if (document.body.contains(iframe)) {
                document.body.removeChild(iframe);
            }
            this.openConfirmationPage(url);
        };
        
        iframe.src = url;
        document.body.appendChild(iframe);

        // Cleanup iframe after a long delay to prevent memory leaks
        setTimeout(() => {
            if (document.body.contains(iframe)) {
                document.body.removeChild(iframe);
            }
        }, 120000);
    },

    handleDownloadFallback(url) {
        this._showToast("Direct download failed. Falling back to default view.", "warning");
        this.openConfirmationPage(url);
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
        // Analytics Architecture Ready
        const analyticsData = {
            timestamp: new Date().toISOString(),
            version: release.version,
            provider: release.provider,
            browser: navigator.userAgent,
            platform: navigator.platform
        };
        console.log("Analytics Recorded:", analyticsData);
        // Future: Supabase insert into `app_downloads` table
    },

    _lockButton(btn, timeMs) {
        btn.disabled = true;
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
            toast.className = 'toast';
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.className = `toast show ${type}`;
        
        void toast.offsetWidth;

        setTimeout(() => {
            toast.classList.remove('show');
            toast.className = 'toast';
        }, 3000);
    }
};
