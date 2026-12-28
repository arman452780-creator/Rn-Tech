import { getSupabase } from './supabase-client.js';
import { courseService, broadcastCourseSync } from './courseService.js';
import { courseStatusService } from './courseStatusService.js';

function toDetailedSupabaseError(error, status = null) {
    const detailed = new Error(error?.message || 'Supabase database request failed');
    detailed.code = error?.code || null;
    detailed.details = error?.details || null;
    detailed.hint = error?.hint || null;
    detailed.status = status ?? error?.status ?? null;
    return detailed;
}

function extractMissingColumn(error) {
    const msg = `${error?.message || ''} ${error?.details || ''}`;
    const pgrstMatch = /Could not find the '([^']+)' column/i.exec(msg);
    if (pgrstMatch) return pgrstMatch[1];
    const pgMatch = /column "([^"]+)" of relation/i.exec(msg) || /column "([^"]+)" does not exist/i.exec(msg);
    if (pgMatch) return pgMatch[1];
    return null;
}

async function executeCourseMutationWithSchemaAdaptation(supabase, operation, initialPayload, id = null) {
    let payload = { ...initialPayload };
    let lastResult = null;

    for (let attempt = 0; attempt < 8; attempt++) {
        const query = operation === 'insert'
            ? supabase.from('courses').insert([payload]).select()
            : supabase.from('courses').update(payload).eq('id', id).select();

        const res = await query;
        lastResult = res;
        if (!res.error) {
            return res.data?.[0] || null;
        }

        const err = res.error;
        if (err.code === 'PGRST204' || err.code === '42703') {
            const missingCol = extractMissingColumn(err);
            if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
                // Map `active` -> `is_active` if legacy column naming is used
                if (missingCol === 'active' && !Object.prototype.hasOwnProperty.call(payload, 'is_active')) {
                    payload.is_active = payload.active;
                }
                delete payload[missingCol];
                continue;
            }
        }

        // Handle numeric `fees` column receiving descriptive text like "1200 / ₹ 300 (Per Months)"
        if (err.code === '22P02' && payload.fees && typeof payload.fees === 'string') {
            const digitsMatch = /\d+(\.\d+)?/.exec(payload.fees);
            payload.fees = digitsMatch ? Number(digitsMatch[0]) : null;
            continue;
        }

        throw toDetailedSupabaseError(err, res.status);
    }

    throw toDetailedSupabaseError(lastResult?.error || new Error('Course mutation failed'), lastResult?.status);
}

export const adminService = {
    // --- Students ---
    async getAllStudents() {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('students')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data;
    },

    async addStudent(studentData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('students')
            .insert([studentData])
            .select();
        if (error) throw error;
        return data[0];
    },

    async updateStudent(id, studentData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('students')
            .update(studentData)
            .eq('id', id)
            .select();
        if (error) throw error;
        return data[0];
    },

    async deleteStudent(id) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { error } = await supabase
            .from('students')
            .delete()
            .eq('id', id);
        if (error) throw error;
    },

    // --- Courses ---
    async getAllCourses() {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        try {
            return await courseService.fetchAdminCourses(supabase);
        } catch (err) {
            throw toDetailedSupabaseError(err, err?.status);
        }
    },

    async addCourse(courseData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const created = await executeCourseMutationWithSchemaAdaptation(supabase, 'insert', courseData);
        broadcastCourseSync({ type: 'COURSE_CREATED', courseId: created?.id || null });
        return created;
    },

    async updateCourse(id, courseData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const updated = await executeCourseMutationWithSchemaAdaptation(supabase, 'update', courseData, id);
        broadcastCourseSync({ type: 'COURSE_UPDATED', courseId: id });
        return updated;
    },

    async getAssociatedStudentCountForCourse(id, courseSnapshot = null) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');

        const [coursesRes, studentsRes] = await Promise.all([
            courseSnapshot ? Promise.resolve([courseSnapshot]) : courseService.fetchAdminCourses(supabase),
            this.getAllStudents()
        ]);

        const targetCourse = courseSnapshot || (coursesRes || []).find(c => String(c.id) === String(id));
        if (!targetCourse) return 0;

        const stats = courseStatusService.computeCourseWiseStatistics([targetCourse], studentsRes || []);
        const byId = targetCourse.id !== undefined && targetCourse.id !== null
            ? stats.statsByCourseId.get(String(targetCourse.id))
            : null;
        const byName = stats.statsByCourseKey.get(courseStatusService.normalizeCourseName(targetCourse.course_name));
        return (byId || byName)?.TOTAL || 0;
    },

    async deleteCourse(id, options = {}) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');

        const associatedCount = options.skipAssociationCheck
            ? 0
            : await this.getAssociatedStudentCountForCourse(id, options.courseSnapshot || null);

        if (associatedCount > 0) {
            const blockedErr = new Error(
                `Cannot delete this course because ${associatedCount} student record(s) are enrolled in it. Deactivate the course instead to preserve historical student data.`
            );
            blockedErr.code = 'COURSE_HAS_STUDENTS';
            blockedErr.associatedCount = associatedCount;
            throw blockedErr;
        }

        const { error } = await supabase
            .from('courses')
            .delete()
            .eq('id', id);
        if (error) throw toDetailedSupabaseError(error);
        broadcastCourseSync({ type: 'COURSE_DELETED', courseId: id });
    },

    // --- Notices ---
    async getAllNotices() {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('notices')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data;
    },

    async addNotice(noticeData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('notices')
            .insert([noticeData])
            .select();
        return { data, error };
    },

    async updateNotice(id, noticeData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('notices')
            .update(noticeData)
            .eq('id', id)
            .select();
        return { data, error };
    },

    async deleteNotice(id) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { error } = await supabase
            .from('notices')
            .delete()
            .eq('id', id);
        if (error) throw error;
    },

    // --- Upcoming Batches ---
    async getAllBatches() {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('upcoming_batches')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data;
    },

    async addBatch(batchData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('upcoming_batches')
            .insert([batchData])
            .select();
        return { data, error };
    },

    async updateBatch(id, batchData) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('upcoming_batches')
            .update(batchData)
            .eq('id', id)
            .select();
        return { data, error };
    },

    async deleteBatch(id) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { error } = await supabase
            .from('upcoming_batches')
            .delete()
            .eq('id', id);
        if (error) throw error;
    },

    // --- Messages ---
    async getAllMessages() {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');

        const [contactRes, legacyRes] = await Promise.allSettled([
            supabase.from('contact_messages').select('*').order('created_at', { ascending: false }),
            supabase.from('messages').select('*').order('created_at', { ascending: false })
        ]);

        const merged = [];
        const seen = new Set();

        const pushRows = (rows, sourceTable) => {
            if (!Array.isArray(rows)) return;
            for (const row of rows) {
                const key = `${sourceTable}:${row.id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                merged.push({ ...row, _sourceTable: sourceTable });
            }
        };

        if (contactRes.status === 'fulfilled' && !contactRes.value.error) {
            pushRows(contactRes.value.data, 'contact_messages');
        }
        if (legacyRes.status === 'fulfilled' && !legacyRes.value.error) {
            pushRows(legacyRes.value.data, 'messages');
        }

        if (
            (contactRes.status === 'rejected' || contactRes.value?.error) &&
            (legacyRes.status === 'rejected' || legacyRes.value?.error)
        ) {
            throw contactRes.value?.error || legacyRes.value?.error || new Error('Failed to load messages');
        }

        merged.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        return merged;
    },

    async updateMessageStatus(id, status, sourceTable = null) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const tables = sourceTable ? [sourceTable] : ['contact_messages', 'messages'];
        let lastError = null;
        for (const table of tables) {
            const { data, error } = await supabase
                .from(table)
                .update({ status })
                .eq('id', id)
                .select();
            if (!error && Array.isArray(data) && data.length > 0) {
                return { ...data[0], _sourceTable: table };
            }
            if (error) lastError = error;
        }
        if (lastError) throw lastError;
        return null;
    },

    async deleteMessage(id, sourceTable = null) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const tables = sourceTable ? [sourceTable] : ['contact_messages', 'messages'];
        let lastError = null;
        for (const table of tables) {
            const { data, error } = await supabase
                .from(table)
                .delete()
                .eq('id', id)
                .select('id');
            if (!error && Array.isArray(data) && data.length > 0) {
                return true;
            }
            if (error) lastError = error;
        }
        if (lastError) throw lastError;
        return false;
    },

    // --- Gallery ---
    async getAllGallery() {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('gallery')
            .select('*')
            .order('uploaded_at', { ascending: false });
        if (error) throw error;
        return data;
    },

    async uploadMedia(file, category, mediaType, showInSlider = false, mediaLabel = null, mediaFit = 'contain', mediaCrop = null) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const fileExt = file.name.split('.').pop();
        const fileName = `${Math.random()}.${fileExt}`;
        const filePath = `${category}/${fileName}`;

        const { error: uploadError } = await supabase.storage
            .from('gallery')
            .upload(filePath, file);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
            .from('gallery')
            .getPublicUrl(filePath);

        const { data, error: dbError } = await supabase
            .from('gallery')
            .insert([{
                media_url: publicUrl,
                media_type: mediaType,
                category: category,
                show_in_slider: showInSlider,
                media_label: mediaLabel && String(mediaLabel).trim() ? String(mediaLabel).trim() : null,
                media_fit: mediaFit === 'crop' ? 'crop' : 'contain',
                media_crop: mediaCrop || null,
                uploaded_at: new Date()
            }])
            .select();

        if (dbError) throw dbError;
        return data[0];
    },

    async deleteMedia(id, url) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        // Extract path from URL to delete from storage
        const path = url.split('gallery/')[1];
        if (path) {
            await supabase.storage.from('gallery').remove([path]);
        }

        const { error } = await supabase
            .from('gallery')
            .delete()
            .eq('id', id);
        if (error) throw error;
    },

    async updateMediaSliderStatus(id, showInSlider) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('gallery')
            .update({ show_in_slider: showInSlider })
            .eq('id', id)
            .select();
        if (error) throw error;
        return data[0];
    },

    async updateGalleryLabel(id, mediaLabel) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const clean = mediaLabel && String(mediaLabel).trim() ? String(mediaLabel).trim() : null;
        const { data, error } = await supabase
            .from('gallery')
            .update({ media_label: clean })
            .eq('id', id)
            .select()
            .single();
        if (error) throw error;
        return data;
    },

    async updateGalleryFraming(id, mediaFit, mediaCrop) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('gallery')
            .update({ media_fit: mediaFit === 'crop' ? 'crop' : 'contain', media_crop: mediaCrop || null })
            .eq('id', id)
            .select()
            .single();
        if (error) throw error;
        return data;
    },

    async getGallerySliderSettings() {
        const supabase = getSupabase();
        if (!supabase) return { id: 'default', transition: 'fade', duration_ms: 800, display_ms: 4000 };
        const { data, error } = await supabase
            .from('gallery_slider_settings')
            .select('*')
            .eq('id', 'default')
            .maybeSingle();
        if (error || !data) return { id: 'default', transition: 'fade', duration_ms: 800, display_ms: 4000 };
        return data;
    },

    async saveGallerySliderSettings({ transition, duration_ms, display_ms }) {
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase client not initialized');
        const { data, error } = await supabase
            .from('gallery_slider_settings')
            .update({
                transition: transition || 'fade',
                duration_ms: Number(duration_ms || 800),
                display_ms: Number(display_ms || 4000),
                updated_at: new Date().toISOString()
            })
            .eq('id', 'default')
            .select()
            .single();
        if (error) throw error;
        return data;
    }
};
