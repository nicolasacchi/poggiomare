// One meaningful call for every command of heritage: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
export default t => {
  let b; const old = () => { b = t.game().addBuilding('RL_1', 12, 57, { level: 2, free: true }); b.builtDay = -50 * 360; };
  return {
    heritage: [{ limit: 5 }, d => expect(d).toMatchObject({ in_use: false, old_buildings: 1, buildings: [{ age: 50, state: 'antico' }] }), old], protect_building: [() => ({ building: b.id, protect: true }), d => { expect(d.protected).toBe(true); expect(b.guard).toBe(1); }, old],
    restore_building: [() => ({ building: b.id }), d => { expect(d.cost).toBeGreaterThan(0); expect(b.decay).toBe(0); }, () => { old(); b.decay = 70; }], set_heritage_fund: [{ percent: 120 }, d => { expect(d.fund).toBe(120); expect(t.game().state.heritage.fund).toBe(120); }],
  };
};
