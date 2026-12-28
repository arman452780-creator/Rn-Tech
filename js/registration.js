import { studentService } from './studentService.js';
import { imageService } from './imageService.js';
import { pdfService } from './pdfService.js';
import { courseService } from './courseService.js';
import {
    registrationVerificationService,
    extractAndScrubVerificationToken,
} from './registrationVerificationService.js';
import { INDIA_STATE_DISTRICTS } from './india-lgd-districts.js';

let selectedPhotoFile = null;

/**
 * Pure helper to reconcile registration dropdown state on initial load,
 * category change, course selection, or Realtime catalog refresh without
 * clearing unrelated personal details.
 */
export function reconcileRegistrationCourseState({
    activeCourses = [],
    selectedCategory = '',
    selectedCourseId = '',
    selectedCourseName = '',
    requestedCourseId = '',
    requestedCourseName = '',
    isInitialLoad = false
} = {}) {
    const normalizedCourses = courseService.normalizeAndFilterActiveCourses(activeCourses);
    const categories = courseService.getActiveCategoryList(normalizedCourses);

    if (normalizedCourses.length === 0) {
        const hadSelection = Boolean(selectedCourseId || selectedCourseName || (isInitialLoad && (requestedCourseId || requestedCourseName)));
        return {
            categories: [],
            filteredCourses: [],
            selectedCategory: '',
            selectedCourse: null,
            courseWasRemoved: hadSelection,
            requestedUnavailable: Boolean(isInitialLoad && (requestedCourseId || requestedCourseName))
        };
    }

    let resolvedCourse = null;
    let requestedUnavailable = false;
    let courseWasRemoved = false;

    if (isInitialLoad && (requestedCourseId || requestedCourseName)) {
        const match = courseService.resolveRequestedCourse(
            { courseId: requestedCourseId, courseName: requestedCourseName },
            normalizedCourses
        );
        if (match.course) {
            resolvedCourse = match.course;
        } else {
            requestedUnavailable = true;
        }
    } else if (selectedCourseId || selectedCourseName) {
        const match = courseService.resolveRequestedCourse(
            { courseId: selectedCourseId, courseName: selectedCourseName },
            normalizedCourses
        );
        if (match.course) {
            resolvedCourse = match.course;
        } else {
            courseWasRemoved = true;
        }
    }

    let effectiveCategory = '';
    if (resolvedCourse) {
        effectiveCategory = resolvedCourse.public_category;
    } else if (selectedCategory) {
        const matchedCat = categories.find(
            c => courseService.getCategoryDedupeKey(c) === courseService.getCategoryDedupeKey(selectedCategory)
        );
        effectiveCategory = matchedCat || '';
    }

    const filteredCourses = effectiveCategory
        ? courseService.buildRegistrationCourseOptions({ courses: normalizedCourses, category: effectiveCategory })
        : courseService.buildRegistrationCourseOptions({ courses: normalizedCourses });

    return {
        categories,
        filteredCourses,
        selectedCategory: effectiveCategory,
        selectedCourse: resolvedCourse,
        courseWasRemoved,
        requestedUnavailable
    };
}

if (typeof document !== 'undefined') {
document.addEventListener('DOMContentLoaded', () => {
    const registerForm = document.getElementById('courseRegisterForm');
    if (!registerForm) return;

    const getTodayISTDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const getAcademicSessionValue = () => {
        const [istY, istM] = getTodayISTDate().split('-').map(Number);
        return String(istM >= 4 ? istY : istY - 1);
    };
    const dojInput = document.getElementById('doj') || registerForm.querySelector('input[name="doj"]');
    if (dojInput && !dojInput.value) {
        dojInput.value = getTodayISTDate();
    }
    const sessionInput = document.getElementById('asession');
    if (sessionInput && !sessionInput.value) {
        const targetSession = getAcademicSessionValue();
        if (Array.from(sessionInput.options).some(o => o.value === targetSession)) {
            sessionInput.value = targetSession;
        }
    }

    // Theme-matched custom calendar popover for DOB and Date of Admission (Light & Dark, ON & OFF)
    (function initCustomDateCalendar() {
        const dateInputs = Array.from(registerForm.querySelectorAll('input[type="date"]'));
        if (!dateInputs.length) return;
        const popover = document.createElement('div');
        popover.className = 'rn-date-cal-popover';
        popover.hidden = true;
        popover.innerHTML = '<div class="rn-date-cal-card" role="dialog" aria-label="Select date"><div class="rn-date-cal-head"><button type="button" class="rn-date-cal-nav" id="rnCalPrev" aria-label="Previous month">‹</button><div class="rn-date-cal-selects"><select id="rnCalMonth" aria-label="Month"></select><select id="rnCalYear" aria-label="Year"></select></div><button type="button" class="rn-date-cal-nav" id="rnCalNext" aria-label="Next month">›</button></div><div class="rn-date-cal-grid" id="rnCalGrid"></div><div class="rn-date-cal-foot"><button type="button" class="rn-date-cal-btn" id="rnCalClear">Clear</button><button type="button" class="rn-date-cal-btn is-primary" id="rnCalToday">Today</button><button type="button" class="rn-date-cal-btn" id="rnCalClose">Close</button></div></div>';
        document.body.append(popover);

        const monthSel = popover.querySelector('#rnCalMonth');
        const yearSel = popover.querySelector('#rnCalYear');
        const gridEl = popover.querySelector('#rnCalGrid');
        const todayBtn = popover.querySelector('#rnCalToday');
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        months.forEach((m, idx) => monthSel.add(new Option(m, String(idx))));
        const curY = new Date().getFullYear();
        for (let y = curY + 5; y >= 1950; y--) yearSel.add(new Option(String(y), String(y)));

        let activeInput = null, viewY = curY, viewM = new Date().getMonth();
        const pad2 = n => String(n).padStart(2, '0');
        const positionPopover = (inp) => {
            const rect = inp.getBoundingClientRect();
            const popW = Math.min(310, window.innerWidth - 16);
            const popH = popover.offsetHeight || 320;
            const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
            const fitsBelow = rect.bottom + 6 + popH <= window.innerHeight - 8;
            const top = fitsBelow ? (rect.bottom + 6) : Math.max(8, rect.top - popH - 6);
            popover.style.left = `${Math.round(left)}px`;
            popover.style.top = `${Math.round(top)}px`;
        };
        const render = () => {
            monthSel.value = String(viewM);
            yearSel.value = String(viewY);
            const firstDow = new Date(viewY, viewM, 1).getDay();
            const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
            const selVal = activeInput?.value || '';
            let html = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<div class="rn-date-cal-dow">${d}</div>`).join('');
            html += '<div></div>'.repeat(firstDow);
            for (let d = 1; d <= daysInMonth; d++) {
                const iso = `${viewY}-${pad2(viewM + 1)}-${pad2(d)}`;
                html += `<button type="button" class="rn-date-cal-day${iso === selVal ? ' is-selected' : ''}" data-cal-date="${iso}">${d}</button>`;
            }
            gridEl.innerHTML = html;
        };
        const footEl = popover.querySelector('.rn-date-cal-foot');
        const closeBtnEl = popover.querySelector('#rnCalClose');
        const openFor = (inp) => {
            activeInput = inp;
            const isDob = (inp.name || '').toLowerCase() === 'dob' || (inp.id || '').toLowerCase() === 'dob';
            if (todayBtn) {
                todayBtn.hidden = isDob;
                if (isDob) todayBtn.remove();
                else if (!todayBtn.isConnected && footEl) footEl.insertBefore(todayBtn, closeBtnEl);
            }
            const ref = /^\d{4}-\d{2}-\d{2}$/.test(inp.value) ? inp.value : getTodayISTDate();
            const [y, m] = ref.split('-').map(Number);
            viewY = y; viewM = m - 1;
            render();
            popover.hidden = false;
            positionPopover(inp);
        };
        const closeCal = () => { popover.hidden = true; activeInput = null; };
        const commitDate = (iso) => {
            if (!activeInput) return;
            activeInput.value = iso;
            activeInput.dispatchEvent(new Event('input', { bubbles: true }));
            activeInput.dispatchEvent(new Event('change', { bubbles: true }));
            closeCal();
        };

        popover.querySelector('#rnCalPrev').onclick = () => { viewM--; if (viewM < 0) { viewM = 11; viewY--; } render(); };
        popover.querySelector('#rnCalNext').onclick = () => { viewM++; if (viewM > 11) { viewM = 0; viewY++; } render(); };
        monthSel.onchange = () => { viewM = Number(monthSel.value); render(); };
        yearSel.onchange = () => { viewY = Number(yearSel.value); render(); };
        todayBtn.onclick = () => commitDate(getTodayISTDate());
        popover.querySelector('#rnCalClear').onclick = () => commitDate('');
        popover.querySelector('#rnCalClose').onclick = closeCal;
        gridEl.onclick = (e) => {
            const btn = e.target.closest('[data-cal-date]');
            if (btn) commitDate(btn.dataset.calDate);
        };
        document.addEventListener('click', (e) => {
            if (popover.hidden) return;
            if (!popover.contains(e.target) && !dateInputs.includes(e.target)) closeCal();
        });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !popover.hidden) closeCal(); });
        window.addEventListener('resize', () => { if (!popover.hidden && activeInput) positionPopover(activeInput); });
        window.addEventListener('scroll', () => { if (!popover.hidden && activeInput) positionPopover(activeInput); }, true);

        dateInputs.forEach(inp => {
            inp.addEventListener('click', (e) => { e.preventDefault(); openFor(inp); });
            inp.addEventListener('keydown', (e) => {
                if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); openFor(inp); }
            });
        });
    })();

    // State-dependent searchable District dropdown (LGD dataset, Light & Dark theme)
    (function initStateDistrictAutocomplete() {
        const stateInput = registerForm.querySelector('input[name="state"]');
        const distInput = registerForm.querySelector('input[name="district"]');
        if (!stateInput || !distInput) return;

        const allStates = Object.keys(INDIA_STATE_DISTRICTS);
        const resolveStateKey = (val) => {
            const norm = String(val || '').trim().toLowerCase();
            return allStates.find(s => s.toLowerCase() === norm) || '';
        };
        const getDistrictsForCurrentState = () => {
            const key = resolveStateKey(stateInput.value);
            return key ? INDIA_STATE_DISTRICTS[key] : [];
        };

        function attachDropdown(input, getOptions, onSelect) {
            const wrap = document.createElement('div');
            wrap.className = 'rn-ac-wrap';
            input.parentNode.insertBefore(wrap, input);
            wrap.appendChild(input);
            const menu = document.createElement('div');
            menu.className = 'rn-ac-menu';
            menu.setAttribute('role', 'listbox');
            menu.hidden = true;
            wrap.appendChild(menu);

            let curOpts = [];
            let activeIdx = -1;
            let suppressReopen = false;
            const commitValue = (val) => {
                suppressReopen = true;
                input.value = val;
                menu.hidden = true;
                activeIdx = -1;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
                onSelect?.(val);
                setTimeout(() => { suppressReopen = false; }, 120);
            };
            const renderMenu = () => {
                if (suppressReopen || input.disabled) { menu.hidden = true; return; }
                const q = String(input.value || '').trim().toLowerCase();
                curOpts = getOptions().filter(o => !q || o.toLowerCase().includes(q)).slice(0, 60);
                if (!curOpts.length) { menu.hidden = true; menu.innerHTML = ''; activeIdx = -1; return; }
                if (activeIdx >= curOpts.length) activeIdx = 0;
                menu.innerHTML = curOpts.map((o, idx) => `<button type="button" class="rn-ac-item${idx === activeIdx || (!~activeIdx && o.toLowerCase() === q) ? ' is-active' : ''}" data-ac-idx="${idx}">${o}</button>`).join('');
                menu.hidden = false;
            };
            input.addEventListener('focus', () => { if (suppressReopen) return; activeIdx = -1; renderMenu(); });
            input.addEventListener('input', () => { if (suppressReopen) return; activeIdx = -1; renderMenu(); });
            const handleMenuPick = (e) => {
                const btn = e.target.closest('[data-ac-idx]');
                if (!btn) return;
                e.preventDefault();
                const val = curOpts[Number(btn.dataset.acIdx)];
                if (val !== undefined) commitValue(val);
            };
            menu.addEventListener('mousedown', handleMenuPick);
            menu.addEventListener('touchend', handleMenuPick);
            menu.addEventListener('click', handleMenuPick);
            document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) { menu.hidden = true; activeIdx = -1; } });
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') { menu.hidden = true; activeIdx = -1; return; }
                if (e.key === 'ArrowDown' && !menu.hidden && curOpts.length) {
                    e.preventDefault();
                    activeIdx = (activeIdx + 1) % curOpts.length;
                    renderMenu();
                } else if (e.key === 'ArrowUp' && !menu.hidden && curOpts.length) {
                    e.preventDefault();
                    activeIdx = activeIdx <= 0 ? curOpts.length - 1 : activeIdx - 1;
                    renderMenu();
                } else if (e.key === 'Enter' && !menu.hidden && curOpts.length) {
                    e.preventDefault();
                    const pick = curOpts[activeIdx >= 0 ? activeIdx : 0];
                    if (pick !== undefined) commitValue(pick);
                }
            });
            return { renderMenu };
        }

        let lastStateKey = resolveStateKey(stateInput.value);
        distInput.disabled = !lastStateKey;
        distInput.placeholder = lastStateKey ? 'Select or type district' : 'Select State first';
        const reconcileDistrict = () => {
            const nextKey = resolveStateKey(stateInput.value);
            distInput.disabled = !nextKey;
            distInput.placeholder = nextKey ? 'Select or type district' : 'Select State first';
            if (!nextKey) {
                lastStateKey = '';
                distInput.value = '';
                return;
            }
            if (nextKey !== lastStateKey) {
                lastStateKey = nextKey;
                const validList = INDIA_STATE_DISTRICTS[nextKey] || [];
                const curDist = String(distInput.value || '').trim().toLowerCase();
                if (curDist && !validList.some(d => d.toLowerCase() === curDist)) {
                    distInput.value = '';
                }
            }
        };
        attachDropdown(stateInput, () => allStates, reconcileDistrict);
        attachDropdown(distInput, getDistrictsForCurrentState);
        stateInput.addEventListener('input', reconcileDistrict);
        stateInput.addEventListener('change', reconcileDistrict);
    })();

    const programSelect = document.getElementById('program');
    const courseSelect = document.getElementById('registerCourse');
    const courseIdInput = document.getElementById('registerCourseId');
    const durationInput = document.getElementById('courseDuration');
    const courseNoticeEl = document.getElementById('courseSelectionNotice');

    const urlParams = new URLSearchParams(window.location.search);
    const requestedCourseName = urlParams.get('course') || '';
    const requestedCourseId = urlParams.get('course_id') || urlParams.get('courseId') || urlParams.get('id') || '';

    const regVerificationGate = document.getElementById('regVerificationGate');
    const regGateIcon = document.getElementById('regGateIcon');
    const regGateTitle = document.getElementById('regGateTitle');
    const regGateMessage = document.getElementById('regGateMessage');
    const regGateActions = document.getElementById('regGateActions');
    const retryRegVerificationBtn = document.getElementById('retryRegVerificationBtn');

    let currentVerificationToken = extractAndScrubVerificationToken();

    function updateVerificationGateUI({ mode, title = '', message = '', canRetry = false }) {
        if (!regVerificationGate) {
            if (mode === 'allowed') {
                registerForm.hidden = false;
            }
            return;
        }

        if (mode === 'allowed') {
            regVerificationGate.hidden = true;
            regVerificationGate.classList.remove('is-blocked', 'is-checking');
            registerForm.hidden = false;
            return;
        }

        registerForm.hidden = true;
        regVerificationGate.hidden = false;

        if (mode === 'checking') {
            regVerificationGate.classList.remove('is-blocked');
            regVerificationGate.classList.add('is-checking');
            if (regGateIcon) regGateIcon.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            if (regGateTitle) regGateTitle.textContent = title || 'Checking Registration Access';
            if (regGateMessage) {
                regGateMessage.textContent = message || 'Please wait while we verify your registration authorization...';
            }
            if (regGateActions) regGateActions.hidden = true;
            return;
        }

        regVerificationGate.classList.remove('is-checking');
        regVerificationGate.classList.add('is-blocked');
        if (regGateIcon) regGateIcon.innerHTML = '<i class="fas fa-shield-alt"></i>';
        if (regGateTitle) regGateTitle.textContent = title || 'Registration Verification Required';
        if (regGateMessage) {
            regGateMessage.textContent = message || 'Course registration requires a valid Registration Verification Code. Please select your course on the Courses page to verify.';
        }
        if (regGateActions) regGateActions.hidden = false;
        if (retryRegVerificationBtn) retryRegVerificationBtn.hidden = !canRetry;
    }

    async function verifyPageRegistrationAccess() {
        updateVerificationGateUI({ mode: 'checking' });

        const checkResult = await registrationVerificationService.checkRegistrationToken({
            token: currentVerificationToken,
            courseId: requestedCourseId || currentSelectedCourseId || '',
            courseName: requestedCourseName || currentSelectedCourseName || '',
        });

        if (checkResult?.valid) {
            updateVerificationGateUI({ mode: 'allowed' });
            return true;
        }

        if (!checkResult?.networkError) {
            currentVerificationToken = '';
        }

        updateVerificationGateUI({
            mode: 'blocked',
            title: checkResult?.networkError ? 'Verification Unavailable' : 'Registration Verification Required',
            message: checkResult?.reason || 'Please click Register on the Courses page and enter the Registration Verification Code.',
            canRetry: Boolean(checkResult?.networkError),
        });
        return false;
    }

    if (retryRegVerificationBtn) {
        retryRegVerificationBtn.addEventListener('click', () => {
            void verifyPageRegistrationAccess();
        });
    }

    let activeCoursesCache = [];
    let currentSelectedCourseId = '';
    let currentSelectedCourseName = '';
    let currentSelectedCategory = '';
    let initialCourseLoadDone = false;
    let courseSyncSubscription = null;

    function showCourseNotice(message, isError = false, allowRetry = false) {
        if (!courseNoticeEl) return;
        courseNoticeEl.className = `course-selection-notice${isError ? ' is-error' : ''}`;
        courseNoticeEl.style.display = 'flex';
        courseNoticeEl.innerHTML = '';

        const msgSpan = document.createElement('span');
        msgSpan.textContent = message;
        courseNoticeEl.appendChild(msgSpan);

        if (allowRetry) {
            const retryBtn = document.createElement('button');
            retryBtn.type = 'button';
            retryBtn.className = 'course-selection-retry-btn';
            retryBtn.textContent = 'Retry';
            retryBtn.addEventListener('click', () => loadRegistrationCourses({ isInitial: !initialCourseLoadDone }));
            courseNoticeEl.appendChild(retryBtn);
        }
    }

    function clearCourseNotice() {
        if (!courseNoticeEl) return;
        courseNoticeEl.style.display = 'none';
        courseNoticeEl.innerHTML = '';
    }

    function renderCategoryDropdown(categories, selectedCategory) {
        if (!programSelect) return;
        programSelect.innerHTML = '';

        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = categories.length > 0 ? '-- COURSE CATEGORY --' : '-- NO CATEGORIES AVAILABLE --';
        programSelect.appendChild(defaultOpt);

        categories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            programSelect.appendChild(opt);
        });

        programSelect.value = selectedCategory || '';
    }

    function renderCourseDropdown(courses, selectedCourse) {
        if (!courseSelect) return;
        courseSelect.innerHTML = '';

        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = courses.length > 0 ? '-- SELECT COURSE --' : '-- NO ACTIVE COURSES --';
        courseSelect.appendChild(defaultOpt);

        courses.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.course_name;
            opt.textContent = c.course_name;
            if (c.id !== null && c.id !== undefined) {
                opt.dataset.courseId = String(c.id);
            }
            opt.dataset.category = c.public_category || '';
            opt.dataset.duration = c.duration || '';
            courseSelect.appendChild(opt);
        });

        if (selectedCourse) {
            courseSelect.value = selectedCourse.course_name;
            if (courseIdInput) courseIdInput.value = selectedCourse.id ? String(selectedCourse.id) : '';
            if (durationInput) durationInput.value = selectedCourse.duration || '';
            currentSelectedCourseId = selectedCourse.id ? String(selectedCourse.id) : '';
            currentSelectedCourseName = selectedCourse.course_name;
        } else {
            courseSelect.value = '';
            if (courseIdInput) courseIdInput.value = '';
            if (durationInput) durationInput.value = '';
            currentSelectedCourseId = '';
            currentSelectedCourseName = '';
        }
    }

    function applyReconciledState(state) {
        currentSelectedCategory = state.selectedCategory;
        renderCategoryDropdown(state.categories, state.selectedCategory);
        renderCourseDropdown(state.filteredCourses, state.selectedCourse);

        if (state.categories.length === 0) {
            showCourseNotice('No active courses are currently available for registration.', false, true);
        } else if (state.requestedUnavailable) {
            showCourseNotice('The requested course is currently unavailable or inactive. Please choose an active course below.', false, false);
        } else if (state.courseWasRemoved) {
            showCourseNotice('Your previously selected course is no longer available. Please select another active course.', false, false);
        } else if (state.selectedCourse) {
            clearCourseNotice();
        }
    }

    async function loadRegistrationCourses({ isInitial = false } = {}) {
        try {
            const fetched = await courseService.fetchActivePublicCourses();
            activeCoursesCache = fetched;

            const state = reconcileRegistrationCourseState({
                activeCourses: activeCoursesCache,
                selectedCategory: currentSelectedCategory,
                selectedCourseId: currentSelectedCourseId,
                selectedCourseName: currentSelectedCourseName,
                requestedCourseId,
                requestedCourseName,
                isInitialLoad: isInitial
            });

            initialCourseLoadDone = true;
            applyReconciledState(state);
        } catch (err) {
            console.error('[RN-TECH Registration] Failed to load active courses:', err);
            if (!initialCourseLoadDone) {
                if (programSelect) {
                    programSelect.innerHTML = '<option value="">-- COURSE CATEGORY --</option>';
                }
                if (courseSelect) {
                    courseSelect.innerHTML = '<option value="">Unable to load courses</option>';
                }
                showCourseNotice('Unable to load available courses right now. Please try again.', true, true);
            }
        }
    }

    if (programSelect) {
        programSelect.addEventListener('change', () => {
            currentSelectedCategory = programSelect.value || '';
            const currentMatch = currentSelectedCourseId || currentSelectedCourseName
                ? courseService.resolveRequestedCourse(
                    { courseId: currentSelectedCourseId, courseName: currentSelectedCourseName },
                    activeCoursesCache
                ).course
                : null;

            // Clear selected course if it belongs to a different category
            const keepCourse = currentMatch && (!currentSelectedCategory ||
                courseService.getCategoryDedupeKey(currentMatch.public_category) === courseService.getCategoryDedupeKey(currentSelectedCategory));

            const state = reconcileRegistrationCourseState({
                activeCourses: activeCoursesCache,
                selectedCategory: currentSelectedCategory,
                selectedCourseId: keepCourse ? currentSelectedCourseId : '',
                selectedCourseName: keepCourse ? currentSelectedCourseName : '',
                isInitialLoad: false
            });

            renderCourseDropdown(state.filteredCourses, state.selectedCourse);
            clearCourseNotice();
        });
    }

    if (courseSelect) {
        courseSelect.addEventListener('change', () => {
            const selectedOption = courseSelect.selectedOptions?.[0] || null;
            const chosenId = selectedOption?.dataset?.courseId || '';
            const chosenName = courseSelect.value || '';

            if (!chosenName) {
                currentSelectedCourseId = '';
                currentSelectedCourseName = '';
                if (courseIdInput) courseIdInput.value = '';
                if (durationInput) durationInput.value = '';
                return;
            }

            const matched = courseService.resolveRequestedCourse(
                { courseId: chosenId, courseName: chosenName },
                activeCoursesCache
            ).course;

            if (matched) {
                currentSelectedCourseId = matched.id ? String(matched.id) : '';
                currentSelectedCourseName = matched.course_name;
                currentSelectedCategory = matched.public_category;
                if (programSelect) programSelect.value = matched.public_category;
                if (courseIdInput) courseIdInput.value = currentSelectedCourseId;
                if (durationInput) durationInput.value = matched.duration || '';
                clearCourseNotice();
            }
        });
    }

    void verifyPageRegistrationAccess();
    loadRegistrationCourses({ isInitial: true });

    courseSyncSubscription = courseService.subscribeToCourseUpdates(() => {
        loadRegistrationCourses({ isInitial: false });
    }, {
        channelName: 'registration-courses-sync'
    });

    window.addEventListener('pagehide', () => {
        if (courseSyncSubscription) {
            courseSyncSubscription.unsubscribe();
            courseSyncSubscription = null;
        }
    }, { once: true });
    
    // Photo Upload Logic
    const photoInput = document.getElementById('studentPhotoInput');
    const photoArea = document.getElementById('photoUploadArea');
    const photoPlaceholder = document.getElementById('photoPlaceholder');
    const photoPreview = document.getElementById('photoPreview');
    const previewImg = document.getElementById('previewImage');
    const replaceBtn = document.getElementById('replacePhotoBtn');
    const removeBtn = document.getElementById('removePhotoBtn');
    const errorMsg = document.getElementById('photoErrorMsg');

    if (photoInput && photoArea) {
        // Click to upload
        photoPlaceholder.addEventListener('click', () => photoInput.click());
        replaceBtn.addEventListener('click', () => photoInput.click());
        
        // Remove photo
        removeBtn.addEventListener('click', () => {
            selectedPhotoFile = null;
            photoInput.value = '';
            photoPreview.style.display = 'none';
            photoPlaceholder.style.display = 'flex';
            errorMsg.style.display = 'none';
        });

        // Drag and drop
        photoArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            photoArea.parentElement.classList.add('drag-over');
        });

        photoArea.addEventListener('dragleave', (e) => {
            e.preventDefault();
            photoArea.parentElement.classList.remove('drag-over');
        });

        photoArea.addEventListener('drop', (e) => {
            e.preventDefault();
            photoArea.parentElement.classList.remove('drag-over');
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                handlePhotoSelection(e.dataTransfer.files[0]);
            }
        });

        // File input change
        photoInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files.length > 0) {
                handlePhotoSelection(e.target.files[0]);
            }
            // Clear input so same file can be selected again
            e.target.value = '';
        });
    }

    async function handlePhotoSelection(file) {
        errorMsg.style.display = 'none';
        
        try {
            // This will validate, open crop editor, compress, and return the processed Blob
            const processedBlob = await imageService.openCropEditor(file);
            
            // Set the selected file for upload later
            selectedPhotoFile = new File([processedBlob], 'photo.jpg', { type: 'image/jpeg' });
            
            // Show preview
            previewImg.src = imageService.generatePreviewUrl(processedBlob);
            photoPlaceholder.style.display = 'none';
            photoPreview.style.display = 'flex';
        } catch (error) {
            console.error('Photo processing failed:', error);
            if (error.message !== 'Crop Cancelled') {
                showPhotoError(error.message || 'Failed to process image. Please try again.');
            }
        }
    }

    function showPhotoError(msg) {
        errorMsg.textContent = msg;
        errorMsg.style.display = 'block';
        selectedPhotoFile = null;
        photoInput.value = '';
        photoPreview.style.display = 'none';
        photoPlaceholder.style.display = 'flex';
    }
    
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const submitBtn = registerForm.querySelector('button[type="submit"]');
            const originalBtnText = submitBtn.textContent;
            
            // Loading state
            submitBtn.textContent = 'Submitting...';
            submitBtn.disabled = true;

            try {
                if (!selectedPhotoFile) {
                    showErrorPopup('Please upload a passport-size photo to complete registration.');
                    submitBtn.textContent = originalBtnText;
                    submitBtn.disabled = false;
                    return;
                }

                const formData = new FormData(registerForm);
                const data = Object.fromEntries(formData.entries());

                if (!data.courses) {
                    showErrorPopup('Please select an active course to complete registration.');
                    submitBtn.textContent = originalBtnText;
                    submitBtn.disabled = false;
                    return;
                }

                // Live availability check directly against Supabase before uploading photo or inserting student
                submitBtn.textContent = 'Verifying Course...';
                const availability = await courseService.validateCourseAvailability({
                    courseId: data.course_id || currentSelectedCourseId || null,
                    courseName: data.courses
                });

                if (!availability.available || !availability.course) {
                    await loadRegistrationCourses({ isInitial: false });
                    showCourseNotice(availability.reason, true, false);
                    showErrorPopup(availability.reason || 'Selected course is no longer available. Please choose another active course.');
                    submitBtn.textContent = originalBtnText;
                    submitBtn.disabled = false;
                    return;
                }

                const verifiedCourse = availability.course;

                // Re-verify independent registration token immediately before photo upload / student creation
                submitBtn.textContent = 'Checking Authorization...';
                const authCheck = await registrationVerificationService.checkRegistrationToken({
                    token: currentVerificationToken,
                    courseId: verifiedCourse.id || data.course_id || null,
                    courseName: verifiedCourse.course_name || data.courses,
                });

                if (!authCheck?.valid) {
                    if (!authCheck?.networkError) {
                        currentVerificationToken = '';
                    }
                    updateVerificationGateUI({
                        mode: 'blocked',
                        title: authCheck?.networkError ? 'Verification Unavailable' : 'Registration Verification Required',
                        message: authCheck?.reason || 'Registration verification is required or has expired. Please verify from the Courses page.',
                        canRetry: Boolean(authCheck?.networkError),
                    });
                    showErrorPopup(
                        authCheck?.reason || 'Registration verification is required or has expired. Please return to the Courses page and verify again.'
                    );
                    submitBtn.textContent = originalBtnText;
                    submitBtn.disabled = false;
                    return;
                }

                submitBtn.textContent = 'Uploading Photo...';
                
                // Generate IDs first to use in photo upload path
                const admissionYear = data.asession || '';
                const registrationNo = await studentService.generateRegistrationNo(admissionYear);
                const studentId = await studentService.generateStudentId();
                
                // Upload Photo
                const yearStr = admissionYear ? admissionYear.split('-')[0] : new Date().getFullYear().toString();
                submitBtn.textContent = 'Uploading Photo...';
                const profilePhotoUrl = await imageService.uploadProcessedImage(selectedPhotoFile, studentId, yearStr);
                
                submitBtn.textContent = 'Submitting...';
                
                // Map the form data to match our students table schema while preserving course snapshot + ID
                const studentData = {
                    registration_no: registrationNo,
                    student_id: studentId,
                    admission_year: admissionYear,
                    student_name: data.name || '',
                    father_name: data.father || '',
                    gender: data.gender || '',
                    dob: data.dob || null,
                    mobile: data.contact || '',
                    guardian_contact: data.guardian_contact || '',
                    state: data.state || '',
                    district: data.district || '',
                    address: data.address || '',
                    course_category: verifiedCourse.public_category || (data.program ? document.querySelector('#program option:checked')?.text : ''),
                    course: verifiedCourse.course_name,
                    course_id: verifiedCourse.id || null,
                    course_duration: verifiedCourse.duration || data.duration || '',
                    net_fee: data.fee ? parseFloat(data.fee) : null,
                    date_of_admission: data.doj || null,
                    profile_photo_url: profilePhotoUrl,
                    ...(currentVerificationToken ? { registration_verification_token: currentVerificationToken } : {}),
                };

                // Register student
                const newStudent = await studentService.registerStudent(studentData);
                currentVerificationToken = '';
                
                // Show success popup
                showSuccessPopup(newStudent, studentData);
                
                // Clear personal inputs while keeping active course dropdown options ready
                registerForm.reset();
                currentSelectedCourseId = '';
                currentSelectedCourseName = '';
                currentSelectedCategory = '';
                if (courseIdInput) courseIdInput.value = '';
                if (durationInput) durationInput.value = '';
                const dojEl = document.getElementById('doj') || registerForm.querySelector('input[name="doj"]');
                if (dojEl) dojEl.value = getTodayISTDate();
                const sessionEl = document.getElementById('asession');
                if (sessionEl) {
                    const targetSession = getAcademicSessionValue();
                    if (Array.from(sessionEl.options).some(o => o.value === targetSession)) {
                        sessionEl.value = targetSession;
                    }
                }
                await loadRegistrationCourses({ isInitial: false });
                const removeBtn = document.getElementById('removePhotoBtn');
                if (removeBtn) removeBtn.click();
                void verifyPageRegistrationAccess();
                
            } catch (error) {
                console.error('Error submitting registration:', error);
                const msg = String(error?.message || '').toLowerCase();
                if (error?.code === '42501' || msg.includes('verification')) {
                    currentVerificationToken = '';
                    updateVerificationGateUI({
                        mode: 'blocked',
                        title: 'Registration Verification Required',
                        message: error.message || 'Your verification token is invalid or expired. Please verify again on the Courses page.',
                        canRetry: false,
                    });
                }
                if (msg.includes('inactive') || msg.includes('unavailable') || msg.includes('not available')) {
                    await loadRegistrationCourses({ isInitial: false });
                    showCourseNotice(error.message, true, false);
                }
                showErrorPopup(error.message || 'An error occurred during registration. Please try again.');
            } finally {
                // Restore button state
                submitBtn.textContent = originalBtnText;
                submitBtn.disabled = false;
            }
        });
    }
});
}

function showErrorPopup(message) {
    let popup = document.getElementById('registrationErrorPopup');
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'registrationErrorPopup';
        popup.className = 'modal-overlay';
        popup.innerHTML = `
            <div class="modal-content text-center" style="max-width: 400px; background: var(--color-bg-card); border: 1px solid #ff4d4d; border-radius: 12px; padding: 2.5rem; text-align: center; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);">
                <i class="fas fa-exclamation-triangle" style="font-size: 4rem; color: #ff4d4d; margin-bottom: 1.5rem;"></i>
                <h2 style="margin-bottom: 1rem; color: #fff;">Submission Failed</h2>
                <div style="background: rgba(255,0,0,0.05); padding: 1.5rem; border-radius: 8px; margin-bottom: 2rem;">
                    <p id="errorPopupMessage" style="color: var(--color-text-dim); font-size: 1rem; margin-bottom: 0;">${message}</p>
                </div>
                <button class="btn btn-outline w-100" id="closeErrorPopup" style="border-color: #ff4d4d; color: #ff4d4d;">Close</button>
            </div>
        `;
        document.body.appendChild(popup);
        
        document.getElementById('closeErrorPopup').addEventListener('click', () => {
            popup.style.opacity = '0';
            popup.style.visibility = 'hidden';
        });
    } else {
        document.getElementById('errorPopupMessage').textContent = message;
    }
    
    popup.style.position = 'fixed';
    popup.style.top = '0';
    popup.style.left = '0';
    popup.style.width = '100%';
    popup.style.height = '100%';
    popup.style.backgroundColor = 'rgba(0, 0, 0, 0.8)';
    popup.style.display = 'flex';
    popup.style.justifyContent = 'center';
    popup.style.alignItems = 'center';
    popup.style.zIndex = '9999';
    popup.style.opacity = '0';
    popup.style.visibility = 'hidden';
    popup.style.transition = 'all 0.3s ease';

    setTimeout(() => {
        popup.style.opacity = '1';
        popup.style.visibility = 'visible';
    }, 10);
}

function showSuccessPopup(newStudent, studentData) {
    const registrationNo = newStudent.registration_no;
    const studentId = newStudent.student_id;
    
    let generatedPdfDoc = null;
    let pdfPromise = pdfService.generateBlob(registrationNo, studentId, studentData).then(result => {
        if (result) {
            generatedPdfDoc = result.doc;
        }
        return generatedPdfDoc;
    });

    let popup = document.getElementById('registrationSuccessPopup');
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'registrationSuccessPopup';
        popup.className = 'rn-success-overlay';
        document.body.appendChild(popup);
    }

    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

    popup.innerHTML = `
        <div class="rn-success-card" role="dialog" aria-modal="true" aria-labelledby="rnSuccessTitle">
            <div class="rn-success-icon" aria-hidden="true">
                <i class="fas fa-check-circle"></i>
            </div>
            <h2 id="rnSuccessTitle" class="rn-success-title">Registration Successful</h2>
            <div class="rn-success-summary">
                <div class="rn-success-row">
                    <span>Registration No:</span>
                    <strong>${esc(registrationNo)}</strong>
                </div>
                <div class="rn-success-row">
                    <span>Student ID:</span>
                    <strong>${esc(studentId)}</strong>
                </div>
                <div class="rn-success-row">
                    <span>Course:</span>
                    <strong>${esc(studentData.course)}</strong>
                </div>
                <div class="rn-success-row">
                    <span>Admission Date:</span>
                    <strong>${esc(studentData.date_of_admission || '—')}</strong>
                </div>
            </div>
            <div class="rn-success-actions">
                <button type="button" class="rn-success-btn rn-success-btn-primary" id="btnDownloadPdf">
                    <i class="fas fa-download" aria-hidden="true"></i>
                    <span>Download Registration Form</span>
                </button>
                <button type="button" class="rn-success-btn rn-success-btn-secondary" id="btnHome">
                    <i class="fas fa-home" aria-hidden="true"></i>
                    <span>Back to Home</span>
                </button>
            </div>
        </div>
    `;

    const btnDownloadPdf = document.getElementById('btnDownloadPdf');
    if (btnDownloadPdf) {
        btnDownloadPdf.addEventListener('click', async () => {
            if (generatedPdfDoc) {
                generatedPdfDoc.save(`RNTECH_Registration_${registrationNo}.pdf`);
                return;
            }
            btnDownloadPdf.disabled = true;
            const span = btnDownloadPdf.querySelector('span');
            if (span) span.textContent = 'Generating PDF...';
            try {
                const doc = await pdfPromise;
                if (doc) {
                    doc.save(`RNTECH_Registration_${registrationNo}.pdf`);
                }
            } finally {
                btnDownloadPdf.disabled = false;
                if (span) span.textContent = 'Download Registration Form';
            }
        });
    }

    const btnHome = document.getElementById('btnHome');
    if (btnHome) {
        btnHome.addEventListener('click', () => {
            window.location.href = 'index.html';
        });
    }

    popup.classList.add('is-open');
}

// Removed PDF logic to pdfService.js
