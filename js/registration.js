import { studentService } from './studentService.js';
import { imageService } from './imageService.js';
import { pdfService } from './pdfService.js';
import { courseService } from './courseService.js';
import {
    registrationVerificationService,
    extractAndScrubVerificationToken,
} from './registrationVerificationService.js';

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
                const dojEl = document.getElementById('doj');
                if (dojEl) dojEl.value = new Date().toISOString().split('T')[0];
                const sessionEl = document.getElementById('asession');
                if (sessionEl) sessionEl.value = new Date().getFullYear().toString();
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
    
    let generatedPdfBlobUrl = null;
    let generatedPdfDoc = null;

    pdfService.generateBlob(registrationNo, studentId, studentData).then(result => {
        if (result) {
            generatedPdfBlobUrl = result.blobUrl;
            generatedPdfDoc = result.doc;
        }
    });

    // Check if popup already exists, if not create it
    let popup = document.getElementById('registrationSuccessPopup');
    
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'registrationSuccessPopup';
        popup.className = 'modal-overlay';
        document.body.appendChild(popup);
    }
    
    popup.innerHTML = `
        <div class="modal-content text-center" style="max-width: 450px; background: var(--color-bg-card); border: 1px solid var(--color-accent); border-radius: 12px; padding: 2.5rem; text-align: center; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);">
            <i class="fas fa-check-circle" style="font-size: 4rem; color: #00ff00; margin-bottom: 1.5rem;"></i>
            <h2 style="margin-bottom: 1rem; color: #fff;">Registration Successful</h2>
            
            <div style="background: rgba(255,255,255,0.05); padding: 1.5rem; border-radius: 8px; margin-bottom: 2rem; text-align: left;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                    <span style="color: var(--color-text-dim); font-size: 0.9rem;">Registration No:</span>
                    <strong style="color: var(--color-accent);">${registrationNo}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                    <span style="color: var(--color-text-dim); font-size: 0.9rem;">Student ID:</span>
                    <strong style="color: var(--color-accent);">${studentId}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                    <span style="color: var(--color-text-dim); font-size: 0.9rem;">Course:</span>
                    <strong style="color: #fff;">${studentData.course}</strong>
                </div>
                <div style="display: flex; justify-content: space-between;">
                    <span style="color: var(--color-text-dim); font-size: 0.9rem;">Admission Date:</span>
                    <strong style="color: #fff;">${studentData.date_of_admission}</strong>
                </div>
            </div>
            
            <div style="display: flex; flex-direction: column; gap: 10px;">
                <button class="btn btn-primary w-100" id="btnViewPdf" style="display: flex; align-items: center; justify-content: center; gap: 8px;">
                    <i class="fas fa-file-pdf"></i> View Registration Form
                </button>
                <button class="btn btn-outline w-100" id="btnDownloadPdf" style="display: flex; align-items: center; justify-content: center; gap: 8px; border-color: var(--rn-color-primary); color: var(--rn-color-primary);">
                    <i class="fas fa-download"></i> Download PDF
                </button>
                <button class="btn btn-outline w-100" id="btnHome" style="display: flex; align-items: center; justify-content: center; gap: 8px; border-color: rgba(255,255,255,0.2); color: #ccc;">
                    <i class="fas fa-home"></i> Back to Home
                </button>
            </div>
        </div>
    `;
    
    // Add event listeners for new buttons
    const btnViewPdf = document.getElementById('btnViewPdf');
    if (btnViewPdf) {
        btnViewPdf.addEventListener('click', () => {
            if (generatedPdfBlobUrl) {
                window.open(generatedPdfBlobUrl, '_blank');
            } else {
                btnViewPdf.textContent = 'Generating PDF... please try again';
            }
        });
    }

    const btnDownloadPdf = document.getElementById('btnDownloadPdf');
    if (btnDownloadPdf) {
        btnDownloadPdf.addEventListener('click', () => {
            if (generatedPdfDoc) {
                generatedPdfDoc.save(`RNTECH_Registration_${registrationNo}.pdf`);
            } else {
                btnDownloadPdf.textContent = 'Generating PDF... please try again';
            }
        });
    }

    const btnHome = document.getElementById('btnHome');
    if (btnHome) {
        btnHome.addEventListener('click', () => {
            window.location.href = 'index.html';
        });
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

    // Show popup
    setTimeout(() => {
        popup.style.opacity = '1';
        popup.style.visibility = 'visible';
    }, 10);
}

// Removed PDF logic to pdfService.js
