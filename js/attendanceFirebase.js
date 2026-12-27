// Dedicated Firebase client for Attendance Admin (separate from Supabase website auth & data).
// Replace the placeholder values below with your attendance app's Firebase Web App config
// from Firebase Console -> Project Settings -> General -> Your apps.

import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged,
    connectAuthEmulator,
    signInWithEmailAndPassword
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    writeBatch,
    collection,
    getDocs,
    query,
    where,
    orderBy,
    runTransaction,
    serverTimestamp,
    connectFirestoreEmulator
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

export function ensureInitialized() {
    if (!isFirebaseConfigured()) {
        throw new Error('Firebase Web App config is not set in js/attendanceFirebase.js');
    }
    if (!firebaseApp) {
        const existing = getApps().find((a) => a.name === 'attendance-admin');
        firebaseApp = existing || initializeApp(ATTENDANCE_FIREBASE_CONFIG, 'attendance-admin');
        firebaseAuth = getAuth(firebaseApp);
        firebaseDb = getFirestore(firebaseApp);
        const isLocal = typeof location !== 'undefined' && (location.hostname === '127.0.0.1' || location.hostname === 'localhost');
        const hasParam = typeof location.search === 'string' && new URLSearchParams(location.search).get('emulator') === '1';
        if (isLocal && hasParam && typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('rnUseFirebaseEmulator', '1');
        }
        const useEmu = isLocal && (hasParam || (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('rnUseFirebaseEmulator') === '1'));
        if (useEmu) {
            connectAuthEmulator(firebaseAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
            connectFirestoreEmulator(firebaseDb, '127.0.0.1', 8080);
        }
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
    const serviceStatusRef = doc(db, 'institutes', instituteRef.id, 'settings', 'serviceStatus');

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

        tx.set(serviceStatusRef, {
            active: true,
            billingSuspended: false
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

export const DISPLAY_NAME_FONTS = new Set(['original', 'modern', 'bold', 'italic', 'serif', 'mono', 'rounded', 'condensed', 'wide', 'elegant']);
export const DISPLAY_NAME_STYLES = new Set(['classic', 'gradient', 'soft', 'pulse', 'neon', 'wave', 'float', 'underline', 'glint', 'breathe', 'static']);
export const DISPLAY_NAME_FX = new Set(['none', 'electric', 'neon', 'halo', 'holo', 'depth', 'chrome', 'frost', 'outline', 'emboss', 'spark', 'shadow']);
export const DISPLAY_NAME_DEFAULTS = {
    c1: '#7856ef',
    c2: '#ffffff',
    c3: '#326cff',
    style: 'classic',
    style2: 'static',
    font1: 'original',
    font2: 'original',
    fx1: 'none',
    fx2: 'none',
    ec1: '#38c7ff',
    ec2: '#ff4ecb'
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function validateDisplayNamePayload(raw) {
    const p1 = String(raw?.p1 ?? '').trim();
    const p2 = String(raw?.p2 ?? '').trim();
    if (!p1 && !p2) {
        throw new Error('Enter at least one display name part.');
    }
    const normHex = (val, fallback) => {
        const s = String(val ?? '').trim();
        return HEX_COLOR_RE.test(s) ? s.toLowerCase() : fallback;
    };
    const normEnum = (val, set) => {
        const s = String(val ?? '').trim();
        if (!set.has(s)) throw new Error('Invalid display name preset: ' + s);
        return s;
    };
    return {
        p1,
        p2,
        c1: HEX_COLOR_RE.test(String(raw?.c1 ?? '').trim()) ? String(raw.c1).trim().toLowerCase() : (() => { throw new Error('Invalid Part 1 color.'); })(),
        c2: HEX_COLOR_RE.test(String(raw?.c2 ?? '').trim()) ? String(raw.c2).trim().toLowerCase() : (() => { throw new Error('Invalid Part 2 color.'); })(),
        c3: HEX_COLOR_RE.test(String(raw?.c3 ?? '').trim()) ? String(raw.c3).trim().toLowerCase() : (() => { throw new Error('Invalid underline color.'); })(),
        ec1: normHex(raw?.ec1, DISPLAY_NAME_DEFAULTS.ec1),
        ec2: normHex(raw?.ec2, DISPLAY_NAME_DEFAULTS.ec2),
        font1: normEnum(raw?.font1 ?? 'original', DISPLAY_NAME_FONTS),
        font2: normEnum(raw?.font2 ?? 'original', DISPLAY_NAME_FONTS),
        style: normEnum(raw?.style ?? 'classic', DISPLAY_NAME_STYLES),
        style2: normEnum(raw?.style2 ?? 'static', DISPLAY_NAME_STYLES),
        fx1: normEnum(raw?.fx1 ?? 'none', DISPLAY_NAME_FX),
        fx2: normEnum(raw?.fx2 ?? 'none', DISPLAY_NAME_FX)
    };
}

export async function getInstituteDisplayName(instituteId) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId) return null;
    const { db } = ensureInitialized();
    try {
        const snap = await getDoc(doc(db, 'institutes', cleanId, 'settings', 'displayName'));
        return snap.exists() ? snap.data() : null;
    } catch (_) {
        return null;
    }
}

export async function saveInstituteDisplayName(instituteId, rawPayload) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId) throw new Error('Missing institute ID.');
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const clean = validateDisplayNamePayload(rawPayload);
    await setDoc(doc(db, 'institutes', cleanId, 'settings', 'displayName'), {
        ...clean,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid
    });
    return clean;
}

export async function updateInstituteName({ instituteId, name }) {
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const cleanId = String(instituteId ?? '').trim();
    const cleanName = String(name ?? '').trim();
    if (!cleanId) throw new Error('Institute ID is required.');
    if (cleanName.length < 2 || cleanName.length > 120) {
        throw new Error('Institute name must be between 2 and 120 characters.');
    }
    const batch = writeBatch(db);
    batch.update(doc(db, 'institutes', cleanId), {
        name: cleanName,
        updatedAt: serverTimestamp()
    });
    batch.update(doc(db, 'public_institutes', cleanId), {
        name: cleanName,
        updatedAt: serverTimestamp()
    });
    await batch.commit();
    return { id: cleanId, name: cleanName };
}

export async function listSignupCourses() {
    const { db } = ensureInitialized();
    const snap = await getDocs(collection(db, 'signup_courses'));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function createSignupCourse({ name }) {
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const cleanName = String(name ?? '').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
        throw new Error('Course name must be between 2 and 80 characters.');
    }
    const normalizedName = cleanName.toUpperCase();
    const existing = await listSignupCourses();
    if (existing.some((c) => c.active !== false && String(c.normalizedName || c.name || '').trim().toUpperCase() === normalizedName)) {
        throw new Error(`Course "${cleanName}" already exists.`);
    }
    const courseRef = doc(collection(db, 'signup_courses'));
    await setDoc(courseRef, {
        name: cleanName,
        normalizedName,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    });
    return { id: courseRef.id, name: cleanName, normalizedName, active: true };
}

export async function updateSignupCourse({ courseId, name }) {
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const cleanId = String(courseId ?? '').trim();
    const cleanName = String(name ?? '').trim();
    if (!cleanId || cleanName.length < 2 || cleanName.length > 80) {
        throw new Error('Valid course ID and name (2–80 chars) are required.');
    }
    const normalizedName = cleanName.toUpperCase();
    const existing = await listSignupCourses();
    if (existing.some((c) => c.id !== cleanId && c.active !== false && String(c.normalizedName || c.name || '').trim().toUpperCase() === normalizedName)) {
        throw new Error(`Course "${cleanName}" already exists.`);
    }
    await updateDoc(doc(db, 'signup_courses', cleanId), {
        name: cleanName,
        normalizedName,
        updatedAt: serverTimestamp()
    });
    return { id: cleanId, name: cleanName, normalizedName };
}

export async function archiveSignupCourse(courseId) {
    const { auth, db } = ensureInitialized();
    const currentUser = auth.currentUser;
    if (!currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const cleanId = String(courseId ?? '').trim();
    if (!cleanId) throw new Error('Course ID is required.');
    await updateDoc(doc(db, 'signup_courses', cleanId), {
        active: false,
        updatedAt: serverTimestamp()
    });
    return { id: cleanId, active: false };
}

export async function listInstituteCourses(instituteId) {
    const { db } = ensureInitialized();
    const cleanInstId = String(instituteId ?? '').trim();
    if (!cleanInstId) return [];
    const snap = await getDocs(collection(db, 'institutes', cleanInstId, 'courses'));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function createInstituteCourse({ instituteId, name }) {
    const { auth, db } = ensureInitialized();
    if (!auth.currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const cleanInstId = String(instituteId ?? '').trim();
    const cleanName = String(name ?? '').trim();
    if (!cleanInstId) throw new Error('Institute ID is required.');
    if (cleanName.length < 2 || cleanName.length > 80) {
        throw new Error('Course name must be between 2 and 80 characters.');
    }
    const normalizedName = cleanName.toUpperCase();
    const existing = await listInstituteCourses(cleanInstId);
    if (existing.some((c) => c.active !== false && String(c.normalizedName || c.name || '').trim().toUpperCase() === normalizedName)) {
        throw new Error(`Course "${cleanName}" already exists in this institute.`);
    }
    const courseRef = doc(collection(db, 'institutes', cleanInstId, 'courses'));
    await setDoc(courseRef, {
        name: cleanName,
        normalizedName,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    });
    return { id: courseRef.id, name: cleanName, normalizedName, active: true };
}

export async function updateInstituteCourse({ instituteId, courseId, name }) {
    const { auth, db } = ensureInitialized();
    if (!auth.currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const cleanInstId = String(instituteId ?? '').trim();
    const cleanId = String(courseId ?? '').trim();
    const cleanName = String(name ?? '').trim();
    if (!cleanInstId || !cleanId || cleanName.length < 2 || cleanName.length > 80) {
        throw new Error('Valid institute, course ID, and name (2–80 chars) are required.');
    }
    const normalizedName = cleanName.toUpperCase();
    const existing = await listInstituteCourses(cleanInstId);
    if (existing.some((c) => c.id !== cleanId && c.active !== false && String(c.normalizedName || c.name || '').trim().toUpperCase() === normalizedName)) {
        throw new Error(`Course "${cleanName}" already exists in this institute.`);
    }
    await updateDoc(doc(db, 'institutes', cleanInstId, 'courses', cleanId), {
        name: cleanName,
        normalizedName,
        updatedAt: serverTimestamp()
    });
    return { id: cleanId, name: cleanName, normalizedName };
}

export async function archiveInstituteCourse({ instituteId, courseId }) {
    const { auth, db } = ensureInitialized();
    if (!auth.currentUser?.uid) throw new Error('You must be signed in as Central Admin.');
    const cleanInstId = String(instituteId ?? '').trim();
    const cleanId = String(courseId ?? '').trim();
    if (!cleanInstId || !cleanId) throw new Error('Institute ID and Course ID are required.');
    await updateDoc(doc(db, 'institutes', cleanInstId, 'courses', cleanId), {
        active: false,
        updatedAt: serverTimestamp()
    });
    return { id: cleanId, active: false };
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

// ============================================================================
// INSTITUTE BILLING, RECEIPTS, SUSPENSION & PDF DESIGNER SETTINGS (SPARK SAFE)
// ============================================================================

function toIsoDateOnly(ts) {
    if (!ts) return null;
    try {
        const d = typeof ts.toDate === 'function' ? ts.toDate() : (ts instanceof Date ? ts : new Date(ts));
        if (isNaN(d.getTime())) return null;
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
    } catch (_) {
        return null;
    }
}

export async function listInstituteBillingData() {
    const { db } = ensureInitialized();
    const [instRows, teacherRows] = await Promise.all([
        listInstitutes(),
        listTeachers()
    ]);

    const firstAssignByInst = new Map();
    const teachers = (teacherRows || []).map(t => {
        const instId = t.instituteId || '';
        const assignedIso = toIsoDateOnly(t.assignedAt || t.updatedAt || t.createdAt);
        if (instId && assignedIso) {
            const prev = firstAssignByInst.get(instId);
            if (!prev || assignedIso < prev) firstAssignByInst.set(instId, assignedIso);
        }
        return {
            id: t.id || t.uid || '',
            name: t.name || t.displayName || t.email || 'Teacher',
            email: t.email || '',
            instituteId: instId,
            joined: toIsoDateOnly(t.createdAt),
            assigned: assignedIso
        };
    });

    const billingByInst = new Map();
    try {
        const billSnap = await getDocs(collection(db, 'institute_billing'));
        billSnap.forEach(d => billingByInst.set(d.id, { id: d.id, ...d.data() }));
    } catch (billErr) {
        console.warn('Optional institute_billing read failed:', billErr);
    }

    const institutes = (instRows || []).map(data => {
        const instId = data.id;
        const b = billingByInst.get(instId) || {};
        const assignedCount = teachers.filter(t => t.instituteId === instId).length;
        const activatedOn = b.activatedOn || firstAssignByInst.get(instId) || null;
        return {
            id: instId,
            name: data.name || 'Unnamed Institute',
            code: data.code || instId.slice(0, 6).toUpperCase(),
            active: data.active !== false && (assignedCount > 0 || !!activatedOn),
            registeredOn: toIsoDateOnly(data.createdAt),
            billingSuspended: data.billingSuspended === true || b.suspended === true,
            billing: {
                rate: Number(b.rate || 0),
                dueDay: b.dueDay || null,
                registeredOn: toIsoDateOnly(data.createdAt),
                activatedOn,
                active: data.active !== false && (assignedCount > 0 || !!activatedOn),
                suspended: data.billingSuspended === true || b.suspended === true,
                annual: (b.annual && typeof b.annual === 'object') ? b.annual : null,
                pendingAnnual: (b.pendingAnnual && typeof b.pendingAnnual === 'object') ? b.pendingAnnual : (Number(b.pendingAnnual || 0) || null),
                months: b.months || {},
                events: Array.isArray(b.events) ? b.events : [],
                adminContact: b.adminContact || ''
            }
        };
    });

    return { institutes, teachers };
}

export async function saveInstituteBillingConfig(instituteId, { rate, planType, dueDay, adminContact = '', annualStart = '', annualTotal = 0 }) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId) throw new Error('Institute ID is required.');
    const { db, auth } = ensureInitialized();
    const billRef = doc(db, 'institute_billing', cleanId);
    const nowIso = toIsoDateOnly(new Date());

    let annualObj = null;
    if (planType === 'yearly' && annualStart) {
        const [sy, sm] = annualStart.split('-').map(Number);
        const months = Array.from({ length: 12 }, (_, k) => new Date(Date.UTC(sy, sm - 1 + k, 1)).toISOString().slice(0, 7));
        annualObj = {
            start: months[0],
            end: months[11],
            months,
            total: Number(annualTotal || Number(rate || 0) * 12),
            monthly: Number(rate || 0)
        };
    }

    await runTransaction(db, async (tx) => {
        const snap = await tx.get(billRef);
        const prev = snap.exists() ? snap.data() : {};
        const events = Array.isArray(prev.events) ? [...prev.events] : [];
        events.unshift({
            date: nowIso,
            action: 'Billing configured',
            reason: `${planType === 'yearly' ? `Yearly (${annualObj?.start || ''}–${annualObj?.end || ''})` : 'Monthly'} plan · ₹${Number(rate || 0)}`,
            by: auth.currentUser?.email || auth.currentUser?.uid || 'Admin'
        });
        tx.set(billRef, {
            ...prev,
            rate: Number(rate || 0),
            annual: planType === 'yearly' ? annualObj : null,
            pendingAnnual: planType === 'yearly' && !annualObj ? Number(annualTotal || Number(rate || 0) * 12) : null,
            dueDay: Number(dueDay || 10),
            adminContact: String(adminContact || prev.adminContact || ''),
            events: events.slice(0, 100),
            updatedAt: serverTimestamp()
        }, { merge: true });
    });
}

export async function markInstitutePaymentReceived(instituteId, { month, amount, note = '', isAnnualFull = false }) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId || !month) throw new Error('Institute ID and month are required.');
    const { db, auth } = ensureInitialized();
    const billRef = doc(db, 'institute_billing', cleanId);
    const nowIso = toIsoDateOnly(new Date());

    await runTransaction(db, async (tx) => {
        const snap = await tx.get(billRef);
        const prev = snap.exists() ? snap.data() : {};
        const months = { ...(prev.months || {}) };
        if (months[month]?.paid && !isAnnualFull) {
            throw new Error(`Payment for ${month} is already marked as received.`);
        }
        months[month] = {
            amount: Number(amount || 0),
            paid: true,
            received: nowIso,
            note: String(note || (isAnnualFull ? 'Annual full payment' : 'Payment received'))
        };
        const events = Array.isArray(prev.events) ? [...prev.events] : [];
        events.unshift({
            date: nowIso,
            action: isAnnualFull ? 'Annual full payment received' : `Payment received (${month})`,
            reason: `₹${Number(amount || 0)}${note ? ' · ' + note : ''}`,
            by: auth.currentUser?.email || auth.currentUser?.uid || 'Admin'
        });
        tx.set(billRef, {
            ...prev,
            months,
            events: events.slice(0, 100),
            updatedAt: serverTimestamp()
        }, { merge: true });
    });
}

export async function recordInstitutePaymentCorrection(instituteId, { month, amount, paid, reason }) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId || !month || !reason) throw new Error('Institute ID, month, and correction reason are required.');
    const { db, auth } = ensureInitialized();
    const billRef = doc(db, 'institute_billing', cleanId);
    const nowIso = toIsoDateOnly(new Date());

    await runTransaction(db, async (tx) => {
        const snap = await tx.get(billRef);
        const prev = snap.exists() ? snap.data() : {};
        const months = { ...(prev.months || {}) };
        months[month] = {
            amount: Number(amount || 0),
            paid: Boolean(paid),
            received: paid ? (months[month]?.received || nowIso) : null,
            note: String(reason)
        };
        const events = Array.isArray(prev.events) ? [...prev.events] : [];
        events.unshift({
            date: nowIso,
            action: `Payment correction (${month})`,
            reason: String(reason),
            by: auth.currentUser?.email || auth.currentUser?.uid || 'Admin'
        });
        tx.set(billRef, {
            ...prev,
            months,
            events: events.slice(0, 100),
            updatedAt: serverTimestamp()
        }, { merge: true });
    });
}

export async function setInstituteSuspension(instituteId, { suspended, reason = '', adminContact = '' }) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId) throw new Error('Institute ID is required.');
    const { db, auth } = ensureInitialized();
    const billRef = doc(db, 'institute_billing', cleanId);
    const instRef = doc(db, 'institutes', cleanId);
    const serviceStatusRef = doc(db, 'institutes', cleanId, 'settings', 'serviceStatus');
    const notifRef = doc(collection(db, 'institutes', cleanId, 'notifications'));
    const nowIso = toIsoDateOnly(new Date());

    await runTransaction(db, async (tx) => {
        const [billSnap, instSnap] = await Promise.all([tx.get(billRef), tx.get(instRef)]);
        const prev = billSnap.exists() ? billSnap.data() : {};
        const events = Array.isArray(prev.events) ? [...prev.events] : [];
        events.unshift({
            date: nowIso,
            action: suspended ? 'Service suspended' : 'Service resumed',
            reason: String(reason || (suspended ? 'Manual suspension by Admin' : 'Manual resume by Admin')),
            by: auth.currentUser?.email || auth.currentUser?.uid || 'Admin'
        });
        tx.set(billRef, {
            ...prev,
            suspended: Boolean(suspended),
            adminContact: String(adminContact || prev.adminContact || ''),
            events: events.slice(0, 100),
            updatedAt: serverTimestamp()
        }, { merge: true });

        if (instSnap.exists()) {
            tx.update(instRef, {
                billingSuspended: Boolean(suspended),
                billingSuspendedReason: suspended ? String(reason || 'Contact AcadFlow Admin') : '',
                billingAdminContact: String(adminContact || prev.adminContact || ''),
                updatedAt: serverTimestamp()
            });
            tx.set(serviceStatusRef, {
                active: instSnap.data().active !== false,
                billingSuspended: Boolean(suspended)
            });
        }

        tx.set(notifRef, {
            type: suspended ? 'billing_suspended' : 'billing_resumed',
            title: suspended ? 'Institute Service Suspended' : 'Institute Service Resumed',
            message: suspended
                ? `Service suspended. ${reason ? 'Reason: ' + reason + '. ' : ''}Contact AcadFlow Admin${adminContact ? ' (' + adminContact + ')' : ''}.`
                : 'Institute service has been resumed by AcadFlow Admin.',
            targetRole: 'teacher',
            createdAt: serverTimestamp()
        });
    });
}

export async function getPdfDesignerSettings() {
    const { db } = ensureInitialized();
    const snap = await getDoc(doc(db, 'central_admin_settings', 'pdf_designer'));
    return snap.exists() ? snap.data() : null;
}

export async function recordAdvancePayment(instituteId, { months, amountPerMonth, receivedDate, note = '' }) {
    const cleanId = String(instituteId ?? '').trim();
    if (!cleanId || !Array.isArray(months) || months.length === 0) {
        throw new Error('Institute ID and at least one month are required.');
    }
    const { db, auth } = ensureInitialized();
    const billRef = doc(db, 'institute_billing', cleanId);
    const nowIso = receivedDate || toIsoDateOnly(new Date());

    await runTransaction(db, async (tx) => {
        const snap = await tx.get(billRef);
        const prev = snap.exists() ? snap.data() : {};
        const prevMonths = { ...(prev.months || {}) };
        const newlyPaid = [];
        for (const m of months) {
            if (!prevMonths[m]?.paid) {
                prevMonths[m] = {
                    amount: Number(amountPerMonth || prev.rate || 0),
                    paid: true,
                    received: nowIso,
                    note: String(note || `Advance payment (${months.length} mo)`)
                };
                newlyPaid.push(m);
            }
        }
        if (newlyPaid.length === 0) {
            throw new Error('All selected months are already marked as received.');
        }
        const total = newlyPaid.length * Number(amountPerMonth || prev.rate || 0);
        const events = Array.isArray(prev.events) ? [...prev.events] : [];
        events.unshift({
            date: nowIso,
            action: `Advance payment (${newlyPaid.join(', ')})`,
            reason: `₹${total}${note ? ' · ' + note : ''}`,
            by: auth.currentUser?.email || auth.currentUser?.uid || 'Admin'
        });
        tx.set(billRef, {
            ...prev,
            months: prevMonths,
            events: events.slice(0, 100),
            updatedAt: serverTimestamp()
        }, { merge: true });
    });
}

export async function savePdfDesignerSettings(settings) {
    const { db } = ensureInitialized();
    await setDoc(doc(db, 'central_admin_settings', 'pdf_designer'), {
        ...settings,
        updatedAt: serverTimestamp()
    }, { merge: true });
}

export async function signInAttendanceEmulator(email, password) {
    const isLocal = typeof location !== 'undefined' && (location.hostname === '127.0.0.1' || location.hostname === 'localhost');
    const useEmu = isLocal && (new URLSearchParams(location.search).get('emulator') === '1' || (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('rnUseFirebaseEmulator') === '1'));
    if (!useEmu) throw new Error('Emulator sign-in is only available on localhost with ?emulator=1.');
    const { auth, db } = ensureInitialized();
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const adminSnap = await getDoc(doc(db, 'central_admins', cred.user.uid));
    if (!adminSnap.exists()) {
        await signOut(auth);
        throw new Error('This emulator account is not a Central Admin.');
    }
    return cred.user;
}
