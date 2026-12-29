// I - Campagna e vita cittadina (docs/vita/I-campagna.md). Fields on real land (world.farm), boats, food for the table; feasts, the team, great events. State in state.country.
// What every hook may do and when it is called: docs/VITA2.md, 3. What is here now changes nothing.
export const ready = false;
export const commands = {
  country: { dept: 'all' }, set_country: { dept: (game, i) => Object.keys(FIELD_DEPT).filter(k => i[k] !== undefined).map(k => FIELD_DEPT[k]) },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game, { later = false } = {}) { return { land: 'aperta', water: 1, stays: true, feasts: 100, team: 60, since: game.state.totalDays }; }
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) {}
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export const leaving = game => [];
/** The questions of this system, by kind (desk-kinds.js): { kind: { card(game, m), answer(sim, m, choice), valid?(sim, m) } }, see desk.js. */
export const kinds = {};
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export const summary = (game, since) => null;

/** Who decides each field of set_country; a command that changes several needs all of them. */
export const FIELD_DEPT = { land: 'piano', water: 'acqua', stays: 'verde', feasts: 'verde', team: 'verde' };

// ---- what the others may ask, neutral without the slot
/** Part of the table that the country of the city fills, 0..1. */
export const table = sim => sim.state.country?.mean?.table ?? 0;
/** How ready the city is for a great event of this kind, 0..1. */
export const readiness = (sim, kind) => 0;

// ---- hooks (docs/VITA2.md, 3)
export function check(slot, { world, state }) { return slot; }
export function effects(sim, fx) {}
export function market(sim, sector, d) { return d; }
/** The last thing before the traffic of the month is written: people who come for an event. */
export function crowd(T, sim) {}
/** What it costs to take these tiles away from the fields: { cost, note } or null. tiles: numbers, only those that are taken now. */
export function takes(game, tiles) { return null; }
export function field(sim, name) {}
export function book(sim, income, expense) {}
export function* month(sim, { newYear }) {}
export function worries(sim, w) {}
