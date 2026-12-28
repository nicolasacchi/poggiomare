// Connectivity helpers over world.net / world.under. Pure functions, used by simulation, renderer and commands.
// Direction bits: N=1, E=2, S=4, W=8 (same order as DIRS). Sides 0..3 = N,E,S,W.
import { NET, UNDER, WATER, DIRS } from './constants.js';
import { spanOf, neighbours } from './terrain.js';

export { spanOf };
export const STREET = NET.ROAD | NET.TRAM | NET.BIKE | NET.RAMP;
/** Families never share a lane: two of them on one tile means a crossing (or an overpass for highways). */
export const FAMILIES = [STREET, NET.RAIL, NET.WIRE, NET.HIGHWAY];
export const familyOf = bit => FAMILIES.find(f => f & bit) || 0;

/** Bits that `bit` can physically join on an adjacent tile. */
export function partners(bit) {
  switch (bit) {
    case NET.ROAD: return NET.ROAD | NET.RAMP;
    case NET.HIGHWAY: return NET.HIGHWAY | NET.RAMP;
    case NET.RAMP: return NET.RAMP | NET.ROAD | NET.HIGHWAY;
    default: return bit;
  }
}

/** {axis, flag, tiles, ends} of the bridge or tunnel on (x,y), or null. */
export const spanAt = (world, x, y) => spanOf(i => world.net[i], world.size, x, y, world);

/** True when the tunnel tile is one of the two mouths (road on the surface); inner tiles are buried. */
export function isTunnelMouth(world, x, y) {
  const s = spanAt(world, x, y), i = y * world.size + x;
  return !!s && s.flag === NET.TUNNEL && (s.tiles[0] === i || s.tiles[s.tiles.length - 1] === i);
}

/**
 * Deck geometry of a bridge, in height steps: {axis, tiles, h0, h1, at(k)} with k in 0..tiles.length along the axis.
 * The deck is a straight line between the two banks, which always end on a level edge.
 */
export function bridgeDeck(world, x, y) {
  const sp = spanAt(world, x, y);
  if (!sp || sp.flag !== NET.BRIDGE) return null;
  const n = world.size, a = sp.tiles[0], b = sp.tiles[sp.tiles.length - 1];
  const ax = a % n, ay = (a / n) | 0, bx = b % n, by = (b / n) | 0;
  const e0 = Math.max(world.corner(ax, ay), sp.axis ? world.corner(ax + 1, ay) : world.corner(ax, ay + 1));
  const e1 = Math.max(world.corner(bx + 1, by + 1), sp.axis ? world.corner(bx, by + 1) : world.corner(bx + 1, by));
  const h0 = sp.ends[0] < 0 ? e1 : e0, h1 = sp.ends[1] < 0 ? e0 : e1, len = sp.tiles.length;
  return { ...sp, h0, h1, at: k => h0 + (h1 - h0) * (k / len) };
}

/** Do adjacent tiles i -> i+dir join for this surface bit? Bridges and tunnels only join along their axis. */
export function connects(world, x, y, dir, bit) {
  const [dx, dy] = DIRS[dir], X = x + dx, Y = y + dy, net = world.net, n = world.size;
  if (!world.inb(X, Y)) return false;
  const a = net[y * n + x], b = net[Y * n + X];
  if (!(a & bit) || !(b & partners(bit))) return false;
  const special = NET.BRIDGE | NET.TUNNEL;
  if (!((a | b) & special) || bit === NET.WIRE) return true;
  const axis = dir % 2 ? 0 : 1;
  for (const [v, vx, vy, ox, oy] of [[a, x, y, X, Y], [b, X, Y, x, y]]) {
    if (!(v & special)) continue;
    const s = spanAt(world, vx, vy);
    if (s.axis !== axis) return false;
    const o = oy * n + ox;
    if (!s.tiles.includes(o) && s.ends[0] !== o && s.ends[1] !== o) return false;
  }
  return true;
}
/** 4-bit neighbour mask for autotiling and graph walks. */
export function neighborMask(world, x, y, bit) {
  let m = 0;
  for (let d = 0; d < 4; d++) if (connects(world, x, y, d, bit)) m |= 1 << d;
  return m;
}
export function underMask(world, x, y, bit) {
  let m = 0;
  if (!(world.under[y * world.size + x] & bit)) return 0;
  for (let d = 0; d < 4; d++) { const X = x + DIRS[d][0], Y = y + DIRS[d][1]; if (world.inb(X, Y) && world.under[Y * world.size + X] & bit) m |= 1 << d; }
  return m;
}

/** Surface tiles that give street access to lots: roads, tram and cycle lanes, not the ones buried in tunnels or on bridges. */
export function accessTiles(world, bits = NET.ROAD | NET.TRAM | NET.BIKE | NET.RAMP) {
  const out = [], { net } = world;
  for (let i = 0; i < net.length; i++) if (net[i] & bits && !(net[i] & (NET.TUNNEL | NET.BRIDGE))) out.push(i);
  return out;
}
/** Uint8 map: steps (8-neighbourhood) to the nearest access tile, up to max; 255 = out of reach. Does not cross water. */
export function roadDistance(world, max = 3, bits) {
  const n = world.size, d = new Uint8Array(n * n).fill(255);
  let front = accessTiles(world, bits);
  for (const i of front) d[i] = 0;
  for (let r = 1; r <= max; r++) {
    const next = [];
    for (const i of front) {
      const x = i % n, y = (i / n) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, j = Y * n + X;
        if (world.inb(X, Y) && d[j] === 255 && !world.water[j]) { d[j] = r; next.push(j); }
      }
    }
    front = next;
  }
  return d;
}
/** Nearest access tile {x,y,dist} within max tiles of a w×h footprint, or null. */
export function findRoadAccess(world, x, y, w = 1, h = 1, max = 3, bits = NET.ROAD | NET.TRAM | NET.BIKE | NET.RAMP) {
  const n = world.size;
  for (let r = 1; r <= max; r++) for (let Y = y - r; Y < y + h + r; Y++) for (let X = x - r; X < x + w + r; X++) {
    if (Math.max(x - X, X - (x + w - 1), y - Y, Y - (y + h - 1)) !== r || !world.inb(X, Y)) continue;
    const v = world.net[Y * n + X];
    if (v & bits && !(v & (NET.TUNNEL | NET.BRIDGE))) return { x: X, y: Y, dist: r };
  }
  return null;
}
export const hasRoadAccess = (world, x, y, w, h, max) => !!findRoadAccess(world, x, y, w, h, max);

/** Generic 4-connected labelling. pass(i) says whether tile i belongs to a component. -> {label:Int32Array (0 = none), sizes[], count} */
export function labelComponents(world, pass, joins = null) {
  const n = world.size, label = new Int32Array(n * n), sizes = [0], stack = [];
  for (let s = 0; s < n * n; s++) {
    if (label[s] || !pass(s)) continue;
    const id = sizes.length; let count = 0;
    label[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop(); count++;
      for (const j of neighbours(i, n)) if (!label[j] && pass(j) && (!joins || joins(i, j))) { label[j] = id; stack.push(j); }
    }
    sizes.push(count);
  }
  return { label, sizes, count: sizes.length - 1 };
}
export const conducts = (world, i) => !!(world.bld[i] || world.zone[i] || world.net[i] & NET.WIRE);
export const labelPower = world => labelComponents(world, i => conducts(world, i));
export const labelPipes = world => labelComponents(world, i => (world.under[i] & UNDER.PIPE) !== 0);
export const labelMetro = world => labelComponents(world, i => (world.under[i] & UNDER.METRO) !== 0);
export function labelNetwork(world, bit) {
  const n = world.size, dirOf = (i, j) => (j === i - n ? 0 : j === i + 1 ? 1 : j === i + n ? 2 : 3);
  const all = partners(bit);
  return labelComponents(world, i => (world.net[i] & (bit | (bit === NET.ROAD ? NET.RAMP : 0))) !== 0, (i, j) => {
    const v = world.net[i] & bit ? bit : world.net[i] & all & -(world.net[i] & all);
    return connects(world, i % n, (i / n) | 0, dirOf(i, j), v);
  });
}

/** Drivable graph with two levels so that highways fly over streets: node = tile (street) or tile + n² (highway). */
export function roadNeighbors(world, node, out = []) {
  const N = world.size * world.size, n = world.size, hi = node >= N, i = hi ? node - N : node, x = i % n, y = (i / n) | 0, v = world.net[i];
  out.length = 0;
  const bit = hi ? NET.HIGHWAY : NET.ROAD;
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d], j = i + dy * n + dx;
    if (v & bit && connects(world, x, y, d, bit)) out.push(world.net[j] & bit ? (hi ? j + N : j) : j);
    else if (!hi && v & NET.RAMP && connects(world, x, y, d, NET.RAMP) && world.net[j] & NET.HIGHWAY) out.push(j + N);
    if (!hi && v & NET.RAMP && v & NET.ROAD && world.inb(x + dx, y + dy) && world.net[j] & NET.HIGHWAY && !out.includes(j + N)) out.push(j + N);
  }
  return out;
}

/** Links with the four neighbours: networks that reach the map border. [{road,rail,wire,pipe,tiles:{road:[i..],...}} x4] */
export function edgeConnections(world) {
  const n = world.size, { x0, y0, x1, y1 } = world;
  return DIRS.map((_, side) => {
    const r = { road: false, rail: false, wire: false, pipe: false, tiles: { road: [], rail: [], wire: [], pipe: [] } };
    for (let k = side % 2 ? y0 : x0, to = side % 2 ? y1 : x1; k < to; k++) {
      const x = side === 1 ? x1 - 1 : side === 3 ? x0 : k, y = side === 0 ? y0 : side === 2 ? y1 - 1 : k, i = y * n + x, o = world.own?.[i] || 0, away = o && o >> 2 !== side, v = away && o & 1 ? 0 : world.net[i]; // what we carried on towards another neighbour is not a way to this one
      const add = key => { r[key] = true; r.tiles[key].push(i); };
      if (v && !(v & (NET.BRIDGE | NET.TUNNEL)) || (v && spanAt(world, x, y).axis === (side % 2 ? 0 : 1))) {
        if (v & (NET.ROAD | NET.HIGHWAY)) add('road');
        if (v & NET.RAIL) add('rail');
        if (v & NET.WIRE) add('wire');
      }
      if (world.under[i] & UNDER.PIPE && !(away && o & 2)) add('pipe');
    }
    return r;
  });
}

/** Tiles of land touching the sea, handy for ferries, ports and storms. */
export function coastTiles(world) {
  const out = [];
  for (let i = 0; i < world.water.length; i++) if (!world.water[i] && neighbours(i, world.size).some(j => world.water[j] === WATER.SEA)) out.push(i);
  return out;
}
