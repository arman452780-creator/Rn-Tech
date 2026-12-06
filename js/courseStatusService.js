/**
 * RN-TECH Automatic Course Duration & Student Status Management Service
 *
 * Single source of truth for:
 * - Asia/Kolkata (IST) calendar date handling
 * - Calendar-accurate course duration parsing and end-date calculation
 * - Student course lifecycle status evaluation (ACTIVE, ENDING_SOON, COMPLETED,
 *   UPCOMING, ON_HOLD, CANCELLED, DATA_INCOMPLETE)
 * - Course progress metrics and aggregate status summary counters
 */

export const IST_TIMEZONE = 'Asia/Kolkata';
export const ENDING_SOON_THRESHOLD_DAYS = 15;
const MS_PER_DAY = 86400000;

export const COURSE_STATUS = Object.freeze({
    ACTIVE: 'ACTIVE',
    ENDING_SOON: 'ENDING_SOON',
    COMPLETED: 'COMPLETED',
    UPCOMING: 'UPCOMING',
    ON_HOLD: 'ON_HOLD',
    CANCELLED: 'CANCELLED',
    DATA_INCOMPLETE: 'DATA_INCOMPLETE'
});

export const STATUS_META = Object.freeze({
    [COURSE_STATUS.ACTIVE]: Object.freeze({
        code: COURSE_STATUS.ACTIVE,
        label: 'ACTIVE',
        title: 'Active',
        badgeClass: 'status-lifecycle-active',
        progressClass: 'progress-fill-active',
        color: '#10b981'
    }),
    [COURSE_STATUS.ENDING_SOON]: Object.freeze({
        code: COURSE_STATUS.ENDING_SOON,
        label: 'ENDING SOON',
        title: 'Ending Soon',
        badgeClass: 'status-lifecycle-ending-soon',
        progressClass: 'progress-fill-ending-soon',
        color: '#f59e0b'
    }),
    [COURSE_STATUS.COMPLETED]: Object.freeze({
        code: COURSE_STATUS.COMPLETED,
        label: 'COMPLETED',
        title: 'Completed',
        badgeClass: 'status-lifecycle-completed',
        progressClass: 'progress-fill-completed',
        color: '#3b82f6'
    }),
    [COURSE_STATUS.UPCOMING]: Object.freeze({
        code: COURSE_STATUS.UPCOMING,
        label: 'UPCOMING',
        title: 'Upcoming',
        badgeClass: 'status-lifecycle-upcoming',
        progressClass: 'progress-fill-upcoming',
        color: '#a855f7'
    }),
    [COURSE_STATUS.ON_HOLD]: Object.freeze({
        code: COURSE_STATUS.ON_HOLD,
        label: 'ON HOLD',
        title: 'On Hold',
        badgeClass: 'status-lifecycle-on-hold',
        progressClass: 'progress-fill-on-hold',
        color: '#94a3b8'
    }),
    [COURSE_STATUS.CANCELLED]: Object.freeze({
        code: COURSE_STATUS.CANCELLED,
        label: 'CANCELLED',
        title: 'Cancelled',
        badgeClass: 'status-lifecycle-cancelled',
        progressClass: 'progress-fill-cancelled',
        color: '#ef4444'
    }),
    [COURSE_STATUS.DATA_INCOMPLETE]: Object.freeze({
        code: COURSE_STATUS.DATA_INCOMPLETE,
        label: 'DATA INCOMPLETE',
        title: 'Data Incomplete',
        badgeClass: 'status-lifecycle-incomplete',
        progressClass: 'progress-fill-incomplete',
        color: '#64748b'
    })
});

const EMPTY_DURATION_VALUES = new Set(['', 'n/a', 'na', 'none', 'null', 'undefined', '-']);

/**
 * Returns the number of calendar days in a given (1-indexed) month and year.
 * Correctly handles leap years (4, 100, 400 year rules).
 * @param {number} year
 * @param {number} month 1-12
 * @returns {number}
 */
export function getDaysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Checks whether (year, month, day) represents a valid Gregorian calendar date.
 * @param {number} year
 * @param {number} month 1-12
 * @param {number} day 1-31
 * @returns {boolean}
 */
export function isValidCalendarDate(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
        return false;
    }
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
    }
    const probe = new Date(Date.UTC(year, month - 1, day));
    return (
        probe.getUTCFullYear() === year &&
        probe.getUTCMonth() === month - 1 &&
        probe.getUTCDate() === day
    );
}

/**
 * Formats a { year, month, day } date object as 'YYYY-MM-DD'.
 * @param {{ year: number, month: number, day: number } | null} dateParts
 * @returns {string | null}
 */
export function formatIsoDate(dateParts) {
    if (!dateParts) return null;
    const y = String(dateParts.year).padStart(4, '0');
    const m = String(dateParts.month).padStart(2, '0');
    const d = String(dateParts.day).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Formats a { year, month, day } date object for display (e.g. '05 Dec 2026').
 * @param {{ year: number, month: number, day: number } | null} dateParts
 * @returns {string}
 */
export function formatDisplayDate(dateParts) {
    if (!dateParts) return 'N/A';
    const utcDate = new Date(Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day));
    return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    }).format(utcDate);
}

/**
 * Extracts { year, month, day } for a given Date in Asia/Kolkata timezone.
 * @param {Date} [referenceDate]
 * @returns {{ year: number, month: number, day: number }}
 */
export function getDatePartsInIST(referenceDate = new Date()) {
    const date = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: IST_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    const parts = formatter.formatToParts(date);
    const map = {};
    for (const part of parts) {
        if (part.type !== 'literal') {
            map[part.type] = parseInt(part.value, 10);
        }
    }
    return {
        year: map.year,
        month: map.month,
        day: map.day
    };
}

/**
 * Extracts current time-of-day parts in Asia/Kolkata for midnight refresh scheduling.
 * @param {Date} [referenceDate]
 * @returns {{ year: number, month: number, day: number, hour: number, minute: number, second: number }}
 */
export function getDateTimePartsInIST(referenceDate = new Date()) {
    const formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: IST_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    const parts = formatter.formatToParts(referenceDate);
    const map = {};
    for (const part of parts) {
        if (part.type !== 'literal') {
            map[part.type] = parseInt(part.value, 10);
        }
    }
    return {
        year: map.year,
        month: map.month,
        day: map.day,
        hour: map.hour === 24 ? 0 : map.hour,
        minute: map.minute,
        second: map.second
    };
}

/**
 * Computes milliseconds remaining until the next 00:00:02 in Asia/Kolkata.
 * @param {Date} [referenceDate]
 * @returns {number}
 */
export function getMillisecondsUntilNextISTMidnight(referenceDate = new Date()) {
    const ist = getDateTimePartsInIST(referenceDate);
    const elapsedSeconds = ist.hour * 3600 + ist.minute * 60 + ist.second;
    const remainingSeconds = 86400 - elapsedSeconds;
    // Add a 2-second safety buffer so the calendar date in Asia/Kolkata has rolled over
    return Math.max(2000, remainingSeconds * 1000 + 2000);
}

/**
 * Strictly parses a registration/start date input into { year, month, day } without silent rollover.
 * Accepts 'YYYY-MM-DD', ISO timestamps (converted to Asia/Kolkata), 'DD/MM/YYYY', or Date instances.
 * @param {string | Date | null | undefined} input
 * @returns {{ year: number, month: number, day: number } | null}
 */
export function parseCalendarDate(input) {
    if (input === null || input === undefined) return null;

    if (input instanceof Date) {
        if (Number.isNaN(input.getTime())) return null;
        return getDatePartsInIST(input);
    }

    if (typeof input !== 'string') return null;
    const trimmed = input.trim();
    if (!trimmed) return null;

    // 1. Strict YYYY-MM-DD (standard PostgreSQL DATE format)
    const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoDateMatch) {
        const year = parseInt(isoDateMatch[1], 10);
        const month = parseInt(isoDateMatch[2], 10);
        const day = parseInt(isoDateMatch[3], 10);
        return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
    }

    // 2. DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
    if (dmyMatch) {
        const day = parseInt(dmyMatch[1], 10);
        const month = parseInt(dmyMatch[2], 10);
        const year = parseInt(dmyMatch[3], 10);
        return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
    }

    // 3. ISO timestamp with time component (e.g. 2026-03-15T10:30:00Z)
    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(trimmed)) {
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) return null;
        return getDatePartsInIST(parsed);
    }

    return null;
}

/**
 * Parses a course duration string into calendar components.
 * Supports: '1 Month', '01 Months', '3 Months', '6 Months', '12 Months',
 * '18 Months', '1 Year', '1 Year 6 Months', '45 Days', '2 Weeks', etc.
 * Rejects missing, zero, negative, or malformed durations.
 * @param {string | number | null | undefined} durationInput
 * @returns {{ years: number, months: number, weeks: number, days: number, label: string } | null}
 */
export function parseCourseDuration(durationInput) {
    if (durationInput === null || durationInput === undefined) return null;
    const raw = String(durationInput).trim();
    if (!raw || EMPTY_DURATION_VALUES.has(raw.toLowerCase())) {
        return null;
    }

    // Reject explicit negative values anywhere in the string
    if (/(^|\s)-\d/.test(raw)) {
        return null;
    }

    const tokenRegex = /(\d+)\s*(years?|yrs?|y|months?|mos?|mo|m|weeks?|wks?|wk|w|days?|d)\b/gi;
    let years = 0;
    let months = 0;
    let weeks = 0;
    let days = 0;
    let matchedCount = 0;

    // Ensure no unparsed junk tokens exist outside valid units and connectors
    const remainder = raw.replace(tokenRegex, (_, qtyStr, unitRaw) => {
        const qty = parseInt(qtyStr, 10);
        const unit = unitRaw.toLowerCase();
        matchedCount += 1;

        if (unit.startsWith('y')) {
            years += qty;
        } else if (unit.startsWith('m')) {
            months += qty;
        } else if (unit.startsWith('w')) {
            weeks += qty;
        } else if (unit.startsWith('d')) {
            days += qty;
        }
        return ' ';
    });

    const cleanedRemainder = remainder.replace(/[\s,+&]/g, '').replace(/\band\b/gi, '');
    if (matchedCount === 0 || cleanedRemainder.length > 0) {
        return null;
    }

    if (years === 0 && months === 0 && weeks === 0 && days === 0) {
        return null;
    }

    return {
        years,
        months,
        weeks,
        days,
        label: raw
    };
}

/**
 * Adds a parsed calendar duration to a start date, clamping month-end and leap-year dates.
 * Example: 2024-01-31 + 1 Month -> 2024-02-29; 2025-01-31 + 1 Month -> 2025-02-28.
 * @param {{ year: number, month: number, day: number }} startDate
 * @param {{ years: number, months: number, weeks: number, days: number }} duration
 * @returns {{ year: number, month: number, day: number }}
 */
export function addCalendarDuration(startDate, duration) {
    const totalMonths = (duration.years || 0) * 12 + (duration.months || 0);
    const zeroBasedMonth = (startDate.month - 1) + totalMonths;
    const targetYear = startDate.year + Math.floor(zeroBasedMonth / 12);
    const targetMonth = (zeroBasedMonth % 12) + 1;
    const maxDay = getDaysInMonth(targetYear, targetMonth);
    const clampedDay = Math.min(startDate.day, maxDay);

    const extraDays = (duration.weeks || 0) * 7 + (duration.days || 0);
    if (extraDays === 0) {
        return { year: targetYear, month: targetMonth, day: clampedDay };
    }

    const shifted = new Date(Date.UTC(targetYear, targetMonth - 1, clampedDay + extraDays));
    return {
        year: shifted.getUTCFullYear(),
        month: shifted.getUTCMonth() + 1,
        day: shifted.getUTCDate()
    };
}

/**
 * Computes exact whole calendar days between two { year, month, day } dates (end - start).
 * @param {{ year: number, month: number, day: number }} start
 * @param {{ year: number, month: number, day: number }} end
 * @returns {number}
 */
export function diffCalendarDays(start, end) {
    const startUtc = Date.UTC(start.year, start.month - 1, start.day);
    const endUtc = Date.UTC(end.year, end.month - 1, end.day);
    return Math.round((endUtc - startUtc) / MS_PER_DAY);
}

/**
 * Extracts a manual administrative override if present on the student record.
 * Prioritizes `administrative_status`, with fallback to `status` only for explicit
 * On Hold / Cancelled values (for resilience before DB migration or legacy records).
 * @param {object} student
 * @returns {'ON_HOLD' | 'CANCELLED' | null}
 */
export function normalizeAdministrativeStatus(student) {
    if (!student) return null;

    const candidates = [student.administrative_status, student.status];
    for (let i = 0; i < candidates.length; i++) {
        const val = candidates[i];
        if (!val || typeof val !== 'string') continue;
        const normalized = val.trim().toUpperCase().replace(/[\s-]+/g, '_');

        if (normalized === 'ON_HOLD' || normalized === 'HOLD') {
            return COURSE_STATUS.ON_HOLD;
        }
        if (normalized === 'CANCELLED' || normalized === 'CANCELED') {
            return COURSE_STATUS.CANCELLED;
        }
        // If administrative_status is explicitly something else non-override, stop before checking status
        if (i === 0 && normalized !== '') {
            return null;
        }
    }
    return null;
}

/**
 * Resolves the student's registration/start date and course duration without
 * silently inventing defaults or letting catalog edits overwrite enrolled durations.
 * @param {object} student
 * @param {Map<string, object> | Record<string, object> | null} [coursesLookup]
 * @returns {{ rawStartDate: any, rawDuration: any, durationSource: 'student' | 'course' | 'none' }}
 */
export function resolveStudentTimelineInputs(student, coursesLookup = null) {
    const rawStartDate =
        student?.course_start_date !== undefined && student?.course_start_date !== null && String(student.course_start_date).trim() !== ''
            ? student.course_start_date
            : student?.date_of_admission;

    const studentRecordedDuration =
        student?.enrolled_course_duration !== undefined && student?.enrolled_course_duration !== null && String(student.enrolled_course_duration).trim() !== ''
            ? student.enrolled_course_duration
            : student?.course_duration;

    if (studentRecordedDuration !== undefined && studentRecordedDuration !== null && String(studentRecordedDuration).trim() !== '') {
        return {
            rawStartDate,
            rawDuration: studentRecordedDuration,
            durationSource: 'student'
        };
    }

    // Fallback to assigned course catalog duration ONLY if student has no recorded duration
    if (student?.course && coursesLookup) {
        const courseKey = String(student.course).trim().toLowerCase();
        const courseRecord = coursesLookup instanceof Map
            ? coursesLookup.get(courseKey)
            : coursesLookup[courseKey];

        if (courseRecord?.duration && String(courseRecord.duration).trim() !== '') {
            return {
                rawStartDate,
                rawDuration: courseRecord.duration,
                durationSource: 'course'
            };
        }
    }

    return {
        rawStartDate,
        rawDuration: null,
        durationSource: 'none'
    };
}

/**
 * Normalizes a course name or code for deterministic comparison.
 * Collapses repeated whitespace and lowercases without unsafe substring matching.
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function normalizeCourseName(value) {
    if (!value || typeof value !== 'string') return '';
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Verified canonical RN-TECH course aliases (abbreviations, codes, and legacy spellings).
 * Maps normalized alias -> canonical normalized course name.
 * Never maps sub-topics (e.g. "MICROSOFT WORD") to parent diplomas (e.g. "ADCA").
 */
export const VERIFIED_COURSE_ALIASES = Object.freeze({
    // Basic Course
    'bc014': 'microsoft word',
    'ms word': 'microsoft word',
    'ms-word': 'microsoft word',
    'bc011': 'microsoft excel',
    'ms excel': 'microsoft excel',
    'ms-excel': 'microsoft excel',
    'bc013': 'microsoft powerpoint',
    'ms powerpoint': 'microsoft powerpoint',
    'ms-powerpoint': 'microsoft powerpoint',
    'powerpoint': 'microsoft powerpoint',
    'bc016': 'adobe photoshop',
    'photoshop': 'adobe photoshop',
    'bc015': 'adobe page maker',
    'adobe pagemaker': 'adobe page maker',
    'pagemaker': 'adobe page maker',
    'page maker': 'adobe page maker',
    'bc008': 'internet',
    'internet and email': 'internet',
    'internet & email': 'internet',
    'bc018': 'tally erp 9',
    'tally erp9': 'tally erp 9',
    'tally erp.9': 'tally erp 9',
    'bc009': 'marg erp',
    'bc004': 'corel draw',
    'coreldraw': 'corel draw',
    'ctp': 'certificate in tally prime',
    'tally prime': 'certificate in tally prime',

    // Certificate Course
    'cbc': 'certificate in basic computer',
    'basic computer': 'certificate in basic computer',
    'ccfa': 'certificate in computer financial accounting',
    'cfa': 'certificate in financial accounting',
    'dca': 'diploma in computer application',
    'diploma in computer applications': 'diploma in computer application',
    'dfa': 'diploma in financial accounting',
    'doa': 'diploma in office automation',
    'dtp': 'diploma in desktop publishing',
    'cc001': 'ms-office',

    // Diploma Course
    'adca': 'advance diploma in computer application',
    'advanced diploma in computer application': 'advance diploma in computer application',
    'advance diploma in computer applications': 'advance diploma in computer application',
    'advanced diploma in computer applications': 'advance diploma in computer application',
    'pgdca': 'post graduate in diploma in computer application',
    'post graduate diploma in computer application': 'post graduate in diploma in computer application',
    'post graduate diploma in computer applications': 'post graduate in computer application',
    'adfa': 'advance diploma in financial accounting',
    'advanced diploma in financial accounting': 'advance diploma in financial accounting',

    // Language Course
    'html': 'hyper text markup language',
    'hypertext markup language': 'hyper text markup language',
    'xml': 'extensible markup language',
    'c++': 'certificate in c++ programming',
    'c++ programming': 'certificate in c++ programming',
    'ccjp': 'certificate in core java programming',
    'core java': 'certificate in core java programming',
    'java programming': 'certificate in core java programming',
    'certificate in python programming': 'certificate in python programming',
    'python programming': 'certificate in python programming',
    'c#': 'certificate in c# programming',
    'c# programming': 'certificate in c# programming',
    'dhtml': 'dynamic hyper text markup language',
    'dynamic hypertext markup language': 'dynamic hyper text markup language',

    // Typing Course
    'certificate in computer typing': 'certificate in computer typing',
    'bcth': 'basic computer typing in hindi',
    'hindi typing': 'basic computer typing in hindi',
    'bcte': 'basic computer typing in english',
    'english typing': 'basic computer typing in english',
    'dct': 'diploma in computer typing',
    'adcts': 'advance diploma in computer typing & shorthand',
    'advance diploma in computer typing and shorthand': 'advance diploma in computer typing & shorthand',
    'advanced diploma in computer typing & shorthand': 'advance diploma in computer typing & shorthand',
    'ccht': 'certificate in computer hindi typing',
    'ccet': 'certificate in computer english typing',

    // Training Course
    'certificate in c+ training': 'certificate in c+ training',
    'ccpt': 'certificate in c++ training',
    'c++ training': 'certificate in c++ training',
    'cpt': 'certificate in python training',
    'python training': 'certificate in python training',
    'csqlt': 'certificate in sql training',
    'sql training': 'certificate in sql training',

    // English
    'es': 'english spoken',
    'spoken english': 'english spoken',
    'certificate in english': 'english spoken'
});

/**
 * Generates candidate normalized tokens for a student's raw course value,
 * e.g. "ADCA (Advance Diploma...)" -> ["adca (advance diploma...)", "adca", "advance diploma..."]
 * without splitting into unsafe partial words.
 * @param {string} rawCourse
 * @returns {string[]}
 */
function buildCourseCandidateTokens(rawCourse) {
    const normalized = normalizeCourseName(rawCourse);
    if (!normalized) return [];

    const tokens = [normalized];
    const parenMatch = /^(.+?)\s*\(([^)]+)\)$/.exec(normalized);
    if (parenMatch) {
        const outer = normalizeCourseName(parenMatch[1]);
        const inner = normalizeCourseName(parenMatch[2]);
        if (outer && !tokens.includes(outer)) tokens.push(outer);
        if (inner && !tokens.includes(inner)) tokens.push(inner);
    }
    return tokens;
}

/**
 * Builds structured lookup indexes for deterministic student-to-course resolution.
 * @param {Array<object>} courses
 */
export function buildCourseMatcher(courses = []) {
    const byId = new Map();
    const byExactName = new Map();
    const byUniqueCode = new Map();
    const ambiguousCodes = new Set();

    if (Array.isArray(courses)) {
        for (const c of courses) {
            if (!c) continue;
            if (c.id !== undefined && c.id !== null) {
                byId.set(String(c.id), c);
            }
            const nameKey = normalizeCourseName(c.course_name || c.title || c.name);
            if (nameKey && !byExactName.has(nameKey)) {
                byExactName.set(nameKey, c);
            }
            const codeKey = normalizeCourseName(c.course_code);
            if (codeKey) {
                if (byUniqueCode.has(codeKey) && byUniqueCode.get(codeKey) !== c) {
                    ambiguousCodes.add(codeKey);
                } else {
                    byUniqueCode.set(codeKey, c);
                }
            }
        }
        for (const code of ambiguousCodes) {
            byUniqueCode.delete(code);
        }
    }

    return { byId, byExactName, byUniqueCode };
}

/**
 * Resolves a student record to an existing course record deterministically.
 * Precedence:
 * 1. `student.course_id` -> `course.id`
 * 2. Exact normalized course name (`course_name` / `title` / `name`)
 * 3. Unique `course_code`
 * 4. Verified RN-TECH alias/abbreviation map (both student->canonical and course->canonical)
 * Never performs unsafe partial substring matching.
 * @param {object} student
 * @param {Array<object> | ReturnType<typeof buildCourseMatcher>} coursesOrMatcher
 * @returns {{ course: object | null, matchType: 'id' | 'name' | 'code' | 'alias' | 'unmatched' }}
 */
export function resolveCourseForStudent(student, coursesOrMatcher) {
    const matcher = Array.isArray(coursesOrMatcher)
        ? buildCourseMatcher(coursesOrMatcher)
        : (coursesOrMatcher || buildCourseMatcher([]));

    // 1. Stable foreign key match
    if (student?.course_id !== undefined && student?.course_id !== null && String(student.course_id).trim() !== '') {
        const byIdMatch = matcher.byId.get(String(student.course_id));
        if (byIdMatch) {
            return { course: byIdMatch, matchType: 'id' };
        }
    }

    const candidates = buildCourseCandidateTokens(student?.course);
    if (candidates.length === 0) {
        return { course: null, matchType: 'unmatched' };
    }

    // 2. Exact normalized name match
    for (const token of candidates) {
        if (matcher.byExactName.has(token)) {
            return { course: matcher.byExactName.get(token), matchType: 'name' };
        }
    }

    // 3. Unique course_code match
    for (const token of candidates) {
        if (matcher.byUniqueCode.has(token)) {
            return { course: matcher.byUniqueCode.get(token), matchType: 'code' };
        }
    }

    // 4. Verified canonical alias match
    for (const token of candidates) {
        const canonical = VERIFIED_COURSE_ALIASES[token] || token;
        if (matcher.byExactName.has(canonical)) {
            return { course: matcher.byExactName.get(canonical), matchType: 'alias' };
        }
        // Also check if a course's own name resolves via alias to the same canonical name
        for (const [courseNameKey, courseObj] of matcher.byExactName.entries()) {
            const courseCanonical = VERIFIED_COURSE_ALIASES[courseNameKey] || courseNameKey;
            if (courseCanonical === canonical) {
                return { course: courseObj, matchType: 'alias' };
            }
        }
    }

    return { course: null, matchType: 'unmatched' };
}

/**
 * Builds a normalized lookup map from a courses array for O(1) course duration fallback.
 * Includes verified aliases so duration fallback also resolves legacy names cleanly.
 * @param {Array<object>} courses
 * @returns {Map<string, object>}
 */
export function buildCoursesLookup(courses = []) {
    const map = new Map();
    if (!Array.isArray(courses)) return map;
    for (const course of courses) {
        const nameKey = normalizeCourseName(course?.course_name || course?.title || course?.name);
        if (nameKey) {
            map.set(nameKey, course);
            const canonical = VERIFIED_COURSE_ALIASES[nameKey];
            if (canonical && !map.has(canonical)) {
                map.set(canonical, course);
            }
        }
        const codeKey = normalizeCourseName(course?.course_code);
        if (codeKey && !map.has(codeKey)) {
            map.set(codeKey, course);
        }
    }
    for (const [alias, canonical] of Object.entries(VERIFIED_COURSE_ALIASES)) {
        if (!map.has(alias) && map.has(canonical)) {
            map.set(alias, map.get(canonical));
        }
    }
    return map;
}

/**
 * Calculates full lifecycle status and progress metrics for a single student.
 * @param {object} student
 * @param {object} [options]
 * @param {Date} [options.referenceDate] Current instant (defaults to now)
 * @param {Map<string, object> | Record<string, object> | null} [options.coursesLookup]
 * @returns {object}
 */
export function calculateStudentCourseStatus(student, options = {}) {
    const referenceDate = options.referenceDate || new Date();
    const todayIST = getDatePartsInIST(referenceDate);
    const adminOverride = normalizeAdministrativeStatus(student);

    const { rawStartDate, rawDuration, durationSource } = resolveStudentTimelineInputs(
        student,
        options.coursesLookup
    );

    const startDate = parseCalendarDate(rawStartDate);
    const parsedDuration = parseCourseDuration(rawDuration);
    const hasValidTimeline = Boolean(startDate && parsedDuration);

    let endDate = null;
    let totalDays = null;
    let elapsedDays = null;
    let remainingDays = null;
    let daysUntilStart = null;
    let progressPercentage = 0;

    if (hasValidTimeline) {
        endDate = addCalendarDuration(startDate, parsedDuration);
        totalDays = Math.max(0, diffCalendarDays(startDate, endDate));
        const rawElapsed = diffCalendarDays(startDate, todayIST);
        const rawRemaining = diffCalendarDays(todayIST, endDate);

        if (rawElapsed < 0) {
            daysUntilStart = Math.abs(rawElapsed);
            elapsedDays = 0;
            remainingDays = totalDays;
            progressPercentage = 0;
        } else if (rawRemaining <= 0) {
            elapsedDays = totalDays;
            remainingDays = 0;
            progressPercentage = 100;
        } else {
            elapsedDays = Math.max(0, Math.min(totalDays, rawElapsed));
            remainingDays = rawRemaining;
            if (totalDays <= 0) {
                progressPercentage = 0;
            } else {
                // Keep non-completed active/ending-soon courses below 100% until completion date is reached
                const computedPct = Math.round((elapsedDays / totalDays) * 100);
                progressPercentage = Math.max(0, Math.min(99, computedPct));
            }
        }
    }

    let statusCode;
    if (adminOverride === COURSE_STATUS.CANCELLED) {
        statusCode = COURSE_STATUS.CANCELLED;
    } else if (adminOverride === COURSE_STATUS.ON_HOLD) {
        statusCode = COURSE_STATUS.ON_HOLD;
    } else if (!hasValidTimeline) {
        statusCode = COURSE_STATUS.DATA_INCOMPLETE;
    } else if (daysUntilStart !== null && daysUntilStart > 0) {
        statusCode = COURSE_STATUS.UPCOMING;
    } else if (remainingDays <= 0) {
        statusCode = COURSE_STATUS.COMPLETED;
    } else if (remainingDays <= ENDING_SOON_THRESHOLD_DAYS) {
        statusCode = COURSE_STATUS.ENDING_SOON;
    } else {
        statusCode = COURSE_STATUS.ACTIVE;
    }

    const meta = STATUS_META[statusCode];

    return {
        statusCode,
        statusLabel: meta.label,
        statusTitle: meta.title,
        badgeClass: meta.badgeClass,
        progressClass: meta.progressClass,
        statusColor: meta.color,
        isAdministrativeOverride: adminOverride !== null,
        administrativeStatus: adminOverride,
        hasValidTimeline,
        durationSource,
        registrationDateIso: formatIsoDate(startDate),
        registrationDateDisplay: formatDisplayDate(startDate),
        durationDisplay: parsedDuration ? parsedDuration.label : (rawDuration ? String(rawDuration).trim() : 'Missing'),
        hasValidDuration: Boolean(parsedDuration),
        hasValidStartDate: Boolean(startDate),
        completionDateIso: formatIsoDate(endDate),
        completionDateDisplay: formatDisplayDate(endDate),
        totalDays,
        elapsedDays,
        remainingDays,
        daysUntilStart,
        progressPercentage,
        evaluatedAtIstDate: formatIsoDate(todayIST)
    };
}

export function createEmptyStatusCounts() {
    return {
        TOTAL: 0,
        [COURSE_STATUS.ACTIVE]: 0,
        [COURSE_STATUS.ENDING_SOON]: 0,
        [COURSE_STATUS.COMPLETED]: 0,
        [COURSE_STATUS.UPCOMING]: 0,
        [COURSE_STATUS.ON_HOLD]: 0,
        [COURSE_STATUS.CANCELLED]: 0,
        [COURSE_STATUS.DATA_INCOMPLETE]: 0
    };
}

/**
 * Computes aggregate counts across all students for summary cards and filters.
 * Always operates on the full dataset, independent of search/pagination filters.
 * @param {Array<{ lifecycle: object } | object>} studentList
 * @param {object} [options]
 * @returns {Record<string, number>}
 */
export function summarizeStudentStatuses(studentList = [], options = {}) {
    const counts = createEmptyStatusCounts();

    if (!Array.isArray(studentList)) return counts;

    for (const item of studentList) {
        const lifecycle = item?.lifecycle || calculateStudentCourseStatus(item, options);
        counts.TOTAL += 1;
        if (Object.prototype.hasOwnProperty.call(counts, lifecycle.statusCode)) {
            counts[lifecycle.statusCode] += 1;
        }
    }

    return counts;
}

/**
 * Computes comprehensive course-wise student counts, lifecycle breakdowns,
 * and unmatched record diagnostics from actual student records.
 * @param {Array<object>} courses
 * @param {Array<object>} students
 * @param {object} [options]
 */
export function computeCourseWiseStatistics(courses = [], students = [], options = {}) {
    const matcher = buildCourseMatcher(courses);
    const coursesLookup = options.coursesLookup || buildCoursesLookup(courses);
    const statsByCourseId = new Map();
    const statsByCourseKey = new Map();
    const matchedRecords = [];
    const unmatchedStudents = [];

    if (Array.isArray(courses)) {
        for (const c of courses) {
            const counts = createEmptyStatusCounts();
            if (c?.id !== undefined && c?.id !== null) {
                statsByCourseId.set(String(c.id), counts);
            }
            const nameKey = normalizeCourseName(c?.course_name || c?.title || c?.name);
            if (nameKey && !statsByCourseKey.has(nameKey)) {
                statsByCourseKey.set(nameKey, counts);
            }
        }
    }

    if (Array.isArray(students)) {
        for (const student of students) {
            const { course: matchedCourse, matchType } = resolveCourseForStudent(student, matcher);
            const lc = student?.lifecycle || calculateStudentCourseStatus(student, {
                ...options,
                coursesLookup
            });

            if (!matchedCourse) {
                unmatchedStudents.push({
                    student,
                    rawCourse: student?.course || '',
                    statusCode: lc.statusCode
                });
                continue;
            }

            matchedRecords.push({
                studentId: student.id,
                studentCode: student.student_id,
                rawCourse: student.course,
                matchedCourseId: matchedCourse.id,
                matchedCourseName: matchedCourse.course_name || matchedCourse.title || matchedCourse.name,
                matchType,
                statusCode: lc.statusCode
            });

            const targetKey = normalizeCourseName(matchedCourse.course_name || matchedCourse.title || matchedCourse.name);
            let bucket = (matchedCourse.id !== undefined && matchedCourse.id !== null)
                ? statsByCourseId.get(String(matchedCourse.id))
                : null;
            if (!bucket && targetKey) {
                bucket = statsByCourseKey.get(targetKey);
            }
            if (!bucket) {
                bucket = createEmptyStatusCounts();
                if (matchedCourse.id !== undefined && matchedCourse.id !== null) {
                    statsByCourseId.set(String(matchedCourse.id), bucket);
                }
                if (targetKey) {
                    statsByCourseKey.set(targetKey, bucket);
                }
            }

            bucket.TOTAL += 1;
            if (Object.prototype.hasOwnProperty.call(bucket, lc.statusCode)) {
                bucket[lc.statusCode] += 1;
            }
        }
    }

    return {
        statsByCourseId,
        statsByCourseKey,
        matchedCount: matchedRecords.length,
        matchedRecords,
        unmatchedStudents
    };
}

/**
 * Computes dynamic course-wise student counts and lifecycle status breakdowns
 * from actual student records. Resolves abbreviations/aliases and IDs cleanly.
 * @param {Array<object>} courses
 * @param {Array<object>} students
 * @param {object} [options]
 * @returns {Map<string, Record<string, number>>} Map keyed by normalized course name (and aliases for matched courses)
 */
export function summarizeCourseWiseStudentCounts(courses = [], students = [], options = {}) {
    const { statsByCourseKey } = computeCourseWiseStatistics(courses, students, options);
    return statsByCourseKey;
}

/**
 * Sorts courses in descending order of total enrolled student strength
 * (Active, Completed, and all other statuses), with alphabetical course name
 * tie-breaking for equal student counts. Returns a new sorted array.
 * @param {Array<object>} courses
 * @param {{ statsByCourseId?: Map, statsByCourseKey?: Map } | null} courseStats
 * @param {boolean} [studentLoadFailed=false]
 * @returns {Array<object>}
 */
export function sortCoursesByStudentStrength(courses = [], courseStats = null, studentLoadFailed = false) {
    if (!Array.isArray(courses)) return [];

    const getCourseName = (c) => String(c?.course_name || c?.title || c?.name || 'Untitled Course').trim();
    const getTotalCount = (c) => {
        if (studentLoadFailed || !courseStats) return 0;
        const byId = (c?.id !== undefined && c?.id !== null && courseStats.statsByCourseId)
            ? courseStats.statsByCourseId.get(String(c.id))
            : null;
        const byKey = courseStats.statsByCourseKey
            ? courseStats.statsByCourseKey.get(normalizeCourseName(getCourseName(c)))
            : null;
        return (byId || byKey)?.TOTAL || 0;
    };

    return [...courses].sort((a, b) => {
        if (!studentLoadFailed && courseStats) {
            const diff = getTotalCount(b) - getTotalCount(a);
            if (diff !== 0) return diff;
        }
        return getCourseName(a).localeCompare(getCourseName(b), 'en', { sensitivity: 'base' });
    });
}

export const courseStatusService = {
    IST_TIMEZONE,
    ENDING_SOON_THRESHOLD_DAYS,
    COURSE_STATUS,
    STATUS_META,
    getDaysInMonth,
    isValidCalendarDate,
    formatIsoDate,
    formatDisplayDate,
    getDatePartsInIST,
    getDateTimePartsInIST,
    getMillisecondsUntilNextISTMidnight,
    parseCalendarDate,
    parseCourseDuration,
    addCalendarDuration,
    diffCalendarDays,
    normalizeAdministrativeStatus,
    resolveStudentTimelineInputs,
    normalizeCourseName,
    buildCourseMatcher,
    resolveCourseForStudent,
    buildCoursesLookup,
    calculateStudentCourseStatus,
    createEmptyStatusCounts,
    summarizeStudentStatuses,
    computeCourseWiseStatistics,
    summarizeCourseWiseStudentCounts,
    sortCoursesByStudentStrength
};
