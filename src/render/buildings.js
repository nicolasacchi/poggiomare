// All buildings live in one BatchedMesh: one draw call for the colour pass, one for shadows.
// Per instance colour texel = (seed, construction cut height, state bits, 1).
// Every instance picks its own level of detail from its distance, near ones first so hidden walls are rejected early;
// the shadow pass always uses the simplest silhouettes.
import { MODERN_COAST } from './modern/buildings.js';
import { BatchedMesh, Matrix4, Vector3, Vector4 } from 'three';
import { HEIGHT_SCALE as HS, HAZ, NET } from '../core/constants.js';
import { cityMaterial } from './materials.js';
import { LIVE } from './panes.js';
import { Builder } from './builder.js';
import { buildModel, modelKey, eraOf } from './models.js';
import { BUILDINGS } from '../core/catalog.js';
import { isDock, lowered, quayY, BASIN_OPEN } from './basins.js';

const DONE = 1000, FACE_WATER = new Set([...MODERN_COAST, 'k_landing', 'p_marina', 'v_scalo', 'p_beach', 't_ferry', 'z_pier', 'z_crane', 'pp_tidal', 'pp_wave', 'w_desal', 'hw_vasche', 'hw_vivaio']), FIXED = new Set(['z_runway', 'pp_hydro']);
const restless = it => it.cut < DONE || (it.state & 20) > 0;
const facesWater = t => FACE_WATER.has(t) || t.startsWith('gw_laguna') || t.startsWith('gw_saline');
const ONE = [1, 1, 1], ALL = [0, 1], _s = new Vector3(), _m = new Matrix4(), _q = new Vector4(), _pl = new Float32Array(24);
// six frustum planes (normalised) of a view-projection matrix
function planes(e) { for (let k = 0; k < 6; k++) { const r = k >> 1, s = k & 1 ? 1 : -1; let a = e[3] + s * e[r], b = e[7] + s * e[4 + r], c = e[11] + s * e[8 + r], d = e[15] + s * e[12 + r]; const l = Math.hypot(a, b, c); _pl[k * 4] = a / l; _pl[k * 4 + 1] = b / l; _pl[k * 4 + 2] = c / l; _pl[k * 4 + 3] = d / l; } }
// Tall houses take their form from the place and not from the simulation's dice, which put five equal towers in a row: lots of one size that touch, corners included, never look alike.
const FORMS = [0, 5, 2, 7, 3, 6, 1, 4];
export const tallLook = (b, ox = 0, oy = 0) => FORMS[Math.floor((b.x - ox) / b.w) + Math.floor((b.y - oy) / b.h) * 3 & 7]; // by name: a wide frame must not change the face of a town
export class Buildings {
  constructor(world, U, scene, startYear, year = startYear, lazy = false) {
    this.world = world; this.U = U; this.startYear = startYear; this.year = year; this.items = new Map(); this.models = new Map(); this.growing = new Set(); this.lodAt = [36, 78]; this.order = []; this.missing = new Map(); this.counts = [0, 0, 0]; this.onDust = null; this.smoke = []; this.apart = new Set(); /* drawn in every frame and left out of the kept pictures: what grows, burns or is chosen, and for a while what did, until a picture has it */ this.pictures = 0; /* how many were finished so far (View) */ this.lookOf = null; this.part = 0; /* 1: a kept picture, 2: what moves, 0: everything */ this.fresh = false; this.share = null; /* [from, to]: only this stretch of what is seen, nearest first (glide.js) */
    this.mat = cityMaterial(U, 'BLD'); const big = world.buildings.size > 150 ? 5 : 1; /* enlarging it later copies everything again */ this.mesh = new BatchedMesh(256, 60000 * big, 100000 * big, this.mat); this.mesh.sortObjects = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'buildings'; this.mesh.renderOrder = -2; this.mesh.layers.enable(LIVE); scene.add(this.mesh); this.mesh._updateDrawParameters = (cam, geo) => this.draw(cam, geo, cam.isOrthographicCamera);
    this.mesh._initColorsTexture(); this.mesh._initializeGeometry(new Builder().box(0, 0, 0, 1, 1, 1, 0).geometry()); /* so that the shader compiled ahead of time is the one used later */ if (!lazy) for (const b of world.buildings.values()) this.add(b, false);
  }
  // lists what the camera sees, nearest first, straight into the multi-draw buffers
  draw(cam, geometry, shadow) {
    if (!geometry.index) { this.mesh._multiDrawCount = 0; return; } // bare land: nothing was ever built
    planes(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements); const M = this.mesh, V = this.order, [near, mid] = this.lodAt, e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], px = e[12], py = e[13], pz = e[14], P = _pl; let n = 0; this.counts.fill(0);
    const part = shadow ? 0 : this.part; for (const it of part === 2 ? this.apart : this.items.values()) {
      if (part === 1 && restless(it)) continue; const r = it.m.r, x = it.cx, y = it.y + it.m.cy, z = it.cz; let out = false; for (let k = 0; k < 24; k += 4) if (P[k] * x + P[k + 1] * y + P[k + 2] * z + P[k + 3] < -r) { out = true; break; } if (out) continue;
      const d = (x - px) * fx + (y - py) * fy + (z - pz) * fz; let l = shadow ? 2 : d - r < near ? 0 : d - r < mid ? 1 : 2; const g = it.m.g; if (g[l] < 0) { this.missing.set(it.key + l, [it, l]); l = g[1] >= 0 ? 1 : g[2] >= 0 ? 2 : 0; }
      let o = V[n]; if (!o) V[n] = o = { d: 0, i: 0, g: 0 }; o.d = d; o.i = it.id; o.g = g[l]; n++; this.counts[l]++;
    }
    const L = V.length > n ? V.splice(0, n) : V; if (!shadow) L.sort((a, b) => a.d - b.d); if (L !== V) { L.push(...V); this.order = L; }
    const info = M._geometryInfo, bytes = geometry.index.array.BYTES_PER_ELEMENT, S = M._multiDrawStarts, C = M._multiDrawCounts, I = M._indirectTexture.image.data, [from, to] = !shadow && this.share || ALL, a = Math.round(n * from), b = Math.round(n * to); for (let k = a; k < b; k++) { const o = L[k], q = info[o.g], j = k - a; S[j] = q.start * bytes; C[j] = q.count; I[j] = o.i; } M._indirectTexture.needsUpdate = true; M._multiDrawCount = b - a; M._visibilityChanged = false;
  }
  geo(key, b, era, lod) {
    let m = this.models.get(key); if (!m) this.models.set(key, m = { g: [-1, -1, -1], h: 1, r: 1, cy: .5, smoke: null, refs: 0 }); if (m.g[lod] >= 0) return m;
    const g = buildModel(b.type, b.level, this.variantOf(b), era, lod), M = this.mesh, nv = g.attributes.position.count, ni = g.index.count;
    if (M._geometryInitialized !== false && (nv > M.unusedVertexCount || ni > M.unusedIndexCount)) { if (this.used() > 9e5) this.prune(); if (nv > M.unusedVertexCount || ni > M.unusedIndexCount) { const v = M.geometry.attributes.position.count, i = M.geometry.index.count; M.setGeometrySize(Math.ceil(Math.max(v * 1.7, v + nv)), Math.ceil(Math.max(i * 1.7, i + ni))); } }
    m.g[lod] = M.addGeometry(g); const B = g.boundingBox; if (lod < 2) { m.h = B.max.y; m.r = Math.hypot(Math.max(B.max.x, -B.min.x), (B.max.y - B.min.y) / 2, Math.max(B.max.z, -B.min.z)); m.cy = (B.max.y + B.min.y) / 2; } if (lod === 0 || !m.smoke && lod < 2) m.smoke = g.userData.smoke; g.dispose(); return m;
  }
  used() { return this.mesh._nextVertexStart; }
  prune() { for (const [k, m] of this.models) if (m.refs <= 0) { for (const g of m.g) if (g >= 0) this.mesh.deleteGeometry(g); this.models.delete(k); } this.mesh.optimize(); }
  eraFor(b) { return eraOf(this.startYear + (b.builtDay ?? b.built ?? 0) / 360); }
  variantOf(b) { if (/^[RC]H_/.test(b.type) && !(b.variant > 7)) return tallLook(b, this.world.ox, this.world.oy); if (!isDock(b.type)) return /^[RCI][LH]_/.test(b.type) ? (b.variant || 0) & 7 : b.variant || 0; /* from 8 up a look also names a style: life/heritage.js */ return !lowered(this.world, b) ? 0 : this.seaAhead(b) ? 1 | BASIN_OPEN : 1; }
  /** Does the front of the lot look on water for most of its length? */
  seaAhead(b) { const w = this.world, d = [2, 1, 0, 3][Math.round(this.facing(b) / (Math.PI / 2)) & 3], L = d % 2 ? b.h : b.w; let k = 0; for (let i = 0; i < L; i++) { const x = d === 1 ? b.x + b.w : d === 3 ? b.x - 1 : b.x + i, y = d === 0 ? b.y - 1 : d === 2 ? b.y + b.h : b.y + i; if (w.inb(x, y) && w.water[y * w.size + x]) k++; } return k * 2 >= L; }
  facing(b) {
    if (FIXED.has(b.type)) return 0; const w = this.world, n = w.size, sc = [0, 0, 0, 0], wat = facesWater(b.type), float = b.type.startsWith('gw_deriva'), D = BUILDINGS[b.type], free = !D || D.w === D.h || b.w === b.h, along = !free && b.w === D.w ? 0 : 1;
    for (let d = 0; d < 4; d++) if (free || d % 2 === along) for (let k = 0; k < (d % 2 ? b.h : b.w); k++) { const x = d === 1 ? b.x + b.w : d === 3 ? b.x - 1 : b.x + k, y = d === 0 ? b.y - 1 : d === 2 ? b.y + b.h : b.y + k; if (!w.inb(x, y)) continue; const i = y * n + x; if (float ? !w.water[i] : wat ? w.water[i] : w.net[i] & (NET.ROAD | NET.TRAM | NET.BIKE)) sc[d]++; if (b.type === 't_rail' && w.net[i] & NET.RAIL) sc[d] += 4; }
    if (b.type.startsWith('gw_gradoni')) { // terraces look down the slope, whatever side the road is on
      const out = [0, 0, 0, 0]; for (let d = 0; d < 4; d++) { const L = d % 2 ? b.h : b.w; for (let k = 0; k <= L; k++) for (let e = 1; e <= 3; e++) { const x = d === 1 ? b.x + b.w + e : d === 3 ? b.x - e : b.x + k, y = d === 0 ? b.y - e : d === 2 ? b.y + b.h + e : b.y + k; out[d] += w.corner(Math.max(w.x0, Math.min(w.x1, x)), Math.max(w.y0, Math.min(w.y1, y))) / (L + 1); } }
      for (let d = 0; d < 4; d++) sc[d] = free || d % 2 === along ? 100 + (out[(d + 2) % 4] - out[d]) * 4 + Math.min(1, sc[d]) : 0;
    }
    const order = [2, 1, 3, 0]; let best = free || !along ? 2 : 1, bs = 0; for (const d of order) if (sc[d] > bs) { bs = sc[d]; best = d; } return [Math.PI, Math.PI / 2, 0, -Math.PI / 2][best];
  }
  stateOf(b) { const w = this.world, n = w.size; let fire = false; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (w.hazard[y * n + x] === HAZ.FIRE) fire = true; return (b.powered === false ? 0 : 1) | (b.abandoned ? 2 : 0) | (fire ? 4 : 0) | (this.selected === b.id ? 16 : 0) | (this.lookOf ? this.lookOf(b) << 5 : 0); /* bits 32 and up: how old and how well kept (life/heritage.js); none without */ }
  add(b, animate = true) {
    if (this.items.has(b.id)) this.remove(b.id); const era = this.eraFor(b), key = modelKey(b.type, b.level, this.variantOf(b), era), m = this.geo(key, b, era, 1), M = this.mesh;
    if (M.instanceCount >= M.maxInstanceCount) M.setInstanceCount(Math.ceil(M.maxInstanceCount * 1.7)); m.refs++;
    const id = M.addInstance(m.g[1]), rot = this.facing(b), cx = b.x + b.w / 2, cz = b.y + b.h / 2, y = this.seat(b), sc = this.fit(b, rot); this.place(id, cx, y, cz, rot, sc);
    const it = { id, b, key, era, m, cx, cz, y, rot, sc, h: m.h * sc[1], seed: (b.id * .618034) % 1, cut: animate ? .02 : DONE, state: this.stateOf(b), level: b.level }; this.items.set(b.id, it); this.write(it); if (animate) { this.growing.add(it); this.onDust?.(it, .5); } this.smokeDirty = true; return it;
  }
  /** Height of the lot: its highest corner, the water for what floats, the quay for harbours and beaches. */
  seat(b) { const w = this.world; if (lowered(w, b)) return quayY(w); let top = 0, wet = false; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { top = Math.max(top, w.maxH(x, y)); wet ||= w.water[y * w.size + x] === 1; } return wet ? Math.max(top * HS, w.seaLevel * HS - .09) : top * HS; }
  /** Buildings of older saves stand on lots of another size: the model is stretched to theirs. */
  fit(b, rot) { const D = BUILDINGS[b.type]; if (!D || D.w * D.h === b.w * b.h && (b.w === D.w || b.w === D.h)) return ONE; const q = Math.abs(Math.sin(rot)) > .5, x = (q ? b.h : b.w) / D.w, z = (q ? b.w : b.h) / D.h; return [x, Math.min(x, z), z]; }
  place(id, x, y, z, rot, sc) { _m.makeRotationY(rot); if (sc !== ONE) _m.scale(_s.set(...sc)); this.mesh.setMatrixAt(id, _m.setPosition(x, y, z)); }
  write(it) { this.mesh.setColorAt(it.id, _q.set(it.seed, it.cut, it.state, 1)); if (restless(it)) { it.since = Infinity; this.apart.add(it); } else if (it.since === Infinity) it.since = this.pictures; }
  remove(id, dust) { const it = this.items.get(id); if (!it) return; this.mesh.deleteInstance(it.id); it.m.refs--; this.items.delete(id); this.growing.delete(it); this.apart.delete(it); this.smokeDirty = true; if (dust) this.onDust?.(it, 1); }
  change(b) {
    const it = this.items.get(b.id); if (!it) return this.add(b); const era = this.eraFor(b), key = modelKey(b.type, b.level, this.variantOf(b), era);
    if (key !== it.key || it.b !== b) { const up = key !== it.key && !b.abandoned && !(isDock(b.type) && it.key.startsWith(b.type + '|')); const prev = it.h; this.remove(b.id); const n = this.add(b, up); if (up) { n.cut = Math.min(prev * .55, n.h * .5); this.write(n); } return n; }
    const s = this.stateOf(b); if (s !== it.state) { it.state = s; this.write(it); this.smokeDirty = true; } return it;
  }
  // re-read state (power, fire) for a region or everything
  refresh(x0 = 0, y0 = 0, x1 = 1e9, y1 = 1e9) { for (const it of this.items.values()) { const b = it.b; if (b.x > x1 || b.y > y1 || b.x + b.w <= x0 || b.y + b.h <= y0) continue; const s = this.stateOf(b); if (s !== it.state) { it.state = s; this.write(it); this.smokeDirty = true; } } }
  reseat(x0, y0, x1, y1) { for (const it of this.items.values()) { const b = it.b; if (b.x > x1 + 1 || b.y > y1 + 1 || b.x + b.w < x0 - 1 || b.y + b.h < y0 - 1) continue; if (isDock(b.type) && modelKey(b.type, b.level, this.variantOf(b), it.era) !== it.key) { this.change(b); continue; } const top = this.seat(b), r = this.facing(b); if (top !== it.y || r !== it.rot) { it.y = top; it.rot = r; it.sc = this.fit(b, r); this.place(it.id, it.cx, top, it.cz, r, it.sc); this.smokeDirty = true; } } }
  select(id) { if (this.selected === id) return; const a = this.selected; this.selected = id; for (const k of [a, id]) { const it = this.items.get(k); if (it) { it.state = this.stateOf(it.b); this.write(it); } } }
  setLod(near, mid) { this.lodAt = [near, mid]; }
  // models requested by the last frames are built a few at a time
  build(ms = 3) { let far = false; if (!this.missing.size) return far; const t = performance.now(); for (const [k, [it, l]] of this.missing) { this.missing.delete(k); if (this.models.get(it.key) === it.m) { this.geo(it.key, it.b, it.era, l); far ||= l === 2; this.fresh = true; } if (performance.now() - t > ms) break; } return far; } // true when the silhouettes used by the shadow map changed
  update(dt, speed = 1) {
    for (const it of this.apart) if (this.pictures >= it.since + 3) { this.apart.delete(it); it.since = undefined; } // the picture begun after it came to rest has faded in
    if (this.growing.size) for (const it of this.growing) { const v = Math.max(.22, it.h * .42) * dt * (.6 + speed * .55); it.cut += v; if (it.cut >= it.h + .1) { it.cut = DONE; this.growing.delete(it); this.smokeDirty = true; } this.write(it); }
    if (this.smokeDirty) { this.smokeDirty = false; this.smoke.length = 0; for (const it of this.items.values()) if (it.m.smoke && it.cut === DONE && it.state & 1 && !(it.state & 2)) { const c = Math.cos(it.rot), s = Math.sin(it.rot); for (const q of it.m.smoke) { const x = q[0] * it.sc[0], z = q[2] * it.sc[2]; this.smoke.push([it.cx + x * c + z * s, it.y + q[1] * it.sc[1], it.cz - x * s + z * c, q[3], q[4], 0]); } } }
    return this.build() || this.growing.size > 0;
  }
  heightAt(x, y) { const b = this.world.buildingAt(x, y), it = b && this.items.get(b.id); return it ? it.y + it.h * .92 : 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mat.dispose(); this.items.clear(); this.models.clear(); this.apart.clear(); }
}
