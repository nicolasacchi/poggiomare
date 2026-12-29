// Nine trades of the gulf, each with its own world market by year, skills, dirt and local needs.
import { INDUSTRY_SECTORS } from '../constants.js';
import { clamp, curve } from './util.js';
import { market } from '../life/index.js';

// market: [year, multiplier] (1 = neutral). skill: eq the sector looks for. dirt: pollution multiplier. shock: how nervous its market is.
export const SECTOR_INFO = {
  conserve:  { market: [[1900, 1.25], [1955, 1.1], [1995, 0.75], [2050, 0.95], [2150, 1.05]], skill: 42, dirt: 0.65, shock: 0.5, needs: 'sea' },   // salted fish, tomatoes, lemons
  telai:     { market: [[1900, 1.3], [1935, 1.1], [1970, 0.85], [2005, 0.45], [2070, 0.6], [2150, 0.65]], skill: 44, dirt: 0.8, shock: 0.8 },     // sails, nets, cloth
  fornaci:   { market: [[1900, 1.1], [1930, 1], [1962, 1.4], [1990, 0.85], [2040, 0.8], [2150, 0.7]], skill: 48, dirt: 1.5, shock: 0.9 },          // bricks, tiles, glass
  fonderie:  { market: [[1900, 0.95], [1938, 1.3], [1968, 1.15], [1998, 0.55], [2060, 0.6], [2150, 0.45]], skill: 56, dirt: 1.8, shock: 0.9 },     // anchors, bells, pipes
  saponi:    { market: [[1900, 0.75], [1945, 1], [1975, 1.15], [2015, 0.95], [2080, 0.9], [2150, 0.8]], skill: 74, dirt: 1.4, shock: 0.7 },        // soap, dyes, medicines
  cantieri:  { market: [[1900, 1.15], [1945, 1.2], [1978, 0.95], [2008, 0.8], [2060, 1], [2150, 1.05]], skill: 60, dirt: 1.1, shock: 0.9, needs: 'port' },
  officine:  { market: [[1900, 0.75], [1928, 1.05], [1965, 1.35], [2002, 1.05], [2060, 1], [2150, 0.9]], skill: 64, dirt: 0.95, shock: 0.8 },      // engines and repairs
  strumenti: { market: [[1900, 0.1], [1938, 0.35], [1972, 0.85], [1996, 1.25], [2030, 1.4], [2090, 1.3], [2150, 1.2]], skill: 98, dirt: 0.35, shock: 1.1 }, // compasses, radios, probes
  alghe:     { market: [[1900, 0], [1965, 0.1], [2000, 0.5], [2035, 1.2], [2085, 1.55], [2150, 1.7]], skill: 114, dirt: 0.25, shock: 1, needs: 'sea' },
};

export function updateMarkets(sim) {
  const { state } = sim, cyc = sim.cycles;
  for (const s of INDUSTRY_SECTORS) {
    const info = SECTOR_INFO[s];
    cyc[s] = clamp((cyc[s] || 0) * 0.965 + (sim.rng.next() - 0.5) * 0.085 * info.shock, -0.35, 0.35);
    let boost = 0;
    for (const p of sim.boosts) if (p.sector === s && p.until > state.totalDays) boost += p.amount;
    const d = clamp(market(sim, s, curve(info.market, state.year + state.month / 12) * (1 + cyc[s]) + boost), 0, 2);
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
  k *= clamp(1.55 - (state.taxes.industries[s] ?? state.taxes.I) * 0.0525, 0.02, 1.6);
  k *= state.eq >= info.skill ? 1 : Math.max(0.12, 1 - (info.skill - state.eq) / 45);
  if (info.needs === 'port') k *= sim.portPower > 0 ? 1.4 : 0.15;
  if (info.needs === 'sea') k *= sim.coastShare > 0.02 ? 0.55 + 0.75 * (state.averages.sea || 0.5) : 0.3;
  k *= heavy ? (info.dirt > 0.8 ? 1.4 : 0.6) : (info.dirt > 1 ? 0.35 : 1.15);
  if (state.ordinances.camini && info.dirt > 1) k *= 0.75;
  return k;
}
export function pickSector(sim, heavy) {
  let sum = 0; const w = sim.appeal;
  for (let i = 0; i < INDUSTRY_SECTORS.length; i++) sum += w[i] = sectorAppeal(sim, INDUSTRY_SECTORS[i], heavy);
  let r = sim.rng.next() * sum;
  for (let i = 0; i < w.length; i++) if ((r -= w[i]) <= 0) return INDUSTRY_SECTORS[i];
  return 'conserve';
}
// Average pull of the outside market, weighted by appeal: feeds industrial demand.
export function industryClimate(sim) {
  let a = 0, b = 0;
  for (const s of INDUSTRY_SECTORS) { const d = sim.state.industries[s].demand, k = sectorAppeal(sim, s, false); a += k * d; b += k; }
  return b ? a / b : 0;
}
