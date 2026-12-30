// J - Vocazioni (docs/vita/J-vocazioni.md): the table, the month, titles, turns, the company, the young firms, the money, what is told to the others, and what a broken save may not do.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import * as desk from '../src/core/life/desk.js';
import * as J from '../src/core/life/vocation.js';
import * as T from '../src/core/life/vocation-table.js';
import { picture } from '../src/core/life/vocation-view.js';
import { taxPoints } from '../src/core/life/districts.js';
import { finish } from '../src/core/planner.js';
import { CityApi } from '../src/api/index.js';
import { snapshotOf } from '../src/core/region.js';
import { cleanSnapshot } from '../src/net/protocol.js';
import { headlinesOf } from '../src/core/life/film.js';
import { curve } from '../src/core/sim/util.js';
import { plain, town } from './life-town.js';
import { base, open, grown, step, firms, known } from './vocation-town.js';
vi.mock('../src/core/life/vocation.js', async f => ({ ...await f(), ready: true }));
vi.setConfig({ testTimeout: 120000, hookTimeout: 120000 });
const { VOC, VOCATIONS, TRADES, TRADES_OF, P } = T, text = g => JSON.stringify(g.save());
let g, V; beforeAll(() => { base(); }); beforeEach(() => { g = open(); V = g.state.vocation; });

describe('the table', () => {
  it('has eight vocations, each with trades from 1900 on, its building, two chapters and three names', () => { expect(VOC).toHaveLength(8); for (const k of VOC) { const v = VOCATIONS[k]; expect(TRADES_OF[k].length, k).toBeGreaterThan(3); expect(TRADES_OF[k].filter(t => t.chapter === 2), k).toHaveLength(1); expect(v.titles).toHaveLength(3); expect(v.titles.some(t => !t[1]), k).toBe(true); expect(T.SEEDS).toContain(v.seed); } expect(new Set(Object.values(TRADES).map(t => t.n)).size).toBe(33); });
  it('knows rise, decline and rebirth: the second chapter grows while the first falls, and nobody is on top for ever', () => { for (const k of VOC) { const old = [1900, 1940, 1980, 2020, 2060, 2100, 2150].map(y => curve(VOCATIONS[k].old, y)), neu = [2000, 2050, 2100].map(y => curve(VOCATIONS[k].neu, y)); expect(old.at(-1), k).toBeLessThan(Math.max(...old) * .7); expect(neu[1], k).toBeGreaterThan(neu[0] + .3); } const first = y => VOC.reduce((a, k) => (T.marketAt(k, y) > T.marketAt(a, y) ? k : a)); expect(new Set([1905, 1950, 1975, 2005, 2040].map(first)).size).toBeGreaterThan(2); });
  it('gives something and asks something, always', () => { for (const k of VOC) { const p = T.PRICE[k](1), good = Object.entries(p).filter(([q, v]) => (['pollution', 'traffic', 'rent', 'power', 'water', 'waste', 'crime'].includes(q) ? v < 0 : v > 0)), bad = Object.entries(p).length - good.length; expect(bad, k).toBeGreaterThan(0); expect(good.length + VOCATIONS[k].gain, k).toBeGreaterThan(.6); } });
  it('names no firm, product, person or place that exists', () => {
    const words = JSON.stringify([VOCATIONS, TRADES, T.LEVEL_NAMES, T.RIVALS]) + Array.from({ length: T.COMPANIES }, (_, n) => T.companyName('motori', n)).join(' '), real = /\b(ferrari|lamborghini|maserati|ducati|fiat|lancia|pagani|vespa|piaggio|google|apple|microsoft|amazon|olivetti|intel|nvidia|tesla|enel|eni|barilla|ferrero|campari|cinecitt|hollywood|netflix|disney|rimini|riccione|portofino|capri|amalfi|maranello|modena|torino|milano|napoli|genova|venezia|silicon valley|motor valley|pfizer|bayer|menarini|costa crociere|fincantieri|riva del garda)\b/i;
    expect(words).not.toMatch(real);
  });
});

describe('the month', () => {
  it('never draws from the chances of the city', () => { const s = g.sim.rng.s; step(g, 12); expect(g.sim.rng.s).toBe(s); expect(V.rng).toBeGreaterThan(0); });
  it('gives the same city whenever it is saved and opened', () => { const a = open(), b = open(); a.runDays(75); b.runDays(17); const c = Game.load(plain(b.save())); c.runDays(58); expect(text(c)).toBe(text(a)); });
  it('keeps every figure inside its scale for forty years', () => { for (let i = 0; i < 48; i++) step(g, 10); for (const k of VOC) { const q = V.v[k]; for (const f of ['craft', 'fame', 'power', 'near', 'chain', 'place', 'seed']) { expect(q[f], `${k} ${f}`).toBeGreaterThanOrEqual(0); expect(q[f], `${k} ${f}`).toBeLessThanOrEqual(1); } expect(q.level).toBeLessThan(5); } const share = VOC.reduce((a, k) => a + V.v[k].share, 0); expect(share).toBeGreaterThan(0); expect(share).toBeLessThan(.6); });
  it('puts a trade only where it can be: offices and shops, or workshops of the right industry', () => { step(g, 60); const own = firms(g).filter(b => b.trade); expect(own.length).toBeGreaterThan(3); for (const b of own) { const t = TRADES[b.trade]; expect(/^C/.test(b.type)).toBe(t.host === 'C'); if (t.host === 'I') expect(b.sector).toBe(t.sector); } });
  it('moves a few people a month and dismisses nobody', () => { const people = () => firms(g).reduce((a, b) => a + (b.people || 0), 0), before = people(), was = V.v.sapori.share; step(g); expect(people()).toBe(before); expect(Math.abs(V.v.sapori.share - was)).toBeLessThan(.08); });
  it('makes two trades easier and two harder, from the seed', () => { const r = J.rootsOf(g.state), l = Object.values(r); expect(l.filter(v => v > 1)).toHaveLength(2); expect(l.filter(v => v < 1)).toHaveLength(2); expect(J.rootsOf({ seed: g.state.seed + 1 })).not.toEqual(r); });
  it('counts seeds, courses and a direction', () => { const D = finish(J.look(g.sim)); expect(J.seedOf(D, 'motori', 'v_pista')).toBeGreaterThan(J.seedOf(D, 'motori') + .1); const q = { craft: .2, fame: .1, share: .15, near: .5, chain: .5, seed: 0, market: 1 }, plainMonth = J.learnt(q, 'motori', { goal: null, train: 0, grown: 0, learn: .8 }), pushed = J.learnt(q, 'motori', { goal: 'motori', train: 1, grown: 0, learn: .8 }); expect(pushed.craft).toBeGreaterThan(plainMonth.craft); });
  it('at most two trades are of the third level, and none with few firms', () => { for (const k of ['motori', 'digitale', 'sapori', 'arte']) known(g, k, 0, { share: .2 }); step(g); expect(VOC.filter(k => V.v[k].level >= 3).length).toBeLessThan(3); });
});

describe('names', () => {
  const ripe = () => { g.state.population = Math.max(g.state.population, 2000); const all = firms(g, 'C'); known(g, 'arte', all.length, { held: 23 }); for (const b of all) b.people = Math.max(b.people, 60); };
  it('arrive after two years at the third level, are told in the paper and in the film, and please', () => {
    ripe(); const thanks = g.state.desk?.thanks || 0, seen = []; g.on('news', n => seen.push(n)); step(g); expect(V.v.arte.title).toBe(g.state.totalDays); const name = J.rank(g.sim)[0].title; expect(VOCATIONS.arte.titles.map(t => t[0])).toContain(name); expect(V.past.find(p => p.kind === 'title')).toMatchObject({ k: 'arte' }); expect(g.state.desk.thanks).toBeGreaterThan(thanks);
    expect(J.summary(g, g.state.totalDays)).toContain(name); expect(JSON.stringify(g.state.news ?? seen)).toContain(name); expect(headlinesOf([{ kind: 'news', text: `«${name}»` }])[0]).toContain(name);
  });
  it('go after five years in which the trade has lost its strength', () => { ripe(); step(g); Object.assign(V.v.arte, { craft: .05, fame: .02 }); for (const b of firms(g)) delete b.trade; V.v.arte.low = P.LOST_MONTHS; step(g); expect(V.v.arte.title).toBeUndefined(); expect(V.past.some(p => p.kind === 'lost')).toBe(true); });
  it('reach the gulf, and a broken one does not', () => { expect(snapshotOf(town()).craft).toBeUndefined(); ripe(); step(g); const p = snapshotOf(g); expect(p.craft).toMatchObject({ v: 'arte', level: 3 }); expect(cleanSnapshot(p).craft).toEqual(p.craft); for (const craft of [{ v: 'constructor', level: 2 }, { v: 'arte', level: 9 }, 'arte', null, { v: ['arte'], level: 1 }]) expect(cleanSnapshot({ ...p, craft }).craft).toBeUndefined(); expect(cleanSnapshot({ ...p, craft: { v: 'arte', level: 3, title: '<b>x</b>'.repeat(40) } }).craft.title.length).toBeLessThan(60); });
});

describe('second chapters', () => {
  const late = () => { g.state.year = 2032; known(g, 'motori', 30, { craft: .7 }); };
  it('are asked about once, and «Lascia fare» is free', () => { late(); V.v.motori.share = .2; g.state.desk.since.vocation = -1e6; g.state.desk.last = -1e6; step(g); const m = [g.state.desk.open, ...(g.state.desk.queue || [])].find(q => q?.kind === 'voc_turn'); expect(m).toBeTruthy(); const c = J.kinds.voc_turn.card(g, m); expect(c.def).toBe('lascia'); const free = c.choices.find(o => o.id === 'lascia'); expect(free.price ?? 0).toBe(0); expect(free.yearly ?? 0).toBe(0); for (const o of c.choices) expect(o.then.length).toBeGreaterThan(20); });
  it('come much sooner to who renews', () => { const years = stance => { const q = { ...V.v.motori, craft: .7, seed: .6, turn: 0 }; let n = 0; while (q.turn < 1 && n < 3000) { q.turn += P.TURN[stance] * (.45 + .55) * (.7 + .5 * q.seed) / P.TURN_MONTHS; n++; } return n / 12; }; expect(years('rinnova')).toBeLessThan(15); expect(years('lascia')).toBeGreaterThan(40); });
  it('cost only while they last', () => { late(); step(g); V.v.motori.stance = 'rinnova'; V.v.motori.turn = .5; expect(T.costOf(g.state).turn.motori).toBeGreaterThan(0); expect(T.costOf(g.state, true).turn.motori).toBeUndefined(); V.v.motori.turn = 1; expect(T.costOf(g.state).turn.motori).toBeUndefined(); });
});

describe('the large company', () => {
  const bid = odds => { known(g, 'arte', 20); step(g); V.goal = 'arte'; V.bid = { k: 'arte', jobs: 60, odds, until: g.state.totalDays + 10, name: 'Teatri Orlustra', to: 'Portalto', full: true, pay: 200, aid: 30 }; g.state.funds = 50000; g.state.sandbox = false; };
  it('is paid only if it comes', () => { bid(100); let f = g.state.funds; step(g); expect(V.lead).toMatchObject({ k: 'arte', jobs: 60, aid: 30 }); expect(f - g.state.funds).toBe(200); expect(g.world.buildings.get(V.lead.id).trade).toBeTruthy(); g = open(); V = g.state.vocation; bid(0); f = g.state.funds; step(g); expect(V.lead).toBeUndefined(); expect(g.state.funds).toBe(f); expect(V.past.at(-1).kind).toBe('missed'); });
  describe('its question', () => {
    let m; beforeEach(() => { known(g, 'arte', 20); step(g); V.goal = 'arte'; m = { kind: 'voc_lead', data: { v: VOC.indexOf('arte'), jobs: 60, a: 0, b: 1, name: 0 } }; });
    it('says beforehand what the offer costs if it goes well, and that is what is paid', () => { const c = J.kinds.voc_lead.card(g, m).choices; expect(c.map(q => q.id)).toEqual(['full', 'half', 'no']); expect(c[0].price).toBeUndefined(); for (const q of c.slice(0, 2)) { delete V.bid; J.kinds.voc_lead.answer(g.sim, m, q.id); expect(V.bid.pay).toBe(q.later); } });
  });
  it('does not come on credit', () => { bid(100); g.state.funds = 10; step(g); expect(V.lead).toBeUndefined(); expect(g.state.funds).toBe(10); });
  it('leaves with six months of notice when it is unhappy, and moves with its building', () => { bid(100); step(g); V.lead.mood = 1; V.v.arte.cyc = -.4; step(g); expect(V.lead.leaving - g.state.totalDays).toBe(P.NOTICE); g.removeBuilding(V.lead.id); expect(V.lead.id).toBeUndefined(); step(g); expect(V.lead.id).toBeTruthy(); step(g, 6); expect(V.lead).toBeUndefined(); expect(V.past.some(p => p.kind === 'gone')).toBe(true); });
  it('has odds between 8 and 85 in a hundred, better with the full offer', () => { for (const k of VOC) for (const power of [0, .5, 1]) { V.v[k].power = power; const a = J.oddsOf(V, k, false), b = J.oddsOf(V, k, true); expect(a).toBeGreaterThanOrEqual(8); expect(b).toBeLessThanOrEqual(85); expect(b).toBeGreaterThanOrEqual(a); } });
});

describe('young firms', () => {
  /** Four hundred months with eight garages always open, on ground of this value: how many closed, and how many of them for the rent. */
  const live = value => { g = open(); V = g.state.vocation; const own = known(g, 'digitale', 25), day = g.state.totalDays; for (let i = 0; i < 400; i++) { g.world.value.fill(value); known(g, 'digitale', 25); for (const b of own) b.people = 30; g.state.totalDays = day; V.young = own.slice(0, 8).map((b, n) => ({ id: b.id, k: 'digitale', name: `Officina ${n}`, day })).sort((p, q) => p.id - q.id); step(g); } return { dear: V.sum.dear || 0, shut: V.sum.shut || 0 }; };
  it('close twice as often where rents are high', () => { const low = live(80), high = live(180); expect(high.shut).toBeGreaterThan(2 * low.shut); expect(high.dear).toBeGreaterThan(high.shut * .7); });
  it('are born where a trade is known, and one grows up in ten years', () => { let born = 0; for (let i = 0; i < 1500 && !V.sum.grown; i++) { for (const b of known(g, 'digitale', 25)) b.people = 30; V.v.salute.craft = V.v.arte.craft = .7; g.world.value.fill(60); step(g); born = V.sum.born || 0; } expect(born).toBeGreaterThan(0); expect(V.sum.grown).toBe(1); expect(V.past.some(p => p.kind === 'grown')).toBe(true); });
});

describe('buildings that change', () => {
  it('a larger building takes the trade most of its people had, and the company with it', () => { const [a, b, c] = known(g, 'arte', 3); a.people = 40; b.people = 30; c.trade = 6; c.people = 20; V.lead = { k: 'arte', name: 'x', jobs: 50, aid: 0, until: 0, day: 0, mood: 50, id: b.id }; const h = J.held(g, [a.id, b.id, c.id]); expect(h).toMatchObject({ trade: a.trade, lead: true }); const n = firms(g, 'C').find(q => ![a.id, b.id, c.id].includes(q.id)); delete n.trade; J.handed(g, h, n); expect(n.trade).toBe(a.trade); expect(V.lead.id).toBe(n.id); });
  it('outside the system nothing is held', () => { const q = town(); expect(J.held(q, [1])).toBeNull(); expect(() => J.handed(q, null, {})).not.toThrow(); });
});

describe('money', () => {
  it('what the window says is what the books take', () => { known(g, 'motori', 15); V.goal = 'motori'; V.effort = 3; V.train = 120; V.from = g.state.totalDays - 2000; step(g); g.sim.policyChanged(); const p = picture(g), I = {}, E = {}; J.book(g.sim, I, E); expect(p.cost.year).toBeGreaterThan(0); expect(Math.abs(p.cost.year - E.vocation) / p.cost.year).toBeLessThan(.05); expect(p.gain.year).toBe(Math.round(I.vocation)); });
  it('a direction with no market or no place costs nothing and waits', () => { V.goal = 'digitale'; g.state.year = 1905; step(g); expect(T.active(g.state)).toBe(false); expect(T.costOf(g.state).push).toBe(0); expect(picture(g).waiting).toMatch(/presto/); });
  it('memory of a trade that has died weighs on the city, and fades', () => { known(g, 'motori', 10); step(g); Object.assign(V.v.motori, { lived: .35, cyc: -.4 }); g.state.year = 2060; step(g); const q = V.v.motori; expect(q.grief).toBeGreaterThan(.05); expect(T.flowOf(V, 'motori').approval).toBeLessThan(0); expect(T.idleOf(V)).toBeLessThan(1); const was = q.grief; step(g, 60); expect(q.grief ?? 0).toBeLessThan(was); });
  it('rents go up with the trades that raise them, never more than the ceiling', () => { expect(T.rentPush({})).toBe(0); for (const k of VOC) Object.assign(V.v[k], { share: 1, power: 1 }); expect(T.rentPush(g.state)).toBe(T.RENT_MOST); });
});

describe('trade districts', () => {
  it('draw firms of that trade and pay with lower taxes', () => {
    const w = g.world, [b] = known(g, 'arte', 6); w.district ??= new Uint8Array(w.size * w.size); w.district.fill(1); g.state.districts = { next: 2, list: [{ id: 1, name: 'Scena', color: 1, rules: { trade: 'arte', relief: 30 } }] };
    const other = firms(g, 'C').find(q => !q.trade), less = taxPoints(g, b, 'C'); expect(less).toBeLessThan(0); if (other) expect(taxPoints(g, other, 'C')).toBe(0); expect(picture(g).cost.relief).toBeGreaterThanOrEqual(0); const near = V.v.arte.near; step(g); expect(V.v.arte.zoned).toBeGreaterThan(0); expect(near).toBeDefined();
  });
  it('go with the system, and so do the trades', () => { const w = g.world; known(g, 'arte', 6); w.district ??= new Uint8Array(w.size * w.size); g.state.districts = { next: 2, list: [{ id: 1, name: 'Scena', color: 1, rules: { trade: 'arte', relief: 30, quiet: true } }] }; delete g.state.desk.turned; expect(g.setLife('vocation', false)).toEqual({ ok: true }); expect(g.state.vocation).toBeUndefined(); expect(firms(g).some(b => b.trade)).toBe(false); expect(g.state.districts.list[0].rules).toEqual({ quiet: true }); });
});

describe('commands', () => {
  let api, call; beforeEach(() => { api = new CityApi(g, { actor: 'prova' }); api.room.guard.level = 'act'; call = (n, i) => api.call(n, i); });
  it('one direction in two years, and it can always be dropped', async () => { expect((await call('set_vocation', { vocation: 'motori' })).ok).toBe(true); const no = await call('set_vocation', { vocation: 'arte' }); expect(no.ok).toBe(false); expect(no.error.message).toMatch(/da poco/); expect((await call('set_vocation', { vocation: 'nessuna' })).ok).toBe(true); expect(V.goal ?? g.state.vocation.goal).toBeUndefined(); });
  it('the sea is refused where there is none', async () => { g.sim.coastShare = 0; const r = await call('set_vocation', { vocation: 'mare' }); expect(r.ok).toBe(false); expect(r.error.message).toMatch(/non c’è mare/); });
  describe('in a land that has grown', () => {
    let wide, ask, row; beforeEach(async () => { wide = grown(); known(wide, 'turismo', 14); step(wide); const q = new CityApi(wide, { actor: 'prova' }); q.room.guard.level = 'act'; ask = (n, i) => q.call(n, i); row = (await ask('vocation', { vocation: 'turismo' })).data.vocations[0].missing.find(m => m.command === 'create_district'); });
    it('the district it proposes, drawn as it says, holds the firms of the trade', async () => { expect(wide.world.ox).toBeGreaterThan(0); expect(row).toBeTruthy(); const made = await ask('create_district', row.input); expect(made.ok).toBe(true); const r = await ask('set_district_rule', { district: made.data.district, rule: 'trade', value: 'turismo' }); expect(r.ok).toBe(true); const { trades, tradeAll } = (await ask('districts', { district: made.data.district })).data.facts; expect(trades.turismo).toBeGreaterThan(tradeAll.turismo / 4); });
  });
  it('says why, what is missing and with which command', async () => { known(g, 'motori', 10); step(g); const { data } = await call('vocation', { vocation: 'motori' }), q = data.vocations[0]; expect(q.why).toHaveLength(4); expect(q.missing.length).toBeGreaterThan(0); for (const m of q.missing) { expect(m.text.length).toBeGreaterThan(5); if (m.command) expect(m.input).toBeTruthy(); } expect(JSON.stringify(data)).not.toMatch(/NaN|undefined|Infinity/); });
  it('is part of the status, and of nothing in a city without', async () => { expect((await call('status', {})).data.vocation).toBeTruthy(); const other = new CityApi(town(), { actor: 'prova' }); expect((await other.call('status', {})).data.vocation).toBeUndefined(); expect((await other.call('vocation', {})).ok).toBe(false); });
});

describe('a broken save', () => {
  const hostile = effort => { const o = plain(open().save()); o.state.vocation = { effort, train: 50, goal: '__proto__', from: 1e12, rng: 'x', v: { motori: { craft: 1e9, fame: NaN, turn: 'a', level: 77 }, constructor: { craft: 1 }, banche: {} }, lead: { k: 'zzz', id: 999999 }, bid: { k: 'mare', until: 1e15 }, young: [{ id: 123456, k: 'arte', name: '<script>' }, 7], past: Array(500).fill({ day: 1, kind: 'title', k: 'mare', n: 99 }), sum: { trades: { 999: 5, 1: 'x' } } }; o.world.buildings.forEach((b, i) => { b.trade = i % 50 - 5; }); return o; };
  it('opens, and lives on', () => { const h = Game.load(hostile(3)); expect(() => h.runDays(62)).not.toThrow(); const v = h.state.vocation; expect(v.effort).toBeLessThan(4); expect(v.goal === undefined || VOC.includes(v.goal)).toBe(true); expect(Object.keys(v.v).every(k => VOC.includes(k))).toBe(true); for (const b of h.world.buildings.values()) if (b.trade !== undefined) expect(TRADES[b.trade]).toBeTruthy(); expect(Number.isFinite(h.state.funds)).toBe(true); expect(JSON.stringify(picture(h))).not.toMatch(/NaN|Infinity/); });
  it('loses the system when what a person decides makes no sense, and no trade is left behind', () => { const h = Game.load(hostile(99)); expect(h.state.vocation).toBeUndefined(); expect(firms(h).some(b => b.trade !== undefined)).toBe(false); expect(() => h.runDays(31)).not.toThrow(); });
});
