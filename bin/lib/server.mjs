// The local server between programs and the open page. By default it answers only on 127.0.0.1, only to whoever has the token, never to a web page.
import { createServer } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { CityApi, API_VERSION, REGISTRY, openapi, statusFor } from '../../src/api/index.js';
import { cleanText } from '../../src/core/commands.js';
import { accept, wantsSocket } from './ws.mjs';
import { Mcp, MODERN, rpcError } from './mcp.mjs';

const BODY = 256 << 10, SOCKETS = 64, ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', PING = 15000, STREAMS = 8, PENDING = 32;
export const newToken = () => randomBytes(24).toString('base64url');
export const newPair = () => { let t = ''; while (t.length < 16) for (const b of randomBytes(24)) if (b < 240 && t.length < 16) t += ALPHABET[b % 30]; return t.match(/.{4}/g).join('-'); };
const hash = t => createHash('sha256').update(String(t)).digest(), same = (a, b) => timingSafeEqual(hash(a), hash(b));
/** Only the kind of address the server listens on. */
export const localAddresses = () => Object.values(networkInterfaces()).flat().filter(a => a && !a.internal && a.family === 'IPv4').map(a => a.address);
const decoded = t => { try { return decodeURIComponent(t); } catch { return t; } };
/** What a page sends back is passed on only when it has the shape of an answer. */
const proper = r => r && typeof r === 'object' && (r.ok === true || (r.ok === false && r.error && typeof r.error === 'object' && typeof r.error.code === 'string' && typeof r.error.message === 'string'));
const failure = (command, code, message, hint) => ({ ok: false, command, error: { code, message, ...(hint ? { hint } : {}) } });

/** The page, seen from here: commands go out on the socket and results come back. */
class Page {
  constructor() { this.ws = null; this.calls = new Map(); this.seq = 0; this.subs = new Set(); this.city = null; }
  get on() { return !!this.ws; }
  /** Whoever was waiting for a page that is gone, or replaced, is told at once. */
  abandon() { for (const c of this.calls.values()) c(failure('?', 'offline', 'La pagina del gioco si è scollegata a metà del comando.', 'Non so se è stato eseguito: quando torna, controlla con changes o events.')); this.calls.clear(); }
  attach(ws) {
    const old = this.ws; this.ws = ws; let alive = true; if (old) { old.close(4001, 'un\'altra pagina ha preso il suo posto'); this.abandon(); this.city = null; this.tell({ kind: 'link', text: 'Un\'altra pagina ha preso il collegamento: la città può essere diversa' }); }
    const beat = setInterval(() => { if (!alive) return ws.close(4000, 'nessuna risposta'); alive = false; ws.ping(); }, PING); beat.unref();
    ws.onpong = () => { alive = true; };
    ws.onmessage = t => { alive = true; if (this.ws !== ws) return; let m; try { m = JSON.parse(t); } catch { return ws.close(1007, 'JSON non valido'); } if (m?.t === 'result') { const c = this.calls.get(m.id); if (c) { this.calls.delete(m.id); c(proper(m.result) ? m.result : failure('?', 'internal', 'Risposta della pagina non valida')); } } else if (m?.t === 'event' && m.event && typeof m.event === 'object') this.tell(m.event); else if (m?.t === 'city') this.city = m.city && typeof m.city.name === 'string' ? cleanText(m.city.name, 60) : null; };
    ws.onclose = () => { clearInterval(beat); if (this.ws !== ws) return; this.ws = null; this.city = null; this.abandon(); this.tell({ kind: 'link', text: 'La pagina si è scollegata' }); };
  }
  tell(e) { for (const f of [...this.subs]) f(e); }
  call(name, input, actor, { signal } = {}) {
    if (!this.ws) return Promise.resolve(failure(name, 'offline', 'Nessuna pagina del gioco collegata.', 'La persona apra la città, poi il pannello «Comando esterno», e inserisca il codice stampato da «poggiomare serve».'));
    if (this.calls.size >= PENDING) return Promise.resolve(failure(name, 'busy', 'Troppi comandi in attesa.', 'Aspetta le risposte prima di mandarne altri.'));
    const id = ++this.seq, ws = this.ws, drop = () => { if (this.ws === ws) ws.send(JSON.stringify({ t: 'cancel', id })); }; return new Promise(done => { const t = setTimeout(() => { this.calls.delete(id); drop(); done(failure(name, 'timeout', 'La pagina non ha risposto in tempo.', 'Forse è in secondo piano o bloccata: riprova, controllando prima con changes.')); }, 240000); signal?.addEventListener('abort', drop, { once: true }); this.calls.set(id, r => { clearTimeout(t); signal?.removeEventListener('abort', drop); done(r.command === '?' ? { ...r, command: name } : r); }); this.ws.send(JSON.stringify({ t: 'call', id, name, input, actor })); });
  }
}

/** backend: a headless city; without it the server waits for the page. Returns { url, token, pair, port, close() } once it is listening. */
export async function startServer({ port = 7341, host = '127.0.0.1', lan = false, origins = [], token = newToken(), pair = newPair(), backend = null, rate = 20, burst = 60, log = () => {} } = {}) {
  const page = new Page(), streams = new Set(), pairBare = pair.replace(/-/g, ''), core = backend || { call: (n, i, a, o) => page.call(n, i, a, o), onEvent: f => { page.subs.add(f); return () => page.subs.delete(f); }, describe: () => CityApi.describe(), status: () => ({ mode: 'pagina', page: page.on, city: page.city }) }, mcp = new Mcp(core);
  let bucket = burst, stamp = Date.now(); const real = () => server.address().port, lanHosts = lan ? localAddresses() : [];
  const allowedHost = h => { const m = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d+))?$/i.exec(h || ''); return !!m && ['127.0.0.1', 'localhost', '[::1]', ...lanHosts].includes(m[1].toLowerCase()) && (+m[2] || 80) === real(); };
  const allowedOrigin = o => { if (origins.includes(o)) return true; try { const u = new URL(o); return u.origin === o && /^https?:$/.test(u.protocol) && ['localhost', '127.0.0.1', '[::1]', ...lanHosts].includes(u.hostname); } catch { return false; } };
  // one count for the token and one for the code: whoever tries tokens must not keep the page of the person out
  const attempts = () => { let wrong = 0, at = 0; return { miss() { const now = Date.now(); if (now - at > 60000) wrong = 0; at = now; wrong++; }, get locked() { return wrong >= 10 && Date.now() - at < 60000; } }; }, tokens = attempts(), codes = attempts();
  const ration = () => { const now = Date.now(); bucket = Math.min(burst, bucket + (now - stamp) / 1000 * rate); stamp = now; if (bucket < 1) return false; bucket--; return true; };
  const reply = (res, code, body, head = {}) => { const t = body === undefined ? '' : JSON.stringify(body); res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-length': Buffer.byteLength(t), ...head }); res.end(t); };
  const body = req => new Promise((ok, no) => { const parts = []; let n = 0, late = setTimeout(() => no(Object.assign(new Error('Richiesta troppo lenta'), { status: 408 })), 15000); if (+req.headers['content-length'] > BODY) { clearTimeout(late); return no(Object.assign(new Error('Richiesta troppo grande: massimo 256 KB'), { status: 413 })); } req.on('data', d => { n += d.length; if (n > BODY) { clearTimeout(late); req.pause(); no(Object.assign(new Error('Richiesta troppo grande: massimo 256 KB'), { status: 413 })); } else parts.push(d); }); req.on('end', () => { clearTimeout(late); ok(Buffer.concat(parts).toString('utf8')); }); req.on('error', no); });
  const stream = (req, res, start, full = { ok: false, error: { code: 'busy', message: 'Troppi ascoltatori aperti', hint: 'Chiudine uno prima di aprirne altri.' } }) => { if (streams.size >= STREAMS) { reply(res, 429, full); return null; } res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); streams.add(res); const beat = setInterval(() => res.write(': vivo\n\n'), 20000); beat.unref(); const write = m => { if (res.writableLength < 1 << 20) res.write(`data: ${JSON.stringify(m)}\n\n`); }; res.write(': aperto\n\n'); const end = start?.(write); res.on('close', () => { clearInterval(beat); streams.delete(res); end?.(); }); return write; };

  const locked429 = 'Troppi tentativi con un gettone sbagliato: aspetta un minuto', goneOf = (res, always) => { const gone = new AbortController(); res.on('close', () => { if (always || !res.writableFinished) gone.abort(); }); return gone.signal; }; // whoever asked has left: long work stops
  const server = createServer({ maxHeaderSize: 16384, requestTimeout: 30000, headersTimeout: 10000, connectionsCheckingInterval: 5000 }, async (req, res) => {
    const no = (code, message, hint, head) => reply(res, code, { ok: false, error: { code: { 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 429: 'busy' }[code] || 'invalid_input', message, ...(hint ? { hint } : {}) } }, { ...([401, 403, 408, 413].includes(code) || locked429 === message ? { connection: 'close' } : {}), ...head });
    try {
      if (!allowedHost(req.headers.host)) return no(403, 'Host non ammesso'); if (req.headers.origin !== undefined) return no(403, 'Le pagine web non possono usare questa porta'); // a program has no Origin; the game itself uses the socket
      const given = /^Bearer (\S{1,200})$/.exec(req.headers.authorization || '')?.[1]; if (!given || !same(given, token)) { if (given && !tokens.locked) tokens.miss(); return no(tokens.locked ? 429 : 401, tokens.locked ? locked429 : 'Manca il gettone, o non è quello giusto', 'Intestazione: Authorization: Bearer <gettone>. Lo stampa «poggiomare serve».', { 'www-authenticate': 'Bearer' }); }
      if (!ration()) return no(429, 'Troppe richieste', `Al massimo ${rate} al secondo.`, { 'retry-after': '1' });
      const path = new URL(req.url, 'http://x').pathname, actor = cleanText(decoded(String(req.headers['x-poggiomare-client'] || '')), 40);
      if (path === '/mcp') return await overHttp(req, res, actor, new URL(req.url, 'http://x').searchParams.get('tools') === 'compact');
      if (req.method === 'GET') { if (path === '/api/openapi.json') return reply(res, 200, openapi({ url: `http://${req.headers.host}` })); if (path === '/api/commands') return reply(res, 200, { version: API_VERSION, commands: core.describe() }); if (path === '/api/health') return reply(res, 200, { ok: true, version: API_VERSION, ...core.status() }); if (path === '/api/events') { stream(req, res, write => core.onEvent(write)); return; } }
      const name = /^\/api\/commands\/([a-z_]{1,40})$/.exec(path)?.[1];
      if (name) { if (req.method !== 'POST') return no(405, 'Usa POST', undefined, { allow: 'POST' }); if (!Object.hasOwn(REGISTRY, name)) return no(404, `Il comando «${name}» non esiste`, 'Elenco: GET /api/commands'); const text = await body(req); if (text && !/^application\/json\b/i.test(req.headers['content-type'] || '')) return no(415, 'Serve content-type: application/json'); let input; try { input = text ? JSON.parse(text) : {}; } catch (e) { return no(400, `JSON non valido: ${e.message.slice(0, 120)}`); } const r = await core.call(name, input, actor || 'http', { signal: goneOf(res) }); return reply(res, statusFor(r), r); }
      return no(404, 'Indirizzo sconosciuto', 'Si parte da GET /api/openapi.json');
    } catch (e) { if (!e.status) log(`errore: ${e.stack || e}`); if (!res.headersSent) no(e.status || 500, e.status ? e.message : 'Errore interno'); else res.end(); }
  });
  /** MCP in its streamable HTTP form: one request per POST, a stream only for subscriptions. */
  async function overHttp(req, res, actor, compact) {
    if (req.method !== 'POST') return reply(res, 405, rpcError(undefined, -32600, 'Usa POST'), { allow: 'POST' }); let m; const text = await body(req); if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return reply(res, 415, rpcError(undefined, -32600, 'Serve content-type: application/json')); try { m = JSON.parse(text); } catch { return reply(res, 400, rpcError(undefined, -32700, 'JSON non valido')); }
    const header = req.headers['mcp-protocol-version'], inside = m?.params?._meta?.['io.modelcontextprotocol/protocolVersion'], plain = v => { const b = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v || ''); return b ? Buffer.from(b[1], 'base64').toString('utf8') : v; };
    if ((header === MODERN || inside !== undefined) && m?.id !== undefined) { const wrongs = [header !== inside && 'MCP-Protocol-Version', req.headers['mcp-method'] !== m.method && 'Mcp-Method', ['tools/call', 'resources/read'].includes(m.method) && plain(req.headers['mcp-name']) !== (m.params?.name ?? m.params?.uri) && 'Mcp-Name'].filter(Boolean); if (inside !== undefined && wrongs.length) return reply(res, 400, rpcError(m.id, -32020, `Intestazione mancante o diversa dal messaggio: ${wrongs.join(', ')}`)); }
    const signal = goneOf(res, m?.method === 'subscriptions/listen');
    if (m?.method === 'subscriptions/listen') { let write = null; const r = await mcpOne(m, { send: q => { if (!write && !res.headersSent) write = stream(req, res, undefined, rpcError(m.id, -32000, 'Troppi ascoltatori aperti: chiudine uno')); write?.(q); }, compact, actor, header, http: true, signal }); if (r && !write && !res.headersSent) reply(res, httpCode(r), r); else if (r && write) { write(r); res.end(); } return; }
    // Before 2026-07-28 a client cancels with a message of its own, and ids start from zero in every client: a session name keeps them apart. Any well-formed
    // name is taken, so that a client goes on after the server was started again.
    const modern = header === MODERN || inside !== undefined, given = req.headers['mcp-session-id'], sid = !modern && /^[\w-]{16,64}$/.test(given || '') ? given : null, keyOf = id => `${sid}:${typeof id}:${id}`;
    if (sid && m?.method === 'notifications/cancelled') { running.get(keyOf(m.params?.requestId))?.abort(); res.writeHead(202); return res.end(); }
    const stop = new AbortController(), key = sid && m?.id !== undefined ? keyOf(m.id) : null; signal.addEventListener('abort', () => stop.abort(), { once: true }); if (key) running.set(key, stop);
    let r; try { r = await mcpOne(m, { compact, actor, header, http: true, signal: stop.signal }); } finally { if (key && running.get(key) === stop) running.delete(key); } if (!r) { res.writeHead(202); return res.end(); }
    // older clients read the reason only from an answer that arrives as 200
    if (!modern && r.id !== undefined && r.error?.code !== -32022) return reply(res, 200, r, m.method === 'initialize' && !r.error ? { 'mcp-session-id': randomUUID() } : undefined); reply(res, httpCode(r), r);
  }
  const running = new Map(), mcps = new Set(), mcpOne = async (m, { compact, ...o }) => { const one = new Mcp(core, { compact }); mcps.add(one); try { return await one.handle(m, o); } finally { mcps.delete(one); } }; // ids belong to a client: each HTTP request stands alone
  const httpCode = r => (!r.error ? 200 : r.error.code === -32601 ? 404 : r.error.code === -32603 ? 500 : 400);

  server.on('upgrade', (req, socket, head) => {
    const no = (code, text) => { socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); }; socket.on('error', () => {});
    if (backend || req.url !== '/link' || !wantsSocket(req)) return no(404, 'Not Found'); if (!allowedHost(req.headers.host) || !allowedOrigin(req.headers.origin)) { log(`collegamento rifiutato dalla pagina ${cleanText(String(req.headers.origin || 'senza origine'), 80)}`); return no(403, 'Forbidden'); }
    const protocols = String(req.headers['sec-websocket-protocol'] || '').split(',').map(t => t.trim()), code = protocols.find(t => t.startsWith('pair.'))?.slice(5).replace(/-/g, '').toUpperCase(); if (!protocols.includes('poggiomare.v1')) return no(400, 'Bad Request');
    if (codes.locked) return no(429, 'Too Many Requests'); if (!code || !same(code, pairBare)) { codes.miss(); return no(401, 'Unauthorized'); }
    page.attach(accept(req, socket, head, { protocol: 'poggiomare.v1' })); log('pagina del gioco collegata');
  });
  server.maxConnections = SOCKETS; // a local program that opens hundreds must not exhaust the others
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, lan ? '0.0.0.0' : host, ok); });
  return { port: real(), url: `http://127.0.0.1:${real()}`, token, pair, page, lanHosts, server, call: core.call, async close() { for (const q of mcps) q.close(); mcp.close(); page.ws?.close(1001, 'il server si chiude'); await new Promise(r => setTimeout(r, 30)); for (const s of streams) s.end(); server.close(); server.closeAllConnections(); } };
}
