import { describe, it, expect, beforeEach } from 'vitest';
import { StubGame } from './sim_stub.js';
import { agePlants, plantOutput } from '../src/core/sim/power.js';
import { pumpOutput, waterTask } from '../src/core/sim/water.js';
import { wasteTask } from '../src/core/sim/waste.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { NET } from '../src/core/constants.js';

describe('electricity', () => {
  let g, plant, near, far, police;
  beforeEach(() => {
    g = new StubGame(); plant = g.addBuilding('pp_gas', 6 - BUILDINGS.pp_gas.w, 2);
    near = g.addBuilding('RH_1', 6, 3, { level: 1 }); far = g.addBuilding('RH_1', 30, 3, { level: 1 });
    police = g.addBuilding('s_police', 40, 3); g.wire(7, 3, 29, 3); g.sim.recomputeUtilities();
  });
  it('flows through wires and adjoining buildings but not across a gap', () => { expect(near.powered).toBe(true); expect(far.powered).toBe(true); expect(police.powered).toBe(false); });
  it('stops at a street until a wire crosses it', () => {
    g.world.net[3 * g.world.size + 15] = NET.ROAD; g.sim.recomputeUtilities(); expect(far.powered).toBe(false);
    g.world.net[3 * g.world.size + 15] = NET.ROAD | NET.WIRE; g.sim.recomputeUtilities(); expect(far.powered).toBe(true);
  });
  it('sheds load when short, keeping essential services lit', () => {
    g.wire(31, 3, 39, 3); for (let k = 0; k < 40; k++) g.addBuilding('s_museum', 8 + (k % 10) * 3, 6 + ((k / 10) | 0) * 3); g.wire(8, 4, 8, 5); g.sim.recomputeUtilities();
    const P = g.state.power; expect(P.demand).toBeGreaterThan(P.supply); expect(P.unserved).toBeGreaterThan(0); expect(P.demand - P.unserved).toBeLessThanOrEqual(P.supply + 0.01); expect(police.powered).toBe(true);
  });
  it('goes dark during a blackout', () => { g.state.blackoutUntil = g.state.totalDays + 5; g.sim.recomputeUtilities(); expect(near.powered).toBe(false); });
  it('follows sun and wind', () => {
    const sun = g.addBuilding('pp_solar', 50, 50), mill = g.addBuilding('pp_wind', 60, 60), w = g.state.weather; w.season = 'summer'; w.type = 'clear'; w.wind = 0.9; const a = plantOutput(g.sim, sun), m = plantOutput(g.sim, mill);
    w.type = 'storm'; w.wind = 0.05; expect(plantOutput(g.sim, sun)).toBeLessThan(a * 0.4); expect(plantOutput(g.sim, mill)).toBeLessThan(m * 0.5);
  });
  it('replaces an expired plant when allowed and affordable', () => { g.state.totalDays = (BUILDINGS.pp_gas.life + 1) * 360; const f = g.state.funds; agePlants(g.sim); expect(g.state.funds).toBe(f - BUILDINGS.pp_gas.cost); expect(g.sim.ageYears(plant)).toBe(0); });
  it('lets a neglected plant blow up', () => { g.state.settings.autoReplace = false; g.state.totalDays = Math.round(BUILDINGS.pp_gas.life * 1.24) * 360; for (let k = 0; k < 40 && g.world.buildings.has(plant.id); k++) agePlants(g.sim); expect(g.world.buildings.has(plant.id)).toBe(false); expect(g.triggered.some(t => t.type === 'fire')).toBe(true); });
  it('imports power through a contract at the border', () => {
    g.removeBuilding(plant.id); g.wire(0, 3, 5, 3); g.sim.recomputeUtilities(); expect(near.powered).toBe(false);
    const r = g.sim.signDeal(3, 'power', 'buy'); expect(r.ok).toBe(true); g.sim.recomputeUtilities(); expect(near.powered).toBe(true);
  });
});

describe('water', () => {
  let g, pump, home;
  beforeEach(() => { g = new StubGame(); g.addBuilding('pp_gas', 6 - BUILDINGS.pp_gas.w, 2); pump = g.addBuilding('w_pump', 6, 2); g.pipe(7, 2, 20, 2); home = g.addBuilding('RH_1', 20, 5); g.sim.recomputeUtilities(); g.sim.recomputeUtilities(); });
  it('reaches three tiles from a pipe and no further', () => { expect(home.watered).toBe(true); const out = g.addBuilding('RH_1', 20, 7); g.sim.recomputeUtilities(); expect(out.watered).toBe(false); });
  it('rewards pumps beside fresh water', () => { const dry = pumpOutput(g.sim, pump); g.world.water[3 * 64 + 6] = 2; g.world.water[1 * 64 + 6] = 2; expect(pumpOutput(g.sim, pump)).toBeGreaterThan(dry * 1.8); });
  it('yields less in a drought', () => { g.state.weather.wetness = 0.9; const wet = pumpOutput(g.sim, pump); g.state.weather.wetness = 0.1; expect(pumpOutput(g.sim, pump)).toBeLessThan(wet * 0.75); });
  it('stops without electricity', () => { pump.powered = false; expect(pumpOutput(g.sim, pump)).toBe(0); });
  it('stores surplus in towers and spends it in need', () => {
    const t = g.addBuilding('w_tower', 12, 3); for (let k = 0; k < 20; k++) { g.sim.recomputeUtilities(); g.sim.drain(waterTask(g.sim)); } const full = t.stored; expect(full).toBeGreaterThan(5);
    pump.powered = false; g.removeBuilding([...g.world.buildings.values()].find(b => b.type === 'pp_gas').id); g.sim.recomputeUtilities(); expect(t.stored).toBe(full); g.sim.drain(waterTask(g.sim)); expect(home.watered).toBe(true); expect(t.stored).toBeLessThan(full);
  });
});

describe('waste', () => {
  let g; const run = () => { for (const _ of wasteTask(g.sim)); };
  beforeEach(() => { g = new StubGame({ year: 1990 }); for (let k = 0; k < 20; k++) { const b = g.addBuilding('RH_2', 10 + (k % 10) * 2, 20 + ((k / 10) | 0) * 2, { level: 4 }); b.people = 500; } });
  it('piles up with no site', () => { run(); expect(g.state.waste.uncollected).toBeGreaterThan(20); expect(g.sim.wasteRatio).toBeGreaterThan(0); });
  it('fills a landfill that has street access', () => { const l = g.addBuilding('g_landfill', 40, 40); run(); expect(l.fill || 0).toBe(0); g.road(39, 39, 45, 39); run(); expect(l.fill).toBeGreaterThan(0); expect(g.state.waste.stored).toBeGreaterThan(0); });
  it('burns rubbish into power', () => { const i = g.addBuilding('g_incin', 40, 40); g.road(39, 39, 45, 39); run(); expect(i.burn).toBeGreaterThan(0); expect(plantOutput(g.sim, i)).toBeGreaterThan(0); });
  it('shrinks when empties go back to the shop', () => { run(); const p = g.state.waste.produced; g.sim.setOrdinance('vuoto_rendere', true); run(); expect(g.state.waste.produced).toBeLessThan(p * 0.75); });
});
