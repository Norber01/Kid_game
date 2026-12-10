/**
 * FuNPath media Worker.
 *
 *   POST /sign   { key, method: "GET" | "PUT", contentType? }
 *                Authorization: Bearer <Firebase ID token>
 *                -> { url, expiresAt }   a signed link valid for 10 minutes
 *   GET  /m/<key>?exp=..&sig=..          stream the file from R2
 *   PUT  /m/<key>?exp=..&sig=..&ct=..    upload (size and type checked)
 *
 * The browser never holds R2 credentials, and every link is tied to one key,
 * one method and a short expiry.
 */
import { canAccess, checkLink, LINK_SECONDS, MAX_UPLOAD_BYTES, signLink, UPLOAD_TYPES, type Method } from './policy';
import { verifyIdToken } from './token';

export interface Env {
  MEDIA: R2Bucket;
  SIGNING_KEY: string;
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS: string;
}

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  return allowed.includes(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization,Content-Type', Vary: 'Origin' }
    : {};
}

const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const h = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });

    if (url.pathname === '/sign' && req.method === 'POST') {
      const auth = req.headers.get('Authorization') ?? '';
      const claims = await verifyIdToken(auth.replace(/^Bearer\s+/i, ''), env.FIREBASE_PROJECT_ID).catch(() => null);
      if (!claims) return json({ error: 'Please sign in again.' }, 401, h);
      const body = (await req.json().catch(() => null)) as { key?: string; method?: Method; contentType?: string } | null;
      const key = body?.key ?? '';
      const method: Method = body?.method === 'PUT' ? 'PUT' : 'GET';
      if (!canAccess(claims, key, method)) return json({ error: 'Not allowed.' }, 403, h);
      if (method === 'PUT' && !UPLOAD_TYPES.has(body?.contentType ?? '')) return json({ error: 'That file type is not allowed.' }, 400, h);
      const exp = Math.floor(Date.now() / 1000) + LINK_SECONDS;
      const sig = await signLink(env.SIGNING_KEY, method, key, exp);
      const link = new URL(`/m/${key}`, url.origin);
      link.searchParams.set('exp', String(exp));
      link.searchParams.set('sig', sig);
      if (method === 'PUT') link.searchParams.set('ct', body!.contentType!);
      return json({ url: link.toString(), expiresAt: exp * 1000 }, 200, h);
    }

    if (url.pathname.startsWith('/m/') && (req.method === 'GET' || req.method === 'PUT')) {
      const key = decodeURIComponent(url.pathname.slice(3));
      const exp = Number(url.searchParams.get('exp'));
      const sig = url.searchParams.get('sig') ?? '';
      const ok = await checkLink(env.SIGNING_KEY, req.method as Method, key, exp, sig, Math.floor(Date.now() / 1000));
      if (!ok) return new Response('Link expired or invalid', { status: 403, headers: h });

      if (req.method === 'GET') {
        const obj = await env.MEDIA.get(key);
        if (!obj) return new Response('Not found', { status: 404, headers: h });
        const headers = new Headers(h);
        obj.writeHttpMetadata(headers);
        headers.set('Cache-Control', 'private, max-age=600');
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(obj.body, { headers });
      }

      const ct = url.searchParams.get('ct') ?? '';
      const size = Number(req.headers.get('Content-Length') ?? 'NaN');
      if (!UPLOAD_TYPES.has(ct) || req.headers.get('Content-Type') !== ct) return new Response('Wrong file type', { status: 400, headers: h });
      if (!Number.isFinite(size) || size > MAX_UPLOAD_BYTES) return new Response('File too large (5 MB max)', { status: 413, headers: h });
      await env.MEDIA.put(key, req.body, { httpMetadata: { contentType: ct } });
      return json({ ok: true, key }, 200, h);
    }

    return new Response('Not found', { status: 404, headers: h });
  },
};
