// G - Le persone ai margini (docs/vita/G-margini.md, 11).
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { G, kinds, tenants, strain, aidOf, aidCost, gyms, perThousand, placesOf, burials, mourned, courseOf, effects, field, book, worries, people as work, summary, leaving } from '../src/core/life/margins.js';
import { keyOf, cornerOf, middleOf, inSquare, split, load, tooMuch, terms, fresh, now, SIDE } from '../src/core/life/squares.js';
import { TEMPLATES } from '../src/core/newspaper.js';
import { KINDS } from '../src/core/life/desk-kinds.js';
import { BUILDINGS, TOOLS } from '../src/core/catalog.js';
import { deptOfTool } from '../src/core/council/departments.js';
import { capacityOf } from '../src/core/sim/shared.js';
import * as desk from '../src/core/life/desk.js';
import { people, again, gift, put, ask, plain } from './gente-town.js';
vi.setConfig({ testTimeout: 240000, hookTimeout: 240000 });
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), M = g => g.state.margins, nothing = () => ({ approval: 0, health: 0, education: 0, demandR: 0, demandC: 0 });

describe('squares of sixteen tiles', () => {
  let g, S; beforeAll(() => { g = people(['margins']); S = fresh(g.world, g.state); });
  it('hold everybody who has a home, once', () => { let n = 0; for (const b of g.world.buildings.values()) if (b.people > 0 && !b.abandoned && (BUILDINGS[b.type]?.housing || g.sim.isHome(b))) n += b.people; expect(S.people).toBeCloseTo(n, 6); expect([...S.by.values()].reduce((a, q) => a + q.people, 0)).toBeCloseTo(n, 6); });
  it('keep their name when the land is drawn in a wider frame', () => { const wide = again(g, g.world.size + 64), a = fresh(wide.world, wide.state), of = q => [...q.by.values()].filter(v => v.people).map(v => [v.key, v.people]).sort(); expect(of(a)).toEqual(of(S)); });
  it('of a square, its buildings: those that begin in it, once', () => { const w = g.world, all = [...w.buildings.values()], names = new Set(all.map(b => keyOf(w, b.x, b.y))); for (const k of names) expect(inSquare(w, k)).toEqual(all.filter(b => keyOf(w, b.x, b.y) === k).sort((a, b) => a.id - b.id)); expect(names.size).toBeGreaterThan(3); });
  it('a name and its corner say the same', () => { const w = g.world; for (const [x, y] of [[w.x0, w.y0], [w.x1 - 1, w.y0 + 17], [w.x0 + 40, w.y1 - 1]]) { const c = cornerOf(w, keyOf(w, x, y)); expect(x - c.x).toBeGreaterThanOrEqual(0); expect(x - c.x).toBeLessThan(SIDE); expect(y - c.y).toBeLessThan(SIDE); const m = middleOf(w, keyOf(w, x, y)); expect(w.inb(m.x, m.y)).toBe(true); } });
  it('who has little is more where the ground is worth less, and never everybody or nobody', () => { const T = terms(g.state, 90); let was = 1; for (let v = 0; v <= 255; v += 5) { const [low, high] = split(T, v); expect(low).toBeLessThanOrEqual(was); expect(low).toBeGreaterThanOrEqual(.06); expect(low + high).toBeLessThanOrEqual(1.3); expect(high).toBeGreaterThan(0); was = low; } });
  it('an agreement on the rents makes them lighter', () => { const T = terms(g.state, 90); expect(load(T, 120, true)).toBeCloseTo(load(T, 120) * .8, 9); expect(tooMuch(.33)).toBe(0); expect(tooMuch(.55)).toBe(1); });
  it('are walked once a day for the page', () => { expect(now(g.world, g.state)).toBe(now(g.world, g.state)); });
});

describe('a year of the system', () => {
  let g; beforeAll(() => { g = people(['margins']); g.runDays(360); });
  it('counts who has lost the home, and is whole and small', () => { const m = M(g); expect(m.street).toBeGreaterThan(0); expect(m.street).toBeLessThan(g.state.population * G.most); expect(m.year.length).toBe(12); expect(m.sum.strain).toBeGreaterThanOrEqual(0); expect(m.sum.out).toBeCloseTo(m.street, 1); expect(JSON.stringify(m)).not.toMatch(/null|NaN/); });
  it('its rows are what the till gives and takes', () => { const { income, expense } = g.state.budget.current; expect(expense.margins).toBeGreaterThan(0); expect(expense.margins).toBeCloseTo(aidCost('normale', g.state.population) + (M(g).away ? burials(g.state) * G.away : 0), -.5); expect(income.rents).toBe(0); });
  it('goes on the same through a save and a wider frame', () => { const a = again(g), b = again(g, g.world.size + 64); for (const q of [g, a, b]) q.runDays(65); expect(plain(M(a))).toEqual(plain(M(g))); expect(plain(M(b))).toEqual(plain(M(g))); });
  it('asks at most one question at a time', () => { expect([undefined, 'margins']).toContain(g.state.desk.open?.of); });
});

describe('municipal homes', () => {
  let g, b; beforeEach(() => { g = people(['margins']); M(g).street = 60; b = gift(g, 'h_block'); g.runDays(31); });
  it('take in who has none and who waits, a part each month', () => { const room = capacityOf(b); expect(b.people).toBeGreaterThan(0); expect(b.people).toBeLessThanOrEqual(Math.ceil(room * G.fill)); expect(M(g).street).toBeLessThan(60); expect(M(g).sum.own).toBe(b.people); g.runDays(240); expect(b.people).toBeGreaterThan(room * .5); expect(b.people).toBeLessThanOrEqual(room); });
  it('are part of the population and pay a rent of their own, not taxes', () => { g.runDays(90); expect(tenants(g.world)).toMatchObject({ homes: 1, people: b.people }); expect(g.state.budget.current.income.rents).toBeGreaterThan(0); let n = 0; for (const q of g.world.buildings.values()) if (g.sim.isHome(q)) n += q.people || 0; expect(Math.abs(g.state.population - n)).toBeLessThan(capacityOf(b) * G.fill + g.state.population * .01); /* who comes in this month is counted the next */ });
  it('do not fill before they open, and empty slowly in the dark', () => { const c = gift(g, 'h_court'); c.shut = g.state.totalDays + 400; g.runDays(35); expect(c.people || 0).toBe(0); });
  it('all together make the school of those streets work harder; spread, they do not', () => {
    const all = [...g.world.buildings.values()].filter(q => g.sim.isHome(q) && q.people > 0), k = keyOf(g.world, b.x, b.y); for (const q of all) if (keyOf(g.world, q.x, q.y) === k && q !== b) q.people = 0; b.people = 400; const i = b.y * g.world.size + b.x; g.sim.f4[i] = 200; field(g.sim, 'education'); expect(g.sim.f4[i]).toBeLessThan(200); expect(g.sim.f4[i]).toBeGreaterThanOrEqual(200 * (1 - G.closedSchool) - 1);
    const c = all.find(q => q !== b && keyOf(g.world, q.x, q.y) === k) ?? all[0]; b.people = 40; c.people = 400; c.x = b.x; c.y = b.y; g.sim.f4[i] = 200; field(g.sim, 'education'); expect(g.sim.f4[i]).toBe(200);
  });
});

describe('what the help does', () => {
  let all; beforeAll(() => { all = Object.fromEntries(['minimo', 'normale', 'largo'].map(aid => { const g = people(['margins']); M(g).aid = aid; M(g).street = 80; for (let q = 0; q < 30; q++) { g.runDays(30); } return [aid, g]; })); });
  it('more help, fewer people without a home; and it costs what it says', () => { const n = k => M(all[k]).street; expect(n('largo')).toBeLessThan(n('normale')); expect(n('normale')).toBeLessThan(n('minimo')); expect(n('largo')).toBeLessThan(n('minimo') * .55); for (const k in all) { const c = aidCost(k, all[k].state.population) + burials(all[k].state) * G.away; expect(Math.abs(all[k].state.budget.current.expense.margins / c - 1), k).toBeLessThan(.06); } });
  it('in a town that saves it works as the least', () => { const g = all.largo; g.state.desk.thrift = { on: true, red: 3, black: 0, since: g.state.totalDays }; expect(aidOf(g.sim)).toBe('minimo'); delete g.state.desk.thrift; expect(aidOf(g.sim)).toBe('largo'); });
});

describe('nurseries, the old, the dead', () => {
  let g; beforeEach(() => { g = people(['margins']); });
  it('a nursery lets people work, and the town is glad of it', () => { const a = nothing(), was = g.sim.workShare; M(g).sum = { nursery: 1, elders: 1, out: 0, share: 0, mixed: 0 }; effects(g.sim, a); expect(a.approval).toBeCloseTo(G.thanks, 9); expect(a.demandR).toBeCloseTo(G.come, 9); expect(a).not.toHaveProperty('crime'); work(g.sim); expect(g.sim.workShare).toBeGreaterThan(was); expect(g.sim.workShare).toBeLessThan(was * 1.06); });
  it('one nursery serves 3,600 people', () => { gift(g, 's_nursery'); g.runDays(31); expect(M(g).sum.nursery).toBeCloseTo(Math.min(1, G.nursery * Math.min(1.1, g.sim.eff.school) / g.state.population), 1); });
  it('without a cemetery the neighbours take the dead, and after five years the town minds', () => { g.runDays(31); expect(M(g).away).toBe(true); expect(mourned(g.state)).toBe(false); g.state.desk.since.margins = g.state.totalDays - 1900; expect(mourned(g.state)).toBe(true); const w = {}; worries(g.sim, w); expect(w.cemetery).toBeGreaterThan(0); });
  it('with one they rest here, and places come free after as many years as decided', () => { gift(g, 's_cemetery'); g.runDays(360); expect(M(g).away).toBe(false); expect(M(g).tombs).toBeGreaterThan(burials(g.state) * .7); expect(placesOf(M(g), 1)).toBe(G.places); expect(M(g).sum.left).toBeGreaterThan(10); });
  it('enlarging counts at most twice for each', () => { expect(placesOf({ asked: { wider: 9 } }, 1)).toBe(G.places + 2 * G.wider); });
});

describe('the questions', () => {
  let g; beforeEach(() => { g = people(['margins']); g.runDays(31); });
  const at = () => { const a = [...now(g.world, g.state).by.values()].sort((p, q) => q.people - p.people)[0]; return middleOf(g.world, a.key); };
  it('all have a department, a free default and prices in whole florins', () => { for (const k in kinds) { expect(KINDS[k].of, k).toBe('margins'); expect(KINDS[k].dept, k).toBeTruthy(); } const m = [ask(g, 'evictions', { data: { homes: 20 } }), ask(g, 'dear', { at: at(), data: { people: 900, over: 20 } }), ask(g, 'winter', { data: { out: 60 } })].filter(Boolean); expect(m.length).toBeGreaterThan(1); for (const q of m) { const c = kinds[q.kind].card(g, q), d = c.choices.find(o => o.id === c.def); expect(d.price || 0).toBe(0); expect(d.allowed ?? true).toBe(true); for (const o of c.choices) { expect(Number.isInteger(o.price ?? 0)).toBe(true); expect(o.then).toBeTruthy(); } } });
  it('the arrears: three in ten find a home at once, and the money is what was written', () => { M(g).street = 50; const q = ask(g, 'evictions', { data: { homes: 20 } }), was = g.state.funds; expect(g.answerMatter(q.id, 'pay').ok).toBe(true); expect(M(g).street).toBe(35); expect(was - g.state.funds).toBe(24); });
  it('an agreement on the rents lasts five years and has its price in the books', () => { const p = at(), q = ask(g, 'dear', { at: p, data: { people: 900, over: 20 } }), before = g.state.budget.current.expense.margins; expect(g.answerMatter(q.id, 'pact').ok).toBe(true); const k = keyOf(g.world, p.x, p.y); expect(M(g).pact[k]).toBe(g.state.totalDays + 1800); const e = {}, i = {}; book(g.sim, i, Object.assign(e, { admin: 1 })); expect(e.margins).toBeGreaterThan(before); });
  it('empty houses are opened again, or become gardens', () => { const p = at(), l = inSquare(g.world, keyOf(g.world, p.x, p.y)).filter(b => /^[RCI][LH]_/.test(b.type)).slice(0, 6); for (const b of l) g.changeBuilding(b, { abandoned: true }); const c = again(g); let q = ask(g, 'emptying', { at: p, data: { empty: 6, lots: 20 } }); expect(g.answerMatter(q.id, 'mend').ok).toBe(true); expect(l.every(b => !b.abandoned && b.people > 0)).toBe(true); const n = c.world.buildings.size; q = ask(c, 'emptying', { at: p, data: { empty: 6, lots: 20 } }); expect(c.answerMatter(q.id, 'green').ok).toBe(true); expect([...c.world.buildings.values()].filter(b => b.type === 'p_garden').length).toBeGreaterThan(0); expect(c.world.buildings.size).toBeLessThanOrEqual(n); });
  it('the cemetery: fewer years, a wider wall, or the neighbours', () => { gift(g, 's_cemetery'); for (const [c, ok] of [['shorter', () => M(g).turn === 25], ['wider', () => M(g).asked.wider === 1], ['away', () => M(g).asked.accord > g.state.totalDays]]) { const q = ask(g, 'cemetery', { data: { left: 2, need: 90 } }); expect(g.answerMatter(q.id, c).ok, c).toBe(true); expect(ok(), c).toBe(true); } });
  it('the gyms, this winter or each one; asked in the cold months only', () => { g.state.month = 10; const q = ask(g, 'winter', { data: { out: 60 } }); expect(g.answerMatter(q.id, 'always').ok).toBe(true); expect(M(g).winter).toBe(true); expect(gyms(g.state)).toBe(true); g.state.month = 5; expect(gyms(g.state)).toBe(false); });
  it('nobody answers: nothing is paid and nothing is pulled down', () => { const p = at(), n = g.world.buildings.size, was = g.state.funds; for (const [k, more] of [['evictions', { data: { homes: 9 } }], ['dear', { at: p, data: { people: 400, over: 10 } }]]) { const q = ask(g, k, more), c = kinds[k].card(g, q); expect(g.answerMatter(q.id, c.def).ok).toBe(true); } expect(g.state.funds).toBe(was); expect(g.world.buildings.size).toBe(n); });
});

describe('the words', () => {
  const TEXT = [read('src/core/life/margins.js'), read('src/ui/life/margins.js'), read('src/api/life/margins.js'), JSON.stringify(Object.entries(TEMPLATES).filter(([k]) => k.startsWith('margins')))].join('\n').split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  it('never set crime, dirt or fear beside people without a home, tenants or the old', () => { expect(TEXT).not.toMatch(/crimin|delinqu|sporc|degrad|\bpaura|pericolos|clandestin|stranier|immigrat|zingar|barbon|vagabond|parassit|\bfx\.crime|ghett/i); });
  it('every kind of news has its text', () => { for (const k of ['marginsHomes', 'marginsMarket', 'marginsDear']) expect(TEMPLATES[k]?.length).toBeGreaterThan(0); });
  let g; beforeAll(() => { g = people(['margins']); M(g).sum = { out: 80 }; M(g).street = 90; });
  it('of what happened while away, one sentence', () => { expect(summary(g, 0)).toMatch(/senza casa/); expect(leaving(g).join(' ')).toMatch(/persone/); });
});

describe('without the slot', () => {
  let g; beforeAll(() => { g = people([]); });
  it('nothing of it is there', () => { expect(M(g)).toBeUndefined(); expect(strain(g.sim)).toBe(0); expect(perThousand(g.state)).toBe(0); g.runDays(31); expect(JSON.stringify(g.save())).not.toMatch(/"margins"/); });
  it('its buildings cannot be built', () => { for (const t of ['h_court', 's_nursery', 's_cemetery', 'c_market']) expect(g.preview({ tool: 'b_' + t, x0: 40, y0: 40, x1: 40, y1: 40 }).ok, t).toBe(false); });
  it('every tool of it has a department', () => { for (const [id, t] of Object.entries(TOOLS)) if (BUILDINGS[t.building]?.system) expect(deptOfTool(id), id).toBeTruthy(); });
});
