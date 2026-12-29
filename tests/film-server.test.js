// The film on the disk and on its way (docs/VITA.md, 7.2): squeezed, thinned, killed half way, exported and brought in again.
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Films, HEAD, PLATE, plate, plates, squeeze, unsqueeze } from '../server/film.mjs';
import { Vault } from '../server/vault.mjs';
import { City } from '../server/city.mjs';
import { cleanAlone } from '../server/clock.mjs';
import { startRegionServer } from '../server/app.mjs';
import { Game } from '../src/core/game.js';
import * as F from '../src/core/life/film.js';
import { PLAIN, SQUEEZED } from '../src/core/life/film-codec.js';
import { openFilm, base64 } from '../src/ui/life/film-file.js';
import { parseImport, wrapExport, FILM } from '../src/ui/store.js';
import { bringOne } from '../src/ui/bring.js';
import { town } from './life-town.js';
import { Studio, wrong, handmade, sameState, dice } from './film-helpers.js';

vi.mock('../src/core/life/film.js', async load => ({ ...(await load()), ready: true }));
let home, base, turn = 0; beforeAll(() => { home = mkdtempSync(join(tmpdir(), 'pg-film-')); const g = town(); g.state.settings.autoBudget = true; base = JSON.stringify(g.save()); }); afterAll(() => rmSync(home, { recursive: true, force: true }));
const folder = () => join(home, `d${++turn}`), city = () => Game.load(JSON.parse(base));

describe('on the disk', () => {
  let v, f, s, dir; beforeEach(async () => { dir = folder(); v = new Vault({ dir }); v.open(); await v.create({ id: 'uno', owner: 'anna', ownerName: 'Anna' }, Buffer.from('x'), {}); f = new Films({ vault: v }); s = new Studio(city()); s.shoot(); });
  it('a record is squeezed, and the page opens it as it was', async () => { await f.append('uno', s.frames[0]); const b = await f.read('uno'), [q] = plates(b).list; expect(q.bytes[0]).toBe(SQUEEZED); expect(q.bytes.length).toBeLessThan(s.frames[0].bytes.length * .7); const l = await openFilm(new Uint8Array(b)); expect(l.length).toBe(1); expect(l[0].bytes[0]).toBe(PLAIN); expect(wrong(l, s.g)).toBe(0); });
  it('bytes of others and small ones stay as they are; a lie is not opened', async () => { const a = Buffer.alloc(50, 7); expect(await squeeze(a)).toBe(a); expect(unsqueeze(a)).toBe(a); expect(unsqueeze(Buffer.from([SQUEEZED, 1, 2, 3]))).toBeNull(); expect(unsqueeze(await squeeze(Buffer.concat([Buffer.from([PLAIN]), Buffer.alloc(25 << 20)])))).toBeNull(); });
  it('too large, it is made sparser and ends in the same picture', async () => { f = new Films({ vault: v, most: 30000 }); const r = dice(7); let most = 0; await f.append('uno', s.frames[0]); for (let m = 0; m < 150; m++) { const w = s.g.world; for (let q = 0; q < 60; q++) w.trees[Math.floor(r() * w.trees.length)] = 1 + (m & 3); s.g.state.totalDays += 30; const { year } = s.g.state; if (m % 12 === 0) s.g.state.year = year + 1; s.shoot(); await f.append('uno', s.frames.at(-1)); most = Math.max(most, statSync(f.file('uno')).size); } expect(most).toBeLessThanOrEqual(30000); const l = await openFilm(new Uint8Array(await f.read('uno'))); expect(l[0].whole).toBe(true); expect(l.length).toBeGreaterThan(20); expect(wrong(l, s.g)).toBe(0); });
  it('a film that comes in larger than any of ours loses its oldest part, at once', async () => { f = new Films({ vault: v, most: 4000 }); const l = Array.from({ length: 200 }, (_, k) => ({ day: k + 1, whole: k % 10 === 0, bytes: Buffer.alloc(90, 3) })); expect(await f.bring('uno', Buffer.concat([HEAD, ...l.map(plate)]))).toBe(true); const { list } = plates(await f.read('uno')); expect(list[0].whole).toBe(true); expect(list.at(-1).day).toBe(200); expect(statSync(f.file('uno')).size).toBeLessThanOrEqual(4000); });
  it('a server killed while it writes loses a month at most', async () => {
    for (let k = 0; k < 4; k++) { const c = spawn(process.execPath, [fileURLToPath(new URL('./film-child.mjs', import.meta.url)), dir]); let said = ''; c.stdout.on('data', d => { said += d; if (said.split('\n').length > 4 + k * 3) c.kill('SIGKILL'); }); await new Promise(r => c.on('close', r)); const told = +said.trim().split('\n').at(-1); f = new Films({ vault: v }); const l = plates((await f.read('uno')) ?? Buffer.alloc(0)).list; expect(l.at(-1).day).toBeGreaterThanOrEqual(told - 30); expect(l.every((q, i) => q.day === (i + 1) * 30)).toBe(true); expect((await f.look('uno')).size).toBe(statSync(f.file('uno')).size); await f.remove('uno'); }
  });
  it('the page opens whatever it is given', async () => { const b = new Uint8Array(await (async () => { await f.append('uno', s.frames[0]); return f.read('uno'); })()), r = dice(9); expect(await openFilm(new Uint8Array())).toEqual([]); expect(await openFilm(new TextEncoder().encode('<html>niente</html>'))).toEqual([]); for (let k = 0; k < 40; k++) { const c = b.slice(0, k % 3 ? b.length : Math.floor(r() * b.length)); for (let j = 0; j < 4; j++) c[Math.floor(r() * c.length)] ^= 1 + Math.floor(r() * 255); const l = await openFilm(c); expect(() => F.reel(l)?.seek(5)).not.toThrow(); } });
});

describe('a city that films itself', () => {
  let c, out, now; beforeEach(() => { out = []; now = 0; c = new City({ id: 'c', game: city(), meta: { owner: 'anna', ownerName: 'Anna', members: {}, seats: {}, ceilings: {}, keys: [], ceiling: 3, alone: cleanAlone({ mode: 'sempre', speed: 3 }) }, out: m => out.push(m), clock: () => (now += .01) }); }); afterEach(() => c.dispose());
  it('month after month, with a gap when a record is lost', () => { for (let k = 0; k < 6; k++) { c.game.runDays(30); c.monthly(); while (c.shooting) c.shoot(4); if (k === 2) c.refilm(); } const l = out.filter(m => m.t === 'film'); expect(l.map(m => m.whole)).toEqual([true, false, false, true, false, false]); expect(wrong(l, c.game)).toBe(0); });
});

describe('from one server to another, in a file', () => {
  let s, id, film, save, digest; const HEADS = { 'x-region-proxy': 'segreto-di-prova-lungo-abbastanza', 'remote-user': 'anna', origin: 'https://gioco.example.org' }, call = (path, { user = 'anna', gz, json } = {}) => fetch(`http://127.0.0.1:${s.port}${path}`, { method: gz || json ? 'POST' : 'GET', headers: { ...HEADS, 'remote-user': user, ...(gz ? { 'content-type': 'application/gzip' } : json ? { 'content-type': 'application/json' } : {}) }, body: gz ?? (json && JSON.stringify(json)) }), page = { bring: async gz => { const r = await call('/region/city/import', { gz }), d = await r.json(); digest = d.digest; return r.ok ? { ok: true, data: d } : { ok: false, error: d.error }; } }, same = async () => digest;
  beforeEach(async () => { s = await startRegionServer({ mode: 'proxy', secret: HEADS['x-region-proxy'], origins: [HEADS.origin], port: 0, dir: folder(), workers: 1, agentPort: 0, agentHost: '127.0.0.1' }); const t = new Studio(city()); t.shoot(); t.g.runDays(30); t.shoot(); save = JSON.parse(JSON.stringify(t.g.save())); film = Buffer.concat([HEAD, ...t.frames.map(plate)]); }); afterEach(() => s.close());
  const bring = async (data) => { const r = await page.bring(gzipSync(data)); return r.data.id; };
  it('with the film', async () => {
    const data = parseImport(wrapExport(save, base64(new Uint8Array(film)))); expect(typeof data[FILM]).toBe('string'); expect(JSON.stringify(data)).not.toContain('"film"'); digest = undefined; id = await bring(wrapExport(data, data[FILM]));
    const r = await call(`/region/city/${id}/film`); expect(r.status).toBe(200); const l = await openFilm(new Uint8Array(await r.arrayBuffer())); expect(l.length).toBe(2); expect(F.reel(l).to).toBe(save.state.totalDays);
    expect((await call(`/region/city/${await bring(JSON.stringify({ format: 'poggiomare-city', city: { ...save, state: { ...save.state, name: 'Seconda' } }, film: { a: 1 } }))}/film`)).status).toBe(404);
  });
  it('what is no film is left at the door, and the city comes in', async () => {
    expect((await call(`/region/city/${await bring(wrapExport(save))}/film`)).status).toBe(404); save.state.name = 'Terza'; expect((await call(`/region/city/${await bring(wrapExport(save, base64(new Uint8Array(500))))}/film`)).status).toBe(404);
  });
  it('bringOne sends it along', async () => { const data = parseImport(wrapExport(save, base64(new Uint8Array(film)))), r = await bringOne(page, data, { digest: same }); expect(r.code === 'digest' || r.ok).toBe(true); expect((await call(`/region/city/${r.card.id}/film`)).status).toBe(200); });
  it('is seen by who may look, thrown away by the owner alone', async () => { id = await bring(wrapExport(save, base64(new Uint8Array(film)))); expect((await call(`/region/city/${id}/film`, { user: 'carla' })).status).toBe(404); expect((await call(`/region/city/${id}/film`, { user: 'carla', json: { on: false } })).status).toBe(404); await call(`/region/city/${id}/open`, { json: { to: 'visitabile' } }); expect((await call(`/region/city/${id}/film`, { user: 'carla' })).status).toBe(200); expect((await call(`/region/city/${id}/film`, { user: 'carla', json: { on: false } })).status).toBe(404); expect((await call(`/region/city/${id}/film`, { json: { on: 'sì' } })).status).toBe(400); expect(await (await call(`/region/city/${id}/film`, { json: { on: false } })).json()).toEqual({ on: false }); expect((await call(`/region/city/${id}/film`)).status).toBe(404); });
});
