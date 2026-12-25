import { courseService } from './courseService.js';
import { publicCache } from './publicCache.js';
import { getSubjectIconClass } from './courseCatalogData.js';
import {
    registrationVerificationService,
    buildVerifiedRegisterUrl,
} from './registrationVerificationService.js';

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildCourseQueryString(course) {
    const params = new URLSearchParams();
    params.set('course', course.course_name);
    if (course.id !== null && course.id !== undefined && String(course.id).trim() !== '') {
        params.set('course_id', String(course.id));
    }
    return params.toString();
}

export function renderCurriculumRowsMarkup(subjects = []) {
    if (!Array.isArray(subjects) || subjects.length === 0) {
        return `
            <div class="curriculum-empty">
                <i class="fas fa-book-open" style="font-size: 1.5rem; opacity: 0.5;" aria-hidden="true"></i>
                <span>No curriculum subjects added for this course yet.</span>
            </div>
        `;
    }

    return subjects.map((subj, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const iconClass = getSubjectIconClass(subj);
        return `
            <div class="curriculum-row">
                <span class="curriculum-num">${num}</span>
                <span class="curriculum-icon" aria-hidden="true"><i class="${escapeHtml(iconClass)}"></i></span>
                <span class="curriculum-name">${escapeHtml(subj)}</span>
            </div>
        `;
    }).join('');
}

export function renderCourseCardMarkup(course) {
    const queryStr = buildCourseQueryString(course);
    const subjects = Array.isArray(course.subjects) ? course.subjects : [];
    const subjectCount = subjects.length;
    const descText = course.description ? String(course.description).trim() : '';
    const cardKey = course.id !== null && course.id !== undefined && String(course.id).trim() !== ''
        ? String(course.id)
        : course.course_name;

    return `
        <article class="course-flip-card" data-course-id="${escapeHtml(cardKey)}">
            <div class="course-flip-inner">
                <!-- Front Face: Public Course Overview -->
                <div class="course-card-face course-card-front" aria-hidden="false">
                    <div class="public-card-top">
                        <div style="min-width: 0;">
                            <span class="public-card-duration">${escapeHtml(course.duration || 'N/A')}</span>
                            <h3 class="public-card-title">${escapeHtml(course.course_name)}</h3>
                            ${course.public_category ? `<span class="public-card-category-badge">${escapeHtml(course.public_category)}</span>` : ''}
                        </div>
                        <span class="public-card-status-badge">Active</span>
                    </div>

                    <div class="public-card-divider"></div>

                    <div class="public-card-meta">
                        ${course.course_code ? `
                            <div class="public-card-meta-row">
                                <i class="fas fa-hashtag" aria-hidden="true"></i>
                                <span>Code: ${escapeHtml(course.course_code)}</span>
                            </div>
                        ` : ''}
                        <div class="public-card-meta-row">
                            <i class="fas fa-rupee-sign" aria-hidden="true"></i>
                            <span>Fee: ${course.fee_display !== 'N/A' ? `₹ ${escapeHtml(course.fee_display)}` : 'N/A'}</span>
                        </div>
                        <div class="public-card-meta-row">
                            <i class="fas fa-user-tie" aria-hidden="true"></i>
                            <span>${escapeHtml(course.instructor || 'Reyaz Jalal')}</span>
                        </div>
                        ${descText ? `<p class="public-card-desc">${escapeHtml(descText)}</p>` : ''}
                    </div>

                    <div class="public-card-actions-wrap">
                        <button type="button" class="btn-view-subjects" data-flip-action="open" aria-expanded="false">
                            <i class="fas fa-book-open" aria-hidden="true"></i>
                            <span>View Subjects</span>
                            <span class="subject-count-pill">${subjectCount}</span>
                            <i class="fas fa-sync-alt flip-hint-icon" aria-hidden="true"></i>
                        </button>
                        <div class="public-card-divider"></div>
                        <div class="public-card-cta-row">
                            <a href="apply.html?${escapeHtml(queryStr)}" class="btn btn-apply">Apply</a>
                            <a href="register.html?${escapeHtml(queryStr)}" class="btn btn-register" data-register-course-id="${escapeHtml(course.id || '')}" data-register-course-name="${escapeHtml(course.course_name || course.name || '')}">Register</a>
                        </div>
                    </div>
                </div>

                <!-- Back Face: Course Curriculum -->
                <div class="course-card-face course-card-back" aria-hidden="true">
                    <div class="curriculum-header">
                        <div style="min-width: 0;">
                            <span class="curriculum-eyebrow">Course Curriculum</span>
                            <h3 class="curriculum-course-title">${escapeHtml(course.course_name)}</h3>
                        </div>
                        <span class="curriculum-count-badge">${subjectCount} ${subjectCount === 1 ? 'Subject' : 'Subjects'}</span>
                    </div>

                    <div class="curriculum-list">
                        ${renderCurriculumRowsMarkup(subjects)}
                    </div>

                    <div class="curriculum-footer">
                        <button type="button" class="btn-back-to-details" data-flip-action="close" tabindex="-1">
                            <i class="fas fa-arrow-left" aria-hidden="true"></i>
                            <span>Back to Course Details</span>
                        </button>
                    </div>
                </div>
            </div>
        </article>
    `;
}

export function renderCategoryAccordionMarkup(groups = [], openCategoryKeys = new Set()) {
    return groups.map(group => {
        const isOpen = openCategoryKeys.has(group.key);
        const cardsHtml = group.courses
            .map(course => renderCourseCardMarkup(course))
            .join('');

        return `
            <div class="accordion-item${isOpen ? ' active' : ''}" data-category-key="${escapeHtml(group.key)}">
                <button type="button" class="accordion-header" aria-expanded="${isOpen ? 'true' : 'false'}">
                    ${escapeHtml(group.category)} <span class="accordion-icon">+</span>
                </button>
                <div class="accordion-content courses-list public-courses-grid">
                    ${cardsHtml}
                </div>
            </div>
        `;
    }).join('');
}

export function formatSearchResultCountLabel(count) {
    if (count === 0) return 'No courses found';
    return `${count} ${count === 1 ? 'course' : 'courses'} found`;
}

export function initPublicCoursesPage(containerEl = null) {
    const container = containerEl || (typeof document !== 'undefined' ? document.getElementById('public-courses-accordion') : null);
    if (!container) return null;

    const searchInput = typeof document !== 'undefined' ? document.getElementById('courseSearchInput') : null;
    const searchClearBtn = typeof document !== 'undefined' ? document.getElementById('courseSearchClearBtn') : null;
    const searchCountEl = typeof document !== 'undefined' ? document.getElementById('courseSearchCount') : null;

    // Independent Registration Verification modal elements
    const regCodeModal = typeof document !== 'undefined' ? document.getElementById('regCodeVerifyModal') : null;
    const regCodeModalCard = regCodeModal ? regCodeModal.querySelector('.reg-code-modal') : null;
    const closeRegCodeModalBtn = typeof document !== 'undefined' ? document.getElementById('closeRegCodeModal') : null;
    const regCodeShieldIcon = typeof document !== 'undefined' ? document.getElementById('regCodeShieldIcon') : null;
    const regCodeCourseNameEl = typeof document !== 'undefined' ? document.getElementById('regCodeCourseName') : null;
    const regCodeForm = typeof document !== 'undefined' ? document.getElementById('regCodeForm') : null;
    const regCodeInputWrap = typeof document !== 'undefined' ? document.getElementById('regCodeInputWrap') : null;
    const regCodeInput = typeof document !== 'undefined' ? document.getElementById('regCodeInput') : null;
    const toggleRegCodeBtn = typeof document !== 'undefined' ? document.getElementById('toggleRegCodeBtn') : null;
    const regCodeFeedback = typeof document !== 'undefined' ? document.getElementById('regCodeFeedback') : null;
    const cancelRegCodeBtn = typeof document !== 'undefined' ? document.getElementById('cancelRegCodeBtn') : null;
    const confirmRegCodeBtn = typeof document !== 'undefined' ? document.getElementById('confirmRegCodeBtn') : null;
    const confirmRegCodeBtnText = confirmRegCodeBtn ? confirmRegCodeBtn.querySelector('.reg-code-btn-text') : null;

    let pendingRegistration = null;
    let isCheckingVerification = false;
    let isSubmittingCode = false;
    let regRedirectTimerId = null;
    let toastTimerId = null;
    let toastEl = null;

    const showVerificationErrorToast = (message) => {
        if (typeof document === 'undefined' || !document.body) return;
        if (!toastEl) {
            toastEl = document.createElement('div');
            toastEl.className = 'public-courses-toast';
            toastEl.setAttribute('role', 'alert');
            toastEl.setAttribute('aria-live', 'assertive');
            document.body.appendChild(toastEl);
        }
        toastEl.innerHTML = `<i class="fas fa-exclamation-triangle" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
        toastEl.classList.add('is-visible');
        if (toastTimerId) clearTimeout(toastTimerId);
        toastTimerId = setTimeout(() => {
            toastEl?.classList.remove('is-visible');
        }, 4800);
    };

    const setRegCodeFeedback = (type, message) => {
        if (regCodeInputWrap) {
            regCodeInputWrap.classList.toggle('is-error', type === 'error');
        }
        if (!regCodeFeedback) return;

        regCodeFeedback.classList.remove('is-loading', 'is-success', 'is-error');
        if (!message) {
            regCodeFeedback.hidden = true;
            regCodeFeedback.innerHTML = '';
            return;
        }

        let iconClass = 'fas fa-info-circle';
        if (type === 'error') {
            regCodeFeedback.classList.add('is-error');
            iconClass = 'fas fa-exclamation-circle';
        } else if (type === 'success') {
            regCodeFeedback.classList.add('is-success');
            iconClass = 'fas fa-check-circle';
        } else if (type === 'loading') {
            regCodeFeedback.classList.add('is-loading');
            iconClass = 'fas fa-spinner fa-spin';
        }

        regCodeFeedback.innerHTML = `<i class="${iconClass}" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
        regCodeFeedback.hidden = false;
    };

    const setRegCodeVisibility = (visible) => {
        if (regCodeInput) {
            regCodeInput.type = visible ? 'text' : 'password';
        }
        if (toggleRegCodeBtn) {
            toggleRegCodeBtn.setAttribute('aria-label', visible ? 'Hide verification code' : 'Show verification code');
            const icon = toggleRegCodeBtn.querySelector('i');
            if (icon) {
                icon.className = visible ? 'fas fa-eye-slash' : 'fas fa-eye';
            }
        }
    };

    const setRegSubmittingState = (submitting) => {
        isSubmittingCode = submitting;
        if (confirmRegCodeBtn) {
            confirmRegCodeBtn.disabled = submitting;
            confirmRegCodeBtn.classList.toggle('is-loading', submitting);
        }
        if (cancelRegCodeBtn) cancelRegCodeBtn.disabled = submitting;
        if (regCodeInput) regCodeInput.disabled = submitting;
        if (confirmRegCodeBtnText) {
            confirmRegCodeBtnText.textContent = submitting ? 'Verifying...' : 'Verify & Continue';
        }
    };

    const openRegCodeModal = (registrationMeta) => {
        if (!regCodeModal) return;
        if (regRedirectTimerId) {
            clearTimeout(regRedirectTimerId);
            regRedirectTimerId = null;
        }
        pendingRegistration = registrationMeta;
        if (regCodeCourseNameEl) {
            regCodeCourseNameEl.textContent = registrationMeta.courseName || 'Selected Course';
        }
        if (regCodeModalCard) regCodeModalCard.classList.remove('is-success');
        if (regCodeShieldIcon) regCodeShieldIcon.classList.remove('is-success');
        if (regCodeInput) regCodeInput.value = '';
        setRegCodeVisibility(false);
        setRegCodeFeedback('', '');
        setRegSubmittingState(false);

        regCodeModal.classList.add('is-open');
        regCodeModal.setAttribute('aria-hidden', 'false');
        regCodeInput?.focus({ preventScroll: true });
    };

    const closeRegCodeModal = ({ restoreFocus = true } = {}) => {
        if (!regCodeModal) return;
        if (regRedirectTimerId) {
            clearTimeout(regRedirectTimerId);
            regRedirectTimerId = null;
        }
        const triggerEl = pendingRegistration?.triggerEl || null;
        pendingRegistration = null;
        setRegSubmittingState(false);
        regCodeModal.classList.remove('is-open');
        regCodeModal.setAttribute('aria-hidden', 'true');
        if (regCodeModalCard) regCodeModalCard.classList.remove('is-success');
        if (regCodeShieldIcon) regCodeShieldIcon.classList.remove('is-success');
        if (regCodeInput) regCodeInput.value = '';
        setRegCodeVisibility(false);
        setRegCodeFeedback('', '');
        if (restoreFocus && triggerEl && typeof triggerEl.focus === 'function') {
            triggerEl.focus({ preventScroll: true });
        }
    };

    const handleRegisterLinkClick = async (registerLink) => {
        const courseId = registerLink.getAttribute('data-register-course-id') || '';
        const courseName = registerLink.getAttribute('data-register-course-name') || '';
        const fallbackHref = registerLink.getAttribute('href') || buildVerifiedRegisterUrl({ courseName, courseId });

        if (isCheckingVerification) return;
        isCheckingVerification = true;
        registerLink.setAttribute('aria-busy', 'true');

        let statusResult;
        try {
            statusResult = await registrationVerificationService.getVerificationStatus();
        } finally {
            isCheckingVerification = false;
            registerLink.removeAttribute('aria-busy');
        }

        if (!statusResult?.ok) {
            showVerificationErrorToast(
                statusResult?.error || 'Unable to verify registration requirements right now. Please try again.'
            );
            return;
        }

        if (statusResult.enabled === false) {
            if (typeof window !== 'undefined' && window.location) {
                window.location.href = fallbackHref;
            }
            return;
        }

        if (!regCodeModal) {
            showVerificationErrorToast('Registration verification dialog is unavailable on this page.');
            return;
        }

        openRegCodeModal({
            courseId,
            courseName,
            href: fallbackHref,
            triggerEl: registerLink,
        });
    };

    let openCategoryKeys = new Set();
    let savedOpenCategoryKeysBeforeSearch = null;
    let activeSearchQuery = '';
    let allActiveCourses = [];
    let hasLoadedCatalog = false;
    let loadFailed = false;
    let activeFlippedCourseId = null;
    let isLoading = false;
    let lastCatalogHash = '';
    let subscription = null;

    function renderLoading() {
        container.innerHTML = `
            <div class="accordion-status-card" role="status" aria-live="polite">
                <div class="accordion-spinner" aria-hidden="true"></div>
                <p>Loading available courses...</p>
            </div>
        `;
    }

    function renderEmpty() {
        container.innerHTML = `
            <div class="accordion-status-card" role="status" aria-live="polite">
                <p class="accordion-status-title">No courses available</p>
                <p class="accordion-status-sub">New courses are being updated. Please check back shortly.</p>
            </div>
        `;
    }

    function renderError() {
        container.innerHTML = `
            <div class="accordion-status-card accordion-status-error" role="alert">
                <p class="accordion-status-title">Unable to load courses right now.</p>
                <p class="accordion-status-sub">Please check your connection and try again.</p>
                <button type="button" class="btn btn-outline" id="retryPublicCoursesBtn" style="border-color: var(--color-accent); color: var(--color-accent);">
                    Retry
                </button>
            </div>
        `;
        const retryBtn = container.querySelector('#retryPublicCoursesBtn');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => loadAndRender({ force: true, showLoader: true }));
        }
    }

    function renderNoSearchResults() {
        container.innerHTML = `
            <div class="accordion-status-card" role="status" aria-live="polite">
                <div class="course-search-empty-icon" aria-hidden="true">
                    <i class="fas fa-search"></i>
                </div>
                <p class="accordion-status-title">No matching courses found.</p>
                <p class="accordion-status-sub">No matching courses found. Try searching with a different course name.</p>
            </div>
        `;
    }

    function updateSearchUiControls(matchedCount = null) {
        const hasQuery = activeSearchQuery.trim().length > 0;
        if (searchClearBtn) {
            searchClearBtn.hidden = !hasQuery;
        }
        if (searchCountEl) {
            if (hasQuery && matchedCount !== null && hasLoadedCatalog && !loadFailed) {
                searchCountEl.textContent = formatSearchResultCountLabel(matchedCount);
                searchCountEl.hidden = false;
            } else {
                searchCountEl.textContent = '';
                searchCountEl.hidden = true;
            }
        }
    }
    function setCardFlippedState(cardEl, flipped) {
        if (!cardEl) return;
        cardEl.classList.toggle('is-flipped', flipped);

        const frontFace = cardEl.querySelector('.course-card-front');
        const backFace = cardEl.querySelector('.course-card-back');
        const viewBtn = cardEl.querySelector('.btn-view-subjects');
        const backBtn = cardEl.querySelector('.btn-back-to-details');

        if (frontFace) {
            frontFace.setAttribute('aria-hidden', flipped ? 'true' : 'false');
            frontFace.querySelectorAll('button, a, input, select, textarea').forEach(el => {
                if (flipped) el.setAttribute('tabindex', '-1');
                else el.removeAttribute('tabindex');
            });
        }

        if (backFace) {
            backFace.setAttribute('aria-hidden', flipped ? 'false' : 'true');
        }
        if (viewBtn) {
            viewBtn.setAttribute('aria-expanded', flipped ? 'true' : 'false');
        }
        if (backBtn) {
            backBtn.setAttribute('tabindex', flipped ? '0' : '-1');
        }
    }

    function closeAllFlippedCards(exceptCard = null, restoreFocus = false) {
        container.querySelectorAll('.course-flip-card.is-flipped').forEach(card => {
            if (card === exceptCard) return;
            setCardFlippedState(card, false);
            if (restoreFocus) {
                card.querySelector('.btn-view-subjects')?.focus({ preventScroll: true });
            }
        });
        if (!exceptCard) {
            activeFlippedCourseId = null;
        }
    }

    function syncExpandedMaxHeights() {
        container.querySelectorAll('.accordion-item.active').forEach(item => {
            const content = item.querySelector('.accordion-content');
            if (content) {
                content.style.maxHeight = `${content.scrollHeight + 80}px`;
            }
        });
    }

    function renderCurrentView() {
        if (!hasLoadedCatalog) return;

        const trimmedQuery = activeSearchQuery.trim();
        if (!trimmedQuery) {
            updateSearchUiControls(null);
            const groups = courseService.groupCoursesByCategory(allActiveCourses);
            if (!groups || groups.length === 0) {
                activeFlippedCourseId = null;
                renderEmpty();
                return;
            }

            const validKeys = new Set(groups.map(g => g.key));
            for (const existingKey of [...openCategoryKeys]) {
                if (!validKeys.has(existingKey)) {
                    openCategoryKeys.delete(existingKey);
                }
            }

            container.innerHTML = renderCategoryAccordionMarkup(groups, openCategoryKeys);
        } else {
            const matchedCourses = courseService.filterCoursesBySearchQuery(allActiveCourses, trimmedQuery);
            updateSearchUiControls(matchedCourses.length);

            if (matchedCourses.length === 0) {
                activeFlippedCourseId = null;
                renderNoSearchResults();
                return;
            }

            const matchedGroups = courseService.groupCoursesByCategory(matchedCourses);
            const autoExpandedKeys = new Set(matchedGroups.map(g => g.key));
            container.innerHTML = renderCategoryAccordionMarkup(matchedGroups, autoExpandedKeys);
        }

        if (activeFlippedCourseId) {
            const matchingCard = [...container.querySelectorAll('.course-flip-card')].find(
                el => el.dataset.courseId === String(activeFlippedCourseId)
            );
            if (matchingCard) {
                setCardFlippedState(matchingCard, true);
            } else {
                activeFlippedCourseId = null;
            }
        }

        syncExpandedMaxHeights();
    }

    function handleSearchQueryChange(nextRawValue) {
        const wasSearching = activeSearchQuery.trim().length > 0;
        const willSearch = String(nextRawValue || '').trim().length > 0;

        if (!wasSearching && willSearch) {
            savedOpenCategoryKeysBeforeSearch = new Set(openCategoryKeys);
        } else if (wasSearching && !willSearch) {
            openCategoryKeys = savedOpenCategoryKeysBeforeSearch
                ? new Set(savedOpenCategoryKeysBeforeSearch)
                : new Set();
            savedOpenCategoryKeysBeforeSearch = null;
        }

        activeSearchQuery = String(nextRawValue || '');
        renderCurrentView();
        if (!hasLoadedCatalog) {
            updateSearchUiControls(null);
        }
    }

    async function loadAndRender({ force = false, showLoader = false } = {}) {
        if (isLoading && !force) return;
        isLoading = true;

        if (showLoader && !hasLoadedCatalog) {
            renderLoading();
        }

        try {
            const activeCourses = await courseService.fetchActivePublicCourses();
            const groups = courseService.groupCoursesByCategory(activeCourses);

            const nextHash = JSON.stringify(groups.map(g => ({
                k: g.key,
                c: g.courses.map(c => [
                    c.id,
                    c.course_name,
                    c.course_code,
                    c.duration,
                    c.fee_display,
                    c.instructor,
                    c.subjects,
                    c.description
                ])
            })));

            if (!force && hasLoadedCatalog && nextHash === lastCatalogHash) {
                isLoading = false;
                return;
            }
            lastCatalogHash = nextHash;
            allActiveCourses = activeCourses;
            hasLoadedCatalog = true;
            loadFailed = false;

            renderCurrentView();
        } catch (error) {
            console.error('[RN-TECH Public Courses] Failed to load courses:', error);
            if (!hasLoadedCatalog) {
                loadFailed = true;
                updateSearchUiControls(null);
                renderError();
            }
        } finally {
            isLoading = false;
        }
    }

    container.addEventListener('click', (e) => {
        // Apply remains completely unchanged
        if (e.target.closest('.btn-apply')) {
            e.stopPropagation();
            return;
        }

        const registerLink = e.target.closest('.btn-register');
        if (registerLink) {
            e.preventDefault();
            e.stopPropagation();
            void handleRegisterLinkClick(registerLink);
            return;
        }

        // Never allow other CTA links to trigger flip or accordion toggling
        if (e.target.closest('.public-card-cta-row a')) {
            e.stopPropagation();
            return;
        }

        const flipBtn = e.target.closest('[data-flip-action]');
        if (flipBtn && container.contains(flipBtn)) {
            const card = flipBtn.closest('.course-flip-card');
            if (!card) return;
            e.stopPropagation();

            const action = flipBtn.dataset.flipAction;
            if (action === 'open') {
                closeAllFlippedCards(card, false);
                setCardFlippedState(card, true);
                activeFlippedCourseId = card.dataset.courseId || null;
                card.querySelector('.btn-back-to-details')?.focus({ preventScroll: true });
            } else if (action === 'close') {
                setCardFlippedState(card, false);
                activeFlippedCourseId = null;
                card.querySelector('.btn-view-subjects')?.focus({ preventScroll: true });
            }
            return;
        }

        const header = e.target.closest('.accordion-header');
        if (!header || !container.contains(header)) return;

        const item = header.closest('.accordion-item');
        const content = header.nextElementSibling;
        if (!item || !content) return;

        const categoryKey = item.dataset.categoryKey;
        const willOpen = !item.classList.contains('active');

        if (willOpen) {
            item.classList.add('active');
            header.setAttribute('aria-expanded', 'true');
            if (categoryKey) openCategoryKeys.add(categoryKey);
            content.style.maxHeight = `${content.scrollHeight + 80}px`;
        } else {
            item.classList.remove('active');
            header.setAttribute('aria-expanded', 'false');
            if (categoryKey) openCategoryKeys.delete(categoryKey);
            content.style.maxHeight = null;
        }
    });

    const onRegCodeToggleClick = () => {
        if (!regCodeInput) return;
        setRegCodeVisibility(regCodeInput.type === 'password');
    };

    const onCloseRegCodeClick = () => {
        if (!isSubmittingCode) {
            closeRegCodeModal();
        }
    };

    const onRegCodeOverlayClick = (e) => {
        if (e.target === regCodeModal && !isSubmittingCode) {
            closeRegCodeModal();
        }
    };

    const onRegCodeInputChange = () => {
        if (regCodeInputWrap?.classList.contains('is-error')) {
            setRegCodeFeedback('', '');
        }
    };

    const onRegCodeFormSubmit = async (e) => {
        e.preventDefault();
        if (!pendingRegistration || isSubmittingCode) return;

        const enteredCode = (regCodeInput?.value || '').trim();
        if (!enteredCode) {
            setRegCodeFeedback('error', 'Please enter the registration verification code.');
            regCodeInput?.focus();
            return;
        }

        const activeCourse = pendingRegistration;
        setRegSubmittingState(true);
        setRegCodeFeedback('loading', 'Verifying registration code...');

        const result = await registrationVerificationService.verifyRegistrationCode({
            code: enteredCode,
            courseId: activeCourse.courseId,
            courseName: activeCourse.courseName,
        });

        if (!pendingRegistration) {
            return;
        }

        if (!result?.verified) {
            setRegSubmittingState(false);
            setRegCodeFeedback('error', result?.error || 'Incorrect verification code. Please try again.');
            regCodeInput?.focus();
            if (typeof regCodeInput?.select === 'function') {
                regCodeInput.select();
            }
            return;
        }

        if (result.verificationRequired === false) {
            closeRegCodeModal({ restoreFocus: false });
            if (typeof window !== 'undefined' && window.location) {
                window.location.href = activeCourse.href;
            }
            return;
        }

        if (regCodeModalCard) regCodeModalCard.classList.add('is-success');
        if (regCodeShieldIcon) regCodeShieldIcon.classList.add('is-success');
        setRegCodeFeedback('success', 'Verification successful');

        const verifiedUrl = buildVerifiedRegisterUrl({
            courseName: result.courseName || activeCourse.courseName,
            courseId: result.courseId || activeCourse.courseId,
            authorizationToken: result.authorizationToken,
        });

        regRedirectTimerId = setTimeout(() => {
            regRedirectTimerId = null;
            if (typeof window !== 'undefined' && window.location) {
                window.location.href = verifiedUrl;
            }
        }, 350);
    };

    toggleRegCodeBtn?.addEventListener('click', onRegCodeToggleClick);
    closeRegCodeModalBtn?.addEventListener('click', onCloseRegCodeClick);
    cancelRegCodeBtn?.addEventListener('click', onCloseRegCodeClick);
    regCodeModal?.addEventListener('click', onRegCodeOverlayClick);
    regCodeInput?.addEventListener('input', onRegCodeInputChange);
    regCodeForm?.addEventListener('submit', onRegCodeFormSubmit);

    const onKeyDown = (e) => {
        if (e.key === 'Escape' && regCodeModal?.classList.contains('is-open')) {
            if (!isSubmittingCode) {
                closeRegCodeModal();
            }
            return;
        }
        if (e.key === 'Escape' && activeFlippedCourseId) {
            const flippedCard = container.querySelector('.course-flip-card.is-flipped');
            if (flippedCard) {
                setCardFlippedState(flippedCard, false);
                flippedCard.querySelector('.btn-view-subjects')?.focus({ preventScroll: true });
            }
            activeFlippedCourseId = null;
        }
    };

    const onResize = () => syncExpandedMaxHeights();

    if (typeof document !== 'undefined') {
        document.addEventListener('keydown', onKeyDown);
    }
    if (typeof window !== 'undefined') {
        window.addEventListener('resize', onResize);
    }

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            handleSearchQueryChange(e.target.value);
        });
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && searchInput.value) {
                e.preventDefault();
                searchInput.value = '';
                handleSearchQueryChange('');
            }
        });
    }

    if (searchClearBtn) {
        searchClearBtn.addEventListener('click', () => {
            if (searchInput) {
                searchInput.value = '';
                searchInput.focus({ preventScroll: true });
            }
            handleSearchQueryChange('');
        });
    }

    loadAndRender({ force: true, showLoader: true });

    subscription = courseService.subscribeToCourseUpdates(() => {
        loadAndRender({ force: true, showLoader: false });
    }, {
        channelName: 'public-courses-catalog-sync'
    });

    const cleanup = () => {
        if (regRedirectTimerId) {
            clearTimeout(regRedirectTimerId);
            regRedirectTimerId = null;
        }
        if (toastTimerId) {
            clearTimeout(toastTimerId);
            toastTimerId = null;
        }
        toggleRegCodeBtn?.removeEventListener('click', onRegCodeToggleClick);
        closeRegCodeModalBtn?.removeEventListener('click', onCloseRegCodeClick);
        cancelRegCodeBtn?.removeEventListener('click', onCloseRegCodeClick);
        regCodeModal?.removeEventListener('click', onRegCodeOverlayClick);
        regCodeInput?.removeEventListener('input', onRegCodeInputChange);
        regCodeForm?.removeEventListener('submit', onRegCodeFormSubmit);
        if (typeof document !== 'undefined') {
            document.removeEventListener('keydown', onKeyDown);
        }
        if (typeof window !== 'undefined') {
            window.removeEventListener('resize', onResize);
        }
        if (subscription) {
            subscription.unsubscribe();
            subscription = null;
        }
    };

    if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', cleanup, { once: true });
    }

    return {
        reload: () => loadAndRender({ force: true, showLoader: true }),
        destroy: cleanup
    };
}

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
        if (document.getElementById('public-courses-accordion')) {
            initPublicCoursesPage();
        }
    });
}
