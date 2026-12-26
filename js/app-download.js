import { publicCache } from './publicCache.js';
import { appService } from './app-service.js';
import { getSupabase } from './supabase-client.js';
import { appScreenshotService } from './appScreenshotService.js';
import { downloadService } from './downloadService.js';
import { markdownRenderer } from './markdownRenderer.js';

export async function initAppDownloadSection() {
    const downloadSection = document.getElementById('app-download');
    if (!downloadSection) return;

    let currentRelease = null;
    let qrCodeInstance = null;

    const loadLatestRelease = async () => {
        try {
            console.log("Fetching latest app release...");
            currentRelease = (publicCache.read('public_app_release') || await appService.getLatestRelease().then(d => { if (d) publicCache.write('public_app_release', d); return d; }));

            if (currentRelease) {
                // Apply dynamic variables
                document.getElementById('app-version').textContent = currentRelease.version || 'v1.0.0';
                document.getElementById('app-size').textContent = currentRelease.apk_size || 'N/A';

                const updatedDate = new Date(currentRelease.updated_at || currentRelease.created_at);
                document.getElementById('app-last-updated').textContent = updatedDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

                document.getElementById('app-android-req').textContent = currentRelease.android_version || '8.0+';
                document.getElementById('app-downloads-count').textContent = (currentRelease.download_count || 0) + '+';

                // Update App Logo
                const logoEl = document.getElementById('dynamic-app-logo');
                if (logoEl) {
                    logoEl.src = currentRelease.app_logo_url ? currentRelease.app_logo_url : 'Favicon.jpg';
                }

                // Process Screenshots Array (JSONB column)
                let screenshots = currentRelease.screenshots || [];
                // Fallback for old data structure if JSONB array is empty but old columns exist
                if (!screenshots.length && currentRelease.screenshot_1_url) {
                    screenshots.push(currentRelease.screenshot_1_url);
                    if (currentRelease.screenshot_2_url) screenshots.push(currentRelease.screenshot_2_url);
                    if (currentRelease.screenshot_3_url) screenshots.push(currentRelease.screenshot_3_url);
                }

                buildCarousel(screenshots);

                // Update QR Code to point to the Smart Redirect Page
                const qrLink = new URL('download.html', window.location.href).href;
                updateQRCode(qrLink);

                // Release Notes
                if (currentRelease.release_notes && currentRelease.release_notes.trim() !== '') {
                    const rnSection = document.getElementById('indexReleaseNotesSection');
                    const rnText = document.getElementById('indexReleaseNotesText');
                    if (rnSection && rnText) {
                        const createdRaw = currentRelease.created_at || currentRelease.published_at || currentRelease.updated_at;
                        const createdMs = createdRaw ? new Date(createdRaw).getTime() : NaN;
                        const isWithin30Days = Number.isFinite(createdMs) && ((Date.now() - createdMs) <= 30 * 24 * 60 * 60 * 1000);

                        const lines = currentRelease.release_notes
                            .split(/\r?\n/)
                            .map((l) => l.trim())
                            .filter(Boolean);

                        const buildEntriesHtml = () => lines.map((line) => {
                            const hasComingSoon = /\(?\s*coming\s+soon\s*\)?/i.test(line);
                            let html = markdownRenderer.render(line).replace(/^<p>|<\/p>$/g, '');
                            if (hasComingSoon) {
                                html = html.replace(/\(?\s*coming\s+soon\s*\)?/ig, '<span class="rd-badge-coming">Coming Soon</span>');
                            } else if (isWithin30Days) {
                                html += ' <span class="rd-badge-new">New</span>';
                            }
                            return `<div class="rd-note-entry">${html}</div>`;
                        }).join('');

                        const entriesHtml = buildEntriesHtml();
                        rnText.innerHTML = entriesHtml;
                        rnText.classList.remove('is-scrolling');
                        rnSection.style.display = 'block';

                        requestAnimationFrame(() => {
                            if (rnText.scrollHeight > rnText.clientHeight + 2) {
                                rnText.innerHTML = `<div class="rd-notes-marquee">${entriesHtml}</div>`;
                                rnText.classList.add('is-scrolling');
                            }
                        });
                    }
                }
            }
        } catch (error) {
            console.error("Error fetching latest release:", error);
        }
    };

    function buildCarousel(screenshots) {
        const track = document.getElementById('public-screenshots-track');
        if (!track) return;

        track.innerHTML = '';

        if (screenshots.length === 0) {
            track.innerHTML = `
                <div style="display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; color: rgba(255,255,255,0.25); font-style: italic;">
                    <p style="font-size: 0.78rem; margin: 0;">No screenshots available</p>
                </div>
            `;
            return;
        }

        if (screenshots.length > 1) {
            appScreenshotService.cacheImages(screenshots.slice(1));
        }

        screenshots.forEach((url, index) => {
            const slide = document.createElement('div');
            slide.className = 'admin-screenshot-item';
            const img = document.createElement('img');
            img.src = url;
            img.alt = `Screenshot ${index + 1}`;
            slide.appendChild(img);
            track.appendChild(slide);
        });

        if (screenshots.length <= 1) return;

        let currentIndex = 0;
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
        if (reduced && reduced.matches) return;

        setInterval(() => {
            currentIndex = (currentIndex + 1) % screenshots.length;
            track.scrollTo({
                left: currentIndex * track.clientWidth,
                behavior: 'smooth'
            });
        }, 3000);
    }

    function initCarouselLogic(totalSlides) {
        if (totalSlides <= 1) return;

        let currentIndex = 0;
        let slideInterval;
        const items = document.querySelectorAll('.screenshot-item');
        const dots = document.querySelectorAll('.s-dot');
        const prevBtn = document.getElementById('carousel-prev');
        const nextBtn = document.getElementById('carousel-next');
        const mockup = document.querySelector('.android-mockup');

        function goToSlide(index) {
            items[currentIndex].classList.remove('active');
            dots[currentIndex].classList.remove('active');

            currentIndex = index;
            if (currentIndex < 0) currentIndex = totalSlides - 1;
            if (currentIndex >= totalSlides) currentIndex = 0;

            const nextSlide = items[currentIndex];
            nextSlide.classList.add('active');
            dots[currentIndex].classList.add('active');

            // Lazy load the image if needed
            const img = nextSlide.querySelector('img.lazy-screenshot');
            if (img && img.dataset.src) {
                img.src = img.dataset.src;
                img.removeAttribute('data-src');
                img.classList.remove('lazy-screenshot');
            }
        }

        function nextSlide() { goToSlide(currentIndex + 1); }
        function prevSlide() { goToSlide(currentIndex - 1); }

        function startAutoSlide() {
            stopAutoSlide();
            slideInterval = setInterval(nextSlide, 4000); // 4 seconds
        }

        function stopAutoSlide() {
            if (slideInterval) clearInterval(slideInterval);
        }

        // Event Listeners
        if (prevBtn) prevBtn.onclick = () => { prevSlide(); startAutoSlide(); };
        if (nextBtn) nextBtn.onclick = () => { nextSlide(); startAutoSlide(); };

        dots.forEach((dot, index) => {
            dot.onclick = () => { goToSlide(index); startAutoSlide(); };
        });

        if (mockup) {
            mockup.addEventListener('mouseenter', stopAutoSlide);
            mockup.addEventListener('mouseleave', startAutoSlide);

            // Swipe Support for mobile
            let touchStartX = 0;
            mockup.addEventListener('touchstart', e => touchStartX = e.changedTouches[0].screenX, { passive: true });
            mockup.addEventListener('touchend', e => {
                let touchEndX = e.changedTouches[0].screenX;
                if (touchStartX - touchEndX > 50) { nextSlide(); startAutoSlide(); } // Swipe left
                if (touchEndX - touchStartX > 50) { prevSlide(); startAutoSlide(); } // Swipe right
            }, { passive: true });
        }

        startAutoSlide();
    }

    function updateQRCode(link) {
        const qrContainer = document.getElementById('app-qr-code');
        if (!qrContainer || typeof QRCode === 'undefined') return;

        qrContainer.innerHTML = '';

        qrCodeInstance = new QRCode(qrContainer, {
            text: link || window.location.href,
            width: 120,
            height: 120,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.H
        });
    }

    // Initial Load
    await loadLatestRelease();

    // Setup Download Buttons
    const downloadBtns = document.querySelectorAll('.download-apk-btn, #download-apk-btn');
    downloadBtns.forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            if (currentRelease) {
                await downloadService.startDownload(btn, currentRelease);
            } else {
                alert("Download is currently unavailable. Please try again later.");
            }
        });
    });

    // Realtime Sync for App Releases
    const supabase = getSupabase();
    supabase.channel('public:app_releases')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_releases' }, (payload) => {
            console.log("Realtime App Release Sync Active", payload);
            loadLatestRelease();
        })
        .subscribe();

    // Modal logic for "How to Install"
    const installBtn = document.getElementById('how-to-install-btn');
    const modal = document.getElementById('install-guide-modal');
    const closeModal = document.getElementById('close-install-modal');

    if (installBtn && modal) {
        installBtn.addEventListener('click', () => {
            modal.style.display = 'flex';
            setTimeout(() => modal.classList.add('show'), 10);
        });
        closeModal.addEventListener('click', () => {
            modal.classList.remove('show');
            setTimeout(() => modal.style.display = 'none', 300);
        });
        window.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('show');
                setTimeout(() => modal.style.display = 'none', 300);
            }
        });
    }

    // QR Code Enlarge
    const qrEnlargeBtn = document.getElementById('qr-enlarge-btn');
    if (qrEnlargeBtn) {
        qrEnlargeBtn.addEventListener('click', () => {
            const canvas = document.querySelector('#app-qr-code canvas');
            if (canvas) {
                const url = canvas.toDataURL("image/png");
                const w = window.open('about:blank');
                w.document.write(`<img src="${url}" style="width: 300px; height: 300px; display:block; margin: 50px auto;">`);
            }
        });
    }
}
