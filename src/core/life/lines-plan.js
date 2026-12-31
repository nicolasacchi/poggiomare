// «Make the lines for me» (docs/VITA.md, 5.5). The journeys are those of the model: some hundreds of workers followed through the city as it is today, with the usual service. Lines are sought where many go the same way
// and would arrive sooner, one after the other, each for who has none yet; then all of them are tried together (lines-try.js), vehicles are given to who fills them, and a line that would stay empty is taken off.
// Nothing is drawn by lot and nothing is written: asking twice gives the same answer.
import { defOf } from '../sim/shared.js';
import { NET } from '../constants.js';
import { MOST_LINES } from './shapes.js';
import { costOf, fleetFor, snap, turnOf, waitOf, way, wayOf } from './lines-ways.js';
import { ALL_TILES, PACE, USUAL_LAYER, daily, enough, fleetOf, incomeOf, levelOf, runs, slowOf, tollOf } from './lines.js';
import { draft, fill } from './lines-edit.js';
import { Trial, between, copies } from './lines-try.js';

const C = 4, WALK = 30, REACH = 6;                    // side of a square of the count; cost of a tile on foot; tiles one walks to a stop
const GET_ON = { bus: 55, tram: 38, metro: 42 }, RAIL = 3, GIVEN_UP = 1.15, FOLLOWED = 600, TRIED = 450; // who rides the usual service of the mode leaves it for a line that saves a little, or even nothing, because the plan looks for the ways where many go already; workers followed through the whole city, and near the lines at each trial
const SURE = 0.75;                                    // a line is proposed only if it would be a good one with this part of the people expected
const GAP = { bus: [4, 6, 8], tram: [4, 6, 8] }, SQUARE = 8;
/** Stops along a way, four to eight tiles apart, where most people live and work: the best sum over all the choices, kept tile by tile. */
function halts(w, mode, route, worth) {
  const n = w.size, N = route.length, [lo, , hi] = GAP[mode], best = new Float64Array(N).fill(-Infinity), from = new Int32Array(N).fill(-1), can = i => { const q = snap(w, mode, i % n, (i / n) | 0, 0); return !!q; }, w0 = route.map(i => (can(i) ? 1 + worth(i) : -1)), mean = w0.reduce((a, b) => a + Math.max(0, b), 0) / N; if (N - 1 < lo) return null; // each stop has to be worth the time it takes from who is on board
  const v = w0.map(q => (q < 0 ? NaN : q - mean * 0.8)); const seen = new Set();
  if (v[0] !== v[0]) return null; best[0] = v[0]; for (let p = lo; p < N; p++) if (v[p] === v[p]) for (let g = lo; g <= hi && g <= p; g++) if (best[p - g] > -Infinity) { const s = best[p - g] + v[p]; if (s > best[p]) { best[p] = s; from[p] = p - g; } }
  let end = N - 1; while (end > N - 1 - lo && best[end] === -Infinity) end--; if (best[end] === -Infinity) return null; const out = []; for (let p = end; p >= 0; p = from[p]) { if (!seen.has(route[p])) { seen.add(route[p]); out.push({ x: route[p] % n, y: (route[p] / n) | 0, at: p }); } if (!p) break; } return out.length < 2 ? null : out.reverse();
}

/** Who lives and who works in every square of the city. */
function squares(sim) {
  const w = sim.world, T = sim.traffic, m = Math.ceil(w.size / C), homes = new Map(), jobs = new Map(), A = sim.area, add = (o, x, y, v) => { const k = ((y / C) | 0) * m + ((x / C) | 0); o.set(k, (o.get(k) || 0) + v); };
  for (const b of w.buildings.values()) { const d = defOf(b.type); if (d && !b.abandoned && (d.sector === 'R' || d.housing) && b.people > 0) add(homes, b.x + ((b.w - 1) >> 1), b.y + ((b.h - 1) >> 1), b.people * sim.workShare); }
  for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) { const j = T.jobs[y * w.size + x]; if (j > 0) add(jobs, x, y, j); } return { m, homes, jobs };
}
/** The journeys against one line: what it costs from door to door with it, if somebody would take it. Returns the people who would, and with `keep` writes their new price on the journeys. */
function gains(J, n, c, on, get, keep) {
  let got = 0; const near = new Map(); for (let k = 0; k < c.stops.length; k++) { const s = c.stops[k]; for (let dy = -REACH; dy <= REACH; dy++) for (let dx = Math.abs(dy) - REACH; dx <= REACH - Math.abs(dy); dx++) { const x = s.x + dx, y = s.y + dy; if (x < 0 || y < 0 || x >= n || y >= n) continue; const i = y * n + x, v = (Math.abs(dx) + Math.abs(dy)) * WALK, o = near.get(i); if (o === undefined || v < o[1]) near.set(i, [k, v]); } }
  for (const j of J) { const a = near.get(j.from), b = a && near.get(j.to); if (!b || a[0] === b[0]) continue; const cost = a[1] + get + Math.abs(c.stops[a[0]].at - c.stops[b[0]].at) * on + RAIL + b[1]; if (cost >= j.cost) continue; got += j.people; if (keep) j.cost = cost; } return got;
}
/**
 * The lines this city needs, at most `count`. { lines: [{ stops, route, fleet, riders, low, high, cars, load, turn, wait }], why, today, then, dropped }.
 * today, then: { riders of the mode, cars, minutes } without these lines and with them, from the same workers. why: when there is none, or when the city would be worse off: 'no_way' (no street, track or station to use), 'no_flow' (nobody would take it),
 * 'worse' (they would only carry who rides the usual service already). dropped: how many were tried and left out because empty.
 */
export function plan(game, mode, count) {
  const { sim, world: w, state } = game, n = w.size, D = squares(sim), old = state.lines?.list || [], mine = old.filter(l => l.mode === mode), out = [], made = new Map(), room = Math.min(count, MOST_LINES - old.length); let tiles = ALL_TILES - old.reduce((s, l) => s + (l.route?.length || 0), 0);
  // the journeys of today
  const T = new Trial(game), J = [], base = copies(state), me = USUAL_LAYER[mode]; T.put(base); const now = T.go(null, FOLLOWED, (from, to, people, cost, m) => J.push({ from, to, people, cost, m, was: cost })), tk = T.S.transitK, jam = 1 + 1.2 * (state.averages.traffic / 255) ** 2, on = PACE[mode] * (mode === 'bus' ? jam : 1);
  if (!mine.length) for (const j of J) if (j.m === me) j.cost *= GIVEN_UP;
  const at = (x, y) => { const k = ((y / C) | 0) * D.m + ((x / C) | 0); return (D.homes.get(k) || 0) + (D.jobs.get(k) || 0) * 0.6; }, worth = i => { const x = i % n, y = (i / n) | 0; return at(x, y) + 0.5 * (at(Math.max(0, x - C), y) + at(Math.min(n - 1, x + C), y) + at(x, Math.max(0, y - C)) + at(x, Math.min(n - 1, y + C))); };
  const stations = mode === 'metro' ? [...w.buildings.values()].filter(b => (b.type === 't_metro' || b.type === 't_junction') && b.powered && !b.abandoned).map(b => snap(w, mode, b.x, b.y, 2)).filter(Boolean).sort((a, b) => a.y - b.y || a.x - b.x) : null, halt = stations && new Set(stations.map(q => q.i));
  /** The places most journeys of who has no line yet begin or end at. */
  const hubs = () => {
    if (stations) return stations.map(q => ({ ...q, v: worth(q.i) })).sort((a, b) => b.v - a.v || a.i - b.i).slice(0, 18);
    const sq = new Map(), M = Math.ceil(n / SQUARE), add = (i, v) => { const z = (((i / n) | 0) / SQUARE | 0) * M + ((i % n) / SQUARE | 0); sq.set(z, (sq.get(z) || 0) + v); }; for (const j of J) { const far = Math.abs(j.from % n - j.to % n) + Math.abs(((j.from / n) | 0) - ((j.to / n) | 0)); if (far < 8 || j.cost < j.was) continue; add(j.from, j.people); add(j.to, j.people); }
    const l = []; for (const [z, v] of [...sq].sort((a, b) => b[1] - a[1] || a[0] - b[0])) { if (l.length >= 16) break; const x = (z % M) * SQUARE + 4, y = ((z / M) | 0) * SQUARE + 4, q = snap(w, mode, x, y, mode === 'tram' ? 7 : 4); if (q && !l.some(p => p.i === q.i)) l.push({ ...q, v }); } return l;
  };
  const make = ends => {
    const key = ends.map(q => q.i).join(); if (made.has(key)) return made.get(key); let r = null; const long = halt ? 160 : 100, { route } = way(w, mode, ends.map(q => q.i), false, long - 1);
    if (route && route.length > 11 && route.length <= long && new Set(route).size > route.length * 0.8) { let stops; if (halt) { const seen = new Set(); stops = []; route.forEach((i, p) => { if (halt.has(i) && !seen.has(i)) { seen.add(i); stops.push({ x: i % n, y: (i / n) | 0, at: p }); } }); if (stops.length < 2) stops = null; } else stops = halts(w, mode, route, worth);
      if (stops && stops.length <= 40) { const cut = route.slice(stops[0].at, stops.at(-1).at + 1), z = stops[0].at; for (const s of stops) s.at -= z; const turn = turnOf(mode, cut.length - 1, stops.length, false), fleet = fleetFor(turn), wait = waitOf(turn, fleet.peak); r = { stops, route: cut, length: cut.length - 1, turn, fleet, wait, mode, get: Math.max(0, GET_ON[mode] * tk + tollOf(wait, 0, 1, slowOf(stops.length, cut.length - 1))) }; } }
    made.set(key, r); return r;
  };
  /** A line that stops where another already does helps nobody, and one that covers a shorter line whole empties it. */
  const twin = c => [...mine.map(l => l.stops), ...out.map(l => l.stops)].some(S => { const by = (a, b) => a.filter(q => b.some(p => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) <= 3)).length; return by(c.stops, S) >= c.stops.length * 0.55 || by(S, c.stops) >= S.length * 0.55; });
  const gain = c => { if (!c || twin(c)) return -1; c.got = gains(J, n, c, on, c.get); return c.got / Math.sqrt(8 + c.fleet.peak * 2 + c.length * 0.2); }; // many people, with few vehicles
  for (const l of mine) { const route = runs(l) && wayOf(w, l); if (route) { let p = 0; const stops = l.stops.map(q => { const i = q.y * n + q.x, k = route.indexOf(i, p); if (k >= 0) p = k; return { x: q.x, y: q.y, at: p }; }); gains(J, n, { stops }, on, GET_ON[mode] * tk, true); } }
  while (out.length < Math.min(room + 2, 14)) { // two more than asked: the emptiest are left out
    const H = hubs(), pairs = []; for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) { const d = Math.abs(H[a].x - H[b].x) + Math.abs(H[a].y - H[b].y); if (d >= 11 && d <= 90) pairs.push([H[a], H[b], Math.sqrt(H[a].v * H[b].v) * Math.sqrt(Math.min(d, 40))]); }
    pairs.sort((p, q) => q[2] - p[2] || p[0].i - q[0].i || p[1].i - q[1].i); let best = null, top = 0; for (const [a, b] of pairs.slice(0, 40)) { const c = make([a, b]), v = gain(c); if (v > top) { top = v; best = { c, ends: [a, b] }; } } if (!best) break;
    for (let more = 0; more < 2; more++) { let next = null; for (const h of H.slice(0, 9)) { if (best.ends.some(q => q.i === h.i)) continue; const E = best.ends; for (const ends of [[h, ...E], [...E, h], ...(E.length < 3 ? [[E[0], h, ...E.slice(1)]] : [])]) { const c = make(ends), v = gain(c); if (v > top * 1.06) { top = v; next = { c, ends }; } } } if (!next) break; best = next; }
    const { c } = best; gain(c); if (c.got < Math.max(20, 3 * c.stops.length) || c.route.length > tiles) break; tiles -= c.route.length; gains(J, n, c, on, c.get, true); out.push(c);
  }
  const minutes = o => Math.round(o.cost * 10) / 10, sum = o => ({ riders: Math.round(o.modes[me]), cars: Math.round(o.modes[1]), minutes: minutes(o) }), today = sum(now), none = why => ({ lines: [], why, today, then: today, dropped: out.length }); if (!out.length) return none(made.size && [...made.values()].some(Boolean) ? 'no_flow' : 'no_way');
  // all together, with the real searches: vehicles follow the people, the emptiest line goes, until each of those left is worth its money
  let L = out.map((c, k) => ({ id: 1e6 - 100 + k, mode, stops: c.stops.map(({ x, y }, i) => ({ x, y, id: i + 1 })), route: c.route, fleet: c.fleet, turn: c.turn })), R; const all = L.length;
  for (let turn = 0; turn < 18 && L.length; turn++) {
    T.put([...base, ...L]); R = T.ask(L, TRIED, true).lines; const poor = l => { const r = R.get(l.id), v = levelOf(l, { mean: r.riders * SURE, load: r.load * SURE }, r.room); return v === 'empty' || v === 'thin'; }, few = l => R.get(l.id).riders / (1 + l.fleet.peak), sick = L.filter(poor), out = sick.length || L.length - room;
    const bye = out > 0 ? (sick.length ? sick : [...L]).sort((a, b) => few(a) - few(b) || b.id - a.id).slice(0, Math.max(1, out >> 2)) : []; let more = false; if (bye.length) L = L.filter(l => !bye.includes(l));
    if (turn < 15) for (const l of L) { const f = fleetOf(l, l.turn, R.get(l.id).load); if (f.peak > l.fleet.peak) { l.fleet = f; l.f = undefined; more = true; } } if (!bye.length && !more) break;
  }
  if (!L.length) return none('no_flow'); R = T.ask(L, 2 * TRIED, true).lines; const then = sum(T.go(null, FOLLOWED)), lines = L.map(l => { const r = R.get(l.id); return { stops: l.stops.map(({ x, y }) => ({ x, y })), route: l.route, fleet: l.fleet, riders: Math.round(r.riders), ...between(T, r.riders), cars: Math.round(r.cars), load: r.load, turn: l.turn, wait: waitOf(l.turn, l.fleet.peak) }; }).sort((a, b) => b.riders - a.riders);
  return { lines, today, then, dropped: all - L.length, ...(!mine.length && !better(today, then, lines) ? { why: 'worse' } : {}) };
}
/** Are the first lines of a mode worth it? The usual service stays, so they never do harm: but they cost money, and must bring something for it. Everybody arrives a minute sooner, or one in three of who rides them leaves the car; otherwise they mostly carry who had a ride already. */
const better = (a, b, lines) => a.minutes - b.minutes >= 1 || a.cars - b.cars >= 0.35 * lines.reduce((v, l) => v + l.riders, 0);
/** Only the lines. */
export const suggest = (game, mode, count) => plan(game, mode, count).lines;

/**
 * What would do a line good, tried one thing at a time with the real searches: [{ kind: 'fleet' | 'stops' | 'longer' | 'fare' | 'delete', input, riders, low, high, load, gap, was }], the best first, at most two. gap: florins a year from the city, was: today.
 * Only what is really better is told: nobody is left behind any more, or the city pays less for each rider and not fewer of them ride.
 */
export function advise(game, l) {
  const { sim, world: w, state: s } = game, route = wayOf(w, l), out = []; if (!route || l.still) return out; const turn = turnOf(l.mode, route.length - 1, l.stops.length, l.loop), T = new Trial(game), rest = copies(s, l), pay = (s.funding.transport ?? 100) / 100;
  const test = (kind, input, line) => { const q = { ...l, ...line, id: l.id, f: undefined }, r = T.put([...rest, q]).ask([q]).lines.get(l.id), o = { kind, input, ...r, ...between(T, r.riders), line: q }; o.gap = costOf(l.mode, q.fleet) * pay - incomeOf(s, r.riders, q.fare ?? 1); o.each = o.gap / Math.max(1, r.riders); return o; };
  const now = test('now', {}, { route }), seen = l.f?.n > 0 ? levelOf(l, { mean: daily(l), load: l.f.load || 0 }, now.room) : null, level = seen ?? levelOf(l, { mean: now.riders, load: now.load }, now.room), sick = level === 'thin' || level === 'empty', was = now.gap, fleet = (peak, day = Math.max(1, Math.ceil(peak * 0.6))) => ({ peak, day, night: Math.min(l.fleet.night || 0, peak) }), peak = l.fleet?.peak || 0, base = fleetFor(turn).peak, tries = [];
  if (now.load > 0.9 || level === 'full' || peak < base) { const n = Math.min(60, Math.max(base, Math.ceil(peak * Math.max(1.2, now.load / 0.75)))); if (n > peak) tries.push(['fleet', { fleet: { peak: n, day: Math.max(l.fleet.day || 0, Math.ceil(n * 0.6)) } }]); }
  if (sick) {
    const few = enough(l, turn, Math.max(now.load, l.f?.n > 0 ? l.f.load || 0 : 0)); if (peak > few) { tries.push(['fleet', { fleet: fleet(few) }]); if (peak > 3 * few) tries.push(['fleet', { fleet: fleet(2 * few) }]); } else if (peak > 2) tries.push(['fleet', { fleet: fleet(Math.max(1, Math.round(peak * 0.6))) }]); if ((l.fare ?? 1) > 1) tries.push(['fare', { fare: 1 }]);
    const full = fill(w, l.mode, l.stops, l.loop); if (full.added) tries.push(['stops', { stops: full.stops.map(({ x, y, name }) => ({ x, y, ...(name ? { name } : {}) })) }]); if (!l.loop) for (const stops of longer(game, l, route)) tries.push(['longer', { stops }]);
  }
  for (let k = 0; k < tries.length; k++) {
    const [kind, input] = tries[k], d = draft(game, input.stops ? { ...input, fleet: fleetFor(1) } : input, l); if (d.error) continue; if (input.stops) { d.line.fleet = { ...fleetFor(d.turn), peak: Math.max(peak, fleetFor(d.turn).peak) }; input.fleet = d.line.fleet; } const r = test(kind, input, { ...d.line, route: d.route }), n = r.line.fleet.peak; if (kind === 'fleet' && n > peak && r.load > 0.95 && n < 60 && tries.length < 4) { tries.push(['fleet', { fleet: { peak: Math.min(60, Math.ceil(n * r.load / 0.8)), day: Math.max(l.fleet.day || 0, Math.ceil(n * r.load * 0.75)) } }]); continue; }
    if (levelOf(r.line, { mean: r.riders, load: r.load }, r.room) === 'empty') continue; // no use in a remedy that leaves it empty
    if (level === 'full' || now.load > 0.9 && kind === 'fleet' ? r.load < now.load - 0.08 && r.riders >= now.riders * 0.95 : r.each < now.each * 0.85 && r.riders >= now.riders * (r.gap < was * 0.7 ? 0.6 : 0.95)) out.push({ ...r, was });
  }
  out.sort((a, b) => a.each - b.each); const best = out.filter((q, k) => out.findIndex(o => o.kind === q.kind) === k).slice(0, 2); if (!best.length && level === 'empty') best.push({ kind: 'delete', input: {}, gap: 0, was }); return best;
}
/** The line carried on to a place where many live or work, from the end that is nearer: three at most. */
function longer(game, l, route) {
  const { sim, world: w } = game, n = w.size, D = squares(sim), M = Math.ceil(n / SQUARE), sq = new Map(), own = new Set(route), out = []; if (l.mode === 'metro' || l.stops.length > 34) return out; for (const [o, k] of [[D.homes, 1], [D.jobs, 1]]) for (const [q, v] of o) { const z = (((q / D.m) | 0) * C / SQUARE | 0) * M + ((q % D.m) * C / SQUARE | 0); sq.set(z, (sq.get(z) || 0) + v * k); }
  for (const [z] of [...sq].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 24)) {
    if (out.length >= 3) break; const h = snap(w, l.mode, (z % M) * SQUARE + 4, ((z / M) | 0) * SQUARE + 4, 5); if (!h || l.stops.some(q => Math.abs(q.x - h.x) + Math.abs(q.y - h.y) < 9)) continue; const ends = [l.stops[0], l.stops.at(-1)].map((q, k) => ({ q, k, d: Math.abs(q.x - h.x) + Math.abs(q.y - h.y) })).sort((a, b) => a.d - b.d); if (ends[0].d > 40) continue;
    const { q, k } = ends[0], r = way(w, l.mode, [q.y * n + q.x, h.i], false, 59).route; if (!r || r.filter(i => own.has(i)).length > r.length * 0.35) continue; const more = fill(w, l.mode, [q, { x: h.x, y: h.y }], false).stops.slice(1), keep = l.stops.map(({ x, y, name }) => ({ x, y, ...(name ? { name } : {}) })), stops = k ? [...keep, ...more] : [...more.reverse(), ...keep]; if (stops.length <= 40) out.push(stops);
  }
  return out;
}
