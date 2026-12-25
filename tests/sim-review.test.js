// Second review: money format, neutral mood, district memory, gluts, scenario themes, the demo city.
import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { buildDemoCity, SCENARIOS, METRICS, goalLabel } from '../src/core/scenarios.js';
import { buildingDef } from '../src/core/catalog.js';
import { GREAT } from '../src/core/great.js';
import { NET, UNDER, ZONE, HAZ, START_YEARS } from '../src/core/constants.js';
import { labelPower } from '../src/core/networks.js';
import { florins } from '../src/core/sim/util.js';
import { demandTask } from '../src/core/sim/demand.js';
import { StubGame } from './sim_stub.js';
import { playScenario } from '../scripts/sim_scenarios.mjs';

const grown = g => [...g.world.buildings.values()].filter(b => buildingDef(b.type).cat === 'grow');
const share = (list, f) => list.filter(f).length / list.length;
const themes = Object.fromEntries(SCENARIOS.map(s => [s.id, s]));

describe('money in words', () => {
  it('is written like in the interface', () => { expect(florins(1613)).toBe('ƒ\u00a01.613'); expect(florins(-5)).toBe('−ƒ\u00a05'); });
  it('has the sign first in the goals too', () => { expect(goalLabel({ metric: 'funds', op: '>=', value: 5000 })).toMatch(/almeno ƒ\u00a05\.000$/); });
});

describe('the catalogue of grown buildings', () => {
  it('hands out one shared definition per type', () => { expect(buildingDef('RL_2')).toBe(buildingDef('RL_2')); expect(Object.isFrozen(buildingDef('RL_2'))).toBe(true); });
  it('knows no sizes that cannot grow, nor inherited names', () => { for (const t of ['RL_3', 'RL_0', 'XX_1', 'toString', 'constructor']) expect(buildingDef(t), t).toBeFalsy(); });
});

describe('a town without residents', () => {
  let g; beforeAll(() => { g = new StubGame({ size: 64 }); g.months(18); });
  it('keeps a neutral opinion of its mayor', () => { expect(g.state.population).toBe(0); expect(g.state.approval).toBeCloseTo(60, 0); expect(g.state.poll.issues).toEqual([]); });
});

describe('a glut of factories', () => {
  let glut, bare;
  const pull = keep => { // the same town with many works, all shut but a few, or with those few alone
    const g = Game.create({ seed: 5, size: 'small', year: 2000, terrain: {} }); g.state.settings.disasters = false; buildDemoCity(g); let k = 0;
    for (const b of grown(g).filter(b => /^I/.test(b.type))) { b.fill = 0.9; if (k++ % 4) { if (keep) b.abandoned = true; else g.removeBuilding(b.id); } }
    for (let q = 0; q < 10; q++) g.sim.drain(demandTask(g.sim)); return g.sim.pull.I;
  };
  beforeAll(() => { glut = pull(true); bare = pull(false); }, 60000);
  it('cools demand without closing the firms still open', () => { expect(glut).toBeLessThan(bare); expect(glut).toBeGreaterThanOrEqual(-0.1001); });
});

describe('scenario starts', () => {
  let games; beforeAll(() => { games = SCENARIOS.map(sc => { const g = Game.create({ scenario: sc.id }), start = g.state.population, goals = g.state.scenario.goals.map(q => q.done); g.runDays(30); return { sc, g, start, goals }; }); }, 120000);
  it('never begin already won', () => { for (const q of games) expect(q.goals.every(Boolean), q.sc.id).toBe(false); });
  it('do not lose their residents in the first month', () => { for (const q of games) expect(q.g.state.population / q.start, q.sc.id).toBeGreaterThan(0.9); });
  it('are all on the grid and the mains', () => { for (const q of games) { const B = grown(q.g); expect(share(B, b => b.powered), q.sc.id).toBeGreaterThan(0.95); expect(share(B, b => b.watered), q.sc.id).toBeGreaterThan(0.95); } });
  it('keep the crater of the story away from every building', () => {
    const { g } = games.find(q => q.sc.id === 'brontolona'), c = g.state.scenario.spot; expect(g.world.signs.some(s => s.x === c.x && s.y === c.y)).toBe(true);
    for (const b of g.world.buildings.values()) expect(Math.hypot(b.x - c.x, b.y - c.y)).toBeGreaterThanOrEqual(12);
  });
  it('carry their story through a save', () => { const { g } = games.find(q => q.sc.id === 'brontolona'), h = Game.load(JSON.parse(JSON.stringify(g.save()))); expect(h.state.scenario).toEqual(g.state.scenario); });
});

describe('scenario themes', () => {
  let generic, cleaner;
  beforeAll(() => { generic = playScenario('ginestra', 'plain'); cleaner = playScenario('ciminiere', 'good'); }, 240000);
  it('a big town alone does not revive a seaside village', () => { expect(generic.g.state.population).toBeGreaterThan(themes.ginestra.goals[0].value); expect(generic.status).toBe('lost'); expect(METRICS.seaside.get(generic.g)).toBe(0); });
  it('a mayor who replaces the coal wins with time to spare', () => { expect(cleaner.status).toBe('won'); expect(cleaner.months).toBeLessThan(themes.ciminiere.years * 12 * 0.7); expect(METRICS.coalPlants.get(cleaner.g)).toBe(0); });
});

describe('a state grant', () => {
  let g, before; beforeAll(() => { g = Game.create({ scenario: 'orizzonte' }); before = g.state.funds; g.state.population = 60000; g.sim.game.state.population = 60000; });
  it('is paid once', async () => {
    const { monthlyScenario } = await import('../src/core/scenarios.js'); monthlyScenario(g); monthlyScenario(g);
    expect(g.state.funds - before).toBe(themes.orizzonte.grants[0].funds); expect(g.state.unlocked).toEqual(expect.arrayContaining(Object.keys(GREAT))); expect(g.state.scenario.given).toEqual([0]);
  });
});

describe('the demo city', () => {
  const kinds = g => new Set([...g.world.buildings.values()].map(b => b.type));
  let full, info, all;
  beforeAll(() => {
    full = Game.create({ size: 'large', seed: 7, year: 2008 }); info = buildDemoCity(full); full.runDays(30);
    all = START_YEARS.flatMap(year => [['small', 21], ['medium', 11]].map(([size, seed]) => { const g = Game.create({ size, seed, year }); buildDemoCity(g); return { g, name: `${size} ${seed} ${year}` }; }));
  }, 180000);
  it('shows every kind of transport', () => {
    const w = full.world, k = kinds(full); for (const bit of ['ROAD', 'TRAM', 'BIKE', 'RAIL', 'HIGHWAY', 'RAMP', 'BRIDGE', 'WIRE']) expect(w.net.some(v => v & NET[bit]), bit).toBe(true);
    expect(w.under.some(v => v & UNDER.METRO)).toBe(true); for (const t of ['t_metro', 't_rail', 't_bus', 't_ferry']) expect(k.has(t), t).toBe(true);
  });
  it('has a port, an airport, parks, landmarks and mixed power', () => {
    const k = kinds(full); expect(full.world.zone.some(z => z === ZONE.PORT)).toBe(true); expect(full.world.zone.some(z => z === ZONE.AIRPORT)).toBe(true);
    for (const t of ['z_pier', 'z_runway', 'p_zoo', 'p_arena', 'p_big', 'p_marina', 'hw_teatro', 'hw_orto', 'hw_vivaio', 'pp_wind', 'pp_solar', 'pp_nuclear', 'gw_laguna_4b', 'gw_gradoni_4a', 'gw_deriva_2']) expect(k.has(t), t).toBe(true);
  });
  it('has a pond that lies flat in the great park', () => {
    const w = full.world, n = w.size, c = info.centre, wet = []; for (let y = c.y - 24; y <= c.y + 24; y++) for (let x = c.x - 24; x <= c.x + 24; x++) if (w.inb(x, y) && w.water[y * n + x] === 2 && Math.max(Math.abs(x - info.park.x), Math.abs(y - info.park.y)) < 6) wet.push([x, y]);
    expect(wet.length).toBeGreaterThan(4); for (const [x, y] of wet) expect(w.isFlat(x, y)).toBe(true);
  });
  it('keeps its pumps out of the centre', () => { for (const b of full.world.buildings.values()) if (b.type === 'w_pump') expect(Math.hypot(b.x - info.centre.x, b.y - info.centre.y)).toBeGreaterThan(15); });
  it('has earned the lamp plaque', () => { expect(full.state.achievements).toContain('lampione'); });
  it('is one grid in every year and size', () => {
    for (const { g, name } of all) {
      const grid = labelPower(g.world), n = g.world.size, big = grid.sizes.indexOf(Math.max(...grid.sizes)); g.runDays(1);
      expect(share(grown(g), b => grid.label[b.y * n + b.x] === big), name).toBeGreaterThan(0.97); expect(g.state.power.unserved / g.state.power.demand, name).toBeLessThan(0.03); expect(share(grown(g), b => b.watered), name).toBeGreaterThan(0.94);
    }
  });
  it('leaves no rubble and no undo behind', () => { for (const { g } of all) { expect(g.world.hazard.includes(HAZ.RUBBLE)).toBe(false); expect(g.undo()?.ok ?? false).toBe(false); expect(g.state.sandbox).toBe(false); } });
});
