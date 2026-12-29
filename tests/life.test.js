// The common ground of "vita" (docs/VITA.md, 1): what the slots go through whatever the features do. Save and load, another frame, more land, undo, the picture of the page, and saves written by an enemy.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { SLOTS, SHAPES, MOST_DISTRICTS, BUILDING_LIFE } from '../src/core/life/shapes.js';
import { FEATURES, LIFE_LINES, ready, ruleOf, taxPoints, maxLevel, kept, barred } from '../src/core/life/index.js';
import { clean } from '../src/core/life/shape.js';
import { LIFE_COMMANDS, LIFE } from '../src/api/life/index.js';
import { REGISTRY } from '../src/api/registry.js';
import { listed } from '../server/commands.mjs';
import { ON_TILES } from '../src/api/names.js';
import { CityStream, Mirror, digestOfGame } from '../src/net/city-stream.js';
import { OVERLAYS } from '../src/core/catalog.js';
import { LIFE_OVERLAYS } from '../src/core/life/overlays.js';
import { figures } from '../src/core/life/areas.js';
import { town, fill, lived, again, houses, street, plain, numberAt } from './life-town.js';

let base, full; beforeAll(() => { const g = town(); base = plain(g.save()); full = plain(fill(g).save()); });
const bare = o => Game.load(structuredClone(base), o), filled = o => Game.load(structuredClone(full), o);

describe('a city that has never used them (R1)', () => {
  let g; beforeEach(() => { g = bare(); g.runDays(40); });
  it('keeps nothing of them, in memory or in the save', () => { const s = plain(g.save()); for (const k of SLOTS) expect(g.state[k], k).toBeUndefined(); expect(g.world.district).toBeNull(); expect(g.world.farm).toBeNull(); expect(s.world.layers.district).toBeUndefined(); expect(s.world.layers.farm).toBeUndefined(); expect(SLOTS.filter(k => k in s.state)).toEqual([]); expect(s.world.buildings.some(b => Object.keys(BUILDING_LIFE).some(k => k in b))).toBe(false); for (const side of ['income', 'expense']) for (const k in LIFE_LINES[side]) expect(s.state.budget.current[side], k).not.toHaveProperty(k); });
  it('gets neutral answers from every question of the simulation', () => { const b = houses(g)[0]; expect([taxPoints(g, b, 'R'), maxLevel(g.sim, b, 0), kept(g, b), barred(g, 'set_tax', { key: 'R', percent: 1 })]).toEqual([0, 5, false, null]); });
  it('sends no layer, no slot and no field of them to a page', () => { const m = new CityStream(g, {}).whole(); expect(m.layers.district).toBeUndefined(); expect(SLOTS.filter(k => k in m.state)).toEqual([]); });
});

describe('what is not finished is not there', () => {
  const names = Object.values(LIFE_COMMANDS).flat().map(c => c.name);
  it('has a rule for every command, and a place in the names for those that speak of tiles', () => { for (const c of Object.values(LIFE_COMMANDS).flat()) { expect(ruleOf(c.name), c.name).toBeTruthy(); const f = JSON.stringify(typeof c.input === 'function' ? c.input() : c.input); if (/"x0"|"x"/.test(f)) expect(ON_TILES.has(c.name), c.name).toBe(true); } expect(new Set(names).size).toBe(names.length); });
  it('is neither in the registry nor in the list of a program', () => { const offered = new Set(LIFE.map(c => c.name)), seen = new Set(listed().map(c => c.name)); for (const [of, l] of Object.entries(LIFE_COMMANDS)) for (const c of l) { const on = ready(of) && typeof c.run === 'function'; expect(offered.has(c.name), c.name).toBe(on); expect(Object.hasOwn(REGISTRY, c.name), c.name).toBe(on); expect(seen.has(c.name), c.name).toBe(on && ruleOf(c.name).dept !== 'owner'); } });
  it('adds no map of its own', () => { for (const id in LIFE_OVERLAYS) expect(OVERLAYS[id]).toBe(LIFE_OVERLAYS[id]); });
});

describe('a city full of them', () => {
  let g, was; beforeEach(() => { g = filled(); was = lived(g); });
  it('fits its own shapes: nothing was lost at the first reading', () => { const h = fill(bare()); expect(was).toEqual(lived(h)); for (const k of SLOTS) expect(clean(h.state[k], SHAPES[k], h.world), k).toEqual(h.state[k]); });
  it('comes back the same from a save, in any frame', () => { for (const frame of [undefined, 256, 384]) expect(lived(again(g, frame))).toEqual(was); });
  it('keeps every name when the frame changes and when land is added on each side', () => { let h = Game.open(g); const names = () => { const { slots, buildings } = lived(h), w = h.world, l = h.state.lines.list[0], name = i => [i % w.size - w.ox, ((i / w.size) | 0) - w.oy]; slots.lines.list[0].route = l.route.map(name); slots.wear.works[0].tiles = h.state.wear.works[0].tiles.map(name); return { slots, buildings }; }, before = names(), spot = numberAt(h, 3, 4), other = numberAt(h, 30, 31); h = Game.widen(h, 512); expect(names()).toEqual(before); for (const side of [0, 1, 2, 3]) h.horizon.grow(side); expect(names()).toEqual(before); expect([numberAt(h, 3, 4), numberAt(h, 30, 31)]).toEqual([spot, other]); expect(numberAt(h, -5, -5)).toBe(0); expect(lived(again(h))).toEqual(lived(h)); });
  it('goes on for two months as its copy does', () => { const h = again(g, 384); g.runDays(60); h.runDays(60); expect(JSON.stringify(h.save())).toBe(JSON.stringify(g.save())); });
  it('a building is protected by itself or by its district, from the pickaxe too', () => { const [a, b] = houses(g), at = q => ({ tool: 'bulldoze', x0: q.x, y0: q.y, x1: q.x, y1: q.y }); expect(kept(g, b)).toBe(true); const p = g.preview(at(b)); expect(p.ok).toBe(false); expect(p.error).toMatch(/tutelato/); delete b.guard; g.world.district.fill(2); expect(kept(g, b)).toBe(false); expect(g.preview(at(b)).ok).toBe(true); g.world.district.fill(1); expect(kept(g, a)).toBe(true); });
});

describe('one change, and back', () => {
  let g, i, blank, make, edit; beforeEach(() => {
    g = bare(); i = street(g, 6); blank = () => ({ next: 1, list: [] });
    make = (name, tiles = [], how = {}) => g.live('districts', (s, e) => { const id = s.next++; s.list.push({ id, name, color: 1 }); for (const t of tiles) e.district(t, id); }, { blank, ...how }); edit = (id, patch) => g.live('districts', s => { Object.assign(s.list.find(d => d.id === id), patch); });
  });
  it('the first one taken back leaves a city that has never had any', () => { g.sim.refreshBudget(); /* as after any change of a tax */ const text = JSON.stringify(g.save()); expect(make('Porto', i).ok).toBe(true); expect(g.world.district[i[0]]).toBe(1); expect(g.undo()).toBeTruthy(); expect(g.state.districts).toBeUndefined(); expect(JSON.stringify(g.save())).toBe(text); });
  it('is paid, and paid back', () => { g.state.sandbox = false; g.state.funds = 1000; make('Porto', i, { cost: 300 }); expect(g.state.funds).toBe(700); g.undo(); expect(g.state.funds).toBe(1000); expect(make('Caro', i, { cost: 5000 })).toMatchObject({ ok: false }); expect(g.state.districts).toBeUndefined(); expect(g.world.district?.[i[0]] ?? 0).toBe(0); });
  it('a refusal changes nothing', () => { make('Porto', i); const was = JSON.stringify(g.save()); expect(g.live('districts', (s, e) => { s.list.length = 0; e.district(i[0], 0); return 'Non si può.'; })).toEqual({ ok: false, error: 'Non si può.' }); expect(JSON.stringify(g.save())).toBe(was); });
  it('figures written meanwhile stay, and a number is not used twice', () => { make('Porto'); make('Colle'); g.state.districts.list[0].f = { tiles: 4, people: 9, jobs: 1 }; expect(g.undo()).toBeTruthy(); expect(g.state.districts).toMatchObject({ next: 3, list: [{ id: 1, f: { people: 9 } }] }); });
  it('the step of one does not take away what another did later to something else', () => { make('Porto'); make('Colle'); edit(1, { name: 'Darsena' }); const [e] = g.undoStack.splice(-1); edit(2, { name: 'Monte' }); g.undoStack.push(e); g.undo(); expect(g.state.districts.list.map(d => d.name)).toEqual(['Porto', 'Monte']); });
  it('and is refused when the same record was touched since', () => { make('Porto'); edit(1, { name: 'Darsena' }); const [e] = g.undoStack.splice(-1); edit(1, { name: 'Molo' }); g.undoStack.push(e); g.undo(); expect(g.state.districts.list[0].name).toBe('Molo'); });
  it('a building goes back as it was; one that is gone is no trouble', () => { const [a, b] = houses(g); g.live('heritage', (s, e) => { e.building(a, { guard: 1 }); e.building(b, { guard: 1, decay: 0 }); }, { blank: () => ({ fund: 100 }) }); expect(a.guard).toBe(1); g.undo(); expect([a.guard, b.guard, b.decay, g.state.heritage]).toEqual([undefined, undefined, undefined, undefined]); });
  it('follows the land: undone after the frame has changed, it empties the same tiles', () => { let h = Game.open(g); g = h; i = street(g, 6); make('Porto', i); const names = i.map(t => [t % g.world.size - g.world.ox, ((t / g.world.size) | 0) - g.world.oy]); g = Game.widen(g, 512); for (const s of [0, 3]) g.horizon.grow(s); expect(names.map(([x, y]) => numberAt(g, x, y))).toEqual(names.map(() => 1)); g.undo(); expect(names.map(([x, y]) => numberAt(g, x, y))).toEqual(names.map(() => 0)); expect(g.state.districts).toBeUndefined(); });
  it('what does not fit its shape is a mistake of who wrote the command, not a stained city', () => { expect(() => g.live('districts', s => { s.next = 'x'; }, { blank })).toThrow(); expect(g.state.districts).toBeUndefined(); });
});

describe('the page and the visitor', () => {
  let g, M, V, page, guest, tell; const wire = plain;
  beforeEach(() => { g = Game.open(filled()); M = new CityStream(g, { epoch: 'epoca-di-prova' }); V = new CityStream(g, { epoch: 'epoca-di-prova', audience: 'visitors' }); page = new Mirror(wire(M.whole())); guest = new Mirror(wire({ ...V.whole(), you: { id: 'v', name: 'V', visitor: true } })); tell = () => { for (const [s, m] of [[M, page], [V, guest]]) { const f = s.frame({ live: true }); if (f) m.apply(wire(f)); } }; });
  const equal = () => { expect(page.digest()).toBe(digestOfGame(g)); expect(guest.digest()).toBe(digestOfGame(g, 'visitors')); };
  it('see the same city, through changes, days, undo and new land', () => {
    equal(); g.live('districts', (s, e) => { s.list[1].name = 'Poggio'; for (const i of street(g)) e.district(i, 2); }); g.live('heritage', (s, e) => { e.building(houses(g)[0], { guard: 1, decay: undefined }); }); tell(); equal(); expect(page.state.districts.list[1].name).toBe('Poggio'); expect(page.world.buildings.get(houses(g)[0].id).guard).toBe(1); g.runDays(31); tell(); equal(); g.undo(); g.undo(); tell(); equal(); g.horizon.grow(0); tell(); equal(); expect(plain(page.state.lines.list[0].stops[0].x - page.world.ox)).toBe(g.state.lines.list[0].stops[0].x - g.world.ox);
  });
  it('a layer born while they watch arrives whole, and one that empties leaves', () => { delete g.state.districts; g.world.district = null; M = new CityStream(g, { epoch: 'altra-epoca' }); V = new CityStream(g, { epoch: 'altra-epoca', audience: 'visitors' }); page = new Mirror(wire(M.whole())); guest = new Mirror(wire({ ...V.whole(), you: { id: 'v', name: 'V', visitor: true } })); equal(); g.live('districts', (s, e) => { s.list.push({ id: 1, name: 'Porto', color: 0 }); for (const i of street(g)) e.district(i, 1); }, { blank: () => ({ next: 2, list: [] }) }); tell(); equal(); expect(page.world.district.some(v => v === 1)).toBe(true); g.undo(); tell(); equal(); expect(page.state.districts).toBeUndefined(); });
  it('no account, no identity for a visitor', () => { const t = JSON.stringify(V.whole().state); for (const k of ['"income"', '"expense"', '"cost"', '"who"', '"by":"anna"', '"marks"', '"run"']) expect(t, k).not.toContain(k); expect(t).toContain('La Marina'); expect(JSON.stringify(M.whole().state)).toContain('"income"'); });
});

describe('saves nobody should trust', () => {
  const POISON = [null, undefined, NaN, Infinity, -1, 1e308, 0.5, '', 'x'.repeat(5000), true, [], {}, [[[[]]]], { length: 9 }, JSON.parse('{"__proto__":{"rotto":1},"constructor":1}'), Array.from({ length: 3000 }, () => ({ id: 1 }))];
  const dice = seed => () => (seed = Math.imul(seed ^ seed >>> 15, seed | 1) + 0x6d2b79f5 | 0, ((seed ^ seed >>> 14) >>> 0) / 4294967296), leaves = (v, out = []) => { for (const k in v) { out.push([v, k]); if (v[k] && typeof v[k] === 'object') leaves(v[k], out); } return out; }, open = f => { const s = structuredClone(full); f(s); return Game.load(s); };
  it.each(SLOTS)('%s: whatever is written in its place, the city opens', k => { for (const p of POISON) { const g = open(s => { s.state[k] = p; }); if (g.state[k] !== undefined) expect(clean(g.state[k], SHAPES[k], g.world)).toEqual(g.state[k]); } expect({}.rotto).toBeUndefined(); });
  it('a thousand wounds: it opens, lives a month and saves something that opens', () => { const r = dice(77); for (let k = 0; k < 40; k++) { const g = open(s => { for (let q = 0; q < 25; q++) { const slot = s.state[SLOTS[r() * SLOTS.length | 0]], L = leaves(slot); if (!L.length) continue; const [o, key] = L[r() * L.length | 0]; o[key] = structuredClone(POISON[r() * POISON.length | 0]); } }); g.runDays(31); const text = JSON.stringify(g.save()); expect(JSON.stringify(Game.load(JSON.parse(text)).save()) === text).toBe(true); } }, 60000);
  it('lists are cut, not trusted', () => { const g = open(s => { s.state.districts.list = Array.from({ length: 90 }, (_, q) => ({ id: q + 1, name: `Q${q}`, color: 0 })); s.state.politics.past = Array.from({ length: 900 }, () => ({ year: 2000, name: 'A', share: 50 })); }); expect(g.state.districts.list.length).toBe(MOST_DISTRICTS); expect(g.state.politics.past.length).toBeLessThanOrEqual(40); });
  it('a tile of a district that is not there belongs to nobody', () => { const g = open(s => { s.state.districts.list = s.state.districts.list.filter(d => d.id !== 2); }); expect(g.world.district.includes(2)).toBe(false); expect(g.world.district.includes(1)).toBe(true); });
  it('a layer without its slot goes away, a slot without its layer lives', () => { const a = open(s => { delete s.state.districts; }), b = open(s => { delete s.world.layers.district; }); expect(a.world.district).toBeNull(); expect(b.state.districts.list.length).toBe(2); });
  it('a stop or a route out of the land goes', () => { const g = open(s => { s.state.lines.list[0].stops[0].x = 9e4; s.state.lines.list[0].route[0] = 1e9; }); expect(g.state.lines.list[0]).toMatchObject({ stops: [{ id: 2 }] }); expect(g.state.lines.list[0].route).toBeUndefined(); });
  it('a building with impossible years keeps the others', () => { const g = open(s => { s.world.buildings[0].decay = 1e9; s.world.buildings[1].guard = 'sì'; }); const [a, b] = houses(g); expect([a.decay, b.guard]).toEqual([undefined, undefined]); });
});

describe('the figures of an area', () => {
  let g, was, all, half; const run = it => { let r; do r = it.next(); while (!r.done); return r.value; };
  beforeEach(() => { g = bare(); g.runDays(35); was = JSON.stringify(g.save()); all = run(figures(g.sim, () => 0)); half = run(figures(g.sim, b => (b.x - g.world.ox < 32 ? 2 : 1))); });
  it('only reads', () => { expect(JSON.stringify(g.save())).toBe(was); });
  it('counts everybody once', () => { expect(all.get(0).people).toBeGreaterThan(1000); expect([...half.keys()]).toEqual([1, 2]); expect(Math.abs(half.get(1).people + half.get(2).people - all.get(0).people)).toBeLessThanOrEqual(1); });
  it('the whole city has the mood the poll goes towards', () => { expect(Math.abs(all.get(0).mood - g.state.approval)).toBeLessThan(15); expect(all.get(0).why.length).toBeLessThanOrEqual(5); for (const q of [...half.values(), all.get(0)]) for (const k of ['value', 'traffic', 'mood']) expect(q[k] >= 0 && q[k] <= 100).toBe(true); });
  it('fits what the slot of the districts keeps', () => { const { homes, ...f } = all.get(0); expect(clean({ tiles: 3, ...f }, SHAPES.districts.need.list.of.may.f, g.world)).toEqual({ tiles: 3, ...f }); });
  it('leaves out who belongs to nobody', () => { expect(run(figures(g.sim, () => -1)).size).toBe(0); });
});

describe('every feature has what the common ground calls', () => {
  it.each(SLOTS)('%s', k => { const F = FEATURES[k]; expect(typeof F.ready).toBe('boolean'); expect(typeof F.check).toBe('function'); expect(Object.keys(F.commands).length).toBeGreaterThan(0); });
  it('the film too', () => { for (const f of ['picture', 'record', 'reel', 'thin']) expect(typeof FEATURES.film[f]).toBe('function'); expect(typeof FEATURES.film.record(bare()).next).toBe('function'); });
});
