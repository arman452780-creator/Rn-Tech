#!/usr/bin/env node
/**
 * One-time read-only audit & safe backfill for missing student `createdAt`
 * registration dates in Firestore `users/{uid}` from Firebase Auth
 * `metadata.creationTime`.
 *
 * Default mode: READ-ONLY DRY-RUN (no Firestore writes).
 * Write mode requires BOTH:
 *   --apply --confirm=BACKFILL_CREATED_AT
 * plus interactive confirmation in the terminal.
 */

import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const PROJECT_ID = 'attendance-app-22f96';

// Mirrors toYmd() in js/adminAttendance.js
function toYmd(v) {
  if (!v) return '';
  if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '';
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString().slice(0, 10);
  if (typeof v?.toDate === 'function') return v.toDate().toISOString().slice(0, 10);
  if (typeof v?.seconds === 'number') return new Date(v.seconds * 1000).toISOString().slice(0, 10);
  if (v instanceof Date && !Number.isNaN(v.valueOf())) return v.toISOString().slice(0, 10);
  return '';
}

function parseArgs(argv) {
  const args = new Set(argv.slice(2));
  const apply = args.has('--apply');
  const confirm = args.has('--confirm=BACKFILL_CREATED_AT');
  return { apply, confirm };
}

async function main() {
  const { apply, confirm } = parseArgs(process.argv);
  if (apply && !confirm) {
    console.error('Refusing to write: --apply also requires --confirm=BACKFILL_CREATED_AT');
    process.exit(1);
  }

  const app = initializeApp({
    credential: applicationDefault(),
    projectId: PROJECT_ID
  });
  const db = getFirestore(app);
  const auth = getAuth(app);

  const instSnap = await db.collection('institutes').get();
  const instIds = new Set(instSnap.docs.map((d) => d.id));

  const usersSnap = await db.collection('users').where('role', '==', 'student').get();

  const alreadyValid = [];
  const candidates = [];
  const unmatched = [];
  const skippedMismatch = [];

  for (const docSnap of usersSnap.docs) {
    const data = docSnap.data() || {};
    const docUid = docSnap.id;
    const fieldUid = data.uid ? String(data.uid) : docUid;
    const instituteId = String(data.instituteId || '').trim();

    if (fieldUid !== docUid) {
      skippedMismatch.push({
        docId: docUid,
        fieldUid,
        instituteId,
        name: data.name || '',
        reason: 'Document ID does not match data.uid'
      });
      continue;
    }

    const existingYmd = toYmd(data.createdAt || data.signupAt || data.registeredAt);
    if (existingYmd) {
      alreadyValid.push({ uid: docUid, instituteId, registrationDate: existingYmd });
      continue;
    }

    const missingFields = ['createdAt', 'signupAt', 'registeredAt'].filter((k) => data[k] == null || data[k] === '');

    try {
      const userRecord = await auth.getUser(docUid);
      const creationTime = userRecord?.metadata?.creationTime || '';
      const parsedDate = creationTime ? new Date(creationTime) : null;
      if (!parsedDate || Number.isNaN(parsedDate.valueOf())) {
        unmatched.push({
          uid: docUid,
          instituteId,
          name: data.name || '',
          reason: 'Auth record found but metadata.creationTime is missing or invalid'
        });
        continue;
      }

      candidates.push({
        uid: docUid,
        instituteId,
        knownInstitute: instIds.has(instituteId),
        name: data.name || data.student_name || '',
        missingFields,
        hasCreatedAtKey: Object.prototype.hasOwnProperty.call(data, 'createdAt') && data.createdAt != null,
        authCreationTime: creationTime,
        proposedTimestamp: Timestamp.fromDate(parsedDate),
        resultingYmdUtc: parsedDate.toISOString().slice(0, 10)
      });
    } catch (err) {
      unmatched.push({
        uid: docUid,
        instituteId,
        name: data.name || '',
        reason: err?.code || err?.message || 'Auth lookup failed'
      });
    }
  }

  console.log('=== Student Registration Date Audit ===');
  console.log(`Project: ${PROJECT_ID}`);
  console.log(`Mode: ${apply ? 'APPLY (pending confirmation)' : 'DRY-RUN (read-only)'}`);
  console.log(`Total role=="student" docs: ${usersSnap.size}`);
  console.log(`Already valid registration date: ${alreadyValid.length}`);
  console.log(`Matched Auth records needing createdAt backfill: ${candidates.length}`);
  console.log(`Unmatched / missing Auth creationTime: ${unmatched.length}`);
  console.log(`Skipped UID mismatch: ${skippedMismatch.length}`);
  console.log('');

  if (candidates.length) {
    console.log('--- Proposed Backfill (createdAt ONLY) ---');
    console.table(
      candidates.map((c) => ({
        uid: c.uid,
        instituteId: c.instituteId,
        name: c.name,
        missingFields: c.missingFields.join(','),
        authCreationTime: c.authCreationTime,
        resultingYmdUtc: c.resultingYmdUtc
      }))
    );
  }

  if (unmatched.length) {
    console.log('--- Unmatched / Manual Review Required ---');
    console.table(unmatched);
  }

  if (skippedMismatch.length) {
    console.log('--- Skipped UID Mismatches ---');
    console.table(skippedMismatch);
  }

  if (!apply) {
    console.log('Dry-run complete. No Firestore writes were performed.');
    return;
  }

  if (candidates.length === 0) {
    console.log('No eligible records to backfill.');
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(
      `Type APPLY to update ONLY 'createdAt' on ${candidates.length} verified student docs in ${PROJECT_ID}: `
    );
    if (answer.trim() !== 'APPLY') {
      console.log('Aborted by user. No writes performed.');
      return;
    }
  } finally {
    rl.close();
  }

  let updated = 0;
  let skippedAtWrite = 0;
  const BATCH_LIMIT = 200;

  for (let i = 0; i < candidates.length; i += BATCH_LIMIT) {
    const slice = candidates.slice(i, i + BATCH_LIMIT);
    const batch = db.batch();
    let batchCount = 0;

    for (const item of slice) {
      const ref = db.collection('users').doc(item.uid);
      const fresh = await ref.get();
      if (!fresh.exists) {
        skippedAtWrite += 1;
        continue;
      }
      const d = fresh.data() || {};
      if (toYmd(d.createdAt || d.signupAt || d.registeredAt)) {
        skippedAtWrite += 1;
        continue;
      }
      batch.update(ref, { createdAt: item.proposedTimestamp });
      batchCount += 1;
    }

    if (batchCount > 0) {
      await batch.commit();
      updated += batchCount;
    }
  }

  console.log(`Backfill complete. Updated: ${updated}, Skipped (already set or missing): ${skippedAtWrite}`);
}

main().catch((err) => {
  console.error('Audit/Backfill failed:', err?.message || err);
  process.exit(1);
});
