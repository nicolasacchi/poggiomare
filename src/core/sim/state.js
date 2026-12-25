// Initial serialisable state (game.state). Conventions used everywhere:
//  - unemployment: percent 0..100. approval 0..100. eq: ~0..150, 100 is a well educated modern city. ages[]: people per 5-year cohort.
//  - budget lines are florins. current = projection for the whole running year, ytd = really paid since january, last = previous year.
//  - loans[]: {amount, rate (percent), year, remaining (principal still due), years (left), payment (per year)}
//  - industries[s]: {size: workers, demand: 0..1.5 (1 = neutral market), tax: percent}. taxes.industries mirrors tax.
//  - demand R/C/I in -1..1; caps[S] = {limit, used} explains the ceiling that leisure/port/airport/links raise.
//  - weather.type: clear|cloudy|rain|storm|snow|fog|wind|heat; season: spring|summer|autumn|winter; label/seasonLabel are Italian.
//  - neighbors[i].side: 'N'|'E'|'S'|'W'; links.* are true/false, links.trade.road|rail also lead somewhere; deals[]: {kind:'power'|'water'|'waste', dir:'buy'|'sell', amount, price (ƒ/year), months, ok}
import { DIFFICULTY, INDUSTRY_SECTORS } from '../constants.js';
import { ORDINANCES } from '../catalog.js';
import { SimRng, hashSeed } from './util.js';

export const DEPTS = ['police', 'fire', 'health', 'school', 'college', 'culture', 'transport', 'parks'];
export const DEPT_NAMES = { police: 'Polizia', fire: 'Pompieri', health: 'Sanità', school: 'Scuola', college: 'Università', culture: 'Cultura', transport: 'Trasporti', parks: 'Verde e svago' };
export const SECTOR_NAMES = { agroalimentare: 'Agroalimentare', tessile: 'Tessile', siderurgia: 'Siderurgia', chimica: 'Chimica', meccanica: 'Meccanica', elettronica: 'Elettronica', cantieristica: 'Cantieristica', media: 'Media', biotecnologie: 'Biotecnologie', turismo: 'Turismo', logistica: 'Logistica' };
const TOWN_A = ['Serra', 'Porto', 'Rocca', 'Villa', 'Cala', 'Torre', 'Pieve', 'Costa'];
const TOWN_B = ['Lunaria', 'Ginepraia', 'Vermiglia', 'Salmastra', 'Ventosa', 'Mirtana', 'Cedrina', 'Ombrosa', 'Zafferana Alta', 'Tufarella', 'Corvina', 'Maestrale'];

export const HISTORY_KEYS = ['population', 'approval', 'funds', 'income', 'expense', 'demandR', 'demandC', 'demandI', 'jobsC', 'jobsI', 'unemployment', 'pollution', 'crime', 'value', 'traffic', 'power', 'powerDemand', 'water', 'waste', 'eq', 'health', 'transit', 'tourism', 'cityValue'];

const cohort = [9.5, 9, 8.6, 9.4, 10.5, 10.2, 8.6, 7.2, 6, 5, 4.2, 3.4, 2.7, 2.1, 1.5, 1, 0.6, 0.3, 0.15, 0.05];
export const NEWCOMER_AGES = (() => { const t = cohort.reduce((a, b) => a + b, 0); return cohort.map(v => v / t); })();

export function createInitialState(opts = {}) {
  const difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
  const year = opts.year ?? 1950, seed = opts.seed ?? 1;
  const rng = new SimRng(hashSeed(seed + ':vicini'));
  const used = new Set();
  const neighbors = ['N', 'E', 'S', 'W'].map(side => {
    let name;
    do name = `${rng.pick(TOWN_A)} ${rng.pick(TOWN_B)}`; while (used.has(name.split(' ')[1]) || used.has(name.split(' ')[0]));
    for (const p of name.split(' ')) used.add(p);
    return { name, side, population: Math.round((2500 + rng.next() * 9000) * (1 + Math.max(0, year - 1900) / 45)), links: { road: false, rail: false, wire: false, pipe: false, trade: { road: false, rail: false } }, deals: [] };
  });
  const loans = [];
  // The demanding start is entirely borrowed money: a forty-year founding bond on friendly terms.
  if (difficulty === 'hard') loans.push({ amount: 10000, rate: 3, year, remaining: 10000, years: 40, payment: Math.round(10000 * 0.03 / (1 - 1.03 ** -40)) });
  return {
    name: opts.name || 'Poggiomare', mayor: opts.mayor || 'Sindaco', seed, size: opts.size, startYear: year, year, month: 0, day: 1, totalDays: 0,
    speed: 1, funds: opts.funds ?? DIFFICULTY[difficulty].funds, difficulty, sandbox: !!opts.sandbox,
    taxes: { R: 7, C: 7, I: 7, industries: Object.fromEntries(INDUSTRY_SECTORS.map(s => [s, 7])) },
    funding: Object.fromEntries(DEPTS.map(d => [d, 100])),
    ordinances: Object.fromEntries(ORDINANCES.map(o => [o.id, false])),
    loans, creditRating: 'BBB', loanLimit: 0, loanRate: 6,
    demand: { R: 0.8, C: 0.1, I: 0.6 }, caps: { R: { limit: 0, used: 0 }, C: { limit: 0, used: 0 }, I: { limit: 0, used: 0 } },
    population: 0, workforce: 0, employed: 0, jobs: { C: 0, I: 0, S: 0 }, jobsFilled: { C: 0, I: 0 }, unemployment: 0,
    approval: 60, poll: { issues: [], trend: 0 }, eq: 60, lifeExpectancy: 55, ages: new Array(20).fill(0), births: 0, deaths: 0, migration: 0,
    industries: Object.fromEntries(INDUSTRY_SECTORS.map(s => [s, { size: 0, demand: 1, tax: 7 }])),
    power: { supply: 0, demand: 0, capacity: 0, unserved: 0 }, water: { supply: 0, demand: 0, stored: 0, storage: 0, unserved: 0 },
    waste: { capacity: 0, produced: 0, stored: 0, storage: 0, uncollected: 0 },
    tourism: 0, cityValue: 0,
    transport: { avgCommute: 0, congestion: 0, failed: 0, shares: { car: 0, walk: 0, bike: 0, bus: 0, tram: 0, rail: 0, metro: 0, ferry: 0 } },
    averages: { pollution: 0, crime: 0, value: 0, traffic: 0, police: 0, fire: 0, health: 0, education: 0, fireRisk: 0, transit: 0, commute: 0 },
    budget: { current: { income: {}, expense: {} }, last: { income: {}, expense: {} }, ytd: { income: {}, expense: {} } },
    history: Object.fromEntries(HISTORY_KEYS.map(k => [k, []])), neighbors,
    weather: { type: 'clear', label: 'Sereno', temp: 12, wind: 0.3, rain: 0, wetness: 0.5, season: 'winter', seasonLabel: 'Inverno' },
    disasters: [], units: { police: [], fire: [], medic: [] }, strikes: {}, offers: [], pledges: [], news: [], achievements: [], unlocked: [],
    scenario: null, commissioner: false, monthsInRed: 0, over: false,
    settings: { autoBudget: true, disasters: true, autoReplace: true },
  };
}
