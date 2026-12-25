// All buildings live in one BatchedMesh: one draw call for the colour pass, one for shadows.
// Per instance colour texel = (seed, construction cut height, state bits, 1).
import { BatchedMesh, Matrix4, Vector4 } from 'three';
import { HEIGHT_SCALE as HS, HAZ, NET, DIRS } from '../core/constants.js';
import { cityMaterial } from './materials.js';
import { buildModel, modelKey, eraOf, growMatch } from './models.js';

const DONE = 1000, FACE_WATER = new Set(['p_marina', 'p_beach', 't_ferry', 'z_pier', 'z_crane', 'pp_tidal', 'w_desal']), FIXED = new Set(['z_runway', 'pp_hydro']);
const _m = new Matrix4(), _q = new Vector4();
export class Buildings {
  constructor(world, U, scene, startYear, year = startYear) {
    this.world = world; this.U = U; this.startYear = startYear; this.year = year; this.items = new Map(); this.models = new Map(); this.growing = new Set(); this.hi = true; this.swap = null; this.onDust = null; this.smoke = [];
    this.mat = cityMaterial(U, 'BLD'); this.mesh = new BatchedMesh(256, 60000, 100000, this.mat); this.mesh.sortObjects = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'buildings'; scene.add(this.mesh);
    for (const b of world.buildings.values()) this.add(b, false);
  }
  geo(key, b, era, hi) {
    let m = this.models.get(key); if (!m) this.models.set(key, m = { hi: -1, lo: -1, h: 1, smoke: null, refs: 0 }); const k = hi ? 'hi' : 'lo'; if (m[k] >= 0) return m;
    const g = buildModel(b.type, b.level, b.variant || 0, era, hi), M = this.mesh, nv = g.attributes.position.count, ni = g.index.count;
    if (M._geometryInitialized !== false && (nv > M.unusedVertexCount || ni > M.unusedIndexCount)) { if (this.used() > 9e5) this.prune(); if (nv > M.unusedVertexCount || ni > M.unusedIndexCount) { const v = M.geometry.attributes.position.count, i = M.geometry.index.count; M.setGeometrySize(Math.ceil(Math.max(v * 1.7, v + nv)), Math.ceil(Math.max(i * 1.7, i + ni))); } }
    m[k] = M.addGeometry(g); m.h = g.boundingBox.max.y; if (hi || !m.smoke) m.smoke = g.userData.smoke; g.dispose(); return m;
  }
  used() { return this.mesh._nextVertexStart; }
  prune() { for (const [k, m] of this.models) if (m.refs <= 0) { for (const s of ['hi', 'lo']) if (m[s] >= 0) this.mesh.deleteGeometry(m[s]); this.models.delete(k); } this.mesh.optimize(); }
  eraFor(b) { return eraOf(this.startYear + (b.builtDay ?? b.built ?? 0) / 360); }
  facing(b) {
    if (FIXED.has(b.type)) return 0; const w = this.world, n = w.size, sc = [0, 0, 0, 0], wat = FACE_WATER.has(b.type);
    for (let d = 0; d < 4; d++) for (let k = 0; k < (d % 2 ? b.h : b.w); k++) { const x = d === 1 ? b.x + b.w : d === 3 ? b.x - 1 : b.x + k, y = d === 0 ? b.y - 1 : d === 2 ? b.y + b.h : b.y + k; if (!w.inb(x, y)) continue; const i = y * n + x; if (wat ? w.water[i] : w.net[i] & (NET.ROAD | NET.TRAM | NET.BIKE)) sc[d]++; if (b.type === 't_rail' && w.net[i] & NET.RAIL) sc[d] += 4; }
    const order = [2, 1, 3, 0]; let best = 2, bs = 0; for (const d of order) if (sc[d] > bs) { bs = sc[d]; best = d; } return [Math.PI, Math.PI / 2, 0, -Math.PI / 2][best];
  }
  stateOf(b) { const w = this.world, n = w.size; let fire = false; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (w.hazard[y * n + x] === HAZ.FIRE) fire = true; return (b.powered === false ? 0 : 1) | (b.abandoned ? 2 : 0) | (fire ? 4 : 0) | (this.selected === b.id ? 16 : 0); }
  add(b, animate = true) {
    if (this.items.has(b.id)) this.remove(b.id); const era = this.eraFor(b), key = modelKey(b.type, b.level, b.variant || 0, era), m = this.geo(key, b, era, this.hi), M = this.mesh;
    if (M.instanceCount >= M.maxInstanceCount) M.setInstanceCount(Math.ceil(M.maxInstanceCount * 1.7)); m.refs++;
    let top = 0; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) top = Math.max(top, this.world.maxH(x, y));
    const id = M.addInstance(this.hi ? m.hi : m.lo), rot = this.facing(b), cx = b.x + b.w / 2, cz = b.y + b.h / 2, y = top * HS; _m.makeRotationY(rot).setPosition(cx, y, cz); M.setMatrixAt(id, _m);
    const it = { id, b, key, era, m, cx, cz, y, rot, h: m.h, seed: (b.id * .618034) % 1, cut: animate ? .02 : DONE, state: this.stateOf(b), level: b.level }; this.items.set(b.id, it); this.write(it); if (animate) { this.growing.add(it); this.onDust?.(it, .5); } this.smokeDirty = true; return it;
  }
  write(it) { this.mesh.setColorAt(it.id, _q.set(it.seed, it.cut, it.state, 1)); }
  remove(id, dust) { const it = this.items.get(id); if (!it) return; this.mesh.deleteInstance(it.id); it.m.refs--; this.items.delete(id); this.growing.delete(it); this.smokeDirty = true; if (dust) this.onDust?.(it, 1); }
  change(b) {
    const it = this.items.get(b.id); if (!it) return this.add(b); const era = this.eraFor(b), key = modelKey(b.type, b.level, b.variant || 0, era);
    if (key !== it.key || it.b !== b) { const up = key !== it.key && !b.abandoned; const prev = it.h; this.remove(b.id); const n = this.add(b, up); if (up) { n.cut = Math.min(prev * .55, n.h * .5); this.write(n); } return n; }
    const s = this.stateOf(b); if (s !== it.state) { it.state = s; this.write(it); this.smokeDirty = true; } return it;
  }
  // re-read state (power, fire) for a region or everything
  refresh(x0 = 0, y0 = 0, x1 = 1e9, y1 = 1e9) { for (const it of this.items.values()) { const b = it.b; if (b.x > x1 || b.y > y1 || b.x + b.w <= x0 || b.y + b.h <= y0) continue; const s = this.stateOf(b); if (s !== it.state) { it.state = s; this.write(it); this.smokeDirty = true; } } }
  reseat(x0, y0, x1, y1) { for (const it of this.items.values()) { const b = it.b; if (b.x > x1 + 1 || b.y > y1 + 1 || b.x + b.w < x0 - 1 || b.y + b.h < y0 - 1) continue; let top = 0; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) top = Math.max(top, this.world.maxH(x, y)); const r = this.facing(b); if (top * HS !== it.y || r !== it.rot) { it.y = top * HS; it.rot = r; _m.makeRotationY(r).setPosition(it.cx, it.y, it.cz); this.mesh.setMatrixAt(it.id, _m); this.smokeDirty = true; } } }
  select(id) { if (this.selected === id) return; const a = this.selected; this.selected = id; for (const k of [a, id]) { const it = this.items.get(k); if (it) { it.state = this.stateOf(it.b); this.write(it); } } }
  setDetail(hi) { if (hi === this.hi) return; this.hi = hi; this.swap = this.items.values(); }
  update(dt, speed = 1) {
    if (this.growing.size) for (const it of this.growing) { const v = Math.max(.22, it.h * .42) * dt * (.6 + speed * .55); it.cut += v; if (it.cut >= it.h + .1) { it.cut = DONE; this.growing.delete(it); this.smokeDirty = true; } this.write(it); }
    if (this.swap) { const t = performance.now(); for (;;) { const r = this.swap.next(); if (r.done) { this.swap = null; break; } const it = r.value; if (!this.items.has(it.b.id)) continue; const m = this.geo(it.key, it.b, it.era, this.hi); this.mesh.setGeometryIdAt(it.id, this.hi ? m.hi : m.lo); if (performance.now() - t > 3) break; } }
    if (this.smokeDirty) { this.smokeDirty = false; this.smoke.length = 0; for (const it of this.items.values()) if (it.m.smoke && it.cut === DONE && it.state & 1 && !(it.state & 2)) { const c = Math.cos(it.rot), s = Math.sin(it.rot); for (const q of it.m.smoke) this.smoke.push([it.cx + q[0] * c + q[2] * s, it.y + q[1], it.cz - q[0] * s + q[2] * c, q[3], q[4], 0]); } }
    return this.growing.size > 0 || !!this.swap;
  }
  heightAt(x, y) { const b = this.world.buildingAt(x, y), it = b && this.items.get(b.id); return it ? it.y + it.h * .92 : 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mat.dispose(); this.items.clear(); this.models.clear(); }
}
