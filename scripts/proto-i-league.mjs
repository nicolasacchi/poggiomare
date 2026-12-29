// THROWAWAY. Two hundred seasons of the team by itself: how long it stays in each league, by fund and ground. node scripts/proto-i-league.mjs
import { Life } from './proto-i-model.mjs';
import { SimRng } from '../src/core/sim/util.js';
for (const pop of [2000, 30000, 100000]) for (const [name, team, arena, field] of [['niente', 0, 0, 0], ['partenza', 60, 0, 0], ['campo', 60, 0, 1], ['arena', 60, 1, 0], ['arena, fondo 100', 100, 1, 0], ['arena, fondo 150', 150, 1, 0]]) {
  const L = Object.assign(Object.create(Life.prototype), { s: { population: pop, approval: 60, year: 0 }, sim: { services: { schoolRatio: .8 }, goodwill: 0 }, rng: new SimRng(7), v: { team, div: 1, table: null, ups: 0, downs: 0, titles: 0 }, extra: { inc: 0, exp: 0 }, fx: { tourism: 0 } }), at = [0, 0, 0, 0]; let bad = 0;
  for (let y = 0; y < 200; y++) for (let k = 0; k < 12; k++) { const m = (k + 8) % 12; L.s.year = y; if (k === 0) at[L.v.div]++; L.league(m, arena, field); if (m === 4 && L.season?.length !== y + 1) bad++; }
  console.log(String(pop).padStart(6), name.padEnd(18), 'stagioni per serie', at.slice(1).join('/'), 'su', L.v.ups, 'giu', L.v.downs, 'titoli', L.v.titles, 'forza', L.v.strength.toFixed(0), 'stagioni non finite', bad);
}
