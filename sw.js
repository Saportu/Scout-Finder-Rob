// Keeps a copy of the app on the device so it opens with no signal. Raise the number when any file changes.
const CACHE = 'scout-finder-4', FILES = ['./', 'index.html', 'style.css', 'data.js', 'core.js', 'app.js', 'manifest.webmanifest', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('scout-finder-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const live = new URL(e.request.url).pathname.endsWith('/api/live');
  // Live stats: network first, last good answer when offline. Everything else: saved copy first.
  e.respondWith(live
    ? fetch(e.request).then(async r => { if (r.ok) await (await caches.open('scout-live')).put(e.request, r.clone()); return r.ok ? r : (await caches.match(e.request)) || r; }).catch(async () => (await caches.match(e.request)) || Response.error())
    : caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
