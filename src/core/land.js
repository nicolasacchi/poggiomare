// The country beyond the known land. Every place has its own height, water and woods, a pure function of the seed and of its name (logical coordinates);
// a new strip is that country, bent over its first tiles to meet the border it grows from. No random stream is ever consumed.
import { WATER, NET, UNDER, MAX_HEIGHT, SIZES } from './constants.js';
import { lieOfTheLand, normalizeTerrainOpts } from './terrain.js';
import { RNG, hash2 } from './rng.js';
import { spanAt } from './networks.js';

export const STEP = 32;                    // depth of a strip: one block of the renderer
const FADE = 24, FULL = 90;                // tiles over which the old border is forgotten; tiles after which the wide country has taken over from the plan of the first map
const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Country {
  constructor(world, state) {
    const o = this.o = normalizeTerrainOpts(state.terrain), n = this.n = SIZES[state.size] || 96;
    this.L = lieOfTheLand(n, o, new RNG('terreno:' + state.seed)); this.sea = world.seaLevel; this.hills = o.hills;
  }
  /** Height wanted at a corner, not yet a whole number, and what runs there: [height, river 0..1]. */
  at(x, y, out) {
    const { L, n, o, sea } = this, { fbm, ox, oy } = L, e = Math.max(0, -x, x - n, -y, y - n), w = sm(6, FULL, e);
    let d = L.inlandOf(x, y);
    if (w > 0) { // the plan of the first map (a coast on one side, land for ever on the other) gives way to gulfs, islands and inland seas
      const c = fbm(ox + 310 + x * 0.0125, oy + 170 + y * 0.0125, 3), far = (c - (L.hasSea ? 0.43 + 0.08 * o.water : 0.30 + 0.12 * o.water)) * 190;
      d = clamp(d, -n * 0.4, n * 0.7) * (1 - w) + far * w;
      if (d < 0) d = Math.max(d, (fbm(ox + 90 + x * 0.05, oy + 410 + y * 0.05, 2) - 0.74) * 60 * w - 40 * (1 - w));
    }
    let h = d < 0 ? sea + Math.max(-sea, d * 0.34) : sea + 1 + L.reliefOf(x, y, d, this.hills), river = 0;
    if (w > 0 && d > -3 && o.river) { // rivers follow a level line of a slow field: they wind for ever, never cross, and rise where the ground is high
      const f = (X, Y) => fbm(ox + 610 + X * 0.0115, oy + 730 + Y * 0.0115, 2) - 0.5, v = f(x, y);
      if (Math.abs(v) < 0.14) {
        const g = Math.hypot(f(x + 1, y) - v, f(x, y + 1) - v) + 1e-4, dist = Math.abs(v) / g, high = fbm(ox + 820 + x * 0.008, oy + 20 + y * 0.008, 2);
        const wide = (2.3 - 4.2 * Math.max(0, high - 0.42)) * w, bed = d < 5 ? sea - 0.3 : sea + 1 + 3 * sm(0.42, 0.75, high);
        if (wide > 0.75) { if (dist < 16) h = Math.min(h, bed + Math.max(0, dist - wide - 0.7) * 0.5); if (dist < wide) river = 1; }
      }
    }
    out[0] = h; out[1] = river; return out;
  }
  /** Maps made by hand, softened or from an old edition: the strength of the hills that fits the border best. */
  fit(world) {
    const w = world, s = w.size + 1, L = this.L, pts = []; if (this.fitted) return; this.fitted = true;
    for (let k = 0; k <= 64; k++) for (const [x, y] of [[w.x0 + k / 64 * w.w | 0, w.y0], [w.x0 + k / 64 * w.w | 0, w.y1], [w.x0, w.y0 + k / 64 * w.h | 0], [w.x1, w.y0 + k / 64 * w.h | 0]]) { const X = x - w.ox, Y = y - w.oy, d = L.inlandOf(X, Y), h = w.height[y * s + x]; if (d > 4 && h > this.sea) pts.push([L.reliefOf(X, Y, d, 1), h - this.sea - 1]); }
    let best = 1e9; for (let k = 0, v = this.o.hills; k < 7; k++, v *= 0.8) { let e = 0; for (const [r, h] of pts) e += Math.abs(r * v - h); if (e < best) { best = e; this.hills = v; } }
  }
}

/** Tile and corner of a strip: u runs along the side, t outwards. */
const DIR = [(w, u, t) => [w.x0 + u, w.y0 - t], (w, u, t) => [w.x1 + t, w.y0 + u], (w, u, t) => [w.x0 + u, w.y1 + t], (w, u, t) => [w.x0 - t, w.y0 + u]];
export const cornerOf = (w, side, u, t) => DIR[side](w, u, t);
/** t = 0 is the first new row; t = -1 the last known one. */
export const tileOf = (w, side, u, t) => (side === 0 ? [w.x0 + u, w.y0 - 1 - t] : side === 1 ? [w.x1 + t, w.y0 + u] : side === 2 ? [w.x0 + u, w.y1 + t] : [w.x0 - 1 - t, w.y0 + u]);
const lengthOf = (w, side) => (side % 2 ? w.h : w.w);

/**
 * Which of the ways on the border tiles go on. Those that point outwards do; of one that only runs along the border a single tile does, so that its link stays.
 * What we have laid ourselves goes on in its own direction only.
 */
function waysOut(w, side, U, bits, from, to, k) {
  const n = w.size, axis = side % 2 ? 0 : 1, at = (u, t) => { const [x, y] = tileOf(w, side, u, t); return y * n + x; };
  const has = i => { if (!(from[i] & bits)) return false; if (k === 1 && from[i] & (NET.BRIDGE | NET.TUNNEL) && spanAt(w, i % n, (i / n) | 0)?.axis !== axis) return false; const o = w.own?.[i]; return !(o & k) || o >> 2 === side; };
  for (let u = 0; u < U; u++) {
    if (!has(at(u, -1))) continue; let z = u; while (z < U && has(at(z, -1))) z++; let some = 0;
    for (let v = u; v < z; v++) if (has(at(v, -2))) { to[v] |= mask(from[at(v, -1)], bits, k); some++; }
    if (!some) { const v = (u + z - 1) >> 1; to[v] |= mask(from[at(v, -1)], bits, k); } u = z;
  }
}
const mask = (v, bits, k) => (k === 2 ? 1 : v & (bits | (bits === NET.WIRE ? 0 : NET.BRIDGE | NET.TUNNEL)));
/** What a strip depends on: compared before it is laid, because the border may have changed while it was being drawn. */
export function borderOf(w, side) {
  const U = lengthOf(w, side), s = w.size + 1, h = new Uint8Array(U + 1), net = new Uint16Array(U), pipe = new Uint8Array(U), water = new Uint8Array(U), pit = new Uint8Array(U);
  for (let u = 0; u <= U; u++) { const [x, y] = cornerOf(w, side, u, 0); h[u] = w.height[y * s + x]; }
  for (let u = 0; u < U; u++) { const [x, y] = tileOf(w, side, u, -1), i = y * w.size + x; water[u] = w.water[i]; pit[u] = !w.water[i] && w.maxH(x, y) <= w.seaLevel ? 1 : 0; }
  for (const [bits, from, to, k] of [[NET.ROAD, w.net, net, 1], [NET.HIGHWAY, w.net, net, 1], [NET.RAIL, w.net, net, 1], [NET.WIRE, w.net, net, 1], [UNDER.PIPE, w.under, pipe, 2]]) waysOut(w, side, U, bits, from, to, k);
  return { U, h, net, pipe, water, pit };
}
export const sameBorder = (a, b) => a.U === b.U && ['h', 'net', 'pipe', 'water', 'pit'].every(k => a[k].every((v, i) => v === b[k][i]));

/** Draws a strip without touching the world; yields every row. Returns { side, D, U, border, H, water, trees }: H is (U+1) x (D+1) corners, the others U x D tiles. */
export function* stripSteps(world, country, side, D = STEP) {
  const w = world, b = borderOf(w, side), { U } = b, S = U + 1, sea = w.seaLevel, N = S * (D + 1), T = new Float32Array(N), river = new Uint8Array(N), pin = new Uint8Array(N).fill(255), o = [0, 0]; country.fit(w); yield;
  for (let t = 0; t <= D; t++) { for (let u = 0; u < S; u++) { const [x, y] = cornerOf(w, side, u, t); country.at(x - w.ox, y - w.oy, o); T[t * S + u] = o[0]; river[t * S + u] = o[1]; } if (t & 1) yield; }
  // the border bends the country: what it is higher or lower than expected fades away, spread wider and wider so that it leaves no furrows
  const sum = new Float64Array(S + 1); for (let u = 0; u < S; u++) sum[u + 1] = sum[u] + b.h[u] - T[u];
  for (let t = 1; t < FADE && t <= D; t++) { const r = t * 0.7 | 0, k = 1 - sm(0, FADE, t); for (let u = 0; u < S; u++) { const a = Math.max(0, u - r), z = Math.min(S, u + r + 1); T[t * S + u] += (sum[z] - sum[a]) / (z - a) * k; } }
  for (let u = 0; u < S; u++) pin[u] = b.h[u];
  // ways out go straight on: the profile of the border runs along under them, one bank wide on each side
  const way = new Uint8Array(U), near = new Uint8Array(U).fill(99); for (let u = 0; u < U; u++) way[u] = (b.net[u] & NET_WAYS || b.pipe[u]) ? 1 : 0;
  for (let u = 0; u < U; u++) if (way[u]) { for (let t = 1; t <= D; t++) { pin[t * S + u] = b.h[u]; pin[t * S + u + 1] = b.h[u + 1]; } for (let v = Math.max(0, u - 4); v <= Math.min(U - 1, u + 4); v++) near[v] = Math.min(near[v], Math.abs(u - v)); }
  // rivers that leave the known land go on winding, level or falling, and keep clear of the ways
  const run = new Uint8Array(U * D);
  for (let u = 0; u < U;) {
    if (b.water[u] !== WATER.FRESH || way[u]) { u++; continue; } let z = u; while (z < U && b.water[z] === WATER.FRESH && !way[z]) z++;
    const c0 = u, wide = z - u; let c = c0, lv = 99; for (let k = u; k <= z; k++) lv = Math.min(lv, b.h[k]); const [qx, qy] = cornerOf(w, side, u, 0), key = qx - w.ox + 31 * (qy - w.oy); let since = 0;
    for (let t = 0; t < D; t++) {
      const want = Math.round(c0 + (country.L.fbm(key * 0.37, t * 0.09, 2) - country.L.fbm(key * 0.37, 0, 2)) * 26), nc = clamp(c + Math.sign(want - c), 0, U - wide); let ok = nc !== c; for (let k = nc - 1; ok && k <= nc + wide; k++) if (k >= 0 && k < U && near[k] < 2) ok = false; if (ok && t > 0) c = nc;
      since++; let low = 99; for (let k = c; k <= c + wide; k++) low = Math.min(low, T[(t + 1) * S + k]); if (since > 4 && lv > sea + 1 && low < lv - 0.8) { lv--; since = 0; }
      for (let k = c; k < c + wide; k++) run[t * U + k] = 1;
      for (let k = c; k <= c + wide; k++) if (pin[(t + 1) * S + k] === 255) pin[(t + 1) * S + k] = lv;
    }
    u = z;
  }
  yield;
  const H = lay(T, pin, S, D); yield;
  const water = new Uint8Array(U * D), trees = new Uint8Array(U * D), { fbm, ox, oy } = country.L;
  for (let t = 0; t < D; t++) for (let u = 0; u < U; u++) {
    const k = t * U + u, c = t * S + u, lo = Math.min(H[c], H[c + 1], H[c + S], H[c + S + 1]), hi = Math.max(H[c], H[c + 1], H[c + S], H[c + S + 1]);
    if (way[u]) { water[k] = b.net[u] & NET.BRIDGE ? b.water[u] : 0; continue; }
    if (hi <= sea) { if (t || !b.pit[u]) water[k] = WATER.SEA; } // a pit somebody dug by the border stays dry
    else if (hi - lo <= 1 && (run[k] || near[u] > 1 && river[c] + river[c + 1] + river[c + S] + river[c + S + 1] > 2)) water[k] = WATER.FRESH;
  }
  yield;
  for (let t = 0; t < D; t++) { for (let u = 0; u < U; u++) {
    const k = t * U + u, c = t * S + u; if (water[k] || way[u]) continue; const lo = Math.min(H[c], H[c + 1], H[c + S], H[c + S + 1]), hi = Math.max(H[c], H[c + 1], H[c + S], H[c + S + 1]); if (lo <= sea) continue;
    const [X, Y] = tileOf(w, side, u, t), x = X - w.ox, y = Y - w.oy, wet = (u && water[k - 1] === 2) || (u < U - 1 && water[k + 1] === 2) || (t && water[k - U] === 2) || (t < D - 1 && water[k + U] === 2);
    const p = fbm(ox + 200 + x * 0.075, oy + 200 + y * 0.075, 3) + (hi > lo ? 0.1 : 0) + (wet ? 0.12 : 0) + (hi - sea) / 14 * 0.14 - (0.83 - country.o.trees * 0.42);
    if (p > 0 && country.o.trees > 0) trees[k] = Math.min(4, 1 + Math.floor(p * 14 + hash2(x, y, 41) * 1.2)); else if (hash2(x, y, 43) < 0.025 * country.o.trees) trees[k] = 1;
  } if (t % 4 === 3) yield; }
  return { side, D, U, border: b, H, water, trees };
}
const NET_WAYS = NET.ROAD | NET.RAIL | NET.HIGHWAY | NET.WIRE;

/** Whole heights closest to T that go through every pin and never step by more than one. Between the cones of the pins, any gentle surface is as good as another: the result is one of them. */
function lay(T, pin, S, D) {
  const N = S * (D + 1), lo = new Int16Array(N).fill(-999), hi = new Int16Array(N).fill(999), h = new Int16Array(N);
  for (let c = 0; c < N; c++) { h[c] = Math.max(0, Math.min(MAX_HEIGHT, Math.round(T[c]))); if (pin[c] !== 255) lo[c] = hi[c] = h[c] = pin[c]; }
  const from = (c, q) => { if (lo[q] - 1 > lo[c]) lo[c] = lo[q] - 1; if (hi[q] + 1 < hi[c]) hi[c] = hi[q] + 1; if (h[q] + 1 < h[c]) h[c] = h[q] + 1; };
  for (let c = 0; c < N; c++) { if (c % S) from(c, c - 1); if (c >= S) from(c, c - S); }
  for (let c = N - 1; c >= 0; c--) { if (c % S < S - 1) from(c, c + 1); if (c < N - S) from(c, c + S); }
  const out = new Uint8Array(N); for (let c = 0; c < N; c++) out[c] = Math.max(lo[c], Math.min(hi[c], h[c])); return out;
}

/** Writes a strip next to the known land, which becomes larger by it. Ways out are carried on to the new border at nobody's expense. */
export function laySteps(world, strip) {
  const w = world, n = w.size, s = n + 1, { side, D, U, H, water, trees, border: b } = strip, S = U + 1, own = w.own ??= new Uint8Array(n * n);
  for (let t = 1; t <= D; t++) for (let u = 0; u < S; u++) { const [x, y] = cornerOf(w, side, u, t); w.height[y * s + x] = H[t * S + u]; }
  for (let u = 0; u < U; u++) {
    const v = b.net[u] & (NET_WAYS | NET.BRIDGE | NET.TUNNEL | NET.TRAM), way = v & NET_WAYS;
    for (let t = 0; t < D; t++) {
      const [x, y] = tileOf(w, side, u, t), i = y * n + x, k = t * U + u; w.water[i] = water[k]; w.trees[i] = trees[k]; w.growth[i] = 128;
      if (way) { w.net[i] = v & ~NET.TRAM; own[i] = own[i] & 3 | 1 | side << 2; } if (b.pipe[u]) { w.under[i] |= UNDER.PIPE; own[i] = own[i] & 3 | 2 | side << 2; }
    }
  }
  const r = side === 0 ? { x0: w.x0, y0: w.y0 - D, x1: w.x1 - 1, y1: w.y0 - 1 } : side === 1 ? { x0: w.x1, y0: w.y0, x1: w.x1 + D - 1, y1: w.y1 - 1 } : side === 2 ? { x0: w.x0, y0: w.y1, x1: w.x1 - 1, y1: w.y1 + D - 1 } : { x0: w.x0 - D, y0: w.y0, x1: w.x0 - 1, y1: w.y1 - 1 };
  w.x0 = Math.min(w.x0, r.x0); w.y0 = Math.min(w.y0, r.y0); w.x1 = Math.max(w.x1, r.x1 + 1); w.y1 = Math.max(w.y1, r.y1 + 1); w.grown = true;
  return { side, ...r };
}
