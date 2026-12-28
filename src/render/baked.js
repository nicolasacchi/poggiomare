// Fine light map of the whole town, four texels per tile (two where memory is short), kept up to date in small blocks and only where something changed.
// R: sky hidden by nearby walls and trees (ambient occlusion). G: warm light under street lamps. B: light spilling from shops and windows.
import { DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { NET, HAZ } from '../core/constants.js';
import { sendRound } from './tilemaps.js';
import { lampSpots } from './lamps.js';
export const RES = 4; const BLOCK = 8, REACH = 2;
export class Baked {
  constructor(world, U, buildings, lazy = false, res = RES) {
    this.w = world; this.b = buildings; this.res = res; const n = this.n = world.size, T = this.T = world.table ?? n, s = T * res; this.tex = new DataTexture(new Uint8Array(s * s * 4), s, s, RGBAFormat, UnsignedByteType); this.tex.magFilter = LinearFilter; this.tex.minFilter = LinearMipmapLinearFilter; this.tex.generateMipmaps = true; if (world.table) this.tex.wrapS = this.tex.wrapT = RepeatWrapping; U.tBake.value = this.tex;
    this.sig = new Uint16Array(n * n); /* key + 1; 0: never looked at */ this.nb = Math.ceil(n / BLOCK); this.dirty = new Set(); this.buf = new Float32Array(3 * (BLOCK * RES) ** 2); this.lamps = []; this.out = []; if (!lazy) { this.refresh(); this.flush(Infinity); }
  }
  // no current anywhere in town: the lamps of lonely roads go out with everything else
  blackout() { let any = false; for (const b of this.w.buildings.values()) { if (b.powered !== false) return false; any = true; } return any; }
  // a lamp is lit unless the houses around it are in the dark
  lit(x, y) { if (this.dark) return false; const w = this.w, n = this.n; let dark = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (w.inb(x + a, y + b)) { const q = w.bld[(y + b) * n + x + a], o = q && w.buildings.get(q); if (o) { if (o.powered !== false) return true; dark++; } } return !dark; }
  key(x, y) { const w = this.w, i = y * this.n + x, q = w.bld[i], o = q && w.buildings.get(q); if (o) return 1 | (o.powered !== false && !o.abandoned ? 2 : 0) | Math.min(63, (this.b.items.get(q)?.h || .5) * 8 | 0) << 2 | (q & 63) << 8; const v = w.net[i]; return (v & (NET.ROAD | NET.HIGHWAY) && this.lit(x, y) ? 256 : 0) | (v & 0x1ff ? 512 : 0) | Math.min(7, w.trees[i]) << 10 | (w.hazard[i] === HAZ.RUBBLE ? 1 << 13 : 0); }
  refresh(x0 = this.w.x0, y0 = this.w.y0, x1 = this.w.x1 - 1, y1 = this.w.y1 - 1) {
    const n = this.n, w = this.w, f = v => Math.max(0, Math.min(this.nb - 1, v / BLOCK | 0)); for (let y = Math.max(w.y0, y0 - 1); y <= Math.min(w.y1 - 1, y1 + 1); y++) for (let x = Math.max(w.x0, x0 - 1); x <= Math.min(w.x1 - 1, x1 + 1); x++) { const i = y * n + x, k = this.key(x, y) + 1; if (k === this.sig[i]) continue; this.sig[i] = k; for (let b = f(y - REACH); b <= f(y + REACH); b++) for (let a = f(x - REACH); a <= f(x + REACH); a++) this.dirty.add(b * this.nb + a); }
  }
  /** These rows come into the window: what their texels said was about another place. */
  forget(r) { for (let y = r.y0; y < r.y1; y++) this.sig.fill(0, y * this.n + r.x0, y * this.n + r.x1); }
  /** Blocks that have gone out of the window are no longer worth painting. */
  trim() { const w = this.w; for (const b of this.dirty) { const x = b % this.nb * BLOCK, y = (b / this.nb | 0) * BLOCK; if (x + BLOCK <= w.x0 || y + BLOCK <= w.y0 || x >= w.x1 || y >= w.y1) this.dirty.delete(b); } }
  /** The whole town, a few rows at a time. */
  *refreshSteps() { const w = this.w; for (let y = w.y0; y < w.y1; y += 8) { this.refresh(w.x0, y + 1, w.x1 - 1, Math.min(w.y1 - 1, y + 6)); yield; } }
  // current comes and goes without a word: the whole town is looked over a few rows at a time, not in one picture
  look() { const w = this.w; if (!(this.row >= w.y0 && this.row < w.y1)) this.row = w.y0; this.rest = w.h; }
  sweep(rows = 4) { if (!this.rest) return; const y0 = this.row, y1 = Math.min(this.w.y1, y0 + rows) - 1; this.refresh(this.w.x0, y0 + 1, this.w.x1 - 1, Math.max(y0, y1 - 1)); this.rest = Math.max(0, this.rest - rows); this.row = y1 + 1 >= this.w.y1 ? this.w.y0 : y1 + 1; }
  /** The dirty blocks within `reach` tiles of the eye. */
  near(eye, reach) { return new Set([...this.dirty].filter(b => Math.max(Math.abs((b % this.nb + .5) * BLOCK - eye.x), Math.abs(((b / this.nb | 0) + .5) * BLOCK - eye.z)) <= reach)); }
  bake(bi) {
    const w = this.w, n = this.n, R = this.res, S = BLOCK * R, F = this.buf.fill(0), X0 = (bi % this.nb) * BLOCK, Y0 = (bi / this.nb | 0) * BLOCK, seen = new Set();
    // splat: fn(distance outside the rectangle) -> amount, accumulated so overlapping shades never exceed one
    const rect = (c, ax, ay, bx, by, reach, amount, inside) => { const i0 = Math.max(0, Math.floor((ax - reach - X0) * R)), i1 = Math.min(S - 1, Math.ceil((bx + reach - X0) * R)), j0 = Math.max(0, Math.floor((ay - reach - Y0) * R)), j1 = Math.min(S - 1, Math.ceil((by + reach - Y0) * R)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X0 + (i + .5) / R, y = Y0 + (j + .5) / R, dx = Math.max(ax - x, 0, x - bx), dy = Math.max(ay - y, 0, y - by), d = Math.hypot(dx, dy); if (d >= reach) continue; const t = 1 - d / reach, a = d === 0 ? inside : amount * t * t, k = (j * S + i) * 3 + c; F[k] = 1 - (1 - F[k]) * (1 - a); } };
    for (let y = Math.max(w.y0, Y0 - REACH); y < Math.min(w.y1, Y0 + BLOCK + REACH); y++) for (let x = Math.max(w.x0, X0 - REACH); x < Math.min(w.x1, X0 + BLOCK + REACH); x++) {
      const i = y * n + x, q = w.bld[i]; if (q) { if (seen.has(q)) continue; seen.add(q); const o = w.buildings.get(q); if (!o) continue; const h = this.b.items.get(q)?.h || .5, m = .1; rect(0, o.x + m, o.y + m, o.x + o.w - m, o.y + o.h - m, Math.min(1.7, .45 + h * .26), Math.min(.62, .30 + h * .07), .16); if (o.powered !== false && !o.abandoned) { const shop = /^C/.test(o.type) ? .75 : /^R|^s_|^p_|^t_|^r_/.test(o.type) ? .26 : .16; rect(2, o.x + .15, o.y + .15, o.x + o.w - .15, o.y + o.h - .15, .75, shop, shop * .55); } continue; }
      const t = w.trees[i]; if (t) rect(0, x + .35, y + .35, x + .65, y + .65, .85, .10 + .07 * Math.min(4, t), .16 + .07 * Math.min(4, t)); if (this.sig[i] - 1 & 256 && this.sig[i]) for (const l of lampSpots(w, x, y)) rect(1, x + l.hx, y + l.hy, x + l.hx, y + l.hy, l.r, l.k, l.k);
    }
    const D = this.tex.image.data, W = this.T * R, Y1 = Y0 % this.T, X1 = X0 % this.T; for (let j = 0; j < S; j++) { const y = Y1 * R + j; if (y >= W) break; for (let i = 0; i < S; i++) { const x = X1 * R + i; if (x >= W) break; const k = (j * S + i) * 3, o = (y * W + x) * 4; D[o] = F[k] * 255; D[o + 1] = F[k + 1] * 255; D[o + 2] = F[k + 2] * 255; D[o + 3] = 255; } }
  }
  /** rest: least time between two uploads in ms; the whole map goes to the card each time, with its smaller copies. */
  flush(max = 5, rest = 0) { if (!this.dirty.size && !this.late) return false; let k = 0; for (const b of this.dirty) { if (k++ >= max) break; this.bake(b); this.dirty.delete(b); this.out.push(b); } const t = performance.now(); this.late = !!rest && t - (this.sent || 0) < rest; if (!this.late) { this.sent = t; for (const b of this.out) { const x = b % this.nb * BLOCK, y = (b / this.nb | 0) * BLOCK; sendRound(this.tex, x, y, Math.min(this.n, x + BLOCK) - 1, Math.min(this.n, y + BLOCK) - 1, this.res); } this.out.length = 0; } return true; }
  dispose() { this.tex.dispose(); }
}
