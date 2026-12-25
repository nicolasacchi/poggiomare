// For tests, scripts and experiments: hangs the contemporary city on a game that has not been wired yet. In the finished game these calls find everything
// already in place and do nothing. Call registerModern() before Game.create, so that the new ordinances enter the state.
import { BUILDINGS, TOOLS, ORDINANCES, OVERLAYS } from '../catalog.js';
import { derive, INPUTS } from '../model.js';
import { MODERN_INPUTS, MODERN_ORDINANCES, MODERN_OVERLAYS, modernBuildings } from './definitions.js';
import { Modern } from './index.js';

export function registerModern() {
  const base = { w: 1, h: 1, cost: 0, upkeep: 0, power: 0, water: 0, pollution: 0, landValue: 0, year: 1900, jobs: 0, desc: '' };
  for (const id in MODERN_INPUTS) INPUTS[id] ??= MODERN_INPUTS[id];
  for (const [id, d] of modernBuildings((id, name, cat, extra = {}) => [id, { ...base, id, name, cat, ...derive(MODERN_INPUTS[id]), ...extra }])) if (!BUILDINGS[id]) { BUILDINGS[id] = d; TOOLS['b_' + id] ??= { id: 'b_' + id, name: d.name, group: d.cat, mode: 'place', cost: d.cost, building: id, year: d.year }; }
  for (const o of MODERN_ORDINANCES) if (!ORDINANCES.some(q => q.id === o.id)) ORDINANCES.push(o);
  for (const k in MODERN_OVERLAYS) OVERLAYS[k] ??= MODERN_OVERLAYS[k];
}
/** Returns the Modern of this game, hanging one on it when the simulation has none. */
export function attach(game) {
  if (game.sim.modern) return game.sim.modern;
  const m = game.sim.modern = new Modern(game); game.on('day', () => m.daily()); game.on('month', () => m.drain(m.month())); m.restore(); return m;
}
export const isWired = game => /modern/.test(game.sim.planMonth.toString());
