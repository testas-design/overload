// Offline copy of the app. Change the version whenever any file changes.
const CACHE = 'overload-2.0.0';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'v2/style.css', 'v2/figure.js', 'v2/moves.js', 'v2/data.js', 'v2/core.js', 'v2/ui.js', 'v2/body.bin', 'v2/fonts/InstrumentSans.woff2', 'v2/fonts/MartianMono.woff2', 'v2/fonts/Doto.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('overload-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
