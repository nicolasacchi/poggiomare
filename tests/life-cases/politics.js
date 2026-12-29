// One meaningful call for every command of politics: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
import { fresh } from '../../src/core/life/politics.js';

export default t => {
  const p = () => t.game().state.politics, on = (more = {}) => { t.game().state.politics = { ...fresh(t.game().state), ...more }; }, group = { id: 4, name: 'Comitato di prova', cause: 'taxes', signs: 40, until: 100, at: { x: 12, y: 57 }, ask: { kind: 'tax', key: 'R', value: 8 }, state: 'open' };
  return {
    politics: [{}, d => { expect(d).toMatchObject({ on: true, next: { days: 1440 }, candidates: [], can_promise: true }); expect(d.measures.find(m => m.metric === 'population')).toMatchObject({ today: 0, op: '>=', serious_from: 200 }); }, () => on()],
    set_politics: [{ on: true }, d => { expect(d.politics.next.days).toBe(1440); expect(p()).toMatchObject({ on: true, next: 1440 }); }],
    make_promise: [{ metric: 'population', op: '>=', value: 5000 }, d => { expect(d.promised).toContain('5.000'); expect(p().promises).toMatchObject([{ metric: 'population', value: 5000, state: 'open', due: 1440 }]); }, () => on()],
    drop_promise: [{ id: 3 }, () => expect(p().promises[0].state).toBe('dropped'), () => on({ seq: 9, promises: [{ id: 3, metric: 'population', op: '>=', value: 900, due: 1440, state: 'open' }] })],
    answer_group: [{ id: 4, accept: true }, d => { expect(d.answered).toBe('yes'); expect(p().groups[0]).toMatchObject({ yes: true, state: 'open', until: 360 }); }, () => on({ seq: 9, groups: [group] })],
    call_referendum: [{ kind: 'tax', key: 'R', value: 8 }, d => { expect(d.votes_in_days).toBe(60); expect(p().questions).toMatchObject([{ kind: 'tax', op: 'max', value: 8, by: 'mayor', day: 60 }]); expect(t.game().state.funds).toBe(20880); }, () => on()],
    stand: [{ plan: [{ kind: 'tax', key: 'R', op: 'max', value: 9 }] }, () => expect(p().runners).toMatchObject([{ name: 'prova', who: 'prova', plan: [{ value: 9 }] }]), () => on()],
    stand_down: [{}, () => expect(p().runners).toEqual([]), async () => { on(); await t.ok('stand', { plan: [{ kind: 'law', key: 'mense', op: 'is', value: 1 }] }); }],
  };
};
