// Eleven sectors, each with its own world market by year, skills, dirt and local needs.
import { INDUSTRY_SECTORS } from '../constants.js';
import { clamp, curve } from './util.js';

// market: [year, multiplier] (1 = neutral). skill: eq the sector looks for. dirt: pollution multiplier. shock: how nervous its market is.
export const SECTOR_INFO = {
  agroalimentare: { market: [[1900, 1.3], [1950, 1.05], [2000, 0.8], [2060, 0.9], [2150, 1]], skill: 45, dirt: 0.7, shock: 0.4 },
  tessile:        { market: [[1900, 1.3], [1930, 1.15], [1965, 0.95], [1995, 0.5], [2050, 0.45], [2150, 0.4]], skill: 45, dirt: 0.9, shock: 0.8 },
  siderurgia:     { market: [[1900, 1.15], [1940, 1.35], [1965, 1.2], [1990, 0.65], [2050, 0.5], [2150, 0.35]], skill: 55, dirt: 1.8, shock: 0.9 },
  chimica:        { market: [[1900, 0.5], [1940, 0.95], [1970, 1.2], [2010, 0.95], [2060, 0.8], [2150, 0.7]], skill: 80, dirt: 1.7, shock: 0.8 },
  meccanica:      { market: [[1900, 0.7], [1930, 1.05], [1960, 1.35], [2000, 1.05], [2050, 0.9], [2150, 0.75]], skill: 65, dirt: 1.1, shock: 0.8 },
  elettronica:    { market: [[1900, 0.02], [1935, 0.2], [1965, 0.7], [1990, 1.3], [2020, 1.4], [2070, 1.3], [2150, 1.15]], skill: 100, dirt: 0.45, shock: 1.1 },
  cantieristica:  { market: [[1900, 1.1], [1940, 1.25], [1970, 1], [2000, 0.75], [2060, 0.85], [2150, 0.9]], skill: 60, dirt: 1.2, shock: 0.9, needs: 'port' },
  media:          { market: [[1900, 0.35], [1950, 0.75], [1990, 1.1], [2020, 1.3], [2080, 1.2], [2150, 1.1]], skill: 105, dirt: 0.25, shock: 0.9 },
  biotecnologie:  { market: [[1900, 0], [1970, 0.08], [1995, 0.55], [2030, 1.3], [2080, 1.6], [2150, 1.7]], skill: 118, dirt: 0.35, shock: 1.1 },
  turismo:        { market: [[1900, 0.35], [1950, 0.7], [1985, 1.15], [2020, 1.3], [2090, 1.3], [2150, 1.4]], skill: 60, dirt: 0.2, shock: 1, needs: 'tourism' },
  logistica:      { market: [[1900, 0.5], [1950, 0.75], [1990, 1.05], [2025, 1.35], [2080, 1.2], [2150, 1.05]], skill: 55, dirt: 0.8, shock: 0.6, needs: 'freight' },
};

export function updateMarkets(sim) {
  const { state } = sim, cyc = sim.cycles;
  for (const s of INDUSTRY_SECTORS) {
    const info = SECTOR_INFO[s];
    cyc[s] = clamp((cyc[s] || 0) * 0.965 + (sim.rng.next() - 0.5) * 0.085 * info.shock, -0.35, 0.35);
    let boost = 0;
    for (const p of sim.boosts) if (p.sector === s && p.until > state.totalDays) boost += p.amount;
    const d = clamp(curve(info.market, state.year + state.month / 12) * (1 + cyc[s]) + boost, 0, 2);
    const row = state.industries[s];
    row.demand = d; row.tax = state.taxes.industries[s] ?? state.taxes.I;
    // tell the city when a market really turns, not at each wobble
    if (sim.marketRef[s] === undefined) sim.marketRef[s] = d;
    else if (Math.abs(d - sim.marketRef[s]) > 0.28 && row.size > 40) { sim.report(d > sim.marketRef[s] ? 'sectorUp' : 'sectorDown', { sector: s }, d > sim.marketRef[s] ? 'good' : 'bad'); sim.marketRef[s] = d; }
  }
  sim.boosts = sim.boosts.filter(p => p.until > state.totalDays);
}
// How much a sector wants to open here today.
export function sectorAppeal(sim, s, heavy) {
  const { state } = sim, info = SECTOR_INFO[s], row = state.industries[s];
  let k = row.demand * row.demand;
  k *= clamp(1.55 - (state.taxes.industries[s] ?? state.taxes.I) * 0.075, 0.02, 1.6);
  k *= state.eq >= info.skill ? 1 : Math.max(0.12, 1 - (info.skill - state.eq) / 45);
  if (info.needs === 'port') k *= sim.portPower > 0 ? 1.4 : 0.15;
  if (info.needs === 'tourism') k *= clamp(0.25 + state.tourism / 4000, 0.25, 1.6);
  if (info.needs === 'freight') k *= clamp(0.35 + 0.3 * sim.linkCount + (sim.portPower > 0 ? 0.4 : 0), 0.35, 1.6);
  k *= heavy ? (info.dirt > 0.8 ? 1.4 : 0.6) : (info.dirt > 1 ? 0.35 : 1.15);
  if (state.ordinances.clean_air && info.dirt > 1) k *= 0.75;
  return k;
}
export function pickSector(sim, heavy) {
  let sum = 0; const w = sim.appeal;
  for (let i = 0; i < INDUSTRY_SECTORS.length; i++) sum += w[i] = sectorAppeal(sim, INDUSTRY_SECTORS[i], heavy);
  let r = sim.rng.next() * sum;
  for (let i = 0; i < w.length; i++) if ((r -= w[i]) <= 0) return INDUSTRY_SECTORS[i];
  return 'agroalimentare';
}
// Average pull of the outside market, weighted by appeal: feeds industrial demand.
export function industryClimate(sim) {
  let a = 0, b = 0;
  for (const s of INDUSTRY_SECTORS) { const d = sim.state.industries[s].demand, k = sectorAppeal(sim, s, false); a += k * d; b += k; }
  return b ? a / b : 0;
}
