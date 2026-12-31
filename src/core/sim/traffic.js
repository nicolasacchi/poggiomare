// Real sampled trips. Every month a representative set of workers leaves home, walks to a street or stop, and looks
// for a job through a layered graph (walking, road, highway, bus, tram, rail, metro, bike, ferry). The cheapest route
// wins, so mode choice emerges from the network the player built. Vehicles met on the way become traffic.
import { outletOf } from '../region.js';
import { NET, UNDER } from '../constants.js';
import { spanAt, findRoadAccess } from '../networks.js';
import { firstFill } from '../world.js';
import { defOf, capacityOf, DOORS } from './shared.js';
import { clamp, clamp01, curve, wipe, copy, sameOver } from './util.js';
import { felt, ways, rode } from '../life/index.js';
import { PACE } from '../life/lines-ways.js';

const WALK = 0, ROAD = 1, HWY = 2, BUS = 3, TRAM = 4, RAIL = 5, METRO = 6, BIKE = 7, FERRY = 8, MODES = 9;
const LINE = { [BUS]: 9, [TRAM]: 10, [METRO]: 11 }, LBUS = 9, LTRAM = 10, LMETRO = 11, ALL = 12, DRAWN = 1 << LBUS | 1 << LTRAM | 1 << LMETRO, USUAL = (1 << MODES) - 1; // the lines drawn by the player run on layers of their own, above those of the usual service; they exist only while there are some (life/lines.js)
export const MODE_NAMES = ['walk', 'car', 'car', 'bus', 'tram', 'rail', 'metro', 'bike', 'ferry'];
const MAXC = 900;            // cost budget of a trip; 10 units are one minute
const POOL = 90000, MAX_SETTLED = 5000;
const WEST = 1, EAST = 2, NORTH = 4, SOUTH = 8, SWAP = 16, RAMPS = 32, LINK = 64; // one byte for each tile of each layer, see lanes()
const REACH = 3;             // tiles between a lot and its nearest street or stop
const TRIPS_PER_DAY = 20, WORK_DAYS = 26;
const CAP_ROAD = 950, CAP_HWY = 4200;

// One number per tile for everything that opens or closes a way; false when any has changed since the last look.
function sameWays(sign, net, under, water, hazard, n, A) {
  let same = true;
  for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { const h = hazard[i], c = net[i] | (under[i] & UNDER.METRO ? 1024 : 0) | (water[i] ? 2048 : 0) | (h && h !== 6 ? 4096 : 0); if (sign[i] !== c) { sign[i] = c; same = false; } }
  return same;
}
/** The mode of most of a journey, from the tiles on each layer: a line and the usual service of the same kind are one mode. The tiles of the highway go to the car. */
export function mainOf(use) {
  use[ROAD] += use[HWY]; use[HWY] = 0; let best = WALK, bn = 0; for (let m = 1; m < MODES; m++) { const u = m === BUS || m === TRAM || m === METRO ? use[m] + use[LINE[m]] : use[m]; if (u > bn && u > 1) { bn = u; best = m; } } return best;
}
export class Traffic {
  constructor(sim, bare = false) {
    this.sim = sim; const N = this.N = bare ? 0 : sim.n * sim.n; this.n = sim.n;
    this.mask = new Uint16Array(N);          // which layers exist on each tile
    this.board = new Uint16Array(N);         // which layers can be boarded / left on foot here
    this.link = new Uint8Array(N);           // metro<->rail interchange tiles
    this.access = new Int32Array(N);         // nearest door tile within reach, -1 none; good only inside `reached`: what is outside has never been written
    this.jobs = new Float32Array(N); this.left = new Float32Array(N);
    this.sink = new Uint8Array(N);
    this.axis = new Uint8Array(N);           // bridges and tunnels only join along their axis: 1 = east-west, 2 = north-south
    this.flow = new Float32Array(N); this.foot = new Float32Array(N); this.footfall = new Float32Array(N);
    this.key = this.par = this.lane = this.had = this.at = null; this.g = this.aw = this.L = 0; this.x0 = this.y0 = 0;
    this.gate = new Uint8Array(N); this.stepCost = -1;
    this.head = new Int32Array(MAXC + 1); this.nxt = new Int32Array(bare ? 0 : POOL); this.val = new Int32Array(bare ? 0 : POOL); this.top = 0;
    this.sign = new Uint16Array(N); this.stops = []; this.era = -1; // what the graph was built from
    this.q = new Int32Array(N);
    this.origins = []; this.cum = []; 
    this.ext = [0, 0, 0, 0]; this.extCap = [0, 0, 0, 0];
    const m = this.m = Math.ceil(sim.n / 8), K = m * m; this.mem = { work: new Float32Array(K).fill(1), ship: new Float32Array(K).fill(0.5), trip: new Float32Array(K).fill(0.65) }; this.outlets = 0;
    this.use = new Int32Array(ALL); this.layers = MODES; this.cj = this.cl = this.trip = this.haul = null; this.workers = this.jobTotal = this.month = this.weight = this.tripNo = this.offset = this.carShare = this.carCost = this.transitK = 0; this.seen = null; /* the traffic a driver expects, when it is not the one on the map: see feel() */ // every field from the start: the engine compiles search() once
    this.fee = null; this.tolls = new Int16Array(3); this.tolled = false; this.lines = this.laid = this.light = null; /* light: tiles of bridges that carry no bus and no tram today (life/wear.js); the price of getting on at the stops of the lines drawn by the player, see life/lines.js: row fee[place] of tolls, one column each for bus, tram and metro; row 0 is nothing more */
    this.driver = false; /* the worker on his way now has a car */
    this.reached = null; this.resetStats(); this.res = { cost: 0, mode: 0, end: -1, found: 0 }; if (!bare) this.resize();
  }
  /** Another traffic of the same town, to try what is not there (life/lines-try.js). It shares every array: who uses it gives it copies of those it will write. Same fields in the same order, so that search() stays compiled for one kind of object. */
  twin() { const T = new Traffic(this.sim, true); for (const k in this) T[k] = this[k]; T.chains = null; return T; }
  /**
   * What the searches need for every tile of every layer covers only the worked area, tile by tile and row by row: it is by far the largest memory of the town.
   * key, par: search number with cost, and where one came from; lane: where one can go from here, worked out with the graph (directions and changes of mode); at: the tile of the map.
   */
  resize() {
    const A = this.sim.area, w = this.aw = A.x1 - A.x0, h = A.y1 - A.y0, L = this.L = w * h; this.x0 = A.x0; this.y0 = A.y0; this.era = -1; this.g = 0;
    const o = this.reached, n = this.n; for (let y = A.y0; y < A.y1; y++) if (!o || y < o.y0 || y >= o.y1) this.access.fill(-1, y * n + A.x0, y * n + A.x1); else { this.access.fill(-1, y * n + A.x0, y * n + o.x0); this.access.fill(-1, y * n + o.x1, y * n + A.x1); } this.reached = { ...A };
    this.key = new Int32Array(L * this.layers); this.par = new Int32Array(L * this.layers); this.lane = new Uint8Array(L * this.layers); this.had = new Uint16Array(L); this.fee = new Uint16Array(L); this.tolled = false; const at = this.at = new Int32Array(L);
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) at[k++] = (A.y0 + y) * this.n + A.x0 + x;
  }
  /** So many layers: nine, and up to three more for the lines of the player. */
  deepen(layers) { layers = Math.max(MODES, layers); if (layers === this.layers) return; this.layers = layers; const size = this.L * layers; this.key = new Int32Array(size); this.par = new Int32Array(size); this.lane = new Uint8Array(size); this.had?.fill(0); }
  /** The nearest door of any tile, or -1. */
  door(i) { const r = this.reached, x = i % this.n, y = (i / this.n) | 0; return x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1 ? this.access[i] : -1; }
  /** The place of a tile in those arrays. */
  loc(i) { return (((i / this.n) | 0) - this.y0) * this.aw + i % this.n - this.x0; }
  /** Something other than the map changed the ways: the graph is made again at the next look. */
  stale() { this.era = -1; }
  /** What drivers expect on the streets, after a change of the rules and at the start of a month. */
  feel() { this.seen = felt(this.sim); }
  resetStats() { this.stat = { trips: 0, cost: 0, isolated: 0, jobless: 0, external: 0, modes: new Float64Array(MODES) }; }

  // Streets, tracks, tunnels, stops and the nearest door of every lot. Checked daily, rebuilt only when something changed,
  // so that a new street opens its lots the next morning.
  *graph() {
    const A = this.sim.area, { sim, n, N, mask, board, access, q, sign, stops } = this, { world, state } = sim, { net, under, water } = world;
    const T = sim.eff.transport, era = (T > 0 ? 1 : 0) + (state.year >= 1970 ? 2 : 0);
    let same = this.era === era, k = 0; this.era = era;
    if (!(yield* sameOver(A, B => sameWays(sign, net, under, water, world.hazard, n, B)))) same = false;
    for (const b of world.buildings.values()) if (defOf(b.type)?.cat === 'transport' && b.powered && !b.abandoned) { if (stops[k] !== b.id) { stops[k] = b.id; same = false; } k++; }
    if (stops.length !== k) { stops.length = k; same = false; }
    if (same) return;
    this.era = -1; yield;                                          // an interrupted rebuild must not pass for a finished one
    for (const a of [mask, board, this.link, this.axis]) wipe(a, n, A); wipe(access, n, A, -1);
    for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
      const v = net[i]; let m = 0;
      if (v & DOORS) m |= 1 << WALK;
      if (v & (NET.ROAD | NET.RAMP)) m |= 1 << ROAD;
      if (v & (NET.HIGHWAY | NET.RAMP)) m |= 1 << HWY;
      if (v & NET.TRAM) { m |= 1 << TRAM; board[i] |= 1 << TRAM; }
      if (v & NET.RAIL) m |= 1 << RAIL;
      if (v & NET.BIKE && state.year >= 1970) { m |= 1 << BIKE; board[i] |= 1 << BIKE; }
      if (under[i] & UNDER.METRO) m |= 1 << METRO;
      if (water[i]) m |= 1 << FERRY;
      const h = world.hazard[i];
      if (h && h !== 6) m = 0;                       // fires, floods and rubble close the way
      mask[i] = m;
      if (v & (NET.BRIDGE | NET.TUNNEL)) { const sp = spanAt(world, i % n, (i / n) | 0); if (sp) this.axis[i] = sp.axis ? 2 : 1; }
    } if ((y & 15) === 15) yield; }
    this.stations = 0;
    for (const b of world.buildings.values()) {
      const d = defOf(b.type);
      if (!d || d.cat !== 'transport' || b.abandoned || !b.powered || T <= 0) continue;
      const kind = { t_rail: RAIL, t_metro: METRO, t_ferry: FERRY, t_junction: -1, t_bus: BUS, m_ebus: BUS }[b.type];
      if (kind === BUS) {
        const r = d.radius, cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2;
        for (let y = Math.max(A.y0, Math.ceil(cy - r)); y <= Math.min(A.y1 - 1, cy + r); y++) for (let x = Math.max(A.x0, Math.ceil(cx - r)); x <= Math.min(A.x1 - 1, cx + r); x++) {
          const i = y * n + x;
          if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && mask[i] & (1 << ROAD) && net[i] & NET.ROAD) { mask[i] |= 1 << BUS; board[i] |= 1 << BUS; }
        }
        if ((++this.stations & 15) === 0) yield; continue;
      }
      this.stations++; this.path(b); if ((this.stations & 15) === 0) yield;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
        const i = y * n + x;
        mask[i] |= 1 << WALK;
        if (kind === -1) {
          // an interchange joins the tunnel below with any track on its border
          for (let k = 0; k < 4; k++) { const xx = x + (k === 1) - (k === 3), yy = y + (k === 2) - (k === 0); if (world.inb(xx, yy)) { const j = yy * n + xx; if (under[j] & UNDER.METRO) { mask[i] |= 1 << METRO; } if (net[j] & NET.RAIL) mask[i] |= 1 << RAIL; } }
          if (under[i] & UNDER.METRO) mask[i] |= 1 << METRO;
          this.link[i] = 1;
        } else { mask[i] |= 1 << kind; board[i] |= 1 << kind; }
      }
    }
    this.lines = this.laid = this.light = null; if (this.tolled) { this.fee.fill(0); this.tolled = false; } ways(this, sim); this.deepen(this.lines ? this.lines.length : MODES); yield;
    // nearest door tile for every lot, up to three tiles away
    let from = 0, to = 0;
    for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, z = y * n + A.x1; i < z; i++) if (mask[i] & (1 << WALK) && !(net[i] & (NET.BRIDGE | NET.TUNNEL))) { access[i] = i; q[to++] = i; }
    let tail = to;
    for (let r = 0; r < REACH; r++) {
      for (let k = from; k < to; k++) {
        const i = q[k], x = i % n, y = (i / n) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < A.x0 || yy < A.y0 || xx >= A.x1 || yy >= A.y1) continue;
          const j = yy * n + xx;
          if (access[j] < 0 && !water[j]) { access[j] = access[i]; q[tail++] = j; }
        }
        if ((k & 511) === 511) yield;
      }
      from = to; to = tail;
    }
    for (let y = A.y0; y < A.y1; y++) { if ((y & 31) === 0) yield; this.lanes(y * n + A.x0, y * n + A.x1); }
    this.era = era;
  }
  // The moves open at every tile of every layer in one byte: the searches settle thousands of nodes for each trip and would
  // otherwise read the masks and the axes of the four neighbours every time.
  // Only the layers that a tile has are worked out: nobody ever stands on the others (the board counts too: a track under rubble keeps its stop). What was there before goes back to zero, and what is zero is
  // not written: most of a wide land never costs these nine bytes. had: the layers written the last time.
  lanes(from, to) {
    const { n, L, aw, mask, board, axis, lane, link, had, layers } = this, { net } = this.sim.world, last = L - aw;
    for (let t = from, q = this.loc(from); t < to; t++, q++) {
      const k = mask[t], on = board[t], set = k ? k | on & USUAL : 0, all = set | had[q]; if (!all) continue; const x = q % aw, here = axis[t]; had[q] = set; // of the lines of the player only where they run
      for (let m = 0; m < layers && all >> m; m++) {
        const node = m * L + q, bit = 1 << m; if (!(set & bit)) { if (all & bit) lane[node] = 0; continue; }
        const free = m === METRO || m === FERRY || m === LMETRO; let v = 0;                          // tunnels of the metro and ferries know no axis
        if (free || here !== 2) { if (x > 0 && mask[t - 1] & bit && (free || axis[t - 1] !== 2)) v |= WEST; if (x < aw - 1 && mask[t + 1] & bit && (free || axis[t + 1] !== 2)) v |= EAST; }
        if (free || here !== 1) { if (q >= aw && mask[t - n] & bit && (free || axis[t - n] !== 1)) v |= NORTH; if (q < last && mask[t + n] & bit && (free || axis[t + n] !== 1)) v |= SOUTH; }
        if (m === WALK ? on : k & 1 && (m === ROAD || on & bit)) v |= SWAP;
        if ((m === ROAD || m === HWY) && net[t] & NET.RAMP) v |= RAMPS; if ((m === METRO || m === RAIL) && link[t] || m === LMETRO && link[t] & 2) v |= LINK;
        lane[node] = v;
      }
    }
  }
  // This month's workforce and job offers.
  *begin() {
    yield* this.graph(); this.feel();
    const { sim, n } = this, A = sim.area, { world, state } = sim, T = sim.eff.transport;
    wipe(this.jobs, n, A); wipe(this.sink, n, A); yield; wipe(this.flow, n, A); wipe(this.foot, n, A); yield;
    this.origins.length = this.cum.length = 0;
    let workers = 0, jobs = 0, k = 0; const share = sim.workShare;
    for (const b of world.buildings.values()) {
      const d = defOf(b.type); if (!d || b.abandoned) continue;
      if (d.sector === 'R' || d.housing) { const w = (b.people || 0) * share; if (w > 0) { workers += w; this.origins.push(b.id); this.cum.push(workers); } }
      const j = d.sector === 'C' || d.sector === 'I' ? capacityOf(b, d) * (d.sector === 'I' ? sim.automation : 1) : d.jobs || 0;
      if (j > 0) { const a = this.accessOf(b); if (a >= 0) { this.jobs[a] += j; jobs += j; } }
      if (d.cat === 'port' || (b.type === 't_rail' && b.powered)) { const a = this.accessOf(b); if (a >= 0) this.sink[a] = 1; }
      if ((++k & 127) === 0) yield;
    }
    yield; copy(this.left, this.jobs, n, A);
    for (let s = 0; s < 4; s++) {
      let e = 0;
      if (sim.linkTile.road[s] >= 0) { e += outletOf(state, s, 1500); this.sink[sim.linkTile.road[s]] = 1; }
      if (sim.linkTile.rail[s] >= 0) { e += outletOf(state, s, 2500); this.sink[sim.linkTile.rail[s]] = 1; }
      this.ext[s] = this.extCap[s] = e;
    }
    this.workers = workers; this.jobTotal = jobs;
    this.month = workers > 0 ? Math.min(TRIPS_PER_DAY * WORK_DAYS, Math.max(30, Math.ceil(workers / 4))) : 0;
    this.weight = this.month ? workers / this.month : 0;
    this.offset = sim.rng.next(); this.tripNo = 0; this.oi = 0;
    this.resetStats();
    this.carShare = curve([[1900, 0.55], [1930, 0.65], [1960, 0.85], [2000, 0.92], [2050, 0.88], [2150, 0.85]], state.year);
    this.carCost = curve([[1900, 17], [1920, 14], [1950, 11], [1980, 10], [2150, 9]], state.year);
    this.transitK = clamp((1 - sim.fx.transit) * (1.9 - 0.9 * T), 0.35, 1.9);
  }
  // A footpath from the nearest street (within reach) to a station door.
  path(b) {
    const { mask, n } = this, { world } = this.sim, { net, water } = world; let best = -1, bd = 99, sx = 0, sy = 0;
    for (let y = b.y - REACH; y < b.y + b.h + REACH; y++) for (let x = b.x - REACH; x < b.x + b.w + REACH; x++) {
      if (!world.inb(x, y)) continue; const i = y * n + x; if (!(net[i] & DOORS) || net[i] & (NET.BRIDGE | NET.TUNNEL)) continue;
      const tx = clamp(x, b.x, b.x + b.w - 1), ty = clamp(y, b.y, b.y + b.h - 1), d = Math.abs(x - tx) + Math.abs(y - ty); if (d < bd) { bd = d; best = i; sx = tx; sy = ty; }
    }
    if (best < 0) return;
    let x = best % n, y = (best / n) | 0;
    while (x !== sx || y !== sy) { if (x !== sx) x += Math.sign(sx - x); else y += Math.sign(sy - y); const i = y * n + x; if (water[i]) return; mask[i] |= 1 << WALK; }
  }
  accessOf(b) {
    const n = this.n;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const a = this.door(y * n + x); if (a >= 0) return a; }
    // a quarter that floats is moored: a gangway reaches the nearest street within three tiles, the same distance the builder was asked for
    if (!this.sim.world.water[b.y * n + b.x]) return -1; const q = findRoadAccess(this.sim.world, b.x, b.y, b.w, b.h, REACH, NET.ROAD | NET.TRAM | NET.BIKE); return q ? this.door(q.y * n + q.x) : -1;
  }
  // Minutes per tile for every level of traffic: worked out once a month instead of at every step of every trip.
  steps(k) { const T = { road: new Uint16Array(256), hwy: new Uint16Array(256), bus: new Uint16Array(256), line: new Uint16Array(256) }; for (let v = 0; v < 256; v++) { const j = v / 255; T.road[v] = this.carCost * k * (1 + 2.6 * j * j) | 0; T.hwy[v] = 4 + (8 * j * j | 0); T.bus[v] = 11 * (1 + 1.2 * j * j) | 0; T.line[v] = PACE.bus * (1 + 1.2 * j * j) | 0; } return T; }
  // A node is remembered as (search number, cost) in one integer, so that nothing has to be wiped between two trips.
  push(node, cost, from) {
    const key = this.g * 1024 + cost, old = this.key[node];
    if (cost > MAXC || (old <= key && old >= key - cost) || this.top >= POOL) return;
    this.key[node] = key; this.par[node] = from;
    const e = this.top++; this.val[e] = node; this.nxt[e] = this.head[cost]; this.head[cost] = e;
  }
  // The workers' search: people take the first position that suits them (intervening-opportunity draw).
  // This is the hottest loop of the game: nodes enter the queue in place, and only for the rare changes of mode through push().
  search(origin, hasCar, want) {
    if (++this.g > 2e6) { this.g = 1; this.key = new Int32Array(this.key.length); }
    const { L: N, aw: n, at, mask, board, sim, left, jobs, head, nxt, val, res, key, par, ext, lane, fee, tolls } = this, { net } = sim.world, traffic = this.seen || sim.world.traffic;
    this.top = 0; head.fill(-1);
    if (this.stepCost !== this.carCost) { this.stepCost = this.carCost; this.trip = this.steps(1); this.haul = this.steps(0.45); }
    const road = sim.linkTile.road, rail = sim.linkTile.rail, tk = this.transitK, g0 = this.g * 1024;
    const { road: roadStep, hwy: hwyStep, bus: busStep, line: lineStep } = this.trip, busAt = 55 * tk | 0, tramAt = 38 * tk | 0, metroAt = 42 * tk | 0, ferryAt = 65 * tk | 0, railAt = 58 * tk | 0;
    const gate = this.gate; for (let s = 0; s < 4; s++) { if (road[s] >= 0) gate[road[s]] = 1; if (rail[s] >= 0) gate[rail[s]] = 1; }
    res.found = 0; res.end = -1; res.cost = 0; res.ext = -1;
    const N2 = 2 * N, busN = BUS * N; let settled = 0, seen = 0, best = -1, bestC = 0;
    origin = this.loc(origin); this.push(origin, 0, -1);
    if (hasCar) this.push(ROAD * N + origin, 35, origin);
    let top = this.top;                                // five thousand nodes at most, ten entries each: the pool cannot run out here
    walk: for (let c = 0; c <= MAXC; c++) for (let e = head[c]; e >= 0; e = head[c]) {
      head[c] = nxt[e];
      const node = val[e];
      if (key[node] !== g0 + c) continue;            // reached more cheaply meanwhile
      const m = node < N ? 0 : node < N2 ? 1 : (node / N) | 0, t = node - m * N, way = lane[node], i = at[t];
      if (++settled > MAX_SETTLED) break walk;
      let step = 3;
      if (m === WALK) {
        if (jobs[i] > 0) { res.found = 1; if (left[i] > 0) { seen += left[i]; best = node; bestC = c; res.ext = -1; if (seen >= want) break walk; } }
        step = 30;
        swap: if (way & SWAP) {
          const bd = board[i];
          if (bd & (1 << BUS)) { const q = busN + t, nc = c + busAt, old = key[q]; if (nc <= MAXC && (old < g0 || old > g0 + nc)) { key[q] = g0 + nc; par[q] = node; val[top] = q; nxt[top] = head[nc]; head[nc] = top++; } if (bd === 1 << BUS) break swap; }
          this.top = top;
          if (bd & (1 << TRAM)) this.push(TRAM * N + t, c + tramAt, node);
          if (bd & (1 << BIKE)) this.push(BIKE * N + t, c + 10, node);
          if (bd & (1 << METRO)) this.push(METRO * N + t, c + metroAt, node);
          if (bd & (1 << FERRY)) this.push(FERRY * N + t, c + ferryAt, node);
          if (bd & (1 << RAIL)) this.push(RAIL * N + t, c + railAt, node);
          if (bd & DRAWN) {                                       // the stop of a line: the wait, the crowd and the fare are in the price
            const z = fee[t] * 3; if (bd & 1 << LBUS) this.push(LBUS * N + t, c + Math.max(0, busAt + tolls[z]), node);
            if (bd & 1 << LTRAM) this.push(LTRAM * N + t, c + Math.max(0, tramAt + tolls[z + 1]), node); if (bd & 1 << LMETRO) this.push(LMETRO * N + t, c + Math.max(0, metroAt + tolls[z + 2]), node);
          }
          top = this.top;
        }
      } else {
        if (gate[i] && (m === ROAD || m === HWY || m === RAIL)) {
          for (let s = 0; s < 4; s++) if ((m === RAIL ? rail[s] : road[s]) === i && ext[s] > 0) { res.found = 1; seen += ext[s] * 0.5; best = node; bestC = c; res.ext = s; }
          if (seen >= want && best >= 0) break walk;
        }
        if (way & SWAP) { const nc = c + (m === ROAD ? 15 : 3), old = key[t]; if (nc <= MAXC && (old < g0 || old > g0 + nc)) { key[t] = g0 + nc; par[t] = node; val[top] = t; nxt[top] = head[nc]; head[nc] = top++; } }
        if (way & (RAMPS | LINK)) {
          this.top = top;
          if (way & RAMPS && net[i] & NET.RAMP) this.push((m === ROAD ? HWY : ROAD) * N + t, c + 4, node);
          if (way & LINK) { if (m !== RAIL) { if (mask[i] & (1 << RAIL)) this.push(RAIL * N + t, c + 30, node); } else { if (mask[i] & (1 << METRO)) this.push(METRO * N + t, c + 30, node); if (this.link[i] & 2) this.push(LMETRO * N + t, c + 30, node); } }
          top = this.top;
        }
        if (m === ROAD) step = roadStep[traffic[i]]; else if (m === HWY) step = hwyStep[traffic[i]]; else if (m === BUS) step = busStep[traffic[i]]; else if (m === TRAM) step = 7; else if (m === BIKE) step = 14; else if (m === FERRY) step = 8; else if (m >= MODES) {
          // on board of a line nothing can happen between two stops: up to the next stop, or where two lines part, it is ridden in one go
          const base = m * N, flat = m === LTRAM ? PACE.tram : PACE.metro; step = m === LBUS ? lineStep[traffic[i]] : flat;
          for (let first = way & 15; first; first &= first - 1) {
            let dir = first & -first, q = node; for (let nc = c + step; nc <= MAXC;) {
              const from = q, old = key[q += dir === WEST ? -1 : dir === EAST ? 1 : dir === NORTH ? -n : n]; if (old >= g0 && old <= g0 + nc) break; key[q] = g0 + nc; par[q] = from;
              const go = lane[q], on = go & 15 & ~(dir < NORTH ? 3 - dir : 12 - dir); if (go & (SWAP | LINK) || on & on - 1) { val[top] = q; nxt[top] = head[nc]; head[nc] = top++; break; } if (!on) break;
              dir = on; nc += m === LBUS ? lineStep[traffic[at[q - base]]] : flat;
            }
          }
          continue;
        }
      }
      // --- move
      const nc = c + step; if (nc > MAXC) continue;
      const k = g0 + nc; let q, old;
      if (way & WEST) { q = node - 1; old = key[q]; if (old < g0 || old > k) { key[q] = k; par[q] = node; val[top] = q; nxt[top] = head[nc]; head[nc] = top++; } }
      if (way & EAST) { q = node + 1; old = key[q]; if (old < g0 || old > k) { key[q] = k; par[q] = node; val[top] = q; nxt[top] = head[nc]; head[nc] = top++; } }
      if (way & NORTH) { q = node - n; old = key[q]; if (old < g0 || old > k) { key[q] = k; par[q] = node; val[top] = q; nxt[top] = head[nc]; head[nc] = top++; } }
      if (way & SOUTH) { q = node + n; old = key[q]; if (old < g0 || old > k) { key[q] = k; par[q] = node; val[top] = q; nxt[top] = head[nc]; head[nc] = top++; } }
    }
    for (let s = 0; s < 4; s++) { if (road[s] >= 0) gate[road[s]] = 0; if (rail[s] >= 0) gate[rail[s]] = 0; }
    if (best < 0) return res;
    res.end = best; res.cost = bestC;
    return res;
  }
  // The lorries' map, drawn backwards: from every gateway for goods, how far each street is and which way to turn. One
  // flood serves every works in town, where a search from each of them would cross the same streets dozens of times.
  *gateways() {
    if (++this.g > 2e6) { this.g = 1; this.key = new Int32Array(this.key.length); }
    if (this.stepCost !== this.carCost) { this.stepCost = this.carCost; this.trip = this.steps(1); this.haul = this.steps(0.45); }
    const { n, L, mask, sink, head } = this, A = this.sim.area; this.top = 0; head.fill(-1);
    for (let y = A.y0; y < A.y1; y++) for (let t = y * n + A.x0, to = y * n + A.x1; t < to; t++) if (sink[t]) for (const m of [WALK, ROAD, HWY, RAIL]) if (mask[t] & (1 << m)) this.push(m * L + this.loc(t), 0, -1);
    for (let c = 0; c <= MAXC;) { c = this.spread(c, 3000); yield; }
  }
  // Settles about `count` nodes from cost c on; returns the cost to go on from. Every edge is crossed against its direction.
  spread(c, count) {
    const { n, aw, L: N, at, mask, board, sim, head, nxt, val, link, key, lane } = this, { net } = sim.world, traffic = this.seen || sim.world.traffic, { road: roadStep, hwy: hwyStep } = this.haul, g0 = this.g * 1024, railAt = 58 * this.transitK | 0;
    for (; c <= MAXC; c++) for (let e = head[c]; e >= 0; e = head[c]) {
      if (count-- <= 0) return c;
      head[c] = nxt[e]; const node = val[e]; if (key[node] !== g0 + c) continue;
      const m = (node / N) | 0, t = node - m * N, i = at[t], k = mask[i];
      if (m === WALK) { if (k & (1 << ROAD)) this.push(ROAD * N + t, c + 15, node); for (const q of [RAIL, METRO]) if (k & (1 << q) && board[i] & (1 << q)) this.push(q * N + t, c + 3, node); }
      else {
        if (m === RAIL && k & 1 && board[i] & (1 << RAIL)) this.push(t, c + railAt, node);
        if (net[i] & NET.RAMP) { if (m === ROAD) this.push(HWY * N + t, c + 4, node); else if (m === HWY) this.push(ROAD * N + t, c + 4, node); }
        if (link[i]) { if (m === METRO && k & (1 << RAIL)) this.push(RAIL * N + t, c + 30, node); else if (m === RAIL && k & (1 << METRO)) this.push(METRO * N + t, c + 30, node); }
      }
      const way = lane[node], step = m === ROAD ? roadStep : m === HWY ? hwyStep : null, flat = c + (m === WALK ? 30 : 3);
      if (way & WEST) this.push(node - 1, step ? c + step[traffic[i - 1]] : flat, node); if (way & EAST) this.push(node + 1, step ? c + step[traffic[i + 1]] : flat, node);
      if (way & NORTH) this.push(node - aw, step ? c + step[traffic[i - n]] : flat, node); if (way & SOUTH) this.push(node + aw, step ? c + step[traffic[i + n]] : flat, node);
    }
    return c;
  }
  /** The way out from a door, on the map drawn by gateways(): res.end is where it starts, to be handed to trace(). */
  wayOut(i) {
    const { n, aw, L, key, mask, axis, res } = this, g0 = this.g * 1024, far = q => (key[q] >= g0 ? key[q] - g0 : 1e9), t = this.loc(i); res.end = -1; res.cost = 1e9;
    for (const q of [t, ROAD * L + t]) if (far(q) < res.cost) { res.cost = far(q); res.end = q; }
    // a cart may start from a stop or a path without a street of its own
    if (!(mask[i] & (1 << ROAD))) { const x = t % aw, step = this.haul.road[this.sim.world.traffic[i]]; for (const [ok, d, e, ns] of [[x > 0, -1, -1, 0], [x < aw - 1, 1, 1, 0], [t >= aw, -aw, -n, 1], [t < L - aw, aw, n, 1]]) if (ok && axis[i] !== 2 - ns && mask[i + e] & (1 << ROAD) && axis[i + e] !== 2 - ns && far(ROAD * L + t + d) + step < res.cost) { res.cost = far(ROAD * L + t + d) + step; res.end = ROAD * L + t + d; } }
    if (res.cost > MAXC) res.end = -1; return res;
  }
  // Walk the route back, leaving vehicles on the streets. Returns the main mode.
  trace(end, vehicles, people) {
    const { L, at, flow, foot } = this, use = this.use; use.fill(0);
    for (let node = end; node >= 0; node = this.par[node]) {
      const m = (node / L) | 0, t = at[node - m * L];
      use[m]++; foot[t] += people;
      if (m === ROAD || m === HWY) flow[t] += vehicles; else if (m === BUS || m === LBUS) flow[t] += people * 0.05;
    }
    return mainOf(use);
  }
  *daily() {
    if (!this.month) return;
    const { sim, stat, weight } = this, { world, state } = sim, quota = Math.ceil(this.month / WORK_DAYS);
    const meanDraw = Math.max(60, Math.min(700, this.jobTotal * 0.1)), veh = Math.max(0.3, 1 + sim.fx.traffic) / 1.15;
    for (let k = 0; k < quota && this.tripNo < this.month; k++, this.tripNo++) {
      // systematic sampling over the cumulative workforce, visited in a shuffled but reproducible order
      const slot = (this.tripNo * 7919) % this.month, pos = (slot + this.offset) * weight;
      let lo = 0, hi = this.cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (this.cum[mid] > pos) hi = mid; else lo = mid + 1; }
      const b = world.buildings.get(this.origins[lo]);
      if (!b) continue;
      stat.trips++;
      const a = this.accessOf(b);
      let quality = 0;
      const draw = -Math.log(1 - sim.rng.next()) * meanDraw, car = sim.rng.next() < this.carShare;
      if (a < 0) stat.isolated++;
      else {
        const r = this.search(a, car && (this.mask[a] & (1 << ROAD)) !== 0, draw);
        if (r.end >= 0) {
          const m = this.trace(r.end, weight * veh, weight); this.driver = car; rode(this, sim, r.end, weight);
          stat.modes[m]++; stat.cost += r.cost; quality = clamp01(1.08 - r.cost / 700);
          if (r.ext >= 0) { this.ext[r.ext] = Math.max(0, this.ext[r.ext] - weight); stat.external++; }
          else { const t = this.at[r.end % this.L]; this.left[t] -= weight; }
        } else if (r.found) { stat.jobless++; quality = 0.45; } else { stat.isolated++; quality = car ? 0 : 0.12; }
      }
      b.commute = b.commute === undefined ? quality : b.commute * 0.65 + quality * 0.35;
      if ((k & 1) === 1) yield;
    }
  }
  // Lorries: industry must reach the outside world, a freight yard or the docks.
  *freight() {
    const { sim } = this, { world } = sim, list = sim.tmpList; list.length = 0;
    for (const b of world.buildings.values()) if (defOf(b.type)?.sector === 'I' && !b.abandoned) list.push(b);
    if (!list.length) return;
    yield* this.gateways();
    const count = Math.min(48, list.length), start = sim.rng.int(list.length), stepN = Math.max(1, Math.floor(list.length / count));
    for (let k = 0; k < count; k++) {
      const b = list[(start + k * stepN) % list.length], a = this.accessOf(b);
      let q = 0;
      if (a >= 0) { const r = this.wayOut(a); if (r.end >= 0) { q = clamp01(1.05 - r.cost / 800); this.trace(r.end, (b.people || 0) * 0.35 * stepN, 0); } }
      b.freight = b.freight === undefined ? q : b.freight * 0.6 + q * 0.4;
      if ((k & 7) === 7) yield;
    }
  }
  /** New positions opened since the last count: the next employer looks at a district that is already a little emptier. */
  opened(i, jobs) { if (!this.cj) return; const n = this.n, c = ((i / n / 8) | 0) * Math.ceil(n / 8) + ((i % n) / 8 | 0); this.cj[c] += jobs; this.cl[c] += jobs; }
  labour(i) { if (!this.cj) return 1; const r = this.district(i, this.m, 8, -1); return r < 0 ? this.recall('work', i) : r; }
  /** What the 8x8 district of a tile was like for the last who settled there: work (jobs that found hands), ship (freight), trip (commute from its homes). */
  recall(what, i) { return this.mem[what][((i / this.n / 8) | 0) * this.m + ((i % this.n) / 8 | 0)]; }
  // An emptied district keeps its bad name for a while, instead of luring the next builder into the same mistake. It fades
  // with time, and faster when homes now stand within reach or a new way out of town has opened.
  *learn(homes, trips, tripN, ships, shipN) {
    const { m, mem, cj, sim } = this, A = sim.area, outlets = sim.linkCount + (sim.portPower > 0 ? 1 : 0) + (this.stations || 0) * 0.01, opened = outlets > this.outlets; this.outlets = outlets;
    for (let cy = A.y0 >> 3; cy << 3 < A.y1; cy++) for (let cx = A.x0 >> 3; cx << 3 < A.x1; cx++) {
      const c = cy * m + cx; let j = 0, near = 0, all = 0;
      for (let y = Math.max(0, cy - 2); y <= Math.min(m - 1, cy + 2); y++) for (let x = Math.max(0, cx - 2); x <= Math.min(m - 1, cx + 2); x++) { const k = y * m + x; near += homes[k]; all += cj[k]; if (Math.abs(x - cx) < 2 && Math.abs(y - cy) < 2) j += cj[k]; }
      if (j > 60) mem.work[c] += (this.district((cy * 8) * this.n + cx * 8, m, 8, 0) - mem.work[c]) * 0.5; else mem.work[c] += (1 - mem.work[c]) * (0.012 + 0.05 * clamp01((near - all) / (near + all + 60)));
      if (tripN[c]) mem.trip[c] += (trips[c] / tripN[c] - mem.trip[c]) * 0.5; else mem.trip[c] += (0.65 - mem.trip[c]) * (0.02 + 0.12 * clamp01((all - near) / (near + all + 60)));
      if (shipN[c]) mem.ship[c] += (ships[c] / shipN[c] - mem.ship[c]) * 0.5; else mem.ship[c] = opened ? Math.max(0.5, mem.ship[c]) : mem.ship[c] + (0.5 - mem.ship[c]) * 0.01;
      if ((cx & 63) === 63) yield;
    }
  }
  /** Share of the positions around a tile that were taken; `none` when there are too few to tell. */
  district(a, m, S, none = 0) {
    const n = this.n, cx = ((a % n) / S) | 0, cy = ((a / n) / S) | 0; let j = 0, l = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(m - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(m - 1, cx + 1); x++) { j += this.cj[y * m + x]; l += this.cl[y * m + x]; }
    return j > 60 || (j > 0 && !none) ? clamp01(1 - l / j) : none;
  }
  *commit() {
    const { sim, n, flow, stat } = this, A = sim.area, { world, state } = sim, { traffic, net } = world;
    const cond = clamp(0.55 + 0.45 * sim.eff.transport, 0.5, 1.05), scale = this.tripNo ? 1 : 0;
    let sum = 0, cnt = 0;
    for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
      const v = net[i];
      if (v & (NET.ROAD | NET.HIGHWAY | NET.RAMP)) {
        const cap = (v & NET.HIGHWAY ? CAP_HWY : v & NET.RAMP ? CAP_ROAD * 2 : CAP_ROAD) * cond;
        const now = 255 * (1 - Math.exp(-flow[i] * scale / cap));
        traffic[i] = Math.round(traffic[i] * 0.45 + now * 0.55); sum += traffic[i]; cnt++;
      } else traffic[i] = 0;
      this.footfall[i] = this.footfall[i] * 0.5 + this.foot[i] * 0.5;
    } if ((y & 15) === 15) yield; }
    const ok = stat.trips - stat.isolated - stat.jobless, T = state.transport;
    // Positions filled, read on overlapping 24x24 districts: a sampled trip stands for many commuters who spread over
    // neighbouring workplaces, so single tiles would be noise.
    const S = 8, m = Math.ceil(n / S), cj = this.cj || (this.cj = new Float32Array(m * m)), cl = this.cl || (this.cl = new Float32Array(m * m));
    cj.fill(0); cl.fill(0); const [homes, trips, tripN, ships, shipN] = [0, 0, 0, 0, 0].map(() => new Float32Array(m * m));
    for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { if (this.jobs[i]) { const c = ((i / n / S) | 0) * m + ((i % n) / S | 0); cj[c] += this.jobs[i]; cl[c] += this.left[i]; } } if ((y & 15) === 15) yield; }
    yield; let seen = 0;
    for (const b of world.buildings.values()) {
      if ((++seen & 127) === 0) yield;
      const d = defOf(b.type); if (!d) continue; const at = ((b.y / S) | 0) * m + (b.x / S | 0);
      if ((d.sector === 'R' || d.housing) && b.people) { homes[at] += b.people * sim.workShare; if (b.commute !== undefined) { trips[at] += b.commute; tripN[at]++; } }
      if (d.sector !== 'C' && d.sector !== 'I') continue; if (d.sector === 'I' && !b.abandoned && b.freight !== undefined) { ships[at] += b.freight; shipN[at]++; }
      const a = this.accessOf(b), f = a >= 0 ? this.district(a, m, S) : 0;
      if (b.fill === undefined) firstFill(b); b.fill = b.fill === undefined ? Math.max(0.5, f) : b.fill * 0.7 + f * 0.3;
    }
    if (stat.trips) yield* this.learn(homes, trips, tripN, ships, shipN);
    if (stat.trips) {
      const sh = T.shares; for (const k in sh) sh[k] = 0;
      for (let m = 0; m < MODES; m++) if (ok) sh[MODE_NAMES[m]] += stat.modes[m] / ok;
      T.avgCommute = ok ? stat.cost / ok / 10 : 0; T.failed = stat.isolated / stat.trips; T.jobless = stat.jobless / stat.trips; T.external = stat.external * this.weight;
    } else { T.avgCommute = T.failed = T.jobless = T.external = 0; for (const k in T.shares) T.shares[k] = 0; }
    state.averages.traffic = cnt ? sum / cnt : 0; state.averages.commute = T.avgCommute;
    T.congestion = cnt ? sum / cnt / 255 : 0; T.roadTiles = cnt; T.riders = ok ? (T.shares.bus + T.shares.tram + T.shares.rail + T.shares.metro + T.shares.ferry) * ok * this.weight : 0;
  }
}
