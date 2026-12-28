// What the council means for a page: whose tools, what waits for an answer, what is said to whom. The windows themselves are tried by scripts/ui_council.mjs.
import { describe, it, expect, beforeAll } from 'vitest';
import { DEPT_IDS, DEPARTMENTS } from '../src/core/council/departments.js';
import { GROUPS, toolsOf } from '../src/ui/catalogue.js';
import { inCompany, seatsOf, deptIfForeign, foldGroups, splitTools, purse, titleOf, sortProposals, priceText, spotOf, ageText, deciders, outcome, newsText, faces, initial, lines, lastOf, florins, keyProblem, doorOf, commandLines, untilText } from '../src/ui/council/logic.js';

const seatsFor = map => Object.fromEntries(DEPT_IDS.map(d => [d, map[d] ? { id: map[d], name: map[d].toUpperCase() } : { id: 'anna', name: 'ANNA', free: true }]));
const prop = (id, o = {}) => ({ id, rev: 1, by: { id: 'ivo', name: 'Ivo' }, from: 'strade', to: 'acqua', needs: ['acqua'], given: [], command: 'build', input: { tool: 'pipe', x0: 2, y0: 4, x1: 6, y1: 4 }, cost: 120, yearly: 0, text: 'Tubi', day: 10, ...o });

describe('the council on the page', () => {
  let people, list, log;
  beforeAll(() => {
    people = { seats: seatsFor({ strade: 'ivo', acqua: 'bea' }), members: [{ id: 'anna', name: 'Anna', mayor: true }, { id: 'ivo', name: 'Ivo' }, { id: 'bea', name: 'Bea' }], here: [{ id: 'anna', name: 'Anna' }, { id: 'bea', name: 'Bea', x: 3, y: 4 }], clock: { pauses: [{ id: 'bea', name: 'Bea' }] }, books: {}, agents: [] };
    list = [prop(3), prop(1, { by: { id: 'bea', name: 'Bea' }, to: 'strade', needs: ['strade'] }), prop(2, { needs: ['strade', 'acqua'], given: ['acqua'] })];
    log = [{ seq: 1, kind: 'work', by: 'Ivo', who: 'ivo', text: 'Strada' }, { seq: 2, kind: 'work', by: 'Vento', who: 'k7', agent: true, text: 'Tubo', why: 'mancava' }, { seq: 3, kind: 'news', text: 'Pioggia' }, { seq: 4, kind: 'note', by: 'Bea', who: 'bea', text: 'Ciao' }, { seq: 5, kind: 'council', by: 'BEA', who: 'bea', text: 'Proposta rifiutata: Tubi', why: 'troppo cari' }];
  });

  describe('company', () => {
    it('is not there for one person', () => { expect(inCompany({ members: [{}] })).toBe(false); expect(inCompany(undefined)).toBe(false); });
    it('is there for two people, or for a program', () => { expect(inCompany(people)).toBe(true); expect(inCompany({ members: [{}], agents: [{}] })).toBe(true); });
    it('lists those present first, without us, with who paused', () => { const f = faces(people, 'anna'); expect(f.map(p => p.id)).toEqual(['bea', 'ivo']); expect(f[0]).toMatchObject({ here: true, paused: true, dept: 'acqua', x: 3, y: 4 }); expect(f[1]).toMatchObject({ here: false, paused: false, dept: 'strade' }); });
    it('takes the initial of any name', () => { expect(initial('élodie')).toBe('É'); expect(initial('')).toBe('?'); });
  });

  describe('drawers', () => {
    it('are all ours when alone', () => { expect(foldGroups(GROUPS, null)).toEqual({ own: GROUPS, rest: [] }); expect(deptIfForeign('road', null)).toBeNull(); });
    it('never lose or repeat a tool, whoever holds what', () => { for (const d of DEPT_IDS) { const { own, rest } = foldGroups(GROUPS, [d]); expect([...own, ...rest]).toHaveLength(GROUPS.length); for (const g of GROUPS) { const all = toolsOf(g), s = splitTools(all, [d]); expect([...s.own, ...s.rest.flatMap(r => r.tools)].map(t => t.id).sort()).toEqual(all.map(t => t.id).sort()); expect(s.rest.some(r => r.dept === d)).toBe(false); } } });
    it('keep the tools of everybody for everybody', () => { for (const t of ['query', 'sign', 'bulldoze']) expect(deptIfForeign(t, [])).toBeNull(); });
    it('fold the drawers with nothing of ours', () => { const { own, rest } = foldGroups(GROUPS, ['strade']); expect(own.map(g => g.id)).toContain('transport'); expect(rest.map(g => g.id)).toContain('water'); });
  });

  describe('money', () => {
    it('counts the month without ceilings', () => expect(purse(['strade', 'acqua'], { strade: { spent: 100 }, acqua: { spent: 50 } })).toMatchObject({ share: null, tight: false }));
    it('uses what the gate counts against the ceiling', () => { const p = purse(['strade'], { strade: { spent: 100, ceiling: 1000, left: 100 } }); expect(p.share).toBeCloseTo(0.9); expect(p.tight).toBe(true); expect(p.text).toMatch(/900.*1\.000/); });
    it('names the department nearest to its ceiling', () => expect(purse(['strade', 'acqua'], { strade: { spent: 0, ceiling: 100, left: 90 }, acqua: { spent: 0, ceiling: 100, left: 20 } }).text).toContain(DEPARTMENTS.acqua.name));
    it('says a ceiling of zero is full', () => expect(purse(['strade'], { strade: { spent: 0, ceiling: 0, left: 0 } }).share).toBe(1));
    it('reads florins as written', () => { expect(florins('ƒ 1.500')).toBe(1500); expect(florins('')).toBeNull(); expect(florins('0')).toBe(0); expect(florins('molti')).toBeUndefined(); expect(florins('-3')).toBeUndefined(); });
    it('tells the price now and every year', () => { expect(priceText({ cost: 0, yearly: 0 })).toBe('Gratis'); expect(priceText({ cost: 100, yearly: 20 })).toMatch(/100.*poi.*20.*anno/); expect(priceText({ cost: 0, yearly: -20 })).toContain('risparmiati'); });
    it('names what we hold', () => { expect(titleOf([])).toBe('Nessun settore'); expect(titleOf(['strade'])).toBe(DEPARTMENTS.strade.name); expect(titleOf(DEPT_IDS)).toBe('Tutti i settori'); });
  });

  describe('proposals', () => {
    it('are for whoever still has to say yes, oldest first', () => { const s = sortProposals(list, 'ivo', seatsOf(people, 'ivo')); expect(s.ask.map(p => p.id)).toEqual([1, 2]); expect(s.own.map(p => p.id)).toEqual([3]); });
    it('are of the others for who has no part in them', () => expect(sortProposals(list, 'anna', ['piano']).other).toHaveLength(3));
    it('stand in the middle of what they draw', () => { expect(spotOf(prop(1))).toEqual({ x: 4, y: 4 }); expect(spotOf(prop(1, { command: 'batch', input: { jobs: [{ tool: 'road', points: [[1, 1], [2, 1], [3, 1]] }] } }))).toEqual({ x: 2, y: 1 }); expect(spotOf(prop(1, { command: 'set_tax', input: { key: 'x', percent: 3 } }))).toBeNull(); });
    it('say how long they waited and when they end', () => { expect(ageText({ day: 10 }, 10)).toBe('Di oggi'); expect(ageText({ day: 10 }, 60)).toBe('Da 50 giorni, scade fra 10 giorni'); });
    it('say who decides', () => expect(deciders(list[2], people)).toBe(`${DEPARTMENTS.strade.name} (IVO)`));
    it('are announced one by one or by number', () => { expect(newsText([])).toBeNull(); expect(newsText([list[0]])).toBe('Ivo propone: Tubi'); expect(newsText(list)).toMatch(/^3 proposte/); });
  });

  describe('the answer', () => {
    it('reaches only the author', () => expect(outcome({ state: 'done', by: { id: 'ivo' }, text: 'Tubi' }, 'bea')).toBeNull());
    it('carries the reason of a no', () => expect(outcome({ state: 'rejected', by: { id: 'ivo' }, text: 'Tubi', who: { id: 'bea', name: 'BEA' } }, 'ivo', log).text).toBe('BEA ha detto no a «Tubi»: troppo cari'));
    it('is told for yes, failure and end', () => { for (const state of ['done', 'failed', 'expired']) expect(outcome({ state, by: { id: 'ivo' }, text: 'Tubi', who: { id: 'bea', name: 'BEA' } }, 'ivo').text).toContain('Tubi'); expect(outcome({ state: 'withdrawn', by: { id: 'ivo' }, text: 'Tubi' }, 'ivo')).toBeNull(); });
  });

  describe('the register', () => {
    it('starts from what people and programs did, newest first', () => expect(lines(log).map(e => e.seq)).toEqual([5, 4, 2, 1]));
    it('has the messages, and everything', () => { expect(lines(log, 'say').map(e => e.seq)).toEqual([5, 4]); expect(lines(log, 'all')).toHaveLength(5); });
    it('finds the last work of a program', () => { expect(lastOf(log, 7).seq).toBe(2); expect(lastOf(log, 8)).toBeNull(); });
  });

  describe('keys', () => {
    it('need a department, and a ceiling to act', () => { expect(keyProblem({ depts: [], mode: 'guarda', ceiling: null })).toBeTruthy(); expect(keyProblem({ depts: ['acqua'], mode: 'agisce', ceiling: null })).toMatch(/tetto/); expect(keyProblem({ depts: ['acqua'], mode: 'propone', ceiling: undefined })).toMatch(/numero/); expect(keyProblem({ depts: ['acqua'], mode: 'agisce', ceiling: 0 })).toBeNull(); });
    it('are never part of a command line', () => { const c = commandLines('http://127.0.0.1:8081'); expect(Object.values(c).join(' ')).not.toMatch(/pgm_|--key(?!-)/); expect(c.status).toContain('--server http://127.0.0.1:8081'); });
    it('say where the door is, without guessing an address', () => { expect(doorOf(null, false)).toBeNull(); expect(doorOf({ port: 8081 }, false)).toBe('http://127.0.0.1:8081'); expect(doorOf({ port: 8081 }, true)).toContain('INDIRIZZO-IN-CASA'); });
    it('say when they end', () => { expect(untilText(0, 1)).toBe('scaduta'); expect(untilText(864e5 * 7, 0)).toBe('scade fra 7 giorni'); });
  });
});
