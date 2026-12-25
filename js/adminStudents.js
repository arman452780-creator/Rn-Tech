import { authService } from './auth-service.js';
import { studentService } from './studentService.js';
import { adminService } from './admin-service.js';
import { getSupabase } from './supabase-client.js';
import { imageService } from './imageService.js';
import { pdfService } from './pdfService.js';
import { courseStatusService, COURSE_STATUS, parseCalendarDate, diffCalendarDays, getDaysInMonth } from './courseStatusService.js';
import { adminCache } from './adminCache.js';

const tableBody = document.getElementById('studentTableBody');
const searchInput = document.getElementById('searchInput');
const statusSummaryBar = document.getElementById('statusSummaryBar');

// Modal References
const profileModal = document.getElementById('studentProfileModal');
const profileForm = document.getElementById('profileForm');
const deleteConfirmModal = document.getElementById('deleteConfirmModal');
const cancelAdmissionConfirmModal = document.getElementById('cancelAdmissionConfirmModal');

let studentToDelete = null;
let isDeletingStudent = false;
let pendingCancelStudentId = null;
let students = [];
let coursesList = [];
let coursesLookup = new Map();
let activeStatusFilter = 'ALL';
let realtimeChannel = null;
let realtimeReloadTimer = null;
let unsubscribeCrossTabSync = null;
let midnightTimer = null;
let lastEvaluatedIstDate = null;
let currentModalStudentId = null;
let isModalEditMode = false;
const activeBlobUrls = new Set();

// Tooltip Popover state
let tooltipPopover = null;
let pinnedTooltipStudentId = null;
let activeTooltipStudentId = null;

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function init() {
    const user = await authService.getCurrentUser();
    if (!user) {
        window.location.href = 'admin-login.html';
        return;
    }
    adminCache.setSession(user.id);
    window.__RN_ADMIN_UID = user.id;

    initStatusTooltipPopover();
    setupSummaryAndFilterListeners();
    setupAutomaticRefresh();
    unsubscribeCrossTabSync = studentService.subscribeToCrossTabSync(() => {
        loadInitialData();
    });

    const urlParams = new URLSearchParams(window.location.search);
    const openPdfImmediately = urlParams.get('pdfDesign') === '1';
    if (openPdfImmediately) {
        urlParams.delete('pdfDesign');
        const cleanQuery = urlParams.toString();
        const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
    }

    const dataLoadPromise = loadInitialData();
    if (openPdfImmediately) {
        await pdfService.openGlobalDesignEditor();
    }
    await dataLoadPromise;
    setupRealtime();
    checkHighlight();
    console.log('Admin Students Module Loaded');
}

function checkHighlight() {
    const urlParams = new URLSearchParams(window.location.search);
    const highlight = urlParams.get('highlight');
    if (highlight) {
        setTimeout(() => {
            let rowToHighlight = null;
            if (highlight === 'latest') {
                rowToHighlight = tableBody.querySelector('tr');
            } else {
                const rows = tableBody.querySelectorAll('tr');
                for (const r of rows) {
                    if (r.innerHTML.includes(highlight)) {
                        rowToHighlight = r;
                        break;
                    }
                }
            }

            if (rowToHighlight) {
                rowToHighlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
                rowToHighlight.style.transition = 'background-color 1s ease';
                rowToHighlight.style.backgroundColor = 'rgba(0, 242, 255, 0.2)';

                setTimeout(() => {
                    rowToHighlight.style.backgroundColor = 'transparent';
                }, 2000);
            }

            window.history.replaceState({}, document.title, window.location.pathname);
        }, 500);
    }
}

async function loadInitialData() {
    const uid = window.__RN_ADMIN_UID;
    const reqToken = adminCache.beginRequest(uid);
    const cached = adminCache.read(uid, 'students_directory');
    if (cached && Array.isArray(cached.students)) {
        coursesList = cached.coursesList || [];
        coursesLookup = courseStatusService.buildCoursesLookup(coursesList);
        students = cached.students || [];
        refreshLifecycleAndRender();
    }

    try {
        const [coursesResult, studentsResult] = await Promise.allSettled([
            adminService.getAllCourses(),
            studentService.getAllStudents()
        ]);
        if (!adminCache.isCurrent(reqToken)) return;

        if (coursesResult.status === 'fulfilled') {
            coursesList = coursesResult.value || [];
            coursesLookup = courseStatusService.buildCoursesLookup(coursesList);
        } else {
            console.error('Courses load failed:', coursesResult.reason);
        }

        if (studentsResult.status === 'fulfilled') {
            students = studentsResult.value || [];
            refreshLifecycleAndRender();
            adminCache.write(uid, 'students_directory', { coursesList, students }, reqToken);
        } else {
            throw studentsResult.reason;
        }
    } catch (err) {
        console.error('Students load failed:', err);
        if (!cached) {
            tableBody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 3rem; color: #ff4d4d;">Error loading students. Please check the database.</td></tr>';
        }
    }
}

function getEnrichedStudents() {
    return students.map(s => ({
        student: s,
        lifecycle: courseStatusService.calculateStudentCourseStatus(s, { coursesLookup })
    }));
}

function refreshLifecycleAndRender() {
    lastEvaluatedIstDate = courseStatusService.formatIsoDate(
        courseStatusService.getDatePartsInIST()
    );
    const enriched = getEnrichedStudents();
    updateSummaryCounters(enriched);
    renderStudents(enriched);

    // Refresh open profile modal progress if currently viewing
    if (profileModal.classList.contains('active') && currentModalStudentId) {
        const current = students.find(x => x.id === currentModalStudentId);
        if (current) {
            const previewOverrides = isModalEditMode ? getModalTimelinePreviewOverrides() : null;
            updateModalStatusAndProgress(current, previewOverrides);
        }
    }
}

function updateSummaryCounters(enriched) {
    const counts = courseStatusService.summarizeStudentStatuses(
        enriched.map(item => ({ lifecycle: item.lifecycle }))
    );

    const setCount = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    };

    setCount('totalStudentsCount', counts.TOTAL);
    setCount('countAll', counts.TOTAL);
    setCount('countActive', counts[COURSE_STATUS.ACTIVE]);
    setCount('countEndingSoon', counts[COURSE_STATUS.ENDING_SOON]);
    setCount('countCompleted', counts[COURSE_STATUS.COMPLETED]);
    setCount('countUpcoming', counts[COURSE_STATUS.UPCOMING]);
    setCount('countOnHold', counts[COURSE_STATUS.ON_HOLD]);
    setCount('countCancelled', counts[COURSE_STATUS.CANCELLED]);
    setCount('countDataIncomplete', counts[COURSE_STATUS.DATA_INCOMPLETE]);

    renderStatusDistributionBar(counts);
}

function renderStatusDistributionBar(counts) {
    const bar = document.getElementById('statusDistributionBar');
    if (!bar) return;

    const total = counts.TOTAL || 0;
    if (total === 0) {
        bar.innerHTML = '';
        return;
    }

    const segments = [
        { key: COURSE_STATUS.ACTIVE, cls: 'dist-active', label: 'Active' },
        { key: COURSE_STATUS.ENDING_SOON, cls: 'dist-ending-soon', label: 'Ending Soon' },
        { key: COURSE_STATUS.COMPLETED, cls: 'dist-completed', label: 'Completed' },
        { key: COURSE_STATUS.UPCOMING, cls: 'dist-upcoming', label: 'Upcoming' },
        { key: COURSE_STATUS.ON_HOLD, cls: 'dist-on-hold', label: 'On Hold' },
        { key: COURSE_STATUS.CANCELLED, cls: 'dist-cancelled', label: 'Cancelled' },
        { key: COURSE_STATUS.DATA_INCOMPLETE, cls: 'dist-incomplete', label: 'Data Incomplete' }
    ];

    bar.innerHTML = segments
        .filter(seg => (counts[seg.key] || 0) > 0)
        .map(seg => {
            const count = counts[seg.key] || 0;
            const widthPct = ((count / total) * 100).toFixed(2);
            return `<div class="dist-segment ${seg.cls}" style="width: ${widthPct}%;" title="${seg.label}: ${count} (${Math.round((count / total) * 100)}%)"></div>`;
        })
        .join('');
}

function setStatusFilter(newFilter) {
    activeStatusFilter = newFilter || 'ALL';
    if (statusSummaryBar) {
        statusSummaryBar.querySelectorAll('.status-summary-chip').forEach(chip => {
            chip.classList.toggle('active', chip.dataset.statusFilter === activeStatusFilter);
        });
    }
    renderStudents();
}

function setupSummaryAndFilterListeners() {
    if (statusSummaryBar) {
        statusSummaryBar.addEventListener('click', (e) => {
            const chip = e.target.closest('.status-summary-chip');
            if (!chip) return;
            const filter = chip.dataset.statusFilter || 'ALL';
            if (filter !== 'ALL' && activeStatusFilter === filter) {
                setStatusFilter('ALL');
            } else {
                setStatusFilter(filter);
            }
        });
    }
}

const INLINE_PCT_CLASS_MAP = {
    [COURSE_STATUS.ACTIVE]: 'pct-active',
    [COURSE_STATUS.ENDING_SOON]: 'pct-ending-soon',
    [COURSE_STATUS.COMPLETED]: 'pct-completed',
    [COURSE_STATUS.UPCOMING]: 'pct-upcoming',
    [COURSE_STATUS.ON_HOLD]: 'pct-on-hold',
    [COURSE_STATUS.CANCELLED]: 'pct-cancelled',
    [COURSE_STATUS.DATA_INCOMPLETE]: 'pct-incomplete'
};

function getCompletionDateLabel(lc) {
    return lc?.statusCode === COURSE_STATUS.COMPLETED ? 'Completion Date' : 'Expected Completion';
}

function formatDayCount(value) {
    const n = Math.max(0, Number(value) || 0);
    return `${n} ${n === 1 ? 'day' : 'days'}`;
}

function formatCalendarDuration(start, end) {
    const monthDifference = (end.year - start.year) * 12 + end.month - start.month;
    let months = Math.max(0, monthDifference);
    let monthEnd = getCalendarMonthDate(start, months);
    if (diffCalendarDays(monthEnd, end) < 0) {
        months -= 1;
        monthEnd = getCalendarMonthDate(start, months);
    }

    const days = Math.max(0, diffCalendarDays(monthEnd, end));
    const parts = [];
    if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
    if (days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
    return parts.join(' ') || '0 days';
}

function getCalendarMonthDate(date, months) {
    const monthIndex = date.year * 12 + date.month - 1 + months;
    const year = Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    return {
        year,
        month,
        day: Math.min(date.day, getDaysInMonth(year, month))
    };
}

function getInlineProgressDurations(lc) {
    const start = parseCalendarDate(lc.registrationDateIso);
    const end = parseCalendarDate(lc.completionDateIso);
    const evaluated = parseCalendarDate(lc.evaluatedAtIstDate);
    if (!start || !end || !evaluated) {
        return {
            elapsed: formatDayCount(lc.elapsedDays ?? 0),
            remaining: formatDayCount(lc.remainingDays ?? 0)
        };
    }

    const elapsedDays = diffCalendarDays(start, evaluated);
    const totalDays = diffCalendarDays(start, end);
    if (elapsedDays <= 0) {
        return { elapsed: '0 days', remaining: formatCalendarDuration(start, end) };
    }
    if (elapsedDays >= totalDays) {
        return { elapsed: formatCalendarDuration(start, end), remaining: '0 days' };
    }
    return {
        elapsed: formatCalendarDuration(start, evaluated),
        remaining: formatCalendarDuration(evaluated, end)
    };
}

function renderInlineCourseProgress(lc) {
    const isDataIncomplete = lc.statusCode === COURSE_STATUS.DATA_INCOMPLETE || !lc.hasValidTimeline;
    const pct = isDataIncomplete ? 0 : Math.max(0, Math.min(100, lc.progressPercentage || 0));
    const pctText = isDataIncomplete ? 'Progress unavailable' : `${pct}%`;
    const pctClass = INLINE_PCT_CLASS_MAP[lc.statusCode] || 'pct-incomplete';

    const remaining = lc.remainingDays ?? 0;
    const durations = getInlineProgressDurations(lc);

    let subtextHtml = '';
    if (isDataIncomplete) {
        subtextHtml = `<span class="inline-progress-elapsed">Missing date or duration</span>`;
    } else if (lc.statusCode === COURSE_STATUS.COMPLETED) {
        subtextHtml = `
            <span class="inline-progress-elapsed">${escapeHtml(durations.elapsed)} completed</span>
            <span class="inline-progress-remaining">${escapeHtml(durations.remaining)} remaining</span>
        `;
    } else if (lc.statusCode === COURSE_STATUS.UPCOMING) {
        const d = lc.daysUntilStart ?? 0;
        subtextHtml = `
            <span class="inline-progress-elapsed">${escapeHtml(durations.elapsed)} completed</span>
            <span class="inline-progress-remaining">Starts in ${escapeHtml(formatDayCount(d))} (${escapeHtml(formatDayCount(remaining))} total)</span>
        `;
    } else if (lc.statusCode === COURSE_STATUS.CANCELLED) {
        subtextHtml = `
            <span class="inline-progress-elapsed">${escapeHtml(durations.elapsed)} completed</span>
            <span class="inline-progress-remaining">${escapeHtml(durations.remaining)} remaining (Cancelled)</span>
        `;
    } else if (lc.statusCode === COURSE_STATUS.ON_HOLD) {
        subtextHtml = `
            <span class="inline-progress-elapsed">${escapeHtml(durations.elapsed)} completed</span>
            <span class="inline-progress-remaining">${escapeHtml(durations.remaining)} remaining (On hold)</span>
        `;
    } else {
        subtextHtml = `
            <span class="inline-progress-elapsed">${escapeHtml(durations.elapsed)} completed</span>
            <span class="inline-progress-remaining">${escapeHtml(durations.remaining)} remaining</span>
        `;
    }

    const completionLabel = getCompletionDateLabel(lc);
    const titleAttr = lc.hasValidTimeline
        ? `${completionLabel}: ${lc.completionDateDisplay} (${lc.statusLabel})`
        : 'Valid registration date and course duration required';

    return `
        <div class="inline-course-progress mini-progress" title="${escapeHtml(titleAttr)}">
            <div class="inline-progress-header progress-caption">
                <span class="inline-progress-label">Course Progress</span>
                <span class="inline-progress-percent ${pctClass}">${escapeHtml(pctText)}</span>
            </div>
            <div class="inline-progress-track progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
                <div class="inline-progress-fill ${lc.progressClass}" style="width: ${pct}%;"></div>
            </div>
            <div class="inline-progress-subtext progress-caption duration-lines">${subtextHtml}</div>
        </div>
    `;
}

function renderStudents(precomputedEnriched = null) {
    const enriched = precomputedEnriched || getEnrichedStudents();
    const searchTerm = (searchInput?.value || '').trim().toLowerCase();

    if (!precomputedEnriched) {
        updateSummaryCounters(enriched);
    }

    const filtered = enriched.filter(({ student: s, lifecycle }) => {
        const matchesSearch =
            !searchTerm ||
            (s.student_name && s.student_name.toLowerCase().includes(searchTerm)) ||
            (s.email && s.email.toLowerCase().includes(searchTerm)) ||
            (s.registration_no && s.registration_no.toLowerCase().includes(searchTerm)) ||
            (s.student_id && s.student_id.toLowerCase().includes(searchTerm)) ||
            (s.course && s.course.toLowerCase().includes(searchTerm)) ||
            (s.mobile && s.mobile.toLowerCase().includes(searchTerm));

        const matchesStatus =
            activeStatusFilter === 'ALL' || lifecycle.statusCode === activeStatusFilter;

        return matchesSearch && matchesStatus;
    });

    if (filtered.length === 0) {
        const emptyMessage =
            students.length === 0
                ? 'No students registered yet.'
                : 'No students match the selected search or status filter.';
        tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 3rem; color: var(--color-text-dim);">${emptyMessage}</td></tr>`;
        return;
    }

    tableBody.innerHTML = filtered.map(({ student: s, lifecycle: lc }) => `
        <tr>
            <td>
                <div style="width: 40px; height: 40px; border-radius: 4px; overflow: hidden; background: var(--color-accent); display: flex; align-items: center; justify-content: center; font-size: 1.2rem; color: #000; box-shadow: 0 0 10px rgba(224, 184, 90, 0.3);">
                    ${s.profile_photo_url
                        ? `<img src="${escapeHtml(s.profile_photo_url)}" alt="${escapeHtml(s.student_name || 'Student')}" style="width: 100%; height: 100%; object-fit: cover;">`
                        : '<i class="fas fa-user-graduate"></i>'}
                </div>
            </td>
            <td>
                <div class="student-name" style="font-weight: 650;">${escapeHtml(s.student_name || 'N/A')}</div>
            </td>
            <td>${escapeHtml(s.student_id || 'N/A')}</td>
            <td>
                <div class="course-cell-stack">
                    <span class="course">
                        ${escapeHtml(s.course || 'N/A')}
                    </span>
                    ${renderInlineCourseProgress(lc)}
                </div>
            </td>
            <td>${escapeHtml(s.mobile || 'N/A')}</td>
            <td>
                <span class="status-badge status-badge-interactive badge ${lc.badgeClass}"
                      data-student-id="${escapeHtml(s.id)}"
                      tabindex="0"
                      role="button"
                      aria-label="Course status ${escapeHtml(lc.statusLabel)}. Hover or tap for details.">
                    ${escapeHtml(lc.statusLabel)}
                </span>
            </td>
            <td>
                <div class="actions student-actions">
                    <button class="btn btn-icon small" title="View Details" onclick="viewStudent(event, '${escapeHtml(s.id)}')" style="background: none; border: none; color: #00f2ff; cursor: pointer;">
                        <i class="fas fa-eye"></i> View
                    </button>
                    <button class="btn btn-icon small" title="Edit Student" onclick="editStudent('${escapeHtml(s.id)}')" style="background: none; border: none; color: var(--color-accent); cursor: pointer;">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn btn-icon small danger" title="Delete Student" onclick="deleteStudent('${escapeHtml(s.id)}')" style="background: none; border: none; color: #ff4d4d; cursor: pointer;">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

// --- Floating Status Badge Tooltip (Desktop Hover + Mobile Tap) ---
function initStatusTooltipPopover() {
    if (document.getElementById('statusTooltipPopover')) {
        tooltipPopover = document.getElementById('statusTooltipPopover');
        return;
    }

    tooltipPopover = document.createElement('div');
    tooltipPopover.id = 'statusTooltipPopover';
    tooltipPopover.className = 'status-tooltip-popover';
    tooltipPopover.setAttribute('role', 'tooltip');
    document.body.appendChild(tooltipPopover);

    tableBody.addEventListener('mouseover', (e) => {
        const badge = e.target.closest('.status-badge-interactive');
        if (!badge || pinnedTooltipStudentId) return;
        showStatusTooltip(badge, badge.dataset.studentId);
    });

    tableBody.addEventListener('mouseout', (e) => {
        const badge = e.target.closest('.status-badge-interactive');
        if (!badge || pinnedTooltipStudentId) return;
        if (!badge.contains(e.relatedTarget)) {
            hideStatusTooltip();
        }
    });

    tableBody.addEventListener('focusin', (e) => {
        const badge = e.target.closest('.status-badge-interactive');
        if (!badge || pinnedTooltipStudentId) return;
        showStatusTooltip(badge, badge.dataset.studentId);
    });

    tableBody.addEventListener('focusout', (e) => {
        const badge = e.target.closest('.status-badge-interactive');
        if (!badge || pinnedTooltipStudentId) return;
        hideStatusTooltip();
    });

    tableBody.addEventListener('click', (e) => {
        const badge = e.target.closest('.status-badge-interactive');
        if (!badge) return;
        e.stopPropagation();
        const studentId = badge.dataset.studentId;
        if (pinnedTooltipStudentId === studentId) {
            hideStatusTooltip(true);
        } else {
            pinnedTooltipStudentId = studentId;
            showStatusTooltip(badge, studentId);
        }
    });

    tableBody.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const badge = e.target.closest('.status-badge-interactive');
        if (!badge) return;
        e.preventDefault();
        badge.click();
    });

    document.addEventListener('click', (e) => {
        if (
            pinnedTooltipStudentId &&
            !tooltipPopover.contains(e.target) &&
            !e.target.closest('.status-badge-interactive')
        ) {
            hideStatusTooltip(true);
        }
    });

    window.addEventListener('scroll', () => {
        if (activeTooltipStudentId) hideStatusTooltip(true);
    }, { passive: true });
}

function showStatusTooltip(anchorEl, studentId) {
    const s = students.find(x => x.id === studentId);
    if (!s || !tooltipPopover) return;

    const lc = courseStatusService.calculateStudentCourseStatus(s, { coursesLookup });
    activeTooltipStudentId = studentId;

    const elapsedDisplay = lc.hasValidTimeline && lc.elapsedDays !== null
        ? `${lc.elapsedDays} / ${lc.totalDays} day(s)`
        : 'N/A';

    const remainingDisplay = lc.hasValidTimeline
        ? (lc.statusCode === COURSE_STATUS.UPCOMING && lc.daysUntilStart
            ? `Starts in ${lc.daysUntilStart} day(s)`
            : `${lc.remainingDays} day(s)`)
        : 'N/A';

    const progressDisplay = lc.hasValidTimeline ? `${lc.progressPercentage}%` : 'N/A';
    const completionLabel = getCompletionDateLabel(lc);

    tooltipPopover.innerHTML = `
        <div class="status-tooltip-header">
            <span style="font-weight: 600; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 120px;">${escapeHtml(s.student_name || 'Student')}</span>
            <span class="status-badge ${lc.badgeClass}" style="font-size: 0.65rem; padding: 2px 8px;">${escapeHtml(lc.statusLabel)}</span>
        </div>
        <div class="status-tooltip-row">
            <span>Registration Date</span>
            <strong>${escapeHtml(lc.registrationDateDisplay)}</strong>
        </div>
        <div class="status-tooltip-row">
            <span>Course Duration</span>
            <strong>${escapeHtml(lc.durationDisplay)}</strong>
        </div>
        <div class="status-tooltip-row">
            <span>${escapeHtml(completionLabel)}</span>
            <strong>${escapeHtml(lc.completionDateDisplay)}</strong>
        </div>
        <div class="status-tooltip-row">
            <span>Days Completed</span>
            <strong>${escapeHtml(elapsedDisplay)}</strong>
        </div>
        <div class="status-tooltip-row">
            <span>Remaining</span>
            <strong>${escapeHtml(remainingDisplay)}</strong>
        </div>
        <div class="status-tooltip-row">
            <span>Course Progress</span>
            <strong>${escapeHtml(progressDisplay)}</strong>
        </div>
    `;

    tooltipPopover.classList.add('visible');

    // Position safely inside viewport without horizontal overflow
    const rect = anchorEl.getBoundingClientRect();
    const popRect = tooltipPopover.getBoundingClientRect();
    const margin = 10;

    let top = rect.bottom + 8;
    if (top + popRect.height > window.innerHeight - margin) {
        top = Math.max(margin, rect.top - popRect.height - 8);
    }

    let left = rect.left + (rect.width / 2) - (popRect.width / 2);
    left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

    tooltipPopover.style.top = `${top}px`;
    tooltipPopover.style.left = `${left}px`;
}

function hideStatusTooltip(clearPinned = false) {
    if (clearPinned) {
        pinnedTooltipStudentId = null;
    }
    activeTooltipStudentId = null;
    if (tooltipPopover) {
        tooltipPopover.classList.remove('visible');
    }
}

// --- Automatic Midnight (Asia/Kolkata) & Tab-Wake Refresh ---
function scheduleMidnightRefresh() {
    if (midnightTimer) {
        clearTimeout(midnightTimer);
        midnightTimer = null;
    }

    const msUntilMidnight = courseStatusService.getMillisecondsUntilNextISTMidnight();
    midnightTimer = setTimeout(() => {
        refreshLifecycleAndRender();
        scheduleMidnightRefresh();
    }, msUntilMidnight);
}

function setupAutomaticRefresh() {
    scheduleMidnightRefresh();

    const handleVisibilityOrFocus = () => {
        if (document.visibilityState === 'hidden') return;
        const currentIstDate = courseStatusService.formatIsoDate(
            courseStatusService.getDatePartsInIST()
        );
        if (currentIstDate !== lastEvaluatedIstDate) {
            refreshLifecycleAndRender();
        }
        scheduleMidnightRefresh();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
}

function setupRealtime() {
    if (realtimeChannel) return;

    realtimeChannel = studentService.subscribeToStudents((payload) => {
        console.log('Realtime update received:', payload);
        if (realtimeReloadTimer) clearTimeout(realtimeReloadTimer);
        realtimeReloadTimer = setTimeout(() => {
            loadInitialData();
        }, 150);
    });
}

let activePopup = null;
let adminSelectedPhotoFile = null;
let adminRemovedPhoto = false;

function getModalTimelinePreviewOverrides() {
    const doaEl = document.getElementById('inpDoa');
    const durEl = document.getElementById('inpDuration');
    const courseEl = document.getElementById('inpCourse');
    return {
        date_of_admission: doaEl ? doaEl.value : null,
        course_duration: durEl ? durEl.value : null,
        course: courseEl ? courseEl.value : null
    };
}

function updateModalStatusAndProgress(studentRecord, previewOverrides = null) {
    if (!studentRecord) return;
    const effectiveInput = previewOverrides
        ? { ...studentRecord, ...previewOverrides }
        : studentRecord;
    const lc = courseStatusService.calculateStudentCourseStatus(effectiveInput, { coursesLookup });

    // Header badge
    const statusBadge = document.getElementById('profStatus');
    if (statusBadge) {
        statusBadge.innerText = lc.statusLabel;
        statusBadge.className = `status-badge ${lc.badgeClass}`;
        statusBadge.style.background = '';
        statusBadge.style.color = '';
    }

    // Lifecycle Mode text
    const modeInput = document.getElementById('inpLifecycleMode');
    if (modeInput) {
        if (lc.administrativeStatus === COURSE_STATUS.ON_HOLD) {
            modeInput.value = 'Manual Override: On Hold';
        } else if (lc.administrativeStatus === COURSE_STATUS.CANCELLED) {
            modeInput.value = 'Manual Override: Cancelled';
        } else {
            modeInput.value = 'Automatic (Date-Based)';
        }
    }

    // Progress Section
    const progBadge = document.getElementById('progStatusBadge');
    if (progBadge) {
        progBadge.innerText = lc.statusLabel;
        progBadge.className = `status-badge ${lc.badgeClass}`;
    }

    const progPctEl = document.getElementById('progPercentage');
    const progFillEl = document.getElementById('progBarFill');
    const progTrackEl = document.getElementById('progBarTrack');
    const pct = Math.max(0, Math.min(100, lc.progressPercentage || 0));

    if (progPctEl) progPctEl.innerText = lc.hasValidTimeline ? `${pct}%` : '0%';
    if (progFillEl) {
        progFillEl.style.width = `${lc.hasValidTimeline ? pct : 0}%`;
        progFillEl.className = `course-progress-bar-fill ${lc.progressClass}`;
    }
    if (progTrackEl) {
        progTrackEl.setAttribute('aria-valuenow', String(lc.hasValidTimeline ? pct : 0));
    }

    document.getElementById('progStartDate').innerText = lc.registrationDateDisplay;
    document.getElementById('progDuration').innerText = lc.durationDisplay;
    const endDateLabelEl = document.getElementById('progEndDateLabel');
    if (endDateLabelEl) endDateLabelEl.innerText = getCompletionDateLabel(lc);
    document.getElementById('progEndDate').innerText = lc.completionDateDisplay;
    document.getElementById('progDaysCompleted').innerText =
        lc.hasValidTimeline && lc.elapsedDays !== null ? `${lc.elapsedDays} / ${lc.totalDays} days` : 'N/A';
    document.getElementById('progDaysRemaining').innerText =
        lc.hasValidTimeline && lc.remainingDays !== null ? `${lc.remainingDays} day(s)` : 'N/A';
    document.getElementById('progStatusText').innerText = lc.statusLabel;

    const noteEl = document.getElementById('progTimelineNote');
    if (noteEl) {
        if (lc.statusCode === COURSE_STATUS.CANCELLED) {
            noteEl.innerText = 'Admission manually cancelled (overrides automatic timeline)';
        } else if (lc.statusCode === COURSE_STATUS.ON_HOLD) {
            noteEl.innerText = 'Manually placed on hold — original completion date preserved';
        } else if (lc.statusCode === COURSE_STATUS.DATA_INCOMPLETE) {
            noteEl.innerText = 'Valid registration date and course duration required';
        } else if (lc.statusCode === COURSE_STATUS.UPCOMING) {
            noteEl.innerText = `Starts in ${lc.daysUntilStart} day(s) (Asia/Kolkata)`;
        } else if (lc.statusCode === COURSE_STATUS.COMPLETED) {
            noteEl.innerText = 'Scheduled course duration completed';
        } else if (lc.statusCode === COURSE_STATUS.ENDING_SOON) {
            noteEl.innerText = `Ending within ${lc.remainingDays} day(s) (Asia/Kolkata)`;
        } else {
            noteEl.innerText = 'Track course duration and expected completion.';
        }
    }

    // Administrative Override Buttons (Edit Mode)
    const btnHold = document.getElementById('btnPlaceOnHold');
    const btnResume = document.getElementById('btnResumeCourse');
    const btnCancel = document.getElementById('btnCancelAdmission');
    const btnRestore = document.getElementById('btnRestoreAdmission');

    if (btnHold && btnResume && btnCancel && btnRestore) {
        const isOnHold = lc.administrativeStatus === COURSE_STATUS.ON_HOLD;
        const isCancelled = lc.administrativeStatus === COURSE_STATUS.CANCELLED;

        btnHold.style.display = isOnHold ? 'none' : 'inline-flex';
        btnResume.style.display = isOnHold ? 'inline-flex' : 'none';
        btnCancel.style.display = isCancelled ? 'none' : 'inline-flex';
        btnRestore.style.display = isCancelled ? 'inline-flex' : 'none';
    }
}

// Actions
function openProfileModal(s, isEdit = false) {
    if (!s) return;

    currentModalStudentId = s.id;
    adminSelectedPhotoFile = null;
    adminRemovedPhoto = false;

    const photoImg = document.getElementById('profPhotoImg');
    const photoIcon = document.getElementById('profPhotoIcon');
    const downloadBtn = document.getElementById('downloadPhotoBtn');

    if (s.profile_photo_url) {
        photoImg.src = s.profile_photo_url;
        photoImg.style.display = 'block';
        photoIcon.style.display = 'none';

        if (downloadBtn) {
            downloadBtn.style.display = 'block';
            downloadBtn.onclick = async (e) => {
                e.preventDefault();
                try {
                    downloadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                    const response = await fetch(s.profile_photo_url);
                    const blob = await response.blob();
                    const blobUrl = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = blobUrl;
                    a.download = `${(s.student_name || 'Student').replace(/\s+/g, '_')}_Photo.jpg`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(blobUrl);
                } catch (err) {
                    console.error('Download error:', err);
                    window.open(s.profile_photo_url, '_blank');
                } finally {
                    downloadBtn.innerHTML = '<i class="fas fa-download"></i> Photo';
                }
            };
        }
    } else {
        photoImg.style.display = 'none';
        photoIcon.style.display = 'block';
        if (downloadBtn) downloadBtn.style.display = 'none';
    }

    document.getElementById('profName').innerText = s.student_name || 'N/A';
    document.getElementById('profRegNo').innerText = s.registration_no || 'N/A';
    document.getElementById('profStudentId').innerText = s.student_id || 'N/A';

    // Form fields
    document.getElementById('profId').value = s.id || '';
    document.getElementById('inpName').value = s.student_name || '';
    document.getElementById('inpFather').value = s.father_name || '';
    document.getElementById('inpGender').value = s.gender || 'Male';
    document.getElementById('inpDob').value = s.dob || '';
    document.getElementById('inpMobile').value = s.mobile || '';
    document.getElementById('inpGuardianMobile').value = s.guardian_contact || '';
    document.getElementById('inpState').value = s.state || '';
    document.getElementById('inpDistrict').value = s.district || '';
    document.getElementById('inpAddress').value = s.address || '';

    document.getElementById('inpYear').value = s.admission_year || '';
    document.getElementById('inpCategory').value = s.course_category || '';
    document.getElementById('inpCourse').value = s.course || '';
    document.getElementById('inpDuration').value = s.course_duration || '';
    document.getElementById('inpFee').value = s.net_fee || '';
    document.getElementById('inpDoa').value = s.date_of_admission || '';

    updateModalStatusAndProgress(s);
    setProfileEditMode(isEdit);

    profileModal.classList.add('active');
    profileModal.style.visibility = 'visible';
    profileModal.style.opacity = '1';
}

function setProfileEditMode(isEdit) {
    isModalEditMode = isEdit;
    const editableFields = [
        'inpName', 'inpFather', 'inpDob', 'inpMobile', 'inpGuardianMobile',
        'inpState', 'inpDistrict', 'inpAddress', 'inpYear', 'inpCategory',
        'inpCourse', 'inpDuration', 'inpFee', 'inpDoa'
    ];
    const selectFields = ['inpGender'];

    editableFields.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (isEdit) el.removeAttribute('readonly');
        else el.setAttribute('readonly', 'true');
        el.style.border = isEdit ? '1px solid rgba(255,255,255,0.2)' : '1px solid transparent';
        el.style.background = isEdit ? 'rgba(255,255,255,0.05)' : 'transparent';
    });

    selectFields.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (isEdit) el.removeAttribute('disabled');
        else el.setAttribute('disabled', 'true');
        el.style.border = isEdit ? '1px solid rgba(255,255,255,0.2)' : '1px solid transparent';
        el.style.background = isEdit ? 'rgba(255,255,255,0.05)' : 'transparent';
    });

    const modeInput = document.getElementById('inpLifecycleMode');
    if (modeInput) {
        modeInput.style.border = '1px solid transparent';
        modeInput.style.background = 'transparent';
    }

    document.getElementById('editActions').style.display = isEdit ? 'flex' : 'none';
    document.getElementById('toggleEditBtn').style.display = isEdit ? 'none' : 'block';
    document.getElementById('adminPhotoControls').style.display = isEdit ? 'flex' : 'none';

    const overrideSection = document.getElementById('adminOverrideSection');
    if (overrideSection) {
        overrideSection.style.display = isEdit ? 'block' : 'none';
    }

    const photoContainer = document.getElementById('profPhotoContainer');
    if (photoContainer) {
        photoContainer.style.cursor = isEdit ? 'pointer' : 'default';
        photoContainer.onclick = isEdit ? () => document.getElementById('adminPhotoInput').click() : null;
    }
}

function closeProfile() {
    currentModalStudentId = null;
    isModalEditMode = false;
    profileModal.style.opacity = '0';
    profileModal.style.visibility = 'hidden';
    setTimeout(() => {
        profileModal.classList.remove('active');
    }, 300);
}

async function applyAdministrativeStatus(studentId, newAdminStatus) {
    if (!studentId) return;
    const studentRecord = students.find(x => x.id === studentId);
    if (!studentRecord) return;

    const actionButtons = document.querySelectorAll('#adminOverrideSection .btn-status-action');
    actionButtons.forEach(b => { b.disabled = true; });

    try {
        const updated = await studentService.updateAdministrativeStatus(
            studentId,
            newAdminStatus,
            studentRecord
        );

        // Update local state immediately and re-render
        const idx = students.findIndex(x => x.id === studentId);
        if (idx !== -1 && updated) {
            students[idx] = updated;
        }
        refreshLifecycleAndRender();

        const refreshed = students.find(x => x.id === studentId) || updated || studentRecord;
        updateModalStatusAndProgress(refreshed, isModalEditMode ? getModalTimelinePreviewOverrides() : null);

        const messageMap = {
            [COURSE_STATUS.ON_HOLD]: 'Student admission placed on hold.',
            [COURSE_STATUS.CANCELLED]: 'Student admission cancelled.',
            null: 'Student admission restored to automatic lifecycle.'
        };
        showToast(messageMap[newAdminStatus] || 'Administrative status updated.', 'success');
    } catch (err) {
        console.error('Administrative status update failed:', err);
        showToast(err.message || 'Failed to update administrative status.', 'error');
    } finally {
        actionButtons.forEach(b => { b.disabled = false; });
    }
}

window.closeActionPopup = () => {
    if (activePopup) {
        activePopup.classList.remove('active');
        setTimeout(() => {
            if (activePopup && activePopup.parentNode) {
                activePopup.parentNode.removeChild(activePopup);
            }
            activePopup = null;
        }, 200);
    }
};

window.viewStudent = (event, id) => {
    try {
        event.stopPropagation();
        window.closeActionPopup();

        const s = students.find(x => x.id === id);
        if (!s) return;

        const popup = document.createElement('div');
        popup.className = 'action-menu-popup';

        popup.innerHTML = `
            <button class="action-menu-item" id="btn-view-profile">
                <i class="fas fa-user" style="width: 16px; text-align: center;"></i> View Student Profile
            </button>
            <button class="action-menu-item" id="btn-preview-live-pdf">
                <i class="fas fa-eye" style="width: 16px; text-align: center;"></i> Preview / Edit Student PDF
            </button>
            <button class="action-menu-item" id="btn-download-pdf">
                <i class="fas fa-file-pdf" style="width: 16px; text-align: center;"></i> Download Registration Form
            </button>
        `;

        document.body.appendChild(popup);
        activePopup = popup;

        const rect = event.currentTarget.getBoundingClientRect();
        const pw = popup.offsetWidth || 280;
        const ph = popup.offsetHeight || 132;
        const left = Math.max(8, Math.min(window.innerWidth - pw - 8, rect.right - pw));
        const top = (rect.bottom + ph + 10 <= window.innerHeight)
            ? rect.bottom + 6
            : Math.max(8, rect.top - ph - 6);
        popup.style.left = left + 'px';
        popup.style.top = top + 'px';

        requestAnimationFrame(() => {
            popup.classList.add('active');
        });

        popup.querySelector('#btn-view-profile').addEventListener('click', () => {
            openProfileModal(s, false);
            window.closeActionPopup();
        });

        popup.querySelector('#btn-preview-live-pdf').addEventListener('click', async () => {
            try {
                const btn = popup.querySelector('#btn-preview-live-pdf');
                btn.innerHTML = '<i class="fas fa-spinner fa-spin" style="width: 16px; text-align: center;"></i> Loading Editor...';
                btn.disabled = true;
                await pdfService.previewRegistrationPDF(s, s.registration_no, s.student_id);
            } catch (err) {
                console.error('PDF Preview error:', err);
                showToast('Error opening PDF editor', 'error');
            } finally {
                window.closeActionPopup();
            }
        });

        popup.querySelector('#btn-download-pdf').addEventListener('click', async () => {
            try {
                const btn = popup.querySelector('#btn-download-pdf');
                btn.innerHTML = '<i class="fas fa-spinner fa-spin" style="width: 16px; text-align: center;"></i> Generating...';
                btn.disabled = true;

                const result = await pdfService.generateBlob(s.registration_no, s.student_id, s);
                if (result && result.doc) {
                    result.doc.save(`RNTECH_Registration_${s.registration_no}.pdf`);
                } else {
                    showToast('Failed to generate PDF', 'error');
                }
            } catch (err) {
                console.error('PDF Generation error:', err);
                showToast('Error generating PDF', 'error');
            } finally {
                window.closeActionPopup();
            }
        });
    } catch (e) {
        alert('View Error: ' + e.message);
        console.error(e);
    }
};

window.addEventListener('click', (e) => {
    if (activePopup && !activePopup.contains(e.target)) {
        window.closeActionPopup();
    }
});

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        window.closeActionPopup();
        hideStatusTooltip(true);
    }
});

window.editStudent = (id) => {
    try {
        const s = students.find(x => x.id === id);
        openProfileModal(s, true);
    } catch (e) {
        alert('Edit Error: ' + e.message);
        console.error(e);
    }
};

window.deleteStudent = (id) => {
    try {
        const s = students.find(x => x.id === id);
        if (!s) {
            showToast('Student record could not be located.', 'error');
            return;
        }
        const lc = courseStatusService.calculateStudentCourseStatus(s, { coursesLookup });

        studentToDelete = id;
        const previewImg = document.getElementById('deletePreviewPhotoImg');
        const previewIcon = document.getElementById('deletePreviewPhotoIcon');
        if (s.profile_photo_url) {
            previewImg.src = s.profile_photo_url;
            previewImg.style.display = 'block';
            previewIcon.style.display = 'none';
        } else {
            previewImg.src = '';
            previewImg.style.display = 'none';
            previewIcon.style.display = 'block';
        }

        document.getElementById('deletePreviewName').textContent = s.student_name || 'N/A';
        document.getElementById('deletePreviewStudentId').textContent = s.student_id || s.registration_no || 'N/A';
        document.getElementById('deletePreviewCourse').textContent = s.course || 'N/A';

        const statusBadge = document.getElementById('deletePreviewStatus');
        statusBadge.textContent = lc.statusLabel;
        statusBadge.className = `status-badge ${lc.badgeClass}`;

        document.getElementById('deleteAdminPassword').value = '';
        document.getElementById('deletePasswordError').style.display = 'none';
        deleteConfirmModal.classList.add('active');
        deleteConfirmModal.style.visibility = 'visible';
        deleteConfirmModal.style.opacity = '1';
    } catch (e) {
        showToast('Delete Error: ' + e.message, 'error');
    }
};

// Photo Crop/Replace Listeners
const adminPhotoInput = document.getElementById('adminPhotoInput');
if (adminPhotoInput) {
    document.getElementById('adminReplacePhotoBtn').addEventListener('click', () => adminPhotoInput.click());
    document.getElementById('adminRemovePhotoBtn').addEventListener('click', () => {
        adminSelectedPhotoFile = null;
        adminRemovedPhoto = true;
        document.getElementById('profPhotoImg').style.display = 'none';
        document.getElementById('profPhotoIcon').style.display = 'block';
    });

    adminPhotoInput.addEventListener('change', async (e) => {
        if (e.target.files && e.target.files.length > 0) {
            const file = e.target.files[0];
            try {
                const processedBlob = await imageService.openCropEditor(file);
                adminSelectedPhotoFile = new File([processedBlob], 'photo.jpg', { type: 'image/jpeg' });
                adminRemovedPhoto = false;
                const previewUrl = imageService.generatePreviewUrl(processedBlob);
                activeBlobUrls.add(previewUrl);
                document.getElementById('profPhotoImg').src = previewUrl;
                document.getElementById('profPhotoImg').style.display = 'block';
                document.getElementById('profPhotoIcon').style.display = 'none';
            } catch (err) {
                if (err.message !== 'Crop Cancelled') {
                    showToast(err.message || 'Error processing photo', 'error');
                }
            }
            e.target.value = '';
        }
    });
}

// Live preview update when editing timeline fields in modal
['inpDoa', 'inpDuration', 'inpCourse'].forEach(fieldId => {
    const el = document.getElementById(fieldId);
    if (el) {
        el.addEventListener('input', () => {
            if (!isModalEditMode || !currentModalStudentId) return;
            const current = students.find(x => x.id === currentModalStudentId);
            if (current) {
                updateModalStatusAndProgress(current, getModalTimelinePreviewOverrides());
            }
        });
    }
});

// Administrative Override Listeners
const btnPlaceOnHold = document.getElementById('btnPlaceOnHold');
const btnResumeCourse = document.getElementById('btnResumeCourse');
const btnCancelAdmission = document.getElementById('btnCancelAdmission');
const btnRestoreAdmission = document.getElementById('btnRestoreAdmission');

if (btnPlaceOnHold) {
    btnPlaceOnHold.addEventListener('click', () => {
        applyAdministrativeStatus(currentModalStudentId, COURSE_STATUS.ON_HOLD);
    });
}
if (btnResumeCourse) {
    btnResumeCourse.addEventListener('click', () => {
        applyAdministrativeStatus(currentModalStudentId, null);
    });
}
if (btnRestoreAdmission) {
    btnRestoreAdmission.addEventListener('click', () => {
        applyAdministrativeStatus(currentModalStudentId, null);
    });
}
if (btnCancelAdmission && cancelAdmissionConfirmModal) {
    btnCancelAdmission.addEventListener('click', () => {
        if (!currentModalStudentId) return;
        pendingCancelStudentId = currentModalStudentId;
        const s = students.find(x => x.id === pendingCancelStudentId);
        const msgEl = document.getElementById('cancelAdmissionMessage');
        if (msgEl && s) {
            msgEl.textContent = `Are you sure you want to cancel admission for ${s.student_name || 'this student'}? This manual status overrides automatic course tracking until restored.`;
        }
        cancelAdmissionConfirmModal.classList.add('active');
        cancelAdmissionConfirmModal.style.visibility = 'visible';
        cancelAdmissionConfirmModal.style.opacity = '1';
    });
}

function closeCancelAdmissionModal() {
    if (!cancelAdmissionConfirmModal) return;
    cancelAdmissionConfirmModal.style.opacity = '0';
    cancelAdmissionConfirmModal.style.visibility = 'hidden';
    setTimeout(() => cancelAdmissionConfirmModal.classList.remove('active'), 300);
    pendingCancelStudentId = null;
}

const dismissCancelAdmissionBtn = document.getElementById('dismissCancelAdmissionBtn');
const confirmCancelAdmissionBtn = document.getElementById('confirmCancelAdmissionBtn');

if (dismissCancelAdmissionBtn) {
    dismissCancelAdmissionBtn.addEventListener('click', closeCancelAdmissionModal);
}
if (confirmCancelAdmissionBtn) {
    confirmCancelAdmissionBtn.addEventListener('click', async () => {
        const targetId = pendingCancelStudentId;
        closeCancelAdmissionModal();
        if (targetId) {
            await applyAdministrativeStatus(targetId, COURSE_STATUS.CANCELLED);
        }
    });
}

document.getElementById('closeProfileModal').addEventListener('click', closeProfile);
document.getElementById('cancelEditBtn').addEventListener('click', () => {
    const id = document.getElementById('profId').value;
    const s = students.find(x => x.id === id);
    openProfileModal(s, false);
});
document.getElementById('toggleEditBtn').addEventListener('click', () => setProfileEditMode(true));

function closeDeleteModal() {
    if (isDeletingStudent) return;
    deleteConfirmModal.style.opacity = '0';
    deleteConfirmModal.style.visibility = 'hidden';
    setTimeout(() => deleteConfirmModal.classList.remove('active'), 300);
    studentToDelete = null;
}

function revokeTrackedBlobUrls() {
    for (const url of activeBlobUrls) {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
    activeBlobUrls.clear();
}

function showStorageRetryToast(message) {
    const existing = document.getElementById('rn-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'rn-toast';
    toast.className = 'rn-toast error';
    toast.innerHTML = `
        <i class="fas fa-exclamation-circle rn-toast-icon"></i>
        <div class="rn-toast-msg" style="font-weight: 500; font-size: 0.88rem;">${escapeHtml(message)}</div>
        <button type="button" id="retryStorageCleanupBtn" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.78rem; margin-left: 8px;">Retry Cleanup</button>
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);

    const retryBtn = document.getElementById('retryStorageCleanupBtn');
    if (retryBtn) {
        retryBtn.addEventListener('click', async () => {
            retryBtn.disabled = true;
            retryBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            const res = await studentService.retryPendingStorageCleanup();
            toast.remove();
            if (res.remainingCount === 0) {
                showToast('Pending student storage files cleaned up.', 'success');
            } else {
                showStorageRetryToast('Storage cleanup still incomplete. Retry again?');
            }
        });
    }
}

document.getElementById('cancelDeleteBtn').addEventListener('click', closeDeleteModal);

document.getElementById('confirmDeleteBtn').addEventListener('click', async () => {
    if (!studentToDelete || isDeletingStudent) return;

    const targetId = studentToDelete;
    const passwordInput = document.getElementById('deleteAdminPassword');
    const errorMsg = document.getElementById('deletePasswordError');
    const password = passwordInput.value;

    if (!password) {
        errorMsg.textContent = 'Please enter admin password';
        errorMsg.style.display = 'block';
        return;
    }

    const btn = document.getElementById('confirmDeleteBtn');
    const cancelBtn = document.getElementById('cancelDeleteBtn');

    try {
        isDeletingStudent = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Deleting...';
        btn.disabled = true;
        cancelBtn.disabled = true;
        errorMsg.style.display = 'none';

        const currentUser = await authService.getCurrentUser();
        if (!currentUser?.email) {
            throw new Error('Admin session expired. Please sign in again.');
        }

        try {
            await authService.signIn(currentUser.email, password);
        } catch (authErr) {
            errorMsg.textContent = 'Incorrect password';
            errorMsg.style.display = 'block';
            return;
        }

        const result = await studentService.deleteStudent(targetId);

        // Clean up local in-memory state, profile modal if open for deleted student, and temporary blobs
        students = students.filter(s => s.id !== targetId);
        if (currentModalStudentId === targetId) {
            closeProfile();
        }
        revokeTrackedBlobUrls();
        hideStatusTooltip(true);

        isDeletingStudent = false;
        closeDeleteModal();

        // Immediately reflect deletion in table, summary counters, and distribution bar, then re-sync from DB
        refreshLifecycleAndRender();
        await loadInitialData();

        if (result?.storageCleanup && !result.storageCleanup.success) {
            showStorageRetryToast('Student deleted from database, but photo cleanup failed.');
        } else {
            showToast('Student permanently deleted and records synchronized.', 'success');
        }
    } catch (err) {
        console.error('Error deleting student:', err);
        showToast(err?.message || 'Unable to delete student. Database state was not changed.', 'error');
    } finally {
        isDeletingStudent = false;
        btn.innerHTML = 'Permanently Delete';
        btn.disabled = false;
        cancelBtn.disabled = false;
    }
});

profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('profId').value;
    const btn = document.getElementById('saveProfileBtn');
    const existingStudent = students.find(x => x.id === id) || {};

    const formData = new FormData(profileForm);
    const updates = Object.fromEntries(formData.entries());

    if (updates.net_fee) updates.net_fee = Number(updates.net_fee);

    for (const key in updates) {
        if (updates[key] === '') {
            updates[key] = null;
        }
    }

    // Recalculate course_end_date from edited timeline while preserving existing administrative override
    const mergedForCalculation = {
        ...existingStudent,
        ...updates
    };
    const recalculated = courseStatusService.calculateStudentCourseStatus(mergedForCalculation, { coursesLookup });
    updates.course_end_date = recalculated.completionDateIso || null;

    if (coursesList.length > 0 && updates.course) {
        const matched = courseStatusService.resolveCourseForStudent(
            { course: updates.course },
            coursesList
        );
        updates.course_id = matched.course?.id || null;
    }

    // Do not allow automatic status calculation to overwrite manual administrative overrides
    if (!recalculated.isAdministrativeOverride) {
        updates.status = 'Active';
    }

    try {
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
        btn.disabled = true;

        if (adminSelectedPhotoFile) {
            const yearStr = existingStudent.admission_year
                ? existingStudent.admission_year.split('-')[0]
                : new Date().getFullYear().toString();
            updates.profile_photo_url = await imageService.uploadProcessedImage(
                adminSelectedPhotoFile,
                existingStudent.student_id,
                yearStr
            );
        } else if (adminRemovedPhoto) {
            updates.profile_photo_url = null;
        }

        const updatedStudent = await studentService.updateStudent(id, updates);

        await loadInitialData();
        const fresh = students.find(x => x.id === id) || updatedStudent || { id, ...updates };
        openProfileModal(fresh, false);
        showToast('Student details updated successfully!', 'success');
    } catch (err) {
        console.error('Unexpected Update error:', err);
        showToast(err.message || String(err), 'error');
    } finally {
        if (btn) {
            btn.innerHTML = 'Save Updates';
            btn.disabled = false;
        }
    }
});

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (cancelAdmissionConfirmModal?.classList.contains('active')) {
            closeCancelAdmissionModal();
            return;
        }
        closeProfile();
        closeDeleteModal();
    }
});

window.addEventListener('click', (e) => {
    if (e.target === profileModal) closeProfile();
    if (e.target === cancelAdmissionConfirmModal) closeCancelAdmissionModal();
    if (e.target === deleteConfirmModal) {
        closeDeleteModal();
    }
});

// Search Event Listener
searchInput.addEventListener('input', () => renderStudents());

document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
        if (midnightTimer) clearTimeout(midnightTimer);
        if (realtimeReloadTimer) clearTimeout(realtimeReloadTimer);
        if (typeof unsubscribeCrossTabSync === 'function') unsubscribeCrossTabSync();
        revokeTrackedBlobUrls();
        if (realtimeChannel) {
            const supabase = getSupabase();
            await supabase.removeChannel(realtimeChannel);
            realtimeChannel = null;
        }
        await authService.signOut();
        window.location.replace('admin-login.html');
    } catch (err) {
        console.error('Logout error:', err);
        window.location.replace('admin-login.html');
    }
});

// Start the module
init();

// Premium Toast Notification Function
function showToast(message, type = 'success') {
    const existing = document.getElementById('rn-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'rn-toast';
    toast.className = `rn-toast ${type}`;

    const icon = type === 'success'
        ? '<i class="fas fa-check-circle rn-toast-icon"></i>'
        : '<i class="fas fa-exclamation-circle rn-toast-icon"></i>';

    toast.innerHTML = `${icon} <div class="rn-toast-msg" style="font-weight: 500; letter-spacing: 0.5px;">${escapeHtml(message)}</div>`;

    document.body.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 10);

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}
