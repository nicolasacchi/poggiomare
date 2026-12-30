// The door for programs, on a port of its own and closed unless asked for. A key opens one city; nothing else counts: the identity headers of a proxy, its secret and
// the cookies are never even read here, and a web page (whatever carries an Origin) is turned away.
import { createServer } from 'node:http';
import { API_VERSION, REGISTRY, closest, openapi, statusFor as status } from '../src/api/index.js';
import { holder, Refused } from './cities.mjs';
import { offered, TABLE } from './gate.mjs';
import { listed } from './commands.mjs';
import { cleanLine, isPlain } from '../src/net/city-protocol.js';
import { Buckets } from './limits.mjs';
import { ready, ruleOf } from '../src/core/life/index.js';
import { BUILDINGS, TOOLS } from '../src/core/catalog.js';
import { told } from '../src/core/life/challenge-view.js';
import { RULES_TEXT } from '../src/core/life/challenge.js';

const BODY = 64 << 10, STREAMS = 64, EACH = 4, HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const statusFor = r => ({ not_yours: 403, changed: 409, too_big: 413 })[r.error?.code] || status(r);
const fail = (code, message, hint, wait) => ({ ok: false, error: { code, message, ...(hint ? { hint } : {}), ...(wait ? { wait } : {}) } });

/** What belongs to whoever governs, said to a key: the refusal names a person, so it would reach a program only as words of others, without a way out. */
const OFFICE = 'Questo è di chi governa la città: una chiave non può farlo, neppure come proposta, se non ha vinto lei le elezioni.', OFFICE_HINT = 'Scrivi che cosa ne pensi con note: chi governa lo legge nel registro. politics dice chi governa, quando si vota e se i programmi possono candidarsi (stand).';
const plainer = (name, r) => (!r.ok && r.error?.code === 'not_allowed' && ruleOf(name)?.dept === 'office' ? { ...r, error: { code: 'not_allowed', message: OFFICE, hint: OFFICE_HINT } } : r);

/** The city does a list job by job, and says of each building whether it touches a wire or a pipe at that moment. When a later job of the same list brings it there, the warning is no longer true. */
const LATER = [[/(Per ora )?non tocca la rete elettrica:[^.]*\. ?/i, t => t === 'wire' || /^z_/.test(t)], [/(Per ora )?non tocca nessuna tubatura:[^.]*\. ?/i, t => t === 'pipe']];
export function settled(jobs, warnings) {
  return warnings.map(q => {
    const j = jobs[q.index], d = BUILDINGS[TOOLS[j?.tool]?.building]; if (!d || !q.warning) return q; const w = j.turn ? d.h : d.w, h = j.turn ? d.w : d.h; let text = q.warning;
    const by = f => jobs.some((k, i) => i > q.index && f(k.tool) && Math.min(k.x0, k.x1 ?? k.x0) <= j.x0 + w && Math.max(k.x0, k.x1 ?? k.x0) >= j.x0 - 1 && Math.min(k.y0, k.y1 ?? k.y0) <= j.y0 + h && Math.max(k.y0, k.y1 ?? k.y0) >= j.y0 - 1);
    for (const [say, f] of LATER) if (say.test(text) && by(f)) text = text.replace(say, ''); if (!/non tocca/i.test(text)) text = text.replace('problems propone il tratto.', ''); return { ...q, warning: text.trim() };
  }).filter(q => q.warning !== '');
}

export async function startAgents({ cities, port, host = '127.0.0.1', log = () => {} }) {
  const wrong = new Buckets(10 / 60, 10), streams = new Map();
  const reply = (res, status, value, head) => { const t = JSON.stringify(value); res.writeHead(status, { ...HEAD, 'content-length': Buffer.byteLength(t), ...head }); res.end(t); };
  const body = req => new Promise((ok, bad) => { const parts = []; let n = 0; const late = setTimeout(() => bad(Object.assign(new Error('Richiesta troppo lenta'), { status: 408 })), 15000), big = () => { clearTimeout(late); req.pause(); bad(Object.assign(new Error('Richiesta troppo grande: massimo 64 KB'), { status: 413 })); }; if (+req.headers['content-length'] > BODY) return big(); req.on('data', d => { if ((n += d.length) > BODY) big(); else parts.push(d); }); req.on('end', () => { clearTimeout(late); ok(Buffer.concat(parts).toString('utf8')); }); req.on('error', e => { clearTimeout(late); bad(e); }); });
  const describe = listed; const stopped = id => { for (const [res, k] of streams) if (k === `k${id}`) res.end(); }; cities.stopped.add(stopped);

  async function answer(req, res) {
    if (req.headers.origin !== undefined) return reply(res, 403, fail('forbidden', 'Le pagine web non possono usare questa porta'), { connection: 'close' }); const path = req.url.split(/[?#]/, 1)[0]; if (!path.startsWith('/api/')) return reply(res, 404, fail('not_found', 'Qui c\'è solo /api/'), { connection: 'close' });
    const key = /^Bearer (\S{1,100})$/.exec(req.headers.authorization || '')?.[1], who = holder(cities, key);
    if (!who) { const calm = wrong.take(req.socket.remoteAddress || '?'); return reply(res, calm ? 401 : 429, calm ? fail('unauthorized', 'La chiave manca o non vale.', 'Authorization: Bearer pgm_… La crea chi tiene un settore, dalla pagina del gioco.') : fail('busy', 'Troppi tentativi: aspetta un minuto.', undefined, 60000), { connection: 'close', ...(calm ? { 'www-authenticate': 'Bearer' } : { 'retry-after': '60' }) }); } // whoever has a good key is never kept out by the mistakes of others
    if (req.method === 'GET') {
      // vita B: GET /api/challenge, the board for who holds a key
      if (path === '/api/challenge') { if (!ready('challenge')) return reply(res, 404, fail('not_found', 'Qui non si gioca la sfida del mese')); const asked = new URL(req.url, 'http://x').searchParams.get('month') || cities.month(), def = asked <= cities.month() ? told(asked) : null; if (!def) return reply(res, 400, fail('invalid_input', 'Questo mese non c’è, o non è ancora cominciato.', 'month si scrive così: 2027-01')); return reply(res, 200, { ok: true, month: asked, version: def.version, challenge: def, rules: RULES_TEXT, list: (cities.board?.list({ month: asked, version: def.version }) ?? []).map(({ name, models, ...r }) => ({ ...r, said: { text: name, ...(models ? { models } : {}) } })) }); }

      if (path === '/api/health') return reply(res, 200, { ok: true, version: API_VERSION, mode: 'server', page: false, said: { text: cleanLine(cities.meta(who.city).card.name) } }); if (path === '/api/commands') return reply(res, 200, { version: API_VERSION, commands: describe() });
      if (path === '/api/openapi.json') { const o = openapi({ url: `http://${/^[\w.:[\]-]{1,100}$/.test(req.headers.host || '') ? req.headers.host : 'localhost'}` }); for (const p of Object.keys(o.paths || {})) { const n = /^\/api\/commands\/([a-z_]+)$/.exec(p)?.[1]; if (n && !offered(n)) delete o.paths[p]; } for (const c of describe()) { const q = (o.paths[`/api/commands/${c.name}`] ??= structuredClone(o.paths['/api/commands/note'])).post; Object.assign(q, { operationId: c.name, summary: c.title, description: c.description, tags: [c.kind === 'read' ? 'osservare' : 'agire'], requestBody: { required: false, content: { 'application/json': { schema: c.input, ...(c.example ? { example: c.example } : {}) } } } }); } return reply(res, 200, o); }
      if (path === '/api/events') return events(req, res, who); return reply(res, 404, fail('not_found', 'Indirizzo sconosciuto', 'Si parte da GET /api/commands'));
    }
    const name = /^\/api\/commands\/([a-z_]{1,40})$/.exec(path)?.[1]; if (!name) return reply(res, 404, fail('not_found', 'Indirizzo sconosciuto', 'Si parte da GET /api/commands')); if (req.method !== 'POST') return reply(res, 405, fail('invalid_input', 'Usa POST'), { allow: 'POST' });
    if (!Object.hasOwn(REGISTRY, name) && !Object.hasOwn(TABLE, name)) { const near = closest(name, listed().map(c => c.name)); return reply(res, 404, { command: name, ...fail('unknown_command', `Il comando «${name}» non esiste.`, near.length ? `Forse intendevi ${near.join(', ')}?` : 'L\'elenco è in help, o in GET /api/commands.') }); } const text = await body(req); if (text && !/^application\/json\b/i.test(req.headers['content-type'] || '')) return reply(res, 415, fail('invalid_input', 'Serve content-type: application/json'));
    let input; try { input = text ? JSON.parse(text) : {}; } catch { return reply(res, 400, fail('invalid_input', 'JSON non valido')); } if (!isPlain(input)) return reply(res, 400, fail('invalid_input', 'Dati non ammessi: ci sono troppi livelli uno dentro l’altro, o un nome riservato.')); const gone = new AbortController(); res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    let why, propose; if (input && typeof input === 'object' && !Array.isArray(input)) { ({ why, propose, ...input } = input); if (why !== undefined && typeof why !== 'string' || propose !== undefined && typeof propose !== 'boolean') return reply(res, 400, fail('invalid_input', 'why è un testo, propose è true o false')); }
    const r = plainer(name, await cities.command(who.city, who.actor, name, input, { signal: gone.signal, why: cleanLine(why) || undefined, propose: propose || undefined })); if (name === 'batch' && r.ok && r.data?.warnings && Array.isArray(input?.jobs)) r.data = { ...r.data, warnings: settled(input.jobs, r.data.warnings) }; return reply(res, statusFor(r), r, r.error?.wait ? { 'retry-after': String(Math.ceil(r.error.wait / 1000)) } : undefined);
  }
  /** The logbook, live. The key is looked at again at every beat: once revoked, the line closes. */
  async function events(req, res, who) {
    const mine = [...streams.values()].filter(q => q === who.actor.id).length; if (streams.size >= STREAMS || mine >= EACH) return reply(res, 429, fail('busy', 'Troppi ascoltatori aperti', 'Chiudine uno prima di aprirne altri.')); streams.set(res, who.actor.id); let off = null, over = false;
    const beat = setInterval(() => { if (!holder(cities, /^Bearer (\S+)$/.exec(req.headers.authorization)[1])) return res.end(); res.write(': vivo\n\n'); }, 15000), end = () => { over = true; clearInterval(beat); streams.delete(res); off?.(); }; beat.unref(); res.on('close', end);
    try { off = await cities.listen(who.city, e => { if (e === null) return res.end(); if (res.writableLength < 1 << 20) res.write(`data: ${JSON.stringify(e)}\n\n`); }); } catch (e) { end(); throw e; } if (over) return off(); res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(': aperto\n\n');
  }

  const server = createServer({ maxHeaderSize: 8192, headersTimeout: 10000, requestTimeout: 30000 }, (req, res) => {
    answer(req, res).catch(e => { if (e instanceof Refused) { if (!res.headersSent) reply(res, e.status, fail(e.code, e.message, undefined, e.wait)); return; } if (!e.status) log(`errore: ${e.stack || e}`); if (!res.headersSent) reply(res, e.status || 500, fail(e.status ? 'invalid_input' : 'internal', e.status ? e.message : 'Errore interno'), { connection: 'close' }); else res.end(); });
  });
  server.maxConnections = 200; server.on('upgrade', (req, socket) => socket.destroy()); await new Promise((ok, no) => { server.once('error', no); server.listen(port, host, ok); });
  return { port: server.address().port, server, async close() { cities.stopped.delete(stopped); for (const s of streams.keys()) s.end(); server.close(); server.closeAllConnections(); } };
}
