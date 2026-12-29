// The monthly poll: what residents think and which problems they name first.
import { clamp, clamp01 } from './util.js';
import { MODERN_ISSUES } from '../modern/definitions.js';
import { worries } from '../life/index.js';
import { LIFE_ISSUES } from '../life/tables.js';
export const ISSUES = {
  ...MODERN_ISSUES, ...LIFE_ISSUES,
  power: 'Mancanza di corrente', water: 'Acqua insufficiente', taxes: 'Tasse troppo alte', jobs: 'Disoccupazione', crime: 'Criminalità', pollution: 'Aria inquinata', traffic: 'Traffico', commute: 'Lavoro lontano o irraggiungibile',
  health: 'Cure mediche carenti', school: 'Scuole insufficienti', fire: 'Pochi pompieri', waste: 'Rifiuti per strada', leisure: 'Pochi svaghi e verde', strikes: 'Scioperi nei servizi', homes: 'Case introvabili', blight: 'Edifici abbandonati', disaster: 'Danni e macerie',
};
export const NEUTRAL = 60; // what createInitialState starts from
export function pollMonth(sim) {
  const { state } = sim;
  // nobody to ask: the last opinion fades to a neutral one
  if (!(state.population > 0)) { state.approval = Math.round((state.approval + (NEUTRAL - state.approval) * 0.28) * 10) / 10; sim.goodwill = 0; state.poll = { issues: [], trend: 0, satisfied: Math.round(state.approval) }; return; }
  const A = state.averages, T = state.transport, pop = state.population, big = clamp01(Math.log10(Math.max(10, pop) / 300) / 2);
  const w = {
    power: clamp01(state.power.shortage || 0) * 3.4 * clamp01(state.power.unserved / 12) + (state.power.capacity <= 0 && pop > 20 ? 1 : 0),
    water: clamp01(state.water.shortage || 0) * 1.6 * (0.3 + 0.7 * big),
    taxes: Math.max(0, state.taxes.R - 10.7) * 0.147 + (state.ordinances.case_vuote ? 0.07 : 0) + (state.ordinances.canone_banchi ? 0.04 : 0),
    jobs: Math.max(0, state.unemployment - 5) * 0.045, crime: clamp01((A.crime - 34) / 110) * 1.5, pollution: clamp01((A.pollution - 28) / 110) * 1.5,
    traffic: clamp01(((T.congestion || 0) - 0.16) / 0.5) * 1.1, commute: clamp01(((T.avgCommute || 0) - 22) / 45) * 0.6 + clamp01((T.failed || 0) * 1.6) * 1.1,
    health: (1 - clamp01(A.health / 110)) * 0.72 * big, school: (1 - clamp01(A.education / 110)) * 0.72 * big, fire: (1 - clamp01(A.fire / 90)) * 0.34 * big,
    waste: clamp01(sim.wasteRatio * 2.5) * 1.2 * (0.55 + 0.45 * clamp01(pop / 4000)), leisure: (1 - clamp01((state.caps.R.limit - 9000) * sim.eff.parks / Math.max(2500, pop * 0.55))) * 0.4 * big,
    strikes: Object.keys(state.strikes).length * 0.3, homes: state.demand.R > 0.75 && pop > 500 ? 0.14 : 0, blight: clamp01((sim.abandonRate || 0) * 4) * 0.8, disaster: clamp01(sim.scars / 90) * 0.7,
  };
  Object.assign(w, sim.modern?.worries()); worries(sim, w);
  let total = 0; for (const k in w) total += w[k];
  const gifts = sim.goodwill, nice = clamp01((A.value - 70) / 110) * 7 + Math.max(0, 10 - state.taxes.R) * 0.9 + (state.commissioner ? -8 : 0);
  const target = clamp(82 + nice + gifts + sim.fx.approval * 100 - 62 * (1 - Math.exp(-total * 0.62)), 2, 99), before = state.approval;
  state.approval = Math.round((state.approval + (target - state.approval) * 0.28) * 10) / 10;
  sim.goodwill *= 0.94;
  const issues = Object.keys(w).filter(k => w[k] > 0.05).sort((a, b) => w[b] - w[a]).map(id => ({ id, label: ISSUES[id], share: total ? Math.round(100 * w[id] / total) : 0, weight: Math.round(w[id] * 100) / 100 }));
  state.poll = { issues: issues.slice(0, 7), trend: Math.round((state.approval - before) * 10) / 10, satisfied: Math.round(state.approval) };
}
