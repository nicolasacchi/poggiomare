// One meaningful call for every command of country: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
import { withFields } from '../country-town.js';
export default t => {
  /** A street brings the farmers; people are only written in the book, for the price of the feasts. */
  const on = async () => { const g = t.game(); withFields(g); await t.ok('build', { tool: 'road', x0: 6, y0: 54, x1: 40, y1: 54 }); g.runDays(2); g.state.population = 3000; };
  return {
    country: [{}, d => { expect(d).toMatchObject({ on: true, land: { land: 'aperta', water: { setting: 1, name: 'normale' } }, town: { feasts: { percent: 100 } } }); expect(d.land.fields).toBeGreaterThan(20); expect(d.land.crops.reduce((a, q) => a + q.tiles, 0)).toBe(d.land.fields); expect(d.town.calendar.length).toBeGreaterThan(5); }, on],
    set_country: [{ land: 'tutelata', feasts: 130 }, d => { expect(d).toMatchObject({ changed: ['land', 'feasts'], land: 'tutelata', feasts: 130, team: 60 }); expect(d.more_a_year).toBeGreaterThan(0); expect(t.game().state.country).toMatchObject({ land: 'tutelata', feasts: 130 }); }, on],
  };
};
