// G - Le persone ai margini (docs/vita/G-margini.md). Homes, people without one, children and the old, burials, incomes by square. State in state.margins.
// What every hook may do and when it is called: docs/VITA2.md, 3. What is here now changes nothing.
export const ready = false;
export const commands = {
  margins: { dept: 'all' }, set_margins: { dept: 'servizi' },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game, { later = false } = {}) { return { aid: 'normale', turn: 30, winter: false }; }
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) {}
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export const leaving = game => [];
/** The questions of this system, by kind (desk-kinds.js): { kind: { card(game, m), answer(sim, m, choice), valid?(sim, m) } }, see desk.js. */
export const kinds = {};
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export const summary = (game, since) => null;

// ---- what the others may ask, neutral without the slot
/** Part of the people whose rent is too heavy for what they earn, 0..1. H builds without a licence with it; without G it counts .3 by itself. */
export const strain = sim => sim.state.margins?.sum?.strain ?? 0;

// ---- hooks (docs/VITA2.md, 3)
export function check(slot, { world, state }) { return slot; }
export function effects(sim, fx) {}
/** sim.workShare *= ...: nurseries and homes for the old let people work. Called before the workforce is counted. */
export function people(sim) {}
/** 'education' is called before the coverage of the schools is written: it stands in sim.f4 and may be changed in place. */
export function field(sim, name) {}
export function book(sim, income, expense) {}
export function* month(sim, { newYear }) {}
export function worries(sim, w) {}
