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
    getDoc,
    setDoc,
    collection,
    getDocs,
    query,
    where,
    orderBy,
    runTransaction,
    serverTimestamp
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

const INSTITUTE_CODE_REGEX = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

export function normalizeInstituteCode(rawCode) {
    return String(rawCode ?? '').trim().toUpperCase();
}

export function isValidInstituteCode(code) {
    return typeof code === 'string' && code.length >= 2 && code.length <= 20 && INSTITUTE_CODE_REGEX.test(code);
}

export async function listStudentsByInstitute(instituteId) {
    const { db } = ensureInitialized();
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId) return [];
    const q = query(
        collection(db, 'users'),
        where('role', '==', 'student'),
        where('instituteId', '==', cleanId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listInstitutes() {
    const { db } = ensureInitialized();
    const q = query(collection(db, 'institutes'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listTeachers() {
    const { db } = ensureInitialized();
    const [dirSnap, assignSnap] = await Promise.all([
        getDocs(collection(db, 'teacher_directory')),
        getDocs(collection(db, 'teacher_assignments'))
    ]);
    const assignmentsByTeacher = new Map();
    assignSnap.docs.forEach((d) => {
        assignmentsByTeacher.set(d.id, d.data());
    });
    return dirSnap.docs.map((d) => {
        const assignment = assignmentsByTeacher.get(d.id);
        return {
            id: d.id,
            ...d.data(),
            instituteId: assignment?.instituteId || null
        };
    });
}

export async function assignTeacherToInstitute({ teacherId, instituteId }) {
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) {
        throw new Error('You must be signed in as Central Admin.');
    }
    const cleanTeacherId = String(teacherId ?? '').trim();
    const cleanInstituteId = String(instituteId ?? '').trim();
    if (!cleanTeacherId || !cleanInstituteId) {
        throw new Error('Both teacher and institute are required.');
    }
    await setDoc(doc(db, 'teacher_assignments', cleanTeacherId), {
        teacherId: cleanTeacherId,
        instituteId: cleanInstituteId,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid
    });
    return { teacherId: cleanTeacherId, instituteId: cleanInstituteId };
}

export async function linkTeacherByUid({ uid, name, email }) {
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) {
        throw new Error('You must be signed in as Central Admin.');
    }

    const cleanUid = String(uid ?? '').trim();
    const cleanName = String(name ?? '').trim();
    const cleanEmail = String(email ?? '').trim().toLowerCase();

    if (!cleanUid || cleanUid.length < 6 || cleanUid.length > 128 || cleanUid.includes('/')) {
        throw new Error('Valid Firebase UID is required.');
    }
    if (cleanName.length < 2 || cleanName.length > 120) {
        throw new Error('Teacher name must be between 2 and 120 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Valid teacher email is required.');
    }

    const userRef = doc(db, 'users', cleanUid);
    const dirRef = doc(db, 'teacher_directory', cleanUid);

    await runTransaction(db, async (tx) => {
        const [existingUser, existingDir] = await Promise.all([
            tx.get(userRef),
            tx.get(dirRef)
        ]);
        if (existingUser.exists()) {
            const uData = existingUser.data() || {};
            const role = String(uData.role || '').trim().toLowerCase();
            if (role !== 'teacher') {
                throw new Error(`UID "${cleanUid}" belongs to a non-Teacher profile (role: ${role || 'unknown'}).`);
            }
            if (!existingDir.exists()) {
                tx.set(dirRef, {
                    uid: cleanUid,
                    name: String(uData.name || cleanName).trim(),
                    email: String(uData.email || cleanEmail).trim().toLowerCase(),
                    role: 'teacher',
                    instituteId: uData.instituteId || null,
                    createdAt: serverTimestamp(),
                    createdBy: currentUser.uid
                });
            }
            return;
        }
        if (existingDir.exists()) {
            return;
        }

        tx.set(userRef, {
            uid: cleanUid,
            name: cleanName,
            email: cleanEmail,
            role: 'teacher',
            active: true,
            createdAt: serverTimestamp(),
            createdBy: currentUser.uid
        });

        tx.set(dirRef, {
            name: cleanName,
            email: cleanEmail,
            active: true,
            createdAt: serverTimestamp(),
            createdBy: currentUser.uid
        });
    });

    return { uid: cleanUid, name: cleanName, email: cleanEmail };
}

export async function createInstitute({ name, code, joinCode }) {
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) {
        throw new Error('You must be signed in as Central Admin.');
    }

    const cleanName = String(name ?? '').trim();
    if (cleanName.length < 2 || cleanName.length > 120) {
        throw new Error('Institute name must be between 2 and 120 characters.');
    }

    const normalizedCode = normalizeInstituteCode(code);
    if (!isValidInstituteCode(normalizedCode)) {
        throw new Error('Institute code must be 2–20 uppercase letters/digits with optional hyphens (e.g. RN01, MAIN-01).');
    }

    const normalizedJoinCode = normalizeInstituteCode(joinCode);
    if (!isValidInstituteCode(normalizedJoinCode)) {
        throw new Error('Join code must be 2–20 uppercase letters/digits with optional hyphens (e.g. JOIN-C-99).');
    }

    const instituteRef = doc(collection(db, 'institutes'));
    const codeRef = doc(db, 'institute_codes', normalizedCode);
    const publicRef = doc(db, 'public_institutes', instituteRef.id);
    const joinCodeRef = doc(db, 'institutes', instituteRef.id, 'joinCodes', normalizedJoinCode);
    const joinMetaRef = doc(db, 'institute_join_meta', instituteRef.id);

    await runTransaction(db, async (tx) => {
        const existingCode = await tx.get(codeRef);
        if (existingCode.exists()) {
            throw new Error(`Institute code "${normalizedCode}" already exists.`);
        }

        tx.set(instituteRef, {
            name: cleanName,
            code: normalizedCode,
            normalizedCode,
            active: true,
            createdAt: serverTimestamp(),
            createdBy: currentUser.uid
        });

        tx.set(codeRef, {
            instituteId: instituteRef.id,
            createdAt: serverTimestamp(),
            createdBy: currentUser.uid
        });

        tx.set(publicRef, {
            name: cleanName,
            active: true,
            updatedAt: serverTimestamp()
        });

        tx.set(joinCodeRef, {
            instituteId: instituteRef.id,
            active: true,
            createdAt: serverTimestamp(),
            createdBy: currentUser.uid
        });

        tx.set(joinMetaRef, {
            instituteId: instituteRef.id,
            joinCode: normalizedJoinCode,
            active: true,
            createdAt: serverTimestamp(),
            createdBy: currentUser.uid
        });
    });

    return {
        id: instituteRef.id,
        name: cleanName,
        code: normalizedCode,
        normalizedCode,
        active: true,
        createdBy: currentUser.uid
    };
}

export async function getInstituteJoinCode(instituteId) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId) return { available: false, joinCode: null };
    const { db } = ensureInitialized();
    const snap = await getDoc(doc(db, 'institute_join_meta', cleanId));
    if (!snap.exists()) return { available: false, joinCode: null };
    const data = snap.data() || {};
    const code = typeof data.joinCode === 'string' ? data.joinCode.trim() : '';
    return code ? { available: true, joinCode: code } : { available: false, joinCode: null };
}

export async function unassignTeacherFromInstitute(teacherUid) {
    const cleanUid = String(teacherUid ?? '').trim();
    if (!cleanUid) throw new Error('Teacher UID is required.');
    const { db } = ensureInitialized();
    const assignRef = doc(db, 'teacher_assignments', cleanUid);
    const dirRef = doc(db, 'teacher_directory', cleanUid);
    const userRef = doc(db, 'users', cleanUid);

    await runTransaction(db, async (tx) => {
        const [dirSnap, userSnap] = await Promise.all([tx.get(dirRef), tx.get(userRef)]);
        tx.delete(assignRef);
        if (dirSnap.exists()) {
            tx.update(dirRef, { instituteId: null, updatedAt: serverTimestamp() });
        }
        if (userSnap.exists()) {
            tx.update(userRef, { instituteId: null, updatedAt: serverTimestamp() });
        }
    });
}
