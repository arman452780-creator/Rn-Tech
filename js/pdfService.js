// js/pdfService.js
import { getSupabase } from './supabase-client.js';

const DEFAULT_DECLARATION =
    '"I hereby declare that all information provided by me is true and correct.\n' +
    'I agree to follow all rules and regulations of RN-TECH Computer Academy."';

const DESIGN_STORAGE_KEY = 'rntech_pdf_design_v1';

const THEME_PRESETS = {
    classic: {
        label: 'Classic Blue',
        primaryColor: '#003399',
        sectionBgColor: '#004aad',
        accentBgColor: '#f2f8ff',
        borderColor: '#cccccc',
        labelColor: '#444444',
        valueColor: '#000000'
    },
    emerald: {
        label: 'Royal Emerald',
        primaryColor: '#065f46',
        sectionBgColor: '#047857',
        accentBgColor: '#ecfdf5',
        borderColor: '#cbd5e1',
        labelColor: '#334155',
        valueColor: '#0f172a'
    },
    crimson: {
        label: 'Crimson',
        primaryColor: '#881337',
        sectionBgColor: '#be123c',
        accentBgColor: '#fff1f2',
        borderColor: '#e2e8f0',
        labelColor: '#3f3f46',
        valueColor: '#18181b'
    },
    slate: {
        label: 'Modern Slate',
        primaryColor: '#1e293b',
        sectionBgColor: '#334155',
        accentBgColor: '#f1f5f9',
        borderColor: '#cbd5e1',
        labelColor: '#475569',
        valueColor: '#0f172a'
    }
};

const FACTORY_DESIGN_OPTIONS = {
    // Text & Content
    academyTitle: 'RN-TECH COMPUTER ACADEMY',
    academyTagline: 'Learn Today • Lead Tomorrow',
    formTitle: 'ADMISSION REGISTRATION FORM',
    logoText: 'RN-TECH',
    isoBadgeText: 'ISO 9001:2015 CERTIFIED',
    contactPhone: '+91 8102166667',
    contactEmail: 'razjalal@gmail.com',
    footerDomain: 'rntechraiyam.com',
    declarationText: DEFAULT_DECLARATION,
    sectionAdmissionTitle: 'ADMISSION DETAILS',
    sectionStudentTitle: 'STUDENT DETAILS',
    sectionCourseTitle: 'COURSE DETAILS',
    sectionDeclarationTitle: 'DECLARATION',
    sigLabel1: 'Parents Signature',
    sigLabel2: 'Student Signature',
    sigLabel3: 'Authorized Signature',
    customSignatureDataUrl: '',
    sigImgWidth: 45,
    sigImgHeight: 14,
    sigOffsetX: 0,
    sigOffsetY: 0,

    // Colors & Theme
    primaryColor: '#003399',
    sectionBgColor: '#004aad',
    accentBgColor: '#f2f8ff',
    borderColor: '#cccccc',
    labelColor: '#444444',
    valueColor: '#000000',

    // Typography & Layout
    fontFamily: 'helvetica',
    titleFontSize: 22,
    bodyFontSize: 9,
    margin: 15,
    rowMinHeight: 8,
    sectionGap: 10,
    headerLineWidth: 1.2,
    pageBorderStyle: 'none',
    watermarkText: '',

    // Visibility Toggles
    showLogo: true,
    showIsoBadge: true,
    showContactRow: true,
    showPhotoBox: true,
    showDeclaration: true,
    showSignatures: true,
    showSignature: true,
    showQrCode: true,
    qrOffsetX: 0,
    qrOffsetY: 0,
    showFooterTimestamp: true
};

const FONT_CATALOG = {
    helvetica: {
        group: 'standard',
        label: 'Helvetica (Clean Sans)',
        headingFont: 'helvetica',
        bodyFont: 'helvetica',
        uppercaseHeadings: false
    },
    times: {
        group: 'standard',
        label: 'Times New Roman (Classic Serif)',
        headingFont: 'times',
        bodyFont: 'times',
        uppercaseHeadings: false
    },
    courier: {
        group: 'standard',
        label: 'Courier (Monospace)',
        headingFont: 'courier',
        bodyFont: 'courier',
        uppercaseHeadings: false
    },
    editorial: {
        group: 'standard',
        label: 'Editorial Pair (Times + Helvetica)',
        headingFont: 'times',
        bodyFont: 'helvetica',
        uppercaseHeadings: false
    },
    technical: {
        group: 'standard',
        label: 'Technical Pair (Helvetica + Courier)',
        headingFont: 'helvetica',
        bodyFont: 'courier',
        uppercaseHeadings: false
    },
    institutional: {
        group: 'standard',
        label: 'Institutional Serif (Formal Caps)',
        headingFont: 'times',
        bodyFont: 'times',
        uppercaseHeadings: true
    },
    poppins: {
        group: 'web',
        label: 'Poppins (Modern Geometric Sans)',
        headingFont: 'Poppins',
        bodyFont: 'Poppins',
        fallback: 'helvetica',
        uppercaseHeadings: false,
        urls: {
            normal: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/poppins/Poppins-Regular.ttf',
            bold: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/poppins/Poppins-Bold.ttf',
            italic: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/poppins/Poppins-Italic.ttf'
        }
    },
    lato: {
        group: 'web',
        label: 'Lato (Corporate Sans)',
        headingFont: 'Lato',
        bodyFont: 'Lato',
        fallback: 'helvetica',
        uppercaseHeadings: false,
        urls: {
            normal: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/lato/Lato-Regular.ttf',
            bold: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/lato/Lato-Bold.ttf',
            italic: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/lato/Lato-Italic.ttf'
        }
    },
    ubuntu: {
        group: 'web',
        label: 'Ubuntu (Humanist Modern)',
        headingFont: 'Ubuntu',
        bodyFont: 'Ubuntu',
        fallback: 'helvetica',
        uppercaseHeadings: false,
        urls: {
            normal: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ufl/ubuntu/Ubuntu-Regular.ttf',
            bold: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ufl/ubuntu/Ubuntu-Bold.ttf',
            italic: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ufl/ubuntu/Ubuntu-Italic.ttf'
        }
    },
    ibm_plex: {
        group: 'web',
        label: 'IBM Plex Sans (Enterprise Sans)',
        headingFont: 'IBMPlexSans',
        bodyFont: 'IBMPlexSans',
        fallback: 'helvetica',
        uppercaseHeadings: false,
        urls: {
            normal: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ibmplexsans/IBMPlexSans-Regular.ttf',
            bold: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ibmplexsans/IBMPlexSans-Bold.ttf',
            italic: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ibmplexsans/IBMPlexSans-Italic.ttf'
        }
    },
    pt_serif: {
        group: 'web',
        label: 'PT Serif (Academic Serif)',
        headingFont: 'PTSerif',
        bodyFont: 'PTSerif',
        fallback: 'times',
        uppercaseHeadings: false,
        urls: {
            normal: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ptserif/PT_Serif-Web-Regular.ttf',
            bold: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ptserif/PT_Serif-Web-Bold.ttf',
            italic: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ptserif/PT_Serif-Web-Italic.ttf'
        }
    }
};

function fitFontSizeToWidth(doc, text, maxWidth, startSize, minSize = 6.5) {
    let size = startSize;
    const str = String(text ?? '');
    doc.setFontSize(size);
    if (!str || maxWidth <= 0) return size;
    while (size > minSize && doc.getTextWidth(str) > maxWidth) {
        size = Math.max(minSize, Number((size - 0.4).toFixed(2)));
        doc.setFontSize(size);
    }
    return size;
}

function splitTextSafe(doc, text, maxWidth) {
    const safeMax = Math.max(8, maxWidth);
    const rawLines = doc.splitTextToSize(String(text ?? ''), safeMax);
    const result = [];
    for (const line of rawLines) {
        if (doc.getTextWidth(line) <= safeMax + 0.2) {
            result.push(line);
        } else {
            let chunk = '';
            for (const ch of line) {
                if (chunk && doc.getTextWidth(chunk + ch) > safeMax) {
                    result.push(chunk);
                    chunk = ch;
                } else {
                    chunk += ch;
                }
            }
            if (chunk) result.push(chunk);
        }
    }
    return result.length > 0 ? result : [''];
}

function hexToRgb(hex, fallback = [0, 51, 153]) {
    if (!hex || typeof hex !== 'string') return fallback;
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
        const r = parseInt(clean[0] + clean[0], 16);
        const g = parseInt(clean[1] + clean[1], 16);
        const b = parseInt(clean[2] + clean[2], 16);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
    } else if (clean.length === 6) {
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
    }
    return fallback;
}

function blendWithWhite(rgb, ratio = 0.88) {
    return rgb.map(c => Math.round(c + (255 - c) * ratio));
}

function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function formatDisplayDate(value) {
    if (!value) return '';
    const str = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        return str.split('-').reverse().join('/');
    }
    return str;
}

function toDateInputValue(value) {
    if (!value) return '';
    const str = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
        const [d, m, y] = str.split('/');
        return `${y}-${m}-${d}`;
    }
    return '';
}

function escapeAttr(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export const pdfService = {
    _imageCache: new Map(),
    _fontCache: new Map(),
    _editorState: null,
    _remoteDesignCache: null,
    _remoteDesignLoadedAt: 0,
    _remoteLoadPromise: null,

    async _fetchFontBase64(url) {
        if (this._fontCache.has(url)) {
            return this._fontCache.get(url);
        }
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Font HTTP ${res.status}`);
        const blob = await res.blob();
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
        const b64 = String(dataUrl).split(',')[1] || '';
        if (!b64) throw new Error('Empty font payload');
        this._fontCache.set(url, b64);
        return b64;
    },

    async _resolvePdfFonts(doc, fontKey) {
        const spec = FONT_CATALOG[fontKey] || FONT_CATALOG.helvetica;
        if (!spec.urls) {
            return {
                headingFont: spec.headingFont,
                bodyFont: spec.bodyFont,
                uppercaseHeadings: !!spec.uppercaseHeadings
            };
        }

        const familyName = spec.headingFont;
        try {
            const [normalB64, boldB64, italicB64] = await Promise.all([
                this._fetchFontBase64(spec.urls.normal),
                this._fetchFontBase64(spec.urls.bold),
                this._fetchFontBase64(spec.urls.italic)
            ]);

            doc.addFileToVFS(`${familyName}-Regular.ttf`, normalB64);
            doc.addFont(`${familyName}-Regular.ttf`, familyName, 'normal');

            doc.addFileToVFS(`${familyName}-Bold.ttf`, boldB64);
            doc.addFont(`${familyName}-Bold.ttf`, familyName, 'bold');

            doc.addFileToVFS(`${familyName}-Italic.ttf`, italicB64);
            doc.addFont(`${familyName}-Italic.ttf`, familyName, 'italic');

            doc.addFont(`${familyName}-Bold.ttf`, familyName, 'bolditalic');

            doc.setFont(familyName, 'normal');
            doc.setFontSize(10);
            doc.getTextWidth('Test');

            return {
                headingFont: familyName,
                bodyFont: familyName,
                uppercaseHeadings: !!spec.uppercaseHeadings
            };
        } catch (err) {
            console.warn(`Web font "${fontKey}" unavailable, falling back to ${spec.fallback || 'helvetica'}:`, err?.message || err);
            const fb = spec.fallback || 'helvetica';
            return {
                headingFont: fb,
                bodyFont: fb,
                uppercaseHeadings: !!spec.uppercaseHeadings
            };
        }
    },

    getImageFormat(dataUrl) {
        if (!dataUrl || typeof dataUrl !== 'string') return 'JPEG';
        if (dataUrl.startsWith('data:image/png')) return 'PNG';
        if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
        return 'JPEG';
    },

    /**
     * Convert an image URL to a Base64 string for embedding in PDF
     */
    async getBase64ImageFromUrl(imageUrl) {
        if (!imageUrl) return null;
        if (typeof imageUrl === 'string' && imageUrl.startsWith('data:image/')) {
            return imageUrl;
        }
        if (this._imageCache.has(imageUrl)) {
            return this._imageCache.get(imageUrl);
        }
        try {
            const response = await fetch(imageUrl);
            if (!response.ok) return null;
            const blob = await response.blob();
            const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
            if (dataUrl) {
                this._imageCache.set(imageUrl, dataUrl);
            }
            return dataUrl;
        } catch (error) {
            console.error("Error converting image:", error);
            return null;
        }
    },

    _loadSavedDesignOptions() {
        try {
            const raw = localStorage.getItem(DESIGN_STORAGE_KEY);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            return (parsed && typeof parsed === 'object') ? parsed : {};
        } catch (err) {
            console.warn('Could not load saved PDF design:', err);
            return {};
        }
    },

    _saveDesignOptions(options) {
        try {
            localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(options));
            return true;
        } catch (err) {
            console.warn('Could not save PDF design:', err);
            return false;
        }
    },

    _clearSavedDesignOptions() {
        try {
            localStorage.removeItem(DESIGN_STORAGE_KEY);
        } catch (err) {
            console.warn('Could not clear saved PDF design:', err);
        }
    },

    _pickDesignOptions(options) {
        const picked = {};
        Object.keys(FACTORY_DESIGN_OPTIONS).forEach((key) => {
            if (options && options[key] !== undefined) {
                picked[key] = options[key];
            }
        });
        if (options) {
            if (options.showQrCode !== undefined) {
                picked.showQrCode = options.showQrCode !== false;
            }
            if (options.qrOffsetX !== undefined && Number.isFinite(Number(options.qrOffsetX))) {
                picked.qrOffsetX = Number(options.qrOffsetX);
            }
            if (options.qrOffsetY !== undefined && Number.isFinite(Number(options.qrOffsetY))) {
                picked.qrOffsetY = Number(options.qrOffsetY);
            }
        }
        return picked;
    },

    _isMissingTableError(error) {
        if (!error) return false;
        const msg = String(error.message || error.details || '').toLowerCase();
        return error.code === '42P01'
            || error.code === 'PGRST205'
            || msg.includes('schema cache')
            || msg.includes('does not exist');
    },

    _getMigrationSql() {
        return `CREATE TABLE IF NOT EXISTS public.pdf_design_settings (
    template_key TEXT PRIMARY KEY,
    design_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by TEXT DEFAULT NULL
);
ALTER TABLE public.pdf_design_settings ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='pdf_design_settings' AND policyname='Public and authenticated can read pdf design') THEN
        CREATE POLICY "Public and authenticated can read pdf design" ON public.pdf_design_settings FOR SELECT TO anon, authenticated USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='pdf_design_settings' AND policyname='Authenticated users can manage pdf design') THEN
        CREATE POLICY "Authenticated users can manage pdf design" ON public.pdf_design_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;
END $$;
GRANT SELECT ON public.pdf_design_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pdf_design_settings TO authenticated;
INSERT INTO public.pdf_design_settings (template_key, design_config) VALUES ('registration_form', '{}'::jsonb) ON CONFLICT (template_key) DO NOTHING;
NOTIFY pgrst, 'reload schema';`;
    },

    async _loadDesignFromStorageFallback(supabase) {
        const buckets = ['app-media', 'gallery'];
        for (const bucket of buckets) {
            try {
                const { data: pub } = supabase.storage.from(bucket).getPublicUrl('pdf-design/registration_form.json');
                if (!pub?.publicUrl) continue;
                const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
                if (!res.ok) continue;
                const parsed = await res.json();
                if (parsed && typeof parsed === 'object') {
                    return parsed;
                }
            } catch (_) {
                // Continue to next bucket
            }
        }
        return null;
    },

    async _saveDesignToStorageFallback(supabase, cleanOptions) {
        const payload = JSON.stringify(cleanOptions);
        const buckets = ['app-media', 'gallery'];
        const contentTypes = ['application/json', 'text/plain'];
        let lastError = null;

        for (const bucket of buckets) {
            for (const contentType of contentTypes) {
                try {
                    const blob = new Blob([payload], { type: contentType });
                    const { error } = await supabase.storage
                        .from(bucket)
                        .upload('pdf-design/registration_form.json', blob, {
                            cacheControl: '0',
                            upsert: true,
                            contentType
                        });
                    if (!error) {
                        return { ok: true, bucket };
                    }
                    lastError = error.message;
                } catch (err) {
                    lastError = err?.message || String(err);
                }
            }
        }
        return { ok: false, error: lastError };
    },

    async loadGlobalDesign(forceRefresh = false) {
        const now = Date.now();
        if (!forceRefresh && this._remoteDesignCache && (now - this._remoteDesignLoadedAt) < 30000) {
            return this._createDefaultOptions();
        }
        if (!forceRefresh && this._remoteLoadPromise) {
            return this._remoteLoadPromise;
        }

        const runLoad = async () => {
            try {
                const supabase = getSupabase();
                if (!supabase) return this._createDefaultOptions();

                const { data, error } = await supabase
                    .from('pdf_design_settings')
                    .select('design_config, updated_at')
                    .eq('template_key', 'registration_form')
                    .maybeSingle();

                if (!error && data && data.design_config && typeof data.design_config === 'object') {
                    const cleanRemote = this._pickDesignOptions(data.design_config);
                    if (Object.keys(cleanRemote).length > 0) {
                        this._remoteDesignCache = cleanRemote;
                        this._saveDesignOptions(cleanRemote);
                    } else {
                        this._remoteDesignCache = {};
                        this._clearSavedDesignOptions();
                    }
                    this._remoteDesignLoadedAt = Date.now();
                } else if (this._isMissingTableError(error)) {
                    const storageData = await this._loadDesignFromStorageFallback(supabase);
                    if (storageData) {
                        const cleanRemote = this._pickDesignOptions(storageData);
                        if (Object.keys(cleanRemote).length > 0) {
                            this._remoteDesignCache = cleanRemote;
                            this._saveDesignOptions(cleanRemote);
                        } else {
                            this._remoteDesignCache = {};
                            this._clearSavedDesignOptions();
                        }
                        this._remoteDesignLoadedAt = Date.now();
                    }
                }
            } catch (err) {
                console.warn('Global PDF design fetch skipped:', err?.message || err);
            } finally {
                this._remoteLoadPromise = null;
            }
            return this._createDefaultOptions();
        };

        this._remoteLoadPromise = runLoad();
        return this._remoteLoadPromise;
    },

    async saveGlobalDesign(options) {
        const cleanOptions = this._pickDesignOptions(options);
        const savedLocal = this._saveDesignOptions(cleanOptions);
        this._remoteDesignCache = cleanOptions;
        this._remoteDesignLoadedAt = Date.now();

        let savedRemote = false;
        let errorMessage = null;
        let missingTable = false;
        try {
            const supabase = getSupabase();
            if (supabase) {
                const { data: userData } = await supabase.auth.getUser();
                const { error } = await supabase
                    .from('pdf_design_settings')
                    .upsert({
                        template_key: 'registration_form',
                        design_config: cleanOptions,
                        updated_at: new Date().toISOString(),
                        updated_by: userData?.user?.email || null
                    }, { onConflict: 'template_key' });

                if (!error) {
                    savedRemote = true;
                } else if (this._isMissingTableError(error)) {
                    const fallback = await this._saveDesignToStorageFallback(supabase, cleanOptions);
                    if (fallback.ok) {
                        savedRemote = true;
                    } else {
                        missingTable = true;
                        errorMessage = error.message;
                    }
                } else {
                    errorMessage = error.message;
                }
            }
        } catch (err) {
            errorMessage = err?.message || String(err);
        }

        return { savedLocal, savedRemote, missingTable, error: errorMessage };
    },

    async resetGlobalDesign() {
        this._clearSavedDesignOptions();
        this._remoteDesignCache = {};
        this._remoteDesignLoadedAt = Date.now();

        let resetRemote = false;
        let errorMessage = null;
        try {
            const supabase = getSupabase();
            if (supabase) {
                const { data: userData } = await supabase.auth.getUser();
                const { error } = await supabase
                    .from('pdf_design_settings')
                    .upsert({
                        template_key: 'registration_form',
                        design_config: {},
                        updated_at: new Date().toISOString(),
                        updated_by: userData?.user?.email || null
                    }, { onConflict: 'template_key' });

                if (!error) {
                    resetRemote = true;
                } else if (this._isMissingTableError(error)) {
                    const fallback = await this._saveDesignToStorageFallback(supabase, {});
                    if (fallback.ok) {
                        resetRemote = true;
                    } else {
                        errorMessage = error.message;
                    }
                } else {
                    errorMessage = error.message;
                }
            }
        } catch (err) {
            errorMessage = err?.message || String(err);
        }

        return { resetRemote, error: errorMessage };
    },

    _createDefaultOptions() {
        return {
            ...FACTORY_DESIGN_OPTIONS,
            ...this._loadSavedDesignOptions(),
            ...(this._remoteDesignCache || {})
        };
    },

    _loadExternalScript(src) {
        if (typeof document === 'undefined') return Promise.resolve(false);
        this._scriptPromises = this._scriptPromises || new Map();
        if (this._scriptPromises.has(src)) {
            return this._scriptPromises.get(src);
        }
        const existing = Array.from(document.scripts).find((s) => s.src === src);
        if (existing) {
            const p = Promise.resolve(true);
            this._scriptPromises.set(src, p);
            return p;
        }
        const promise = new Promise((resolve) => {
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.head.appendChild(script);
        });
        this._scriptPromises.set(src, promise);
        return promise;
    },

    async _ensureExternalLibraries() {
        const tasks = [];
        if (!window.jspdf) {
            tasks.push(this._loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'));
        }
        if (typeof window.QRCode === 'undefined') {
            tasks.push(this._loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'));
        }
        if (tasks.length) {
            await Promise.all(tasks);
        }
        return Boolean(window.jspdf);
    },

    /**
     * Generate the jsPDF document and return a Blob URL and the doc instance
     */
    async generateBlob(registrationNo, studentId, studentData, customOptions = {}) {
        const hasJsPdf = await this._ensureExternalLibraries();
        if (!hasJsPdf || !window.jspdf) {
            console.error("jsPDF library is not loaded.");
            return null;
        }

        const safeCustom = customOptions || {};
        if (!safeCustom._skipRemoteLoad) {
            await this.loadGlobalDesign(false);
        }

        const safeData = studentData || {};
        const opts = {
            ...this._createDefaultOptions(),
            ...safeCustom
        };

        const primaryRgb = hexToRgb(opts.primaryColor, [0, 51, 153]);
        const sectionRgb = hexToRgb(opts.sectionBgColor, [0, 74, 173]);
        const accentRgb = hexToRgb(opts.accentBgColor, [242, 248, 255]);
        const borderRgb = hexToRgb(opts.borderColor, [204, 204, 204]);
        const labelRgb = hexToRgb(opts.labelColor, [68, 68, 68]);
        const valueRgb = hexToRgb(opts.valueColor, [0, 0, 0]);

        const titleFontSize = clampNumber(opts.titleFontSize, 14, 28, 22);
        const bodyFontSize = clampNumber(opts.bodyFontSize, 7.5, 11.5, 9);
        const margin = clampNumber(opts.margin, 10, 24, 15);
        const rowMinHeight = clampNumber(opts.rowMinHeight, 6, 13, 8);
        const sectionGap = clampNumber(opts.sectionGap, 4, 16, 10);
        const headerLineWidth = clampNumber(opts.headerLineWidth, 0.3, 3, 1.2);

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('p', 'mm', 'a4');

        const { headingFont, bodyFont, uppercaseHeadings } = await this._resolvePdfFonts(doc, opts.fontFamily);
        const formatHeading = (text) => uppercaseHeadings ? String(text ?? '').toUpperCase() : String(text ?? '');

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const contentWidth = pageWidth - (margin * 2);
        const footerY = pageHeight - margin - 12;
        const bottomSigLineY = footerY - 11;
        const sigReserve = opts.showSignatures !== false ? 28 : (opts.showQrCode !== false ? 27 : 8);
        const safeContentBottom = footerY - sigReserve;

        const drawPageDecorations = () => {
            if (opts.watermarkText && String(opts.watermarkText).trim()) {
                const wmRgb = blendWithWhite(primaryRgb, 0.9);
                doc.setTextColor(...wmRgb);
                doc.setFont(headingFont, 'bold');
                doc.setFontSize(46);
                doc.text(String(opts.watermarkText).trim(), pageWidth / 2, pageHeight / 2 + 12, {
                    align: 'center',
                    angle: 45
                });
            }

            if (opts.pageBorderStyle === 'single' || opts.pageBorderStyle === 'double') {
                const pad = Math.max(4, margin - 5);
                doc.setDrawColor(...primaryRgb);
                doc.setLineWidth(opts.pageBorderStyle === 'double' ? 0.7 : 0.5);
                doc.rect(pad, pad, pageWidth - pad * 2, pageHeight - pad * 2);
                if (opts.pageBorderStyle === 'double') {
                    const innerPad = pad + 1.8;
                    doc.setLineWidth(0.25);
                    doc.rect(innerPad, innerPad, pageWidth - innerPad * 2, pageHeight - innerPad * 2);
                }
            }
        };

        drawPageDecorations();
        let y = margin;

        // Logo
        const logoRadius = 13;
        const logoRightEdge = opts.showLogo !== false ? (margin + 24) : margin;
        if (opts.showLogo !== false) {
            const logoX = margin + 10;
            const logoY = y + 12;
            doc.setFillColor(...primaryRgb);
            doc.circle(logoX, logoY, logoRadius, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFont(headingFont, 'bold');
            const logoStr = opts.logoText || 'RN-TECH';
            fitFontSizeToWidth(doc, logoStr, logoRadius * 2 - 4, 10.5, 5.5);
            doc.text(logoStr, logoX, logoY + 1.4, { align: 'center' });
        }

        // Main Title (never collides with logo or right margin)
        const textCenterX = pageWidth / 2;
        const titleSafeHalf = opts.showLogo !== false
            ? Math.max(35, (pageWidth / 2) - (logoRightEdge + 3))
            : (contentWidth / 2);
        const titleMaxWidth = titleSafeHalf * 2;

        const academyTitleText = formatHeading(opts.academyTitle || 'RN-TECH COMPUTER ACADEMY');
        doc.setTextColor(...primaryRgb);
        doc.setFont(headingFont, 'bold');
        const fittedTitleSize = fitFontSizeToWidth(doc, academyTitleText, titleMaxWidth, titleFontSize, 11);
        const titleLines = splitTextSafe(doc, academyTitleText, titleMaxWidth).slice(0, 2);
        const titleLineH = Math.max(5.5, fittedTitleSize * 0.42);
        const titleStartY = y + 5;
        doc.text(titleLines, textCenterX, titleStartY, { align: 'center' });
        let headerCursorY = titleStartY + (titleLines.length - 1) * titleLineH;

        // ISO Badge
        if (opts.showIsoBadge !== false) {
            const badgeText = opts.isoBadgeText || 'ISO 9001:2015 CERTIFIED';
            doc.setFont(headingFont, 'bold');
            fitFontSizeToWidth(doc, badgeText, titleMaxWidth - 10, 9, 6.2);
            const actualBadgeTextW = doc.getTextWidth(badgeText);
            const badgeW = Math.min(titleMaxWidth, Math.max(44, actualBadgeTextW + 10));
            const badgeY = headerCursorY + 2.5;
            doc.setFillColor(...primaryRgb);
            doc.roundedRect(textCenterX - badgeW / 2, badgeY, badgeW, 5.5, 1.2, 1.2, 'F');
            doc.setTextColor(255, 255, 255);
            doc.text(badgeText, textCenterX, badgeY + 4, { align: 'center' });
            headerCursorY = badgeY + 5.5;
        }

        // Subtitle / Tagline
        const taglineText = opts.academyTagline || 'Learn Today • Lead Tomorrow';
        doc.setTextColor(100, 100, 100);
        doc.setFont(bodyFont, 'italic');
        fitFontSizeToWidth(doc, taglineText, titleMaxWidth, 10, 7);
        headerCursorY += 4.5;
        doc.text(taglineText, textCenterX, headerCursorY, { align: 'center' });

        // Keep clear of logo bottom before contact row
        const minAfterLogoY = opts.showLogo !== false ? (y + 25.5) : headerCursorY;
        headerCursorY = Math.max(headerCursorY + 3, minAfterLogoY);

        // Contact Info Row (dynamically measured so items never collide in any font)
        if (opts.showContactRow !== false) {
            const webStr = String(opts.footerDomain || 'rntechraiyam.com');
            const phoneStr = String(opts.contactPhone || '+91 8102166667');
            const emailStr = String(opts.contactEmail || 'razjalal@gmail.com');

            doc.setDrawColor(100, 100, 100);
            doc.setTextColor(100, 100, 100);
            doc.setFont(bodyFont, 'normal');
            doc.setLineWidth(0.3);

            const itemGap = 8;
            const iconSpace = 6.5;
            let contactFontSize = 9;
            const measureTotalContact = (sz) => {
                doc.setFontSize(sz);
                return (iconSpace + doc.getTextWidth(webStr))
                    + itemGap
                    + (iconSpace + doc.getTextWidth(phoneStr))
                    + itemGap
                    + (iconSpace + doc.getTextWidth(emailStr));
            };

            while (contactFontSize > 6.8 && measureTotalContact(contactFontSize) > contentWidth) {
                contactFontSize = Number((contactFontSize - 0.3).toFixed(2));
            }

            doc.setFontSize(contactFontSize);
            const totalW = measureTotalContact(contactFontSize);
            const contactY = headerCursorY + 3;

            const drawWebItem = (startX, cy) => {
                doc.circle(startX + 2.2, cy - 1, 2.1);
                doc.line(startX + 0.1, cy - 1, startX + 4.3, cy - 1);
                doc.line(startX + 2.2, cy - 3.1, startX + 2.2, cy + 1.1);
                doc.ellipse(startX + 2.2, cy - 1, 0.95, 2.1);
                doc.text(webStr, startX + iconSpace, cy);
                return startX + iconSpace + doc.getTextWidth(webStr);
            };
            const drawPhoneItem = (startX, cy) => {
                doc.setFillColor(100, 100, 100);
                doc.roundedRect(startX + 1, cy - 3.3, 2.8, 4.6, 0.5, 0.5, 'F');
                doc.text(phoneStr, startX + iconSpace, cy);
                return startX + iconSpace + doc.getTextWidth(phoneStr);
            };
            const drawEmailItem = (startX, cy) => {
                doc.rect(startX + 0.4, cy - 3.3, 4.8, 3.3);
                doc.line(startX + 0.4, cy - 3.3, startX + 2.8, cy - 1.4);
                doc.line(startX + 5.2, cy - 3.3, startX + 2.8, cy - 1.4);
                doc.text(emailStr, startX + iconSpace, cy);
                return startX + iconSpace + doc.getTextWidth(emailStr);
            };

            if (totalW <= contentWidth) {
                let cx = (pageWidth - totalW) / 2;
                cx = drawWebItem(cx, contactY) + itemGap;
                cx = drawPhoneItem(cx, contactY) + itemGap;
                drawEmailItem(cx, contactY);
                headerCursorY = contactY + 4.5;
            } else {
                const row1W = (iconSpace + doc.getTextWidth(webStr)) + itemGap + (iconSpace + doc.getTextWidth(phoneStr));
                let cx1 = Math.max(margin, (pageWidth - row1W) / 2);
                cx1 = drawWebItem(cx1, contactY) + itemGap;
                drawPhoneItem(cx1, contactY);

                const row2Y = contactY + 5;
                fitFontSizeToWidth(doc, emailStr, contentWidth - iconSpace, contactFontSize, 6.2);
                const row2W = iconSpace + doc.getTextWidth(emailStr);
                drawEmailItem(Math.max(margin, (pageWidth - row2W) / 2), row2Y);
                headerCursorY = row2Y + 4.5;
            }
        } else {
            headerCursorY += 3;
        }

        // Thick Primary Separator Line
        doc.setDrawColor(...primaryRgb);
        doc.setLineWidth(headerLineWidth);
        doc.line(margin, headerCursorY, pageWidth - margin, headerCursorY);

        y = headerCursorY + 7;

        // Title: Admission Registration Form
        const formTitleText = formatHeading(opts.formTitle || 'ADMISSION REGISTRATION FORM');
        doc.setFont(headingFont, 'bold');
        fitFontSizeToWidth(doc, formTitleText, contentWidth - 16, 12, 8);
        const measuredFormTitleW = doc.getTextWidth(formTitleText);
        const titleBoxWidth = Math.min(contentWidth, Math.max(85, measuredFormTitleW + 18));
        doc.setFillColor(...accentRgb);
        doc.setDrawColor(...primaryRgb);
        doc.setLineWidth(0.5);
        doc.roundedRect(pageWidth / 2 - titleBoxWidth / 2, y, titleBoxWidth, 10, 1.5, 1.5, 'FD');
        doc.setTextColor(...primaryRgb);
        doc.text(formTitleText, pageWidth / 2, y + 6.5, { align: 'center' });

        y += 15;

        function drawSectionHeader(title, yPos) {
            const safeTitle = formatHeading(title);
            doc.setFillColor(...sectionRgb);
            doc.setDrawColor(...sectionRgb);
            doc.rect(margin, yPos, contentWidth, 7, 'FD');
            doc.setTextColor(255, 255, 255);
            doc.setFont(headingFont, 'bold');
            fitFontSizeToWidth(doc, safeTitle, contentWidth - 8, 10, 7.2);
            doc.text(safeTitle, margin + 4, yPos + 5);
            return yPos + 7;
        }

        const lineHeightMm = Math.max(3.6, bodyFontSize * 0.44);

        function drawCellLabel(labelText, x, cellY, cellW, cellH) {
            const labelStr = `${labelText}:`;
            const maxLabelW = Math.max(12, cellW - 5);
            doc.setTextColor(...labelRgb);
            doc.setFont(bodyFont, 'bold');
            const minLabelSz = Math.max(6.4, bodyFontSize - 2.2);
            const fittedSz = fitFontSizeToWidth(doc, labelStr, maxLabelW, bodyFontSize, minLabelSz);
            if (doc.getTextWidth(labelStr) <= maxLabelW + 0.1) {
                doc.text(labelStr, x + 2.5, cellY + cellH / 2 + fittedSz * 0.13);
                return 1;
            }
            const wrapped = splitTextSafe(doc, labelStr, maxLabelW);
            const lh = Math.max(3.2, fittedSz * 0.42);
            const startY = cellY + (cellH - (wrapped.length - 1) * lh) / 2 + fittedSz * 0.13;
            doc.text(wrapped, x + 2.5, startY);
            return wrapped.length;
        }

        function measureLabelLines(labelText, cellW) {
            const labelStr = `${labelText}:`;
            const maxLabelW = Math.max(12, cellW - 5);
            doc.setFont(bodyFont, 'bold');
            const minLabelSz = Math.max(6.4, bodyFontSize - 2.2);
            fitFontSizeToWidth(doc, labelStr, maxLabelW, bodyFontSize, minLabelSz);
            if (doc.getTextWidth(labelStr) <= maxLabelW + 0.1) return 1;
            return splitTextSafe(doc, labelStr, maxLabelW).length;
        }

        function drawTableGrid(fields, startY, isStudentSection = false) {
            let currentY = startY;
            const showPhoto = isStudentSection && opts.showPhotoBox !== false;
            const boxWidth = showPhoto ? (contentWidth - 35) : contentWidth;
            const colWidth = boxWidth / 2;

            doc.setDrawColor(...borderRgb);
            doc.setLineWidth(0.2);

            for (let i = 0; i < fields.length; i += 2) {
                const f1 = fields[i];
                const f2 = fields[i + 1];

                // if filler
                if (f1.label === '' && f1.value === '') {
                    doc.rect(margin, currentY, colWidth, rowMinHeight);
                    if (f2 && f2.label !== '') {
                        i--;
                    }
                    currentY += rowMinHeight;
                    continue;
                }

                if (f1.fullWidth) {
                    const labelW = boxWidth * 0.3;
                    const valueW = boxWidth * 0.7;
                    doc.setFont(bodyFont, 'normal');
                    doc.setFontSize(bodyFontSize);
                    const f1Lines = splitTextSafe(doc, String(f1.value || 'N/A'), valueW - 5);
                    const lblLines = measureLabelLines(f1.label, labelW);
                    const maxL = Math.max(f1Lines.length, lblLines, 1);
                    const rH = Math.max(rowMinHeight, maxL * lineHeightMm + 3.6);

                    doc.rect(margin, currentY, labelW, rH);
                    doc.rect(margin + labelW, currentY, valueW, rH);

                    drawCellLabel(f1.label, margin, currentY, labelW, rH);

                    doc.setTextColor(...valueRgb);
                    doc.setFont(bodyFont, 'normal');
                    doc.setFontSize(bodyFontSize);
                    const valStartY = currentY + (rH - (f1Lines.length - 1) * lineHeightMm) / 2 + bodyFontSize * 0.13;
                    doc.text(f1Lines, margin + labelW + 2.5, valStartY);

                    currentY += rH;
                    if (f2 && f2.label !== '') {
                        i--;
                    }
                } else {
                    const labelW = colWidth * 0.4;
                    const valueW = colWidth * 0.6;
                    doc.setFont(bodyFont, 'normal');
                    doc.setFontSize(bodyFontSize);
                    const f1Lines = splitTextSafe(doc, String(f1.value || 'N/A'), valueW - 5);
                    const lbl1Lines = measureLabelLines(f1.label, labelW);

                    let f2Lines = [];
                    let lbl2Lines = 0;
                    if (f2 && f2.label !== '') {
                        doc.setFont(bodyFont, 'normal');
                        doc.setFontSize(bodyFontSize);
                        f2Lines = splitTextSafe(doc, String(f2.value || 'N/A'), valueW - 5);
                        lbl2Lines = measureLabelLines(f2.label, labelW);
                    }

                    const maxLines = Math.max(f1Lines.length, f2Lines.length, lbl1Lines, lbl2Lines, 1);
                    const rowHeight = Math.max(rowMinHeight, maxLines * lineHeightMm + 3.6);

                    // Draw cells
                    doc.rect(margin, currentY, labelW, rowHeight);
                    doc.rect(margin + labelW, currentY, valueW, rowHeight);

                    drawCellLabel(f1.label, margin, currentY, labelW, rowHeight);

                    doc.setTextColor(...valueRgb);
                    doc.setFont(bodyFont, 'normal');
                    doc.setFontSize(bodyFontSize);
                    const val1StartY = currentY + (rowHeight - (f1Lines.length - 1) * lineHeightMm) / 2 + bodyFontSize * 0.13;
                    doc.text(f1Lines, margin + labelW + 2.5, val1StartY);

                    if (f2 && f2.label !== '') {
                        doc.rect(margin + colWidth, currentY, labelW, rowHeight);
                        doc.rect(margin + colWidth + labelW, currentY, valueW, rowHeight);

                        drawCellLabel(f2.label, margin + colWidth, currentY, labelW, rowHeight);

                        doc.setTextColor(...valueRgb);
                        doc.setFont(bodyFont, 'normal');
                        doc.setFontSize(bodyFontSize);
                        const val2StartY = currentY + (rowHeight - (f2Lines.length - 1) * lineHeightMm) / 2 + bodyFontSize * 0.13;
                        doc.text(f2Lines, margin + colWidth + labelW + 2.5, val2StartY);
                    }
                    currentY += rowHeight;
                }
            }
            return { newY: currentY, photoRect: showPhoto ? { x: margin + boxWidth, y: startY, w: 35, h: currentY - startY } : null };
        }

        // 1. Admission Details
        y = drawSectionHeader(opts.sectionAdmissionTitle || 'ADMISSION DETAILS', y);
        const admissionFields = [
            { label: 'Registration Number', value: registrationNo },
            { label: 'Student ID', value: studentId },
            { label: 'Admission Year', value: safeData.admission_year },
            { label: 'Admission Date', value: formatDisplayDate(safeData.date_of_admission) },
            { label: 'Status', value: safeData.status || 'Confirmed' },
            { label: '', value: '' }
        ];
        let res1 = drawTableGrid(admissionFields, y, false);
        y = res1.newY + sectionGap;

        // 2. Student Details
        y = drawSectionHeader(opts.sectionStudentTitle || 'STUDENT DETAILS', y);
        const studentFields = [
            { label: 'Student Name', value: safeData.student_name },
            { label: 'Father\'s Name', value: safeData.father_name },
            { label: 'Gender', value: safeData.gender },
            { label: 'Date of Birth', value: formatDisplayDate(safeData.dob) },
            { label: 'Mobile Number', value: safeData.mobile },
            { label: 'State', value: safeData.state },
            { label: 'District', value: safeData.district },
            { label: '', value: '' },
            { label: 'Address', value: safeData.address, fullWidth: true }
        ];
        let res2 = drawTableGrid(studentFields, y, true);
        y = res2.newY + sectionGap;

        // Add Profile Photo
        if (res2.photoRect) {
            doc.setDrawColor(...borderRgb);
            doc.setLineWidth(0.2);
            doc.rect(res2.photoRect.x, res2.photoRect.y, res2.photoRect.w, res2.photoRect.h);
            if (safeData.profile_photo_url) {
                const b64 = await this.getBase64ImageFromUrl(safeData.profile_photo_url);
                if (b64) {
                    const boxX = res2.photoRect.x + 1, boxY = res2.photoRect.y + 1;
                    const boxW = res2.photoRect.w - 2, boxH = res2.photoRect.h - 2;
                    let drawW = boxW, drawH = boxH;
                    try {
                        const props = doc.getImageProperties(b64);
                        if (props?.width > 0 && props?.height > 0) {
                            const scale = Math.min(boxW / props.width, boxH / props.height);
                            drawW = props.width * scale;
                            drawH = props.height * scale;
                        }
                    } catch (_) {}
                    const drawX = boxX + (boxW - drawW) / 2;
                    const drawY = boxY + (boxH - drawH) / 2;
                    doc.addImage(b64, this.getImageFormat(b64), drawX, drawY, drawW, drawH);
                } else {
                    doc.setTextColor(153, 153, 153);
                    doc.setFont(bodyFont, 'normal');
                    fitFontSizeToWidth(doc, "No Photo", res2.photoRect.w - 4, 9, 6.5);
                    doc.text("No Photo", res2.photoRect.x + res2.photoRect.w / 2, res2.photoRect.y + res2.photoRect.h / 2 + 1.5, { align: 'center' });
                }
            } else if (safeData._isDemoPhoto) {
                const cx = res2.photoRect.x + res2.photoRect.w / 2;
                const cy = res2.photoRect.y + res2.photoRect.h / 2;
                const softBg = blendWithWhite(primaryRgb, 0.92);
                const softFg = blendWithWhite(primaryRgb, 0.45);
                doc.setFillColor(...softBg);
                doc.rect(res2.photoRect.x + 1, res2.photoRect.y + 1, res2.photoRect.w - 2, res2.photoRect.h - 2, 'F');
                doc.setFillColor(...softFg);
                doc.circle(cx, cy - 6, 5.2, 'F');
                doc.roundedRect(cx - 8.5, cy + 0.5, 17, 9.5, 3, 3, 'F');
                doc.setTextColor(...primaryRgb);
                doc.setFont(headingFont, 'bold');
                fitFontSizeToWidth(doc, 'DEMO PHOTO', res2.photoRect.w - 4, 7, 5.5);
                doc.text('DEMO PHOTO', cx, res2.photoRect.y + res2.photoRect.h - 3.5, { align: 'center' });
            } else {
                doc.setTextColor(153, 153, 153);
                doc.setFont(bodyFont, 'normal');
                fitFontSizeToWidth(doc, "No Photo", res2.photoRect.w - 4, 9, 6.5);
                doc.text("No Photo", res2.photoRect.x + res2.photoRect.w / 2, res2.photoRect.y + res2.photoRect.h / 2 + 1.5, { align: 'center' });
            }
        }

        // 3. Course Details
        y = drawSectionHeader(opts.sectionCourseTitle || 'COURSE DETAILS', y);
        const feeVal = safeData.net_fee !== undefined && safeData.net_fee !== null && String(safeData.net_fee).trim() !== ''
            ? (String(safeData.net_fee).trim().startsWith('Rs.') ? String(safeData.net_fee).trim() : 'Rs. ' + safeData.net_fee)
            : 'N/A';
        const courseFields = [
            { label: 'Course Name', value: safeData.course },
            { label: 'Course Category', value: safeData.course_category },
            { label: 'Course Duration', value: safeData.course_duration },
            { label: 'Total Fee', value: feeVal }
        ];
        let res3 = drawTableGrid(courseFields, y, false);
        y = res3.newY + Math.min(sectionGap, Math.max(4, safeContentBottom - res3.newY - 22));

        // 4. Declaration (with overflow guard)
        if (opts.showDeclaration !== false) {
            const declFontSz = Math.min(10, bodyFontSize + 0.5);
            const declLineH = Math.max(4.1, declFontSz * 0.46);
            doc.setFont(bodyFont, 'italic');
            doc.setFontSize(declFontSz);
            const declLines = splitTextSafe(doc, opts.declarationText || DEFAULT_DECLARATION, contentWidth - 10);
            const declBoxHeight = Math.max(14, declLines.length * declLineH + 5);

            if (y + 7 + declBoxHeight > safeContentBottom) {
                doc.addPage();
                drawPageDecorations();
                y = margin;
            }

            y = drawSectionHeader(opts.sectionDeclarationTitle || 'DECLARATION', y);
            doc.setFont(bodyFont, 'italic');
            doc.setFontSize(declFontSz);
            doc.setDrawColor(...borderRgb);
            doc.setFillColor(249, 249, 249);
            doc.rect(margin, y, contentWidth, declBoxHeight, 'FD');
            doc.setTextColor(51, 51, 51);
            doc.text(declLines, margin + 5, y + 5.8);
            y += declBoxHeight;
        }

        // 5. Signatures (anchored cleanly at the bottom just above the footer line)
        if (opts.showSignatures !== false) {
            const sigWidth = Math.min(45, (contentWidth - 20) / 3);
            const sigSpacing = (contentWidth - (sigWidth * 3)) / 2;
            const minGapAfterDecl = opts.showSignature !== false ? 15 : 10;

            if (y + minGapAfterDecl > bottomSigLineY) {
                doc.addPage();
                drawPageDecorations();
            }
            y = bottomSigLineY;

            let authSignatureB64 = null;
            if (opts.showSignature !== false) {
                if (opts.customSignatureDataUrl) {
                    authSignatureB64 = opts.customSignatureDataUrl;
                } else {
                    authSignatureB64 = await this.getBase64ImageFromUrl('Authorized Signature.jpg');
                    if (!authSignatureB64) {
                        authSignatureB64 = await this.getBase64ImageFromUrl('Director.jpeg');
                    }
                }
            }

            let sigX = margin;
            doc.setDrawColor(51, 51, 51);
            doc.setLineWidth(0.3);
            doc.setTextColor(51, 51, 51);
            doc.setFont(bodyFont, 'normal');

            const drawSigLabel = (txt, centerX) => {
                fitFontSizeToWidth(doc, txt, sigWidth + 4, 9, 6.2);
                doc.text(txt, centerX, y + 5, { align: 'center' });
            };

            doc.line(sigX, y, sigX + sigWidth, y);
            drawSigLabel(opts.sigLabel1 || 'Parents Signature', sigX + sigWidth / 2);

            sigX += sigWidth + sigSpacing;
            doc.line(sigX, y, sigX + sigWidth, y);
            drawSigLabel(opts.sigLabel2 || 'Student Signature', sigX + sigWidth / 2);

            sigX += sigWidth + sigSpacing;
            if (authSignatureB64) {
                const imgW = clampNumber(opts.sigImgWidth, 12, 95, 45);
                const imgH = clampNumber(opts.sigImgHeight, 5, 50, 14);
                const offX = clampNumber(opts.sigOffsetX, -140, 60, 0);
                const offY = clampNumber(opts.sigOffsetY, -140, 45, 0);
                const rawImgX = sigX + (sigWidth - imgW) / 2 + offX;
                const rawImgY = y - imgH + offY;
                const clampedImgX = Math.max(2, Math.min(pageWidth - imgW - 2, rawImgX));
                const clampedImgY = Math.max(2, Math.min(pageHeight - imgH - 2, rawImgY));
                doc.addImage(authSignatureB64, this.getImageFormat(authSignatureB64), clampedImgX, clampedImgY, imgW, imgH);
            }
            doc.line(sigX, y, sigX + sigWidth, y);
            drawSigLabel(opts.sigLabel3 || 'Authorized Signature', sigX + sigWidth / 2);
        }

        // 6. Footer & QR Code (on last page, guaranteed clean fit)
        doc.setDrawColor(...borderRgb);
        doc.line(margin, footerY, pageWidth - margin, footerY);

        const now = new Date();
        doc.setTextColor(102, 102, 102);
        doc.setFont(bodyFont, 'normal');
        const footerText = opts.showFooterTimestamp !== false
            ? `Generated on: ${now.toLocaleDateString()} ${now.toLocaleTimeString()} | ${opts.footerDomain || 'rntechraiyam.com'}`
            : (opts.footerDomain || 'rntechraiyam.com');
        fitFontSizeToWidth(doc, footerText, contentWidth, 9, 6.2);
        doc.text(footerText, pageWidth / 2, footerY + 10, { align: 'center' });

        return new Promise((resolve) => {
            if (opts.showQrCode !== false && typeof window.QRCode !== 'undefined') {
                const tempQrDiv = document.createElement('div');
                tempQrDiv.style.position = 'fixed';
                tempQrDiv.style.left = '-9999px';
                tempQrDiv.style.top = '-9999px';
                document.body.appendChild(tempQrDiv);

                try {
                    new window.QRCode(tempQrDiv, {
                        text: `RN-TECH Computer Academy\nAdmission Registration Form\nRegistration No: ${registrationNo}\nStudent ID: ${studentId}\nWebsite: rntechraiyam.com`,
                        width: 80,
                        height: 80,
                        colorDark: "#000000",
                        colorLight: "#ffffff",
                        correctLevel: window.QRCode.CorrectLevel.L
                    });
                } catch (qrInitErr) {
                    console.error('[PDF QR] QRCode init failed:', qrInitErr);
                }

                const finalizeWithQr = (attempt = 0) => {
                    const canvas = tempQrDiv.querySelector('canvas');
                    const imgEl = tempQrDiv.querySelector('img');
                    const qrDataUrl = canvas
                        ? canvas.toDataURL('image/png')
                        : (imgEl && imgEl.src && imgEl.src.startsWith('data:image/') ? imgEl.src : null);

                    if (!qrDataUrl && attempt === 0) {
                        setTimeout(() => finalizeWithQr(1), 100);
                        return;
                    }

                    if (qrDataUrl) {
                        try {
                            const qrSize = 20;
                            const defaultQrY = opts.showSignatures !== false
                                ? (bottomSigLineY - qrSize - 4)
                                : (footerY - qrSize - 5);
                            const qrOffX = clampNumber(opts.qrOffsetX, -140, 170, 0);
                            const qrOffY = clampNumber(opts.qrOffsetY, -250, 100, 0);
                            const qrX = Number.isFinite(margin + qrOffX)
                                ? Math.max(margin, Math.min(pageWidth - margin - qrSize, margin + qrOffX))
                                : margin;
                            const qrY = Number.isFinite(defaultQrY + qrOffY)
                                ? Math.max(margin, Math.min(pageHeight - margin - qrSize, defaultQrY + qrOffY))
                                : Math.max(margin, defaultQrY);
                            doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
                        } catch (addImgErr) {
                            console.error('[PDF QR] doc.addImage failed:', addImgErr, {
                                showQrCode: opts.showQrCode,
                                qrOffsetX: opts.qrOffsetX,
                                qrOffsetY: opts.qrOffsetY
                            });
                        }
                    } else {
                        console.warn('[PDF QR] No QR image/canvas generated', {
                            showQrCode: opts.showQrCode,
                            hasQRCode: typeof window.QRCode !== 'undefined',
                            html: tempQrDiv.innerHTML
                        });
                    }

                    if (tempQrDiv.parentNode) {
                        tempQrDiv.parentNode.removeChild(tempQrDiv);
                    }
                    const blob = doc.output('blob');
                    resolve({
                        blobUrl: URL.createObjectURL(blob),
                        doc: doc
                    });
                };

                setTimeout(() => finalizeWithQr(0), 80);
            } else {
                if (opts.showQrCode !== false) {
                    console.warn('[PDF QR] Skipped because window.QRCode is undefined', {
                        showQrCode: opts.showQrCode,
                        hasQRCode: typeof window.QRCode !== 'undefined'
                    });
                }
                const blob = doc.output('blob');
                resolve({
                    blobUrl: URL.createObjectURL(blob),
                    doc: doc
                });
            }
        });
    },

    /**
     * Public alias for general generating
     */
    async generateRegistrationPDF(studentData, registrationNo, studentId, customOptions = {}) {
        return this.generateBlob(registrationNo, studentId, studentData, customOptions);
    },

    /**
     * Open Registration PDF in the Split-Screen Live Editor & Preview Modal
     */
    async previewRegistrationPDF(studentData, registrationNo, studentId) {
        await this.loadGlobalDesign(true);
        const result = await this.generateBlob(registrationNo, studentId, studentData, { _skipRemoteLoad: true });
        if (result && result.blobUrl) {
            this.showPdfModal(result.blobUrl, {
                studentData: { ...(studentData || {}) },
                registrationNo: registrationNo || '',
                studentId: studentId || '',
                doc: result.doc,
                initialTab: 'data',
                mode: 'student'
            });
        }
    },

    /**
     * Open Global PDF Design & Layout Editor (Demo Form Preview — no real student data)
     */
    async openGlobalDesignEditor() {
        await this.loadGlobalDesign(true);
        const demoStudent = {
            student_name: 'Demo Student Name',
            father_name: 'Demo Father Name',
            gender: 'Male',
            dob: '2003-02-05',
            mobile: '7050289929',
            state: 'Bihar',
            district: 'Madhubani',
            address: 'Demo Address, Main Road, Raiyam, Madhubani - 847231',
            admission_year: String(new Date().getFullYear()),
            date_of_admission: new Date().toISOString().split('T')[0],
            status: 'Confirmed',
            course: 'ADCA (Advance Diploma in Computer Application)',
            course_category: 'Diploma Course',
            course_duration: '12 Months',
            net_fee: '6000',
            profile_photo_url: '',
            _isDemoPhoto: true
        };
        const regNo = 'RNTECH-DEMO-0001';
        const stuId = 'RNTS260000';

        const result = await this.generateBlob(regNo, stuId, demoStudent, { _skipRemoteLoad: true });
        if (result && result.blobUrl) {
            this.showPdfModal(result.blobUrl, {
                studentData: demoStudent,
                registrationNo: regNo,
                studentId: stuId,
                doc: result.doc,
                initialTab: 'design',
                mode: 'global'
            });
        }
    },

    /**
     * Download Registration PDF
     */
    async downloadRegistrationPDF(studentData, registrationNo, studentId) {
        const result = await this.generateBlob(registrationNo, studentId, studentData);
        if (result && result.doc) {
            result.doc.save(`RNTECH_Registration_${registrationNo}.pdf`);
        }
    },

    /**
     * Print Registration PDF
     */
    async printRegistrationPDF(studentData, registrationNo, studentId) {
        const result = await this.generateBlob(registrationNo, studentId, studentData);
        if (result && result.blobUrl) {
            this._printBlobUrl(result.blobUrl);
        }
    },

    _printBlobUrl(blobUrl) {
        const printIframe = document.createElement('iframe');
        printIframe.style.position = 'absolute';
        printIframe.style.top = '-1000px';
        printIframe.style.left = '-1000px';
        printIframe.src = blobUrl;
        document.body.appendChild(printIframe);
        printIframe.onload = () => {
            printIframe.contentWindow.focus();
            printIframe.contentWindow.print();
            setTimeout(() => {
                if (printIframe.parentNode) {
                    printIframe.parentNode.removeChild(printIframe);
                }
            }, 2000);
        };
    },

    _injectModalStyles() {
        if (document.getElementById('pdf-live-editor-styles')) return;
        const style = document.createElement('style');
        style.id = 'pdf-live-editor-styles';
        style.textContent = `
            #pdfPreviewModal {
                position: fixed;
                inset: 0;
                background: rgba(6, 10, 22, 0.86);
                backdrop-filter: blur(8px);
                display: none;
                align-items: center;
                justify-content: center;
                z-index: 999999;
                padding: 16px;
                box-sizing: border-box;
                font-family: 'Inter', 'Poppins', system-ui, -apple-system, sans-serif;
            }
            #pdfPreviewModal .pdf-modal-shell {
                width: 100%;
                max-width: 1460px;
                height: 92vh;
                background: #0d1324;
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 14px;
                overflow: hidden;
                display: flex;
                flex-direction: column;
                box-shadow: 0 28px 70px rgba(0, 0, 0, 0.7);
            }
            #pdfPreviewModal .pdf-modal-header {
                padding: 12px 18px;
                background: linear-gradient(90deg, #111931 0%, #151f3b 100%);
                color: #f8fafc;
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                flex-wrap: wrap;
            }
            #pdfPreviewModal .pdf-header-left {
                display: flex;
                align-items: center;
                gap: 10px;
                flex-wrap: wrap;
            }
            #pdfPreviewModal .pdf-header-title {
                margin: 0;
                font-size: 1.05rem;
                font-weight: 600;
                letter-spacing: 0.2px;
            }
            #pdfPreviewModal .pdf-sync-badge {
                font-size: 0.75rem;
                padding: 3px 9px;
                border-radius: 999px;
                background: rgba(0, 242, 255, 0.12);
                color: #00f2ff;
                border: 1px solid rgba(0, 242, 255, 0.3);
                font-weight: 500;
            }
            #pdfPreviewModal .pdf-sync-badge.updating {
                background: rgba(250, 204, 21, 0.15);
                color: #facc15;
                border-color: rgba(250, 204, 21, 0.35);
            }
            #pdfPreviewModal .pdf-header-actions {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            #pdfPreviewModal .pdf-btn {
                border: 1px solid rgba(255, 255, 255, 0.16);
                background: rgba(255, 255, 255, 0.06);
                color: #e2e8f0;
                padding: 7px 12px;
                border-radius: 8px;
                font-size: 0.82rem;
                font-weight: 500;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                transition: all 0.15s ease;
            }
            #pdfPreviewModal .pdf-btn:hover {
                background: rgba(255, 255, 255, 0.14);
                border-color: rgba(255, 255, 255, 0.3);
            }
            #pdfPreviewModal .pdf-btn-primary {
                background: #00d4ff;
                color: #061224;
                border-color: #00d4ff;
                font-weight: 600;
            }
            #pdfPreviewModal .pdf-btn-primary:hover {
                background: #38e1ff;
                border-color: #38e1ff;
            }
            #pdfPreviewModal .pdf-btn-success {
                background: rgba(16, 185, 129, 0.16);
                color: #34d399;
                border-color: rgba(16, 185, 129, 0.4);
            }
            #pdfPreviewModal .pdf-btn-success:hover {
                background: rgba(16, 185, 129, 0.28);
            }
            #pdfPreviewModal .pdf-btn-close {
                background: transparent;
                border: none;
                color: #94a3b8;
                font-size: 1.55rem;
                line-height: 1;
                padding: 2px 8px;
                cursor: pointer;
            }
            #pdfPreviewModal .pdf-btn-close:hover {
                color: #fff;
            }
            #pdfPreviewModal .pdf-mobile-tabs {
                display: none;
                background: #0b1020;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                padding: 6px 12px;
                gap: 8px;
            }
            #pdfPreviewModal .pdf-mobile-tab {
                flex: 1;
                padding: 8px;
                border-radius: 8px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                background: transparent;
                color: #94a3b8;
                font-size: 0.85rem;
                font-weight: 500;
                cursor: pointer;
            }
            #pdfPreviewModal .pdf-mobile-tab.active {
                background: rgba(0, 242, 255, 0.14);
                color: #00f2ff;
                border-color: rgba(0, 242, 255, 0.4);
            }
            #pdfPreviewModal .pdf-modal-body {
                flex: 1;
                min-height: 0;
                display: flex;
            }
            #pdfPreviewModal .pdf-editor-pane {
                width: 420px;
                min-width: 350px;
                max-width: 460px;
                background: #0b1020;
                border-right: 1px solid rgba(255, 255, 255, 0.1);
                overflow-y: auto;
                padding: 12px 16px 24px;
                box-sizing: border-box;
                color: #e2e8f0;
            }
            #pdfPreviewModal .pdf-pane-tabs {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 8px;
                margin-bottom: 12px;
                position: sticky;
                top: 0;
                background: #0b1020;
                padding: 2px 0 8px;
                z-index: 5;
            }
            #pdfPreviewModal .pdf-pane-tab {
                padding: 9px 10px;
                border-radius: 9px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                background: rgba(255, 255, 255, 0.04);
                color: #94a3b8;
                font-size: 0.82rem;
                font-weight: 600;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                transition: all 0.15s ease;
            }
            #pdfPreviewModal .pdf-pane-tab.active {
                background: rgba(0, 242, 255, 0.14);
                color: #00f2ff;
                border-color: rgba(0, 242, 255, 0.45);
            }
            #pdfPreviewModal .pdf-tab-panel {
                display: none;
            }
            #pdfPreviewModal .pdf-tab-panel.active {
                display: block;
            }
            #pdfPreviewModal .pdf-editor-note {
                font-size: 0.76rem;
                color: #94a3b8;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 8px 10px;
                margin-bottom: 12px;
                line-height: 1.4;
            }
            #pdfPreviewModal .pdf-section {
                margin-bottom: 12px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.02);
                overflow: hidden;
            }
            #pdfPreviewModal .pdf-section-summary {
                padding: 10px 12px;
                font-size: 0.78rem;
                font-weight: 600;
                text-transform: uppercase;
                letter-spacing: 0.6px;
                color: #00f2ff;
                background: rgba(0, 242, 255, 0.05);
                cursor: pointer;
                user-select: none;
                list-style: none;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            #pdfPreviewModal .pdf-section-grid {
                padding: 12px;
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 10px;
            }
            #pdfPreviewModal .pdf-field {
                display: flex;
                flex-direction: column;
                gap: 4px;
            }
            #pdfPreviewModal .pdf-field.full {
                grid-column: 1 / -1;
            }
            #pdfPreviewModal .pdf-field label:not(.pdf-checkbox-row) {
                font-size: 0.73rem;
                color: #94a3b8;
                font-weight: 500;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            #pdfPreviewModal .pdf-range-val {
                color: #00f2ff;
                font-weight: 600;
                font-size: 0.72rem;
            }
            #pdfPreviewModal .pdf-field input,
            #pdfPreviewModal .pdf-field select,
            #pdfPreviewModal .pdf-field textarea {
                width: 100%;
                box-sizing: border-box;
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 7px;
                color: #f8fafc;
                padding: 7px 9px;
                font-size: 0.83rem;
                font-family: inherit;
                outline: none;
                transition: border-color 0.15s ease, background 0.15s ease;
            }
            #pdfPreviewModal .pdf-field input[type="color"] {
                padding: 3px;
                height: 34px;
                cursor: pointer;
            }
            #pdfPreviewModal .pdf-field input[type="range"] {
                padding: 0;
                accent-color: #00f2ff;
                background: transparent;
                border: none;
            }
            #pdfPreviewModal .pdf-field input:focus,
            #pdfPreviewModal .pdf-field select:focus,
            #pdfPreviewModal .pdf-field textarea:focus {
                border-color: #00f2ff;
                background: rgba(255, 255, 255, 0.08);
            }
            #pdfPreviewModal .pdf-field select option,
            #pdfPreviewModal .pdf-field select optgroup {
                background: #0f172a;
                color: #f8fafc;
            }
            #pdfPreviewModal .pdf-cselect {
                position: relative;
                width: 100%;
            }
            #pdfPreviewModal .pdf-cselect-trigger {
                width: 100%;
                box-sizing: border-box;
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 8px;
                color: #f8fafc;
                padding: 8px 11px;
                font-size: 0.83rem;
                font-family: inherit;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                cursor: pointer;
                text-align: left;
                transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
            }
            #pdfPreviewModal .pdf-cselect-trigger:hover {
                background: rgba(255, 255, 255, 0.08);
                border-color: rgba(0, 242, 255, 0.35);
            }
            #pdfPreviewModal .pdf-cselect.open .pdf-cselect-trigger,
            #pdfPreviewModal .pdf-cselect-trigger:focus {
                outline: none;
                border-color: #00f2ff;
                background: rgba(0, 242, 255, 0.07);
                box-shadow: 0 0 0 2px rgba(0, 242, 255, 0.15);
            }
            #pdfPreviewModal .pdf-cselect-label {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            #pdfPreviewModal .pdf-cselect-chevron {
                color: #00f2ff;
                font-size: 0.72rem;
                transition: transform 0.18s ease;
                flex-shrink: 0;
            }
            #pdfPreviewModal .pdf-cselect.open .pdf-cselect-chevron {
                transform: rotate(180deg);
            }
            .pdf-cselect-portal {
                position: fixed;
                z-index: 1000005;
                background: rgba(11, 17, 34, 0.98);
                backdrop-filter: blur(14px);
                border: 1px solid rgba(0, 242, 255, 0.35);
                border-radius: 10px;
                box-shadow: 0 18px 44px rgba(0, 0, 0, 0.78), 0 0 22px rgba(0, 242, 255, 0.1);
                overflow-y: auto;
                padding: 5px;
                box-sizing: border-box;
                font-family: 'Inter', 'Poppins', system-ui, -apple-system, sans-serif;
            }
            .pdf-cselect-portal::-webkit-scrollbar {
                width: 6px;
            }
            .pdf-cselect-portal::-webkit-scrollbar-thumb {
                background: rgba(0, 242, 255, 0.32);
                border-radius: 999px;
            }
            .pdf-cselect-group {
                font-size: 0.68rem;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 0.75px;
                color: #00f2ff;
                background: rgba(0, 242, 255, 0.08);
                padding: 6px 10px;
                margin: 4px 2px 3px;
                border-radius: 6px;
            }
            .pdf-cselect-group:first-child {
                margin-top: 2px;
            }
            .pdf-cselect-option {
                width: 100%;
                border: none;
                background: transparent;
                color: #e2e8f0;
                padding: 8px 10px;
                border-radius: 7px;
                font-size: 0.82rem;
                font-family: inherit;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                cursor: pointer;
                text-align: left;
                transition: background 0.12s ease, color 0.12s ease;
            }
            .pdf-cselect-option:hover {
                background: rgba(0, 242, 255, 0.13);
                color: #ffffff;
            }
            .pdf-cselect-option.selected {
                background: rgba(0, 242, 255, 0.2);
                color: #00f2ff;
                font-weight: 600;
            }
            .pdf-cselect-check {
                font-size: 0.72rem;
                color: #00f2ff;
                opacity: 0;
                flex-shrink: 0;
            }
            .pdf-cselect-option.selected .pdf-cselect-check {
                opacity: 1;
            }
            #pdfPreviewModal .pdf-field textarea {
                resize: vertical;
                min-height: 54px;
            }
            #pdfPreviewModal .pdf-field label.pdf-checkbox-row,
            #pdfPreviewModal .pdf-checkbox-row {
                display: flex;
                align-items: center;
                justify-content: flex-start;
                gap: 8px;
                font-size: 0.8rem;
                font-weight: 500;
                color: #cbd5e1;
                cursor: pointer;
                padding: 3px 0;
                user-select: none;
            }
            #pdfPreviewModal .pdf-checkbox-row input {
                width: 15px;
                height: 15px;
                padding: 0;
                margin: 0;
                flex-shrink: 0;
                accent-color: #00f2ff;
                cursor: pointer;
            }
            #pdfPreviewModal .pdf-preset-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 8px;
            }
            #pdfPreviewModal .pdf-preset-btn {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 7px 10px;
                border-radius: 8px;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: rgba(255, 255, 255, 0.04);
                color: #e2e8f0;
                font-size: 0.78rem;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.15s ease;
            }
            #pdfPreviewModal .pdf-preset-btn:hover {
                border-color: #00f2ff;
                background: rgba(0, 242, 255, 0.08);
            }
            #pdfPreviewModal .pdf-preset-swatch {
                width: 14px;
                height: 14px;
                border-radius: 4px;
                flex-shrink: 0;
                border: 1px solid rgba(255, 255, 255, 0.3);
            }
            #pdfPreviewModal .pdf-design-actions {
                display: flex;
                gap: 8px;
                margin-top: 8px;
            }
            #pdfPreviewModal .pdf-design-actions .pdf-btn {
                flex: 1;
                justify-content: center;
            }
            #pdfPreviewModal .pdf-photo-actions {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            #pdfPreviewModal .pdf-sig-preview-box {
                background: #ffffff;
                border: 1px dashed rgba(0, 242, 255, 0.4);
                border-radius: 8px;
                padding: 8px;
                display: flex;
                align-items: center;
                justify-content: center;
                min-height: 58px;
                margin-bottom: 6px;
            }
            #pdfPreviewModal .pdf-sig-preview-box img {
                max-width: 100%;
                max-height: 54px;
                object-fit: contain;
                display: block;
            }
            #pdfPreviewModal .pdf-sig-dpad-wrap {
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 14px;
                background: rgba(255, 255, 255, 0.03);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 9px;
                padding: 10px 12px;
            }
            #pdfPreviewModal .pdf-sig-dpad {
                display: grid;
                grid-template-columns: repeat(3, 34px);
                grid-template-rows: repeat(3, 32px);
                gap: 5px;
                flex-shrink: 0;
            }
            #pdfPreviewModal .pdf-dpad-btn {
                width: 34px;
                height: 32px;
                min-width: 0;
                min-height: 0;
                padding: 0;
                margin: 0;
                box-sizing: border-box;
                line-height: 1;
                border: 1px solid rgba(0, 242, 255, 0.25);
                background: rgba(0, 242, 255, 0.08);
                color: #00f2ff;
                border-radius: 6px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 0.8rem;
                transition: all 0.14s ease;
            }
            #pdfPreviewModal .pdf-dpad-btn:hover {
                background: rgba(0, 242, 255, 0.22);
                border-color: #00f2ff;
                color: #ffffff;
            }
            #pdfPreviewModal .pdf-dpad-btn.center {
                background: rgba(255, 255, 255, 0.06);
                border-color: rgba(255, 255, 255, 0.16);
                color: #cbd5e1;
                font-size: 0.72rem;
            }
            #pdfPreviewModal .pdf-dpad-btn.center:hover {
                border-color: #00f2ff;
                color: #00f2ff;
            }
            #pdfPreviewModal .pdf-sig-coords {
                flex: 1 1 160px;
                min-width: 0;
                display: flex;
                flex-direction: column;
                gap: 7px;
                font-size: 0.75rem;
                color: #94a3b8;
            }
            #pdfPreviewModal .pdf-sig-step-row {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 6px;
            }
            #pdfPreviewModal .pdf-step-chip {
                border: 1px solid rgba(255, 255, 255, 0.16);
                background: rgba(255, 255, 255, 0.04);
                color: #94a3b8;
                border-radius: 5px;
                padding: 3px 8px;
                margin: 0;
                min-width: 0;
                line-height: 1.2;
                font-size: 0.7rem;
                cursor: pointer;
            }
            #pdfPreviewModal .pdf-step-chip.active {
                background: rgba(0, 242, 255, 0.18);
                border-color: #00f2ff;
                color: #00f2ff;
                font-weight: 600;
            }
            #pdfPreviewModal .pdf-preview-pane {
                position: relative;
                flex: 1;
                background: #1e2436;
                display: flex;
                flex-direction: column;
                min-width: 0;
                min-height: 0;
                overflow: hidden;
                contain: layout size style;
            }
            #pdfPreviewModal #pdfPreviewIframe {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                border: none;
                background: #323639;
            }
            @media (max-width: 920px) {
                #pdfPreviewModal {
                    padding: 8px;
                }
                #pdfPreviewModal .pdf-modal-shell {
                    height: 95vh;
                    height: 95dvh;
                }
                #pdfPreviewModal .pdf-modal-header {
                    padding: 10px 12px;
                    gap: 8px;
                }
                #pdfPreviewModal .pdf-header-left {
                    width: 100%;
                    padding-right: 32px;
                }
                #pdfPreviewModal .pdf-btn-close {
                    position: absolute;
                    top: 8px;
                    right: 10px;
                }
                #pdfPreviewModal .pdf-modal-shell {
                    position: relative;
                }
                #pdfPreviewModal .pdf-header-actions {
                    width: 100%;
                    gap: 6px;
                }
                #pdfPreviewModal .pdf-header-actions .pdf-btn {
                    padding: 6px 10px;
                    font-size: 0.76rem;
                    flex: 1 1 auto;
                    justify-content: center;
                }
                #pdfPreviewModal .pdf-mobile-tabs {
                    display: flex;
                }
                #pdfPreviewModal .pdf-editor-pane {
                    width: 100%;
                    max-width: none;
                    min-width: 0;
                    border-right: none;
                    flex: 1;
                    min-height: 0;
                }
                #pdfPreviewModal .pdf-modal-body.tab-preview .pdf-editor-pane {
                    display: none !important;
                }
                #pdfPreviewModal .pdf-modal-body.tab-preview .pdf-preview-pane {
                    display: flex !important;
                    width: 100%;
                    height: 100%;
                }
                #pdfPreviewModal .pdf-modal-body.tab-edit .pdf-preview-pane {
                    display: none !important;
                }
            }
            @media (max-width: 560px) {
                #pdfPreviewModal {
                    padding: 0;
                }
                #pdfPreviewModal .pdf-modal-shell {
                    height: 100vh;
                    height: 100dvh;
                    border-radius: 0;
                    border: none;
                }
                #pdfPreviewModal .pdf-section-grid {
                    grid-template-columns: 1fr;
                }
                #pdfPreviewModal .pdf-design-actions {
                    flex-direction: column;
                }
            }
        `;
        document.head.appendChild(style);
    },

    _buildEditorFieldsHtml(state) {
        const d = state.studentData;
        const o = state.customOptions;
        const isGlobalMode = state.mode === 'global';

        const presetButtonsHtml = Object.entries(THEME_PRESETS).map(([key, preset]) => `
            <button type="button" class="pdf-preset-btn" data-pdf-preset="${key}">
                <span class="pdf-preset-swatch" style="background: ${preset.primaryColor};"></span>
                ${preset.label}
            </button>
        `).join('');

        if (!isGlobalMode) {
            return `
                <div class="pdf-editor-note">
                    Edits made here apply only to this student's preview, print, and PDF download (database records remain unchanged).
                </div>

                <details class="pdf-section">
                    <summary class="pdf-section-summary">Admission Details <span>&#9662;</span></summary>
                    <div class="pdf-section-grid">
                        <div class="pdf-field">
                            <label for="pdfEditRegNo">Registration No</label>
                            <input id="pdfEditRegNo" data-pdf-scope="meta" data-pdf-key="registrationNo" type="text" value="${escapeAttr(state.registrationNo)}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditStudentId">Student ID</label>
                            <input id="pdfEditStudentId" data-pdf-scope="meta" data-pdf-key="studentId" type="text" value="${escapeAttr(state.studentId)}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditAdmYear">Admission Year</label>
                            <input id="pdfEditAdmYear" data-pdf-scope="student" data-pdf-key="admission_year" type="text" value="${escapeAttr(d.admission_year)}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditAdmDate">Admission Date</label>
                            <input id="pdfEditAdmDate" data-pdf-scope="student" data-pdf-key="date_of_admission" type="date" value="${escapeAttr(toDateInputValue(d.date_of_admission))}">
                        </div>
                        <div class="pdf-field full">
                            <label for="pdfEditStatus">Status</label>
                            <input id="pdfEditStatus" list="pdfStatusOptions" data-pdf-scope="student" data-pdf-key="status" type="text" value="${escapeAttr(d.status || 'Confirmed')}">
                            <datalist id="pdfStatusOptions">
                                <option value="Confirmed"></option>
                                <option value="Pending"></option>
                                <option value="Active"></option>
                                <option value="On Hold"></option>
                                <option value="Cancelled"></option>
                            </datalist>
                        </div>
                    </div>
                </details>

                <details class="pdf-section">
                    <summary class="pdf-section-summary">Student Details <span>&#9662;</span></summary>
                    <div class="pdf-section-grid">
                        <div class="pdf-field full">
                            <label for="pdfEditName">Student Name</label>
                            <input id="pdfEditName" data-pdf-scope="student" data-pdf-key="student_name" type="text" value="${escapeAttr(d.student_name)}">
                        </div>
                        <div class="pdf-field full">
                            <label for="pdfEditFather">Father's Name</label>
                            <input id="pdfEditFather" data-pdf-scope="student" data-pdf-key="father_name" type="text" value="${escapeAttr(d.father_name)}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditGender">Gender</label>
                            <select id="pdfEditGender" data-pdf-scope="student" data-pdf-key="gender">
                                <option value="" ${!d.gender ? 'selected' : ''}>Select</option>
                                <option value="Male" ${d.gender === 'Male' ? 'selected' : ''}>Male</option>
                                <option value="Female" ${d.gender === 'Female' ? 'selected' : ''}>Female</option>
                                <option value="Other" ${d.gender === 'Other' ? 'selected' : ''}>Other</option>
                            </select>
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditDob">Date of Birth</label>
                            <input id="pdfEditDob" data-pdf-scope="student" data-pdf-key="dob" type="date" value="${escapeAttr(toDateInputValue(d.dob))}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditMobile">Mobile Number</label>
                            <input id="pdfEditMobile" data-pdf-scope="student" data-pdf-key="mobile" type="text" value="${escapeAttr(d.mobile)}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditState">State</label>
                            <input id="pdfEditState" data-pdf-scope="student" data-pdf-key="state" type="text" value="${escapeAttr(d.state)}">
                        </div>
                        <div class="pdf-field full">
                            <label for="pdfEditDistrict">District</label>
                            <input id="pdfEditDistrict" data-pdf-scope="student" data-pdf-key="district" type="text" value="${escapeAttr(d.district)}">
                        </div>
                        <div class="pdf-field full">
                            <label for="pdfEditAddress">Address</label>
                            <textarea id="pdfEditAddress" data-pdf-scope="student" data-pdf-key="address">${escapeAttr(d.address)}</textarea>
                        </div>
                        <div class="pdf-field full">
                            <label for="pdfEditPhotoFile">Change Photo (Optional)</label>
                            <div class="pdf-photo-actions">
                                <input id="pdfEditPhotoFile" type="file" accept="image/*" style="flex:1;">
                                <button type="button" class="pdf-btn" id="pdfClearPhotoBtn">Remove</button>
                            </div>
                        </div>
                    </div>
                </details>

                <details class="pdf-section">
                    <summary class="pdf-section-summary">Course Details <span>&#9662;</span></summary>
                    <div class="pdf-section-grid">
                        <div class="pdf-field full">
                            <label for="pdfEditCourse">Course Name</label>
                            <input id="pdfEditCourse" data-pdf-scope="student" data-pdf-key="course" type="text" value="${escapeAttr(d.course)}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditCategory">Category</label>
                            <input id="pdfEditCategory" data-pdf-scope="student" data-pdf-key="course_category" type="text" value="${escapeAttr(d.course_category)}">
                        </div>
                        <div class="pdf-field">
                            <label for="pdfEditDuration">Duration</label>
                            <input id="pdfEditDuration" data-pdf-scope="student" data-pdf-key="course_duration" type="text" value="${escapeAttr(d.course_duration)}">
                        </div>
                        <div class="pdf-field full">
                            <label for="pdfEditFee">Total Fee (Rs.)</label>
                            <input id="pdfEditFee" data-pdf-scope="student" data-pdf-key="net_fee" type="text" value="${escapeAttr(d.net_fee)}">
                        </div>
                    </div>
                </details>
            `;
        }

        return `
            <div class="pdf-editor-note">
                Customize the registration form layout with a live demo preview. Saving updates the design across all student PDFs and the public registration portal.
                <div class="pdf-design-actions">
                    <button type="button" class="pdf-btn pdf-btn-success" id="pdfSaveDesignBtn"><i class="fas fa-save"></i> Save Global Design</button>
                    <button type="button" class="pdf-btn" id="pdfFactoryDesignBtn"><i class="fas fa-broom"></i> Factory Reset</button>
                </div>
                <div id="pdfDesignSaveStatus" style="margin-top: 6px; font-size: 0.74rem; line-height: 1.35;"></div>
            </div>

            <details class="pdf-section">
                <summary class="pdf-section-summary">Theme Presets &amp; Colors <span>&#9662;</span></summary>
                <div class="pdf-section-grid">
                    <div class="pdf-field full">
                        <label>Quick Themes</label>
                        <div class="pdf-preset-grid">
                            ${presetButtonsHtml}
                        </div>
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignPrimary">Primary Color</label>
                        <input id="pdfDesignPrimary" data-pdf-scope="options" data-pdf-key="primaryColor" type="color" value="${escapeAttr(o.primaryColor)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignSectionBg">Section Header</label>
                        <input id="pdfDesignSectionBg" data-pdf-scope="options" data-pdf-key="sectionBgColor" type="color" value="${escapeAttr(o.sectionBgColor)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignAccentBg">Title Box Tint</label>
                        <input id="pdfDesignAccentBg" data-pdf-scope="options" data-pdf-key="accentBgColor" type="color" value="${escapeAttr(o.accentBgColor)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignBorder">Table Border</label>
                        <input id="pdfDesignBorder" data-pdf-scope="options" data-pdf-key="borderColor" type="color" value="${escapeAttr(o.borderColor)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignLabelColor">Label Text</label>
                        <input id="pdfDesignLabelColor" data-pdf-scope="options" data-pdf-key="labelColor" type="color" value="${escapeAttr(o.labelColor)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignValueColor">Value Text</label>
                        <input id="pdfDesignValueColor" data-pdf-scope="options" data-pdf-key="valueColor" type="color" value="${escapeAttr(o.valueColor)}">
                    </div>
                </div>
            </details>

            <details class="pdf-section">
                <summary class="pdf-section-summary">Typography &amp; Spacing <span>&#9662;</span></summary>
                <div class="pdf-section-grid">
                    <div class="pdf-field full">
                        <label for="pdfDesignFont">Font Style (${Object.keys(FONT_CATALOG).length} Styles)</label>
                        <select id="pdfDesignFont" data-pdf-scope="options" data-pdf-key="fontFamily">
                            <optgroup label="Standard &amp; Paired Styles">
                                ${Object.entries(FONT_CATALOG).filter(([, v]) => v.group === 'standard').map(([k, v]) =>
                                    `<option value="${k}" ${o.fontFamily === k ? 'selected' : ''}>${v.label}</option>`
                                ).join('')}
                            </optgroup>
                            <optgroup label="Modern Google Fonts">
                                ${Object.entries(FONT_CATALOG).filter(([, v]) => v.group === 'web').map(([k, v]) =>
                                    `<option value="${k}" ${o.fontFamily === k ? 'selected' : ''}>${v.label}</option>`
                                ).join('')}
                            </optgroup>
                        </select>
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignTitleSize">Title Size <span class="pdf-range-val" data-range-for="titleFontSize">${o.titleFontSize}pt</span></label>
                        <input id="pdfDesignTitleSize" data-pdf-scope="options" data-pdf-key="titleFontSize" type="range" min="16" max="26" step="1" value="${escapeAttr(o.titleFontSize)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignBodySize">Table Font <span class="pdf-range-val" data-range-for="bodyFontSize">${o.bodyFontSize}pt</span></label>
                        <input id="pdfDesignBodySize" data-pdf-scope="options" data-pdf-key="bodyFontSize" type="range" min="8" max="11" step="0.5" value="${escapeAttr(o.bodyFontSize)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignMargin">Page Margin <span class="pdf-range-val" data-range-for="margin">${o.margin}mm</span></label>
                        <input id="pdfDesignMargin" data-pdf-scope="options" data-pdf-key="margin" type="range" min="10" max="22" step="1" value="${escapeAttr(o.margin)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignRowH">Row Height <span class="pdf-range-val" data-range-for="rowMinHeight">${o.rowMinHeight}mm</span></label>
                        <input id="pdfDesignRowH" data-pdf-scope="options" data-pdf-key="rowMinHeight" type="range" min="6" max="11" step="0.5" value="${escapeAttr(o.rowMinHeight)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignGap">Section Gap <span class="pdf-range-val" data-range-for="sectionGap">${o.sectionGap}mm</span></label>
                        <input id="pdfDesignGap" data-pdf-scope="options" data-pdf-key="sectionGap" type="range" min="5" max="14" step="1" value="${escapeAttr(o.sectionGap)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignLineW">Header Line <span class="pdf-range-val" data-range-for="headerLineWidth">${o.headerLineWidth}mm</span></label>
                        <input id="pdfDesignLineW" data-pdf-scope="options" data-pdf-key="headerLineWidth" type="range" min="0.4" max="2.5" step="0.2" value="${escapeAttr(o.headerLineWidth)}">
                    </div>
                </div>
            </details>

            <details class="pdf-section">
                <summary class="pdf-section-summary">Authorized Signature (Upload, Resize &amp; Move) <span>&#9662;</span></summary>
                <div class="pdf-section-grid">
                    <div class="pdf-field full">
                        <div class="pdf-sig-preview-box">
                            <img id="pdfSigThumbImg" src="${escapeAttr(o.customSignatureDataUrl || 'Authorized Signature.jpg')}" alt="Authorized Signature Preview" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
                            <span style="display:none; color:#64748b; font-size:0.76rem;">No Signature Image</span>
                        </div>
                        <div class="pdf-photo-actions">
                            <label for="pdfCustomSigFile" class="pdf-btn pdf-btn-primary" style="margin:0; justify-content:center; flex:1; cursor:pointer; color:#061224;">
                                <i class="fas fa-upload"></i> Upload / Update Signature
                            </label>
                            <input id="pdfCustomSigFile" type="file" accept="image/*" style="display:none;">
                            <button type="button" class="pdf-btn" id="pdfResetSigBtn" title="Restore default signature">Default</button>
                        </div>
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSigWidth">Width <span class="pdf-range-val" data-range-for="sigImgWidth">${o.sigImgWidth}mm</span></label>
                        <input id="pdfSigWidth" data-pdf-scope="options" data-pdf-key="sigImgWidth" type="range" min="15" max="90" step="1" value="${escapeAttr(o.sigImgWidth)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSigHeight">Height <span class="pdf-range-val" data-range-for="sigImgHeight">${o.sigImgHeight}mm</span></label>
                        <input id="pdfSigHeight" data-pdf-scope="options" data-pdf-key="sigImgHeight" type="range" min="6" max="45" step="1" value="${escapeAttr(o.sigImgHeight)}">
                    </div>
                    <div class="pdf-field full">
                        <label>Move Position (Up / Down / Left / Right)</label>
                        <div class="pdf-sig-dpad-wrap">
                            <div class="pdf-sig-dpad" id="pdfSigDpad">
                                <span></span>
                                <button type="button" class="pdf-dpad-btn" data-sig-dir="up" title="Move Up"><i class="fas fa-arrow-up"></i></button>
                                <span></span>
                                <button type="button" class="pdf-dpad-btn" data-sig-dir="left" title="Move Left"><i class="fas fa-arrow-left"></i></button>
                                <button type="button" class="pdf-dpad-btn center" data-sig-dir="reset" title="Reset Position"><i class="fas fa-crosshairs"></i></button>
                                <button type="button" class="pdf-dpad-btn" data-sig-dir="right" title="Move Right"><i class="fas fa-arrow-right"></i></button>
                                <span></span>
                                <button type="button" class="pdf-dpad-btn" data-sig-dir="down" title="Move Down"><i class="fas fa-arrow-down"></i></button>
                                <span></span>
                            </div>
                            <div class="pdf-sig-coords">
                                <div class="pdf-sig-step-row">
                                    <span>Step:</span>
                                    <button type="button" class="pdf-step-chip active" data-sig-step="1">1mm</button>
                                    <button type="button" class="pdf-step-chip" data-sig-step="3">3mm</button>
                                    <button type="button" class="pdf-step-chip" data-sig-step="8">8mm</button>
                                </div>
                                <div>X: <strong id="pdfSigPosXVal" style="color:#00f2ff;">${o.sigOffsetX}mm</strong> &nbsp;|&nbsp; Y: <strong id="pdfSigPosYVal" style="color:#00f2ff;">${o.sigOffsetY}mm</strong></div>
                                <button type="button" class="pdf-btn" id="pdfResetSigTransformBtn" style="padding:4px 8px; font-size:0.72rem; align-self:flex-start;">Reset Size &amp; Position</button>
                            </div>
                        </div>
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSigOffX">Move Left / Right <span class="pdf-range-val" data-range-for="sigOffsetX">${o.sigOffsetX}mm</span></label>
                        <input id="pdfSigOffX" data-pdf-scope="options" data-pdf-key="sigOffsetX" type="range" min="-120" max="40" step="1" value="${escapeAttr(o.sigOffsetX)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSigOffY">Move Up / Down <span class="pdf-range-val" data-range-for="sigOffsetY">${o.sigOffsetY}mm</span></label>
                        <input id="pdfSigOffY" data-pdf-scope="options" data-pdf-key="sigOffsetY" type="range" min="-120" max="35" step="1" value="${escapeAttr(o.sigOffsetY)}">
                    </div>
                    <div class="pdf-field full" style="margin-top:8px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                            <strong style="font-size:0.78rem;color:#e2e8f0;">QR Code Position</strong>
                            <button type="button" class="pdf-btn" id="pdfResetQrPosBtn" style="padding:3px 8px;font-size:0.72rem;cursor:pointer;">Reset QR Position</button>
                        </div>
                    </div>
                    <div class="pdf-field">
                        <label for="pdfQrOffX">QR Left / Right <span class="pdf-range-val" data-range-for="qrOffsetX">${o.qrOffsetX || 0}mm</span></label>
                        <input id="pdfQrOffX" data-pdf-scope="options" data-pdf-key="qrOffsetX" type="range" min="-20" max="165" step="1" value="${escapeAttr(o.qrOffsetX || 0)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfQrOffY">QR Up / Down <span class="pdf-range-val" data-range-for="qrOffsetY">${o.qrOffsetY || 0}mm</span></label>
                        <input id="pdfQrOffY" data-pdf-scope="options" data-pdf-key="qrOffsetY" type="range" min="-220" max="60" step="1" value="${escapeAttr(o.qrOffsetY || 0)}">
                    </div>
                </div>
            </details>

            <details class="pdf-section">
                <summary class="pdf-section-summary">Header, Contact &amp; Declaration <span>&#9662;</span></summary>
                <div class="pdf-section-grid">
                    <div class="pdf-field full">
                        <label for="pdfEditFormTitle">Form Title</label>
                        <input id="pdfEditFormTitle" data-pdf-scope="options" data-pdf-key="formTitle" type="text" value="${escapeAttr(o.formTitle)}">
                    </div>
                    <div class="pdf-field full">
                        <label for="pdfEditAcademyTitle">Academy Title</label>
                        <input id="pdfEditAcademyTitle" data-pdf-scope="options" data-pdf-key="academyTitle" type="text" value="${escapeAttr(o.academyTitle)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfEditTagline">Tagline</label>
                        <input id="pdfEditTagline" data-pdf-scope="options" data-pdf-key="academyTagline" type="text" value="${escapeAttr(o.academyTagline)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfEditFooterDomain">Website / Footer</label>
                        <input id="pdfEditFooterDomain" data-pdf-scope="options" data-pdf-key="footerDomain" type="text" value="${escapeAttr(o.footerDomain)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfEditPhone">Contact Phone</label>
                        <input id="pdfEditPhone" data-pdf-scope="options" data-pdf-key="contactPhone" type="text" value="${escapeAttr(o.contactPhone)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfEditEmail">Contact Email</label>
                        <input id="pdfEditEmail" data-pdf-scope="options" data-pdf-key="contactEmail" type="text" value="${escapeAttr(o.contactEmail)}">
                    </div>
                    <div class="pdf-field full">
                        <label for="pdfEditDeclaration">Declaration Text</label>
                        <textarea id="pdfEditDeclaration" data-pdf-scope="options" data-pdf-key="declarationText" style="min-height: 76px;">${escapeAttr(o.declarationText)}</textarea>
                    </div>
                </div>
            </details>

            <details class="pdf-section">
                <summary class="pdf-section-summary">Page Border &amp; Watermark <span>&#9662;</span></summary>
                <div class="pdf-section-grid">
                    <div class="pdf-field">
                        <label for="pdfDesignPageBorder">Page Border</label>
                        <select id="pdfDesignPageBorder" data-pdf-scope="options" data-pdf-key="pageBorderStyle">
                            <option value="none" ${o.pageBorderStyle === 'none' ? 'selected' : ''}>None</option>
                            <option value="single" ${o.pageBorderStyle === 'single' ? 'selected' : ''}>Single Border</option>
                            <option value="double" ${o.pageBorderStyle === 'double' ? 'selected' : ''}>Double Border</option>
                        </select>
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignWatermark">Watermark Text</label>
                        <input id="pdfDesignWatermark" data-pdf-scope="options" data-pdf-key="watermarkText" type="text" placeholder="e.g. RN-TECH" value="${escapeAttr(o.watermarkText)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignLogoText">Logo Circle Text</label>
                        <input id="pdfDesignLogoText" data-pdf-scope="options" data-pdf-key="logoText" type="text" value="${escapeAttr(o.logoText)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfDesignIsoText">ISO Badge Text</label>
                        <input id="pdfDesignIsoText" data-pdf-scope="options" data-pdf-key="isoBadgeText" type="text" value="${escapeAttr(o.isoBadgeText)}">
                    </div>
                </div>
            </details>

            <details class="pdf-section">
                <summary class="pdf-section-summary">Section Headings &amp; Signatures <span>&#9662;</span></summary>
                <div class="pdf-section-grid">
                    <div class="pdf-field">
                        <label for="pdfSecAdm">Section 1 Title</label>
                        <input id="pdfSecAdm" data-pdf-scope="options" data-pdf-key="sectionAdmissionTitle" type="text" value="${escapeAttr(o.sectionAdmissionTitle)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSecStu">Section 2 Title</label>
                        <input id="pdfSecStu" data-pdf-scope="options" data-pdf-key="sectionStudentTitle" type="text" value="${escapeAttr(o.sectionStudentTitle)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSecCrs">Section 3 Title</label>
                        <input id="pdfSecCrs" data-pdf-scope="options" data-pdf-key="sectionCourseTitle" type="text" value="${escapeAttr(o.sectionCourseTitle)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSecDecl">Section 4 Title</label>
                        <input id="pdfSecDecl" data-pdf-scope="options" data-pdf-key="sectionDeclarationTitle" type="text" value="${escapeAttr(o.sectionDeclarationTitle)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSig1">Signature 1 Label</label>
                        <input id="pdfSig1" data-pdf-scope="options" data-pdf-key="sigLabel1" type="text" value="${escapeAttr(o.sigLabel1)}">
                    </div>
                    <div class="pdf-field">
                        <label for="pdfSig2">Signature 2 Label</label>
                        <input id="pdfSig2" data-pdf-scope="options" data-pdf-key="sigLabel2" type="text" value="${escapeAttr(o.sigLabel2)}">
                    </div>
                    <div class="pdf-field full">
                        <label for="pdfSig3">Signature 3 Label</label>
                        <input id="pdfSig3" data-pdf-scope="options" data-pdf-key="sigLabel3" type="text" value="${escapeAttr(o.sigLabel3)}">
                    </div>
                </div>
            </details>

            <details class="pdf-section">
                <summary class="pdf-section-summary">Show / Hide Elements <span>&#9662;</span></summary>
                <div class="pdf-section-grid">
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showLogo" ${o.showLogo !== false ? 'checked' : ''}>
                            Logo Circle
                        </label>
                    </div>
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showIsoBadge" ${o.showIsoBadge !== false ? 'checked' : ''}>
                            ISO Badge
                        </label>
                    </div>
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showContactRow" ${o.showContactRow !== false ? 'checked' : ''}>
                            Contact Row
                        </label>
                    </div>
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showPhotoBox" ${o.showPhotoBox !== false ? 'checked' : ''}>
                            Student Photo Box
                        </label>
                    </div>
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showDeclaration" ${o.showDeclaration !== false ? 'checked' : ''}>
                            Declaration Box
                        </label>
                    </div>
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showSignatures" ${o.showSignatures !== false ? 'checked' : ''}>
                            Signature Row
                        </label>
                    </div>
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showSignature" ${o.showSignature !== false ? 'checked' : ''}>
                            Auth Signature Img
                        </label>
                    </div>
                    <div class="pdf-field">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showQrCode" ${o.showQrCode !== false ? 'checked' : ''}>
                            QR Code
                        </label>
                    </div>
                    <div class="pdf-field full">
                        <label class="pdf-checkbox-row">
                            <input type="checkbox" data-pdf-scope="options" data-pdf-key="showFooterTimestamp" ${o.showFooterTimestamp !== false ? 'checked' : ''}>
                            Show Generated Timestamp in Footer
                        </label>
                    </div>
                </div>
            </details>
        `;
    },

    _closeCustomSelectPortal() {
        if (this._activeSelectCleanup) {
            this._activeSelectCleanup();
            this._activeSelectCleanup = null;
        }
        document.querySelectorAll('.pdf-cselect-portal').forEach(el => el.remove());
        document.querySelectorAll('#pdfPreviewModal .pdf-cselect.open').forEach(el => el.classList.remove('open'));
    },

    _enhanceCustomSelects(container) {
        if (!container) return;
        const selects = container.querySelectorAll('select');
        selects.forEach((selectEl) => {
            if (selectEl.dataset.enhanced === '1') return;
            selectEl.dataset.enhanced = '1';
            selectEl.style.display = 'none';

            const wrapper = document.createElement('div');
            wrapper.className = 'pdf-cselect';

            const trigger = document.createElement('button');
            trigger.type = 'button';
            trigger.className = 'pdf-cselect-trigger';
            trigger.setAttribute('aria-haspopup', 'listbox');
            trigger.setAttribute('aria-expanded', 'false');

            const labelSpan = document.createElement('span');
            labelSpan.className = 'pdf-cselect-label';
            const syncTriggerLabel = () => {
                const selectedOpt = selectEl.options[selectEl.selectedIndex];
                labelSpan.textContent = selectedOpt ? selectedOpt.textContent : 'Select...';
            };
            syncTriggerLabel();

            const chevron = document.createElement('i');
            chevron.className = 'fas fa-chevron-down pdf-cselect-chevron';

            trigger.appendChild(labelSpan);
            trigger.appendChild(chevron);
            wrapper.appendChild(trigger);
            selectEl.parentNode.insertBefore(wrapper, selectEl.nextSibling);

            trigger.addEventListener('click', (e) => {
                e.stopPropagation();
                const wasOpen = wrapper.classList.contains('open');
                this._closeCustomSelectPortal();
                if (wasOpen) return;

                wrapper.classList.add('open');
                trigger.setAttribute('aria-expanded', 'true');

                const portal = document.createElement('div');
                portal.className = 'pdf-cselect-portal';
                portal.setAttribute('role', 'listbox');

                const appendOptionBtn = (optEl) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'pdf-cselect-option' + (optEl.value === selectEl.value ? ' selected' : '');
                    btn.setAttribute('role', 'option');
                    btn.setAttribute('aria-selected', optEl.value === selectEl.value ? 'true' : 'false');

                    const txt = document.createElement('span');
                    txt.textContent = optEl.textContent;
                    const chk = document.createElement('i');
                    chk.className = 'fas fa-check pdf-cselect-check';
                    btn.appendChild(txt);
                    btn.appendChild(chk);

                    btn.addEventListener('click', (ev) => {
                        ev.stopPropagation();
                        if (selectEl.value !== optEl.value) {
                            selectEl.value = optEl.value;
                            syncTriggerLabel();
                            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                        this._closeCustomSelectPortal();
                    });
                    portal.appendChild(btn);
                };

                Array.from(selectEl.children).forEach((child) => {
                    if (child.tagName === 'OPTGROUP') {
                        const grp = document.createElement('div');
                        grp.className = 'pdf-cselect-group';
                        grp.textContent = child.label;
                        portal.appendChild(grp);
                        Array.from(child.children).forEach((opt) => {
                            if (opt.tagName === 'OPTION') appendOptionBtn(opt);
                        });
                    } else if (child.tagName === 'OPTION') {
                        appendOptionBtn(child);
                    }
                });

                document.body.appendChild(portal);

                const rect = trigger.getBoundingClientRect();
                const spaceBelow = window.innerHeight - rect.bottom - 10;
                const spaceAbove = rect.top - 10;
                const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
                const maxH = Math.min(280, Math.max(120, openUpward ? spaceAbove : spaceBelow));

                portal.style.width = `${rect.width}px`;
                portal.style.left = `${rect.left}px`;
                portal.style.maxHeight = `${maxH}px`;

                if (openUpward) {
                    portal.style.bottom = `${window.innerHeight - rect.top + 5}px`;
                    portal.style.top = 'auto';
                } else {
                    portal.style.top = `${rect.bottom + 5}px`;
                    portal.style.bottom = 'auto';
                }

                const activeOpt = portal.querySelector('.pdf-cselect-option.selected');
                if (activeOpt) {
                    activeOpt.scrollIntoView({ block: 'nearest' });
                }

                const onDocClick = (ev) => {
                    if (!portal.contains(ev.target) && !wrapper.contains(ev.target)) {
                        this._closeCustomSelectPortal();
                    }
                };
                const onScrollOrResize = () => this._closeCustomSelectPortal();
                const editorPaneEl = document.getElementById('pdfEditorPane');

                setTimeout(() => document.addEventListener('click', onDocClick), 0);
                window.addEventListener('resize', onScrollOrResize);
                if (editorPaneEl) editorPaneEl.addEventListener('scroll', onScrollOrResize);

                this._activeSelectCleanup = () => {
                    trigger.setAttribute('aria-expanded', 'false');
                    document.removeEventListener('click', onDocClick);
                    window.removeEventListener('resize', onScrollOrResize);
                    if (editorPaneEl) editorPaneEl.removeEventListener('scroll', onScrollOrResize);
                };
            });
        });
    },

    _closePdfModal() {
        this._closeCustomSelectPortal();
        const modal = document.getElementById('pdfPreviewModal');
        if (modal) {
            modal.style.display = 'none';
        }
        if (this._editorState) {
            clearTimeout(this._editorState.debounceTimer);
            const iframe = document.getElementById('pdfPreviewIframe');
            if (iframe) iframe.src = 'about:blank';
            if (this._editorState.currentBlobUrl) {
                URL.revokeObjectURL(this._editorState.currentBlobUrl);
                this._editorState.currentBlobUrl = null;
            }
        }
    },

    /**
     * Split-Screen Live PDF Editor & Preview Modal
     */
    showPdfModal(blobUrl, editorContext = null) {
        this._injectModalStyles();

        let modal = document.getElementById('pdfPreviewModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'pdfPreviewModal';
            modal.innerHTML = `
                <div class="pdf-modal-shell" role="dialog" aria-modal="true" aria-labelledby="pdfModalHeading">
                    <div class="pdf-modal-header">
                        <div class="pdf-header-left">
                            <h3 id="pdfModalHeading" class="pdf-header-title">Live PDF Editor &amp; Preview</h3>
                            <span id="pdfSyncBadge" class="pdf-sync-badge">Live Sync</span>
                        </div>
                        <div class="pdf-header-actions">
                            <button type="button" class="pdf-btn pdf-btn-success" id="pdfHeaderSaveDesignBtn" title="Save PDF design for all students &amp; public portal"><i class="fas fa-save"></i> Save for All &amp; Public</button>
                            <button type="button" class="pdf-btn" id="pdfResetFieldsBtn" title="Reset changes"><i class="fas fa-undo"></i> Reset</button>
                            <button type="button" class="pdf-btn" id="pdfOpenTabBtn" title="Open in new tab"><i class="fas fa-external-link-alt"></i> Open Tab</button>
                            <button type="button" class="pdf-btn" id="pdfPrintLiveBtn" title="Print PDF"><i class="fas fa-print"></i> Print</button>
                            <button type="button" class="pdf-btn pdf-btn-primary" id="pdfDownloadLiveBtn"><i class="fas fa-download"></i> Download PDF</button>
                            <button type="button" class="pdf-btn-close" id="closePdfModal" aria-label="Close">&times;</button>
                        </div>
                    </div>
                    <div class="pdf-mobile-tabs" id="pdfMobileTabs">
                        <button type="button" class="pdf-mobile-tab active" data-tab="edit">Edit Fields &amp; Design</button>
                        <button type="button" class="pdf-mobile-tab" data-tab="preview">PDF Preview</button>
                    </div>
                    <div class="pdf-modal-body tab-edit" id="pdfModalBody">
                        <div class="pdf-editor-pane" id="pdfEditorPane"></div>
                        <div class="pdf-preview-pane">
                            <iframe id="pdfPreviewIframe" title="PDF Preview"></iframe>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('closePdfModal').addEventListener('click', () => this._closePdfModal());
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this._closePdfModal();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal.style.display === 'flex') {
                    if (document.querySelector('.pdf-cselect-portal')) {
                        this._closeCustomSelectPortal();
                        return;
                    }
                    this._closePdfModal();
                }
            });

            document.getElementById('pdfMobileTabs').addEventListener('click', (e) => {
                const tabBtn = e.target.closest('.pdf-mobile-tab');
                if (!tabBtn) return;
                const tab = tabBtn.dataset.tab;
                this._closeCustomSelectPortal();
                document.querySelectorAll('#pdfMobileTabs .pdf-mobile-tab').forEach(b => {
                    b.classList.toggle('active', b === tabBtn);
                });
                const body = document.getElementById('pdfModalBody');
                body.classList.toggle('tab-edit', tab === 'edit');
                body.classList.toggle('tab-preview', tab === 'preview');
            });

            document.getElementById('pdfOpenTabBtn').addEventListener('click', () => {
                if (this._editorState?.currentBlobUrl) {
                    window.open(this._editorState.currentBlobUrl, '_blank');
                }
            });

            document.getElementById('pdfPrintLiveBtn').addEventListener('click', () => {
                if (this._editorState?.currentBlobUrl) {
                    this._printBlobUrl(this._editorState.currentBlobUrl);
                }
            });

            document.getElementById('pdfDownloadLiveBtn').addEventListener('click', () => {
                if (this._editorState?.currentDoc) {
                    const reg = this._editorState.registrationNo || 'Form';
                    this._editorState.currentDoc.save(`RNTECH_Registration_${reg}.pdf`);
                }
            });

            document.getElementById('pdfHeaderSaveDesignBtn').addEventListener('click', () => {
                this._handleSaveGlobalDesignClick();
            });

            document.getElementById('pdfResetFieldsBtn').addEventListener('click', () => {
                if (!this._editorState?.initialSnapshot) return;
                const snap = this._editorState.initialSnapshot;
                this._editorState.registrationNo = snap.registrationNo;
                this._editorState.studentId = snap.studentId;
                this._editorState.studentData = { ...snap.studentData };
                this._editorState.customOptions = this._createDefaultOptions();
                this._renderEditorForm();
                this._scheduleLiveRegenerate(0);
            });
        }

        if (this._editorState?.currentBlobUrl && this._editorState.currentBlobUrl !== blobUrl) {
            URL.revokeObjectURL(this._editorState.currentBlobUrl);
        }

        const editorPane = document.getElementById('pdfEditorPane');
        const mobileTabs = document.getElementById('pdfMobileTabs');
        const resetBtn = document.getElementById('pdfResetFieldsBtn');
        const headerSaveBtn = document.getElementById('pdfHeaderSaveDesignBtn');
        const downloadBtn = document.getElementById('pdfDownloadLiveBtn');
        const syncBadge = document.getElementById('pdfSyncBadge');
        const headingEl = document.getElementById('pdfModalHeading');

        if (editorContext && editorContext.studentData) {
            const initialStudentData = { ...editorContext.studentData };
            const isGlobalMode = editorContext.mode === 'global';
            this._editorState = {
                registrationNo: editorContext.registrationNo || '',
                studentId: editorContext.studentId || '',
                studentData: { ...initialStudentData },
                customOptions: this._createDefaultOptions(),
                activeEditorTab: editorContext.initialTab || 'data',
                mode: editorContext.mode || 'student',
                initialSnapshot: {
                    registrationNo: editorContext.registrationNo || '',
                    studentId: editorContext.studentId || '',
                    studentData: initialStudentData
                },
                currentBlobUrl: blobUrl,
                currentDoc: editorContext.doc || null,
                debounceTimer: null,
                renderSeq: 0
            };

            if (headingEl) {
                headingEl.textContent = isGlobalMode
                    ? 'PDF Form Layout & Design Studio'
                    : 'Student Registration PDF';
            }
            const mobileEditTab = mobileTabs.querySelector('[data-tab="edit"]');
            if (mobileEditTab) {
                mobileEditTab.textContent = isGlobalMode ? 'Design & Layout' : 'Edit Student Data';
            }
            const modalBody = document.getElementById('pdfModalBody');
            if (modalBody) {
                modalBody.classList.add('tab-edit');
                modalBody.classList.remove('tab-preview');
            }
            mobileTabs.querySelectorAll('.pdf-mobile-tab').forEach((b) => {
                b.classList.toggle('active', b.dataset.tab === 'edit');
            });
            editorPane.style.display = '';
            mobileTabs.style.display = '';
            resetBtn.style.display = 'inline-flex';
            if (headerSaveBtn) headerSaveBtn.style.display = isGlobalMode ? 'inline-flex' : 'none';
            downloadBtn.style.display = editorContext.doc ? 'inline-flex' : 'none';
            syncBadge.style.display = 'inline-block';
            syncBadge.textContent = isGlobalMode ? 'Demo Form Preview' : 'Live Sync';
            syncBadge.classList.remove('updating');

            this._renderEditorForm();
        } else {
            this._editorState = {
                currentBlobUrl: blobUrl,
                currentDoc: null,
                debounceTimer: null,
                renderSeq: 0
            };
            if (headingEl) headingEl.textContent = 'PDF Preview';
            const modalBody = document.getElementById('pdfModalBody');
            if (modalBody) {
                modalBody.classList.remove('tab-edit');
                modalBody.classList.add('tab-preview');
            }
            editorPane.style.display = 'none';
            mobileTabs.style.display = 'none';
            resetBtn.style.display = 'none';
            if (headerSaveBtn) headerSaveBtn.style.display = 'none';
            downloadBtn.style.display = 'none';
            syncBadge.style.display = 'none';
        }

        document.getElementById('pdfPreviewIframe').src = blobUrl + '#view=FitH&navpanes=0';
        modal.style.display = 'flex';
        this._syncQrDragOverlay();
    },

    _syncQrDragOverlay() {
        const oldOverlay = document.getElementById('pdfQrDragOverlay');
        if (oldOverlay) oldOverlay.remove();

        const modalEl = document.getElementById('pdfPreviewModal');
        if (modalEl && !modalEl.dataset.qrResetBound) {
            modalEl.dataset.qrResetBound = '1';
            modalEl.addEventListener('click', (e) => {
                const rstBtn = e.target.closest('#pdfResetQrPosBtn');
                if (!rstBtn || !this._editorState) return;
                this._editorState.customOptions.qrOffsetX = 0;
                this._editorState.customOptions.qrOffsetY = 0;
                const xInput = document.getElementById('pdfQrOffX');
                const yInput = document.getElementById('pdfQrOffY');
                const xSpan = modalEl.querySelector('[data-range-for="qrOffsetX"]');
                const ySpan = modalEl.querySelector('[data-range-for="qrOffsetY"]');
                if (xInput) xInput.value = '0';
                if (yInput) yInput.value = '0';
                if (xSpan) xSpan.textContent = '0mm';
                if (ySpan) ySpan.textContent = '0mm';
                this._scheduleLiveRegenerate();
            });
        }
    },

    async _handleSaveGlobalDesignClick() {
        if (!this._editorState) return;
        const headerBtn = document.getElementById('pdfHeaderSaveDesignBtn');
        const inlineBtn = document.getElementById('pdfSaveDesignBtn');
        const statusMsgEl = document.getElementById('pdfDesignSaveStatus');

        const setLoading = (loading) => {
            [headerBtn, inlineBtn].forEach((b) => {
                if (!b) return;
                b.disabled = loading;
                if (loading) {
                    b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
                }
            });
        };

        setLoading(true);
        const { savedLocal, savedRemote, missingTable, error } = await this.saveGlobalDesign(this._editorState.customOptions);

        [headerBtn, inlineBtn].forEach((b) => {
            if (!b) return;
            b.disabled = false;
            if (savedRemote) {
                b.innerHTML = '<i class="fas fa-check"></i> Saved Globally!';
            } else if (savedLocal) {
                b.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Saved Locally';
            } else {
                b.innerHTML = '<i class="fas fa-times"></i> Save Failed';
            }
        });

        if (statusMsgEl) {
            if (savedRemote) {
                statusMsgEl.style.color = '#34d399';
                statusMsgEl.textContent = 'Global design saved! All student PDFs and the public registration portal now use this layout.';
            } else if (missingTable) {
                statusMsgEl.style.color = '#facc15';
                statusMsgEl.innerHTML = `
                    <div>Saved locally. To sync across all devices &amp; the public portal, run the one-time setup SQL in Supabase SQL Editor:</div>
                    <button type="button" class="pdf-btn" id="pdfCopyMigrationSqlBtn" style="margin-top: 6px; padding: 4px 10px; font-size: 0.74rem;">
                        <i class="fas fa-copy"></i> Copy Setup SQL
                    </button>
                `;
                const copyBtn = document.getElementById('pdfCopyMigrationSqlBtn');
                if (copyBtn) {
                    copyBtn.addEventListener('click', async () => {
                        try {
                            await navigator.clipboard.writeText(this._getMigrationSql());
                            copyBtn.innerHTML = '<i class="fas fa-check"></i> SQL Copied! Paste in Supabase SQL Editor &amp; Run';
                        } catch (_) {
                            copyBtn.innerHTML = 'Open supabase_pdf_design_migration.sql';
                        }
                    });
                }
            } else if (error) {
                statusMsgEl.style.color = '#facc15';
                statusMsgEl.textContent = `Saved locally, but cloud sync failed (${error}).`;
            }
        }

        setTimeout(() => {
            if (headerBtn && document.body.contains(headerBtn)) {
                headerBtn.innerHTML = '<i class="fas fa-save"></i> Save for All &amp; Public';
            }
            if (inlineBtn && document.body.contains(inlineBtn)) {
                inlineBtn.innerHTML = '<i class="fas fa-save"></i> Save Global Design';
            }
        }, 2500);
    },

    _renderEditorForm() {
        const editorPane = document.getElementById('pdfEditorPane');
        if (!editorPane || !this._editorState) return;

        this._closeCustomSelectPortal();
        editorPane.innerHTML = this._buildEditorFieldsHtml(this._editorState);
        this._enhanceCustomSelects(editorPane);

        // Pane tab switching (Data & Text vs Design & Layout)
        const paneTabs = document.getElementById('pdfPaneTabs');
        if (paneTabs) {
            paneTabs.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-pane-tab]');
                if (!btn || !this._editorState) return;
                const tab = btn.dataset.paneTab;
                this._editorState.activeEditorTab = tab;
                editorPane.querySelectorAll('[data-pane-tab]').forEach(t => {
                    t.classList.toggle('active', t.dataset.paneTab === tab);
                });
                editorPane.querySelectorAll('[data-pane-panel]').forEach(p => {
                    p.classList.toggle('active', p.dataset.panePanel === tab);
                });
            });
        }

        // Field inputs
        editorPane.querySelectorAll('[data-pdf-scope]').forEach((el) => {
            const eventName = (el.type === 'checkbox' || el.tagName === 'SELECT' || el.type === 'date') ? 'change' : 'input';
            el.addEventListener(eventName, () => {
                if (!this._editorState) return;
                const scope = el.dataset.pdfScope;
                const key = el.dataset.pdfKey;
                const value = el.type === 'checkbox' ? el.checked : el.value;

                if (el.type === 'range') {
                    const unit = key.includes('FontSize') ? 'pt' : 'mm';
                    const labelSpan = editorPane.querySelector(`[data-range-for="${key}"]`);
                    if (labelSpan) labelSpan.textContent = `${value}${unit}`;
                }

                if (scope === 'meta') {
                    this._editorState[key] = value;
                } else if (scope === 'student') {
                    this._editorState.studentData[key] = value;
                } else if (scope === 'options') {
                    this._editorState.customOptions[key] = el.type === 'range' ? Number(value) : value;
                    if (key === 'sigOffsetX') {
                        const posX = document.getElementById('pdfSigPosXVal');
                        if (posX) posX.textContent = `${value}mm`;
                    } else if (key === 'sigOffsetY') {
                        const posY = document.getElementById('pdfSigPosYVal');
                        if (posY) posY.textContent = `${value}mm`;
                    }
                }
                this._scheduleLiveRegenerate(el.type === 'color' || el.type === 'range' ? 140 : 240);
            });
        });

        // Theme presets
        editorPane.querySelectorAll('[data-pdf-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (!this._editorState) return;
                const preset = THEME_PRESETS[btn.dataset.pdfPreset];
                if (!preset) return;
                const { label, ...colors } = preset;
                Object.assign(this._editorState.customOptions, colors);
                this._renderEditorForm();
                this._scheduleLiveRegenerate(40);
            });
        });

        // Save design globally (Supabase + localStorage)
        const saveDesignBtn = document.getElementById('pdfSaveDesignBtn');
        if (saveDesignBtn) {
            saveDesignBtn.addEventListener('click', () => {
                this._handleSaveGlobalDesignClick();
            });
        }

        // Reset design back to factory defaults (Supabase + localStorage)
        const factoryDesignBtn = document.getElementById('pdfFactoryDesignBtn');
        if (factoryDesignBtn) {
            factoryDesignBtn.addEventListener('click', async () => {
                if (!this._editorState) return;
                factoryDesignBtn.disabled = true;
                const { resetRemote } = await this.resetGlobalDesign();
                this._editorState.customOptions = { ...FACTORY_DESIGN_OPTIONS };
                this._renderEditorForm();
                this._scheduleLiveRegenerate(40);
                const statusMsgEl = document.getElementById('pdfDesignSaveStatus');
                if (statusMsgEl) {
                    statusMsgEl.style.color = '#94a3b8';
                    statusMsgEl.textContent = resetRemote
                        ? 'Default layout restored globally.'
                        : 'Default layout restored locally.';
                }
            });
        }

        // Photo upload & remove
        const photoInput = document.getElementById('pdfEditPhotoFile');
        if (photoInput) {
            photoInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file || !this._editorState) return;
                const reader = new FileReader();
                reader.onload = () => {
                    if (!this._editorState) return;
                    this._editorState.studentData.profile_photo_url = reader.result;
                    this._scheduleLiveRegenerate(50);
                };
                reader.readAsDataURL(file);
            });
        }

        const clearPhotoBtn = document.getElementById('pdfClearPhotoBtn');
        if (clearPhotoBtn) {
            clearPhotoBtn.addEventListener('click', () => {
                if (!this._editorState) return;
                this._editorState.studentData.profile_photo_url = '';
                if (photoInput) photoInput.value = '';
                this._scheduleLiveRegenerate(50);
            });
        }

        // Custom Authorized Signature upload (with compression & aspect ratio fit), resize & 4-way move
        const customSigInput = document.getElementById('pdfCustomSigFile');
        const sigThumbImg = document.getElementById('pdfSigThumbImg');
        if (customSigInput) {
            customSigInput.addEventListener('change', async (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file || !this._editorState) return;
                try {
                    const { dataUrl, aspectRatio } = await this._compressSignatureImage(file);
                    if (!this._editorState) return;
                    this._editorState.customOptions.customSignatureDataUrl = dataUrl;
                    if (aspectRatio > 0) {
                        const curW = clampNumber(this._editorState.customOptions.sigImgWidth, 15, 90, 45);
                        const idealH = Math.round(clampNumber(curW / aspectRatio, 6, 45, 14));
                        this._editorState.customOptions.sigImgHeight = idealH;
                        const hSlider = document.getElementById('pdfSigHeight');
                        const hSpan = editorPane.querySelector('[data-range-for="sigImgHeight"]');
                        if (hSlider) hSlider.value = idealH;
                        if (hSpan) hSpan.textContent = `${idealH}mm`;
                    }
                    if (sigThumbImg) {
                        sigThumbImg.src = dataUrl;
                        sigThumbImg.style.display = 'block';
                        if (sigThumbImg.nextElementSibling) sigThumbImg.nextElementSibling.style.display = 'none';
                    }
                    this._scheduleLiveRegenerate(50);
                } catch (err) {
                    console.error('Signature image processing failed:', err);
                }
            });
        }

        const resetSigBtn = document.getElementById('pdfResetSigBtn');
        if (resetSigBtn) {
            resetSigBtn.addEventListener('click', () => {
                if (!this._editorState) return;
                this._editorState.customOptions.customSignatureDataUrl = '';
                if (customSigInput) customSigInput.value = '';
                if (sigThumbImg) {
                    sigThumbImg.src = 'Authorized Signature.jpg';
                    sigThumbImg.style.display = 'block';
                    if (sigThumbImg.nextElementSibling) sigThumbImg.nextElementSibling.style.display = 'none';
                }
                this._scheduleLiveRegenerate(50);
            });
        }

        let sigMoveStep = 1;
        editorPane.querySelectorAll('[data-sig-step]').forEach((chip) => {
            chip.addEventListener('click', () => {
                sigMoveStep = Number(chip.dataset.sigStep) || 1;
                editorPane.querySelectorAll('[data-sig-step]').forEach(c => {
                    c.classList.toggle('active', c === chip);
                });
            });
        });

        const syncSigOffsetUi = (xVal, yVal) => {
            const xSlider = document.getElementById('pdfSigOffX');
            const ySlider = document.getElementById('pdfSigOffY');
            const xSpan = editorPane.querySelector('[data-range-for="sigOffsetX"]');
            const ySpan = editorPane.querySelector('[data-range-for="sigOffsetY"]');
            const posX = document.getElementById('pdfSigPosXVal');
            const posY = document.getElementById('pdfSigPosYVal');
            if (xSlider) xSlider.value = xVal;
            if (ySlider) ySlider.value = yVal;
            if (xSpan) xSpan.textContent = `${xVal}mm`;
            if (ySpan) ySpan.textContent = `${yVal}mm`;
            if (posX) posX.textContent = `${xVal}mm`;
            if (posY) posY.textContent = `${yVal}mm`;
        };

        const dpad = document.getElementById('pdfSigDpad');
        if (dpad) {
            dpad.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-sig-dir]');
                if (!btn || !this._editorState) return;
                const dir = btn.dataset.sigDir;
                let curX = Number(this._editorState.customOptions.sigOffsetX) || 0;
                let curY = Number(this._editorState.customOptions.sigOffsetY) || 0;
                if (dir === 'up') curY = clampNumber(curY - sigMoveStep, -120, 35, 0);
                if (dir === 'down') curY = clampNumber(curY + sigMoveStep, -120, 35, 0);
                if (dir === 'left') curX = clampNumber(curX - sigMoveStep, -120, 40, 0);
                if (dir === 'right') curX = clampNumber(curX + sigMoveStep, -120, 40, 0);
                if (dir === 'reset') {
                    curX = 0;
                    curY = 0;
                }
                this._editorState.customOptions.sigOffsetX = curX;
                this._editorState.customOptions.sigOffsetY = curY;
                syncSigOffsetUi(curX, curY);
                this._scheduleLiveRegenerate(80);
            });
        }

        const resetTransformBtn = document.getElementById('pdfResetSigTransformBtn');
        if (resetTransformBtn) {
            resetTransformBtn.addEventListener('click', () => {
                if (!this._editorState) return;
                this._editorState.customOptions.sigImgWidth = FACTORY_DESIGN_OPTIONS.sigImgWidth;
                this._editorState.customOptions.sigImgHeight = FACTORY_DESIGN_OPTIONS.sigImgHeight;
                this._editorState.customOptions.sigOffsetX = 0;
                this._editorState.customOptions.sigOffsetY = 0;

                const wSlider = document.getElementById('pdfSigWidth');
                const hSlider = document.getElementById('pdfSigHeight');
                const wSpan = editorPane.querySelector('[data-range-for="sigImgWidth"]');
                const hSpan = editorPane.querySelector('[data-range-for="sigImgHeight"]');
                if (wSlider) wSlider.value = FACTORY_DESIGN_OPTIONS.sigImgWidth;
                if (hSlider) hSlider.value = FACTORY_DESIGN_OPTIONS.sigImgHeight;
                if (wSpan) wSpan.textContent = `${FACTORY_DESIGN_OPTIONS.sigImgWidth}mm`;
                if (hSpan) hSpan.textContent = `${FACTORY_DESIGN_OPTIONS.sigImgHeight}mm`;
                syncSigOffsetUi(0, 0);
                this._scheduleLiveRegenerate(60);
            });
        }
    },

    async _compressSignatureImage(file) {
        const rawDataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                const maxW = 560;
                const maxH = 240;
                let w = img.naturalWidth || 300;
                let h = img.naturalHeight || 100;
                const ratio = w / Math.max(1, h);

                if (w > maxW) {
                    w = maxW;
                    h = Math.round(w / ratio);
                }
                if (h > maxH) {
                    h = maxH;
                    w = Math.round(h * ratio);
                }

                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, w);
                canvas.height = Math.max(1, h);
                const ctx = canvas.getContext('2d');
                const isPng = file.type === 'image/png' || String(file.name || '').toLowerCase().endsWith('.png');
                if (!isPng) {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const outUrl = isPng
                    ? canvas.toDataURL('image/png')
                    : canvas.toDataURL('image/jpeg', 0.88);
                resolve({ dataUrl: outUrl, aspectRatio: ratio });
            };
            img.onerror = () => resolve({ dataUrl: rawDataUrl, aspectRatio: 0 });
            img.src = rawDataUrl;
        });
    },

    _scheduleLiveRegenerate(delayMs = 350) {
        if (!this._editorState) return;
        const syncBadge = document.getElementById('pdfSyncBadge');
        if (syncBadge) {
            syncBadge.textContent = 'Updating...';
            syncBadge.classList.add('updating');
        }

        clearTimeout(this._editorState.debounceTimer);
        this._editorState.debounceTimer = setTimeout(async () => {
            if (!this._editorState) return;
            const seq = ++this._editorState.renderSeq;
            const result = await this.generateBlob(
                this._editorState.registrationNo,
                this._editorState.studentId,
                this._editorState.studentData,
                { ...this._editorState.customOptions, _skipRemoteLoad: true }
            );

            if (!this._editorState || seq !== this._editorState.renderSeq) {
                if (result?.blobUrl) URL.revokeObjectURL(result.blobUrl);
                return;
            }

            if (result && result.blobUrl) {
                const oldUrl = this._editorState.currentBlobUrl;
                this._editorState.currentBlobUrl = result.blobUrl;
                this._editorState.currentDoc = result.doc;

                const downloadBtn = document.getElementById('pdfDownloadLiveBtn');
                if (downloadBtn) downloadBtn.style.display = result.doc ? 'inline-flex' : 'none';

                const currentIframe = document.getElementById('pdfPreviewIframe');
                const previewPane = currentIframe ? currentIframe.parentElement : document.querySelector('#pdfPreviewModal .pdf-preview-pane');

                if (previewPane && currentIframe) {
                    if (getComputedStyle(previewPane).position === 'static') {
                        previewPane.style.position = 'relative';
                    }
                    // Ensure current iframe stays mounted and visible underneath while staging loads
                    currentIframe.style.position = 'absolute';
                    currentIframe.style.inset = '0';
                    currentIframe.style.width = '100%';
                    currentIframe.style.height = '100%';
                    currentIframe.style.border = '0';
                    currentIframe.style.zIndex = '2';

                    // Remove any previous unused staging iframe
                    previewPane.querySelectorAll('iframe.pdf-staging-iframe').forEach(el => el.remove());

                    const staging = document.createElement('iframe');
                    staging.className = 'pdf-staging-iframe';
                    staging.title = 'PDF Preview';
                    staging.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;z-index:1;opacity:0;pointer-events:none;transition:opacity 120ms ease;';

                    let swapped = false;
                    const finishSwap = () => {
                        if (swapped) return;
                        swapped = true;
                        if (!this._editorState || seq !== this._editorState.renderSeq) {
                            staging.remove();
                            URL.revokeObjectURL(result.blobUrl);
                            return;
                        }
                        staging.id = 'pdfPreviewIframe';
                        staging.classList.remove('pdf-staging-iframe');
                        staging.style.zIndex = '2';
                        staging.style.opacity = '1';
                        staging.style.pointerEvents = 'auto';

                        const prev = currentIframe;
                        prev.removeAttribute('id');
                        prev.style.zIndex = '1';

                        setTimeout(() => {
                            if (prev && prev.parentNode) prev.remove();
                            if (oldUrl && oldUrl !== result.blobUrl) {
                                setTimeout(() => URL.revokeObjectURL(oldUrl), 1000);
                            }
                        }, 150);

                        if (syncBadge) {
                            syncBadge.textContent = this._editorState.mode === 'global' ? 'Demo Form Preview' : 'Live Sync';
                            syncBadge.classList.remove('updating');
                        }
                    };

                    staging.addEventListener('load', () => setTimeout(finishSwap, 120), { once: true });
                    // Safety fallback in case browser PDF viewer skips firing load
                    setTimeout(finishSwap, 900);
                    staging.src = result.blobUrl + '#view=FitH&navpanes=0';
                    previewPane.appendChild(staging);
                    return;
                } else if (currentIframe) {
                    currentIframe.src = result.blobUrl;
                    if (oldUrl && oldUrl !== result.blobUrl) {
                        setTimeout(() => URL.revokeObjectURL(oldUrl), 1000);
                    }
                }
            }

            if (syncBadge) {
                syncBadge.textContent = this._editorState.mode === 'global' ? 'Demo Form Preview' : 'Live Sync';
                syncBadge.classList.remove('updating');
            }
        }, delayMs);
    }
};
