// Small shared helpers for the simulation. No DOM, no three.js.
import { MONTH_NAMES, DAYS_PER_MONTH, MONTHS_PER_YEAR } from '../constants.js';
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const nowMs = () => performance.now();
export const fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Same shape as the interface: symbol first, unbreakable space, minus sign before everything. */
export const florins = n => `${Math.round(n) < 0 ? '−' : ''}ƒ\u00a0${fmt(Math.abs(n))}`;
// Italian article before a percentage: il 7, l'8, l'11, l'80.
const vowel = n => n === 1 || n === 8 || n === 11 || (n >= 80 && n < 90);
export const elide = n => (n === 0 ? 'lo 0' : vowel(n) ? `l'${n}` : `il ${n}`);
/** "al 7", "all'8", "allo 0"; decimals are read by their whole part. */
export const at = n => { const k = Math.floor(n), t = String(n).replace('.', ','); return k === 0 ? `allo ${t}` : vowel(k) ? `all'${t}` : `al ${t}`; };
/** Part of a hundred with its article, for texts on screen: "il 7%", "l’81%", "lo 0%". */
export const share = v => `${elide(Math.round(v)).replace("'", '’')}%`;
/** "al 7 marzo 2012", "all’11 marzo 2012": a date that begins with its day. */
export const atDate = t => at(parseInt(t, 10)).replace("'", '’').replace(/\d+$/, () => t);
export const dec = n => String(n).replace('.', ',');
export const dateLabel = s => `${s.day} ${MONTH_NAMES[s.month].toLowerCase()} ${s.year}`;
export const dayOf = (year, month = 0, day = 1) => (year * MONTHS_PER_YEAR + month) * DAYS_PER_MONTH + day - 1;

// Piecewise-linear interpolation over [[x,y],...].
export function curve(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (x <= points[i][0]) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

// The simulation owns its random stream so results never depend on how the host slices work.
export class SimRng {
  constructor(seed = 1) { this.s = (seed >>> 0) || 1; }
  next() { let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(n) { return (this.next() * n) | 0; }
  chance(p) { return this.next() < p; }
  pick(a) { return a[this.int(a.length)]; }
}
export function hashSeed(v) { let h = 2166136261; for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

/** Goes through a collection a few items at a time, yielding between the groups: nothing the size of the town is done in one go. */
export function* inTurns(items, size, each) { const it = items[Symbol.iterator](); while (some(it, size, each)) yield; }
function some(it, left, each) { while (left-- > 0) { const r = it.next(); if (r.done) return false; each(r.value); } return true; }

// Everything map-wide works on an area A = {x0,y0,x1,y1}: the known land, or just the town and its surroundings once the land has grown (see Sim.settle).
/** Clears an area of an n*n array. */
export function wipe(a, n, A, v = 0) { if (A.x0 === 0 && A.x1 === n) { a.fill(v, A.y0 * n, A.y1 * n); return; } for (let y = A.y0; y < A.y1; y++) a.fill(v, y * n + A.x0, y * n + A.x1); }
export function copy(to, from, n, A) { for (let y = A.y0; y < A.y1; y++) to.set(from.subarray(y * n + A.x0, y * n + A.x1), y * n + A.x0); }

/** An area in bands of rows that a turn can bear: one band as long as the town is no wider than 256 a side. */
export function bands(A) { const w = A.x1 - A.x0, rows = Math.max(1, Math.ceil((1 << 16) / w)), L = []; for (let y = A.y0; y < A.y1; y += rows) L.push({ x0: A.x0, x1: A.x1, y0: y, y1: Math.min(A.y1, y + rows) }); return L; }
/** Runs look(band), which returns whether nothing has changed there, over an area; breathes between bands. */
export function* sameOver(A, look) { let same = true, k = 0; for (const B of bands(A)) { if (k++) yield; if (!look(B)) same = false; } return same; }

// In-place box blur (separable) of an area of a Float32Array n*n using scratch of same length. Generator: yields between row blocks.
export function* blur(src, tmp, n, r, A) {
  const w = 1 / (2 * r + 1), { x0, y0 } = A, X = A.x1 - 1, Y = A.y1 - 1;
  for (let y = y0; y <= Y; y++) {
    const o = y * n; let s = 0;
    for (let k = x0 - r; k <= x0 + r; k++) s += src[o + (k < x0 ? x0 : k > X ? X : k)];
    for (let x = x0; x <= X; x++) { tmp[o + x] = s * w; const a = x + r + 1, b = x - r; s += src[o + (a > X ? X : a)] - src[o + (b < x0 ? x0 : b)]; }
    if ((y & 15) === 15) yield;
  }
  for (let x = x0; x <= X; x++) {
    let s = 0;
    for (let k = y0 - r; k <= y0 + r; k++) s += tmp[(k < y0 ? y0 : k > Y ? Y : k) * n + x];
    for (let y = y0; y <= Y; y++) { src[y * n + x] = s * w; const a = y + r + 1, b = y - r; s += tmp[(a > Y ? Y : a) * n + x] - tmp[(b < y0 ? y0 : b) * n + x]; }
    if ((x & 15) === 15) yield;
  }
}
// Adds a radial bump (linear falloff) to a float field.
export function stamp(f, n, cx, cy, r, v, A) {
  const x0 = Math.max(A.x0, Math.ceil(cx - r)), x1 = Math.min(A.x1 - 1, Math.floor(cx + r)), y0 = Math.max(A.y0, Math.ceil(cy - r)), y1 = Math.min(A.y1 - 1, Math.floor(cy + r)), r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d2 <= r2) f[y * n + x] += v * (1 - Math.sqrt(d2) / (r + 1));
  }
}
// Like stamp, but keeps the strongest value and has a plateau: full strength in the inner half.
export function stampMax(f, n, cx, cy, r, v, A) {
  const x0 = Math.max(A.x0, Math.ceil(cx - r)), x1 = Math.min(A.x1 - 1, Math.floor(cx + r)), y0 = Math.max(A.y0, Math.ceil(cy - r)), y1 = Math.min(A.y1 - 1, Math.floor(cy + r)), r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d2 > r2) continue;
    const i = y * n + x, k = v * Math.min(1, 1.6 * (1 - Math.sqrt(d2) / (r + 1)) + 0.1);
    // overlapping stations help, with diminishing returns
    f[i] = f[i] > k ? f[i] + k * 0.25 : k + f[i] * 0.25;
  }
}
/** «a marzo 1968», «ad agosto 1968»: the little word before a month, or before any other word. */
export const toWhen = t => `${/^a/i.test(t) ? 'ad' : 'a'} ${t}`;
