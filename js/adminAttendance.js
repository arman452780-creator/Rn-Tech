import {
    isFirebaseConfigured,
    signInWithGoogle,
    signOutAttendance,
    subscribeAttendanceAuth,
    verifyCentralAdminAccess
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

async function handleAuthUser(user) {
    if (!user) {
        if (authStatusText) authStatusText.textContent = '';
        showOnly(signInCard);
        return;
    }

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

    subscribeAttendanceAuth((user) => {
        handleAuthUser(user).catch((err) => {
            console.error('Auth state verification error:', err);
            showOnly(signInCard);
        });
    });
}

init();
