// Woods and scattered plants: a handful of instanced species, re-packed per visible chunk.
import { InstancedMesh, Frustum, Matrix4, Sphere, Vector3, InstancedBufferAttribute, DynamicDrawUsage } from 'three';
import { NET, HAZ, HEIGHT_SCALE as HS } from '../core/constants.js';
import { cityMaterial } from './materials.js';
import { Builder } from './builder.js';
import { tree, P, M } from './kit.js';
import { Grid, Queue, NOW } from './chunks.js';

const C = 16;
const h2 = (x, y, k) => { let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2147483647) ^ Math.imul(k + 97, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const SP = { cypress: b => tree.cypress(b, 0, 0, 0, .62), pine: b => tree.pine(b, 0, 0, 0, .66), olive: b => tree.olive(b, 0, 0, 0, .42), leaf: b => tree.leaf(b, 0, 0, 0, .54), scrub: b => { b.blob(0, -.03, 0, .12, .17, 6, 0x7c9148, { mat: M.EVERGREEN, rings: 3 }); b.blob(.11, -.02, .05, .08, .12, 5, 0x9aa65c, { mat: M.EVERGREEN, rings: 3 }); b.blob(-.06, -.02, .10, .06, .09, 5, 0xc9b355, { mat: M.EVERGREEN, rings: 3 }); }, palm: b => tree.palm(b, 0, 0, 0, .66), rock: b => { b.lathe(0, -.04, 0, [[.14, 0], [.11, .09], [.03, .15], [0, .155]], 6, 0xc3b390, { smooth: false }); b.lathe(.13, -.04, .06, [[.07, 0], [.05, .06], [0, .08]], 5, 0xb5a27e, { smooth: false }); } };
// silhouettes for the far view: under twenty triangles each, open below, rounded at the shoulder so that a wood does not look like a heap of dice
const spire = (b, r, h, c, y = 0) => b.lathe(0, y, 0, [[r * .8, 0], [r, h * .3], [0, h]], 5, c, { mat: M.EVERGREEN }), dot = (b, x, y, z, r, h, c, mat = M.EVERGREEN) => { b.lathe(x, y + h * .2, z, [[r, 0], [r * .80, h * .48], [0, h * .8]], 6, c, { mat }); };
const FAR = { cypress: b => spire(b, .085, .62, P.cypress), pine: b => { dot(b, .04, .30, .02, .30, .26, P.pine); }, olive: b => dot(b, 0, .06, 0, .20, .30, P.olive), leaf: b => dot(b, 0, .10, 0, .20, .42, P.leaf, M.LEAF), scrub: b => dot(b, .02, -.05, .02, .15, .19, 0x86955a), palm: b => dot(b, .04, .42, .01, .22, .20, 0x6f9440), rock: b => b.lathe(0, -.04, 0, [[.15, 0], [.06, .13], [0, .15]], 4, 0xc3b390, { smooth: false }) };
const MID = { scrub: b => b.blob(.02, -.04, .02, .15, .17, 6, 0x86955a, { mat: M.EVERGREEN, rings: 2 }) };
export const SPECIES = Object.keys(SP);
export class Flora {
  constructor(world, U, scene) {
    this.world = world; this.scene = scene; this.mat = cityMaterial(U, 'INST'); this.grid = new Grid(world, C); this.nc = this.grid.nc; this.eye = null; this.density = 1; this.lodAt = [30, 90]; this.draws = []; this.meshes = []; this.vis = '';
    for (const s of SPECIES) { this.meshes.push([0, 1, 2].map(l => { const b = new Builder(l); (l === 2 && FAR[s] || l === 1 && MID[s] || SP[s])(b); const m = new InstancedMesh(b.geometry(), this.mat, 16); m.setColorAt(0, _w); m.count = 0; m.visible = false; m.frustumCulled = false; m.renderOrder = -1; m.castShadow = true; m.receiveShadow = l < 2; m.name = 'flora_' + s; scene.add(m); this.draws.push(m); return m; })); }
    this.chunks = []; this.q = new Queue(this.grid, c => this.steps(c), (c, o) => { this.chunks[c] = o; this.repack = true; }); this.q.drop = c => { if (this.chunks[c]) { delete this.chunks[c]; this.repack = true; } }; for (const c of this.known()) this.q.add(c); this.copy = new Uint8Array(world.size * world.size); /* sig + 1; 0: never drawn */ this.frustum = new Frustum(); this.repack = true;
  }
  get dirty() { return this.q.dirty; }
  known(b) { return this.grid.known(b); }
  build(ci) { this.q.build(ci); }
  *steps(ci) {
    const w = this.world, n = w.size, C0 = this.grid.rect(ci), L = SPECIES.map(() => ({ m: [], c: [] })), at = (x, y, k) => h2(x - w.ox, y - w.oy, k); let top = 0, low = 99, any = false;
    for (let y = C0.y0; y < C0.y1; y++) { if (y % 4 === 3) yield; for (let x = C0.x0; x < C0.x1; x++) {
      const i = y * n + x; this.copy[i] = this.sig(i) + 1; const e0 = w.minH(x, y) * HS; top = Math.max(top, w.maxH(x, y) * HS); low = Math.min(low, e0); if (w.bld[i] || w.water[i] || w.net[i] & ~NET.WIRE || w.hazard[i] === HAZ.LAVA || w.hazard[i] === HAZ.RUBBLE) continue;
      const t = w.trees[i], alt = (w.minH(x, y) - w.seaLevel), coast = alt <= 1, slope = w.maxH(x, y) - w.minH(x, y); let k = 0; const put = (s, u, v, sc, tint) => { if (alt <= 0) { u = .3 + u * .4; v = .3 + v * .4; } const px = x + u, pz = y + v, py = w.elevation(px, pz), a = at(x, y, 60 + k) * 6.283, c = Math.cos(a) * sc, q = Math.sin(a) * sc, hh = sc * (.88 + .26 * at(x, y, 80 + k)); L[s].m.push(c, 0, -q, 0, 0, hh, 0, 0, q, 0, c, 0, px, py - .01, pz, 1); const g = .84 + .28 * at(x, y, 100 + k); L[s].c.push(Math.min(1, g * (tint ? 1.05 : 1)), Math.min(1, g), Math.min(1, g * .95)); k++; any = true; };
      if (t) { const cnt = Math.max(1, Math.round((t + 1 + (at(x, y, 1) < .4 ? 1 : 0)) * this.density)), zone = h2(x - w.ox >> 2, y - w.oy >> 2, 5); for (let j = 0; j < cnt; j++) { const g = Math.ceil(Math.sqrt(cnt)), u = ((j % g) + .25 + .5 * at(x, y, 10 + j)) / g, v = ((j / g | 0) + .25 + .5 * at(x, y, 30 + j)) / g, r = at(x, y, 50 + j); let s; if (coast) s = r < .45 ? 5 : r < .8 ? 1 : 4; else if (alt > 9) s = r < .5 ? 0 : r < .85 ? 1 : 4; else if (zone < .3) s = r < .7 ? 2 : r < .85 ? 0 : 4; else if (zone < .62) s = r < .62 ? 1 : r < .8 ? 0 : 4; else s = r < .62 ? 3 : r < .8 ? 0 : r < .92 ? 1 : 4; if (r > .97 && slope) s = 6; put(s, u, v, (.74 + .42 * at(x, y, 70 + j)) * (cnt === 1 ? 1.1 : 1), r > .5); } }
      else if (!w.zone[i] && !w.net[i] && !((w.farm?.[i] & 15) % 8)) /* no brushwood among the crops (life/country.js) */ { const r = at(x, y, 2); if (r < (slope ? .20 : .07)) put(r < .035 || slope && r < .11 ? 6 : 4, .2 + .6 * at(x, y, 3), .2 + .6 * at(x, y, 4), .7 + .5 * at(x, y, 6)); }
    } }
    if (!any) return null; const X = ci % this.nc * C, Y = (ci / this.nc | 0) * C;
    return { d: L.map(l => ({ m: new Float32Array(l.m), c: new Float32Array(l.c), n: l.m.length / 16 })), s: new Sphere(new Vector3(X + C / 2, (top + low) / 2, Y + C / 2), Math.hypot(C * .72, (top - low) / 2 + 1)) };
  }
  sig(i) { const w = this.world, n = w.size, z = w.hazard[i]; return (w.trees[i] & 7) | (w.bld[i] || w.net[i] & ~NET.WIRE || w.water[i] || z === HAZ.LAVA || z === HAZ.RUBBLE ? 8 : 0) | (w.zone[i] ? 16 : 0) | (w.net[i] ? 32 : 0) | ((w.farm?.[i] & 15) % 8 ? 64 : 0); }
  update(x0, y0, x1, y1, force, why = NOW) { const w = this.world, n = w.size; for (let y = Math.max(w.y0, y0); y <= Math.min(w.y1 - 1, y1); y++) for (let x = Math.max(w.x0, x0); x <= Math.min(w.x1 - 1, x1); x++) { const i = y * n + x; if (force || this.copy[i] !== this.sig(i) + 1) this.q.add((y / C | 0) * this.nc + (x / C | 0), why); } }
  setDensity(d) { if (d !== this.density) { this.density = d; for (const k of this.known()) this.q.add(k); } }
  setLod(near, mid) { if (this.lodAt[0] !== near || this.lodAt[1] !== mid) { this.lodAt = [near, mid]; this.repack = true; } }
  setShadow(on) { for (const m of this.draws) m.castShadow = on; }
  /** Works for about `ms`; true while there is something to do. */
  pump(ms) { const t0 = performance.now(); if (!this.q.busy) return false; do { if (!this.q.step(this.eye)) break; } while (performance.now() - t0 < ms); return true; }
  /** Puts together what this eye can see. True when it has changed. */
  frame(cam) {
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.matrixWorld.elements, V = [[], [], []], [near, mid] = this.lodAt; let key = '';
    for (const i of this.known()) { const c = this.chunks[i]; if (!c) continue; _s.copy(c.s); _s.radius += 3; if (!this.frustum.intersectsSphere(_s)) continue; const q = c.s.center, d = -((q.x - e[12]) * e[8] + (q.y - e[13]) * e[9] + (q.z - e[14]) * e[10]) - 6, h = c.l === undefined ? 0 : 3, l = d < near + (c.l === 0 ? h : 0) ? 0 : d < mid + (c.l < 2 ? h : 0) ? 1 : 2; c.l = l; V[l].push(c); key += i * 3 + l + ','; }
    if (key === this.vis && !this.repack) return false; this.vis = key; this.repack = false;
    for (let s = 0; s < this.meshes.length; s++) for (let l = 0; l < 3; l++) { const m = this.meshes[s][l]; let n = 0; for (const c of V[l]) n += c.d[s].n; if (n > m.instanceMatrix.count) { const cap = Math.ceil(n * 1.4) + 8; m.dispose(); m.instanceMatrix = new InstancedBufferAttribute(new Float32Array(cap * 16), 16); m.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(DynamicDrawUsage); } m.count = n; m.visible = n > 0 && !this.off; if (!n) continue; let o = 0; for (const c of V[l]) { const d = c.d[s]; m.instanceMatrix.array.set(d.m, o * 16); m.instanceColor.array.set(d.c, o * 3); o += d.n; } for (const [a, k] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } }
    return true;
  }
  setVisible(v) { this.off = !v; for (const m of this.draws) m.visible = v && m.count > 0; }
  dispose() { for (const m of this.draws) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } this.mat.dispose(); }
}
import { Color } from 'three';
const _w = new Color(1, 1, 1), _m = new Matrix4(), _s = new Sphere();
