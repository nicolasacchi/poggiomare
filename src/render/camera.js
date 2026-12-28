// Orbiting perspective rig: smoothed targets, glide after a pan, zoom towards the pointer, soft bounds.
import { PerspectiveCamera, Vector3 } from 'three';
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
export class Rig {
  constructor(size, heightAt) { this.cam = new PerspectiveCamera(30, 1, .5, 900); this.heightAt = heightAt; this.w = this.h = 1; this.vx = this.vz = 0; this.lastPan = 0; this.now = 0; this.calm = false; this.reset(size); }
  /** The known land has grown: the camera stays where it is, it may only go farther. */
  setBounds({ x0, y0, x1, y1 }) { this.b = { x0, y0, x1, y1 }; this.size = Math.min(WIDEST, Math.max(x1 - x0, y1 - y0)); }
  reset(size) { const b = typeof size === 'number' ? { x0: 0, y0: 0, x1: size, y1: size } : size; this.setBounds(b); size = this.size; const mx = (b.x0 + b.x1) / 2, mz = (b.y0 + b.y1) / 2; this.minD = 7; this.goal = { x: mx, z: mz, d: size * .62, yaw: Math.PI / 4, pitch: .86 }; this.cur = { ...this.goal }; this.ty = this.heightAt(mx, mz); this.shake = 0; this.vx = this.vz = 0; this.was = { ...this.goal }; this.speed = { x: 0, z: 0, d: 0, yaw: 0, pitch: 0 }; this.apply(); }
  /** Is the camera gliding, turning or shaking? */
  get busy() { const g = this.goal, c = this.cur; return !!(this.vx || this.vz || this.shake) || g.x !== c.x || g.z !== c.z || g.d !== c.d || g.yaw !== c.yaw || g.pitch !== c.pitch; }
  // the farthest look still has the map as its subject, on a tall screen as on a wide one
  get maxD() { const f = Math.tan(this.cam.fov * Math.PI / 360), a = this.cam.aspect; return this.size * Math.min(.80 / (f * a), Math.max(.46 / f, .50 / (f * a))); }
  /** Half of what the screen shows of the ground, along the screen and into it, less a margin that may be sea or table. */
  reach(d = this.goal.d) { const f = Math.tan(this.cam.fov * Math.PI / 360) * d, m = v => Math.min(this.size / 2, Math.max(0, v * .60 - .3)); const w = m(f * this.cam.aspect), h = m(f / Math.max(.5, Math.sin(this.goal.pitch))); return [Math.max(w, h * .6), Math.max(h, w * 1.2)]; }
  /** How far a point may not go: [x, z] past the border, for the place on the outer side of the screen when the camera looks at x, z. The farther one is from the
   * middle of the map, sideways or upwards on the screen, the more that side counts: so a tall screen reaches the left and right corners of a turned map, and still never fills with table. */
  _over(x, z, R) {
    const B = this.b, c = Math.cos(this.goal.yaw), s = Math.sin(this.goal.yaw), X = x - (B.x0 + B.x1) / 2, Z = z - (B.y0 + B.y1) / 2, u = X * c - Z * s, v = X * s + Z * c, a = cl(u * SIDE, -R[0], R[0]), b = cl(v * SIDE, -R[1], R[1]), p = x + a * c + b * s, q = z - a * s + b * c; _o[0] = p < B.x0 ? p - B.x0 : p > B.x1 ? p - B.x1 : 0; _o[1] = q < B.y0 ? q - B.y0 : q > B.y1 ? q - B.y1 : 0; return _o;
  }
  /** Brings the goal back over the map; what it was allowed before (ox, oz) it keeps. */
  _keep(ox = 0, oz = 0) { const g = this.goal, R = this.reach(); for (let k = 0; k < 24; k++) { const o = this._over(g.x, g.z, R), x = Math.sign(o[0]) * Math.max(0, Math.abs(o[0]) - ox), z = Math.sign(o[1]) * Math.max(0, Math.abs(o[1]) - oz); if (Math.abs(x) + Math.abs(z) < 1e-4) break; g.x -= x / (1 + SIDE); g.z -= z / (1 + SIDE); } g.x = cl(g.x, this.b.x0, this.b.x1); g.z = cl(g.z, this.b.y0, this.b.y1); }
  get dist() { return this.cur.d; } get tx() { return this.cur.x; } get tz() { return this.cur.z; }
  resize(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.fov = w < h ? 38 : 30; this.cam.updateProjectionMatrix(); if (this.goal.d > this.maxD) this._hold(); this.apply(); }
  perPx() { return 2 * this.cur.d * Math.tan(this.cam.fov * Math.PI / 360) / this.h; }
  // a jump to a border tile may stand closer to the edge than a drag may go: from there the map is not pulled away, one just cannot go further out
  _move(dx, dz) { const g = this.goal, o = this._over(g.x, g.z, this.reach()), a = Math.abs(o[0]), b = Math.abs(o[1]); g.x += dx; g.z += dz; this._keep(a, b); }
  _hold() { const g = this.goal; g.d = cl(g.d, this.minD, this.maxD); this._keep(); }
  pan(dx, dy) { const k = this.perPx(), c = Math.cos(this.cur.yaw), s = Math.sin(this.cur.yaw), a = -dx * k, b = -dy * k / Math.max(.45, Math.sin(this.cur.pitch)); const X = a * c + b * s, Z = -a * s + b * c; this._move(X, Z); const t = this.now - this.lastPan; if (t > 120) this.vx = this.vz = 0; const q = Math.max(8, Math.min(40, t || 16)); this.vx = this.vx * .55 + X / q * .45; this.vz = this.vz * .55 + Z / q * .45; this.lastPan = this.now; this.anim = null; }
  // ground point under a pixel, on the horizontal plane at the target height
  plane(cx, cy, st = this.goal) { const f = Math.tan(this.cam.fov * Math.PI / 360), nx = (cx / this.w * 2 - 1) * f * this.cam.aspect, ny = (1 - cy / this.h * 2) * f, sp = Math.sin(st.pitch), cp = Math.cos(st.pitch); const dy = -sp + ny * cp, fz = cp + ny * sp; if (dy > -.05) return null; const t = st.d * sp / -dy, lx = nx * t, lz = fz * t - st.d * cp, c = Math.cos(st.yaw), s = Math.sin(st.yaw); return [st.x + lx * c - lz * s, st.z - lx * s - lz * c]; }
  zoomBy(f, cx = this.w / 2, cy = this.h / 2) { const g = this.goal, a = this.plane(cx, cy); g.d = cl(g.d / f, this.minD, this.maxD); const b = this.plane(cx, cy); if (a && b) { g.x += a[0] - b[0]; g.z += a[1] - b[1]; } this._hold(); this.anim = null; if (Math.abs(Math.log(f)) > .06) for (const k of ['x', 'z', 'd']) this.was[k] = g[k]; /* a notch of the wheel is no speed */ }
  rotateBy(r) { this.goal.yaw += r; }
  tiltBy(r) { this.goal.pitch = cl(this.goal.pitch + r, .42, 1.45); }
  rotateStep(s) { const q = Math.PI / 2; this.goal.yaw = (Math.round((this.goal.yaw - Math.PI / 4) / q) + s) * q + Math.PI / 4; this.was.yaw = this.goal.yaw; /* a step is no speed: see ahead() */ }
  focus(x, z, { animate = true, dist } = {}) { this.goal.x = cl(x, this.b.x0, this.b.x1); this.goal.z = cl(z, this.b.y0, this.b.y1); if (dist) this.goal.d = cl(dist, this.minD, this.maxD); else if (this.goal.d > this.size * .6) this.goal.d = this.size * .4; this.vx = this.vz = 0; if (!animate) { Object.assign(this.cur, this.goal); Object.assign(this.was, this.goal); for (const k of AXES) this.speed[k] = 0; this.ty = this.heightAt(x, z); this.apply(); } }
  kick(a) { this.shake = Math.max(this.shake, a); }
  update(dt) {
    const ms = dt * 1000; this.now += ms; const g = this.goal, c = this.cur; if (!this.calm && this.now - this.lastPan > 24 && (this.vx || this.vz)) { const k = Math.exp(-dt * 6.5); this._move(this.vx * ms * k, this.vz * ms * k); this.vx *= k; this.vz *= k; if (Math.hypot(this.vx, this.vz) < 1e-5 * c.d) this.vx = this.vz = 0; }
    if (ms > 0) for (const k of AXES) { const v = (g[k] - this.was[k]) / ms, s = this.speed; s[k] = v || Math.abs(s[k]) > 1e-9 ? s[k] + (v - s[k]) * .3 : 0; this.was[k] = g[k]; }
    const e = 1 - Math.exp(-dt * PACE.x), r = 1 - Math.exp(-dt * PACE.d); let m = 0; for (const [k, s] of [['x', e], ['z', e], ['d', r], ['yaw', r], ['pitch', r]]) { const d = g[k] - c[k]; m = Math.max(m, Math.abs(d) / (k === 'yaw' || k === 'pitch' ? 1 : c.d)); c[k] += d * s; } if (m < 2e-5) /* a thirtieth of a pixel */ Object.assign(c, g);
    const ty = this.heightAt(c.x, c.z); this.ty += (ty - this.ty) * (1 - Math.exp(-dt * 5)); if (Math.abs(ty - this.ty) < 1e-3) this.ty = ty; /* a picture that stands still must stand quite still */ this.shake *= Math.exp(-dt * 1.1); if (this.shake < .002) this.shake = 0; this.apply(); return m;
  }
  /** Where the camera will be in t ms: it follows its goal, and the goal goes on at the pace it had lately, times g (0: it stops here and now). */
  ahead(t, g = 1) { const out = { ty: this.ty }; for (const k of AXES) { const r = PACE[k] / 1000, v = this.speed[k] * g, lag = v / r; out[k] = this.goal[k] + v * t - lag + (this.cur[k] - this.goal[k] + lag) * Math.exp(-r * t); } out.d = Math.max(this.minD * .8, out.d); out.pitch = cl(out.pitch, .35, 1.5); return out; }
  /** Puts another camera of the same kind where `p` says. */
  place(cam, p) { cam.fov = this.cam.fov; cam.aspect = this.cam.aspect; this._stand(cam, p, p.x, p.ty, p.z); return cam; }
  _stand(k, c, x, y, z) {
    const sp = Math.sin(c.pitch), cp = Math.cos(c.pitch); k.position.set(x + Math.sin(c.yaw) * cp * c.d, y + sp * c.d, z + Math.cos(c.yaw) * cp * c.d); k.lookAt(_t.set(x, y, z)); k.near = Math.max(.3, c.d * .12); k.far = c.d * 3 + this.size * 3; k.updateProjectionMatrix(); k.updateMatrixWorld(true);
  }
  apply() {
    const c = this.cur, k = this.cam; let x = c.x, y = this.ty, z = c.z; if (this.shake && !this.calm) { const t = this.now * .03, a = this.shake * c.d * .012; x += Math.sin(t * 1.7) * a; y += Math.sin(t * 2.3) * a * .6; z += Math.cos(t * 1.3) * a; }
    this._stand(k, c, x, y, z);
  }
}
/** The farthest look takes in a land of this side; of a wider one it shows a part, or houses would be dust and every picture would have to draw all there is. */
export const WIDEST = 192;
const _t = new Vector3(), _o = [0, 0], SIDE = 2, AXES = ['x', 'z', 'd', 'yaw', 'pitch'], PACE = { x: 15, z: 15, d: 10, yaw: 10, pitch: 10 };
