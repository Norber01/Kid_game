/**
 * Production backend: Firebase Auth for sign-in, Firestore for reads
 * (security rules decide what each user may see), Cloud Functions for every
 * write that matters. Only the public web config ships to the browser.
 */
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  onIdTokenChanged,
  sendEmailVerification,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  persistentLocalCache,
  query,
  where as fsWhere,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import type { HandlerName, HandlerResult, Where } from '@funpath/core';
import type { FunpathClaims } from '@funpath/shared';
import { BackendError, type Backend, type SessionUser } from './backend';

export async function createFirebaseBackend(): Promise<Backend> {
  const app = initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });
  const emulators = process.env.NEXT_PUBLIC_USE_EMULATORS === 'true';
  if (!emulators && process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY) {
    // reCAPTCHA Enterprise (Google retired new "Classic" v3 keys for App Check). Invisible: nobody solves a puzzle.
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  }
  const auth = getAuth(app);
  // Offline persistence for reads: lessons and dashboards work on weak connections.
  const db = initializeFirestore(app, { localCache: persistentLocalCache() });
  const fns = getFunctions(app, 'europe-west1');
  if (emulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  }

  let current: SessionUser | null = null;
  const authListeners = new Set<(u: SessionUser | null) => void>();
  const changeListeners = new Set<() => void>();

  const toSession = async (u: User | null): Promise<SessionUser | null> => {
    if (!u) return null;
    const token = await u.getIdTokenResult();
    const c = token.claims as Partial<FunpathClaims>;
    return {
      uid: u.uid,
      displayName: u.displayName ?? u.email ?? 'User',
      claims: c.orgId && c.role ? { orgId: c.orgId, role: c.role, centreIds: c.centreIds ?? [] } : null,
    };
  };

  let resolveReady: () => void;
  const readyPromise = new Promise<void>((r) => (resolveReady = r));
  onIdTokenChanged(auth, async (u) => {
    current = await toSession(u);
    authListeners.forEach((cb) => cb(current));
    resolveReady();
  });

  const wrap = async <T>(p: Promise<T>): Promise<T> => {
    try {
      return await p;
    } catch (e) {
      const err = e as { code?: string; message?: string };
      const code = (err.code ?? 'internal').replace(/^(functions|auth|firestore)\//, '');
      const noMatch = 'That sign-in did not match. Check the details and try again.';
      const friendly: Record<string, string> = {
        'invalid-credential': noMatch,
        'wrong-password': noMatch,
        'user-not-found': noMatch,
        'invalid-email': 'Check the email address (or the school code and username).',
        'user-disabled': 'This account is switched off. Ask your teacher or admin.',
        'network-request-failed': 'No internet connection. Check your data or Wi-Fi and try again.',
        unavailable: 'No internet connection. Check your data or Wi-Fi and try again.',
        'too-many-requests': 'Too many tries. Wait a minute and try again.',
        'email-already-in-use': 'An account with that email already exists.',
        'weak-password': 'Use at least 8 characters for your password.',
        'operation-not-allowed': 'Email sign-up is switched off. In Firebase: Authentication → Sign-in method → Email/Password → Enable.',
        'admin-restricted-operation': 'New accounts are switched off. In Firebase: Authentication → Settings → User actions → tick “Enable create (sign-up)”.',
        'api-key-not-valid.-please-pass-a-valid-api-key.': 'The website has the wrong Firebase apiKey. Check FIREBASE_API_KEY in GitHub, then run Deploy again.',
        'invalid-api-key': 'The website has the wrong Firebase apiKey. Check FIREBASE_API_KEY in GitHub, then run Deploy again.',
        'unauthorized-domain': 'This website address is not allowed yet. In Firebase: Authentication → Settings → Authorized domains → add it.',
        'firebase-app-check-token-is-invalid.': 'The anti-bot check failed. Check the reCAPTCHA key in App Check and RECAPTCHA_SITE_KEY in GitHub.',
      };
      const raw = err.message ?? '';
      // Unknown Firebase errors keep their code, so a screenshot tells us exactly what went wrong.
      throw new BackendError(
        code,
        friendly[code] ?? (raw && !raw.startsWith('Firebase:') ? raw : `Something went wrong. Please try again. (${code})`),
      );
    }
  };

  return {
    mode: 'firebase',
    ready: () => readyPromise,
    currentUser: () => current,
    onAuth(cb) {
      authListeners.add(cb);
      return () => authListeners.delete(cb);
    },
    async signInStaff(email, password) {
      await wrap(signInWithEmailAndPassword(auth, email, password));
    },
    async signInWithCode(code, username) {
      const res = await wrap(httpsCallable<unknown, HandlerResult<'codeSignIn'>>(fns, 'codeSignIn')({ code, username }));
      await wrap(signInWithCustomToken(auth, res.data.token));
    },
    async registerStaff(email, password, displayName) {
      const cred = await wrap(createUserWithEmailAndPassword(auth, email, password));
      await updateProfile(cred.user, { displayName });
    },
    async signOut() {
      await signOut(auth);
    },
    async verifyEmail() {
      const u = auth.currentUser;
      if (!u) return 'signed-out';
      await u.reload();
      if (u.emailVerified) {
        await u.getIdToken(true);
        return 'verified';
      }
      await wrap(sendEmailVerification(u));
      return 'sent';
    },
    async refreshClaims() {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true);
        current = await toSession(auth.currentUser);
        authListeners.forEach((cb) => cb(current));
      }
    },
    async call(name: HandlerName, input: unknown) {
      // Firebase sends undefined fields as null; drop them so optional fields stay optional.
      const res = await wrap(httpsCallable(fns, name)(input === undefined ? {} : JSON.parse(JSON.stringify(input))));
      if (name === 'signupOrg' || name === 'joinClass' || name === 'claimPlatformAdmin') await auth.currentUser?.getIdToken(true);
      changeListeners.forEach((cb) => cb());
      return res.data as never;
    },
    async get<T>(path: string) {
      try {
        const snap = await getDoc(doc(db, path));
        return snap.exists() ? (snap.data() as T) : null;
      } catch (e) {
        // Rules deny reads of documents the user may not see: treat as absent.
        if ((e as { code?: string }).code === 'permission-denied') return null;
        throw e;
      }
    },
    async list<T>(col: string, where: Where[] = []) {
      try {
        const q = query(collection(db, col), ...where.map(([f, op, v]) => fsWhere(f, op, v)));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, path: d.ref.path, data: d.data() as T }));
      } catch (e) {
        if ((e as { code?: string }).code === 'permission-denied') return [];
        throw e;
      }
    },
    onChange(cb) {
      changeListeners.add(cb);
      return () => changeListeners.delete(cb);
    },
  };
}
