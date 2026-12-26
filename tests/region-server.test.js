import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { connect } from 'node:net';
import { randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { mkdtempSync, rmSync, readdirSync, writeFileSync, readFileSync, mkdirSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startRegionServer, SUBPROTOCOL } from '../server/app.mjs';
import { Auth, newCode } from '../server/auth.mjs';
import { Store } from '../server/store.mjs';
import { statics } from '../server/static.mjs';
import { ledgerBalance, cleanRegion } from '../src/net/protocol.js';
import { Game } from '../src/core/game.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 });
const SECRET = 'segreto-di-prova-lungo-abbastanza', ORIGIN = 'https://gioco.example.org', wait = ms => new Promise(r => setTimeout(r, ms));
let root, dist, turn = 0, save;
const folder = () => { const d = join(root, `dati-${++turn}`); mkdirSync(d); return d; };
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'pg-region-')); dist = join(root, 'dist'); mkdirSync(join(dist, 'assets'), { recursive: true }); mkdirSync(join(dist, '.git')); mkdirSync(join(dist, 'guida'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>prova</title>'); writeFileSync(join(dist, 'guida', 'index.html'), 'guida'); writeFileSync(join(dist, 'assets', 'app-abc123.js'), 'export const a = 1;\n'.repeat(400)); writeFileSync(join(dist, 'icon.png'), randomBytes(3000)); writeFileSync(join(dist, 'region.json'), '{"region":false}');
  writeFileSync(join(dist, '.env'), 'NASCOSTO'); writeFileSync(join(dist, '.git', 'config'), 'NASCOSTO'); writeFileSync(join(root, 'fuori.txt'), 'FUORI'); symlinkSync(join(root, 'fuori.txt'), join(dist, 'legame.txt'));
  save = Game.create({ size: 'small', seed: 'visita', name: 'Visitata' }).save();
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** A raw request: any path, any header. */
const raw = (s, path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const r = request({ host: '127.0.0.1', port: s.port, path, method, headers }, q => { const parts = []; q.on('data', d => parts.push(d)); q.on('end', () => { const buf = Buffer.concat(parts); let json; try { json = JSON.parse(buf); } catch { /* not JSON */ } ok({ status: q.statusCode, headers: q.headers, buf, text: buf.toString(), json }); }); }); r.on('error', no); r.end(body); });
const enter = (s, body, headers = {}) => raw(s, '/region/enter', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const as = (user, more = {}) => ({ 'x-region-proxy': SECRET, 'remote-user': user, origin: ORIGIN, ...more });

/** A mayor with a line: say(message), until(test), op(op). */
class Mayor {
  constructor(s, headers, protocols = [SUBPROTOCOL]) { this.got = []; this.seq = 0; this.waiting = new Set(); const ws = this.ws = new WebSocket(`ws://127.0.0.1:${s.port}/region/ws`, { protocols, headers }); this.closed = new Promise(r => { ws.onclose = e => { this.code = e.code; r(e.code); }; }); ws.onmessage = e => { const m = JSON.parse(e.data); this.got.push(m); if (m.region) this.region = m.region; for (const f of this.waiting) f(); }; this.opened = new Promise(r => { ws.onopen = () => r(true); this.closed.then(() => r(false)); ws.onerror = () => r(false); }); }
  say(m) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  until(test, ms = 8000) { return new Promise((ok, no) => { const look = () => { const m = this.got.find(test); if (m) { clearTimeout(t); this.waiting.delete(look); ok(m); } }, t = setTimeout(() => { this.waiting.delete(look); no(new Error(`mai arrivato: ${test}\n${JSON.stringify(this.got.map(m => ({ ...m, region: undefined }))).slice(-1500)}`)); }, ms); this.waiting.add(look); look(); }); }
  async hello(region) { await this.opened; this.got = []; this.say({ t: 'hello', v: 1, ...(region ? { region } : {}) }); return this.until(m => (region ? m.t === 'region' : m.t === 'welcome')); }
  async op(op, id = `prova-${++this.seq}-${Math.random().toString(36).slice(2, 8)}0`) { this.say({ t: 'op', id, op }); return this.until(m => m.t === 'result' && m.id === id); }
  close() { this.ws.close(); return this.closed; }
}
const pack = o => gzipSync(JSON.stringify(o)).toString('base64');
const snap = (o = {}) => ({ name: 'x', mayor: 'x', year: 1950, month: 3, age: 12, population: 900, approval: 60, jobs: 300, workforce: 400, unemployment: 4, power: { supply: 900, demand: 200 }, water: { supply: 900, demand: 200 }, waste: { capacity: 500, produced: 100 }, links: Object.fromEntries('NESW'.split('').map(d => [d, { road: true, rail: true, wire: true, pipe: true }])), crews: { fire: 2, police: 2, medic: 2 }, ...o });
/** Two mayors, one region, two cities side by side. */
async function town(s) {
  const a = new Mayor(s, as('anna')), b = new Mayor(s, as('bruno')); await a.hello(); const made = (await a.op({ t: 'create', name: 'Golfo', w: 2, h: 2 })).made; await a.hello(made); await b.hello(made);
  await a.op({ t: 'join', x: 0, y: 0, city: { id: 'citta-a1', name: 'Alfa' } }); await b.op({ t: 'join', x: 1, y: 0, city: { id: 'citta-b1', name: 'Beta' } }); return { a, b, made };
}
const proxied = (dir, more = {}) => startRegionServer({ mode: 'proxy', secret: SECRET, origins: [ORIGIN], port: 0, dir, dist, ...more });

describe('una città, un golfo', () => {
  let s, a, b, made, other;
  beforeAll(async () => { s = await proxied(folder()); ({ a, b, made } = await town(s)); other = (await a.op({ t: 'create', name: 'Altro', w: 2, h: 2 })).made; await a.hello(other); await b.hello(other); }); afterAll(() => s.close());
  it('chi è già in un golfo non entra in un secondo con la stessa città', async () => { const r = await a.op({ t: 'join', x: 0, y: 0, city: { id: 'citta-a1', name: 'Alfa' } }); expect(r.ok).toBe(false); expect(r.error.code).toBe('elsewhere'); });
  it('ma nessuno può tenere fuori un altro usando il suo id', async () => { expect((await a.op({ t: 'join', x: 0, y: 0, city: { id: 'citta-b1', name: 'Finta' } })).ok).toBe(true); expect(s.hub.rooms.get(made).region.cities['citta-b1'].owner).not.toBe(s.hub.rooms.get(other).region.cities['citta-b1'].owner); });
  it('dopo essere uscita può entrare', async () => { await a.hello(made); await a.op({ t: 'leave', city: 'citta-a1' }); await a.hello(other); expect((await a.op({ t: 'join', x: 1, y: 1, city: { id: 'citta-a1', name: 'Alfa' } })).ok).toBe(true); });
});

describe('file del gioco', () => {
  let s; beforeAll(async () => { s = await proxied(folder()); }); afterAll(() => s.close());
  it('pagina, tipi e memoria del browser', async () => {
    const p = await raw(s, '/'), j = await raw(s, '/assets/app-abc123.js'), i = await raw(s, '/icon.png'); expect(p.status).toBe(200); expect(p.headers['content-type']).toMatch('text/html'); expect(p.headers['cache-control']).toBe('no-cache'); expect(p.headers['x-content-type-options']).toBe('nosniff');
    expect(j.headers['cache-control']).toMatch(/max-age=31536000.*immutable/); expect(j.headers['content-type']).toMatch('text/javascript'); expect(i.headers['content-type']).toBe('image/png'); expect(i.headers['content-encoding']).toBeUndefined(); expect((await raw(s, '/guida/')).text).toBe('guida'); expect((await raw(s, '/?x=1')).status).toBe(200);
  });
  it('comprime solo per chi lo chiede', async () => { const g = await raw(s, '/assets/app-abc123.js', { headers: { 'accept-encoding': 'gzip' } }), n = await raw(s, '/assets/app-abc123.js', { headers: { 'accept-encoding': 'gzip;q=0, br;q=0' } }); expect(g.headers['content-encoding']).toBe('gzip'); expect(g.headers.vary).toBe('Accept-Encoding'); expect(gunzipSync(g.buf).equals(n.buf)).toBe(true); expect(n.headers['content-encoding']).toBeUndefined(); expect((await raw(s, '/assets/app-abc123.js', { headers: { 'accept-encoding': 'gzip, br' } })).headers['content-encoding']).toBe('br'); });
  it('ETag e HEAD', async () => { const a = await raw(s, '/'), h = await raw(s, '/', { method: 'HEAD' }), b = await raw(s, '/', { headers: { 'if-none-match': `W/"altro", ${a.headers.etag}` } }); expect(b.status).toBe(304); expect(b.buf.length).toBe(0); expect(h.buf.length).toBe(0); expect(h.headers['content-length']).toBe(a.headers['content-length']); expect((await raw(s, '/', { method: 'POST' })).status).toBe(405); });
  it('non si esce dalla cartella e i file nascosti non ci sono', async () => { for (const p of ['/../fuori.txt', '/%2e%2e/fuori.txt', '/..%2ffuori.txt', '/assets/../../fuori.txt', '//etc/passwd', '/.env', '/%2eenv', '/.git/config', '/legame.txt', '/assets/', '/niente', '/index.html%00', '/__proto__', '/assets\\..\\.env']) { const r = await raw(s, p); expect(r.status, p).toBe(404); expect(r.text).not.toMatch(/NASCOSTO|FUORI/); } expect((await raw(s, '/%zz')).status).toBe(400); });
  it('dice che la regione c’è, e che sta bene', async () => { expect((await raw(s, '/region.json')).json).toEqual({ region: true }); expect((await raw(s, '/healthz')).text).toBe('ok'); });
  it('una nuova costruzione si vede senza riavviare', async () => { const d = join(root, 'dist2'); mkdirSync(d); writeFileSync(join(d, 'index.html'), 'uno'); const now = vi.spyOn(Date, 'now'), f = statics(d, { watch: true }), ask = () => { let out; f.handle({ method: 'GET', url: '/', headers: {} }, { writeHead() {}, end(b) { out = String(b); } }); return out; }; try { expect(ask()).toBe('uno'); writeFileSync(join(d, 'index.html'), 'due!'); now.mockReturnValue(9e12); expect(ask()).toBe('due!'); } finally { now.mockRestore(); } });
});

describe('identità dietro il proxy', () => {
  let s, logs; beforeAll(async () => { logs = []; s = await proxied(folder(), { log: t => logs.push(t) }); }); afterAll(() => s.close());
  const me = headers => raw(s, '/region/me', { headers });
  it('senza segreto non parte', async () => { for (const secret of [undefined, '', 'corto']) await expect(proxied(folder(), { secret })).rejects.toThrow(/REGION_PROXY_SECRET/); });
  it('un Remote-User senza il segreto giusto non vale', async () => { for (const h of [{ 'remote-user': 'anna' }, { 'remote-user': 'anna', 'x-region-proxy': 'x' }, { 'remote-user': 'anna', 'x-region-proxy': SECRET + 'x' }, { 'x-region-proxy': SECRET }, { 'x-region-proxy': SECRET, 'remote-user': '' }, { 'x-region-proxy': SECRET, 'remote-user': 'anna,bruno' }, { 'x-region-proxy': SECRET, 'remote-user': ['anna', 'bruno'] }, { 'x-region-proxy': ['x', SECRET], 'remote-user': 'anna' }]) expect((await me(h)).status, JSON.stringify(h)).toBe(401); expect((await raw(s, '/region/list', { headers: { 'remote-user': 'anna' } })).status).toBe(401); });
  it('l’id non racconta l’utente e l’indirizzo e-mail non si vede', async () => { const r = (await me(as('anna.rossi@posta.example', { 'remote-name': 'anna.rossi@posta.example' }))).json; expect(JSON.stringify(r)).not.toMatch(/anna|rossi|posta|@/i); expect(r.you.id).toMatch(/^m[0-9a-f]{20}$/); expect(r.auth).toBe('proxy'); expect((await me(as('anna.rossi@posta.example'))).json.you.id).toBe(r.you.id); });
  it('mostra il nome del proxy, anche con gli accenti, ripulito', async () => { expect((await me(as('nic', { 'remote-name': Buffer.from('Niccolò  Però').toString('latin1') }))).json.you.name).toBe('Niccolò Però'); expect((await me(as('nic'))).json.you.name).toBe('nic'); });
  it('il WebSocket accetta solo la pagina giusta', async () => { for (const [h, open] of [[as('anna'), true], [as('anna', { origin: 'https://evil.example' }), false], [as('anna', { origin: 'null' }), false], [as('anna', { origin: undefined }), false], [{ 'remote-user': 'anna', origin: ORIGIN }, false]]) { const m = new Mayor(s, Object.fromEntries(Object.entries(h).filter(e => e[1] !== undefined))); expect(await m.opened, JSON.stringify(h)).toBe(open); if (open) await m.close(); } });
  it('l’ingresso con invito qui non esiste, e i registri non hanno segreti', async () => { expect((await enter(s, { code: 'x', name: 'Zoe' })).status).toBe(404); expect(logs.join('\n')).not.toMatch(/segreto|anna|posta/); });
});

describe('identità in casa', () => {
  let s, dir; beforeEach(async () => { dir = folder(); s = await startRegionServer({ port: 0, dir, dist }); }); afterEach(() => s.close());
  it('invito, cookie, codice di rientro', async () => {
    expect((await raw(s, '/region/me')).json).toMatchObject({ auth: 'local', you: null }); const r = await enter(s, { code: s.invite.toLowerCase().replaceAll('-', ' '), name: ' Zoe  Blu ' }); expect(r.status).toBe(200); expect(r.json.you.name).toBe('Zoe Blu'); const cookie = r.headers['set-cookie'][0]; expect(cookie).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await raw(s, '/region/me', { headers: { cookie: cookie.split(';')[0] } })).json.you).toEqual(r.json.you); expect((await enter(s, { code: s.invite, name: 'zoe blu' })).status).toBe(409); expect((await enter(s, { code: s.invite, pass: r.json.pass })).json.you).toEqual(r.json.you); expect((await enter(s, { code: s.invite, pass: newCode() })).status).toBe(403);
    expect(readFileSync(join(dir, 'server.json'), 'utf8')).not.toContain(r.json.pass); await s.close(); s = await startRegionServer({ port: 0, dir, dist }); expect((await raw(s, '/region/me', { headers: { authorization: `Bearer ${r.json.pass}` } })).json.you).toEqual(r.json.you);
  });
  it('chi indovina viene fermato, anche col codice giusto', async () => { for (let k = 0; k < 10; k++) expect((await enter(s, { code: newCode(), name: 'Ugo' })).status).toBe(403); expect((await enter(s, { code: s.invite, name: 'Ugo' })).status).toBe(429); });
  it('intestazioni del proxy, altre pagine e altri nomi non servono a nulla', async () => { expect((await raw(s, '/region/me', { headers: as('anna') })).json.you).toBeNull(); expect((await enter(s, { code: s.invite, name: 'Ugo' }, { origin: 'http://evil.example' })).status).toBe(403); expect((await raw(s, '/region/me', { headers: { host: 'evil.example' } })).status).toBe(403); expect((await raw(s, '/region/enter', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status).toBe(415); });
  it('col cookie serve anche la pagina giusta; con il codice no', async () => {
    const r = await enter(s, { code: s.invite, name: 'Ugo' }), cookie = r.headers['set-cookie'][0].split(';')[0], tries = [[{ cookie }, undefined, false], [{ cookie, origin: 'http://evil.example' }, undefined, false], [{ cookie, origin: s.url }, undefined, true], [{}, [SUBPROTOCOL, `pass.${r.json.pass}`], true], [{}, [SUBPROTOCOL, 'pass.sbagliato'], false], [{}, undefined, false]];
    for (const [h, p, open] of tries) { const m = new Mayor(s, h, p); expect(await m.opened, JSON.stringify(h)).toBe(open); if (open) { expect((await m.hello()).you.name).toBe('Ugo'); await m.close(); } }
  });
  it('dimentica dopo mezzo anno chi non possiede nulla', async () => { const auth = new Auth({ mode: 'local', data: { users: { m1: { name: 'A', pass: 'p1', seen: 1 }, m2: { name: 'B', pass: 'p2', seen: 1 }, m3: { name: 'C', pass: 'p3', seen: Date.now() } } }, save: async () => {} }); expect(await auth.prune(new Set(['m2']))).toBe(1); expect(Object.keys(auth.data.users)).toEqual(['m2', 'm3']); });
});

describe('regione sul filo', () => {
  let s, dir, a, b, made; beforeEach(async () => { dir = folder(); s = await proxied(dir); ({ a, b, made } = await town(s)); }); afterEach(() => s.close());
  it('un dono parte una volta e arriva una volta, anche ripetuto e dopo un riavvio', async () => {
    const one = await a.op({ t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 500, note: 'auguri' }, 'dono-0001'); expect(one.ok).toBe(true); const e = await b.until(m => m.t === 'entries' && m.city === 'citta-b1'); expect(e.entries.at(-1)).toMatchObject({ amount: 500, sum: 500, kind: 'gift' });
    a.got = []; expect((await a.op({ t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 500 }, 'dono-0001')).ok).toBe(true); b.say({ t: 'ack', city: 'citta-b1', ids: [e.entries.at(-1).id] }); await wait(100); await s.close(); expect(await a.closed).toBe(1001); s = await proxied(dir);
    const a2 = new Mayor(s, as('anna')), b2 = new Mayor(s, as('bruno')); await a2.hello(made); await b2.hello(made); expect(await a2.op({ t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 500 }, 'dono-0001')).toMatchObject({ ok: true, repeated: true });
    const r = s.hub.rooms.get(made).region; expect(r.cities['citta-b1'].book.sum).toBe(500); expect(ledgerBalance(r)).toBe(0); expect(b2.got.some(m => m.t === 'entries')).toBe(false); expect(a2.got.some(m => m.t === 'entries')).toBe(true);
  });
  it('nessuno agisce per la città di un altro, e gli id altrui non si vedono', async () => { expect(await b.op({ t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 5 })).toMatchObject({ ok: false, error: { code: 'not_yours', text: expect.any(String) } }); b.say({ t: 'snap', city: 'citta-a1', snap: snap() }); expect((await b.until(m => m.t === 'error')).code).toBe('not_yours'); const ida = (await a.hello(made), a.got.find(m => m.t === 'welcome').you.id); expect(JSON.stringify(b.got)).not.toContain(ida); expect((await b.until(m => m.t === 'presence' && m.online.length === 2)).online.sort()).toEqual(['citta-a1', 'citta-b1']); });
  it('create ripetuto dà lo stesso golfo; oltre tre non si va', async () => { const x = await b.op({ t: 'create', name: 'Uno', w: 2, h: 2 }, 'crea-0001'); b.got = []; expect(await b.op({ t: 'create', name: 'Uno', w: 2, h: 2 }, 'crea-0001')).toMatchObject({ ok: true, made: x.made }); await b.op({ t: 'create', name: 'Due', w: 2, h: 2 }); await b.op({ t: 'create', name: 'Tre', w: 2, h: 2 }); expect((await b.op({ t: 'create', name: 'Quattro', w: 2, h: 2 })).error.code).toBe('too_many_regions'); expect((await raw(s, '/region/list', { headers: as('bruno') })).json.regions.filter(r => r.mine)).toHaveLength(3); });
  it('le fotografie arrivano agli altri: subito la prima, poi una ogni cinque secondi, l’ultima', async () => { a.say({ t: 'snap', city: 'citta-a1', snap: snap({ population: 1 }) }); await b.until(m => m.region?.cities['citta-a1']?.snap?.population === 1); for (const population of [2, 3, 4]) a.say({ t: 'snap', city: 'citta-a1', snap: snap({ population }) }); await b.until(m => m.region?.cities['citta-a1']?.snap?.population === 4); expect(b.got.some(m => [2, 3].includes(m.region?.cities['citta-a1']?.snap?.population))).toBe(false); });
  it('visita: si pubblica, si apre, si toglie, e sparisce con la città', async () => {
    const data = pack(save); a.say({ t: 'visit', city: 'citta-a1', data }); await b.until(m => m.region?.visits?.['citta-a1']); const url = `/region/${made}/visit/citta-a1`, r = await raw(s, url, { headers: as('bruno') }); expect(r.headers['content-encoding']).toBe('gzip'); expect(Game.load(JSON.parse(gunzipSync(r.buf))).state.name).toBe('Visitata'); expect((await raw(s, url)).status).toBe(401); expect((await raw(s, url.replace('a1', 'b1'), { headers: as('bruno') })).status).toBe(404); expect((await raw(s, `/region/${made}/visit/..%2f..%2fserver`, { headers: as('bruno') })).status).toBe(404);
    a.say({ t: 'visit', city: 'citta-a1', data }); expect((await a.until(m => m.t === 'error')).code).toBe('visit_early'); a.say({ t: 'visit', city: 'citta-a1', data: null }); await wait(200); expect((await raw(s, url, { headers: as('bruno') })).status).toBe(404); a.say({ t: 'visit', city: 'citta-a1', data }); await wait(300); expect((await raw(s, url, { headers: as('bruno') })).status).toBe(200); await a.op({ t: 'leave', city: 'citta-a1' }); await wait(100); expect((await raw(s, url, { headers: as('bruno') })).status).toBe(404);
  });
  it('rifiuta copie che non sono città, o che si gonfiano', async () => { for (const data of ['', '!!!!', Buffer.from('ciao').toString('base64'), pack({ a: 1 }), gzipSync(Buffer.concat([Buffer.from('{"format":"poggiomare","x":"'), Buffer.alloc(30 << 20, 65)])).toString('base64')]) { a.got = []; a.say({ t: 'visit', city: 'citta-a1', data }); expect((await a.until(m => m.t === 'error')).code).toBe('visit'); } expect(s.store.visits.size).toBe(0); });
  it('se il disco non accetta, nulla è successo e si può ripetere', async () => { const real = s.store.saveRegion; s.store.saveRegion = async () => { throw Object.assign(new Error(), { code: 'ENOSPC' }); }; expect((await a.op({ t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 9 }, 'dono-0002')).error.code).toBe('disk'); expect(s.hub.rooms.get(made).region.cities['citta-b1'].book.sum).toBe(0); expect((await raw(s, '/healthz')).status).toBe(200); s.store.saveRegion = real; a.got = []; expect((await a.op({ t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 9 }, 'dono-0002')).ok).toBe(true); expect(s.hub.rooms.get(made).region.cities['citta-b1'].book.sum).toBe(9); });
  it('una regione che non c’è più si dice', async () => { a.got = []; a.say({ t: 'hello', v: 1, region: 'g1-niente' }); expect((await a.until(m => m.t === 'error')).code).toBe('region'); });
  it('un golfo vuoto da un mese si toglie, uno abitato no', async () => { const x = (await b.op({ t: 'create', name: 'Vuoto', w: 2, h: 2 })).made; for (const r of s.hub.rooms.values()) r.touched = 0; await s.tidy(); expect(s.hub.rooms.has(x)).toBe(false); expect(s.hub.rooms.has(made)).toBe(true); expect(readdirSync(join(dir, 'regions')).filter(f => f.startsWith(x))).toEqual([]); });
});

describe('chi manda cose strane', () => {
  let s; beforeEach(async () => { s = await proxied(folder(), { limits: { helloMs: 400, linesEach: 3 } }); }); afterEach(() => s.close());
  const alive = async () => { const m = new Mayor(s, as('sano')); expect((await m.hello()).t).toBe('welcome'); await m.close(); };
  it('chiude senza cadere', async () => {
    for (const [t, code] of [['{', 1008], ['null', 1000], ['[]', 1000], ['{"t":"op"}', 1000], ['{"t":"hello","v":99}', 4003], ['{"t":"op","id":"abcd-1","op":{"t":"say","text":"x"}}', 1008], ['['.repeat(9000), 1008], [JSON.stringify({ t: 'hello', v: 1, x: 'x'.repeat(20000) }), 1008], ['{"t":"visit","city":"citta-1","data":"' + '['.repeat(2.4e6) + '"}', 1009], ['{"__proto__":{"t":"hello"},"constructor":1}', 1000]]) { const m = new Mayor(s, as('strano')); await m.opened; m.say(t); if (code === 1000) { await wait(30); await m.close(); } else expect(await m.closed, t.slice(0, 40)).toBe(code); } await alive();
  });
  it('byte a caso dopo la stretta di mano', async () => { for (let k = 0; k < 20; k++) await new Promise(done => { const c = connect(s.port, '127.0.0.1'); c.on('error', () => {}); c.on('close', done); c.write(`GET /region/ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Protocol: ${SUBPROTOCOL}\r\nOrigin: ${ORIGIN}\r\nRemote-User: strano\r\nX-Region-Proxy: ${SECRET}\r\n\r\n`); c.once('data', () => { c.write(randomBytes(400)); setTimeout(() => c.destroy(), 40); }); }); await alive(); });
  it('chi tace, chi apre troppe linee, chi parla troppo', async () => {
    const mute = new Mayor(s, as('muto')); expect(await mute.closed).toBe(1008); const many = [1, 2, 3, 4].map(() => new Mayor(s, as('tanti'))); await Promise.all(many.map(m => m.opened)); expect(await Promise.race(many.map(m => m.closed))).toBe(4002);
    const loud = new Mayor(s, as('forte')); await loud.hello(); for (let k = 0; k < 90; k++) loud.say({ t: 'op', id: `chiasso-${k}`, op: { t: 'say', text: 'x' } }); await loud.until(m => m.t === 'result' && m.error?.code === 'rate'); for (let k = 0; k < 600; k++) loud.say({ t: 'ack', city: 'citta-1', ids: [] }); expect(await loud.closed).toBe(1008); await alive();
  });
  it('richieste HTTP storte', async () => { const send = t => new Promise(done => { const c = connect(s.port, '127.0.0.1'); let o = ''; c.on('data', d => { o += d; }); c.on('close', () => done(o)); c.on('error', () => done(o)); c.write(t); setTimeout(() => c.end(), 200); }); expect(await send('CIAO\r\n\r\n')).toMatch(/^HTTP\/1\.1 400/); await send('GET http://[ HTTP/1.1\r\nHost: x\r\n\r\n'); await send('GET /region/ws HTTP/1.1\r\nHost: x\r\nUpgrade: boh\r\nConnection: Upgrade\r\n\r\n'); await alive(); });
});

describe('chi legge piano', () => {
  let s, a, made; beforeEach(async () => { s = await proxied(folder(), { limits: { maxWaiting: 1 << 20 } }); ({ a, made } = await town(s)); }); afterEach(() => s.close());
  it('salta le versioni di mezzo e non riempie la memoria', async () => {
    const line = [...s.hub.lines].find(l => l.who.id === s.auth.inner('bruno')), sent = []; let waiting = 1e5; Object.defineProperty(line.ws, 'waiting', { get: () => waiting }); line.ws.send = t => sent.push(JSON.parse(t)); for (let k = 0; k < 5; k++) await a.op({ t: 'say', text: `ciao ${k}` }); await wait(250); expect(sent).toHaveLength(0); expect(line.behind).toBe(true);
    waiting = 0; line.ws.ondrain(); expect(sent).toHaveLength(1); expect(sent[0].rev).toBe(s.hub.rooms.get(made).region.rev); expect(sent[0].region.chat.at(-1).text).toBe('ciao 4'); waiting = 2 << 20; line.raw('x'); expect(s.hub.lines.has(line)).toBe(false);
  });
});

describe('dati sul disco', () => {
  let dir, s; beforeEach(async () => { dir = folder(); s = await proxied(dir); await town(s); await s.close(); }); afterEach(() => s.close());
  const file = () => join(dir, 'regions', readdirSync(join(dir, 'regions')).find(f => f.endsWith('.json')));
  it('un file rovinato si mette da parte e vale la copia di riserva', async () => { s = await proxied(dir); await s.close(); writeFileSync(file(), readFileSync(file(), 'utf8').slice(0, 300)); s = await proxied(dir); expect(Object.keys([...s.hub.rooms.values()][0].region.cities)).toEqual(['citta-a1', 'citta-b1']); expect(readdirSync(join(dir, 'regions')).some(f => f.includes('rovinato'))).toBe(true); });
  it('dati di una versione più nuova non si toccano: il server non parte', async () => { const t = readFileSync(file(), 'utf8').replace('"v":1', '"v":99'); writeFileSync(file(), t); await expect(proxied(dir)).rejects.toThrow(/più nuova/); expect(readFileSync(file(), 'utf8')).toBe(t); expect(existsSync(join(dir, 'lock'))).toBe(false); });
  it('senza la chiave non parte, invece di togliere le città a tutti', async () => { rmSync(join(dir, 'server.json')); rmSync(join(dir, 'server.json.bak'), { force: true }); await expect(proxied(dir)).rejects.toThrow(/server\.json/); });
  it('i resti di una scrittura a metà si buttano', async () => { writeFileSync(file() + '.9-9.tmp', '{"for'); s = await proxied(dir); expect(readdirSync(join(dir, 'regions')).some(f => f.endsWith('.tmp'))).toBe(false); });
  it('lo spazio delle visite ha un tetto: vanno via le più vecchie', async () => { const st = new Store({ dir, maxVisitsBytes: 2500 }); st.open(); for (const c of ['c-1', 'c-2', 'c-3']) { await st.saveVisit('g1-x', c, Buffer.alloc(1000)); await wait(5); } expect([...st.visits.keys()]).toEqual(['g1-x/c-2', 'g1-x/c-3']); expect(readdirSync(join(dir, 'visits', 'g1-x'))).toEqual(['c-2.gz', 'c-3.gz']); st.unlock(); });
});

describe('processo vero', () => {
  let dir, p, port, env, out; const run = () => new Promise((ok, no) => { out = ''; p = spawn(process.execPath, ['server/index.mjs', '--port', '0'], { env, stdio: ['ignore', 'pipe', 'pipe'] }); p.gone = new Promise(r => p.on('exit', (code, sig) => { r({ code, sig }); no(new Error(out)); })); for (const q of [p.stdout, p.stderr]) q.on('data', d => { out += d; port = +/porta (\d+)/.exec(out)?.[1]; if (port) ok({ port }); }); });
  beforeEach(() => { dir = folder(); env = { ...process.env, REGION_AUTH: 'proxy', REGION_PROXY_SECRET: SECRET, REGION_ORIGIN: ORIGIN, REGION_DATA: dir, REGION_DIST: dist, HOST: '127.0.0.1' }; }); afterEach(async () => { if (p && p.exitCode === null && !p.signalCode) { p.kill('SIGKILL'); await p.gone; } });
  it('ucciso a metà delle scritture: ciò che ha confermato c’è, una volta sola, e i conti tornano', async () => {
    let made, sent = 0, confirmed = new Set(); const ids = [];
    for (let round = 0; round < 4; round++) {
      const s = await run(); let a; if (!made) ({ a, made } = await town(s)); else { a = new Mayor(s, as('anna')); await a.hello(made); }
      const base = ids.length; for (let k = 0; k < 30; k++) ids.push(`dono-${round}-${k}`); a.ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.t === 'result' && m.ok) confirmed.add(m.id); }); void (async () => { for (const id of ids.slice(base)) { a.say({ t: 'op', id, op: { t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 1 } }); sent++; await wait(3); } })().catch(() => {}); await a.until(m => m.t === 'result' && m.id === `dono-${round}-${3 + round * 5}`); p.kill('SIGKILL'); await p.gone; await a.closed;
    }
    const s = await run(), a = new Mayor(s, as('anna')); await a.hello(made); const f = cleanRegion(JSON.parse(readFileSync(join(dir, 'regions', `${made}.json`), 'utf8')).data.region), landed = f.recent.find(r => r.ids.includes('dono-0-0')).ids.filter(i => i.startsWith('dono-')); expect(f.cities['citta-b1'].book.sum).toBe(landed.length); expect(new Set(landed).size).toBe(landed.length); for (const id of confirmed) expect(landed).toContain(id); expect(ledgerBalance(f)).toBe(0); expect(confirmed.size).toBeGreaterThan(30); expect(sent).toBeGreaterThanOrEqual(landed.length);
    for (const id of [...confirmed].slice(0, 5)) expect(await a.op({ t: 'gift', from: 'citta-a1', to: 'citta-b1', amount: 1 }, id)).toMatchObject({ ok: true, repeated: true });
  });
  it('SIGTERM salva ed esce subito; due server sulla stessa cartella no', async () => {
    const s = await run(), { a, made } = await town(s); a.say({ t: 'snap', city: 'citta-a1', snap: snap({ population: 777 }) }); await a.until(m => m.region?.cities['citta-a1']?.snap?.population === 777); const first = p, second = await run().catch(e => e); expect(second).toBeInstanceOf(Error); expect(second.message).toMatch(/usa già/); p = first; const t = Date.now(); p.kill('SIGTERM'); expect((await p.gone).code).toBe(0); expect(Date.now() - t).toBeLessThan(4000); expect(await a.closed).toBe(1001);
    expect(JSON.parse(readFileSync(join(dir, 'regions', `${made}.json`), 'utf8')).data.region.cities['citta-a1'].snap.population).toBe(777); expect(existsSync(join(dir, 'lock'))).toBe(false);
  });
});
