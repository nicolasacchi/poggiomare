// Who sees what of «Regole e controlli» in a shared city (docs/vita/H-legalita.md, 7): the bytes that go to a visitor, to who has no office, to the head of a department, to the mayor and to their programs.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { City } from '../server/city.mjs';
import { CityStream } from '../src/net/city-stream.js';
import { mayorOf } from '../src/core/life/legality.js';
import { councilReport } from '../src/core/advisors.js';
import { picture } from '../src/core/life/film.js';
import { people, gift, ask } from './gente-town.js';
vi.setConfig({ testTimeout: 240000, hookTimeout: 240000 });

// what is dark, written with figures found nowhere else in the city
const COST = 71717, GAIN = 818181, OLD = 616161, WHO = 'Teodolinda Vecchi', OFFER = 929292, DARK = new RegExp([COST, GAIN, OLD, OFFER, WHO, '"flaw"', '"traces"', '"shield"', '"bound":', '"how":"ribasso"'].join('|'));
const anna = { id: 'anna', name: 'Anna', role: 'mayor' }, bea = { id: 'bea', name: 'Bea', role: 'member' }, leo = { id: 'leo', name: 'Leo', role: 'member' }, eva = { id: 'eva', name: 'Eva', role: 'member' }, ivo = { id: 'ivo', name: 'Ivo', role: 'visitor' };
const key = (id, by, depts, mode = 'agisce') => ({ id, name: `Robo ${id}`, by, depts, mode, ceiling: 5000 }), robot = id => ({ id: `k${id}`, name: `Robo ${id}`, role: 'key', key: id });
const META = { owner: 'anna', ownerName: 'Anna', members: { bea: { name: 'Bea' }, leo: { name: 'Leo' }, eva: { name: 'Eva' } }, seats: { servizi: 'bea', strade: 'leo' }, ceilings: {}, keys: [key('s', 'anna', ['sindaco']), key('c', 'bea', ['servizi']), key('v', 'anna', ['verde'])], ceiling: 3 };
let g, sick, road, hidden, city, now = 0, out = [], error;
const order = async (actor, name, input = {}, more = {}) => { let r; city.order({ actor, name, input, ...more, reply: q => { r = q; } }); for (let k = 0; k < 40000 && !r; k++) { now += 25; await city.turn(5, now); } return r; }, step = async ms => { for (const end = now + ms; now < end;) { now += 10; await city.turn(1, now); } };
/** What reached one line: its own messages and those cast to its group. */
const heard = who => out.filter(m => (m.line !== undefined ? m.line === who.line : m.lines ? m.lines.includes(who.line) : m.group === undefined || m.group === 'all' || m.group === (who.role === 'visitor' ? 'visitors' : 'members'))).map(m => m.text ?? JSON.stringify(m)).join('\n');

beforeAll(async () => {
  g = people(['margins', 'legality']); sick = gift(g, 's_hospital'); road = gift(g, 't_bus'); hidden = gift(g, 's_college'); const s = g.state, L = s.legality, t = s.totalDays, of = (b, more) => ({ id: b.id, type: b.type, born: b.builtDay, at: { x: b.x, y: b.y }, day: t - 400, how: 'ribasso', cost: COST, ...more }), known = (b, dept) => ({ id: b.id, at: { x: b.x, y: b.y }, dept, price: 7373, day: t - 40 });
  s.settings.disasters = false; s.settings.autoBudget = true; L.works = [of(sick, { flaw: 40, known: t - 40 }), of(road, { flaw: 40, known: t - 40 }), of(hidden, { flaw: 55 })]; L.known = [known(sick, 'servizi'), known(road, 'strade')]; L.grip = { '1_1': 63, '2_2': 41 }; L.shield = { '2_2': t + 900 };
  L.traces = [{ day: t - 700, gain: OLD, by: WHO }, { day: t - 100, gain: GAIN, by: mayorOf(s) || 'anna' }]; L.sum = { k: .34, grip: .5, leak: 90, houses: 0, slopes: 0, waiting: 0 }; ask(g, 'favour', { data: { gain: OFFER } });
  error = vi.spyOn(console, 'error').mockImplementation(() => {}); city = new City({ id: 'c1', game: g, meta: structuredClone(META), out: m => out.push(m), clock: () => now });
  [anna, bea, leo, eva, ivo].forEach((who, k) => { who.line = k + 1; city.join({ line: k + 1, who, role: who.role, tab: `scheda${k}` }); city.hear({ t: 'seen', line: k + 1 }); }); await step(400); for (const who of [anna, bea, leo, eva, ivo]) city.hear({ t: 'ask', line: who.line, n: who.line, q: 'matters' }); city.game.runDays(3); city.touch(); await step(2600);
}); afterAll(() => { city?.dispose(); error?.mockRestore(); });

describe('what is sent without being asked', () => {
  it('nothing dark goes to any line, whoever is behind it', () => { for (const who of [bea, leo, eva, ivo]) expect(heard(who), who.name).not.toMatch(DARK); expect(out.length).toBeGreaterThan(5); });
  it('the page of the mayor gets no more than the others, but for the letter on his desk', () => { const t = out.filter(m => m.text && !/"t":"answer"/.test(m.text)).map(m => m.text).join('\n'); expect(t).not.toMatch(DARK); });
  it('a visitor does not even know how strong the blackmail is, on the mean', () => { const t = JSON.stringify(new CityStream(g, { epoch: 'e', audience: 'visitors' }).whole()), m = JSON.stringify(new CityStream(g, { epoch: 'e' }).whole()); expect(t).not.toMatch(/"leak"|"grip"/); expect(m).toMatch(/"leak"/); for (const q of [t, m]) { expect(q).not.toMatch(DARK); expect(q).not.toMatch(/"grip":\{/); expect(q).not.toMatch(/"known":\[/); } });
  it('the letter is «private» for all the others', () => { for (const who of [bea, leo, eva]) { expect(heard(who)).toMatch(/private/); expect(heard(who)).not.toMatch(/favour|riservata per|Una ditta di costruzioni/); } });
});

describe('what is answered to who asks', () => {
  const read = async who => { const all = []; for (const [n, i] of [['legality', {}], ['legality', { square: '1_1' }], ['status', {}], ['problems', {}], ['matters', {}], ['events', {}], ['advisors', {}], ['margins', {}], ['map', { layers: ['legality'] }], ['building', { x: sick.x - g.world.ox, y: sick.y - g.world.oy }], ['tile', { x: hidden.x - g.world.ox, y: hidden.y - g.world.oy }], ['budget', {}]]) all.push([n, await order(who, n, i)]); return all; }, data = (all, n, k = 0) => all.filter(q => q[0] === n)[k][1].data;
  let mayor, health, roads, none, prog, helper, green, guest; beforeAll(async () => { mayor = await read(anna); health = await read(bea); roads = await read(leo); none = await read(eva); prog = await read(robot('s')); helper = await read(robot('c')); green = await read(robot('v')); guest = await read(ivo); });
  it('the mayor: all the bad works found, the map of the grip, the favours of this term; not those of before', () => { const d = data(mayor, 'legality'); expect(d.badly_done.map(q => q.building).sort()).toEqual([sick.id, road.id].sort()); expect(d.blackmail.squares.map(q => q.square)).toEqual(['1_1', '2_2']); expect(d.favours.map(f => f.gain)).toEqual([GAIN]); expect(JSON.stringify(mayor)).not.toMatch(new RegExp(`${OLD}|${WHO}|${COST}|"flaw"`)); });
  it('the head of a department: its own bad works; the grip only for services and for the plan', () => { expect(data(health, 'legality').badly_done.map(q => q.building)).toEqual([sick.id]); expect(data(health, 'legality').blackmail.squares.length).toBe(2); expect(data(roads, 'legality').badly_done.map(q => q.building)).toEqual([road.id]); expect(data(roads, 'legality').blackmail.squares).toBeUndefined(); expect(data(roads, 'legality', 1).blackmail_percent).toBeUndefined(); for (const q of [health, roads]) { expect(JSON.stringify(q)).not.toMatch(DARK); expect(data(q, 'legality').favours).toBeUndefined(); } });
  it('a member without an office: that there is blackmail, not where; not that a work is bad', () => { const d = data(none, 'legality'); expect(d.badly_done).toBeUndefined(); expect(d.blackmail).toMatchObject({ mean_percent: expect.any(Number) }); expect(d.blackmail.squares).toBeUndefined(); expect(d.favours).toBeUndefined(); expect(JSON.stringify(none)).not.toMatch(DARK); expect(JSON.stringify(none)).not.toMatch(/7373|fatto male/); });
  it('a program has the eyes of its key', () => { expect(data(prog, 'legality').favours.map(f => f.gain)).toEqual([GAIN]); expect(data(helper, 'legality').badly_done.map(q => q.building)).toEqual([sick.id]); for (const q of [helper, green]) expect(JSON.stringify(q)).not.toMatch(DARK); expect(data(green, 'legality').blackmail.squares).toBeUndefined(); });
  it('a visitor asks nothing at all', () => { for (const [n, r] of guest) expect(r.ok, n).toBe(false); expect(JSON.stringify(guest)).not.toMatch(DARK); });
  it('nobody is told of a flaw that nobody has found', () => { for (const q of [mayor, health, roads, none, prog, helper, green]) expect(data(q, 'legality').badly_done?.map(b => b.building) ?? []).not.toContain(hidden.id); });
  it('with the accounts of the works open to all, everybody reads the bad ones, and still not the hidden', async () => { expect((await order(anna, 'set_legality', { books: true })).ok).toBe(true); const r = await order(eva, 'legality'), d = r.data; await order(anna, 'set_legality', { books: false }); expect(d.books).toBe(true); expect(r.ok, JSON.stringify(r)).toBe(true); expect(d.badly_done.map(q => q.building).sort()).toEqual([sick.id, road.id].sort()); });
});

describe('the rest', () => {
  it('a refusal says nothing of it', async () => { for (const who of [eva, leo, robot('v')]) for (const [n, i] of [['set_legality', { controls: 'fitti' }], ['answer_matter', { id: g.state.desk.open.id, choice: 'yes' }], ['legality', { square: 'x' }], ['set_legality', {}]]) { const r = await order(who, n, i, { why: 'Prova' }); expect(r.ok, n).toBe(false); expect(JSON.stringify(r)).not.toMatch(DARK); } });
  it('nor the logbook, the list of events, the advisors or the log of the server', () => { expect(JSON.stringify(city.journal.list)).not.toMatch(DARK); expect(JSON.stringify(g.state.log ?? g.state.events ?? [])).not.toMatch(DARK); expect(JSON.stringify(councilReport(g))).not.toMatch(/7373|fatto male|favore/); expect(JSON.stringify(error.mock.calls)).not.toMatch(DARK); });
  it('accepting is not told: neither the choice nor the price', async () => { const id = g.state.desk.open.id; out.length = 0; expect((await order(anna, 'answer_matter', { id, choice: 'yes' })).ok).toBe(true); await step(2600); for (const who of [bea, eva, ivo]) expect(heard(who)).not.toMatch(DARK); expect(JSON.stringify([await order(eva, 'matters'), await order(eva, 'events')])).not.toMatch(/favour|Accetta/); expect(JSON.stringify(city.journal.list)).not.toMatch(/favour|Accetta/); });
  it('nor the film of the city', () => { expect(Buffer.from(picture(g)).toString('latin1')).not.toMatch(DARK); });
  it('the save holds it all, for whoever founded the city', () => { expect(JSON.stringify(g.save())).toMatch(DARK); });
});
