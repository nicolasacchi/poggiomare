// CPU time (not wall time, so a busy machine does not count) of each indivisible piece of the daily simulation takes on a full large city. usage: node scripts/sim_slices.mjs [days=360] [rows=16]
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';
const days = +process.argv[2] || 360, rows = +process.argv[3] || 16, g = Game.create({ size: 'large', seed: 2, year: 2010 }), sim = g.sim; buildDemoCity(g, { level: 4 }); g.runDays(30);
const seen = new Map(), all = [], cpu = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; }, note = (k, ms) => { all.push(ms); (seen.get(k) || seen.set(k, []).get(k)).push(ms); };
const timed = (k, f) => { const t = cpu(), r = f(); note(k, cpu() - t); return r; };
for (let d = 0; d < days; d++) {
  g.refreshUtilities(); timed('beginDay', () => sim.beginDay());
  for (let t; (t = sim.tasks.shift());) { const name = t.toString().replace(/^\(\) => /, '').slice(0, 70); let p = 0; const it = timed(name + ' #0', t); if (it && typeof it.next === 'function') while (!timed(`${name} #${++p}`, () => it.next()).done); }
  sim.inDay = false;
}
const q = (a, p) => a[Math.floor((a.length - 1) * p)]; all.sort((a, b) => a - b); for (const v of seen.values()) v.sort((a, b) => a - b);
console.log(`abitanti ${g.state.population}, edifici ${g.world.buildings.size}, pezzi ${all.length}: p50 ${q(all, .5).toFixed(2)} p99 ${q(all, .99).toFixed(2)} p99,9 ${q(all, .999).toFixed(2)} max ${q(all, 1).toFixed(2)} ms; oltre 2 ms ${all.filter(v => v > 2).length}, oltre 4 ms ${all.filter(v => v > 4).length}`);
for (const [k, v] of [...seen].sort((a, b) => q(b[1], .5) - q(a[1], .5)).slice(0, rows)) console.log(`${q(v, .5).toFixed(2).padStart(6)} mediana ${q(v, .95).toFixed(2).padStart(6)} p95 ${q(v, 1).toFixed(2).padStart(6)} max ${String(v.length).padStart(5)}x ${k}`);
