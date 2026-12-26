// One process: the built game, the region over HTTP and WebSocket, the data on disk.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { accept, wantsSocket } from '../bin/lib/ws.mjs';
import { PROTOCOL_VERSION } from '../src/net/protocol.js';
import { statics } from './static.mjs';
import { Store } from './store.mjs';
import { Auth } from './auth.mjs';
import { Hub, checkRegion } from './hub.mjs';
import { Buckets } from './limits.mjs';

export const SUBPROTOCOL = 'poggiomare.region.v1', MAX_MESSAGE = 2.2 * (1 << 20) | 0;
const BODY = 4096, NO_STORE = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const STATUS = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 429: 'Too Many Requests', 503: 'Service Unavailable' };

/** Returns { port, url, auth, hub, store, close() } once it is listening. */
export async function startRegionServer({ mode = 'local', secret, origins = [], host = '127.0.0.1', port = 8080, dir, dist, watch = mode === 'local', log = () => {}, now = Date.now, limits = {} } = {}) {
  const store = new Store({ dir, log, ...limits.store }); let auth, hub, data;
  try {
    const { server: kept, regions } = store.open(checkRegion); data = kept || {};
    let tail = Promise.resolve(); const save = () => { const p = tail.then(() => store.saveServer(data)); tail = p.catch(e => log(`server.json non scritto: ${e.code || e.message}`)); return p; };
    auth = new Auth({ mode, secret, origins, data, save, log, now }); await save(); hub = new Hub({ store, regions, log, now, limits }); await store.backup();
  } catch (e) { store.unlock(); throw e; }
  const files = statics(dist, { watch, log }), asks = new Buckets(limits.http?.rate ?? 20, limits.http?.burst ?? 80);

  const reply = (req, res, status, value, more) => { const b = Buffer.from(JSON.stringify(value)); res.writeHead(status, { ...NO_STORE, 'content-type': 'application/json; charset=utf-8', 'content-length': b.length, ...more }); res.end(req.method === 'HEAD' ? undefined : b); };
  const no = (req, res, status, code, text, more) => reply(req, res, status, { error: { code, text } }, more);
  const body = req => new Promise((ok, bad) => { let n = 0; const parts = []; req.on('data', d => { if ((n += d.length) > BODY) { req.pause(); bad(Object.assign(new Error('troppo grande'), { status: 413 })); } else parts.push(d); }); req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', bad); req.on('aborted', () => bad(Object.assign(new Error('interrotta'), { status: 400 }))); });

  async function region(req, res, path) {
    if (!auth.hostOk(req)) return no(req, res, 403, 'host', 'Nome del server non riconosciuto');
    const who = auth.identify(req); if (!asks.take(who ? who.id : req.socket.remoteAddress)) return no(req, res, 429, 'rate', 'Troppe richieste', { 'retry-after': '2' });
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (path === '/region/enter' || path === '/region/leave') {
      if (mode !== 'local') return no(req, res, 404, 'unknown', 'Indirizzo sconosciuto'); if (req.method !== 'POST') return no(req, res, 405, 'method', 'Usa POST', { allow: 'POST' });
      if (req.headers.origin !== undefined && !auth.originOk(req, who)) return no(req, res, 403, 'origin', 'Pagina non ammessa'); if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return no(req, res, 415, 'type', 'Serve content-type: application/json'); // a form from another page cannot send this
      if (path === '/region/leave') { req.resume(); return reply(req, res, 200, { v: PROTOCOL_VERSION }, { 'set-cookie': auth.cookie(req, '', 0) }); }
      let m; try { m = JSON.parse(await body(req)); } catch (e) { return no(req, res, e.status || 400, 'form', 'Richiesta non valida', { connection: 'close' }); }
      const r = await auth.enter(req, m); if (r.error) return reply(req, res, r.status, { error: r.error }); return reply(req, res, 200, { v: PROTOCOL_VERSION, you: r.you, pass: r.pass }, { 'set-cookie': r.cookie });
    }
    if (!read) return no(req, res, 405, 'method', 'Usa GET', { allow: 'GET, HEAD' });
    if (path === '/region/entra') { res.writeHead(302, { ...NO_STORE, location: '../?accesso=1' }); return res.end(); } // opened after a login ran out: the proxy asks for it, then this page says that it is done
    if (path === '/region/me') return !who && mode === 'proxy' ? no(req, res, 401, 'who', 'Identità mancante') : reply(req, res, 200, { v: PROTOCOL_VERSION, auth: mode, you: who && { id: who.id, name: who.name } });
    if (!who) return no(req, res, 401, 'who', 'Identità mancante'); if (path === '/region/list') return reply(req, res, 200, { v: PROTOCOL_VERSION, regions: hub.list(who) });
    const v = /^\/region\/([^/]{1,64})\/visit\/([^/]{1,64})$/.exec(path), file = v && store.visitFile(v[1], v[2]); if (!file) return no(req, res, 404, 'unknown', v ? 'Questa città non si può visitare' : 'Indirizzo sconosciuto');
    const s = createReadStream(file); s.on('error', () => { if (res.headersSent) res.destroy(); else no(req, res, 404, 'unknown', 'Questa città non si può visitare'); });
    s.on('open', () => { res.writeHead(200, { ...NO_STORE, 'content-type': 'application/json; charset=utf-8', 'content-encoding': 'gzip' }); if (req.method === 'HEAD') { s.destroy(); res.end(); } else s.pipe(res); }); res.on('close', () => s.destroy());
  }

  const server = createServer({ headersTimeout: 15000, requestTimeout: 30000, keepAliveTimeout: 100000, maxHeaderSize: 16384 }, (req, res) => { // a proxy keeps idle lines for 90 s: ours must not end first
    const path = req.url.split(/[?#]/, 1)[0];
    if (path === '/healthz') { // a full disk stops the region, not the game: a proxy that sees 503 would hide both
      const ok = files.ready; res.writeHead(ok ? 200 : 503, { ...NO_STORE, 'content-type': 'text/plain; charset=utf-8' }); return res.end(req.method === 'HEAD' ? undefined : !ok ? 'dist' : hub.stuck ? 'ok, ma il disco non accetta scritture' : 'ok'); }
    if (path === '/region.json' && (req.method === 'GET' || req.method === 'HEAD')) return reply(req, res, 200, { region: true }); // the built game carries one that says no
    if (path !== '/region' && !path.startsWith('/region/')) { try { return files.handle(req, res); } catch (e) { log(`errore: ${e.message}`); return res.destroy(); } }
    region(req, res, path).catch(e => { log(`errore: ${e.stack || e}`); if (!res.headersSent) no(req, res, 500, 'internal', 'Errore interno'); else res.destroy(); });
  });
  server.maxConnections = limits.sockets ?? 1000; server.on('clientError', (e, s) => { if (s.writable) s.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); else s.destroy(); });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy()); const nope = c => { socket.end(`HTTP/1.1 ${c} ${STATUS[c]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
    try {
      if (req.url.split('?', 1)[0] !== '/region/ws') return nope(404); if (!wantsSocket(req)) return nope(400); if (!auth.hostOk(req)) return nope(403); const who = auth.identify(req); if (!asks.take(who ? who.id : req.socket.remoteAddress)) return nope(429);
      if (!who) return nope(401); if (!auth.originOk(req, who)) { log('WebSocket rifiutato: pagina non ammessa'); return nope(403); }
      if (!String(req.headers['sec-websocket-protocol'] || '').split(',').some(t => t.trim() === SUBPROTOCOL)) return nope(400); if (hub.closed || hub.full) return nope(503);
      hub.connect(accept(req, socket, head, { protocol: SUBPROTOCOL, maxBytes: MAX_MESSAGE }), who);
    } catch (e) { log(`errore: ${e.stack || e}`); socket.destroy(); }
  });
  const tidy = async () => { try { await hub.prune(); if (mode === 'local') await auth.prune(hub.owners()); await store.backup(); } catch (e) { log(`pulizia non riuscita: ${e.code || e.message}`); } }, daily = setInterval(tidy, 6 * 36e5); daily.unref();
  try { await new Promise((ok, bad) => { server.once('error', bad); server.listen(port, host, ok); }); } catch (e) { clearInterval(daily); await hub.close(); store.unlock(); throw e; }
  let ending; const real = server.address().port;
  return { port: real, url: `http://127.0.0.1:${real}`, auth, hub, store, server, tidy, get invite() { return data.invite; },
    close() { return ending ??= (async () => { clearInterval(daily); server.close(); await hub.close(); await new Promise(r => setTimeout(r, 50)); server.closeAllConnections(); store.unlock(); })(); } };
}
