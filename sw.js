/*
 * غرس — offline shell.
 *
 * The journal («نباتاتي») and the watering list live in localStorage, so they work with no network. This worker
 * is what lets the page itself open with no network: the shell is cached on install, navigations are network
 * first (a new deploy is picked up at once) and fall back to the cached page, and hashed assets are cache first.
 *
 * Nothing from the API or any other host is ever cached: a stale price or a stale diagnosis would be worse than
 * an honest error.
 *
 * v2: the cached index.html is the one file that can poison a whole deploy — an old copy points at asset files
 * a newer build deleted, and the app then hangs on its splash with nothing to show for it. So navigations are
 * fetched with cache: 'no-store', only an ok response replaces the cached copy, and the cache name changed to
 * drop every shell cached by v1.
 */
const CACHE = 'ghars-shell-v2';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './brand/icon-192.png', './brand/kufi-800.woff2', './brand/kufi-400.woff2'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const isStaticAsset = (path) =>
  path.includes('/assets/') ||
  path.includes('/ghars-web/brand/') ||
  path.includes('/ghars-web/guide/') ||
  path.includes('/ghars-web/data/') ||
  path.includes('/ghars-web/photos/') ||
  path.endsWith('.js') ||
  path.endsWith('.css') ||
  path.endsWith('.woff2');

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(request.url, { cache: 'no-store', credentials: 'same-origin' }))
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./'))),
    );
    return;
  }

  if (!isStaticAsset(url.pathname)) return;

  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        }),
    ),
  );
});
