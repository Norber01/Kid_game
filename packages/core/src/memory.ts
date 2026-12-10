/**
 * An in-memory Store and AuthAdmin. Used by tests and, persisted to
 * localStorage, by the browser demo, so the demo runs the real server logic.
 */
import type { FunpathClaims } from '@funpath/shared';
import { CoreError, type AuthAdmin, type Doc, type NewAuthUser, type Store, type Where } from './store';

const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

export class MemoryStore implements Store {
  constructor(public docs: Record<string, unknown> = {}) {}

  async get<T>(path: string): Promise<T | null> {
    return path in this.docs ? clone(this.docs[path] as T) : null;
  }

  async list<T>(collectionPath: string, where: Where[] = []): Promise<Doc<T>[]> {
    const prefix = `${collectionPath}/`;
    const out: Doc<T>[] = [];
    for (const [path, data] of Object.entries(this.docs)) {
      if (!path.startsWith(prefix)) continue;
      const id = path.slice(prefix.length);
      if (id.includes('/')) continue;
      const ok = where.every(([field, op, value]) => {
        const v = (data as Record<string, unknown>)[field];
        return op === '==' ? v === value : Array.isArray(v) && v.includes(value);
      });
      if (ok) out.push({ id, path, data: clone(data as T) });
    }
    return out;
  }

  async set<T extends object>(path: string, data: T, opts?: { merge?: boolean }): Promise<void> {
    this.docs[path] = opts?.merge ? { ...(this.docs[path] as object), ...clone(data) } : clone(data);
  }

  async create<T extends object>(path: string, data: T): Promise<void> {
    if (path in this.docs) throw new CoreError('already-exists', `Document already exists: ${path}`);
    this.docs[path] = clone(data);
  }

  async delete(path: string): Promise<void> {
    delete this.docs[path];
  }
}

export interface MemoryUser extends NewAuthUser {
  uid: string;
  claims: FunpathClaims | null;
  revokedAt?: number;
}

export class MemoryAuth implements AuthAdmin {
  constructor(
    public users: Record<string, MemoryUser> = {},
    private random: () => number = Math.random,
  ) {}

  async createUser(user: NewAuthUser): Promise<string> {
    if (user.email && Object.values(this.users).some((u) => u.email === user.email))
      throw new CoreError('already-exists', 'An account with that email already exists.');
    let uid = 'u_';
    for (let i = 0; i < 20; i++) uid += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(this.random() * 36)];
    this.users[uid] = { ...user, uid, claims: null };
    return uid;
  }

  async setClaims(uid: string, claims: FunpathClaims): Promise<void> {
    const u = this.users[uid];
    if (!u) throw new CoreError('not-found', 'No such user.');
    u.claims = claims;
  }

  async setPassword(uid: string, password: string): Promise<void> {
    const u = this.users[uid];
    if (!u) throw new CoreError('not-found', 'No such user.');
    u.password = password;
  }

  async revokeSessions(uid: string): Promise<void> {
    const u = this.users[uid];
    if (u) u.revokedAt = Date.now();
  }

  findByEmail(email: string): MemoryUser | undefined {
    return Object.values(this.users).find((u) => u.email?.toLowerCase() === email.toLowerCase());
  }
}
