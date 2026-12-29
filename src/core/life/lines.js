// C - Linee (docs/VITA.md, 5). Lines drawn by the player, in state.lines. As long as a mode has no line it works as it always has.
export const ready = false;
export const commands = {
  lines: { dept: 'all' }, preview_line: { dept: 'all' },
  create_line: { dept: 'strade', tiles: ground }, edit_line: { dept: 'strade', tiles: ground }, delete_line: { dept: 'strade', tiles: ground }, suggest_lines: { dept: 'strade' },
};
/**
 * Every tile a command about a line touches: stops and route, the old ones and the new ones. null: it cannot be told, or it changes
 * the whole city (the first line of a mode takes it away from every other street, the last one gives it back): then a district is not enough. */
export function ground(game, input, find = routeOf) {
  const w = game.world, old = input.id === undefined ? null : game.state.lines?.list.find(l => l.id === input.id); if (input.id !== undefined && !old) return null;
  const mode = input.mode ?? old?.mode, others = game.state.lines?.list.some(l => l !== old && l.mode === mode); if (!others) return null;
  const stops = l => (l || []).map(q => (w.inb(q.x, q.y) ? q.y * w.size + q.x : -1)), moved = input.stops || input.loop !== undefined && !!input.loop !== !!old?.loop, way = moved ? find(game, mode, input.stops ?? old.stops, input.loop ?? old?.loop) : []; if (!way) return null;
  return [...stops(old?.stops), ...(old?.route || []), ...stops(input.stops), ...way];
}
/** The way through these stops on what is built, as tile numbers in order, or null. */
export function routeOf(game, mode, stops, loop) { return null; }
/** Has this mode at least one line? Then it serves only its lines. */
export const drawn = (state, mode) => !!state.lines?.list.some(l => l.mode === mode);

// ---- hooks (1.7)
export function check(slot, { world, state }) { return slot; }
/** Called by Traffic.graph() once ways (mask) and boarding places (board) are known, before the doors of the lots. T.mask and T.board carry one bit for each mode. */
export function ways(T, sim) {}
/** A worker has arrived: T.par leads back from `end` to the door of the house. people: how many this trip stands for. */
export function rode(T, sim, end, people) {}
export function book(sim, income, expense) {}
export function* month(sim, { newYear }) {}
export function worries(sim, w) {}
