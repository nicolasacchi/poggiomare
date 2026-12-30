// Who governs has a name; half way through a term one slip speaks of promises; the polls say how far they can be trusted.
import { describe, it, expect, beforeEach } from 'vitest';
import { mayorName, called } from '../src/ui/mayor.js';
import { midTerm, pollWords, HALF, HALF_FOR } from '../src/ui/life/politics.js';
import { sanitizeSettings } from '../src/ui/store.js';
import { promiseText } from '../src/core/life/politics-measures.js';

describe('the name of the mayor', () => {
  it('«Sindaco» is not a name: another is offered, the same for the same land', () => { const one = mayorName({ account: 'Sindaco', seed: 42 }); expect(one).toMatch(/^\S+ \S+$/); expect(one).not.toMatch(/sindaco/i); expect(mayorName({ account: 'Sindaco 2', seed: 42 })).toBe(one); expect(mayorName({ seed: 43 })).not.toBe(one); });
  it('who founded a city before there was a name to give is «il sindaco» in a sentence', () => { expect([called('Sindaco'), called('Sindaco', true), called('Sindaco 2', true), called('Palmira Vallelunga', true)]).toEqual(['il sindaco', 'Il sindaco', 'Il sindaco', 'Palmira Vallelunga']); });
  it('the name of the last city first, then the one of the server', () => { expect(mayorName({ used: 'Ombretta Salino', account: 'Teo' })).toBe('Ombretta Salino'); expect(mayorName({ used: '', account: ' Teo ' })).toBe('Teo'); });
  it('is kept with the preferences, cleaned', () => { expect(sanitizeSettings({ mayor: `  Ada\u0000 Neri${'x'.repeat(60)}` }).mayor.length).toBeLessThanOrEqual(32); expect(sanitizeSettings({ mayor: 7 }).mayor).toBe(''); });
});
describe('half of a term', () => {
  let v; const kept = { text: promiseText({ metric: 'approval', op: '>=', value: 60 }), state: 'open', done: true }, missing = { ...kept, done: false };
  beforeEach(() => { v = { on: true, next: { days: HALF - 10 }, can_promise: true, promises: [], city_reasons: ['Rifiuti per strada', 'Tasse troppo alte', 'Traffico'] }; });
  it('names promises, and what the town talks about', () => { expect(midTerm(v, true)).toMatchObject({ action: 'Prometti', text: expect.stringMatching(/promessa mantenuta porta voti.*rifiuti per strada e tasse troppo alte\.$/) }); });
  it('says how the ones already made are going', () => { v.promises = [missing]; expect(midTerm(v, true).text).toContain('è ancora da mantenere'); v.promises = [kept, missing, missing]; expect(midTerm(v, true).text).toMatch(/3 promesse, oggi una sarebbe mantenuta\.$/); });
  it('at no other time, and only to who governs', () => { expect(midTerm(v, false)).toBeNull(); for (const days of [HALF + 1, HALF - HALF_FOR, 100]) { v.next.days = days; expect(midTerm(v, true), days).toBeNull(); } });
});
describe('how far a poll can be trusted', () => {
  let v; const race = (a, b, more = {}) => pollWords({ ...v, candidates: [{ name: 'Ada', governs: true, poll: a }, { name: 'Baldo', poll: b }, { name: 'Igino', poll: null }], ...more });
  beforeEach(() => { v = { margin: 3, promises: [] }; });
  it('ten points are an advantage, five are not', () => { expect(race(50, 40)).toMatch(/^Chi governa è avanti di 10 punti su Baldo\. .*di 6 punti\.$/); expect(race(38, 48)).toMatch(/^Baldo è avanti di 10 punti/); expect(race(45, 40)).toMatch(/testa a testa: 5 punti/); expect(race(45, 45)).toMatch(/testa a testa\./); });
  it('who governs and is third reads how far away the first is, not only the second', () => { v.candidates = [{ name: 'Sindaco', governs: true, poll: 8 }, { name: 'Gualtiero', poll: 64 }, { name: 'Baldo', poll: 18 }]; expect(pollWords(v)).toBe('Gualtiero è avanti di 46 punti su Baldo, e di 56 su chi governa. I sondaggi possono sbagliare: la distanza da chi governa può cambiare di 6 punti.'); });
  it('promises are judged on the day of the vote: the poll does not know them', () => { expect(race(50, 40, { promises: [{ state: 'open', done: false }] })).toMatch(/non contano ancora le promesse.*la tua non sarebbe mantenuta\.$/); expect(race(50, 40, { promises: [{ state: 'open', done: true }, { state: 'open', done: true }, { state: 'dropped' }] })).toMatch(/2 su 2 sarebbero mantenute\.$/); });
  it('nobody else in the race, nothing to say', () => { expect(pollWords({ ...v, candidates: [{ name: 'Ada', poll: 100 }] })).toBe(''); });
});
