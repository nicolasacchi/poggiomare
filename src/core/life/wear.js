// E - La città che si consuma (docs/vita/E-usura.md). Condition by square of streets, pipes, drains, rails and public buildings; bridges one by one. State in state.wear.
// What every hook may do and when it is called: docs/VITA2.md, 3. What is here now changes nothing.
export const ready = false;
export const commands = {
  upkeep: { dept: 'all' }, set_upkeep: { dept: (game, i) => upkeepDepts(i) }, set_streets: { dept: 'strade' },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game, { later = false } = {}) { return { policy: { strade: 'normale', binari: 'normale', acqua: 'normale', edifici: 'normale', ponti: 'normale' }, when: 'subito', streets: 'normale', kerbs: 'libera', since: game.state.totalDays }; }
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) {}
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export const leaving = game => [];
/** The questions of this system, by kind (desk-kinds.js): { kind: { card(game, m), answer(sim, m, choice), valid?(sim, m) } }, see desk.js. */
export const kinds = {};
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export const summary = (game, since) => null;

const KIND_DEPT = { strade: 'strade', binari: 'strade', ponti: 'strade', acqua: 'acqua', edifici: 'servizi' };
/** Every department a change of upkeep is about: that of its kind, or who keeps the accounts when it is about all of them. */
export function upkeepDepts(i) { const l = new Set(); if (i.policy !== undefined || i.when !== undefined) l.add(i.kind ? KIND_DEPT[i.kind] : 'sindaco'); if (i.drains !== undefined) l.add('acqua'); return [...l]; }

// ---- what the others may ask, neutral without the slot
/** Points of condition taken away from the squares of these tiles by work done badly (H). It writes only state.wear. */
export function shoddy(sim, tiles, points) {}

// ---- hooks (docs/VITA2.md, 3)
export function check(slot, { world, state }) { return slot; }
export function effects(sim, fx) {}
export function factors(sim) {}
/** After the weather of the day, and after F has had its say. true when something `effects` reads has changed. */
export function rain(sim) { return false; }
/** Reads the slot and constants only: never the traffic or the day of now, or a city opened again would find other streets. The same for ways. */
export function felt(sim) { return null; }
export function ways(T, sim) {}
export function gone(game, b) {}
export function field(sim, name) {}
export function book(sim, income, expense) {}
export function* month(sim, { newYear }) {}
export function worries(sim, w) {}
