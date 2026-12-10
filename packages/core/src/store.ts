/**
 * The storage interface trusted logic runs against. Cloud Functions back it
 * with the Firestore Admin SDK; the demo backs it with browser storage.
 */
import type { FunpathClaims } from '@funpath/shared';

export type Where = [field: string, op: '==' | 'array-contains', value: unknown];

export interface Doc<T> {
  id: string;
  path: string;
  data: T;
}

export interface Store {
  get<T>(path: string): Promise<T | null>;
  list<T>(collectionPath: string, where?: Where[]): Promise<Doc<T>[]>;
  /** Replace (or merge into) a document. */
  set<T extends object>(path: string, data: T, opts?: { merge?: boolean }): Promise<void>;
  /** Create only; rejects with CoreError('already-exists') if the document exists. */
  create<T extends object>(path: string, data: T): Promise<void>;
  delete(path: string): Promise<void>;
}

export interface NewAuthUser {
  displayName: string;
  email?: string;
  username?: string;
  password: string;
}

export interface AuthAdmin {
  createUser(user: NewAuthUser): Promise<string>;
  setClaims(uid: string, claims: FunpathClaims): Promise<void>;
  /** A one-time link a new staff member uses to set their own password (null where not supported). */
  setupLink?(email: string): Promise<string | null>;
  /** Revoke refresh tokens, e.g. when a role changes. */
  revokeSessions(uid: string): Promise<void>;
}

export interface Ctx {
  uid: string | null;
  claims: FunpathClaims | null;
  displayName?: string;
  now: number;
  store: Store;
  auth: AuthAdmin;
  /** Source of randomness for codes and seeds (injected for tests). */
  random: () => number;
}

export type ErrorCode =
  | 'unauthenticated'
  | 'permission-denied'
  | 'invalid-argument'
  | 'not-found'
  | 'already-exists'
  | 'failed-precondition'
  | 'resource-exhausted';

/** Mirrors Firebase's HttpsError codes so functions can rethrow it as-is. */
export class CoreError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CoreError';
  }
}

/** Learners sign in with a username; Firebase Auth still needs an email-shaped id. */
export function learnerEmail(username: string, orgSlug: string): string {
  return `${username}.${orgSlug}@learners.funpath.app`;
}

/** Ledger and doc ids may not contain '/'. */
export function docId(key: string): string {
  return key.replace(/[^A-Za-z0-9_-]/g, '_');
}
