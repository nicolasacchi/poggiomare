// C - Linee (docs/VITA.md, 5). Lines drawn by the player, in state.lines. As long as a mode has no line it works as it always has.
// The way of a line and its timetable are in lines-ways.js, colours and signs in lines-look.js, what is expected of a line and «make them for me» in lines-plan.js, the drawn map in lines-map.js.
import { ORDINANCES } from '../catalog.js';
import { curve, clamp, clamp01 } from '../sim/util.js';
import { defOf } from '../sim/shared.js';
import { LINE_MODES } from './shapes.js';
import { follow } from './lines-seen.js';
import { NET } from '../constants.js';
import { HALT, PACE, ROOM, costOf, fleetFor, stationAt, tilesOf, turnOf, waitOf, way, wayOf } from './lines-ways.js';

export const ready = true;
export const commands = {
  lines: { dept: 'all' }, preview_line: { dept: 'all' },
  create_line: { dept: 'strade', tiles: ground }, edit_line: { dept: 'strade', tiles: ground }, delete_line: { dept: 'strade', tiles: ground }, suggest_lines: { dept: 'strade' },
};
/**
 * Every tile a command about a line touches: stops and route, the old ones and the new ones. null: it cannot be told, and then a district is not enough. The first line of a mode is like the others: it takes nothing from the rest of the city. */
export function ground(game, input, find = routeOf) {
  const w = game.world, old = input.id === undefined ? null : game.state.lines?.list.find(l => l.id === input.id); if (input.id !== undefined && !old) return null;
  const mode = input.mode ?? old?.mode, stops = l => (l || []).map(q => (w.inb(q.x, q.y) ? q.y * w.size + q.x : -1)), moved = input.stops || input.loop !== undefined && !!input.loop !== !!old?.loop, way = moved ? find(game, mode, input.stops ?? old.stops, input.loop ?? old?.loop) : []; if (!way) return null;
  return [...stops(old?.stops), ...(old?.route || []), ...stops(input.stops), ...way];
}
/** The way through these stops on what is built, as tile numbers in order, or null. */
export function routeOf(game, mode, stops, loop) { const w = game.world; if (stops.length < 2 || stops.some(q => !w.inb(q.x, q.y))) return null; return way(w, mode, tilesOf(w, stops), loop).route ?? null; }

// ---- what a line is worth (5.3, 5.4)
export const ALL_TILES = 24000;                       // of all the ways together
export { PACE };
/** The layers of traffic.js: those of the lines, and those of the usual service of the same kinds. */
export const LAYER = { bus: 9, tram: 10, metro: 11 }, USUAL_LAYER = { bus: 3, tram: 4, metro: 6 };
const DRAWN = 1 << LAYER.bus | 1 << LAYER.tram | 1 << LAYER.metro;
const WANTED = 0.8;                                   // how full the vehicles are, when they are given out by the game
const PEAK = 0.6, ONE_WAY = 0.65, RUSH = 120;         // of those who ride in a day, how many in the two hours of the morning; how many of them the same way; minutes
const DEPOT = 4, HELP = 1.5;                          // a depot within so many tiles of a stop, and how much more room it gives
const USUAL = 7;                                      // [c] the wait, in minutes, that the usual service is taken to have
const SPACED = 6, RIDE = 12;                          // tiles between two stops, already in the pace; tiles of an ordinary ride
export const COSTS = { wait: 10, crowd: 60, fare: 13, dear: 9 }; // [c], in units of the searches: ten are a minute. Measured in docs/VITA.md, 5
/** Does it run for who goes to work? */
export const runs = l => !l.still && (l.fleet?.peak || 0) > 0;
/** What getting on this line costs more, or less, than getting on a vehicle of the usual service. */
export const tollOf = (wait, load, fare, slow = 0) => Math.round(clamp(slow + COSTS.wait * (wait - USUAL) + COSTS.crowd * Math.max(0, load - 0.9) + COSTS.fare * (fare - 1) + COSTS.dear * Math.max(0, fare - 1) ** 2, -50, 850));
/** What the stops cost to who is on board: many of them, close together, are near everybody's door and make everybody late. 0 at the usual distance. */
export const slowOf = (stops, tiles) => (tiles > 0 ? clamp(10 * HALT * RIDE * (stops / tiles - 1 / SPACED), -8, 48) : 0);
/** Riders a day one way of the peak can hold. */
export const roomOf = (l, turn, depot) => ROOM[l.mode] * (depot ? HELP : 1) * (l.fleet?.peak || 0) * RUSH / Math.max(1, turn);
/** Riders of a whole day -> share of the room at the peak. */
export const loadOf = (riders, room) => (room > 0 ? riders * PEAK * ONE_WAY / room : 0);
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
  const list = sim.state.lines.list, news = []; T.lines = null; follow(sim.world, sim.game); if (!list.length) return;
  lay(T, sim, list, (l, lost) => { if (!lost) { if (l.f?.why === 'broken') delete l.f.why; } else if (l.f?.why !== 'broken') { l.f = { riders: 0, ...l.f, why: 'broken' }; news.push(l); } });
  for (const l of news) sim.game.news({ headline: `${l.name}: ${{ bus: 'la strada', tram: 'il binario', metro: 'la galleria' }[l.mode]} non c’è più`, body: 'Manca un pezzo del percorso e non se ne trova un altro: i mezzi restano in rimessa finché non lo rimetti a posto o non sposti le fermate.', tone: 'bad', x: l.stops[0].x, y: l.stops[0].y });
}
/** For a layer, the last place of the ways in each tile of the working land, written as T.told + 1 + its number: what an older graph wrote is lower, so nothing has to be wiped every day. */
function chain(T, m) { const c = T.chains[m]; return c && c.length >= T.L ? c : (T.chains[m] = new Int32Array(T.L)); }
/** Takes the lines off the ways of T: what is left is the usual service alone. */
export function lift(T) {
  const { mask, board, link, laid } = T; T.lines = null; T.laid = null; if (!laid) return;
  for (const i of laid) { mask[i] &= ~DRAWN; board[i] &= ~DRAWN; link[i] &= 1; }
}
/**
 * These lines and no others on the ways of T, with the price of getting on. town: { world, area, eff, state: { lines: { list } } }, the simulation or a stand-in for it (lines-try.js). told(line, lost): each line that has been looked at, and whether its way is lost.
 * The lines are layers of their own over the usual service, which goes on as if they were not there: whoever has no line near loses nothing, and each worker takes what is quicker for them. T.laid remembers the tiles, to take them off again.
 */
export function lay(T, town, list, told) {
  lift(T); const { world: w, area: A } = town, { mask, board, link, n } = T, tiles = T.laid = [];
  const paid = town.eff.transport > 0, shut = i => { const h = w.hazard[i]; return h && h !== 6; }, L = T.lines = [], { aw, x0, y0 } = T, ah = T.L / aw; let room = ALL_TILES; T.chains ??= []; T.told = (T.told || 0) + ALL_TILES + 100; if (T.told > 2e9) { T.chains = []; T.told = 0; }
  for (const l of list) {
    if (l.stops.length < 2 || !l.route && l.still) continue; const route = room > 0 ? wayOf(w, l) : null, lost = !route || (room -= route.length) < 0; told?.(l, lost); if (lost || !runs(l) || !paid) continue;
    const m = LAYER[l.mode], bit = 1 << m, M = L[m] ??= { lines: [], stops: [], ways: [], first: chain(T, m), next: [-1], line: [-1], tile: [-1], at: [-1], order: null, whole: null /* the ways one after the other, with a -1 before and after each: the tile before and the one after are the neighbours in the list */ }, k = M.lines.length; M.lines.push({ id: l.id, key: String(l.id), took: `${l.id}:t`, cars: `${l.id}:c`, loop: !!l.loop, wait: timesOf(l, route).wait, slow: slowOf(l.stops.length, route.length - 1) }); M.ways.push(route);
    for (let p = 0; p < route.length; p++) { const i = route[p]; tiles.push(i); if (!shut(i) && !(T.light?.has(i) && l.mode !== 'metro')) mask[i] |= bit; const x = i % n - x0, y = ((i / n) | 0) - y0, inside = x >= 0 && y >= 0 && x < aw && y < ah, q = y * aw + x; M.next.push(inside ? Math.max(-1, M.first[q] - T.told - 1) : -1); M.line.push(k); M.tile.push(i); M.at.push(inside ? q : -1); if (inside) M.first[q] = T.told + M.tile.length; } M.next.push(-1); M.line.push(-1); M.tile.push(-1); M.at.push(-1);
    M.stops.push(l.stops.map(q => {
      const i = q.y * n + q.x, b = l.mode === 'metro' ? stationAt(w, i) : null, at = `${l.id}:${q.id.toString(36)}`; if (!b) { tiles.push(i); if (mask[i] & 1 && !shut(i)) board[i] |= bit; return { i, b: 0, on: at + 'a', off: at + 'b' }; }
      if (b.powered && !b.abandoned) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const j = y * n + x; tiles.push(j); mask[j] |= bit | 1; board[j] |= bit; if (link[j]) link[j] = 3; } return { i, b: b.id, on: at + 'a', off: at + 'b' };
    }));
  }
  for (const M of L) if (M) wholes(M, T.told + 1); tolls(T, town);
}
/** Which way a step goes, from tile a to tile b beside it: 0..3. */
const headed = (a, b) => (b - a === 1 ? 0 : a - b === 1 ? 1 : b < a ? 2 : 3);
/** For each tile of the ways and each step out of it, the lines that ride it back to where one came from, a bit for each in the order in which they are preferred: a stretch that one line covers whole, which is nearly all of them, is told by a few ANDs. */
function wholes(M, told) {
  M.order = M.lines.map((q, k) => k).sort((a, b) => M.lines[a].wait - M.lines[b].wait || M.lines[a].id - M.lines[b].id); const rank = []; M.order.forEach((k, r) => { rank[k] = r; }); const { tile, at, line, first } = M, B = M.whole = new Uint32Array(8 * tile.length);
  const put = (e, to, r) => { if (at[e] >= 0) B[8 * (first[at[e]] - told) + 2 * headed(tile[e], tile[to]) + (r >> 5)] |= 1 << (r & 31); }; for (let e = 2; e < tile.length; e++) if (tile[e] >= 0 && tile[e - 1] >= 0) { const r = rank[line[e]]; put(e, e - 1, r); if (!M.lines[line[e]].loop) put(e - 1, e, r); }
}
/** The price of getting on at every stop, from what the lines were like last month. Row 0 of T.tolls is nothing more. */
function tolls(T, sim) {
  const L = T.lines, w = sim.world, n = T.n, { area: A } = sim, rows = [0, 0, 0], { fee } = T; if (T.tolled) fee.fill(0); T.tolled = false; if (!L) { T.tolls = new Int16Array(3); return; }
  const by = new Map(sim.state.lines.list.map(l => [l.id, l])), put = (i, c, v) => { const x = i % n, y = (i / n) | 0; if (x < A.x0 || y < A.y0 || x >= A.x1 || y >= A.y1) return; const q = T.loc(i); let r = fee[q]; if (!r) { if (rows.length >= 65535 * 3) return; r = fee[q] = rows.length / 3; rows.push(9999, 9999, 9999); } if (v < rows[r * 3 + c]) rows[r * 3 + c] = v; };
  LINE_MODES.forEach((mode, c) => { const M = L[LAYER[mode]]; if (M) M.lines.forEach((q, k) => { const l = by.get(q.id), v = tollOf(q.wait, l.f?.load ?? 0, l.fare ?? 1, q.slow); for (const s of M.stops[k]) { const b = s.b && w.buildings.get(s.b); if (!b) put(s.i, c, v); else for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) put(y * n + x, c, v); } }); });
  T.tolled = rows.length > 3; T.tolls = Int16Array.from(rows, v => (v === 9999 ? 0 : v));
}
const cover = new Float64Array(80);
/** The line of these that covers most of the stretch counted in `cover`; the same for two: the shorter wait, then the lower number. */
function winner(M) { let best = -1, top = 0; for (let k = 0; k < M.lines.length; k++) { const q = M.lines[k], v = cover[2 * k] + cover[2 * k + 1] * (q.loop ? 0.5 : 1); if (v > 0 && (v > top || (v === top && (q.wait < M.lines[best].wait || (q.wait === M.lines[best].wait && q.id < M.lines[best].id))))) { top = v; best = k; } } return best; }
/** The same for a stretch that no line covers whole, tile by tile. */
function ofMost(M, T, node, base, told) {
  const { first, next, line, tile } = M, { at, par, L } = T; cover.fill(0);
  for (let prev = node, k = par[node]; k >= base && k < base + L; prev = k, k = par[k]) { const a = at[k - base]; for (let e = first[prev - base] - told; e >= 0; e = next[e]) if (tile[e - 1] === a) cover[2 * line[e]]++; else if (tile[e + 1] === a) cover[2 * line[e] + 1]++; }
  return winner(M);
}
/** The stop of line k at this tile, or that of another line: one can get on one and be carried most of the way by the other. */
function stopOf(M, k, i, w) { const b = w.bld[i], S = M.stops[k]; for (let q = 0; q < S.length; q++) if (S[q].i === i || (S[q].b && S[q].b === b)) return S[q]; for (let j = 0; j < M.stops.length; j++) if (j !== k) { const Z = M.stops[j]; for (let q = 0; q < Z.length; q++) if (Z[q].i === i || (Z[q].b && Z[q].b === b)) return Z[q]; } return null; }
/** A worker has arrived: T.par leads back from `end` to the door of the house. people: how many this trip stands for. T.use still holds the tiles of each mode, counted by trace(). */
export function rode(T, sim, end, people) {
  const G = T.lines; if (!G) return; const { L, at, par, use } = T, told = T.told + 1, w = sim.world, run = sim.state.lines.run ??= {}; let main = 0, most = 0; for (let m = 1; m < use.length; m++) if (use[m] > most && use[m] > 1) { most = use[m]; main = m; }
  let long = 0, key = null;
  for (let node = end; node >= 0;) {
    const m = (node / L) | 0, M = m < G.length ? G[m] : undefined; if (!M) { node = par[node]; continue; }
    const { first, whole } = M, base = m * L; let prev = node, k = par[node], len = 0, lo = -1, hi = -1;
    for (; k >= base && k < base + L; prev = k, k = par[k], len++) { const e = first[prev - base] - told; if (e < 0) lo = hi = 0; else { const z = 8 * e + 2 * headed(at[prev - base], at[k - base]); lo &= whole[z]; hi &= whole[z + 1]; } }
    if (len) {
      const last = at[node - m * L], from = at[prev - m * L]; let j = lo ? M.order[31 - Math.clz32(lo & -lo)] : hi ? M.order[63 - Math.clz32(hi & -hi)] : ofMost(M, T, node, base, told); if (j < 0) { const e = first[prev - m * L] - told; j = e >= 0 ? M.line[e] : 0; } // on foot from one way to the next beside it: whose stop it is
      const on = stopOf(M, j, from, w), off = stopOf(M, j, last, w); if (on) run[on.on] = (run[on.on] || 0) + people; if (off) run[off.off] = (run[off.off] || 0) + people; const q = M.lines[j]; run[q.took] = (run[q.took] || 0) + people; if (m === main && len > long) { long = len; key = q; }
    }
    node = k;
  }
  if (key) { run[key.key] = (run[key.key] || 0) + people; if (T.driver) run[key.cars] = (run[key.cars] || 0) + people; }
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
const MONTHS = 6, QUICK = 4;                          // months in the means that are shown, and in how full a line is
/**
 * The month that ends is written on the lines: riders and money of the month as they were, and beside them the means of the last months, which are what a player reads. Each trip of the model stands for some tens of people:
 * a small line has empty months and full ones, and only their mean says how it is doing. n: how many months are in the mean; whoever changes the line sets it back to one, so that the old ones are soon forgotten.
 */
export function* month(sim) {
  const s = sim.state, S = s.lines, T = sim.traffic, w = sim.world, run = S.run || {}; delete S.run; if (!S.list.length) return;
  const pay = (s.funding.transport ?? 100) / 100, had = T.month > 0, homes = depots(w); let looked = 0;
  for (const l of S.list) {
    const o = l.f || {}, broken = o.why === 'broken', route = broken ? null : ranOf(T, l) || l.route, { turn, wait } = timesOf(l, route), part = lived(run, l), riders = run[l.id] || 0, goes = runs(l) && !broken, room = goes ? roomOf(l, turn, depotOf(w, l, homes)) : 0;
    const told = goes && part > 0.25, n = told ? Math.min(MONTHS, (o.mean === undefined ? 0 : o.n || 1) + 1) : o.n || 0, into = (was, now, most = MONTHS) => (told ? (was ?? 0) + (now / part - (was ?? 0)) / (was === undefined ? 1 : Math.min(most, n)) : was);
    const mean = into(o.mean, riders), load = Math.min(10, goes ? into(o.mean === undefined ? undefined : o.load, loadOf(run[l.id + ':t'] || 0, room), QUICK) ?? 0 : 0), left = load > 1 ? 1 - 1 / load : 0;
    for (const q of l.stops) { const at = `${l.id}:${q.id.toString(36)}`, on = into(q.f?.on, run[at + 'a'] || 0) ?? 0, off = into(q.f?.off, run[at + 'b'] || 0) ?? 0; q.f = { on: r1(on), off: r1(off), wait: r1(Math.min(1e4, goes ? wait * (1 + left) : 0)), left: Math.round(on * left) }; }
    const f = { riders: Math.round(riders), load: r2(load), wait: r1(goes ? wait : 0), income: Math.round(incomeOf(s, riders, l.fare ?? 1)), cost: Math.round(l.still || broken ? 0 : costOf(l.mode, l.fleet) * pay) };
    if (mean !== undefined) { f.mean = r1(mean); f.cars = r1(into(o.cars, run[l.id + ':c'] || 0) ?? 0); } f.n = mean === undefined ? 0 : n; if (o.grown || f.n >= MONTHS) f.grown = true; // n 0: not one whole month yet
    if (broken) f.why = 'broken'; else if (goes && had && f.mean !== undefined) { const v = levelOf(l, f, room); if (v === 'full') f.why = 'full'; else if (v !== 'good') { f.why = reason(sim, l, S.list, turn); looked++; } } l.f = f; if ((looked & 3) === 3) yield;
  }
  if (T.lines) tolls(T, sim); yield;
}
/** Vehicles at the peak that would do for the people it has: a wait under eight minutes, and nobody left behind. */
export const enough = (l, turn, load) => Math.min(60, Math.max(fleetFor(turn).peak, Math.ceil((l.fleet?.peak || 0) * load / WANTED)));
/** Vehicles for this many people: as many as a wait under eight minutes asks, and more when they would be full. */
export function fleetOf(l, turn, load) { const f = fleetFor(turn), peak = Math.min(60, Math.max(f.peak, load > 0.85 ? Math.ceil((l.fleet?.peak || 1) * load / WANTED) : 0)); return peak === f.peak ? f : { peak, day: Math.ceil(peak * 0.6), night: Math.round(peak * 0.25) }; }
/** Riders on an ordinary day; in a city saved before there were means, those of its last month. */
export const daily = l => l.f?.mean ?? l.f?.riders ?? 0;
/** Riders of a day that the vehicles of a line could carry, with the morning as full as it can be. */
export const placesOf = room => Math.round(room / (PEAK * ONE_WAY));
/** [c] Florins a year a rider costs the city after his ticket, with the transport paid in full: above the first figure a line is dear for who it carries, above the second it is not worth its money. The metro carries people farther, and may cost half as much again. */
export const DEAR = { bus: 0.15, tram: 0.15, metro: 0.22 }, WASTE = 0.4, ROOMY = 0.3;
/** How a line is doing, from the means: 'full', 'good', 'thin' (too few for its vehicles and its money) or 'empty'. */
export function levelOf(l, f, room) {
  const riders = f.mean ?? 0; if (f.load > 1) return 'full'; const each = (costOf(l.mode, l.fleet) - riders * FARE * (l.fare ?? 1)) / Math.max(1, riders);
  if (riders < Math.max(12, 6 * l.stops.length) || (f.load < ROOMY && each > WASTE)) return 'empty'; return f.load < ROOMY && each > DEAR[l.mode] ? 'thin' : 'good';
}
/** Who lives and who works within a walk of the stops. atLeast: [homes, jobs] that are enough to know; it stops counting there. */
let passed = new Uint32Array(0), stamp = 0; // tiles already counted, by turn
export function around(sim, stops, reach = 4, atLeast = null) {
  const w = sim.world, n = w.size, seen = new Set(), work = sim.traffic.jobs; let homes = 0, jobs = 0, last = 0; if (passed.length < n * n) passed = new Uint32Array(n * n); if (++stamp > 0xfffffff0) { passed.fill(0); stamp = 1; }
  for (const q of stops) { if (atLeast && homes >= atLeast[0] && jobs >= atLeast[1]) break; for (let y = Math.max(w.y0, q.y - reach); y <= Math.min(w.y1 - 1, q.y + reach); y++) for (let x = Math.max(w.x0, q.x - reach); x <= Math.min(w.x1 - 1, q.x + reach); x++) { const i = y * n + x; if (passed[i] === stamp) continue; passed[i] = stamp; const id = w.bld[i]; if (work[i]) jobs += work[i]; if (id && id !== last && !seen.has(id)) { seen.add(last = id); const b = w.buildings.get(id), d = b && defOf(b.type); if (d && !b.abandoned && (d.sector === 'R' || d.housing)) homes += b.people || 0; } } }
  return { homes, jobs };
}
const close = (a, b, r = 3) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= r;
/** Why few people ride it: the first reason that holds, from what cannot be cured with money to what can. turn: minutes of a turn. */
export function reason(sim, l, list, turn) {
  const S = l.stops, want = 40 + 25 * S.length, { homes, jobs } = around(sim, S, 4, [want, want * 0.6]), tiles = l.route?.length || 0, peak = l.fleet?.peak || 0, wait = waitOf(turn, peak); if (homes < want) return 'few_homes'; if (jobs < want * 0.6) return 'no_jobs'; if (tiles < 12) return 'short'; if (l.mode !== 'metro' && tiles / S.length > 10) return 'far_stops';
  if (wait > 10) return 'long_wait'; if ((l.fare ?? 1) > 1.4) return 'too_dear'; for (const o of list) if (o !== l && runs(o) && o.f?.why !== 'broken' && daily(o) >= daily(l) && S.filter(q => o.stops.some(p => close(p, q))).length >= S.length * 0.6) return 'doubled';
  if (l.mode !== 'tram' && S.filter(q => trackBy(sim.world, q)).length >= S.length * 0.6) return 'beside'; if (peak > enough(l, turn, l.f?.load || 0)) return 'too_many'; return wait > 8 ? 'long_wait' : 'faster_by_car';
}
/** Tracks of the tram within two tiles. */
function trackBy(w, q) { for (let y = Math.max(w.y0, q.y - 2); y <= Math.min(w.y1 - 1, q.y + 2); y++) for (let x = Math.max(w.x0, q.x - 2); x <= Math.min(w.x1 - 1, q.x + 2); x++) if (w.net[y * w.size + x] & NET.TRAM) return true; return false; }
const SERVED = 200, HOW_FAR = 4;                      // what a stop is worth on the map of public transport, where tracks are worth 190 and a depot 210; tiles around it
/** What reaches the tiles around a stop: how far they are and which part of the whole they get. Three flat lists: with forty lines this is read tens of thousands of times a month. */
const DX = [], DY = [], PART = []; for (let y = -HOW_FAR; y <= HOW_FAR; y++) for (let x = -HOW_FAR; x <= HOW_FAR; x++) { const part = 1 - Math.max(0, Math.hypot(x, y) - 1) / HOW_FAR; if (part > 0) { DX.push(x); DY.push(y); PART.push(part); } }
/** The map of public transport knows the stops: who has one at the corner lives better there, the less he waits. */
export function field(sim, name) {
  if (name !== 'coverage' || !(sim.eff.transport > 0)) return; const { transit, size: n, x0, y0, x1, y1 } = sim.world, best = new Map(); /* lines share their stops */ for (const l of sim.state.lines.list) {
    if (!runs(l) || l.f?.why === 'broken') continue; const v = SERVED * Math.min(1, sim.eff.transport) * clamp01((16 - (l.f?.wait || waitOf(timesOf(l, l.route).turn, l.fleet.peak))) / 9); if (v < 10) continue;
    for (const q of l.stops) { const at = q.y * n + q.x; if (v <= (best.get(at) || 0)) continue; best.set(at, v); for (let k = 0; k < PART.length; k++) { const x = q.x + DX[k], y = q.y + DY[k]; if (x < x0 || y < y0 || x >= x1 || y >= y1) continue; const i = y * n + x, c = Math.round(v * PART[k]); if (c > transit[i]) transit[i] = c; } }
  }
}
/** People left at the stops grumble, in proportion to how many of the city they are. */
export function worries(sim, w) { let left = 0, all = 0; for (const l of sim.state.lines.list) { for (const q of l.stops) left += q.f?.left || 0; all += daily(l); } if (left > 0) w.lines = clamp01(left / Math.max(1, all) * 1.2) * clamp01(all / Math.max(300, sim.state.population * 0.08)) * 0.8; }
