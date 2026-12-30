// Ways around the common ground of "vita" that somebody has tried (docs/VITA.md, 1): each of these was open once, or is a door where many come and go. The features are switched on with commands that do the least.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { Game, TOOLS } from '../src/core/game.js';
import { Council } from '../src/core/council/council.js';
import { authorize, offered, payers } from '../server/gate.mjs';
import { City } from '../server/city.mjs';
import { Cities } from '../server/cities.mjs';
import { cleanAlone } from '../server/clock.mjs';
import { CityApi, journalOf } from '../src/api/index.js';
import { Traffic } from '../src/render/traffic.js';
import { town, fill, plain, street, houses } from './life-town.js';

let shoot; const run = vi.hoisted(() => l => l.map(c => ({ ...c, run: () => ({ heard: c.name }) })));
vi.mock('../src/core/life/districts.js', async load => ({ ...(await load()), ready: true }));
vi.mock('../src/core/life/lines.js', async load => { const m = await load(), routeOf = (g, mode, stops, loop) => (loop ? [...way(g, stops), 0] : way(g, stops)); return { ...m, ready: true, routeOf, commands: Object.fromEntries(Object.entries(m.commands).map(([k, c]) => [k, c.tiles ? { ...c, tiles: (g, i) => m.ground(g, i, routeOf) } : c])) }; });
vi.mock('../src/core/life/politics.js', async load => ({ ...(await load()), ready: true }));
vi.mock('../src/core/life/challenge.js', async load => ({ ...(await load()), ready: true, barred: (g, name) => (name === 'land' || name === 'set_politics' ? 'In una sfida no.' : null) }));
vi.mock('../src/core/life/film.js', async load => ({ ...(await load()), ready: true, record: (...a) => shoot(...a) }));
vi.mock('../src/api/life/districts.js', async load => ({ DISTRICTS: run((await load()).DISTRICTS) }));
vi.mock('../src/api/life/lines.js', async load => ({ LINES: run((await load()).LINES) }));
vi.mock('../src/api/life/politics.js', async load => ({ POLITICS: run((await load()).POLITICS) }));
/** The way between the stops as the crow flies along a row: enough to try the gate. */
const way = (g, stops) => { const n = g.world.size, a = stops[0], b = stops.at(-1); return Array.from({ length: Math.abs(b.x - a.x) + 1 }, (_, k) => a.y * n + Math.min(a.x, b.x) + k); };

const LATER = Date.now() + 1e9, anna = { id: 'anna', name: 'Anna', role: 'mayor' }, bruno = { id: 'bruno', name: 'Bruno', role: 'member' }, zeno = { id: 'zeno', name: 'Zeno', role: 'member' }, key = (id, name) => ({ id: `k${id}`, name, role: 'key', key: id });
const PEOPLE = { owner: 'anna', ownerName: 'Anna', members: { bruno: { name: 'Bruno' }, zeno: { name: 'Zeno' } } };
let base; beforeAll(() => { const g = town(); g.state.settings.autoBudget = true; g.state.settings.disasters = false; base = JSON.stringify(g.save()); });
const fresh = () => Game.load(JSON.parse(base)), named = (g, i) => ({ x: i % g.world.size - g.world.ox, y: ((i / g.world.size) | 0) - g.world.oy });
const governing = (g, id, more = {}) => { g.state.politics = { on: true, next: g.state.totalDays + 900, seq: 1, office: { id, name: 'Chi ha vinto', until: g.state.totalDays + 900 }, ...more }; };

describe('the land entrusted', () => {
  let g, w, C, ask, code; const two = () => { w.district = new Uint8Array(w.size ** 2); for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) w.district[y * w.size + x] = x < w.x0 + 32 ? 1 : 2; g.state.districts = { next: 3, list: [{ id: 1, name: 'Ponente', color: 1 }, { id: 2, name: 'Levante', color: 2 }] }; };
  beforeEach(() => { g = fresh(); w = g.world; two(); C = new Council({ ...PEOPLE, seats: { piano: 'bruno' }, areas: { bruno: { ids: [1] }, zeno: { ids: [2] } }, keys: [{ id: 'a1', name: 'di Anna', by: 'anna', depts: [], areas: [1, 2], mode: 'agisce', until: LATER }] }); ask = (who, name, input) => authorize(who, name, input, { game: g, council: C, why: 'Prova' }); code = (...a) => { try { const r = ask(...a); return r.needs.length ? r.needs : 'ok'; } catch (e) { if (!e.code) throw e; return e.code; } }; });
  const box = (x0 = 2, x1 = 3) => ({ x0, y0: 2, x1, y1: 3 });

  it('who draws the districts does not give himself the city: a larger district of somebody needs whoever governs', () => {
    for (const d of [1, 2]) { expect(code(bruno, 'paint_district', { district: d, ...box(40, 50) }), `${d}`).toEqual(['sindaco']); expect(code(bruno, 'merge_districts', { from: 3 - d, into: d })).toEqual(['sindaco']); expect(code(anna, 'paint_district', { district: d, ...box() })).toBe('not_yours'); }
    expect(code(bruno, 'paint_district', { district: 1, erase: true, ...box() })).toBe('ok'); expect(code(bruno, 'create_district', { name: 'Nuovo', ...box() })).toBe('ok'); C = new Council({ ...PEOPLE, seats: { piano: 'bruno' } }); expect(code(bruno, 'paint_district', { district: 1, ...box(40, 50) })).toBe('ok');
  });
  it('a line is of who has all its ground, the first of a mode and the last one too: it takes nothing from the rest of the city', () => {
    const at = named(g, street(g, 6)[0]), east = at.x >= 32 ? zeno : bruno, stops = [at, { x: at.x + 3, y: at.y }], away = at.x >= 32 ? w.x0 + 5 : w.x1 - 6, other = { id: 1, mode: 'bus', name: 'A', color: 1, stops: [{ x: away, y: w.y0 + 5, id: 1 }] }, theirs = () => { expect(code(east, 'delete_line', { id: 1 })).toBe('not_yours'); expect(code(east, 'edit_line', { id: 1, fare: 2 })).toBe('not_yours'); };
    C = new Council({ ...PEOPLE, areas: { [east.id]: { ids: [at.x >= 32 ? 2 : 1] } } }); expect(code(east, 'create_line', { mode: 'bus', stops })).toBe('ok'); expect(code(east, 'create_line', { mode: 'bus', stops: [at, { x: away - w.ox, y: 5 }] })).toBe('not_yours'); g.state.lines = { seq: 3, list: [other] }; expect(code(east, 'create_line', { mode: 'bus', stops })).toBe('ok'); theirs(); expect(code(east, 'create_line', { mode: 'tram', stops })).toBe('ok'); expect(code(east, 'create_line', { mode: 'tram', stops: [at, { x: away - w.ox, y: 5 }] })).toBe('not_yours');
    const mine = { id: 2, mode: 'bus', name: 'B', color: 2, stops: stops.map((q, k) => ({ x: q.x + w.ox, y: q.y + w.oy, id: k + 1 })), route: way(g, stops.map(q => ({ x: q.x + w.ox, y: q.y + w.oy }))) }; g.state.lines.list.push(mine); expect(code(east, 'delete_line', { id: 2 })).toBe('ok'); expect(code(east, 'edit_line', { id: 2, fare: 2 })).toBe('ok'); theirs(); g.state.lines.list.shift(); expect(code(east, 'delete_line', { id: 2 })).toBe('ok');
  });
  it('a line made circular has a way back, and it is looked at too', () => {
    const at = named(g, street(g, 6)[0]), who = at.x >= 32 ? zeno : bruno, i = (at.y + w.oy) * w.size + at.x + w.ox; C = new Council({ ...PEOPLE, areas: { [who.id]: { ids: [w.district[i]] } } }); w.district[0] = 0;
    const l = id => ({ id, mode: 'bus', name: 'A', color: 1, stops: [0, 3].map(k => ({ x: at.x + w.ox + k, y: at.y + w.oy, id: k + 1 })), route: [i, i + 1, i + 2, i + 3] }); g.state.lines = { seq: 3, list: [l(1), l(2)] }; expect(code(who, 'edit_line', { id: 1, loop: false })).toBe('ok'); expect(code(who, 'edit_line', { id: 1, loop: true })).toBe('not_yours');
  });
  it('is paid from its own ceiling, not from that of a department of somebody else', () => { C.ceilings.strade = 5; expect(payers(C, 'strade', zeno, true).map(p => p.name)).toEqual(['@zeno']); expect(payers(C, 'strade', anna).map(p => p.name)).toEqual(['strade']); });
  it('a founder who has lost the vote has no land, not even through a key', () => { expect([...C.areasOf(key('a1'), g.state)]).toEqual([1, 2]); governing(g, 'zeno'); C.sit(g.state); expect([...C.areasOf(key('a1'), g.state)]).toEqual([]); expect(code(key('a1'), 'set_district_rule', { district: 1, rule: 'tax_r', value: -3 })).toBe('not_allowed'); expect(Cities.prototype.plots.call({ meta: () => ({ owner: 'anna' }), council: () => C }, 'c', anna)).toEqual([]); });
  it('whatever is built, nothing moves outside', () => {
    let seed = 7; const r = k => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >> 8) % k, ids = Object.keys(TOOLS).filter(t => t !== 'query' && !t.startsWith('dispatch_')), n = w.size, L = ['height', 'water', 'trees', 'zone', 'net', 'under', 'hazard', 'bld']; let done = 0; g.state.funds = 1e9; g.state.year = 2060; for (let i = 0; i < w.district.length; i++) if ((i * 7919) % 97 === 0) w.district[i] = 0;
    C = new Council({ ...PEOPLE, areas: { zeno: { ids: [2] } } }); for (let k = 0; k < 900; k++) {
      const tool = ids[r(ids.length)], t = TOOLS[tool], x = 28 + r(14), y = 20 + r(24), c = t.mode === 'brush' ? { tool, points: [[x, y], [x + r(3), y]], radius: r(3) } : { tool, x0: x, y0: y, ...(t.mode !== 'point' && r(3) ? { x1: x + r(6), y1: r(2) ? y : y + r(5) } : {}), ...(tool === 'sign' ? { text: 'Qui' } : {}) }; if (code(zeno, 'build', c) !== 'ok') continue;
      const was = L.map(l => w[l].slice()), had = new Map([...w.buildings].map(([id, b]) => [id, JSON.stringify(b)])), put = { ...c, ...(c.points ? { points: c.points.map(([a, b]) => [a + w.ox, b + w.oy]) } : { x0: x + w.ox, y0: y + w.oy, ...(c.x1 === undefined ? {} : { x1: c.x1 + w.ox, y1: c.y1 + w.oy }) }) }; if (g.exec(put).ok) done++;
      const out = []; L.forEach((l, q) => { const m = l === 'height' ? n + 1 : n; for (let i = 0; i < w[l].length; i++) if (w[l][i] !== was[q][i]) { const X = i % m, Y = (i / m) | 0; for (const [a, b] of l === 'height' ? [[X, Y], [X - 1, Y], [X, Y - 1], [X - 1, Y - 1]] : [[X, Y]]) if (w.inb(a, b) && w.district[b * n + a] !== 2) out.push([l, a, b]); } });
      for (const b of [...[...w.buildings.values()].filter(b => had.get(b.id) !== JSON.stringify(b)), ...[...had].filter(([id]) => !w.buildings.has(id)).map(q => JSON.parse(q[1]))]) for (let Y = b.y; Y < b.y + b.h; Y++) for (let X = b.x; X < b.x + b.w; X++) if (w.district[Y * n + X] !== 2) out.push([b.type, X, Y]); expect(out, JSON.stringify(c)).toEqual([]);
    } expect(done).toBeGreaterThan(60);
  });
});

describe('who governs', () => {
  let g, C; beforeEach(() => { g = fresh(); C = new Council({ ...PEOPLE, keys: [{ id: 'z1', name: 'di Zeno', by: 'zeno', depts: [], mode: 'agisce', until: LATER }] }); });
  it('a program only while the owner lets programs stand', () => { governing(g, 'kz1', { programs: true }); expect(C.sit(g.state).mayor.id).toBe('zeno'); g.state.politics.programs = false; expect(C.sit(g.state).mayor.id).toBe('anna'); expect(C.governs(key('z1'))).toBe(false); });
  it('what only the owner decides is not offered to a program', () => { expect(offered('set_politics')).toBe(false); expect(offered('make_promise')).toBe(true); });
  it('what the outcome of a vote imposes is not signed by a person', () => { const J = journalOf(g); g.decree(() => g.setTax('R', 7)); expect(J.list.at(-1)).toMatchObject({ kind: 'policy' }); expect(J.list.at(-1).actor).toBeUndefined(); g.setTax('R', 8); expect(J.list.at(-1).actor).toBeTruthy(); });
});

describe('one step back', () => {
  let g, i, draw; beforeEach(() => { g = fresh(); i = street(g, 6); draw = (name, tiles) => g.live('districts', (s, e) => { const id = s.next++; s.list.push({ id, name, color: 1 }); for (const t of tiles) e.district(t, id); }, { blank: () => ({ next: 1, list: [] }) }); });
  it('gives no tile back to a district that has been deleted meanwhile', () => { draw('Porto', i); draw('Colle', i.slice(0, 3)); const [e] = g.undoStack.splice(-1); g.live('districts', (s, edit) => { s.list = s.list.filter(d => d.id !== 1); for (const t of i.slice(3)) edit.district(t, 0); }); g.undoStack.push(e); g.undo(); expect(g.state.districts.list).toEqual([]); expect(i.map(t => g.world.district[t])).toEqual([0, 0, 0, 0, 0, 0]); expect(JSON.stringify(Game.load(plain(g.save())).save())).toBe(JSON.stringify(plain(g.save()))); });
  it('a change that forgets a limit is a mistake that is seen, not a record that disappears', () => { draw('Porto', i); const was = JSON.stringify(g.save()); expect(() => g.live('districts', s => { for (let k = 0; k < 40; k++) s.list.push({ id: 10 + k, name: 'Q', color: 0 }); }, { cost: 50 })).toThrow(); expect(() => g.live('districts', s => { s.list[0].name = '  '; })).toThrow(); expect(() => g.live('districts', (s, e) => e.district(i[0], 9))).toThrow(); expect(JSON.stringify(g.save())).toBe(was); });
  it('a figure out of its range does not stop who changes something else', () => { draw('Porto', i); g.state.districts.list[0].f = { tiles: 1, people: 1, jobs: 1, mood: 140 }; expect(g.live('districts', s => { s.list[0].name = 'Molo'; }).ok).toBe(true); });
});

describe('the city on the server', () => {
  let c, out, seen, now; const META = { ...PEOPLE, seats: {}, ceilings: {}, ceiling: 3, alone: cleanAlone({ mode: 'sempre', speed: 3 }), keys: [{ id: 'z1', name: 'Uno', by: 'zeno', depts: ['strade'], model: 'Modello Uno', mode: 'agisce', ceiling: 1e6, until: LATER }] };
  const open = (g, more = {}) => { now = 0; out = []; c = new City({ id: 'c', game: g, meta: { ...structuredClone(META), ...more }, out: m => out.push(m), clock: () => now }); }, film = () => { c.monthly(); while (c.shooting) c.shoot(5); return seen.at(-1); }, said = t => out.filter(m => m.t === t);
  const order = async (actor, name, input, more = {}) => { let r; c.order({ actor, name, input, ...more, reply: q => { r = q; } }); for (let k = 0; k < 20000 && !r; k++) { now += 25; await c.turn(5, now); } return r; };
  beforeEach(() => { seen = []; shoot = function* (game, last, headlines) { seen.push({ last, headlines }); return { bytes: new Uint8Array([1]), whole: !last, last: { n: 1 } }; }; open(fresh()); }); afterEach(() => c.dispose());

  it('a film switched off and on, or with a month missing, starts again from a whole picture', () => { expect(film().last).toBeUndefined(); expect(film().last).toEqual({ n: 1 }); c.setMeta({ ...structuredClone(META), film: false }); c.setMeta(structuredClone(META)); expect(film().last).toBeUndefined(); film(); c.refilm(); expect(film().last).toBeUndefined(); });
  it('the headlines of a month are not those of before the city was opened', () => { const g = fresh(); journalOf(g).write('news', 'Vecchia'); c.dispose(); open(g); c.journal.write('news', 'Nuova'); expect(film().headlines.map(e => e.text)).toEqual(['Nuova']); });
  it('a number used again after the first district has been taken back opens nothing to who had the old one', () => { const make = () => c.game.live('districts', s => { s.list.push({ id: s.next++, name: 'Porto', color: 1 }); }, { blank: () => ({ next: 1, list: [] }) }); make(); c.setMeta({ ...structuredClone(META), areas: { bruno: { ids: [1] } } }); expect(c.council.areasOf(bruno, c.game.state).size).toBe(1); c.game.undo(); make(); expect(c.game.state.districts.list[0].id).toBe(1); expect(c.council.areasOf(bruno, c.game.state).size).toBe(0); expect(said('areas').at(-1)).toEqual({ t: 'areas', alive: [] }); });
  it('the pause of a founder who has lost everything stays', () => { governing(c.game, 'zeno'); c.governed(); c.time.pauses.set('anna', 'Anna'); c.time.pauses.set('bruno', 'Bruno'); c.setMeta(structuredClone(META)); expect([...c.time.pauses.keys()]).toEqual(['anna']); });
  it('who played a challenge: seats and clock are not a move, a yes to a program is', async () => {
    const g = fresh(); fill(g); for (const k of ['districts', 'heritage', 'lines', 'politics']) delete g.state[k]; g.world.district = null; delete g.state.challenge.done; c.dispose(); open(g, { seats: { strade: 'zeno', verde: 'bruno' } }); c.setMeta({ ...structuredClone(META), seats: { strade: 'zeno' } }); c.setSpeed(2); expect(c.played).toMatchObject({ people: 0, programs: 0 });
    const free = [...Array(w2(c).w * w2(c).h).keys()].map(k => ({ x: k % w2(c).w, y: (k / w2(c).w) | 0 })).filter(q => c.game.preview({ tool: 'road', x0: q.x + w2(c).x0, y0: q.y + w2(c).y0 }).ok), [a] = free, r = await order(key('z1', 'Uno'), 'build', { tool: 'road', x0: a.x, y0: a.y }, { why: 'Prova' }); expect(r.ok, JSON.stringify(r)).toBe(true); expect(c.played).toEqual({ people: 0, programs: 1, models: ['Modello Uno'] });
    const t = await order(key('z1', 'Uno'), 'set_tax', { key: 'R', percent: 6 }, { why: 'Prova', propose: true }); expect(t.pending, JSON.stringify(t)).toBe(true); expect((await order(anna, 'answer_proposal', { id: t.data.proposal, yes: true })).ok).toBe(true); expect(c.played).toMatchObject({ people: 1, programs: 2 });
  });
  it('a result that did not reach the board is sent again when the city opens', () => { const g = fresh(); fill(g); g.state.challenge.done = { day: 90, score: 12, won: true }; c.dispose(); open(g); expect(said('result')).toHaveLength(1); c.result(); expect(said('result')).toHaveLength(1); });
});
const w2 = c => c.game.world;

describe('a challenge', () => {
  let g, api; beforeEach(() => { g = fill(fresh()); api = new CityApi(g, { actor: 'prova' }); });
  it('cannot be changed by asking for the land, also where the gate has nothing to add', async () => { expect((await api.call('land', { action: 'found' })).error).toMatchObject({ code: 'refused', message: 'In una sfida no.' }); });
  it('starts without political life, whatever is asked, and an old book of a gulf does not open the gulf to it', () => { g.state.region = { id: 'g1', city: 'c1', sides: [0] }; expect(Game.load(plain(g.save())).state.region).toBeUndefined(); });
  it('houses stay as they are', () => { expect(houses(g).map(b => b.guard)).toEqual([undefined, 1, undefined]); });
});

describe('what somebody in the street may get on', () => {
  let t, bus, hidden; const o = x => ({ x, y: 1, z: 2, yaw: .5 });
  beforeEach(() => { hidden = 9; bus = { kind: 'bus', i: 1, o: o(1), cur: 0 }; t = { hidden: i => i === hidden, cars: [bus, { kind: 'sedan', i: 2, o: o(2), cur: 1 }, { kind: 'sedan', i: 3, o: {}, cur: 1 }], railList: [{ i: 4, o: o(4), stop: 1 }], boats: [{ k: 'ferry', x: 5, y: 6, a: 0 }, { k: 'cargo', x: 7, y: 7, a: 0 }], w: { seaLevel: 4 }, list: () => Traffic.prototype.rides.call(t) }; });
  it('each vehicle that is drawn, with its kind, where it is and whether it is still', () => { const r = t.list(); expect(r.map(q => [q.kind, q.x, q.still])).toEqual([['bus', 1, true], ['car', 2, false], ['train', 4, true], ['ferry', 5, false]]); expect(r[0].key).toBe(bus); hidden = 1; expect(t.list().map(q => q.kind)).toEqual(['car', 'train', 'ferry']); });
});
