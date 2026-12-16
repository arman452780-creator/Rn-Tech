// Dedicated Firebase client for Attendance Admin (separate from Supabase website auth & data).
// Replace the placeholder values below with your attendance app's Firebase Web App config
// from Firebase Console -> Project Settings -> General -> Your apps.

import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
    getFirestore,
    doc,
    getDoc
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

export const ATTENDANCE_FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBZ2YxzfGaaMBROHI2IZhf4wPeay4iRL0g',
    authDomain: 'attendance-app-22f96.firebaseapp.com',
    projectId: 'attendance-app-22f96',
    storageBucket: 'attendance-app-22f96.firebasestorage.app',
    messagingSenderId: '449082162049',
    appId: '1:449082162049:web:a13d1c0629c6b05c660680',
    measurementId: 'G-GN091EX69N'
};

export function isFirebaseConfigured() {
    return Boolean(
        ATTENDANCE_FIREBASE_CONFIG.apiKey &&
        !ATTENDANCE_FIREBASE_CONFIG.apiKey.startsWith('YOUR_') &&
        ATTENDANCE_FIREBASE_CONFIG.projectId &&
        !ATTENDANCE_FIREBASE_CONFIG.projectId.startsWith('YOUR_') &&
        ATTENDANCE_FIREBASE_CONFIG.appId &&
        !ATTENDANCE_FIREBASE_CONFIG.appId.startsWith('YOUR_')
    );
}

let firebaseApp = null;
let firebaseAuth = null;
let firebaseDb = null;

function ensureInitialized() {
    if (!isFirebaseConfigured()) {
        throw new Error('Firebase Web App config is not set in js/attendanceFirebase.js');
    }
    if (!firebaseApp) {
        const existing = getApps().find((a) => a.name === 'attendance-admin');
        firebaseApp = existing || initializeApp(ATTENDANCE_FIREBASE_CONFIG, 'attendance-admin');
        firebaseAuth = getAuth(firebaseApp);
        firebaseDb = getFirestore(firebaseApp);
    }
    return { app: firebaseApp, auth: firebaseAuth, db: firebaseDb };
}

export async function signInWithGoogle() {
    const { auth } = ensureInitialized();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    return result.user;
}

export async function signOutAttendance() {
    if (!isFirebaseConfigured()) return;
    const { auth } = ensureInitialized();
    await signOut(auth);
}

export function subscribeAttendanceAuth(callback) {
    const { auth } = ensureInitialized();
    return onAuthStateChanged(auth, callback);
}

/**
 * Verifies that the signed-in Firebase UID is explicitly authorized
 * in Firestore `central_admins/{uid}` (enforced by Firestore rules as well).
 */
export async function verifyCentralAdminAccess(uid) {
    if (!uid) return { authorized: false, reason: 'missing_uid' };
    const { db } = ensureInitialized();
    try {
        const adminRef = doc(db, 'central_admins', uid);
        const snap = await getDoc(adminRef);
        if (!snap.exists()) {
            return { authorized: false, reason: 'not_listed' };
        }
        const data = snap.data() || {};
        if (data.active === false) {
            return { authorized: false, reason: 'inactive' };
        }
        return { authorized: true, profile: data };
    } catch (err) {
        // Firestore rules return permission-denied when UID is not in central_admins
        return { authorized: false, reason: err?.code || 'permission_denied' };
    }
}
