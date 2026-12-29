// The files that "vita" keeps on the server (docs/VITA.md, 6 and 7): the film of a city and the board of the challenges; and the doors that stay shut until a feature is ready.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest';
import { mkdtempSync, rmSync, existsSync, statSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Films, HEAD, PLATE, plate, plates } from '../server/film.mjs';
import { Board, cleanRow } from '../server/challenge.mjs';
import { Vault } from '../server/vault.mjs';
import { Disk } from '../server/disk.mjs';
import { City } from '../server/city.mjs';
import { cleanAlone } from '../server/clock.mjs';
import { startRegionServer } from '../server/app.mjs';
import { Game } from '../src/core/game.js';
import { ready } from '../src/core/life/index.js';
import { town } from './life-town.js';

let shoot; vi.mock('../src/core/life/film.js', async load => ({ ...(await load()), ready: true, record: (...a) => shoot(...a) }));
let home, turn = 0; beforeAll(() => { home = mkdtempSync(join(tmpdir(), 'pg-vita-')); }); afterAll(() => rmSync(home, { recursive: true, force: true }));
const folder = () => join(home, `d${++turn}`), shot = (day, n = 10, whole = false) => ({ day, whole, bytes: Buffer.alloc(n, day & 255) });

describe('the film of a city', () => {
  let v, f, dir, file; const days = async () => plates((await f.read('uno')) ?? Buffer.alloc(0)).list.map(q => q.day), lay = async (l, films = f) => { for (const s of l) await films.append('uno', s); };
  beforeEach(async () => { dir = folder(); v = new Vault({ dir }); v.open(); await v.create({ id: 'uno', owner: 'anna', ownerName: 'Anna' }, Buffer.from('x'), {}); f = new Films({ vault: v }); file = f.file('uno'); await lay([shot(30, 50, true), shot(60), shot(90)]); });
  it('grows by a record at a time and reads back whole', async () => { const { list, end } = plates(await f.read('uno')); expect(list.map(q => [q.day, q.whole, q.bytes.length])).toEqual([[30, true, 50], [60, false, 10], [90, false, 10]]); expect(end).toBe(statSync(file).size); expect(await new Films({ vault: v }).read('uno')).toEqual(await f.read('uno')); });
  it('loses only the record that a crash has cut', async () => { const good = statSync(file).size; appendFileSync(file, plate(shot(120)).subarray(0, 17)); f = new Films({ vault: v }); expect(await days()).toEqual([30, 60, 90]); expect(statSync(file).size).toBe(good); await lay([shot(120)]); expect(await days()).toEqual([30, 60, 90, 120]); });
  it('a stained byte stops the reading there; a file of something else is thrown away', async () => { const b = readFileSync(file); b[HEAD.length + PLATE + 50 + PLATE + 3] ^= 1; writeFileSync(file, b); f = new Films({ vault: v }); expect(await days()).toEqual([30]); writeFileSync(file, 'non è un film'); f = new Films({ vault: v }); expect(await f.read('uno')).toBeNull(); expect(existsSync(file)).toBe(false); });
  it('a city that went back in time films again from there', async () => { await lay([shot(70)]); expect(await days()).toEqual([30, 60, 70]); await lay([shot(30, 40, true)]); expect(await days()).toEqual([30]); });
  it('stays within its size and still starts from a whole picture', async () => { f = new Films({ vault: v, most: 4000 }); await lay(Array.from({ length: 200 }, (_, k) => shot(120 + k * 30, 90, k % 10 === 0))); expect(statSync(file).size).toBeLessThanOrEqual(4000); const { list } = plates(await f.read('uno')); expect(list[0].whole).toBe(true); expect(list.at(-1).day).toBe(120 + 199 * 30); });
  it('gives the old records to who knows how to thin them', async () => { f = new Films({ vault: v, most: 1000, thin: l => l.filter((q, k) => !k || k % 2 || k === l.length - 1) }); await lay(Array.from({ length: 12 }, (_, k) => shot(120 + k * 30, 90))); expect((await days())[0]).toBe(30); expect(statSync(file).size).toBeLessThanOrEqual(1000); });
  it('comes with a city that is brought in, good records only', async () => { const b = Buffer.concat([HEAD, plate(shot(5)), plate(shot(10, 20, true)), plate(shot(40)), Buffer.from('strappo')]); expect(await f.bring('uno', b)).toBe(true); expect(await days()).toEqual([10, 40]); expect(await f.bring('uno', Buffer.from('nulla'))).toBe(false); expect(await days()).toEqual([10, 40]); });
  it('goes with the city, and never comes back for one that is not there', async () => { await v.remove('uno'); expect(existsSync(file)).toBe(false); await lay([shot(200)]); expect(existsSync(file)).toBe(false); });
  it('refuses what is not a record', async () => { for (const s of [shot(1.5), shot(120, 0)]) await f.append('uno', s); await expect(f.append('uno', { day: 120, bytes: Buffer.alloc((1 << 20) + 1) })).rejects.toThrow(); /* a month is missing: the recorder has to know */ expect(await days()).toEqual([30, 60, 90]); });
});

describe('a month is filmed between two days', () => {
  let c, out, now, seen, base; beforeAll(() => { const g = town(); g.state.settings.autoBudget = true; base = JSON.stringify(g.save()); });
  beforeEach(() => { seen = []; out = []; now = 0; shoot = function* (game, last, headlines) { seen.push([game.state.day, last, Array.isArray(headlines)]); yield; yield; return { bytes: new Uint8Array([1, 2]), whole: !last, last: { n: (last?.n || 0) + 1 } }; }; c = new City({ id: 'c', game: Game.load(JSON.parse(base)), meta: { owner: 'anna', ownerName: 'Anna', members: {}, seats: {}, ceilings: {}, keys: [], ceiling: 3, alone: cleanAlone({ mode: 'sempre', speed: 3 }) }, out: m => out.push(m), clock: () => now }); });
  afterEach(() => c.dispose());
  const pass = async () => { c.game.runDays(31); c.monthly(); while (c.shooting) c.shoot(1); };
  it('whole at first, then from the memory of the last one', async () => { await pass(); await pass(); expect(seen.map(q => q[1])).toEqual([undefined, { n: 1 }]); expect(out.filter(m => m.t === 'film').map(m => [m.whole, m.bytes.length])).toEqual([[true, 2], [false, 2]]); expect(seen[0][2]).toBe(true); });
  it('a film that breaks costs a month of film and not the city', async () => { const quiet = vi.spyOn(console, 'error').mockImplementation(() => {}); shoot = function* () { yield; throw new Error('rotto'); }; await pass(); quiet.mockRestore(); expect(c.shooting).toBeNull(); expect(c.reel).toBeUndefined(); expect(out.some(m => m.t === 'film')).toBe(false); expect(c.game.state.totalDays).toBeGreaterThan(31); });
  it('switched off it is not asked at all', async () => { c.filmed = false; await pass(); expect(seen).toEqual([]); });
});

describe('the board', () => {
  let b, disk, dir; const row = (o = {}) => ({ month: '2031-04', version: 1, city: 'c1', owner: 'anna', score: 10, won: true, days: 3000, who: 'people', name: 'Anna', attempt: 1, ...o }), open = () => new Board({ disk, now: () => 77 }).open();
  beforeEach(() => { dir = folder(); disk = new Disk({ dir }); disk.open(); b = open(); }); afterEach(async () => { await b.tail; disk.close?.(); });
  it('best first, mine marked, nobody else\'s identity', () => { b.add(row()); b.add(row({ city: 'c2', owner: 'bruno', score: 30, name: 'Bruno', who: 'programs', models: ['Uno'] })); const l = b.list({ month: '2031-04', version: 1, me: 'anna' }); expect(l.map(r => [r.score, r.mine, r.city])).toEqual([[30, undefined, undefined], [10, true, 'c1']]); expect(JSON.stringify(l)).not.toContain('"owner"'); expect(b.list({ month: '2031-05', version: 1 })).toEqual([]); expect(b.list({ month: '2031-04', version: 2 })).toEqual([]); });
  it('a city has one result for good', () => { expect(b.add(row())).toBeTruthy(); expect(b.add(row({ score: 99 }))).toBeNull(); });
  it('counts the attempts and remembers everything after a restart', async () => { expect([b.attempt('anna', '2031-04', 1), b.attempt('anna', '2031-04', 1), b.attempt('bruno', '2031-04', 1), b.attempt('anna', '2031-04', 2)]).toEqual([1, 2, 1, 1]); b.add(row()); await b.tail; b = open(); expect(b.attempt('anna', '2031-04', 1)).toBe(3); expect(b.rows.length).toBe(1); });
  it('believes no broken row', () => { for (const o of [{ month: '2031-13' }, { score: NaN }, { score: '9' }, { who: 'boh' }, { days: 1.5 }, { city: null }]) expect(cleanRow(row(o)), JSON.stringify(o)).toBeNull(); expect(cleanRow(null)).toBeNull(); expect(cleanRow(row({ models: [1, 'Uno'], attempt: -4 }))).toMatchObject({ attempt: 1 }); });
});

describe('doors still shut', () => {
  let s; beforeEach(async () => { s = await startRegionServer({ mode: 'proxy', secret: 'segreto-di-prova-lungo-abbastanza', origins: ['https://gioco.example.org'], port: 0, dir: folder(), workers: 1, agentPort: 0, agentHost: '127.0.0.1' }); }); afterEach(() => s.close());
  const call = (path, body) => fetch(`http://127.0.0.1:${s.port}${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-region-proxy': 'segreto-di-prova-lungo-abbastanza', 'remote-user': 'anna', origin: 'https://gioco.example.org', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  const begun = () => call('/region/city', { name: 'Prova', size: 'small', seed: '7', era: 'mareggiata' }).then(r => r.json());
  it.skipIf(ready('challenge'))('no board and no challenge to begin, as if they did not exist', async () => { expect((await call('/region/challenge')).status).toBe(404); expect((await call('/region/city', { challenge: '2020-01' })).status).toBe(400); });
  it.skipIf(ready('districts'))('no districts to entrust', async () => { const { id } = await begun(); expect(id).toBeTruthy(); expect((await call(`/region/city/${id}/areas`, {})).status).toBe(404); });
});
