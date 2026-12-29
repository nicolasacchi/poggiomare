// The desk in a shared city (docs/VITA2.md, 2 and 5): who answers, what the others read, what happens while nobody is there. With six systems made for the test.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { City } from '../server/city.mjs';
import { cleanAlone, PRESENT } from '../server/clock.mjs';
import * as desk from '../src/core/life/desk.js';
import { SYSTEMS } from '../src/core/life/index.js';
import { town, plain } from './life-town.js';
import { knobs, told, calm } from './desk-systems.js';

vi.mock('../src/core/life/times.js', async f => (await import('./desk-systems.js')).fake('times', f));
vi.mock('../src/core/life/wear.js', async f => (await import('./desk-systems.js')).fake('wear', f));
vi.mock('../src/core/life/margins.js', async f => (await import('./desk-systems.js')).fake('margins', f));
vi.mock('../src/core/life/legality.js', async f => (await import('./desk-systems.js')).fake('legality', f));
vi.mock('../src/core/life/country.js', async f => (await import('./desk-systems.js')).fake('country', f));
vi.mock('../src/core/life/vocation.js', async f => (await import('./desk-systems.js')).fake('vocation', f));
vi.setConfig({ testTimeout: 60000, hookTimeout: 60000 });

const anna = { id: 'anna', name: 'Anna', role: 'mayor' }, bea = { id: 'bea', name: 'Bea', role: 'member' }, ivo = { id: 'ivo', name: 'Ivo', role: 'visitor' }, META = { owner: 'anna', ownerName: 'Anna', members: { bea: { name: 'Bea' } }, seats: { acqua: 'bea' }, ceilings: {}, keys: [], ceiling: 3 };
let base, city, now, out; beforeAll(() => { const g = town(); g.state.totalDays += 3600; g.state.settings.disasters = false; g.state.settings.autoBudget = true; desk.founded(g, SYSTEMS); for (const k in g.state.desk.since) g.state.desk.since[k] = 0; base = plain(g.save()); });
const start = alone => { now = 0; out = []; city = new City({ id: 'c1', game: Game.load(structuredClone(base)), meta: { ...structuredClone(META), alone: cleanAlone(alone) }, out: m => out.push(m), clock: () => now }); };
const order = async (actor, name, input, more = {}) => { let r; city.order({ actor, name, input, ...more, reply: q => { r = q; } }); for (let k = 0; k < 20000 && !r; k++) { now += 25; await city.turn(5, now); } return r; };
const step = async ms => { for (const end = now + ms; now < end;) { now += 10; await city.turn(1, now); } }, got = t => out.filter(m => m.text).map(m => JSON.parse(m.text)).filter(m => m.t === t), look = (line = 1, who = anna) => { city.join({ line, who, role: who.role, tab: `scheda${line}` }); city.hear({ t: 'seen', line }); };
const lay = kind => { desk.put(city.game.sim, { kind }); city.game.state.totalDays++; desk.daily(city.game.sim); return city.game.state.desk.open.id; };
beforeEach(() => { calm(); start(null); }); afterEach(() => city.dispose());

describe('who answers', () => {
  it('the department of the question; the others propose it', async () => { const id = lay('drought'); expect((await order(anna, 'answer_matter', { id, choice: 'no' })).error).toMatchObject({ may_propose: true }); expect(await order(bea, 'answer_matter', { id, choice: 'yes' })).toMatchObject({ ok: true }); expect(told).toEqual([['drought', 'yes', false]]); expect(city.game.state.desk.past.at(-1).who).toBe('Bea'); });
  it('a proposal that is accepted answers the question', async () => { const id = lay('drought'), { data } = await order(anna, 'answer_matter', { id, choice: 'yes' }, { propose: true }); expect(data.proposal).toBeTruthy(); expect((await order(bea, 'answer_proposal', { id: data.proposal, yes: true })).ok).toBe(true); expect(told).toEqual([['drought', 'yes', false]]); });
  it('a private one is read by the mayor alone, and nobody can propose anything about it', async () => { const id = lay('favour'), r = await order(bea, 'matters', {}); expect(r.data.open).toMatchObject({ private: true }); const all = [r]; for (const more of [{}, { propose: true }]) all.push(await order(bea, 'answer_matter', { id, choice: 'yes' }, more)); expect(all.slice(1).every(q => !q.ok)).toBe(true); expect(JSON.stringify(all)).not.toMatch(/favour/i); expect(city.props.list.size).toBe(0); expect((await order(anna, 'matters', {})).data.open.title).toBe('Titolo favour'); expect((await order(anna, 'answer_matter', { id, choice: 'no' })).ok).toBe(true); });
  it('the switches are of who founded the city', async () => { expect((await order(bea, 'set_life', { system: 'wear', on: false })).ok).toBe(false); expect((await order(anna, 'set_life', { system: 'wear', on: false })).ok).toBe(true); expect(city.game.state.wear).toBeUndefined(); });
  it('the page asks for the card and each gets what he may read; a visitor nothing', async () => { lay('favour'); [anna, bea, ivo].forEach((q, k) => look(k + 1, q)); await step(300); out.length = 0; for (const line of [1, 2, 3]) city.hear({ t: 'ask', line, n: line, q: 'matters' }); await step(300); const [a, b, c] = [1, 2, 3].map(n => got('answer').find(m => m.n === n)); expect(a.data.open.title).toBe('Titolo favour'); expect(b.data.open.private).toBe(true); expect(c.ok).toBe(false); });
  it('no line sends the name of a private question to who may not know it, or the desk to a visitor', async () => { [bea, ivo].forEach((q, k) => look(k + 1, q)); await step(300); lay('favour'); city.touch(); await step(2500); const t = JSON.stringify(out); expect(t).not.toMatch(/favour/i); expect(t).toContain('private'); });
});

describe('programs', () => {
  const key = (id, mode, depts) => ({ id, name: `Robo ${id}`, by: 'anna', depts, mode, ceiling: 5000 }), robot = id => ({ id: `k${id}`, name: `Robo ${id}`, role: 'key', key: id }), why = { why: 'Segreto scoperto' };
  beforeEach(() => { city.setMeta({ ...structuredClone(META), keys: [key('p', 'propone', ['sindaco', 'acqua']), key('a', 'agisce', ['sindaco']), key('v', 'agisce', ['verde']), key('g', 'guarda', ['sindaco'])] }); });
  it('of the mayor: the one that may only propose cannot, or everybody would read the choice and its price', async () => { const id = lay('favour'); for (const more of [{}, { propose: true }]) for (const choice of ['yes', 'no']) expect((await order(robot('p'), 'answer_matter', { id, choice }, { ...why, ...more })).error.code).toBe('not_allowed'); expect((await order(anna, 'answer_matter', { id, choice: 'yes' }, { propose: true })).ok).toBe(false); expect((await order(robot('g'), 'answer_matter', { id, choice: 'yes' }, why)).ok).toBe(false); expect(city.props.list.size).toBe(0); expect(told).toEqual([]); });
  it('the one that may act answers for the mayor, and its reason stays off the logbook', async () => { const id = lay('favour'); expect((await order(robot('v'), 'matters', {})).data.open.private).toBe(true); expect((await order(robot('v'), 'answer_matter', { id, choice: 'yes' }, why)).ok).toBe(false); expect(await order(robot('a'), 'answer_matter', { id, choice: 'yes' }, why)).toMatchObject({ ok: true }); expect(told).toEqual([['favour', 'yes', false]]); const read = JSON.stringify([await order(bea, 'events', {}), await order(bea, 'matters', {}), await order(robot('v'), 'matters', {})]); expect(read).not.toMatch(/favour|Segreto/i); expect(city.journal.list.at(-1)).toMatchObject({ kind: 'life', actor: 'Robo a', agent: true }); });
  it('an open question is proposed as any other command', async () => { const id = lay('drought'); expect((await order(robot('v'), 'answer_matter', { id, choice: 'yes' }, why)).ok).toBe(false); expect(told).toEqual([]); });
  it('who agrees lends his right for that command only', async () => { const { data } = await order(bea, 'set_tax', { key: 'R', percent: 8 }, { propose: true }); expect((await order(anna, 'answer_proposal', { id: data.proposal, yes: true })).ok).toBe(true); expect(city.voice(bea).guard.holds?.has('sindaco') ?? false).toBe(false); });
});

describe('while nobody is there', () => {
  const away = async alone => { start(alone); look(); await step(200); city.leave(1); await step(PRESENT + 500); };
  it('a choice stops nobody; what is better soon stops the calendar, if the brake is on', async () => { await away({ mode: 'sempre', speed: 1, brake: true }); lay('drains'); await step(300); expect(city.time.stopped).toBe(null); city.game.state.desk.last -= 60; delete city.game.state.desk.open; lay('drought'); await step(300); expect(city.time.stopped).toBe('scelta'); });
  it('without the brake it goes as the card said, and who comes back reads it first', async () => { await away({ mode: 'sempre', speed: 3, brake: false }); knobs.wear = { summary: () => 'Il ponte vecchio si è consumato.' }; lay('drought'); city.game.state.desk.open.until = city.game.state.totalDays + 1; await step(6000); look(); await step(500); const back = got('people').find(m => m.back)?.back; expect(back.life[0]).toBe('Titolo drought: nessuno ha risposto. Resta tutto com’è.'); expect(back.life).toContain('Il ponte vecchio si è consumato.'); });
});
