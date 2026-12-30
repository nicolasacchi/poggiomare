// Quartieri (docs/VITA.md, 2): colours, drawing, commands, first division, what survives growth, saves, undo and the page, hostile saves, the picture of the brush.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { CityStream, Mirror } from '../src/net/city-stream.js';
import { COLOURS, PATTERNS, apart, chooseColour, inked } from '../src/core/life/districts-palette.js';
import { tilesOf, takeNumber, nameKey } from '../src/core/life/districts-draw.js';
import { suggest } from '../src/core/life/districts-suggest.js';
import { valueOf, RULES } from '../src/core/life/districts-rules.js';
import { thin, pieces } from '../src/ui/life/districts-brush.js';
import { town, plain, again } from './life-town.js';

let base, g, api, ok, no; beforeAll(() => { base = town().save(); });
const use = game => { g = game; api = new CityApi(g, { actor: 'prova' }); api.room.guard.level = 'act'; }, D = () => g.state.districts?.list ?? [], id = (x, y) => g.world.district?.[(y + g.world.oy) * g.world.size + x + g.world.ox] ?? 0, count = k => { let n = 0; for (const v of g.world.district || []) if (v === k) n++; return n; };
/** The whole layer, by name: a text that is the same in every frame. */
const layer = (game = g) => { const w = game.world, o = []; if (w.district) for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) { const v = w.district[y * w.size + x]; if (v) o.push(`${x - w.ox},${y - w.oy}:${v}`); } return o.sort().join(' '); };
beforeEach(() => { use(Game.load(structuredClone(base))); ok = async (n, i) => { const r = await api.call(n, i); expect(r.ok, `${n} ${JSON.stringify(r.error)}`).toBe(true); return r.data; }; no = async (n, i) => { const r = await api.call(n, i); expect(r.ok, n).toBe(false); return r.error; }; });

describe('colours', () => {
  it('are thirty-two, each with a pattern, and no two are the same', () => { expect(COLOURS).toHaveLength(32); expect(new Set(COLOURS.map(c => c.css)).size).toBe(32); expect(new Set(COLOURS.map(c => c.pattern)).size).toBe(PATTERNS.length); });
  it('two that look alike never have the same pattern', () => { for (let a = 0; a < 32; a++) for (let b = 0; b < a; b++) if (COLOURS[a].pattern === COLOURS[b].pattern) expect(apart(a, b), `${COLOURS[a].name}, ${COLOURS[b].name}`).toBeGreaterThan(0.025); });
  it('a new one is free and far from its neighbours', () => { const used = new Set(), near = new Set(); for (let k = 0; k < 32; k++) { const c = chooseColour(near, used); expect(used.has(c)).toBe(false); if (k && k < 20) expect(apart(c, [...near].at(-1))).toBeGreaterThan(0.08); used.add(c); near.clear(); near.add(c); } });
  it('every pattern has ink and paper', () => { for (let p = 0; p < 8; p++) { let n = 0; for (let k = 0; k < 256; k++) if (inked(p, (k % 16 + .5) / 16, ((k >> 4) + .5) / 16)) n++; expect(n).toBeGreaterThan(30); expect(n).toBeLessThan(200); } });
});

describe('drawing', () => {
  it('a rectangle in any direction, and only on the known land', () => { const w = g.world; expect(tilesOf(w, { x0: w.x0 + 3, y0: w.y0 + 4, x1: w.x0 - 9, y1: w.y0 - 9 })).toHaveLength(20); });
  it('numbers are given once, then the lowest free one', () => { const s = { next: 254, list: [{ id: 1 }] }, got = []; for (let k = 0; k < 4; k++) { const n = takeNumber(s); got.push(n); s.list.push({ id: n }); } expect(new Set(got).size).toBe(4); expect(got[0]).toBe(254); expect(got.at(-1)).toBeLessThan(5); });
  it('names are the same whatever the capitals and the accents', () => { expect(nameKey('  Città  VECCHIA ')).toBe(nameKey('citta vecchia')); });
  it('a long stroke of the hand becomes few points and the same tiles', () => { const P = Array.from({ length: 900 }, (_, k) => ({ x: 2 + (k < 450 ? k % 50 : 49 - k % 50), y: 5 + (k / 50 | 0) })), t = thin(P), w = g.world, all = new Set(pieces(P).flatMap(points => tilesOf(w, { points, radius: 1 }))); expect(t.length).toBeLessThan(200); expect([...all].sort((a, b) => a - b)).toEqual(tilesOf(w, { points: P.map(p => [p.x, p.y]), radius: 1 })); });
  it('a wild stroke is cut in pieces a command can carry', () => { const P = Array.from({ length: 1200 }, (_, k) => ({ x: k % 60, y: (k * 7) % 60 })); for (const p of pieces(P)) expect(p.length).toBeLessThanOrEqual(400); });
});

describe('commands', () => {
  beforeEach(async () => { await ok('create_district', { name: 'La Marina', x0: 10, y0: 10, x1: 19, y1: 19 }); await ok('create_district', { name: 'Porta Nuova', x0: 20, y0: 10, x1: 29, y1: 19 }); });
  it('tiles pass from one to the other, and are told', async () => { const r = await ok('paint_district', { district: 1, x0: 18, y0: 12, x1: 22, y1: 12 }); expect(r).toMatchObject({ tiles: 3, taken_from: [{ id: 2, tiles: 3 }] }); expect(count(1)).toBe(103); expect(count(2)).toBe(97); });
  it('erasing takes only from the one that is named', async () => { const r = await ok('paint_district', { district: 1, x0: 15, y0: 10, x1: 25, y1: 10, erase: true }); expect(r.tiles).toBe(5); expect(count(2)).toBe(100); });
  it('names are different, clean and not empty', async () => { expect((await no('create_district', { name: 'la  MARINA' })).message).toMatch(/C'è già/); expect((await no('edit_district', { district: 2, name: 'La Marina' })).code).toBe('refused'); expect((await no('create_district', { name: '\u202e\u0007 ' })).code).toBe('invalid_input'); await ok('edit_district', { district: 1, name: 'LA MARINA' }); });
  it('a name is only text', async () => { await ok('edit_district', { district: 1, name: '<img src=x onerror=1>\u202e' }); expect(D()[0].name).toBe('<img src=x onerror=1>'); });
  it('merging keeps the name and the rules of the one that stays', async () => { await ok('set_district_rule', { district: 2, rule: 'height', value: 2 }); await ok('merge_districts', { from: 1, into: 2 }); expect(D()).toMatchObject([{ id: 2, name: 'Porta Nuova', rules: { height: 2 } }]); expect(count(2)).toBe(200); expect(count(1)).toBe(0); expect((await no('merge_districts', { from: 2, into: 2 })).code).toBe('refused'); });
  it('deleting empties its tiles and knocks nothing down', async () => { const n = g.world.buildings.size; await ok('delete_district', { district: 1 }); expect(count(1)).toBe(0); expect(g.world.buildings.size).toBe(n); expect((await no('paint_district', { district: 1, x0: 1, y0: 1 })).code).toBe('not_found'); });
  it('undo in the middle: a name is taken back, the drawing made later stays', async () => { await ok('edit_district', { district: 1, name: 'Il Molo' }); await ok('paint_district', { district: 2, x0: 30, y0: 10, x1: 31, y1: 19 }); await ok('undo', { count: 1 }); expect(count(2)).toBe(100); await ok('undo', { count: 1 }); expect(D()[0].name).toBe('La Marina'); await ok('undo', { count: 1 }); await ok('undo', { count: 1 }); expect(g.state.districts).toBeUndefined(); expect(layer()).toBe(''); });
  it('thirty-two and no more, and two merged make room', async () => { for (let k = 3; k <= 32; k++) await ok('create_district', { name: `Q ${k}` }); expect((await no('create_district', { name: 'Troppo' })).message).toMatch(/Hai già 32 quartieri/); expect((await no('suggest_districts', {})).message).toMatch(/32/); await ok('merge_districts', { from: 5, into: 6 }); await ok('create_district', { name: 'Adesso sì' }); expect(new Set(D().map(d => d.id)).size).toBe(32); expect(new Set(D().map(d => d.color)).size).toBeGreaterThan(28); });
  it('coordinates in pairs, and nothing too large', async () => { expect((await no('paint_district', { district: 1, x0: 3 })).code).toBe('invalid_input'); expect((await no('paint_district', { district: 1 })).code).toBe('invalid_input'); expect((await no('paint_district', { district: 1, points: Array.from({ length: 400 }, (_, k) => [k % 2 ? 8000 : -8000, 0]), radius: 8 })).code).toBe('too_big'); expect((await no('paint_district', { district: 1, x0: -5000, y0: -5000, x1: -4000, y1: -4000 })).code).toMatch(/refused|too_big/); });
  it('a rule equal to the city is no rule, and a wrong one is refused with the right words', async () => {
    await ok('set_district_rule', { district: 1, rule: 'tax_r', value: 3 }); await ok('set_district_rule', { district: 1, rule: 'tax_r', value: 0 }); expect(D()[0].rules).toBeUndefined(); await ok('set_district_rule', { district: 1, rule: 'rentals', value: 0 }); expect(D()[0].rules).toEqual({ rentals: 0 }); await ok('set_district_rule', { district: 1, rule: 'rentals', value: 100 }); expect(D()[0].rules).toBeUndefined();
    for (const [rule, value] of [['tax_r', 6], ['tax_r', 1.5], ['height', 0], ['height', 'alto'], ['style', 'constructor'], ['style', '__proto__'], ['calm', 1], ['green', 4], ['rentals', -1], ['historic', 'sì'], ['trade', 'constructor'], ['trade', 'banche'], ['relief', 51], ['relief', 2.5]]) expect((await no('set_district_rule', { district: 1, rule, value })).code, `${rule} ${value}`).toBe('invalid_input'); expect(D()[0].rules).toBeUndefined();
  });
  it('each rule tells what it gives and what it costs', async () => { const V = { tax_r: 2, tax_c: -2, tax_i: 1, height: 2, calm: true, rentals: 20, style: 'pietra', quiet: true, green: 2, historic: true, trade: 'sapori', relief: 20 }; g.runDays(31); g.state.vocation = { effort: 2, train: 100 }; for (const rule of RULES) { const r = await ok('set_district_rule', { district: 1, rule, value: V[rule] }); expect(r.gives.length, rule).toBeGreaterThan(20); expect(r.costs.length, rule).toBeGreaterThan(20); expect(`${r.gives} ${r.costs}`, rule).not.toMatch(/undefined|NaN|\[object/); expect(valueOf(rule, V[rule])).toBe(V[rule]); } });
  it('figures arrive the month after', async () => { expect((await ok('districts', { district: 1 })).note).toMatch(/mese prossimo/); await ok('suggest_districts', { count: 4 }); g.runDays(31); const l = (await ok('districts', {})).districts.filter(d => d.figures); expect(l.length).toBeGreaterThan(3); expect(l.reduce((a, d) => a + d.figures.people, 0)).toBeGreaterThan(g.state.population * .7); });
});

describe('the first division', () => {
  const plan = n => suggest(g, n).map(p => [p.name, p.tiles.length, p.box]);
  it('is always the same for the same town, in any frame, and spends no draw of the city', () => { const a = plan(6), before = JSON.stringify(g.sim.rng), w = g.world, one = suggest(g, 6).map(p => [p.name, p.box.x0 - w.ox, p.box.y0 - w.oy, p.tiles.length]); use(again(g, 384)); const v = g.world; expect(suggest(g, 6).map(p => [p.name, p.box.x0 - v.ox, p.box.y0 - v.oy, p.tiles.length])).toEqual(one); expect(a).toHaveLength(6); expect(JSON.stringify(g.sim.rng)).toBe(before); });
  it('parts do not overlap, are in one piece and none is tiny', () => { const seen = new Set(), n = g.world.size; for (const p of suggest(g, 12)) { expect(p.tiles.length).toBeGreaterThanOrEqual(60); const mine = new Set(p.tiles), L = [p.tiles[0]], got = new Set(L); for (const i of L) for (const j of [i + 1, i - 1, i + n, i - n]) if (mine.has(j) && !got.has(j)) { got.add(j); L.push(j); } expect(got.size, p.name).toBeGreaterThan(p.tiles.length * .9); for (const i of p.tiles) { expect(seen.has(i)).toBe(false); seen.add(i); } } });
  it('leaves alone what is already drawn', async () => { await ok('create_district', { name: 'Mio', x0: 20, y0: 20, x1: 40, y1: 40 }); const mine = count(1); await ok('suggest_districts', { count: 5 }); expect(count(1)).toBe(mine); expect(D().length).toBeGreaterThan(2); expect(new Set(D().map(d => d.name)).size).toBe(D().length); });
  it('neighbours have colours that are far apart', async () => { await ok('suggest_districts', { count: 12 }); const w = g.world, n = w.size, col = new Map(D().map(d => [d.id, d.color])); for (let i = 0; i < n * n - n; i++) { const a = w.district[i]; for (const j of [i + 1, i + n]) { const b = w.district[j]; if (a && b && a !== b) expect(apart(col.get(a), col.get(b))).toBeGreaterThan(0.08); } } });
  it('an empty land has nothing to divide', async () => { use(Game.create({ size: 'small', seed: 'vuota', settle: false })); expect((await no('suggest_districts', {})).message).toMatch(/troppo piccola/); });
});

describe('what lasts', () => {
  beforeEach(async () => { await ok('suggest_districts', { count: 7 }); await ok('set_district_rule', { district: 2, rule: 'style', value: 'mattone' }); await ok('merge_districts', { from: 3, into: 4 }); });
  it('the same tiles after a save, in another frame, when land is added, on the page', async () => {
    const was = layer(); expect(layer(again(g, 512))).toBe(was); const stream = new CityStream(g), page = new Mirror(plain(stream.whole())); expect(layer(page)).toBe(was);
    await ok('paint_district', { district: 1, points: [[20, 20], [25, 28]], radius: 3 }); page.apply(plain(stream.frame({ live: true }))); expect(layer(page)).toBe(layer()); const now = layer(), w = g.world; for (const [x, y] of [[w.x0 + 4, w.y0 + 25], [w.x1 - 5, w.y0 + 25]]) g.exec({ tool: 'z_rl', x0: x, y0: y, x1: x + 1, y1: y + 1 }); g.runDays(2); expect(layer()).toBe(now);
  });
  it('a hostile layer and hostile records open, tidied', () => {
    const s = g.save(); s.state.districts.list[0].name = s.state.districts.list[1].name; s.state.districts.list[1].rules = { tax_r: 99, style: 'constructor', height: 0, boh: 1 }; s.state.districts.list.push({ id: 700, name: 'x', color: 1 }, { id: 200, name: 5 }, null); const h = Game.load(plain(s)); expect(new Set(h.state.districts.list.map(d => nameKey(d.name))).size).toBe(h.state.districts.list.length); expect(h.state.districts.list[1].rules?.style).toBeUndefined(); const has = new Set(h.state.districts.list.map(d => d.id)); for (const v of h.world.district) if (v) expect(has.has(v)).toBe(true); h.runDays(40);
  });
  it('a number that cannot be drops the slot and the layer, and the city goes on', () => { const s = plain(g.save()); s.state.districts.next = -4; const h = Game.load(s); expect(h.state.districts).toBeUndefined(); expect(layer(h)).toBe(''); h.runDays(40); });
});
