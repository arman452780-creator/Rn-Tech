import { adminCache } from './adminCache.js';
import {
    isFirebaseConfigured,
    signInWithGoogle,
    signOutAttendance,
    subscribeAttendanceAuth,
    verifyCentralAdminAccess,
    listInstitutes,
    createInstitute,
    getInstituteJoinCode,
    listTeachers,
    assignTeacherToInstitute,
    unassignTeacherFromInstitute,
    linkTeacherByUid,
    listStudentsByInstitute,
    listSignupCourses,
    createSignupCourse,
    updateSignupCourse,
    archiveSignupCourse,
    updateInstituteName,
    DISPLAY_NAME_DEFAULTS,
    getInstituteDisplayName,
    saveInstituteDisplayName,
    listInstituteCourses,
    createInstituteCourse,
    updateInstituteCourse,
    archiveInstituteCourse
} from './attendanceFirebase.js';

const configNoticeCard = document.getElementById('attendanceConfigCard');
const signInCard = document.getElementById('attendanceSignInCard');
const deniedCard = document.getElementById('attendanceDeniedCard');
const dashboardSection = document.getElementById('attendanceDashboardSection');

const googleSignInBtn = document.getElementById('googleSignInBtn');
const signOutBtn = document.getElementById('attendanceSignOutBtn');
const switchAccountBtn = document.getElementById('switchAccountBtn');
const authStatusText = document.getElementById('attendanceAuthStatus');
const deniedEmailEl = document.getElementById('deniedUserEmail');
const deniedUidEl = document.getElementById('deniedUserUid');
const adminEmailBadge = document.getElementById('authorizedAdminEmail');
const addInstituteForm = document.getElementById('addInstituteForm');
const instituteNameInput = document.getElementById('instituteNameInput');
const instituteCodeInput = document.getElementById('instituteCodeInput');
const instituteJoinCodeInput = document.getElementById('instituteJoinCodeInput');
const addInstituteBtn = document.getElementById('addInstituteBtn');
const instituteFormStatus = document.getElementById('instituteFormStatus');
const institutesListEl = document.getElementById('institutesList');
const teachersListEl = document.getElementById('teachersList');
const addTeacherForm = document.getElementById('addTeacherForm');
const teacherUidInput = document.getElementById('teacherUidInput');
const teacherNameInput = document.getElementById('teacherNameInput');
const teacherEmailInput = document.getElementById('teacherEmailInput');
const addTeacherBtn = document.getElementById('addTeacherBtn');
const teacherFormStatus = document.getElementById('teacherFormStatus');
const studentInstituteTabsEl = document.getElementById('studentInstituteTabs');
const studentSearchInput = document.getElementById('studentSearchInput');
const studentsByInstituteListEl = document.getElementById('studentsByInstituteList');
const studentsByInstituteCard = document.getElementById('studentsByInstituteCard');
const teachersPaginationFooter = document.getElementById('teachersPaginationFooter');
const studentsPaginationFooter = document.getElementById('studentsPaginationFooter');
const removeTeacherModal = document.getElementById('removeTeacherModal');
const removeTeacherModalText = document.getElementById('removeTeacherModalText');
const closeRemoveTeacherModal = document.getElementById('closeRemoveTeacherModal');
const cancelRemoveTeacherBtn = document.getElementById('cancelRemoveTeacherBtn');
const confirmRemoveTeacherBtn = document.getElementById('confirmRemoveTeacherBtn');

let activeStudentInstituteId = null;
let studentRosterRequestSeq = 0;
let studentSearchSeq = 0;
const studentRosterCache = new Map();
let cachedTeachers = [];
let teachersPage = 1;
let teachersPageSize = 10;
let cachedStudents = [];
let studentsPage = 1;
let studentsPageSize = 10;
let pendingRemoveTeacherId = null;

let cachedInstitutes = [];

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function refreshInstitutesList() {
    if (!institutesListEl) return;
    institutesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Loading institutes...</div>';
    try {
        const items = await listInstitutes();
        const dnList = await Promise.all(items.map((inst) => getInstituteDisplayName(inst.id)));
        items.forEach((inst, idx) => { inst.displayName = dnList[idx] || null; });
        cachedInstitutes = items;
        renderStudentInstituteTabs(items);
        if (typeof renderInstitutesFooter === 'function') renderInstitutesFooter();
        if (!items.length) {
            institutesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No institutes added yet.</div>';
            return;
        }
        institutesListEl.innerHTML = items.map((inst) => `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.7rem 0.9rem; border-radius: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); flex-wrap: wrap;">
                <div>
                    <div style="font-weight: 600; color: #f8fafc;">${escapeHtml(inst.name)}</div>
                    <div style="font-size: 0.78rem; color: var(--rn-text-muted);">Code: <strong style="color: #00f2ff;">${escapeHtml(inst.normalizedCode || inst.code)}</strong></div>
                </div>
                <div class="dn-display-slot">
                    <div class="dn-small-preview" data-dn-preview="${escapeHtml(inst.id)}"></div>
                    <button type="button" class="dn-showname" data-open-display-name="${escapeHtml(inst.id)}">Display Name</button>
                </div>
                <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                    <a class="btn small" href="admin-institute-payments.html?institute=${encodeURIComponent(inst.id)}">Payments</a>
                    <span class="att-pill" style="margin-top: 0;">${inst.active === false ? 'Inactive' : 'Active'}</span>
                    <button type="button" class="btn btn-outline btn-sm" data-toggle-join-code="${escapeHtml(inst.id)}" style="padding: 0.3rem 0.65rem; font-size: 0.78rem;">Show Join Code</button>
                    <span data-join-code-value="${escapeHtml(inst.id)}" style="display: none; font-family: monospace; font-size: 0.82rem; color: #00f2ff; padding: 0.2rem 0.45rem; border-radius: 6px; background: rgba(0, 242, 255, 0.08);"></span>
                    <button type="button" class="btn btn-outline btn-sm" data-copy-join-code="${escapeHtml(inst.id)}" style="display: none; padding: 0.3rem 0.6rem; font-size: 0.78rem;">Copy</button>
                </div>
            </div>
        `).join('');
        institutesListEl.querySelectorAll('[data-toggle-join-code]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const instId = btn.getAttribute('data-toggle-join-code');
                const valEl = institutesListEl.querySelector(`[data-join-code-value="${instId}"]`);
                const copyBtn = institutesListEl.querySelector(`[data-copy-join-code="${instId}"]`);
                if (!valEl) return;
                if (valEl.style.display !== 'none') {
                    valEl.style.display = 'none';
                    valEl.textContent = '';
                    if (copyBtn) copyBtn.style.display = 'none';
                    btn.textContent = 'Show Join Code';
                    return;
                }
                btn.disabled = true;
                btn.textContent = 'Loading...';
                try {
                    const res = await getInstituteJoinCode(instId);
                    if (res && res.available && res.joinCode) {
                        valEl.textContent = res.joinCode;
                        valEl.style.display = 'inline-block';
                        if (copyBtn) copyBtn.style.display = 'inline-block';
                        btn.textContent = 'Hide Join Code';
                    } else {
                        valEl.textContent = 'Unavailable';
                        valEl.style.display = 'inline-block';
                        if (copyBtn) copyBtn.style.display = 'none';
                        btn.textContent = 'Hide';
                    }
                } catch (e) {
                    valEl.textContent = 'Unavailable';
                    valEl.style.display = 'inline-block';
                    if (copyBtn) copyBtn.style.display = 'none';
                    btn.textContent = 'Hide';
                } finally {
                    btn.disabled = false;
                }
            });
        });
        institutesListEl.querySelectorAll('[data-copy-join-code]').forEach((copyBtn) => {
            copyBtn.addEventListener('click', async () => {
                const instId = copyBtn.getAttribute('data-copy-join-code');
                const valEl = institutesListEl.querySelector(`[data-join-code-value="${instId}"]`);
                const code = valEl ? valEl.textContent.trim() : '';
                if (!code || code === 'Unavailable') return;
                try {
                    await navigator.clipboard.writeText(code);
                    copyBtn.textContent = 'Copied';
                    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
                } catch (e) {}
            });
        });
    } catch (err) {
        console.error('Failed to load institutes:', err);
        institutesListEl.innerHTML = `<div style="color: #f87171; font-size: 0.85rem;">Failed to load institutes: ${escapeHtml(err?.message || 'Permission denied')}</div>`;
    }
}

function showOnly(section) {
    [configNoticeCard, signInCard, deniedCard, dashboardSection].forEach((el) => {
        if (!el) return;
        el.style.display = el === section ? 'block' : 'none';
    });
}

function setButtonBusy(btn, busy, busyLabel, idleHtml) {
    if (!btn) return;
    btn.disabled = busy;
    btn.innerHTML = busy
        ? `<i class="fas fa-spinner fa-spin"></i> <span>${busyLabel}</span>`
        : idleHtml;
}

function renderPaginationFooter(container, total, page, pageSize, onPageChange, onSizeChange) {
    if (!container) return;
    if (!total) {
        container.innerHTML = '';
        return;
    }
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize + 1;
    const end = Math.min(total, safePage * pageSize);

    const rangeText = total === 1 ? '1 of 1' : `${start}–${end} of ${total}`;

    container.innerHTML = `
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; white-space: nowrap;">
            <span>Rows:</span>
            <select data-page-size style="background: rgba(0,0,0,0.3); color: #f8fafc; border: 1px solid rgba(255,255,255,0.16); border-radius: 6px; padding: 2px 6px; font-size: 0.78rem;">
                <option value="10" ${pageSize === 10 ? 'selected' : ''}>10</option>
                <option value="20" ${pageSize === 20 ? 'selected' : ''}>20</option>
                <option value="50" ${pageSize === 50 ? 'selected' : ''}>50</option>
            </select>
            <span>${rangeText}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0; white-space: nowrap;">
            <button type="button" data-prev-page class="btn btn-outline btn-sm" style="padding: 2px 8px; font-size: 0.75rem;" ${safePage <= 1 ? 'disabled' : ''}>Previous</button>
            <button type="button" data-next-page class="btn btn-outline btn-sm" style="padding: 2px 8px; font-size: 0.75rem;" ${safePage >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
    `;

    enhanceSelectsIn(container);

    container.querySelector('[data-page-size]')?.addEventListener('change', (e) => {
        onSizeChange(Number(e.target.value) || 10);
    });
    container.querySelector('[data-prev-page]')?.addEventListener('click', () => {
        if (safePage > 1) onPageChange(safePage - 1);
    });
    container.querySelector('[data-next-page]')?.addEventListener('click', () => {
        if (safePage < totalPages) onPageChange(safePage + 1);
    });
}

function closeStudentsRoster() {
    const rosterModal = document.getElementById('instituteRosterModal');
    if (rosterModal) { rosterModal.classList.remove('active'); rosterModal.style.display = 'none'; }
    const rosterSearch = document.getElementById('studentSearchInput');
    if (rosterSearch) rosterSearch.value = '';
    activeStudentInstituteId = null;
    studentRosterRequestSeq++;
    cachedStudents = [];
    studentsPage = 1;
    renderStudentInstituteTabs(cachedInstitutes);
    if (studentsByInstituteListEl) {
        studentsByInstituteListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Select an institute above.</div>';
    }
    if (studentsPaginationFooter) studentsPaginationFooter.innerHTML = '';
}

function renderStudentsPage() {
    if (!studentsByInstituteListEl) return;
    if (!cachedStudents.length) {
        studentsByInstituteListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No students found in this institute.</div>';
        renderPaginationFooter(studentsPaginationFooter, 0, 1, studentsPageSize, () => {}, () => {});
        return;
    }
    const totalPages = Math.max(1, Math.ceil(cachedStudents.length / studentsPageSize));
    studentsPage = Math.min(Math.max(1, studentsPage), totalPages);
    const startIdx = (studentsPage - 1) * studentsPageSize;
    const slice = cachedStudents.slice(startIdx, startIdx + studentsPageSize);

    studentsByInstituteListEl.innerHTML = slice.map((s) => {
        const name = s.name || s.student_name || s.email || 'Unnamed Student';
        const course = s.course || s.courseName || 'N/A';
        const batch = s.batch || s.batchName || 'N/A';
        return `
            <div style="width: 100%; padding: 0.6rem 0.85rem; border-radius: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);">
                <div style="font-weight: 600; color: #f8fafc; margin-bottom: 2px;">${escapeHtml(name)}</div>
                <div style="font-size: 0.78rem; color: var(--rn-text-muted);">
                    Course: <strong style="color: #cbd5e1;">${escapeHtml(course)}</strong> &bull;
                    Batch: <strong style="color: #cbd5e1;">${escapeHtml(batch)}</strong>
                </div>
            </div>
        `;
    }).join('');

    renderPaginationFooter(
        studentsPaginationFooter,
        cachedStudents.length,
        studentsPage,
        studentsPageSize,
        (p) => { studentsPage = p; renderStudentsPage(); },
        (sz) => { studentsPageSize = sz; studentsPage = 1; renderStudentsPage(); }
    );
}

async function loadStudentsForInstitute(instituteId) {
    if (!studentsByInstituteListEl) return;
    if (activeStudentInstituteId === instituteId) {
        closeStudentsRoster();
        return;
    }
    activeStudentInstituteId = instituteId;
    const allScope = document.getElementById('rosterSearchAll');
    if (allScope) allScope.checked = false;
    const rosterModal = document.getElementById('instituteRosterModal');
    const rosterSub = document.getElementById('rosterModalSubtitle');
    const currentInstitute = cachedInstitutes.find(inst => inst.id === instituteId);
    if (rosterSub) rosterSub.textContent = currentInstitute?.name || 'Students by Institute';
    if (rosterModal) { rosterModal.classList.add('active'); rosterModal.style.display = 'flex'; }
    if (studentSearchInput) studentSearchInput.value = '';
    const reqId = ++studentRosterRequestSeq;

    renderStudentInstituteTabs(cachedInstitutes);
    studentsByInstituteListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Loading students...</div>';
    if (studentsPaginationFooter) studentsPaginationFooter.innerHTML = '';

    try {
        const students = await listStudentsByInstitute(instituteId);
        studentRosterCache.set(instituteId, students);
        if (reqId !== studentRosterRequestSeq || activeStudentInstituteId !== instituteId) return;

        cachedStudents = students;
        studentsPage = 1;
        if (!studentSearchInput?.value.trim()) {
            renderStudentsPage();
        }
    } catch (err) {
        if (reqId !== studentRosterRequestSeq || activeStudentInstituteId !== instituteId) return;
        console.error('Failed to load students:', err);
        studentsByInstituteListEl.innerHTML = `<div style="color: #f87171; font-size: 0.85rem;">Failed to load students: ${escapeHtml(err?.message || 'Permission denied')}</div>`;
    }
}

function renderStudentInstituteTabs(institutes) {
    if (!studentInstituteTabsEl) return;
    if (!institutes || !institutes.length) {
        studentInstituteTabsEl.innerHTML = '<span style="color: var(--rn-text-muted); font-size: 0.82rem;">No institutes available.</span>';
        return;
    }
    studentInstituteTabsEl.innerHTML = institutes.map((inst) => {
        const isSelected = inst.id === activeStudentInstituteId;
        return `
            <button type="button" data-student-inst-id="${escapeHtml(inst.id)}" class="btn btn-sm" style="padding: 0.35rem 0.75rem; font-size: 0.78rem; border-radius: 999px; cursor: pointer; ${isSelected ? 'background: #00f2ff; color: #061224; border: 1px solid #00f2ff; font-weight: 700;' : 'background: rgba(255,255,255,0.06); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.16);'}">
                ${escapeHtml(inst.name)}
            </button>
        `;
    }).join('');

    studentInstituteTabsEl.querySelectorAll('[data-student-inst-id]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const instId = btn.getAttribute('data-student-inst-id');
            if (instId) {
                loadStudentsForInstitute(instId);
            }
        });
    });
}

async function refreshTeachersList() {
    if (!teachersListEl) return;
    teachersListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Loading teachers...</div>';
    try {
        const items = await listTeachers();
        if (!items.length) {
            teachersListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No teachers found.</div>';
            return;
        }
        const instMap = new Map(cachedInstitutes.map((inst) => [inst.id, inst]));
        const activeInstitutes = cachedInstitutes.filter((inst) => inst.active !== false);

        const totalPages = Math.max(1, Math.ceil(items.length / teachersPageSize));
        teachersPage = Math.min(Math.max(1, teachersPage), totalPages);
        const startIdx = (teachersPage - 1) * teachersPageSize;
        const pageItems = items.slice(startIdx, startIdx + teachersPageSize);

        teachersListEl.innerHTML = pageItems.map((t) => {
            const assignedInst = t.instituteId ? instMap.get(t.instituteId) : null;
            const instLabel = assignedInst
                ? `${assignedInst.name} (${assignedInst.normalizedCode || assignedInst.code})`
                : 'Unassigned';
            const isAssigned = Boolean(assignedInst);
            const optionsHtml = activeInstitutes.map((inst) => `
                <option value="${escapeHtml(inst.id)}" ${t.instituteId === inst.id ? 'selected' : ''}>
                    ${escapeHtml(inst.name)} (${escapeHtml(inst.normalizedCode || inst.code)})
                </option>
            `).join('');

            return `
                <div class="listrow v8-teacher-row" data-teacher-row="${escapeHtml(t.id)}">
                    <div><strong>${escapeHtml(t.name || 'Unnamed Teacher')}</strong><small>${escapeHtml(instLabel)}</small></div>
                    <div class="actions"><button class="btn small" type="button" data-teacher-details="${escapeHtml(t.id)}">Details</button><button class="btn small" type="button" data-manage-teacher="${escapeHtml(t.id)}">${isAssigned ? 'Manage' : 'Assign'}</button></div>
                    <dialog class="dialog v8-teacher-dialog" data-teacher-dialog="${escapeHtml(t.id)}" aria-label="${isAssigned ? 'Manage' : 'Assign'} Teacher">
                        <div class="phead"><div><h2>${isAssigned ? 'Manage' : 'Assign'} Teacher</h2><p>${escapeHtml(t.name || 'Unnamed Teacher')}</p></div><button type="button" class="btn small" data-close-teacher-dialog aria-label="Close">×</button></div>
                        <div class="field"><label>Current institute</label><p class="subtle">${escapeHtml(instLabel)}</p></div>
                        ${isAssigned ? `
                        <div class="listrow"><span>Manage teacher access</span>
                            <div class="att-remove-wrap">
                                <button type="button" class="att-trash-btn btn small danger" data-reveal-remove="${escapeHtml(t.id)}" aria-label="Remove from institute" title="Remove from institute"><i class="fas fa-trash-alt" aria-hidden="true"></i></button>
                                <button type="button" class="att-remove-reveal btn small danger" data-remove-teacher="${escapeHtml(t.id)}" data-teacher-name="${escapeHtml(t.name || 'Unnamed Teacher')}" data-inst-label="${escapeHtml(instLabel)}">Remove</button>
                            </div>
                        </div>
                        ` : ''}
                        <div class="field"><label>Select institute</label>
                            <select class="form-control" data-teacher-select="${escapeHtml(t.id)}"><option value="">Select institute...</option>${optionsHtml}</select>
                        </div>
                        <div class="actions"><button type="button" class="btn btn-primary primary" data-assign-teacher="${escapeHtml(t.id)}" data-current-institute="${escapeHtml(t.instituteId || '')}">Assign</button></div>
                    </dialog>
                </div>
            `;
        }).join('');

        renderPaginationFooter(
            teachersPaginationFooter,
            items.length,
            teachersPage,
            teachersPageSize,
            (p) => { teachersPage = p; refreshTeachersList(); },
            (sz) => { teachersPageSize = sz; teachersPage = 1; refreshTeachersList(); }
        );

        enhanceSelectsIn(teachersListEl);
        teachersListEl.querySelectorAll('[data-teacher-details]').forEach(btn => {
            btn.addEventListener('click', () => {
                const teacher = pageItems.find(item => item.id === btn.dataset.teacherDetails);
                if (!teacher) return;
                const institute = teacher.instituteId ? instMap.get(teacher.instituteId) : null;
                const stamp = teacher.createdAt;
                const joined = stamp?.toDate ? stamp.toDate() : null;
                const dateText = joined && Number.isFinite(joined.getTime()) ? joined.toLocaleDateString('en-GB', { day:'numeric',month:'short',year:'numeric' }) : 'Not available';
                const dlg = document.createElement('dialog');
                dlg.className = 'dialog';
                dlg.setAttribute('aria-label','Teacher Details');
                dlg.style.cssText = 'width:min(520px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto';
                dlg.innerHTML = `<div class="phead"><div><h2>Teacher Details</h2><p>${escapeHtml(teacher.name || 'Unnamed Teacher')}</p></div><button type="button" class="btn small" aria-label="Close">×</button></div><div class="listrow"><span>Assigned institute</span><b>${escapeHtml(institute?.name || 'Unassigned')}</b></div><div class="listrow"><span>Directory joining date</span><b>${escapeHtml(dateText)}</b></div><div class="listrow"><span>Assigned date</span><b>Not available</b></div><div class="listrow"><span>Days assigned</span><b>Not available</b></div><p class="subtle">Assignment date will appear after the existing assignment timestamp is mapped. No date is guessed or saved.</p>`;
                dlg.querySelector('button').onclick=()=>dlg.close();
                dlg.addEventListener('close',()=>dlg.remove(),{once:true});
                dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
                document.body.append(dlg);dlg.showModal();
            });
        });
        teachersListEl.querySelectorAll('[data-manage-teacher]').forEach(btn => {
            btn.addEventListener('click', () => btn.closest('[data-teacher-row]')?.querySelector('dialog')?.showModal());
        });
        teachersListEl.querySelectorAll('[data-close-teacher-dialog]').forEach(btn => {
            btn.addEventListener('click', () => btn.closest('dialog')?.close());
        });
        teachersListEl.querySelectorAll('dialog[data-teacher-dialog]').forEach(d => {
            d.addEventListener('click', e => { if (e.target === d) d.close(); });
        });


        teachersListEl.querySelectorAll('[data-assign-teacher]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const teacherId = btn.getAttribute('data-assign-teacher');
                const selectEl = teachersListEl.querySelector(`[data-teacher-select="${teacherId}"]`);
                const instituteId = selectEl ? selectEl.value : '';
                if (!instituteId || instituteId === btn.dataset.currentInstitute) return;
                const idleText = btn.textContent;
                btn.disabled = true;
                btn.textContent = 'Saving...';
                try {
                    await assignTeacherToInstitute({ teacherId, instituteId });
                    await refreshTeachersList();
                } catch (err) {
                    console.error('Failed to assign teacher:', err);
                    btn.disabled = false;
                    btn.textContent = idleText;
                }
            });
        });

        teachersListEl.querySelectorAll('[data-reveal-remove]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const wrap = btn.closest('.att-remove-wrap');
                const wasOpen = wrap?.classList.contains('is-revealed');
                document.querySelectorAll('.att-remove-wrap.is-revealed').forEach((el) => el.classList.remove('is-revealed'));
                if (wrap && !wasOpen) wrap.classList.add('is-revealed');
            });
        });

        teachersListEl.querySelectorAll('[data-remove-teacher]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const teacherId = btn.getAttribute('data-remove-teacher');
                const tName = btn.getAttribute('data-teacher-name') || 'this Teacher';
                const instLbl = btn.getAttribute('data-inst-label') || 'their institute';
                if (!removeTeacherModal || !removeTeacherModalText) return;
                btn.closest('dialog')?.close();
                pendingRemoveTeacherId = teacherId;
                removeTeacherModalText.textContent = `Remove ${tName} from ${instLbl}? This only removes the institute assignment; their Auth account, profile, and history remain intact.`;
                removeTeacherModal.style.display = 'flex';
                cancelRemoveTeacherBtn?.focus();
            });
        });
    } catch (err) {
        console.error('Failed to load teachers:', err);
        teachersListEl.innerHTML = `<div style="color: #f87171; font-size: 0.85rem;">Failed to load teachers: ${escapeHtml(err?.message || 'Permission denied')}</div>`;
    }
}

async function handleAuthUser(user) {
    if (!user) {
        if (signOutBtn) signOutBtn.style.display = 'none';
        if (authStatusText) authStatusText.textContent = '';
        showOnly(signInCard);
        return;
    }

    if (signOutBtn) signOutBtn.style.display = 'inline-flex';

    if (authStatusText) {
        authStatusText.textContent = 'Verifying Central Admin access...';
    }

    const check = await verifyCentralAdminAccess(user.uid);
    if (!check.authorized) {
        // Do not load any attendance data when access is denied
        if (deniedEmailEl) deniedEmailEl.textContent = user.email || 'Unknown account';
        if (deniedUidEl) deniedUidEl.textContent = user.uid || 'N/A';
        if (authStatusText) authStatusText.textContent = '';
        showOnly(deniedCard);
        return;
    }

    if (adminEmailBadge) {
        adminEmailBadge.textContent = user.email || user.uid;
    }
    if (authStatusText) authStatusText.textContent = '';
    showOnly(dashboardSection);
    await refreshInstitutesList();
    await refreshTeachersList();
    if (typeof refreshCoursesList === 'function') await refreshCoursesList();
}

function init() {
    if (!isFirebaseConfigured()) {
        showOnly(configNoticeCard);
        return;
    }

    const idleSignInHtml = googleSignInBtn ? googleSignInBtn.innerHTML : '';

    if (googleSignInBtn) {
        googleSignInBtn.addEventListener('click', async () => {
            setButtonBusy(googleSignInBtn, true, 'Signing in...', idleSignInHtml);
            if (authStatusText) authStatusText.textContent = '';
            try {
                await signInWithGoogle();
            } catch (err) {
                console.error('Google Sign-In failed:', err);
                if (authStatusText) {
                    authStatusText.textContent = err?.message || 'Google Sign-In failed.';
                }
            } finally {
                setButtonBusy(googleSignInBtn, false, 'Signing in...', idleSignInHtml);
            }
        });
    }

    if (switchAccountBtn) {
        switchAccountBtn.addEventListener('click', async () => {
            await signOutAttendance();
        });
    }

    if (signOutBtn) {
        signOutBtn.addEventListener('click', async () => {
            await signOutAttendance();
        });
    }

    if (addTeacherForm) {
        const idleTeacherHtml = addTeacherBtn ? addTeacherBtn.innerHTML : '';
        addTeacherForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (teacherFormStatus) {
                teacherFormStatus.textContent = '';
                teacherFormStatus.style.color = '#94a3b8';
            }
            setButtonBusy(addTeacherBtn, true, 'Adding...', idleTeacherHtml);
            try {
                const linked = await linkTeacherByUid({
                    uid: teacherUidInput?.value,
                    name: teacherNameInput?.value,
                    email: teacherEmailInput?.value
                });
                if (teacherFormStatus) {
                    teacherFormStatus.style.color = '#34d399';
                    teacherFormStatus.textContent = `Teacher "${linked.name}" (${linked.uid}) linked.`;
                }
                addTeacherForm.reset();
                await refreshTeachersList();
            } catch (err) {
                if (teacherFormStatus) {
                    teacherFormStatus.style.color = '#f87171';
                    teacherFormStatus.textContent = err?.message || 'Failed to add teacher.';
                }
            } finally {
                setButtonBusy(addTeacherBtn, false, 'Adding...', idleTeacherHtml);
            }
        });
    }

    if (addInstituteForm) {
        const idleAddHtml = addInstituteBtn ? addInstituteBtn.innerHTML : '';
        addInstituteForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (instituteFormStatus) {
                instituteFormStatus.textContent = '';
                instituteFormStatus.style.color = '#94a3b8';
            }
            setButtonBusy(addInstituteBtn, true, 'Adding...', idleAddHtml);
            try {
                const created = await createInstitute({
                    name: instituteNameInput?.value,
                    code: instituteCodeInput?.value,
                    joinCode: instituteJoinCodeInput?.value
                });
                if (instituteFormStatus) {
                    instituteFormStatus.style.color = '#34d399';
                    instituteFormStatus.textContent = `Institute "${created.name}" (${created.normalizedCode}) added.`;
                }
                addInstituteForm.reset();
                await refreshInstitutesList();
            } catch (err) {
                if (instituteFormStatus) {
                    instituteFormStatus.style.color = '#f87171';
                    instituteFormStatus.textContent = err?.message || 'Failed to add institute.';
                }
            } finally {
                setButtonBusy(addInstituteBtn, false, 'Adding...', idleAddHtml);
            }
        });
    }

    subscribeAttendanceAuth((user) => {
        handleAuthUser(user).catch((err) => {
            console.error('Auth state verification error:', err);
            showOnly(signInCard);
        });
    });
}

init();

// Outside-click closing for Students by Institute roster
document.addEventListener('click', (e) => {
    if (!activeStudentInstituteId || !studentsByInstituteCard) return;
    if (!studentsByInstituteCard.contains(e.target) && !document.getElementById('instituteRosterModal')?.contains(e.target) && document.contains(e.target)) {
        closeStudentsRoster();
    }
});

document.getElementById('closeInstituteRosterModal')?.addEventListener('click', closeStudentsRoster);
document.getElementById('instituteRosterModal')?.addEventListener('click', e => {
    if (e.target.id === 'instituteRosterModal') closeStudentsRoster();
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activeStudentInstituteId && document.getElementById('instituteRosterModal')?.classList.contains('active')) closeStudentsRoster();
});

// Confirmation modal for Remove from institute
if (removeTeacherModal) {
    const closeModal = () => {
        pendingRemoveTeacherId = null;
        removeTeacherModal.style.display = 'none';
    };
    closeRemoveTeacherModal?.addEventListener('click', closeModal);
    cancelRemoveTeacherBtn?.addEventListener('click', closeModal);
    removeTeacherModal.addEventListener('click', (e) => {
        if (e.target === removeTeacherModal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && removeTeacherModal.style.display === 'flex') {
            closeModal();
        }
    });
    confirmRemoveTeacherBtn?.addEventListener('click', async () => {
        if (!pendingRemoveTeacherId) return;
        const teacherId = pendingRemoveTeacherId;
        confirmRemoveTeacherBtn.disabled = true;
        confirmRemoveTeacherBtn.textContent = 'Removing...';
        try {
            await unassignTeacherFromInstitute(teacherId);
            closeModal();
            await refreshTeachersList();
        } catch (err) {
            console.error('Failed to remove teacher:', err);
            closeModal();
        } finally {
            confirmRemoveTeacherBtn.disabled = false;
            confirmRemoveTeacherBtn.textContent = 'Confirm';
        }
    });
}

// Page-scoped accessible dark dropdown enhancer for <select> elements
function enhanceSelectsIn(root) {
    if (!root) return;
    root.querySelectorAll('select').forEach((sel) => {
        if (sel.dataset.enhanced === '1') return;
        sel.dataset.enhanced = '1';
        sel.style.display = 'none';

        const wrapper = document.createElement('div');
        wrapper.className = 'att-cselect';

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'att-cselect-trigger';
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');

        const menu = document.createElement('div');
        menu.className = 'att-cselect-menu';
        menu.setAttribute('role', 'listbox');
        const search = document.createElement('input');
        search.type = 'search';
        search.className = 'v8-institute-option-search';
        search.placeholder = 'Type to search institutes…';
        search.setAttribute('aria-label', 'Search institutes');
        search.addEventListener('click', e => e.stopPropagation());
        const optionList = document.createElement('div');
        optionList.className = 'assign-dropdown v8-option-list';
        menu.append(search, optionList);
        search.addEventListener('input', () => {
            const q = search.value.trim().toLowerCase();
            optionList.querySelectorAll('button').forEach(item => {
                item.hidden = !item.textContent.toLowerCase().includes(q);
            });
        });

        const syncLabel = () => {
            const opt = sel.options[sel.selectedIndex] || sel.options[0];
            trigger.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(opt ? opt.textContent.trim() : 'Select...')}</span><i class="fas fa-chevron-down" style="font-size:0.7rem;opacity:0.75;flex-shrink:0;"></i>`;
            menu.querySelectorAll('.att-cselect-option').forEach((b, idx) => {
                b.setAttribute('aria-selected', idx === sel.selectedIndex ? 'true' : 'false');
            });
        };

        Array.from(sel.options).forEach((opt, idx) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'att-cselect-option';
            item.setAttribute('role', 'option');
            item.textContent = opt.textContent.trim();
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                sel.selectedIndex = idx;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                syncLabel();
                wrapper.classList.remove('open');
                trigger.setAttribute('aria-expanded', 'false');
                trigger.focus();
            });
            optionList.appendChild(item);
        });

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = wrapper.classList.contains('open');
            document.querySelectorAll('.att-cselect.open').forEach((el) => {
                el.classList.remove('open');
                el.querySelector('.att-cselect-trigger')?.setAttribute('aria-expanded', 'false');
            });
            if (!isOpen) {
                wrapper.classList.add('open');
                trigger.setAttribute('aria-expanded', 'true');
            }
        });

        wrapper.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                wrapper.classList.remove('open');
                trigger.setAttribute('aria-expanded', 'false');
                trigger.focus();
            }
        });

        syncLabel();
        sel.parentNode.insertBefore(wrapper, sel.nextSibling);
        wrapper.appendChild(trigger);
        wrapper.appendChild(menu);
    });
}

document.addEventListener('click', () => {
    document.querySelectorAll('.att-cselect.open').forEach((el) => {
        el.classList.remove('open');
        el.querySelector('.att-cselect-trigger')?.setAttribute('aria-expanded', 'false');
    });
});

document.addEventListener('click', () => {
    document.querySelectorAll('.att-remove-wrap.is-revealed').forEach((el) => el.classList.remove('is-revealed'));
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.att-remove-wrap.is-revealed').forEach((el) => el.classList.remove('is-revealed'));
    }
});

// Compact "+ Add Institute" inline drawer toggle
const toggleAddInstituteBtn = document.getElementById('toggleAddInstituteBtn');
const addInstituteDrawer = document.getElementById('addInstituteDrawer');
if (toggleAddInstituteBtn && addInstituteDrawer) {
    toggleAddInstituteBtn.addEventListener('click', () => {
        const isOpen = addInstituteDrawer.classList.toggle('is-open');
        toggleAddInstituteBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
    const instForm = document.getElementById('addInstituteForm');
    instForm?.addEventListener('submit', () => {
        // Collapse drawer on successful save (when status turns green)
        setTimeout(() => {
            const statusEl = document.getElementById('instituteFormStatus');
            if (statusEl && statusEl.textContent.includes('added.')) {
                addInstituteDrawer.classList.remove('is-open');
                toggleAddInstituteBtn.setAttribute('aria-expanded', 'false');
            }
        }, 400);
    });
}

document.getElementById('rosterSearchAll')?.addEventListener('change', () => studentSearchInput?.dispatchEvent(new Event('input')));

// Cross-institute Student Search (uses session cache + institute-scoped read-only queries)
if (studentSearchInput) {
    studentSearchInput.addEventListener('input', async () => {
        const queryText = studentSearchInput.value.trim().toLowerCase();
        const mySeq = ++studentSearchSeq;

        if (!queryText) {
            if (activeStudentInstituteId) {
                renderStudentsPage();
            } else {
                if (studentsByInstituteListEl) {
                    studentsByInstituteListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Select an institute above.</div>';
                }
                if (studentsPaginationFooter) studentsPaginationFooter.innerHTML = '';
            }
            return;
        }

        if (studentsByInstituteListEl) {
            studentsByInstituteListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Searching students...</div>';
        }
        if (studentsPaginationFooter) studentsPaginationFooter.innerHTML = '';

        let hadError = false;
        const groups = [];

        const searchAll = document.getElementById('rosterSearchAll')?.checked === true;
        const scopedInstitutes = !searchAll && activeStudentInstituteId
            ? cachedInstitutes.filter(inst => inst.id === activeStudentInstituteId)
            : cachedInstitutes;
        await Promise.all(scopedInstitutes.map(async (inst) => {
            let roster = studentRosterCache.get(inst.id);
            if (!roster) {
                try {
                    roster = await listStudentsByInstitute(inst.id);
                    studentRosterCache.set(inst.id, roster);
                } catch (err) {
                    hadError = true;
                    return;
                }
            }
            const matches = roster.filter((s) => {
                const name = String(s.name || s.student_name || s.email || '').toLowerCase();
                const course = String(s.course || s.courseName || '').toLowerCase();
                const batch = String(s.batch || s.batchName || '').toLowerCase();
                return name.includes(queryText) || course.includes(queryText) || batch.includes(queryText);
            });
            if (matches.length) {
                groups.push({ inst, matches });
            }
        }));

        if (mySeq !== studentSearchSeq) return;

        if (!studentsByInstituteListEl) return;
        let html = '';
        if (hadError) {
            html += '<div style="color: #fbbf24; font-size: 0.8rem; margin-bottom: 4px;">Some institute rosters could not be read (incomplete results).</div>';
        }
        if (!groups.length) {
            html += hadError
                ? ''
                : '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No matching students found.</div>';
            studentsByInstituteListEl.innerHTML = html;
            return;
        }

        html += groups.map(({ inst, matches }) => `
            <div style="margin-bottom: 0.45rem;">
                <div style="font-size: 0.78rem; font-weight: 700; color: #00f2ff; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 0.35rem;">${escapeHtml(inst.name)}</div>
                <div style="display: grid; gap: 0.45rem;">
                    ${matches.map((s) => {
                        const name = s.name || s.student_name || s.email || 'Unnamed Student';
                        const course = s.course || s.courseName || 'N/A';
                        const batch = s.batch || s.batchName || 'N/A';
                        return `
                            <div style="width: 100%; padding: 0.6rem 0.85rem; border-radius: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);">
                                <div style="font-weight: 600; color: #f8fafc; margin-bottom: 2px;">${escapeHtml(name)}</div>
                                <div style="font-size: 0.78rem; color: var(--rn-text-muted);">
                                    Course: <strong style="color: #cbd5e1;">${escapeHtml(course)}</strong> &bull;
                                    Batch: <strong style="color: #cbd5e1;">${escapeHtml(batch)}</strong>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `).join('');
        studentsByInstituteListEl.innerHTML = html;
    });
}

// Search Institutes (filters cachedInstitutes by name/code)
const instituteSearchInput = document.getElementById('instituteSearchInput');
if (instituteSearchInput) {
    instituteSearchInput.addEventListener('input', () => {
        const q = instituteSearchInput.value.trim().toLowerCase();
        if (!institutesListEl) return;
        const filtered = !q
            ? cachedInstitutes
            : cachedInstitutes.filter((inst) => {
                const name = String(inst.name || '').toLowerCase();
                const code = String(inst.normalizedCode || inst.code || '').toLowerCase();
                return name.includes(q) || code.includes(q);
            });
        if (!filtered.length) {
            institutesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No matching institutes found.</div>';
            return;
        }
        institutesListEl.innerHTML = filtered.map((inst) => `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.7rem 0.9rem; border-radius: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); flex-wrap: wrap;">
                <div>
                    <div style="font-weight: 600; color: #f8fafc;">${escapeHtml(inst.name)}</div>
                    <div style="font-size: 0.78rem; color: var(--rn-text-muted);">Code: <strong style="color: #00f2ff;">${escapeHtml(inst.normalizedCode || inst.code)}</strong></div>
                </div>
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-inst-name="${escapeHtml(inst.id)}" data-inst-name="${escapeHtml(inst.name)}" style="padding: 0.28rem 0.65rem; font-size: 0.76rem;">Edit Name</button>
                    <a class="btn small" href="admin-institute-payments.html?institute=${encodeURIComponent(inst.id)}">Payments</a>
                    <span class="att-pill" style="margin-top: 0;">${inst.active === false ? 'Inactive' : 'Active'}</span>
                </div>
            </div>
        `).join('');
    });
}

// Search Teachers (filters full loaded list before pagination, resets to page 1)
const teacherSearchInput = document.getElementById('teacherSearchInput');
if (teacherSearchInput) {
    teacherSearchInput.addEventListener('input', () => {
        teachersPage = 1;
        const q = teacherSearchInput.value.trim().toLowerCase();
        if (!teachersListEl) return;
        if (!q) {
            refreshTeachersList();
            return;
        }
        teachersListEl.querySelectorAll(':scope > div').forEach((card) => {
            const text = (card.textContent || '').toLowerCase();
            card.style.display = text.includes(q) ? 'flex' : 'none';
        });
    });
}

// Institutes Pagination Footer (10 / 20 / 50, default 10, visible even for 1 record)
const institutesPaginationFooter = document.getElementById('institutesPaginationFooter');
let institutesPage = 1;
let institutesPageSize = 10;

function renderInstitutesFooter() {
    if (!institutesPaginationFooter || !institutesListEl) return;
    const q = (document.getElementById('instituteSearchInput')?.value || '').trim().toLowerCase();
    const filtered = !q
        ? cachedInstitutes
        : cachedInstitutes.filter((inst) => {
            const name = String(inst.name || '').toLowerCase();
            const code = String(inst.normalizedCode || inst.code || '').toLowerCase();
            return name.includes(q) || code.includes(q);
        });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / institutesPageSize));
    institutesPage = Math.min(Math.max(1, institutesPage), totalPages);
    const startIdx = (institutesPage - 1) * institutesPageSize;
    const slice = filtered.slice(startIdx, startIdx + institutesPageSize);

    if (!slice.length) {
        institutesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No matching institutes found.</div>';
    } else {
        institutesListEl.innerHTML = slice.map((inst) => `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.7rem 0.9rem; border-radius: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); flex-wrap: wrap;">
                <div>
                    <div style="font-weight: 600; color: #f8fafc;">${escapeHtml(inst.name)}</div>
                    <div style="font-size: 0.78rem; color: var(--rn-text-muted);">Code: <strong style="color: #00f2ff;">${escapeHtml(inst.normalizedCode || inst.code)}</strong></div>
                </div>
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-inst-name="${escapeHtml(inst.id)}" data-inst-name="${escapeHtml(inst.name)}" style="padding: 0.28rem 0.65rem; font-size: 0.76rem;">Edit Name</button>
                    <a class="btn small" href="admin-institute-payments.html?institute=${encodeURIComponent(inst.id)}">Payments</a>
                    <span class="att-pill" style="margin-top: 0;">${inst.active === false ? 'Inactive' : 'Active'}</span>
                </div>
            </div>
        `).join('');
    }

    renderPaginationFooter(
        institutesPaginationFooter,
        total,
        institutesPage,
        institutesPageSize,
        (p) => { institutesPage = p; renderInstitutesFooter(); },
        (sz) => { institutesPageSize = sz; institutesPage = 1; renderInstitutesFooter(); }
    );
}

if (instituteSearchInput) {
    instituteSearchInput.addEventListener('input', () => {
        institutesPage = 1;
        renderInstitutesFooter();
    });
}

// Shared Student Signup Courses Management
const coursesListEl = document.getElementById('coursesList');
const addCourseForm = document.getElementById('addCourseForm');
const courseNameInput = document.getElementById('courseNameInput');
const addCourseBtn = document.getElementById('addCourseBtn');
const courseFormStatus = document.getElementById('courseFormStatus');
const removeCourseModal = document.getElementById('removeCourseModal');
const removeCourseModalText = document.getElementById('removeCourseModalText');
const closeRemoveCourseModal = document.getElementById('closeRemoveCourseModal');
const cancelRemoveCourseBtn = document.getElementById('cancelRemoveCourseBtn');
const confirmRemoveCourseBtn = document.getElementById('confirmRemoveCourseBtn');
let pendingRemoveCourseId = null;

async function refreshCoursesList() {
    if (!coursesListEl) return;
    coursesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Loading courses...</div>';
    try {
        const all = await listSignupCourses();
        const activeCourses = all.filter((c) => c.active !== false);
        if (!activeCourses.length) {
            coursesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No active courses yet.</div>';
            return;
        }
        coursesListEl.innerHTML = activeCourses.map((c) => `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.6rem 0.85rem; border-radius: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); flex-wrap: wrap;">
                <span style="font-weight: 600; color: #f8fafc;">${escapeHtml(c.name)}</span>
                <div style="display: flex; align-items: center; gap: 0.45rem;">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-course="${escapeHtml(c.id)}" data-course-name="${escapeHtml(c.name)}" style="padding: 0.3rem 0.7rem; font-size: 0.78rem;">Edit</button>
                    <button type="button" class="btn btn-sm" data-remove-course="${escapeHtml(c.id)}" data-course-name="${escapeHtml(c.name)}" style="padding: 0.3rem 0.7rem; font-size: 0.78rem; background: rgba(239,68,68,0.16); color: #fca5a5; border: 1px solid rgba(239,68,68,0.35);">Remove</button>
                </div>
            </div>
        `).join('');

        coursesListEl.querySelectorAll('[data-edit-course]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const courseId = btn.getAttribute('data-edit-course');
                const oldName = btn.getAttribute('data-course-name') || '';
                const nextName = window.prompt('Edit course name (affects future signups only):', oldName);
                if (nextName === null || nextName.trim() === oldName.trim()) return;
                try {
                    await updateSignupCourse({ courseId, name: nextName });
                    if (courseFormStatus) {
                        courseFormStatus.style.color = '#34d399';
                        courseFormStatus.textContent = `Course updated to "${nextName.trim()}".`;
                    }
                    await refreshCoursesList();
                } catch (err) {
                    if (courseFormStatus) {
                        courseFormStatus.style.color = '#f87171';
                        courseFormStatus.textContent = err?.message || 'Failed to update course.';
                    }
                }
            });
        });

        coursesListEl.querySelectorAll('[data-remove-course]').forEach((btn) => {
            btn.addEventListener('click', () => {
                pendingRemoveCourseId = btn.getAttribute('data-remove-course');
                const cName = btn.getAttribute('data-course-name') || 'this course';
                if (removeCourseModalText) {
                    removeCourseModalText.textContent = `Archive "${cName}"? It will disappear from Select Course for all future student signups, while existing students keep their course history.`;
                }
                if (removeCourseModal) removeCourseModal.style.display = 'flex';
                cancelRemoveCourseBtn?.focus();
            });
        });
    } catch (err) {
        coursesListEl.innerHTML = `<div style="color: #f87171; font-size: 0.85rem;">Failed to load courses: ${escapeHtml(err?.message || 'Permission denied')}</div>`;
    }
}

if (addCourseForm) {
    const idleAddCourseHtml = addCourseBtn ? addCourseBtn.innerHTML : '';
    addCourseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (courseFormStatus) courseFormStatus.textContent = '';
        setButtonBusy(addCourseBtn, true, 'Adding...', idleAddCourseHtml);
        try {
            const created = await createSignupCourse({ name: courseNameInput?.value });
            if (courseFormStatus) {
                courseFormStatus.style.color = '#34d399';
                courseFormStatus.textContent = `Course "${created.name}" added.`;
            }
            addCourseForm.reset();
            await refreshCoursesList();
        } catch (err) {
            if (courseFormStatus) {
                courseFormStatus.style.color = '#f87171';
                courseFormStatus.textContent = err?.message || 'Failed to add course.';
            }
        } finally {
            setButtonBusy(addCourseBtn, false, 'Adding...', idleAddCourseHtml);
        }
    });
}

if (removeCourseModal) {
    const closeCourseModal = () => {
        pendingRemoveCourseId = null;
        removeCourseModal.style.display = 'none';
    };
    closeRemoveCourseModal?.addEventListener('click', closeCourseModal);
    cancelRemoveCourseBtn?.addEventListener('click', closeCourseModal);
    removeCourseModal.addEventListener('click', (e) => {
        if (e.target === removeCourseModal) closeCourseModal();
    });
    confirmRemoveCourseBtn?.addEventListener('click', async () => {
        if (!pendingRemoveCourseId) return;
        const id = pendingRemoveCourseId;
        confirmRemoveCourseBtn.disabled = true;
        confirmRemoveCourseBtn.textContent = 'Removing...';
        try {
            await archiveSignupCourse(id);
            closeCourseModal();
            await refreshCoursesList();
        } catch (err) {
            if (courseFormStatus) {
                courseFormStatus.style.color = '#f87171';
                courseFormStatus.textContent = err?.message || 'Failed to remove course.';
            }
            closeCourseModal();
        } finally {
            confirmRemoveCourseBtn.disabled = false;
            confirmRemoveCourseBtn.textContent = 'Remove';
        }
    });
}

// Edit Institute Name Modal & Handler
const editInstituteNameModal = document.getElementById('editInstituteNameModal');
const editInstituteNameForm = document.getElementById('editInstituteNameForm');
const editInstituteNameInput = document.getElementById('editInstituteNameInput');
const editInstituteNameError = document.getElementById('editInstituteNameError');
const closeEditInstituteModal = document.getElementById('closeEditInstituteModal');
const cancelEditInstituteBtn = document.getElementById('cancelEditInstituteBtn');
const saveEditInstituteBtn = document.getElementById('saveEditInstituteBtn');
let pendingEditInstituteId = null;

if (institutesListEl && editInstituteNameModal) {
    institutesListEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-edit-inst-name]');
        if (!btn) return;
        pendingEditInstituteId = btn.getAttribute('data-edit-inst-name');
        if (editInstituteNameInput) editInstituteNameInput.value = btn.getAttribute('data-inst-name') || '';
        if (editInstituteNameError) editInstituteNameError.textContent = '';
        editInstituteNameModal.style.display = 'flex';
        editInstituteNameInput?.focus();
    });

    const closeEditInst = () => {
        pendingEditInstituteId = null;
        editInstituteNameModal.style.display = 'none';
    };
    closeEditInstituteModal?.addEventListener('click', closeEditInst);
    cancelEditInstituteBtn?.addEventListener('click', closeEditInst);
    editInstituteNameModal.addEventListener('click', (e) => {
        if (e.target === editInstituteNameModal) closeEditInst();
    });

    editInstituteNameForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!pendingEditInstituteId) return;
        if (editInstituteNameError) editInstituteNameError.textContent = '';
        saveEditInstituteBtn.disabled = true;
        saveEditInstituteBtn.textContent = 'Saving...';
        try {
            await updateInstituteName({
                instituteId: pendingEditInstituteId,
                name: editInstituteNameInput?.value
            });
            closeEditInst();
            await refreshInstitutesList();
            await refreshTeachersList();
        } catch (err) {
            if (editInstituteNameError) {
                editInstituteNameError.textContent = err?.message || 'Failed to update institute name.';
            }
        } finally {
            saveEditInstituteBtn.disabled = false;
            saveEditInstituteBtn.textContent = 'Save';
        }
    });
}

// Per-Institute Manage Courses Modal
const manageInstCoursesModal = document.getElementById('manageInstituteCoursesModal');
const manageInstCoursesTitle = document.getElementById('manageInstCoursesTitle');
const closeManageInstCoursesModal = document.getElementById('closeManageInstCoursesModal');
const addInstCourseForm = document.getElementById('addInstCourseForm');
const instCourseNameInput = document.getElementById('instCourseNameInput');
const addInstCourseBtn = document.getElementById('addInstCourseBtn');
const instCourseFormStatus = document.getElementById('instCourseFormStatus');
const instCoursesListEl = document.getElementById('instCoursesList');
let activeManageCoursesInstId = null;

async function refreshManageInstituteCourses() {
    if (!instCoursesListEl || !activeManageCoursesInstId) return;
    instCoursesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Loading courses...</div>';
    try {
        const all = await listInstituteCourses(activeManageCoursesInstId);
        const active = all.filter((c) => c.active !== false);
        if (!active.length) {
            instCoursesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">No active courses for this institute yet.</div>';
            return;
        }
        instCoursesListEl.innerHTML = active.map((c) => `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.55rem 0.8rem; border-radius: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); flex-wrap: wrap;">
                <span style="font-weight: 600; color: #f8fafc;">${escapeHtml(c.name)}</span>
                <div style="display: flex; align-items: center; gap: 0.45rem;">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-inst-course="${escapeHtml(c.id)}" data-course-name="${escapeHtml(c.name)}" style="padding: 0.28rem 0.65rem; font-size: 0.76rem;">Edit</button>
                    <button type="button" class="btn btn-sm" data-remove-inst-course="${escapeHtml(c.id)}" data-course-name="${escapeHtml(c.name)}" style="padding: 0.28rem 0.65rem; font-size: 0.76rem; background: rgba(239,68,68,0.16); color: #fca5a5; border: 1px solid rgba(239,68,68,0.35);">Remove</button>
                </div>
            </div>
        `).join('');

        instCoursesListEl.querySelectorAll('[data-edit-inst-course]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const courseId = btn.getAttribute('data-edit-inst-course');
                const oldName = btn.getAttribute('data-course-name') || '';
                const nextName = window.prompt('Edit course name (affects future signups only):', oldName);
                if (nextName === null || nextName.trim() === oldName.trim()) return;
                try {
                    await updateInstituteCourse({ instituteId: activeManageCoursesInstId, courseId, name: nextName });
                    if (instCourseFormStatus) {
                        instCourseFormStatus.style.color = '#34d399';
                        instCourseFormStatus.textContent = `Course updated to "${nextName.trim()}".`;
                    }
                    await refreshManageInstituteCourses();
                } catch (err) {
                    if (instCourseFormStatus) {
                        instCourseFormStatus.style.color = '#f87171';
                        instCourseFormStatus.textContent = err?.message || 'Failed to update course.';
                    }
                }
            });
        });

        instCoursesListEl.querySelectorAll('[data-remove-inst-course]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const courseId = btn.getAttribute('data-remove-inst-course');
                const cName = btn.getAttribute('data-course-name') || 'this course';
                if (!removeCourseModal || !removeCourseModalText) return;
                removeCourseModalText.textContent = `Archive "${cName}" for this institute? It will disappear from Select Course for future signups, while existing students keep their history.`;
                removeCourseModal.style.display = 'flex';
                const onConfirm = async () => {
                    confirmRemoveCourseBtn.removeEventListener('click', onConfirm);
                    try {
                        await archiveInstituteCourse({ instituteId: activeManageCoursesInstId, courseId });
                        removeCourseModal.style.display = 'none';
                        await refreshManageInstituteCourses();
                    } catch (err) {
                        if (instCourseFormStatus) {
                            instCourseFormStatus.style.color = '#f87171';
                            instCourseFormStatus.textContent = err?.message || 'Failed to remove course.';
                        }
                        removeCourseModal.style.display = 'none';
                    }
                };
                confirmRemoveCourseBtn?.addEventListener('click', onConfirm, { once: true });
            });
        });
    } catch (err) {
        instCoursesListEl.innerHTML = `<div style="color: #f87171; font-size: 0.85rem;">Failed to load courses: ${escapeHtml(err?.message || 'Permission denied')}</div>`;
    }
}

const openManageCoursesBtn = document.getElementById('openManageCoursesBtn');
const manageCourseInstituteSelect = document.getElementById('manageCourseInstituteSelect');

if (openManageCoursesBtn && manageInstCoursesModal) {
    openManageCoursesBtn.addEventListener('click', () => {
        activeManageCoursesInstId = null;
        if (manageInstCoursesTitle) manageInstCoursesTitle.textContent = 'Manage Courses';
        if (instCourseFormStatus) instCourseFormStatus.textContent = '';
        if (addInstCourseForm) addInstCourseForm.style.display = 'none';
        if (instCoursesListEl) instCoursesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Select an institute above to manage its courses.</div>';
        if (manageCourseInstituteSelect) {
            manageCourseInstituteSelect.innerHTML = '<option value="">Select institute...</option>' +
                cachedInstitutes.map((inst) => `<option value="${escapeHtml(inst.id)}">${escapeHtml(inst.name)} (${escapeHtml(inst.normalizedCode || inst.code)})</option>`).join('');
            manageCourseInstituteSelect.value = '';
        }
        manageInstCoursesModal.style.display = 'flex';
    });

    manageCourseInstituteSelect?.addEventListener('change', () => {
        const instId = manageCourseInstituteSelect.value;
        activeManageCoursesInstId = instId || null;
        if (instCourseFormStatus) instCourseFormStatus.textContent = '';
        if (!activeManageCoursesInstId) {
            if (manageInstCoursesTitle) manageInstCoursesTitle.textContent = 'Manage Courses';
            if (addInstCourseForm) addInstCourseForm.style.display = 'none';
            if (instCoursesListEl) instCoursesListEl.innerHTML = '<div style="color: var(--rn-text-muted); font-size: 0.85rem;">Select an institute above to manage its courses.</div>';
            return;
        }
        const chosen = cachedInstitutes.find((i) => i.id === activeManageCoursesInstId);
        if (manageInstCoursesTitle) manageInstCoursesTitle.textContent = `Manage Courses — ${chosen ? chosen.name : 'Institute'}`;
        if (addInstCourseForm) addInstCourseForm.style.display = 'flex';
        refreshManageInstituteCourses();
    });
    const closeManage = () => {
        activeManageCoursesInstId = null;
        manageInstCoursesModal.style.display = 'none';
    };
    closeManageInstCoursesModal?.addEventListener('click', closeManage);
    manageInstCoursesModal.addEventListener('click', (e) => {
        if (e.target === manageInstCoursesModal) closeManage();
    });
    addInstCourseForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!activeManageCoursesInstId) return;
        if (instCourseFormStatus) instCourseFormStatus.textContent = '';
        addInstCourseBtn.disabled = true;
        try {
            const created = await createInstituteCourse({
                instituteId: activeManageCoursesInstId,
                name: instCourseNameInput?.value
            });
            if (instCourseFormStatus) {
                instCourseFormStatus.style.color = '#34d399';
                instCourseFormStatus.textContent = `Course "${created.name}" added.`;
            }
            addInstCourseForm.reset();
            await refreshManageInstituteCourses();
        } catch (err) {
            if (instCourseFormStatus) {
                instCourseFormStatus.style.color = '#f87171';
                instCourseFormStatus.textContent = err?.message || 'Failed to add course.';
            }
        } finally {
            addInstCourseBtn.disabled = false;
        }
    });
}


// V10 Institute Display Name Modal Controller
(() => {
    const dnModal = document.getElementById('displayNameModal');
    if (!dnModal || !institutesListEl) return;
    const g = (x) => document.getElementById(x);
    const p1 = g('dnP1'), p2 = g('dnP2'), c1 = g('dnC1'), c2 = g('dnC2'), c3 = g('dnC3');
    const styleSelect = g('dnStyleSelect'), styleSelect2 = g('dnStyleSelect2');
    const font1 = g('dnFont1'), font2 = g('dnFont2'), fx1 = g('dnFx1'), fx2 = g('dnFx2');
    const ec1 = g('dnEc1'), ec2 = g('dnEc2');
    const dnSub = g('dnInstituteSub'), dnError = g('dnError'), dnSave = g('dnSave'), dnCancel = g('dnCancel'), dnToast = g('dnToast');
    let activeInstId = null;

    const descriptions = {
        classic: 'The original shine and flowing underline.',
        gradient: 'A continuous two-color gradient moves across the text.',
        soft: 'A calm glow brightens and softens.',
        pulse: 'The animated text gently expands and contracts.',
        neon: 'A luminous neon highlight sweeps through the accent.',
        wave: 'The two text parts rise slightly in sequence.',
        float: 'The whole wordmark floats subtly.',
        underline: 'The colored underline expands and contracts.',
        glint: 'A narrow bright glint moves across the text.',
        breathe: 'The wordmark brightness rises and settles.',
        static: 'No movement; selected colors remain fixed.'
    };

    const isRnTechInst = (inst) => {
        const code = String(inst?.normalizedCode || inst?.code || '').trim().toUpperCase();
        const name = String(inst?.name || '').trim().toUpperCase();
        return code === 'RN01' || code === 'RN-TECH' || name.includes('RN-TECH');
    };

    const getEffectiveConfig = (inst) => {
        const saved = inst?.displayName;
        if (saved && (saved.p1 || saved.p2)) {
            return { ...DISPLAY_NAME_DEFAULTS, ...saved };
        }
        if (isRnTechInst(inst)) {
            return { ...DISPLAY_NAME_DEFAULTS, p1: 'RN-', p2: 'TECH' };
        }
        return {
            ...DISPLAY_NAME_DEFAULTS,
            p1: String(inst?.normalizedCode || inst?.code || inst?.name || '').trim(),
            p2: ''
        };
    };

    function renderRowSmallPreviews() {
        cachedInstitutes.forEach((inst) => {
            const pr = institutesListEl.querySelector(`[data-dn-preview="${CSS.escape(inst.id)}"]`);
            if (!pr) return;
            pr.replaceChildren();
            const cfg = getEffectiveConfig(inst);
            for (const [v, col] of [[cfg.p1, cfg.c1], [cfg.p2, cfg.c2]]) {
                if (!v) continue;
                const s = document.createElement('b');
                s.style.color = col;
                s.textContent = v;
                pr.append(s);
            }
        });
    }

    new MutationObserver(renderRowSmallPreviews).observe(institutesListEl, { childList: true });
    renderRowSmallPreviews();

    function updatePreview() {
        const x = g('dnPreview');
        const a = styleSelect.value, b = styleSelect2.value;
        x.querySelector('.part1').dataset.effect = a;
        x.querySelector('.part2').dataset.effect = b;
        x.querySelector('.part1').dataset.font = font1.value;
        x.querySelector('.part2').dataset.font = font2.value;
        x.querySelector('.fx1').dataset.fx = fx1.value;
        x.querySelector('.fx2').dataset.fx = fx2.value;
        x.style.setProperty('--ec1', ec1.value);
        x.style.setProperty('--ec2', ec2.value);
        g('dnEhex1').textContent = ec1.value.toUpperCase();
        g('dnEhex2').textContent = ec2.value.toUpperCase();
        x.querySelector('.fx1').style.display = p1.value ? 'inline-block' : 'none';
        x.querySelector('.fx2').style.display = p2.value ? 'inline-block' : 'none';
        const active = [p1.value.trim() ? a : 'static', p2.value.trim() ? b : 'static'];
        x.dataset.line = active.includes('underline') ? 'sweep' : active.every((v) => v === 'static') ? 'static' : 'classic';
        g('dnStyleHelp').textContent = descriptions[a] || '';
        g('dnStyleHelp2').textContent = descriptions[b] || '';
        x.style.setProperty('--c1', c1.value);
        x.style.setProperty('--c2', c2.value);
        x.style.setProperty('--line', c3.value);
        x.querySelector('.part1').textContent = p1.value;
        x.querySelector('.part2').textContent = (p1.value && p2.value && (p1.value.includes(' ') || p2.value.includes(' ')) ? ' ' : '') + p2.value;
        x.querySelector('.part1').style.display = p1.value ? (['pulse', 'wave', 'float'].includes(a) ? 'inline-block' : 'inline') : 'none';
        x.querySelector('.part2').style.display = p2.value ? (['pulse', 'wave', 'float'].includes(b) ? 'inline-block' : 'inline') : 'none';
        const len = p1.value.length + p2.value.length;
        x.style.fontSize = (len <= 9 ? 29 : len <= 20 ? 23 : len <= 38 ? 18 : 14) + 'px';
        x.querySelector('.part2').style.letterSpacing = len > 20 ? 'normal' : '.08em';
        g('dnHex1').textContent = c1.value.toUpperCase();
        g('dnHex2').textContent = c2.value.toUpperCase();
        g('dnHex3').textContent = c3.value.toUpperCase();
    }

    institutesListEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-open-display-name]');
        if (!btn) return;
        const instId = btn.getAttribute('data-open-display-name');
        const inst = cachedInstitutes.find((it) => it.id === instId);
        if (!inst) return;
        activeInstId = instId;
        const x = getEffectiveConfig(inst);
        dnSub.textContent = `${inst.name} • ${inst.normalizedCode || inst.code || ''}`;
        const offInp = g('dnOfficialNameInput'), offErr = g('dnOfficialNameError');
        if (offInp) offInp.value = inst.name || '';
        if (offErr) offErr.textContent = '';
        p1.value = x.p1 || '';
        p2.value = x.p2 || '';
        c1.value = x.c1;
        c2.value = x.c2;
        c3.value = x.c3;
        styleSelect.value = x.style;
        styleSelect2.value = x.style2;
        font1.value = x.font1;
        font2.value = x.font2;
        fx1.value = x.fx1;
        fx2.value = x.fx2;
        ec1.value = x.ec1;
        ec2.value = x.ec2;
        dnError.textContent = '';
        updatePreview();
        dnModal.classList.add('open');
        p1.focus();
    });

    [p1, p2, c1, c2, c3, styleSelect, styleSelect2, font1, font2, fx1, fx2, ec1, ec2].forEach((el) => {
        el.addEventListener('input', updatePreview);
        el.addEventListener('change', updatePreview);
    });
    const dnSaveOfficialNameBtn = g('dnSaveOfficialNameBtn');
    if (dnSaveOfficialNameBtn) {
        dnSaveOfficialNameBtn.addEventListener('click', async () => {
            if (!activeInstId) return;
            const offInp = g('dnOfficialNameInput');
            const offErr = g('dnOfficialNameError');
            const nextName = String(offInp ? offInp.value : '').trim();
            if (offErr) offErr.textContent = '';
            if (nextName.length < 2 || nextName.length > 120) {
                if (offErr) offErr.textContent = 'Institute name must be between 2 and 120 characters.';
                return;
            }
            dnSaveOfficialNameBtn.disabled = true;
            dnSaveOfficialNameBtn.textContent = 'Saving...';
            try {
                await updateInstituteName({ instituteId: activeInstId, name: nextName });
                const inst = cachedInstitutes.find((it) => it.id === activeInstId);
                if (inst) {
                    inst.name = nextName;
                    dnSub.textContent = `${inst.name} • ${inst.normalizedCode || inst.code || ''}`;
                }
                await refreshInstitutesList();
                await refreshTeachersList();
                dnToast.textContent = 'Official institute name updated.';
                dnToast.style.display = 'block';
                setTimeout(() => { dnToast.style.display = 'none'; dnToast.textContent = 'Display Name saved.'; }, 2100);
            } catch (err) {
                if (offErr) offErr.textContent = err?.message || 'Failed to update institute name.';
            } finally {
                dnSaveOfficialNameBtn.disabled = false;
                dnSaveOfficialNameBtn.textContent = 'Save Official Name';
            }
        });
    }

    dnCancel.addEventListener('click', () => dnModal.classList.remove('open'));
    dnModal.addEventListener('click', (e) => { if (e.target === dnModal) dnModal.classList.remove('open'); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dnModal.classList.contains('open')) dnModal.classList.remove('open'); });

    dnSave.addEventListener('click', async () => {
        if (!activeInstId) return;
        if (!p1.value.trim() && !p2.value.trim()) {
            dnError.textContent = 'Enter at least one display name part.';
            return;
        }
        dnError.textContent = '';
        dnSave.disabled = true;
        dnSave.textContent = 'Saving...';
        try {
            const saved = await saveInstituteDisplayName(activeInstId, {
                p1: p1.value, p2: p2.value,
                c1: c1.value, c2: c2.value, c3: c3.value,
                style: styleSelect.value, style2: styleSelect2.value,
                font1: font1.value, font2: font2.value,
                fx1: fx1.value, fx2: fx2.value,
                ec1: ec1.value, ec2: ec2.value
            });
            const inst = cachedInstitutes.find((it) => it.id === activeInstId);
            if (inst) inst.displayName = saved;
            renderRowSmallPreviews();
            dnModal.classList.remove('open');
            dnToast.style.display = 'block';
            setTimeout(() => { dnToast.style.display = 'none'; }, 2100);
        } catch (err) {
            dnError.textContent = err?.message || 'Failed to save display name.';
        } finally {
            dnSave.disabled = false;
            dnSave.textContent = 'Save Display Name';
        }
    });
})();

// Dual-auth scoped cache helper (requires both Supabase & Firebase Central Admin uid)
export function getAttendanceCacheScope(firebaseUid) {
    const supaUid = window.__RN_ADMIN_UID;
    if (!supaUid || !firebaseUid) return null;
    const dualUid = `${supaUid}:${firebaseUid}`;
    adminCache.setSession(dualUid);
    return dualUid;
}

// --- Student Tracking V2 UI Adapter Wiring ---
(function wireStudentTrackingV2() {
    let trackingSeq = 0;
    const toYmd = (v) => {
        if (!v) return '';
        if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '';
        if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString().slice(0, 10);
        if (typeof v?.toDate === 'function') return v.toDate().toISOString().slice(0, 10);
        if (typeof v?.seconds === 'number') return new Date(v.seconds * 1000).toISOString().slice(0, 10);
        if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
        return '';
    };
    async function loadTrackingScope(scopeInstId = 'all') {
        const ui = window.RNStudentTrackingUI;
        if (!ui) return;
        const seq = ++trackingSeq;
        const insts = cachedInstitutes || [];
        const targetInsts = scopeInstId && scopeInstId !== 'all'
            ? insts.filter(i => i.id === scopeInstId)
            : insts;
        const coursesOut = [];
        const studentsOut = [];
        let complete = true;
        await Promise.all(targetInsts.map(async (inst) => {
            try {
                const [roster, cList] = await Promise.all([
                    studentRosterCache.get(inst.id) || listStudentsByInstitute(inst.id).then(r => { studentRosterCache.set(inst.id, r); return r; }),
                    listInstituteCourses(inst.id)
                ]);
                const instCourses = (cList || []).filter(c => c.active !== false).map(c => ({
                    id: c.id || c.name,
                    instituteId: inst.id,
                    name: c.name || c.title || 'Unnamed Course',
                    norm: String(c.normalizedName || c.name || c.title || '').trim().toUpperCase(),
                    durationMonths: Number(c.durationMonths || c.duration_months || 0) || null
                }));
                coursesOut.push(...instCourses);
                for (const s of (roster || [])) {
                    const rawTokens = Array.isArray(s.courses) ? s.courses : String(s.course || s.courseName || s.courseId || '').split(',').map(x => x.trim()).filter(Boolean);
                    const matched = [];
                    const seenIds = new Set();
                    for (const tok of rawTokens) {
                        const normTok = String(tok).trim().toUpperCase();
                        const hit = instCourses.find(c => c.id === tok || (normTok && c.norm === normTok));
                        if (hit && !seenIds.has(hit.id)) {
                            seenIds.add(hit.id);
                            matched.push(hit);
                        }
                    }
                    let resolvedCourseId = s.courseId || s.course_id || '';
                    let resolvedCourseName = s.course || s.courseName || '';
                    if (matched.length === 1) {
                        resolvedCourseId = matched[0].id;
                        resolvedCourseName = matched[0].name;
                    } else if (matched.length > 1) {
                        const comboId = matched.map(m => m.id).join('+');
                        const totalDur = matched.every(m => m.durationMonths > 0) ? matched.reduce((sum, m) => sum + m.durationMonths, 0) : null;
                        if (!coursesOut.some(c => c.id === comboId && c.instituteId === inst.id)) {
                            coursesOut.push({ id: comboId, instituteId: inst.id, name: matched.map(m => m.name).join(' + '), durationMonths: totalDur, isComposite: true });
                        }
                        resolvedCourseId = comboId;
                        resolvedCourseName = matched.map(m => m.name).join(' + ');
                    }
                    studentsOut.push({
                        uid: s.uid || s.id || '',
                        instituteId: inst.id,
                        courseId: resolvedCourseId,
                        courseName: resolvedCourseName,
                        name: s.name || s.student_name || s.email || 'Unnamed Student',
                        email: s.email || '',
                        phone: s.phone || s.mobile || s.phoneNumber || '',
                        batch: s.batch || s.batchName || '',
                        registrationDate: toYmd(s.createdAt || s.signupAt || s.registeredAt)
                    });
                }
            } catch (e) {
                complete = false;
                console.warn('Tracking scope load incomplete for', inst.id, e);
            }
        }));
        if (seq !== trackingSeq) return;
        ui.setData({
            verifiedAdmin: true,
            complete,
            institutes: insts.map(i => ({ id: i.id, name: i.name || i.id })),
            students: studentsOut,
            courses: coursesOut
        });
    }
    const initAdapter = () => {
        const ui = window.RNStudentTrackingUI;
        if (!ui) return false;
        ui.setAdapter({
            onOpen: () => loadTrackingScope('all'),
            onInstituteChange: (id) => loadTrackingScope(id || 'all'),
            onRefresh: () => { studentRosterCache.clear(); return loadTrackingScope('all'); },
            saveDurations: async ({ instituteId, updates }) => {
                if (!instituteId || !Array.isArray(updates)) return { success: false, error: 'Invalid duration payload' };
                const { doc, updateDoc, serverTimestamp } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
                const { ensureInitialized } = await import('./attendanceFirebase.js');
                const { db } = ensureInitialized();
                for (const u of updates) {
                    if (!u.courseId) continue;
                    await updateDoc(doc(db, 'institutes', instituteId, 'courses', u.courseId), {
                        durationMonths: Number(u.durationMonths),
                        updatedAt: serverTimestamp()
                    });
                }
                return { success: true };
            },
            loadCleanupPreview: async ({ uid, instituteId }) => {
                if (!uid || !instituteId) return { verified: false, records: [] };
                try {
                    const { collection, doc, getDoc, getDocs, query, where } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
                    const { ensureInitialized } = await import('./attendanceFirebase.js');
                    const { db } = ensureInitialized();
                    const userSnap = await getDoc(doc(db, 'users', uid));
                    if (!userSnap.exists()) return { verified: false, records: [], error: 'Student profile not found.' };
                    const uData = userSnap.data();
                    if (String(uData.role || '').toLowerCase() !== 'student' || uData.instituteId !== instituteId) {
                        return { verified: false, records: [], error: 'Verified student role & institute mismatch.' };
                    }
                    const [attSnap, chkSnap, lvSnap] = await Promise.all([
                        getDocs(query(collection(db, 'attendanceRecords'), where('studentID', '==', uid))),
                        getDocs(query(collection(db, 'checkInRequests'), where('studentID', '==', uid))),
                        getDocs(query(collection(db, 'leaveRequests'), where('studentID', '==', uid)))
                    ]);
                    return {
                        verified: true,
                        uid,
                        instituteId,
                        records: [
                            { label: 'Student profile (users/' + uid + ')', count: 1, key: 'profile' },
                            { label: 'Attendance records', count: attSnap.size, key: 'attendanceRecords' },
                            { label: 'Check-in requests', count: chkSnap.size, key: 'checkInRequests' },
                            { label: 'Leave requests', count: lvSnap.size, key: 'leaveRequests' }
                        ],
                        _docs: {
                            profile: { id: userSnap.id, data: uData },
                            attendanceRecords: attSnap.docs.map(d => ({ id: d.id, data: d.data() })),
                            checkInRequests: chkSnap.docs.map(d => ({ id: d.id, data: d.data() })),
                            leaveRequests: lvSnap.docs.map(d => ({ id: d.id, data: d.data() }))
                        }
                    };
                } catch (err) {
                    return { verified: false, records: [], error: 'Inventory blocked (' + (err?.code || err?.message || 'permission-denied') + ').' };
                }
            },
            downloadBackup: async ({ uid, instituteId, inventory }) => {
                const roster = studentRosterCache.get(instituteId) || [];
                const stu = roster.find(s => (s.uid || s.id) === uid) || { uid, instituteId };
                const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), uid, instituteId, student: stu, inventory }, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `student_backup_${uid}.json`;
                document.body.append(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 10000);
                return { success: true };
            },
            confirmCleanup: async ({ uid, instituteId, inventory, typedUid, confirmed, withdrawn = false, reason = '' }) => {
                if (!confirmed || typedUid !== uid || !uid || !instituteId) {
                    return { success: false, error: 'Confirmation or UID mismatch.' };
                }
                const { getSupabase } = await import('./supabase-client.js');
                const sb = getSupabase();
                if (!sb) return { success: false, error: 'Supabase client not initialized.' };
                const { data: authData } = await sb.auth.getUser();
                const supaUid = authData?.user?.id;
                if (!supaUid) return { success: false, error: 'Supabase Admin session required for Recycle Bin.' };

                const roster = studentRosterCache.get(instituteId) || [];
                const stu = roster.find(s => (s.uid || s.id) === uid);
                if (!stu) return { success: false, error: 'Student not found in verified institute roster.' };

                const { data: meta, error: metaErr } = await sb.from('acadflow_student_recycle_bin').insert([{
                    uid,
                    institute_id: instituteId,
                    name: stu.name || stu.student_name || '',
                    email: stu.email || '',
                    reason: reason || (withdrawn ? 'Withdrawn before completion' : 'Course completed'),
                    cleanup_type: withdrawn ? 'withdrawn' : 'completed',
                    record_counts: inventory?.records || [],
                    status: 'pending_cleanup',
                    archived_by: supaUid
                }]).select('id').single();
                if (metaErr || !meta?.id) return { success: false, error: metaErr?.message || 'Failed to create Recycle Bin metadata.' };

                const docsBundle = inventory?._docs;
                if (!docsBundle?.profile?.data) return { success: false, error: 'Complete inventory snapshot required before cleanup.' };

                const { error: payErr } = await sb.from('acadflow_student_recycle_payloads').insert([{
                    recycle_id: meta.id,
                    schema_version: 1,
                    payload: { uid, instituteId, docs: docsBundle, counts: inventory?.records || [] }
                }]);
                if (payErr) return { success: false, error: payErr.message || 'Failed to archive backup payload.' };

                const { data: verifiedPay, error: verErr } = await sb.from('acadflow_student_recycle_payloads').select('recycle_id').eq('recycle_id', meta.id).single();
                if (verErr || !verifiedPay) return { success: false, error: 'Backup payload durability check failed. Aborting deletion.' };

                try {
                    const { doc, writeBatch } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
                    const { ensureInitialized } = await import('./attendanceFirebase.js');
                    const { db } = ensureInitialized();
                    const refs = [
                        ...(docsBundle.attendanceRecords || []).map(r => doc(db, 'attendanceRecords', r.id)),
                        ...(docsBundle.checkInRequests || []).map(r => doc(db, 'checkInRequests', r.id)),
                        ...(docsBundle.leaveRequests || []).map(r => doc(db, 'leaveRequests', r.id)),
                        doc(db, 'users', uid)
                    ];
                    for (let idx = 0; idx < refs.length; idx += 8) {
                        const batch = writeBatch(db);
                        refs.slice(idx, idx + 8).forEach(ref => batch.delete(ref));
                        await batch.commit();
                    }
                    await sb.from('acadflow_student_recycle_bin').update({ status: 'archived' }).eq('id', meta.id);
                } catch (delErr) {
                    await sb.from('acadflow_student_recycle_bin').update({ status: 'incomplete' }).eq('id', meta.id);
                    return { success: false, error: delErr?.message || 'Firebase deletion failed; marked incomplete in Recycle Bin.' };
                }
                studentRosterCache.delete(instituteId);
                await loadTrackingScope(instituteId);
                return { success: true };
            },
            listRecycleBin: async (instituteId = 'all') => {
                const { getSupabase } = await import('./supabase-client.js');
                const sb = getSupabase();
                if (!sb) throw new Error('Supabase client not initialized.');
                let q = sb.from('acadflow_student_recycle_bin').select('*').order('archived_at', { ascending: false });
                if (instituteId && instituteId !== 'all') q = q.eq('institute_id', instituteId);
                const { data, error } = await q;
                if (error) throw new Error(error.message);
                return data || [];
            },
            getRecyclePayload: async (recycleId) => {
                const { getSupabase } = await import('./supabase-client.js');
                const sb = getSupabase();
                if (!sb) throw new Error('Supabase client not initialized.');
                const { data, error } = await sb.from('acadflow_student_recycle_payloads').select('*').eq('recycle_id', recycleId).single();
                if (error) throw new Error(error.message);
                return data;
            },
            restoreStudent: async ({ recycleId, uid, instituteId, typedUid }) => {
                if (!recycleId || !uid || typedUid !== uid) return { success: false, error: 'Exact UID confirmation required.' };
                const { getSupabase } = await import('./supabase-client.js');
                const sb = getSupabase();
                if (!sb) return { success: false, error: 'Supabase client not initialized.' };
                const { data: payRow, error: payErr } = await sb.from('acadflow_student_recycle_payloads').select('payload').eq('recycle_id', recycleId).single();
                if (payErr || !payRow?.payload?.docs) return { success: false, error: payErr?.message || 'Backup payload not found.' };
                const docsBundle = payRow.payload.docs;
                const { doc, getDoc, writeBatch } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
                const { ensureInitialized } = await import('./attendanceFirebase.js');
                const { db } = ensureInitialized();
                const writes = [
                    { ref: doc(db, 'users', uid), data: docsBundle.profile.data },
                    ...(docsBundle.attendanceRecords || []).map(r => ({ ref: doc(db, 'attendanceRecords', r.id), data: r.data })),
                    ...(docsBundle.checkInRequests || []).map(r => ({ ref: doc(db, 'checkInRequests', r.id), data: r.data })),
                    ...(docsBundle.leaveRequests || []).map(r => ({ ref: doc(db, 'leaveRequests', r.id), data: r.data }))
                ];
                const conflictSnaps = await Promise.all(writes.map(w => getDoc(w.ref)));
                const conflictIdx = conflictSnaps.findIndex(s => s.exists());
                if (conflictIdx !== -1) {
                    return { success: false, error: 'Conflict: Target document already exists (' + writes[conflictIdx].ref.path + ').' };
                }
                for (let idx = 0; idx < writes.length; idx += 8) {
                    const batch = writeBatch(db);
                    writes.slice(idx, idx + 8).forEach(w => batch.set(w.ref, w.data));
                    await batch.commit();
                }
                await sb.from('acadflow_student_recycle_bin').update({ status: 'restored', restored_at: new Date().toISOString() }).eq('id', recycleId);
                studentRosterCache.delete(instituteId);
                await loadTrackingScope(instituteId);
                return { success: true };
            },
            purgeRecycleArchives: async (ids) => {
                if (!Array.isArray(ids) || !ids.length) return { success: false, error: 'No archives selected.' };
                const { getSupabase } = await import('./supabase-client.js');
                const sb = getSupabase();
                if (!sb) return { success: false, error: 'Supabase client not initialized.' };
                const { data, error } = await sb.rpc('purge_student_recycle_archives', { p_ids: ids });
                if (error) return { success: false, error: error.message || 'Purge failed.' };
                return { success: true, deletedCount: data };
            }
        });
        return true;
    };
    if (!initAdapter()) {
        window.addEventListener('DOMContentLoaded', initAdapter);
    }
})();
