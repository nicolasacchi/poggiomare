// How people and parcels move: electric cars, buses, shared vehicles, cars without a driver, vans and lockers.
import { clamp, clamp01, curve } from '../sim/util.js';

/** Cars for each resident of the gulf. After 2040 fewer people care to own one. */
export const carsPerHead = y => curve([[1900, 0], [1925, .015], [1950, .06], [1965, .2], [1985, .42], [2005, .58], [2030, .58], [2060, .44], [2100, .3], [2150, .24]], y);
/** Share of new cars that are electric when nothing helps and nothing hinders: price parity arrives around 2030. */
const evSales = y => curve([[2008, 0], [2013, .01], [2018, .035], [2022, .11], [2026, .24], [2030, .46], [2035, .72], [2045, .92], [2060, .98]], y);
const autoSales = y => curve([[2031, 0], [2040, .1], [2052, .4], [2070, .75], [2100, .95]], y);
const parcelsPerHead = y => curve([[1996, 0], [2004, .008], [2012, .022], [2020, .055], [2030, .1], [2050, .15], [2100, .2]], y); // a day
const FLEET_YEARS = 12, KM = 12000, KWH_KM = .17;                              // a car lasts twelve years and does twelve thousand kilometres a year
/** Smoke of the average car with an engine, 1 = 1965. The old curve of the pollution map already guessed at electrification: this one does not. */
const engineSmoke = y => curve([[1900, .25], [1930, .6], [1960, 1.1], [1980, 1.1], [2005, .75], [2035, .55], [2100, .45]], y);
const oldGuess = y => curve([[1900, .25], [1930, .6], [1960, 1.1], [1980, 1.1], [2005, .75], [2035, .35], [2100, .12]], y);

export const share = (now, goal, years) => now + (goal - now) / (years * 12);

/** What new buyers choose this month, 0..1, with the reasons one by one so that they can be told to the player. */
export function evAppeal(M) {
  const { state: s, st } = M, law = s.ordinances, year = s.year + s.month / 12, base = evSales(year);
  const plug = .34 + .66 * st.chargeCover, purse = clamp(.55 + .45 * M.income / 2.7, .6, 1.2) * clamp(1 + (10 - s.taxes.R) * .012, .85, 1.1);
  const help = (law.bonus_spina ? 1.35 : 1) * (law.aria_quieta ? 1.18 : 1);
  const lift = plug * purse * help * 1.5; return { base, plug, purse, help, lift, sales: clamp01(1 - (1 - base) ** lift) };
}

export function mobilityMonth(M, calm = false) {
  const { state: s, st, S } = M, law = s.ordinances, y = s.year + s.month / 12, pop = s.population, T = s.transport.shares;
  const A = evAppeal(M), ev = calm ? equilibrium(evSales, y, A.lift) : share(st.evShare, A.sales, FLEET_YEARS);
  st.evShare = clamp01(ev);
  // the city's own buses change when there is a depot to charge them, and slowly by themselves once nobody builds the others any more
  const lines = S.buses + S.ebuses, own = curve([[2030, 0], [2050, .6], [2075, 1]], y), goal = lines ? Math.max(S.ebuses / lines, own * .9) : S.ebuses ? 1 : own;
  st.ebusShare = clamp01(calm ? goal : share(st.ebusShare, goal, 2));
  const auto = autoSales(y) * (law.navette_sole ? 1.35 : 1); st.autoShare = clamp01(calm ? equilibrium(autoSales, y, 1) : share(st.autoShare, clamp01(auto), 10));
  // --- cars, and who gave one up
  const drivers = clamp(.45 + .9 * (T.car || 0), .45, 1.1), shared = S.sharedCover * .2 * clamp01((y - 2008) / 10) + st.autoShare * .18;
  const cars = Math.round(pop * carsPerHead(y) * drivers * (1 - shared)), electric = Math.round(cars * st.evShare);
  // --- parcels
  const perDay = Math.round(pop * parcelsPerHead(y) * (.7 + .3 * st.fibreCover)), lockers = clamp01(Math.min(S.lockerCover, S.lockers * 260 / Math.max(1, perDay)) * (law.consegne_piedi ? 1 : .55)), byAir = Math.min(perDay * .12, S.droneports * 420);
  const round = 95 * (S.hubs ? 1 + .35 * clamp01(S.hubs * 9000 / Math.max(1, perDay)) : 1), vans = Math.ceil(((perDay - byAir) * (1 - lockers)) / round + (perDay - byAir) * lockers / (round * 3.4));
  st.parcels = { perDay, vans, lockers, air: Math.round(byAir) };
  st.cars = { total: cars, electric, shared: Math.round(pop * carsPerHead(y) * shared), pumps: Math.max(cars > electric ? 1 : 0, Math.round((cars - electric) / 2100)), points: S.plazas * 24 + Math.round(electric * .4 * S.yards) };
  st.smart = law.ricarica_notte ? .72 : curve([[2025, .04], [2040, .2], [2060, .45]], y);
  M.evMWh = electric * KM * KWH_KM / 1000 + vans * .3 * 22 * st.evShare;
  // --- on the street
  const engines = 1 - st.evShare * .93, zone = law.aria_quieta && y >= 2008 ? .78 : 1;
  st.fumes = engineSmoke(y) / oldGuess(y) * (.86 * engines * zone + .14 * (1 - st.ebusShare));
  st.noise = 1 - .3 * st.evShare - .06 * st.ebusShare;                         // at town speed most of the noise is the engine
  const homeDays = st.remote * M.officeShare;
  M.push('traffic', -homeDays * .75, 'Lavoro da casa'); M.push('traffic', -shared * .5, 'Auto condivise'); M.push('traffic', clamp(vans * 28 / Math.max(300, cars) , 0, .09), 'Furgoni in doppia fila'); M.push('traffic', -.05 * S.control, 'Semafori dalla sala di regia');
  M.push('transit', .06 * st.autoShare + .03 * S.sharedCover, 'Navette e bici per arrivare alla fermata'); M.push('health', .012 * st.evShare, 'Aria e rumore delle strade');
}
/** Where the fleet would be if the same conditions had lasted: the sales of the last twelve years averaged. */
function equilibrium(sales, y, lift) { let t = 0; for (let k = 0; k < FLEET_YEARS; k++) t += clamp01(1 - (1 - sales(y - k)) ** lift); return t / FLEET_YEARS; }
export { engineSmoke, oldGuess, parcelsPerHead, evSales };
