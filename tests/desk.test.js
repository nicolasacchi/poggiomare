// The mayor's desk, the switches, the ceilings and the hooks of the second group (docs/VITA2.md), with six systems made for the test.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { SYSTEMS, FEATURES, LIFE_LIMIT, LIFE_LINES, LIFE_ISSUES, effects, worries, market, losses } from '../src/core/life/index.js';
import * as desk from '../src/core/life/desk.js';
import { KINDS } from '../src/core/life/desk-kinds.js';
import { POLL_CAP, LEAST_TAX, ROW_SLOT } from '../src/core/life/tables.js';
import { CityApi } from '../src/api/index.js';
import { CityStream, Mirror, digestOfGame } from '../src/net/city-stream.js';
import { DEPT_IDS } from '../src/core/council/departments.js';
import { town, plain, street, again } from './life-town.js';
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
const bare = () => Game.load(structuredClone(base)), text = g => JSON.stringify(g.save());
/** A town where these are on; grown: old enough to be asked anything. */
const with_ = (list = SYSTEMS, { grown = true } = {}) => { const g = bare(); if (grown) g.state.totalDays += 3600; desk.founded(g, list); if (grown) for (const k in g.state.desk.since) g.state.desk.since[k] -= 1000; g.sim.policyChanged(); return g; };
const D = g => g.state.desk, put = (g, kind, more) => desk.put(g.sim, { kind, ...more }), go = (g, n, each) => pass(g, n, desk.daily, each);

describe('who makes the days pass from a program', () => {
  let g, api; beforeEach(() => { g = with_(); api = new CityApi(g, { actor: 'prova' }); put(g, 'lean'); });
  it('is stopped by a question that is in no hurry too, and finds it in status', async () => { const { data } = await api.call('advance', { days: 90, until: 'event' }); expect(data.days).toBeLessThan(90); expect(data.stopped_by).toContain('Titolo lean'); expect(data.desk).toMatchObject({ open: 'lean' }); expect((await api.call('status')).data.desk).toMatchObject({ open: 'lean', title: 'Titolo lean' }); });
  it('hears nothing of it when it does not ask to stop', async () => { expect((await api.call('advance', { days: 30 })).data.days).toBe(30); });
});

describe('one question at a time', () => {
  let g; beforeEach(() => { g = with_(); });
  it('is kept, then laid at the end of the day, for sixty days', () => { expect(put(g, 'drains', { at: { x: 40, y: 40 }, data: { tiles: 12 } })).toBe(true); expect(D(g).open).toBeUndefined(); go(g, 1); expect(D(g).open).toMatchObject({ kind: 'drains', of: 'wear', urgency: 1, data: { tiles: 12 } }); expect(desk.daysLeft(g.state)).toBe(60); expect(desk.waiting(g.state)).toBe(1); });
  it('the same is not kept twice, nor what is of a system that is off, nor what nobody asks', () => { expect([put(g, 'drains'), put(g, 'drains')]).toEqual([true, false]); go(g, 1); expect(put(g, 'drains')).toBe(false); expect(put(g, 'boh')).toBe(false); expect(desk.put(with_(['times']).sim, { kind: 'drains' })).toBe(false); });
  it('without an answer it goes as the card said, and takes no money', () => { put(g, 'bill'); go(g, 1); const { funds } = g.state; go(g, 60); expect(D(g).open).toBeUndefined(); expect(told).toEqual([['bill', 'no', true]]); expect(g.state.funds).toBe(funds); expect(D(g).past.at(-1)).toMatchObject({ kind: 'bill', by: 'default', choice: 'no', label: 'No' }); });
  it('rests for its years, twice as long after a silence, one and a half on easy', () => { put(g, 'bill'); go(g, 62); go(g, 5 * 360); expect(put(g, 'bill')).toBe(false); go(g, 5 * 360); expect(put(g, 'bill')).toBe(true); g = with_(); g.state.difficulty = 'easy'; put(g, 'bill'); go(g, 1); g.answerMatter(D(g).open.id, 'no'); go(g, 7 * 360); expect(put(g, 'bill')).toBe(false); go(g, 200); expect(put(g, 'bill')).toBe(true); });
  it('the next one waits sixty days, thirty if it is better soon, none if it is for now', () => { for (const [kind, gap] of [['bill', 60], ['drought', 30], ['snow', 0]]) { g = with_(); put(g, 'drains'); go(g, 1); g.answerMatter(D(g).open.id, 'no'); put(g, kind); let n = 0; while (!D(g).open && n < 99) { go(g, 1); n++; } expect(n, kind).toBe(Math.max(1, gap)); } });
  it('what cannot wait takes the place of the open one, which comes back with all its days', () => { put(g, 'drains'); go(g, 30); put(g, 'snow'); go(g, 1); expect(D(g).open.kind).toBe('snow'); expect(D(g).queue.map(m => m.kind)).toEqual(['drains']); g.answerMatter(D(g).open.id, 'yes'); go(g, 60); expect(D(g).open.kind).toBe('drains'); expect(desk.daysLeft(g.state)).toBe(60); });
  it('what has waited too long goes by itself, unseen, and is told', () => { const seen = []; g.on('matter', e => seen.push(e)); put(g, 'drains'); go(g, 1); put(g, 'bill'); go(g, 200, () => { if (D(g).open) { D(g).open.until = g.state.totalDays + 60; } }); expect(told).toEqual([['bill', 'no', true]]); expect(seen.find(e => e.op === 'default')).toMatchObject({ kind: 'bill', unseen: true, then: 'Resta tutto com’è.' }); });
  it('what makes no sense any more goes without a word', () => { put(g, 'drains'); go(g, 1); knobs.valid = () => false; go(g, 1); expect(D(g).open).toBeUndefined(); expect(told).toEqual([]); });
  it('the queue is short: the lowest and newest goes out for what is worth more', () => { for (const k of ['drains', 'bill', 'lean', 'dear', 'nets', 'bid']) expect(put(g, k), k).toBe(true); expect(put(g, 'winter')).toBe(false); expect(put(g, 'snow')).toBe(true); expect(D(g).queue.length).toBe(6); expect(D(g).queue.some(m => m.kind === 'bid')).toBe(false); });
  it('nothing that can wait in the first two years of a city, or of a system switched on later', () => { g = with_(SYSTEMS, { grown: false }); g.state.totalDays = 0; for (const k in D(g).since) D(g).since[k] = 0; expect(put(g, 'drains')).toBe(false); expect(put(g, 'drought')).toBe(false); expect(put(g, 'snow')).toBe(true); g = with_(['wear']); desk.turn(g, 'times', true); expect([put(g, 'drains'), put(g, 'lean')]).toEqual([true, false]); });
  it('nor in the month before a vote', () => { g.state.politics = { on: true, next: g.state.totalDays + 20 }; put(g, 'drains'); go(g, 19); expect(D(g).open).toBeUndefined(); g.state.politics.next += 1440; go(g, 1); expect(D(g).open.kind).toBe('drains'); });
  it('since() tells a system how long it has been quiet', () => { expect(desk.since(g.sim, 'vocation')).toBe(1e6); put(g, 'voc_turn'); expect(desk.since(g.sim, 'vocation')).toBe(0); go(g, 1); g.answerMatter(D(g).open.id, 'no'); go(g, 100); expect(desk.since(g.sim, 'vocation')).toBe(100); });
  it('with all of them shouting every day, never two cards and never more than twelve in a year', () => {
    let most = 0; const cards = []; g.on('matter', e => { if (e.op === 'open') cards.push(g.state.totalDays); }); go(g, 12 * 360, k => { for (const kind in KINDS) put(g, kind); most = Math.max(most, desk.waiting(g.state)); if (D(g).open && k % 9 === 0) g.answerMatter(D(g).open.id, 'no'); });
    expect(most).toBe(1); const urgent = Object.keys(KINDS).filter(k => KINDS[k].urgency === 3); expect(cards.length).toBeGreaterThan(20); knobs.valid = (sim, m) => !urgent.includes(m.kind); // what is for now has its own years of rest, written by its system
    const calmer = []; g = with_(); g.on('matter', e => { if (e.op === 'open') calmer.push(g.state.totalDays); }); go(g, 12 * 360, k => { for (const kind in KINDS) if (!urgent.includes(kind)) put(g, kind); if (D(g).open && k % 9 === 0) g.answerMatter(D(g).open.id, 'no'); }); for (const d of calmer) expect(calmer.filter(q => q >= d && q < d + 360).length).toBeLessThanOrEqual(12);
  });
});

describe('the old proposals and the committees', () => {
  let g, offer; beforeEach(() => { g = with_(); offer = { id: 5, kind: 'park', title: 'Prova', text: 'Testo', expires: g.state.totalDays + 60, data: {} }; });
  it('ask for room and count as a card; without a desk nothing changes', () => { expect(desk.asCard(g.sim, () => offer)).toBe(offer); expect(D(g).asked.length).toBe(1); expect(desk.free(g.sim)).toBe(false); const b = bare(); expect([1, 2, 3].map(() => desk.asCard(b.sim, () => offer))).toEqual([offer, offer, offer]); expect(b.state.desk).toBeUndefined(); });
  it('one on the table, none beside a card, and the hidden ones lose no day', () => { g.state.offers.push(offer, { ...offer, id: 6 }); expect(desk.offers(g.state).map(o => o.id)).toEqual([5]); const b = bare(); b.state.offers.push(offer, { ...offer, id: 6 }); expect(desk.offers(b.state).length).toBe(2); put(g, 'snow'); const left = offer.expires - g.state.totalDays; go(g, 10); expect(desk.offers(g.state)).toEqual([]); expect(offer.expires - g.state.totalDays).toBe(left); });
  it('the help of the region comes before what can wait', () => { put(g, 'drains'); go(g, 1); g.state.offers.push({ ...offer, kind: 'rescue' }); go(g, 1); expect(D(g).open).toBeUndefined(); expect(desk.offers(g.state).map(o => o.kind)).toEqual(['rescue']); expect(D(g).queue[0].kind).toBe('drains'); });
  it('a committee without an answer keeps the desk busy', () => { g.state.politics = { on: true, next: g.state.totalDays + 900, groups: [{ id: 1, state: 'open' }] }; expect(desk.free(g.sim)).toBe(false); put(g, 'drains'); go(g, 5); expect(D(g).open).toBeUndefined(); g.state.politics.groups[0].yes = true; go(g, 1); expect(D(g).open.kind).toBe('drains'); });
});

describe('the answer', () => {
  let g, id; beforeEach(() => { g = with_(); g.state.sandbox = false; g.state.funds = 5000; put(g, 'drains'); go(g, 1); id = D(g).open.id; });
  it('costs what the card says, in the row of its system', () => { const was = g.state.budget.ytd.expense.wear || 0; expect(g.answerMatter(id, 'yes', { preview: true })).toMatchObject({ ok: true, cost: 100, preview: true }); expect(g.state.funds).toBe(5000); expect(g.answerMatter(id, 'yes', { who: 'anna' })).toMatchObject({ ok: true, cost: 100, yearly: 24 }); expect(g.state.funds).toBe(4900); expect(g.state.budget.ytd.expense.wear - was).toBe(100); expect(told).toEqual([['drains', 'yes', false]]); });
  it('the second one is told who came first', () => { g.answerMatter(id, 'no', { who: 'anna' }); expect(g.answerMatter(id, 'yes')).toEqual({ ok: false, error: 'Ha già risposto anna.' }); expect(told.length).toBe(1); });
  it('is refused when it cannot be, with a reason, and nothing moves', () => { const was = JSON.stringify(g.state); expect(g.answerMatter(id, 'mai').error).toBe('Manca il posto.'); expect(g.answerMatter(id, 'altro').ok).toBe(false); expect(g.answerMatter(id + 1, 'yes').ok).toBe(false); expect(JSON.stringify(g.state)).toBe(was); g.state.funds = 50; expect(g.answerMatter(id, 'yes').error).toMatch(/Fondi/); });
  it('a system may refuse it with a sentence or ask for more years of rest', () => { knobs.answer = () => 'Il ponte è già chiuso.'; expect(g.answerMatter(id, 'yes')).toEqual({ ok: false, error: 'Il ponte è già chiuso.' }); expect(D(g).open.id).toBe(id); knobs.answer = () => ({ rest: 20 }); g.answerMatter(id, 'yes'); go(g, 19 * 360); expect(put(g, 'drains')).toBe(false); go(g, 400); expect(put(g, 'drains')).toBe(true); });
});

describe('who may read what', () => {
  const SECRET = 'Titolo favour'; let g, api, page; beforeEach(() => { g = with_(); put(g, 'favour', { data: { gain: 777123 }, note: 'Dorsale' }); go(g, 1); api = new CityApi(g, { actor: 'prova' }); page = () => new CityStream(g, { epoch: 'e' }); });
  it.each(DEPT_IDS)('%s: a private question is read only by who answers it', async dept => { api.room.guard.holds = new Set([dept]); const r = await api.call('matters', {}), t = JSON.stringify(r); if (dept === 'sindaco') { expect(r.data.open).toMatchObject({ title: SECRET, you_may_answer: true }); return; } expect(r.data.open).toMatchObject({ private: true }); expect(t).not.toContain(SECRET); expect(t).not.toContain('favour'); for (const i of [{ choice: 'yes' }, { choice: 'yes', preview: true }, { choice: 'zz' }]) { const e = JSON.stringify(await api.call('answer_matter', { id: r.data.open.id, ...i })); expect(e).toContain('"ok":false'); expect(e).not.toContain(SECRET); expect(e).not.toContain('favour'); } });
  it('no page, no other answer and no line of the log says it', async () => { const all = [page().whole(), new CityStream(g, { epoch: 'e', audience: 'visitors' }).whole()]; for (const name of ['status', 'problems', 'offers', 'events', 'news', 'finances', 'council']) all.push(await api.call(name, {})); const t = JSON.stringify(all); for (const word of [SECRET, 'favour', '777123', 'Dorsale']) expect(t, word).not.toContain(word); expect(t).toContain('"private"'); });
  it('nor once it has been answered; the days of rest are for nobody', async () => { g.answerMatter(D(g).open.id, 'yes', { who: 'anna' }); api.room.guard.holds = new Set(['verde']); const t = JSON.stringify([page().whole(), await api.call('matters', {}), await api.call('events', {})]); for (const word of [SECRET, 'favour', '"rest"', '"dice"']) expect(t, word).not.toContain(word); });
  it('the page has the same city as the server, card and all', () => { const s = page(), m = new Mirror(plain(s.whole())); expect(m.digest()).toBe(digestOfGame(g)); g.answerMatter(D(g).open.id, 'no'); put(g, 'snow'); go(g, 1); m.apply(plain(s.frame({ live: true }))); expect(m.digest()).toBe(digestOfGame(g)); expect(m.state.desk.open.kind).toBe('snow'); expect(m.state.desk.rest).toBeUndefined(); });
  it('what is dark is in the save and nowhere else', async () => { Object.assign(g.state.times, { rng: 4123987, next: 912345 }); Object.assign(g.state.legality, { rng: 812731, grip: { '1_2': 61 } }); const { times, legality } = page().whole().state; for (const [o, k] of [[times, 'rng'], [times, 'next'], [legality, 'rng'], [legality, 'grip']]) expect(o, k).not.toHaveProperty(k); expect(JSON.stringify(await api.call('status', {}))).not.toMatch(/4123987|812731/); expect(plain(g.save()).state.times.rng).toBe(4123987); });
});

describe('in economia', () => {
  let g; const month = red => { g.state.funds = red ? -10 : 10; for (const _ of desk.month(g.sim)); };
  beforeEach(() => { g = with_(['wear']); g.state.sandbox = false; });
  it('after two months in the red, and back after six in the black', () => { month(true); expect(desk.lean(g.sim)).toBe(false); month(true); expect(desk.lean(g.sim)).toBe(true); for (let k = 0; k < 5; k++) month(false); expect(desk.lean(g.sim)).toBe(true); month(true); for (let k = 0; k < 5; k++) month(false); expect(desk.lean(g.sim)).toBe(true); month(false); expect(desk.lean(g.sim)).toBe(false); });
  it('says so in the paper without touching the chance of the city', () => { const { s } = g.sim.rng; month(true); month(true); expect(g.sim.rng.s).toBe(s); expect(g.state.news.some(n => n.type === 'lean')).toBe(true); });
  it('never where money is free, nor in a city without a desk', () => { g.state.sandbox = true; month(true); month(true); month(true); expect(desk.lean(g.sim)).toBe(false); expect(desk.lean(bare().sim)).toBe(false); });
});

describe('the goodwill of the six', () => {
  let g; beforeEach(() => { g = with_(); });
  it('stands between twelve below and ten above, whoever gives it', () => { const was = g.sim.goodwill; for (let k = 0; k < 9; k++) desk.thank(g.sim, 4); expect(g.sim.goodwill - was).toBeCloseTo(10); for (let k = 0; k < 9; k++) desk.thank(g.sim, -4); expect(g.sim.goodwill - was).toBeCloseTo(-12); });
  it('fades with the rest, and then there is room again', () => { desk.thank(g.sim, 10); for (let k = 0; k < 30; k++) desk.polled(g.sim); expect(desk.thank(g.sim, 4)).toBeCloseTo(4); });
});

describe('the switches', () => {
  const pick = n => SYSTEMS.filter((_, k) => n >> k & 1);
  it.each(Array.from({ length: 64 }, (_, n) => [n, pick(n).join('+') || 'none']))('combination %i, %s: founded, lived for a month, saved, opened, switched off', n => {
    const g = bare(), list = pick(n), on = () => SYSTEMS.filter(k => g.state[k] !== undefined); desk.founded(g, list); expect(on()).toEqual(list); expect(!!D(g)).toBe(list.length > 0); expect(!!g.world.farm).toBe(list.includes('country')); g.sim.policyChanged(); g.runDays(31);
    for (const side of ['income', 'expense']) for (const k in LIFE_LINES[side]) expect(k in g.state.budget.current[side], `${side} ${k}`).toBe(g.state[ROW_SLOT[k] ?? k] !== undefined); expect(text(again(g))).toBe(text(g));
    for (const k of list) { delete g.state.desk?.turned; expect(g.setLife(k, false), k).toEqual({ ok: true }); } expect(on()).toEqual([]); expect(D(g)).toBeUndefined(); expect(g.world.farm).toBeNull(); expect(text(again(g))).toBe(text(g));
  });
  it('none is a city of always, byte for byte', () => { const a = bare(), b = bare(); desk.founded(b, []); desk.founded(b, undefined); a.runDays(62); b.runDays(62); expect(text(b)).toBe(text(a)); });
  it('systems that do nothing leave the city as it would have been', () => { for (const k of SYSTEMS) knobs[k] = { month: function* () {} }; const a = bare(), b = with_(SYSTEMS, { grown: false }); a.runDays(62); b.runDays(62); expect([b.state.population, b.state.funds, b.state.approval, b.sim.rng.s]).toEqual([a.state.population, a.state.funds, a.state.approval, a.sim.rng.s]); });
  it('one a month, never in a challenge or in the editor, and only what there is', () => { const g = with_(['wear']); expect(g.setLife('wear', true).ok).toBe(false); expect(g.setLife('film', true).ok).toBe(false); expect(g.setLife('times', true)).toEqual({ ok: true }); expect(g.setLife('margins', true).error).toMatch(/30 giorni/); g.state.totalDays += 30; expect(g.setLife('margins', true).ok).toBe(true); g.state.totalDays += 30; g.state.challenge = { month: '2031-04' }; expect(g.setLife('margins', false).error).toMatch(/sfida/); });
  it('takes away its questions and leaves those of the others', () => { const g = with_(); put(g, 'drains'); go(g, 1); put(g, 'lean'); expect(desk.leaving(g, 'wear')[0]).toMatch(/domanda/); g.setLife('wear', false); expect(D(g).open).toBeUndefined(); expect(D(g).queue.map(m => m.kind)).toEqual(['lean']); expect(D(g).next).toBeGreaterThan(1); });
  it('a new city has those that are named, and a challenge only its own', () => { const o = { size: 'small', seed: 'v', era: 'x' }; expect(Game.create({ ...o, systems: ['wear', 'boh'] }).state.wear).toBeTruthy(); const g = Game.create(o); expect(SYSTEMS.some(k => g.state[k])).toBe(false); expect(g.state.desk).toBeUndefined(); });
});

describe('the ceilings', () => {
  let g; beforeEach(() => { g = with_(); });
  it('what the six give together stops at the limit of each effect, on both sides', () => { for (const sign of [1, -1]) { for (const k of SYSTEMS) knobs[k] = { effects: (sim, fx) => { for (const key in LIFE_LIMIT) fx[key] += sign * 3; } }; const fx = Object.fromEntries(Object.keys(LIFE_LIMIT).map(k => [k, 0.5])); effects(g.sim, fx); for (const k in LIFE_LIMIT) expect(fx[k], k).toBeCloseTo(0.5 + LIFE_LIMIT[k][sign > 0 ? 1 : 0]); } });
  it.each(Object.keys(POLL_CAP))('on %s their reasons in the poll are pressed together, each with its share', level => { g.state.difficulty = level; knobs.wear = { worries: (sim, w) => { w.streets = 90; } }; knobs.margins = { worries: (sim, w) => { w.homeless = 30; } }; const w = { taxes: 4 }; worries(g.sim, w); expect(w.taxes).toBe(4); expect(w.streets + w.homeless).toBeLessThanOrEqual(POLL_CAP[level]); expect(w.streets / w.homeless).toBeCloseTo(3); });
  it('taxes never lose more than a quarter', () => { const row = () => g.state.budget.current.income.taxC; g.sim.policyChanged(); const was = row(); knobs.legality = { taxes: (sim, t) => { t.C *= 0.1; } }; g.sim.policyChanged(); expect(was).toBeGreaterThan(0); expect(row() / was).toBeCloseTo(LEAST_TAX, 1); });
  it('every reason has its words, every row its slot', () => { for (const k in LIFE_ISSUES) expect(LIFE_ISSUES[k].length).toBeGreaterThan(5); for (const side of ['income', 'expense']) for (const k in LIFE_LINES[side]) expect(Object.keys(FEATURES)).toContain(ROW_SLOT[k] ?? k); });
  it('dear prices pass through the market, the dead through the losses', () => { knobs.times = { market: (sim, s, d) => d * 0.5, losses: () => ({ n: 10, weights: new Array(20).fill(1) }) }; expect(market(g.sim, 'tech', 2)).toBe(1); expect(losses(g.sim)).toEqual([{ n: 10, weights: new Array(20).fill(1) }]); g.runDays(31); const more = g.state.deaths, b = with_(); calm(); b.runDays(31); expect(more - b.state.deaths).toBeGreaterThan(80); expect(more - b.state.deaths).toBeLessThan(160); });
});

describe('the same city, however it is played', () => {
  let g; beforeEach(() => { g = with_(); knobs.wear = { effects: (sim, fx) => { fx.traffic += 0.02; }, book: (sim, inc, exp) => { exp.wear += 120; } }; knobs.legality = { effects: (sim, fx) => { fx.crime += 0.05; } }; g.sim.policyChanged(); g.runDays(33); });
  it('a street built in the middle of the month leaves every effect as it was', () => { const was = JSON.stringify(g.sim.fx); const [i] = street(g), n = g.world.size; g.exec({ tool: 'bulldoze', x0: i % n, y0: (i / n) | 0, x1: i % n, y1: (i / n) | 0 }); g.undo(); expect(JSON.stringify(g.sim.fx)).toBe(was); });
  it('saved and opened again on any day of a month it goes on the same', () => { const other = []; for (let d = 0; d < 30; d++) { if (d % 3 === 0) { const h = again(g); h.runDays(45 - d); other.push(text(h)); } g.runDays(1); } g.runDays(15); for (const t of other) expect(t).toBe(text(g)); });
  it('its row is paid like the others', () => { const was = g.state.budget.ytd.expense.wear || 0; g.runDays(30); expect(g.state.budget.ytd.expense.wear - was).toBeCloseTo(10, 0); });
});

describe('the fields', () => {
  let g, spot; const F = () => g.world.farm, at = i => ({ x: i % g.world.size, y: (i / g.world.size) | 0 });
  beforeEach(() => { g = with_(['country']); const w = g.world; g.state.sandbox = true; for (let i = w.y0 * w.size + w.x0; !spot && i < w.size * w.y1; i++) if (at(i).x >= w.x0 && at(i).x < w.x1 && g.preview({ tool: 'road', x0: at(i).x, y0: at(i).y, x1: at(i).x, y1: at(i).y }).ok && !w.net[i] && !w.trees[i] && !w.zone[i]) spot = i; F()[spot] = 0x23; });
  const road = () => { const { x, y } = at(spot); return { tool: 'road', x0: x, y0: y, x1: x, y1: y }; };
  it('go when something is laid on them and come back with the undo', () => { expect(g.exec(road()).ok).toBe(true); expect(F()[spot]).toBe(0); g.undo(); expect(F()[spot]).toBe(0x23); });
  it('are paid for, with a word', () => { g.state.sandbox = false; g.state.funds = 1e5; const free = g.preview(road()).cost; knobs.country = { takes: (game, tiles) => ({ cost: 7 * tiles.length, note: 'Un campo coltivato.' }) }; expect(g.preview(road())).toMatchObject({ cost: free + 7, warning: expect.stringContaining('campo') }); });
  it('go with the save, the frame and the page', () => { const { x, y } = at(spot), name = h => h.world.farm[(y - g.world.oy + h.world.oy) * h.world.size + x - g.world.ox + h.world.ox]; for (const frame of [undefined, 256]) expect(name(again(g, frame))).toBe(0x23); const s = new CityStream(g, { epoch: 'e' }), m = new Mirror(plain(s.whole())); expect(m.world.farm[spot]).toBe(0x23); F()[spot] = 0x11; g.emit('tiles', { x0: x, y0: y, x1: x, y1: y }); m.apply(plain(s.frame({ live: true }))); expect(m.world.farm[spot]).toBe(0x11); g.setLife('country', false); m.apply(plain(s.frame({ live: true }))); expect(m.world.farm.some(v => v)).toBe(false); expect(m.digest()).toBe(digestOfGame(g)); });
});

describe('the words for a program', () => {
  let g, api; beforeEach(() => { g = with_(); api = new CityApi(g, { actor: 'prova' }); put(g, 'drought'); go(g, 1); });
  it('reads the card, looks at the price, answers', async () => { const { open } = (await api.call('matters', {})).data; expect(open).toMatchObject({ kind: 'drought', department: 'acqua', urgency_level: 2, if_nobody_answers: 'no' }); expect(open.choices.map(c => [c.id, c.cost, c.allowed])).toEqual([['yes', 100, true], ['no', 0, true], ['mai', 0, false]]); expect((await api.call('answer_matter', { id: open.id, choice: 'yes', preview: true })).data).toMatchObject({ preview: true }); expect(await api.call('answer_matter', { id: open.id, choice: 'yes' })).toMatchObject({ ok: true, data: { done: true } }); expect((await api.call('matters', {})).data).toMatchObject({ open: null, last: [{ kind: 'drought', title: 'La siccità', label: 'Sì', answered: true, who: 'prova' }] }); });
  it('status and problems speak of it', async () => { expect((await api.call('status', {})).data.desk.open).toBe('drought'); const p = (await api.call('problems', { limit: 30 })).data.problems.find(q => q.id === 'matter'); expect(p.fixes.map(f => [f.command, f.input.choice])).toEqual([['answer_matter', 'yes'], ['answer_matter', 'no']]); });
  it('the owner turns a system off after having read what goes', async () => { const r = (await api.call('set_life', { system: 'times', on: false, preview: true })).data; expect(r.possible).toBe(true); expect(r.leaves[0]).toMatch(/domanda/); expect((await api.call('set_life', { system: 'times', on: false })).ok).toBe(true); expect(g.state.times).toBeUndefined(); });
});

describe('the committees of the elections share the desk', () => {
  // three things of one month that would each raise a committee
  const born = g => { const p = g.state.politics; p.groups = []; let n = 0; for (const cause of ['school', 'taxes', 'landfill']) if (desk.asCard(g.sim, () => { const q = { id: ++n, cause, state: 'open', until: g.state.totalDays + 90 }; p.groups.push(q); return q; })) { /* raised */ } return p.groups.length; };
  const voting = g => { g.state.politics = { on: true, next: g.state.totalDays + 1000, seq: 1, term: 1, groups: [] }; return g; };
  let g; beforeEach(() => { g = voting(with_()); });
  it('one at a time where there is a desk', () => { g.state.offers = []; delete D(g).open; delete D(g).queue; delete D(g).last; expect(born(g)).toBe(1); });
  it('none beside an open card', () => { g.state.offers = []; put(g, 'snow'); go(g, 2); expect(D(g).open || D(g).queue?.length).toBeTruthy(); expect(born(g)).toBe(0); });
  it('as before where there is none', () => { const old = voting(bare()); expect(born(old)).toBe(3); });
});
