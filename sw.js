/* CampusConnect — Service Worker: network-first so updates show immediately, with offline cache fallback. */
const CACHE = 'campusconnect-v5';
const ASSETS = [
  './',
  './index.html',
  './style.css?v=17',
  './script.js?v=17',
  './data.js?v=17',
  './icons.js?v=17',
  './manifest.json',
  './assets/logo-192.png',
  './assets/floors/main-ground-floor.png',
  './assets/floors/main-1st-floor.png',
  './assets/floors/main-2nd-floor.png',
  './assets/floors/eee-layout-plan.jpg',
  './RYMEC-CampusConnect-Map.png',
  './RYMEC-Home-Hero.png',
  './RYMEC-Logo.jpg',
];

/* Pre-cache everything on install */
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

/* Remove old caches on activate */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* Network-first for same-origin requests so updated files always appear, falling back to cache offline */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
