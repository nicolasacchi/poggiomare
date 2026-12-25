import { describe, it, expect, beforeEach } from 'vitest';
import { StubGame } from './sim_stub.js';
import { NET, UNDER } from '../src/core/constants.js';

const month = g => { const T = g.sim.traffic; g.sim.findLinks(); g.sim.drain(T.begin()); for (let d = 0; d < 26; d++) g.sim.drain(T.daily()); g.sim.drain(T.commit()); };
describe('trips from home to work', () => {
  let g, home;
  beforeEach(() => {
    g = new StubGame({ year: 1990 }); home = g.addBuilding('RH_2', 2, 11, { level: 4 }); home.people = 500;
    for (let k = 0; k < 3; k++) { const f = g.addBuilding('IH_2', 50 + k * 2, 11, { level: 4 }); f.people = 300; }
    for (const b of g.world.buildings.values()) b.powered = true;
  });
  it('fails with no street', () => { month(g); expect(g.state.transport.failed).toBe(1); expect(home.commute).toBe(0); });
  it('crosses the town on a street and leaves traffic', () => { g.road(1, 10, 58, 10); month(g); expect(g.state.transport.failed).toBeLessThan(0.15); expect(g.world.traffic[10 * 64 + 30]).toBeGreaterThan(10); expect(g.state.transport.shares.car).toBeGreaterThan(0.5); expect(home.commute).toBeGreaterThan(0); });
  it('breaks when the street is cut', () => { g.road(1, 10, 58, 10); g.world.net[10 * 64 + 30] = 0; month(g); expect(g.state.transport.failed).toBe(1); });
  it('needs ramps to use a highway', () => {
    g.road(1, 10, 4, 10); g.road(48, 10, 58, 10); g.line(NET.HIGHWAY, 5, 10, 47, 10); month(g); expect(g.state.transport.failed).toBe(1);
    g.world.net[10 * 64 + 4] |= NET.RAMP; g.world.net[10 * 64 + 48] |= NET.RAMP; month(g); expect(g.state.transport.failed).toBeLessThan(0.2);
  });
  it.each([
    ['tram', q => q.line(NET.TRAM, 1, 9, 58, 9)],
    ['rail', q => { q.line(NET.RAIL, 1, 8, 58, 8); for (const x of [2, 52]) q.addBuilding('t_rail', x, 6).powered = true; }],
    ['metro', q => { q.under(UNDER.METRO, 3, 9, 53, 9); for (const x of [3, 53]) q.addBuilding('t_metro', x, 9).powered = true; }],
    ['bike', q => q.line(NET.BIKE, 1, 10, 58, 10)],
    ['bus', q => { for (const x of [5, 20, 35, 50]) q.addBuilding('t_bus', x, 7).powered = true; }],
    ['ferry', q => { for (let x = 6; x < 48; x++) for (const y of [10, 11, 12]) { q.world.net[y * 64 + x] = 0; q.world.water[y * 64 + x] = 1; } q.addBuilding('t_ferry', 4, 11).powered = true; q.addBuilding('t_ferry', 48, 11).powered = true; }],
  ])('people choose %s when it is there', (mode, build) => { g.road(1, 10, 58, 10); month(g); expect(g.state.transport.shares[mode] || 0).toBe(0); build(g); month(g); expect(g.state.transport.shares[mode]).toBeGreaterThan(0.04); });
  it('one ticket for everything attracts riders', () => {
    g.road(1, 10, 58, 10); for (const x of [5, 20, 35, 50]) g.addBuilding('t_bus', x, 7).powered = true; month(g); const bus = g.state.transport.shares.bus;
    g.sim.setOrdinance('biglietto_unico', true); month(g); expect(g.state.transport.shares.bus).toBeGreaterThanOrEqual(bus);
  });
  it('sends lorries to the border', () => { g.road(48, 10, 63, 10); g.sim.findLinks(); g.sim.drain(g.sim.traffic.begin()); g.sim.drain(g.sim.traffic.freight()); expect([...g.world.buildings.values()].filter(b => b.freight > 0.5).length).toBe(3); expect(g.state.neighbors[1].links.road).toBe(true); });
});
