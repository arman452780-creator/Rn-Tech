(function () {
    if (!document.getElementById('v8-svg-sprite')) {
        const sprite = document.createElement('div');
        sprite.id = 'v8-svg-sprite';
        sprite.style.display = 'none';
        sprite.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">
            <symbol id="dash" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></symbol>
            <symbol id="students" viewBox="0 0 24 24"><path d="M3 8l9-5 9 5-9 5-9-5zM6 10v5c3 4 9 4 12 0v-5M21 8v7"/></symbol>
            <symbol id="book" viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h5v16H6a2 2 0 0 0-2 2V5zm16 0a2 2 0 0 0-2-2h-7v16h7a2 2 0 0 1 2 2V5z"/></symbol>
            <symbol id="notice" viewBox="0 0 24 24"><path d="M3 10v4h4l12 5V5L7 10H3zm4 4 2 6h3l-2-5M22 9v6"/></symbol>
            <symbol id="cal" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M8 14h2m4 0h2m-8 4h2"/></symbol>
            <symbol id="image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="2"/><path d="m3 17 5-5 4 4 4-6 5 6"/></symbol>
            <symbol id="message" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></symbol>
            <symbol id="phone" viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/></symbol>
            <symbol id="pdf" viewBox="0 0 24 24"><path d="M6 2h9l5 5v15H6zM15 2v6h5M9 13h8m-8 4h6"/></symbol>
            <symbol id="shield" viewBox="0 0 24 24"><path d="M12 2l8 3v7c0 5-8 10-8 10S4 17 4 12V5l8-3zM9 12l2 2 4-5"/></symbol>
            <symbol id="svg-logout" viewBox="0 0 24 24"><path d="M10 3H4v18h6M9 12h12m-4-4 4 4-4 4"/></symbol>
            <symbol id="svg-search" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></symbol>
            <symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></symbol>
            <symbol id="svg-menu" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></symbol>
        </svg>`;
        document.body.prepend(sprite);
    }

    // Institute Payments: new navigation entry, without changing the existing drawer.
    const attendanceLink = document.querySelector('#sidebar a[href="admin-attendance.html"]');
    if (attendanceLink && !document.querySelector('#sidebar a[href="admin-institute-payments.html"]')) {
        const link = document.createElement('a');
        link.href = 'admin-institute-payments.html';
        link.className = 'nav';
        link.innerHTML = '<svg><use href="#pdf"/></svg>Institute Payments';
        if (location.pathname.split('/').pop() === 'admin-institute-payments.html') {
            link.classList.add('active');
            link.setAttribute('aria-current','page');
        }
        attendanceLink.after(link);
    }

    const scrollActiveNavIntoView = () => {
        const navBody = document.querySelector('#sidebar .nav-body');
        if (!navBody) return;
        const currentFile = (window.location.pathname.split('/').pop() || 'admin-dashboard.html').toLowerCase();
        let activeItem = navBody.querySelector('.nav.active');
        if (!activeItem) {
            activeItem = [...navBody.querySelectorAll('.nav[href]')].find(a =>
                (a.getAttribute('href') || '').split('/').pop().toLowerCase() === currentFile
            );
        }
        if (!activeItem) return;
        const bodyRect = navBody.getBoundingClientRect();
        const itemRect = activeItem.getBoundingClientRect();
        if (itemRect.top < bodyRect.top) {
            navBody.scrollTop -= (bodyRect.top - itemRect.top) + 6;
        } else if (itemRect.bottom > bodyRect.bottom) {
            navBody.scrollTop += (itemRect.bottom - bodyRect.bottom) + 6;
        }
    };

    const menuBtn = document.getElementById('menu');
    const sidebar = document.getElementById('sidebar');
    const shade = document.getElementById('shade');
    if (menuBtn && sidebar && shade) {
        menuBtn.addEventListener('click', () => {
            const isOpen = sidebar.classList.toggle('open');
            shade.classList.toggle('open');
            if (isOpen) {
                requestAnimationFrame(scrollActiveNavIntoView);
            }
        });
        shade.addEventListener('click', () => {
            sidebar.classList.remove('open');
            shade.classList.remove('open');
        });
    }

    requestAnimationFrame(scrollActiveNavIntoView);

    const topDate = document.getElementById('topDate');
    if (topDate) {
        const now = new Date();
        topDate.innerHTML = `<svg><use href="#cal"/></svg> ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
    }
})();
