// Land that grows, seen by the renderer: nothing depends on the frame, pieces come one at a time, the card alone keeps the shapes, and a mirror is enough.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Scene, BufferGeometry, BufferAttribute } from 'three';
import { World } from '../src/core/world.js';
import { NET, WATER } from '../src/core/constants.js';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { createUniforms } from '../src/render/materials.js';
import { Terrain } from '../src/render/terrain.js';
import { Networks } from '../src/render/networks.js';
import { Flora } from '../src/render/flora.js';
import { Grounds } from '../src/render/grounds.js';
import { TileMaps } from '../src/render/tilemaps.js';
import { Traffic } from '../src/render/traffic.js';
import { Rig, WIDEST } from '../src/render/camera.js';
import { tallLook } from '../src/render/buildings.js';
import { lampSpots } from '../src/render/lamps.js';
import { fieldPainter, overlayColor } from '../src/render/overlay.js';
import { fieldsOf } from '../src/render/modern/state.js';
import { modernField, bindFields } from '../src/render/modern/overlay.js';
import { Grid, Queue, NOW, HAND, LAND } from '../src/render/chunks.js';
import { Upload, forget } from '../src/render/upload.js';

/** How far two pictures of one town are from each other, piece by piece: pieces that only one has, corners in another number, and the largest difference of any value. */
const apart = (A, a, B, b, side, keys = null) => {
  const nm = (w, c) => { const nc = Math.ceil(w.size / side); return [c % nc - w.ox / side, (c / nc | 0) - w.oy / side].join(); }, full = (L, w) => { const o = new Map(); L.forEach((m, c) => { if (m?.geometry.index?.count) o.set(nm(w, c), m.geometry); }); return o; }, P = full(A, a), Q = full(B, b), out = { pieces: P.size, only: [...P.keys()].filter(k => !Q.has(k)).length + [...Q.keys()].filter(k => !P.has(k)).length, counts: 0, worst: 0 };
  for (const [k, g] of P) { const h = Q.get(k); if (!h) continue; for (const n of keys || Object.keys(g.attributes)) { const x = g.attributes[n], y = h.attributes[n]; if (x.array.length !== y.array.length) { out.counts++; continue; } const s = x.itemSize; for (let i = 0; i < x.array.length; i++) { const j = n === 'position' ? i % s : 1, d = Math.abs(x.array[i] - (j === 0 ? a.ox : j === 2 ? a.oy : 0) - y.array[i] + (j === 0 ? b.ox : j === 2 ? b.oy : 0)); if (d > out.worst) out.worst = d; } } }
  return out;
};
const NEAR = 1e-3, copy = L => { const o = []; L.forEach((m, c) => { o[c] = { geometry: { index: { count: m.geometry.index?.count || 0 }, attributes: Object.fromEntries(Object.entries(m.geometry.attributes).map(([k, v]) => [k, { itemSize: v.itemSize, array: v.array.slice() }])) } }; }); return o; };
const alike = r => { expect(r.pieces).toBeGreaterThan(0); expect([r.only, r.counts]).toEqual([0, 0]); expect(r.worst).toBeLessThan(NEAR); };
const picture = w => { const U = createUniforms(), S = new Scene(), t = new Terrain(w, U, S, true), n = new Networks(w, U, S, t, true), f = new Flora(w, U, S), g = new Grounds(w, U, S, t); U.uOrg.value.set(w.ox, w.oy); while (t.flush(9)); while (n.flush(9)); for (const _ of f.q.steps()); while (g.busy) g.flush(50); return { U, t, n, f, g }; };
const town = () => { const g = Game.create({ seed: 11, size: 'small', year: 2025, sandbox: true, terrain: { hills: .5, water: .4, trees: .5, river: 1 } }); buildDemoCity(g); return g; };

describe('the same town in two frames', () => {
  let a, b, A, B;
  beforeAll(() => { a = town(); b = Game.widen(a, 384); A = picture(a.world); B = picture(b.world); });
  it('really lies somewhere else', () => { expect(b.world.size).toBe(384); expect(b.world.ox).toBeGreaterThan(0); expect(b.world.ox % 32).toBe(0); });
  it('has the same ground and the same water', () => { alike(apart(A.t.chunks, a.world, B.t.chunks, b.world, 32)); alike(apart(A.t.waters, a.world, B.t.waters, b.world, 32)); });
  it('has the same streets, lamps and gardens', () => { for (const k of ['roads', 'props', 'fine']) alike(apart(A.n[k], a.world, B.n[k], b.world, B.n.grid.side)); for (const k of [0, 1, 2]) { const sum = (P, w) => P.g.sets[k].reduce((o, m) => { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { o[0]++; o[1] += p.getX(i) - w.ox; o[2] += p.getY(i); o[3] += p.getZ(i) - w.oy; } return o; }, [0, 0, 0, 0]), a1 = sum(A, a.world), b1 = sum(B, b.world); expect(b1[0]).toBe(a1[0]); for (const q of [1, 2, 3]) expect(Math.abs(a1[q] - b1[q]) / (a1[0] + 1)).toBeLessThan(NEAR); } /* their squares of 24 tiles fall otherwise */ });
  it('has the same trees', () => { const all = (P, w) => { const o = new Map(); P.f.chunks.forEach((c, k) => { if (!c) return; const r = P.f.grid.rect(k); c.d.forEach((d, s) => o.set([r.x0 - w.ox, r.y0 - w.oy, s].join(), Array.from(d.m, (v, i) => v - (i % 16 === 12 ? w.ox : i % 16 === 14 ? w.oy : 0)))); }); return o; }, p = all(A, a.world), q = all(B, b.world); expect([...q.keys()].sort()).toEqual([...p.keys()].sort()); let worst = 0, n = 0; for (const [k, L] of p) { expect(q.get(k).length).toBe(L.length); L.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - q.get(k)[i])); n++; }); } expect(n).toBeGreaterThan(1600); expect(worst).toBeLessThan(NEAR); });
  it('keeps nothing outside the land', () => { const w = b.world, out = c => { const r = B.t.land.grid.rect(c); return r.x0 >= r.x1 || r.y0 >= r.y1; }; for (const L of [B.t.chunks, B.t.waters, B.n.roads]) L.forEach((m, c) => { expect(out(c)).toBe(false); }); expect(B.t.chunks.filter(Boolean).length).toBe((w.w / 32) * (w.h / 32)); });
  it('gives towers and lamps their looks by name', () => {
    const { ox, oy } = b.world; for (const q of a.world.buildings.values()) expect(tallLook({ ...q, x: q.x + ox, y: q.y + oy }, ox, oy)).toBe(tallLook(q)); expect(typeof tallLook({ x: 3, y: 5, w: 3, h: 3 }, 32, 32)).not.toBe('undefined');
    const n = a.world.size, L = []; for (let i = 0; i < n * n; i++) if (a.world.net[i]) L.push([i % n, i / n | 0]); for (const [x, y] of L) expect(lampSpots(b.world, x + ox, y + oy).length).toBe(lampSpots(a.world, x, y).length);
  });
  it('counts the same rails, trams and sea', () => { const scan = w => { const t = new Traffic(w, B.n, { get: () => 0, put() {}, set() {} }, { items: new Map() }); t.scan(); return [t.rails.length, t.trams.length, t.sea]; }; expect(scan(b.world)).toEqual(scan(a.world)); });
});

describe('new land', () => {
  let g, w, P, box, before, shown;
  beforeAll(() => {
    g = Game.open(town()); if (g.world.x0 < 32) g = Game.widen(g, 384); w = g.world; P = picture(w); before = P.t.chunks.filter(Boolean).length; g.on('land', r => { box = r; }); g.horizon.grow(1);
    P.t.mark(box.x0, box.y0, box.x1, box.y1, LAND); P.n.update(box.x0 - 1, box.y0 - 1, box.x1 + 1, box.y1 + 1, true, LAND); while (P.t.land.busy) P.t.land.step({ x: 0, z: 0 }); while (P.t.sea.busy) P.t.sea.step(null); while (P.n.q.busy) P.n.q.step(null);
    shown = P.t.chunks.filter(Boolean).length; for (const q of [P.t.land, P.t.sea, P.n.q]) q.release(LAND);
  });
  it('stays out of sight until all of it is ready', () => { expect(shown).toBe(before); expect(P.t.chunks.filter(Boolean).length).toBe(shown + (box.y1 - box.y0 + 1) / 32); });
  it('is the ground that one would see drawing the whole land at once', () => { const Q = picture(w); alike(apart(P.t.chunks, w, Q.t.chunks, w, 32)); alike(apart(P.t.waters, w, Q.t.waters, w, 32)); alike(apart(P.n.roads, w, Q.n.roads, w, 32)); alike(apart(P.n.props, w, Q.n.props, w, 32)); }, 30000);
});

describe('pieces one at a time', () => {
  let w, grid, q, seen;
  beforeEach(() => { w = World.framed(256, 64, 96, 64, 32); grid = new Grid(w, 32); seen = []; q = new Queue(grid, function* (c) { yield; yield; return c; }, c => seen.push(c)); for (const c of grid.known()) q.add(c); });
  it('exist only where the land is', () => { expect(grid.known().length).toBe(6); for (const c of grid.known()) { const r = grid.rect(c); expect(r.x0 >= w.x0 && r.y0 >= w.y0 && r.x1 <= w.x1 && r.y1 <= w.y1).toBe(true); } });
  it('come nearest to the eye first', () => { while (q.step({ x: 120, z: 120 })); const d = seen.map(c => { const r = grid.rect(c); return Math.hypot((r.x0 + r.x1) / 2 - 120, (r.y0 + r.y1) / 2 - 120); }); expect(d).toEqual([...d].sort((a, b) => a - b)); });
  it('put what a hand has done before all the rest, and show it together', () => { const [a, , , , , z] = grid.known(); q.add(z, HAND); q.add(a, HAND); expect(q.wants(HAND)).toBe(true); let k = 0; while (!q.ready(HAND)) { q.step({ x: 100, z: 60 }); k++; } expect(k).toBe(6); expect(seen).toEqual([]); expect(q.release(HAND)).toBe(2); expect([...seen].sort((x, y) => x - y)).toEqual([a, z]); });
  it('a piece without a reason to wait shows at once', () => { q.add(grid.known()[0], NOW); q.step(null); q.step(null); q.step(null); expect(seen.length).toBe(1); });
});

describe('shapes on the card', () => {
  let g, many, up, r, drawn; const shape = () => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9000), 3)); g.setIndex(new BufferAttribute(new Uint16Array(3000), 1)); return g; };
  beforeEach(() => {
    g = shape(); many = Array.from({ length: 40 }, shape); drawn = [];
    r = { autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, render: s => { for (const m of s.children) { drawn.push(m.geometry.drawRange.count); for (const a of [...Object.values(m.geometry.attributes), m.geometry.index]) a.onUploadCallback(); } } }; up = new Upload(r);
  });
  it('leave the memory of the page once they are sent', () => { up.add(g); expect(g.index.array.length).toBe(3000); up.run(); expect(g.attributes.position.array).toBeNull(); expect(g.index.array).toBeNull(); expect(g.index.count).toBe(3000); expect(drawn).toEqual([3]); expect(g.drawRange.count).toBe(Infinity); });
  it('are not sent twice, nor when they are gone already', () => { up.add(g); up.add(g); g.dispose(); up.run(); expect(drawn).toEqual([]); });
  it('go a few at a time', () => { for (const q of many) up.add(q); up.run(5); expect(drawn.length).toBe(5); expect(up.list.length).toBe(35); });
  it('keep their count without their arrays', () => { forget(g); g.index.onUploadCallback(); expect(g.index.array).toBeNull(); });
});

describe('a card that has forgotten everything', () => {
  let g, P, was;
  beforeAll(() => { g = town(); P = picture(g.world); was = [P.t.chunks, P.t.waters, P.n.roads, P.g.sets[0]].map(copy); for (const L of [P.t.chunks, P.t.waters, P.n.roads, P.g.sets[0]]) L.forEach(m => { for (const k in m.geometry.attributes) m.geometry.attributes[k].array = null; }); P.t.renew(); P.n.renew(); P.g.renew(); while (P.t.flush(9)); while (P.n.flush(9)); while (P.g.busy) P.g.flush(50); });
  it('gets the same picture again from the world', () => { [P.t.chunks, P.t.waters, P.n.roads, P.g.sets[0]].forEach((L, k) => alike(apart(was[k], g.world, L, g.world, [32, 32, 32, P.g.grid.side][k]))); });
});

describe('ways carried far over the sea', () => {
  let w, n, moved, held;
  beforeAll(() => { w = World.framed(256, 160, 64, 32, 96); w.seaLevel = 4; w.height.fill(2); w.water.fill(WATER.SEA); for (let y = 96; y < 160; y++) for (let x = 32; x <= 48; x++) { w.height[y * 257 + x] = 6; if (x < 48) w.water[y * 256 + x] = 0; } for (let x = 32; x < 192; x++) w.net[120 * 256 + x] = NET.ROAD | (x >= 48 ? NET.BRIDGE : 0); const U = createUniforms(), S = new Scene(); n = new Networks(w, U, S, new Terrain(w, U, S, true), true); const deck = n.deck.slice(); for (let x = 192; x < 224; x++) w.net[120 * 256 + x] = NET.ROAD | NET.BRIDGE; w.x1 = 224; for (const _ of n.q.steps()); n.update(191, 95, 225, 161, true, LAND); held = [...n.q.dirty].map(c => n.q.held.get(c)); moved = 0; for (let x = 48; x < 190; x++) moved = Math.max(moved, Math.abs(deck[(120 * 256 + x) * 2] - n.deck[(120 * 256 + x) * 2])); });
  it('stay above the water and do not jump from tile to tile', () => { const y = x => n.deck[(120 * 256 + x) * 2], e = x => n.deck[(120 * 256 + x) * 2 + 1]; for (let x = 52; x < 220; x++) { expect(y(x)).toBeGreaterThan(w.seaLevel * .25); expect(Math.abs(e(x) - y(x + 1))).toBeLessThan(1e-5); expect(Math.abs(e(x) - y(x))).toBeLessThan(.25); } });
  it('settle by less than a storey when the land grows, together with the new land', () => { expect(moved).toBeLessThan(.6); expect(held.length).toBeGreaterThan(4); expect(held.every(q => q === LAND)).toBe(true); });
});

describe('what the camera and the maps know of the land', () => {
  let rig, w, maps, g;
  beforeAll(() => { w = World.framed(256, 64, 64, 96, 96); w.value.fill(255); for (let y = 96; y < 160; y++) for (let x = 96; x < 160; x++) w.value[y * 256 + x] = (x + y) & 255; maps = new TileMaps(w, createUniforms()); maps.setOverlay('value'); rig = Object.assign(Object.create(Rig.prototype), {}); g = { world: w, state: { year: 2030 }, fields: { rent: new Uint8Array(256 * 256).fill(7) } }; bindFields(w, g); });
  it('the farthest look stops growing at some point', () => { rig.setBounds({ x0: 0, y0: 0, x1: 128, y1: 96 }); const small = rig.size; rig.setBounds({ x0: 0, y0: 0, x1: 448, y1: 448 }); expect(small).toBe(128); expect(rig.size).toBe(WIDEST); });
  it('a data map has the colours of its scale, and nothing beyond the land', () => { const d = maps.over.image.data, c = [0, 0, 0, 0]; for (const [x, y] of [[96, 96], [130, 111], [159, 159]]) { const i = y * 256 + x; overlayColor(w, 'value', i, c); expect([...d.subarray(i * 4, i * 4 + 4)]).toEqual(c.map(v => Math.trunc(v))); } expect(d[(95 * 256 + 120) * 4 + 3]).toBe(0); expect(d[(120 * 256 + 160) * 4 + 3]).toBe(0); });
  it('only maps of one field have a table', () => { expect(fieldPainter(w, 'zones')).toBeNull(); expect(fieldPainter(w, 'value').table.length).toBe(768); });
  it('the maps of the modern layer come from the city itself, or from its simulation', () => { expect(fieldsOf(g).rent[0]).toBe(7); expect(modernField(w, 'rent')[5]).toBe(7); expect(fieldsOf({ sim: { modern: { fields: { rent: 1 } } } })).toEqual({ rent: 1 }); expect(fieldsOf({})).toBeNull(); });
});

describe('the sources of the picture', () => {
  let files; beforeAll(() => { const dir = join(import.meta.dirname, '../src/render'), walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])); files = walk(dir).filter(f => !f.endsWith('harness.js') && f.endsWith('.js')).map(f => [f.slice(dir.length + 1), readFileSync(f, 'utf8')]); });
  it('never ask a city for what only the running simulation has', () => { const bad = files.flatMap(([f, s]) => [...s.matchAll(/\bgame\??\.(\w+)/g)].filter(m => !['world', 'state', 'on', 'undoStack', 'fields', 'sim'].includes(m[1])).map(m => f + ': ' + m[0])); expect(bad).toEqual([]); expect(files.filter(([, s]) => /\bsim\??\.(?!modern)/.test(s.replace(/\/\/.*|\/\*[^]*?\*\//g, ''))).map(q => q[0])).toEqual([]); });
  it('never walk the whole frame', () => { const bad = files.filter(([f, s]) => /< (n|w\.size|N) \* (n|w\.size|N)\b|for \(let [xy] = 0; [xy] < (n|w\.size)\b/.test(f === 'terrain.js' ? s.replace(/  mouths\([^]*?\n  }\n/, '') /* n is a small window there */ : s)).map(q => q[0]); expect(bad.filter(f => f !== 'materials.js' /* n is the side of a texture */)).toEqual([]); });
});
