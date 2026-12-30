// Rents, visitors who sleep in other people's homes, parcels against shop windows, young firms, the old and those who look after them.
import { clamp, clamp01, curve, dec } from '../sim/util.js';
import { share } from './mobility.js';
import { rentPush } from '../life/vocation-table.js';

const letsWish = y => curve([[2009, 0], [2016, .5], [2024, 1], [2100, 1]], y);
const online = y => curve([[1997, 0], [2010, .06], [2020, .16], [2035, .26], [2080, .36]], y);  // share of the shopping done on a screen
/** Florins a year for a home of two and a half people on a tile of this value: a hundred days of work are one florin, in every age. */
export const rentFor = (value, tight) => (.36 + .85 * (value / 255) ** 1.25) * tight;
export const tightness = M => { const { state: s, st } = M, law = s.ordinances; return (1 + .3 * clamp(s.demand.R, -.5, 1)) * (1 + .9 * st.housing.shortLets) * (law.affitto_calmo ? .84 : 1) * (law.case_comune ? .93 : 1) * (1 + rentPush(s)); }; // rentPush: 0 without the slot of vocations
/** What a home earns: workers x 250 days, less those without a job, more where people have studied. */
export const homeIncome = M => { const s = M.state, eq = clamp(s.eq / Math.max(30, M.sim.eraEq || 60), .75, 1.35); return 2.4 * (M.sim.workShare || .5) * 2.5 * (1 - s.unemployment / 100) * (.55 + .45 * eq) * (1 - (s.taxes.R - 10) * .006); };

export function societyMonth(M, calm = false) {
  const { state: s, st, S } = M, law = s.ordinances, y = s.year + s.month / 12, H = st.housing, pop = Math.max(1, s.population);
  // --- short lets grow where visitors are many for each resident
  const wish = clamp01(letsWish(y) * clamp01(s.tourism / pop * .55) * .22) * (law.chiavi_residenti ? .33 : 1); H.shortLets = calm ? wish : share(H.shortLets, wish, 3);
  M.push('tourism', .5 * H.shortLets, 'Case a notte per i visitatori');
  // --- rents
  H.rent = Math.round(rentFor(S.value, tightness(M)) * 100) / 100; H.burden = Math.round(clamp01(H.rent / Math.max(.6, M.income)) * 1000) / 1000;
  const over = clamp((H.burden - .36) / .14, 0, 1.4) * clamp01((s.population - 800) / 4000); H.pressure = over;
  M.push('demandR', -.045 * over, 'Affitti che scoraggiano chi arriva'); M.push('crime', .02 * over, 'Quartieri dove si fatica a pagare');
  if (law.case_comune) M.push('crime', -.015, 'Case del comune');
  // --- the screen and the shop window
  st.online = online(y) * (.3 + .7 * st.fibreCover); const softened = .35 * (st.parcels.lockers || 0);
  M.push('demandC', -.075 * st.online * (1 - softened), 'Acquisti in rete invece che in bottega'); M.push('demandI', Math.min(.012, S.hubs * .006), 'Merci smistate qui'); M.push('demandC', -Math.min(.012, S.hubs * .006), 'Consegne in giornata invece della bottega');
  // --- new firms: people who studied, with a bench and a cable
  const spark = S.startups ? clamp01(S.startups * 24000 / Math.max(24000, pop)) * clamp(s.eq / 100, .4, 1.3) * (.5 + .5 * st.fibreCover) : 0; st.firms = Math.round(S.startups * 24 * clamp(s.eq / 100, .3, 1.3) * (.5 + .5 * st.fibreCover));
  M.push('demandC', .022 * spark, 'Ditte nate nella fucina'); M.push('demandI', .03 * spark, 'Prototipi che diventano officine');
  // --- vegetables without a field
  const fed = clamp01(S.farms * 4200 / pop); if (S.farms) { M.push('health', .03 * fed, 'Verdura fresca tutto l\'anno'); M.book('income', S.farms * 46 * clamp01(pop / (S.farms * 4200)), 'Vendite dell\'orto a piani'); }
  // --- the old
  let old = 0, all = 0; for (let a = 0; a < s.ages.length; a++) { all += s.ages[a]; if (a >= 13) old += s.ages[a]; } st.elderly = all ? old / all : 0;
  const alone = clamp01((st.elderly - .16) / .16), reached = (law.nonni_vicini ? 1 : 0) * st.fibreCover; st.care = reached;
  M.push('health', -.014 * alone, 'Anziani soli'); M.push('health', .03 * clamp01(st.elderly / .2) * reached, 'Visite in video e sensori in casa');
  if (S.droneports) { M.push('health', .008, 'Medicine in volo'); M.push('approval', -.004 * S.droneports, 'Ronzio sopra i tetti'); M.book('income', Math.min(S.droneports * 70, pop * .003), 'Diritti di volo'); }
  if (S.plazas) M.book('income', Math.min(S.plazas * 1400, st.cars.electric * (1 - .7 * S.yards)) * .016, 'Margine sulle ricariche');
  if (S.hubs) M.book('income', Math.min(S.hubs * 9000, st.parcels.perDay) * .012, 'Canone del centro pacchi');
  if (S.shores) M.book('income', Math.min(S.shores * 12, S.dock) * 1.6, 'Corrente venduta alle navi');
}
export const burdenWords = b => (b > .45 ? 'insostenibile' : b > .36 ? 'pesante' : b > .28 ? 'sopportabile' : 'leggero') + ` (${dec(Math.round(b * 100))}% del reddito)`;
