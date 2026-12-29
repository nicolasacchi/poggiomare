// A - Centro storico (docs/VITA.md, 3). Each building carries its own `decay`, `guard` and `restored` (BUILDING_LIFE in shapes.js), the city the slot state.heritage.
import { byId } from './districts.js';

export const ready = false;
export const commands = {
  heritage: { dept: 'all' },
  protect_building: { dept: 'piano', tiles: (game, i) => footprint(game, i.building) }, restore_building: { dept: 'piano', tiles: (game, i) => footprint(game, i.building) }, set_heritage_fund: { dept: 'sindaco' },
};
/** The tiles of a building, or null when there is none. */
export function footprint(game, id) { const w = game.world, b = w.buildings.get(id); if (!b) return null; const l = []; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) l.push(y * w.size + x); return l; }
/** Calendar year in which a building was put up: the day is in every save since the first one. */
export const yearOf = (state, b) => state.startYear + Math.floor((b.builtDay ?? 0) / 360);
/** Is it protected, by itself or because its district is an old town? */
export const guarded = (game, b) => !!b.guard || !!(game.world.district && byId(game.state, game.world.district[b.y * game.world.size + b.x])?.rules?.historic);

// ---- hooks (1.7)
export function check(slot, { world, state }) { return slot; }
export function* month(sim, { newYear }) {}
export function maxLevel(game, b, i) { return 5; }
export function visitors(sim, v) { return v; }
export function field(sim, name) {}
export function book(sim, income, expense) {}
/** Reasons people give at the poll of the month: w[reason] += weight, reasons of LIFE_ISSUES. */
export function worries(sim, w) {}
