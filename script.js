document.addEventListener('DOMContentLoaded', () => {

    // --- Navigation Scroll Effect ---
    const navbar = document.getElementById('navbar');

    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    });

    // --- Image Slider ---
    if (document.getElementById('hero-slider-container')) {
        let slideIndex = 0;
        const slides = document.querySelectorAll('.slide');
        const dots = document.querySelectorAll('.dot');
        const prevBtn = document.querySelector('.prev-btn');
        const nextBtn = document.querySelector('.next-btn');

        function showSlides(n) {
            if (!slides.length) return; // Exit if no slider

            if (n >= slides.length) { slideIndex = 0; }
            if (n < 0) { slideIndex = slides.length - 1; }

            slides.forEach(slide => slide.classList.remove('active'));
            dots.forEach(dot => dot.classList.remove('active'));

            slides[slideIndex].classList.add('active');
            if(dots[slideIndex]) dots[slideIndex].classList.add('active');
        }

        function nextSlide() {
            showSlides(++slideIndex);
        }

        function prevSlide() {
            showSlides(--slideIndex);
        }

        if (slides.length > 0) {
            let slideInterval;

            function startTimer() {
                clearInterval(slideInterval); // Clear any existing timer
                slideInterval = setInterval(nextSlide, 4000); // Auto slide every 4 seconds
            }

            // Start auto slider initially
            startTimer();

            // Event listeners for buttons
            if(prevBtn) {
                prevBtn.addEventListener('click', () => {
                    prevSlide();
                    startTimer(); // Restart auto-play on manual interaction
                });
            }
            
            if(nextBtn) {
                nextBtn.addEventListener('click', () => {
                    nextSlide();
                    startTimer(); // Restart auto-play on manual interaction
                });
            }

            // Event listeners for dots
            dots.forEach((dot, index) => {
                dot.addEventListener('click', () => {
                    slideIndex = index;
                    showSlides(slideIndex);
                    startTimer(); // Restart auto-play on manual interaction
                });
            });
        }
    }

    // --- Mobile Menu Toggle ---
    const mobileToggle = document.querySelector('.mobile-toggle');
    const navLinks = document.querySelector('.nav-links');
    const navItems = document.querySelectorAll('.nav-link');

    const toggleMenu = () => {
        const isExpanded = mobileToggle.getAttribute('aria-expanded') === 'true';
        mobileToggle.setAttribute('aria-expanded', !isExpanded);
        document.body.classList.toggle('nav-open');
        navLinks.classList.toggle('active');

        // Prevent body scroll when menu open
        if (!isExpanded) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
    };

    mobileToggle.addEventListener('click', toggleMenu);

    // Close mobile menu on link click
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            if (navLinks.classList.contains('active')) {
                toggleMenu();
            }
        });
    });

    // --- Scroll Reveal Animation ---
    const revealElements = document.querySelectorAll('.reveal-fade-up, .reveal-slide-right, .reveal-slide-left');

    const revealOptions = {
        threshold: 0.15,
        rootMargin: "0px 0px -50px 0px"
    };

    const revealOnScroll = new IntersectionObserver(function (entries, observer) {
        entries.forEach(entry => {
            if (!entry.isIntersecting) {
                return;
            } else {
                entry.target.classList.add('active');
            }
        });
    }, revealOptions);

    revealElements.forEach(el => {
        revealOnScroll.observe(el);
    });

    setTimeout(() => {
        revealElements.forEach(el => {
            const rect = el.getBoundingClientRect();
            if (rect.top < window.innerHeight) {
                el.classList.add('active');
            }
        });
    }, 100);

    // --- Form Submission Simulation ---
    // --- Contact Form Logic moved to js/main.js ---


    // --- Custom Select Dropdown logic to support scrolling ---
    const x = document.querySelectorAll(".custom-select-wrapper");
    for (let i = 0; i < x.length; i++) {
        const selElmnt = x[i].getElementsByTagName("select")[0];

        const selectedDiv = document.createElement("DIV");
        selectedDiv.setAttribute("class", "select-selected");
        selectedDiv.innerHTML = selElmnt.options[selElmnt.selectedIndex].innerHTML;
        x[i].appendChild(selectedDiv);

        const optionsDiv = document.createElement("DIV");
        optionsDiv.setAttribute("class", "select-items select-hide");

        for (let j = 1; j < selElmnt.options.length; j++) {
            const optionItem = document.createElement("DIV");
            optionItem.innerHTML = selElmnt.options[j].innerHTML;
            optionItem.addEventListener("click", function (e) {
                const s = this.parentNode.parentNode.getElementsByTagName("select")[0];
                const h = this.parentNode.previousSibling;
                for (let k = 0; k < s.options.length; k++) {
                    if (s.options[k].innerHTML == this.innerHTML) {
                        s.selectedIndex = k;
                        h.innerHTML = this.innerHTML;
                        const y = this.parentNode.getElementsByClassName("same-as-selected");
                        for (let l = 0; l < y.length; l++) {
                            y[l].removeAttribute("class");
                        }
                        this.setAttribute("class", "same-as-selected");
                        s.dispatchEvent(new Event('change', { bubbles: true }));
                        break;
                    }
                }
                h.click();
            });
            optionsDiv.appendChild(optionItem);
        }
        x[i].appendChild(optionsDiv);

        selectedDiv.addEventListener("click", function (e) {
            e.stopPropagation();
            closeAllSelect(this);
            this.nextElementSibling.classList.toggle("select-hide");
            this.classList.toggle("select-arrow-active");
        });
    }

    function closeAllSelect(elmnt) {
        const x = document.getElementsByClassName("select-items");
        const y = document.getElementsByClassName("select-selected");
        const arrNo = [];
        for (let i = 0; i < y.length; i++) {
            if (elmnt == y[i]) {
                arrNo.push(i);
            } else {
                y[i].classList.remove("select-arrow-active");
            }
        }
        for (let i = 0; i < x.length; i++) {
            if (arrNo.indexOf(i) === -1) {
                x[i].classList.add("select-hide");
            }
        }
    }

    document.addEventListener("click", closeAllSelect);

    // --- Accordion Logic ---
    const accordionHeaders = document.querySelectorAll('.accordion-header');
    
    accordionHeaders.forEach(header => {
        header.addEventListener('click', () => {
            const item = header.parentElement;
            const content = header.nextElementSibling;
            
            if (item.classList.contains('active')) {
                item.classList.remove('active');
                content.style.maxHeight = null;
            } else {
                item.classList.add('active');
                content.style.maxHeight = content.scrollHeight + 48 + "px"; 
            }
        });
    });

    // --- Apply Page URL Parameters ---
    if (window.location.pathname.includes('apply.html')) {
        const urlParams = new URLSearchParams(window.location.search);
        const course = urlParams.get('course');
        
        if (course) {
            const courseInput = document.getElementById('applyCourse');
            if (courseInput) {
                courseInput.value = course;
            }
        }
        
        const applyForm = document.getElementById('courseApplyForm');
        if (applyForm) {
            // Logic moved to js/main.js for Supabase integration
        }
    }

    // --- Register Page Logic ---
    if (window.location.pathname.includes('register.html') || document.getElementById('courseRegisterForm')) {
        // 1. Auto-select current year
        const currentYear = new Date().getFullYear().toString();
        const sessionSelect = document.getElementById('asession');
        if (sessionSelect) {
            for (let i = 0; i < sessionSelect.options.length; i++) {
                if (sessionSelect.options[i].value === currentYear) {
                    sessionSelect.selectedIndex = i;
                    break;
                }
            }
        }

        // 2. Auto-fill today's date
        const dojInput = document.getElementById('doj');
        if (dojInput) {
            const today = new Date().toISOString().split('T')[0];
            dojInput.value = today;
        }

        // 3. Title case formatting for specific inputs
        const titleCaseInputs = document.querySelectorAll('.title-case-input');
        titleCaseInputs.forEach(input => {
            input.addEventListener('input', function() {
                let start = this.selectionStart;
                let end = this.selectionEnd;
                this.value = this.value.replace(/\b\w/g, function(txt) {
                    return txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase();
                });
                this.setSelectionRange(start, end);
            });
        });

        // 4. Course selection, category & duration sync handled dynamically by js/registration.js
    }

    // --- Notice Auto-Scroll ---
    const noticeBody = document.querySelector('.notice-body');
    if (noticeBody) {
        let isHovering = false;

        noticeBody.addEventListener('mouseenter', () => {
            isHovering = true;
        });

        noticeBody.addEventListener('mouseleave', () => {
            isHovering = false;
        });

        // Auto scroll interval (20px per second)
        setInterval(() => {
            if (!isHovering) {
                noticeBody.scrollTop += 1;
                // If we reach the bottom, jump back to the top
                if (Math.ceil(noticeBody.scrollTop) + noticeBody.clientHeight >= noticeBody.scrollHeight) {
                    noticeBody.scrollTop = 0;
                }
            }
        }, 50);
    }

    // --- Video Popup ---
    const videoPopupOverlay = document.getElementById('videoPopup');
    const closeVideoPopupBtn = document.getElementById('closeVideoPopup');
    const popupVideo = document.getElementById('popupVideo');

    if (videoPopupOverlay && closeVideoPopupBtn) {
        // Show popup after a short delay
        setTimeout(() => {
            videoPopupOverlay.classList.add('show');
            if (popupVideo) {
                // Autoplay may be blocked by browsers depending on settings, but muted autoplay usually works
                popupVideo.play().catch(e => console.log('Autoplay prevented:', e));
            }
        }, 1000);

        const closeVideoPopup = () => {
            videoPopupOverlay.classList.remove('show');
            if (popupVideo) {
                popupVideo.pause(); // Pause the video so it doesn't keep playing in the background
            }
        };

        // Close popup on click of close button
        closeVideoPopupBtn.addEventListener('click', closeVideoPopup);

        // Close popup on click outside the content
        videoPopupOverlay.addEventListener('click', (e) => {
            if (e.target === videoPopupOverlay) {
                closeVideoPopup();
            }
        });
    }

});

// Redesigned Public Header Mobile Side Menu
document.addEventListener('DOMContentLoaded', () => {
    const toggleBtn = document.querySelector('.rd-menu-toggle');
    const navDrawer = document.querySelector('.rd-nav');
    if (!toggleBtn || !navDrawer) return;

    const backdrop = document.createElement('div');
    backdrop.className = 'rd-nav-backdrop';
    document.body.appendChild(backdrop);

    let closeBtn = navDrawer.querySelector('.rd-nav-close');
    if (!closeBtn) {
        closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'rd-nav-close';
        closeBtn.setAttribute('aria-label', 'Close menu');
        closeBtn.innerHTML = '&times;';
        navDrawer.insertBefore(closeBtn, navDrawer.firstChild);
    }

    const closeMenu = () => {
        navDrawer.classList.remove('active');
        backdrop.classList.remove('active');
        toggleBtn.setAttribute('aria-expanded', 'false');
    };

    const openMenu = () => {
        navDrawer.classList.add('active');
        backdrop.classList.add('active');
        toggleBtn.setAttribute('aria-expanded', 'true');
    };

    toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (navDrawer.classList.contains('active')) {
            closeMenu();
        } else {
            openMenu();
        }
    });

    closeBtn.addEventListener('click', closeMenu);
    backdrop.addEventListener('click', closeMenu);
    navDrawer.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', closeMenu);
    });
});

window.addEventListener('resize', () => {
    if (window.innerWidth > 820) {
        const navDrawer = document.querySelector('.rd-nav');
        const backdrop = document.querySelector('.rd-nav-backdrop');
        const toggleBtn = document.querySelector('.rd-menu-toggle');
        if (navDrawer) navDrawer.classList.remove('active');
        if (backdrop) backdrop.classList.remove('active');
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
    }
});



// Light / Dark Mode Toggle (persisted in localStorage)
document.addEventListener('DOMContentLoaded', () => {
    const toggleBtn = document.getElementById('rdThemeToggle');
    if (!toggleBtn) return;

    const syncIcon = () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const icon = toggleBtn.querySelector('i');
        if (icon) {
            icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
        }
        toggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    };

    syncIcon();

    toggleBtn.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (isDark) {
            document.documentElement.removeAttribute('data-theme');
            try { localStorage.setItem('rntech_theme', 'light'); } catch (e) {}
        } else {
            document.documentElement.setAttribute('data-theme', 'dark');
            try { localStorage.setItem('rntech_theme', 'dark'); } catch (e) {}
        }
        syncIcon();
    });
});

// Course Card Hover Border: 30 distinct shuffled colors, one per full lap, persists across flip
document.addEventListener('DOMContentLoaded', () => {
    const accordion = document.getElementById('public-courses-accordion');
    if (!accordion) return;

    const COLORS_30 = [
        '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4',
        '#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7',
        '#d946ef', '#ec4899', '#f43f5e', '#ef4444', '#f97316',
        '#f59e0b', '#eab308', '#65a30d', '#059669', '#0d9488',
        '#0284c7', '#2563eb', '#4f46e5', '#7c3aed', '#9333ea',
        '#c026d3', '#db2777', '#e11d48', '#ea580c', '#d97706'
    ];

    const shuffle = (arr) => {
        const copy = arr.slice();
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    };

    const cardDecks = new WeakMap();
    const nextColor = (card) => {
        let deck = cardDecks.get(card);
        if (!deck || deck.length === 0) {
            deck = shuffle(COLORS_30);
        }
        const color = deck.pop();
        cardDecks.set(card, deck);
        card.style.setProperty('--rd-hover-border-color', color);
    };

    accordion.addEventListener('mouseenter', (e) => {
        const card = e.target.closest('.course-flip-card');
        if (card && !card.style.getPropertyValue('--rd-hover-border-color')) {
            nextColor(card);
        }
    }, true);

    accordion.addEventListener('animationiteration', (e) => {
        if (e.animationName !== 'rdLimeBorderTravel') return;
        const card = e.target.closest('.course-flip-card');
        if (card) {
            nextColor(card);
        }
    });
});

// Mobile Side-Menu Scroll Lock & Same-Page Hash Navigation Fix
document.addEventListener('DOMContentLoaded', () => {
    const toggleBtn = document.querySelector('.rd-menu-toggle');
    const navDrawer = document.querySelector('.rd-nav');
    const backdrop = document.querySelector('.rd-nav-backdrop');
    if (!toggleBtn || !navDrawer || !backdrop) return;

    let lockedScrollY = 0;
    let isLocked = false;

    const lockScroll = () => {
        if (isLocked) return;
        lockedScrollY = window.scrollY || window.pageYOffset || 0;
        isLocked = true;
        document.body.classList.add('rd-menu-open');
        document.body.style.position = 'fixed';
        document.body.style.top = `-${lockedScrollY}px`;
        document.body.style.left = '0';
        document.body.style.right = '0';
        document.body.style.width = '100%';
    };

    const unlockScroll = () => {
        if (!isLocked) return;
        isLocked = false;
        document.body.classList.remove('rd-menu-open');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        window.scrollTo(0, lockedScrollY);
    };

    const observer = new MutationObserver(() => {
        if (navDrawer.classList.contains('active')) {
            lockScroll();
        } else {
            unlockScroll();
        }
    });
    observer.observe(navDrawer, { attributes: true, attributeFilter: ['class'] });

    navDrawer.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', (e) => {
            const href = link.getAttribute('href') || '';
            if (href.startsWith('#') && href.length > 1) {
                e.preventDefault();
                navDrawer.classList.remove('active');
                backdrop.classList.remove('active');
                toggleBtn.setAttribute('aria-expanded', 'false');
                unlockScroll();
                const target = document.querySelector(href);
                if (target) {
                    target.scrollIntoView({ behavior: 'smooth' });
                }
            }
        });
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 820 && isLocked) {
            unlockScroll();
        }
    });
});
