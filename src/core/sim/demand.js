// What the region wants from this city, and what the city wants from itself.
import { INDUSTRY_SECTORS, DIFFICULTY, NEUTRAL_TAX } from '../constants.js';
import { defOf, capacityOf } from './shared.js';
import { industryClimate } from './industry.js';
import { outletOf, handsAcross } from '../region.js';
import { clamp, clamp01, lerp, curve } from './util.js';
import { pull as pulled, visitors as guests } from '../life/index.js';

export function* demandTask(sim) {
  const { state, world } = sim, fx = sim.fx, year = state.year;
  let capR = 0, capC = 0, capI = 0, S = 0, filledC = 0, filledI = 0, homes = 0, leisure = 0, tourism = 0, vacC = 0, vacI = 0, shutC = 0, shutI = 0, culture = 0, k = 0, abandoned = 0, grown = 0, docks = 0;
  const size = sim.sectorSize; for (const s of INDUSTRY_SECTORS) size[s] = 0;
  sim.airPower = 0; sim.portPower = 0;
  for (const b of world.buildings.values()) { if (b.shut) continue; // vita G+H: not open yet
    const d = defOf(b.type); if (!d) continue;
    if (d.g) {
      grown++; if (b.abandoned) { abandoned++; if (d.sector !== 'R') { const c = capacityOf({ type: b.type, level: b.level, w: b.w, h: b.h }, d); if (d.sector === 'C') shutC += c; else shutI += c * sim.automation; } continue; }
      const c = capacityOf(b, d);
      if (d.sector === 'R') { capR += c; homes += b.people || 0; } else if (d.sector === 'C') { capC += c; filledC += b.people || 0; vacC += c * (1 - (b.fill ?? 0.7)); } else { capI += c * sim.automation; vacI += c * sim.automation * (1 - (b.fill ?? 0.7)); filledI += b.people || 0; if (size[b.sector] !== undefined) size[b.sector] += b.people || 0; }
    } else {
      if (d.housing) homes += b.people || 0;
      S += d.jobs || 0;
      const on = d.power >= 0 || b.powered ? 1 : 0.3;
      if (d.leisure) leisure += d.leisure * on; if (d.docks) docks += d.docks * on;
      if (d.tourism) tourism += d.tourism * on;
      if (d.service === 'culture') culture += on;
    }
    if ((++k & 127) === 0) yield;
  }
  yield; sim.special.power(sim); sim.portPower += docks; sim.leisure = leisure;
  const pop = homes, W = pop * sim.workShare, D = DIFFICULTY[state.difficulty].demand, links = sim.linkCount;
  sim.cultureReach = culture * 14000 / Math.max(5000, pop);
  sim.abandonRate = grown ? abandoned / grown : 0;
  const ext = state.neighbors.reduce((a, nb, s) => a + (nb.links.trade?.road || nb.links.trade?.rail ? outletOf(state, s, 2500) : 0), 0);
  // --- ceilings the player lifts with leisure, docks, runways and roads out of town
  leisure *= sim.eff.parks;
  const limitR = 9000 + leisure * 1.15, limitC = 3200 + links * 3500 + sim.airPower * 420 + leisure * 0.08, limitI = 4200 + links * 4200 + sim.portPower * 380;
  state.caps.R = { limit: Math.round(limitR), used: Math.round(pop) }; state.caps.C = { limit: Math.round(limitC), used: Math.round(capC) }; state.caps.I = { limit: Math.round(limitI), used: Math.round(capI) };
  const room = (used, lim) => clamp((lim - used) / (lim * 0.12), -0.6, 1);
  // --- the pull of the place
  const taxR = state.taxes.R, taxC = state.taxes.C, taxI = INDUSTRY_SECTORS.reduce((a, s) => a + (state.taxes.industries[s] ?? state.taxes.I), 0) / INDUSTRY_SECTORS.length;
  const tax = t => t <= NEUTRAL_TAX ? (NEUTRAL_TAX - t) * 0.0155 : -(t - NEUTRAL_TAX) * 0.034 - Math.max(0, t - 16) * 0.045;
  const mood = (state.approval - 50) / 100;
  // growth appetite: young towns are attractive, big cities must earn it
  const zest = lerp(0.4, 0.08, clamp01(Math.log10(Math.max(100, pop)) / 2.6 - 0.77));
  const jobs = capC + capI + S + ext;
  const need = share => share * (W + 60) * (1 + 0.5 * zest);
  const wantHomes = (jobs + 160) * (1 + zest);
  const cShare = curve([[0, 0.24], [2000, 0.3], [10000, 0.38], [40000, 0.46], [120000, 0.53], [400000, 0.58]], pop) + clamp((year - 1950) / 2000, -0.03, 0.06);
  const climate = industryClimate(sim), iShare = curve([[0, 0.7], [2000, 0.62], [10000, 0.52], [40000, 0.44], [120000, 0.37], [400000, 0.32]], pop) * lerp(0.75, 1.15, clamp01(climate / 1.3)) - clamp((year - 1960) / 1600, 0, 0.08);
  const svc = Math.max(0, S - W * 0.08) * 0.5;
  const wantC = need(cShare) - svc * 0.4 + state.tourism * 0.06, wantI = need(iShare) - svc * 0.6;
  const gap = (want, have, base) => clamp((want - have) / (base + 0.24 * Math.max(want, have)), -1, 1);
  // shut premises answer part of the demand for new ones, but they never push out the firms still open: a glut shrinks to what is needed, not to nothing
  const work = (want, open, shut, base) => { const all = gap(want, open + shut * 0.6, base); return all < 0 ? Math.max(all, Math.min(-0.1, gap(want, open, base))) : all; };
  let R = gap(wantHomes, W, 60) + tax(taxR) * 1.5 + mood * 0.35 + fx.demandR * 2;
  let C = work(wantC, capC, shutC, 40) + tax(taxC) * 1.5 + mood * 0.12 + fx.demandC * 2;
  let I = work(wantI, capI, shutI, 50) + tax(taxI) * 1.5 + fx.demandI * 2 + (climate - 0.9) * 0.2;
  // persistent failure to connect homes with work drives families away
  R -= clamp((state.transport.failed || 0) - 0.12, 0, 1) * 0.7; R -= clamp(state.unemployment - 9, 0, 30) * 0.035;
  R -= clamp01((state.averages.crime - 90) / 120) * 0.4 + clamp01((state.averages.pollution - 80) / 120) * 0.35;
  // nobody opens a workshop where the last ones cannot find hands: vacancies cool the demand for more jobs
  const vacant = (v, have) => clamp(((have > 0 ? v / have : 0) - 0.2) * 3, 0, 1.4) * clamp01(pop / 1500);
  const cool = (v, k) => v > -0.1 ? Math.max(-0.1, v - k) : v;                    // it stops newcomers, it does not close who is there
  // and when the whole city already has more open posts than people looking for one, a new firm would only steal hands from the others
  const lack = clamp01((vacC + vacI - W * (state.unemployment * 0.015 + 0.04) - handsAcross(state)) / (W * 0.06 + 100)) * clamp01(pop / 1500);
  C = cool(C, vacant(vacC + shutC, capC + shutC) + lack * 0.25); I = cool(I, vacant(vacI + shutI, capI + shutI) + lack * 0.5);
  const push = v => v > 0 ? v * D : v / D;
  sim.pull = { R, C, I }; pulled(sim, sim.pull); ({ R, C, I } = sim.pull);                                                        // before ceilings and rounding, for checks and explanations
  R = Math.min(push(R), room(pop, limitR)); C = Math.min(push(C), room(capC, limitC)); I = Math.min(push(I), room(capI, limitI));
  if (state.commissioner) { R -= 0.1; C -= 0.1; I -= 0.1; }
  const q = state.demand;
  q.R = clamp(q.R * 0.5 + R * 0.5, -1, 1); q.C = clamp(q.C * 0.5 + C * 0.5, -1, 1); q.I = clamp(q.I * 0.5 + I * 0.5, -1, 1);
  state.jobs.C = Math.round(capC); state.jobs.I = Math.round(capI); state.jobs.S = Math.round(S);
  state.jobsFilled.C = Math.round(filledC); state.jobsFilled.I = Math.round(filledI);
  for (const s of INDUSTRY_SECTORS) state.industries[s].size = Math.round(size[s]);
  const T = state.transport, reachable = 1 - (T.failed || 0);
  state.employed = Math.round(Math.min(W * reachable, jobs));
  const u = W > 5 ? 100 * (1 - state.employed / W) : 0;
  state.unemployment = clamp(state.unemployment * 0.6 + u * 0.4, 0, 100);
  // --- visitors
  const coast = sim.coastShare, wx = { summer: 1.35, spring: 1.05, autumn: 0.9, winter: 0.65 }[state.weather.season];
  const pull = tourism * (0.4 + 0.6 * clamp01(state.averages.value / 130)) * clamp(1.3 - state.averages.crime / 130 - state.averages.pollution / 200, 0.2, 1.3);
  const visitors = pull * 9 * (1 + coast) * wx * (state.spill > 0 ? 0.75 : 1) * (0.5 + 0.12 * links + Math.min(1.4, sim.airPower / 40)) * Math.max(0.2, 1 + fx.tourism) * curve([[1900, 0.25], [1950, 0.6], [1990, 1], [2100, 1.3]], year);
  state.tourism = Math.round(state.tourism * 0.6 + guests(sim, visitors) * 0.4);
}
