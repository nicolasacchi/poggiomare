// Small procedural modelling kit. Everything in the city is made with it: no external assets.
// Vertex layout (shared by every model so all of them fit in one BatchedMesh):
//   position f32x3, normal i8x4n, uv f32x2, aCol u8x4n (sRGB + material id), aAcc u8x4n (sRGB accent + style)
import { HEIGHT_SCALE as HS } from '../core/constants.js';
import { BufferGeometry, BufferAttribute, Box3, Vector3, Sphere } from 'three';

export const M = {
  MATTE: 0, FACADE: 1, TILES: 2, METAL: 3, LAMP: 4, LEAF: 5, EVERGREEN: 6, POOL: 7, BEACON: 8, SOLAR: 9,
  STONE: 10, GLOW: 11, RIBBED: 12, TINT: 13, NEON: 14, GRASS: 15, PAVE: 16, GLASS: 17, PLASTER: 18,
};
export const W = {
  SHUTTER: 0, ARCH: 1, STRIP: 2, CURTAIN: 3, SHOP: 4, FACTORY: 5, SMALL: 6, BALCONY: 7, ORGANIC: 8, PORTHOLE: 9, ARCADE: 10, DOOR: 11, GATE: 12, BARS: 13,
};

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.pick = a => a[(f() * a.length) | 0];
  f.range = (a, b) => a + f() * (b - a);
  f.chance = p => f() < p;
  f.fork = () => rng(f() * 1e9 | 0); // for details some levels of detail skip: the main sequence stays the same
  return f;
}

const V = (x, y, z) => [x, y, z];
export class Builder {
  // lod 0 = full detail, 1 = no small trims, 2 = silhouette only: anything smaller than a few pixels from afar is dropped
  constructor(lod = 0) {
    this.lod = lod === true ? 0 : lod === false ? 1 : lod; this.hi = this.lod === 0; this.far = this.lod === 2; this.p = []; this.n = []; this.t = []; this.c = []; this.a = []; this.i = [];
    this.st = []; this.tx = 0; this.ty = 0; this.tz = 0; this.rc = 1; this.rs = 0; this.sc = 1;
  }
  // transform stack: translation, rotation about Y, uniform scale
  push(x = 0, y = 0, z = 0, rot = 0, s = 1) {
    this.st.push([this.tx, this.ty, this.tz, this.rc, this.rs, this.sc]);
    const [nx, ny, nz] = this._x(x, y, z);
    const c = Math.cos(rot), q = Math.sin(rot), oc = this.rc, os = this.rs;
    this.tx = nx; this.ty = ny; this.tz = nz; this.rc = oc * c - os * q; this.rs = os * c + oc * q; this.sc *= s;
    return this;
  }
  pop() { [this.tx, this.ty, this.tz, this.rc, this.rs, this.sc] = this.st.pop(); return this; }
  at(x, y, z, rot, fn, s = 1) { this.push(x, y, z, rot, s); fn(this); this.pop(); return this; }
  _x(x, y, z) { x *= this.sc; y *= this.sc; z *= this.sc; return [x * this.rc + z * this.rs + this.tx, y + this.ty, -x * this.rs + z * this.rc + this.tz]; }
  vert(x, y, z, nx, ny, nz, u, v, col, mat, acc, style) {
    const q = this._x(x, y, z);
    this.p.push(q[0], q[1], q[2]);
    this.n.push(nx * this.rc + nz * this.rs, ny, -nx * this.rs + nz * this.rc);
    this.t.push(u, v);
    this.c.push(col >> 16 & 255, col >> 8 & 255, col & 255, mat);
    this.a.push(acc >> 16 & 255, acc >> 8 & 255, acc & 255, style);
    return this.p.length / 3 - 1;
  }
  // counter-clockwise quad seen from outside
  quad(a, b, c, d, col, o = {}) {
    if (this.far && small(a, b, c, d, this.sc)) return this;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) { const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; l = Math.hypot(nx, ny, nz) || 1; }
    nx /= l; ny /= l; nz /= l;
    const m = o.mat ?? 0, ac = o.acc ?? col, s = o.style ?? 0;
    const uw = o.uv ? o.uv[0] : Math.hypot(ux, uy, uz), vh = o.uv ? o.uv[1] : Math.hypot(vx, vy, vz), u0 = o.u0 || 0, v0 = o.v0 || 0;
    const i = this.vert(...a, nx, ny, nz, u0, v0, col, m, ac, s);
    this.vert(...b, nx, ny, nz, u0 + uw, v0, col, m, ac, s);
    this.vert(...c, nx, ny, nz, u0 + uw, v0 + vh, col, m, ac, s);
    this.vert(...d, nx, ny, nz, u0, v0 + vh, col, m, ac, s);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  tri(a, b, c, col, o = {}) {
    if (this.far && small(a, b, c, a, this.sc)) return this;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const m = o.mat ?? 0, ac = o.acc ?? col, s = o.style ?? 0;
    const i = this.vert(...a, nx, ny, nz, 0, 0, col, m, ac, s);
    this.vert(...b, nx, ny, nz, Math.hypot(ux, uy, uz), 0, col, m, ac, s);
    this.vert(...c, nx, ny, nz, 0, Math.hypot(vx, vy, vz), col, m, ac, s);
    this.i.push(i, i + 1, i + 2);
    return this;
  }
  // box: x,z centre, y bottom. o.top = colour of the top, o.noTop
  box(x, y, z, w, h, d, col, o = {}) {
    if (this.far) { const m = this.sc * Math.max(Math.min(w, d), h), q = this.sc * Math.max(w, h, d); if (q < .16 || m < .035) return this; }
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h;
    this.quad(V(a, y, f), V(b, y, f), V(b, t, f), V(a, t, f), col, o);
    this.quad(V(b, y, e), V(a, y, e), V(a, t, e), V(b, t, e), col, o);
    this.quad(V(b, y, f), V(b, y, e), V(b, t, e), V(b, t, f), col, o);
    this.quad(V(a, y, e), V(a, y, f), V(a, t, f), V(a, t, e), col, o);
    if (!o.noTop) this.quad(V(a, t, f), V(b, t, f), V(b, t, e), V(a, t, e), o.top ?? col, { mat: o.topMat ?? (o.mat === M.FACADE ? 0 : o.mat ?? 0), acc: o.acc });
    if (o.bottom) this.quad(V(a, y, e), V(b, y, e), V(b, y, f), V(a, y, f), col, { mat: 0 });
    return this;
  }
  // walls with a procedural window grid. cw/ch = cell size
  block(x, y, z, w, h, d, col, o = {}) {
    const cw = o.cw ?? 0.17, ch = o.ch ?? 0.2, st = o.style ?? W.SHUTTER, acc = o.acc ?? 0x4f7a6a;
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h;
    const nw = Math.max(1, Math.round(w / cw)), nd = Math.max(1, Math.round(d / cw)), nh = Math.max(1, Math.round(h / ch));
    const q = n => ({ mat: M.FACADE, acc, style: st, uv: [n, nh] });
    const side = o.side ? { mat: o.sideMat ?? M.PLASTER, acc, style: 0 } : null;
    this.quad(V(a, y, f), V(b, y, f), V(b, t, f), V(a, t, f), col, q(nw));
    this.quad(V(b, y, e), V(a, y, e), V(a, t, e), V(b, t, e), col, q(nw));
    this.quad(V(b, y, f), V(b, y, e), V(b, t, e), V(b, t, f), col, side || q(nd));
    this.quad(V(a, y, e), V(a, y, f), V(a, t, f), V(a, t, e), col, side || q(nd));
    if (!o.noTop) this.quad(V(a, t, f), V(b, t, f), V(b, t, e), V(a, t, e), o.top ?? 0xcbb898, { mat: o.topMat ?? 0 });
    return this;
  }
  parapet(x, y, z, w, d, h, th, col) {
    if (this.far) return this;
    this.box(x, y, z - d / 2 + th / 2, w, h, th, col).box(x, y, z + d / 2 - th / 2, w, h, th, col);
    return this.box(x - w / 2 + th / 2, y, z, th, h, d - th * 2, col).box(x + w / 2 - th / 2, y, z, th, h, d - th * 2, col);
  }
  // gable roof, ridge along x (or z with axis:'z'); wall = gable infill colour
  gable(x, y, z, w, h, d, col, o = {}) {
    if (o.axis === 'z') { this.push(x, y, z, Math.PI / 2); this.gable(0, 0, 0, d, h, w, col, { ...o, axis: 'x' }); this.pop(); return this; }
    const v = o.over ?? 0.04, a = x - w / 2 - v, b = x + w / 2 + v, dy = h * v / (d / 2), e = z - d / 2 - v, f = z + d / 2 + v, lo = y - dy, t = y + h;
    const r = { mat: o.mat ?? M.TILES };
    this.quad(V(a, lo, f), V(b, lo, f), V(b, t, z), V(a, t, z), col, r).quad(V(b, lo, e), V(a, lo, e), V(a, t, z), V(b, t, z), col, r);
    const wc = o.wall ?? 0xead9b8, ga = x - w / 2, gb = x + w / 2;
    this.tri(V(gb, y, z + d / 2), V(gb, y, z - d / 2), V(gb, t, z), wc, { mat: o.wallMat ?? M.PLASTER }).tri(V(ga, y, z - d / 2), V(ga, y, z + d / 2), V(ga, t, z), wc, { mat: o.wallMat ?? M.PLASTER });
    if (this.hi) { // eaves thickness
      const k = 0.022, tc = o.trim ?? 0x8c5a3c;
      this.quad(V(a, lo - k, f), V(b, lo - k, f), V(b, lo, f), V(a, lo, f), tc).quad(V(b, lo - k, e), V(a, lo - k, e), V(a, lo, e), V(b, lo, e), tc);
      this.quad(V(b, lo - k, f), V(b, t - k, z), V(b, t, z), V(b, lo, f), tc).quad(V(b, t - k, z), V(b, lo - k, e), V(b, lo, e), V(b, t, z), tc);
      this.quad(V(a, t - k, z), V(a, lo - k, f), V(a, lo, f), V(a, t, z), tc).quad(V(a, lo - k, e), V(a, t - k, z), V(a, t, z), V(a, lo, e), tc);
    }
    return this;
  }
  // hip roof; o.ridge = ridge length (0 = pyramid)
  hip(x, y, z, w, h, d, col, o = {}) {
    const v = o.over ?? 0.04, a = x - w / 2 - v, b = x + w / 2 + v, e = z - d / 2 - v, f = z + d / 2 + v, t = y + h, r = { mat: o.mat ?? M.TILES };
    const lx = w >= d; const rl = o.ridge ?? Math.abs(w - d), rx = lx ? rl / 2 : 0, rz = lx ? 0 : rl / 2;
    const p = V(x - rx, t, z - rz), q = V(x + rx, t, z + rz), p2 = V(x + rx, t, z - rz), q2 = V(x - rx, t, z + rz);
    if (this.hi) this.box(x, y - 0.022, z, w + 2 * v, 0.022, d + 2 * v, o.trim ?? 0x8c5a3c, { noTop: true });
    this.quad(V(a, y, f), V(b, y, f), lx ? q : q, lx ? p : q2, col, r); this.quad(V(b, y, e), V(a, y, e), p, p2, col, r);
    this.quad(V(b, y, f), V(b, y, e), p2, q, col, r); this.quad(V(a, y, e), V(a, y, f), lx ? p : q2, p, col, r);
    return this;
  }
  shed(x, y, z, w, h, d, col, o = {}) { // slope rising toward -z
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, wc = o.wall ?? col;
    this.quad(V(a, y, f), V(b, y, f), V(b, y + h, e), V(a, y + h, e), col, { mat: o.mat ?? M.TILES });
    this.quad(V(b, y, e), V(a, y, e), V(a, y + h, e), V(b, y + h, e), o.back ?? wc, { mat: o.backMat ?? 0, acc: o.backAcc ?? 0, style: o.backStyle ?? 0, uv: o.backUv });
    this.tri(V(b, y, f), V(b, y, e), V(b, y + h, e), wc).tri(V(a, y, e), V(a, y, f), V(a, y + h, e), wc);
    return this;
  }
  // surface of revolution: profile [[r,y],...] bottom to top
  lathe(x, y, z, prof, seg, col, o = {}) {
    if (this.far) { let r = 0; for (const q of prof) r = Math.max(r, q[0]); if (r * this.sc < .045 && (prof[prof.length - 1][1] - prof[0][1]) * this.sc < .5) return this; if (prof.length > 5 && !o.cols && !o.mats) prof = prof.filter((_, k) => k % 2 === 0 || k === prof.length - 1); }
    const sg = this.seg(seg), a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, sx = o.sx ?? 1, sz = o.sz ?? 1;
    const smooth = o.smooth ?? true, vlen = o.uv ? o.uv[1] : 1, ulen = o.uv ? o.uv[0] : 6;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; let ny = r0 - r1, nr = y1 - y0; const l = Math.hypot(ny, nr) || 1; ny /= l; nr /= l;
      const c = o.cols ? o.cols[k] : col, m = o.mats ? o.mats[k] : o.mat ?? 0, ac = o.acc ?? c, s = o.style ?? 0;
      const va = o.uv ? vlen * k / (prof.length - 1) : y0, vb = o.uv ? vlen * (k + 1) / (prof.length - 1) : y1;
      let pi = -1, pj = -1;
      for (let j = 0; j <= sg; j++) {
        const t = a0 + (a1 - a0) * j / sg;
        const put = (tt, q) => {
          const cs = Math.cos(tt), sn = Math.sin(tt), cn = Math.cos(q), snn = Math.sin(q);
          const i0 = this.vert(x + cs * r0 * sx, y + y0, z + sn * r0 * sz, cn * nr, ny, snn * nr, ulen * j / sg, va, c, m, ac, s);
          this.vert(x + cs * r1 * sx, y + y1, z + sn * r1 * sz, cn * nr, ny, snn * nr, ulen * j / sg, vb, c, m, ac, s);
          return i0;
        };
        if (smooth) { const i0 = put(t, t); if (pi >= 0) this._strip(pi, i0); pi = i0; }
        else { const mid = t + (a1 - a0) / sg / 2; if (j > 0) { pj = put(t, t - (a1 - a0) / sg / 2); this._strip(pi, pj); } pi = put(t, mid); }
      }
    }
    return this;
  }
  seg(n) { return this.far ? Math.max(4, Math.ceil(n * .4)) : Math.max(5, this.hi ? n : Math.ceil(n * .6)); }
  _strip(a, b) { this.i.push(a, a + 1, b + 1, a, b + 1, b); }
  disc(x, y, z, r, seg, col, o = {}) {
    const sx = o.sx ?? 1, sz = o.sz ?? 1, m = o.mat ?? 0, sg = this.seg(seg); if (this.far && r * this.sc < .07) return this;
    const c = this.vert(x, y, z, 0, 1, 0, 0, 0, col, m, o.acc ?? col, o.style ?? 0);
    let pr = -1;
    for (let j = 0; j <= sg; j++) {
      const t = Math.PI * 2 * j / sg, i = this.vert(x + Math.cos(t) * r * sx, y, z + Math.sin(t) * r * sz, 0, 1, 0, Math.cos(t) * r, Math.sin(t) * r, col, m, o.acc ?? col, o.style ?? 0);
      if (pr >= 0) this.i.push(c, i, pr); pr = i;
    }
    return this;
  }
  cyl(x, y, z, r0, r1, h, seg, col, o = {}) {
    this.lathe(x, y, z, [[r0, 0], [r1, h]], seg, col, o);
    if (!o.noTop && r1 > 0.003) this.disc(x, y + h, z, r1, seg, o.top ?? col, { mat: o.topMat ?? 0, sx: o.sx, sz: o.sz });
    return this;
  }
  dome(x, y, z, r, h, seg, col, o = {}) {
    const n = this.hi ? 5 : this.far ? 2 : 3, pr = []; for (let k = 0; k <= n; k++) { const t = Math.PI / 2 * k / n; pr.push([Math.cos(t) * r, Math.sin(t) * h]); }
    return this.lathe(x, y, z, pr, seg, col, o);
  }
  blob(x, y, z, r, h, seg, col, o = {}) { // closed rounded volume, y = bottom
    if (this.far && Math.max(r, h) * this.sc < .13) return this;
    // from afar a crown needs its shoulder more than its underside, which nobody sees: with evenly spaced rings it turned into a flat hexagon
    if (this.far) return this.lathe(x, y, z, [[r * .95, h * .2], [r * .80, h * .70], [0, h]], Math.min(seg, 6), col, o); if (!this.hi) return this.lathe(x, y, z, [[r * .84, h * .12], [r, h * .45], [r * .64, h * .85], [0, h]], Math.min(seg, 9), col, o);
    const n = Math.max(4, o.rings ?? 4), pr = []; for (let k = 0; k <= n; k++) { const t = Math.PI * k / n; pr.push([Math.sin(t) * r, h / 2 - Math.cos(t) * h / 2]); }
    return this.lathe(x, y, z, pr, seg, col, o);
  }
  // beam between two points
  beam(a, b, r, col, o = {}) {
    if (this.far && r * this.sc < .02) return this;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1; const d = [dx / l, dy / l, dz / l];
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const sl = Math.hypot(...s); s = s.map(v => v / sl * r);
    const q = [(s[1] * d[2] - s[2] * d[1]), (s[2] * d[0] - s[0] * d[2]), (s[0] * d[1] - s[1] * d[0])];
    const c = (p, i, j) => [p[0] + s[0] * i + q[0] * j, p[1] + s[1] * i + q[1] * j, p[2] + s[2] * i + q[2] * j];
    const S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const [i, j] = S[k], [m, n] = S[(k + 1) % 4]; this.quad(c(a, i, j), c(a, m, n), c(b, m, n), c(b, i, j), col, o); }
    if (o.caps) { this.quad(c(a, -1, -1), c(a, -1, 1), c(a, 1, 1), c(a, 1, -1), col, o); this.quad(c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1), col, o); }
    return this;
  }
  // extrude an xz polygon (counter-clockwise seen from above => outward walls)
  prism(pts, y, h, col, o = {}) {
    const n = pts.length; let ar = 0; for (let i = 0; i < n; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % n]; ar += a * d - c * b; }
    if (ar > 0) pts = pts.slice().reverse();
    const cw = o.cw, ch = o.ch;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.quad(V(a[0], y, a[1]), V(b[0], y, b[1]), V(b[0], y + h, b[1]), V(a[0], y + h, a[1]), col, cw ? { mat: M.FACADE, acc: o.acc, style: o.style, uv: [Math.max(1, Math.round(L / cw)), Math.max(1, Math.round(h / ch))] } : { mat: o.mat, acc: o.acc, style: o.style });
    }
    if (!o.noTop) { const t = o.top ?? col; for (let i = 1; i < n - 1; i++) this.tri(V(pts[0][0], y + h, pts[0][1]), V(pts[i][0], y + h, pts[i][1]), V(pts[i + 1][0], y + h, pts[i + 1][1]), t, { mat: o.topMat ?? 0 }); }
    return this;
  }
  // remembers where smoke (kind 0) or steam (kind 1) comes out
  smokeAt(x, y, z, r, kind = 0) { const q = this._x(x, y, z); (this.smoke ??= []).push([q[0], q[1], q[2], r * this.sc, kind]); return this; }
  get tris() { return this.i.length / 3; }
  /** above: for what is drawn in map coordinates, a function (x, y, z) => height above the ground; wind, lamps and shade need it. */
  geometry(above = null) { const it = this.geometrySteps(above); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
  /** The same a little at a time: a patch of a dense town has a hundred thousand corners. */
  *geometrySteps(above = null) {
    const g = new BufferGeometry(), { p, n, c, a, t, i: I } = this, nv = p.length / 3, PART = 12000, pos = new Float32Array(nv * 3), n8 = new Int8Array(nv * 4), c8 = new Uint8Array(c.length), a8 = new Uint8Array(a.length), uv = new Float32Array(t.length), idx = new Uint32Array(I.length), h = above && new Float32Array(nv), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k] = p[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; n8[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, n[i * 3 + k])) * 127); } if (h) h[i] = above(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); if (i % PART === PART - 1) yield;
    }
    for (const [to, from] of [[c8, c], [a8, a], [uv, t], [idx, I]]) for (let i = 0; i < from.length; i++) { to[i] = from[i]; if (i % 60000 === 59999) yield; }
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(n8, 4, true)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('aCol', new BufferAttribute(c8, 4, true)); g.setAttribute('aAcc', new BufferAttribute(a8, 4, true)); g.setIndex(new BufferAttribute(idx, 1)); if (h) g.setAttribute('aG', new BufferAttribute(h, 1));
    const bb = nv ? new Box3(new Vector3(...lo), new Vector3(...hi)) : new Box3(new Vector3(), new Vector3());
    g.userData.smoke = this.smoke || null; g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new Sphere());
    return g;
  }
}
const _v = new Vector3();
/** Height of the bare ground at a point of the map, without allocating anything. */
export function groundAt(w, x, z) { const m = w.size + 1, H = w.height, X = Math.max(w.x0, Math.min(w.x1 - 1, x | 0)), Z = Math.max(w.y0, Math.min(w.y1 - 1, z | 0)), u = Math.max(0, Math.min(1, x - X)), v = Math.max(0, Math.min(1, z - Z)), i = Z * m + X; return ((H[i] * (1 - u) + H[i + 1] * u) * (1 - v) + (H[i + m] * (1 - u) + H[i + m + 1] * u) * v) * HS; }
/** Nothing to see, but with the attributes of the real thing: three.js picks a shader by them, and the shaders are compiled before the shapes exist. */
export function blankGeometry() { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(9), 3)); g.setIndex([0, 1, 2]); g.boundingSphere = new Sphere(); return g; }
// true when a face is too small to matter from afar
function small(a, b, c, d, k) { const p = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), q = Math.hypot(d[0] - b[0], d[1] - b[1], d[2] - b[2]); return Math.max(p, q) * k < .15; }
export function shade(c, f) { const k = v => Math.max(0, Math.min(255, Math.round(v * f))); return k(c >> 16 & 255) << 16 | k(c >> 8 & 255) << 8 | k(c & 255); }
export function mixc(a, b, t) { const k = s => Math.round((a >> s & 255) * (1 - t) + (b >> s & 255) * t); return k(16) << 16 | k(8) << 8 | k(0); }
