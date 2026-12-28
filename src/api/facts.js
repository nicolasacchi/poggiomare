// What a page asks about a place, a person or the whole town, gathered in one answer: the simulation is on the server and every question costs a trip. Coordinates here are places of
// the frame; the city turns them into names on the way out. Plain data only.
import { NET } from '../core/constants.js';
import { RIBBON } from '../ui/modern/words.js';

const STREET = NET.ROAD | NET.HIGHWAY | NET.RAMP | NET.TRAM | NET.BIKE, round = v => Math.round(v * 100) / 100;
/** The layers the page has only while their map is open. */
const LAYERS = ['value', 'crime', 'waste', 'education', 'health'];

/** One tile: the two descriptions of the core, who is inside or passes, and what «Perché non cresce?» needs to know. Null outside the land. */
export function placeFacts(g, x, y) {
  const q = g.query(x, y); if (!q) return null; const w = g.world, i = w.idx(x, y), b = w.buildingAt(x, y), m = g.sim.modern, why = { labour: g.sim.traffic.labour(i), localTrade: g.sim.localTrade || 0 };
  for (const k of LAYERS) why[k] = w[k][i]; if (b) for (const k of ['commute', 'freight']) if (b[k] !== undefined) why[k] = b[k];
  return { query: q, describe: g.sim.describe(x, y), who: b ? m.describe(b) : w.net[i] & STREET ? m.roadDetail(x, y) : null, why };
}
/** «Città di oggi»: the measures of the month, what they change, the worst day of the year and some residents. */
export function todayFacts(g) { const m = g.sim.modern; return { report: m.report(), effects: m.effects(), bad: m.day?.bad ?? null, sample: m.detail.sample(8) }; }
/** Every deal on the table with the neighbours: [{ side, kind, dir, ok, ... }]. */
export function quotesOf(g) {
  const out = []; g.state.neighbors.forEach((_, side) => { for (const kind of ['power', 'water', 'waste']) for (const dir of ['buy', 'sell']) { const q = g.sim.dealQuote(side, kind, dir); if (q?.ok) out.push({ side, kind, dir, ...q }); } }); return out;
}
/** A person with the whole day, one position each quarter of an hour, so that the page can follow them without asking again. */
export function personFacts(g, id) {
  const p = g.sim.modern.citizen(String(id)); if (!p || p.gone) return p || null; const D = g.sim.modern.detail;
  return { ...p, way: Array.from({ length: 96 }, (_, k) => { const { x, y, label, mode, towards, place, from, to } = D.where(p, k / 4); return { x: round(x), y: round(y), label, mode, towards, place, from, to }; }) };
}
/** The first building of each new kind is news. Returns the function that stops listening. */
export function ribbons(g) {
  return g.on('building', ({ op, b }) => { const q = op === 'add' && RIBBON[b?.type]; if (!q || g.state.editor) return; let n = 0; for (const o of g.world.buildings.values()) if (o.type === b.type && ++n > 1) return; g.sim.modern.once('primo_' + b.type, 'built', { title: q[0], text: q[1], tone: 'good', x: b.x, y: b.y }); });
}
