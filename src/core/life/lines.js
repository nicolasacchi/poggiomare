// C - Linee (docs/VITA.md, 5). Lines drawn by the player, in state.lines. As long as a mode has no line it works as it always has.
// The way of a line and its timetable are in lines-ways.js, colours and signs in lines-look.js, what is expected of a line and «make them for me» in lines-plan.js, the drawn map in lines-map.js.
import { ORDINANCES } from '../catalog.js';
import { curve, clamp, clamp01 } from '../sim/util.js';
import { defOf } from '../sim/shared.js';
import { LINE_MODES } from './shapes.js';
import { follow } from './lines-seen.js';
import { ROOM, costOf, stationAt, tilesOf, turnOf, waitOf, way, wayOf } from './lines-ways.js';

export const ready = false;
export const commands = {
  lines: { dept: 'all' }, preview_line: { dept: 'all' },
  create_line: { dept: 'strade', tiles: ground }, edit_line: { dept: 'strade', tiles: ground }, delete_line: { dept: 'strade', tiles: ground }, suggest_lines: { dept: 'strade' },
};
/**
 * Every tile a command about a line touches: stops and route, the old ones and the new ones. null: it cannot be told, or it changes
 * the whole city (the first line of a mode takes it away from every other street, the last one gives it back): then a district is not enough. */
export function ground(game, input, find = routeOf) {
  const w = game.world, old = input.id === undefined ? null : game.state.lines?.list.find(l => l.id === input.id); if (input.id !== undefined && !old) return null;
  const mode = input.mode ?? old?.mode, others = game.state.lines?.list.some(l => l !== old && l.mode === mode); if (!others) return null;
  const stops = l => (l || []).map(q => (w.inb(q.x, q.y) ? q.y * w.size + q.x : -1)), moved = input.stops || input.loop !== undefined && !!input.loop !== !!old?.loop, way = moved ? find(game, mode, input.stops ?? old.stops, input.loop ?? old?.loop) : []; if (!way) return null;
  return [...stops(old?.stops), ...(old?.route || []), ...stops(input.stops), ...way];
}
/** The way through these stops on what is built, as tile numbers in order, or null. */
export function routeOf(game, mode, stops, loop) { const w = game.world; if (stops.length < 2 || stops.some(q => !w.inb(q.x, q.y))) return null; return way(w, mode, tilesOf(w, stops), loop).route ?? null; }
/** Has this mode at least one line? Then it serves only its lines. */
export const drawn = (state, mode) => !!state.lines?.list.some(l => l.mode === mode);

// ---- what a line is worth (5.3, 5.4)
export const ALL_TILES = 24000;                       // of all the ways together
const LAYER = { bus: 3, tram: 4, metro: 6 };          // the layers of traffic.js
const PEAK = 0.6, ONE_WAY = 0.65, RUSH = 120;         // of those who ride in a day, how many in the two hours of the morning; how many of them the same way; minutes
const DEPOT = 4, HELP = 1.5;                          // a depot within so many tiles of a stop, and how much more room it gives
const USUAL = 6;                                      // the wait, in minutes, already in the price of getting on that the model has always had
export const COSTS = { wait: 10, crowd: 60, fare: 13, dear: 9 }; // [c], in units of the searches: ten are a minute. Measured in docs/VITA.md, 5
/** Does it run for who goes to work? */
export const runs = l => !l.still && (l.fleet?.peak || 0) > 0;
/** What getting on this line costs more, or less, than getting on a vehicle of the free network. */
export const tollOf = (wait, load, fare) => Math.round(clamp(COSTS.wait * (wait - USUAL) + COSTS.crowd * Math.max(0, load - 0.9) + COSTS.fare * (fare - 1) + COSTS.dear * Math.max(0, fare - 1) ** 2, -50, 850));
/** Riders a day one way of the peak can hold. */
export const roomOf = (l, turn, depot) => ROOM[l.mode] * (depot ? HELP : 1) * (l.fleet?.peak || 0) * RUSH / Math.max(1, turn);
/** Riders of a whole day -> share of the room at the peak. */
export const loadOf = (riders, room) => (room > 0 ? riders * PEAK * ONE_WAY / room : 0);
/** Boardings a day of an ordinary month, who changes included. The trips of the model are a sample, each stands for some tens of people, so a small line has empty months and full ones: the load is a mean of the months. */
export const usualOf = (l, turn, depot) => { const room = roomOf(l, turn, depot); return room > 0 ? Math.round((l.f?.load || 0) * room / (PEAK * ONE_WAY) / 10) * 10 : 0; };
const priceOf = year => curve([[1900, 0.86], [1950, 1], [2000, 1.08], [2150, 1.2]], year); // the money of the day, as in economy.js: tests/lines.test.js keeps the two together
export const fareLaw = s => ORDINANCES.reduce((f, o) => (s.ordinances[o.id] && o.fareShare !== undefined && (o.year || 0) <= s.year ? f * o.fareShare : f), 1);
const FARE = 0.055;
export const incomeOf = (s, riders, fare) => riders * FARE * fare * fareLaw(s) * priceOf(s.year);
/** Is there a depot that looks after this line? */
export const depots = w => { const out = []; for (const b of w.buildings.values()) if ((b.type === 't_bus' || b.type === 'm_ebus') && b.powered && !b.abandoned) out.push(b); return out; };
export function depotOf(w, l, all = depots(w)) { if (l.mode !== 'bus') return false; for (const b of all) for (const q of l.stops) if (Math.max(b.x - q.x, q.x - b.x - b.w + 1, b.y - q.y, q.y - b.y - b.h + 1) <= DEPOT) return true; return false; }
/** Every figure of the timetable of a line whose way is `route`. */
export function timesOf(l, route) { const turn = turnOf(l.mode, Math.max(0, (route?.length || 0) - 1), l.stops.length, l.loop); return { turn, wait: waitOf(turn, l.fleet?.peak || 0) }; }

// ---- hooks (1.7)
/** Things no shape can say: the ways of all the lines together, and the number of the next one. */
export function check(slot, { world, state }) {
  let left = ALL_TILES, top = 0; for (const l of slot.list) { top = Math.max(top, l.id); if (l.route && (left -= l.route.length) < 0) { left += l.route.length; delete l.route; } } if (slot.seq <= top) slot.seq = Math.min(1e6, top + 1); return slot;
}
/**
 * Called by Traffic.graph() once ways (mask) and boarding places (board) are known, before the doors of the lots. T.mask and T.board carry one bit for each mode.
 * T.lines is what rode() reads: for each layer the ways, and for each tile the places in them (a linked list in typed arrays: a trip allocates nothing).
 */
export function ways(T, sim) {
  const { world: w, state } = sim, { mask, board, n } = T, A = sim.area, list = state.lines.list; T.lines = null; follow(w, sim.game); if (!list.length) return; let bits = 0; for (const l of list) bits |= 1 << LAYER[l.mode];
  for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) if (mask[i] & bits) { mask[i] &= ~bits; board[i] &= ~bits; }
  const paid = sim.eff.transport > 0, shut = i => { const h = w.hazard[i]; return h && h !== 6; }, L = T.lines = [], news = []; let room = ALL_TILES;
  if (bits & 1 << LAYER.metro) for (const b of w.buildings.values()) if (b.type === 't_junction' && !list.some(l => l.mode === 'metro' && runs(l) && l.stops.some(q => q.x >= b.x && q.x < b.x + b.w && q.y >= b.y && q.y < b.y + b.h))) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) T.link[y * n + x] = 0; // nobody changes where no train stops
  for (const l of list) {
    if (l.stops.length < 2 || !l.route && l.still) continue; const route = room > 0 ? wayOf(w, l) : null;
    if (!route || (room -= route.length) < 0) { if (l.f?.why !== 'broken') { l.f = { riders: 0, ...l.f, why: 'broken' }; news.push(l); } continue; } if (l.f?.why === 'broken') delete l.f.why;
    if (!runs(l) || !paid) continue; const m = LAYER[l.mode], bit = 1 << m, M = L[m] ??= { lines: [], stops: [], ways: [], first: new Map(), next: [], line: [], pos: [] }, k = M.lines.length; M.lines.push({ id: l.id, key: String(l.id), loop: !!l.loop, wait: timesOf(l, route).wait }); M.ways.push(route);
    for (let p = 0; p < route.length; p++) { const i = route[p]; if (!shut(i)) mask[i] |= bit; M.next.push(M.first.get(i) ?? -1); M.line.push(k); M.pos.push(p); M.first.set(i, M.pos.length - 1); }
    M.stops.push(l.stops.map(q => {
      const i = q.y * n + q.x, b = l.mode === 'metro' ? stationAt(w, i) : null, at = `${l.id}:${q.id.toString(36)}`; if (!b) { if (mask[i] & 1 && !shut(i)) board[i] |= bit; return { i, b: 0, on: at + 'a', off: at + 'b' }; }
      if (b.powered && !b.abandoned) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const j = y * n + x; mask[j] |= bit | 1; board[j] |= bit; } return { i, b: b.id, on: at + 'a', off: at + 'b' };
    }));
  }
  tolls(T, sim); for (const l of news) sim.game.news({ headline: `${l.name}: la strada non c’è più`.replace('la strada', l.mode === 'bus' ? 'la strada' : l.mode === 'tram' ? 'il binario' : 'la galleria'), body: 'Manca un pezzo del percorso e non se ne trova un altro: i mezzi restano in rimessa finché non lo rimetti a posto o non sposti le fermate.', tone: 'bad', x: l.stops[0].x, y: l.stops[0].y });
}
/** The price of getting on at every stop, from what the lines were like last month. Row 0 of T.tolls is that of the free network: nothing more. */
function tolls(T, sim) {
  const L = T.lines, w = sim.world, n = T.n, { area: A } = sim, rows = [0, 0, 0], { fee } = T; if (T.tolled) fee.fill(0); T.tolled = false; if (!L) { T.tolls = new Int16Array(3); return; }
  const by = new Map(sim.state.lines.list.map(l => [l.id, l])), put = (i, c, v) => { const x = i % n, y = (i / n) | 0; if (x < A.x0 || y < A.y0 || x >= A.x1 || y >= A.y1) return; const q = T.loc(i); let r = fee[q]; if (!r) { if (rows.length >= 65535 * 3) return; r = fee[q] = rows.length / 3; rows.push(9999, 9999, 9999); } if (v < rows[r * 3 + c]) rows[r * 3 + c] = v; };
  LINE_MODES.forEach((mode, c) => { const M = L[LAYER[mode]]; if (M) M.lines.forEach((q, k) => { const l = by.get(q.id), v = tollOf(q.wait, l.f?.load ?? 0, l.fare ?? 1); for (const s of M.stops[k]) { const b = s.b && w.buildings.get(s.b); if (!b) put(s.i, c, v); else for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) put(y * n + x, c, v); } }); });
  T.tolled = rows.length > 3; T.tolls = Int16Array.from(rows, v => (v === 9999 ? 0 : v));
}
const cover = new Float64Array(80), CHOSEN = { k: 0 };
/** The line of these that covers most of the stretch counted in `cover`; the same for two: the shorter wait, then the lower number. */
function winner(M) { let best = -1, top = 0; for (let k = 0; k < M.lines.length; k++) { const q = M.lines[k], v = cover[2 * k] + cover[2 * k + 1] * (q.loop ? 0.5 : 1); if (v > 0 && (v > top || (v === top && (q.wait < M.lines[best].wait || (q.wait === M.lines[best].wait && q.id < M.lines[best].id))))) { top = v; best = k; } } return best; }
/** The stop of line k at this tile, or that of another line: one can get on one and be carried most of the way by the other. */
function stopOf(M, k, i, w) { const b = w.bld[i], S = M.stops[k]; for (let q = 0; q < S.length; q++) if (S[q].i === i || (S[q].b && S[q].b === b)) return S[q]; for (let j = 0; j < M.stops.length; j++) if (j !== k) { const Z = M.stops[j]; for (let q = 0; q < Z.length; q++) if (Z[q].i === i || (Z[q].b && Z[q].b === b)) return Z[q]; } return null; }
/** A worker has arrived: T.par leads back from `end` to the door of the house. people: how many this trip stands for. T.use still holds the tiles of each mode, counted by trace(). */
export function rode(T, sim, end, people) {
  const G = T.lines; if (!G) return; const { L, at, par, use } = T, w = sim.world, run = sim.state.lines.run ??= {}; let main = 0, most = 0; for (let m = 1; m < use.length; m++) if (use[m] > most && use[m] > 1) { most = use[m]; main = m; }
  let long = 0, key = null;
  for (let node = end; node >= 0;) {
    const m = (node / L) | 0, M = m < G.length ? G[m] : undefined; if (!M) { node = par[node]; continue; }
    let prev = node, k = par[node], len = 0; cover.fill(0);
    for (; k >= 0 && ((k / L) | 0) === m; prev = k, k = par[k], len++) {
      const a = at[k - m * L], b = at[prev - m * L]; for (let e = M.first.get(b) ?? -1; e >= 0; e = M.next[e]) { const j = M.line[e], r = M.ways[j], p = M.pos[e]; if (p > 0 && r[p - 1] === a) cover[2 * j]++; else if (r[p + 1] === a) cover[2 * j + 1]++; }
    }
    if (len) {
      const last = at[node - m * L], from = at[prev - m * L]; let j = winner(M); if (j < 0) { const e = M.first.get(from) ?? -1; j = e >= 0 ? M.line[e] : 0; } // on foot from one way to the next beside it: whose stop it is
      const on = stopOf(M, j, from, w), off = stopOf(M, j, last, w); if (on) run[on.on] = (run[on.on] || 0) + people; if (off) run[off.off] = (run[off.off] || 0) + people; if (m === main && len > long) { long = len; key = M.lines[j].key; }
    }
    node = k;
  }
  if (key) run[key] = (run[key] || 0) + people;
}
/** The riders of a line: of the month whose trips are over and not yet told, or of the last one. */
const ridersOf = (sim, l) => { const T = sim.traffic, { lines: s } = sim.state; return s.run && T && T.tripNo >= T.month && T.month > 0 ? s.run[l.id] || 0 : l.f?.riders || 0; };
/** Money: a fare other than the usual one is a difference on what the traffic has already earned; the vehicles are a line of their own. */
export function book(sim, income, expense) {
  const s = sim.state, law = fareLaw(s), pay = (s.funding.transport ?? 100) / 100; let more = 0, cost = 0;
  for (const l of s.lines.list) { if (l.fare !== undefined && l.fare !== 1) more += ridersOf(sim, l) * FARE * (l.fare - 1) * law; if (!l.still && l.f?.why !== 'broken') cost += costOf(l.mode, l.fleet) * pay; }
  income.fares = Math.max(0, income.fares + more); expense.lines += cost;
}
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
/** The days of trips a line has seen of the month that ends, 0..1: told by the day it was drawn, `<line>:0`. */
const lived = (run, l) => { const d = run[`${l.id}:0`]; return d === undefined ? 1 : clamp01((28 - Math.max(2, d)) / 26); };
/** The way it ran, which is another one while a piece of its own is missing. */
const ranOf = (T, l) => { const M = T.lines?.[LAYER[l.mode]]; if (!M) return null; for (let k = 0; k < M.lines.length; k++) if (M.lines[k].id === l.id) return M.ways[k]; return null; };
/** The month that ends is written on the lines: riders, load, money, and why one of them is empty. */
export function* month(sim) {
  const s = sim.state, S = s.lines, T = sim.traffic, w = sim.world, run = S.run || {}; delete S.run; if (!S.list.length) return;
  const pay = (s.funding.transport ?? 100) / 100, had = T.month > 0, homes = depots(w); let looked = 0;
  for (const l of S.list) {
    const broken = l.f?.why === 'broken', route = broken ? null : ranOf(T, l) || l.route, { turn, wait } = timesOf(l, route), part = lived(run, l), riders = run[l.id] || 0, goes = runs(l) && !broken, room = goes ? roomOf(l, turn, depotOf(w, l, homes)) : 0; let ons = 0; for (const q of l.stops) ons += run[`${l.id}:${q.id.toString(36)}a`] || 0;
    const now = part > 0 ? loadOf(ons / part, room) : 0, load = Math.min(10, l.f?.load === undefined || !goes ? now : (l.f.load + now) / 2), left = load > 1 ? 1 - 1 / load : 0;
    for (const q of l.stops) { const at = `${l.id}:${q.id.toString(36)}`, on = run[at + 'a'] || 0; q.f = { on: Math.round(on), off: Math.round(run[at + 'b'] || 0), wait: r1(Math.min(1e4, goes ? wait * (1 + left) : 0)), left: Math.round(on * left) }; }
    const f = { riders: Math.round(riders), load: r2(load), wait: r1(goes ? wait : 0), income: Math.round(incomeOf(s, riders, l.fare ?? 1)), cost: Math.round(l.still || broken ? 0 : costOf(l.mode, l.fleet) * pay) };
    if (broken) f.why = 'broken'; else if (goes && load > 1) f.why = 'full'; else if (goes && had && part > 0.45 && load * room / (PEAK * ONE_WAY) < few(l, room)) { f.why = reason(sim, l, S.list, wait); looked++; } l.f = f; if ((looked & 3) === 3) yield;
  }
  if (T.lines) tolls(T, sim); yield;
}
/** Fewer riders than this a day, and the line asks to be explained. */
export const few = (l, room) => Math.max(12, 6 * l.stops.length, room / (PEAK * ONE_WAY) * 0.1);
/** Who lives and who works within a walk of the stops. */
export function around(sim, stops, reach = 4) {
  const w = sim.world, n = w.size, seen = new Set(); let homes = 0, jobs = 0;
  for (const q of stops) for (let y = Math.max(w.y0, q.y - reach); y <= Math.min(w.y1 - 1, q.y + reach); y++) for (let x = Math.max(w.x0, q.x - reach); x <= Math.min(w.x1 - 1, q.x + reach); x++) { const i = y * n + x, id = w.bld[i]; if (sim.traffic.jobs[i] && !seen.has(-i)) { seen.add(-i); jobs += sim.traffic.jobs[i]; } if (id && !seen.has(id)) { seen.add(id); const b = w.buildings.get(id), d = b && defOf(b.type); if (d && !b.abandoned && (d.sector === 'R' || d.housing)) homes += b.people || 0; } }
  return { homes, jobs };
}
/** Why few people ride it: the first reason that holds, from what cannot be cured with money to what can. */
export function reason(sim, l, list, wait) {
  const { homes, jobs } = around(sim, l.stops), want = 40 + 25 * l.stops.length; if (homes < want) return 'few_homes'; if (jobs < want * 0.6) return 'no_jobs'; if (wait > 12) return 'long_wait'; if ((l.fare ?? 1) > 1.4) return 'too_dear';
  for (const o of list) if (o !== l && runs(o) && o.f?.why !== 'broken' && (o.f?.riders || 0) >= (l.f?.riders || 0) && l.stops.filter(q => o.stops.some(p => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) <= 3)).length >= l.stops.length * 0.6) return 'doubled'; return wait > 8 ? 'long_wait' : 'faster_by_car';
}
/** People left at the stops grumble, in proportion to how many of the city they are. */
export function worries(sim, w) { let left = 0, all = 0; for (const l of sim.state.lines.list) { for (const q of l.stops) left += q.f?.left || 0; all += l.f?.riders || 0; } if (left > 0) w.lines = clamp01(left / Math.max(1, all) * 1.2) * clamp01(all / Math.max(300, sim.state.population * 0.08)) * 0.8; }
