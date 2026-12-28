// Layers as text, and rectangles from one frame to another. Everything goes in slices, and zeros are never written into a new array: memory that nobody has
// written costs nothing, so a wide land weighs what is on it. Saves (save.js) and the first picture of a wide city (net/city-stream.js) share the same text.
const PIECE = 1 << 18, CUT = 49152; // tiles between two breaths; bytes in a piece of base64, a multiple of 3, so that pieces join without padding
const text = b => { let s = ''; for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode.apply(null, b.subarray(k, k + 8192)); return btoa(s); };

/** Pairs of varints (run length, value) in base64: add() runs in order, end() gives the text. Equal neighbours become one run. */
export class Packer {
  constructor() { this.out = []; this.b = new Uint8Array(CUT + 32); this.p = 0; this.n = 0; this.v = 0; }
  add(count, value) { if (this.n && value === this.v) this.n += count; else { if (this.n) this.pair(); this.n = count; this.v = value; } }
  put(q) { while (q > 127) { this.b[this.p++] = (q & 127) | 128; q >>>= 7; } this.b[this.p++] = q; }
  pair() { this.put(this.n); this.put(this.v); if (this.p >= CUT) { this.out.push(text(this.b.subarray(0, CUT))); this.b.copyWithin(0, CUT, this.p); this.p -= CUT; } }
  end() { if (this.n) this.pair(); this.out.push(text(this.b.subarray(0, this.p))); return this.out.join(''); }
}
/** The rectangle w x h at (x0, y0) of an array with rows of `row`. */
export function* packSteps(a, row, x0, y0, w, h) {
  const P = new Packer(); let left = PIECE;
  for (let y = 0; y < h; y++) {
    for (let i = (y0 + y) * row + x0, to = i + w; i < to;) { const v = a[i]; let j = i + 1; while (j < to && a[j] === v) j++; P.add(j - i, v); i = j; }
    if ((left -= w) <= 0) { left = PIECE; yield; }
  }
  return P.end();
}
/** The other way round, into a rectangle that holds zeros. bad(why) throws: 'mancanti', 'illeggibili', 'troncati', 'fuori misura', 'incompleti'. */
export function* unpackSteps(s64, to, row, x0, y0, w, h, max, bad) {
  const N = w * h, LOT = 1 << 16; if (typeof s64 !== 'string' || s64.length > N * 12 + 64) bad('mancanti');
  let s = '', at = 0, p = 0, i = 0, left = PIECE;
  const more = () => { if (at >= s64.length) return false; try { s = atob(s64.slice(at, at + LOT)); } catch { bad('illeggibili'); } at += LOT; p = 0; return s.length > 0; };
  const take = () => { let v = 0, k = 0, b; do { if (p >= s.length && !more() || k > 28) bad('troncati'); b = s.charCodeAt(p++); v += (b & 127) * 2 ** k; k += 7; } while (b & 128); return v; };
  while (p < s.length || more()) {
    let run = take(); const v = take(); if (!run || i + run > N || v > max) bad('fuori misura');
    if (!v) { i += run; left--; } else while (run > 0) { const x = i % w, c = Math.min(run, w - x), q = (y0 + ((i / w) | 0)) * row + x0 + x; if (c < 12) for (let k = q; k < q + c; k++) to[k] = v; else to.fill(v, q, q + c); i += c; run -= c; left -= c + 8; }
    if (left <= 0) { left = PIECE; yield; }
  }
  if (i !== N) bad('incompleti');
}
/** The same memory four bytes at a time. */
export const words = a => new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2);
/** Has anything been written between places i and to? W: words(a). */
export function written(a, W, i, to) {
  const s = a.BYTES_PER_ELEMENT === 4 ? 0 : a.BYTES_PER_ELEMENT === 2 ? 1 : 2, m = (1 << s) - 1; for (; i < to && i & m; i++) if (a[i]) return true;
  let k = i >> s; const e = to >> s; for (; k + 4 <= e; k += 4) if (W[k] | W[k + 1] | W[k + 2] | W[k + 3]) return true; for (i = k << s; i < to; i++) if (a[i]) return true; return false;
}
/** A rectangle of one array laid into another that holds zeros there. */
export function* moveSteps(from, row, x0, y0, to, row2, X0, Y0, w, h) {
  const W = words(from); let left = PIECE;
  for (let y = 0; y < h; y++) { const a = (y0 + y) * row + x0; if (written(from, W, a, a + w)) to.set(from.subarray(a, a + w), (Y0 + y) * row2 + X0); if ((left -= w) <= 0) { left = PIECE; yield; } }
}
export const whole = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
