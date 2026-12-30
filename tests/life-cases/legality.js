// One meaningful call for every command of legality: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
import { founded } from '../../src/core/life/desk.js';
export default t => {
  const on = () => { founded(t.game(), ['legality']); t.game().state.legality.grip = { '1_1': 62 }; };
  return {
    legality: [{}, d => { expect(d).toMatchObject({ controls: 'normali', tender: 'equa', unlicensed: { houses: 0 }, badly_done: [], openings: [] }); expect(d.blackmail.squares).toMatchObject([{ square: '1_1', percent: 62 }]); }, on],
    set_legality: [{ controls: 'fitti', safe: true }, d => { expect(d).toMatchObject({ done: true, controls: 'fitti', safe: true, was: { controls: 'normali' } }); expect(t.game().state.legality).toMatchObject({ controls: 'fitti', safe: true, tender: 'equa' }); }, on],
  };
};
