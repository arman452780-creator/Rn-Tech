import { getSupabase } from './supabase-client.js';

// Configuration
const CONFIG = {
    TARGET_WIDTH: 400,
    TARGET_HEIGHT: 500,
    MAX_FILE_SIZE: 2 * 1024 * 1024, // 2MB compressed output limit
    MAX_SOURCE_SIZE: 25 * 1024 * 1024, // 25MB safe local decode limit
    CROPPER_CSS: 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.css',
    CROPPER_JS: 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.js'
};

// Toast Notifications
const showToast = (message, type = 'info') => {
    let container = document.getElementById('image-service-toasts');
    if (!container) {
        container = document.createElement('div');
        container.id = 'image-service-toasts';
        Object.assign(container.style, {
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            zIndex: '999999',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
        });
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast-message ${type}`;
    Object.assign(toast.style, {
        background: type === 'error' ? '#ff4d4d' : (type === 'success' ? '#28a745' : '#004aad'),
        color: 'white',
        padding: '12px 24px',
        borderRadius: '8px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '14px',
        fontWeight: '500',
        opacity: '0',
        transform: 'translateY(20px)',
        transition: 'all 0.3s ease'
    });
    toast.textContent = message;
    container.appendChild(toast);

    // Animate in
    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
    });

    // Remove after 3s
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

export const imageService = {
    validateImage(file) {
        showToast('Validating Image...', 'info');
        const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            showToast('Unsupported format. Please upload JPG, PNG, or WEBP.', 'error');
            throw new Error('Unsupported format');
        }
        return true;
    },

    async lazyLoadDependencies() {
        return new Promise((resolve, reject) => {
            let loaded = 0;
            const checkDone = () => {
                loaded++;
                if (loaded === 2) resolve();
            };

            if (!document.querySelector(`link[href="${CONFIG.CROPPER_CSS}"]`)) {
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = CONFIG.CROPPER_CSS;
                link.onload = checkDone;
                link.onerror = () => reject(new Error('Failed to load cropper CSS'));
                document.head.appendChild(link);
            } else {
                checkDone();
            }

            if (typeof Cropper === 'undefined') {
                const script = document.createElement('script');
                script.src = CONFIG.CROPPER_JS;
                script.onload = checkDone;
                script.onerror = () => reject(new Error('Failed to load cropper JS'));
                document.head.appendChild(script);
            } else {
                checkDone();
            }
        });
    },

    async openCropEditor(file) {
        try {
            this.validateImage(file);
            
            showToast('Preparing Crop Editor...', 'info');
            await this.lazyLoadDependencies();
            
            // Read file for cropping
            const reader = new FileReader();
            const dataUrl = await new Promise((resolve, reject) => {
                reader.onload = (e) => resolve(e.target.result);
                reader.onerror = () => reject(new Error('Failed to read file'));
                reader.readAsDataURL(file);
            });

            return await this._showCropModal(dataUrl, file.size);
        } catch (error) {
            console.error('Cropper Error:', error);
            throw error;
        }
    },

    _showCropModal(imageSrc, originalSize) {
        return new Promise((resolve, reject) => {
            if (originalSize > CONFIG.MAX_SOURCE_SIZE) {
                reject(new Error('Source image exceeds 25 MB local decode limit. Please choose a smaller photo.'));
                return;
            }
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            const surface = isDark ? '#0d1728' : '#ffffff';
            const border = isDark ? 'rgba(148,163,184,0.28)' : '#e2e8f0';
            const text = isDark ? '#f8fafc' : '#0f172a';
            const muted = isDark ? '#94a3b8' : '#475569';
            const subSurface = isDark ? '#132138' : '#f8fafc';

            const modal = document.createElement('div');
            Object.assign(modal.style, {
                position: 'fixed', inset: '0', background: 'rgba(15,23,42,0.72)', backdropFilter: 'blur(4px)',
                zIndex: '99999', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '14px'
            });

            const card = document.createElement('div');
            Object.assign(card.style, {
                width: 'min(640px, 100%)', maxHeight: 'calc(100vh - 28px)', overflowY: 'auto',
                background: surface, color: text, border: `1px solid ${border}`, borderRadius: '16px',
                padding: '18px', boxShadow: '0 20px 50px rgba(0,0,0,0.35)', fontFamily: 'Inter, system-ui, sans-serif',
                boxSizing: 'border-box'
            });

            card.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:12px;">
                    <div>
                        <h3 style="margin:0 0 4px;font-size:1.1rem;font-weight:700;color:${text};">Adjust Passport Photo</h3>
                        <p style="margin:0;font-size:0.82rem;color:${muted};">Drag, zoom, or resize the crop frame proportionally (4:5). Face guide is not exported.</p>
                    </div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;justify-content:center;">
                    <div id="rnCropStage" style="flex:1 1 320px;min-width:240px;height:min(360px,50vh);position:relative;background:#0b1220;border-radius:10px;overflow:hidden;border:1px solid ${border};">
                        <img id="rnCropImg" src="${imageSrc}" style="display:block;max-width:100%;">
                        <div id="rnCropGuide" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:170px;height:220px;border:2px dashed rgba(255,255,255,0.65);border-radius:85px 85px 36px 36px;pointer-events:none;z-index:20;display:none;"></div>
                    </div>
                    <div style="flex:0 0 132px;display:flex;flex-direction:column;align-items:center;gap:8px;background:${subSurface};border:1px solid ${border};border-radius:10px;padding:10px;">
                        <span style="font-size:0.76rem;font-weight:600;color:${muted};">Live Preview</span>
                        <div id="rnCropPreview" style="width:108px;height:135px;overflow:hidden;border-radius:8px;border:1px solid ${border};background:#fff;"></div>
                        <small style="font-size:0.72rem;color:${muted};text-align:center;">400×500 px</small>
                    </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;margin-top:12px;background:${subSurface};border:1px solid ${border};border-radius:10px;padding:8px 10px;">
                    <button type="button" id="rnZoomOut" aria-label="Zoom out" style="width:32px;height:32px;border-radius:8px;border:1px solid ${border};background:${surface};color:${text};font-weight:700;cursor:pointer;">−</button>
                    <input type="range" id="rnZoomRange" min="0.2" max="3" step="0.05" value="1" aria-label="Zoom level" style="flex:1;accent-color:#a3e635;cursor:pointer;">
                    <button type="button" id="rnZoomIn" aria-label="Zoom in" style="width:32px;height:32px;border-radius:8px;border:1px solid ${border};background:${surface};color:${text};font-weight:700;cursor:pointer;">+</button>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:14px;">
                    <button type="button" id="rnCropCancel" style="height:38px;padding:0 16px;border-radius:9px;border:1px solid ${border};background:${subSurface};color:${text};font-weight:600;cursor:pointer;">Cancel</button>
                    <button type="button" id="rnCropReset" style="height:38px;padding:0 16px;border-radius:9px;border:1px solid ${border};background:${subSurface};color:${text};font-weight:600;cursor:pointer;">&#8635; Reset</button>
                    <button type="button" id="rnCropDone" style="height:38px;padding:0 18px;border-radius:9px;border:1px solid #84cc16;background:#a3e635;color:#0f172a;font-weight:700;cursor:pointer;">✓ Crop & Save</button>
                </div>
            `;
            modal.appendChild(card);
            document.body.appendChild(modal);

            const img = card.querySelector('#rnCropImg');
            const guide = card.querySelector('#rnCropGuide');
            const previewEl = card.querySelector('#rnCropPreview');
            const zoomRange = card.querySelector('#rnZoomRange');
            let baseZoom = 1;

            const cropper = new Cropper(img, {
                aspectRatio: 4 / 5,
                viewMode: 1,
                dragMode: 'move',
                autoCropArea: 0.9,
                restore: false,
                guides: false,
                center: true,
                highlight: false,
                cropBoxMovable: true,
                cropBoxResizable: true,
                toggleDragModeOnDblclick: false,
                preview: previewEl,
                ready() {
                    guide.style.display = 'block';
                    const imgData = cropper.getImageData();
                    baseZoom = imgData.naturalWidth ? (imgData.width / imgData.naturalWidth) : 1;
                    zoomRange.min = String(Math.max(0.1, +(baseZoom * 0.5).toFixed(2)));
                    zoomRange.max = String(+(baseZoom * 4).toFixed(2));
                    zoomRange.step = String(Math.max(0.01, +(baseZoom * 0.05).toFixed(3)));
                    zoomRange.value = String(baseZoom);
                },
                zoom(e) {
                    if (zoomRange && Number.isFinite(e.detail?.ratio)) {
                        zoomRange.value = String(e.detail.ratio);
                    }
                }
            });

            zoomRange.oninput = () => cropper.zoomTo(Number(zoomRange.value));
            card.querySelector('#rnZoomOut').onclick = () => cropper.zoom(-0.12);
            card.querySelector('#rnZoomIn').onclick = () => cropper.zoom(0.12);

            card.querySelector('#rnCropCancel').onclick = () => {
                cropper.destroy();
                modal.remove();
                reject(new Error('Crop Cancelled'));
            };

            card.querySelector('#rnCropReset').onclick = () => {
                cropper.reset();
                zoomRange.value = String(baseZoom);
            };

            card.querySelector('#rnCropDone').onclick = async () => {
                const doneBtn = card.querySelector('#rnCropDone');
                doneBtn.disabled = true;
                showToast('Compressing...', 'info');
                try {
                    const canvas = cropper.getCroppedCanvas({
                        width: CONFIG.TARGET_WIDTH,
                        height: CONFIG.TARGET_HEIGHT,
                        imageSmoothingEnabled: true,
                        imageSmoothingQuality: 'high',
                    });
                    const processedBlob = await this.adaptiveCompress(canvas, originalSize);
                    if (!processedBlob || processedBlob.size > CONFIG.MAX_FILE_SIZE) {
                        throw new Error('Compressed photo exceeds 2 MB limit. Please crop closer or use another photo.');
                    }
                    cropper.destroy();
                    modal.remove();
                    resolve(processedBlob);
                } catch (err) {
                    doneBtn.disabled = false;
                    showToast(err.message || 'Compression failed', 'error');
                }
            };
        });
    },

    adaptiveCompress(canvas, originalSize) {
        return new Promise((resolve) => {
            let quality = 0.9; 
            if (originalSize > 10 * 1024 * 1024) {
                quality = 0.7; // Heavy compression
            } else if (originalSize > 5 * 1024 * 1024) {
                quality = 0.8; // Medium compression
            } else if (originalSize > 2 * 1024 * 1024) {
                quality = 0.85; // Light compression
            }

            const attemptCompression = (q) => {
                canvas.toBlob((blob) => {
                    if (blob.size > CONFIG.MAX_FILE_SIZE && q > 0.4) {
                        attemptCompression(q - 0.1);
                    } else {
                        resolve(blob);
                    }
                }, 'image/jpeg', q);
            };

            attemptCompression(quality);
        });
    },

    async uploadProcessedImage(blob, studentId, year) {
        if (!blob || blob.size > CONFIG.MAX_FILE_SIZE) {
            throw new Error('Processed photo exceeds 2 MB storage limit.');
        }
        showToast('Uploading...', 'info');
        const supabase = getSupabase();
        // Strict folder structure: student-photos/YYYY/StudentID.jpg
        const path = `student-photos/${year}/${studentId}.jpg`;

        const { data, error } = await supabase.storage
            .from('student-photos')
            .upload(path, blob, {
                cacheControl: '3600',
                upsert: true, // Overwrites if exists
                contentType: 'image/jpeg'
            });

        if (error) {
            showToast('Upload failed. Try again.', 'error');
            throw error;
        }

        const { data: publicUrlData } = supabase.storage
            .from('student-photos')
            .getPublicUrl(path);

        return `${publicUrlData.publicUrl}?t=${new Date().getTime()}`;
    },

    async replaceImage(blob, studentId, year) {
        // Since we use upsert: true and structured paths, uploading automatically replaces the old one.
        return await this.uploadProcessedImage(blob, studentId, year);
    },

    generatePreviewUrl(blob) {
        return URL.createObjectURL(blob);
    }
};
