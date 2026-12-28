// The shell of the installed page: it opens at once and, without a network, says that a server is needed. Cities are never here. The build fills in its id and the list of its files.
// Pages come from the network when there is one. The page kept is the one of the installation, with all its parts: a newer page seen online waits for its own worker.
const BUILD = '__BUILD__', FILES = [/*__FILES__*/], CACHE = 'poggiomare-' + BUILD, HEAVY = /\/(three|engine|local)[-.]/;
const SHELL = ['./', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll([...SHELL.map(u => new Request(u, { cache: 'reload' })), ...FILES.filter(f => !HEAVY.test(f))])).then(() => self.skipWaiting())); });
// The previous build stays: a page opened before the update may still ask for one of its files.
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('poggiomare-') && n !== CACHE).slice(0, -1).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
const mine = () => caches.open(CACHE), put = async (req, res) => { if (res.ok && res.type === 'basic') await (await mine()).put(req, res.clone()).catch(() => {}); return res; };
self.addEventListener('fetch', e => {
  const { request: r } = e, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || /\/region(\/|\.json$)/.test(u.pathname)) return; // who you are and the cities are never kept
  if (r.mode === 'navigate') { // a proxy answers in the place of a server that is restarting: the page comes up all the same and says it
    const kept = async () => (await (await mine()).match('./')) || caches.match('./'), home = u.pathname === new URL('./', location).pathname; e.respondWith(fetch(r).then(async x => (x.status >= 500 || x.status === 404 && home) && (await kept()) || x, kept)); return; }
  if (/\/assets\//.test(u.pathname)) e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(x => /html/.test(x.headers.get('content-type')) ? Response.error() : put(r, x)))); else e.respondWith(fetch(r).then(x => put(r, x)).catch(() => caches.match(r).then(hit => hit || Response.error())));
});
