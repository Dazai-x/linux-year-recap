// Saves the whole site on the first visit, so it opens with no connection.
// vite.config.js replaces the two placeholders at build time.
const CACHE = 'recap-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  // The page itself: newest version if online, saved copy if not.
  // Everything else has a hash in its name, so the saved copy is always right.
  e.respondWith(e.request.mode === 'navigate'
    ? fetch(e.request).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? caches.match('/'))
    : caches.match(e.request).then((hit) => hit ?? fetch(e.request)));
});
