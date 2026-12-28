// Water, harbours, plants and streets: regression tests from the third rendering review.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { Scene } from 'three';
import { World } from '../src/core/world.js';
import { NET, WATER, HEIGHT_SCALE as HS } from '../src/core/constants.js';
import { createUniforms, cityMaterial } from '../src/render/materials.js';
import { Terrain } from '../src/render/terrain.js';
import { Networks } from '../src/render/networks.js';
import { Grounds } from '../src/render/grounds.js';
import { Buildings, tallLook } from '../src/render/buildings.js';
import { lowered, quayY, isDock, BASIN_OPEN } from '../src/render/basins.js';
import { groundAt } from '../src/render/builder.js';
import { buildModel, modelKey } from '../src/render/models.js';
import { patternData, patternSteps, patternTexture, LAYERS, RES } from '../src/render/patterns.js';
import { streetLife } from '../src/render/traffic.js';
import { Baked } from '../src/render/baked.js';
import { addRect, MOST } from '../src/render/rects.js';
import { Governor, ladder, smoothEdges, cardName } from '../src/render/quality.js';

const SEA = 4, flat = (n = 32, h = 6) => { const w = new World(n); w.height.fill(h); w.seaLevel = SEA; return w; };
const put = (w, id, type, x, y, W, H = W) => { const b = { id, type, x, y, w: W, h: H, level: 1, variant: 0, powered: true }; w.buildings.set(id, b); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) w.bld[(y + j) * w.size + x + i] = id; return b; };
const terrain = w => new Terrain(w, createUniforms(), new Scene(), true);
/** Land one level above a sea that begins at column 16. */
const coast = () => { const w = flat(32, SEA + 1); for (let y = 0; y <= 32; y++) for (let x = 16; x <= 32; x++) w.height[y * 33 + x] = x > 16 ? SEA - 2 : SEA; for (let y = 0; y < 32; y++) for (let x = 16; x < 32; x++) w.water[y * 32 + x] = WATER.SEA; return w; };
const builds = w => Object.assign(Object.create(Buildings.prototype), { world: w });

// first in the file: the drawings are made once for all, and what follows makes them
describe('drawings of walls and roofs', () => {
  let whole, layers;
  beforeAll(() => { const lazy = patternTexture(4, true); let n = 0; for (const _ of patternSteps()) n++; whole = { lazy: lazy.image.data, n }; const D = patternData(), S = RES * RES * 4; layers = Array.from({ length: LAYERS }, (_, l) => D.subarray(l * S, (l + 1) * S)); });
  it('come in small steps, into the array the texture already holds', () => { expect(whole.n).toBeGreaterThan(15); expect(whole.lazy).toBe(patternData()); });
  it('are all different and none is blank but the first', () => { expect(new Set(layers.map(l => Buffer.from(l).toString('base64').slice(0, 60000))).size).toBe(LAYERS); layers.slice(1).forEach((l, i) => expect(l.some(v => v !== l[0]), `layer ${i + 1}`).toBe(true)); });
});

describe('banks of a river', () => {
  let w, t;
  beforeEach(() => { w = flat(); for (let y = 0; y < 32; y++) w.water[y * 32 + 10] = WATER.FRESH; for (let k = 0; k < 24; k++) for (let e = -1; e < 2; e++) w.water[(k + 4) * 32 + Math.min(31, 14 + (k >> 1) + e)] = WATER.FRESH; t = terrain(w); });
  it('keep a stream one tile wide wet along its middle', () => { for (let y = 2; y < 30; y++) expect(t.carve(10.5, y + .5)).toBeGreaterThan(.105); }); // the surface lies .09 under the banks
  it('run smoothly beside a slanting river', () => { let worst = 0; for (let k = 0; k < 90; k++) { const x = y => 14.5 + (y - 4) / 2 + 1.7, y = 8 + k * .15; worst = Math.max(worst, Math.abs(t.carve(x(y), y) - t.carve(x(y + .15), y + .15))); } expect(worst).toBeLessThan(.06); });
  it('are not shaped by a cable overhead', () => { const free = t.carve(11.2, 15.5); w.net[15 * 32 + 11] |= NET.WIRE; t.mark(11, 15, 11, 15); expect(t.carve(11.2, 15.5)).toBeCloseTo(free, 6); });
});

describe('a stream on a slope', () => {
  let w, t, P, K;
  beforeAll(() => { w = flat(); for (let y = 0; y <= 32; y++) for (let x = 0; x <= 32; x++) w.height[y * 33 + x] = Math.max(5, 14 - (x >> 1)); for (let y = 0; y < 32; y++) w.water[y * 32 + 8] = WATER.FRESH; t = terrain(w); t.buildWater(); P = t.water.geometry.attributes.position; K = t.water.geometry.attributes.aK; });
  it('never hangs in the air beside its bed', () => { let over = 0; for (let i = 0; i < P.count; i++) if (K.getX(i) < 1.5) over = Math.max(over, P.getY(i) - groundAt(w, P.getX(i), P.getZ(i))); expect(over).toBeLessThan(.001); });
});

describe('a river mouth', () => {
  let t, jump;
  beforeAll(() => { const w = coast(); for (let y = 12; y < 18; y++) for (let x = 0; x < 16; x++) w.water[y * 32 + x] = WATER.FRESH; t = terrain(w); const M = t.mouths(); jump = 0; for (let x = 1; x < 32; x++) jump = Math.max(jump, Math.abs(M[14 * 32 + x] - M[14 * 32 + x - 1])); });
  it('goes from fresh to salt little by little', () => { expect(jump).toBeGreaterThan(0); expect(jump).toBeLessThan(.25); });
  it('costs nothing where no river reaches the sea', () => { expect(terrain(coast()).mouths()).toBeNull(); });
});

describe('harbours, tide pools and bathing beaches', () => {
  let w, b, B, t;
  beforeEach(() => { w = coast(); b = put(w, 1, 'p_marina', 14, 8, 2, 4); B = builds(w); t = terrain(w); });
  it('stand at the water and not on a plinth', () => { expect(lowered(w, b)).toBe(2); expect(B.seat(b)).toBeCloseTo(quayY(w), 6); expect(B.seat(b) - (SEA * HS - .09)).toBeLessThan(.15); });
  it('are filled by the sea of the map, over a dug bed', () => { t.buildWater(); const P = t.water.geometry.attributes.position; let wet = 0; for (let i = 0; i < P.count; i++) if (P.getX(i) === 14 && P.getZ(i) === 9) wet++; expect(wet).toBeGreaterThan(0); t.buildChunk(0); const G = t.chunks[0].geometry.attributes.position; let low = 9; for (let i = 0; i < G.count; i++) if (G.getX(i) === 14 && G.getZ(i) === 10) low = Math.min(low, G.getY(i)); expect(low).toBeLessThan(SEA * HS - .3); });
  it('open the mole only where the sea is ahead', () => { expect(B.variantOf(b) & BASIN_OPEN).toBe(BASIN_OPEN); const q = put(w, 2, 'p_marina', 3, 8, 2, 4); expect(B.variantOf(q) & BASIN_OPEN).toBe(0); });
  it('leave a lot on a cliff where it is', () => { w.height.fill(SEA + 9); expect(lowered(w, b)).toBe(0); expect(B.seat(b)).toBeCloseTo((SEA + 9) * HS, 6); expect(B.variantOf(b)).toBe(0); });
  it('keep ordinary buildings on the ground', () => { const h = put(w, 3, 's_library', 4, 20, 2, 1); expect(lowered(w, h)).toBe(0); expect(B.seat(h)).toBeCloseTo((SEA + 1) * HS, 6); });
  it('have one model for every arrangement', () => { expect(isDock('gw_laguna_4a')).toBe(true); for (const id of ['p_marina', 'pp_tidal', 't_ferry', 'hw_vasche', 'gw_laguna_2']) { expect(new Set([0, 1, 3].map(v => modelKey(id, 1, v))).size).toBe(3); for (const v of [0, 1, 3]) for (const lod of [0, 2]) expect(buildModel(id, 1, v, 2, lod).attributes.position.array.every(Number.isFinite), `${id} ${v} ${lod}`).toBe(true); } });
});

describe('what grows and stands between the buildings', () => {
  let w, g, geo;
  beforeAll(() => { w = flat(); for (let y = 0; y <= 32; y++) for (let x = 0; x <= 10; x++) w.height[y * 33 + x] = 5; put(w, 1, 's_library', 10, 10, 2); put(w, 2, 's_library', 20, 20, 2); for (let y = 0; y < 32; y++) w.net[y * 32 + 9] = NET.ROAD; const U = createUniforms(); g = new Grounds(w, U, new Scene(), new Terrain(w, U, new Scene(), true)); while (g.busy) g.flush(); geo = g.sets[0][0].geometry; });
  it('knows its height above the ground, for lamplight, shade and wind', () => { const P = geo.attributes.position, G = geo.attributes.aG; expect(G.count).toBe(P.count); let hi = 0; for (let i = 0; i < P.count; i++) { expect(G.getX(i)).toBeCloseTo(P.getY(i) - w.elevation(P.getX(i), P.getZ(i)), 4); hi = Math.max(hi, G.getX(i)); } expect(hi).toBeLessThan(1.6); });
  it('is drawn by a shader that uses that height and never pulls crowns towards the corner of the map', () => { const s = { uniforms: {}, vertexShader: '#include <common>\n#include <color_vertex>\n#include <begin_vertex>', fragmentShader: '' }; cityMaterial(createUniforms(), 'LAND').onBeforeCompile(s); expect(s.vertexShader).toMatch(/#ifdef CITY_LAND\s+vLY=aG/); expect(s.vertexShader).toMatch(/!defined\(CITY_LAND\)\s+if\(id==5\) transformed\.xz/); });
  it('uses that shader in the gardens and in the streets', () => { expect(g.mat.defines.CITY_LAND).toBe(1); const U = createUniforms(), n = new Networks(w, U, new Scene(), new Terrain(w, U, new Scene(), true), true); expect(n.propMat.defines.CITY_LAND).toBe(1); n.buildChunk(0); expect(n.fine[0].geometry.attributes.aG.count).toBe(n.fine[0].geometry.attributes.position.count); });
});

describe('terraced quarter', () => {
  let w, B, b;
  beforeEach(() => { w = flat(); b = put(w, 1, 'gw_gradoni_2', 12, 12, 5, 4); B = builds(w); for (let x = 10; x < 20; x++) w.net[16 * 32 + x] = NET.ROAD; });
  it('looks down the slope even when the road is above', () => { for (let y = 0; y <= 32; y++) for (let x = 0; x <= 32; x++) w.height[y * 33 + x] = 6 + (y >> 2); expect(Math.abs(B.facing(b))).toBeCloseTo(Math.PI, 5); for (let y = 0; y <= 32; y++) for (let x = 0; x <= 32; x++) w.height[y * 33 + x] = 14 - (y >> 2); expect(B.facing(b)).toBe(0); });
  it('looks at the road on level ground', () => { expect(B.facing(b)).toBe(0); });
});

describe('dense shops and offices', () => {
  let forms;
  beforeAll(() => { const sig = (e, v) => { const g = buildModel('CH_2', 4, v, e, 1), P = g.attributes.position; let top = 0; for (let i = 0; i < P.count; i++) top = Math.max(top, P.getY(i)); let area = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) > top * .8) area += Math.abs(P.getX(i)) + Math.abs(P.getZ(i)); return `${P.count}|${area.toFixed(1)}`; }; forms = [1, 2].map(e => new Set([0, 1, 2, 3, 4, 5, 6, 7].map(v => sig(e, v)))); });
  it('have eight outlines in the 1950s and in the 2000s', () => { expect(forms.map(f => f.size)).toEqual([8, 8]); });
  it('and the homes of 2050 have eight as well, inside their lot at every size', () => { const sig = v => { const P = buildModel('RH_1', 4, v, 3, 1).attributes.position, bins = new Array(12).fill(0); for (let i = 0; i < P.count; i++) { const k = Math.min(11, P.getY(i) * 2 | 0); bins[k] = Math.max(bins[k], Math.abs(P.getX(i)) + Math.abs(P.getZ(i))); } return bins.map(x => x.toFixed(1)).join(); }; expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(sig)).size).toBe(8); for (const s of [1, 2, 3]) for (let v = 0; v < 8; v++) for (const L of [1, 5]) { const B = buildModel(`RH_${s}`, L, v, 3, 0).boundingBox; expect(Math.max(B.max.x, -B.min.x, B.max.z, -B.min.z), `${s} ${v} ${L}`).toBeLessThanOrEqual(s / 2 + .1); } });
  it('stay inside their lot', () => { for (const e of [1, 2]) for (const s of [1, 2, 3]) for (let v = 0; v < 8; v++) { const B = buildModel(`CH_${s}`, 5, v, e, 0).boundingBox; expect(Math.max(B.max.x, -B.min.x, B.max.z, -B.min.z), `${s} ${e} ${v}`).toBeLessThanOrEqual(s / 2 + .1); } });
});

describe('streets', () => {
  it('of a town without residents are empty but for a passing carter', () => { expect(streetLife(0, 0)).toEqual({ cars: 2, people: 0 }); });
  it('fill up with the town', () => { const L = [0, 40, 400, 4000, 40000].map(r => streetLife(r, r / 40).cars); expect(L).toEqual([...L].sort((a, b) => a - b)); expect(L[2]).toBeLessThan(60); expect(L[4]).toBeGreaterThan(560); });
});

describe('ground program', () => {
  let t; beforeEach(() => { t = terrain(flat()); while (t.flush(9)); });
  it('is the short one until something needs the long one', () => { t.setCalm(true); expect(t.chunks[0].material).toBe(t.calmMat); t.setCalm(false); expect(t.chunks[0].material).toBe(t.mat); });
});

describe('the last rung of quality', () => {
  let g; beforeEach(() => { g = new Governor(0, ladder(1)); });
  const feed = (g, ms, secs) => { for (let t = 0; t < secs * 1000; t += ms) g.sample(ms); };
  it('is used only when the picture really stutters', () => { expect(ladder(1).at(-1)).toEqual(['low', .7, true]); feed(g, 32, 9); expect(g.level[1]).toBeGreaterThanOrEqual(.85); });
  it('is missing where the edges are not smoothed', () => { expect(ladder(1, false).at(-1)).toEqual(['low', .85]); expect(ladder(2, false)).toEqual(ladder(2)); });
  it('is reached by a slow card', () => { let ms = 90; for (let t = 0; t < 14000; t += ms) { g.sample(ms); ms = 90 - g.rung * 11; } expect(g.level[1]).toBe(.7); });
});

describe('smooth edges', () => {
  it('are left out only where they cost too much for a plain screen', () => {
    for (const n of ['ANGLE (Intel, Mesa Intel(R) UHD Graphics 630 (CFL GT2), OpenGL ES 3.2)', 'ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11)', 'Google SwiftShader']) { expect(smoothEdges(n, 1), n).toBe(false); expect(smoothEdges(n, 2), n).toBe(true); }
    for (const n of ['', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)', 'Apple GPU', 'Mali-G78']) expect(smoothEdges(n, 1), n).toBe(true);
  });
  it('stay when the browser says nothing about the card', () => { expect(cardName(null)).toBe(''); expect(cardName({ createElement: () => ({ getContext: () => null }) })).toBe(''); });
});

describe('changed parts of the map', () => {
  const at = (x, y, w = 2) => ({ x0: x, y0: y, x1: x + w - 1, y1: y + w - 1 }), covers = (L, r) => { for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (!L.some(q => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1)) return false; return true; };
  let spots; beforeEach(() => { spots = Array.from({ length: 90 }, (_, i) => at(i * 37 % 120, i * 53 % 120, 1 + i % 4)); });
  it('stay apart when they are far and join when they touch', () => { expect(addRect(addRect(null, at(2, 2)), at(90, 90))).toHaveLength(2); expect(addRect(addRect(null, at(2, 2)), at(4, 2))).toEqual([{ x0: 2, y0: 2, x1: 5, y1: 3 }]); });
  it('lose nothing and never become a long list', () => { const L = spots.reduce(addRect, null); expect(L.length).toBeLessThanOrEqual(MOST); expect(spots.every(r => covers(L, r))).toBe(true); });
  it('leave the event that brought them as it was', () => { const r = at(3, 3), L = addRect(null, r); addRect(L, at(5, 3)); expect(r).toEqual(at(3, 3)); });
});

describe('light of the town', () => {
  let w, B, b;
  beforeEach(() => { w = flat(); b = put(w, 1, 's_library', 20, 29, 2); B = new Baked(w, createUniforms(), { items: new Map() }); });
  it('is looked over a few rows at a time and still finds a house that lost its current', () => { b.powered = false; B.look(); B.sweep(); expect(B.dirty.size).toBe(0); for (let k = 0; k < 7; k++) B.sweep(); expect(B.dirty.size).toBeGreaterThan(0); expect(B.rest).toBe(0); });
  it('begins nothing when nothing was asked', () => { b.powered = false; B.sweep(); expect(B.dirty.size).toBe(0); });
});

describe('tall buildings side by side', () => {
  const twins = s => { let k = 0; for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) for (const [a, c] of [[1, 0], [0, 1], [1, 1], [1, -1]]) if (y + c >= 0 && tallLook({ x: x * s, y: y * s, w: s, h: s }) === tallLook({ x: (x + a) * s, y: (y + c) * s, w: s, h: s })) k++; return k; };
  it('never share a form when they touch', () => { expect([1, 2, 3].map(twins)).toEqual([0, 0, 0]); });
  it('use all eight forms', () => { expect(new Set(Array.from({ length: 8 }, (_, x) => tallLook({ x, y: 5, w: 1, h: 1 }))).size).toBe(8); });
});
