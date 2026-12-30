// One meaningful call for every command of margins: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
import { founded } from '../../src/core/life/desk.js';
export default t => {
  const on = () => { founded(t.game(), ['margins']); Object.assign(t.game().state.margins, { street: 41, beds: 28, sum: { out: 13, strain: .08, nursery: .5, left: 9, homes: { free: 38, asked: 120 } } }); };
  return {
    margins: [{}, d => { expect(d).toMatchObject({ aid: 'normale', without_home: 41, beds: 28, sleeping_outside: 13, nursery_percent: 50, municipal: { free: 38, waiting: 120 } }); expect(Object.keys(d.aids)).toEqual(['minimo', 'normale', 'largo']); }, on],
    set_margins: [{ aid: 'largo' }, d => { expect(d).toMatchObject({ done: true, aid: 'largo', was: { aid: 'normale' } }); expect(t.game().state.margins.aid).toBe('largo'); }, on],
  };
};
