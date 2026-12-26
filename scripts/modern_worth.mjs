// Is every contemporary building worth having? The demo city of a year, whole and then without one kind of building: what gets worse, what gets better, what a florin buys.
// usage: node scripts/modern_worth.mjs [year=2040] [months=24, 0 = the same instant with and without] [size=medium] [filter]
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { MODERN_IDS, MODERN_ORDINANCES } from '../src/core/modern/definitions.js';

const sum = o => Object.values(o || {}).reduce((a, v) => a + v, 0);
const read = g => { const s = g.state, M = s.modern, A = s.averages, T = s.transport, D = g.sim.pull || s.demand; return { netto: g.sim.lastIncome - g.sim.lastExpense, abitanti: s.population, consenso: s.approval, vita: s.lifeExpectancy, vR: D.R * 100, vC: D.C * 100, vI: D.I * 100, code: T.congestion * 100, mezzi: (T.shares.bus + T.shares.tram + T.shares.rail + T.shares.metro + T.shares.ferry) * 100, fumo: A.pollution, valore: A.value, turisti: s.tourism, carbonio: M.carbon.perHead, manca: M.grid.short, cattivo: M.grid.badShort, sprecati: M.grid.curtailed, corrente: s.power.capacity - s.power.demand, blackout: s.power.shortage * 100, ev: M.evShare * 100, remoto: M.remote * 100, caldo: M.heatMean * 100 || 0, affitto: M.housing.burden * 100, furgoni: M.parcels.vans, dati: M.digital.used }; };
const trial = (save, months, act) => { const g = Game.load(JSON.parse(save)); act?.(g); const out = {}; let k = 0; for (let m = 0; m < months; m++) { g.runDays(30); if (m >= months / 2) { k++; const r = read(g); for (const f in r) out[f] = (out[f] || 0) + r[f]; } } for (const f in out) out[f] /= k; return out; };
/** The same city at the same instant: only what the building does, without the swings of two different years. Shares are at their final value, demand figures are read by demand.js straight away. */
export function still(save, id, law) {
  const g = Game.load(JSON.parse(save)), sim = g.sim, M = sim.modern; if (id) for (const b of [...g.world.buildings.values()]) if (b.type === id) g.removeBuilding(b.id);
  if (law) g.setOrdinance(law, true); M.mem.ease = 1; sim.recomputeUtilities(); sim.drain(M.month(true)); sim.drain(M.month(true)); sim.recomputeUtilities(); sim.policyChanged(); const s = g.state, q = s.modern, B = q.books, t = a => a.reduce((n, r) => n + r[0], 0);
  const out = { saldo: sim.lastIncome - sim.lastExpense, voci: t(B.income) - t(B.expense), carbonio: q.carbon.perHead, manca: q.grid.short, cattivo: q.grid.badShort, sprecati: q.grid.curtailed, margine: s.power.capacity - s.power.demand, spento: s.power.shortage * 100, fibra: q.fibreCover * 100, rete: q.mobileCover * 100, prese: q.chargeCover * 100, evObiettivo: q.evShare * 100, remoto: q.remote * 100, furgoni: q.parcels.vans, tubi: q.warmed * 100, affitto: q.housing.burden * 100, fumi: q.fumes * 100, caldo: q.heatMean * 100 || 0, tetti: q.roofSolar * 100, spreco: q.grid.curtailed, intrusioni: q.digital.attackRisk * 1200 };
  for (const k in q.fx) out['fx ' + k] = q.fx[k] * 100; return out;
}
/** [id, how many stood, figures with them, figures without]. */
export function* worth({ year = 2040, months = 24, size = 'medium', only = '', seed = 11 } = {}) {
  const g = Game.create({ size, seed, year, sandbox: true }); g.state.settings.disasters = false; buildDemoCity(g); g.state.sandbox = false; g.state.funds = 1e6; g.runDays(120); const save = JSON.stringify(g.save()), whole = trial(save, months);
  for (const id of MODERN_IDS) { const n = [...g.world.buildings.values()].filter(b => b.type === id).length; if (!n || !new RegExp(only).test(id)) continue; yield [id, n, whole, trial(save, months, q => { for (const b of [...q.world.buildings.values()]) if (b.type === id) q.removeBuilding(b.id); q.refreshUtilities(); })]; }
}
if (process.argv[1]?.endsWith('modern_worth.mjs')) {
  const [, , year = 2040, months = 24, size = 'medium', only = ''] = process.argv;
  if (+months === 0) { // months = 0: the still picture
    const g = Game.create({ size, seed: 11, year: +year, sandbox: true }); g.state.settings.disasters = false; buildDemoCity(g); g.state.sandbox = false; g.state.funds = 1e6; g.runDays(120); const save = JSON.stringify(g.save()), a = still(save); console.log(g.state.population, 'abitanti', JSON.stringify(a, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
    for (const id of MODERN_IDS) { const n = [...g.world.buildings.values()].filter(b => b.type === id).length; if (!n || !new RegExp(only).test(id)) continue; const b = still(save, id), d = BUILDINGS[id]; console.log(`${id.padEnd(13)} x${n} costo ${d.cost * n}, gestione ${d.upkeep * n} | ${Object.keys(a).filter(f => Math.abs(a[f] - b[f]) > .015).map(f => `${f} ${(a[f] - b[f] > 0 ? '+' : '')}${(a[f] - b[f]).toFixed(2)}`).join('  ')}`); }
    for (const o of MODERN_ORDINANCES) if (new RegExp(only).test(o.id)) { const b = still(save, null, o.id); console.log(`${o.id.padEnd(17)} | ${Object.keys(a).filter(f => Math.abs(a[f] - b[f]) > .015).map(f => `${f} ${(b[f] - a[f] > 0 ? '+' : '')}${(b[f] - a[f]).toFixed(2)}`).join('  ')}`); }
  } else for (const [id, n, a, b] of worth({ year: +year, months: +months, size, only })) { const d = BUILDINGS[id]; console.log(`${id.padEnd(13)} x${n} costo ${d.cost * n}, gestione ${d.upkeep * n} | averli vale: ${Object.keys(a).filter(f => Math.abs(a[f] - b[f]) > Math.max(.02, Math.abs(b[f]) * .006)).map(f => `${f} ${(a[f] - b[f] > 0 ? '+' : '')}${(a[f] - b[f]).toFixed(2)}`).join('  ')}`); }
}
