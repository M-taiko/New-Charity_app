// Service worker of the Angular app (scope "/app/"). It makes the app
// installable and answers a page load with a plain "no connection" screen when
// the server cannot be reached. Nothing else is cached: the hashed files are
// already kept by the browser's own cache, and the API's data belongs to the
// signed-in user and must always be the server's.
const CACHE = 'charity-spa-v1';
const OFFLINE_URL = new URL('offline.html', self.registration.scope).href;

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
      // the cache storage is shared with the Blade pages: touch only our own
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('charity-spa-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') {
    return;
  }
  event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) ?? Response.error()));
});
