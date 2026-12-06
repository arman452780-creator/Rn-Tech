import { getSupabase } from './supabase-client.js';
import { courseStatusService, VERIFIED_COURSE_ALIASES } from './courseStatusService.js';
import { parseCourseSubjects, resolveCourseInstructor } from './courseCatalogData.js';

export const COURSE_SYNC_CHANNEL = 'rntech-course-sync';
export const COURSE_SYNC_STORAGE_KEY = 'rntech_last_course_sync';

export const DEFAULT_PUBLIC_CATEGORY_ORDER = Object.freeze([
    'Basic Course',
    'Certificate Course',
    'Diploma Course',
    'Language Course',
    'Typing Course',
    'Training Course'
]);

const CATEGORY_ALIAS_MAP = Object.freeze({
    'basic': 'Basic Course',
    'basic course': 'Basic Course',
    'basic courses': 'Basic Course',
    'certificate': 'Certificate Course',
    'certificate course': 'Certificate Course',
    'certificate courses': 'Certificate Course',
    'diploma': 'Diploma Course',
    'diploma course': 'Diploma Course',
    'diploma courses': 'Diploma Course',
    'language': 'Language Course',
    'language course': 'Language Course',
    'language courses': 'Language Course',
    'english': 'Language Course',
    'english course': 'Language Course',
    'english courses': 'Language Course',
    'english spoken': 'Language Course',
    'spoken english': 'Language Course',
    'typing': 'Typing Course',
    'typing course': 'Typing Course',
    'typing courses': 'Typing Course',
    'training': 'Training Course',
    'training course': 'Training Course',
    'training courses': 'Training Course'
});

const PUBLIC_COLUMN_SELECT_CANDIDATES = Object.freeze([
    'id, course_code, course_name, course_category, duration, fees, subjects, description, instructor, active, created_at, updated_at',
    'id, course_code, course_name, course_category, duration, fees, subjects, instructor, active, created_at, updated_at',
    'id, course_code, course_name, course_category, duration, fees, subjects, instructor, is_active, created_at, updated_at',
    '*'
]);

function collapseSpaces(value) {
    return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function toSmartCategoryLabel(rawCollapsed) {
    if (!rawCollapsed) return 'Other Courses';
    const isAllLower = rawCollapsed === rawCollapsed.toLowerCase();
    const isAllUpper = rawCollapsed === rawCollapsed.toUpperCase() && rawCollapsed.length > 4;
    if (isAllLower || isAllUpper) {
        return rawCollapsed
            .toLowerCase()
            .replace(/\b[a-z]/g, ch => ch.toUpperCase());
    }
    return rawCollapsed;
}

/**
 * Normalizes a category label for public grouping and dropdown display
 * without mutating stored database records.
 * @param {string | null | undefined} rawCategory
 * @returns {string}
 */
export function normalizePublicCategory(rawCategory) {
    const collapsed = collapseSpaces(rawCategory);
    if (!collapsed) return 'Other Courses';

    const aliasKey = collapsed.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(CATEGORY_ALIAS_MAP, aliasKey)) {
        return CATEGORY_ALIAS_MAP[aliasKey];
    }

    return toSmartCategoryLabel(collapsed);
}

/**
 * Deterministic lowercase comparison key for category deduplication.
 * @param {string | null | undefined} category
 * @returns {string}
 */
export function getCategoryDedupeKey(category) {
    return normalizePublicCategory(category).toLowerCase();
}

/**
 * Determines whether a course record is currently active.
 * @param {object | null | undefined} course
 * @returns {boolean}
 */
export function isCourseActive(course) {
    if (!course || typeof course !== 'object') return false;
    const rawFlag = course.active !== undefined ? course.active : course.is_active;
    if (rawFlag === undefined || rawFlag === null) return true;
    if (typeof rawFlag === 'string') {
        const lower = rawFlag.trim().toLowerCase();
        return lower !== 'false' && lower !== '0' && lower !== 'no' && lower !== 'inactive';
    }
    return Boolean(rawFlag);
}

/**
 * Formats curriculum content string cleanly from array/text/description.
 * @param {string[]} subjects
 * @param {string | null} description
 * @returns {string}
 */
export function formatCourseContentSummary(subjects = [], description = null) {
    if (Array.isArray(subjects) && subjects.length > 0) {
        return subjects.join(', ');
    }
    const desc = collapseSpaces(description);
    return desc || '';
}

/**
 * Converts a raw database course row into a safe, public-ready representation,
 * stripping internal admin fields (`enrolled_count`, `batches`).
 * @param {object} rawCourse
 * @returns {object | null}
 */
export function normalizePublicCourse(rawCourse) {
    if (!rawCourse || typeof rawCourse !== 'object') return null;
    const courseName = collapseSpaces(rawCourse.course_name || rawCourse.title || rawCourse.name);
    if (!courseName) return null;

    const rawCategory = collapseSpaces(
        rawCourse.course_category ?? rawCourse.category ?? rawCourse.raw_category ?? rawCourse.public_category
    );
    const publicCategory = normalizePublicCategory(rawCategory);
    const duration = collapseSpaces(rawCourse.duration || rawCourse.course_duration) || 'N/A';
    const rawFee = rawCourse.fees !== undefined && rawCourse.fees !== null && String(rawCourse.fees).trim() !== ''
        ? collapseSpaces(rawCourse.fees)
        : (rawCourse.fee !== undefined && rawCourse.fee !== null && String(rawCourse.fee).trim() !== ''
            ? collapseSpaces(rawCourse.fee)
            : null);

    const subjects = parseCourseSubjects(rawCourse.subjects);
    const description = collapseSpaces(rawCourse.description) || null;
    const courseCode = collapseSpaces(rawCourse.course_code) || null;

    return {
        id: rawCourse.id ?? null,
        course_code: courseCode,
        course_name: courseName,
        raw_category: rawCategory || null,
        public_category: publicCategory,
        duration,
        fees: rawFee,
        fee_display: rawFee !== null ? rawFee : 'N/A',
        subjects,
        content_display: formatCourseContentSummary(subjects, description),
        description,
        instructor: resolveCourseInstructor(rawCourse.instructor),
        active: isCourseActive(rawCourse),
        created_at: rawCourse.created_at || null,
        updated_at: rawCourse.updated_at || null
    };
}

/**
 * Filters to active public courses and deduplicates by normalized course name.
 * @param {Array<object>} courses
 * @returns {Array<object>}
 */
export function normalizeAndFilterActiveCourses(courses = []) {
    if (!Array.isArray(courses)) return [];
    const byNameKey = new Map();

    for (const raw of courses) {
        if (!isCourseActive(raw)) continue;
        const normalized = normalizePublicCourse(raw);
        if (!normalized) continue;

        const key = courseStatusService.normalizeCourseName(normalized.course_name);
        if (!key) continue;

        if (!byNameKey.has(key)) {
            byNameKey.set(key, normalized);
        }
    }

    return [...byNameKey.values()];
}

/**
 * Groups active courses into ordered category sections without duplicates or empty categories.
 * Standard categories keep their canonical order; genuinely new categories appear afterward.
 * @param {Array<object>} courses
 * @returns {Array<{ category: string, key: string, courses: Array<object> }>}
 */
export function groupCoursesByCategory(courses = []) {
    const activeCourses = normalizeAndFilterActiveCourses(courses);
    const groupMap = new Map();

    for (const course of activeCourses) {
        const categoryName = course.public_category || 'Other Courses';
        const key = categoryName.toLowerCase();
        if (!groupMap.has(key)) {
            groupMap.set(key, {
                category: categoryName,
                key,
                courses: []
            });
        }
        groupMap.get(key).courses.push(course);
    }

    const standardKeys = DEFAULT_PUBLIC_CATEGORY_ORDER.map(c => c.toLowerCase());
    const orderedGroups = [];

    for (let i = 0; i < DEFAULT_PUBLIC_CATEGORY_ORDER.length; i++) {
        const key = standardKeys[i];
        const group = groupMap.get(key);
        if (group && group.courses.length > 0) {
            orderedGroups.push({
                category: DEFAULT_PUBLIC_CATEGORY_ORDER[i],
                key,
                courses: group.courses
            });
        }
    }

    const extraGroups = [...groupMap.values()]
        .filter(g => !standardKeys.includes(g.key) && g.key !== 'other courses' && g.courses.length > 0)
        .sort((a, b) => a.category.localeCompare(b.category, 'en', { sensitivity: 'base' }));

    orderedGroups.push(...extraGroups);

    const otherGroup = groupMap.get('other courses');
    if (otherGroup && otherGroup.courses.length > 0) {
        orderedGroups.push(otherGroup);
    }

    return orderedGroups;
}

/**
 * Returns deduplicated, sorted active course options for registration dropdowns,
 * optionally filtered by normalized category.
 * @param {{ courses?: Array<object>, category?: string | null }} [params]
 * @returns {Array<object>}
 */
export function buildRegistrationCourseOptions({ courses = [], category = null } = {}) {
    const groups = groupCoursesByCategory(courses);
    const targetCategoryKey = category ? getCategoryDedupeKey(category) : null;

    if (!targetCategoryKey) {
        return groups.flatMap(g => g.courses);
    }

    const matchingGroup = groups.find(g => g.key === targetCategoryKey);
    return matchingGroup ? [...matchingGroup.courses] : [];
}

/**
 * Extracts ordered unique categories present in active courses.
 * @param {Array<object>} courses
 * @returns {string[]}
 */
export function getActiveCategoryList(courses = []) {
    return groupCoursesByCategory(courses).map(g => g.category);
}

/**
 * Resolves a URL/user course query (`courseId` and/or `courseName`) against active courses.
 * @param {{ courseId?: string | null, courseName?: string | null }} target
 * @param {Array<object>} activeCourses
 * @returns {{ course: object | null, matchedBy: string | null }}
 */
export function resolveRequestedCourse(target = {}, activeCourses = []) {
    const list = normalizeAndFilterActiveCourses(activeCourses);
    if (list.length === 0) return { course: null, matchedBy: null };

    const rawId = collapseSpaces(target?.courseId);
    if (rawId) {
        const byId = list.find(c => c.id !== null && String(c.id) === rawId);
        if (byId) return { course: byId, matchedBy: 'id' };
    }

    const rawName = collapseSpaces(target?.courseName);
    if (!rawName) return { course: null, matchedBy: null };

    const matched = courseStatusService.resolveCourseForStudent(
        { course: rawName },
        list
    );

    if (matched.course) {
        return { course: matched.course, matchedBy: matched.matchType };
    }

    return { course: null, matchedBy: null };
}

function isColumnSchemaError(err) {
    if (!err) return false;
    return err.code === '42703' || err.code === 'PGRST204' ||
        /column .* does not exist/i.test(err.message || '') ||
        /could not find the .* column/i.test(err.message || '');
}

async function runActivePublicCoursesQuery(supabase) {
    let lastError = null;

    for (const columns of PUBLIC_COLUMN_SELECT_CANDIDATES) {
        const flagColumn = columns.includes('is_active') ? 'is_active' : 'active';
        let query = supabase
            .from('courses')
            .select(columns)
            .eq(flagColumn, true)
            .order('created_at', { ascending: true });

        let res = await query;

        // Fallback if created_at does not exist
        if (res.error && isColumnSchemaError(res.error) && `${res.error.message || ''}`.toLowerCase().includes('created_at')) {
            res = await supabase
                .from('courses')
                .select(columns)
                .eq(flagColumn, true);
        }

        // If `active` column doesn't exist in legacy DB, try `is_active` with same column set
        if (res.error && isColumnSchemaError(res.error) && flagColumn === 'active' && `${res.error.message || ''}`.toLowerCase().includes('active')) {
            const legacyCols = columns.replace(/\bactive\b/g, 'is_active');
            res = await supabase
                .from('courses')
                .select(legacyCols)
                .eq('is_active', true);
        }

        if (!res.error) {
            return res.data || [];
        }

        lastError = res.error;
        if (!isColumnSchemaError(res.error)) {
            throw res.error;
        }
    }

    if (lastError) throw lastError;
    return [];
}

const SEARCH_EXTRA_ALIASES = Object.freeze({
    ...VERIFIED_COURSE_ALIASES,
    'ms office': 'microsoft office',
    'msoffice': 'microsoft office',
    'ms-office': 'microsoft office',
    'office': 'microsoft office',
    'tally': 'tally erp 9'
});

function toCompactSearchToken(value) {
    return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Filters an already-loaded active course list by search query without extra DB queries.
 * Supports case-insensitive partial course names, course codes, and common RN-TECH abbreviations/aliases.
 * @param {Array<object>} courses
 * @param {string} rawQuery
 * @returns {Array<object>}
 */
export function filterCoursesBySearchQuery(courses = [], rawQuery = '') {
    const activeList = normalizeAndFilterActiveCourses(courses);
    const query = collapseSpaces(rawQuery).toLowerCase();
    if (!query) return activeList;

    const compactQuery = toCompactSearchToken(query);
    const queryAliasTargets = new Set();

    if (SEARCH_EXTRA_ALIASES[query]) {
        queryAliasTargets.add(SEARCH_EXTRA_ALIASES[query]);
    }
    if (query.length >= 2) {
        for (const [aliasKey, canonical] of Object.entries(SEARCH_EXTRA_ALIASES)) {
            if (aliasKey === query || aliasKey.startsWith(query)) {
                queryAliasTargets.add(canonical);
            }
        }
    }

    return activeList.filter(course => {
        const normalizedName = courseStatusService.normalizeCourseName(course.course_name);
        if (normalizedName.includes(query)) return true;

        const compactName = toCompactSearchToken(course.course_name);
        if (compactQuery && compactName.includes(compactQuery)) return true;

        const normalizedCode = courseStatusService.normalizeCourseName(course.course_code);
        if (normalizedCode && (normalizedCode === query || normalizedCode.startsWith(query))) {
            return true;
        }
        const compactCode = toCompactSearchToken(course.course_code);
        if (compactQuery && compactCode && (compactCode === compactQuery || compactCode.startsWith(compactQuery))) {
            return true;
        }

        const courseCanonical = VERIFIED_COURSE_ALIASES[normalizedName] || normalizedName;
        if (queryAliasTargets.has(normalizedName) || queryAliasTargets.has(courseCanonical)) {
            return true;
        }
        if (queryAliasTargets.has('microsoft office') && (normalizedName === 'ms-office' || compactName === 'msoffice')) {
            return true;
        }

        return false;
    });
}

/**
 * Broadcasts course catalog changes across same-origin browser tabs
 * even when Supabase Realtime is disabled or offline.
 * @param {object} [eventDetail]
 */
export function broadcastCourseSync(eventDetail = {}) {
    const payload = {
        type: eventDetail.type || 'COURSE_SYNC',
        courseId: eventDetail.courseId || null,
        ts: Date.now()
    };

    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(COURSE_SYNC_STORAGE_KEY, JSON.stringify(payload));
        } catch {
            // Ignore storage errors
        }
    }

    if (typeof BroadcastChannel !== 'undefined') {
        try {
            const bc = new BroadcastChannel(COURSE_SYNC_CHANNEL);
            bc.postMessage(payload);
            bc.close();
        } catch {
            // Ignore BroadcastChannel errors
        }
    }
}

export const courseService = {
    DEFAULT_PUBLIC_CATEGORY_ORDER,
    normalizePublicCategory,
    getCategoryDedupeKey,
    isCourseActive,
    normalizePublicCourse,
    normalizeAndFilterActiveCourses,
    groupCoursesByCategory,
    buildRegistrationCourseOptions,
    getActiveCategoryList,
    resolveRequestedCourse,
    filterCoursesBySearchQuery,
    broadcastCourseSync,

    /**
     * Fetches all administrative courses (active & inactive).
     */
    async fetchAdminCourses(clientOverride = null) {
        const supabase = clientOverride || getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');

        let res = await supabase
            .from('courses')
            .select('*')
            .order('created_at', { ascending: false });

        if (res.error && isColumnSchemaError(res.error) && `${res.error.message || ''}`.toLowerCase().includes('created_at')) {
            res = await supabase
                .from('courses')
                .select('*');
        }

        if (res.error) throw res.error;
        return res.data || [];
    },

    /**
     * Fetches active, publicly visible courses from Supabase `public.courses`.
     */
    async fetchActivePublicCourses(options = {}) {
        const supabase = options.client || getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');

        const rows = await runActivePublicCoursesQuery(supabase);
        return normalizeAndFilterActiveCourses(rows);
    },

    /**
     * Fetches a single course by database ID.
     */
    async fetchCourseById(id, options = {}) {
        if (!id) return null;
        const supabase = options.client || getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');

        const { data, error } = await supabase
            .from('courses')
            .select(PUBLIC_COLUMN_SELECT_CANDIDATES[1])
            .eq('id', id)
            .maybeSingle();

        if (error) throw error;
        return data ? normalizePublicCourse(data) : null;
    },

    /**
     * Fetches active registration course options directly from Supabase.
     */
    async fetchRegistrationCourseOptions({ category = null, client = null } = {}) {
        const activeCourses = await this.fetchActivePublicCourses({ client });
        return buildRegistrationCourseOptions({ courses: activeCourses, category });
    },

    /**
     * Live server-side check confirming a selected course still exists and is active
     * before finalizing student registration.
     */
    async validateCourseAvailability({ courseId = null, courseName = null } = {}, options = {}) {
        const activeCourses = await this.fetchActivePublicCourses(options);
        const { course, matchedBy } = resolveRequestedCourse(
            { courseId, courseName },
            activeCourses
        );

        if (!course || !course.active) {
            return {
                available: false,
                course: null,
                matchedBy: null,
                reason: 'This course is currently unavailable or inactive for new admissions. Please choose an active course.'
            };
        }

        return {
            available: true,
            course,
            matchedBy,
            reason: null
        };
    },

    /**
     * Subscribes to live course table updates via Supabase Realtime, same-origin cross-tab messaging,
     * page visibility focus revalidation, and lightweight fallback polling if Realtime disconnects.
     */
    subscribeToCourseUpdates(onUpdate, options = {}) {
        const supabase = options.client || getSupabase();
        const debounceMs = options.debounceMs ?? 150;
        const fallbackPollMs = options.fallbackPollMs ?? 30000;
        const channelName = options.channelName || `public-courses-sync-${Math.random().toString(36).slice(2, 9)}`;

        let debounceTimer = null;
        let pollTimer = null;
        let realtimeConnected = false;
        let disposed = false;
        let channel = null;
        let bc = null;

        const triggerUpdate = (meta = {}) => {
            if (disposed) return;
            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                if (!disposed) {
                    onUpdate(meta);
                }
            }, debounceMs);
        };

        const startFallbackPolling = () => {
            if (disposed || pollTimer || fallbackPollMs <= 0) return;
            pollTimer = setInterval(() => {
                if (!disposed && !realtimeConnected && (typeof document === 'undefined' || document.visibilityState === 'visible')) {
                    triggerUpdate({ source: 'fallback_poll' });
                }
            }, fallbackPollMs);
        };

        const stopFallbackPolling = () => {
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }
        };

        if (supabase && typeof supabase.channel === 'function') {
            try {
                channel = supabase
                    .channel(channelName)
                    .on(
                        'postgres_changes',
                        { event: '*', schema: 'public', table: 'courses' },
                        (payload) => {
                            triggerUpdate({
                                source: 'realtime',
                                eventType: payload?.eventType || 'CHANGE',
                                payload
                            });
                        }
                    )
                    .subscribe((status) => {
                        if (disposed) return;
                        if (status === 'SUBSCRIBED') {
                            realtimeConnected = true;
                            stopFallbackPolling();
                        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                            realtimeConnected = false;
                            startFallbackPolling();
                        }
                        if (typeof options.onStatusChange === 'function') {
                            options.onStatusChange(status);
                        }
                    });
            } catch (err) {
                console.warn('Course Realtime subscription unavailable, falling back to polling:', err);
                startFallbackPolling();
            }
        } else {
            startFallbackPolling();
        }

        const onStorage = (e) => {
            if (e.key === COURSE_SYNC_STORAGE_KEY && e.newValue) {
                triggerUpdate({ source: 'cross_tab_storage' });
            }
        };

        const onVisibility = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                triggerUpdate({ source: 'visibility_refresh' });
            }
        };

        if (typeof window !== 'undefined') {
            window.addEventListener('storage', onStorage);
        }
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibility);
        }

        if (typeof BroadcastChannel !== 'undefined') {
            try {
                bc = new BroadcastChannel(COURSE_SYNC_CHANNEL);
                bc.onmessage = (msg) => {
                    if (msg?.data) {
                        triggerUpdate({ source: 'broadcast_channel', detail: msg.data });
                    }
                };
            } catch {
                bc = null;
            }
        }

        return {
            isRealtimeConnected: () => realtimeConnected,
            unsubscribe: async () => {
                if (disposed) return;
                disposed = true;
                if (debounceTimer) clearTimeout(debounceTimer);
                stopFallbackPolling();

                if (typeof window !== 'undefined') {
                    window.removeEventListener('storage', onStorage);
                }
                if (typeof document !== 'undefined') {
                    document.removeEventListener('visibilitychange', onVisibility);
                }
                if (bc) {
                    bc.close();
                    bc = null;
                }
                if (channel && supabase && typeof supabase.removeChannel === 'function') {
                    try {
                        await supabase.removeChannel(channel);
                    } catch {
                        // Ignore cleanup errors
                    }
                    channel = null;
                }
            }
        };
    }
};
