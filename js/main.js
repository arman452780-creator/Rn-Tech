import { publicCache } from './publicCache.js';
import { dbService } from './db-service.js';
import { authService } from './auth-service.js';
import { getSupabase } from './supabase-client.js';
import { initAppDownloadSection } from './app-download.js';

document.addEventListener('DOMContentLoaded', async () => {
    console.log('RN-TECH Supabase Integration Initialized');
    
    // Initialize App Download Section
    initAppDownloadSection();

    // --- Load Notices ---
    // Moved to initDynamicNotices() for enhanced functionality and realtime sync

    // --- Load Recent Admissions ---
    const admissionsContainer = document.getElementById('recent-admissions-container');
    
    async function loadRecentAdmissions() {
        if (!admissionsContainer) return;
        
        try {
            const admissions = await dbService.getRecentAdmissions(5);
            admissionsContainer.innerHTML = ''; // Clear placeholders
            
            if (!admissions || admissions.length === 0) {
                admissionsContainer.innerHTML = `
                    <div class="notice-item student-item shimmer-glass" style="justify-content: center; text-align: center; padding: 2rem 1rem;">
                        <p class="student-info" style="color: var(--rn-text-muted);">No recent admissions yet.</p>
                    </div>
                `;
                return;
            }
            
            admissions.forEach(student => {
                const studentEl = document.createElement('div');
                studentEl.className = 'notice-item student-item shimmer-glass';
                
                // Photo or Auto Initials
                const photoSrc = student.profile_photo_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(student.student_name)}&background=e0b85a&color=000&bold=true`;
                
                // NEW Badge logic (<= 7 days)
                let isNew = false;
                let dateStr = '';
                if (student.created_at) {
                    const regDate = new Date(student.created_at);
                    const now = new Date();
                    const diffDays = Math.ceil(Math.abs(now - regDate) / (1000 * 60 * 60 * 24)); 
                    if (diffDays <= 7) isNew = true;
                    
                    // Formatting the date nicely (Optional addition as requested)
                    dateStr = `<p class="student-info" style="font-size: 0.75rem; color: var(--rn-text-muted); margin-top: 4px;"><i class="fas fa-calendar-alt"></i> ${regDate.toLocaleDateString()}</p>`;
                }
                
                studentEl.innerHTML = `
                    <img src="${photoSrc}" alt="Student" class="student-photo">
                    <div class="student-details">
                        <p class="student-info">Name : ${student.student_name || 'N/A'}</p>
                        <p class="student-info">Course : ${student.course || 'N/A'}</p>
                        ${dateStr}
                    </div>
                    ${isNew ? '<span class="badge-new">NEW</span>' : ''}
                `;
                admissionsContainer.appendChild(studentEl);
            });
        } catch (error) {
            console.error('Error loading admissions:', error);
        }
    }
    
    // Initial Load
    loadRecentAdmissions();
    
    // Auto Update with Supabase Realtime
    try {
        const supabase = getSupabase();
        supabase.channel('public:students_changes')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'students' }, payload => {
                console.log('New student registered:', payload.new);
                loadRecentAdmissions(); // Auto-refresh the list
            })
            .subscribe();
    } catch(err) {
        console.warn("Realtime subscription failed:", err);
    }

    // Public Courses page is managed dynamically by js/publicCourses.js

    // --- Handle Form Submissions ---
    const applyForm = document.getElementById('courseApplyForm');
    if (applyForm) {
        applyForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = applyForm.querySelector('button[type="submit"]');
            submitBtn.textContent = 'Submitting...';
            submitBtn.disabled = true;

            const formData = new FormData(applyForm);
            const data = Object.fromEntries(formData.entries());
            
            try {
                await dbService.submitRegistration({
                    full_name: data.name,
                    email: data.email,
                    phone: data.contact,
                    course_name: data.courses,
                    status: 'pending'
                });
                
                showSuccessMessage(applyForm, 'Application Sent', 'Thank you! We received your application and will contact you shortly.');
            } catch (error) {
                console.error('Error submitting application:', error);
                submitBtn.textContent = 'Error. Try Again.';
                submitBtn.disabled = false;
            }
        });
    }

    // Registration logic moved to registration.js

    // --- Handle Contact Form ---
    const contactForm = document.getElementById('contactForm');
    if (contactForm) {
        let isSubmittingContact = false;
        const showContactToast = (message) => {
            let toast = document.getElementById('rnContactToast');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'rnContactToast';
                toast.setAttribute('role', 'status');
                toast.setAttribute('aria-live', 'polite');
                toast.style.cssText = 'position:fixed;left:50%;top:50%;z-index:9999;width:min(360px,calc(100vw - 32px));padding:16px 20px;border-radius:14px;background:rgba(15,23,42,0.96);border:1px solid rgba(56,189,248,0.5);color:#f8fafc;font-size:0.95rem;font-weight:600;box-shadow:0 24px 60px rgba(0,0,0,0.55);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;gap:10px;opacity:0;transform:translate(-50%,-50%) scale(0.96);transition:opacity 0.2s ease,transform 0.2s ease;';
                document.body.appendChild(toast);
            }
            toast.innerHTML = `<span style="width:24px;height:24px;border-radius:999px;background:rgba(56,189,248,0.18);color:#38bdf8;display:inline-flex;align-items:center;justify-content:center;font-size:0.95rem;flex-shrink:0;">✓</span><span>${message}</span>`;
            requestAnimationFrame(() => {
                toast.style.opacity = '1';
                toast.style.transform = 'translate(-50%,-50%) scale(1)';
            });
            clearTimeout(toast._hideTimer);
            toast._hideTimer = setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.transform = 'translate(-50%,-50%) scale(0.96)';
            }, 3000);
        };

        contactForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (isSubmittingContact) return;
            isSubmittingContact = true;
            
            const submitBtn = contactForm.querySelector('button[type="submit"]');
            const btnText = submitBtn.querySelector('.btn-text');
            const btnSpinner = submitBtn.querySelector('.btn-spinner');
            const errorMsg = document.getElementById('contactError');
            const successMsg = document.getElementById('contactSuccess');

            // Reset states
            if (errorMsg) errorMsg.style.display = 'none';
            if (successMsg) successMsg.style.display = 'none';
            
            // Loading state
            submitBtn.disabled = true;
            if (btnText) btnText.style.opacity = '0.5';
            if (btnSpinner) btnSpinner.style.display = 'block';

            const formData = new FormData(contactForm);
            const data = Object.fromEntries(formData.entries());

            try {
                await dbService.submitContactMessage({
                    name: data.name,
                    email: data.email,
                    message: data.message
                });

                // Success state
                contactForm.reset();
                showContactToast('Message sent successfully.');
            } catch (error) {
                console.error('Error submitting contact message:', error);
                if (errorMsg) {
                    errorMsg.textContent = 'Failed to send message. Please try again later.';
                    errorMsg.style.display = 'block';
                }
            } finally {
                isSubmittingContact = false;
                // Reset button state
                submitBtn.disabled = false;
                if (btnText) btnText.style.opacity = '1';
                if (btnSpinner) btnSpinner.style.display = 'none';
            }
        });
    }

    // --- Handle Auth State ---
    authService.onAuthStateChange((event, session) => {
        if (session) {
            console.log('User signed in:', session.user);
            updateUIForLoggedInUser(session.user);
        } else {
            console.log('User signed out');
            updateUIForLoggedOutUser();
        }
    });

    // --- Dynamic Slider ---
    await initDynamicSlider();

    // --- Dynamic Notices ---
    await initDynamicNotices();

    // --- Dynamic Batches ---
    await initDynamicBatches();
});

async function initDynamicNotices() {
    const container = document.getElementById('notices-container');
    if (!container) return;

    const loadNotices = async () => {
        console.log("Fetching Homepage Notices...");
        
        // Step 1: Direct Test Fetch (Diagnostic)
        try {
            const supabase = getSupabase();
            const { data: testData, error: testError } = await supabase
                .from('notices')
                .select('*')
                .eq('published', true)
                .order('created_at', { ascending: false });
            
            console.log("Direct Test - Homepage Notices:", testData);
            console.log("Direct Test - Homepage Error:", testError);
        } catch (e) {
            console.log("Direct test fetch failed", e);
        }

        try {
            const notices = await dbService.getNotices();
            console.log("Homepage Notices Loaded");
            console.log("Fetched Notices:", notices);

            if (notices && notices.length > 0) {
                container.innerHTML = ''; // Clear placeholders
                
                const displayNotices = notices.slice(0, 5);

                displayNotices.forEach(notice => {
                    const createdDate = new Date(notice.created_at);
                    const now = new Date();
                    const diffDays = Math.ceil((now - createdDate) / (1000 * 60 * 60 * 24));
                    const isNew = diffDays <= 7;

                    const noticeEl = document.createElement('div');
                    noticeEl.className = 'notice-item shimmer-glass';
                    
                    if (notice.pinned) {
                        noticeEl.style.borderLeft = '3px solid var(--color-accent)';
                    }

                    noticeEl.innerHTML = `
                        <div style="display: flex; flex-direction: column; gap: 4px; width: 100%;">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                                <p style="margin: 0; font-weight: 600; color: var(--color-text); font-size: 0.95rem;">
                                    ${notice.pinned ? '<i class="fas fa-thumbtack" style="color: var(--color-accent); margin-right: 8px; font-size: 0.8rem;"></i>' : ''}
                                    ${notice.title || 'Notification'}
                                </p>
                                ${isNew ? '<span class="badge-new">NEW</span>' : ''}
                            </div>
                            <p style="margin: 0; font-size: 0.85rem; color: var(--color-text-dim); line-height: 1.4;">${notice.content || notice.description}</p>
                            <span style="font-size: 0.7rem; color: var(--color-text-dim); opacity: 0.6; align-self: flex-end;">${createdDate.toLocaleDateString()}</span>
                        </div>
                    `;
                    container.appendChild(noticeEl);
                });
            } else {
                container.innerHTML = `
                    <div class="notice-item shimmer-glass" style="justify-content: center; opacity: 0.7; padding: 2rem 1rem;">
                        <p style="margin: 0; font-size: 0.9rem; font-style: italic; color: var(--color-text-muted);">No active notices available.</p>
                    </div>
                `;
            }
            console.log("Realtime Notices Synced");
        } catch (error) {
            console.error('Notice Fetch Error:', error);
            container.innerHTML = `
                <div class="notice-item shimmer-glass" style="border-left: 3px solid #ff4d4d;">
                    <p style="margin: 0; font-size: 0.85rem; color: #ff4d4d;"><i class="fas fa-exclamation-circle"></i> Failed to sync announcements. Reconnecting...</p>
                </div>
            `;
        }
    };

    await loadNotices();

    // Realtime Subscription
    const supabase = getSupabase();
    supabase.channel('public:notices')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, (payload) => {
            console.log("Realtime Notice Sync Active", payload);
            loadNotices();
        })
        .subscribe();
}

/**
 * Upcoming Batches Integration
 */
async function initDynamicBatches() {
    const container = document.getElementById('upcoming-batches-container');
    if (!container) return;

    const loadBatches = async () => {
        try {
            console.log("Fetching Upcoming Batches...");
            const batches = await dbService.getUpcomingBatches();
            console.log("Upcoming Batches Loaded");
            console.log("Published Batches:", batches);

            if (batches && batches.length > 0) {
                container.innerHTML = '';
                
                // Show max 5
                batches.slice(0, 5).forEach(batch => {
                    const batchEl = document.createElement('div');
                    batchEl.className = 'notice-item shimmer-glass';
                    
                    if (batch.featured) {
                        batchEl.style.borderLeft = '3px solid var(--color-accent)';
                    }

                    const startDate = new Date(batch.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

                    batchEl.innerHTML = `
                        <div style="display: flex; flex-direction: column; gap: 4px; width: 100%;">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                                <p style="margin: 0; font-weight: 600; color: var(--color-text); font-size: 0.95rem;">
                                    ${batch.batch_name}
                                </p>
                                <span class="badge-new">SOON</span>
                            </div>
                            <div style="display: flex; flex-direction: column; gap: 2px;">
                                <p style="margin: 0; font-size: 0.8rem; color: var(--color-accent); font-weight: 500;">${batch.course_name}</p>
                                <p style="margin: 0; font-size: 0.75rem; color: var(--color-text-dim); opacity: 0.8;">
                                    <i class="far fa-clock" style="margin-right: 4px;"></i>${batch.timing}
                                </p>
                            </div>
                            <span style="font-size: 0.7rem; color: var(--color-text-dim); opacity: 0.6; align-self: flex-end; margin-top: 4px;">
                                Starts: ${startDate}
                            </span>
                        </div>
                    `;
                    container.appendChild(batchEl);
                });
            } else {
                container.innerHTML = `
                    <div class="notice-item shimmer-glass" style="justify-content: center; opacity: 0.7; padding: 2rem 1rem;">
                        <p style="margin: 0; font-size: 0.9rem; font-style: italic; color: var(--color-text-muted);">Stay tuned for new batches!</p>
                    </div>
                `;
            }
        } catch (error) {
            console.error('Batch Fetch Error:', error);
            container.innerHTML = `
                <div class="notice-item shimmer-glass" style="border-left: 3px solid #ff4d4d;">
                    <p style="margin: 0; font-size: 0.85rem; color: #ff4d4d;">Failed to load batches.</p>
                </div>
            `;
        }
    };

    await loadBatches();

    // Realtime Sync
    const supabase = getSupabase();
    supabase.channel('public:upcoming_batches')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'upcoming_batches' }, (payload) => {
            console.log("Realtime Batch Sync Active", payload);
            loadBatches();
        })
        .subscribe();
}

async function initDynamicSlider() {
    const container = document.getElementById('hero-slider-container');
    const dotsContainer = document.getElementById('hero-slider-dots');
    if (!container || !dotsContainer) return;

    const loadSlider = async () => {
        try {
            const [sliderImages, sliderSettings] = await Promise.all([
                dbService.getSliderImages(),
                dbService.getGallerySliderSettings()
            ]);
            console.log("Gallery Images Loaded");
            console.log("Featured Slider Images:", sliderImages);
            console.log("Slider Settings:", sliderSettings);

            if (sliderImages && sliderImages.length > 0) {
                // Save navigation buttons
                const prevBtn = container.querySelector('.prev-btn');
                const nextBtn = container.querySelector('.next-btn');

                // Clear existing slides and dots
                container.innerHTML = '';
                dotsContainer.innerHTML = '';

                // Create approved photo-to-photo stage inside #hero-slider-container
                const stage = document.createElement('div');
                stage.className = 'photo';
                stage.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;border-radius:inherit;';
                container.appendChild(stage);

                const labelBadge = document.createElement('div');
                labelBadge.className = 'hero-slide-label';
                labelBadge.style.cssText = 'position:absolute;left:16px;bottom:16px;z-index:4;padding:6px 12px;border-radius:999px;background:rgba(15,23,42,0.72);color:#fff;font-size:0.85rem;font-weight:600;backdrop-filter:blur(6px);pointer-events:none;display:none;';
                container.appendChild(labelBadge);

                sliderImages.forEach((_, index) => {
                    const dot = document.createElement('span');
                    dot.className = `dot ${index === 0 ? 'active' : ''}`;
                    dot.setAttribute('data-slide', index);
                    dotsContainer.appendChild(dot);
                });

                // Put buttons back on top of stage
                if (prevBtn) container.appendChild(prevBtn);
                if (nextBtn) container.appendChild(nextBtn);

                // Initialize approved photo-to-photo transition engine
                initApprovedSliderEngine(stage, labelBadge, sliderImages, sliderSettings, dotsContainer, prevBtn, nextBtn);
                console.log("Homepage Slider Synced");
            }
        } catch (error) {
            console.error('Error loading slider images:', error);
        }
    };

    await loadSlider();

    // Realtime Subscription
    const supabase = getSupabase();
    supabase.channel('gallery-slider-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery' }, (payload) => {
            console.log("Realtime Gallery Update Active", payload);
            loadSlider();
        })
        .subscribe();
}

function initApprovedSliderEngine(photo, labelBadge, items, sliderSettings, dotsContainer, prevBtn, nextBtn) {
    if (!photo || !items.length) return;

    if (window._heroSliderState) {
        clearTimeout(window._heroSliderState.timer);
        clearTimeout(window._heroSliderState.finish);
        window._heroSliderState.generation++;
    }

    const state = {
        timer: null,
        finish: null,
        generation: 0,
        current: 0,
        transitionCount: 0,
        running: false
    };
    window._heroSliderState = state;

    const presetId = (sliderSettings && sliderSettings.transition) || 'fade';
    const durationMs = Math.max(0, Number(sliderSettings && sliderSettings.duration_ms) || 800);
    const displayMs = Math.max(500, Number(sliderSettings && sliderSettings.display_ms) || 4000);
    const dots = dotsContainer ? dotsContainer.querySelectorAll('.dot') : [];

    function getCleanMediaLabel(item) {
        const raw = item && item.media_label ? String(item.media_label).trim() : '';
        if (!raw) return '';
        if (/[\/\\]/.test(raw)) return '';
        if (/\.(jpe?g|png|webp|gif|bmp|svg|mp4|mov|webm|avi)$/i.test(raw)) return '';
        if (/^0\.[0-9]{6,}$/.test(raw)) return '';
        if (item.media_url) {
            const urlFile = String(item.media_url).split('?')[0].split('/').pop() || '';
            const urlBase = urlFile.replace(/\.[^.]+$/, '');
            if (raw === urlFile || (urlBase && raw === urlBase)) return '';
        }
        return raw;
    }

    function updateDotsAndLabel(i) {
        dots.forEach((dot, idx) => dot.classList.toggle('active', idx === i));
        const lbl = getCleanMediaLabel(items[i]);
        if (labelBadge) {
            labelBadge.textContent = lbl;
            labelBadge.style.display = lbl ? 'block' : 'none';
        }
    }

    function createLayer(item, name, styles = {}, isBase = false) {
        const el = document.createElement(item.media_type === 'video' ? 'video' : 'img');
        el.className = 'layer ' + (isBase ? 'base' : 'incoming');
        el.src = item.media_url;
        if (item.media_type === 'video') {
            el.autoplay = true;
            el.muted = true;
            el.loop = true;
            el.playsInline = true;
        } else {
            el.alt = getCleanMediaLabel(item) || 'Slider Image';
        }
        const fit = item.media_fit === 'contain' ? 'contain' : 'cover';
        const crop = item.media_crop && typeof item.media_crop === 'object' ? item.media_crop : null;
        const posX = crop && typeof crop.x === 'number' ? crop.x : 50;
        const posY = crop && typeof crop.y === 'number' ? crop.y : 50;
        el.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:${fit};object-position:${posX}% ${posY}%;`;
        el.style.animationName = name;
        Object.assign(el.style, styles);
        photo.appendChild(el);
        return el;
    }

    function clearTimers() {
        clearTimeout(state.timer);
        clearTimeout(state.finish);
        state.generation++;
        state.running = false;
    }

    function staticSlide(i) {
        photo.replaceChildren();
        createLayer(items[i], 'none', {}, true);
        updateDotsAndLabel(i);
    }

    function schedule() {
        clearTimeout(state.timer);
        if (items.length > 1) {
            state.timer = setTimeout(() => advance(1), displayMs);
        }
    }

    function transition(from, to, reverse) {
        clearTimers();
        const id = state.generation;
        const d = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : durationMs;
        const oldItem = items[from];
        const nextItem = items[to];
        photo.replaceChildren();
        createLayer(oldItem, 'none', {}, true);
        photo.style.setProperty('--duration', d + 'ms');
        updateDotsAndLabel(to);
        state.running = true;

        if (presetId === 'none' || d === 0) {
            staticSlide(to);
            state.running = false;
            schedule();
            return;
        }

        if (presetId === 'slice') {
            for (let i = 0; i < 5; i++) {
                const x = createLayer(nextItem, 'slice', {
                    animationDelay: ((reverse ? 4 - i : i) * d * 0.095) + 'ms',
                    animationDuration: (d * 0.62) + 'ms'
                });
                x.style.setProperty('--begin', i * 20 + '%');
                x.style.setProperty('--end', (i + 1) * 20 + '%');
                x.style.setProperty('--shift', (i % 2 ? '-24px' : '24px'));
            }
        } else if (presetId === 'split') {
            if (reverse) {
                createLayer(nextItem, 'splitEdgesLeft');
                createLayer(nextItem, 'splitEdgesRight');
            } else {
                createLayer(nextItem, 'splitCenter');
            }
        } else if (presetId === 'curtain') {
            createLayer(nextItem, reverse ? 'curtainReverse' : 'curtain');
        } else if (presetId === 'verticalCurtain') {
            createLayer(nextItem, reverse ? 'verticalCurtainReverse' : 'verticalCurtain');
        } else if (presetId === 'filmPush') {
            const oldLayer = photo.querySelector('.base');
            if (oldLayer) {
                oldLayer.classList.remove('base');
                oldLayer.style.animationName = reverse ? 'filmPushOutReverse' : 'filmPushOut';
                oldLayer.style.animationTimingFunction = 'linear';
            }
            createLayer(nextItem, reverse ? 'filmPushInReverse' : 'filmPushIn', { animationTimingFunction: 'linear' });
        } else if (presetId === 'iris') {
            createLayer(nextItem, reverse ? 'irisReverse' : 'iris');
        } else {
            createLayer(nextItem, presetId);
        }

        state.finish = setTimeout(() => {
            if (id !== state.generation) return;
            staticSlide(to);
            state.running = false;
            schedule();
        }, d + 35);
    }

    function advance(delta) {
        if (items.length < 2) return;
        const previous = state.current;
        state.current = (state.current + delta + items.length) % items.length;
        const reverse = state.transitionCount++ % 2 === 1;
        transition(previous, state.current, reverse);
    }

    if (prevBtn) {
        prevBtn.onclick = () => advance(-1);
    }
    if (nextBtn) {
        nextBtn.onclick = () => advance(1);
    }
    dots.forEach((dot, index) => {
        dot.onclick = () => {
            if (index === state.current) return;
            const previous = state.current;
            state.current = index;
            const reverse = state.transitionCount++ % 2 === 1;
            transition(previous, state.current, reverse);
        };
    });

    staticSlide(0);
    schedule();
}

function showSuccessMessage(form, title, message) {
    form.innerHTML = `
        <div style="text-align: center; padding: 1rem 0;">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" stroke-width="2" style="margin-bottom: 1rem;">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
            <h3 style="color: var(--color-text); margin-bottom: 0.5rem; font-size: 1.5rem;">${title}</h3>
            <p style="color: var(--color-text-muted);">${message}</p>
            <a href="courses.html" class="btn btn-outline" style="margin-top: 2rem;">Back to Courses</a>
        </div>
    `;
}

async function updateUIForLoggedInUser(user) {
    const loginLink = document.getElementById('nav-login-link');
    if (loginLink) {
        loginLink.remove();
    }

    const navLinks = document.querySelector('.nav-links');
    if (navLinks && !document.getElementById('nav-user-profile')) {
        const supabase = getSupabase();
        const { data: profile } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single();

        // Check again after await to prevent race condition if auth state changes rapidly
        if (document.getElementById('nav-user-profile')) return;

        const profileLink = document.createElement('a');
        profileLink.className = 'nav-link';
        profileLink.id = 'nav-user-profile';
        
        if (profile && profile.role === 'admin') {
            profileLink.href = 'admin-dashboard.html';
            profileLink.textContent = 'Dashboard';
            profileLink.style.color = 'var(--color-accent)';
            profileLink.style.fontWeight = 'bold';
        } else {
            profileLink.href = '#';
            profileLink.textContent = 'Profile';
        }
        
        navLinks.appendChild(profileLink);

        const logoutLink = document.createElement('a');
        logoutLink.href = '#';
        logoutLink.className = 'nav-link';
        logoutLink.id = 'nav-logout';
        logoutLink.textContent = 'Logout';
        logoutLink.style.color = '#ff4d4d'; // Soft red for logout
        logoutLink.addEventListener('click', async (e) => {
            e.preventDefault();
            await authService.signOut();
            window.location.reload();
        });
        navLinks.appendChild(logoutLink);
    }
}

function updateUIForLoggedOutUser() {
    const profileLink = document.getElementById('nav-user-profile');
    if (profileLink) profileLink.remove();
    const logoutLink = document.getElementById('nav-logout');
    if (logoutLink) logoutLink.remove();

    const navLinks = document.querySelector('.nav-links');
    if (navLinks && !document.getElementById('nav-login-link')) {
        const loginLink = document.createElement('a');
        loginLink.href = 'admin-login.html';
        loginLink.className = 'nav-link';
        loginLink.id = 'nav-login-link';
        loginLink.textContent = 'Login';
        navLinks.appendChild(loginLink);
    }
}
