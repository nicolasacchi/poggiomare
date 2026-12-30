// The city with other lines, tried and not touched: the real searches of traffic.js on a copy of its ways, for some hundreds of workers who live near the stops. Nothing is drawn by lot, nothing is written in the city:
// asking twice gives the same answer. What is told of a line before it exists, and of a change before it is made, comes from here (docs/VITA.md, 5.5).
import { defOf } from '../sim/shared.js';
import { mainOf } from '../sim/traffic.js';
import { depotOf, depots, lay, lift, loadOf, rode, roomOf, runs, timesOf } from './lines.js';
import { wayOf } from './lines-ways.js';

const NEAR = 8, MODES = 9, LAYERS = 12, GOLD = 0.6180339887498949; // tiles from a door to a stop, by the longer side
const PEOPLE = 360;                                   // workers followed for one answer

export class Trial {
  constructor(game) {
    const { sim } = game, w = sim.world, T = sim.traffic, S = this.S = T.twin(), n = T.n, A = this.A = sim.area; this.w = w; this.n = n; this.L = T.L;
    const part = a => { const o = new a.constructor(a.length); for (let y = A.y0; y < A.y1; y++) o.set(a.subarray(y * n + A.x0, y * n + A.x1), y * n + A.x0); return o; };
    S.mask = part(T.mask); S.board = part(T.board); S.link = part(T.link); S.layers = LAYERS; S.lane = new Uint8Array(T.L * LAYERS); S.lane.set(T.lane); S.fee = new Uint16Array(T.L); S.tolls = new Int16Array(3); S.tolled = false;
    S.key = new Int32Array(T.L * LAYERS); S.par = new Int32Array(T.L * LAYERS); S.head = new Int32Array(T.head.length); S.nxt = new Int32Array(T.nxt.length); S.val = new Int32Array(T.val.length); S.use = new Int32Array(LAYERS); S.res = { cost: 0, mode: 0, end: -1, found: 0 };
    S.g = 0; S.stepCost = -1; S.carCost = T.carCost || 10; S.transitK = T.transitK || 1; this.share = T.carShare || 0.8; this.draw = Math.max(60, Math.min(700, (T.jobTotal || 0) * 0.1)); this.one = T.weight || 1;
    // the positions still open early and late in the month: half of the workers find the first, half the second
    const done = T.month ? T.tripNo / T.month : 0, m = Math.ceil(n / 8), early = part(T.jobs), late = part(T.jobs); S.ext = T.ext.map((v, k) => (v + T.extCap[k]) / 2); this.open = [early, late];
    for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { const j = early[i]; if (!(j > 0)) continue; const c = ((y / 8) | 0) * m + ((i % n) / 8 | 0), taken = Math.max(0, Math.min(1, done > 0.3 ? (j - T.left[i]) / j / done : T.cj?.[c] > 0 ? 1 - T.cl[c] / T.cj[c] : 0)); early[i] = j * (1 - taken * 0.25); late[i] = Math.max(1, j * (1 - taken * 0.75)); }
    this.homes = []; this.workers = 0; for (const b of w.buildings.values()) { const d = defOf(b.type); if (!d || b.abandoned || !(d.sector === 'R' || d.housing) || !(b.people > 0)) continue; const a = T.accessOf(b), p = b.people * sim.workShare; this.workers += p; if (a >= 0) this.homes.push([a, p]); }
    this.depots = depots(w); this.town = { world: w, area: A, eff: sim.eff, state: { lines: { list: [], run: {} } } };
  }
  /** The ways as they would be if the city had these lines and no others. Only what they touch, now or before, is looked at again. */
  put(list) {
    const { S, n, A } = this, touched = new Set(), see = o => { if (o) { for (const i of o.tiles) { touched.add(i); touched.add(i - 1); touched.add(i + 1); touched.add(i - n); touched.add(i + n); } for (const k of o.closed) touched.add((k / 16) | 0); } };
    this.list = this.town.state.lines.list = list; see(S.laid); S.fee.fill(0); S.tolled = false; if (list.length) lay(S, this.town, list); else lift(S); see(S.laid);
    for (const i of touched) { const x = i % n, y = (i / n) | 0; if (x >= A.x0 && x < A.x1 && y >= A.y0 && y < A.y1) S.lanes(i, i + 1); } return this;
  }
  /** Homes within a walk of the stops of these lines; without lines, everybody. */
  around(lines) {
    if (!lines) return this.homes; const { n } = this, near = new Set(), S = NEAR >> 2; for (const l of lines) for (const q of l.stops) for (let y = (q.y >> 2) - S; y <= (q.y >> 2) + S; y++) for (let x = (q.x >> 2) - S; x <= (q.x >> 2) + S; x++) near.add(y * 65536 + x);
    return this.homes.filter(([a]) => near.has((((a / n) | 0) >> 2) * 65536 + ((a % n) >> 2)));
  }
  /** Who goes where, and how. about: the lines asked about; tell(from, to, people, cost, mode): every journey. Returns { run, modes, cost, people }: run as in the state of the city (riders of a day), modes: people by the mode they ride most, cost: minutes of an ordinary trip. */
  go(about = null, people = PEOPLE, tell) {
    const { S, L } = this, H = this.around(about), { use, par } = S, run = this.town.state.lines.run = {}, modes = new Float64Array(MODES); let all = 0, cost = 0, came = 0; for (const h of H) all += h[1]; if (!all) return { run, modes, cost: 0, people: 0 };
    const each = all / people, foot = this.share > 0.75; let j = 0, sum = H[0][1];
    for (let k = 0; k < people; k++) {
      const at = (k + 0.5) * each; while (sum < at && j < H.length - 1) sum += H[++j][1]; const a = H[j][0], want = -Math.log(1 - ((k + 0.5) * GOLD) % 1) * this.draw; S.left = this.open[(k >> 1) & 1];
      for (let car = 0; car < 2; car++) {
        if (!car && foot && k & 1) continue; const p = each * (car ? this.share : (1 - this.share) * (foot ? 2 : 1)); if (!(p > 0)) continue; // few are without a car: one in two of them speaks for both
        const r = S.search(a, car > 0 && (S.mask[a] & 2) !== 0, want); if (r.end < 0) continue; use.fill(0); for (let q = r.end; q >= 0; q = par[q]) use[(q / L) | 0]++; const best = mainOf(use);
        tell?.(a, S.at[r.end % L], p, r.cost, best); modes[best] += p; cost += r.cost * p; came += p; S.driver = car > 0; rode(S, this.town, r.end, p);
      }
    }
    return { run, modes, cost: came ? cost / came / 10 : 0, people: all };
  }
  /** What each of these lines would carry on a day, once people have got used to how full it is; bare: before that, as if there were always a seat. { lines: Map id -> { riders, took, cars, load, room }, ...go() } */
  ask(about, people, bare = false) {
    let out; for (let turn = 0; ; turn++) {
      out = this.go(about, people); const { run } = out; let full = false; out.lines = new Map();
      for (const l of about) { const { turn: t } = timesOf(l, wayOf(this.w, l)), room = runs(l) ? roomOf(l, t, depotOf(this.w, l, this.depots)) : 0, took = run[l.id + ':t'] || 0, load = loadOf(took, room); out.lines.set(l.id, { riders: run[l.id] || 0, took, cars: run[l.id + ':c'] || 0, load, room }); const was = l.f?.load || 0; if (Math.max(load, was) > 0.9 && Math.abs(load - was) > 0.12) { full = true; l.f = { ...l.f, load: Math.min(10, turn ? (was + load) / 2 : load < 1.6 ? (was + load) / 2 : 1.3) }; } }
      if (!full || bare || turn >= 3) return out; this.put(this.list);
    }
  }
}
/** The lines of the city as they are, copied so that a trial can write on them. */
export const copies = (state, but = null) => (state.lines?.list || []).filter(l => l !== but).map(l => ({ ...l, f: l.f && l.f.why !== 'broken' ? { load: l.f.load } : undefined }));
/** One line, new or changed, among the others: { riders, cars, load, low, high }. */
export function tryLine(game, line, but = null, T = new Trial(game)) {
  const l = { ...line, id: line.id || 1e6, f: undefined }, r = T.put([...copies(game.state, but), l]).ask([l]).lines.get(l.id); return { ...r, ...between(T, r.riders) };
}
/** Between what and what the mean of some months will be: each trip of the model stands for many people, and a city changes. Measured in docs/VITA.md, 5.10. */
export function between(T, riders) {
  const off = k => 1.6 * Math.sqrt(T.one * Math.max(riders, T.one / 4) / 6 + (k * riders) ** 2), nice = v => { const s = v < 100 ? 10 : v < 1000 ? 50 : 100; return Math.max(0, Math.round(v / s) * s); };
  return { low: nice(riders - off(0.29)), high: nice(riders + off(0.4)) }; // more often too few than too many: a good line makes its own riders
}
