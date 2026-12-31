// Service worker of the Blade pages (scope "/"). It makes the site installable
// and answers a page load with a plain "no connection" screen when the server
// cannot be reached. Pages and data are never cached: they belong to the
// signed-in user, and the figures must always be the server's.
// The Angular app under /app has its own worker (frontend/public/sw.js).
const CACHE = 'charity-blade-v1';
const OFFLINE_URL = '/pwa/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // the cache storage is shared with the Angular app: touch only our own
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('charity-blade-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { pathname } = new URL(request.url);
  if (request.mode !== 'navigate' || request.method !== 'GET' || pathname === '/app' || pathname.startsWith('/app/')) {
    return;
  }
  event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) ?? Response.error()));
});
