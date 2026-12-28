// What a page has been told about one layer, kept in blocks of 128 x 128 tiles that go by names. A block exists only where something differs from new land, so the
// memory follows what is there; and since names never change, neither a new strip nor another frame moves anything.
import { Packer, words } from '../core/pack.js';

const S = 7, SIDE = 1 << S, M = SIDE - 1, key = (X, Y) => ((Y >> S) + 1024) * 4096 + (X >> S) + 1024;

/** Rows to look at, from rectangles in names (x1, y1 excluded): [[Y, [from, to, from, to, ...]], ...] by rows, without overlaps. */
export function rowsOf(rects) {
  const L = rects.filter(r => r.x0 < r.x1 && r.y0 < r.y1); if (!L.length) return []; if (L.length === 1) { const [r] = L, s = [r.x0, r.x1]; return Array.from({ length: r.y1 - r.y0 }, (_, k) => [r.y0 + k, s]); }
  const cuts = [...new Set(L.flatMap(r => [r.y0, r.y1]))].sort((a, b) => a - b), out = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const l = L.filter(r => r.y0 <= cuts[k] && r.y1 >= cuts[k + 1]).sort((a, b) => a.x0 - b.x0), s = []; if (!l.length) continue;
    for (const r of l) if (s.length && r.x0 <= s[s.length - 1]) s[s.length - 1] = Math.max(s[s.length - 1], r.x1); else s.push(r.x0, r.x1); for (let y = cuts[k]; y < cuts[k + 1]; y++) out.push([y, s]);
  } return out;
}

export class Told {
  /** Type: the kind of array; blank: what a tile of new land holds. */
  constructor(Type, blank = 0) { this.Type = Type; this.blank = blank; this.per = Type.BYTES_PER_ELEMENT; this.m = new Map(); this.quad = Math.imul(blank, this.per === 1 ? 0x01010101 : 0x00010001) >>> 0; /* four bytes of it */ }
  make(k) { const a = new this.Type(SIDE * SIDE); if (this.blank) a.fill(this.blank); const b = { a, w: words(a) }; this.m.set(k, b); return b; }
  /**
   * Goes over `rows` (see rowsOf) of the array `a`, where the tile called (0, 0) is number `zero` and a row is `stride` long, and brings itself up to date.
   * Returns the changes as the protocol wants them, [gap, count, value * count, ...] with a negative count for a run, numbered by the rows of `land`; null when nothing differs.
   * quiet: only brings itself up to date.
   */
  look(a, zero, stride, rows, land, quiet = false) {
    const { m, blank, per, quad } = this, big = per === 4, step = 4 / per, mask = step - 1, W = big ? null : words(a), shift = per === 1 ? 2 : 1; let out = null, start = 0, last = 0, next = -9; const v = [];
    const flush = () => { if (!v.length) return; let flat = v.length > 2; for (let k = 1; flat && k < v.length; k++) flat = v[k] === v[0]; out ??= []; if (flat) out.push(start - last, -v.length, v[0]); else { out.push(start - last, v.length); for (let k = 0; k < v.length; k++) out.push(v[k]); } last = start + v.length; v.length = 0; };
    for (const [Y, spans] of rows) {
      const line = (Y - land.y0) * land.w - land.x0, base = zero + Y * stride, up = (Y & M) << S;
      for (let p = 0; p < spans.length; p += 2) for (let X = spans[p]; X < spans[p + 1];) {
        const e = Math.min(spans[p + 1], (X | M) + 1), k = key(X, Y); let b = m.get(k), i = base + X, o = up + (X & M); const to = base + e;
        while (i < to) {
          if (W && !(i & mask) && !(o & mask)) { let q = i >> shift, u = o >> shift; const z = to >> shift, q0 = q; if (b) { const { w } = b; while (q < z && W[q] === w[u]) { q++; u++; } } else while (q < z && W[q] === quad) q++; i += (q - q0) << shift; o += (q - q0) << shift; if (i >= to) break; }
          const n = a[i]; if (n !== (b ? b.a[o] : blank)) {
            b ??= this.make(k); b.a[o] = n; if (!quiet) { const pos = line + i - base; if (v.length && pos > next && pos <= next + 2 && i - base - (pos - next) >= spans[p]) { for (let q = next - pos; q < 0; q++) v.push(a[i + q]); v.push(n); } else if (pos === next) v.push(n); else { flush(); start = pos; v.push(n); } next = pos + 1; }
          }
          i++; o++;
        }
        X = e;
      }
    }
    flush(); return out;
  }
  /** The runs of the rectangle, given to add(count, value); yields now and then. e: 1 for corners. */
  *runs({ x0, y0, w, h }, e, add) {
    const { m, blank } = this, W = w + e, H = h + e; let left = 1 << 18;
    if (!m.size) { add(W * H, blank); return; }
    for (let Y = y0; Y < y0 + H; Y++) {
      const up = (Y & M) << S; for (let X = x0; X < x0 + W;) { const n = Math.min(x0 + W, (X | M) + 1), b = m.get(key(X, Y)); if (!b) { add(n - X, blank); left -= 2; } else { const { a } = b; let o = up + (X & M); const to = o + n - X; left -= n - X; while (o < to) { const v = a[o]; let j = o + 1; while (j < to && a[j] === v) j++; add(j - o, v); o = j; } } X = n; }
      if (left <= 0) { left = 1 << 18; yield; }
    }
  }
  /** As numbers [count, value, ...]... */
  list(land, e = 0) { const o = []; let n = 0, v = 0; for (const _ of this.runs(land, e, (c, q) => { if (n && q === v) n += c; else { if (n) o.push(n, v); n = c; v = q; } })); if (n) o.push(n, v); return o; }
  /** ...or as the text of a save. */
  *pack(land, e = 0) { const P = new Packer(); yield* this.runs(land, e, (c, v) => P.add(c, v)); return P.end(); }
  /** Laid out in rows. */
  flat(land, e = 0) { const a = new this.Type((land.w + e) * (land.h + e)); let i = 0; for (const _ of this.runs(land, e, (c, v) => { if (v) a.fill(v, i, i + c); i += c; })); return a; }
}
