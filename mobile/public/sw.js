/* Karylle CELE Exam — offline app shell for browsers.
 * Static assets are cached on first use; navigations fall back to the cached index.html when offline.
 * API requests are never cached (data lives in IndexedDB and syncs through the API). */
const SHELL = ['/', '/index.html', '/favicon.ico', '/manifest.webmanifest'];
// Filled in by scripts/postbuild-web.mjs with every file of the build (all route chunks, fonts, images).
const PRECACHE = [];
const BUILD = 'dev';
const CACHE = `karylle-cele-shell-${BUILD}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([...SHELL, ...PRECACHE]).catch(() => c.addAll(SHELL).catch(() => undefined)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    // Network first for the HTML shell so updates arrive; cached shell when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }
  // Cache first for hashed static assets (JS bundles, fonts, images).
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && (url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/') || /\.(png|ico|ttf|woff2?|svg)$/.test(url.pathname))) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
