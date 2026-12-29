// J - Vocazioni (docs/vita/J-vocazioni.md). What the city becomes known for. State in state.vocation; `trade` on grown shops, offices and workshops.
// What every hook may do and when it is called: docs/VITA2.md, 3. What is here now changes nothing.
export const ready = false;
export const commands = {
  vocation: { dept: 'all' }, set_vocation: { dept: 'sindaco' },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game, { later = false } = {}) { return { effort: 2, train: 100, since: game.state.totalDays }; }
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) {}
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export const leaving = game => [];
/** The questions of this system, by kind (desk-kinds.js): { kind: { card(game, m), answer(sim, m, choice), valid?(sim, m) } }, see desk.js. */
export const kinds = {};
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export const summary = (game, since) => null;

// ---- what the others may ask, neutral without the slot
/** The vocation of a firm by its trade, or null. */
export const of = b => null;
/** Strength of a vocation, 0..1. */
export const strength = (sim, k) => 0;
/** The vocations of the city, the strongest first: [{ k, level, strength }]. */
export const rank = sim => [];
/** How much the city lives on one trade, 0..1. */
export const dependence = sim => 0;

// ---- hooks (docs/VITA2.md, 3)
export function check(slot, { world, state }) { return slot; }
export function effects(sim, fx) {}
export function market(sim, sector, d) { return d; }
export function built(sim, b, how) {}
export function gone(game, b) {}
export function field(sim, name) {}
export function taxes(sim, t) {}
export function book(sim, income, expense) {}
export function* month(sim, { newYear }) {}
