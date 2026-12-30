// What the windows of political life and of the challenge work out by themselves, and what the advisors say: no page is needed for it.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { barred, fresh } from '../src/core/life/politics.js';
import { politicsProblems, politicsTips, race } from '../src/core/life/politics-advice.js';
import { reach } from '../src/ui/life/politics-bound.js';
import { areaLine, reasons, script } from '../src/ui/life/politics-night.js';
import { reminder, weights } from '../src/ui/life/politics.js';
import { initials, INKS, inkOf, span } from '../src/ui/life/politics-parts.js';
import { daysLeft, monthNow, monthsBack, pinWords, resultOf } from '../src/ui/life/challenge.js';
import { speech, TRAITS } from '../src/core/life/politics-words.js';
import { ISSUES } from '../src/core/sim/approval.js';
import { town } from './life-town.js';

const sum = l => l.reduce((a, b) => a + b, 0);
describe('the evening of the vote', () => {
  const night = { won: 0, runners: [{ name: 'Anna' }, { name: 'Bruno' }, { name: 'Carla' }], areas: [{ name: 'Centro', votes: [500, 100, 20], why: ['taxes', 'jobs'] }, { name: 'Nord', votes: [40, 300, 10], why: ['noise'] }, { name: 'Sud', votes: [120, 118, 5], why: [] }, { name: 'Est', votes: [0, 0, 0] }] }; let s; beforeEach(() => { s = script(night); });
  it('every area closes once, and the last total is the true one', () => { expect(s.map(q => q.area).sort()).toEqual([0, 1, 2, 3]); expect(s.at(-1).run).toEqual([660, 518, 35]); expect(s.at(-1).total).toBe(1213); });
  it('stays open as long as it can: the easy win comes last', () => { expect(s.at(-1).area).toBe(0); });
  it('an area is told by who took it; a near thing is called so; nobody voting is no error', () => { const N = ['Anna', 'Bruno', 'Carla']; expect(areaLine(night.areas[1], N).text).toBe('Nord: Bruno, 86%'); expect(areaLine(night.areas[2], N).text).toBe('Sud: per un soffio Anna, 49%'); expect(areaLine(night.areas[3], N).p).toBe(0); });
  it('the reasons are those of the places that said no', () => { const a = reasons(night, 0); expect(a).toHaveLength(3); expect(reasons({ areas: [] }, 0)).toEqual([]); expect(a[0]).toBe(reasons({ areas: [night.areas[1]] }, 0)[0]); });
});
describe('what is bound', () => {
  it('a range is cut where the first no is', () => { expect(reach(v => (v > 9 ? 'no' : null), { min: 0, max: 20 })).toMatchObject({ lo: 0, hi: 9, why: 'no' }); expect(reach(() => null, { min: 0, max: 20 })).toMatchObject({ lo: 0, hi: 20, why: null }); });
  it('when nothing is allowed there is still a range', () => { const r = reach(() => 'no', { min: 0, max: 5 }); expect(Number.isFinite(r.lo) && Number.isFinite(r.hi)).toBe(true); expect(r.why).toBe('no'); });
});
describe('reminders and weights', () => {
  const v = (more = {}) => ({ on: true, groups: [], next: { days: 900 }, candidates: [1, 2], ...more });
  it('silence when there is nothing to do', () => { expect(reminder({ on: false }, true)).toBeNull(); expect(reminder(v(), true)).toBeNull(); expect(reminder(v({ groups: [{ state: 'open', promised: true, days: 9 }] }), true)).toBeNull(); });
  it('a committee first, then the vote', () => { const g = [{ state: 'open', days: 20 }], near = { next: { days: 100 } }; expect(reminder(v({ groups: g, ...near }), true)).toMatchObject({ tab: 'groups', bad: true }); expect(reminder(v({ groups: g, ...near }), false)).toMatchObject({ tab: 'vote' }); });
  it('what weighs less than half a point is not told', () => { expect(weights({ kept: 0.2, asked: 0, broken: -7, still: 0, long_in_office: -0.4 })).toEqual([[-7, 'Parola non mantenuta']]); });
  it('names that begin alike have different seals', () => { const n = ['Anna Bruni', 'Andrea Berti', 'Aldo Balli', 'A']; expect(new Set(initials(n)).size).toBe(4); expect(inkOf(n, 'Andrea Berti')).toBe(INKS[1]); expect(INKS).toContain(inkOf(n, 'nessuno')); expect([span(1), span(45), span(720)]).toEqual(['1 giorno', '2 mesi', '2 anni']); });
});
describe('advisors and problems', () => {
  let base, g, said; const say = (...a) => said.push(a), list = () => { const l = []; politicsProblems(g, (...a) => l.push(a), l); return l; };
  beforeAll(() => { const t = town(); t.state.sandbox = false; t.runDays(35); base = JSON.stringify(t.save()); }, 60000);
  beforeEach(() => { said = []; g = Game.load(JSON.parse(base)); g.state.politics = { ...fresh(g.state), seq: 5, next: g.state.totalDays + 300 }; });
  it('nothing without political life', () => { delete g.state.politics; politicsTips(g, say, { conti: 'a', terra: 'b' }); expect(said).toEqual([]); expect(list()).toEqual([]); });
  it('a committee waiting is said, with the command that settles it', () => { g.state.taxes.R = 14; g.state.politics.groups = [{ id: 9, name: 'Comitato delle scale', cause: 'taxes', at: { x: 5, y: 5 }, ask: { kind: 'tax', key: 'R', op: 'max', value: 9 }, signs: 200, until: g.state.totalDays + 100, state: 'open' }]; politicsTips(g, say, { conti: 'a', terra: 'b' }); expect(said.some(q => /aspetta una risposta/.test(q[3]))).toBe(true); const p = list().find(q => q[0] === 'group_9'); expect(p[4]().filter(Boolean)[0]).toMatchObject({ command: 'set_tax', input: { key: 'R', percent: 9 } }); });
  it('a remedy that the vote forbids is not suggested', () => { g.state.politics.binds = [{ id: 1, by: 'Anna', kind: 'tax', key: 'R', op: 'max', value: 9, until: g.state.totalDays + 300, from: 'win' }]; expect(barred(g, 'set_tax', { key: 'R', percent: 12 })).toBeTruthy(); const out = [{ fixes: () => [{ command: 'set_tax', input: { key: 'R', percent: 12 } }, { command: 'set_tax', input: { key: 'R', percent: 8 } }] }]; politicsProblems(g, () => {}, out); expect(out[0].fixes().map(q => q.input.percent)).toEqual([8]); });
  it('the race is told only when there is one', () => { expect(race({ candidates: [{ governs: true, poll: 40 }] })).toBeNull(); expect(race({ candidates: [{ governs: true, poll: null }, { poll: 3 }] })).toBeNull(); expect(race({ candidates: [{ governs: true, poll: 40 }, { name: 'a', poll: 20 }, { name: 'b', poll: 39 }] }).best.name).toBe('b'); });
  it('the API lists the same problems', async () => { g.state.politics.still = 14; const r = await new CityApi(g).call('problems', {}); expect(r.ok).toBe(true); });
});
describe('what a rival says', () => {
  let s; const say = (about, guest) => speech({ id: 2, name: 'Lamberto Falegnami', trait: Object.keys(TRAITS)[0], about, place: 'Nord' }, s, guest).about; beforeAll(() => { const g = town(); g.runDays(35); s = g.state; s.poll = { ...s.poll, issues: Object.keys(ISSUES).map(id => ({ id })) }; }, 60000);
  it('never a figure that is not there', () => { for (const id of Object.keys(ISSUES)) for (const guest of [false, true]) { const t = say(id, guest); expect(t.length).toBeGreaterThan(10); expect(t, id).not.toMatch(/NaN|undefined|null|\b0 (carichi|MW|unità|servizi)/); } });
  it('nothing left on the street, no number', () => { s.waste = { ...s.waste, uncollected: 0 }; expect(say('waste')).not.toMatch(/\d/); s.waste.uncollected = 231; expect(say('waste')).toMatch(/231/); });
  it('a stranger hears the subject, not the accounts of the city', () => { s.waste.uncollected = 231; for (const id of ['taxes', 'waste', 'power', 'water', 'jobs', 'commute']) expect(say(id, true), id).not.toMatch(/\d/); });
});
describe('the page of the challenge', () => {
  it('the month is that of the server, in UTC', () => { expect(monthNow(new Date('2027-01-31T23:59:59Z'))).toBe('2027-01'); expect(daysLeft('2026-12', Date.parse('2026-12-29T10:00:00Z'))).toBe(3); expect(daysLeft('2026-12', Date.parse('2027-02-01'))).toBe(0); });
  it('past months, never before the first', () => { expect(monthsBack('2027-02')).toEqual(['2027-02', '2027-01', '2026-12']); expect(monthsBack('2030-06')).toHaveLength(24); expect(monthsBack('2026-10')).toEqual(['2026-10']); });
  it('a result only when it is over', () => { expect(resultOf(null)).toBeFalsy(); expect(resultOf({ month: '2027-01' })).toBeFalsy(); expect(resultOf({ month: '2027-01', version: 2, attempt: 2, late: true, done: { score: 9, won: false, day: 90 } })).toMatchObject({ score: 9, who: 'people', attempt: 2, late: true }); });
});

describe('the challenge in a pin', () => {
  let v; beforeEach(() => { v = { goal: { op: '<=', shown: '9%', target: '11%', reached: true, need: 15500 }, too_few: 'x', score: 120, left: '4 anni' }; });
  it('says which way is good, and that it is the figure of today', () => { v.goal.shown = '26%'; v.goal.reached = false; expect(pinWords(v, true)).toBe('Sfida: oggi 26%, al massimo 11%. 120 punti, 4 anni'); v.goal.op = '>='; expect(pinWords(v, true)).toContain('almeno 11%'); });
  it('gives no figure before the first month is counted', () => { v.goal.shown = '0%'; expect(pinWords(v, false)).toBe('Sfida: al massimo 11%. 120 punti, 4 anni'); });
  it('does not look won when the people are not enough', () => { expect(pinWords(v, true)).toContain('9%, ma servono 15.500 abitanti'); delete v.too_few; expect(pinWords(v, true)).toContain('oggi 9%, al massimo 11%'); });
  it('is short on a phone, and says the end', () => { expect(pinWords(v, false, true)).toBe('Al massimo 11%'); v.done = {}; expect(pinWords(v, true)).toBe('Sfida finita: 120 punti'); });
});
