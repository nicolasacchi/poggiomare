// What is expected of a line before it exists, and «make the lines for me». Who lives where and who works where are those of the city; people look for work as in the searches of traffic.js:
// the first positions that suit them, near before far, and the cheapest way there. Nothing is drawn by lot and nothing is written: asking twice gives the same answer (docs/VITA.md, 5.5).
import { defOf } from '../sim/shared.js';
import { NET } from '../constants.js';
import { LINE_MODES, MOST_LINES } from './shapes.js';
import { fleetFor, holds, open, snap, stationAt, tilesOf, turnOf, waitOf, way, wayOf } from './lines-ways.js';
import { ALL_TILES, runs, tollOf } from './lines.js';

const C = 4, WALK = 30, REACH = 6, FAR = 26;                              // side of a square of the count; cost of a tile on foot; tiles one walks to a stop; squares looked at for work
const STEP = { bus: 11, tram: 7, metro: 3 }, GET_ON = { bus: 55, tram: 38, metro: 42 };
const RING = (() => { const l = []; for (let y = -FAR; y <= FAR; y++) for (let x = -FAR; x <= FAR; x++) if (Math.hypot(x, y) <= FAR) l.push([x, y, Math.hypot(x, y)]); return l.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]); })();

/** Squares of the city with who lives and who works in them, and for each square with homes where its people go: [[square, people]]. */
export function demand(sim) {
  const w = sim.world, T = sim.traffic, m = Math.ceil(w.size / C), homes = new Map(), jobs = new Map(), add = (o, x, y, v) => { const k = ((y / C) | 0) * m + ((x / C) | 0); o.set(k, (o.get(k) || 0) + v); }; let all = 0;
  for (const b of w.buildings.values()) {
    const d = defOf(b.type); if (!d || b.abandoned) continue; const x = b.x + ((b.w - 1) >> 1), y = b.y + ((b.h - 1) >> 1); if ((d.sector === 'R' || d.housing) && b.people > 0) add(homes, x, y, b.people * sim.workShare);
  }
  const A = sim.area; for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) { const j = T.jobs[y * w.size + x]; if (j > 0) { add(jobs, x, y, j); all += j; } }
  const draw = Math.max(60, Math.min(700, all * 0.1)), share = T.carShare || 0.8, step = Math.max(6, (T.carCost || 10) * (1 + 2.6 * (sim.state.averages.traffic / 255) ** 2 * 1.6)), goes = new Map();
  for (const [k, people] of homes) { const kx = k % m, ky = (k / m) | 0, to = []; let seen = 0; for (const [dx, dy] of RING) { const X = kx + dx, Y = ky + dy; if (X < 0 || Y < 0 || X >= m || Y >= m) continue; const j = jobs.get(Y * m + X); if (!j) continue; const part = Math.exp(-seen / draw) - Math.exp(-(seen + j) / draw); seen += j; if (part * people > 0.02) to.push([Y * m + X, part * people]); if (seen > draw * 5) break; } goes.set(k, to); }
  // the free network of the other modes takes its part: how far the nearest place to get on is, square by square
  const free = {}; for (const mode of ['bus', 'tram']) { if (sim.state.lines?.list.some(l => l.mode === mode)) continue; const f = new Map(), bit = 1 << (mode === 'bus' ? 3 : 4); for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) if (T.board[y * w.size + x] & bit) f.set(((y / C) | 0) * m + ((x / C) | 0), 1); if (f.size) free[mode] = f; }
  return { m, homes, jobs, goes, share, step, tk: T.transitK || 1, all, free };
}
/** Riders a day of a line: stops with their place along the way. left: Map square -> part of its people not yet carried by others. Returns { riders, by: Map square -> part of its people carried }. */
export function expected(D, { mode, stops, length, loop, wait, fare = 1, load = 0 }, left) {
  const { m } = D, near = new Map(), mid = k => (k + 0.5) * C - 0.5, S = stops.length, get = Math.max(0, GET_ON[mode] * D.tk + tollOf(wait, load, fare)) + 3, by = new Map(), last = new Map(); let riders = 0;
  for (let q = 0; q < S; q++) { const s = stops[q], r = Math.ceil(REACH / C); for (let y = Math.max(0, ((s.y / C) | 0) - r); y <= Math.min(m - 1, ((s.y / C) | 0) + r); y++) for (let x = Math.max(0, ((s.x / C) | 0) - r); x <= Math.min(m - 1, ((s.x / C) | 0) + r); x++) { const k = y * m + x, d = Math.max(1, Math.abs(mid(x) - s.x) + Math.abs(mid(y) - s.y) - 1); if (d > REACH) continue; let l = near.get(k); if (!l) near.set(k, l = []); l.push([q, d * WALK]); } }
  const on = STEP[mode]; for (const [k, from] of near) {
    const to = D.goes.get(k); if (!to) continue; const some = left ? left.get(k) ?? 1 : 1; if (some < 0.02) continue; let got = 0, sum = 0; last.clear();
    for (const [j, people] of to) {
      sum += people; const off = near.get(j); if (!off || j === k) continue; let best = 1e9; for (const [a, wa] of from) for (const [b, wb] of off) { if (a === b) continue; let run = Math.abs(stops[a].at - stops[b].at); if (loop) run = Math.min(run, length - run); const c = wa + get + run * on + wb; if (c < best) best = c; }
      if (best > 900) continue; let other = 1e9; const D0 = Math.abs(mid(k % m) - mid(j % m)) + Math.abs(mid((k / m) | 0) - mid((j / m) | 0)), foot = D0 * WALK, car = 50 + D0 * D.step; for (const z in D.free) if (z !== mode && D.free[z].has(k) && D.free[z].has(j)) other = Math.min(other, 2 * WALK + GET_ON[z] * D.tk + D0 * STEP[z]); const soft = c => 1 / (1 + Math.exp((best - c) / 26)); // not all live in the middle of the square: a soft edge instead of a step
      got += people * soft(foot) * soft(other) * ((1 - D.share) + D.share * soft(car));
    }
    if (got > 0) { riders += got * some; by.set(k, sum ? got / sum : 0); }
  }
  return { riders, by };
}
/** Stops with their places along the way, for expected(). */
export function placed(w, stops, route) { let p = 0; return stops.map(q => { const i = q.y * w.size + q.x; while (p < route.length && route[p] !== i) p++; if (p >= route.length) p = Math.max(0, route.indexOf(i)); return { x: q.x, y: q.y, at: p }; }); }
/** What each square has left once the lines that run have taken theirs. */
export function unserved(D, w, list) { const left = new Map(); for (const l of list) { if (!runs(l)) continue; const route = wayOf(w, l); if (route) serve(left, expected(D, { ...l, stops: placed(w, l.stops, route), length: route.length - 1, wait: waitOf(turnOf(l.mode, route.length - 1, l.stops.length, l.loop), l.fleet.peak) }).by); } return left; }
const serve = (left, by) => { for (const [k, v] of by) left.set(k, (left.get(k) ?? 1) * (1 - Math.min(0.85, v * 9))); }; // who has taken one is hardly there for another

const GAP = { bus: [4, 6, 8], tram: [4, 6, 8] }, SQUARE = 8;
/** Stops along a way, four to eight tiles apart, where most people live and work: the best sum over all the choices, kept tile by tile. */
function halts(w, mode, route, worth) {
  const n = w.size, N = route.length, [lo, , hi] = GAP[mode], best = new Float64Array(N).fill(-Infinity), from = new Int32Array(N).fill(-1), can = i => { const q = snap(w, mode, i % n, (i / n) | 0, 0); return !!q; }, w0 = route.map(i => (can(i) ? 1 + worth(i) : -1)), mean = w0.reduce((a, b) => a + Math.max(0, b), 0) / N; if (N - 1 < lo) return null; // each stop has to be worth the time it takes from who is on board
  const v = w0.map(q => (q < 0 ? NaN : q - mean * 0.8)); const seen = new Set();
  if (v[0] !== v[0]) return null; best[0] = v[0]; for (let p = lo; p < N; p++) if (v[p] === v[p]) for (let g = lo; g <= hi && g <= p; g++) if (best[p - g] > -Infinity) { const s = best[p - g] + v[p]; if (s > best[p]) { best[p] = s; from[p] = p - g; } }
  let end = N - 1; while (end > N - 1 - lo && best[end] === -Infinity) end--; if (best[end] === -Infinity) return null; const out = []; for (let p = end; p >= 0; p = from[p]) { if (!seen.has(route[p])) { seen.add(route[p]); out.push({ x: route[p] % n, y: (route[p] / n) | 0, at: p }); } if (!p) break; } return out.length < 2 ? null : out.reverse();
}
/** The lines this city needs, at most `count`: each serves people that no line serves yet. [{ stops, route, loop, fleet, riders, turn, wait }] */
export function suggest(game, mode, count) {
  const { sim, world: w, state } = game, n = w.size, D = demand(sim), old = state.lines?.list || [], mine = old.filter(l => l.mode === mode), left = unserved(D, w, mine), out = [], made = new Map(), room = MOST_LINES - old.length; let tiles = ALL_TILES - old.reduce((s, l) => s + (l.route?.length || 0), 0);
  // people within a step of every tile, by square: a stop is worth who lives and who works there
  const at = (x, y) => { const k = ((y / C) | 0) * D.m + ((x / C) | 0); return (D.homes.get(k) || 0) * (left.get(k) ?? 1) + (D.jobs.get(k) || 0) * 0.6; }, worth = i => { const x = i % n, y = (i / n) | 0; return at(x, y) + 0.5 * (at(Math.max(0, x - C), y) + at(Math.min(n - 1, x + C), y) + at(x, Math.max(0, y - C)) + at(x, Math.min(n - 1, y + C))); };
  const stations = mode === 'metro' ? [...w.buildings.values()].filter(b => (b.type === 't_metro' || b.type === 't_junction') && b.powered && !b.abandoned).map(b => snap(w, mode, b.x, b.y, 2)).filter(Boolean).sort((a, b) => a.y - b.y || a.x - b.x) : null, halt = stations && new Set(stations.map(q => q.i));
  /** The best places to go from and to, now. */
  const hubs = () => {
    if (stations) return stations.map(q => ({ ...q, v: worth(q.i) })).sort((a, b) => b.v - a.v || a.i - b.i).slice(0, 18);
    const sq = new Map(), M = Math.ceil(n / SQUARE); for (const [o, k] of [[D.homes, 1], [D.jobs, 0.6]]) for (const [q, v] of o) { const X = ((q % D.m) * C / SQUARE) | 0, Y = (((q / D.m) | 0) * C / SQUARE) | 0, z = Y * M + X; sq.set(z, (sq.get(z) || 0) + v * k * (o === D.homes ? left.get(q) ?? 1 : 1)); }
    const l = []; for (const [z, v] of [...sq].sort((a, b) => b[1] - a[1] || a[0] - b[0])) { if (l.length >= 16) break; const x = (z % M) * SQUARE + 4, y = ((z / M) | 0) * SQUARE + 4, q = snap(w, mode, x, y, mode === 'tram' ? 7 : 4); if (q && !l.some(p => p.i === q.i)) l.push({ ...q, v }); } return l;
  };
  const make = (ends) => {
    const key = ends.map(q => q.i).join(); if (made.has(key)) return made.get(key); let r = null; const { route } = way(w, mode, ends.map(q => q.i));
    if (route && route.length > 8 && route.length <= (halt ? 160 : 100) && new Set(route).size > route.length * 0.8) { let stops; if (halt) { const seen = new Set(); stops = []; route.forEach((i, p) => { if (halt.has(i) && !seen.has(i)) { seen.add(i); stops.push({ x: i % n, y: (i / n) | 0, at: p }); } }); if (stops.length < 2) stops = null; } else stops = halts(w, mode, route, worth);
      if (stops && stops.length <= 40) { const cut = route.slice(stops[0].at, stops.at(-1).at + 1), z = stops[0].at; for (const s of stops) s.at -= z; const turn = turnOf(mode, cut.length - 1, stops.length, false), fleet = fleetFor(turn); r = { stops, route: cut, length: cut.length - 1, turn, fleet, wait: waitOf(turn, fleet.peak), mode }; } }
    made.set(key, r); return r;
  };
  /** A new line that stops where another already does helps nobody, and one that covers a shorter line whole empties it. */
  const twin = c => c.twin ??= [...mine.map(l => l.stops), ...out.map(l => l.stops)].some(S => { const z = c.stops.filter(q => S.some(p => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) <= 3)).length; return z >= c.stops.length * 0.55 || S.filter(p => c.stops.some(q => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) <= 3)).length >= S.length * 0.55; });
  const gain = c => { if (!c || twin(c)) return -1; const e = expected(D, c, left); c.riders = e.riders; c.by = e.by; return e.riders / Math.sqrt(8 + c.fleet.peak * 2 + c.length * 0.2); }; // many people, with few vehicles
  while (out.length < Math.min(count, room)) {
    const H = hubs(), pairs = []; for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) { const d = Math.abs(H[a].x - H[b].x) + Math.abs(H[a].y - H[b].y); if (d >= 9 && d <= 90) pairs.push([H[a], H[b], Math.sqrt(H[a].v * H[b].v) * Math.sqrt(Math.min(d, 40))]); }
    pairs.sort((p, q) => q[2] - p[2] || p[0].i - q[0].i || p[1].i - q[1].i); let best = null, top = 0; for (const [a, b] of pairs.slice(0, 26)) { const c = make([a, b]), v = gain(c); if (v > top) { top = v; best = { c, ends: [a, b] }; } } if (!best) break;
    for (let turnOver = 0; turnOver < 2; turnOver++) { let next = null; for (const h of H.slice(0, 9)) { if (best.ends.some(q => q.i === h.i)) continue; const E = best.ends; for (const ends of [[h, ...E], [...E, h], ...(E.length < 3 ? [[E[0], h, ...E.slice(1)]] : [])]) { const c = make(ends), v = gain(c); if (v > top * 1.06) { top = v; next = { c, ends }; } } } if (!next) break; best = next; }
    const { c } = best; gain(c); if (c.riders < Math.max(20, 4 * c.stops.length) || c.route.length > tiles) break; tiles -= c.route.length; serve(left, c.by);
    out.push({ stops: c.stops.map(({ x, y }) => ({ x, y })), route: c.route, fleet: c.fleet, riders: Math.round(c.riders), turn: c.turn, wait: c.wait }); made.clear();
  }
  return out;
}
export const MODES = LINE_MODES;
