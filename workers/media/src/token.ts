/**
 * Verify a Firebase ID token in a Worker with WebCrypto (no SDK needed):
 * RS256 signature against Google's published keys, plus issuer, audience and expiry.
 */
import type { Claims } from './policy';

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let cache: { at: number; keys: Record<string, JsonWebKey> } | null = null;

async function keys(): Promise<Record<string, JsonWebKey>> {
  if (cache && Date.now() - cache.at < 60 * 60 * 1000) return cache.keys;
  const res = await fetch(JWKS_URL);
  const body = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
  cache = { at: Date.now(), keys: Object.fromEntries(body.keys.map((k) => [k.kid, k])) };
  return cache.keys;
}

function decode(part: string): Uint8Array {
  const s = atob(part.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((part.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function verifyIdToken(token: string, projectId: string, nowSec = Math.floor(Date.now() / 1000)): Promise<Claims> {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) throw new Error('malformed');
  const header = JSON.parse(new TextDecoder().decode(decode(h))) as { alg: string; kid: string };
  const payload = JSON.parse(new TextDecoder().decode(decode(p))) as Record<string, unknown>;
  if (header.alg !== 'RS256') throw new Error('alg');
  const jwk = (await keys())[header.kid];
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('signature');
  if (payload.iss !== `https://securetoken.google.com/${projectId}` || payload.aud !== projectId) throw new Error('audience');
  if (typeof payload.exp !== 'number' || payload.exp < nowSec) throw new Error('expired');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('subject');
  return { uid: payload.sub, orgId: payload.orgId as string | undefined, role: payload.role as string | undefined };
}

