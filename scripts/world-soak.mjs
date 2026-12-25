// Soak and timing check for world/commands: node scripts/world-soak.mjs [years]
import { Game } from '../src/core/game.js';
import { buildDemoCity, SCENARIOS } from '../src/core/scenarios.js';
import { inconsistency } from '../tests/world-fixtures.js';
const years = +process.argv[2] || 6, time = (n, f) => { let max = 0, t0 = performance.now(); for (let k = 0; k < n; k++) { const t = performance.now(); f(k); max = Math.max(max, performance.now() - t); } return `avg ${((performance.now() - t0) / n).toFixed(2)} ms, max ${max.toFixed(1)} ms`; };
const g = Game.create({ size: 'large', seed: 2, year: 2000 }); buildDemoCity(g);
console.log('preview zone 128x128:', time(20, () => g.preview({ tool: 'z_rl', x0: 0, y0: 0, x1: 127, y1: 127 })));
console.log('preview level 128x128:', time(5, () => g.preview({ tool: 'level', x0: 0, y0: 0, x1: 127, y1: 127 })));
console.log('preview road across:', time(50, k => g.preview({ tool: 'road', x0: 0, y0: k, x1: 127, y1: 127 - k })));
console.log('preview brush r8:', time(50, k => g.preview({ tool: 'raise', x0: 60 + k, y0: 60, radius: 8 })));
console.log('exec+undo police:', time(50, () => { if (g.exec({ tool: 'road', x0: 126, y0: 5, x1: 127, y1: 5 }).ok) g.undo(); }));
console.log('disasters.daily (idle):', time(200, () => g.disasters.daily()));
let json; console.log('save:', time(5, () => { json = JSON.stringify(g.save()); }), (json.length / 1024 | 0) + ' KB'); console.log('load:', time(3, () => Game.load(JSON.parse(json))));
g.setSpeed(3); let worst = 0, over = 0, frames = 0; const d0 = g.state.totalDays; while (g.state.totalDays < d0 + 360) { const t = performance.now(); g.update(16.7); const q = performance.now() - t; worst = Math.max(worst, q); if (q > 8) over++; frames++; }
console.log(`one year at top speed: ${frames} frames, worst ${worst.toFixed(1)} ms, over 8 ms: ${over}`);
for (const [name, q] of [['demo', g], ...SCENARIOS.map(s => [s.id, Game.create({ scenario: s.id })])]) {
  const seen = {}; q.on('disaster', e => { if (e.phase === 'start') seen[e.d.type] = (seen[e.d.type] || 0) + 1; }); const p0 = q.state.population, t = performance.now();
  for (let m = 0; m < years * 12; m++) { q.runDays(30); const bug = inconsistency(q.world); if (bug) { console.log('BUG', name, m, bug); break; } }
  console.log(name.padEnd(11), `pop ${p0} -> ${q.state.population}, funds ${q.state.funds | 0}, approval ${q.state.approval | 0}, ${q.state.scenario?.status ?? '-'}`, JSON.stringify(seen), `${(performance.now() - t | 0)} ms`, q.state.scenario ? q.state.scenario.goals.map(x => `${x.metric}=${x.current}/${x.value}`).join(' ') : '');
}
