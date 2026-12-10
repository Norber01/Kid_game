/**
 * Pure rules for the media Worker, kept apart so they can be unit-tested.
 *
 * Keys look like:
 *   catalog/...                          starter-lesson images (any signed-in user may read)
 *   orgs/{orgId}/lessons/...             org lesson media (org members read, staff write)
 *   orgs/{orgId}/learners/{uid}/...      a learner's uploads (the learner and staff read/write)
 */

export interface Claims {
  uid: string;
  orgId?: string;
  role?: string;
}

export type Method = 'GET' | 'PUT';

const STAFF = new Set(['teacher', 'centreAdmin', 'orgAdmin']);

export const UPLOAD_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'audio/mpeg', 'audio/ogg']);
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const LINK_SECONDS = 10 * 60;

const SAFE_KEY = /^[a-zA-Z0-9][a-zA-Z0-9/_\-.]{2,300}$/;

export function canAccess(c: Claims, key: string, method: Method): boolean {
  if (!SAFE_KEY.test(key) || key.includes('..') || key.includes('//')) return false;
  if (key.startsWith('catalog/')) return method === 'GET';
  const parts = key.split('/');
  if (parts[0] !== 'orgs' || !c.orgId || parts[1] !== c.orgId) return false;
  const staff = STAFF.has(c.role ?? '');
  if (parts[2] === 'lessons') return method === 'GET' || staff;
  if (parts[2] === 'learners') return staff || parts[3] === c.uid;
  return staff;
}

const enc = new TextEncoder();

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
  return b64url(sig);
}

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function signLink(secret: string, method: Method, key: string, exp: number): Promise<string> {
  return hmac(secret, `${method}\n${key}\n${exp}`);
}

/** Constant-time comparison of two signatures. */
export function sameSig(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function checkLink(secret: string, method: Method, key: string, exp: number, sig: string, nowSec: number): Promise<boolean> {
  if (!Number.isFinite(exp) || exp < nowSec || exp > nowSec + LINK_SECONDS + 60) return false;
  return sameSig(await signLink(secret, method, key, exp), sig);
}
