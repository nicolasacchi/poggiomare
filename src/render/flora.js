// Woods and scattered plants: a handful of instanced species, re-packed per visible chunk.
import { InstancedMesh, Frustum, Matrix4, Sphere, Vector3, InstancedBufferAttribute, DynamicDrawUsage } from 'three';
import { NET, HAZ, WATER, HEIGHT_SCALE as HS } from '../core/constants.js';
import { cityMaterial } from './materials.js';
import { Builder } from './builder.js';
import { tree, P, M, shade } from './kit.js';

const C = 16;
const h2 = (x, y, k) => { let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2147483647) ^ Math.imul(k + 97, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const SP = { cypress: b => tree.cypress(b, 0, 0, 0, .62), pine: b => tree.pine(b, 0, 0, 0, .66), olive: b => tree.olive(b, 0, 0, 0, .42), leaf: b => tree.leaf(b, 0, 0, 0, .54), scrub: b => { b.blob(0, -.03, 0, .12, .17, 6, 0x7c9148, { mat: M.EVERGREEN, rings: 3 }); b.blob(.11, -.02, .05, .08, .12, 5, 0x9aa65c, { mat: M.EVERGREEN, rings: 3 }); b.blob(-.06, -.02, .10, .06, .09, 5, 0xc9b355, { mat: M.EVERGREEN, rings: 3 }); }, palm: b => tree.palm(b, 0, 0, 0, .66), rock: b => { b.lathe(0, -.04, 0, [[.14, 0], [.11, .09], [.03, .15], [0, .155]], 6, 0xc3b390, { smooth: false }); b.lathe(.13, -.04, .06, [[.07, 0], [.05, .06], [0, .08]], 5, 0xb5a27e, { smooth: false }); } };
export const SPECIES = Object.keys(SP);
export class Flora {
  constructor(world, U, scene) {
    this.world = world; this.scene = scene; this.mat = cityMaterial(U, 'INST'); this.nc = Math.ceil(world.size / C); this.density = 1; this.lo = false; this.shadow = true; this.geos = {}; this.meshes = []; this.vis = '';
    for (const s of SPECIES) { const g = [true, false].map(hi => { const b = new Builder(hi); SP[s](b); return b.geometry(); }); this.geos[s] = g; const m = new InstancedMesh(g[0], this.mat, 64); m.setColorAt(0, _w); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.name = 'flora_' + s; scene.add(m); this.meshes.push(m); }
    this.chunks = Array.from({ length: this.nc * this.nc }, () => null); this.dirty = new Set(this.chunks.keys()); this.copy = new Uint8Array(world.size * world.size).fill(255); this.frustum = new Frustum(); this.repack = true;
  }
  build(ci) {
    const w = this.world, n = w.size, cx = ci % this.nc, cy = ci / this.nc | 0, L = SPECIES.map(() => ({ m: [], c: [] })); let top = 0, low = 99;
    for (let y = cy * C; y < Math.min(n, cy * C + C); y++) for (let x = cx * C; x < Math.min(n, cx * C + C); x++) {
      const i = y * n + x; this.copy[i] = this.sig(i); const e0 = w.minH(x, y) * HS; top = Math.max(top, w.maxH(x, y) * HS); low = Math.min(low, e0); if (w.bld[i] || w.water[i] || w.net[i] & ~NET.WIRE || w.hazard[i] === HAZ.LAVA || w.hazard[i] === HAZ.RUBBLE) continue;
      const t = w.trees[i], alt = (w.minH(x, y) - w.seaLevel), coast = alt <= 1, slope = w.maxH(x, y) - w.minH(x, y); let k = 0; const put = (s, u, v, sc, tint) => { if (alt <= 0) { u = .3 + u * .4; v = .3 + v * .4; } const px = x + u, pz = y + v, py = w.elevation(px, pz), a = h2(x, y, 60 + k) * 6.283, c = Math.cos(a) * sc, q = Math.sin(a) * sc, hh = sc * (.88 + .26 * h2(x, y, 80 + k)); L[s].m.push(c, 0, -q, 0, 0, hh, 0, 0, q, 0, c, 0, px, py - .01, pz, 1); const g = .84 + .28 * h2(x, y, 100 + k); L[s].c.push(Math.min(1, g * (tint ? 1.05 : 1)), Math.min(1, g), Math.min(1, g * .95)); k++; };
      if (t) { const cnt = Math.max(1, Math.round((t + 1 + (h2(x, y, 1) < .4 ? 1 : 0)) * this.density)), zone = h2(x >> 2, y >> 2, 5); for (let j = 0; j < cnt; j++) { const g = Math.ceil(Math.sqrt(cnt)), u = ((j % g) + .25 + .5 * h2(x, y, 10 + j)) / g, v = ((j / g | 0) + .25 + .5 * h2(x, y, 30 + j)) / g, r = h2(x, y, 50 + j); let s; if (coast) s = r < .45 ? 5 : r < .8 ? 1 : 4; else if (alt > 9) s = r < .5 ? 0 : r < .85 ? 1 : 4; else if (zone < .3) s = r < .7 ? 2 : r < .85 ? 0 : 4; else if (zone < .62) s = r < .62 ? 1 : r < .8 ? 0 : 4; else s = r < .62 ? 3 : r < .8 ? 0 : r < .92 ? 1 : 4; if (r > .97 && slope) s = 6; put(s, u, v, (.74 + .42 * h2(x, y, 70 + j)) * (cnt === 1 ? 1.1 : 1), r > .5); } }
      else if (!w.zone[i] && !w.net[i]) { const r = h2(x, y, 2); if (r < (slope ? .20 : .07)) put(r < .035 || slope && r < .11 ? 6 : 4, .2 + .6 * h2(x, y, 3), .2 + .6 * h2(x, y, 4), .7 + .5 * h2(x, y, 6)); }
    }
    this.chunks[ci] = { d: L.map(l => ({ m: new Float32Array(l.m), c: new Float32Array(l.c), n: l.m.length / 16 })), s: new Sphere(new Vector3(cx * C + C / 2, (top + low) / 2, cy * C + C / 2), Math.hypot(C * .72, (top - low) / 2 + 1)) }; this.repack = true;
  }
  sig(i) { const w = this.world, n = w.size, z = w.hazard[i]; return (w.trees[i] & 7) | (w.bld[i] || w.net[i] & ~NET.WIRE || w.water[i] || z === HAZ.LAVA || z === HAZ.RUBBLE ? 8 : 0) | (w.zone[i] ? 16 : 0) | (w.net[i] ? 32 : 0); }
  update(x0, y0, x1, y1, force) { const n = this.world.size; for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) { const i = y * n + x; if (force || this.copy[i] !== this.sig(i)) this.dirty.add((y / C | 0) * this.nc + (x / C | 0)); } }
  setDensity(d) { if (d !== this.density) { this.density = d; for (const k of this.chunks.keys()) this.dirty.add(k); } }
  setDetail(hi) { if (this.lo === !hi) return; this.lo = !hi; this.meshes.forEach((m, i) => { m.geometry = this.geos[SPECIES[i]][hi ? 0 : 1]; }); }
  setShadow(on) { for (const m of this.meshes) m.castShadow = on; }
  frame(cam, max = 6) {
    let k = 0; for (const c of this.dirty) { if (k++ >= max) break; this.build(c); this.dirty.delete(c); }
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let key = ''; const V = []; for (let i = 0; i < this.chunks.length; i++) { const c = this.chunks[i]; if (!c) continue; _s.copy(c.s); _s.radius += 3; if (this.frustum.intersectsSphere(_s)) { V.push(c); key += i + ','; } }
    if (key === this.vis && !this.repack) return false; this.vis = key; this.repack = false;
    for (let s = 0; s < this.meshes.length; s++) { const m = this.meshes[s]; let n = 0; for (const c of V) n += c.d[s].n; if (n > m.instanceMatrix.count) { const cap = Math.ceil(n * 1.4); m.instanceMatrix = new InstancedBufferAttribute(new Float32Array(cap * 16), 16); m.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(DynamicDrawUsage); m.dispose(); } let o = 0; for (const c of V) { const d = c.d[s]; m.instanceMatrix.array.set(d.m, o * 16); m.instanceColor.array.set(d.c, o * 3); o += d.n; } m.count = n; m.visible = n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceColor.clearUpdateRanges(); if (n) { m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceColor.addUpdateRange(0, n * 3); } m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    return true;
  }
  setVisible(v) { for (const m of this.meshes) m.visible = v && m.count > 0; }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.dispose(); } for (const g of Object.values(this.geos)) g.forEach(q => q.dispose()); this.mat.dispose(); }
}
import { Color } from 'three';
const _w = new Color(1, 1, 1), _m = new Matrix4(), _s = new Sphere();
