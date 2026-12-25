// Offline play: network first for pages, cache first for hashed assets.
const CACHE = 'poggiomare-v1';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './manifest.webmanifest', './icon.svg', './icon-maskable.svg'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('poggiomare-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
const put = (req, res) => { if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
self.addEventListener('fetch', e => {
  const { request: r } = e, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r).then(x => put('./', x)).catch(() => caches.match('./'))); return; }
  if (/\/assets\//.test(u.pathname)) e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(x => put(r, x)))); else e.respondWith(fetch(r).then(x => put(r, x)).catch(() => caches.match(r).then(hit => hit || Response.error())));
});
