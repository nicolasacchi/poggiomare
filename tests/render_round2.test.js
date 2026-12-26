import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { Scene } from 'three';
import { World } from '../src/core/world.js';
import { NET, WATER, HEIGHT_SCALE as HS } from '../src/core/constants.js';
import { createUniforms, SHADOWS } from '../src/render/materials.js';
import { Terrain } from '../src/render/terrain.js';
import { Networks } from '../src/render/networks.js';
import { Grounds, terraces, KINDS } from '../src/render/grounds.js';
import { Loader, WAIT, drain } from '../src/render/loading.js';
import { ladder, firstRung } from '../src/render/quality.js';
import { Rig } from '../src/render/camera.js';
import { Events } from '../src/render/events.js';
import { buildModel } from '../src/render/models.js';

const flat = (n = 32, h = 6) => { const w = new World(n); w.height.fill(h); w.seaLevel = 4; return w; };
const house = (w, id, type, x, y, s = 1) => { const b = { id, type, x, y, w: s, h: s, powered: true }; w.buildings.set(id, b); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) w.bld[(y + j) * w.size + x + i] = id; return b; };

describe('sharpness', () => {
  it('samples shadows without a random rotation, which crawled on low pixel ratios', () => { const dir = SHADOWS.slice(SHADOWS.indexOf('float getShadow('), SHADOWS.indexOf('getPointShadow(')); expect(dir).toContain('uFine'); expect(dir).not.toContain('interleavedGradientNoise'); });
  it('never lets a dense screen fall to a soft picture', () => { for (const d of [2, 3]) { const L = ladder(d); expect(Math.min(...L.map(r => r[1]))).toBeGreaterThanOrEqual(1.25); expect(L[0]).toEqual(['high', 2]); } });
  it('never asks for more than the screen has, nor twice for the same rung', () => { for (const d of [1, 1.25, 1.5, 2, 3]) { const L = ladder(d); L.forEach(r => expect(r[1]).toBeLessThanOrEqual(d)); expect(new Set(L.map(String)).size).toBe(L.length); } });
  it('starts lower on a slower card, and leaves the last rung to the governor', () => { const L = ladder(3); expect(firstRung(L, 1, 5)).toBe(1); expect(firstRung(L, 1, 20)).toBeGreaterThan(1); expect(firstRung(L, 1, 400)).toBe(L.length - 2); });
});

describe('loading in pieces', () => {
  let log, steps;
  beforeEach(() => { log = []; steps = [{ label: 'a', weight: 1, run: function* () { for (let i = 1; i <= 4; i++) { log.push('a' + i); yield i / 4; } } }, { label: 'b', weight: 3, run: function* () { yield WAIT; log.push('b'); } }]; });
  it('does one piece at a time and its progress never goes back', () => { const seen = [], l = new Loader(steps, p => seen.push(p)); let n = 0; while (!l.pump(0)) n++; expect(n).toBeGreaterThan(4); expect(seen).toEqual([...seen].sort((a, b) => a - b)); expect(seen.at(-1)).toBe(1); expect(log).toEqual(['a1', 'a2', 'a3', 'a4', 'b']); });
  it('can be finished at once when a picture is needed now', () => { const l = new Loader(steps); expect(l.pump(Infinity, true)).toBe(true); expect(log).toHaveLength(5); });
  it('drains work that is added on the way', () => { const s = new Set([1]), got = []; for (const p of drain(s, k => { got.push(k); if (k < 3) s.add(k + 1); })) expect(p).toBeLessThanOrEqual(1); expect(got).toEqual([1, 2, 3]); });
});

describe('ground built lazily', () => {
  let w, eager, lazy;
  beforeAll(() => { w = flat(); for (let y = 0; y < 32; y++) w.water[y * 32 + 10] = WATER.FRESH; eager = new Terrain(w, createUniforms(), new Scene()); lazy = new Terrain(w, createUniforms(), new Scene(), true); });
  it('has nothing to show at first and ends up the same as when built at once', () => {
    expect(lazy.chunks[0].geometry.getAttribute('position').count).toBeLessThan(10); while (lazy.flush(1));
    expect(lazy.chunks.map(c => c.geometry.getAttribute('position').array)).toEqual(eager.chunks.map(c => c.geometry.getAttribute('position').array)); expect(lazy.water.geometry.getAttribute('position').array).toEqual(eager.water.geometry.getAttribute('position').array);
  });
  it('leaves the water alone when the change is far from it', () => { eager.waterDirty = false; eager.mark(25, 25, 26, 26); expect(eager.waterDirty).toBe(false); eager.mark(12, 5, 12, 5); expect(eager.waterDirty).toBe(true); });
});

describe('a river that drops one level across the grain of the tiles', () => {
  let t, F, m;
  beforeAll(() => { const w = flat(); m = 33; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) w.height[y * m + x] = x + y > 32 ? 6 : 7; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (Math.abs(x - y) < 4) w.water[y * 32 + x] = WATER.FRESH; t = new Terrain(w, createUniforms(), new Scene(), true); F = t.flowField(); });
  it('has foam of even strength along the drop, not one tooth per tile', () => { const L = []; for (let d = -2; d <= 2; d++) { const x = 16 + d, y = 16 - d, o = (y * m + x) * 2; L.push(Math.hypot(F[o], F[o + 1])); } expect(Math.min(...L)).toBeGreaterThan(.05); expect(Math.max(...L) / Math.min(...L)).toBeLessThan(1.6); });
  it('is still far from the drop', () => { const o = (4 * m + 4) * 2; expect(Math.hypot(F[o], F[o + 1])).toBe(0); });
});

describe('camera limits', () => {
  // share of the lower and upper middle of the screen that looks at land
  const land = r => { let k = 0, n = 0; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { const p = r.plane(r.w * i / 8, r.h * j / 8, r.goal); n++; if (p && p[0] >= 0 && p[1] >= 0 && p[0] <= r.size && p[1] <= r.size) k++; } return k / n; };
  let rigs;
  beforeEach(() => { rigs = [[390, 844], [844, 390], [1440, 900]].map(([w, h]) => { const r = new Rig(96, () => 0); r.resize(w, h); return r; }); });
  it('keeps land on most of the screen however far one drags', () => { for (const r of rigs) for (const d of [12, 30, 60, 90]) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]]) { r.focus(48, 48, { animate: false, dist: d }); for (let i = 0; i < 80; i++) { r.pan(x * 600, y * 600); Object.assign(r.cur, r.goal); } expect(land(r), `${r.w}x${r.h} d${d} ${x},${y}`).toBeGreaterThan(r.w < r.h && !y ? .28 /* a corner of the map in the middle of a tall screen cannot fill it, and must be reached */ : .5); } });
  it('still lets every border tile be brought into view', () => { for (const r of rigs) { r.focus(0, 0, { animate: false, dist: 12 }); expect([r.goal.x, r.goal.z]).toEqual([0, 0]); } });
});

describe('walls of a lot above the street', () => {
  let w, b;
  beforeEach(() => { w = flat(); for (let y = 0; y <= 32; y++) for (let x = 0; x <= 10; x++) w.height[y * 33 + x] = 5; b = house(w, 1, 'CL_2', 10, 10, 2); for (let y = 0; y < 32; y++) w.net[y * 32 + 9] = NET.ROAD; });
  it('stand only where the ground falls away', () => { const T = terraces(w, b); expect(T.some(t => t.side === 3 && t.road)).toBe(true); expect(T.some(t => t.side === 1)).toBe(false); T.forEach(t => expect(t.drop).toBeCloseTo(HS, 5)); });
  it('are not needed on flat ground', () => { w.height.fill(6); expect(terraces(w, b)).toEqual([]); });
  it('do not stand between lots of the same height', () => { house(w, 2, 'CL_1', 10, 12); expect(terraces(w, b).some(t => t.side === 2 && t.x0 === 10)).toBe(false); });
});

describe('gardens, feast and summer', () => {
  let w, g, U, scene; const cam = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 16, 5, 30, 1] } };
  beforeEach(() => { w = flat(); w.height.fill(6); house(w, 1, 's_library', 8, 8, 2); house(w, 2, 'RH_1', 15, 14); house(w, 3, 'RH_1', 17, 14); for (let y = 10; y < 20; y++) w.net[y * 32 + 16] = NET.ROAD; U = createUniforms(); scene = new Scene(); g = new Grounds(w, U, scene, new Terrain(w, U, scene, true)); while (g.busy) g.flush(); });
  it('plants the lawn beside a public building and nothing on zoned or built land', () => { expect(g.garden(10, 9)).toBe(true); expect(g.garden(25, 25)).toBe(false); w.zone[9 * 32 + 10] = 1; expect(g.garden(10, 9)).toBe(false); });
  it('hangs the lamps only during the feast', () => { const on = () => g.sets[KINDS.indexOf('feast')].some(m => m.visible); g.frame(cam, 3, false, false); expect(on()).toBe(false); g.frame(cam, 3, true, false); expect(on()).toBe(true); g.frame(cam, 3, true, true); expect(on()).toBe(false); });
  it('opens the parasols from June to September', () => { g.frame(cam, 6, false, false); expect(g.show.summer).toBe(true); g.frame(cam, 11, false, false); expect(g.show.summer).toBe(false); });
  it('does not redraw a patch when nothing in it has changed', () => { const q = g.sets[0][0].geometry; g.mark(8, 8, 9, 9); while (g.busy) g.flush(); expect(g.sets[0][0].geometry).toBe(q); w.zone[9 * 32 + 10] = 1; g.mark(10, 9, 10, 9); while (g.busy) g.flush(); expect(g.sets[0][0].geometry).not.toBe(q); });
});

describe('a ship adrift', () => {
  let ev, put, ship;
  beforeEach(() => { put = []; const w = flat(); let id = 0; ev = Object.create(Events.prototype); Object.assign(ev, { actors: new Map(), world: w, acc: {}, p: { spawn() {} }, m: { get: () => ++id, put: k => put.push(k), set() {}, lift: {} }, v: { rig: { kick() {} }, calm: false, sky: {} } }); ship = { id: 1, type: 'adrift', x: 4, y: 4, tx: 16, ty: 4, days: 0, until: 10, tow: 0 }; ev.start(ship); });
  it('lies on the rocks where it landed, smoking, and is then cleared away with its tugs', () => {
    Object.assign(ship, { x: 15, days: 10 }); ev.end(ship); const a = ev.actors.get(1); expect([a.x, a.y]).toEqual([16.5, 4.5]); expect(a.wreck).toBeGreaterThan(5);
    ev.smoulder(a, 60, false); expect(ev.actors.size).toBe(0); expect(put.sort()).toEqual([1, 2, 3]);
  });
  it('leaves no wreck when the tugs brought it in', () => { Object.assign(ship, { x: 9, days: 6, tow: 9 }); ev.end(ship); expect(ev.actors.get(1).wreck).toBeFalsy(); });
});

describe('heavy industry', () => {
  let looks;
  beforeAll(() => { looks = new Map(); for (const s of [1, 2, 3]) for (const e of [0, 1, 2, 3]) for (let v = 0; v < 8; v++) { const g = buildModel(`IH_${s}`, 3, v, e, 1), k = s + '|' + e; if (!looks.has(k)) looks.set(k, new Set()); looks.get(k).add(g.getAttribute('position').count); g.boundingBox && expect(Math.max(g.boundingBox.max.x, -g.boundingBox.min.x, g.boundingBox.max.z, -g.boundingBox.min.z)).toBeLessThanOrEqual(s / 2 + .06); } });
  it('has several outlines in every size and era, all inside the lot', () => { for (const [k, v] of looks) expect(v.size, k).toBeGreaterThanOrEqual(2); });
});

describe('what a tap on the map means', () => {
  let v, seen;
  beforeEach(async () => { const { View } = await import('../src/render/view.js'); const w = flat(16, 5); w.height.fill(5); v = Object.create(View.prototype); seen = 0; Object.assign(v, { world: w, underground: false, overlay: 'none', cursor: { data: null }, net: { axis: new Uint8Array(256), surfaceY: () => 0 }, buildings: { heightAt: () => { seen++; return 0; } }, ray: () => [{ x: 8, y: 20, z: 14 }, { x: 0, y: -.8, z: -.3 }] }); });
  it('stops at houses by default only when nothing is being built', () => { v.pick(1, 1); expect(seen).toBeGreaterThan(0); seen = 0; v.cursor.data = { tool: 'road' }; v.pick(1, 1); expect(seen).toBe(0); });
  it('does what it is told, with a tool in hand or a data map open', () => { v.cursor.data = { tool: 'road' }; v.overlay = 'traffic'; v.pick(1, 1, { solid: true }); expect(seen).toBeGreaterThan(0); seen = 0; v.cursor.data = null; v.overlay = 'none'; v.pick(1, 1, { solid: false }); expect(seen).toBe(0); });
  it('aims at the flattened house that a data map shows', () => { v.buildings.heightAt = (x, y) => y === 8 ? 6.5 : 0; const full = v.pick(1, 1, { solid: true }); v.overlay = 'traffic'; const low = v.pick(1, 1, { solid: true }); expect(full.y).toBe(8); expect(low.y).toBe(7); });
  it('never stops at houses underground, where they are not drawn', () => { v.underground = true; v.pick(1, 1, { solid: true }); expect(seen).toBe(0); });
});
