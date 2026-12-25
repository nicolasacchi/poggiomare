// Regressions found by playing whole cities: stability, ceilings, neighbours, vacancies, special zones, words.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { buildDemoCity, SCENARIOS, METRICS } from '../src/core/scenarios.js';
import { ORDINANCES } from '../src/core/catalog.js';
import { ZONE, NET } from '../src/core/constants.js';
import { BUDGET_LINES } from '../src/core/sim/economy.js';
import { demandTask } from '../src/core/sim/demand.js';
import { seaTask } from '../src/core/sim/honours.js';
import { powerTask } from '../src/core/sim/power.js';
import { waterTask } from '../src/core/sim/water.js';
import { councilReport } from '../src/core/advisors.js';
import { StubGame } from './sim_stub.js';
import { LEVERS, pull, baseCity } from '../scripts/sim_policy.mjs';
import { playScenario } from '../scripts/sim_scenarios.mjs';

const city = (opts = {}) => { const g = Game.create({ seed: 42, size: 'medium', year: 2000, terrain: {}, ...opts }); g.state.settings.disasters = false; buildDemoCity(g); return g; };
const sectorOf = b => b.type[0];

describe('a ready-made city', () => {
  let g, start, news, copy;
  beforeAll(() => {
    g = city(); start = { pop: g.state.population, commute: g.state.averages.commute, traffic: g.state.averages.traffic, value: g.state.averages.value, limit: g.state.caps.R.limit, power: g.state.power.unserved, water: g.state.water.shortage, waste: g.state.waste.capacity / g.state.waste.produced };
    g.runDays(360); news = g.state.news.map(a => a.headline + ' ' + a.body);
    copy = Game.load(JSON.parse(JSON.stringify(g.save()))); g.runDays(10); copy.runDays(10);
  }, 120000);
  it('opens with live maps, traffic and ceilings', () => { expect(start.value).toBeGreaterThan(40); expect(start.traffic).toBeGreaterThan(1); expect(start.commute).toBeGreaterThan(5); expect(start.limit).toBeGreaterThan(start.pop); });
  it('is wired, watered and swept', () => { expect(start.power).toBeLessThan(20); expect(start.water).toBeLessThan(0.05); expect(start.waste).toBeGreaterThan(1); });
  it('keeps its residents for a year without being touched', () => { expect(g.state.population / start.pop).toBeGreaterThan(0.93); expect(g.state.population / start.pop).toBeLessThan(1.35); expect(g.sim.abandonRate).toBeLessThan(0.05); });
  it('reports average traffic and commute', () => { expect(g.state.averages.traffic).toBeGreaterThan(0); expect(g.state.averages.commute).toBeCloseTo(g.state.transport.avgCommute, 5); });
  it('does not celebrate sizes it had from the start', () => { expect(news.filter(t => /(Siamo in|Quota) (500|1\.000|2\.500|5\.000|10\.000)\b/.test(t))).toEqual([]); });
  it('goes on identically after a reload', () => { expect(copy.state.population).toBe(g.state.population); expect(copy.state.funds).toBe(g.state.funds); });
});

describe('utilities after an edit', () => {
  let g, w, before, sliced, whole;
  const picture = () => [...w.powered, ...w.watered].join('');
  beforeAll(() => {
    g = city({ size: 'small', seed: 5 }); w = g.world; before = picture(); const n = w.size;
    for (let i = 0; i < n * n; i++) if (w.net[i] & 4 && i % 3 === 0) w.net[i] &= ~4;           // cut a third of the wires
    g.sim.requestUtilities(); let k = 0; while (!g.sim.pumpUtilities(0) && k++ < 5000); sliced = { map: picture(), turns: k };
    g.sim.grid.ready = false; g.sim.grid.cond.fill(0); g.sim.mains.ready = false; g.sim.mains.cond.fill(0); g.sim.recomputeUtilities(); whole = picture();
  }, 60000);
  it('reaches the same result in slices, from cache or from scratch', () => { expect(sliced.turns).toBeGreaterThan(3); expect(sliced.map).not.toBe(before); expect(sliced.map).toBe(whole); });
});

describe('the work of a day', () => {
  let turns, tiles;
  beforeAll(() => {
    const g = Game.create({ size: 'large', seed: 2, year: 2000 }), sim = g.sim; buildDemoCity(g); tiles = g.world.size ** 2; const count = it => { let k = 1; while (!it.next().done) k++; return k; };
    turns = { census: count(sim.census()), sea: count(seaTask(sim)), begin: count(sim.traffic.begin()), commit: count(sim.traffic.commit()), power: count(powerTask(sim)), water: count(waterTask(sim)) };
  }, 60000);
  it('is cut in pieces small enough for a frame, whatever the size of the town', () => { for (const k of ['census', 'commit']) expect(turns[k], k).toBeGreaterThan(tiles / 2048); expect(turns.sea).toBeGreaterThanOrEqual(tiles / 4096); for (const k of ['begin', 'power', 'water']) expect(turns[k], k).toBeGreaterThan(12); });
});

describe('neighbours', () => {
  let g; const trade = side => { g.sim.findLinks(); return g.state.neighbors[side].links.trade; };
  beforeEach(() => { g = new StubGame({ size: 64 }); g.road(48, 10, 63, 10); g.line(NET.RAIL, 48, 30, 63, 30); });
  it('do not trade over a stub that serves nobody', () => { expect(trade(1)).toEqual({ road: false, rail: false }); expect(g.sim.linkCount).toBe(0); expect(g.state.neighbors[1].links.road).toBe(true); });
  describe('with a house and a station', () => {
    beforeEach(() => { g.addBuilding('RL_1', 47, 11); g.addBuilding('t_rail', 46, 30); });
    it('trade by street and by rail', () => { expect(trade(1)).toEqual({ road: true, rail: true }); expect(g.sim.linkCount).toBe(1); });
  });
});

describe('workplaces', () => {
  let save, full, empty, shut, razed, before, after, town;
  const demandWith = (change, fewer = false) => { const g = Game.load(JSON.parse(save)); for (const b of [...g.world.buildings.values()]) if (/^[CI][LH]_/.test(b.type)) { if (fewer && b.id % 3 === 0) g.removeBuilding(b.id); else change(b, g); } // with a third fewer firms there is demand to cool
     for (let k = 0; k < 10; k++) g.sim.drain(demandTask(g.sim)); return g.sim.pull; };
  beforeAll(() => {
    save = baseCity(); full = demandWith(b => { b.fill = 0.98; }, true); empty = demandWith(b => { b.fill = 0.3; }, true); shut = demandWith(b => { b.fill = 0.98; if (b.id % 12 === 0) b.abandoned = true; }); razed = demandWith((b, g) => { b.fill = 0.98; if (b.id % 12 === 0) g.removeBuilding(b.id); });
    town = Game.load(JSON.parse(save)); const T = town.sim.traffic, i = [...town.world.buildings.values()].find(b => sectorOf(b) === 'I'), at = i.y * town.world.size + i.x; before = T.labour(at); T.opened(at, 5000); after = T.labour(at);
  }, 120000);
  it('without hands cool the demand for more', () => { expect(empty.I).toBeLessThan(full.I); expect(empty.C).toBeLessThanOrEqual(full.C); });
  it('standing empty call for fewer new ones than bare land', () => { expect(shut.I).toBeLessThan(razed.I); });
  it('opened this month count at once for the next employer', () => { expect(after).toBeLessThan(before * 0.7); });
  it('follow every tax in the right direction', () => { for (const [k, d] of [['R', 'demandR'], ['C', 'demandC'], ['I', 'demandI']]) expect(pull(save, g => g.setTax(k, 14))[d]).toBeLessThan(pull(save, g => g.setTax(k, 5))[d]); });
  it('have a measured promise for every ordinance', () => { expect(Object.keys(LEVERS).sort()).toEqual(ORDINANCES.map(o => o.id).sort()); });
});

describe('land promoted to high density', () => {
  let g, low, high; const count = re => [...g.world.buildings.values()].filter(b => re.test(b.type)).length;
  beforeAll(() => {
    g = Game.load(JSON.parse(baseCity())); const w = g.world; for (let i = 0; i < w.zone.length; i++) if (w.zone[i] === ZONE.R_LOW) w.zone[i] = ZONE.R_HIGH;
    low = count(/^RL_/); high = count(/^RH_/); for (const b of w.buildings.values()) if (/^RL_/.test(b.type)) b.fill = 1; g.runDays(360);
  }, 120000);
  it('is rebuilt house by house', () => { expect(low).toBeGreaterThan(0); expect(count(/^RL_/)).toBeLessThan(low); expect(count(/^RH_/)).toBeGreaterThan(high); });
});

describe('smallest special zones the tool accepts', () => {
  let g, kinds;
  beforeAll(() => {
    g = new StubGame({ size: 64 }); const w = g.world; for (let y = 0; y < 64; y++) for (let x = 0; x < 4; x++) w.water[y * 64 + x] = 1;
    g.zone(ZONE.PORT, 4, 10, 5, 13); g.zone(ZONE.AIRPORT, 20, 10, 25, 12); g.road(6, 9, 6, 20); g.road(19, 9, 19, 20); w.powered.fill(1); g.sim.drain(g.sim.traffic.begin());
    for (let k = 0; k < 40; k++) { w.powered.fill(1); g.sim.special.grow(); } for (const b of w.buildings.values()) b.powered = true; g.sim.special.power(g.sim); kinds = new Set([...w.buildings.values()].map(b => b.type));
  });
  it('do get their quays and runways', () => { expect(kinds.has('z_pier')).toBe(true); expect(kinds.has('z_runway')).toBe(true); expect(kinds.has('z_tower')).toBe(true); });
  it('do work', () => { expect(g.sim.portPower).toBeGreaterThan(0); expect(g.sim.airPower).toBeGreaterThan(0); });
});

describe('words', () => {
  let g, texts;
  beforeAll(() => { g = new StubGame({ size: 64 }); texts = [g.sim.paper.event('thirst', { pct: 'l\'8' }), councilReport(g)]; });
  it('name every budget line', () => { for (const k of ['construction', 'living', 'admin']) expect(BUDGET_LINES.expense[k]).toMatch(/^[A-Z]/); for (const side of ['income', 'expense']) for (const k in g.sim.proj?.[side] || {}) expect(BUDGET_LINES[side][k], k).toBeTruthy(); });
  it('put the right article before a percentage', () => { expect(texts[0].body).toContain('manca l\'8% dell\'acqua'); });
  it('leave no gap in a report for an empty town', () => { expect(JSON.stringify(texts[1])).not.toMatch(/undefined|NaN|…/); });
});

describe('scenarios', () => {
  let won, idle;
  beforeAll(() => { won = playScenario('ginestra', 'good'); idle = playScenario('ginestra', 'idle'); }, 240000);
  it('can be won by a competent mayor, but not at once', () => { expect(won.status).toBe('won'); expect(won.months).toBeGreaterThan(30); });
  it('are lost by an absent one', () => { expect(idle.status).not.toBe('won'); });
  it('measure real figures only', () => { for (const s of SCENARIOS) for (const q of s.goals) { expect(METRICS[q.metric]).toBeTruthy(); expect(Number.isFinite(METRICS[q.metric].get(won.g))).toBe(true); } });
});
