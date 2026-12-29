// Throwaway: E and F on a real town that stands still, for a hundred years of weather. usage: node scripts/proto-ef-frozen.mjs <save.json> [--years 100] [--sys E|F|EF] [--seeds 5]
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { weatherDay } from '../src/core/sim/weather.js';
import { Wear } from './proto-wear.mjs';
import { Times } from './proto-times.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, years = +opt('years', 100), sys = opt('sys', 'EF'), seeds = +opt('seeds', 1), text = readFileSync(A[0], 'utf8'), f = Math.round, quiet = A.includes('--quiet');
const ages = d => { let m = 0; return m; };
for (const who of ['care', 'default', 'ignore']) for (let q = 1; q <= seeds; q++) {
  const g = Game.load(JSON.parse(text)), s = g.state, sim = g.sim, inc = sim.lastIncome, people = s.population; s.seed = 'gelo' + q; s.difficulty = opt('hard', s.difficulty); sim.rng.s = q * 977; s.disasters = []; s.funds = 1e7; g.news = () => {}; sim.report = () => {};
  const W = sys.includes('E') ? new Wear(g, { care: 'prevenire', default: 'normale', ignore: 'rimanda' }[who], { answer: who, frozen: true }) : null, F = sys.includes('F') ? new Times(g, who, W) : null; let p0 = 0, fl0 = 0, ms = 0; const T = { cost: 0 }, table = [];
  for (let y = 0; y < years; y++) { for (let m = 0; m < 12; m++) { const a = performance.now(); if (W) W.month(); if (F) { T.cost += F.month().cost; s.population = people; } ms += performance.now() - a; for (let d = 1; d <= 30; d++) { s.day = d; weatherDay(sim); W?.day(); s.totalDays++; } s.month = (s.month + 1) % 12; if (!s.month) s.year++; }
    if (y % 10 === 9 && !quiet && W) { table.push(`${s.year}: ${W.avg.map(v => v === null ? '--' : f(v)).join('/')} spesa ${((W.paid - p0) / inc * 10).toFixed(1)}% arr ${f(W.backlog / inc * 100)}% all ${W.floods - fl0}`); p0 = W.paid; fl0 = W.floods; } }
  console.log(`-- ${who} #${q} pop ${people} ${W ? `spesa media ${(W.paid / inc / years * 100).toFixed(1)}% allag ${W.floods} (${W.flooded} celle) perde ${f(W.leak * 100)}% feriti/1000 ${(W.hurt / people * 1000).toFixed(1)} sosta ${W.tight.toFixed(2)} domande ${JSON.stringify(Object.fromEntries(Object.entries(W.asked).map(([k, v]) => [k, v.length])))} crolli ${W.lost}` : ''} ${(ms / years / 12).toFixed(2)} ms/mese`); for (const t of table) console.log('   ' + t);
  if (F) { const n = {}; for (const [, k] of F.asks) n[k] = (n[k] || 0) + 1; console.log(`   F costo ${(T.cost / inc / years * 100).toFixed(2)}% entrate, domande ${F.asks.length} ${JSON.stringify(n)}, morti ${f(F.dead)} (${(F.dead / people * 1000).toFixed(1)} per mille), mesi ${JSON.stringify(F.months)}`); if (!quiet) console.log(F.log.map(l => '      ' + l).join('\n')); }
}
