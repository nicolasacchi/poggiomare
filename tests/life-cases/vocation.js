// One meaningful call for every command of vocation: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
import * as desk from '../../src/core/life/desk.js';
export default t => {
  const V = () => t.game().state.vocation, on = () => { const g = t.game(); if (V() === undefined) desk.turn(g, 'vocation', true); g.runDays(31); };
  return {
    vocation: [{ vocation: 'motori' }, d => { expect(d.vocations).toHaveLength(1); expect(d.vocations[0]).toMatchObject({ id: 'motori', name: 'Motori' }); expect(d.vocations[0].why.map(w => w.force)).toEqual(['craft', 'near', 'chain', 'fame']); expect(d.vocations[0].missing.length).toBeLessThan(4); }, on],
    set_vocation: [{ vocation: 'motori', effort: 3, training: 50 }, d => { expect(d).toMatchObject({ vocation: 'motori', effort: 3, training: 50 }); expect(d.gives.length).toBeGreaterThan(10); expect(V()).toMatchObject({ goal: 'motori', effort: 3, train: 50 }); }, on],
  };
};
