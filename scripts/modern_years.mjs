// Follows the contemporary city through the years on the demo town: adoption, a day of the grid, rents, carbon, books.
// usage: node scripts/modern_years.mjs [from=1949] [to=2100] [step=10] [size=small] [plan=none|good]     plan good: builds and decrees what the report suggests
import { registerModern, attach, isWired } from '../src/core/modern/attach.js';
import { Game } from '../src/core/game.js';
import { buildDemoCity, placeNear, wireTo } from '../src/core/scenarios.js';
import { BUILDINGS } from '../src/core/catalog.js';
registerModern();
/** A demo town set in a year, with what a careful council would have built by then. */
export function town(year, good, size = 'small', seed = 42) {
  const g = Game.create({ seed, size, year, terrain: {}, sandbox: true }); g.state.settings.disasters = false; buildDemoCity(g); const n = g.world.size, m = attach(g);
  if (good) {
    const many = size === 'small' ? 1 : 2, list = [['m_exchange', 5], ['m_mast', 8], ['m_charge', 3], ['m_locker', 5], ['m_mobility', 3], ['m_ebus', 2], ['m_battery', 2], ['m_heat', 2], ['m_datacenter', 1], ['m_control', 1], ['m_startup', 1], ['m_vertical', 1], ['m_logistics', 1], ['pp_offshore', 2], ['m_hydrogen', 1], ['m_capture', 1]];
    let k = 0; for (const [t, c] of list) if (BUILDINGS[t].year <= year) for (let q = 0; q < c * many; q++) { const a = k++ * 2.4, r = n * .06 + n * .22 * Math.sqrt((q + .5) / (c * many)), at = placeNear(g, t, Math.round(n / 2 + Math.cos(a) * r), Math.round(n / 2 + Math.sin(a) * r), n, { access: false }); if (at) wireTo(g, at, 40); }
    for (const o of ['ricarica_notte', 'tetti_lucenti', 'addio_caldaie', 'scudo_rete', 'viali_ombra', 'nonni_vicini']) g.setOrdinance(o, true); g.refreshUtilities();
  }
  m.settle(); return g;
}
if (process.argv[1]?.endsWith('modern_years.mjs')) {
  const [, , from = 1949, to = 2100, step = 10, size = 'small', plan = 'none'] = process.argv, p = v => String(Math.round(v * 100)).padStart(3);
  console.log('anno  resid | ev  bus aut car | sm tetti pompe | fibra mob rem | punta manca cattivo MWh sprec pulita | fumi | co2/ob | affitto peso brevi | dati MW | entr usc | gradim P domanda/capacita');
  for (let y = +from; y <= +to; y += +step) {
    const g = town(y, plan === 'good', size); g.runDays(60); const s = g.state, M = s.modern, G = M.grid, B = M.books, sum = a => Math.round(a.reduce((t, q) => t + q[0], 0));
    console.log(`${y} ${String(s.population).padStart(6)} |${p(M.evShare)} ${p(M.ebusShare)} ${p(M.autoShare)} ${String(M.cars.total).padStart(5)} |${p(M.smart)} ${p(M.roofSolar)} ${p(M.heatPumps)} |${p(M.fibreCover)} ${p(M.mobileCover)} ${p(M.remote)} | ${G.peakHour} ${G.short} ${G.badShort} ${G.stored}/${G.capacity} ${G.curtailed} ${G.clean} | ${M.fumes.toFixed(2)} | ${M.carbon.perHead}/${M.carbon.target} | ${M.housing.rent} ${p(M.housing.burden)} ${p(M.housing.shortLets)} | ${M.digital.load}/${M.digital.capacity} | ${sum(B.income)} ${sum(B.expense)} | ${s.approval} ${Math.round(s.power.demand)}/${Math.round(s.power.capacity)} fx ${JSON.stringify(M.fx)}`);
  }
}
