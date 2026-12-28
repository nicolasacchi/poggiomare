// Terrain: copy-on-write Draft shared by every command, the corner solver that keeps the slope invariant, and the generator.
import { WATER, NET, HAZ, MAX_HEIGHT, DIRS } from './constants.js';
import { RNG } from './rng.js';

const EMPTY = new Map();

/** Copy-on-write view over a World (or another Draft). Nothing touches the world until the command layer applies it. */
export class Draft {
  constructor(world, parent = null) {
    this.world = world; this.parent = parent; this.size = world.size; this.sea = world.seaLevel;
    this.cells = {}; this.flat = null; this.removed = new Map(); this.added = [];
  }
  child() { return new Draft(this.world, this); }
  get(layer, i) {
    for (let d = this; d; d = d.parent) { const m = d.cells[layer]; if (m) { const v = m.get(i); if (v !== undefined) return v; } }
    return this.world[layer][i];
  }
  set(layer, i, v) { (this.cells[layer] ??= new Map()).set(i, v); }
  /** Only a root draft moves corners (see reshape): `flat` is its full height map, missing until something moves. */
  H(c) { const d = this.parent || this; return (d.flat || this.world.height)[c]; }
  commit() {
    const p = this.parent;
    for (const l in this.cells) { const t = (p.cells[l] ??= new Map()); for (const [i, v] of this.cells[l]) t.set(i, v); }
    for (const [id, o] of this.removed) p.removed.set(id, o);
    p.added.push(...this.added);
  }
  inb(x, y) { return this.world.inb(x, y); }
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

const STRICT = NET.RAIL | NET.HIGHWAY, LANES = [NET.ROAD | NET.TRAM | NET.BIKE | NET.RAMP, NET.RAIL, NET.HIGHWAY];
/** Two families of ways on one tile: they meet on the level (a power line above them does not count). */
const crossing = net => { let c = 0; for (const f of LANES) if (net & f) c++; return c > 1; };
export const RESHAPE_ERRORS = {
  building: 'Un edificio impedisce di modificare il terreno',
  net: 'Una linea di trasporto impedisce di modificare il terreno',
  bridge: 'Un ponte o una galleria impedisce di modificare il terreno',
  crossing: 'Un incrocio deve restare in piano',
  flood: 'Il mare allagherebbe costruzioni esistenti',
  limit: 'Quota massima o minima raggiunta',
  far: 'Il dislivello è troppo grande da spianare',
};

/**
 * Moves corners to target heights, cascading to neighbours so that adjacent corners never differ by more than 1.
 * On failure the given draft (always a root draft) is left as it was.
 * targets: Map corner -> height, or for large areas a Uint8Array over all corners where 255 means free.
 * opts: maxChanged (corner count limit), force (destroy what is in the way: used by disasters), keepWater (the shoreline must not move, either way)
 */
export function reshape(draft, targets, opts = {}) {
  const n = draft.size, W = draft.world, s = n + 1, F = (draft.flat ??= draft.world.height.slice()), old = new Uint8Array(s * s).fill(255), moved = [], queue = [], max = opts.maxChanged || Infinity;
  const wide = targets instanceof Uint8Array, pinned = wide ? c => targets[c] !== 255 : c => targets.has(c);
  const fail = error => { for (const c of moved) F[c] = old[c]; return { ok: false, error }; };
  const move = (c, h) => { if (old[c] === 255) { old[c] = F[c]; moved.push(c); } F[c] = h; queue.push(c); };
  if (wide) { for (let c = 0; c < targets.length; c++) if (targets[c] !== 255 && targets[c] !== F[c]) move(c, targets[c]); } else for (const [c, h] of targets) {
    if (!(h >= 0 && h <= MAX_HEIGHT)) return fail(RESHAPE_ERRORS.limit);
    if (F[c] !== h) move(c, h);
  }
  const relax = (nc, h) => { // false when the neighbour cannot follow
    const v = F[nc], t = v < h - 1 ? h - 1 : v > h + 1 ? h + 1 : v;
    if (t === v) return true;
    if (pinned(nc)) return false;
    move(nc, t);
    return moved.length <= max;
  };
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q], h = F[c], x = c % s, y = (c / s) | 0;
    if ((x > W.x0 && !relax(c - 1, h)) || (x < W.x1 && !relax(c + 1, h)) || (y > W.y0 && !relax(c - s, h)) || (y < W.y1 && !relax(c + s, h))) return fail(RESHAPE_ERRORS.far);
  }
  let steps = 0;
  const seen = new Uint8Array(n * n), tiles = [], touch = i => { if (!seen[i]) { seen[i] = 1; tiles.push(i); } };
  for (const c of moved) {
    if (F[c] === old[c]) continue;
    steps += Math.abs(old[c] - F[c]);
    const x = c % s, y = (c / s) | 0, i = y * n + x;
    if (x < W.x1 && y < W.y1) touch(i);
    if (x > W.x0 && y < W.y1) touch(i - 1);
    if (x < W.x1 && y > W.y0) touch(i - n);
    if (x > W.x0 && y > W.y0) touch(i - n - 1);
  }
  if (!steps) return { ok: true, steps: 0, tiles };
  const d = draft.child(), wet = [], sea = d.sea, edgeMoved = (x, y, dx, dy) => { const c = y * s + x, [a, b] = dx === 1 ? [c + 1, c + s + 1] : dx === -1 ? [c, c + s] : dy === 1 ? [c + s, c + s + 1] : [c, c + 1]; return [a, b].some(k => old[k] !== 255 && old[k] !== F[k]); };
  for (const i of tiles) {
    const x = i % n, y = (i / n) | 0, c = y * s + x, nw = F[c], ne = F[c + 1], sw = F[c + s], se = F[c + s + 1], hi = Math.max(nw, ne, sw, se), lo = Math.min(nw, ne, sw, se);
    const id = d.get('bld', i);
    if (id) {
      if (!opts.force) return fail(RESHAPE_ERRORS.building);
      d.removeBuilding(id, true);
    }
    const net = d.get('net', i);
    if (net) {
      let bad = null;
      if (net & (NET.BRIDGE | NET.TUNNEL)) bad = 'bridge';
      else if (DIRS.some(([dx, dy]) => d.inb(x + dx, y + dy) && d.get('net', i + dy * n + dx) & NET.BRIDGE && edgeMoved(x, y, dx, dy))) bad = 'bridge';
      else if ((net & STRICT) && hi !== lo && !(hi - lo === 1 && ((nw === ne && sw === se) || (nw === sw && ne === se)))) bad = 'net';
      else if (hi - lo > 1 && net !== NET.WIRE) bad = 'net';
      else if (hi !== lo && crossing(net)) bad = 'crossing';
      if (bad) {
        if (!opts.force) return fail(RESHAPE_ERRORS[bad]);
        for (const t of net & (NET.BRIDGE | NET.TUNNEL) ? spanOf(j => d.get('net', j), n, x, y, W).tiles : [i]) d.set('net', t, 0);
        if (!d.get('water', i)) { d.set('hazard', i, HAZ.RUBBLE); d.set('hazardT', i, 0); }
      }
    }
    const wat = d.get('water', i);
    if (wat && opts.keepWater && !(wat === WATER.SEA && hi <= sea)) return fail('L\'acqua impedisce di spianare qui');
    if (wat === WATER.SEA && hi > sea) d.set('water', i, WATER.NONE);
    else if (wat === WATER.FRESH && hi - lo > 1) d.set('water', i, WATER.NONE);
    if (hi <= sea && d.get('water', i) !== WATER.SEA) wet.push(i);
  }
  // Sunken land next to the sea fills with sea water, and so does whatever low ground is connected to it.
  const isSea = i => d.get('water', i) === WATER.SEA;
  let front = wet.filter(i => neighbours(i, n, W).some(isSea));
  while (front.length) {
    const next = [];
    for (const i of front) {
      const c = i + ((i / n) | 0);
      if (isSea(i) || Math.max(F[c], F[c + 1], F[c + s], F[c + s + 1]) > sea) continue;
      if (opts.keepWater) return fail('Il mare allagherebbe lo scavo');
      if (d.get('bld', i) || d.get('net', i)) {
        if (!opts.force) return fail(RESHAPE_ERRORS.flood);
        if (d.get('bld', i)) d.removeBuilding(d.get('bld', i));
        d.set('net', i, 0);
      }
      d.set('water', i, WATER.SEA); d.set('trees', i, 0); d.set('zone', i, 0); d.set('hazard', i, 0); d.set('hazardT', i, 0);
      next.push(...neighbours(i, n, W));
    }
    front = next;
  }
  d.commit();
  return { ok: true, steps, tiles };
}
/** N, E, S, W of a tile; W: the known land they must lie in (a World), left out when the map is a whole square. */
export function neighbours(i, n, W = null) {
  const x = i % n, y = (i / n) | 0, r = [], a = W ? W.x0 : 0, b = W ? W.y0 : 0, c = W ? W.x1 : n, d = W ? W.y1 : n;
  if (y > b) r.push(i - n);
  if (x < c - 1) r.push(i + 1);
  if (y < d - 1) r.push(i + n);
  if (x > a) r.push(i - 1);
  return r;
}
export function tileCorners(x, y, n) { const s = n + 1, c = y * s + x; return [c, c + 1, c + s + 1, c + s]; }

/**
 * Finds the straight run of BRIDGE or TUNNEL tiles that (x,y) belongs to.
 * get(i) returns the net mask. Result: {axis (0 = x, 1 = y), flag, tiles[], ends[2] (tile index just outside each end, or -1 at the map border)}.
 */
export function spanOf(get, n, x, y, W = null) {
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
        if (W ? p < (axis ? W.y0 : W.x0) || p >= (axis ? W.y1 : W.x1) : p < 0 || p >= n) { ends.push(-1); if (flag === NET.BRIDGE) score += 0.5; break; }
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
  for (let y = world.y0; y <= world.y1; y++) for (let x = world.x0; x <= world.x1; x++) {
    const c = y * s + x;
    if (h[c] > MAX_HEIGHT || (x < world.x1 && Math.abs(h[c] - h[c + 1]) > 1) || (y < world.y1 && Math.abs(h[c] - h[c + s]) > 1)) return false;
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
/** The two fields a land is drawn from: how far inland a point is and how high it stands above the beach. They have no border: the known land is a window on them (see land.js). */
export function lieOfTheLand(n, o, rng) {
  const fbm = noiseField(rng), side = o.coast === 'auto' ? rng.int(4) : 'NESW'.indexOf(o.coast);
  const island = o.coast === 'island', hasSea = island || o.coast !== 'none';
  const ox = rng.range(0, 90), oy = rng.range(0, 90);
  const shore = n * (0.12 + 0.2 * o.water), gulf = n * (0.1 + 0.12 * o.water), centre = rng.range(0.32, 0.68);
  const islet = hasSea && !island && o.water > 0.25 && rng.chance(0.7) ? { t: centre + rng.range(-0.1, 0.1), d: rng.range(0.35, 0.6), r: n * rng.range(0.035, 0.06) } : null;
  const inlandOf = (x, y) => {
    if (!hasSea) return n;
    const wob = (fbm(ox + x * 0.05, oy + y * 0.05, 3) - 0.5) * n * 0.16;
    if (island) return n * (0.44 - 0.1 * o.water) - Math.hypot(x - n / 2, y - n / 2) + wob;
    const a = side === 0 ? y : side === 1 ? n - x : side === 2 ? n - y : x, t = (side % 2 ? y : x) / n; // a: distance from the sea border
    const line = shore * 0.55 + gulf * 1.35 * Math.exp(-(((t - centre) / 0.2) ** 2)), d = a - line + wob;
    return islet ? Math.max(d, islet.r - Math.hypot((t - islet.t) * n, a - line * islet.d) + wob * 0.2) : d;
  };
  const reliefOf = (x, y, d, hills) => {
    const inland = hasSea ? sm(n * 0.08, n * 0.6, d) : 0.6;
    const wx = (fbm(ox + 40 + x * 0.03, oy + y * 0.03, 2) - 0.5) * 14, wy = (fbm(ox + x * 0.03, oy + 40 + y * 0.03, 2) - 0.5) * 14;
    const big = fbm(ox + 7 + (x + wx) * 0.034, oy + 3 + (y + wy) * 0.034, 3), ridge = 1 - Math.abs(2 * fbm(ox + 70 + (x + wx) * 0.026, oy + 70 + (y + wy) * 0.026, 3) - 1);
    const bump = sm(0.5, 0.78, big) * 9 + sm(0.86, 1, ridge) * 5 * inland;
    return hills * 2 * (bump * (0.35 + 0.65 * inland) + inland * 1.6) * sm(0, n * 0.07, d);
  };
  return { fbm, side, island, hasSea, ox, oy, inlandOf, reliefOf };
}
function shapeTerrain(world, o, seed) {
  const n = world.size, s = n + 1, sea = world.seaLevel;
  const rng = seed instanceof RNG ? seed : new RNG('terreno:' + seed);
  const { fbm, side, island, hasSea, ox, oy, inlandOf, reliefOf } = lieOfTheLand(n, o, rng), H = world.height;
  const land = new Float32Array(s * s); // signed distance inland, in tiles
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) land[y * s + x] = inlandOf(x, y);
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    const c = y * s + x, d = land[c], h = d < 0 ? sea + Math.max(-sea, Math.floor(d * 0.34)) : sea + 1 + Math.round(reliefOf(x, y, d, o.hills));
    H[c] = Math.max(0, Math.min(MAX_HEIGHT, h));
  }
  despeckle(H, n);
  enforceSlopes(H, n);
  world.water.fill(0); world.trees.fill(0);

  // Fresh water: pins corner heights, then the envelope passes blend the banks.
  const wet = new Set();
  const flags = { land, hasSea, water: o.water };
  if (o.river) for (let r = 0; r < o.river; r++) carveRiver(world, rng, flags, wet, fbm, r);
  const lakes = Math.round(o.water * (n / 32) * rng.range(0.5, 1.1));
  for (let k = 0; k < lakes; k++) carveLake(world, rng, flags, wet, fbm);
  settleWater(world, wet);
  recomputeSea(world);
  for (const i of wet) if (world.water[i] === WATER.NONE) world.water[i] = WATER.FRESH;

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

/**
 * A river is a smooth centreline (cheapest way down, rounded and made to meander) with a width that grows toward the mouth.
 * The water level only ever goes down: long level reaches separated by single steps, the falls.
 */
function carveRiver(world, rng, { land, hasSea, water = 0.4 }, wet, fbm, index) {
  const n = world.size, s = n + 1, H = world.height, sea = world.seaLevel;
  const tileMin = i => { const c = i + ((i / n) | 0); return Math.min(H[c], H[c + 1], H[c + s], H[c + s + 1]); };
  const isSea = i => { const c = i + ((i / n) | 0); return Math.max(H[c], H[c + 1], H[c + s], H[c + s + 1]) <= sea; };
  // Spring: among random land tiles, the highest one that is far from the sea.
  let src = -1, best = -1;
  const clear = (x, y) => { for (const j of wet) if (Math.hypot(j % n - x, ((j / n) | 0) - y) < n * 0.17) return false; return true; }; // no stubby twins
  for (let k = 0; k < 160; k++) {
    const x = rng.int(3, n - 4), y = rng.int(3, n - 4), i = y * n + x;
    if (isSea(i) || (hasSea && land[y * s + x] < n * 0.14) || !clear(x, y)) continue;
    const score = tileMin(i) * 2.2 + (hasSea ? Math.min(land[y * s + x], n * 0.7) * 0.22 : Math.max(Math.abs(x - n / 2), Math.abs(y - n / 2)) * 0.2) + rng.next() * 4;
    if (score > best) { best = score; src = i; }
  }
  // Without a sea the river crosses the map: it leaves by a border far from its spring.
  const out = i => Math.hypot(i % n - src % n, ((i / n) | 0) - ((src / n) | 0)) > n * 0.62;
  const phase = rng.range(0, 6.283), swing = rng.range(0.7, 1.15);
  if (src < 0) return;
  // Cheapest way down (Dijkstra, binary heap, eight directions): climbing is expensive, wandering noise makes wide bends.
  const dist = new Float64Array(n * n).fill(Infinity), prev = new Int32Array(n * n).fill(-1), rough = new Float32Array(n * n).fill(-1), heap = [[0, src]];
  dist[src] = 0;
  const push = e => { let k = heap.push(e) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  let goal = -1;
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    const x = i % n, y = (i / n) | 0;
    if (i !== src && (wet.has(i) || (hasSea ? isSea(i) : (x === 0 || y === 0 || x === n - 1 || y === n - 1) && out(i)))) { goal = i; break; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy, j = Y * n + X;
      if ((!dx && !dy) || X < 0 || Y < 0 || X >= n || Y >= n) continue;
      if (rough[j] < 0) { const v = fbm(500 + index * 31 + X * 0.075, 500 + Y * 0.075, 2), rim = Math.min(X, Y, n - 1 - X, n - 1 - Y); rough[j] = 1 + v * v * 12 + (rim < 5 ? (5 - rim) * 1.5 : 0); }
      const nd = d + rough[j] * (dx && dy ? 1.4142 : 1) + Math.max(0, tileMin(j) - tileMin(i)) * 9;
      if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push([nd, j]); }
    }
  }
  if (goal < 0) return;
  const path = [];
  for (let i = goal; i >= 0; i = prev[i]) path.push([i % n + 0.5, ((i / n) | 0) + 0.5]);
  path.reverse();
  if (path.length < 8) return;
  const joins = wet.has(goal), main = joins ? tileMin(goal) : 0;

  // Rounding: a few control points, swung sideways where the ground is gentle, then corner cutting.
  const step = Math.max(4, Math.min(7, path.length / 5)), knots = [];
  for (let q = 0; q < path.length - 1 - step * 0.6; q += step) knots.push(path[Math.round(q)]);
  knots.push(path[path.length - 1]);
  for (let k = 1; k < knots.length - 1; k++) {
    const [ax, ay] = knots[k - 1], [bx, by] = knots[k + 1], l = Math.hypot(bx - ax, by - ay) || 1, [x, y] = knots[k];
    let lo = 99, hi = 0;
    for (let v = -3; v <= 3; v += 3) for (let u = -3; u <= 3; u += 3) { const c = clampInt(y + v, n) * s + clampInt(x + u, n); lo = Math.min(lo, H[c]); hi = Math.max(hi, H[c]); }
    const a = Math.sin(phase + k * 1.75) * swing * 3.3 / (1 + (hi - lo) * 0.8);
    knots[k] = [Math.max(2, Math.min(n - 2, x - (by - ay) / l * a)), Math.max(2, Math.min(n - 2, y + (bx - ax) / l * a))];
  }
  { // carry the stream past its end, into the sea, the other river or over the map border
    const [ax, ay] = knots[knots.length - 2], [bx, by] = knots[knots.length - 1], l = Math.hypot(bx - ax, by - ay) || 1, e = joins ? 0.8 : 5;
    knots.push([bx + (bx - ax) / l * e, by + (by - ay) / l * e]);
  }
  let line = knots;
  for (let pass = 0; pass < 3; pass++) {
    const out = [line[0]];
    for (let k = 0; k < line.length - 1; k++) { const [ax, ay] = line[k], [bx, by] = line[k + 1]; out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]); }
    out.push(line[line.length - 1]); line = out;
  }
  const px = [], py = [], GAP = 0.25; // evenly spaced samples
  for (let k = 0, rest = 0; k < line.length - 1; k++) {
    const [ax, ay] = line[k], [bx, by] = line[k + 1], l = Math.hypot(bx - ax, by - ay);
    let t = rest; for (; t < l; t += GAP) { px.push(ax + (bx - ax) * t / l); py.push(ay + (by - ay) * t / l); }
    rest = t - l;
  }
  if (!joins && hasSea) for (let k = 40; k < px.length; k++) if (land[clampInt(py[k], n) * s + clampInt(px[k], n)] < -1.5) { px.length = py.length = k; break; } // islets off the mouth stay whole
  const m = px.length, R = new Float32Array(m), L = new Float32Array(m);
  const mouth = Math.max(1.05, (0.35 + n / 62) * (0.8 + water * 0.5) * Math.min(1, m * GAP / (n * 0.45)) * (joins ? 0.62 : 1));
  for (let k = 0; k < m; k++) {
    const t = k / (m - 1), left = (m - 1 - k) * GAP;
    R[k] = (0.74 + (mouth - 0.74) * t ** 0.85) * (1 + (fbm(700 + index * 17 + k * 0.03, 3, 2) - 0.5) * 0.5 * t);
    if (!joins && hasSea) R[k] *= 1 + 0.55 * sm(11, 4, left); // estuary
    if (R[k] < 0.74) R[k] = 0.74; // anything thinner would break into diagonal beads
  }
  // Level: never above the ground it crosses, never climbing, at most one step every two tiles.
  for (let k = m - 1; k >= 0; k--) {
    const q = R[k] + 0.75; let lo = 99;
    for (let y = Math.max(0, Math.ceil(py[k] - q)); y <= Math.min(n, py[k] + q); y++) for (let x = Math.max(0, Math.ceil(px[k] - q)); x <= Math.min(n, px[k] + q); x++) if ((x - px[k]) ** 2 + (y - py[k]) ** 2 <= q * q) lo = Math.min(lo, H[y * s + x]);
    L[k] = Math.min(lo, k + 1 < m ? L[k + 1] + GAP / 2 : 99);
  }
  let level = 99;
  for (let k = 0; k < m; k++) {
    const inlet = !joins && hasSea && land[clampInt(py[k], n) * s + clampInt(px[k], n)] < 2.5;
    level = Math.min(level, Math.max(inlet ? sea : joins ? Math.max(main, sea + 1) : sea + 1, Math.floor(L[k])));
    L[k] = level;
  }
  // Raster: every corner and tile centre belongs to its nearest sample.
  const near = new Float32Array(s * s).fill(99), own = new Int32Array(s * s), cn = new Float32Array(n * n).fill(99), co = new Int32Array(n * n);
  for (let k = 0; k < m; k++) {
    const q = R[k] + 1.6, x0 = Math.max(0, Math.floor(px[k] - q)), x1 = Math.min(n, Math.ceil(px[k] + q)), y0 = Math.max(0, Math.floor(py[k] - q)), y1 = Math.min(n, Math.ceil(py[k] + q));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let d = Math.hypot(x - px[k], y - py[k]); const c = y * s + x;
      if (d < near[c]) { near[c] = d; own[c] = k; }
      if (x < n && y < n && (d = Math.hypot(x + 0.5 - px[k], y + 0.5 - py[k])) < cn[y * n + x]) { cn[y * n + x] = d; co[y * n + x] = k; }
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    if (cn[i] > R[co[i]]) continue;
    for (const c of tileCorners(x, y, n)) H[c] = Math.min(H[c], L[own[c]]);
    wet.add(i);
  }
  enforceSlopes(H, n);
}
const clampInt = (v, n) => Math.max(0, Math.min(n, Math.round(v)));
/** Fresh water runs over flats and single steps only: digs whatever is steeper, together with its banks. */
function settleWater(world, wet) {
  const n = world.size, H = world.height;
  for (let pass = 0, dug = true; dug && pass < 40; pass++) {
    dug = false;
    for (const i of wet) {
      const cs = tileCorners(i % n, (i / n) | 0, n), lo = Math.min(H[cs[0]], H[cs[1]], H[cs[2]], H[cs[3]]);
      for (const c of cs) if (H[c] > lo + 1) { H[c] = lo + 1; dug = true; }
    }
    if (dug) enforceSlopes(H, n);
  }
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
