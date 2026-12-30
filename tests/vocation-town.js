// A town with trades for the tests of tests/vocation*.test.js: the demo town with the system on and two months lived, and a way to write in it what a test needs.
import { Game } from '../src/core/game.js';
import * as desk from '../src/core/life/desk.js';
import { TRADES_OF, VOC } from '../src/core/life/vocation-table.js';
import { month } from '../src/core/life/vocation.js';
import { finish } from '../src/core/planner.js';
import { defOf, capacityOf } from '../src/core/sim/shared.js';
import { town, plain } from './life-town.js';

let kept = null;
/** The save of the town, made once in a file of tests. */
export const base = () => kept ??= (() => { const g = town(); g.state.totalDays += 1000; desk.founded(g, ['vocation']); g.runDays(62); return plain(g.save()); })();
export const open = () => Game.load(structuredClone(base()));
/** The same town in a wider land, where the names of the tiles are not their places. */
export const grown = () => { const g = Game.open(open(), 256); g.horizon.grow(3); g.horizon.grow(0); return g; };
/** One month of the trades alone: the rest of the city stands still. */
export const step = (g, n = 1) => { for (let i = 0; i < n; i++) { g.state.totalDays += 30; finish(month(g.sim)); } return g.state.vocation; };
export const firms = (g, sector) => [...g.world.buildings.values()].filter(b => { const d = defOf(b.type); return d?.g && d.sector !== 'R' && (!sector || d.sector === sector); });
/** Gives a trade of this vocation to the first n shops, full of people, and the forces of a town where it is at home. */
export function known(g, k, n = 12, forces = {}) {
  const V = g.state.vocation, t = TRADES_OF[k].find(q => q.host === 'C'), list = firms(g, 'C').slice(0, n); for (const b of list) { b.trade = t.n; b.people = Math.max(b.people || 0, capacityOf(b, defOf(b.type)) || 40); }
  Object.assign(V.v[k], { craft: .8, fame: .7, power: .75, share: .3, near: .8, chain: .8, place: .8, seed: .6, market: 1.2, level: 3, lived: .3, ...forces }); return list;
}
export { VOC };
