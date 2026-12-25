// All buildings live in one BatchedMesh: one draw call for the colour pass, one for shadows.
// Per instance colour texel = (seed, construction cut height, state bits, 1).
// Every instance picks its own level of detail from its distance, near ones first so hidden walls are rejected early;
// the shadow pass always uses the simplest silhouettes.
import { BatchedMesh, Matrix4, Vector4 } from 'three';
import { HEIGHT_SCALE as HS, HAZ, NET } from '../core/constants.js';
import { cityMaterial } from './materials.js';
import { Builder } from './builder.js';
import { buildModel, modelKey, eraOf } from './models.js';

const DONE = 1000, FACE_WATER = new Set(['p_marina', 'p_beach', 't_ferry', 'z_pier', 'z_crane', 'pp_tidal', 'w_desal']), FIXED = new Set(['z_runway', 'pp_hydro']);
const _m = new Matrix4(), _q = new Vector4(), _pl = new Float32Array(24);
// six frustum planes (normalised) of a view-projection matrix
function planes(e) { for (let k = 0; k < 6; k++) { const r = k >> 1, s = k & 1 ? 1 : -1; let a = e[3] + s * e[r], b = e[7] + s * e[4 + r], c = e[11] + s * e[8 + r], d = e[15] + s * e[12 + r]; const l = Math.hypot(a, b, c); _pl[k * 4] = a / l; _pl[k * 4 + 1] = b / l; _pl[k * 4 + 2] = c / l; _pl[k * 4 + 3] = d / l; } }
export class Buildings {
  constructor(world, U, scene, startYear, year = startYear, lazy = false) {
    this.world = world; this.U = U; this.startYear = startYear; this.year = year; this.items = new Map(); this.models = new Map(); this.growing = new Set(); this.lodAt = [36, 78]; this.order = []; this.missing = new Map(); this.counts = [0, 0, 0]; this.onDust = null; this.smoke = [];
    this.mat = cityMaterial(U, 'BLD'); const big = world.buildings.size > 150 ? 5 : 1; /* enlarging it later copies everything again */ this.mesh = new BatchedMesh(256, 60000 * big, 100000 * big, this.mat); this.mesh.sortObjects = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'buildings'; this.mesh.renderOrder = -2; scene.add(this.mesh); this.mesh._updateDrawParameters = (cam, geo) => this.draw(cam, geo, cam.isOrthographicCamera);
    this.mesh._initColorsTexture(); this.mesh._initializeGeometry(new Builder().box(0, 0, 0, 1, 1, 1, 0).geometry()); /* so that the shader compiled ahead of time is the one used later */ if (!lazy) for (const b of world.buildings.values()) this.add(b, false);
  }
  // lists what the camera sees, nearest first, straight into the multi-draw buffers
  draw(cam, geometry, shadow) {
    if (!geometry.index) { this.mesh._multiDrawCount = 0; return; } // bare land: nothing was ever built
    planes(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements); const M = this.mesh, V = this.order, [near, mid] = this.lodAt, e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], px = e[12], py = e[13], pz = e[14], P = _pl; let n = 0; this.counts.fill(0);
    for (const it of this.items.values()) {
      const r = it.m.r, x = it.cx, y = it.y + it.m.cy, z = it.cz; let out = false; for (let k = 0; k < 24; k += 4) if (P[k] * x + P[k + 1] * y + P[k + 2] * z + P[k + 3] < -r) { out = true; break; } if (out) continue;
      const d = (x - px) * fx + (y - py) * fy + (z - pz) * fz; let l = shadow ? 2 : d - r < near ? 0 : d - r < mid ? 1 : 2; const g = it.m.g; if (g[l] < 0) { this.missing.set(it.key + l, [it, l]); l = g[1] >= 0 ? 1 : g[2] >= 0 ? 2 : 0; }
      let o = V[n]; if (!o) V[n] = o = { d: 0, i: 0, g: 0 }; o.d = d; o.i = it.id; o.g = g[l]; n++; this.counts[l]++;
    }
    const L = V.length > n ? V.splice(0, n) : V; if (!shadow) L.sort((a, b) => a.d - b.d); if (L !== V) { L.push(...V); this.order = L; }
    const info = M._geometryInfo, bytes = geometry.index.array.BYTES_PER_ELEMENT, S = M._multiDrawStarts, C = M._multiDrawCounts, I = M._indirectTexture.image.data; for (let k = 0; k < n; k++) { const o = L[k], q = info[o.g]; S[k] = q.start * bytes; C[k] = q.count; I[k] = o.i; } M._indirectTexture.needsUpdate = true; M._multiDrawCount = n; M._visibilityChanged = false;
  }
  geo(key, b, era, lod) {
    let m = this.models.get(key); if (!m) this.models.set(key, m = { g: [-1, -1, -1], h: 1, r: 1, cy: .5, smoke: null, refs: 0 }); if (m.g[lod] >= 0) return m;
    const g = buildModel(b.type, b.level, b.variant || 0, era, lod), M = this.mesh, nv = g.attributes.position.count, ni = g.index.count;
    if (M._geometryInitialized !== false && (nv > M.unusedVertexCount || ni > M.unusedIndexCount)) { if (this.used() > 9e5) this.prune(); if (nv > M.unusedVertexCount || ni > M.unusedIndexCount) { const v = M.geometry.attributes.position.count, i = M.geometry.index.count; M.setGeometrySize(Math.ceil(Math.max(v * 1.7, v + nv)), Math.ceil(Math.max(i * 1.7, i + ni))); } }
    m.g[lod] = M.addGeometry(g); const B = g.boundingBox; if (lod < 2) { m.h = B.max.y; m.r = Math.hypot(Math.max(B.max.x, -B.min.x), (B.max.y - B.min.y) / 2, Math.max(B.max.z, -B.min.z)); m.cy = (B.max.y + B.min.y) / 2; } if (lod === 0 || !m.smoke && lod < 2) m.smoke = g.userData.smoke; g.dispose(); return m;
  }
  used() { return this.mesh._nextVertexStart; }
  prune() { for (const [k, m] of this.models) if (m.refs <= 0) { for (const g of m.g) if (g >= 0) this.mesh.deleteGeometry(g); this.models.delete(k); } this.mesh.optimize(); }
  eraFor(b) { return eraOf(this.startYear + (b.builtDay ?? b.built ?? 0) / 360); }
  facing(b) {
    if (FIXED.has(b.type)) return 0; const w = this.world, n = w.size, sc = [0, 0, 0, 0], wat = FACE_WATER.has(b.type);
    for (let d = 0; d < 4; d++) for (let k = 0; k < (d % 2 ? b.h : b.w); k++) { const x = d === 1 ? b.x + b.w : d === 3 ? b.x - 1 : b.x + k, y = d === 0 ? b.y - 1 : d === 2 ? b.y + b.h : b.y + k; if (!w.inb(x, y)) continue; const i = y * n + x; if (wat ? w.water[i] : w.net[i] & (NET.ROAD | NET.TRAM | NET.BIKE)) sc[d]++; if (b.type === 't_rail' && w.net[i] & NET.RAIL) sc[d] += 4; }
    const order = [2, 1, 3, 0]; let best = 2, bs = 0; for (const d of order) if (sc[d] > bs) { bs = sc[d]; best = d; } return [Math.PI, Math.PI / 2, 0, -Math.PI / 2][best];
  }
  stateOf(b) { const w = this.world, n = w.size; let fire = false; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (w.hazard[y * n + x] === HAZ.FIRE) fire = true; return (b.powered === false ? 0 : 1) | (b.abandoned ? 2 : 0) | (fire ? 4 : 0) | (this.selected === b.id ? 16 : 0); }
  add(b, animate = true) {
    if (this.items.has(b.id)) this.remove(b.id); const era = this.eraFor(b), key = modelKey(b.type, b.level, b.variant || 0, era), m = this.geo(key, b, era, 1), M = this.mesh;
    if (M.instanceCount >= M.maxInstanceCount) M.setInstanceCount(Math.ceil(M.maxInstanceCount * 1.7)); m.refs++;
    let top = 0; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) top = Math.max(top, this.world.maxH(x, y));
    const id = M.addInstance(m.g[1]), rot = this.facing(b), cx = b.x + b.w / 2, cz = b.y + b.h / 2, y = top * HS; _m.makeRotationY(rot).setPosition(cx, y, cz); M.setMatrixAt(id, _m);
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
  setLod(near, mid) { this.lodAt = [near, mid]; }
  // models requested by the last frames are built a few at a time
  build(ms = 3) { let far = false; if (!this.missing.size) return far; const t = performance.now(); for (const [k, [it, l]] of this.missing) { this.missing.delete(k); if (this.models.get(it.key) === it.m) { this.geo(it.key, it.b, it.era, l); far ||= l === 2; } if (performance.now() - t > ms) break; } return far; } // true when the silhouettes used by the shadow map changed
  update(dt, speed = 1) {
    if (this.growing.size) for (const it of this.growing) { const v = Math.max(.22, it.h * .42) * dt * (.6 + speed * .55); it.cut += v; if (it.cut >= it.h + .1) { it.cut = DONE; this.growing.delete(it); this.smokeDirty = true; } this.write(it); }
    if (this.smokeDirty) { this.smokeDirty = false; this.smoke.length = 0; for (const it of this.items.values()) if (it.m.smoke && it.cut === DONE && it.state & 1 && !(it.state & 2)) { const c = Math.cos(it.rot), s = Math.sin(it.rot); for (const q of it.m.smoke) this.smoke.push([it.cx + q[0] * c + q[2] * s, it.y + q[1], it.cz - q[0] * s + q[2] * c, q[3], q[4], 0]); } }
    return this.build() || this.growing.size > 0;
  }
  heightAt(x, y) { const b = this.world.buildingAt(x, y), it = b && this.items.get(b.id); return it ? it.y + it.h * .92 : 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mat.dispose(); this.items.clear(); this.models.clear(); }
}
