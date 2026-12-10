/**
 * FuNPath Cloud Functions (2nd gen, europe-west1).
 * Each callable is a thin wrapper around a handler in @funpath/core:
 * it builds a context from the verified ID token, runs the handler against
 * Firestore, and maps CoreError to HttpsError. Nothing here trusts the client.
 */
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldPath, getFirestore, type Query } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { randomInt } from 'node:crypto';
import {
  buildRollup,
  CoreError,
  handlers,
  type AuthAdmin,
  type Ctx,
  type Doc,
  type HandlerName,
  type Store,
  type Where,
} from '@funpath/core';
import type { FunpathClaims } from '@funpath/shared';

initializeApp();
const db = getFirestore();
const auth = getAuth();

setGlobalOptions({ region: 'europe-west1', maxInstances: 10, memory: '256MiB' });

const firestoreStore: Store = {
  async get<T>(path: string) {
    const snap = await db.doc(path).get();
    return snap.exists ? (snap.data() as T) : null;
  },
  async list<T>(collectionPath: string, where: Where[] = []) {
    let q: Query = db.collection(collectionPath);
    for (const [field, op, value] of where) q = q.where(field, op, value);
    const snap = await q.limit(1000).get();
    return snap.docs.map((d): Doc<T> => ({ id: d.id, path: d.ref.path, data: d.data() as T }));
  },
  async set(path, data, opts) {
    await db.doc(path).set(data, { merge: !!opts?.merge });
  },
  async create(path, data) {
    try {
      await db.doc(path).create(data);
    } catch (e) {
      if ((e as { code?: number }).code === 6) throw new CoreError('already-exists', `Already exists: ${path}`);
      throw e;
    }
  },
  async delete(path) {
    await db.doc(path).delete();
  },
};

const authAdmin: AuthAdmin = {
  async createUser(user) {
    const rec = await auth.createUser({ displayName: user.displayName, email: user.email, password: user.password });
    return rec.uid;
  },
  async setupLink(email) {
    // Firebase makes the link but does not email it; the admin who added the person passes it on.
    return auth.generatePasswordResetLink(email).catch((e) => {
      logger.warn('setup link failed', e);
      return null;
    });
  },
  async setClaims(uid, claims) {
    await auth.setCustomUserClaims(uid, claims);
  },
  async revokeSessions(uid) {
    await auth.revokeRefreshTokens(uid);
  },
};

const secureRandom = () => randomInt(0, 2 ** 32) / 2 ** 32;

function contextFrom(req: CallableRequest): Ctx {
  const token = req.auth?.token;
  const claims: FunpathClaims | null =
    token && typeof token.orgId === 'string' && typeof token.role === 'string'
      ? { orgId: token.orgId, role: token.role as FunpathClaims['role'], centreIds: (token.centreIds as string[]) ?? [] }
      : null;
  return {
    uid: req.auth?.uid ?? null,
    claims,
    displayName: (token?.name as string | undefined) ?? undefined,
    now: Date.now(),
    store: firestoreStore,
    auth: authAdmin,
    random: secureRandom,
  };
}

function callable<N extends HandlerName>(name: N) {
  return onCall({ enforceAppCheck: process.env.FUNCTIONS_EMULATOR !== 'true' }, async (req) => {
    try {
      return await handlers[name](contextFrom(req), req.data);
    } catch (e) {
      if (e instanceof CoreError) throw new HttpsError(e.code, e.message);
      logger.error(`${name} failed`, e);
      throw new HttpsError('internal', 'Something went wrong. Please try again.');
    }
  });
}

export const signupOrg = callable('signupOrg');
export const createMember = callable('createMember');
export const createClass = callable('createClass');
export const joinClass = callable('joinClass');
export const enrolLearner = callable('enrolLearner');
export const assignTeacher = callable('assignTeacher');
export const postAnnouncement = callable('postAnnouncement');
export const createAssignment = callable('createAssignment');
export const archiveClass = callable('archiveClass');
export const completeLesson = callable('completeLesson');
export const startQuiz = callable('startQuiz');
export const submitQuiz = callable('submitQuiz');
export const saveQuiz = callable('saveQuiz');
export const startGame = callable('startGame');
export const submitGame = callable('submitGame');
export const createBizChallenge = callable('createBizChallenge');
export const submitDecision = callable('submitDecision');
export const advanceRound = callable('advanceRound');
export const auditVentures = callable('auditVentures');
export const saveProject = callable('saveProject');
export const submitProject = callable('submitProject');
export const reviewProject = callable('reviewProject');
export const react = callable('react');
export const reportItem = callable('reportItem');
export const hideItem = callable('hideItem');
export const refreshRollup = callable('refreshRollup');

/** Nightly analytics rollups for every org (02:10 Accra time). */
export const nightlyRollups = onSchedule({ schedule: '10 2 * * *', timeZone: 'Africa/Accra' }, async () => {
  const orgs = await db.collection('orgs').select(FieldPath.documentId()).get();
  for (const org of orgs.docs) {
    const ctx: Ctx = { uid: null, claims: null, now: Date.now(), store: firestoreStore, auth: authAdmin, random: secureRandom };
    await buildRollup(ctx, org.id).catch((e) => logger.error(`rollup ${org.id} failed`, e));
  }
});
