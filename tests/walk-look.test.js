// Scendere in strada: what one sees from a step away, where one comes down, and how near to a wall one gets (docs/VITA.md, 8), without a card.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { ShaderLib } from 'three';
import { town, random } from './walk-helpers.js';
import { buildModel } from '../src/render/models.js';
import { createUniforms, cityMaterial } from '../src/render/materials.js';
import { Builder, W } from '../src/render/builder.js';
import { Press } from '../src/render/life/walk-press.js';
import { FINE } from '../src/render/life/walk-paint.js';
import { Dress, dressWalls, dyes, hung, lightOf, overlooks, unitOf, walls } from '../src/render/life/walk-dress.js';
import { crate, finds, houseDoor, shopDoor } from '../src/render/life/walk-fronts.js';
import { AT, BLANK, LINES, OFFICES, SHOPS, WORKS, ratio, region, shopOf } from '../src/render/life/walk-names.js';
import { HOLE, KIND, ROOM, SIGN, graft, kindOf, pane, tell } from '../src/render/life/walk-rooms.js';
import { Walker, guide, landing, outlook, LEVELS } from '../src/render/life/walk.js';
import { Solid, landings } from '../src/render/life/walk-solid.js';
import { card } from '../src/ui/life/walk-people.js';
import { INDUSTRY_SECTORS } from '../src/core/constants.js';

const numbers = (type, level, variant, era) => { const q = buildModel(type, level, variant, era), A = q.attributes; return { pos: A.position.array, idx: q.index.array, uv: A.uv.array, col: A.aCol.array, acc: A.aAcc.array, from: 0, to: q.index.count }; };
const drain = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
/** A house dressed alone, in the middle of a tile: { b, press, g } */
const dress = (type, { level = 2, variant = 1, era = 1, year = [1920, 1965, 2010, 2060][era], seed = .37, look = 0, faces, ...b } = {}) => { const g = numbers(type, level, variant, era), n = +type[3], press = new Press(), B = new Builder(0); drain(dressWalls(B, press, { b: { id: 7, x: 40, y: 50, w: n, h: n, type, level, powered: true, ...b }, cx: 40 + n / 2, cz: 50 + n / 2, y: 1, rot: 0, sc: [1, 1, 1], seed, look }, walls(g), 0, 0, year, 1.25, true, finds(g), faces)); return { b: B, press, g, geo: press.geometry(B, 1) }; };
const count = (geo, id) => { const a = geo.attributes.aCol.array; let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] === id) n++; return n / 4; };

describe('the names over the doors', () => {
  it('are all in the sheet, each in its own place', () => { const seen = []; for (const t of LINES) { const [a, b, c, d] = region(t); expect(a).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); expect(b).toBeGreaterThanOrEqual(0); expect(d).toBeLessThanOrEqual(1); expect(c - a).toBeGreaterThan(.02); for (const q of seen) expect(a < q[2] && c > q[0] && b < q[3] && d > q[1], t).toBe(false); expect(BLANK[0] > a && BLANK[0] < c && BLANK[1] > b && BLANK[1] < d, t).toBe(false); seen.push([a, b, c, d]); } expect(region('Nessuno')).toBe(null); });
  it('are said once, and every trade of the town has one', () => { const all = [...SHOPS.flatMap(s => s.names), ...OFFICES, ...Object.values(WORKS)]; expect(new Set(all).size).toBe(all.length); expect(Object.keys(WORKS).sort()).toEqual([...INDUSTRY_SECTORS].sort()); expect(AT.size).toBe(LINES.length); for (const t of LINES) expect(ratio(t)).toBeLessThanOrEqual(7.6); });
  it('belong to the shop: the same number, the same shop; none before its time', () => { for (let k = 0; k <= 100; k++) { const n = k / 100, s = shopOf(n, 1905); expect(s).toEqual(shopOf(n, 1905)); expect(SHOPS.find(q => q.word === s.word).from).toBeUndefined(); expect(region(s.name) && region(s.word)).toBeTruthy(); } expect(new Set(Array.from({ length: 200 }, (_, k) => shopOf(k / 200, 2010).word)).size).toBe(SHOPS.length); });
});

describe('the rooms behind the glass', () => {
  it('are seen through the holes of the painted windows', () => { for (const [k, [x0, x1, y0, y1]] of Object.entries(HOLE)) { if (+k === W.ARCADE) continue; let on = 0, n = 0, off = 0, m = 0; for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) { const x = (i + .5) / 40, y = (j + .5) / 40, [glass, frame, paint] = FINE[k](x, y), any = glass + frame + paint > .5; if (x > x0 + .02 && x < x1 - .02 && y > y0 + .02 && y < y1 - .02) { n++; if (any) on++; } else if ((x < x0 - .02 || x > x1 + .02 || y < y0 - .02) && glass > .1) off++; m++; } expect(on / n, `style ${k}`).toBeGreaterThan(.93); expect(off / m, `style ${k}`).toBeLessThan(.01); } });
  it('fit in the shader of the town as it is', () => { const m = cityMaterial(createUniforms(), 'LAND'), s = { uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader }; m.onBeforeCompile(s); graft(s); expect(s.fragmentShader).toContain('mid==20'); expect(s.fragmentShader).toContain('uniform sampler2D tSign'); expect(s.vertexShader).toContain('if(id==20) vInst.xy=floor(uv)'); for (const q of [s.vertexShader, s.fragmentShader]) for (const [a, b] of ['{}', '()']) expect(q.split(a).length).toBe(q.split(b).length); expect(() => graft({ vertexShader: '', fragmentShader: '' })).toThrow(/walk-rooms/); });
  it('carry the numbers of their window', () => { const [u, v] = tell(.5, 5, KIND.OFFICE, 2, 4, 3); expect([u & 255, u >> 8, v & 7, v >> 3 & 3, (v >> 5 & 3) + 1, v >> 7 & 3]).toEqual([128, 5, KIND.OFFICE, 2, 4, 3]); const b = new Builder(0), p = new Press(), q = p.plate('g', B => pane(B, W.SHUTTER, .19, .21, 0xffffff)); p.glass(q, 1, 2, 3, 0, u, v, .25); const g = p.geometry(b, 0), t = g.attributes.uv.array; expect([Math.floor(t[0]), Math.floor(t[1])]).toEqual([u, v]); expect(g.attributes.aCol.array[2]).toBe(64); expect(g.attributes.aCol.array[3]).toBe(ROOM); });
  it('are of the right sort', () => { expect(kindOf(W.SHOP, 'CL_1', 1950)).toBe(KIND.SHOP); expect(kindOf(W.ARCADE, 'RH_1', 1950)).toBe(KIND.PORCH); expect(kindOf(W.SHUTTER, 'RL_1', 1950)).toBe(KIND.HOME); expect(kindOf(W.CURTAIN, 'CH_2', 2010)).toBe(KIND.OFFICE); expect(kindOf(W.SHUTTER, 'IL_1', 1950)).toBe(KIND.WORKS); });
  it('go dark at an hour of their own', () => { const L = Array.from({ length: 200 }, (_, k) => lightOf(k % 20, k / 20 | 0, .37, 0, 1, false)[0]); expect(Math.min(...L)).toBeGreaterThanOrEqual(0); expect(Math.max(...L)).toBeLessThan(1); expect(new Set(L.map(v => v.toFixed(3))).size).toBeGreaterThan(150); });
  it('are two windows wide in a long row of shops', () => { expect(unitOf(0, 3)).toEqual([0, 3]); expect([0, 1, 2, 3, 4].map(q => unitOf(q, 5))).toEqual([[0, 2], [0, 2], [2, 2], [2, 2], [4, 1]]); });
});

describe('what a house has at the foot of its walls', () => {
  it('a low house has a door to dress in every shape, a modern one gets one', () => { for (const era of [0, 1, 2]) for (let v = 0; v < 8; v++) for (let level = 1; level < 6; level++) { const g = numbers('RL_1', level, v, era); expect(finds(g).doors.length > 0 || walls(g).some(f => f.style === W.STRIP), `RL_1 ${level} ${v} ${era}`).toBe(true); } });
  it('awnings are put together from their stripes', () => { let n = 0; for (const type of ['CL_1', 'RH_1', 'RH_2']) for (let v = 0; v < 8; v++) for (const a of finds(numbers(type, 2, v, 1)).awnings) { n++; expect(a.w).toBeGreaterThan(.1); expect(a.w).toBeLessThan(1.9); expect(a.run).toBeCloseTo(.105, 1); } expect(n).toBeGreaterThan(8); });
  it('shops have panes, names and doors', () => { const { geo } = dress('CL_1'); expect(count(geo, ROOM)).toBeGreaterThan(3); expect(count(geo, SIGN)).toBeGreaterThan(3); });
  it('an abandoned house shows no room, no shop is open in it', () => { const { geo } = dress('CL_1', { abandoned: true }); expect(count(geo, ROOM)).toBe(0); });
  it('a works has its name, that of its trade', () => { const a = dress('IL_1', { sector: 'saponi' }).geo, b = dress('IL_1', {}).geo; expect(count(a, SIGN)).toBeGreaterThan(count(b, SIGN)); });
  it('is made twice the same, and nothing of it stands far from the house', () => { for (const type of ['RL_1', 'RH_1', 'CL_1', 'CH_2', 'IL_1', 'IL_2', 'IH_1']) for (const era of [0, 1, 2, 3]) { const a = dress(type, { era }).geo, b = dress(type, { era }).geo, n = +type[3]; if (!a && !b) continue; /* round shapes of the last age have no flat wall */ const p = a.attributes.position.array; expect(p).toEqual(b.attributes.position.array); for (let i = 0; i < p.length; i += 3) { if (!Number.isFinite(p[i] + p[i + 1] + p[i + 2])) throw new Error(type); if (p[i] < 39.85 || p[i] > 40.15 + n || p[i + 2] < 49.85 || p[i + 2] > 50.15 + n) throw new Error(`${type} ${p[i]} ${p[i + 2]}`); } } });
  it('costs what a street can bear', () => { for (const type of ['RL_1', 'RL_2', 'RH_1', 'RH_3', 'CL_1', 'CH_1', 'CH_3', 'IL_1']) for (const era of [0, 1, 2]) for (const v of [0, 3, 6]) expect(dress(type, { era, variant: v, level: 5 }).geo.index.count / 3, `${type} ${era} ${v}`).toBeLessThan((+type[3]) ** 2 * 36000); });
  it('has doors and crates as thick as a hand', () => { for (const fn of [b => houseDoor(b, .11, .155, 0x3f7fa8, () => .4), b => shopDoor(b, .09, .135, 0x3f7fa8, false), b => crate(b, .11, .09, 0xc9a36b)]) { const b = new Builder(0); fn(b); for (let i = 2; i < b.p.length; i += 3) expect(b.p[i]).toBeLessThan(.032); expect(b.i.length / 3).toBeLessThan(900); } });
  it('asks the town for the awnings it hangs', () => { const at = { b: { id: 1, x: 5, y: 9, w: 1, h: 1, type: 'CL_1' } }, shape = { flat: [], slope: [], front: [{ x0: -.45, x1: .45, z: .2, low: .02, top: .27 }] }; let n = 0; for (let x = 0; x < 12; x++) for (const a of hung({ ox: 0, oy: 0 }, 2000, { b: { ...at.b, x } }, shape)) { n++; expect(a.at[2]).toBeGreaterThan(.25); expect(a.w).toBeGreaterThan(.2); expect(a.drop).toBeGreaterThan(0); } expect(n).toBeGreaterThan(3); });
});

describe('house styles of the districts', () => { // variant from 8 up: 8 * (style + 1) + shape; look: bits 5 to 7
  const mean = c => [c >> 16 & 255, c >> 8 & 255, c & 255];
  it('paint walls and shutters over their own colours, none leaves them as they were', () => { const plain = dyes(.37), none = dyes(.37, 31); expect(none.wall(0xe0c0a0, W.SHUTTER)).toBe(plain.wall(0xe0c0a0, W.SHUTTER)); expect(none.acc(0x2f7f6f, W.SHUTTER)).toBe(plain.acc(0x2f7f6f, W.SHUTTER)); const T = [1, 2, 3, 4].map(f => dyes(.37, f << 5).wall(0xe0c0a0, W.SHUTTER)); expect(new Set([plain.wall(0xe0c0a0, W.SHUTTER), ...T]).size).toBe(5); const [r, g, b] = mean(dyes(.37, 1 << 5).acc(0xc04020, W.SHUTTER)); expect(b).toBeGreaterThan(r); expect(b).toBeGreaterThan(g); expect(dyes(.37, 2 << 5).wall(0xe0c0a0, W.CURTAIN)).toBe(plain.wall(0xe0c0a0, W.CURTAIN)); });
  it('are walked in like the others', () => { for (let v = 8; v < 40; v += 3) for (const type of ['RL_1', 'RH_1', 'CL_1', 'IL_1']) { const L = [.12, .37, .61, .83].map(seed => dress(type, { variant: v, look: (v >> 3) << 5, seed }).geo); for (const geo of L) expect(geo.index.count, `${type} ${v}`).toBeGreaterThan(300); expect(L.reduce((n, geo) => n + count(geo, ROOM), 0), `${type} ${v}`).toBeGreaterThan(0); /* in one house every shutter may be closed */ } });
});

describe('coming down in a real town', () => {
  let view, w, B; beforeAll(() => { view = town(); w = view.world; B = [...w.buildings.values()]; for (const b of B) if (b.id % 3 === 0) { b.variant = 8 + b.id % 32; view.buildings.update?.(b); } });
  let solid; beforeEach(() => { solid = new Solid(view); });
  it('opens on a street or a square, never on a wall', () => { let n = 0; for (let k = 0; k < B.length; k += Math.ceil(B.length / 36)) { const b = B[k], p = landing(view, solid, b.x, b.y); if (!p) continue; n++; expect(solid.free(p.x, p.z), b.type).toBe(true); expect(solid.sight(p.x, p.z, p.y, p.yaw), b.type).toBeGreaterThan(.5); expect(solid.wall(p.x, p.z, p.y, .16)?.d ?? .16, b.type).toBeGreaterThan(.02); } expect(n).toBeGreaterThan(25); });
  it('is before the house and not in its garden', () => { for (const b of B.filter(q => /^R[LH]_/.test(q.type) && landings(w, q.x, q.y)[0]?.d < 2.5).slice(0, 12)) expect(landing(view, solid, b.x, b.y)?.kind, b.type).toBe('street'); });
  it('knows a good view from a bad one', () => { const b = B.find(q => /^RL/.test(q.type)), p = landing(view, solid, b.x, b.y), good = outlook(solid, w, p, [p.yaw]).v; let worst = 1; for (let k = 0; k < 8; k++) worst = Math.min(worst, outlook(solid, w, p, [k * Math.PI / 4]).v); expect(good).toBeGreaterThan(.4); expect(worst).toBeLessThanOrEqual(good + .021); });
  it('reads a house again when its whole model comes after the one for the distance', () => { const H = view.buildings, it = [...H.items.values()].find(q => q.m.g[0] < 0 && /^R[LH]_|^C[LH]_|^I/.test(q.b.type) && (f => f.doors.length + f.awnings.length + f.crates.length)(finds(numbers(q.b.type, q.b.level, H.variantOf(q.b), q.era)))), me = Object.assign(Object.create(Dress.prototype), { v: view, w, o: { top: 1.25 }, shapes: new Map() }), all = f => f.doors.length + f.awnings.length + f.crates.length; drain(me.dressHouse(it)); expect(all(me.shapes.get(it.key).found)).toBe(0); H.geo(it.key, it.b, it.era, 0); drain(me.dressHouse(it)); expect(all(me.shapes.get(it.key).found)).toBeGreaterThan(0); });
  it('a wall looks on a street or it does not', () => { const i = [...w.net.keys()].find(k => w.net[k] & 1 && w.bld[k + 1] && k % w.size > 2), x = i % w.size, y = i / w.size | 0; expect(overlooks(w, w.bld[i + 1], x + 1.1, y + .5, -1, 0)).toBe(true); expect(overlooks({ inb: () => true, size: w.size, net: new Uint16Array(w.size ** 2), bld: w.bld }, w.bld[i + 1], x + 1.1, y + .5, -1, 0)).toBe(false); });
});

describe('walking near walls', () => {
  const thing = () => ({ dispose() {}, pump: () => true, set() {}, reach: 0, mat: null }); let view, w, me, wall;
  beforeAll(() => { view = town(); w = view.world; });
  /** From a street straight at the nearest wall. */
  const face = () => { for (const b of w.buildings.values()) { if (!/^[RC][HL]_/.test(b.type)) continue; const p = guide(view, { x: b.x - (w.ox || 0), y: b.y - (w.oy || 0) }); if (!p) continue; for (const s of [1, -1]) { const a = p.yaw + s * Math.PI / 2, d = p.solid.sight(p.x, p.z, p.y, a, .6); if (d > .16 && d < .5) { p.yaw = a; return [p, d]; } } p.dispose(); } return []; };
  beforeEach(() => { vi.spyOn(Walker.prototype, 'parts').mockImplementation(function () { this.group = { add() {}, removeFromParent() {} }; this.ground = thing(); this.dress = thing(); this.near = thing(); this.drops = thing(); this.cabinMat = thing(); this.L = LEVELS.high; }); vi.spyOn(Walker.prototype, 'setLevel').mockImplementation(function () { this.level = this.wanted; }); vi.spyOn(Walker.prototype, 'prime').mockImplementation(() => {}); [me, wall] = face(); });
  afterEach(() => { me?.dispose(); vi.restoreAllMocks(); });
  const run = (s, each) => { for (let k = 0; k < s * 60; k++) { each?.(k); me.t += 1 / 60; me.step(1 / 60); } };
  it('stops a step and a half before the wall, not with the nose on it', () => { expect(wall).toBeGreaterThan(.1); me.set({ z: 1 }); run(4); expect(me.solid.sight(me.x, me.z, me.y, me.yaw, .6)).toBeGreaterThan(.045); expect(me.solid.free(me.x, me.z)).toBe(true); });
  it('stays still when nobody pushes, even against a wall', () => { me.set({ z: 1 }); run(3); me.set({ z: 0 }); run(.6); const { x, z } = me; run(2); expect([me.x, me.z]).toEqual([x, z]); });
  it('slides along the wall when it comes slantwise', () => { me.yaw += 1.0; const { x, z } = me; me.set({ z: 1, run: true }); run(2); expect(Math.hypot(me.x - x, me.z - z)).toBeGreaterThan(.25); });
  it('has a wall before the eyes seldom in a long walk at random, and is never in one', () => { const rnd = random(4); let n = 0, close = 0; me.set({ z: 1, run: true }); run(60, k => { if (rnd() < .012) me.yaw += (rnd() - .5) * 3; if (me.walked < .02 && rnd() < .05) me.yaw += 1 + rnd() * 4; if (k % 5 === 0) { n++; if (me.solid.sight(me.x, me.z, me.y, me.yaw, .3) < .045) close++; if (!me.solid.free(me.x, me.z)) throw new Error('inside'); } }); expect(close / n).toBeLessThan(.12); });
});

describe('the card of a house', () => {
  const q = { problems: ['Manca l’acqua', 'Costa Ƒ 30 al mese'], facts: [{ label: 'Quota', value: '12' }, { label: 'Residenti', value: '40' }, { label: 'Mantenimento', value: 'Ƒ 220 l’anno' }, { label: 'Entrate', value: 'ƒ 12' }, { label: 'Potenza', value: '3 MW' }], notes: ['Rende 300 fiorini', 'Vista sul mare'] };
  it('tells who governs also what it costs', () => { const c = card(q); expect(c.facts.map(f => f.label)).toEqual(['Residenti', 'Mantenimento', 'Entrate', 'Potenza']); expect(c.problems).toHaveLength(2); expect(c.notes).toEqual(['Rende 300 fiorini']); });
  it('tells who visits nothing about money', () => { const c = card(q, true); expect(c.facts.map(f => f.label)).toEqual(['Residenti', 'Potenza']); expect(c.problems).toEqual(['Manca l’acqua']); expect(c.notes).toEqual(['Vista sul mare']); expect(JSON.stringify(c)).not.toMatch(/[ƒƑ]|fiorin/); });
});
