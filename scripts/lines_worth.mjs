// Is a line worth drawing? The same city without lines and with the lines asked for, month by month: riders against what was expected, room, money, and what changes in the city.
// usage: node scripts/lines_worth.mjs [--months 24] [--runs 3] [--count 4] [--modes bus,tram,metro] [--full] city ...
//   a city is demo:size:seed:year, or the file of a saved town (scripts/long_games.mjs --keep).
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { buildDemoCity } from '../src/core/demo.js';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; A.splice(i, 2); return v; }, flag = k => { const i = A.indexOf('--' + k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const MONTHS = +opt('months', 24), RUNS = +opt('runs', 3), COUNT = +opt('count', 4), MODES = opt('modes', 'bus,tram,metro').split(','), FULL = flag('full');
export function city(name) {
  let g; if (name.startsWith('demo:')) { const [, size, seed, year] = name.split(':'); g = Game.create({ size, seed, year: +year }); buildDemoCity(g); } else g = Game.load(JSON.parse(readFileSync(name, 'utf8')));
  g.state.settings.disasters = false; g.state.sandbox = true; g.state.over = false; g.runDays(name.startsWith('demo:') ? 95 : 35); return g;
}
const PT = ['bus', 'tram', 'rail', 'metro', 'ferry'];
export const read = g => { const s = g.state, T = s.transport, A = s.averages, P = g.sim.proj; return { pop: s.population, net: g.sim.lastIncome - g.sim.lastExpense, tax: P.income.taxR + P.income.taxC + P.income.taxI, fares: P.income.fares, lines: P.expense.lines || 0, transport: P.expense.transport, bus: T.shares.bus * 100, tram: T.shares.tram * 100, metro: T.shares.metro * 100, pt: PT.reduce((a, k) => a + T.shares[k], 0) * 100, car: T.shares.car * 100, commute: T.avgCommute, jam: T.congestion * 100, smoke: A.pollution, value: A.value, transit: A.transit, mood: s.approval, failed: T.failed * 100 }; };
const mean = l => { const o = {}; for (const r of l) for (const k in r) o[k] = (o[k] || 0) + r[k] / l.length; return o; }, sd = l => { const m = mean(l), o = {}; for (const k in m) o[k] = Math.sqrt(l.reduce((a, r) => a + (r[k] - m[k]) ** 2, 0) / Math.max(1, l.length - 1)); return o; };
/** One history: the second half of the months, averaged. Each line with the mean of its months from the third on. */
export function run(save, seed, months) {
  const g = Game.load(JSON.parse(save)); g.sim.rng.s = (g.sim.rng.s ^ (seed * 0x9e3779b1)) >>> 0; const out = [], L = new Map(); for (let m = 0; m < months; m++) { g.runDays(30); if (m >= months / 2) out.push(read(g)); if (m > 1) for (const l of g.state.lines?.list || []) { let q = L.get(l.id); if (!q) L.set(l.id, q = []); q.push({ riders: l.f?.riders || 0, ons: l.stops.reduce((a, s) => a + (s.f?.on || 0), 0), load: l.f?.load || 0, income: l.f?.income || 0, cost: l.f?.cost || 0 }); } } return { city: mean(out), lines: L, g };
}
const f1 = v => (Math.abs(v) >= 100 ? Math.round(v).toString() : v.toFixed(1)), show = (o, d) => Object.keys(o).map(k => `${k} ${f1(o[k])}${d ? `±${f1(d[k])}` : ''}`).join('  ');
if (process.argv[1]?.endsWith('lines_worth.mjs')) for (const name of A) {
  const g = city(name), save = JSON.stringify(g.save()), base = []; for (let k = 0; k < RUNS; k++) base.push(run(save, k, MONTHS).city); const b = mean(base); console.log(`\n=== ${basename(name)} anno ${g.state.year}\nsenza  ${show(b, sd(base))}`);
  for (const mode of MODES) {
    const q = Game.load(JSON.parse(save)), api = new CityApi(q, { actor: 'prova' }), r = await api.call('suggest_lines', { mode, count: COUNT }); if (!r.ok) { console.log(`${mode}: ${r.error.message}`); continue; }
    const with_ = JSON.stringify(q.save()), all = []; const R = []; for (let k = 0; k < RUNS; k++) { const o = run(with_, k, MONTHS); all.push(o.city); R.push(o); } const w = mean(all), d = {}; for (const k in w) d[k] = w[k] - b[k]; console.log(`${mode} x${r.data.count}  ${show(d)}`);
    for (const l of r.data.lines) { const M = R.flatMap(o => o.lines.get(l.id) || []), m = mean(M), s = sd(M), i = q.state.lines.list.find(z => z.id === l.id); console.log(`   ${l.name.padEnd(9)} attesi ${String(l.riders_expected).padStart(5)}${l.riders_low === undefined ? "" : ` (${l.riders_low}-${l.riders_high})`} avuti ${f1(m.riders).padStart(6)}±${f1(s.riders)} saliti ${f1(m.ons)}  pieni ${(m.load * 100).toFixed(0)}%  biglietti ${f1(m.income)} mezzi ${f1(m.cost)} (${(100 * m.income / Math.max(1, m.cost)).toFixed(0)}%)  ${i.stops.length} fermate, ${i.route.length - 1} caselle, ${i.fleet.peak} mezzi, attesa ${l.wait_minutes} | ${FULL ? M.map(z => Math.round(z.riders)).join(' ') : ''} ${R[0].g.state.lines.list.find(z => z.id === l.id).f?.why || ''}`); }
  }
}
