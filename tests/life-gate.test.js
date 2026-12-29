// Who may do what once there are districts and votes (docs/VITA.md, 1.6): land entrusted to a person or to a key, the founder and who governs after a vote, commands of a person, what is barred.
// The features are switched on here with commands that do the least: what is tried is the gate, the purse and the table.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { LIFE_COMMANDS } from '../src/api/life/index.js';
import { REGISTRY } from '../src/api/index.js';
import { FEATURES, ready, ruleOf } from '../src/core/life/index.js';
import { listed } from '../server/commands.mjs';
import { City } from '../server/city.mjs';
import { cleanAlone } from '../server/clock.mjs';
import { newKey } from '../server/keys.mjs';
import { payers } from '../server/gate.mjs';
import { monthOf } from '../src/core/council/ledger.js';

vi.mock('../src/core/life/districts.js', async load => ({ ...(await load()), ready: true }));
vi.mock('../src/core/life/politics.js', async load => ({ ...(await load()), ready: true, barred: (g, name, input) => (g.state.politics?.binds?.some(b => b.kind === 'tax' && name === 'set_tax' && input.key === b.key && input.percent > b.value) ? 'Lo ha deciso un voto.' : null) }));
vi.mock('../src/api/life/districts.js', async load => {
  const m = await load(), does = {
    set_district_rule: (ctx, i) => { ctx.live('districts', s => { const d = s.list.find(q => q.id === i.district); if (!d) return 'Non c’è.'; (d.rules ??= {})[i.rule] = i.value; }, { text: 'Cambiata una regola' }); return { done: true }; },
    edit_district: (ctx, i) => { ctx.live('districts', s => { s.list.find(q => q.id === i.district).name = i.name; }, { text: `Il quartiere si chiama ${i.name}` }); return { done: true }; },
  }; return { DISTRICTS: m.DISTRICTS.map(c => (does[c.name] ? { ...c, run: does[c.name] } : c)) };
});
vi.mock('../src/api/life/politics.js', async load => { const m = await load(); return { POLITICS: m.POLITICS.map(c => (['stand', 'set_politics', 'make_promise'].includes(c.name) ? { ...c, run: (ctx, i) => ({ heard: c.name, input: i }) } : c)) }; });

const ruleHome = name => Object.keys(FEATURES).find(id => FEATURES[id].commands && Object.hasOwn(FEATURES[id].commands, name)), LATER = Date.now() + 1e9, anna = { id: 'anna', name: 'Anna', role: 'mayor' }, bruno = { id: 'bruno', name: 'Bruno', role: 'member' }, zeno = { id: 'zeno', name: 'Zeno', role: 'member' }, robot = { id: 'kr1', name: 'robot', role: 'key', key: 'r1' };
const META = { owner: 'anna', ownerName: 'Anna', alone: cleanAlone(null), ceiling: 3, members: { bruno: { name: 'Bruno' }, zeno: { name: 'Zeno' } }, seats: { strade: 'bruno' }, ceilings: {}, areas: { zeno: { ids: [1], ceiling: 400 } }, keys: [{ id: 'r1', name: 'robot', by: 'zeno', depts: [], areas: [1, 2], mode: 'agisce', ceiling: 300, until: LATER }] };
let base, city, now, out, w, spot; const S = () => city.game.state, W = { why: 'Prova' };
const start = (more = {}) => { now = 0; out = []; city = new City({ id: 'c1', game: Game.load(structuredClone(base)), meta: { ...structuredClone(META), ...more }, out: m => out.push(m), clock: () => now }); w = city.game.world; };
const order = async (actor, name, input, more = {}) => { let r; city.order({ actor, name, input, ...more, reply: q => { r = q; } }); for (let k = 0; k < 20000 && !r; k++) { now += 25; await city.turn(5, now); } w = city.game.world; return r; };
const spent = name => city.council.ledger.spent(name, monthOf(S())), road = (x0, y0, x1 = x0, y1 = y0) => ({ tool: 'road', x0, y0, x1, y1 }), code = r => (r.ok ? 'ok' : r.error.code), govern = (id, days = 400) => { S().politics = { on: true, next: S().totalDays + days, seq: 1, office: { id, name: 'Chi ha vinto', until: S().totalDays + days } }; };
beforeAll(() => {
  const g = Game.create({ size: 'small', seed: 'prova', era: 'mareggiata' }), v = g.world; g.state.settings.disasters = false; g.state.settings.autoBudget = true; g.state.funds = 60000;
  // a free square of ten by ten: the left half is district 1, the right half district 2, the rest of the land nobody's
  const free = i => !v.net[i] && !v.bld[i] && !v.zone[i] && !v.water[i] && !v.under[i] && !v.hazard[i]; for (let y = v.y0 + 2; y < v.y1 - 14 && !spot; y++) for (let x = v.x0 + 2; x < v.x1 - 14 && !spot; x++) { let ok = true; for (let b = -1; b < 11 && ok; b++) for (let a = -1; a < 11 && ok; a++) ok = free((y + b) * v.size + x + a); if (ok && g.preview(road(x, y, x + 9, y)).ok && g.preview(road(x, y + 5, x + 9, y + 5)).ok) spot = { x: x - v.ox, y: y - v.oy }; }
  if (!spot) throw new Error('no free square'); const d = v.district = new Uint8Array(v.size ** 2); for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) d[(spot.y + v.oy + y) * v.size + spot.x + v.ox + x] = x < 5 ? 1 : 2; g.state.districts = { next: 3, list: [{ id: 1, name: 'Ponente', color: 1 }, { id: 2, name: 'Levante', color: 2 }] }; base = g.save();
});
beforeEach(() => start()); afterEach(() => city.dispose());

describe('a person with a district and no department', () => {
  it('builds inside it with any tool, and pays from the ceiling of the district', async () => { const { x, y } = spot, r = await order(zeno, 'build', road(x, y, x + 4, y)); expect(code(r)).toBe('ok'); expect(spent('@zeno')).toBe(r.data.cost); expect(code(await order(zeno, 'build', { tool: 'z_rl', x0: x, y0: y + 1, x1: x + 4, y1: y + 2 }))).toBe('ok'); expect(code(await order(zeno, 'build', { tool: 'pipe', x0: x, y0: y + 1, x1: x + 1, y1: y + 1 }))).toBe('ok'); });
  it('not one tile outside: a line, a rectangle, a stroke, the pickaxe', async () => {
    const { x, y } = spot, was = JSON.stringify(city.game.save().world); for (const c of [road(x, y, x + 5, y), road(x + 5, y), road(x - 1, y), { tool: 'z_rl', x0: x, y0: y, x1: x + 5, y1: y + 1 }, { tool: 'tree', points: [[x + 3, y + 2]], radius: 2 }, { tool: 'pipe', x0: x, y0: y, x1: x + 6, y1: y }]) { const r = await order(zeno, 'build', c); expect(r.ok, JSON.stringify(c)).toBe(false); expect(['not_yours', 'not_allowed']).toContain(r.error.code); } expect(JSON.stringify(city.game.save().world)).toBe(was);
  });
  it('a building half outside cannot be knocked down from inside', async () => { const { x, y } = spot, c = { tool: 'b_p_big', x0: x + 3, y0: y + 3 }; const r = await order(anna, 'build', c); expect(code(r), JSON.stringify(r)).toBe('ok'); const b = [...w.buildings.values()].find(q => q.type === 'p_big'); expect(b.x - w.ox + b.w).toBeGreaterThan(x + 5); const q = await order(zeno, 'build', { tool: 'bulldoze', x0: x + 3, y0: y + 3 }); expect(q.pending || !q.ok).toBe(true); expect(w.buildings.has(b.id)).toBe(true); });
  it('a series is asked job by job', async () => { const { x, y } = spot, r = await order(zeno, 'batch', { jobs: [road(x, y), road(x + 7, y)], on_error: 'continue' }); expect(r.data.done).toBe(1); expect(r.data.errors.length).toBe(1); });
  it('the ceiling of the district holds', async () => { const { x, y } = spot; let last; for (let k = 0; k < 9 && (!last || last.ok); k++) last = await order(zeno, 'build', road(x, y + k, x + 4, y + k)); expect(last.error.code).toBe('limit'); expect(spent('@zeno')).toBeLessThanOrEqual(400); });
  it('sets the rules of that district and not of another; does not draw or rename districts', async () => { expect(code(await order(zeno, 'set_district_rule', { district: 1, rule: 'height', value: 2 }))).toBe('ok'); expect(S().districts.list[0].rules.height).toBe(2); expect((await order(zeno, 'set_district_rule', { district: 2, rule: 'height', value: 2 })).ok).toBe(false); expect((await order(zeno, 'edit_district', { district: 1, name: 'Mio' })).ok).toBe(false); });
  it('cannot touch the city: taxes, laws, the pace, the land', async () => { for (const [n, i] of [['set_tax', { key: 'R', percent: 1 }], ['set_ordinance', { id: 'festival', active: true }], ['speed', { value: 2 }], ['land', { action: 'found' }]]) expect((await order(zeno, n, i)).ok, n).toBe(false); });
  it('undoes his own, and the florins come back to his account', async () => { const { x, y } = spot; await order(zeno, 'build', road(x, y, x + 3, y)); await order(zeno, 'set_district_rule', { district: 1, rule: 'height', value: 2 }); expect((await order(zeno, 'undo', {})).data.undone).toBe(1); expect(S().districts.list[0].rules?.height).toBeUndefined(); await order(zeno, 'undo', {}); expect(spent('@zeno')).toBe(0); expect((await order(zeno, 'undo', {})).ok).toBe(false); });
  it('a district that is gone, or taken back, opens nothing', async () => { const { x, y } = spot; city.setMeta({ ...structuredClone(META), areas: {} }); expect((await order(zeno, 'build', road(x, y))).error.code).toBe('not_allowed'); city.setMeta(structuredClone(META)); S().districts.list.shift(); expect((await order(zeno, 'build', road(x, y))).ok).toBe(false); });
  it('is told to the page, and the grants of districts that are gone are asked to be swept', () => { expect(city.standing('zeno', 'member')).toMatchObject({ areas: { ids: [1], ceiling: 400, spent: 0 } }); expect(city.standing('zeno', 'visitor')).toEqual({}); S().districts.list.shift(); city.plots(); expect(out.filter(m => m.t === 'areas')).toEqual([{ t: 'areas', alive: [2] }]); });
});

describe('a department and a district together', () => {
  beforeEach(() => { city.dispose(); start({ areas: { bruno: { ids: [1], ceiling: 1 } } }); });
  it('what the department already allows is not taken from the ceiling of the district', async () => { const { x, y } = spot; expect(code(await order(bruno, 'build', road(x, y, x + 9, y)))).toBe('ok'); expect(spent('@bruno')).toBe(0); expect(spent('strade')).toBeGreaterThan(1); });
  it('what it does not allow is', async () => { const { x, y } = spot; expect((await order(bruno, 'build', { tool: 'z_rl', x0: x, y0: y + 1, x1: x + 1, y1: y + 1 })).error.code).toBe('limit'); });
});

describe('a key with districts', () => {
  it('has only those its maker still holds', async () => { const { x, y } = spot; const r = await order(robot, 'build', road(x, y), W); expect(code(r), JSON.stringify(r)).toBe('ok'); expect((await order(robot, 'build', road(x + 6, y), W)).ok).toBe(false); expect(spent('#r1')).toBe(r.data.cost); expect(spent('@zeno')).toBe(r.data.cost); });
  it('never the rest: no vote, no founder\'s choice', async () => { S().politics = { on: true, next: 900, seq: 1 }; expect((await order(robot, 'set_politics', { on: false }, W)).error.code).toBe('not_allowed'); expect((await order(robot, 'stand', { plan: [{ kind: 'tax', key: 'R', op: 'max', value: 9 }] }, W)).error.code).toBe('not_allowed'); S().politics.programs = true; expect(code(await order(robot, 'stand', { plan: [{ kind: 'tax', key: 'R', op: 'max', value: 9 }] }, W))).toBe('ok'); });
  it('is made only for districts one may entrust', () => { const by = { name: 'K', by: 'zeno', held: [], now: 0, most: 1e12 }; expect(newKey({ areas: [1], ceiling: 5 }, { ...by, plots: [1] }).kept).toMatchObject({ areas: [1], depts: [] }); expect(typeof newKey({ areas: [2] }, { ...by, plots: [1] })).toBe('string'); for (const areas of [[], [0], [256], ['1'], 'x']) expect(typeof newKey({ areas }, { ...by, plots: true }), JSON.stringify(areas)).toBe('string'); });
  it('pays from the key and from the district of its maker', () => { expect(payers(city.council, null, robot, true).map(p => [p.name, p.ceiling])).toEqual([['#r1', 300], ['@zeno', 400]]); });
});

describe('who governs and who has founded', () => {
  it('without a vote the founder has everything', async () => { expect(code(await order(anna, 'set_tax', { key: 'R', percent: 6 }))).toBe('ok'); expect(code(await order(bruno, 'set_tax', { key: 'R', percent: 5 }))).toBe('not_yours'); expect(code(await order(anna, 'set_politics', { on: true }))).toBe('ok'); });
  it('who has won has the accounts and the departments nobody holds; the founder asks him', async () => { govern('zeno'); expect(code(await order(zeno, 'set_tax', { key: 'R', percent: 6 }))).toBe('ok'); expect(code(await order(zeno, 'make_promise', { metric: 'population', op: '>=', value: 5 }))).toBe('ok'); expect((await order(anna, 'set_tax', { key: 'R', percent: 5 })).error).toMatchObject({ code: 'not_yours', who: [{ id: 'zeno' }] }); expect((await order(anna, 'make_promise', { metric: 'population', op: '>=', value: 5 })).error.code).toBe('not_allowed'); });
  it('departments given to somebody stay his', async () => { govern('zeno'); const { x, y } = spot; expect(code(await order(bruno, 'build', road(x + 6, y)))).toBe('ok'); expect(code(await order(zeno, 'build', road(x + 7, y)))).toBe('not_yours'); });
  it('sets the pace; the land and political life stay with the founder', async () => { govern('zeno'); expect(code(await order(zeno, 'speed', { value: 1 }))).toBe('ok'); expect(code(await order(anna, 'speed', { value: 0 }))).toBe('ok'); expect(code(await order(bruno, 'speed', { value: 2 }))).toBe('not_allowed'); expect(code(await order(zeno, 'set_politics', { on: false }))).toBe('not_allowed'); expect(code(await order(zeno, 'land', { action: 'found' }))).toBe('not_allowed'); expect(code(await order(anna, 'set_politics', { on: false }))).toBe('ok'); });
  it('for the term only, and only while he is of the city; a rival of the game leaves the founder in his place', async () => { govern('zeno'); S().politics.office.until = S().totalDays; expect(code(await order(anna, 'set_tax', { key: 'R', percent: 5 }))).toBe('ok'); govern('zeno'); city.setMeta({ ...structuredClone(META), members: { bruno: { name: 'Bruno' } } }); expect(code(await order(anna, 'set_tax', { key: 'R', percent: 6 }))).toBe('ok'); S().politics.office = { name: 'Ada', rival: true, until: 1e6 }; expect(code(await order(anna, 'set_tax', { key: 'R', percent: 7 }))).toBe('ok'); });
  it('a suspended political life gives the powers back at once', async () => { govern('zeno'); S().politics.on = false; expect(code(await order(anna, 'set_tax', { key: 'R', percent: 5 }))).toBe('ok'); expect(code(await order(zeno, 'set_tax', { key: 'R', percent: 6 }))).toBe('not_yours'); });
  it('the main thread hears who governs, once', () => { const said = () => out.filter(m => m.t === 'office'); govern('zeno'); city.monthly(); city.monthly(); expect(said().map(m => m.office?.id)).toEqual(['zeno']); expect(city.standing('zeno', 'member').office).toBe(true); expect(city.standing('anna', 'mayor').office).toBeUndefined(); });
  it('any member may stand, also without a department', async () => { expect(code(await order(bruno, 'stand', { plan: [{ kind: 'tax', key: 'R', op: 'max', value: 9 }] }))).toBe('ok'); expect(code(await order({ id: 'v', name: 'V', role: 'visitor' }, 'stand', { plan: [{ kind: 'tax', key: 'R', op: 'max', value: 9 }] }))).toBe('not_allowed'); });
  it('what a vote has bound is refused to everybody, with its reason', async () => { S().politics = { on: true, next: 900, seq: 1, binds: [{ id: 1, kind: 'tax', key: 'R', value: 7, op: 'max', until: 900, by: 'vote' }] }; expect((await order(anna, 'set_tax', { key: 'R', percent: 9 })).error).toMatchObject({ code: 'refused', message: 'Lo ha deciso un voto.' }); expect(code(await order(anna, 'set_tax', { key: 'R', percent: 6 }))).toBe('ok'); });
});

describe('what a program finds', () => {
  it('only commands of a feature that is ready and that somebody has written', () => { const seen = new Set(listed().map(c => c.name)); for (const c of Object.values(LIFE_COMMANDS).flat()) expect(seen.has(c.name), c.name).toBe(ready(ruleHome(c.name)) && typeof c.run === 'function' && ruleOf(c.name).dept !== 'owner'); });
  it('the others do not exist, for people either', async () => { for (const n of Object.values(LIFE_COMMANDS).flat().filter(c => !Object.hasOwn(REGISTRY, c.name)).map(c => c.name)) expect((await order(anna, n, {})).error.code, n).toBe('unknown_command'); });
  it('a rule of a district is written in the book and answers to its department', async () => { const r = await order(bruno, 'set_district_rule', { district: 1, rule: 'calm', value: true }); expect(code(r)).toBe('ok'); expect(city.journal.list.at(-1)).toMatchObject({ kind: 'life', text: 'Cambiata una regola', actor: 'Bruno', dept: 'strade' }); expect(code(await order(bruno, 'set_district_rule', { district: 1, rule: 'height', value: 3 }))).toBe('not_yours'); expect((await order(bruno, 'set_district_rule', { district: 1, rule: 'height', value: 3 }, { propose: true })).data).toMatchObject({ to: 'piano', status: 'waiting' }); });
});
