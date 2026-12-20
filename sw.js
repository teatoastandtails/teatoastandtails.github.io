/* Coloring Storybooks - offline shell */
const CACHE = 'cs-site-v3';
const SHELL = [
  '/', '/books/', '/creepy-cute/', '/coloring/',
  '/manifest.webmanifest', '/icon-192.png', '/icon-512.png',
  '/books/covers/tortoise.jpg', '/books/covers/lion.jpg',
  '/books/covers/creepy.jpg', '/books/covers/tails.jpg', '/books/covers/winter.jpg',
  '/books/covers/cozy.jpg', '/books/covers/fox.jpg', '/books/covers/crow.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/coloring/')) return; // the coloring app runs its own worker

  // Page navigations: network-first, cache only as the offline fallback.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('/books/'))));
    return;
  }

  // Static assets: cache-first, then network (and keep a copy).
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => {
    if (hit) return hit;
    return fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match('/books/'));
  }));
});
