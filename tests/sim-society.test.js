import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { StubGame, smallTown } from './sim_stub.js';
import { ORDINANCES, BUILDINGS } from '../src/core/catalog.js';
import { DIFFICULTY, INDUSTRY_SECTORS, NEUTRAL_TAX, MAX_TAX } from '../src/core/constants.js';
import { FX_KEYS } from '../src/core/sim/shared.js';
import { SECTOR_INFO, updateMarkets, sectorAppeal } from '../src/core/sim/industry.js';
import { closeMonth, strikesMonth, solvency, BUDGET_LINES } from '../src/core/sim/economy.js';
import { offersMonth, pushOffer } from '../src/core/sim/offers.js';
import { milestonesMonth, techYear } from '../src/core/sim/milestones.js';
import { ADVISORS } from '../src/core/advisors.js';
import { TEMPLATES, PAPER_NAME } from '../src/core/newspaper.js';
import { Sim } from '../src/core/sim/index.js';
import { readFileSync, readdirSync } from 'node:fs';

describe('a living town', () => {
  let g; beforeEach(() => { g = smallTown(); g.months(14); });
  it('grows residents, shops, factories and revenue', () => { const s = g.state; expect(s.population).toBeGreaterThan(400); expect(s.jobs.I).toBeGreaterThan(50); expect(g.sim.lastIncome).toBeGreaterThan(100); });
  it('keeps the age pyramid equal to the population', () => { const s = g.state; expect(Math.abs(s.ages.reduce((a, b) => a + b, 0) - s.population)).toBeLessThan(2); expect(s.lifeExpectancy).toBeGreaterThan(40); });
  it('counts industry workers by sector', () => { const s = g.state, t = Object.values(s.industries).reduce((a, i) => a + i.size, 0); expect(t).toBeGreaterThan(0); });
  it('records monthly history and closes the year', () => { const s = g.state; expect(s.history.population.length).toBe(14); expect(s.budget.last.year).toBe(1950); expect(s.budget.last.income.taxR).toBeGreaterThan(0); });
  it('emits day, month, year and quarterly editions with real articles', () => { expect(g.events('month').length).toBeGreaterThan(0); const e = g.events('edition').at(-1); expect(e.name).toBe(PAPER_NAME); expect(e.articles.length).toBeGreaterThan(2); for (const a of e.articles) { expect(a.headline + a.body).not.toMatch(/undefined|NaN|\{\w+\}|…/); } });
  it('fills all data maps with finite bytes', () => { const s = g.state.averages; for (const k in s) expect(Number.isFinite(s[k])).toBe(true); expect(Math.max(...g.world.density)).toBeGreaterThan(0); expect(Math.max(...g.world.value)).toBeGreaterThan(40); });
  it('polls residents with ranked issues', () => { const p = g.state.poll; expect(p.issues.length).toBeGreaterThan(0); for (let k = 1; k < p.issues.length; k++) expect(p.issues[k].weight).toBeLessThanOrEqual(p.issues[k - 1].weight); });
  it('gives five advisors concrete advice', () => { const c = g.sim.council(); expect(c.length).toBe(5); expect(c.map(a => a.name)).toEqual(ADVISORS.map(a => a.name)); expect(c.flatMap(a => a.tips).length).toBeGreaterThan(3); expect(JSON.stringify(c)).not.toMatch(/NaN|undefined/); });
  it('empties when the lights go out for good', () => { const p = g.state.population; for (const b of [...g.world.buildings.values()]) if (b.type === 'pp_coal') g.removeBuilding(b.id); g.months(14); expect(g.state.population).toBeLessThan(p * 0.4); });
  it('merges lots and raises levels over time', () => { g.months(20); expect(g.sim.count.improved).toBeGreaterThan(0); expect([...g.world.buildings.values()].some(b => /_2$/.test(b.type))).toBe(true); }, 60000);
  it('continues identically after save and load', () => {
    const save = g.sim.serialize(), state = structuredClone(g.state), h = new StubGame(); h.world = structuredCloneWorld(g.world); h.state = state; h.sim = new Sim(h); h.sim.restore(save);
    g.months(3); h.months(3); expect(h.state.population).toBe(g.state.population); expect(h.state.funds).toBe(g.state.funds); expect(h.state.demand).toEqual(g.state.demand);
  });
});

// The month is cut into indivisible pieces; a slice can only overrun its budget by one of them. The same town does the same pieces every time,
// so each is timed in four identical runs and its best time counts: a busy machine spoils some runs, never the same piece in all of them.
describe('the monthly work', () => {
  const RUNS = 4, cpu = () => { const u = process.threadCpuUsage ? process.threadCpuUsage() : process.cpuUsage(); return (u.user + u.system) / 1000; };
  let runs, best;
  beforeAll(() => {
    runs = Array.from({ length: RUNS }, () => { const g = smallTown(), t = []; g.months(14); for (let d = 0; d < 60; d++) for (let done = false; !done;) { const from = cpu(); done = g.sim.step(0); t.push(cpu() - from); } return t; });
    best = runs[0].map((_, k) => Math.min(...runs.map(r => r[k])));
  }, 60000);
  it('is made of the same pieces every time', () => { expect(new Set(runs.map(r => r.length)).size).toBe(1); expect(best.length).toBeGreaterThan(300); });
  it('has no piece long enough to spoil a frame', () => { expect(Math.max(...best)).toBeLessThan(4); });
});
function structuredCloneWorld(w) { const o = Object.create(Object.getPrototypeOf(w)); for (const k in w) o[k] = structuredClone(w[k]); return o; }

describe('policies', () => {
  let g; beforeEach(() => { g = new StubGame({ year: 2000 }); g.state.population = 5000; });
  it('declares and consumes every ordinance effect', () => {
    for (const o of ORDINANCES) for (const k in o.fx) expect(FX_KEYS).toContain(k);
    const src = readdirSync('src/core/sim').map(f => readFileSync('src/core/sim/' + f, 'utf8')).join('\n') + readFileSync('src/core/disasters.js', 'utf8'); for (const k of FX_KEYS) expect(src).toMatch(new RegExp(`fx\\??\\.${k}\\b`));
  });
  it('charges and collects ordinances per thousand residents', () => { const law = id => ORDINANCES.find(o => o.id === id); g.sim.setOrdinance('canone_banchi', true); g.sim.setOrdinance('libri_barca', true); expect(g.sim.proj.income.ordinances).toBeCloseTo(5 * law('canone_banchi').income); expect(g.sim.proj.expense.ordinances).toBeCloseTo(5 * law('libri_barca').cost); });
  it('keeps sector taxes and the general rate aligned', () => { g.sim.setTax('I', 9); expect(g.state.taxes.industries.strumenti).toBe(9); g.sim.setTax('strumenti', 18); expect(g.state.industries.strumenti.tax).toBe(18); expect(g.state.taxes.I).toBeCloseTo(9 + 9 / INDUSTRY_SECTORS.length, 0); });
  it('makes heavy tax repel a sector', () => { const a = sectorAppeal(g.sim, 'cantieri', false); g.sim.setTax('cantieri', MAX_TAX); expect(sectorAppeal(g.sim, 'cantieri', false)).toBeLessThan(a * 0.4); });
  it('moves world markets with the years', () => { expect(Object.keys(SECTOR_INFO).sort()).toEqual([...INDUSTRY_SECTORS].sort()); g.state.year = 1908; updateMarkets(g.sim); const e = g.state.industries.strumenti.demand, sails = g.state.industries.telai.demand; g.state.year = 2020; updateMarkets(g.sim); expect(g.state.industries.strumenti.demand).toBeGreaterThan(e + 0.5); expect(g.state.industries.telai.demand).toBeLessThan(sails); });
});

describe('accounts', () => {
  let g; beforeEach(() => { g = new StubGame(); g.sim.proj.income = { taxR: 1200 }; g.sim.proj.expense = { police: 600 }; });
  it('pays a twelfth each month', () => { const f = g.state.funds; closeMonth(g.sim); expect(g.state.funds).toBeCloseTo(f + 50); expect(g.state.budget.ytd.income.taxR).toBe(100); });
  it('lends by credit rating and amortises', () => { const r = g.sim.takeLoan(3000); expect(r.ok).toBe(true); expect(g.sim.takeLoan(1e9).ok).toBe(false); const l = g.state.loans[0]; for (let k = 0; k < 240 && g.state.loans.length; k++) closeMonth(g.sim); expect(l.remaining).toBeLessThan(15); });
  it('repays early', () => { g.sim.takeLoan(3000); const f = g.state.funds; expect(g.sim.repayLoan(0).ok).toBe(true); expect(g.state.funds).toBe(f - 3000); expect(g.sim.repayLoan(0).ok).toBe(false); });
  it('calls strikes in starved departments', () => { g.state.population = 5000; g.state.funding.police = 20; for (let k = 0; k < 60 && !g.state.strikes.police; k++) strikesMonth(g.sim); expect(g.state.strikes.police).toBeGreaterThan(0); g.sim.monthlyFactors(); expect(g.sim.eff.police).toBeLessThan(0.2); });
  it('sends a commissioner after a year of debt and ends the mandate later', () => { g.state.funds = -500; for (let k = 0; k < 12; k++) solvency(g.sim); expect(g.state.commissioner).toBe(true); expect(g.state.taxes.R).toBeGreaterThan(NEUTRAL_TAX); for (let k = 0; k < 24; k++) solvency(g.sim); expect(g.state.over).toBe(true); expect(g.events('gameover').length).toBe(1); });
  it('lets a recovered city dismiss the commissioner', () => { g.state.funds = -500; for (let k = 0; k < 12; k++) solvency(g.sim); g.state.funds = 100; for (let k = 0; k < 6; k++) solvency(g.sim); expect(g.state.commissioner).toBe(false); });
  it.each(Object.keys(DIFFICULTY))('starts every level without debts, with its own funds and patience (%s)', difficulty => {
    const h = new StubGame({ difficulty }), D = DIFFICULTY[difficulty]; expect(h.state.funds).toBe(D.funds); expect(h.state.loans).toEqual([]);
    h.state.funds = -500; for (let k = 1; k < D.patience[0]; k++) solvency(h.sim); expect(h.state.commissioner).toBe(false); solvency(h.sim); expect(h.state.commissioner).toBe(true);
    for (let k = D.patience[0] + 1; k < D.patience[1]; k++) solvency(h.sim); expect(h.state.over).toBeFalsy(); solvency(h.sim); expect(h.state.over).toBe(true);
  });
  it('labels every projected line', () => { g.sim.refreshBudget(); for (const k in g.sim.proj.income) expect(BUDGET_LINES.income[k]).toBeTruthy(); for (const k in g.sim.proj.expense) expect(BUDGET_LINES.expense[k]).toBeTruthy(); });
});

describe('offers and technology', () => {
  let g; beforeEach(() => { g = new StubGame({ year: 1950 }); g.state.population = 5000; for (let k = 0; k < 6; k++) g.addBuilding('RL_1', 20 + k, 20).people = 8; });
  it('brings proposals over time and applies answers', () => { for (let k = 0; k < 60 && !g.state.offers.length; k++) { g.state.totalDays += 30; offersMonth(g.sim); } const o = g.state.offers[0]; expect(o.title.length).toBeGreaterThan(4); expect(g.sim.answerOffer(o.id, false).ok).toBe(true); expect(g.state.offers).not.toContain(o); expect(g.sim.answerOffer(999, true).ok).toBe(false); });
  it('remembers promises', () => { const o = pushOffer(g.sim, 'park', { title: 't', text: 't', x: 20, y: 20, data: {} }); g.sim.answerOffer(o.id, true); expect(g.state.pledges.length).toBe(1); g.addBuilding('p_big', 22, 24); const w = g.sim.goodwill; offersMonth(g.sim); expect(g.state.pledges.length).toBe(0); expect(g.sim.goodwill).toBeGreaterThan(w); });
  it('gives nothing for mere size', () => { for (const p of [2000, 12000, 60000, 250000]) { g.state.population = p; milestonesMonth(g.sim); } expect(g.state.unlocked).toEqual([]); expect(g.state.offers).toEqual([]); expect(g.state.honours.merits).toBe(0); });
  it('announces the catalogue of the year', () => { g.state.year = BUILDINGS.pp_nuclear.year; techYear(g.sim); expect(g.events('unlock').map(u => u.what)).toContain('pp_nuclear'); });
  it('has at least one complete story per event', () => { for (const k in TEMPLATES) for (const [h, b] of TEMPLATES[k]) { expect(h.length).toBeGreaterThan(5); expect(b.length).toBeGreaterThan(10); } });
});

describe('ports and airports', () => {
  let g; beforeEach(() => { g = new StubGame({ size: 64 }); g.addBuilding('pp_coal', 2, 2); });
  const run = () => { for (let k = 0; k < 60; k++) { g.sim.recomputeUtilities(); g.sim.drain(g.sim.traffic.begin()); g.sim.special.grow(); } g.sim.recomputeUtilities(); g.sim.special.power(g.sim); };
  it('refuses an airport that is too small', () => { g.zone(8, 7, 2, 10, 4); g.road(6, 1, 12, 1); g.wire(6, 2, 6, 2); run(); expect(g.sim.airPower).toBe(0); });
  it('builds a working airport on enough land', () => { g.zone(8, 7, 2, 18, 9); g.road(6, 1, 19, 1); g.wire(6, 2, 6, 2); run(); expect(g.sim.airPower).toBeGreaterThanOrEqual(6); });
  it('builds docks on the sea front', () => { for (let x = 0; x < 64; x++) for (let y = 12; y < 20; y++) g.world.water[y * 64 + x] = 1; g.zone(7, 6, 7, 18, 11); g.road(6, 6, 18, 6); g.wire(5, 6, 5, 8); g.wire(5, 5, 5, 6); run(); expect(g.sim.portPower).toBeGreaterThan(3); });
});
