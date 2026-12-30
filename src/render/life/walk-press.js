// D - Scendere in strada: a printing press for small shapes. A wall has the same window a hundred times: it is made once, without the faces nobody can see because they lean on the wall, and stamped into plain
// arrays, which costs a tenth of building each one with the Builder. Pure but for the BufferGeometry at the end.
import { BufferGeometry, BufferAttribute, Box3, Vector3, Sphere } from 'three';
import { Builder } from '../builder.js';

const round8 = v => Math.round(Math.max(-1, Math.min(1, v)) * 127);
/** The shape in b as plain arrays. flat: leave out the faces that lean on the wall, which look to -z from z = 0. */
export function plate(b, flat = false) {
  const { p, n, c, a, t } = b, I = []; for (let k = 0; k < b.i.length; k += 3) { const q = b.i[k]; if (flat && n[q * 3 + 2] < -.99 && p[q * 3 + 2] < .0006) continue; I.push(b.i[k], b.i[k + 1], b.i[k + 2]); }
  const at = new Int32Array(p.length / 3).fill(-1), keep = []; for (let k = 0; k < I.length; k++) { const q = I[k]; if (at[q] < 0) { at[q] = keep.length; keep.push(q); } I[k] = at[q]; }
  const N = keep.length, o = { N, p: new Float32Array(N * 3), n: new Float32Array(N * 3), c: new Uint8Array(N * 4), a: new Uint8Array(N * 4), t: new Float32Array(N * 2), i: Uint32Array.from(I) }; keep.forEach((q, k) => { for (let e = 0; e < 3; e++) { o.p[k * 3 + e] = p[q * 3 + e]; o.n[k * 3 + e] = n[q * 3 + e]; } for (let e = 0; e < 4; e++) { o.c[k * 4 + e] = c[q * 4 + e]; o.a[k * 4 + e] = a[q * 4 + e]; } o.t[k * 2] = t[q * 2]; o.t[k * 2 + 1] = t[q * 2 + 1]; }); return o;
}
export class Press {
  constructor() { this.nv = this.ni = 0; this.book = new Map(); this.room(6000, 9000); }
  room(v, i) {
    if (!this.p || v > this.p.length / 3) { const m = Math.max(v, this.p ? this.p.length / 3 * 2 : 0), g = (T, k, o) => { const a = new T(m * k); if (o) a.set(o); return a; }; this.p = g(Float32Array, 3, this.p); this.n = g(Int8Array, 4, this.n); this.c = g(Uint8Array, 4, this.c); this.a = g(Uint8Array, 4, this.a); this.t = g(Float32Array, 2, this.t); }
    if (!this.i || i > this.i.length) { const a = new Uint32Array(Math.max(i, (this.i?.length || 0) * 2)); if (this.i) a.set(this.i); this.i = a; }
  }
  /** The plate called key, made by draw(builder) the first time. */
  plate(key, draw) { let q = this.book.get(key); if (!q) { const b = new Builder(0); draw(b); this.book.set(key, q = plate(b, true)); } return q; }
  /** One print, turned like the Builder turns: x to the right of who looks at the wall. */
  put(q, X, Y, Z, yaw = 0) {
    const N = q.N; if (!N) return; this.room(this.nv + N, this.ni + q.i.length); const c = Math.cos(yaw), s = Math.sin(yaw), { p, n } = this, P = q.p, Q = q.n; let k = this.nv * 3, e = this.nv * 4; this.c.set(q.c, e); this.a.set(q.a, e); this.t.set(q.t, this.nv * 2);
    for (let j = 0; j < N * 3; j += 3, k += 3, e += 4) { const x = P[j], z = P[j + 2], u = Q[j], w = Q[j + 2]; p[k] = x * c + z * s + X; p[k + 1] = P[j + 1] + Y; p[k + 2] = z * c - x * s + Z; n[e] = round8(u * c + w * s); n[e + 1] = round8(Q[j + 1]); n[e + 2] = round8(w * c - u * s); }
    const I = this.i, J = q.i, o = this.nv; for (let j = 0, m = this.ni; j < J.length; j++, m++) I[m] = J[j] + o; this.nv += N; this.ni += J.length;
  }
  /** A pane of walk-rooms.js: the numbers of this window go in the whole part of its place in the drawing, that of its room in the last byte of its colour. */
  glass(q, X, Y, Z, yaw, du, dv, room) { const o = this.nv; this.put(q, X, Y, Z, yaw); const { t, c } = this, v = Math.round(room * 255); for (let k = o; k < this.nv; k++) { t[k * 2] += du; t[k * 2 + 1] += dv; c[k * 4 + 2] = v; } }
  /** What was printed, with what is still in b; aG is the height over y0. */
  geometry(b, y0) {
    if (b?.i.length) this.put(plate(b), 0, 0, 0); if (!this.ni) return null; const n = this.nv, g = new BufferGeometry(), p = this.p.slice(0, n * 3), h = new Float32Array(n), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { const v = p[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } h[i] = p[i * 3 + 1] - y0; }
    g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('normal', new BufferAttribute(this.n.slice(0, n * 4), 4, true)); g.setAttribute('uv', new BufferAttribute(this.t.slice(0, n * 2), 2)); g.setAttribute('aCol', new BufferAttribute(this.c.slice(0, n * 4), 4, true)); g.setAttribute('aAcc', new BufferAttribute(this.a.slice(0, n * 4), 4, true)); g.setAttribute('aG', new BufferAttribute(h, 1)); g.setIndex(new BufferAttribute(n < 65536 ? Uint16Array.from(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni), 1)); g.boundingBox = new Box3(new Vector3(...lo), new Vector3(...hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere()); return g;
  }
}
