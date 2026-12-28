import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { connect } from 'node:net';
import { randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { mkdtempSync, rmSync, readdirSync, writeFileSync, readFileSync, mkdirSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startRegionServer, OLD_LINE } from '../server/app.mjs';
import { Auth, newCode } from '../server/auth.mjs';
import { statics } from '../server/static.mjs';
import { CITY_PROTOCOL, SUBPROTOCOL } from '../src/net/city-protocol.js';
import { Mayor, as as named, town, SECRET, ORIGIN, wait } from './gulf-fixture.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 90000 });
let root, dist, turn = 0;
const folder = () => { const d = join(root, `dati-${++turn}`); mkdirSync(d); return d; };
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'pg-region-')); dist = join(root, 'dist'); mkdirSync(join(dist, 'assets'), { recursive: true }); mkdirSync(join(dist, '.git')); mkdirSync(join(dist, 'guida'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>prova</title>'); writeFileSync(join(dist, 'guida', 'index.html'), 'guida'); writeFileSync(join(dist, 'assets', 'app-abc123.js'), 'export const a = 1;\n'.repeat(400)); writeFileSync(join(dist, 'icon.png'), randomBytes(3000)); writeFileSync(join(dist, 'region.json'), '{"region":false}');
  writeFileSync(join(dist, '.env'), 'NASCOSTO'); writeFileSync(join(dist, '.git', 'config'), 'NASCOSTO'); writeFileSync(join(root, 'fuori.txt'), 'FUORI'); symlinkSync(join(root, 'fuori.txt'), join(dist, 'legame.txt'));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** A raw request: any path, any header. */
const raw = (s, path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const r = request({ host: '127.0.0.1', port: s.port, path, method, headers }, q => { const parts = []; q.on('data', d => parts.push(d)); q.on('end', () => { const buf = Buffer.concat(parts); let json; try { json = JSON.parse(buf); } catch { /* not JSON */ } ok({ status: q.statusCode, headers: q.headers, buf, text: buf.toString(), json }); }); }); r.on('error', no); r.end(body); });
const enter = (s, body, headers = {}) => raw(s, '/region/enter', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const as = (user, more = {}) => ({ ...named(user), ...more });

/** A bare WebSocket: opened tells whether it was let in, closed gives the code. */
class Wire {
  constructor(s, headers, protocols = [SUBPROTOCOL]) { const ws = this.ws = new WebSocket(`ws://127.0.0.1:${s.port}/region/ws`, { protocols, headers }); this.closed = new Promise(r => { ws.onclose = e => r(e.code); }); this.opened = new Promise(r => { ws.onopen = () => r(true); this.closed.then(() => r(false)); ws.onerror = () => r(false); }); }
  say(m) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  close() { this.ws.close(); return this.closed; }
}
const HELLO = { t: 'hello', v: CITY_PROTOCOL, city: 'niente-1', tab: 'pagina-0001' };
const proxied = (dir, more = {}) => startRegionServer({ mode: 'proxy', secret: SECRET, origins: [ORIGIN], port: 0, dir, dist, ...more });

describe('file del gioco', () => {
  let s; beforeAll(async () => { s = await proxied(folder()); }); afterAll(() => s.close());
  it('pagina, tipi e memoria del browser', async () => {
    const p = await raw(s, '/'), j = await raw(s, '/assets/app-abc123.js'), i = await raw(s, '/icon.png'); expect(p.status).toBe(200); expect(p.headers['content-type']).toMatch('text/html'); expect(p.headers['cache-control']).toBe('no-cache'); expect(p.headers['x-content-type-options']).toBe('nosniff');
    expect(j.headers['cache-control']).toMatch(/max-age=31536000.*immutable/); expect(j.headers['content-type']).toMatch('text/javascript'); expect(i.headers['content-type']).toBe('image/png'); expect(i.headers['content-encoding']).toBeUndefined(); expect((await raw(s, '/guida/')).text).toBe('guida'); expect((await raw(s, '/?x=1')).status).toBe(200);
  });
  it('nessun altro sito mette la pagina in una cornice', async () => { for (const path of ['/', '/guida/']) { const { headers: h } = await raw(s, path); expect(h['content-security-policy']).toBe("frame-ancestors 'self'"); expect(h['x-frame-options']).toBe('SAMEORIGIN'); expect(h['referrer-policy']).toBe('same-origin'); } });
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
  it('un Remote-User senza il segreto giusto non vale', async () => { for (const h of [{ 'remote-user': 'anna' }, { 'remote-user': 'anna', 'x-region-proxy': 'x' }, { 'remote-user': 'anna', 'x-region-proxy': SECRET + 'x' }, { 'x-region-proxy': SECRET }, { 'x-region-proxy': SECRET, 'remote-user': '' }, { 'x-region-proxy': SECRET, 'remote-user': 'anna,bruno' }, { 'x-region-proxy': SECRET, 'remote-user': ['anna', 'bruno'] }, { 'x-region-proxy': ['x', SECRET], 'remote-user': 'anna' }]) expect((await me(h)).status, JSON.stringify(h)).toBe(401); expect((await raw(s, '/region/gulfs', { headers: { 'remote-user': 'anna' } })).status).toBe(401); });
  it('l’id non racconta l’utente e l’indirizzo e-mail non si vede', async () => { const r = (await me(as('anna.rossi@posta.example', { 'remote-name': 'anna.rossi@posta.example' }))).json; expect(JSON.stringify(r)).not.toMatch(/anna|rossi|posta|@/i); expect(r.you.id).toMatch(/^m[0-9a-f]{20}$/); expect(r.auth).toBe('proxy'); expect((await me(as('anna.rossi@posta.example'))).json.you.id).toBe(r.you.id); });
  it('mostra il nome del proxy, anche con gli accenti, ripulito', async () => { expect((await me(as('nic', { 'remote-name': Buffer.from('Niccolò  Però').toString('latin1') }))).json.you.name).toBe('Niccolò Però'); expect((await me(as('nic'))).json.you.name).toBe('nic'); });
  it('il WebSocket accetta solo la pagina giusta', async () => { for (const [h, open] of [[as('anna'), true], [as('anna', { origin: 'https://evil.example' }), false], [as('anna', { origin: 'null' }), false], [as('anna', { origin: undefined }), false], [{ 'remote-user': 'anna', origin: ORIGIN }, false]]) { const m = new Wire(s, Object.fromEntries(Object.entries(h).filter(e => e[1] !== undefined))); expect(await m.opened, JSON.stringify(h)).toBe(open); if (open) await m.close(); } });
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
    for (const [h, p, open] of tries) { const m = new Wire(s, h, p); expect(await m.opened, JSON.stringify(h)).toBe(open); if (open) await m.close(); }
  });
  it('dimentica dopo mezzo anno chi non possiede nulla', async () => { const auth = new Auth({ mode: 'local', data: { users: { m1: { name: 'A', pass: 'p1', seen: 1 }, m2: { name: 'B', pass: 'p2', seen: 1 }, m3: { name: 'C', pass: 'p3', seen: Date.now() } } }, save: async () => {} }); expect(await auth.prune(new Set(['m2']))).toBe(1); expect(Object.keys(auth.data.users)).toEqual(['m2', 'm3']); });
});

describe('chi manda cose strane', () => {
  let s; beforeEach(async () => { s = await proxied(folder(), { limits: { cities: { helloWithin: 400 } } }); }); afterEach(() => s.close());
  const alive = async () => { const m = new Wire(s, as('sano')); expect(await m.opened).toBe(true); m.say(HELLO); expect(await m.closed).toBe(4004); expect((await raw(s, '/healthz')).text).toBe('ok'); };
  it('chiude senza cadere', async () => {
    for (const [t, code] of [['{', 1008], ['null', 1008], ['[]', 1008], ['{"t":"cmd"}', 1008], [{ ...HELLO, v: 99 }, 4003], [{ t: 'cmd', n: 1, name: 'status', input: {} }, 1008], ['['.repeat(9000), 1008], ['{"t":"cmd","n":1,"name":"' + '['.repeat(2.4e6) + '"}', 1009], ['{"__proto__":{"t":"hello"},"constructor":1}', 1008]]) { const m = new Wire(s, as('strano')); await m.opened; m.say(t); expect(await m.closed, JSON.stringify(t).slice(0, 40)).toBe(code); } await alive();
  });
  it('a una pagina di prima dice di ricaricare', async () => { const m = new Wire(s, as('vecchio'), [OLD_LINE]); expect(await m.opened).toBe(true); expect(await m.closed).toBe(4003); });
  it('byte a caso dopo la stretta di mano', async () => { for (let k = 0; k < 20; k++) await new Promise(done => { const c = connect(s.port, '127.0.0.1'); c.on('error', () => {}); c.on('close', done); c.write(`GET /region/ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Protocol: ${SUBPROTOCOL}\r\nOrigin: ${ORIGIN}\r\nRemote-User: strano\r\nX-Region-Proxy: ${SECRET}\r\n\r\n`); c.once('data', () => { c.write(randomBytes(400)); setTimeout(() => c.destroy(), 40); }); }); await alive(); });
  it('chi tace viene chiuso', async () => { const m = new Wire(s, as('muto')); expect(await m.closed).toBe(1008); });
  it('il golfo rifiuta corpi storti, enormi o mandati da altre pagine', async () => {
    const post = (body, more = {}) => raw(s, '/region/gulf', { method: 'POST', headers: { ...as('anna'), 'content-type': 'application/json', ...more }, body }), good = JSON.stringify({ name: 'Golfo', w: 2, h: 2, op: 'crea-0001' });
    for (const b of ['', '{', 'null', '[]', '7', '{"name":"x"}', JSON.stringify({ name: 'x', w: 99, h: 2, op: 'crea-0002' }), JSON.stringify({ name: 'x', w: '2', h: {}, op: '__proto__' })]) expect((await post(b)).status, b).toBe(400);
    expect((await post(`{"name":"${'x'.repeat(9000)}"}`)).status).toBe(413); expect((await post(good, { origin: 'https://evil.example' })).status).toBe(403); expect((await post(good, { 'content-type': 'text/plain' })).status).toBe(415); expect(s.gulfs.all.size).toBe(0); expect((await post(good)).status).toBe(200);
    for (const p of ['gulf/..%2f..%2fserver', 'gulf/__proto__', 'gulf/niente-1', 'gulf/constructor/close']) expect((await raw(s, `/region/${p}`, { headers: as('anna') })).status, p).toBeGreaterThanOrEqual(404); await alive();
  });
  it('richieste HTTP storte', async () => { const send = t => new Promise(done => { const c = connect(s.port, '127.0.0.1'); let o = ''; c.on('data', d => { o += d; }); c.on('close', () => done(o)); c.on('error', () => done(o)); c.write(t); setTimeout(() => c.end(), 200); }); expect(await send('CIAO\r\n\r\n')).toMatch(/^HTTP\/1\.1 400/); await send('GET http://[ HTTP/1.1\r\nHost: x\r\n\r\n'); await send('GET /region/ws HTTP/1.1\r\nHost: x\r\nUpgrade: boh\r\nConnection: Upgrade\r\n\r\n'); await alive(); });
});

describe('dati sul disco', () => {
  let dir, s, id; const open = async () => { s = await proxied(dir); return s; }, file = () => join(dir, 'gulfs', `${id}.json`), names = () => readdirSync(join(dir, 'gulfs'));
  beforeEach(async () => { dir = folder(); await open(); id = (await new Mayor(s.port, as('anna')).do('gulf', { name: 'Golfo', w: 2, h: 2, op: 'crea-0001' })).id; await s.disk.backup(); await s.close(); }); afterEach(() => s.close());
  it('un file rovinato si mette da parte e vale la copia di riserva', async () => { writeFileSync(file(), readFileSync(file(), 'utf8').slice(0, 300)); await open(); expect(s.gulfs.all.get(id).region.name).toBe('Golfo'); expect(names().some(f => f.includes('rovinato'))).toBe(true); });
  it('dati di una versione più nuova non si toccano: il server non parte', async () => { const t = readFileSync(file(), 'utf8').replace('"v":1', '"v":99'); writeFileSync(file(), t); await expect(proxied(dir)).rejects.toThrow(/più nuova/); expect(readFileSync(file(), 'utf8')).toBe(t); expect(existsSync(join(dir, 'lock'))).toBe(false); });
  it('senza la chiave non parte, invece di togliere le città a tutti', async () => { rmSync(join(dir, 'server.json')); rmSync(join(dir, 'server.json.bak'), { force: true }); await expect(proxied(dir)).rejects.toThrow(/server\.json/); });
  it('i resti di una scrittura a metà si buttano', async () => { writeFileSync(file() + '.9-9.tmp', '{"for'); await open(); expect(names().some(f => f.endsWith('.tmp'))).toBe(false); });
  it('se il disco non accetta, nulla è successo e si può ripetere', async () => {
    await open(); const anna = new Mayor(s.port, as('anna')), real = s.disk.saveGulf; s.disk.saveGulf = async () => { throw Object.assign(new Error(), { code: 'ENOSPC' }); }; expect((await anna.ask(`gulf/${id}/rename`, { name: 'Altro' })).error.code).toBe('disk'); expect(s.gulfs.all.get(id).region.name).toBe('Golfo'); expect((await raw(s, '/healthz')).text).toMatch(/non accetta/);
    s.disk.saveGulf = real; expect((await anna.ask(`gulf/${id}/rename`, { name: 'Altro' })).status).toBe(200); expect(s.gulfs.all.get(id).region.name).toBe('Altro'); expect((await raw(s, '/healthz')).text).toBe('ok');
  });
  it('un golfo vuoto da un mese si toglie, uno nuovo no', async () => { let now = Date.now(); s = await proxied(dir, { now: () => now }); await s.tidy(); expect(s.gulfs.all.has(id)).toBe(true); now += 40 * 864e5; await s.tidy(); expect(s.gulfs.all.has(id)).toBe(false); expect(names().filter(f => f.startsWith(id))).toEqual([]); });
});

describe('processo vero', () => {
  let dir, p, port, env, out; const run = () => new Promise((ok, no) => { out = ''; p = spawn(process.execPath, ['server/index.mjs', '--port', '0'], { env, stdio: ['ignore', 'pipe', 'pipe'] }); p.gone = new Promise(r => p.on('exit', (code, sig) => { r({ code, sig }); no(new Error(out)); })); for (const q of [p.stdout, p.stderr]) q.on('data', d => { out += d; port = +/porta (\d+)/.exec(out)?.[1]; if (port) ok({ port }); }); });
  beforeEach(() => { dir = folder(); env = { ...process.env, REGION_AUTH: 'proxy', REGION_PROXY_SECRET: SECRET, REGION_ORIGIN: ORIGIN, REGION_DATA: dir, REGION_DIST: dist, HOST: '127.0.0.1' }; delete env.AGENT_PORT; }); afterEach(async () => { if (p && p.exitCode === null && !p.signalCode) { p.kill('SIGKILL'); await p.gone; } });
  it('SIGTERM salva ed esce subito; due server sulla stessa cartella no', async () => {
    const s = await run(), anna = new Mayor(s.port, as('anna')), { id } = await anna.bring(town({ name: 'Alba' })), g = (await anna.do('gulf', { name: 'Golfo', w: 2, h: 2, op: 'crea-0001' })).id; await anna.do(`gulf/${g}/join`, { city: id, x: 0, y: 0 }); const l = await anna.open(id); expect((await l.do('set_tax', { key: 'R', percent: 13 })).ok).toBe(true);
    const first = p, second = await run().catch(e => e); expect(second).toBeInstanceOf(Error); expect(second.message).toMatch(/usa già/); p = first; const t = Date.now(); p.kill('SIGTERM'); expect((await p.gone).code).toBe(0); expect(Date.now() - t).toBeLessThan(8000); await wait(50); expect(l.code).toBe(1001); expect(existsSync(join(dir, 'lock'))).toBe(false);
    const m = JSON.parse(readFileSync(join(dir, 'cities', id, 'meta.json'), 'utf8')).data, state = JSON.parse(gunzipSync(readFileSync(join(dir, 'cities', id, `v-${m.current}.json.gz`)))).state; expect(state.taxes.R).toBe(13); expect(state.region.id).toBe(g); expect(JSON.parse(readFileSync(join(dir, 'gulfs', `${g}.json`), 'utf8')).data.region.cities[id].name).toBe('Alba');
  });
  it('una cartella di prima ferma il processo con parole chiare', async () => { mkdirSync(join(dir, 'visits')); writeFileSync(join(dir, 'visits', 'x'), 'x'); const e = await run().catch(q => q); expect(e.message).toMatch(/versione vecchia/); expect(e.message).not.toMatch(/ at /); });
});
