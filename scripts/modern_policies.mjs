// Each new ordinance against the same city without it: does it keep its promise, and what does it cost? It needs the wiring (scripts/modern_wire.mjs).
// usage: node scripts/modern_policies.mjs [year=2032] [months=24] [filter]
import { registerModern, isWired } from '../src/core/modern/attach.js';
import { MODERN_ORDINANCES } from '../src/core/modern/definitions.js';
import { town } from './modern_years.mjs';
import { Game } from '../src/core/game.js';
registerModern();
const [, , year = 2032, months = 24, only = ''] = process.argv, YEAR = Object.fromEntries(MODERN_ORDINANCES.map(o => [o.id, o.year]));
const read = g => { const s = g.state, M = s.modern, A = s.averages, T = s.transport, sum = a => a.reduce((t, q) => t + q[0], 0), D = g.sim.pull || s.demand, y = s.budget.projected || s.budget.current;
  const tot = o => Object.values(o || {}).reduce((a, v) => a + v, 0);
  return { ingorghi: T.congestion * 100, mezzi: (T.shares.bus + T.shares.tram + T.shares.rail + T.shares.metro + T.shares.ferry) * 100, vita: s.lifeExpectancy, crimine: A.crime, fumo: A.pollution, valore: A.value, consenso: s.approval, turisti: s.tourism, acqua: s.water.demand, corrente: s.power.demand, vR: D.R * 100, vC: D.C * 100, vI: D.I * 100, entrate: tot(y.income), uscite: tot(y.expense), ev: M.evShare * 100, tetti: M.roofSolar * 100, pompe: M.heatPumps * 100, remoto: M.remote * 100, carbonio: M.carbon.perHead, affitto: M.housing.burden * 100, brevi: M.housing.shortLets * 100, armadi: M.parcels.lockers * 100, intrusioni: M.digital.attackRisk * 1200, afa: M.heatMean * 100, tagliaSera: Math.max(...M.grid.hours.map(h => h.demand)) }; };
const run = (save, act) => { const g = Game.load(JSON.parse(save)); act?.(g); const sum = {}; let k = 0; for (let m = 0; m < +months; m++) { g.runDays(30); if (m >= +months / 2) { k++; const r = read(g); for (const f in r) sum[f] = (sum[f] || 0) + r[f]; } } for (const f in sum) sum[f] /= k; return sum; };
const bases = {}; const base = y => { if (bases[y]) return bases[y]; const g = town(y, true); for (const o of MODERN_ORDINANCES) g.setOrdinance(o.id, false); g.runDays(30); if (!isWired(g)) { console.log('Il modulo non è collegato: gli effetti non arrivano al resto della città.'); process.exit(1); } const save = JSON.stringify(g.save()); return (bases[y] = { save, r: run(save) }); };
for (const o of MODERN_ORDINANCES) {
  if (only && !new RegExp(only).test(o.id)) continue; const B = base(Math.max(+year, YEAR[o.id] + 1)), r = run(B.save, g => { const q = g.setOrdinance(o.id, true); if (q && q.ok === false) console.log(o.id, q); });
  console.log(`${o.id.padEnd(17)} ${Object.keys(r).filter(f => Math.abs(r[f] - B.r[f]) > Math.max(.004, Math.abs(B.r[f]) * .004)).map(f => `${f} ${B.r[f].toFixed(2)}>${r[f].toFixed(2)}`).join('  ')}`);
}
