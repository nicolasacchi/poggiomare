// Every ordinance, department, tax and service against a control city: does it move the right figure, the right way?
// usage: node scripts/sim_policy.mjs [months=12] [filter]
import { Game } from '../src/core/game.js';
import { buildDemoCity, placeNear, wireTo } from '../src/core/scenarios.js';
import { ORDINANCES } from '../src/core/catalog.js';
import { demandTask } from '../src/core/sim/demand.js';

const FIG = ['congestion', 'transit', 'life', 'eq', 'crime', 'pollution', 'fireRisk', 'value', 'approval', 'tourism', 'waste', 'waterDemand', 'powerDemand', 'demandR', 'demandC', 'demandI', 'population', 'jobsC', 'jobsI', 'income', 'expense', 'police', 'fire', 'health', 'education', 'commute'];
const read = g => { const s = g.state, A = s.averages, T = s.transport, h = T.shares; return { congestion: T.congestion * 100, transit: (h.bus + h.tram + h.rail + h.metro + h.ferry) * 100, life: s.lifeExpectancy, eq: s.eq, crime: A.crime, pollution: A.pollution, fireRisk: A.fireRisk, value: A.value, approval: s.approval, tourism: s.tourism, waste: s.waste.produced, waterDemand: s.water.demand, powerDemand: s.power.demand, demandR: s.demand.R * 100, demandC: s.demand.C * 100, demandI: s.demand.I * 100, population: s.population, jobsC: s.jobs.C, jobsI: s.jobs.I, income: g.sim.lastIncome, expense: g.sim.lastExpense, police: A.police, fire: A.fire, health: A.health, education: A.education, commute: T.avgCommute }; };
/** Averages over the second half of the period. */
export function trial(save, act, months = 12) {
  const g = Game.load(JSON.parse(save)); act?.(g); const sum = {}; let k = 0;
  for (let m = 0; m < months; m++) { g.runDays(30); if (m >= months / 2) { k++; const r = read(g); for (const f of FIG) sum[f] = (sum[f] || 0) + r[f]; } }
  for (const f of FIG) sum[f] /= k; return sum;
}
export function baseCity({ year = 2000, size = 'small', seed = 5 } = {}) {
  const g = Game.create({ seed, size, year, terrain: { hills: 0.3, water: 0.35 } }); g.state.settings.disasters = false; buildDemoCity(g, { level: 2.6 }); g.state.funds = 1e6; const at = placeNear(g, 'w_treat', size === 'small' ? 32 : 60, 32, 40, {}); if (at) wireTo(g, at, 40); g.refreshUtilities(); g.runDays(90); return JSON.stringify(g.save());
}
/** Demand reacts within weeks but also swings by itself: read it at once, on the same city, with everything else held still. */
export function pull(save, act) { const g = Game.load(JSON.parse(save)); act?.(g); for (const b of g.world.buildings.values()) b.fill = 0.95; for (let k = 0; k < 14; k++) g.sim.drain(demandTask(g.sim)); const D = g.sim.pull; return { demandR: D.R * 100, demandC: D.C * 100, demandI: D.I * 100 }; }
const drop = (g, re) => { for (const b of [...g.world.buildings.values()]) if (re.test(b.type)) g.removeBuilding(b.id); };
// what each lever promises: [figure, sign]
export const LEVERS = {
  speed_limit: [['congestion', -1], ['life', 1]], carpool: [['congestion', -1]], free_transit: [['transit', 1]], parking: [['income', 1], ['congestion', -1], ['demandC', -1]], sales_tax: [['income', 1], ['demandC', -1]], income_tax: [['income', 1], ['demandR', -1]],
  lottery: [['income', 1], ['crime', 1], ['approval', -1]], tourist_tax: [['income', 1], ['tourism', -1]], night_watch: [['crime', -1]], youth: [['crime', -1], ['eq', 1]], smoke_det: [['fireRisk', -1]], volunteer_fire: [['fireRisk', -1], ['fire', 1]], seismic: [['demandI', -1]],
  no_smoking: [['life', 1]], free_clinics: [['life', 1], ['demandR', 1]], reading: [['eq', 1]], evening_school: [['eq', 1]], clean_air: [['pollution', -1], ['demandI', -1]], recycling: [['waste', -1]], water_meter: [['waterDemand', -1]], insulation: [['powerDemand', -1]],
  nuclear_free: [['approval', 1]], tourism_ad: [['tourism', 1], ['demandC', 1]], business_ad: [['demandI', 1], ['demandC', 1]], festival: [['approval', 1], ['tourism', 1]],
};
export const FUNDS = { police: [['police', -1], ['crime', 1]], fire: [['fire', -1], ['fireRisk', 1]], health: [['health', -1], ['life', -1]], school: [['education', -1], ['eq', -1]], college: [['eq', -1]], culture: [['education', -1], ['eq', -1]], transport: [['congestion', 1], ['transit', -1]], parks: [['value', -1], ['approval', -1]] };
export const LOSSES = { s_police: [['crime', 1]], s_prison: [['crime', 1]], s_fire: [['fireRisk', 1]], 's_hospital|s_clinic': [['life', -1], ['value', -1]], s_school: [['eq', -1]], s_college: [['eq', -1]], 's_library|s_museum': [['eq', -1]], 'p_garden|p_plaza|p_big': [['value', -1], ['approval', -1]], t_bus: [['transit', -1]], w_treat: [['pollution', 1]], 'p_beach|p_marina|p_zoo|p_arena': [['tourism', -1]], 'g_recycle|g_incin|g_landfill': [['approval', -1], ['value', -1]] };
if (process.argv[1]?.endsWith('sim_policy.mjs')) {
  const months = +(process.argv[2] || 12), only = process.argv[3] ? new RegExp(process.argv[3]) : null, save = baseCity(), base = { ...trial(save, null, months), ...pull(save) }; console.log('controllo', Object.entries(base).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' '));
  const show = (name, act, promise) => {
    if (only && !only.test(name)) return; const r = { ...trial(save, act, months), ...pull(save, act) }, ok = promise.every(([f, sgn]) => (r[f] - base[f]) * sgn > Math.abs(base[f]) * 0.0005 + 1e-6);
    console.log(`${ok ? 'ok  ' : 'NO  '}${name.padEnd(28)} ${promise.map(([f]) => `${f} ${base[f].toFixed(1)}>${r[f].toFixed(1)}`).join('  ')}   altro: ${FIG.filter(f => !promise.some(p => p[0] === f) && Math.abs(r[f] - base[f]) > Math.abs(base[f]) * 0.06 + (f.startsWith('demand') ? 6 : 0)).map(f => `${f} ${base[f].toFixed(1)}>${r[f].toFixed(1)}`).join(' ')}`);
  };
  for (const o of ORDINANCES) show(o.id, g => g.setOrdinance(o.id, true), LEVERS[o.id]);
  for (const d in FUNDS) { show(`fondi ${d} 40%`, g => g.setFunding(d, 40), FUNDS[d]); show(`fondi ${d} 120%`, g => g.setFunding(d, 120), FUNDS[d].slice(0, 1).map(([f, s]) => [f, -s])); }
  for (const [k, l] of [['R', 'demandR'], ['C', 'demandC'], ['I', 'demandI']]) { show(`tassa ${k} 12%`, g => g.setTax(k, 12), [[l, -1]]); show(`tassa ${k} 3%`, g => g.setTax(k, 3), [[l, 1], ['income', -1]]); }
  for (const re in LOSSES) show(`senza ${re}`, g => drop(g, new RegExp(`^(${re})$`)), LOSSES[re]);
}
