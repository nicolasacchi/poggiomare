// THROWAWAY. The same saved town, the same days, nobody building: without system I and with it in its three hands. node scripts/proto-i-pair.mjs town.json [years] [calm]: calm = no disasters, so that a quake drawn in one run and not in the other does not pass for an effect
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { Life } from './proto-i-model.mjs';
const text = readFileSync(process.argv[2], 'utf8'), years = +(process.argv[3] || 6), out = {};
for (const who of ['off', 'ignore', 'average', 'careful', 'nothing']) {
  const g = Game.load(JSON.parse(text)), s = (process.argv[4] === 'calm' && (g.state.settings.disasters = false), g.state), L = new Life(g, who === 'careful' || who === 'average' ? who : 'ignore', { on: who !== 'off' }), A = { appr: 0, tour: 0, cong: 0, pop: 0, val: 0, net: 0, inc: 0 }; let n = 0, ms = 0;
  if (who === 'careful') { L.v.feasts = 120; L.v.team = 100; L.c.water = 2; L.c.land = 'keep'; L.own = { fair: 1, press: 1, basin: 2, landing: 1, field: 1 }; } if (who === 'nothing') { L.v.feasts = 0; L.v.team = 0; L.c.water = 0; L.c.stays = false; }
  for (let m = 0; m < years * 12; m++) { const t = performance.now(); g.runDays(30); ms += performance.now() - t; if (m >= 12) { n++; A.appr += s.approval; A.tour += s.tourism; A.cong += s.transport.congestion; A.pop += s.population; A.val += s.averages.value; A.inc += g.sim.lastIncome; A.net += g.sim.lastIncome - g.sim.lastExpense; } }
  for (const k in A) A[k] /= n; console.log(who.padEnd(8), Object.entries(A).map(([k, v]) => `${k} ${v.toFixed(k === 'cong' ? 3 : 1)}`).join(' '), who === 'off' ? '' : `| campi ${L.f.tiles} tavola ${L.f.table.toFixed(2)} rese ${Object.values(L.c.yield).map(v => v.toFixed(2)).join(' ')} acqua ${L.c.water} uscite ${Math.round(L.extra.exp)} entrate ${Math.round(L.extra.inc)} serie ${L.v.div}`, `| mese ${(ms / years / 12).toFixed(0)} ms, passo ${(L.ms / L.months).toFixed(2)} ms`);
}
