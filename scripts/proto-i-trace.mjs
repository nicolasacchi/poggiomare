// THROWAWAY. What a run of proto-i-pair went through, year by year, one setting of the careful hand at a time. node scripts/proto-i-trace.mjs town.json years case...
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { Life } from './proto-i-model.mjs';
const [file, years, ...cases] = process.argv.slice(2), text = readFileSync(file, 'utf8');
for (const c of cases) {
  const g = Game.load(JSON.parse(text)), s = g.state, L = new Life(g, c === 'off' ? 'ignore' : c.startsWith('hand') ? 'careful' : 'ignore', { on: c !== 'off' }), ev = [];
  const all = c === 'handall'; if (all || c.includes('fund')) { L.v.feasts = 120; L.v.team = 100; } if (all || c.includes('hose')) L.c.water = 2; if (all || c.includes('keep')) L.c.land = 'keep'; if (all || c.includes('build')) L.own = { fair: 1, press: 1, basin: 2, landing: 1, field: 1 };
  const emit = g.emit.bind(g); g.emit = (t, d) => { if (t === 'toast' && /bad|alarm|error/.test(d?.kind + ' ' + d?.alarm) || t === 'disaster') ev.push(`${s.year}.${s.month + 1} ${JSON.stringify(d).slice(0, 90)}`); return emit(t, d); };
  console.log('##', c); for (let m = 0; m < years * 12; m++) { g.runDays(30); if (m % 6 === 5) console.log(s.year, s.month + 1, 'pop', s.population, 'appr', Math.round(s.approval), 'cassa', Math.round(s.funds), 'acqua', s.water.demand?.toFixed(0), '/', s.water.supply?.toFixed(0), 'manca', (s.water.shortage || 0).toFixed(2), 'fx', JSON.stringify(Object.fromEntries(Object.entries(L.fx || {}).map(([k, v]) => [k, +v.toFixed(3)]))), 'calamita', s.disasters.length); }
  console.log([...new Set(ev.map(q => q.replace(/"(x|y|id|day|i|w|h)":[\d.]+,?/g, '')))].slice(0, 14).join(' | '), '\nscelte', JSON.stringify(L.asked));
}
