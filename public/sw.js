// Offline play. The build fills in its id and the list of its files; pages come from the network when there is one, files from the cache.
// The page kept for offline use is the one of the installation, with all its parts: a newer page seen online waits for its own worker.
const BUILD = '__BUILD__', FILES = [/*__FILES__*/], CACHE = 'poggiomare-' + BUILD;
const SHELL = ['./', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll([...SHELL.map(u => new Request(u, { cache: 'reload' })), ...FILES])).then(() => self.skipWaiting())); });
// The previous build stays: a page opened before the update may still ask for one of its files.
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('poggiomare-') && n !== CACHE).slice(0, -1).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
const mine = () => caches.open(CACHE), put = async (req, res) => { if (res.ok && res.type === 'basic') await (await mine()).put(req, res.clone()).catch(() => {}); return res; };
self.addEventListener('fetch', e => {
  const { request: r } = e, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r).catch(async () => (await (await mine()).match('./')) || caches.match('./'))); return; }
  if (/\/assets\//.test(u.pathname)) e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(x => /html/.test(x.headers.get('content-type')) ? Response.error() : put(r, x)))); else e.respondWith(fetch(r).then(x => put(r, x)).catch(() => caches.match(r).then(hit => hit || Response.error())));
});
