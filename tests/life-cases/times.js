// One meaningful call for every command of times: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
export default t => {
  const on = () => { t.game().setLife('times', true); };
  return {
    times: [{}, d => { expect(d.business.season).toBe('up'); expect(d.protection).toMatchObject({ level: 40, can_reach: 50 }); expect(d.emergency).toBeNull(); expect(JSON.stringify(d)).not.toMatch(/next/); }, on],
    set_protection: [{ level: 60 }, d => { expect(d).toMatchObject({ level: 60, can_reach: 50 }); expect(d.note).toMatch(/si ferma a 50/); expect(t.game().state.times.ready).toBe(60); }, on],
  };
};
