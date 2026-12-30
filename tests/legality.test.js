// H - Legalità (docs/vita/H-legalita.md, 11).
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { H, TENDERS, kinds, offers, byTender, waits, waitOf, yearly, look, setting, taxes, effects, worries, book, doubt, built, month, quietly, summary, leaving, opening, mayorOf } from '../src/core/life/legality.js';
import { TEMPLATES } from '../src/core/newspaper.js';
import { KINDS } from '../src/core/life/desk-kinds.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { defOf } from '../src/core/sim/shared.js';
import * as desk from '../src/core/life/desk.js';
import { shoddy } from '../src/core/life/wear.js';
import { people, again, gift, put, ask, placeFor, plain, drain } from './gente-town.js';
vi.mock('../src/core/life/wear.js', async real => ({ ...(await real()), shoddy: vi.fn() })); // E may not be there yet: what H tells it is what counts
vi.setConfig({ testTimeout: 240000, hookTimeout: 240000 });
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), L = g => g.state.legality, BIG = 's_hospital', nothing = () => ({ approval: 0, health: 0, education: 0, demandR: 0, demandC: 0 }), cost = BUILDINGS[BIG].cost;
const works = (g, how, n, day = 0) => { const b = gift(g, BIG); L(g).works = Array.from({ length: n }, (_, k) => ({ id: b.id, type: BIG, born: b.builtDay, at: { x: b.x, y: b.y }, day, how, cost: 0 })); return b; }; // of no cost: nobody is asked anything and nothing gives way
/** One month of the system alone. */
const turn = g => { drain(month(g.sim, {})); };

describe('the three ways to give a work', () => {
  let g, at, list; beforeEach(() => { g = people(); at = placeFor(g, BIG); const { legality } = g.state; delete g.state.legality; list = g.preview(cmd()).cost; g.state.legality = legality; }); const cmd = tender => ({ tool: 'b_' + BIG, x0: at.x, y0: at.y, x1: at.x, y1: at.y, ...(tender ? { tender } : {}) });
  it('are for buildings from 700 florins in a town of 3,000, not for what is a gift or grows', () => { expect(byTender(g.state, BUILDINGS[BIG])).toBe(true); expect(byTender(g.state, BUILDINGS.s_school)).toBe(BUILDINGS.s_school.cost >= H.big); expect(byTender({ ...g.state, population: 2999 }, BUILDINGS[BIG])).toBe(false); for (const d of Object.values(BUILDINGS)) if (d.honour || d.grown || d.cat === 'great') expect(byTender(g.state, d), d.id).toBe(false); });
  it('what is read, what is paid and what an undo gives back is the same money', () => { for (const how of TENDERS) { const plan = g.preview(cmd(how)), was = g.state.funds; expect(g.exec(cmd(how)).ok).toBe(true); expect(was - g.state.funds).toBe(plan.cost); expect(Math.abs(plan.cost - list * H.tender[how].price)).toBeLessThan(2); expect(g.undo()).toBeTruthy(); expect(g.state.funds).toBe(was); } });
  it('the standing one is used when nobody says', () => { L(g).tender = 'ribasso'; const b = put(g, BIG); expect(L(g).works.at(-1)).toMatchObject({ id: b.id, how: 'ribasso', cost: Math.round(cost * H.tender.ribasso.price) }); expect(b.shut).toBe(g.state.totalDays + waitOf(BUILDINGS[BIG], 'ribasso')); });
  it('nobody is left thirsty or in the dark by a tender', () => { for (const d of Object.values(BUILDINGS)) if (d.power > 0 || ['power', 'water', 'waste'].includes(d.cat)) expect(waits(d), d.id).toBe(false); });
  it('say when it opens and the risk in a word, for the controls there are', () => { const o = offers(g.state, BUILDINGS[BIG]); expect(o.map(q => q.how)).toEqual(['ribasso', 'equa', 'rapida']); expect(o.map(q => q.risk)).toEqual(['alto', 'basso', 'medio']); expect(o[2].opens).toBe(0); expect(o[0].days).toBeGreaterThan(o[1].days); expect(opening(g.state, o[1].opens)).toMatch(/^a [a-z]+/); });
  it('without the system a building costs what it always has', () => { delete g.state.legality; expect(g.preview(cmd('ribasso')).cost).toBe(list); expect(list).toBeGreaterThanOrEqual(cost); expect(offers(g.state, BUILDINGS[BIG]).length).toBe(3); });
  it('what rises again from rubble costs the list price and waits for nobody', () => { const b = put(g, BIG, { tender: 'equa' }); g.removeBuilding(b.id, { rubble: true }); const r = g.exec({ tool: 'b_' + BIG, x0: b.x, y0: b.y, x1: b.x, y1: b.y, tender: 'ribasso' }); expect(r.ok).toBe(true); expect(g.world.buildingAt(b.x, b.y).shut).toBeUndefined(); });
});

describe('what is not open yet', () => {
  let g, b, cover; beforeAll(() => { g = people(); b = put(g, BIG, { tender: 'equa' }); b.powered = b.watered = true; g.sim.policyChanged(); g.runDays(2); cover = g.world.health.slice(); });
  it('serves nobody, employs nobody and costs no upkeep; then it does all of them on its day', () => {
    const i = b.y * g.world.size + b.x, before = cover[i]; expect(L(g).open).toMatchObject([{ id: b.id, until: b.shut }]); const row = g.state.budget.current.expense.health; const day = b.shut; g.runDays(day - g.state.totalDays + 32); expect(b.shut === undefined || b.shut > day).toBe(true); if (b.shut) g.runDays(b.shut - g.state.totalDays + 32);
    expect(b.shut).toBeUndefined(); expect(L(g).open?.length || 0).toBe(0); expect(g.world.health[i]).toBeGreaterThanOrEqual(before); expect(g.state.budget.current.expense.health).toBeGreaterThan(row);
  });
});

describe('how works come out', () => {
  let g; beforeEach(() => { g = people(); });
  it('cheap as a rule is bad one time in three, fair one in fifteen, with ordinary controls', () => { const share = how => { works(g, how, 100); let bad = 0, all = 0; for (let r = 0; r < 8; r++) { for (const q of L(g).works) { delete q.flaw; delete q.known; } turn(g); for (const q of L(g).works) { all++; if (q.flaw >= H.sound) bad++; } } return bad / all; }; const a = share('ribasso'), b = share('equa'); expect(a).toBeGreaterThan(.27); expect(a).toBeLessThan(.44); expect(b).toBeGreaterThan(.03); expect(b).toBeLessThan(.12); });
  it('more controls, fewer bad works', () => { const o = k => { L(g).sum = { k }; return offers(g.state, BUILDINGS[BIG]).map(q => q.risk); }; expect(o(.1)[0]).toBe('alto'); expect(o(.85)[0]).not.toBe('alto'); });
  it('nothing hidden can be written down longer than 120 works', () => { const b = works(g, 'equa', 119, 1); for (let k = 0; k < 4; k++) built(g.sim, b, { command: { tender: 'equa' } }); expect(L(g).works.length).toBeLessThanOrEqual(120); });
  it('with the wear of things on, a bad work is wear of its ground, once, and costs no upkeep here', () => {
    const b = works(g, 'ribasso', 60), row = () => { const e = { health: 0 }; book(g.sim, {}, e); expect(e.legality).toBeCloseTo(yearly(setting(g.sim), g.state.population), 6); return e.health; }; shoddy.mockClear(); for (const q of L(g).works) delete q.flaw; turn(g); expect(shoddy).not.toHaveBeenCalled(); Object.assign(L(g).works[0], { flaw: 40, known: 1, cost: 2000 }); expect(row()).toBeCloseTo(H.keep * 40 * 2000, 6);
    g.state.wear = {}; for (const q of L(g).works) { delete q.flaw; delete q.known; } turn(g); const bad = L(g).works.filter(q => q.flaw >= H.sound).length; expect(shoddy).toHaveBeenCalledTimes(bad); expect(bad).toBeGreaterThan(5); const [, tiles, points] = shoddy.mock.calls[0]; expect(tiles.length).toBe(b.w * b.h); expect(points).toBeGreaterThan(4); expect(points).toBeLessThanOrEqual(30); turn(g); expect(shoddy).toHaveBeenCalledTimes(bad); L(g).works[0].known = 1; expect(row()).toBe(0); delete g.state.wear;
  });
  it('a flaw found is mended, or the firm is taken to court, or waits', () => { const b = works(g, 'ribasso', 1), q = L(g).works[0]; for (const c of ['wait', 'sue', 'fix']) { Object.assign(q, { flaw: 40, cost: 2000, known: 1, fixed: false }); delete q.wait; L(g).works = [q]; L(g).known = [{ id: b.id, at: { x: b.x, y: b.y }, dept: 'servizi', price: 480, day: 1 }]; const m = ask(g, 'flaw', { at: { x: b.x, y: b.y }, data: { id: b.id, price: 480 } }), was = g.state.funds; expect(g.answerMatter(m.id, c).ok, c).toBe(true); expect(was - g.state.funds).toBe(c === 'fix' ? 480 : c === 'sue' ? 168 : 0); if (c !== 'wait') expect(L(g).known).toEqual([]); if (c === 'fix') expect(q.fixed).toBe(true); } });
});

describe('houses without a licence', () => {
  let g; beforeAll(() => { g = people(); L(g).controls = 'leggeri'; g.state.demand.R = .9; for (let k = 0; k < 60; k++) { g.state.demand.R = .9; turn(g); } });
  const wild = q => [...q.world.buildings.values()].filter(b => b.illegal);
  it('rise near a street, never on a zone or on anything else, and never too many', () => { const w = g.world, l = wild(g); expect(l.length).toBeGreaterThan(3); expect(l.length).toBeLessThanOrEqual(H.houses.each); for (const b of l) { const i = b.y * w.size + b.x; expect(w.zone[i]).toBe(0); expect(w.net[i]).toBe(0); expect(g.sim.traffic.door(i)).toBeGreaterThanOrEqual(0); } });
  it('left alone they stay; made regular they pay a fine and stay on ground for homes; pulled down the ground is free', () => {
    const a = again(g), b = again(g), n = wild(g).length; let q = ask(a, 'houses', { data: { houses: n, slopes: 0 } }), was = a.state.funds; expect(a.answerMatter(q.id, 'leave').ok).toBe(true); expect(wild(a).length).toBe(n); expect(a.state.funds).toBe(was);
    q = ask(a, 'houses', { data: { houses: n, slopes: 0 } }); expect(a.answerMatter(q.id, 'allow').ok).toBe(true); expect(a.state.funds - was).toBe(n * H.houses.up); expect(wild(a).length).toBe(0); expect(L(a).kept).toBe(n); const h = wild(g)[0], at = [h.x + a.world.ox - g.world.ox, h.y + a.world.oy - g.world.oy]; expect(a.world.zone[at[1] * a.world.size + at[0]]).toBeGreaterThan(0);
    q = ask(b, 'houses', { data: { houses: n, slopes: 0 } }); was = b.state.funds; expect(b.answerMatter(q.id, 'down').ok).toBe(true); expect(was - b.state.funds).toBe(n * H.houses.down); expect(wild(b).length).toBe(0); expect(b.world.bld[at[1] * b.world.size + at[0]]).toBe(0);
  });
  it('with close controls there are a third or less', () => { const c = people(); L(c).controls = 'fitti'; L(c).safe = true; for (let k = 0; k < 60; k++) { c.state.demand.R = .9; turn(c); } expect(wild(c).length).toBeLessThan(wild(g).length * .5); });
});

describe('shops and who blackmails them', () => {
  let g, soft; beforeAll(() => { g = people(); L(g).controls = 'fitti'; L(g).safe = L(g).books = true; soft = people(); L(soft).controls = 'leggeri'; for (let k = 0; k < 90; k++) { turn(g); turn(soft); } });
  it('where nobody looks the grip is stronger by 20 points or more', () => { const mean = q => Object.values(L(q).grip).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(L(soft).grip).length); expect(mean(soft) - mean(g)).toBeGreaterThan(20); });
  it('the shops that pay declare less; who looks finds more taxes', () => { const t = { R: 100, C: 100, I: 100 }; L(soft).sum = { grip: .5, k: H.even }; taxes(soft.sim, t); expect(t.C).toBeCloseTo(100 * (1 - H.leak * .5), 6); expect(t.R).toBe(100); const u = { R: 100, C: 100, I: 100 }; L(g).sum = { grip: 0, k: H.even + H.span }; taxes(g.sim, u); expect(u.R).toBeCloseTo(100 * (1 + H.paid), 6); const fx = nothing(); effects(g.sim, fx); expect(fx.approval).toBeCloseTo(H.thanks, 9); });
  it('who speaks is helped, and in those streets it goes down at once', () => { L(soft).grip = { '1_1': 80 }; const m = ask(soft, 'blackmail', {}); expect(soft.answerMatter(m.id, 'shield').ok).toBe(true); expect(L(soft).grip['1_1']).toBeCloseTo(80 * H.cool[0], 1); expect(L(soft).shield['1_1']).toBe(soft.state.totalDays + H.shield); });
});

describe('what was taken in secret', () => {
  let g; beforeEach(() => { g = people(); L(g).sum = { k: .34 }; });
  const take = q => { const m = ask(q, 'favour', { data: { gain: 1000 } }), was = q.state.funds; expect(q.answerMatter(m.id, 'yes').ok).toBe(true); expect(q.state.funds).toBe(was); };
  it('comes in a little each month among the taxes of the shops, so that no line of the accounts tells the choice', () => { take(g); expect(quietly(g.state)).toBe(1000); const g0 = again(g); L(g0).traces = []; for (const q of [g, g0]) { q.state.settings.disasters = false; q.runDays(35); } const t = q => q.state.budget.ytd.income, a = t(g), b = t(g0); if (L(g).traces.length) expect(a.taxC - b.taxC).toBeCloseTo(1000 / 12, 0); expect(a.grants).toBe(b.grants); g.state.totalDays += 360; expect(quietly(g.state)).toBe(0); });
  it('the next work is theirs, at the price that was read', () => { take(g); expect(L(g).traces).toMatchObject([{ gain: 1000, bound: true, by: mayorOf(g.state) }]); const b = put(g, BIG, { tender: 'equa' }); expect(L(g).traces[0].bound).toBeUndefined(); expect(L(g).works.at(-1)).toMatchObject({ id: b.id, how: 'ribasso' }); });
  it('comes out about six times in ten within ten years, once, for exactly twice as much', () => { const N = 400, was = g.state.budget.ytd.expense.penalties || 0; L(g).controls = 'normali'; L(g).traces = Array.from({ length: N }, () => ({ day: g.state.totalDays, gain: 10, by: mayorOf(g.state) })); for (let k = 0; k < 120; k++) turn(g); const n = N - L(g).traces.length; expect(n / N).toBeGreaterThan(.52); expect(n / N).toBeLessThan(.72); expect((g.state.budget.ytd.expense.penalties || 0) - was).toBe(n * 20); });
  it('the fine is double, half of it if somebody else governed, and trust comes back in three years', () => { L(g).traces = Array.from({ length: 1 }, () => ({ day: g.state.totalDays - 10, gain: 500, by: mayorOf(g.state) })); const was = g.state.funds; for (let k = 0; k < 900 && L(g).traces.length; k++) { L(g).traces[0].day = g.state.totalDays - 10; turn(g); } expect(L(g).traces.length).toBe(0); expect(was - g.state.funds).toBeGreaterThanOrEqual(1000); expect(L(g).trust.big).toBe(1); expect(doubt(g.state)).toBeGreaterThan(.9); const w = {}; worries(g.sim, w); expect(w.trust).toBeGreaterThan(.3); g.state.totalDays += H.trust; expect(doubt(g.state)).toBe(0); });
  it('nobody answers: nothing is taken', () => { const m = ask(g, 'favour', { data: { gain: 1000 } }), was = g.state.funds; g.answerMatter(m.id, kinds.favour.card(g, m).def); expect(g.state.funds).toBe(was); expect(L(g).traces || []).toEqual([]); });
});

describe('the controls', () => {
  let g; beforeAll(() => { g = people(); g.runDays(31); });
  it('cost what the window says', () => { expect(g.state.budget.current.expense.legality).toBeCloseTo(yearly(L(g), g.state.population), -1); expect(yearly({ controls: 'fitti', safe: true, books: true }, 1000)).toBe(H.controls.fitti.cost + H.safe.cost + H.books.cost); });
  it('are the least while the town saves', () => { g.state.desk.thrift = { on: true, red: 2, black: 0, since: 0 }; expect(setting(g.sim).controls).toBe('leggeri'); delete g.state.desk.thrift; expect(setting(g.sim).controls).toBe('normali'); });
  it('see between nothing and everything', () => { expect(look({ controls: 'leggeri' })).toBeGreaterThan(0); expect(look({ controls: 'fitti', safe: true, books: true }, { hall: 1, law: 1, boost: true })).toBeLessThanOrEqual(1); });
  it('all the questions have a free default and a price in whole florins', () => { for (const k in kinds) expect(KINDS[k].of, k).toBe('legality'); const l = [ask(g, 'favour', { data: { gain: 900 } }), ask(g, 'blackmail', {})]; for (const m of l.filter(Boolean)) { const c = kinds[m.kind].card(g, m); expect(c.choices.find(o => o.id === c.def).price || 0).toBe(0); for (const o of c.choices) expect(Number.isInteger(o.price ?? 0)).toBe(true); } });
  it('go on the same through a save and a wider frame', () => { const a = again(g), b = again(g, g.world.size + 64); for (const q of [g, a, b]) q.runDays(65); expect(plain(L(a))).toEqual(plain(L(g))); expect(plain(L(b)).sum).toEqual(plain(L(g)).sum); expect(plain(L(b)).grip).toEqual(plain(L(g)).grip); });
});

describe('the words', () => {
  let g; beforeAll(() => { g = people(); L(g).open = [{ id: 1, at: { x: 1, y: 1 }, until: g.state.totalDays + 9, late: true }]; L(g).works = [{ id: 5, type: BIG, flaw: 40 }]; L(g).traces = [{ day: 1, gain: 777, by: 'Ada' }]; });
  it('name what is done, never a people, a region or a real organisation', () => { const T = [read('src/core/life/legality.js'), read('src/ui/life/legality.js'), read('src/ui/life/tender.js'), read('src/api/life/legality.js'), JSON.stringify(Object.entries(TEMPLATES).filter(([k]) => k.startsWith('legality')))].join('\n'); expect(T).not.toMatch(/mafi|camorr|ndrangh|cosa nostra|\bclan\b|cosc[ah]|sicil|calabr|napol|padrin|stranier|zingar|clandestin|\bracket/i); });
  it('every kind of news has its text', () => { const used = [...read('src/core/life/legality.js').matchAll(/'(legality[A-Z]\w+)'/g)].map(m => m[1]); expect(used.length).toBeGreaterThan(8); for (const k of used) expect(TEMPLATES[k]?.length, k).toBeGreaterThan(0); });
  it('what is dark is not in the sentence for who comes back, nor in what is said before switching off', () => { const t = `${summary(g, 0)} ${leaving(g).join(' ')}`; expect(t).toMatch(/ritardo/); expect(t).not.toMatch(/777|favore|fatto male/); });
  it('a trace of the past has no name in it', () => { for (const [, body] of TEMPLATES.legalityOldTrace) expect(body).not.toMatch(/\{mayor\}|\{name\}/); });
});
