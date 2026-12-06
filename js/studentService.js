import { getSupabase } from './supabase-client.js';
import { courseStatusService } from './courseStatusService.js';

export const STUDENT_SYNC_CHANNEL = 'rntech-student-sync';
export const CACHE_KEYS = Object.freeze({
    RECENT_STUDENTS: 'rntech_recent_students_cache',
    COURSE_STATS: 'rntech_course_stats_cache',
    DASHBOARD_STATS: 'rntech_dashboard_stats_cache',
    STUDENTS_LIST: 'rntech_students_cache',
    SYNC_TIMESTAMP: 'rntech_last_student_sync',
    PENDING_STORAGE_CLEANUP: 'rntech_pending_storage_cleanup'
});

const SHARED_ASSET_FILENAMES = new Set([
    'director.jpeg',
    'authorized signature.jpg',
    'favicon.jpg',
    'iso.jpg',
    'nielit.jpg',
    'nsdc logo.jpg',
    'digital india.jpg'
]);

const _deletingStudentIds = new Set();

export function extractStorageObjectPath(fileUrl, expectedBucket = null) {
    if (!fileUrl || typeof fileUrl !== 'string') return null;
    const trimmed = fileUrl.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

    try {
        const parsed = new URL(trimmed);
        // Only clean up files hosted in Supabase Storage, never external avatar/CDN URLs
        const match = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/.exec(parsed.pathname);
        if (!match) return null;

        const bucket = decodeURIComponent(match[1]);
        const objectPath = decodeURIComponent(match[2]).replace(/^\/+/, '');
        if (!bucket || !objectPath || objectPath.includes('..')) return null;
        if (expectedBucket && bucket !== expectedBucket) return null;

        const filename = objectPath.split('/').pop()?.toLowerCase() || '';
        if (SHARED_ASSET_FILENAMES.has(filename)) return null;

        return { bucket, path: objectPath };
    } catch {
        return null;
    }
}

export function invalidateStudentCaches(eventDetail = {}) {
    if (typeof localStorage !== 'undefined') {
        try {
            const rawRecent = localStorage.getItem(CACHE_KEYS.RECENT_STUDENTS);
            if (rawRecent) {
                const parsed = JSON.parse(rawRecent);
                if (Array.isArray(parsed) && eventDetail.studentId) {
                    const filtered = parsed.filter(
                        s => s?.id !== eventDetail.studentId && s?.student_id !== eventDetail.studentCode
                    );
                    localStorage.setItem(CACHE_KEYS.RECENT_STUDENTS, JSON.stringify(filtered));
                } else if (!eventDetail.studentId) {
                    localStorage.removeItem(CACHE_KEYS.RECENT_STUDENTS);
                }
            }
        } catch {
            localStorage.removeItem(CACHE_KEYS.RECENT_STUDENTS);
        }

        try {
            localStorage.removeItem(CACHE_KEYS.COURSE_STATS);
            localStorage.removeItem(CACHE_KEYS.DASHBOARD_STATS);
            localStorage.removeItem(CACHE_KEYS.STUDENTS_LIST);
            localStorage.setItem(
                CACHE_KEYS.SYNC_TIMESTAMP,
                JSON.stringify({
                    type: eventDetail.type || 'STUDENT_SYNC',
                    studentId: eventDetail.studentId || null,
                    ts: Date.now()
                })
            );
        } catch {
            // Ignore storage quota errors
        }
    }

    if (typeof BroadcastChannel !== 'undefined') {
        try {
            const bc = new BroadcastChannel(STUDENT_SYNC_CHANNEL);
            bc.postMessage({
                type: eventDetail.type || 'STUDENT_SYNC',
                studentId: eventDetail.studentId || null,
                ts: Date.now()
            });
            bc.close();
        } catch {
            // Ignore BroadcastChannel errors
        }
    }
}

export function subscribeToCrossTabSync(callback) {
    let bc = null;
    const onStorage = (e) => {
        if (e.key !== CACHE_KEYS.SYNC_TIMESTAMP || !e.newValue) return;
        try {
            callback(JSON.parse(e.newValue));
        } catch {
            callback({ type: 'STUDENT_SYNC', ts: Date.now() });
        }
    };

    if (typeof window !== 'undefined') {
        window.addEventListener('storage', onStorage);
    }

    if (typeof BroadcastChannel !== 'undefined') {
        try {
            bc = new BroadcastChannel(STUDENT_SYNC_CHANNEL);
            bc.onmessage = (msg) => {
                if (msg?.data) callback(msg.data);
            };
        } catch {
            bc = null;
        }
    }

    return () => {
        if (typeof window !== 'undefined') {
            window.removeEventListener('storage', onStorage);
        }
        if (bc) {
            bc.close();
        }
    };
}

function getPendingStorageQueue() {
    if (typeof localStorage === 'undefined') return [];
    try {
        const raw = localStorage.getItem(CACHE_KEYS.PENDING_STORAGE_CLEANUP);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function setPendingStorageQueue(items) {
    if (typeof localStorage === 'undefined') return;
    try {
        if (!items || items.length === 0) {
            localStorage.removeItem(CACHE_KEYS.PENDING_STORAGE_CLEANUP);
        } else {
            localStorage.setItem(CACHE_KEYS.PENDING_STORAGE_CLEANUP, JSON.stringify(items));
        }
    } catch {
        // Ignore storage errors
    }
}

function isMissingColumnError(error, columnNames = []) {
    if (!error) return false;
    const msg = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`.toLowerCase();
    if (error.code === 'PGRST204' || error.code === '42703') {
        return true;
    }
    return columnNames.some(col => msg.includes(col.toLowerCase()));
}

export const studentService = {
    // Generate Registration Number (e.g., RNT20260001)
    async generateRegistrationNo(admissionYear) {
        const supabase = getSupabase();
        const yearStr = admissionYear ? admissionYear.split('-')[0] : new Date().getFullYear().toString();
        const prefix = `RNT${yearStr}`;

        const { data, error } = await supabase
            .from('students')
            .select('registration_no')
            .like('registration_no', `${prefix}%`)
            .order('registration_no', { ascending: false })
            .limit(1);

        if (error) throw error;

        if (data && data.length > 0) {
            const lastRegNo = data[0].registration_no;
            const lastNum = parseInt(lastRegNo.replace(prefix, ''), 10);
            const nextNum = lastNum + 1;
            return `${prefix}${nextNum.toString().padStart(4, '0')}`;
        } else {
            return `${prefix}0001`;
        }
    },

    // Generate Student ID (e.g., RNTS250001)
    async generateStudentId() {
        const supabase = getSupabase();
        const yearShort = new Date().getFullYear().toString().slice(-2);
        const prefix = `RNTS${yearShort}`;

        const { data, error } = await supabase
            .from('students')
            .select('student_id')
            .like('student_id', `${prefix}%`)
            .order('student_id', { ascending: false })
            .limit(1);

        if (error) throw error;

        if (data && data.length > 0) {
            const lastId = data[0].student_id;
            const lastNum = parseInt(lastId.replace(prefix, ''), 10);
            const nextNum = lastNum + 1;
            return `${prefix}${nextNum.toString().padStart(4, '0')}`;
        } else {
            return `${prefix}0001`;
        }
    },

    // Register a new student
    async registerStudent(studentData) {
        const supabase = getSupabase();
        
        try {
            const registrationNo = studentData.registration_no || await this.generateRegistrationNo(studentData.admission_year);
            const studentId = studentData.student_id || await this.generateStudentId();

            let resolvedCourseId = studentData.course_id || null;
            if (!resolvedCourseId && studentData.course) {
                try {
                    const { data: coursesData } = await supabase
                        .from('courses')
                        .select('id, course_name, course_code');
                    if (Array.isArray(coursesData) && coursesData.length > 0) {
                        const matched = courseStatusService.resolveCourseForStudent(studentData, coursesData);
                        if (matched.course?.id) {
                            resolvedCourseId = matched.course.id;
                        }
                    }
                } catch {
                    // Non-blocking: course_id lookup optional if courses table is unavailable
                }
            }

            const lifecycle = courseStatusService.calculateStudentCourseStatus(studentData);
            const {
                registration_verification_token: verificationToken,
                ...cleanStudentData
            } = studentData || {};

            const finalData = {
                ...cleanStudentData,
                registration_no: registrationNo,
                student_id: studentId,
                status: 'Active',
                ...(resolvedCourseId ? { course_id: resolvedCourseId } : {}),
                ...(lifecycle.completionDateIso ? { course_end_date: lifecycle.completionDateIso } : {}),
                ...(typeof verificationToken === 'string' && verificationToken.trim()
                    ? { registration_verification_token: verificationToken.trim() }
                    : {})
            };

            let { data, error } = await supabase
                .from('students')
                .insert([finalData])
                .select();

            // Fallback cleanly if optional migration columns (course_end_date, course_id) have not been applied yet
            if (error && isMissingColumnError(error, ['course_end_date', 'course_id'])) {
                const { course_end_date: _ignoredEnd, course_id: _ignoredCourseId, ...legacyData } = finalData;
                const retry = await supabase
                    .from('students')
                    .insert([legacyData])
                    .select();
                data = retry.data;
                error = retry.error;
            }

            if (error) throw error;
            const created = data[0];
            invalidateStudentCaches({ type: 'STUDENT_CREATED', studentId: created?.id, course: created?.course });
            return created;
        } catch (error) {
            console.error("Error registering student:", error);
            throw error;
        }
    },

    // Get all students
    async getAllStudents() {
        const supabase = getSupabase();
        const { data, error } = await supabase
            .from('students')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;
        return data;
    },

    // Update student
    async updateStudent(id, updates) {
        const supabase = getSupabase();
        const payload = {
            ...updates,
            updated_at: new Date().toISOString()
        };

        let { data, error } = await supabase
            .from('students')
            .update(payload)
            .eq('id', id)
            .select();

        if (error && isMissingColumnError(error, ['course_end_date', 'administrative_status', 'course_id'])) {
            const {
                course_end_date: _c,
                administrative_status: _a,
                course_id: _cid,
                ...legacyPayload
            } = payload;
            const retry = await supabase
                .from('students')
                .update(legacyPayload)
                .eq('id', id)
                .select();
            data = retry.data;
            error = retry.error;
        }

        if (error) throw error;
        if (!data || data.length === 0) {
            throw new Error("Update Failed: RLS Policy blocked the operation.");
        }
        invalidateStudentCaches({ type: 'STUDENT_UPDATED', studentId: id, course: data[0]?.course });
        return data[0];
    },

    // Update administrative status override (ON_HOLD, CANCELLED, or null for automatic)
    async updateAdministrativeStatus(id, administrativeStatus, studentSnapshot = null) {
        const supabase = getSupabase();
        const legacyStatus =
            administrativeStatus === courseStatusService.COURSE_STATUS.ON_HOLD
                ? 'On Hold'
                : administrativeStatus === courseStatusService.COURSE_STATUS.CANCELLED
                    ? 'Cancelled'
                    : 'Active';

        const payload = {
            administrative_status: administrativeStatus || null,
            status: legacyStatus,
            updated_at: new Date().toISOString()
        };

        if (studentSnapshot) {
            const lifecycle = courseStatusService.calculateStudentCourseStatus({
                ...studentSnapshot,
                administrative_status: administrativeStatus || null,
                status: legacyStatus
            });
            if (lifecycle.completionDateIso) {
                payload.course_end_date = lifecycle.completionDateIso;
            }
        }

        let { data, error } = await supabase
            .from('students')
            .update(payload)
            .eq('id', id)
            .select();

        if (error && isMissingColumnError(error, ['administrative_status', 'course_end_date'])) {
            const { administrative_status: _a, course_end_date: _c, ...legacyPayload } = payload;
            const retry = await supabase
                .from('students')
                .update(legacyPayload)
                .eq('id', id)
                .select();
            data = retry.data;
            error = retry.error;
        }

        if (error) throw error;
        if (!data || data.length === 0) {
            throw new Error("Update Failed: RLS Policy blocked the operation.");
        }
        invalidateStudentCaches({ type: 'STUDENT_UPDATED', studentId: id, course: data[0]?.course });
        return data[0];
    },

    /**
     * Centralized permanent student deletion:
     * 1. Prevents concurrent duplicate deletions for the same ID.
     * 2. Fetches authoritative student snapshot by primary key `id`.
     * 3. Deletes the student row by primary key `id` (never by name/mobile).
     * 4. Invalidates student, recent applications, course, and dashboard caches.
     * 5. Removes exclusively student-owned storage objects (photo / stored PDF if any),
     *    queuing failed storage paths for retry instead of silently ignoring them.
     */
    async deleteStudent(id) {
        if (!id || typeof id !== 'string') {
            throw new Error('A valid student database ID is required for deletion.');
        }
        if (_deletingStudentIds.has(id)) {
            throw new Error('Deletion is already in progress for this student.');
        }

        _deletingStudentIds.add(id);
        const supabase = getSupabase();

        try {
            // 1. Fetch authoritative record before deleting
            const { data: snapshot, error: fetchError } = await supabase
                .from('students')
                .select('*')
                .eq('id', id)
                .maybeSingle();

            if (fetchError) throw fetchError;
            if (!snapshot) {
                throw new Error('Student record was not found or has already been deleted.');
            }

            // 2. Delete student record by unique primary key ID
            const { data: deletedRows, error: deleteError } = await supabase
                .from('students')
                .delete()
                .eq('id', id)
                .select();

            if (deleteError) throw deleteError;
            if (!deletedRows || deletedRows.length === 0) {
                throw new Error("Action blocked by database. Please check Supabase RLS (Row Level Security) policies for DELETE on the 'students' table.");
            }

            // 3. Invalidate all student/dashboard/course caches and notify other admin tabs
            invalidateStudentCaches({
                type: 'STUDENT_DELETED',
                studentId: id,
                studentCode: snapshot.student_id,
                course: snapshot.course
            });

            // 4. Collect exclusively student-owned Supabase Storage objects for cleanup
            const storageTargetsByBucket = new Map();
            const candidateUrls = [
                { url: snapshot.profile_photo_url, bucket: 'student-photos' },
                { url: snapshot.registration_pdf_url, bucket: null },
                { url: snapshot.pdf_url, bucket: null }
            ];

            for (const candidate of candidateUrls) {
                const parsed = extractStorageObjectPath(candidate.url, candidate.bucket);
                if (!parsed) continue;
                if (!storageTargetsByBucket.has(parsed.bucket)) {
                    storageTargetsByBucket.set(parsed.bucket, new Set());
                }
                storageTargetsByBucket.get(parsed.bucket).add(parsed.path);
            }

            const removedPaths = [];
            const failedCleanupItems = [];

            for (const [bucket, pathSet] of storageTargetsByBucket.entries()) {
                const paths = [...pathSet];
                if (paths.length === 0) continue;
                try {
                    const { error: storageErr } = await supabase.storage
                        .from(bucket)
                        .remove(paths);
                    if (storageErr) {
                        throw storageErr;
                    }
                    removedPaths.push(...paths.map(p => `${bucket}/${p}`));
                } catch (storageErr) {
                    console.error(`Storage cleanup failed for bucket ${bucket}:`, storageErr);
                    failedCleanupItems.push({
                        bucket,
                        paths,
                        studentId: id,
                        studentName: snapshot.student_name || 'Student',
                        failedAt: new Date().toISOString(),
                        error: storageErr?.message || 'Storage removal failed'
                    });
                }
            }

            if (failedCleanupItems.length > 0) {
                const existingQueue = getPendingStorageQueue();
                setPendingStorageQueue([...existingQueue, ...failedCleanupItems]);
                return {
                    deleted: true,
                    student: snapshot,
                    storageCleanup: {
                        success: false,
                        removedPaths,
                        failedItems: failedCleanupItems,
                        error: failedCleanupItems[0].error
                    }
                };
            }

            return {
                deleted: true,
                student: snapshot,
                storageCleanup: {
                    success: true,
                    removedPaths,
                    failedItems: [],
                    error: null
                }
            };
        } finally {
            _deletingStudentIds.delete(id);
        }
    },

    getPendingStorageCleanupCount() {
        return getPendingStorageQueue().length;
    },

    async retryPendingStorageCleanup() {
        const queue = getPendingStorageQueue();
        if (queue.length === 0) {
            return { retriedCount: 0, succeededCount: 0, remainingCount: 0, errors: [] };
        }

        const supabase = getSupabase();
        const remaining = [];
        const errors = [];
        let succeededCount = 0;

        for (const item of queue) {
            try {
                const { error } = await supabase.storage.from(item.bucket).remove(item.paths);
                if (error) throw error;
                succeededCount += 1;
            } catch (err) {
                remaining.push({ ...item, error: err?.message || 'Retry failed' });
                errors.push(err?.message || 'Retry failed');
            }
        }

        setPendingStorageQueue(remaining);
        return {
            retriedCount: queue.length,
            succeededCount,
            remainingCount: remaining.length,
            errors
        };
    },

    subscribeToCrossTabSync,
    invalidateStudentCaches,
    extractStorageObjectPath,

    // Upload student photo
    async uploadStudentPhoto(file, path) {
        const supabase = getSupabase();
        try {
            const { data, error } = await supabase.storage
                .from('student-photos')
                .upload(path, file, {
                    cacheControl: '3600',
                    upsert: true
                });

            if (error) throw error;

            const { data: publicUrlData } = supabase.storage
                .from('student-photos')
                .getPublicUrl(path);

            return `${publicUrlData.publicUrl}?t=${new Date().getTime()}`;
        } catch (error) {
            console.error('Error uploading photo:', error);
            throw error;
        }
    },
    
    // Delete student photo
    async deleteStudentPhoto(path) {
        const supabase = getSupabase();
        try {
            const { error } = await supabase.storage
                .from('student-photos')
                .remove([path]);
            if (error) throw error;
            return true;
        } catch (error) {
            console.error('Error deleting photo:', error);
            throw error;
        }
    },

    // Subscribe to real-time changes
    subscribeToStudents(callback) {
        const supabase = getSupabase();
        const channel = supabase.channel('students-changes')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'students' },
                (payload) => {
                    callback(payload);
                }
            )
            .subscribe();
        
        return channel;
    }
};
