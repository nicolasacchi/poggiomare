// The pin about the rubbish: in time, one alone, and with something to do even where no ground is left.
import { describe, it, expect, beforeEach } from 'vitest';
import { rubbish, otherWays, SOON, HEAPS } from '../src/ui/rubbish.js';
import { roomMonths, landfillMonths } from '../src/core/sim/waste.js';
import { BUILDINGS, ORDINANCES } from '../src/core/catalog.js';
import { whyCity } from '../src/ui/why.js';
import { World } from '../src/core/world.js';
import { createInitialState } from '../src/core/sim/state.js';

const EACH = BUILDINGS.g_landfill.waste, ROOM = EACH * 210;
let world, W, state, g;
/** Landfills filled so far, with the town making `made` tonnes a month. */
const dumps = (fills, made, more = {}) => {
  world.buildings.clear(); fills.forEach((fill, k) => world.buildings.set(k + 1, { id: k + 1, type: 'g_landfill', x: 0, y: 0, w: 4, h: 4, fill })); const open = fills.filter(f => f < 1).length;
  Object.assign(W, { produced: made, dumped: Math.min(made, open * EACH), capacity: open * EACH, storage: fills.length * ROOM, stored: fills.reduce((a, f) => a + f * ROOM, 0), uncollected: Math.max(0, made - open * EACH), ...more });
};
beforeEach(() => { world = new World(32); state = createInitialState({ year: 1960 }); W = state.waste; state.population = 9000; state.totalDays = 4000; g = { state, world, sim: null }; });

describe('months left', () => {
  it('one landfill: as many as it takes to fill it', () => { dumps([.5], 100); expect(roomMonths(world, W)).toBeCloseTo(ROOM / 2 / 100); expect(roomMonths(world, W)).toBeCloseTo(landfillMonths(W)); });
  it('the first that closes counts, when the others cannot do without it', () => { dumps([.95, .1], 200); expect(roomMonths(world, W)).toBeCloseTo(ROOM * .05 / 100); expect(landfillMonths(W)).toBeGreaterThan(100); });
  it('and does not count when they can', () => { dumps([.95, .1], 100); expect(roomMonths(world, W)).toBe(landfillMonths(W)); });
  it('nothing thrown away, nothing to count', () => { dumps([.5], 0); expect(roomMonths(world, W)).toBeNull(); });
});
describe('what the pin says', () => {
  const at = months => { dumps([1 - months * 100 / ROOM], 100); return rubbish(g)?.title; };
  it('nothing while there is time', () => { expect(at(SOON + 1)).toBeUndefined(); });
  it('two years, a year, a few months: before any sack lies in the street', () => { expect([22, 12, 3].map(at)).toEqual(['Discariche piene fra due anni', 'Discariche piene fra un anno', 'Discariche piene fra pochi mesi']); expect(W.uncollected).toBe(0); });
  it('full, with sacks in the street', () => { dumps([1, 1], 90); expect(rubbish(g)).toMatchObject({ state: 'bad', title: 'Le discariche sono piene' }); });
  it('room that is too small, before and after', () => { dumps([.1], EACH * .97); expect(rubbish(g).title).toBe('Posto per i rifiuti quasi finito'); dumps([.1], EACH + HEAPS + 1); expect(rubbish(g).title).toBe('Troppi rifiuti da raccogliere'); });
  it('no landfill at all', () => { dumps([], HEAPS + 1); expect(rubbish(g).title).toBe('Nessun posto per i rifiuti'); });
  it('a few sacks, or a handful of people, are not worth a pin', () => { dumps([], HEAPS - 1); expect(rubbish(g)).toBeNull(); dumps([], 90); state.population = 120; expect(rubbish(g)).toBeNull(); });
  it('a village in its first year is left in peace', () => { dumps([], 90); state.population = 456; state.totalDays = 30; expect(rubbish(g)).toBeNull(); state.totalDays = 360; expect(rubbish(g)).not.toBeNull(); });
});
describe('one voice about the rubbish', () => {
  const ids = () => whyCity(g).items.map(q => q.id);
  beforeEach(() => { state.approval = 30; state.poll = { issues: [{ id: 'waste', label: 'Rifiuti per strada' }] }; });
  it('the list of what blocks the town says it once, with the tool', () => { dumps([1], 90); expect(ids()).toContain('waste'); expect(ids()).not.toContain('mood'); expect(whyCity(g).items.find(q => q.id === 'waste')).toMatchObject({ state: 'warn', act: { tool: 'b_g_landfill' } }); });
  it('another complaint is still heard', () => { state.poll.issues[0] = { id: 'crime', label: 'Criminalità' }; dumps([1], 90); expect(ids()).toEqual(expect.arrayContaining(['waste', 'mood'])); });
});
describe('where there is no ground', () => {
  const law = ORDINANCES.find(o => o.id === 'vuoto_rendere');
  it('plants with their price, a neighbour by name, the ordinance', () => { state.year = Math.max(1980, law.year); const l = otherWays(state, { quotes: ['Pietralba', 'Altro'], sites: ['g_recycle'] }); expect(l.map(w => w.go.tool || w.go.panel)).toEqual(['b_g_recycle', 'neighbors', 'ordinances']); expect(l[1].text).toContain('Pietralba'); expect(l[0].text).toMatch(/centro di riciclo \(ƒ/); });
  it('nothing that is not there yet, or is already done', () => { state.year = law.year - 1; expect(otherWays(state)).toEqual([]); state.year = law.year; state.ordinances[law.id] = true; expect(otherWays(state)).toEqual([]); });
});
