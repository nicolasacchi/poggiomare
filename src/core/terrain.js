// Terrain: copy-on-write Draft shared by every command, the corner solver that keeps the slope invariant, and the generator.
import { WATER, NET, HAZ, MAX_HEIGHT, DIRS } from './constants.js';
import { RNG } from './rng.js';

const EMPTY = new Map();

/** Copy-on-write view over a World (or another Draft). Nothing touches the world until the command layer applies it. */
export class Draft {
  constructor(world, parent = null) {
    this.world = world; this.parent = parent; this.size = world.size; this.sea = world.seaLevel;
    this.cells = {}; this.heights = new Map(); this.removed = new Map(); this.added = [];
  }
  child() { return new Draft(this.world, this); }
  get(layer, i) {
    for (let d = this; d; d = d.parent) { const m = d.cells[layer]; if (m) { const v = m.get(i); if (v !== undefined) return v; } }
    return this.world[layer][i];
  }
  set(layer, i, v) { (this.cells[layer] ??= new Map()).set(i, v); }
  H(c) {
    for (let d = this; d; d = d.parent) if (d.heights.size) { const v = d.heights.get(c); if (v !== undefined) return v; }
    return this.world.height[c];
  }
  setH(c, v) { this.heights.set(c, v); }
  commit() {
    const p = this.parent;
    for (const l in this.cells) { const t = (p.cells[l] ??= new Map()); for (const [i, v] of this.cells[l]) t.set(i, v); }
    for (const [c, v] of this.heights) p.heights.set(c, v);
    for (const [id, o] of this.removed) p.removed.set(id, o);
    p.added.push(...this.added);
  }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.size && y < this.size; }
  /** Corner heights NW NE SE SW plus a classification of the tile surface. */
  shape(x, y) {
    const s = this.size + 1, c = y * s + x;
    const nw = this.H(c), ne = this.H(c + 1), se = this.H(c + s + 1), sw = this.H(c + s);
    return classify(nw, ne, se, sw);
  }
  building(i) { const id = this.get('bld', i); return id ? this.world.buildings.get(id) || this.added.find(b => b.id === id) || null : null; }
  /** Removes a whole building; leaves rubble when asked. */
  removeBuilding(id, rubble = false) {
    const b = this.world.buildings.get(id);
    if (!b) return;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      const i = y * this.size + x;
      this.set('bld', i, 0);
      if (rubble && !this.get('water', i)) { this.set('hazard', i, HAZ.RUBBLE); this.set('hazardT', i, 0); }
    }
    this.removed.set(id, b);
  }
}

/** kind: 'flat' | 'slope' (two level edges, 1 step apart) | 'corner' (range 1) | 'steep' (range 2). axis 0 = rises along x, 1 = along y; rise = +1/-1. */
export function classify(nw, ne, se, sw) {
  const min = Math.min(nw, ne, se, sw), max = Math.max(nw, ne, se, sw);
  const o = { nw, ne, se, sw, min, max, kind: 'corner', axis: -1, rise: 0 };
  if (min === max) o.kind = 'flat';
  else if (max - min > 1) o.kind = 'steep';
  else if (nw === ne && sw === se) { o.kind = 'slope'; o.axis = 1; o.rise = sw > nw ? 1 : -1; }
  else if (nw === sw && ne === se) { o.kind = 'slope'; o.axis = 0; o.rise = ne > nw ? 1 : -1; }
  return o;
}
export function tileShape(world, x, y) { return classify(...world.corners(x, y)); }

/** True when the land tile touches the open sea (4-neighbourhood of a w×h footprint). */
export function touchesSea(get, n, x, y, w = 1, h = 1) {
  for (let k = 0; k < w; k++) if ((y > 0 && get((y - 1) * n + x + k) === WATER.SEA) || (y + h < n && get((y + h) * n + x + k) === WATER.SEA)) return true;
  for (let k = 0; k < h; k++) if ((x > 0 && get((y + k) * n + x - 1) === WATER.SEA) || (x + w < n && get((y + k) * n + x + w) === WATER.SEA)) return true;
  return false;
}

const STRICT = NET.RAIL | NET.HIGHWAY;
export const RESHAPE_ERRORS = {
  building: 'Un edificio impedisce di modificare il terreno',
  net: 'Una linea di trasporto impedisce di modificare il terreno',
  bridge: 'Un ponte o una galleria impedisce di modificare il terreno',
  flood: 'Il mare allagherebbe costruzioni esistenti',
  limit: 'Quota massima o minima raggiunta',
  far: 'Il dislivello è troppo grande da spianare',
};

/**
 * Moves corners to target heights, cascading to neighbours so that adjacent corners never differ by more than 1.
 * Works on a child draft: on failure the given draft is untouched.
 * opts: maxChanged (corner count limit), force (destroy what is in the way: used by disasters), keepWater (never touch wet tiles)
 */
export function reshape(draft, targets, opts = {}) {
  const n = draft.size, s = n + 1, d = draft.child(), queue = [];
  for (const [c, h] of targets) {
    if (h < 0 || h > MAX_HEIGHT) return { ok: false, error: RESHAPE_ERRORS.limit };
    if (d.H(c) !== h) d.setH(c, h);
    queue.push(c);
  }
  const relax = (nc, h) => {
    const v = d.H(nc), t = v < h - 1 ? h - 1 : v > h + 1 ? h + 1 : v;
    if (t === v) return true;
    if (targets.has(nc)) return false;
    d.setH(nc, t); queue.push(nc);
    return !opts.maxChanged || d.heights.size <= opts.maxChanged;
  };
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q], h = d.H(c), x = c % s, y = (c / s) | 0;
    if ((x > 0 && !relax(c - 1, h)) || (x < n && !relax(c + 1, h)) || (y > 0 && !relax(c - s, h)) || (y < n && !relax(c + s, h))) return { ok: false, error: RESHAPE_ERRORS.far };
  }
  let steps = 0;
  const tiles = new Set();
  for (const [c, h] of d.heights) {
    const old = draft.H(c);
    if (old === h) { d.heights.delete(c); continue; }
    steps += Math.abs(old - h);
    const x = c % s, y = (c / s) | 0;
    if (x < n && y < n) tiles.add(y * n + x);
    if (x > 0 && y < n) tiles.add(y * n + x - 1);
    if (x < n && y > 0) tiles.add((y - 1) * n + x);
    if (x > 0 && y > 0) tiles.add((y - 1) * n + x - 1);
  }
  if (!steps) return { ok: true, steps: 0, tiles };
  const wet = [];
  for (const i of tiles) {
    const x = i % n, y = (i / n) | 0;
    const id = d.get('bld', i);
    if (id) {
      if (!opts.force) return { ok: false, error: RESHAPE_ERRORS.building };
      d.removeBuilding(id, true);
    }
    const net = d.get('net', i), sh = d.shape(x, y);
    if (net) {
      let bad = null;
      if (net & (NET.BRIDGE | NET.TUNNEL)) bad = 'bridge';
      else if (DIRS.some(([dx, dy]) => d.inb(x + dx, y + dy) && d.get('net', i + dy * n + dx) & NET.BRIDGE && sharedEdgeChanged(draft, d, x, y, dx, dy))) bad = 'bridge';
      else if ((net & STRICT) && sh.kind !== 'flat' && sh.kind !== 'slope') bad = 'net';
      else if (sh.kind === 'steep' && net !== NET.WIRE) bad = 'net';
      if (bad) {
        if (!opts.force) return { ok: false, error: RESHAPE_ERRORS[bad] };
        for (const t of net & (NET.BRIDGE | NET.TUNNEL) ? spanOf(j => d.get('net', j), n, x, y).tiles : [i]) d.set('net', t, 0);
        if (!d.get('water', i)) { d.set('hazard', i, HAZ.RUBBLE); d.set('hazardT', i, 0); }
      }
    }
    const wat = d.get('water', i);
    if (wat && opts.keepWater) return { ok: false, error: 'L\'acqua impedisce di spianare qui' };
    if (wat === WATER.SEA && sh.max > d.sea) d.set('water', i, WATER.NONE);
    else if (wat === WATER.FRESH && sh.kind === 'steep') d.set('water', i, WATER.NONE);
    if (sh.max <= d.sea && d.get('water', i) !== WATER.SEA) wet.push(i);
  }
  // Sunken land next to the sea fills with sea water, and so does whatever low ground is connected to it.
  const isSea = i => d.get('water', i) === WATER.SEA;
  let front = wet.filter(i => neighbours(i, n).some(isSea));
  while (front.length) {
    const next = [];
    for (const i of front) {
      if (isSea(i) || d.shape(i % n, (i / n) | 0).max > d.sea) continue;
      if (d.get('bld', i) || d.get('net', i)) {
        if (!opts.force) return { ok: false, error: RESHAPE_ERRORS.flood };
        if (d.get('bld', i)) d.removeBuilding(d.get('bld', i));
        d.set('net', i, 0);
      }
      d.set('water', i, WATER.SEA); d.set('trees', i, 0); d.set('zone', i, 0); d.set('hazard', i, 0); d.set('hazardT', i, 0);
      next.push(...neighbours(i, n));
    }
    front = next;
  }
  // New sea may touch other low tiles changed in this same call; the loop above already followed them.
  d.commit();
  return { ok: true, steps, tiles };
}
function sharedEdgeChanged(a, b, x, y, dx, dy) {
  const s = a.size + 1, c = y * s + x;
  const e = dx === 1 ? [c + 1, c + s + 1] : dx === -1 ? [c, c + s] : dy === 1 ? [c + s, c + s + 1] : [c, c + 1];
  return e.some(k => a.H(k) !== b.H(k));
}
export function neighbours(i, n) {
  const x = i % n, r = [];
  if (i >= n) r.push(i - n);
  if (x < n - 1) r.push(i + 1);
  if (i < n * (n - 1)) r.push(i + n);
  if (x > 0) r.push(i - 1);
  return r;
}
export function tileCorners(x, y, n) { const s = n + 1, c = y * s + x; return [c, c + 1, c + s + 1, c + s]; }

/**
 * Finds the straight run of BRIDGE or TUNNEL tiles that (x,y) belongs to.
 * get(i) returns the net mask. Result: {axis (0 = x, 1 = y), flag, tiles[], ends[2] (tile index just outside each end, or -1 at the map border)}.
 */
export function spanOf(get, n, x, y) {
  const here = get(y * n + x), flag = here & NET.BRIDGE ? NET.BRIDGE : here & NET.TUNNEL ? NET.TUNNEL : 0;
  if (!flag) return null;
  const kinds = NET.ROAD | NET.RAIL | NET.TRAM | NET.HIGHWAY | NET.WIRE, main = here & kinds;
  const run = axis => {
    const step = axis ? n : 1, tiles = [y * n + x], ends = [];
    let score = 0;
    for (const dir of [-1, 1]) {
      let p = axis ? y : x, i = y * n + x;
      for (;;) {
        p += dir; i += dir * step;
        if (p < 0 || p >= n) { ends.push(-1); if (flag === NET.BRIDGE) score += 0.5; break; }
        const v = get(i);
        if (!(v & flag) || (flag === NET.BRIDGE && !(v & main))) { ends.push(i); if (flag === NET.BRIDGE ? v & main && !(v & NET.BRIDGE) : 0) score++; break; }
        if (dir < 0) tiles.unshift(i); else tiles.push(i);
      }
    }
    return { axis, flag, tiles, ends, score };
  };
  const a = run(0), b = run(1);
  return b.score > a.score || (b.score === a.score && b.tiles.length > a.tiles.length) ? b : a;
}

// ---------------------------------------------------------------- generator

const num = (v, def) => { if (v === true) return def; if (v === false) return 0; v = Number(v); return Number.isFinite(v) ? Math.max(0, Math.min(1, v > 1 ? v / 100 : v)) : def; };
const SIDES = { N: 0, E: 1, S: 2, W: 3, nord: 0, est: 1, sud: 2, ovest: 3, north: 0, east: 1, south: 2, west: 3, 0: 0, 1: 1, 2: 2, 3: 3 };
/** Accepts 0..1 or 0..100 sliders and booleans. coast: false | true | 'N'|'E'|'S'|'W' | 'island'. river: false | true | 0..3 */
export function normalizeTerrainOpts(t = {}) {
  t = t && typeof t === 'object' ? t : {};
  let coast = t.coast;
  if (coast === undefined || coast === true || coast === 'auto') coast = 'auto';
  else if (coast === 'island' || coast === 'isola') coast = 'island';
  else if (coast === false || coast === null || coast === 'none' || coast === 'nessuna' || coast === '') coast = 'none';
  else coast = SIDES[coast] !== undefined ? 'NESW'[SIDES[coast]] : 'auto';
  const river = t.river === undefined || t.river === true ? 1 : t.river === false ? 0 : Math.max(0, Math.min(3, Math.round(Number(t.river)) || 0));
  return { hills: num(t.hills, 0.5), water: num(t.water, 0.4), trees: num(t.trees, 0.5), coast, river };
}

function noiseField(rng) {
  const P = new Uint8Array(512), v = new Float32Array(256);
  const perm = rng.shuffle(Array.from({ length: 256 }, (_, i) => i));
  for (let i = 0; i < 512; i++) P[i] = perm[i & 255];
  for (let i = 0; i < 256; i++) v[i] = rng.next();
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  const at = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = f(x - xi), w = f(y - yi), X = xi & 255, Y = yi & 255;
    const a = v[P[X + P[Y]]], b = v[P[((X + 1) & 255) + P[Y]]], c = v[P[X + P[(Y + 1) & 255]]], d = v[P[((X + 1) & 255) + P[(Y + 1) & 255]]];
    return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
  };
  return (x, y, oct = 4) => { let s = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { s += at(x, y) * a; t += a; x = x * 2 + 17.3; y = y * 2 + 9.1; a *= 0.5; } return s / t; };
}
const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Lower envelope: afterwards no edge-adjacent corners differ by more than 1. Never raises anything. */
export function enforceSlopes(height, n) {
  const s = n + 1;
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    const c = y * s + x; let v = height[c];
    if (x) v = Math.min(v, height[c - 1] + 1);
    if (y) v = Math.min(v, height[c - s] + 1);
    height[c] = v;
  }
  for (let y = n; y >= 0; y--) for (let x = n; x >= 0; x--) {
    const c = y * s + x; let v = height[c];
    if (x < n) v = Math.min(v, height[c + 1] + 1);
    if (y < n) v = Math.min(v, height[c + s] + 1);
    height[c] = v;
  }
}
export function slopesValid(world) {
  const n = world.size, s = n + 1, h = world.height;
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    const c = y * s + x;
    if (h[c] > MAX_HEIGHT || (x < n && Math.abs(h[c] - h[c + 1]) > 1) || (y < n && Math.abs(h[c] - h[c + s]) > 1)) return false;
  }
  return true;
}

/** Marks as SEA every tile fully at or below sea level that is connected to the map border or to existing sea. */
export function recomputeSea(world) {
  const n = world.size, stack = [], low = i => world.maxH(i % n, (i / n) | 0) <= world.seaLevel;
  for (let i = 0; i < n * n; i++) {
    if (world.water[i] === WATER.SEA) { world.water[i] = WATER.NONE; if (low(i)) stack.push(i); }
    const x = i % n, y = (i / n) | 0;
    if ((x === 0 || y === 0 || x === n - 1 || y === n - 1) && low(i)) stack.push(i);
  }
  while (stack.length) {
    const i = stack.pop();
    if (world.water[i] === WATER.SEA || !low(i)) continue;
    world.water[i] = WATER.SEA; world.trees[i] = 0;
    stack.push(...neighbours(i, n));
  }
}

/** Share of dry tiles that are perfectly flat. */
export function flatShare(world) {
  const n = world.size; let flat = 0, land = 0;
  for (let i = 0; i < n * n; i++) if (!world.water[i]) { land++; if (world.isFlat(i % n, (i / n) | 0)) flat++; }
  return land ? flat / land : 0;
}
/** Fills an empty World in place. Deterministic for (seed, size, options). Relief is softened until a city fits. */
export function generateTerrain(world, options = {}, seed = 1) {
  const o = normalizeTerrainOpts(options), start = seed instanceof RNG ? seed.getState() : null;
  for (let hills = o.hills, k = 0; ; k++, hills *= 0.8) {
    if (start) seed.setState(start);
    const r = shapeTerrain(world, { ...o, hills }, seed);
    if (k === 6 || flatShare(world) >= 0.56 - 0.2 * o.hills) return { ...r, hills: o.hills };
  }
}
function shapeTerrain(world, o, seed) {
  const n = world.size, s = n + 1, sea = world.seaLevel;
  const rng = seed instanceof RNG ? seed : new RNG('terreno:' + seed);
  const fbm = noiseField(rng), H = world.height;
  const side = o.coast === 'auto' ? rng.int(4) : 'NESW'.indexOf(o.coast);
  const island = o.coast === 'island', hasSea = island || o.coast !== 'none';
  const ox = rng.range(0, 90), oy = rng.range(0, 90);
  const shore = n * (0.12 + 0.2 * o.water), gulf = n * (0.1 + 0.12 * o.water), centre = rng.range(0.32, 0.68);
  const islet = hasSea && !island && o.water > 0.25 && rng.chance(0.7) ? { t: centre + rng.range(-0.1, 0.1), d: rng.range(0.35, 0.6), r: n * rng.range(0.035, 0.06) } : null;
  const land = new Float32Array(s * s); // signed distance inland, in tiles
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    let d = n;
    if (hasSea) {
      const wob = (fbm(ox + x * 0.05, oy + y * 0.05, 3) - 0.5) * n * 0.16;
      if (island) d = n * (0.44 - 0.1 * o.water) - Math.hypot(x - n / 2, y - n / 2) + wob;
      else {
        const a = side === 0 ? y : side === 1 ? n - x : side === 2 ? n - y : x, t = (side % 2 ? y : x) / n; // a: distance from the sea border
        const bay = Math.exp(-(((t - centre) / 0.2) ** 2));
        const line = shore * 0.55 + gulf * 1.35 * bay;
        d = a - line + wob;
        if (islet) d = Math.max(d, islet.r - Math.hypot((t - islet.t) * n, a - line * islet.d) + wob * 0.2);
      }
    }
    land[y * s + x] = d;
  }
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    const c = y * s + x, d = land[c];
    let h;
    if (d < 0) h = sea + Math.max(-sea, Math.floor(d * 0.34));
    else {
      const inland = hasSea ? sm(n * 0.08, n * 0.6, d) : 0.6;
      const wx = (fbm(ox + 40 + x * 0.03, oy + y * 0.03, 2) - 0.5) * 14, wy = (fbm(ox + x * 0.03, oy + 40 + y * 0.03, 2) - 0.5) * 14;
      const big = fbm(ox + 7 + (x + wx) * 0.034, oy + 3 + (y + wy) * 0.034, 3), ridge = 1 - Math.abs(2 * fbm(ox + 70 + (x + wx) * 0.026, oy + 70 + (y + wy) * 0.026, 3) - 1);
      const bump = sm(0.5, 0.78, big) * 9 + sm(0.86, 1, ridge) * 5 * inland;
      h = sea + 1 + Math.round(o.hills * 2 * (bump * (0.35 + 0.65 * inland) + inland * 1.6) * sm(0, n * 0.07, d));
    }
    H[c] = Math.max(0, Math.min(MAX_HEIGHT, h));
  }
  despeckle(H, n);
  enforceSlopes(H, n);
  world.water.fill(0); world.trees.fill(0);

  // Fresh water: pins corner heights, then the envelope passes blend the banks.
  const wet = new Set();
  const flags = { land, hasSea };
  if (o.river) for (let r = 0; r < o.river; r++) carveRiver(world, rng, flags, wet, fbm, r);
  const lakes = Math.round(o.water * (n / 32) * rng.range(0.5, 1.1));
  for (let k = 0; k < lakes; k++) carveLake(world, rng, flags, wet, fbm);
  recomputeSea(world);
  for (const i of wet) if (world.water[i] === WATER.NONE && world.maxH(i % n, (i / n) | 0) - world.minH(i % n, (i / n) | 0) <= 1) world.water[i] = WATER.FRESH;

  // Woods: thicker on slopes and along rivers, none on beaches.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    if (world.water[i] || world.minH(x, y) <= sea) continue;
    const alt = (world.maxH(x, y) - sea) / 14, slope = world.isFlat(x, y) ? 0 : 0.1;
    const near = neighbours(i, n).some(j => world.water[j] === WATER.FRESH) ? 0.12 : 0;
    const grove = fbm(ox + 200 + x * 0.075, oy + 200 + y * 0.075, 3), p = grove + slope + near + alt * 0.14 - (0.83 - o.trees * 0.42);
    if (p > 0 && o.trees > 0) world.trees[i] = Math.min(4, 1 + Math.floor(p * 14 + rng.next() * 1.2));
    else if (rng.chance(0.025 * o.trees)) world.trees[i] = 1;
  }
  return { ...o, side: hasSea && !island ? 'NESW'[side] : null };
}

function despeckle(H, n) {
  const s = n + 1, src = new Uint8Array(H);
  for (let pass = 0; pass < 2; pass++) {
    src.set(H);
    for (let y = 1; y < n; y++) for (let x = 1; x < n; x++) {
      const c = y * s + x, v = src[c];
      let up = 0, dn = 0;
      for (const k of [c - 1, c + 1, c - s, c + s]) { if (src[k] > v) up++; else if (src[k] < v) dn++; }
      if (up >= 3) H[c] = v + 1; else if (dn >= 3) H[c] = v - 1;
    }
  }
}

function carveRiver(world, rng, { land, hasSea }, wet, fbm, index) {
  const n = world.size, s = n + 1, H = world.height, sea = world.seaLevel;
  const tileMin = i => { const x = i % n, y = (i / n) | 0; return Math.min(H[y * s + x], H[y * s + x + 1], H[(y + 1) * s + x], H[(y + 1) * s + x + 1]); };
  const isSea = i => { const x = i % n, y = (i / n) | 0; return Math.max(H[y * s + x], H[y * s + x + 1], H[(y + 1) * s + x], H[(y + 1) * s + x + 1]) <= sea; };
  // Spring: among random land tiles, the highest one that is far from the sea.
  let src = -1, best = -1;
  for (let k = 0; k < 160; k++) {
    const x = rng.int(3, n - 4), y = rng.int(3, n - 4), i = y * n + x;
    if (isSea(i) || wet.has(i)) continue;
    const score = tileMin(i) * 2.2 + (hasSea ? Math.min(land[y * s + x], n * 0.7) * 0.22 : Math.min(x, y, n - x, n - y) * 0.2) + rng.next() * 4;
    if (score > best) { best = score; src = i; }
  }
  if (src < 0) return;
  // Cheapest way down (Dijkstra with a bucket-free binary heap): climbing is expensive, wandering noise makes bends.
  const dist = new Float64Array(n * n).fill(Infinity), prev = new Int32Array(n * n).fill(-1), heap = [[0, src]];
  dist[src] = 0;
  const push = e => { let k = heap.push(e) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  let goal = -1;
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    const x = i % n, y = (i / n) | 0;
    if (i !== src && (wet.has(i) || (hasSea ? isSea(i) : x === 0 || y === 0 || x === n - 1 || y === n - 1))) { goal = i; break; }
    for (const j of neighbours(i, n)) {
      const up = Math.max(0, tileMin(j) - tileMin(i)), bend = fbm(500 + index * 31 + (j % n) * 0.11, 500 + ((j / n) | 0) * 0.11, 2);
      const nd = d + 1 + up * 9 + bend * bend * 11;
      if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push([nd, j]); }
    }
  }
  if (goal < 0) return;
  const path = [];
  for (let i = goal; i >= 0; i = prev[i]) path.push(i);
  path.reverse();
  if (path.length < 8) return;
  const last = path.length - (hasSea && isSea(goal) ? 1 : 0);
  let level = tileMin(path[0]);
  const pins = new Map(), pin = (c, h) => pins.set(c, Math.min(pins.get(c) ?? 99, h));
  const joins = wet.has(goal);
  for (let k = 0; k < last; k++) {
    const i = path[k], x = i % n, y = (i / n) | 0, next = path[k + 1], before = path[k - 1];
    const dir = next !== undefined ? next - i : i - before, straight = before === undefined || next === undefined || next - i === i - before;
    let want = Math.max(hasSea ? sea + 1 : 0, Math.min(level, tileMin(i), next !== undefined && !(hasSea && isSea(next)) ? tileMin(next) : level));
    if (joins && k === last - 1) want = Math.min(want, tileMin(i));
    const up = level, down = straight && k > 1 && want < level ? level - 1 : level;
    level = down;
    const wide = k > last * 0.55 && n >= 64;
    const cells = [[x, y]];
    if (wide) { const a = Math.abs(dir) === 1; if (a ? y + 1 < n : x + 1 < n) cells.push(a ? [x, y + 1] : [x + 1, y]); if (!straight && x + 1 < n && y + 1 < n) cells.push([x + 1, y + 1], [x + 1, y], [x, y + 1]); }
    for (const [cx, cy] of cells) {
      const c = cy * s + cx, vert = Math.abs(dir) === n, fwd = dir > 0;
      const hNear = fwd ? up : down, hFar = fwd ? down : up;
      pin(c, hNear); pin(c + 1, vert ? hNear : hFar); pin(c + s, vert ? hFar : hNear); pin(c + s + 1, hFar);
      wet.add(cy * n + cx);
    }
  }
  for (const [c, h] of pins) H[c] = Math.max(h, 0);
  enforceSlopes(H, n);
}

function carveLake(world, rng, { land }, wet, fbm) {
  const n = world.size, s = n + 1, H = world.height;
  for (let attempt = 0; attempt < 30; attempt++) {
    const r = rng.range(2, 3 + n / 32), cx = rng.int(Math.ceil(r) + 3, n - Math.ceil(r) - 4), cy = rng.int(Math.ceil(r) + 3, n - Math.ceil(r) - 4);
    if (land[cy * s + cx] < r + 5) continue;
    const cells = []; let lo = 99, hi = 0, clash = false;
    const R = Math.ceil(r) + 1;
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
      if (Math.hypot(x - cx, (y - cy) * 1.15) > r * (0.75 + 0.5 * fbm(900 + x * 0.3, 900 + y * 0.3, 2))) continue;
      cells.push([x, y]);
      if (wet.has(y * n + x)) clash = true;
      for (const c of [y * s + x, y * s + x + 1, (y + 1) * s + x, (y + 1) * s + x + 1]) { lo = Math.min(lo, H[c]); hi = Math.max(hi, H[c]); }
    }
    if (clash || hi - lo > 2 || cells.length < 6) continue;
    for (const [x, y] of cells) { for (const c of [y * s + x, y * s + x + 1, (y + 1) * s + x, (y + 1) * s + x + 1]) H[c] = lo; wet.add(y * n + x); }
    enforceSlopes(H, n);
    return;
  }
}
