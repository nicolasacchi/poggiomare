// A competent mayor on an empty map. usage: node scripts/sim_city.mjs [years=30] [year=1950] [difficulty=normal] [size=large] [seed=11] [disasters=0]
import { Game } from '../src/core/game.js';
import { Mayor, line } from './mayor.mjs';
const [, , years = 30, year = 1950, difficulty = 'normal', size = 'large', seed = 11, dis = 0] = process.argv;
const g = Game.create({ seed: +seed || seed, size, year: +year, difficulty, terrain: { hills: 0.3, water: 0.3, trees: 0.4 } }); g.state.settings.disasters = !!+dis;
const m = new Mayor(g, { port: true }), t = Date.now(); console.log(`== ${year} ${difficulty} ${size} #${seed}`);
for (let k = 0; k < years * 12 && !g.state.over; k++) { g.runDays(30); m.month(); if (k % 12 === 11 && (k < 60 || k % 60 === 59)) console.log(line(g)); }
const by = {}; for (const c of m.town) by[c.kind + (c.high ? 'H' : '')] = (by[c.kind + (c.high ? 'H' : '')] || 0) + 1;
console.log(`${Date.now() - t} ms`, g.state.over ? 'FINITA' : 'ok', JSON.stringify(by), 'liberi', m.frontier().length, m.note.join('; '), 'opere', g.sim.works.list().map(q => q.id + q.done).join(' '), JSON.stringify(g.sim.blame), process.env.VERBOSE ? m.fail : '');
