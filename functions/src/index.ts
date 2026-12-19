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
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall, onRequest, type CallableRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  applyVerifiedPayment,
  buildRollup,
  CoreError,
  handlers,
  testGateway,
  type AuthAdmin,
  type PaymentGateway,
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

const emulator = process.env.FUNCTIONS_EMULATOR === 'true';
/** Paystack secret key (sk_live_... or sk_test_...). Set by the deploy workflow; "not-configured" until you add it. */
const paystackKey = defineSecret('PAYSTACK_SECRET_KEY');
const platformAdmins = () => (process.env.PLATFORM_ADMIN_EMAILS ?? '').split(',');

/** Paystack: cards and Mobile Money (MTN, Telecel, AirtelTigo) in Ghana. */
function paystack(key: string): PaymentGateway {
  const api = async (path: string, init?: RequestInit) => {
    const res = await fetch(`https://api.paystack.co${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    });
    const body = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: Record<string, unknown> };
    if (!res.ok || !body.status || !body.data) {
      logger.warn('paystack error', { path, status: res.status, message: body.message });
      throw new CoreError('failed-precondition', 'The payment service did not answer. Please try again in a minute.');
    }
    return body.data;
  };
  return {
    method: 'paystack',
    async initialize(p) {
      const data = await api('/transaction/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email: p.email,
          amount: p.amountPesewas,
          currency: p.currency,
          reference: p.reference,
          callback_url: p.callbackUrl,
          metadata: p.metadata,
          channels: ['mobile_money', 'card', 'bank_transfer'],
        }),
      });
      return { authorizationUrl: String(data.authorization_url) };
    },
    async verify(reference) {
      const data = await api(`/transaction/verify/${encodeURIComponent(reference)}`);
      const s = String(data.status);
      return {
        status: s === 'success' ? 'success' : s === 'failed' || s === 'reversed' ? 'failed' : 'pending',
        amountPesewas: Number(data.amount),
        currency: String(data.currency),
      };
    },
  };
}

/** The payment provider: a pretend one in the emulator, Paystack once its key is set, otherwise none. */
function gateway(): PaymentGateway | undefined {
  if (emulator) return testGateway();
  const key = paystackKey.value();
  return key && key.startsWith('sk_') ? paystack(key) : undefined;
}

const PAYMENT_HANDLERS = new Set<HandlerName>(['startCheckout', 'confirmPayment']);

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
    // Teachers and students have no email or password: they sign in with a code and their name.
    const rec = await auth.createUser({
      displayName: user.displayName,
      ...(user.email ? { email: user.email } : {}),
      ...(user.password ? { password: user.password } : {}),
    });
    return rec.uid;
  },
  async setClaims(uid, claims) {
    await auth.setCustomUserClaims(uid, claims);
  },
  async customToken(uid) {
    // The person's role is already stored on their account (setCustomUserClaims), so the token carries none of its own.
    // Needs the "Service Account Token Creator" role on the functions' service account (see docs/SETUP.md).
    return auth.createCustomToken(uid);
  },
  async revokeSessions(uid) {
    await auth.revokeRefreshTokens(uid);
  },
};

const secureRandom = () => randomInt(0, 2 ** 32) / 2 ** 32;

function contextFrom(req: CallableRequest, payments?: PaymentGateway): Ctx {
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
    email: (token?.email as string | undefined) ?? undefined,
    emailVerified: token?.email_verified === true,
    platformAdmins: platformAdmins(),
    payments,
  };
}

function callable<N extends HandlerName>(name: N) {
  const pays = PAYMENT_HANDLERS.has(name);
  return onCall({ enforceAppCheck: !emulator, ...(pays ? { secrets: [paystackKey] } : {}) }, async (req) => {
    try {
      return await handlers[name](contextFrom(req, pays ? gateway() : undefined), req.data);
    } catch (e) {
      if (e instanceof CoreError) throw new HttpsError(e.code, e.message);
      logger.error(`${name} failed`, e);
      throw new HttpsError('internal', 'Something went wrong. Please try again.');
    }
  });
}

export const signupOrg = callable('signupOrg');
export const startCheckout = callable('startCheckout');
export const confirmPayment = callable('confirmPayment');
export const grantAccess = callable('grantAccess');
export const claimPlatformAdmin = callable('claimPlatformAdmin');
export const codeSignIn = callable('codeSignIn');
export const rotateCode = callable('rotateCode');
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
export const removeProjectPhoto = callable('removeProjectPhoto');
export const react = callable('react');
export const reportItem = callable('reportItem');
export const hideItem = callable('hideItem');
export const refreshRollup = callable('refreshRollup');
export const setPet = callable('setPet');
export const submitDaily = callable('submitDaily');
export const setTeamGoal = callable('setTeamGoal');

/** Nightly analytics rollups for every org (02:10 Accra time). */
export const nightlyRollups = onSchedule({ schedule: '10 2 * * *', timeZone: 'Africa/Accra' }, async () => {
  const orgs = await db.collection('orgs').select(FieldPath.documentId()).get();
  for (const org of orgs.docs) {
    const ctx: Ctx = { uid: null, claims: null, now: Date.now(), store: firestoreStore, auth: authAdmin, random: secureRandom };
    await buildRollup(ctx, org.id).catch((e) => logger.error(`rollup ${org.id} failed`, e));
  }
});

/**
 * Paystack tells us about payments here too, so a school is opened even if the
 * payer closes the tab before coming back. Set this URL in the Paystack
 * dashboard: https://europe-west1-<project>.cloudfunctions.net/paystackWebhook
 */
export const paystackWebhook = onRequest({ secrets: [paystackKey] }, async (req, res) => {
  const key = paystackKey.value();
  const sig = String(req.get('x-paystack-signature') ?? '');
  const expected = createHmac('sha512', key).update(req.rawBody).digest('hex');
  const ok = req.method === 'POST' && key.startsWith('sk_') && sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!ok) {
    res.status(401).send('bad signature');
    return;
  }
  const event = req.body as { event?: string; data?: { reference?: unknown; metadata?: { orgId?: unknown } } };
  const orgId = event.data?.metadata?.orgId;
  const reference = event.data?.reference;
  if (event.event === 'charge.success' && typeof orgId === 'string' && typeof reference === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(orgId + reference)) {
    const ctx: Ctx = { uid: null, claims: null, now: Date.now(), store: firestoreStore, auth: authAdmin, random: secureRandom, payments: gateway() };
    // Verify with Paystack ourselves rather than trusting the event body.
    await applyVerifiedPayment(ctx, orgId, reference).catch((e) => logger.error('webhook payment failed', { orgId, reference, e }));
  }
  res.status(200).send('ok');
});
