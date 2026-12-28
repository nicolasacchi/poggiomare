// How wide the land may become is said by whoever starts the server, up to 8192: the setting, the stop for want of memory, saves wider than the limit, tiles near the extremes, the window of the page.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/core/game.js';
import { World } from '../src/core/world.js';
import { FRAMES, NARROWEST, WIDEST, UTMOST, landLimit, frameFor } from '../src/core/frame.js';
import { textSteps } from '../src/core/save.js';
import { packSteps, unpackSteps, whole } from '../src/core/pack.js';
import { eachSet } from '../src/core/scan.js';
import { TILE } from '../src/api/schema.js';
import { quarter, sitesFor } from '../src/api/sites.js';
import { problemsOf } from '../src/api/problems.js';
import { LIMITS, fromPage } from '../src/net/city-protocol.js';
import { CityStream, Mirror } from '../src/net/city-stream.js';
import { Told, rowsOf } from '../src/net/told.js';
import { windowOn, around, beyond } from '../src/render/window.js';
import { Grid, Queue } from '../src/render/chunks.js';
import { tooWide } from '../src/ui/remote-game.js';
import { City } from '../server/city.mjs';
import { needs, forecast, heapFor, TOO_WIDE } from '../server/memory.mjs';
import { demo, text } from './land-town.js';

const start = (args, env = {}) => new Promise(ok => { execFile(process.execPath, [fileURLToPath(new URL('../server/index.mjs', import.meta.url)), ...args], { env: { PATH: process.env.PATH, ...env }, timeout: 20000 }, (e, out, err) => ok({ code: e?.code ?? 0, said: out + err })); });
const grown = (g, max, side) => { let o = Game.open(g, { max }); if (o.world.size < side) o = Game.widen(o, frameFor(side, side, max)); for (let k = 0, stuck = 0; stuck < 4 && (o.world.w < side || o.world.h < side); k++) stuck = o.horizon.grow(k % 4) ? 0 : stuck + 1; return o; };
const seed = n => () => (n = n * 16807 % 2147483647) / 2147483647;

describe('the setting', () => {
  let bad;
  beforeAll(async () => { bad = await Promise.all([start(['--land', '100']), start(['--land', '9000']), start([], { CITY_LAND: 'largo' }), start(['--land', 'x'], { CITY_LAND: '1024' })]); }, 40000);
  it.each([[256, 256], ['1024', 1024], ['2050', 2048], [8192, 8192], [255, null], [8193, null], ['', null], ['12a', null], [1024.5, null], [undefined, null]])('%s gives %s', (v, r) => { expect(landLimit(v)).toBe(r); });
  it('what cannot be is refused at start, and says how', () => { for (const r of bad) { expect(r.code).toBe(2); expect(r.said).toMatch(new RegExp(`fra ${NARROWEST} e ${UTMOST}`)); } expect(bad[0].said).toMatch(/--land/); expect(bad[2].said).toMatch(/CITY_LAND/); });
  it('there is a frame for every land', () => { expect(FRAMES.at(-1)).toBe(UTMOST); for (let s = NARROWEST; s <= UTMOST; s += 32) expect(frameFor(s, s, UTMOST)).toBeGreaterThanOrEqual(s); });
  it('the forecast grows with the land and with the town', () => { const L = [1024, 2048, 4096, 8192].map(forecast); for (const [a, b] of L) expect(b).toBeGreaterThan(a); for (let k = 1; k < L.length; k++) expect(L[k][0]).toBeGreaterThan(L[k - 1][0]); expect(heapFor(WIDEST)).toBe(700); });
});

describe('texts of the layers', () => {
  let a, back, told, b, naive, said;
  beforeAll(() => {
    const r = seed(5), n = 300; a = new Uint16Array(n * n); for (let k = 0; k < 900; k++) a.fill(r() * 60000 | 0, ...[r() * n * n | 0].flatMap(v => [v, v + (r() * 40 | 0)])); back = new Uint16Array(n * n); whole(unpackSteps(whole(packSteps(a, n, 20, 30, 200, 240)), back, n, 20, 30, 200, 240, 65535, why => { throw new Error(why); }));
    const land = { x0: -90, y0: -130, w: 200, h: 240 }, rows = rowsOf([{ x0: -90, y0: -130, x1: 110, y1: 110 }]), zero = 160 * n + 110; told = new Told(Uint16Array); told.look(a, zero, n, rows, land, true);
    b = a.slice(); for (let k = 0; k < 400; k++) b[r() * n * n | 0] = r() * 9 | 0; b.fill(7, 31 * n, 34 * n); said = told.look(b, zero, n, rows, land) || []; naive = new Uint16Array(200 * 240); for (let y = 0; y < 240; y++) naive.set(a.subarray((y + 30) * n + 20, (y + 30) * n + 220), y * 200);
    for (let p = 0, i = 0; p < said.length;) { i += said[p++]; let c = said[p++]; if (c < 0) { naive.fill(said[p++], i, i - c); i -= c; } else while (c--) naive[i++] = said[p++]; }
  });
  it('come back as they were, and only there', () => { for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) if (back[y * 300 + x] !== (x >= 20 && x < 220 && y >= 30 && y < 270 ? a[y * 300 + x] : 0)) throw new Error(`${x},${y}`); });
  it('the changes lead from one to the other', () => { const want = new Uint16Array(200 * 240); for (let y = 0; y < 240; y++) want.set(b.subarray((y + 30) * 300 + 20, (y + 30) * 300 + 220), y * 200); expect(naive).toEqual(want); expect(told.flat({ x0: -90, y0: -130, w: 200, h: 240 })).toEqual(want); });
  it('rows of rectangles never overlap', () => { const R = rowsOf([{ x0: 0, y0: 0, x1: 10, y1: 4 }, { x0: 5, y0: 2, x1: 20, y1: 6 }, { x0: 30, y0: 2, x1: 31, y1: 3 }]); expect(R.map(r => r[0])).toEqual([0, 1, 2, 3, 4, 5]); expect(R[2][1]).toEqual([0, 20, 30, 31]); expect(R[5][1]).toEqual([5, 20]); });
});

describe('a land beyond 1024', () => {
  let g, saved, tight, before, stream, mirror, again, later, sites, trouble, look, set;
  beforeAll(() => {
    g = grown(demo('medium', 7, { year: 1998 }), 2048, 1120); g.state.settings.disasters = false; g.runDays(3); saved = text(g);
    tight = Game.open(Game.load(JSON.parse(saved), { max: 512 }), { max: 512 }); before = text(tight); const w = tight.world; tight.runDays(40); tight.horizon.want = 15; tight.horizon.tell(); later = [w.w, w.h, tight.horizon.wanted];
    stream = new CityStream(g); mirror = new Mirror(JSON.parse(whole(stream.wholeSteps()))); const q = g.world, r = seed(9); for (let d = 0; d < 6; d++) { g.runDays(1); const x = q.x0 + 40 + (r() * (q.w - 80) | 0), y = q.y0 + 40 + (r() * (q.h - 80) | 0); g.exec({ tool: 'bulldoze', x0: x, y0: y, x1: x + 9, y1: y + 9 }); mirror.apply(JSON.parse(JSON.stringify(stream.frame({ live: true })))); }
    again = [mirror.digest(), stream.digest()]; sites = sitesFor(g, 'b_s_school'); trouble = problemsOf(g); look = quarter(q, { x: q.x0 + 5, y: q.y1 - 5 }); set = [[], []]; eachSet(q, q.zone, i => { set[0].push(i); }); for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) if (q.zone[y * q.size + x]) set[1].push(y * q.size + x);
  }, 120000);
  it('a save wider than the limit opens whole, and plays', () => { expect(before).toBe(saved); expect(tight.state.totalDays).toBe(g.state.totalDays - 6 + 40); });
  it('and only stops growing', () => { expect(later).toEqual([g.world.w, g.world.h, 0]); });
  it('the page has the same city, change after change', () => { expect(again[0]).toBe(again[1]); });
  it('the text of a wide save is the same in slices', () => { expect(whole(textSteps(JSON.parse(saved)))).toBe(saved); });
  it('questions look at a part no wider than before, inside the land', () => { expect(look.x1 - look.x0).toBeLessThanOrEqual(1024); expect(look.x0).toBeGreaterThanOrEqual(g.world.x0); expect(look.y1).toBeLessThanOrEqual(g.world.y1); expect(look.inb(g.world.x0 + 5, g.world.y1 - 5)).toBe(true); expect(sites.sites.length).toBeGreaterThan(0); expect(Array.isArray(trouble.problems ?? trouble)).toBe(true); });
  it('a walk over a layer finds every tile, in order', () => { expect(set[0]).toEqual(set[1]); expect(set[0].length).toBeGreaterThan(50); });
});

describe('tiles near the extremes', () => {
  let w, corners, spoken, far;
  beforeAll(() => {
    w = World.framed(8192, 8192, 8192, -8064, 0); corners = [[w.x0, w.y0], [w.x1 - 1, w.y1 - 1], [w.x0, w.y1 - 1]].map(([x, y]) => { const i = w.idx(x, y); w.net[i] = 1; return { x: x - w.ox, y: y - w.oy, i, back: [i % w.size, Math.floor(i / w.size)], at: [x, y], v: w.net[i] }; });
    spoken = [[-8192, 8447], [8447, -8192], [-8193, 0], [0, 8448]].map(([x, y]) => fromPage(JSON.stringify({ t: 'look', x, y })).ok); far = whole(packSteps(w.net, w.size, w.x1 - 8, w.y1 - 8, 8, 8));
  });
  it('have names that programs and pages may say', () => { for (const c of corners) for (const v of [c.x, c.y]) { expect(v).toBeGreaterThanOrEqual(Math.max(TILE[0], LIMITS.coordMin)); expect(v).toBeLessThanOrEqual(Math.min(TILE[1], LIMITS.coordMax)); } expect(spoken).toEqual([true, true, false, false]); });
  it('are found again from their number', () => { for (const c of corners) { expect(c.back).toEqual(c.at); expect(c.v).toBe(1); } });
  it('are written and read', () => { const o = new Uint16Array(64); whole(unpackSteps(far, o, 8, 0, 0, 8, 8, 65535, e => { throw new Error(e); })); expect([o[63], o[0]]).toEqual([1, 0]); });
});

describe('when memory is short', () => {
  let city, out, now, free, frames, news, held, wider; const turns = async n => { for (let k = 0; k < n; k++) { now += 10; await city.turn(1e9, now); } };
  const open = async bytes => { now = 0; out = []; free = bytes; const g = Game.load(JSON.parse(held)); city = new City({ id: 'c1', game: g, meta: { owner: 'anna', ownerName: 'Anna' }, land: 8192, free: () => free, out: m => out.push(m), clock: () => now }); const from = city.game.world.size; city.game.horizon.want = 15; city.widening = 768; await turns(400); return [from, city.game.world.size, !!city.game.horizon.halted, city.game.horizon.may(0)]; };
  beforeAll(async () => {
    const g = Game.create({ size: 'small', seed: 'prova', era: 'mareggiata', sandbox: true }); g.state.settings.disasters = false; held = text(g);
    frames = await open(1 << 20); city.game.sim.flags.limit = 0; city.game.horizon.want = 1; city.game.horizon.tell(); news = JSON.stringify(city.game.save()).includes('Il catasto si ferma qui'); city.game.runDays(3); city.dispose(); wider = await open(64e9); city.dispose();
  }, 60000); afterAll(() => city?.dispose());
  it('the land stops there, with the usual news, and the town goes on', () => { expect(frames[1]).toBe(frames[0]); expect(frames.slice(2)).toEqual([true, false]); expect(news).toBe(true); });
  it('with enough of it the frame is made', () => { expect(wider[1]).toBe(768); expect(wider.slice(2)).toEqual([false, true]); });
  it('what is needed follows what is there', () => { expect(needs({ land: 1e6 })).toBeLessThan(needs({ land: 1e6, area: 5e5 })); expect(needs({ land: 1e6, area: 9e6 })).toBe(needs({ land: 1e6, area: 1e6 })); expect(TOO_WIDE).toMatch(/memoria/); });
});

describe('the page on a very wide land', () => {
  let w, W, moved, parts, left;
  beforeAll(() => { w = World.framed(2048, 2048, 1600); w.buildings.set(1, { id: 1, x: w.x0 + 3, y: w.y0 + 3, w: 1, h: 1 }); w.buildings.set(2, { id: 2, x: w.x1 - 3, y: w.y1 - 3, w: 1, h: 1 }); W = windowOn(w, false, { x: w.x0, z: w.y0 }); moved = around(W, { x: 1000, z: 1000 }); parts = beyond({ x0: 0, y0: 0, x1: 10, y1: 10 }, { x0: 4, y0: 6, x1: 14, y1: 16 });
    const S = windowOn(w, false, { x: w.x0, z: w.y0 }), was = { x0: S.x0, y0: S.y0, x1: S.x1, y1: S.y1 }, q = new Queue(new Grid(S, 32), function* (c) { return c; }, c => { left.add(c); }); left = new Set(); q.drop = c => left.delete(c); for (const c of q.grid.known()) q.add(c); while (q.step(null)); Object.assign(S, moved); q.trim(was); left = [left.size, [...left].every(c => q.grid.known().includes(c))];
  });
  it('draws a window that fits its tables, inside the land', () => { for (const b of [W, moved]) { expect(b.x1 - b.x0).toBeLessThan(W.table); expect(b.y1 - b.y0).toBeLessThan(W.table); expect(b.x0).toBeGreaterThanOrEqual(w.x0); expect(b.y1).toBeLessThanOrEqual(w.y1); } expect(W.net).toBe(w.net); });
  it('and only the buildings in it', () => { expect([...W.buildings.values()].map(b => b.id)).toEqual([1]); expect(W.buildings.get(2)).toBeTruthy(); });
  it('what comes in is told once', () => { const at = new Set(); let n = 0; for (const r of parts) for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) { n++; at.add(y * 99 + x); } expect(n).toBe(at.size); expect(n).toBe(100 - 6 * 4); });
  it('pieces left behind are let go', () => { expect(left[0]).toBeGreaterThan(0); expect(left[0]).toBeLessThan(900); expect(left[1]).toBe(true); });
  it('a land of 1024 is drawn whole', () => { const s = World.framed(1024, 1024); expect(windowOn(s, true, { x: 0, z: 0 })).toBe(s); });
  it.each([[1024, 1, false], [2048, 2, false], [8192, 4, true], [8192, 8, false], [8192, 2, true]])('land %i with %i GB: too wide %s', (s, gb, r) => { expect(tooWide({ w: s, h: s }, gb)).toBe(r); });
});
