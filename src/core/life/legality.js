// H - Legalità (docs/vita/H-legalita.md). Tenders, houses without a licence, shops under blackmail, trust. State in state.legality; `illegal`, `slope`, `shut` on the buildings.
// What every hook may do and when it is called: docs/VITA2.md, 3. What is here now changes nothing.
export const ready = false;
export const commands = {
  legality: { dept: 'all' }, set_legality: { dept: 'sindaco' },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game, { later = false } = {}) { return { controls: 'normali', tender: 'equa', safe: false, books: false }; }
/** What switching off leaves behind and has to be put right, before the slot goes. */
export function end(game) {}
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export const leaving = game => [];
/** The questions of this system, by kind (desk-kinds.js): { kind: { card(game, m), answer(sim, m, choice), valid?(sim, m) } }, see desk.js. */
export const kinds = {};
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export const summary = (game, since) => null;


// ---- hooks (docs/VITA2.md, 3)
export function check(slot, { world, state }) { return slot; }
export function effects(sim, fx) {}
/** Times the price of what a plan builds (the tender). input: the command as it came, with `tender` when somebody has chosen one. */
export function price(game, plan, input) { return 1; }
/** A building was placed by a command. how: { command } or { back: true }, when an undo has put it back. */
export function built(sim, b, how) {}
export function gone(game, b) {}
export function field(sim, name) {}
/** t.C *= ...: what the shops do not declare. */
export function taxes(sim, t) {}
export function book(sim, income, expense) {}
export function* month(sim, { newYear }) {}
export function worries(sim, w) {}
