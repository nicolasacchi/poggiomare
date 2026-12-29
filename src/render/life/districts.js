// A - Quartieri: borders and names on the ground (docs/VITA.md, 2). create(view) gives { update, tiles, changed, trim, dispose }, or null: only what is there is called.
// The layer is read a few rows at a time, only where something has changed; the border is one mesh, seen with its map. The names are drawn by the page (src/ui/life/districts-labels.js), which hears from `hook` at every picture.
import { Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, DoubleSide } from 'three';
import { HEIGHT_SCALE as HS } from '../../core/constants.js';
import { live } from '../panes.js';
import { tints } from './districts-tint.js';

/** frame(part, view): called at every picture. */
export const hook = { frame: null };
const ROWS = 40000; // tiles read in one picture
class Part {
  constructor(view) {
    this.v = view; this.at = new Map(); this.stamp = 0; this.ghost = null; this.job = null; this.dirty = true;
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { uW: { value: .1 }, uA: { value: 0 } }, vertexShader: 'attribute vec2 aN; attribute vec3 aC; attribute float aS; uniform float uW; varying vec3 vC; varying float vS; void main(){ vC=aC; vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(position+vec3(aN.x,0.,aN.y)*uW*aS,1.); }',
      fragmentShader: 'uniform float uA; varying vec3 vC; varying float vS; void main(){ gl_FragColor=vec4(vS<.24?vec3(.99,.96,.88):vC*.78,uA);\n#include <colorspace_fragment>\n}' });
    this.mesh = new Mesh(new BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.mesh.visible = false; view.scene.add(live(this.mesh)); this.colours();
  }
  colours() { tints.set(this.v.game.state.districts?.list || []); }
  tiles(rects) { const l = Array.isArray(rects) ? rects : [rects], D = this.v.game.world.district; if (!D && !this.old) return; for (const r of l) if (this.differs(r)) { this.dirty = true; return; } }
  /** Has the layer moved here since it was read? Most of what changes in a town is not a border. */
  differs(r) { const w = this.v.game.world, D = w.district, o = this.old, n = w.size; if (!o || o.length !== n * n) return true; for (let y = Math.max(0, r.y0); y <= Math.min(n - 1, r.y1); y++) for (let x = Math.max(0, r.x0); x <= Math.min(n - 1, r.x1); x++) if ((D?.[y * n + x] ?? 0) !== o[y * n + x]) return true; return false; }
  changed() { const was = tints.key; this.colours(); if (tints.key !== was) { this.dirty = true; this.v.pend.fields = true; } this.stamp++; }
  trim() { this.dirty = true; }
  /** Tiles the hand has just painted, until the server's answer: [i], and the district they will have. */
  ahead(tiles, id) { if (!tiles) { if (this.ghost) { this.ghost = null; tints.ahead = null; this.v.pend.fields = true; } return; } this.ghost = { until: performance.now() + 2500 }; const m = tints.ahead ||= new Map(); for (const i of tiles) m.set(i, id); this.v.pend.fields = true; this.v.wake(.6); }
  anchor(id) { return this.at.get(id) || null; }
  /** Where each district is widest, the largest first: [{ id, x, y, size, tiles }]. */
  anchors() { return this.sorted || []; }
  update(dt, rig) {
    if (this.ghost && (performance.now() > this.ghost.until || this.arrived())) { this.ghost = null; tints.ahead = null; this.v.pend.fields = true; }
    if (this.dirty && !this.job) { this.dirty = false; this.job = this.read(); } if (this.job && this.job.next().done) this.job = null;
    const on = this.v.overlay === 'districts', U = this.mat.uniforms; U.uA.value += ((on ? .95 : 0) - U.uA.value) * Math.min(1, dt * 9); this.mesh.visible = U.uA.value > .02 && this.count > 0; if (this.mesh.visible) U.uW.value = Math.max(.07, Math.min(.62, rig.dist * .0042)); hook.frame?.(this, this.v);
  }
  arrived() { const D = this.v.game.world.district; for (const [i, id] of tints.ahead || []) if ((D?.[i] ?? 0) !== id) return false; return true; }
  get busy() { return !!this.job; }
  /** One pass over the known land: the side of the largest square of one district that ends at each tile tells where a name has room, and two tiles that differ make a piece of border. */
  *read() {
    const w = this.v.game.world, n = w.size, D = w.district, x0 = w.x0, x1 = w.x1, y0 = w.y0, y1 = w.y1, W = x1 - x0; if (!D) { this.old = null; this.at.clear(); this.sorted = []; this.stamp++; return this.lines([]); }
    const best = new Map(), E = []; let up = new Uint16Array(W + 1), row = new Uint16Array(W + 1), k = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * n + x, d = D[i], q = x - x0 + 1; let s = 0; if (d) { s = 1; if (x > x0 && y > y0 && D[i - 1] === d && D[i - n] === d && D[i - n - 1] === d) s = 1 + Math.min(row[q - 1], up[q], up[q - 1]); let b = best.get(d); if (!b) best.set(d, b = { id: d, x: x + .5, y: y + .5, size: 0, tiles: 0 }); b.tiles++; if (s > b.size) { b.size = s; b.x = x + 1 - s / 2; b.y = y + 1 - s / 2; } }
        row[q] = s; const e = x + 1 < x1 ? D[i + 1] : 0, f = y + 1 < y1 ? D[i + n] : 0; if (d !== e) E.push(x + 1, y, x + 1, y + 1, d, e); if (d !== f) E.push(x, y + 1, x + 1, y + 1, d, f); if (x === x0 && d) E.push(x, y, x, y + 1, 0, d); if (y === y0 && d) E.push(x, y, x + 1, y, 0, d);
      }
      [up, row] = [row, up]; k += W; if (k > ROWS) { k = 0; yield; if (this.v.game.world.size !== n || w.district !== D) { this.dirty = true; return; } }
    }
    this.old = D.slice(); this.at = best; this.sorted = [...best.values()].sort((a, b) => b.tiles - a.tiles || a.id - b.id); this.stamp++; yield; this.lines(E);
  }
  /** Two bands of colour side by side, each on its own ground, with a pale line between them. */
  lines(E) {
    const w = this.v.game.world, m = E.length / 6, B = m * 2, pos = new Float32Array(B * 12), nor = new Float32Array(B * 8), col = new Float32Array(B * 12), side = new Float32Array(B * 4), idx = new Uint32Array(B * 6), Y = (x, y) => Math.max(w.elevation(x, y), w.seaLevel * HS - .09) + .05; let q = 0;
    for (let e = 0; e < E.length; e += 6) {
      const [ax, ay, bx, by, a, b] = E.slice(e, e + 6), up = ax === bx; for (const [d, s] of [[a, -1], [b, 1]]) { if (!d) continue; const c = tints.linear[d] || [.3, .3, .3], N = up ? [s, 0] : [0, s]; for (const [x, y, t] of [[ax, ay, 0], [bx, by, 0], [bx, by, 1], [ax, ay, 1]]) { pos.set([x, Y(x, y), y], q * 3); nor.set(N, q * 2); col.set(c, q * 3); side[q] = t; q++; } const o = q - 4, r = o / 4 * 6; idx.set([o, o + 1, o + 2, o, o + 2, o + 3], r); }
    }
    const g = new BufferGeometry(), set = (name, arr, k) => g.setAttribute(name, new BufferAttribute(arr.slice(0, q * k), k)); set('position', pos, 3); set('aN', nor, 2); set('aC', col, 3); set('aS', side, 1); g.setIndex(new BufferAttribute(idx.slice(0, q / 4 * 6), 1)); this.mesh.geometry.dispose(); this.mesh.geometry = g; this.count = q;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); tints.ahead = null; }
}
export function create(view) { return view.scene ? new Part(view) : null; }
