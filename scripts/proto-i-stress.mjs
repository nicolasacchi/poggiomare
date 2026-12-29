// THROWAWAY. Two things the long games never showed: a drought with the curve of system F (F-tempi.md, 5.2), and the crowd of a great event on the streets. node scripts/proto-i-stress.mjs town.json
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { Life } from './proto-i-model.mjs';
const text = readFileSync(process.argv[2], 'utf8'), open = (who) => { const g = Game.load(JSON.parse(text)); g.state.settings.disasters = false; return [g, g.state, new Life(g, who)]; };
for (const [name, who, water] of [['senza siccita', 'ignore', 1], ['siccita, niente acqua', 'ignore', 0], ['siccita, normale', 'ignore', 1], ['siccita, tutta', 'ignore', 2], ['siccita, risponde (medio)', 'average', 1], ['siccita, risponde (attento)', 'careful', 1]]) {
  const [g, s, L] = open(who); L.c.water = water; let k = -1, worstW = 1, short = 0, fx = 0, dry = 0; const y0 = s.year + 1, yields = {}; let ap = 0, n = 0;
  for (let d = 0; d < 30 * 36; d++) { if (s.year === y0 && s.month >= 3 && s.month < 11 && name !== 'senza siccita') { k = (s.month - 3 + s.day / 30) / 8; s.weather.wetness = Math.min(s.weather.wetness, .48 - .34 * Math.sin(Math.PI * k)); } g.runDays(1); if (d % 30 === 29) { if (s.year === y0) { worstW = Math.min(worstW, s.weather.wetness); short = Math.max(short, s.water.shortage || 0); fx = Math.max(fx, L.fx?.water || 0); dry = Math.max(dry, L.f.dry); ap += s.approval; n++; if (s.month === 11 || s.month === 0) Object.assign(yields, L.c.yield); } } }
  console.log(name.padEnd(28), 'umido min', worstW.toFixed(2), 'campi a secco', dry.toFixed(2), 'acqua campi/citta', fx.toFixed(3), 'manca', short.toFixed(2), 'rese', Object.entries(yields).map(([a, b]) => a + ':' + b.toFixed(2)).join(' '), 'tavola', L.f.table.toFixed(3), 'prodotto', Math.round(L.f.product), 'consenso', (ap / n).toFixed(1), 'chiesto', JSON.stringify(L.asked.filter(q => q[2] === 'siccita')));
}
for (const big of [null, false, true]) {
  const [g, s, L] = open('ignore'); L.lastAsk = 1e9; g.runDays(180); const row = []; for (let m = 0; m < 6; m++) { if (big !== null && m === 2) { const vis = (700 + 3.2 * s.population ** .82) * 1.5 * (big ? 1.5 : 1); L.v.event = { kind: 'giochi', big, phase: 'prep', start: s.totalDays, done: 1, ready: .8, visitors: vis, cost: vis * .3 }; } g.runDays(30); row.push([s.transport.congestion.toFixed(3), s.transport.avgCommute?.toFixed(1), Math.round(L.v.crowd), Math.round(s.tourism), s.approval.toFixed(0)].join('/')); }
  console.log('evento', big === null ? 'nessuno' : big ? 'grande' : 'sobrio', 'ingorgo/tragitto/folla/turismo/consenso per mese:', row.join('  '));
}
