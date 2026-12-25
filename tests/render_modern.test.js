import { describe, it, expect, beforeAll } from 'vitest';
import { Scene } from 'three';
import { Builder, rng } from '../src/render/builder.js';
import { createUniforms } from '../src/render/materials.js';
import { MODERN_MODELS, MODERN_SIZES, MODERN_COAST } from '../src/render/modern/buildings.js';
import { MODERN_MOVE, MODERN_FOOT, ELECTRIC_KINDS, pickVehicle, parkedKind } from '../src/render/modern/vehicles.js';
import { PROPS, propFar } from '../src/render/modern/props.js';
import { PARTS } from '../src/render/modern/parts.js';
import { Details, PAGE, room } from '../src/render/modern/details.js';
import { MODERN_LEGENDS, bindFields, modernField } from '../src/render/modern/overlay.js';
import { createState, readState, stateKey } from '../src/render/modern/state.js';
import { stillParts } from '../src/render/modern/still.js';
import { Roofs } from '../src/render/modern/roofs.js';
import { dressStreet, offshore } from '../src/render/modern/place.js';
import { NET, WATER } from '../src/core/constants.js';
import { Game } from '../src/core/game.js';
import { Modern } from '../src/render/modern/index.js';
import { WIRING, wire } from '../scripts/render_modern_wiring.mjs';
import fs from 'node:fs';

const CONTRACT = { m_exchange: [1, 1], m_mast: [1, 1], m_datacenter: [4, 3], m_datasea: [3, 1], m_charge: [2, 1], m_ebus: [3, 2], m_mobility: [1, 1], m_battery: [2, 2], pp_offshore: [3, 1], pp_smr: [3, 3], m_heat: [2, 2], m_hydrogen: [3, 2], m_shore: [2, 1], m_logistics: [4, 3], m_locker: [1, 1], m_startup: [2, 2], m_vertical: [2, 2], m_control: [2, 2], m_capture: [3, 3], m_droneport: [2, 2] };
const shape = (make, lod) => { const b = new Builder(lod); make(b, rng(5), 0); return { b, g: b.geometry() }; };
/** Triangles without a normal (they stay black), turned inside out, or not finite. */
function faults(g) {
  const p = g.attributes.position.array, m = g.attributes.normal.array, x = g.index.array; let bad = 0; for (const v of p) if (!Number.isFinite(v)) return 1e9;
  for (let i = 0; i < x.length; i += 3) { const [a, b, c] = [x[i], x[i + 1], x[i + 2]], u = [0, 1, 2].map(k => p[b * 3 + k] - p[a * 3 + k]), v = [0, 1, 2].map(k => p[c * 3 + k] - p[a * 3 + k]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...N); if (L < 1e-9) continue; const q = [0, 1, 2].map(k => m[a * 4 + k]); if (Math.hypot(...q) < 60 || (N[0] * q[0] + N[1] * q[1] + N[2] * q[2]) / L < -20) bad++; }
  return bad;
}
const road = (g, x0, y0, x1, y1) => g.exec({ tool: 'road', x0, y0, x1, y1 });

describe('shapes of the contemporary town', () => {
  it('covers the twenty buildings of the contract with their footprints', () => { expect(MODERN_SIZES).toEqual(CONTRACT); expect(Object.keys(MODERN_MODELS).sort()).toEqual(Object.keys(CONTRACT).sort()); expect([...MODERN_COAST].sort()).toEqual(['m_datasea', 'm_shore', 'pp_offshore']); });
  it.each(Object.keys(CONTRACT))('%s stands on its lot, lit on every face, lighter from afar', id => {
    const L = [0, 1, 2].map(l => shape(MODERN_MODELS[id], l)), B = L[0].g.boundingBox, [w, h] = CONTRACT[id]; for (const l of L) expect(faults(l.g)).toBe(0);
    expect(Math.max(B.max.x - w / 2, -B.min.x - w / 2, B.max.z - h / 2, -B.min.z - h / 2)).toBeLessThan(.35); expect(L[0].b.tris).toBeLessThan(6500); expect(L[1].b.tris).toBeLessThan(L[0].b.tris); expect(L[2].b.tris).toBeLessThan(L[1].b.tris * .55);
  });
  it.each(Object.keys(MODERN_MOVE))('vehicle %s is sound and light', k => { for (const l of [0, 1]) { const s = shape(MODERN_MOVE[k], l); expect(faults(s.g)).toBe(0); expect(s.b.tris).toBeLessThan(700); } });
  it.each(Object.keys(PROPS))('small thing %s is sound', k => { for (const l of [0, 1]) expect(faults(shape(PROPS[k].make, l).g)).toBe(0); expect(propFar(k)).toBeGreaterThan(20); expect(propFar(k)).toBeLessThan(1000); });
  it('gives portraits their moving parts', () => { for (const id in PARTS) { const bare = shape(MODERN_MODELS[id], 0).b.tris, b = new Builder(0); MODERN_MODELS[id](b, rng(5), 0); stillParts(b, id); expect(b.tris).toBeGreaterThan(bare); } });
  it('has a shadow for everything that drives', () => { for (const k in MODERN_MOVE) if (!/drone|airtaxi|eferry/.test(k)) expect(MODERN_FOOT[k]).toHaveLength(3); });
});

describe('the fleet', () => {
  let count;
  beforeAll(() => { count = (year, evShare) => { const r = rng(9), out = { kind: '', tint: 0, L: 0 }, n = {}; for (let i = 0; i < 4000; i++) { const k = pickVehicle({ year, evShare, ebusShare: evShare, autoShare: 0, chargeCover: 1, parcels: 1 }, { bus: false, works: false, farm: false }, r, out).kind; n[k] = (n[k] || 0) + 1; } return n; }; });
  const electric = n => Object.entries(n).reduce((a, [k, v]) => a + (ELECTRIC_KINDS.has(k) ? v : 0), 0) / 4000;
  it('has nothing electric in 1950 and follows the share later', () => { expect(electric(count(1950, 0))).toBe(0); const a = electric(count(2030, .2)), b = electric(count(2030, .8)); expect(a).toBeGreaterThan(.05); expect(b).toBeGreaterThan(a + .25); });
  it('leaves the old cars behind', () => { expect(count(1950, 0).ehatch).toBeUndefined(); expect(count(2040, .5).torpedo).toBeUndefined(); expect(count(2040, .5).buggy).toBeUndefined(); });
  it('parks cars of the same years', () => { const o = { kind: '', tint: 0, ev: false }, r = rng(2); for (let i = 0; i < 300; i++) { parkedKind({ year: 1955, evShare: 0 }, r(), r(), r(), o); expect(ELECTRIC_KINDS.has(o.kind)).toBe(false); } });
});

describe('details mesh', () => {
  let d, fill;
  beforeAll(() => { d = new Details(createUniforms(), new Scene(), 32); fill = (c, n, kind = 'bench') => { d.begin(); for (let i = 0; i < n; i++) d.put(kind, i, 0, c); d.end(c); }; });
  it('keeps pages inside the rows of the textures however large it grows', () => { for (const n of [1, 1025, 5000, 9217, 40000]) { const m = room(n), w = Math.ceil(Math.sqrt(m * 4) / 4) * 4, k = Math.ceil(Math.sqrt(m)); expect(m).toBeGreaterThanOrEqual(n); expect(w % (PAGE * 4)).toBe(0); expect(k % PAGE).toBe(0); } });
  it('uploads the whole picture after growing, so that older squares do not vanish', () => { fill(0, 20); d.mesh._matricesTexture.onUpdate(); d.mesh._colorsTexture.onUpdate(); fill(1, 20); expect(d.mesh._matricesTexture.updateRanges.length).toBe(2); fill(2, 1100); expect(d.mesh._matricesTexture.updateRanges.length).toBe(0); expect(d.mesh._matricesTexture.image.data[12 + 16]).toBe(1); });
  it('gives pages back when a square empties', () => { const u = d.used; fill(2, 0); fill(3, 1000); expect(d.used).toBe(u); expect(d.total).toBe(20 + 20 + 1000); });
  it('orders each square from what is seen farthest', () => { d.begin(); d.put('bench', 1, 0, 1); d.put('seatower', 1, 0, 1); d.put('basket', 1, 0, 1); d.end(4); const f = [...d.chunks[4].kind.slice(0, 3)].map(k => d.kindList[k].far); expect(f).toEqual([...f].sort((a, b) => b - a)); });
  it('finds its places in the shaders of three', () => { const s = { uniforms: {}, vertexShader: 'void main() {\n#include <color_vertex>\n#include <batching_vertex>\nvec3 transformed = position;\n#include <begin_vertex>\n#include <beginnormal_vertex>\n#include <project_vertex>\n}', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <color_fragment>\n#include <emissivemap_fragment>\n}' }; d.mat.onBeforeCompile(s, {}); expect(s.vertexShader).toContain('batchingMatrix=dPose('); expect(s.vertexShader).toContain('mat4 dPose('); expect(s.uniforms.uMove).toBeDefined(); });
});

describe('placement', () => {
  let g, S, dress;
  beforeAll(() => {
    g = Game.create({ seed: 4, size: 'small', year: 2035, sandbox: true, terrain: { hills: 0, water: 0, trees: 0, river: 0 } }); const w = g.world; w.height.fill(6); w.water.fill(0); road(g, 5, 10, 25, 10); for (let x = 6; x < 24; x++) g.addBuilding('CH_1', x, 9, { free: true, level: 3 }); w.density.fill(200); S = { ...readState(g, createState()), year: 2035, evShare: .6, chargeCover: .6, fields: null };
    dress = (year, q = 1) => { const out = []; for (let x = 6; x < 24; x++) dressStreet({ w, S: { ...S, year, evShare: year < 2000 ? 0 : .6 }, q, bus: true, ground: () => 2.5, put: (...a) => out.push(a.join(' ')) }, x, 10); return out; };
  });
  it('is the same every time', () => { const a = dress(2035); expect(a.length).toBeGreaterThan(20); expect(dress(2035)).toEqual(a); });
  it('changes with the years and thins out with the quality', () => { const old = dress(1950).join('\n'), now = dress(2035).join('\n'); expect(old).not.toMatch(/^(post|kicks|rack|v:e\w+) /m); expect(now).toMatch(/^v:e/m); expect(dress(2035, .28).length).toBeLessThan(dress(2035).length * .8); });
  it('anchors turbines only in open sea', () => { const w = { size: 32, water: new Uint8Array(1024), net: new Uint16Array(1024), bld: new Uint32Array(1024), inb: (x, y) => x >= 0 && y >= 0 && x < 32 && y < 32 }, b = { x: 10, y: 4, w: 3, h: 1 }; expect(offshore(w, b, 0)).toHaveLength(0); w.water.fill(WATER.SEA); const a = offshore(w, b, 0); expect(a).toHaveLength(6); for (const [, z] of a) expect(z).toBeGreaterThan(8); });
  it('finds roofs and walls on the grown houses', () => { const r = new Roofs(); let flat = 0, slope = 0, front = 0; for (const t of ['RL_1', 'RL_2', 'RH_2', 'CL_1', 'CH_2']) for (let v = 0; v < 4; v++) for (const e of [1, 3]) { const s = r.get(`${t}${v}${e}`, t, 3, v, e); flat += s.flat.length; slope += s.slope.length; front += s.front.length; } expect(flat).toBeGreaterThan(20); expect(slope).toBeGreaterThan(8); expect(front).toBeGreaterThan(20); });
  it('knows a road is a road', () => { expect(g.world.net[10 * g.world.size + 12] & NET.ROAD).toBeTruthy(); });
});

describe('the whole, on a small town', () => {
  let m, v, g, kinds;
  beforeAll(() => {
    g = Game.create({ seed: 4, size: 'small', year: 2035, sandbox: true, terrain: { hills: 0, water: 0, trees: 0, river: 0 } }); const w = g.world; w.height.fill(6); w.water.fill(0); road(g, 5, 10, 25, 10); road(g, 5, 40, 25, 40); for (let x = 6; x < 24; x++) g.addBuilding('CH_1', x, 9, { free: true, level: 3 });
    v = { game: g, world: w, U: createUniforms(), scene: new Scene(), net: { surfaceY: () => 2.5 }, buildings: { items: new Map(), variantOf: b => b.variant || 0 }, movers: { get: () => 0, put() {}, set() {}, lift: [] }, tier: 'high' }; m = new Modern(v); for (const _ of m.steps()) void _;
    kinds = y => { const o = new Set(), r = rng(3); for (let i = 0; i < 900; i++) o.add(m.vehicle(y * w.size + 15, r).kind); return o; };
  });
  it('dresses the streets and follows the quality', () => { const full = m.details.total; expect(full).toBeGreaterThan(20); m.setTier('low'); for (let i = 0; i < 100; i++) m.pump(50); expect(m.details.total).toBeLessThan(full * .8); });
  it('keeps tractors out of the streets of the town', () => { expect(kinds(10).has('tractor')).toBe(false); expect(kinds(40).has('tractor')).toBe(true); });
  it('leaves nothing in the scene', () => { m.dispose(); expect(v.scene.children).toHaveLength(0); });
});

describe('state, maps and wiring', () => {
  let world, game;
  beforeAll(() => { world = {}; game = { sim: { modern: { fields: { fibre: new Uint8Array([7]) } } } }; bindFields(world, game); });
  it('survives a town without the contemporary state', () => { const S = readState({ state: { year: 1960 }, sim: {} }, createState()); expect(S.evShare).toBe(0); expect(Number.isFinite(stateKey(S))).toBe(true); });
  it('reads the five maps', () => { expect(Object.keys(MODERN_LEGENDS).sort()).toEqual(['charge', 'fibre', 'heat', 'mobile', 'rent']); for (const l of Object.values(MODERN_LEGENDS)) for (const v of [0, .5, 1]) for (const c of l.ramp(v)) expect(c >= 0 && c <= 255).toBe(true); expect(modernField(world, 'fibre')[0]).toBe(7); expect(modernField({}, 'fibre')).toBeNull(); });
  it('finds every place to connect, and connecting twice changes nothing', () => { for (const file of new Set(WIRING.map(e => e.file))) { const a = wire(file, fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8')); expect(a.missing).toEqual([]); const b = wire(file, a.code); expect(b.done).toEqual([]); expect(b.code).toBe(a.code); } });
});
