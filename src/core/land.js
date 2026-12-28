// The country beyond the known land. Every place has its own height, water and woods, a pure function of the seed and of its name (logical coordinates);
// a new strip is that country, bent over its first tiles to meet the border it grows from. No random stream is ever consumed.
import { WATER, NET, UNDER, MAX_HEIGHT, SIZES } from './constants.js';
import { lieOfTheLand, normalizeTerrainOpts } from './terrain.js';
import { RNG, hash2 } from './rng.js';
import { spanAt } from './networks.js';

export const STEP = 32;                    // depth of a strip: one block of the renderer
const BROAD = 5;                          // tiles a river that goes on is brought back to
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
  /**
   * The strength of the hills that fits the border of the first land best: maps made by hand, softened or from an old edition are not what their options say.
   * Asked only until the first strip is laid; from then on the answer stays in world.hills and in the save.
   */
  fit(world) {
    const w = world, s = w.size + 1, L = this.L, pts = [];
    for (let k = 0; k <= 64; k++) for (const [x, y] of [[w.x0 + k / 64 * w.w | 0, w.y0], [w.x0 + k / 64 * w.w | 0, w.y1], [w.x0, w.y0 + k / 64 * w.h | 0], [w.x1, w.y0 + k / 64 * w.h | 0]]) { const X = x - w.ox, Y = y - w.oy, d = L.inlandOf(X, Y), h = w.height[y * s + x]; if (d > 4 && h > this.sea) pts.push([L.reliefOf(X, Y, d, 1), h - this.sea - 1]); }
    let best = 1e9, hills = this.o.hills; for (let k = 0, v = hills; k < 7; k++, v *= 0.8) { let e = 0; for (const [r, h] of pts) e += Math.abs(r * v - h); if (e < best) { best = e; hills = v; } }
    return hills;
  }
}
const hillsOf = (world, country) => world.hills ?? country.fit(world);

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
function waysOut(w, side, U, bits, from, to, k, along) {
  const n = w.size, axis = side % 2 ? 0 : 1, at = (u, t) => { const [x, y] = tileOf(w, side, u, t); return y * n + x; };
  const has = i => { if (!(from[i] & bits)) return false; if (k === 1 && from[i] & (NET.BRIDGE | NET.TUNNEL) && spanAt(w, i % n, (i / n) | 0)?.axis !== axis) return false; const o = w.own?.[i]; return !(o & k) || o >> 2 === side; };
  for (let u = 0; u < U; u++) {
    if (!has(at(u, -1))) continue; let z = u; while (z < U && has(at(z, -1))) z++; let some = 0;
    for (let v = u; v < z; v++) if (has(at(v, -2))) { if (!along) to[v] |= mask(from[at(v, -1)], bits, k); some++; }
    if (!some && along) { let v = (u + z - 1) >> 1; for (let d = 0; d < z - u; d++) { const q = v + (d & 1 ? (d + 1) >> 1 : -(d >> 1)); if (q >= u && q < z && !(to[q] & ~bits & (NET_WAYS & ~NET.WIRE))) { v = q; break; } } to[v] |= mask(from[at(v, -1)], bits, k); } // where no other way goes out already, when there is such a tile
    u = z;
  }
}
const mask = (v, bits, k) => (k === 2 ? 1 : v & (bits | NET.BRIDGE | (bits === NET.WIRE ? 0 : NET.TUNNEL)));
/** What a strip depends on: compared before it is laid, because the border may have changed while it was being drawn. */
export function borderOf(w, side) {
  const U = lengthOf(w, side), s = w.size + 1, h = new Uint8Array(U + 1), net = new Uint16Array(U), pipe = new Uint8Array(U), water = new Uint8Array(U), pit = new Uint8Array(U);
  for (let u = 0; u <= U; u++) { const [x, y] = cornerOf(w, side, u, 0); h[u] = w.height[y * s + x]; }
  for (let u = 0; u < U; u++) { const [x, y] = tileOf(w, side, u, -1), i = y * w.size + x; water[u] = w.water[i]; pit[u] = !w.water[i] && w.maxH(x, y) <= w.seaLevel ? 1 : 0; }
  for (const along of [false, true]) for (const [bits, from, to, k] of [[NET.ROAD, w.net, net, 1], [NET.HIGHWAY, w.net, net, 1], [NET.RAIL, w.net, net, 1], [NET.WIRE, w.net, net, 1], [UNDER.PIPE, w.under, pipe, 2]]) waysOut(w, side, U, bits, from, to, k, along);
  return { U, h, net, pipe, water, pit };
}
export const sameBorder = (a, b) => a.U === b.U && ['h', 'net', 'pipe', 'water', 'pit'].every(k => a[k].every((v, i) => v === b[k][i]));

/** Is a strip drawn earlier still the one that would be drawn now? */
export const stillFits = (world, country, strip) => sameBorder(strip.border, borderOf(world, strip.side)) && strip.hills === hillsOf(world, country);

/**
 * How a bundle of carried ways (tile columns a..z) goes out over the country T. On dry land the ground runs along level under it; over the sea and across rivers it
 * is a bridge between two level banks, and the ground below is free to be what the country says. A single low tile is filled.
 * Returns { a, z, P, span }: P[t * (z - a + 2) + k] is the height wanted at a corner, -1 when free; span[t] = 1 where the tiles are bridges.
 */
function profile(a, z, way, b, T, river, S, D, sea) {
  const C = z - a + 2, P = new Int16Array(C * (D + 1)).fill(-1), span = new Uint8Array(D), wet = new Uint8Array(D);
  for (let t = 0; t < D; t++) for (let u = a; u <= z; u++) if (way[u]) {
    const c = t * S + u; if (Math.round(Math.max(T[c], T[c + 1], T[c + S], T[c + S + 1])) <= sea) wet[t] = 1; else if (river[c] + river[c + 1] + river[c + S] + river[c + S + 1] > 2) wet[t] ||= 2;
  }
  for (let t = 0; t < D; t++) { // stretches: a lone low tile is filled, a way does not follow a river on stilts, and an island of a tile or two is not worth landing on
    let e = t; while (e < D && !!wet[e] === !!wet[t]) e++; const n = e - t, sees = wet.subarray(t, e).includes(1);
    if (wet[t]) { if (sees ? n < 2 && t > 0 : n > 8) wet.fill(0, t, e); } else if (n < 3 && t > 0 && e < D) wet.fill(wet[t - 1], t, e);
    t = e - 1;
  }
  let cur = Int16Array.from({ length: C }, (_, k) => b.h[a + k]), t0 = 0, afloat = false; for (let u = a; u <= z; u++) if (way[u] && b.net[u] & NET.BRIDGE) afloat = true;
  const put = t => P.set(cur, t * C), top = () => Math.max(...cur), low = () => Math.min(...cur);
  const towards = lv => { const M = top(), m = low(); for (let k = 0; k < C; k++) cur[k] = cur[k] > lv ? Math.min(cur[k], M - 1) : cur[k] < lv ? Math.max(cur[k], m + 1) : lv; };
  const land = (from, lv) => { cur.fill(lv); put(from); t0 = from; }, bridge = (from, to) => span.fill(1, from, Math.min(D, to));
  if (afloat) { // it leaves the known land on a bridge: down on the first shore
    let e = 0, salt = false; while (e < D && wet[e]) { salt ||= wet[e] === 1; e++; } const lv = salt ? sea + 1 : Math.max(sea + 1, top()), at = Math.max(e ? e + 1 : 1, lv - low(), top() - lv); bridge(0, at); if (at > D) return { a, z, P, span }; land(at, lv);
  }
  for (;;) {
    let ts = t0; while (ts < D && !wet[ts]) ts++;
    if (ts === D) { for (let t = t0 + 1; t <= D; t++) { if (low() <= sea) towards(Math.max(sea + 1, low() + 1)); put(t); } return { a, z, P, span }; }
    let te = ts; while (te + 1 < D && wet[te + 1]) te++;
    const lv = Math.max(sea + 1, low()), salt = wet.subarray(ts, te + 1).includes(1); let bed = sea; if (!salt) { bed = 99; for (let t = ts; t <= te; t++) for (let u = a; u <= z + 1; u++) bed = Math.min(bed, Math.round(T[t * S + u])); }
    const steps = Math.max(top() - lv, lv - low()), start = Math.max(t0, ts - Math.max(0, lv - bed) - steps); // the ends of a bridge are level: the way is squared off before
    for (let t = t0 + 1; t <= start; t++) put(t); for (let k = 1; k <= steps && start + k <= D; k++) { towards(lv); put(start + k); }
    const ta = start + steps, to = salt ? sea + 1 : lv; if (ta >= D) return { a, z, P, span }; let tb;
    for (;;) { tb = Math.max(te + 1 + Math.max(salt ? 1 : 0, to - bed), ta + Math.max(1, Math.abs(lv - to))); let more = -1; for (let t = te + 1; t <= Math.min(D - 1, tb); t++) if (wet[t]) more = t; if (more < 0) break; te = more; }
    bridge(ta, tb); if (tb > D) return { a, z, P, span }; land(tb, to);
  }
}
/** Two bundles too close to stand at different heights go out as one. */
function clash(p, q, D) {
  if (p.a > q.a) [p, q] = [q, p]; const gap = q.a - p.z - 1, cp = p.z - p.a + 2, cq = q.z - q.a + 2; if (gap >= MAX_HEIGHT) return false; if (gap < 0) return true;
  for (let t = 0; t <= D; t++) { const x = p.P[t * cp + cp - 1]; if (x < 0) continue; for (let r = Math.max(0, t - MAX_HEIGHT); r <= Math.min(D, t + MAX_HEIGHT); r++) { const y = q.P[r * cq]; if (y >= 0 && Math.abs(x - y) > gap + Math.abs(t - r)) return true; } } return false;
}

/** Between which heights every corner must stay, one step for each tile away from a pin. */
function cones(pin, S, D) {
  const N = S * (D + 1), lo = new Int16Array(N).fill(-999), hi = new Int16Array(N).fill(999); for (let c = 0; c < N; c++) if (pin[c] !== 255) lo[c] = hi[c] = pin[c];
  const from = (c, q) => { if (lo[q] - 1 > lo[c]) lo[c] = lo[q] - 1; if (hi[q] + 1 < hi[c]) hi[c] = hi[q] + 1; };
  for (let c = 0; c < N; c++) { if (c % S) from(c, c - 1); if (c >= S) from(c, c - S); }
  for (let c = N - 1; c >= 0; c--) { if (c % S < S - 1) from(c, c + 1); if (c < N - S) from(c, c + S); }
  return { lo, hi };
}
const CELL = 24; // at most one lake in every square of this side

/** Draws a strip without touching the world; yields every few rows. Returns { side, D, U, border, hills, H, water, trees, span }: H is (U+1) x (D+1) corners, the others U x D tiles. */
export function* stripSteps(world, country, side, D = STEP) {
  const w = world, b = borderOf(w, side), { U } = b, S = U + 1, sea = w.seaLevel, N = S * (D + 1), T = new Float32Array(N), river = new Uint8Array(N), pin = new Uint8Array(N).fill(255), o = [0, 0], hills = hillsOf(w, country); country.hills = hills; yield;
  for (let t = 0; t <= D; t++) { for (let u = 0; u < S; u++) { const [x, y] = cornerOf(w, side, u, t); country.at(x - w.ox, y - w.oy, o); T[t * S + u] = o[0]; river[t * S + u] = o[1]; } yield; }
  // the border bends the country: what it is higher or lower than expected fades away, spread wider and wider so that it leaves no furrows
  const sum = new Float64Array(S + 1); for (let u = 0; u < S; u++) sum[u + 1] = sum[u] + b.h[u] - T[u];
  for (let t = 1; t < FADE && t <= D; t++) { const r = t * 0.7 | 0, k = 1 - sm(0, FADE, t); for (let u = 0; u < S; u++) { const a = Math.max(0, u - r), z = Math.min(S, u + r + 1); T[t * S + u] += (sum[z] - sum[a]) / (z - a) * k; } }
  for (let u = 0; u < S; u++) { pin[u] = b.h[u]; T[u] = b.h[u]; } yield;
  // ways out go straight on; pipes lie deep enough to need nothing
  const way = new Uint8Array(U), near = new Uint8Array(U).fill(99), span = new Uint8Array(U * D); for (let u = 0; u < U; u++) way[u] = b.net[u] & NET_WAYS ? 1 : 0;
  let packs = []; for (let u = 0; u < U; u++) if (way[u]) { let z = u; while (z + 1 < U && way[z + 1]) z++; packs.push(profile(u, z, way, b, T, river, S, D, sea)); u = z; }
  for (let k = 0; k + 1 < packs.length;) { const q = packs.findIndex((r, j) => j > k && clash(packs[k], r, D)); if (q < 0) { k++; continue; } packs.splice(k, q - k + 1, profile(packs[k].a, packs[q].z, way, b, T, river, S, D, sea)); k = 0; yield; }
  for (const p of packs) {
    const C = p.z - p.a + 2; let from = 0, deck = 0;
    for (let t = 1; t <= D; t++) for (let k = 0; k < C; k++) if (p.P[t * C + k] >= 0) pin[t * S + p.a + k] = p.P[t * C + k];
    for (let t = 0; t <= D; t++) { // nothing sticks out above a deck
      const here = t ? p.P[t * C] : b.h[p.a]; if (here >= 0) { from = t; deck = here; } if (t === D || !p.span[t]) continue; let e = t + 1; while (e <= D && p.P[e * C] < 0) e++; const far = e <= D ? p.P[e * C] : sea + 1, lv = p.P[from * C] < 0 && !from ? sea + 1 : deck;
      if (t > from) for (let k = 0; k < C; k++) { const c = t * S + p.a + k; T[c] = Math.min(T[c], Math.floor(lv + (far - lv) * (t - from) / Math.max(1, e - from))); }
    }
    for (let u = p.a; u <= p.z; u++) if (way[u]) { for (let t = 0; t < D; t++) span[t * U + u] = p.span[t]; for (let v = Math.max(0, u - 4); v <= Math.min(U - 1, u + 4); v++) near[v] = Math.min(near[v], Math.abs(u - v)); }
  }
  yield;
  // rivers that leave the known land go on winding, level or falling, keep clear of the ways and end where they meet the sea
  const run = new Uint8Array(U * D);
  for (let u = 0; u < U;) {
    if (b.water[u] !== WATER.FRESH || way[u]) { u++; continue; } let z = u; while (z < U && b.water[z] === WATER.FRESH && !way[z]) z++;
    const { lo, hi } = cones(pin, S, D), c0 = u; let wide = z - u, c = c0, lv = 99; for (let k = u; k <= z; k++) lv = Math.min(lv, b.h[k]); const [qx, qy] = cornerOf(w, side, u, 0), key = qx - w.ox + 31 * (qy - w.oy); let since = 0;
    for (let t = 0; t < D; t++) {
      if (t & 1 && wide > BROAD) { wide--; if (t & 2) c++; } // every strip cuts a slanting river a little wider than it is: without this, far from home it would be a lake with straight banks
      const want = Math.round(c0 + (country.L.fbm(key * 0.37, t * 0.09, 2) - country.L.fbm(key * 0.37, 0, 2)) * 26), nc = clamp(c + Math.sign(want - c), 0, U - wide); let ok = nc !== c; for (let k = nc - 1; ok && k <= nc + wide; k++) if (k >= 0 && k < U && near[k] < 2) ok = false; if (ok && t > 0) c = nc;
      since++; const R = (t + 1) * S; let low = 99, high = 0, least = -999, most = 999; for (let k = c; k <= c + wide; k++) { low = Math.min(low, T[R + k]); high = Math.max(high, T[R + k]); least = Math.max(least, lo[R + k]); most = Math.min(most, hi[R + k]); }
      const salt = Math.round(high) <= sea; if (salt && lv <= sea + 1) break; if ((since > 4 || salt || most < lv) && lv > sea + 1 && (low < lv - 0.8 || most < lv)) { lv--; since = 0; }
      if (lv < least || lv > most) break; // squeezed between ways that stand at another height: it goes underground
      for (let k = c; k < c + wide; k++) run[t * U + k] = 1;
      for (let k = c; k <= c + wide; k++) if (pin[R + k] === 255) pin[R + k] = lv;
    }
    u = z; yield;
  }
  // small lakes, by name: wholly inside the strip, on ground that is nearly level, away from everything that runs
  if (country.o.water > 0) {
    const [p, q] = [cornerOf(w, side, 0, 0), cornerOf(w, side, U, D)].map(([x, y]) => [x - w.ox, y - w.oy]), X0 = Math.min(p[0], q[0]), X1 = Math.max(p[0], q[0]), Y0 = Math.min(p[1], q[1]), Y1 = Math.max(p[1], q[1]);
    const at = (x, y) => { const X = x + w.ox, Y = y + w.oy; return side === 0 ? [X - w.x0, w.y0 - 1 - Y] : side === 1 ? [Y - w.y0, X - w.x1] : side === 2 ? [X - w.x0, Y - w.y1] : [Y - w.y0, w.x0 - 1 - X]; };
    for (let cy = Math.floor(Y0 / CELL); cy * CELL < Y1; cy++) for (let cx = Math.floor(X0 / CELL); cx * CELL < X1; cx++) {
      if (hash2(cx, cy, 71) > 0.15 + country.o.water * 0.6) continue; const r = 1.8 + hash2(cx, cy, 72) * 3, R = Math.ceil(r) + 1, X = cx * CELL + 8 + Math.floor(hash2(cx, cy, 73) * 8), Y = cy * CELL + 8 + Math.floor(hash2(cx, cy, 74) * 8);
      if (X - R - 2 < X0 || Y - R - 2 < Y0 || X + R + 3 > X1 || Y + R + 3 > Y1) continue;
      yield; const cells = []; let least = -999, most = 999, low = 99, high = -99, ok = true; const { lo, hi } = cones(pin, S, D);
      for (let y = Y - R - 2; ok && y <= Y + R + 2; y++) for (let x = X - R - 2; x <= X + R + 2; x++) {
        const [u, t] = at(x, y), c = t * S + u; if (run[t * U + u] || way[u] || near[u] < 3 || river[c] || river[c + 1] || river[c + S] || river[c + S + 1]) { ok = false; break; }
        if (Math.abs(x - X) > R || Math.abs(y - Y) > R || Math.hypot(x - X, (y - Y) * 1.15) > r * (0.75 + 0.5 * country.L.fbm(900 + x * 0.3, 900 + y * 0.3, 2))) continue; cells.push([u, t]);
        for (const k of [c, c + 1, c + S, c + S + 1]) { low = Math.min(low, T[k]); high = Math.max(high, T[k]); least = Math.max(least, lo[k]); most = Math.min(most, hi[k]); }
      }
      const lv = Math.max(least, Math.min(most, Math.round(low))); if (!ok || cells.length < 6 || high - low > 2.2 || lv <= sea || least > most || Math.abs(lv - low) > 1.6) continue;
      for (const [u, t] of cells) { run[t * U + u] = 1; const c = t * S + u; for (const k of [c, c + 1, c + S, c + S + 1]) pin[k] = lv; }
    }
  }
  const H = lay(T, pin, S, D); yield;
  const water = new Uint8Array(U * D), trees = new Uint8Array(U * D), { fbm, ox, oy } = country.L;
  for (let t = 0; t < D; t++) for (let u = 0; u < U; u++) {
    const k = t * U + u, c = t * S + u, lo = Math.min(H[c], H[c + 1], H[c + S], H[c + S + 1]), hi = Math.max(H[c], H[c + 1], H[c + S], H[c + S + 1]);
    if (way[u] && !span[k]) continue;
    if (hi <= sea) { if (t || !b.pit[u]) water[k] = WATER.SEA; } // a pit somebody dug by the border stays dry
    else if (hi - lo <= 1 && (run[k] || (near[u] > 1 || span[k] || u && span[k - 1] || u < U - 1 && span[k + 1]) && river[c] + river[c + 1] + river[c + S] + river[c + S + 1] > 2)) water[k] = WATER.FRESH;
  }
  yield;
  for (let t = 0; t < D; t++) { for (let u = 0; u < U; u++) {
    const k = t * U + u, c = t * S + u; if (water[k] || way[u]) continue; const lo = Math.min(H[c], H[c + 1], H[c + S], H[c + S + 1]), hi = Math.max(H[c], H[c + 1], H[c + S], H[c + S + 1]); if (lo <= sea) continue;
    const [X, Y] = tileOf(w, side, u, t), x = X - w.ox, y = Y - w.oy, wet = (u && water[k - 1] === 2) || (u < U - 1 && water[k + 1] === 2) || (t && water[k - U] === 2) || (t < D - 1 && water[k + U] === 2);
    const p = fbm(ox + 200 + x * 0.075, oy + 200 + y * 0.075, 3) + (hi > lo ? 0.1 : 0) + (wet ? 0.12 : 0) + (hi - sea) / 14 * 0.14 - (0.83 - country.o.trees * 0.42);
    if (p > 0 && country.o.trees > 0) trees[k] = Math.min(4, 1 + Math.floor(p * 14 + hash2(x, y, 41) * 1.2)); else if (hash2(x, y, 43) < 0.025 * country.o.trees) trees[k] = 1;
  } if (t % 4 === 3) yield; }
  return { side, D, U, border: b, hills, H, water, trees, span };
}
const NET_WAYS = NET.ROAD | NET.RAIL | NET.HIGHWAY | NET.WIRE;

/** Whole heights closest to T that go through every pin and never step by more than one. Between the cones of the pins, any gentle surface is as good as another: the result is one of them. */
function lay(T, pin, S, D) {
  const N = S * (D + 1), { lo, hi } = cones(pin, S, D), h = new Int16Array(N);
  for (let c = 0; c < N; c++) h[c] = pin[c] !== 255 ? pin[c] : Math.max(0, Math.min(MAX_HEIGHT, Math.round(T[c])));
  const from = (c, q) => { if (h[q] + 1 < h[c]) h[c] = h[q] + 1; };
  for (let c = 0; c < N; c++) { if (c % S) from(c, c - 1); if (c >= S) from(c, c - S); }
  for (let c = N - 1; c >= 0; c--) { if (c % S < S - 1) from(c, c + 1); if (c < N - S) from(c, c + S); }
  const out = new Uint8Array(N); for (let c = 0; c < N; c++) out[c] = Math.max(lo[c], Math.min(hi[c], h[c])); return out;
}

/** Writes a strip next to the known land, which becomes larger by it. Ways out are carried on to the new border at nobody's expense. */
export function laySteps(world, strip) {
  const w = world, n = w.size, s = n + 1, { side, D, U, H, water, trees, span, border: b } = strip, S = U + 1, own = w.own ??= new Uint8Array(n * n); w.hills = strip.hills;
  for (let t = 1; t <= D; t++) for (let u = 0; u < S; u++) { const [x, y] = cornerOf(w, side, u, t); w.height[y * s + x] = H[t * S + u]; }
  for (let u = 0; u < U; u++) {
    const v = b.net[u] & (NET_WAYS | NET.TUNNEL);
    for (let t = 0; t < D; t++) {
      const [x, y] = tileOf(w, side, u, t), i = y * n + x, k = t * U + u; w.water[i] = water[k]; w.trees[i] = trees[k]; w.growth[i] = 128;
      if (v & NET_WAYS) { w.net[i] = v | (span[k] ? NET.BRIDGE : 0); own[i] = own[i] & 3 | 1 | side << 2; } if (b.pipe[u]) { w.under[i] |= UNDER.PIPE; own[i] = own[i] & 3 | 2 | side << 2; }
    }
  }
  const r = side === 0 ? { x0: w.x0, y0: w.y0 - D, x1: w.x1 - 1, y1: w.y0 - 1 } : side === 1 ? { x0: w.x1, y0: w.y0, x1: w.x1 + D - 1, y1: w.y1 - 1 } : side === 2 ? { x0: w.x0, y0: w.y1, x1: w.x1 - 1, y1: w.y1 + D - 1 } : { x0: w.x0 - D, y0: w.y0, x1: w.x0 - 1, y1: w.y1 - 1 };
  w.x0 = Math.min(w.x0, r.x0); w.y0 = Math.min(w.y0, r.y0); w.x1 = Math.max(w.x1, r.x1 + 1); w.y1 = Math.max(w.y1, r.y1 + 1); w.grown = true;
  return { side, ...r };
}
