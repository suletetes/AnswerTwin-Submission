const workerVersion = '';
const PREFIX = 'answertwin-shell-',
  CACHE = PREFIX + (workerVersion || 'development');
const workerURL = new URL('./worker.mjs', self.location.href).href;
const assets = [
  './',
  './index.html',
  './style.css',
  './app.mjs',
  './engine.mjs',
  './worker.mjs',
  './jobs.mjs',
  './storage.mjs',
  './print.mjs',
  './replay.mjs',
  './favicon.svg',
  './favicon.ico',
];
const urls = new Set(
  assets.map((path) => new URL(path, self.location.href).href),
);
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(assets.map(path=>new Request(new URL(path,self.location.href),{cache:'reload'})));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin)
    return;
  const known = urls.has(req.url);
  if (!known && req.mode !== 'navigate') return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (workerVersion && req.url === workerURL) {
        const worker = await cache.match(req);
        if (worker) return worker;
      }
      let response;
      try {
        response = await fetch(req);
      } catch {
        const hit = known && (await cache.match(req));
        return (
          hit ||
          (req.mode === 'navigate' && (await cache.match('./index.html'))) ||
          Response.error()
        );
      }
      if (known && response.ok && !response.redirected) {
        try {
          await cache.put(req, response.clone());
        } catch {
          /* Cache quota must not block online use. */
        }
      }
      return response;
    })(),
  );
});
