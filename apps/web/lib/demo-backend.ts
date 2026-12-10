/**
 * Demo mode: the real @funpath/core handlers run in the browser against an
 * in-memory store saved to localStorage. Nothing here is trusted in
 * production; it exists so anyone can try FuNPath with no accounts.
 */
import {
  CoreError,
  handlers,
  MemoryAuth,
  MemoryStore,
  type Ctx,
  type HandlerName,
  type MemoryUser,
  testGateway,
} from '@funpath/core';
import { createRng } from '@funpath/sim';
import { BackendError, type Backend, type Persona, type SessionUser } from './backend';
import { DEMO_STAFF_EMAIL, seedDemoWorld } from './demo-seed';

const KEY = 'funpath-demo-v7';

interface Saved {
  docs: Record<string, unknown>;
  users: Record<string, MemoryUser>;
  sessionUid: string | null;
  personas: Persona[];
}

export async function createDemoBackend(): Promise<Backend> {
  let store = new MemoryStore();
  let auth = new MemoryAuth();
  let sessionUid: string | null = null;
  let personas: Persona[] = [];
  const authListeners = new Set<(u: SessionUser | null) => void>();
  const changeListeners = new Set<() => void>();

  const save = () => {
    const data: Saved = { docs: store.docs, users: auth.users, sessionUid, personas };
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* storage full or private mode: demo still works for this visit */
    }
  };

  const load = async () => {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      store = new MemoryStore(s.docs);
      auth = new MemoryAuth(s.users);
      sessionUid = s.sessionUid;
      personas = s.personas;
      return;
    }
    store = new MemoryStore();
    auth = new MemoryAuth({}, createRng('demo-auth'));
    const seeded = await seedDemoWorld(store, auth);
    personas = seeded.personas;
    sessionUid = null;
    save();
  };

  const user = (): SessionUser | null => {
    const u = sessionUid ? auth.users[sessionUid] : undefined;
    return u ? { uid: u.uid, displayName: u.displayName, claims: u.claims } : null;
  };
  const emitAuth = () => authListeners.forEach((cb) => cb(user()));
  const emitChange = () => changeListeners.forEach((cb) => cb());

  const ctx = (): Ctx => {
    const u = sessionUid ? auth.users[sessionUid] : undefined;
    return {
      uid: u?.uid ?? null,
      claims: u?.claims ?? null,
      displayName: u?.displayName,
      now: Date.now(),
      store,
      auth,
      random: Math.random,
      email: u?.email,
      emailVerified: true,
      platformAdmins: [DEMO_STAFF_EMAIL],
      // A pretend checkout page in the demo: nobody is charged.
      payments: testGateway(),
    };
  };

  const signInWith = (u: MemoryUser | undefined, password: string) => {
    if (!u || u.password !== password) throw new BackendError('unauthenticated', 'That sign-in did not match. Check and try again.');
    sessionUid = u.uid;
    save();
    emitAuth();
  };

  let loaded: Promise<void> | null = null;

  return {
    mode: 'demo',
    ready: () => (loaded ??= load().then(emitAuth)),
    currentUser: user,
    onAuth(cb) {
      authListeners.add(cb);
      return () => authListeners.delete(cb);
    },
    async signInStaff(email, password) {
      signInWith(auth.findByEmail(email), password);
    },
    async signInWithCode(code, username) {
      try {
        const r = await handlers.codeSignIn({ ...ctx(), uid: null, claims: null }, { code, username });
        sessionUid = r.uid;
        save();
        emitAuth();
      } catch (e) {
        if (e instanceof CoreError) throw new BackendError(e.code, e.message);
        throw e;
      }
    },
    async registerStaff(email, password, displayName) {
      try {
        const uid = await auth.createUser({ email, password, displayName });
        sessionUid = uid;
        save();
        emitAuth();
      } catch (e) {
        throw new BackendError('already-exists', (e as Error).message);
      }
    },
    async signOut() {
      sessionUid = null;
      save();
      emitAuth();
    },
    async refreshClaims() {
      emitAuth();
    },
    async call(name: HandlerName, input: unknown) {
      try {
        // A short pause so the demo feels like a network round trip.
        await new Promise((r) => setTimeout(r, 120));
        const result = await handlers[name](ctx(), input);
        save();
        emitChange();
        if (name === 'signupOrg' || name === 'claimPlatformAdmin') emitAuth();
        return result as never;
      } catch (e) {
        if (e instanceof CoreError) throw new BackendError(e.code, e.message);
        throw e;
      }
    },
    get: (path) => store.get(path),
    list: (col, where) => store.list(col, where),
    onChange(cb) {
      changeListeners.add(cb);
      return () => changeListeners.delete(cb);
    },
    personas: () => personas,
    async signInAs(uid) {
      sessionUid = uid;
      save();
      emitAuth();
    },
    async reset() {
      localStorage.removeItem(KEY);
      await load();
      emitAuth();
      emitChange();
    },
  };
}
