// The pieces of the model in the film of a city: a dozen small shapes, each stretched to the lot and the height of what it stands for. Pure geometry.
//   position  x, z in -.5 .. .5 of the lot, y: share of the height
//   aUp       what is added to y whatever the height: a roof does not grow with the house (units, times the width of the lot)
//   aTone     0 wall (it has windows), 1 roof, 2 the third colour, 3 what glows at night, 4 wall without windows, 5 blades that turn, 6 leaves
import { InstancedBufferGeometry, BufferAttribute, Sphere, Vector3 } from 'three';

class Piece {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.i = []; }
  /** Four corners in order, each [x, share, z, up]. */
  quad(a, b, c, d, tone) { const e = (p, q) => [q[0] - p[0], q[1] + (q[3] || 0) - p[1] - (p[3] || 0), q[2] - p[2]], u = e(a, b), v = e(a, d), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, k = this.p.length / 3; for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.u.push(q[3] || 0); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.t.push(tone); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this; }
  tri(a, b, c, tone) { return this.quad(a, b, c, c, tone); }
  /** A box between two heights: y0, y1 shares; up0, up1 what is added. */
  box(x, z, w, d, y0, y1, up0 = 0, up1 = 0, tone = 0, top = 1, tw = w, td = d) {
    const c = (sx, sz, hi) => [x + sx * (hi ? tw : w) / 2, hi ? y1 : y0, z + sz * (hi ? td : d) / 2, hi ? up1 : up0], A = [c(-1, 1), c(1, 1), c(1, -1), c(-1, -1)], B = [c(-1, 1, 1), c(1, 1, 1), c(1, -1, 1), c(-1, -1, 1)]; for (let k = 0; k < 4; k++) this.quad(A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k], tone); if (top !== null) this.quad(B[0], B[1], B[2], B[3], top); return this;
  }
  /** Two slopes and two gables; the ridge goes along x. */
  gable(x, z, w, d, y, up, rise, tone = 1, wall = 4) { const a = w / 2, b = d / 2, e = .05, q = (sx, sz, h, m = 0) => [x + sx * (a + (m ? e : 0)), y, z + sz * (b + (m ? e : 0)), up + h]; this.quad(q(-1, 1, -.02, 1), q(1, 1, -.02, 1), [x + a + e, y, z, up + rise], [x - a - e, y, z, up + rise], tone); this.quad(q(1, -1, -.02, 1), q(-1, -1, -.02, 1), [x - a - e, y, z, up + rise], [x + a + e, y, z, up + rise], tone); this.tri(q(1, 1, 0), q(1, -1, 0), [x + a, y, z, up + rise * .92], wall); this.tri(q(-1, -1, 0), q(-1, 1, 0), [x - a, y, z, up + rise * .92], wall); return this; }
  /** n sides, from radius r0 to r1. */
  drum(x, z, r0, r1, y0, y1, up0, up1, n = 8, tone = 4, top = 1) { const c = (k, r, y, u) => [x + Math.cos(k / n * 6.2832) * r, y, z - Math.sin(k / n * 6.2832) * r, u]; for (let k = 0; k < n; k++) { this.quad(c(k, r0, y0, up0), c(k + 1, r0, y0, up0), c(k + 1, r1, y1, up1), c(k, r1, y1, up1), tone); if (top !== null && r1 > .001) this.tri(c(k, r1, y1, up1), c(k + 1, r1, y1, up1), [x, y1, z, up1], top); } return this; }
  dome(x, z, r, y, up, high, n = 8, tone = 1) { const m = 3; for (let j = 0; j < m; j++) { const a = j / m * 1.5708, b = (j + 1) / m * 1.5708; this.drum(x, z, r * Math.cos(a), r * Math.cos(b), y, y, up + high * Math.sin(a), up + high * Math.sin(b), n, tone, null); } return this; }
  geometry() { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('aUp', new BufferAttribute(new Float32Array(this.u), 1)); g.setAttribute('aTone', new BufferAttribute(new Float32Array(this.t), 1)); g.setIndex(this.i); g.boundingSphere = new Sphere(new Vector3(), 1e6); return g; }
}
const P = () => new Piece();
/** Name -> geometry. The tree is apart: it has no lot. */
export const SHAPES = {
  house: () => P().box(0, 0, .66, .54, 0, 1, 0, 0, 0, null).gable(0, 0, .66, .54, 1, 0, .2).box(.17, -.1, .08, .08, 1, 1, .08, .27, 4).geometry(),
  block: () => P().box(0, 0, .8, .72, 0, 1).box(0, 0, .86, .78, 1, 1, -.05, .02, 4).box(.12, .05, .26, .24, 1, 1, .02, .13, 4).geometry(),
  shop: () => P().box(0, -.05, .84, .62, 0, 1).box(0, .3, .78, .14, 1, 1, -.2, -.15, 2, 2).box(-.2, -.15, .22, .18, 1, 1, 0, .1, 4).geometry(),
  tower: () => P().box(0, 0, .86, .86, 0, .16).box(0, 0, .68, .68, .16, .94, 0, 0, 0).box(0, 0, .5, .5, .94, 1, 0, .02, 0, 2).box(.1, .1, .03, .03, 1, 1, 0, .3, 4, 4).geometry(),
  works: () => { const g = P().box(0, 0, .86, .74, 0, 1, 0, 0, 0, null); for (let k = 0; k < 3; k++) { const a = -.43 + k * .2867, b = a + .2867; g.quad([a, 1, .37, 0], [b, 1, .37, 0], [b, 1, -.37, 0], [a, 1, -.37, 0], 1).quad([a, 1, .37, .16], [b, 1, .37, 0], [b, 1, -.37, 0], [a, 1, -.37, .16], 1).quad([a, 1, -.37, 0], [a, 1, .37, 0], [a, 1, .37, .16], [a, 1, -.37, .16], 3).tri([a, 1, .37, 0], [b, 1, .37, 0], [a, 1, .37, .16], 4).tri([b, 1, -.37, 0], [a, 1, -.37, 0], [a, 1, -.37, .16], 4); } return g.drum(.34, -.27, .055, .04, 0, 1, 0, .55, 7, 2).geometry(); },
  civic: () => P().box(0, 0, .82, .66, 0, .8).gable(0, 0, .82, .66, .8, 0, .12, 1).box(0, .37, .4, .06, 0, .66, 0, 0, 2, 2).drum(0, 0, .11, .11, .8, 1, .06, .1, 8, 4).dome(0, 0, .13, 1, .1, .13, 8, 2).geometry(),
  plant: () => P().box(-.12, .1, .6, .56, 0, .5).box(-.12, .1, .3, .3, .5, .5, 0, .14, 4).drum(.3, -.24, .1, .075, 0, 1, 0, 0, 9, 2, 1).drum(.3, .1, .1, .075, 0, .92, 0, 0, 9, 2, 1).geometry(),
  tank: () => P().box(0, 0, .86, .86, 0, 0, 0, .05, 4, 4).drum(-.12, -.1, .24, .24, 0, .8, 0, 0, 12, 4, null).dome(-.12, -.1, .24, .8, 0, .1, 12).box(.27, .22, .24, .3, 0, .6, 0, 0, 0).geometry(),
  mill: () => { const g = P().drum(0, 0, .035, .02, 0, 1, 0, 0, 6, 4).box(0, .02, .05, .1, 1, 1, -.03, .03, 4, 4); for (let k = 0; k < 3; k++) { const a = k * 2.0944, c = Math.cos(a), s = Math.sin(a), q = (r, w) => [c * r - s * w, 1, .075, s * r + c * w]; g.quad(q(.02, -.02), q(.42, -.008), q(.42, .008), q(.02, .035), 5); } return g.geometry(); },
  solar: () => { const g = P().box(0, 0, .94, .94, 0, 0, 0, .02, 4, 4); for (let k = 0; k < 3; k++) { const z = -.3 + k * .3; g.quad([-.42, 0, z + .12, .05], [.42, 0, z + .12, .05], [.42, 0, z - .1, .19], [-.42, 0, z - .1, .19], 2); } return g.geometry(); },
  park: () => { const g = P().box(0, 0, .96, .96, 0, 0, 0, .025, 4, 1).box(0, 0, .22, .92, 0, 0, .02, .035, 2, 2).box(0, 0, .92, .2, 0, 0, .02, .036, 2, 2).drum(0, 0, .15, .13, 0, 0, .02, .09, 8, 4, 2); for (const [x, z, r] of [[-.31, -.3, .13], [.3, -.32, .11], [.33, .27, .13], [-.27, .33, .1], [-.36, .02, .07], [.16, .36, .07]]) g.drum(x, z, r * .75, r, 0, 0, .04, .14, 6, 6, null).drum(x, z, r, 0, 0, 0, .14, .14 + r * 1.9, 6, 6, null); return g.geometry(); },
  great: () => P().box(0, 0, .94, .94, 0, .34).box(0, 0, .68, .68, .34, .67).box(0, 0, .42, .42, .67, 1).dome(0, 0, .16, 1, 0, .16, 10, 2).geometry(),
  slab: () => P().box(0, 0, 1, 1, 0, 1, -.3, 0, 4, 1).geometry(),
};
/** Three heads of leaves and no trunk: seen from afar a wood is all roof. Two trees in one: the first `near` corners for who is close, the others, much lighter, for a whole wood (drawRange). */
export const TREE = () => {
  const g = P(), a = [[-.2, -.17, .26, 1], [.22, .1, .23, .82], [-.08, .27, .2, .7]], ring = (n, x, z, r, y, k) => [x + Math.cos(k / n * 6.2832) * r, y, z - Math.sin(k / n * 6.2832) * r, 0]; let near = 0;
  for (const [n, low] of [[6, true], [4, false]]) { for (const [x, z, r, h] of a) for (let k = 0; k < n; k++) { const q = low ? .36 * h : .12, A = ring(n, x, z, low ? r : r * 1.12, q, k), B = ring(n, x, z, low ? r : r * 1.12, q, k + 1), e = g.i.length; g.quad(A, B, [x, h, z, 0], [x, h, z, 0], 0); if (low) g.quad(ring(n, x, z, r * .55, 0, k), ring(n, x, z, r * .55, 0, k + 1), B, A, 0); g.i.splice(e + 3, 3); } if (low) near = g.i.length; }
  const o = g.geometry(); o.userData.near = near; o.userData.all = g.i.length; return o;
};
