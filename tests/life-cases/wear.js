// One meaningful call for every command of wear: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
import { buildDemoCity } from '../../src/core/demo.js';
export default t => {
  const lived = async () => { const g = t.game(); buildDemoCity(g); g.setLife('wear', true); g.state.funds = 50000; await t.ok('advance', { days: 31 }); };
  return {
    upkeep: [{}, d => { expect(d.condition.strade).toBeGreaterThan(30); expect(d.settings.strade).toBe('normale'); expect(d.next_ten_years.rimanda.streets_after).toBeLessThan(d.next_ten_years.previeni.streets_after); expect(d.worst.length).toBeGreaterThan(0); }, lived],
    set_upkeep: [{ kind: 'strade', policy: 'previeni' }, d => { expect(d.settings).toMatchObject({ strade: 'previeni', acqua: 'normale' }); expect(t.game().state.wear.policy.strade).toBe('previeni'); }, lived],
    set_streets: [{ streets: 'calma', kerbs: 'residenti' }, d => { expect(d).toMatchObject({ streets: 'calma', kerbs: 'residenti' }); expect(t.game().state.wear.streets).toBe('calma'); }, lived],
  };
};
