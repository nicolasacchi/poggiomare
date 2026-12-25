// Every ordinance, department, tax and service against a control city: does it move the right figure, the right way?
// usage: node scripts/sim_policy.mjs [months=12] [filter]
import { Game } from '../src/core/game.js';
import { buildDemoCity, placeNear, wireTo } from '../src/core/scenarios.js';
import { ORDINANCES } from '../src/core/catalog.js';
import { MODERN_LEVERS } from '../src/core/modern/levers.js';
import { demandTask } from '../src/core/sim/demand.js';

const FIG = ['congestion', 'transit', 'life', 'eq', 'crime', 'pollution', 'fireRisk', 'value', 'approval', 'tourism', 'waste', 'waterDemand', 'powerDemand', 'demandR', 'demandC', 'demandI', 'population', 'jobsC', 'jobsI', 'income', 'expense', 'police', 'fire', 'health', 'education', 'commute', 'sea'];
const read = g => { const s = g.state, A = s.averages, T = s.transport, h = T.shares; return { congestion: T.congestion * 100, transit: (h.bus + h.tram + h.rail + h.metro + h.ferry) * 100, life: s.lifeExpectancy, eq: s.eq, crime: A.crime, pollution: A.pollution, fireRisk: A.fireRisk, value: A.value, approval: s.approval, tourism: s.tourism, waste: s.waste.produced, waterDemand: s.water.demand, powerDemand: s.power.demand, demandR: s.demand.R * 100, demandC: s.demand.C * 100, demandI: s.demand.I * 100, population: s.population, jobsC: s.jobs.C, jobsI: s.jobs.I, income: g.sim.lastIncome, expense: g.sim.lastExpense, police: A.police, fire: A.fire, health: A.health, education: A.education, commute: T.avgCommute, sea: A.sea * 100 }; };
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
  passo_uomo: [['congestion', -1], ['life', 1]], orari_sfalsati: [['congestion', -1]], biglietto_unico: [['transit', 1]], merci_alba: [['congestion', -1]], canone_banchi: [['income', 1], ['demandC', -1]], case_vuote: [['income', 1], ['demandR', -1]],
  affissioni: [['income', 1], ['approval', -1]], diritto_approdo: [['income', 1], ['tourism', -1]], portinaie: [['crime', -1]], bottega_scuola: [['crime', -1], ['eq', 1]], cisterne: [['fireRisk', -1]], secchi_campane: [['fireRisk', -1], ['fire', 1]], tiranti: [['demandI', -1]],
  mense: [['life', 1]], infermiere: [['life', 1]], libri_barca: [['eq', 1]], banchi_sera: [['eq', 1]], camini: [['pollution', -1], ['demandI', -1]], vuoto_rendere: [['waste', -1]], acqua_piovana: [['waterDemand', -1]], persiane: [['powerDemand', -1]], tetti_vivi: [['powerDemand', -1], ['pollution', -1]],
  notte_stellata: [['powerDemand', -1], ['tourism', 1], ['crime', 1]], fermo_pesca: [['sea', 1], ['demandI', -1]], cartoline: [['tourism', 1], ['demandC', 1]], sportello: [['demandI', 1], ['demandC', 1]], festa_lampare: [['approval', 1], ['tourism', 1]], ...MODERN_LEVERS,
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
  for (const [k, l] of [['R', 'demandR'], ['C', 'demandC'], ['I', 'demandI']]) { show(`tassa ${k} 17%`, g => g.setTax(k, 17), [[l, -1]]); show(`tassa ${k} 4%`, g => g.setTax(k, 4), [[l, 1], ['income', -1]]); }
  for (const re in LOSSES) show(`senza ${re}`, g => drop(g, new RegExp(`^(${re})$`)), LOSSES[re]);
}
