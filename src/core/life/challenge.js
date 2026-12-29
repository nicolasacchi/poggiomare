// B - Sfida del mese (docs/VITA.md, 6). What the month asks is worked out from the month alone; the city keeps it in state.challenge.
export const ready = false;
/** Goes up whenever the same month would give another map, goal or score: results of different versions are never compared. */
export const VERSION = 1;
export const commands = { challenge: { dept: 'all' } };
/** 'YYYY-MM' -> { month, version, options (of Game.create), problem, goal, term, title, text }, or null for a month that does not exist. The same on every machine. */
export function challengeOf(month) { return null; }
/** The slot of a new challenge city. */
export function begun(def, { late = false, attempt = 1 } = {}) { return undefined; }
/** The text to paste somewhere else, and back. */
export function codeOf(result) { return null; }
export function readCode(text) { return null; }
/** Has the clock of this challenge started? From then on no older version and no second try of the same city. */
export const running = state => !!state.challenge && state.totalDays > 0;

// ---- hooks (1.7)
export function check(slot, { world, state }) { return slot; }
export function barred(game, command, input) { return null; }
/** After the poll of the month: figures of the score, and the end. */
export function* verdict(sim, { newYear }) {}
