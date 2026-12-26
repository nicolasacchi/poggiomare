// Carbon counted in tonnes, and the heat that comes back.
import { clamp, clamp01, curve } from '../sim/util.js';
import { SECTOR_INFO } from '../sim/industry.js';
import { INDUSTRY_SECTORS } from '../constants.js';
import { MW_PER_MWH } from './energy.js';

/** Tonnes a head that the region asks for: nobody asked before 1998, and it became a matter of money in 2025. */
export const carbonTarget = y => curve([[1998, 6], [2010, 4.6], [2020, 3.4], [2030, 2], [2040, 1.1], [2050, .5], [2100, .15]], y);
const kmCo2 = y => curve([[1920, .3], [1970, .24], [2000, .17], [2020, .13], [2050, .11]], y);   // kg for a kilometre with an engine
const flame = y => curve([[1900, .5], [1950, .7], [1980, .95], [2010, .8], [2050, .6]], y);      // t a year to warm a resident with a boiler
const lineCo2 = y => curve([[1900, 1.8], [1960, 3.2], [2000, 2.4], [2030, 1.6], [2080, .7]], y); // t a year for a factory worker of average dirt

/** Florins for a tonne too many, a thousand at a time: cheap while everybody learns, then dear enough for the air sieve to pay on the last tonnes, never below the ceiling. */
export const quotaPrice = y => curve([[2025, 26], [2035, 32], [2050, 56], [2080, 72]], y);
export function carbonMonth(M) {
  const { state: s, st, S } = M, law = s.ordinances, y = s.year + s.month / 12, C = st.carbon, pop = Math.max(1, s.population), tax = law.conto_carbonio && y >= 2026 ? .84 : 1;
  const power = st.grid.co2 / 24 / MW_PER_MWH;                                                    // tonnes an average hour, back into real MWh and into a year
  const cars = (st.cars.total - st.cars.electric) * 12 * kmCo2(y) + S.buses * 40 * 45 * (1 - st.ebusShare) * (y < 1940 ? .5 : 1) + Math.max(0, S.dock - S.shores * 12) * 60;
  const heating = pop * flame(y) * (1 - st.heatPumps) * (1 - st.warmed);
  let works = 0; for (const k of INDUSTRY_SECTORS) works += (s.industries[k]?.size || 0) * lineCo2(y) * (SECTOR_INFO[k]?.dirt ?? 1);
  works *= (1 - .25 * clamp01(S.hydrogen * 1500 / Math.max(1, works / 10))) * (law.camini ? .94 : 1);
  const waste = pop * .28 * clamp01(1 - (s.waste.recycled || 0) / Math.max(1, s.waste.produced)), trees = S.trees * 1.1, caught = S.capture * 3800;                             // 34 MW of the game are 9.400 MWh a year: two and a half for each tonne
  const parts = { power: power * tax, cars: cars * (tax + 1) / 2, heating, works: works * tax, waste, trees: -trees, capture: -caught }; let total = 0; for (const k in parts) { parts[k] = Math.round(parts[k]) || 0; total += parts[k]; }
  C.parts = parts; C.total = Math.max(0, total); C.perHead = Math.round(Math.max(0, total) / pop * 100) / 100; C.target = Math.round(carbonTarget(y) * 100) / 100;
  // the region pays who stays below and charges who stays above; small towns are left alone
  const stake = clamp01((y - 2025) / 8) * clamp01((pop - 1500) / 3500), gap = clamp((C.target - C.perHead) / Math.max(1, C.target), -1, 1);
  C.met = C.perHead <= C.target;
  if (stake > 0 && gap > 0) M.book('income', gap * stake * pop / 1000 * 22, 'Premio per le emissioni basse'); else if (stake > 0) M.book('expense', -gap * stake * pop / 1000 * quotaPrice(y), 'Quote di carbonio da comprare');
}
/** How hot streets get in a heat wave, 0..1, after shade, trees and cool pipes. */
export function shelter(M) { const { state: s, S, st } = M; return clamp01((s.ordinances.viali_ombra ? .34 : 0) + S.shade * .5 + st.warmed * .25); }
/** The same muggy week weighs more as the decades pass. */
const warming = y => curve([[1950, .62], [1990, .8], [2020, 1], [2080, 1.15]], y);
export function heatDay(M) {
  const { state: s, st } = M, w = s.weather, hot = w.type === 'heat' ? 1 : 0, island = (M.S.heat || 90) / 255;
  M.mem.hot = clamp(M.mem.hot + (hot ? 1 : -1.5), 0, 12);                                         // two muggy days are weather, six are a wave
  const goal = warming(s.year) * clamp01((M.mem.hot - 1) / 5) * clamp01(.45 + (w.temp - 28) / 14) * (.6 + .8 * island) * (1 - .6 * shelter(M));
  const before = st.heatwave; st.heatwave = Math.round(clamp01(before + (goal - before) * .4) * 1000) / 1000; if (st.heatwave < .01) st.heatwave = 0;
  M.mem.heatSum += st.heatwave;
  if (before < .4 && st.heatwave >= .4) M.tell('heatwave', { title: 'Ondata di caldo', text: `${w.temp} gradi e notti senza aria. Più ricoveri tra gli anziani e condizionatori al massimo${M.S.shade < .3 && !s.ordinances.viali_ombra ? ': viali ombreggiati e alberi tra le case aiuterebbero' : ', ma ombra e alberi fanno la loro parte'}.`, tone: 'bad' }, 300);
}
export function heatMonth(M) {
  const { st } = M, mean = Math.min(1, M.mem.heatSum / 30); M.mem.heatSum = 0; st.heatMean = Math.round((st.heatMean * .5 + mean * .5) * 1000) / 1000;
  M.push('health', -.06 * st.heatMean * (.6 + 2 * st.elderly), 'Caldo sugli anziani'); M.push('tourism', -.08 * st.heatMean, 'Spiagge deserte a mezzogiorno'); M.push('fire', .12 * st.heatMean, 'Sterpaglie secche');
}
