// Cables, antennas, halls full of machines, and what happens the day they stop.
import { clamp, clamp01, curve, florins } from '../sim/util.js';
import { share } from './mobility.js';

/** MW of machines asked by a thousand residents, wherever those machines stand. */
export const computeNeed = y => curve([[1995, 0], [2005, .01], [2015, .04], [2025, .11], [2035, .3], [2050, .7], [2080, 1.5], [2120, 2.2]], y);
/** What the rest of the region would rent from us, in MW. */
const regionNeed = y => curve([[2006, 0], [2012, 12], [2022, 45], [2040, 130], [2080, 280]], y);
const officeFromHome = y => curve([[1996, 0], [2008, .03], [2019, .08], [2023, .24], [2045, .36], [2080, .45]], y);
const attacks = y => curve([[1999, 0], [2010, .004], [2025, .01], [2050, .015]], y);          // attempts that would succeed, each month
export const RENT_MW = 13;                                                                     // florins a year for a MW of machines, taxes included
const ABROAD_MW = 2.4;                                                                         // the same machine rented far away: it costs less, but the money leaves

export function digitalMonth(M, calm = false) {
  const { state: s, st, S } = M, law = s.ordinances, y = s.year + s.month / 12, D = st.digital;
  D.load = Math.round(computeNeed(y) * s.population / 1000 * (.65 + .35 * st.fibreCover) * 100) / 100; D.capacity = Math.round(S.compute * 10) / 10;
  const market = D.load + regionNeed(y) * (.6 + .1 * M.links), used = Math.min(D.capacity, market); D.used = Math.round(used * 10) / 10; D.away = Math.max(0, Math.round((D.load - D.capacity) * 10) / 10);
  if (used > 0) M.book('income', used * RENT_MW * (law.calore_reso ? .92 : 1), 'Affitto delle sale dati');
  if (D.away > 0) M.book('expense', D.away * ABROAD_MW, 'Macchine affittate altrove');
  const wish = clamp01(officeFromHome(y) * (law.casa_ufficio ? 1.45 : 1)) * st.fibreCover; st.remote = calm ? wish : share(st.remote, wish, 2);
  M.push('demandC', -.055 * st.remote * M.officeShare, 'Uffici mezzi vuoti'); M.push('demandR', .03 * st.remote * M.officeShare, 'Si può vivere qui e lavorare altrove');
  const cover = (st.fibreCover + st.mobileCover) / 2, asked = curve([[1998, 0], [2012, .5], [2025, 1]], y); // nobody misses what does not exist yet
  M.push('demandC', .02 * asked * (cover - .5), 'Rete veloce per le imprese'); M.push('demandI', .016 * asked * (st.fibreCover - .5), 'Officine collegate'); M.push('education', .008 * asked * st.fibreCover, 'Lezioni in rete');
  st.network = clamp01(asked * (.55 - cover) * 1.6);
  if (S.water && S.dataWater) M.push('water', law.calore_reso ? -.55 * S.dataWater / S.water : 0, 'Sale dati con acqua di recupero');
  // --- what may go wrong next month
  const exposed = clamp01(st.fibreCover * .8 + (D.capacity ? .3 : 0)), tight = D.capacity > 0 && market > D.capacity * .98 ? .004 : 0;
  if (law.scudo_rete) M.push('demandC', .014 * asked * exposed, 'Archivi al sicuro: le imprese si fidano');
  D.attackRisk = attacks(y) * exposed * (law.scudo_rete ? .34 : 1) * (1 - .3 * S.control); D.faultRisk = exposed * (.0035 + tight + .02 * st.heatwave * (D.capacity ? 1 : 0) + (s.power.shortage > .03 ? .06 : 0));
}
/** Once a day: outages run out, new ones may begin. */
export function digitalDay(M) {
  const { state: s, st } = M, D = st.digital;
  if (D.outage > 0) { D.outage = Math.max(0, D.outage - 1); if (!D.outage) M.tell('outageEnd', { title: 'La rete è tornata', text: D.cause === 'attack' ? 'Archivi ripristinati, parole d\'ordine cambiate. In municipio si torna a cliccare.' : 'Riparato il guasto: posta, pagamenti e lavoro da casa ripartono.', tone: 'good' }, 0); return; }
  const a = (D.attackRisk || 0) / 30, f = (D.faultRisk || 0) / 30; if (!(a + f > 0) || s.population < 800) return;
  const r = M.roll(); if (r > a + f) return;
  startOutage(M, r < a ? 'attack' : 'fault');
}
export function startOutage(M, cause) {
  const { state: s, st, sim } = M, D = st.digital, law = s.ordinances, days = Math.max(1, Math.round((3 + M.roll() * 9) * (law.scudo_rete ? .5 : 1) * (1 - .25 * (M.S.control || 0))));
  D.outage = days; D.cause = cause; const loss = Math.round((s.jobs.C * .0011 + s.jobs.I * .0005) * days * clamp(.3 + st.fibreCover, .3, 1.2) * (cause === 'attack' ? 6 : 1)); D.lost = loss;
  if (loss > 0) sim.charge('modern', loss); sim.goodwill = (sim.goodwill || 0) - Math.min(4, .5 + days * .3);
  const at = M.S.dataAt || {};
  M.tell(cause === 'attack' ? 'attack' : 'outage', cause === 'attack'
    ? { title: 'Archivi in ostaggio', text: `Un'intrusione ferma uffici e negozi per ${days} giorni: danni per ${florins(loss)}. ${law.scudo_rete ? 'La guardia della rete l\'ha contenuta.' : 'Una guardia della rete ne fermerebbe due su tre.'}`, tone: 'bad', days, loss, ...at }
    : { title: 'Rete muta', text: `Un guasto lascia la città senza collegamenti per ${days} giorni: danni per ${florins(loss)}. ${s.power.shortage > .03 ? 'I distacchi di corrente hanno spento gli apparati.' : 'Una sala di regia accorcia le riparazioni.'}`, tone: 'bad', days, loss, ...at }, 0);
}
