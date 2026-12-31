// E - La città che si consuma: every constant and every formula that needs only the slot (docs/vita/E-usura.md). Pure, so that the simulation, the commands and the page say the same figures.
import { curve, clamp01 } from '../sim/util.js';

/** A square of the town, its bound, and what a square is worth when it is new. */
export const GRAIN = 16, MOST = 2048, FRESH = 95;
/** The five kinds of a square, in the order of `cells`; the group of the settings each belongs to; the groups. */
export const KINDS = ['strade', 'tubi', 'fogne', 'binari', 'edifici'], GROUPS = ['strade', 'binari', 'acqua', 'edifici', 'ponti'], GROUP_OF = [0, 2, 2, 1, 3], BRIDGES = 4;
export const KIND_WORD = { strade: 'Strade', tubi: 'Tubi', fogne: 'Fogne', binari: 'Binari', edifici: 'Edifici pubblici', acqua: 'Acqua e fogne', ponti: 'Ponti e gallerie' };
/** Years from new to nothing, at ordinary care and load. Bridges and tunnels: 68. */
export const LIFE = [24, 62, 72, 32, 46], SPAN_LIFE = 68;
/** Months of a work of each kind. */
export const MONTHS = [2, 3, 4, 2, 3], SPAN_MONTHS = 3;
/** pay: part of the ordinary wear that is set aside; floor: condition at which a square is done again; rush: how fast it wears; care: more or less than the care of every day. */
export const POLICY = Object.freeze({
  rimanda: { pay: 0, floor: 25, rush: 1.22, care: -.45, name: 'Rimanda' }, normale: { pay: 1, floor: 52, rush: 1, care: 0, name: 'Normale' }, previeni: { pay: 1.12, floor: 72, rush: .86, care: .6, name: 'Previeni' },
});
export const W = Object.freeze({
  drain: 4, building: .012, urgent: 25,                                  // florins of drain for a tile of pipe; care of a public building in a year; under this it is done whatever the policy
  limit: 45, shut: 25, fall: 14, risk: 360, chance: 1 / 60, tired: 52, early: 65, span: 1.2, // bridges: limited, closed, may fall; days and chance a month of the one kept open; mended by the fund under these
  busy: 235, night: 130, nightPrice: 1.2, oneWay: 200,                   // what a driver expects beside a work, by day and by night, and on a bridge where one passes at a time
  slow: .45, eff: .3, transit: .25, tight: .10, health: .02, sea: .06,   // what bad streets, buildings, rails, kerbs, accidents and drains do to the rest
  calm: 60, calmHurt: .6, flowHurt: 1.15, flow: .88, calmCross: .35, calmTile: .04, stall: .1, silo: 400,
  again: 90, lowland: .35, floodValue: 3, goodValue: 5, badValue: 7, noise: 2, good: .3, // days between two floods; points of value; goodwill a month where streets are kept well
  separate: .7, convert: 5, clean: .1, basin: .3, room: 1.22,
});
/** Price of a point of condition, times value/100: a street left to itself costs twice as much to bring back. */
export const dear = c => .8 + 1.5 * ((100 - c) / 100) ** 2;
/** Florins to bring something of this value from c to as good as new. */
export const mending = (value, c) => value / 100 * Math.max(0, FRESH - c) * dear(c);
/** Of the yards there are, how many have work: one, and a second in a town of 25,000 people. */
export const yardsAt = (yards, people) => Math.min(2, yards, 1 + Math.floor(people / 25000));
/** Part of the pumped water that never arrives. */
export const leakOf = c => (c === null ? 0 : .04 + .34 * clamp01(1 - c / 100) ** 1.4);
export const ACCIDENTS = [[1900, .12], [1930, .4], [1960, .95], [1975, 1.15], [2000, .78], [2030, .4], [2060, .2], [2100, .08]], GARAGE = [[1950, .05], [1970, .2], [2000, .45], [2050, .6]], CLOUDBURST = [[1950, 1], [2000, 1.04], [2050, 1.12], [2100, 1.18]];
/** The setting of a group as it works now: in thrift everything is put off. */
export const policyOf = (slot, group, lean) => POLICY[lean ? 'rimanda' : slot.policy?.[GROUPS[group]] ?? 'normale'];
/** Mean condition 0..100 of a kind, null where the town has none. */
export const mean = (slot, kind) => { const v = slot.sum?.c?.[kind]; return v === undefined || v < 0 ? null : v / 10; };
/** What the settings cost in a year, florins: { fund, care, calm, park, total }. It reads the slot and nothing else: the row of the budget, the window and the commands ask here. */
export function bill(slot, lean, policy = slot.policy) {
  const s = slot.sum || {}, need = s.need || [], care = s.care || [], of = g => (lean ? POLICY.rimanda : POLICY[policy?.[GROUPS[g]] ?? 'normale']); let year = 0, more = 0, own = 0, all = 0;
  for (let g = 0; g < 5; g++) { year += (need[g] || 0) * of(g).pay; more += (care[g] || 0) * of(g).care; }
  for (let j = 0; j < 5; j++) { const c = mean(slot, j); if (c === null) continue; const v = worth(slot, j); own += c * v; all += v; }
  const young = all ? .35 + .65 * clamp01((98 - own / all) / 18) : .35; year *= young; const fund = year > 0 ? year * clamp01(3 - (slot.purse || 0) / year) : 0, calm = !lean && slot.streets === 'calma' ? s.calm || 0 : 0, park = slot.kerbs === 'pagamento' ? s.stalls || 0 : 0;
  return { fund, care: more, calm, park, total: fund + more + calm - park };
}
/** Florins the town has in a kind, as the last month found it. */
export function worth(slot, kind) { let v = 0; for (const k in slot.was || {}) v += slot.was[k][kind]; return v; }
/** The same squares under a policy, year after year: what is spent and how they are in the second half of those years, on average: a street just done again would tell a lie. The formulas of the month, without the weather: { cost: [florins], c: [five means] }. */
export function forecast(slot, policy, years = 25) {
  const P = GROUPS.map((g, k) => POLICY[typeof policy === 'string' ? policy : policy?.[g] ?? 'normale']), need = slot.sum?.need || [], care = slot.sum?.care || [], V = [0, 1, 2, 3, 4].map(j => worth(slot, j)), group = [0, 0, 0, 0]; for (let j = 0; j < 5; j++) group[GROUP_OF[j]] += V[j] / LIFE[j];
  const L = GROUP_OF.map((g, j) => (group[g] > 0 ? (need[g] || 0) / (group[g] * .8 * dear(52)) : 1)), cost = Array(years).fill(0), sum = [0, 0, 0, 0, 0], half = years >> 1; let steady = 0; for (let g = 0; g < 4; g++) steady += (care[g] || 0) * P[g].care;
  for (const k in slot.cells || {}) { const v = slot.was?.[k]; if (!v) continue; for (let j = 0; j < 5; j++) if (v[j] > 0) { const Q = P[GROUP_OF[j]], floor = Q.floor + spread(k, j); let c = slot.cells[k][j] / 10, late = 0; for (let y = 0; y < years; y++) { c = Math.max(0, c - 100 / LIFE[j] * L[j] * Q.rush * (.6 + .8 * (1 - c / 100))); if (c < floor) { cost[y] += mending(v[j], c); c = FRESH; } if (y >= half) late += c; } sum[j] += late / (years - half) * v[j]; } }
  return { cost: cost.map(v => v + steady), c: sum.map((v, j) => (V[j] ? v / V[j] : null)) };
}
/** Not every square falls due on the same day: each has its own threshold, up to nine points away. */
export const MOOD = 9;
export function spread(cell, kind) { let h = 2166136261; const s = cell + ':' + kind; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) % 19 - 9; }
/** The traffic a driver expects on a worn street, by step of wear (0 sound .. 31 nothing left) and by the traffic that is there. */
export const SLOWER = Array.from({ length: 32 }, (_, k) => Uint8Array.from({ length: 256 }, (_, t) => { const s = W.slow * k / 31, j = t / 255; return k ? Math.min(255, Math.round(255 * Math.sqrt(((1 + s) * (1 + 2.6 * j * j) - 1) / 2.6))) : t; }));
export const wornStep = c => Math.round(31 * clamp01((60 - c) / 60));
/** How a thing looks, for windows, maps and drawing: 0 as new .. 4 falling to pieces. */
export const stepOf = c => (c >= 80 ? 0 : c >= 62 ? 1 : c >= 45 ? 2 : c >= 25 ? 3 : 4), STEP_WORD = ['in ottimo stato', 'in buono stato', 'segni di usura', 'in cattivo stato', 'a pezzi']; // good for streets, pipes and bridges alike
export const eraOf = (table, year) => curve(table, year);
/** Name of a square on the map, by the names of tiles. */
export const cellAt = (x, y, grain = GRAIN) => `${Math.floor(x / grain)}_${Math.floor(y / grain)}`;
