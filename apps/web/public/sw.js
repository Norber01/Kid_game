/* FuNPath service worker: keep the learner's pages and their files on the
   phone so lessons, Lesson Blast and the library work with no connection.
   Graded work (quizzes, Game Zone, Business World) still needs the server;
   finished lessons wait on the phone and are sent when the connection is back. */
const VERSION = 'funpath-v3';

// Every page a learner can open, plus sign-in. Query strings (?id=…) are
// ignored when reading the cache, so one copy of /learn/lesson/ serves every lesson.
const PAGES = [
  '/',
  '/signin/',
  '/offline/',
  '/learn/',
  '/learn/assigned/',
  '/learn/lessons/',
  '/learn/lesson/',
  '/learn/games/',
  '/learn/play/',
  '/learn/quizzes/',
  '/learn/quiz/',
  '/learn/badges/',
  '/learn/gallery/',
  '/learn/studio/',
  '/learn/business/',
  '/learn/pet/',
  '/learn/daily/',
  '/learn/duel/',
  '/certificate/',
];
const FILES = ['/manifest.webmanifest', '/icon-192.png', '/brand/funpath-logo.png'];

/** Fetch a page and every script and style it needs, and keep them all. */
async function keepPage(cache, page) {
  try {
    const res = await fetch(page, { cache: 'no-cache' });
    if (!res.ok) return;
    await cache.put(page, res.clone());
    const html = await res.text();
    const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || [])];
    await Promise.all(
      assets.map((a) =>
        cache.match(a).then((hit) => hit || fetch(a).then((r) => (r.ok ? cache.put(a, r) : undefined)).catch(() => undefined)),
      ),
    );
  } catch {
    /* offline during install: the page is kept the next time it is opened */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then(async (c) => {
        await c.addAll(FILES).catch(() => undefined);
        // Every build file (precache.json is written after each build), so
        // parts a page loads later are on the phone too.
        const all = await fetch('/precache.json', { cache: 'no-cache' })
          .then((r) => (r.ok ? r.json() : []))
          .catch(() => []);
        for (let i = 0; i < all.length; i += 8)
          await Promise.all(all.slice(i, i + 8).map((a) => c.match(a).then((hit) => hit || c.add(a)).catch(() => undefined)));
        for (const p of PAGES) await keepPage(c, p);
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const keep = (req, res) => {
  if (res && res.ok) {
    const copy = res.clone();
    caches.open(VERSION).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Hashed build files never change: cache first.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/sandbox/') || url.pathname.startsWith('/blockly-media/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => keep(req, res))));
    return;
  }

  // Pages: network first; offline, the kept copy of the page (any ?id), then the offline page.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => keep(url.pathname, res))
        .catch(() =>
          caches
            .match(url.pathname)
            .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
            .then((hit) => hit || caches.match('/offline/')),
        ),
    );
    return;
  }

  // Everything else from this site (page data for in-app navigation, icons): network first, then the kept copy.
  event.respondWith(
    fetch(req)
      .then((res) => keep(req, res))
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || Response.error())),
  );
});
