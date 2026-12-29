// B - Elezioni (docs/VITA.md, 4). State in state.politics; who may give each command is said here and decided by the gate of the server.
export const ready = false;
/** office: whoever governs now (Council.mayor). owner: only the owner of the city. person: any member, and a program when state.politics.programs allows it. */
export const commands = {
  politics: { dept: 'all' },
  set_politics: { dept: 'owner' }, make_promise: { dept: 'office' }, drop_promise: { dept: 'office' }, answer_group: { dept: 'office' }, call_referendum: { dept: 'office' }, stand: { dept: 'person' }, stand_down: { dept: 'person' },
};
/** The slot of a new city whose founder has chosen political life, or undefined. Game.create asks only with { politics: true }: the page and the server say it for new normal cities, never for scenarios and free money. */
export function founded(game, options) { return undefined; }

/** Who governs now: { id?, name, rival? }, or null when it is the owner. A program governs only while the owner lets programs stand (ids of programs begin with k, those of people never do). */
export const officeOf = state => { const p = state.politics; return p?.on && p.office && p.office.until > state.totalDays && (p.programs || p.office.id?.[0] !== 'k') ? p.office : null; };

// ---- hooks (1.7)
export function check(slot, { world, state }) { return slot; }
/** Why this command cannot be given now, in Italian, or null. input: in places. Pure: the page asks the same to grey out a control. */
export function barred(game, command, input) { return null; }
export function worries(sim, w) {}
/** After the poll of the month: votes, promises, committees. */
export function* verdict(sim, { newYear }) {}
