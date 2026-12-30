// What the town hall has promised to who came with a petition: a building within so many tiles, or woods to keep. The game counts the days (src/core/sim/offers.js, offersMonth); here they are only told.
import { buildingDef } from '../core/catalog.js';

/** [{ kind, id, text, x, y, within, days_left }], the nearest term first. x and y: places. */
export function pledgesOf({ state: s }) {
  return (s.pledges || []).map(p => ({ days_left: Math.max(0, p.due - s.totalDays), ...(p.kind === 'build' ? { kind: 'build', id: p.type, text: buildingDef(p.type)?.name || p.type, x: p.x, y: p.y, within: p.r } : { kind: 'forest', text: 'Conservare i boschi: ne devono restare 95 alberi su 100 di allora' }) })).sort((a, b) => a.days_left - b.days_left);
}
