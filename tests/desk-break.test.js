// Attempts to break the second common ground (docs/VITA2.md): a flooded desk, subjects that vanish, defaults that move streets, switches with things inside, saves written by an enemy. With six systems made for the test.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { SYSTEMS, SHAPES, SLOTS, FEATURES, effects, change } from '../src/core/life/index.js';
import * as desk from '../src/core/life/desk.js';
import { KINDS } from '../src/core/life/desk-kinds.js';
import { CityApi } from '../src/api/index.js';
import { CityStream, Mirror, digestOfGame } from '../src/net/city-stream.js';
import { town, fill, plain, street, again, houses } from './life-town.js';
import { knobs, told, calm, pass } from './desk-systems.js';

vi.mock('../src/core/life/times.js', async f => (await import('./desk-systems.js')).fake('times', f));
vi.mock('../src/core/life/wear.js', async f => (await import('./desk-systems.js')).fake('wear', f));
vi.mock('../src/core/life/margins.js', async f => (await import('./desk-systems.js')).fake('margins', f));
vi.mock('../src/core/life/legality.js', async f => (await import('./desk-systems.js')).fake('legality', f));
vi.mock('../src/core/life/country.js', async f => (await import('./desk-systems.js')).fake('country', f));
vi.mock('../src/core/life/vocation.js', async f => (await import('./desk-systems.js')).fake('vocation', f));
vi.setConfig({ testTimeout: 120000, hookTimeout: 120000 });

let base; beforeAll(() => { base = plain(town().save()); });
beforeEach(calm);
const text = g => JSON.stringify(g.save()), D = g => g.state.desk, put = (g, kind, more) => desk.put(g.sim, { kind, ...more }), go = (g, n, each) => pass(g, n, desk.daily, each);
const city = (list = SYSTEMS) => { const g = Game.load(structuredClone(base)); g.state.totalDays += 3600; desk.founded(g, list); for (const k in D(g).since) D(g).since[k] -= 1000; g.sim.policyChanged(); return g; };
const lay = (g, kind, more) => { put(g, kind, more); go(g, 1); return D(g).open; };

describe('a desk under a flood', () => {
  let g, laid, urgent; beforeEach(() => { g = city(); laid = []; urgent = Object.keys(KINDS).filter(k => KINDS[k].urgency === 3); g.on('matter', e => { if (e.op === 'open') laid.push(g.state.totalDays); }); });
  it.each([['answered at once', 1], ['answered now and then', 7], ['never answered', 1e9]])('%s: twelve cards in a year are the most, urgent ones included', (_, each) => { go(g, 8 * 360, k => { for (const kind in KINDS) put(g, kind, { urgency: 3 }); if (D(g).open && k % each === 0) g.answerMatter(D(g).open.id, 'no'); }); expect(laid.length).toBeGreaterThan(20); for (const d of laid) expect(laid.filter(q => q >= d && q < d + 360).length).toBeLessThanOrEqual(12); });
  it('what waits behind it ends all the same, with its default', () => { put(g, 'drains'); let days = 0; go(g, 400, () => { for (const kind of urgent) put(g, kind); if (!told.some(t => t[0] === 'drains')) days++; }); expect(told.filter(t => t[0] === 'drains')).toEqual([['drains', 'no', true]]); expect(days).toBeLessThan(260); });
  it('the queue never holds more than the save does', () => { const l = ['drains', 'bill', 'lean', 'dear', 'nets', 'bid', 'winter']; lay(g, l[0]); for (const k of l.slice(1)) expect(put(g, k), k).toBe(true); g.state.offers.push({ id: 5, kind: 'rescue', title: 'A', text: 'B', data: {}, expires: g.state.totalDays + 300 }); go(g, 1); expect(D(g).open).toBeUndefined(); expect(D(g).queue.length).toBe(6); expect(plain(again(g).state.desk)).toEqual(plain(plain(g.save()).state.desk)); });
  it('a system that insists gets one card a month at most, whatever its rest', () => { go(g, 360, () => { put(g, 'bridge_shut'); if (D(g).open) g.answerMatter(D(g).open.id, 'no'); }); expect(laid.length).toBeGreaterThan(5); laid.slice(1).forEach((d, k) => expect(d - laid[k]).toBeGreaterThanOrEqual(30)); });
});

describe('a question whose subject vanishes', () => {
  let g, api, gone; beforeEach(() => { g = city(); gone = false; knobs.valid = () => !gone; knobs.card = () => { if (gone) throw new TypeError('no bridge'); return {}; }; api = new CityApi(g, { actor: 'prova' }); lay(g, 'flaw'); gone = true; });
  it('with the calendar stopped, nobody stumbles on it', async () => { expect(desk.card(g)).toBeNull(); expect((await api.call('matters', {})).data.open).toBeNull(); for (const name of ['status', 'problems', 'offers', 'events']) expect((await api.call(name, {})).ok, name).toBe(true); for (const preview of [true, false]) expect((await api.call('answer_matter', { id: D(g).open.id, choice: 'yes', preview })).error.message).toMatch(/non ha più senso/); });
  it('goes at the end of the day, is not a silence, and does not come back tomorrow', () => { const seen = []; g.on('matter', e => seen.push(e.op)); go(g, 1); expect(seen).toEqual(['gone']); expect(D(g).open).toBeUndefined(); expect(told).toEqual([]); gone = false; expect(put(g, 'flaw')).toBe(false); expect(desk.since(g.sim, 'legality')).toBe(0); go(g, 30); expect(put(g, 'flaw')).toBe(true); });
  it('is not even kept if it is gone when it is asked', () => { expect(put(g, 'houses')).toBe(false); expect(D(g).queue).toEqual([]); });
});

describe('what a card must have', () => {
  let g; beforeEach(() => { g = city(); });
  const yes = { id: 'yes', label: 'Sì', then: 'Si fa.' };
  it.each([['a default that costs', { choices: [{ ...yes, price: 5 }], def: 'yes' }], ['a default that is not there', { def: 'boh' }], ['a default nobody may give', { choices: [{ ...yes, allowed: false, why: 'No.' }], def: 'yes' }], ['five choices', { choices: 'abcde'.split('').map(id => ({ ...yes, id })), def: 'a' }], ['a price that gives money', { choices: [yes, { ...yes, id: 'b', price: -9 }], def: 'yes' }], ['a price that is not a number', { choices: [yes, { ...yes, id: 'b', price: NaN }], def: 'yes' }]])('%s is refused when it is asked, and nothing is kept', (_, card) => { knobs.card = () => card; const was = JSON.stringify(D(g).queue ?? []); expect(() => put(g, 'drains')).toThrow(/not sound/); expect(JSON.stringify(D(g).queue)).toBe(was); });
  it('the figures its kind needs: asked without them it is a mistake, in a save it goes', () => { knobs.needs = { drains: ['at', 'cost'] }; expect(() => put(g, 'drains', { data: { cost: 4 } })).toThrow(/lacks/); const at = { x: 40, y: 40 }; lay(g, 'drains', { at, data: { cost: 4 } }); expect(again(g).state.desk.open.data).toEqual({ cost: 4 }); const s = plain(g.save()); delete s.state.desk.open.data.cost; expect(Game.load(s).state.desk.open).toBeUndefined(); });
});

describe('rest and silence', () => {
  let g; beforeEach(() => { g = city(); });
  it('years asked by the answer count like those of the table, on easy too, and since() is not deceived', () => { g.state.difficulty = 'easy'; knobs.answer = () => ({ rest: 6 }); lay(g, 'bid'); g.answerMatter(D(g).open.id, 'no'); go(g, 100); expect(desk.since(g.sim, 'country')).toBe(100); go(g, 9 * 360 - 110); expect(put(g, 'bid')).toBe(false); go(g, 20); expect(put(g, 'bid')).toBe(true); });
  it('fewer years than the table too', () => { knobs.answer = () => ({ rest: 1 }); lay(g, 'nets'); g.answerMatter(D(g).open.id, 'no'); go(g, 361); expect(put(g, 'nets')).toBe(true); });
});

describe('the same city after a silence', () => {
  // streets and effects that follow a setting, as those of E and F do
  const wired = () => { const seen = new WeakMap(); knobs.wear = { felt: sim => { if (sim.state.wear.streets !== 'calma') return null; let a = seen.get(sim); if (!a) seen.set(sim, a = new Uint8Array(sim.n ** 2).fill(200)); return a; }, effects: (sim, fx) => { fx.traffic += sim.state.wear.streets === 'calma' ? 0.1 : 0; fx.water += desk.lean(sim) ? 0.2 : 0; }, factors: sim => { if (desk.lean(sim)) sim.automation *= 0.9; } }; knobs.answer = sim => { sim.state.wear.streets = 'calma'; }; };
  let g; beforeEach(() => { wired(); g = city(); g.runDays(8); });
  const follow = days => { const other = []; for (let d = 0; d < days; d++) { g.runDays(1); if (d % 2 === 0) { const h = again(g); h.runDays(days + 6 - d); other.push([d, text(h)]); } } g.runDays(7); const end = text(g); for (const [d, t] of other) expect(t === end, `opened on day ${d}`).toBe(true); };
  it('a default that slows the streets is in them at once, and a save opened on any day finds the same ones', () => { put(g, 'drains'); g.runDays(1); D(g).open.until = g.state.totalDays + 2; follow(12); expect(told[0]).toEqual(['drains', 'no', true]); expect(g.state.wear.streets).toBe('calma'); expect(g.sim.fx.traffic).toBeGreaterThan(0.09); });
  it('so is «in economia», from the day it begins', () => { g.state.sandbox = false; g.state.funds = -1e6; D(g).thrift = { on: false, red: 1, black: 0 }; follow(30); expect(desk.lean(g.sim)).toBe(true); const was = JSON.stringify([g.sim.fx, g.sim.automation]), [i] = street(g), n = g.world.size; g.exec({ tool: 'bulldoze', x0: i % n, y0: i / n | 0, x1: i % n, y1: i / n | 0 }); g.undo(); g.sim.policyChanged(); expect(JSON.stringify([g.sim.fx, g.sim.automation])).toBe(was); });
});

describe('a system switched off with things inside', () => {
  let g; beforeEach(() => { g = city(); });
  it('takes its marks away from the buildings, as opening the save would', () => { const [a] = houses(g), b = [...g.world.buildings.values()].find(q => q.type[0] === 'C'); Object.assign(a, { illegal: 1, slope: 1, shut: 99999 }); b.trade = 7; /* on a shop: a house has no trade */ const s = new CityStream(g, { epoch: 'e' }), m = new Mirror(plain(s.whole())); g.setLife('legality', false); expect([a.illegal, a.slope, a.shut, b.trade]).toEqual([undefined, undefined, undefined, 7]); expect(text(again(g))).toBe(text(g)); m.apply(plain(s.frame({ live: true }))); expect(m.digest()).toBe(digestOfGame(g)); expect(m.world.buildings.get(a.id).illegal).toBeUndefined(); });
  it('an undo does not bring it back, and no command makes a slot without its switch', () => { expect(g.live('wear', s => { s.when = 'notte'; })).toMatchObject({ ok: true }); g.setLife('wear', false); expect(g.undo()).toBe(false); expect(g.state.wear).toBeUndefined(); expect(change(g, 'wear', () => {}, { blank: () => ({ policy: {}, when: 'subito', streets: 'normale', kerbs: 'libera' }) }).ok).toBe(false); expect(g.state.wear).toBeUndefined(); });
  it('an undo after an answer takes back its own step and not the answer', () => { g.live('wear', s => { s.when = 'notte'; }); lay(g, 'drains'); knobs.answer = sim => { sim.state.wear.streets = 'calma'; }; g.answerMatter(D(g).open.id, 'yes'); expect(g.undo()).toBe(true); expect(g.state.wear).toMatchObject({ when: 'subito', streets: 'calma' }); expect(D(g).past.length).toBe(1); });
});

describe('the fields under what comes by itself', () => {
  let g; beforeEach(() => { g = city(['country']); });
  it('fire and trees do not make a saved city another one; what is built does', () => { const w = g.world, free = []; for (let y = w.y0; y < w.y1 && free.length < 3; y++) for (let x = w.x0; x < w.x1 && free.length < 3; x++) { const i = y * w.size + x; if (!w.bld[i] && !w.zone[i] && !w.water[i] && !w.trees[i] && !w.net[i] && !w.hazard[i]) free.push(i); } for (const i of free) w.farm[i] = 0x21; w.trees[free[0]] = 1; w.hazard[free[1]] = 1; expect(text(again(g))).toBe(text(g)); const s = plain(g.save()), h = Game.load(s); expect(h.world.farm.filter(v => v).length).toBe(3); });
});

describe('ceilings nobody goes round', () => {
  let g; beforeEach(() => { g = city(); });
  it('an effect that has no ceiling is an error', () => { knobs.wear = { effects: (sim, fx) => { fx.gold = 5; } }; expect(() => effects(g.sim, {})).toThrow(); });
  it('what is not a number moves nothing', () => { knobs.wear = { effects: (sim, fx) => { fx.traffic += NaN; } }; const fx = { traffic: 0.2 }; effects(g.sim, fx); expect(fx.traffic).toBe(0.2); });
});

describe('what is dark', () => {
  let g; beforeEach(() => { g = fill(Game.load(structuredClone(base))); });
  const paths = (s, at = []) => (s.dark ? [at] : s.t === 'rec' ? [s.need, s.may].flatMap(o => Object.entries(o).flatMap(([k, q]) => paths(q, [...at, k]))) : s.t === 'list' || s.t === 'dict' ? paths(s.of, [...at, '*']) : []);
  const found = (v, p) => (v === undefined ? false : !p.length ? true : p[0] === '*' ? Object.values(v).some(q => found(q, p.slice(1))) : found(v[p[0]], p.slice(1)));
  it.each(SLOTS)('%s: is in the save, and in no picture of the city', k => { const save = plain(g.save()).state, sent = ['members', 'visitors'].map(audience => new CityStream(g, { epoch: 'e', audience }).whole().state); for (const p of paths(SHAPES[k])) { expect(found(save[k], p), p.join('.')).toBe(true); for (const s of sent) expect(found(s[k], p), p.join('.')).toBe(false); } });
  it('the check of a system never sees the slot of another before it has been cleaned', () => { let seen; knobs.times = { check: (slot, { state }) => { seen = state.legality; return slot; } }; const s = plain(g.save()); s.state.legality.controls = { rotto: 1 }; Game.load(s); expect(seen).toBeUndefined(); });
  it('no system has a hook that goes round the ceilings', () => { for (const k of SYSTEMS) for (const name of ['pull', 'visitors', 'taxPoints', 'maxLevel', 'sproutRate']) expect(FEATURES[k][name], `${k}.${name}`).toBeUndefined(); });
});
