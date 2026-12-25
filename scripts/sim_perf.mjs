// Slice timing on a full map and save/load determinism. usage: node scripts/sim_perf.mjs [years=16]
import { play } from './sim_balance.mjs';
import { Game } from '../src/core/game.js';
const { game } = play({ years: +(process.argv[2] || 16), year: 1990, difficulty: 'easy', log: false });
game.refreshUtilities();
const t = [], day = []; for (let d = 0; d < 360; d++) { let done = false, sum = 0; while (!done) { const a = performance.now(); done = game.sim.step(4); const e = performance.now() - a; t.push(e); sum += e; } day.push(sum); }
t.sort((a, b) => a - b); day.sort((a, b) => a - b); const q = (a, p) => a[Math.floor((a.length - 1) * p)].toFixed(2);
console.log(`abitanti ${game.state.population}, edifici ${game.world.buildings.size}; fetta (budget 4 ms): p50 ${q(t, .5)} p99 ${q(t, .99)} max ${q(t, 1)}; giorno: p50 ${q(day, .5)} p95 ${q(day, .95)} max ${q(day, 1)}`);
let u = 0; for (let k = 0; k < 20; k++) { const a = performance.now(); game.sim.recomputeUtilities(); u = Math.max(u, performance.now() - a); } console.log('recomputeUtilities max', u.toFixed(2));
const s = JSON.parse(JSON.stringify(game.save())), copy = Game.load(s); game.runDays(200); copy.runDays(200);
const f = g => [g.state.population, g.state.funds, g.state.approval, g.state.demand.R, g.world.buildings.size].join(); console.log('salvataggio', f(game) === f(copy) ? 'IDENTICO' : 'DIVERSO', f(game), '|', f(copy), 'KB', (JSON.stringify(s).length / 1024) | 0);
