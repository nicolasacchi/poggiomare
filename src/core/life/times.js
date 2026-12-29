// F - I tempi che cambiano (docs/vita/F-tempi.md). Seasons of the economy, dear years, great blows and how ready the city is for them. State in state.times.
// What every hook may do and when it is called: docs/VITA2.md, 3. What is here now changes nothing.
export const ready = false;
export const commands = {
  times: { dept: 'all' }, set_protection: { dept: 'servizi' },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game, { later = false } = {}) { return { ready: 40 }; }
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) {}
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export const leaving = game => [];
/** The questions of this system, by kind (desk-kinds.js): { kind: { card(game, m), answer(sim, m, choice), valid?(sim, m) } }, see desk.js. */
export const kinds = {};
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export const summary = (game, since) => null;

// ---- what the others may ask, neutral without the slot. They read slots and constants, nothing else
/** 'up' recovery, 'boom', 'slow' slowdown, 'down' recession. */
export const season = sim => sim.state.times?.phase ?? 'up';
/** 0 an ordinary year .. 1 the worst drought: wells, fields, woods. */
export const dryness = sim => 0;
/** The blow of now { kind, from, ... } or null. */
export const blow = sim => sim.state.times?.blow ?? null;
/** How hard the season is on a trade, 0..1: 'R' work in general, 'C' shops, or one of the industries. */
export const strain = (sim, trade) => 0;

// ---- hooks (docs/VITA2.md, 3)
export function check(slot, { world, state }) { return slot; }
export function effects(sim, fx) {}
export function factors(sim) {}
export function losses(sim) { return null; }
export function market(sim, sector, d) { return d; }
/** After the weather of the day. true when something `effects` reads has changed. */
export function rain(sim) { return false; }
export function quiet(sim) { return false; }
export function felt(sim) { return null; }
export function gone(game, b) {}
/** t.R *= ..., t.C *= ...: takings of homes and shops in a bad season. Reads the slot only: it also runs on a rehearsal of the accounts. */
export function taxes(sim, t) {}
export function book(sim, income, expense) {}
export function* month(sim, { newYear }) {}
export function worries(sim, w) {}
