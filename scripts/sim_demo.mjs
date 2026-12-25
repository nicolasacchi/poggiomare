// Follows the demo city month by month. usage: node scripts/sim_demo.mjs [months=24] [size=medium] [seed=42] [year=2000] [difficulty=normal]
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { defOf, capacityOf } from '../src/core/sim/shared.js';
const [, , months = 24, size = 'medium', seed = '42', year = 2000, difficulty = 'normal'] = process.argv, f = v => Math.round(v), p2 = v => v.toFixed(2);
const g = Game.create({ seed: +seed || seed, size, year: +year, difficulty, sandbox: true, terrain: {} }), r = buildDemoCity(g), s = g.state, sim = g.sim;
console.log(`== ${size} #${seed} ${year}: isolati ${r.blocks}, edifici ${r.buildings}, residenti ${s.population}`);
for (let m = 0; m <= +months; m++) {
  if (m) g.runDays(30);
  if (m > 6 && m % 6) continue;
  const T = s.transport, A = s.averages, cap = { R: 0, C: 0, I: 0 }, ab = { R: 0, C: 0, I: 0 }, why = {};
  for (const b of g.world.buildings.values()) { const d = defOf(b.type); if (d.g) { cap[d.sector] += capacityOf(b, d); if (b.abandoned) ab[d.sector]++; if (b.why) why[d.sector + ':' + b.why] = (why[d.sector + ':' + b.why] || 0) + 1; } }
  console.log(`${String(m).padStart(3)}m pop ${s.population} cap R${cap.R} C${cap.C} I${cap.I} S${s.jobs.S} work${f(s.population * sim.workShare)} dem ${p2(s.demand.R)}/${p2(s.demand.C)}/${p2(s.demand.I)} caps ${['R', 'C', 'I'].map(k => s.caps[k].used + '/' + s.caps[k].limit).join(' ')} u${f(s.unemployment)} app${f(s.approval)} +${f(sim.lastIncome)}-${f(sim.lastExpense)} P${f(s.power.demand)}/${f(s.power.capacity)}(${f(s.power.unserved)}) W${f(s.water.demand)}/${f(s.water.supply)}(${f(s.water.unserved)}) G${f(s.waste.produced)}/${f(s.waste.capacity)}(${f(s.waste.uncollected)}) fail${p2(T.failed)} jl${p2(T.jobless || 0)} com${f(T.avgCommute)} cong${p2(T.congestion)} pol${f(A.pollution)} val${f(A.value)} cri${f(A.crime)} hea${f(A.health)} edu${f(A.education)} eq${f(s.eq)} ab ${ab.R}/${ab.C}/${ab.I} ${JSON.stringify(why)}`);
}
console.log(s.poll.issues.map(i => i.id + i.share).join(' '), '| tasse', s.taxes.R, '| news', s.news.slice(-8).map(n => n.headline).join(' / '));
