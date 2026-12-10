import type { Doc, HandlerName, HandlerResult, Where } from '@funpath/core';
import type { FunpathClaims } from '@funpath/shared';

export interface SessionUser {
  uid: string;
  displayName: string;
  claims: FunpathClaims | null;
}

export interface Persona {
  uid: string;
  displayName: string;
  role: string;
  emoji: string;
  blurb: string;
  /** The code this persona would type to sign in (demo hints). */
  code?: string;
}

export interface Backend {
  mode: 'demo' | 'firebase';
  ready(): Promise<void>;
  currentUser(): SessionUser | null;
  onAuth(cb: (u: SessionUser | null) => void): () => void;
  signInStaff(email: string, password: string): Promise<void>;
  /** Teachers and students: their organisation's code and their name. */
  signInWithCode(code: string, username: string): Promise<void>;
  /** Create a staff login (before signupOrg creates the organisation). */
  registerStaff(email: string, password: string, displayName: string): Promise<void>;
  signOut(): Promise<void>;
  /** Refresh claims after the server changed them (e.g. after signup). */
  refreshClaims(): Promise<void>;
  call<N extends HandlerName>(name: N, input: unknown): Promise<HandlerResult<N>>;
  get<T>(path: string): Promise<T | null>;
  list<T>(collectionPath: string, where?: Where[]): Promise<Doc<T>[]>;
  /** Fires after data may have changed, so screens can re-read. */
  onChange(cb: () => void): () => void;
  /** Live only: send (or confirm) an email verification. */
  verifyEmail?(): Promise<'sent' | 'verified' | 'signed-out'>;
  /** Demo only. */
  personas?(): Persona[];
  signInAs?(uid: string): Promise<void>;
  reset?(): Promise<void>;
}

export class BackendError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

let backend: Promise<Backend> | null = null;

export function getBackend(): Promise<Backend> {
  if (!backend) {
    backend =
      process.env.NEXT_PUBLIC_FUNPATH_MODE === 'firebase'
        ? import('./firebase-backend').then((m) => m.createFirebaseBackend())
        : import('./demo-backend').then((m) => m.createDemoBackend());
    backend.then((b) => b.ready());
  }
  return backend;
}
