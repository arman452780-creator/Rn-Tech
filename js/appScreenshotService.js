/**
 * appScreenshotService.js
 * Universal Media Engine for RN-TECH Screenshots
 * Handles validation, compression, resizing, and optimizations.
 */

export const appScreenshotService = {
    MAX_SCREENSHOTS: 10,
    TARGET_WIDTH: 1080, // Maximum width for optimized images
    
    // File Validation
    validateScreenshot(file) {
        const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            throw new Error(`Invalid file type: ${file.type}. Only JPG, PNG, and WEBP are supported.`);
        }
        return true;
    },

    // Adaptive Compression Engine
    async optimizeScreenshot(file) {
        this.validateScreenshot(file);
        const sizeMB = file.size / (1024 * 1024);
        
        let quality = 0.9;
        let needsResize = false;

        if (sizeMB > 10) {
            quality = 0.6; // High compression
            needsResize = true;
        } else if (sizeMB > 5) {
            quality = 0.7; // Medium compression
            needsResize = true;
        } else if (sizeMB > 1) {
            quality = 0.8; // Light compression
            needsResize = file.type !== 'image/webp'; // Resize if not webp
        } else {
            // 0-1MB: Just convert to WEBP if possible
            quality = 0.95;
            needsResize = file.type !== 'image/webp';
        }

        return this.processImage(file, quality, needsResize);
    },

    // Core Canvas Processing
    processImage(file, quality, forceResize) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const objectUrl = URL.createObjectURL(file);
            
            img.onload = () => {
                URL.revokeObjectURL(objectUrl);
                
                let width = img.width;
                let height = img.height;
                
                // Calculate new dimensions if resizing
                if (forceResize || width > this.TARGET_WIDTH) {
                    if (width > this.TARGET_WIDTH) {
                        const ratio = this.TARGET_WIDTH / width;
                        width = this.TARGET_WIDTH;
                        height = height * ratio;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                
                const ctx = canvas.getContext('2d');
                // Ensure white background for transparent PNGs converted to JPEG/WEBP
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, width, height);
                // Draw image maintaining aspect ratio
                ctx.drawImage(img, 0, 0, width, height);

                // Try WEBP first, fallback to JPEG
                const mimeType = 'image/webp';
                
                canvas.toBlob((blob) => {
                    if (blob) {
                        const optimizedFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".webp", {
                            type: mimeType,
                            lastModified: Date.now(),
                        });
                        resolve(optimizedFile);
                    } else {
                        // Fallback to jpeg if webp fails
                        canvas.toBlob((fallbackBlob) => {
                            if(fallbackBlob) {
                                resolve(new File([fallbackBlob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", { type: 'image/jpeg' }));
                            } else {
                                reject(new Error("Canvas toBlob failed"));
                            }
                        }, 'image/jpeg', quality);
                    }
                }, mimeType, quality);
            };
            
            img.onerror = (err) => {
                URL.revokeObjectURL(objectUrl);
                reject(new Error("Failed to load image for processing."));
            };
            
            img.src = objectUrl;
        });
    },

    // Client-side Utilities
    preloadImage(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = url;
        });
    },

    async cacheImages(urls) {
        if (!urls || urls.length === 0) return;
        const promises = urls.map(url => this.preloadImage(url).catch(e => console.warn('Failed to preload:', url)));
        return Promise.all(promises);
    }
};
