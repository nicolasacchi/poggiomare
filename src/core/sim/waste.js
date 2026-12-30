// Rubbish: tonnes per month produced by lots, handled by recycling first, then incineration, then landfill.
import { defOf, occupancy } from './shared.js';
import { clamp01 } from './util.js';
import { BUILDINGS } from '../catalog.js';
const LANDFILL_MONTHS = 210; // 16 tiles x 1600 m² x 9 m of heap hold seventeen years of full intake

export const wasteOf = (sim, b, d) => d.g && !b.abandoned ? d.g.waste * d.w * d.h * 0.34 * (0.5 + 0.2 * (b.level || 1)) * occupancy(b, d) * sim.wasteEra * Math.max(0.2, 1 + sim.fx.waste) : (d.jobs ? d.jobs * 0.01 : 0);

/** Months before the landfills of the town are full at the pace of this month; null when nothing goes there. */
export const landfillMonths = W => (W.dumped > 0 && W.storage > 0 ? Math.max(0, W.storage - W.stored) / W.dumped : null);

/** Months before the rubbish finds no room: landfills do not fill together, and it is enough that one closes and the others cannot take what the town makes. Never more than landfillMonths. */
export function roomMonths(world, W) {
  const all = landfillMonths(W); if (all === null) return null; const open = []; for (const b of world.buildings.values()) if (b.type === 'g_landfill' && !b.abandoned && (b.fill || 0) < 1) open.push((1 - (b.fill || 0)) * BUILDINGS.g_landfill.waste * LANDFILL_MONTHS);
  let left = W.capacity; const share = W.dumped / open.length; for (const room of open.sort((a, b) => a - b)) if ((left -= BUILDINGS.g_landfill.waste) < W.produced) return Math.min(all, room / share); return all;
}

export function* wasteTask(sim) {
  const { world, state } = sim, W = state.waste;
  let produced = 0, recycle = 0, burn = 0, fillRate = 0, k = 0;
  for (const b of world.buildings.values()) { const d = defOf(b.type); if (d) produced += wasteOf(sim, b, d); if ((++k & 1023) === 0) yield; }
  const sites = [];
  for (const b of world.buildings.values()) {
    const d = defOf(b.type);
    if (!d || d.cat !== 'waste' || b.abandoned) continue;
    const reach = sim.hasRoad(b), works = reach && (d.power >= 0 || b.powered);
    const age = d.life && sim.ageYears(b) > d.life ? 0.5 : 1;
    const cap = works ? d.waste * age : 0;
    if (b.type === 'g_landfill') { const room = 1 - (b.fill || 0); const c = room > 0 ? Math.min(cap, room * d.waste * LANDFILL_MONTHS) : 0; fillRate += c; sites.push(b, c, 2); }
    else if (b.type === 'g_incin') { burn += cap; sites.push(b, cap, 1); }
    else { recycle += cap; sites.push(b, cap, 0); }
  }
  yield;
  const buy = sim.dealFlow('waste', 'buy').reduce((a, v) => a + v, 0);    // neighbours take our waste
  const sell = sim.dealFlow('waste', 'sell').reduce((a, v) => a + v, 0);  // we take theirs
  let left = produced + sell + W.uncollected * 0.5;
  const total = left;
  const byRecycle = Math.min(left, recycle); left -= byRecycle;
  const byDeal = Math.min(left, buy); left -= byDeal;
  const byBurn = Math.min(left, burn); left -= byBurn;
  const byFill = Math.min(left, fillRate); left -= byFill;
  let stored = 0, storage = 0;
  for (let i = 0; i < sites.length; i += 3) {
    const b = sites[i], c = sites[i + 1], kind = sites[i + 2];
    if (kind === 1) b.burn = burn > 0 ? byBurn / burn * (c > 0 ? 1 : 0) : 0;
    if (kind === 2) {
      const d = defOf(b.type), before = b.fill || 0;
      b.fill = clamp01(before * 0.9995 + (fillRate > 0 ? byFill * c / fillRate : 0) / (d.waste * LANDFILL_MONTHS));
      if (b.fill > 0.97 && before <= 0.97) sim.report('landfillFull', { x: b.x, y: b.y }, 'bad');
      else if (b.fill > 0.8 && before <= 0.8) sim.report('landfillSoon', { x: b.x, y: b.y }, 'bad');
      stored += b.fill * d.waste * LANDFILL_MONTHS; storage += d.waste * LANDFILL_MONTHS;
    }
  }
  // Tiny villages bury and compost what they make.
  const tolerated = 12;
  W.produced = produced; W.capacity = recycle + burn + fillRate + buy; W.stored = stored; W.storage = storage;
  W.uncollected = Math.max(0, left - tolerated); W.recycled = byRecycle; W.burned = byBurn; W.dumped = byFill;
  sim.dealFlow('waste', 'sell').forEach((v, s) => { if (v > 0) sim.dealStatus('waste', 'sell', s, W.uncollected < 1); });
  // a few heaps in a village annoy; mountains in a town drive people away
  sim.wasteRatio = total > 0 ? W.uncollected / total * clamp01((W.uncollected + 10) / 160) : 0;
}
