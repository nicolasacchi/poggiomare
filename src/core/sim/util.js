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

// In-place box blur (separable) of a Float32Array n*n using scratch of same length. Generator: yields between row blocks.
export function* blur(src, tmp, n, r) {
  const w = 1 / (2 * r + 1);
  for (let y = 0; y < n; y++) {
    const o = y * n; let s = 0;
    for (let k = -r; k <= r; k++) s += src[o + (k < 0 ? 0 : k > n - 1 ? n - 1 : k)];
    for (let x = 0; x < n; x++) { tmp[o + x] = s * w; const a = x + r + 1, b = x - r; s += src[o + (a > n - 1 ? n - 1 : a)] - src[o + (b < 0 ? 0 : b)]; }
    if ((y & 15) === 15) yield;
  }
  for (let x = 0; x < n; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[(k < 0 ? 0 : k > n - 1 ? n - 1 : k) * n + x];
    for (let y = 0; y < n; y++) { src[y * n + x] = s * w; const a = y + r + 1, b = y - r; s += tmp[(a > n - 1 ? n - 1 : a) * n + x] - tmp[(b < 0 ? 0 : b) * n + x]; }
    if ((x & 15) === 15) yield;
  }
}
// Adds a radial bump (linear falloff) to a float field.
export function stamp(f, n, cx, cy, r, v) {
  const x0 = Math.max(0, Math.ceil(cx - r)), x1 = Math.min(n - 1, Math.floor(cx + r)), y0 = Math.max(0, Math.ceil(cy - r)), y1 = Math.min(n - 1, Math.floor(cy + r)), r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d2 <= r2) f[y * n + x] += v * (1 - Math.sqrt(d2) / (r + 1));
  }
}
// Like stamp, but keeps the strongest value and has a plateau: full strength in the inner half.
export function stampMax(f, n, cx, cy, r, v) {
  const x0 = Math.max(0, Math.ceil(cx - r)), x1 = Math.min(n - 1, Math.floor(cx + r)), y0 = Math.max(0, Math.ceil(cy - r)), y1 = Math.min(n - 1, Math.floor(cy + r)), r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d2 > r2) continue;
    const i = y * n + x, k = v * Math.min(1, 1.6 * (1 - Math.sqrt(d2) / (r + 1)) + 0.1);
    // overlapping stations help, with diminishing returns
    f[i] = f[i] > k ? f[i] + k * 0.25 : k + f[i] * 0.25;
  }
}
