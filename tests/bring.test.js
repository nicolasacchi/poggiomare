// Old browser cities on their way to the server: how they are grouped, when they count as arrived, and that nothing is ever written in the old archive.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { groupSaves, stateOf, readMarks, gzip, bringOne, bringGroup } from '../src/ui/bring.js';

const row = (key, id, saved, name = key) => ({ key, id, saved, meta: { name } }), store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
/** A server that gives the answers of a list, in order, and keeps what it received. */
const server = (...answers) => ({ got: [], async bring(gz) { this.got.push(JSON.parse(gunzipSync(Buffer.from(gz)))); return answers.length > 1 ? answers.shift() : answers[0]; } });
const yes = (digest, more) => ({ ok: true, data: { id: 'c1', name: 'Prova', digest, ...more } }), no = (code, wait) => ({ ok: false, error: { code, text: code, wait } });

describe('città del browser', () => {
  let list, groups, slept; beforeEach(() => { list = [row('b', 'b1', 5), row('a', 'a1', 10), row('a', 'a3', 30, 'Nuovo nome'), row('a', 'a2', 20)]; groups = groupSaves(list); slept = []; });
  it('raggruppa i salvataggi e mette prima il più recente', () => { expect(groups.map(g => [g.key, g.name, g.newest.id, g.older.map(o => o.id)])).toEqual([['a', 'Nuovo nome', 'a3', ['a2', 'a1']], ['b', 'b', 'b1', []]]); });
  it('sa se è nuova, portata o andata avanti dopo', () => { expect(stateOf(groups[0], {})).toBe('new'); expect(stateOf(groups[0], { a: { saved: 30 } })).toBe('done'); expect(stateOf(groups[0], { a: { saved: 20 } })).toBe('later'); });
  it('un registro rovinato vale come vuoto', () => { for (const t of ['{', '[]', 'null', '3']) expect(readMarks({ getItem: () => t })).toEqual({}); });
  it('il pacco si riapre uguale', async () => { expect(gunzipSync(Buffer.from(await gzip('àè ƒ 12'))).toString()).toBe('àè ƒ 12'); });

  describe('una città', () => {
    let data, opts; beforeEach(() => { data = { state: { name: 'Prova' }, world: [1, 2] }; opts = { digest: async () => 'd1', sleep: async ms => void slept.push(ms) }; });
    it('arriva quando le due impronte sono uguali', async () => { const s = server(yes('d1')); expect(await bringOne(s, data, opts)).toMatchObject({ ok: true, known: false, card: { id: 'c1' } }); expect(s.got).toEqual([data]); });
    it('non conta come arrivata se le impronte sono diverse', async () => { expect(await bringOne(server(yes('altro')), data, opts)).toMatchObject({ ok: false, code: 'digest' }); });
    it('riconosce quella già portata', async () => { expect((await bringOne(server(yes('d1', { known: true })), data, opts)).known).toBe(true); });
    it('aspetta il suo turno quando il server lo chiede', async () => { expect((await bringOne(server(no('slow', 90000), no('slow', 700), yes('d1')), data, opts)).ok).toBe(true); expect(slept).toEqual([30000, 700]); });
    it('smette dopo un po’', async () => { const s = server(no('slow', 5)); expect(await bringOne(s, data, { ...opts, patience: 2 })).toMatchObject({ ok: false, code: 'slow' }); expect(s.got).toHaveLength(3); });
    it('non manda ciò che qui non si legge', async () => { const s = server(yes('d1')); expect(await bringOne(s, data, { ...opts, digest: async () => { throw new Error('rotto'); } })).toMatchObject({ code: 'broken' }); expect(s.got).toHaveLength(0); });
  });
  describe('un gruppo di salvataggi', () => {
    let marks, opts, asked; beforeEach(() => { marks = store(); asked = []; opts = { store: marks, digest: async d => d.state.name, sleep: async () => {}, read: async id => { asked.push(id); return id === 'a2' ? undefined : { state: { name: 'd1' } }; } }; });
    it('porta il più recente e lo segna', async () => { const r = await bringGroup(server(yes('d1')), groups[0], opts); expect(r).toHaveLength(1); expect(asked).toEqual(['a3']); expect(readMarks(marks)).toEqual({ a: { saved: 30, city: 'c1' } }); expect(stateOf(groups[0], readMarks(marks))).toBe('done'); });
    it('a richiesta anche i vecchi, e uno rovinato non ferma gli altri', async () => { const r = await bringGroup(server(yes('d1')), groups[0], { ...opts, all: true }); expect(r.map(q => [q.save.id, q.ok])).toEqual([['a3', true], ['a2', false], ['a1', true]]); });
    it('senza server si ferma e non segna nulla', async () => { const s = server(no('away')); const r = await bringGroup(s, groups[0], { ...opts, all: true }); expect(r).toHaveLength(1); expect(s.got).toHaveLength(1); expect(readMarks(marks)).toEqual({}); });
  });
});
