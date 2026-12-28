// The low sky of the town: parcels on four propellers and a taxi without wheels. Few of them, never allocated again, drawn with everything else that moves.
import { h2 } from './state.js';
import { PADS } from './parts.js';
const ease = v => v * v * (3 - 2 * v);
export class Air {
  constructor(world, movers, items) {  this.w = world; this.m = movers; this.items = items; this.pads = []; this.drops = []; this.fly = []; this.t = 0; this.turn = 0; this.out = { x: 0, y: 0, z: 0 }; }
  /** Pads and doorsteps, looked up again now and then. */
  scan() {
    this.pads.length = 0; this.drops.length = 0; for (const it of this.items.values()) { const b = it.b; if (b.abandoned || it.cut < 900) continue; const P = PADS[b.type]; if (P && b.powered !== false) { const c = Math.cos(it.rot), s = Math.sin(it.rot), x = P[0] * it.sc[0], z = P[2] * it.sc[2]; this.pads.push({ x: it.cx + x * c + z * s, y: it.y + P[1] * it.sc[1], z: it.cz - x * s + z * c, taxi: b.type === 'm_droneport' }); } else if ((b.type === 'm_locker' || b.type === 's_hospital' || /^[RC][LH]_/.test(b.type) && h2(b.x - this.w.ox, b.y - this.w.oy, 300) < .07) && this.drops.length < 160) this.drops.push({ x: it.cx, y: it.y + it.h, z: it.cz }); }
    this.ports = this.pads.filter(p => p.taxi);
  }
  start(f) { const A = this.pads[this.turn % this.pads.length], taxi = f.taxi, L = taxi ? this.ports : this.drops; f.a = taxi ? this.ports[this.turn % this.ports.length] : A; let b = null, best = 1e9; for (let k = 0; k < 5; k++) { const q = L[h2(this.turn, k, taxi ? 11 : 7) * L.length | 0], d = q === f.a ? 1e9 : Math.hypot(q.x - f.a.x, q.z - f.a.z); if (d < best) { best = d; b = q; } } this.turn++; f.b = best < 1e8 ? b : null; if (!f.b) return; f.h = Math.max(f.a.y, f.b.y) + (taxi ? 2.6 : 1.3) + h2(this.turn, 1, 3) * .8; f.len = Math.max(.5, best); f.v = taxi ? 2.1 : 1.35; f.t = -h2(this.turn, 2, 5) * 6; f.back = false; }
  where(f, t, o) { // rises, crosses, comes down; returns false when it has arrived
    const up = 2.2, go = f.len / f.v + 1, a = f.back ? f.b : f.a, b = f.back ? f.a : f.b; if (t < up) { const k = ease(Math.max(0, t) / up); o.x = a.x; o.z = a.z; o.y = a.y + (f.h - a.y) * k; } else if (t < up + go) { const k = ease((t - up) / go); o.x = a.x + (b.x - a.x) * k; o.z = a.z + (b.z - a.z) * k; o.y = f.h; } else if (t < up * 2 + go) { const k = ease((t - up - go) / up); o.x = b.x; o.z = b.z; o.y = f.h + (b.y - f.h) * k; } else return false; return true;
  }
  update(dt, k, S, st) {
    this.t -= dt; if (this.t <= 0) { this.t = 3; this.scan(); } const F = this.fly, mv = this.m, n = st.hide || st.year < 2016 || !this.pads.length || !this.drops.length ? 0 : Math.min(10, 2 + this.pads.length * 2), taxi = n && this.ports.length > 1 && st.year >= 2024 ? Math.min(2, this.ports.length - 1) : 0;
    while (F.length > n + taxi) mv.put(F.pop().id); while (F.length < n + taxi) { const x = F.length >= n; F.push({ id: mv.get(x ? 'airtaxi' : 'drone', x ? 0xf0e2c0 : 0xffffff), taxi: x, b: null, t: 0, yaw: 0 }); }
    const wind = st.rain > .7 ? 0 : 1; for (const f of F) {
      if (!f.b || f.taxi && !this.ports.length) { if (this.pads.length && wind && (!f.taxi || this.ports.length > 1)) this.start(f); if (!f.b) { mv.set(f.id, 0, -9, 0, 0, 0, 0, 0); continue; } }
      f.t += k; if (f.t < 0) { mv.set(f.id, f.a.x, f.a.y, f.a.z, f.yaw, 0, 0, 0); continue; } const o = this.out; if (!this.where(f, f.t, o)) { if (f.back) { f.b = null; } else { f.back = true; f.t = 0; } continue; }
      const a = f.back ? f.b : f.a, b = f.back ? f.a : f.b, yaw = Math.atan2(b.x - a.x, b.z - a.z); let d = yaw - f.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); f.yaw += d * Math.min(1, k * 2.5); const way = Math.min(1, f.t / 2.2), s = f.taxi ? 1.1 : .75; mv.lift[f.id] = 9; mv.set(f.id, o.x, o.y + Math.sin(f.t * 5) * .006, o.z, f.yaw, f.t > 2.2 && f.t < 2.8 ? -.12 : 0, 0, s * Math.min(1, way * 4));
    }
  }
  clear() { for (const f of this.fly) this.m.put(f.id); this.fly.length = 0; }
}
