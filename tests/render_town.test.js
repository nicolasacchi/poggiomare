// Regression tests from the rendering review: quality ladder, levels of detail, light map, lamps, wires, water.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { PerspectiveCamera, Scene } from 'three';
import { Game } from '../src/core/game.js';
import { GROW, BUILDINGS } from '../src/core/catalog.js';
import { NET } from '../src/core/constants.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { flatGame } from './world-fixtures.js';
import { Governor, ladder, firstRung } from '../src/render/quality.js';
import { buildModel } from '../src/render/models.js';
import { createUniforms } from '../src/render/materials.js';
import { Buildings } from '../src/render/buildings.js';
import { Baked, RES } from '../src/render/baked.js';
import { Movers } from '../src/render/movers.js';
import { Terrain } from '../src/render/terrain.js';
import { inTown, lampSpots } from '../src/render/lamps.js';

const feed = (g, ms, secs) => { for (let t = 0; t < secs * 1000; t += ms) g.sample(ms); };
describe('automatic quality', () => {
  let g; beforeEach(() => { g = new Governor(0); });
  it('gives up one rung at a time under load', () => { let seen = [g.rung]; for (let t = 0; t < 9000; t += 40) if (g.sample(40)) seen.push(g.rung); expect(seen.slice(0, 3)).toEqual([0, 1, 2]); });
  it('climbs back to the best quality once the load is gone', () => { let cost = 45; for (let t = 0; t < 12000; t += cost) { g.sample(cost); cost = 45 - g.rung * 6; } expect(g.rung).toBeGreaterThan(0); feed(g, 12, 180); expect(g.rung).toBe(0); });
  it('does not stay on the lowest quality when lowering it changes nothing', () => { feed(g, 40, 20); expect(g.rung).toBeLessThan(g.steps.length - 1); });
  it('ignores pauses such as a hidden tab', () => { for (let i = 0; i < 50; i++) g.sample(900); expect(g.rung).toBe(0); });
});

describe('levels of detail', () => {
  let grown, special;
  beforeAll(() => {
    const tris = m => m.index.count / 3, tri = f => [0, 1, 2].map(f);
    grown = Object.keys(GROW).flatMap(k => GROW[k].sizes.flatMap(s => [0, 1, 2, 3].flatMap(era => [2, 5].flatMap(L => [0, 3].map(v => { const m = tri(l => buildModel(`${k}_${s}`, L, v, era, l)); return { id: `${k}_${s} L${L} v${v} e${era}`, dice: m.map(q => q.userData.dice), tris: m.map(tris), ok: m.every(q => q.attributes.position.array.every(Number.isFinite)) }; })))));
    special = Object.keys(BUILDINGS).map(t => { const m = tri(l => buildModel(t, 1, 0, 2, l)); return { id: t, dice: m.map(q => q.userData.dice), tris: m.map(tris), ok: m.every(q => q.attributes.position.array.every(Number.isFinite)) }; });
  }, 60000);
  it('shows the same building at every distance', () => { expect([...grown, ...special].filter(m => new Set(m.dice).size > 1).map(m => m.id)).toEqual([]); });
  it('gets lighter with distance and never breaks', () => { for (const m of [...grown, ...special]) { expect(m.ok, m.id).toBe(true); expect(m.tris[1], m.id).toBeLessThanOrEqual(m.tris[0]); expect(m.tris[2], m.id).toBeLessThanOrEqual(m.tris[1]); } });
  it('halves the triangles of a far city at least', () => { const sum = l => grown.reduce((t, m) => t + m.tris[l], 0); expect(sum(2)).toBeLessThan(sum(0) / 2); });
});

describe('dense homes', () => {
  let heights; beforeAll(() => { heights = [0, 1, 2, 3].map(e => [0, 1, 2, 3, 4, 5, 6, 7].map(v => { const g = buildModel('RH_2', 3, v, e, 0); return `${g.index.count}|${g.attributes.position.array.reduce((a, b) => a + Math.abs(b), 0).toFixed(2)}`; })); });
  it('offers eight different blocks in every era', () => { for (const h of heights) expect(new Set(h).size).toBe(8); });
});

describe('an untouched map', () => {
  let b, cam;
  beforeEach(() => { const g = Game.create({ size: 'small', seed: 3 }); g.world.buildings.clear(); g.world.bld.fill(0); b = new Buildings(g.world, createUniforms(), new Scene(), 2000); cam = new PerspectiveCamera(); cam.updateMatrixWorld(); });
  it('draws no buildings and does not fail', () => { expect(() => b.draw(cam, b.mesh.geometry, false)).not.toThrow(); expect(b.mesh._multiDrawCount).toBe(0); });
});

describe('a town in view', () => {
  let b, cam, scene, g;
  beforeEach(() => { g = Game.create({ size: 'small', seed: 3, sandbox: true }); buildDemoCity(g); scene = new Scene(); b = new Buildings(g.world, createUniforms(), scene, 2000); const c = g.world.size / 2; cam = new PerspectiveCamera(40, 1.5, .5, 500); cam.position.set(c + 30, 45, c + 30); cam.lookAt(c, 0, c); cam.updateMatrixWorld(true); });
  const draw = shadow => { b.mesh._updateDrawParameters(cam, b.mesh.geometry, shadow); return b.mesh._multiDrawCount; };
  it('is part of the scene and lists its buildings to draw, all with triangles', () => { expect(scene.children).toContain(b.mesh); expect(b.mesh.castShadow).toBe(true); const n = draw(); expect(n).toBeGreaterThan(50); expect([...b.mesh._multiDrawCounts.slice(0, n)].every(c => c > 0)).toBe(true); });
  it('builds the models it asked for, then rests', () => { draw(); expect(b.missing.size).toBeGreaterThan(0); for (let i = 0; i < 400 && b.missing.size; i++) { b.build(50); draw(); } expect(b.missing.size).toBe(0); });
  it('redraws the shadow map only for new silhouettes', () => { const it = [...b.items.values()][0]; b.missing.clear(); b.missing.set('x', [it, 0]); expect(b.build(50)).toBe(false); b.missing.set('y', [it, 2]); expect(b.build(50)).toBe(true); });
});

describe('street light', () => {
  let g, w, baked, at;
  beforeEach(() => {
    g = flatGame(); w = g.world; g.exec({ tool: 'road', x0: 4, y0: 10, x1: 30, y1: 10 }); g.exec({ tool: 'b_s_library', x0: 12, y0: 11 }); g.exec({ tool: 'wire', x0: 40, y0: 10, x1: 40, y1: 30 });
    for (const b of w.buildings.values()) b.powered = true; const U = createUniforms(); baked = new Baked(w, U, { items: new Map() });
    at = (x, y, c) => { const s = w.size * RES, i = Math.floor(y * RES) * s + Math.floor(x * RES); return baked.tex.image.data[i * 4 + c]; };
  });
  const road = () => { let m = 0; for (let x = 4; x < 30; x += .25) m = Math.max(m, at(x, 10.5, 1)); return m; }, sync = () => { baked.dark = baked.blackout(); baked.refresh(); baked.flush(Infinity); };
  it('lights the road and leaves the country dark', () => { expect(road()).toBeGreaterThan(60); expect(at(45.5, 45.5, 1)).toBe(0); });
  it('goes out along the whole road in a blackout and comes back', () => { for (const b of w.buildings.values()) b.powered = false; sync(); expect(road()).toBe(0); for (const b of w.buildings.values()) b.powered = true; sync(); expect(road()).toBeGreaterThan(60); });
  it('shades the ground at the foot of a building', () => { const b = [...w.buildings.values()][0]; expect(at(b.x + b.w + .1, b.y + .5, 0)).toBeGreaterThan(at(b.x + b.w + 6, b.y + .5, 0)); });
  it('puts a lamp only on part of the road tiles', () => { let k = 0; for (let x = 4; x <= 30; x++) k += lampSpots(w, x, 10).length; expect(k).toBeGreaterThan(8); expect(k).toBeLessThan(18); });
  it('hangs wires on street poles only near the town', () => { expect(inTown(w, 12, 13)).toBe(true); expect(inTown(w, 40, 25)).toBe(false); });
});

describe('moving parts', () => {
  let m, a, b; beforeEach(() => { m = new Movers(createUniforms(), new Scene()); a = m.get('car'); m.put(a); m.put(a); b = [m.get('car'), m.get('car')]; });
  it('never hands the same vehicle out twice after a double return', () => { expect(b[0]).not.toBe(b[1]); });
});

describe('water', () => {
  let w, t, attr;
  beforeEach(() => { const g = Game.create({ size: 'small', seed: 9, terrain: { hills: .8, water: .6, trees: 0, coast: true, river: 2 } }); w = g.world; t = new Terrain(w, createUniforms(), new Scene()); attr = t.water.geometry.attributes; });
  it('flows without a jump from one tile to the next', () => { const F = new Map(), P = attr.position, bad = []; for (let i = 0; i < P.count; i++) { if (attr.aK.getX(i) < .5 || attr.aK.getX(i) > 1.5) continue; const x = P.getX(i), z = P.getZ(i); if (!w.water[Math.min(w.size - 1, z | 0) * w.size + Math.min(w.size - 1, x | 0)] || x % 1 && z % 1) continue; const k = `${x.toFixed(2)},${z.toFixed(2)}`, f = [attr.aF.getX(i), attr.aF.getY(i)]; const o = F.get(k); if (o && Math.hypot(o[0], o[1]) && Math.hypot(...f) && Math.hypot(o[0] - f[0], o[1] - f[1]) > .001) bad.push(k); F.set(k, f); } expect(F.size).toBeGreaterThan(20); expect(bad).toEqual([]); });
  it('blends the colour of the sea without steps between neighbouring points', () => { const S = t.seaDepth(), n = w.size + 1; let worst = 0; for (let y = 0; y < n; y++) for (let x = 1; x < n; x++) worst = Math.max(worst, Math.abs(S[y * n + x] - S[y * n + x - 1])); expect(worst).toBeLessThan(.6); });
});
