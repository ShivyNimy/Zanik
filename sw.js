/* Zanik service worker — app shell cache, offline-first */
const CACHE = 'zanik-v7';   // bumped: new mark, bundled brand font, branded backdrop, clean start page
const SHELL = ['./', './index.html', './style.css', './app.js', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png', './assets/zanik-mark.svg', './assets/fonts/zanik-sans-500.woff2', './assets/fonts/zanik-sans-600.woff2', './assets/zanik-wall.jpg'];

self.addEventListener('install', e => {
  /* one missing shell file must never break the install */
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // never serve a stale shell to the native apps or the single-file build
  if (url.protocol === 'file:' || !/^https?:$/.test(url.protocol)) return;

  // Code is network-first: a new UI must never hide behind an old cache.
  // Still falls back to cache, so the app keeps working offline.
  if (url.origin === location.origin && /\.(?:js|css)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // App shell: cache-first (instant, works offline)
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }).catch(() => caches.match('./index.html')))
    );
    return;
  }

  // Third-party APIs (weather, news, wiki): network-first, fall back to cache
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req))
  );
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
