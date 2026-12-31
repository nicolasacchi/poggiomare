// Edifici storici (docs/VITA.md, 3): age, wear, care, protection, restoration, what they give and cost, saves, undo, the page, and the marks on the walls.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Game } from '../src/core/game.js';
import { CityApi } from '../src/api/index.js';
import { CityStream, Mirror } from '../src/net/city-stream.js';
import { H, guarded, stateOf, yearlyDecay, restoreCost, careOf, tourismOf, ageOf } from '../src/core/life/heritage.js';
import { lookFor } from '../src/render/life/heritage.js';
import { town as bigger, plain, again, lived } from './life-town.js';
import { town } from './gulf-fixture.js';
import { firstCare, cared } from '../src/ui/life/heritage.js';

vi.setConfig({ testTimeout: 60000 });
let g, api, ok, no, old, hut; const use = game => { g = game; api = new CityApi(g, { actor: 'prova' }); api.room.guard.level = 'act'; }, find = (id, game = g) => game.world.buildings.get(id), grownOnes = game => [...game.world.buildings.values()].filter(b => /^[RCI][LH]_/.test(b.type)).sort((a, b) => a.id - b.id), years = n => { for (let k = 0; k < n; k++) g.runDays(360); };
beforeEach(() => {
  const t = bigger(); t.state.sandbox = false; t.state.settings.disasters = false; t.state.settings.autoBudget = true; t.state.funds = 5e6; for (const b of t.world.buildings.values()) b.builtDay = t.state.totalDays - 60 * 360; use(t); [hut, old] = [grownOnes(t)[0], grownOnes(t).find(b => b.w * b.h >= 4) || grownOnes(t)[1]]; old.level = Math.max(old.level, 1);
  ok = async (n, i) => { const r = await api.call(n, i); expect(r.ok, `${n} ${JSON.stringify(r.error)}`).toBe(true); return r.data; }; no = async (n, i) => { const r = await api.call(n, i); expect(r.ok, n).toBe(false); return r.error; };
});

describe('a city that never uses it', () => {
  it('does not grow old: no field, no cost', () => { years(2); expect(g.state.heritage).toBeUndefined(); for (const b of g.world.buildings.values()) for (const k of ['decay', 'guard', 'restored']) expect(b[k]).toBeUndefined(); });
  it('asking changes nothing', async () => { const was = JSON.stringify(g.save()); await ok('heritage', {}); await ok('heritage', { x0: 0, y0: 0, x1: 20, y1: 20 }); expect(JSON.stringify(g.save())).toBe(was); });
});
describe('wear', () => {
  it('a house of sixty years without care is neglected in about twenty years', () => { const s = { totalDays: 60 * 360, heritage: { fund: 0 } }, b = { type: old.type, w: 2, h: 2, builtDay: 0, decay: 0 }; let y = 0; for (; b.decay < H.neglected && y < 60; y++) { b.decay += yearlyDecay(s, b, 100); s.totalDays += 360; } expect(y).toBeGreaterThanOrEqual(15); expect(y).toBeLessThanOrEqual(26); });
  it('at a hundred it hardly moves, at a hundred and fifty it gets better, a commissioner halves it', () => { const at = (fund, more = {}) => yearlyDecay({ totalDays: 60 * 360, heritage: { fund }, ...more }, { type: old.type, w: 2, h: 2, builtDay: 0 }, 100); expect(Math.abs(at(100))).toBeLessThan(.35); expect(at(150)).toBeLessThan(-.5); expect(at(100, { commissioner: true })).toBeCloseTo(at(50), 9); });
  it('in the city: fund at nothing against fund full', async () => { await ok('set_heritage_fund', { percent: 0 }); const h = Game.load(plain(g.save())); h.state.heritage.fund = 100; years(3); const poor = g; for (let k = 0; k < 3; k++) h.runDays(360); const mean = q => { const l = [...q.world.buildings.values()].filter(b => b.decay !== undefined); return l.reduce((a, b) => a + b.decay, 0) / l.length; }; expect(mean(poor)).toBeGreaterThan(4); expect(mean(h)).toBeLessThan(mean(poor) / 3); expect(h.state.heritage.f.cost).toBeGreaterThan(0); expect(poor.state.heritage.f.cost).toBe(0); }, 120000);
});
describe('thirty years', () => {
  // a village with everything it needs, whose streets have old houses on one side and free land on the other; its lots are now for high buildings, so growth would rebuild it
  let keep, others; beforeEach(async () => {
    const v = town({ name: 'Borgo', plants: 1, funds: 1e6 }), w = v.world; v.state.settings.disasters = false; v.state.settings.autoBudget = true; v.state.sandbox = true; for (const b of w.buildings.values()) if (/^R/.test(b.type)) { b.builtDay = -60 * 360; b.people = 20; w.zone[b.y * w.size + b.x] = 2; } use(v); others = grownOnes(v); keep = others.splice(4, 1)[0]; v.refreshUtilities?.(); await ok('protect_building', { building: keep.id, protect: true });
  });
  it('the protected house stands, the same; those beside it are rebuilt', () => { const was = [keep.type, keep.variant, keep.level, keep.x, keep.y]; years(30); const b = find(keep.id); expect(b).toBeTruthy(); expect([b.type, b.variant, b.level, b.x, b.y]).toEqual(was); expect(others.filter(o => find(o.id)).length).toBeLessThan(others.length / 2); }, 120000);
});
describe('protection', () => {
  beforeEach(async () => { await ok('protect_building', { building: old.id, protect: true }); });
  it('the pickaxe stops, also inside a rectangle, and the rest goes', async () => { const r = g.preview({ tool: 'bulldoze', x0: old.x, y0: old.y, x1: old.x, y1: old.y }); expect(r.ok).toBe(false); expect(r.error || r.reason).toMatch(/tutel/i); g.exec({ tool: 'bulldoze', x0: old.x - 3, y0: old.y - 3, x1: old.x + 4, y1: old.y + 4 }); expect(find(old.id)).toBeTruthy(); });
  it('protected twice or freed twice says so and pays nothing', async () => { const f = g.state.funds; expect((await no('protect_building', { building: old.id, protect: true })).code).toBe('refused'); await ok('protect_building', { building: old.id, protect: false }); expect((await no('protect_building', { building: old.id, protect: false })).code).toBe('refused'); expect(g.state.funds).toBe(f); });
  it('what is young, what is not there, what is a machine: refused with a reason', async () => { hut.builtDay = g.state.totalDays - 360; expect((await no('protect_building', { building: hut.id, protect: true })).message).toMatch(/quarant|40/); expect((await no('protect_building', { building: 999999, protect: true })).code).toBe('not_found'); });
  it('freeing many costs something in the minds of people, for a while', async () => { expect(g.state.heritage.lifted).toBeUndefined(); await ok('protect_building', { building: old.id, protect: false }); expect(g.state.heritage.lifted).toMatchObject({ n: 1 }); });
});
describe('restoration', () => {
  beforeEach(async () => { await ok('set_heritage_fund', { percent: 100 }); old.decay = 80; });
  it('takes the wear away, is paid once and is seen', async () => { const f = g.state.funds, price = restoreCost(old), r = await ok('restore_building', { building: old.id }); expect(r.cost).toBe(price); expect(g.state.funds).toBeCloseTo(f - price, 5); expect(old.decay).toBe(0); expect(stateOf(g.state, old)).toBe('restored'); });
  it('worse walls cost more', () => { const dear = restoreCost(old); old.decay = 30; expect(restoreCost(old)).toBeLessThan(dear); });
  it('undo gives back the wear and the money', async () => { const f = g.state.funds; await ok('restore_building', { building: old.id }); await ok('undo', { count: 1 }); expect(old.decay).toBe(80); expect(old.restored).toBeUndefined(); expect(g.state.funds).toBeCloseTo(f, 5); });
  it('sound walls and empty purses are refused', async () => { g.state.funds = 0; expect((await no('restore_building', { building: old.id })).code).toMatch(/funds|refused/); expect(old.decay).toBe(80); g.state.funds = 1e6; old.decay = 2; await no('restore_building', { building: old.id }); });
});
describe('the old town as a whole', () => {
  it('a rule on a district protects what is old in it, and frees it when taken away', async () => { const w = g.world; await ok('create_district', { name: 'Vecchio', x0: old.x - w.ox - 6, y0: old.y - w.oy - 6, x1: old.x - w.ox + 6, y1: old.y - w.oy + 6 }); expect(guarded(g, old)).toBe(false); await ok('set_district_rule', { district: 1, rule: 'historic', value: true }); expect(guarded(g, old)).toBe(true); g.runDays(31); expect(g.state.heritage.f.guarded).toBeGreaterThan(0); expect(g.state.heritage.f.charm).toBeGreaterThan(0); await ok('set_district_rule', { district: 1, rule: 'historic', value: false }); expect(guarded(g, old)).toBe(false); });
  it('visitors never more than a quarter', () => { expect(tourismOf({ heritage: { f: { charm: 1e6 } } })).toBe(H.charmMost); });
  it('a protected house costs more to keep than another', async () => { const c = careOf(g, old); await ok('protect_building', { building: old.id, protect: true }); expect(careOf(g, old)).toBeGreaterThan(c * 2); });
  it('the fund is a whole number between 0 and 150', async () => { for (const percent of [-1, 151, 10.5, '100', null]) expect((await no('set_heritage_fund', { percent })).code).toBe('invalid_input'); });
  it('turning the fund on for one day in the middle of the month keeps nothing', async () => { await ok('set_heritage_fund', { percent: 0 }); for (let k = 0; k < 360; k++) { if (g.state.totalDays % 30 === 14) await ok('set_heritage_fund', { percent: 150 }); else if (g.state.totalDays % 30 === 15) await ok('set_heritage_fund', { percent: 0 }); g.runDays(1); } const l = [...g.world.buildings.values()].filter(b => b.decay !== undefined); expect(l.reduce((a, b) => a + b.decay, 0) / l.length).toBeGreaterThan(1); }, 120000);
});
describe('what lasts', () => {
  beforeEach(async () => { await ok('protect_building', { building: old.id, protect: true }); old.decay = 33.25; hut.decay = 71; hut.restored = 5; g.runDays(31); });
  it('the same after a save in another frame, and on the page of a visitor', () => { const was = lived(g); expect(lived(again(g, 512))).toEqual(was); const s = new CityStream(g, { audience: 'visitors' }), page = new Mirror(plain({ ...s.whole(), you: { id: 'v', name: 'V', visitor: true } })); for (const k of ['decay', 'guard', 'restored', 'builtDay']) expect(find(old.id, page)[k]).toEqual(find(old.id)[k]); expect(page.state.heritage.f.guarded).toBe(1); });
  it('goes on in the copy as in the city', () => { const h = again(g); g.runDays(90); h.runDays(90); expect(JSON.stringify(h.save())).toBe(JSON.stringify(g.save())); });
  it('hostile numbers are dropped', () => { const s = plain(g.save()), b = s.world.buildings.find(q => q.id === old.id); Object.assign(b, { decay: 1e9, guard: 7, restored: 'ieri' }); const h = Game.load(s), q = find(old.id, h); expect(q.decay).toBeUndefined(); expect(q.guard).toBeUndefined(); expect(q.restored).toBeUndefined(); h.runDays(31); });
});
describe('on the walls', () => {
  const look = (more, state = { totalDays: 60 * 360, heritage: { fund: 100 } }) => lookFor({ state, world: { district: null, size: 1 } }, { type: 'RL_1', x: 0, y: 0, w: 1, h: 1, builtDay: 0, ...more });
  it('nothing where the feature is not in use', () => { expect(look({}, { totalDays: 60 * 360 })).toBe(0); });
  it('each condition has its own', () => { const L = [look({ decay: 0 }), look({ decay: 50 }), look({ decay: 80 }), look({ decay: 0, restored: 59 * 360 }), look({ decay: 0, guard: 1 })]; expect(new Set(L).size).toBe(5); for (const v of L) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(256); } expect(ageOf({ totalDays: 720 }, { builtDay: 0 })).toBe(2); });
});

describe('the first protection, of a house or of a whole district', () => {
  let asked, answer, app; beforeEach(() => { asked = []; answer = false; app = { game: g, windows: { confirm: async o => { asked.push(o.text); return answer; } } }; });
  it('says what the care of the whole city costs, not only of what is protected, and waits for a yes', async () => {
    const all = cared(g), cost = Math.round(all.reduce((t, b) => t + careOf(g, b), 0)); expect(all.length).toBeGreaterThan(1); expect(await firstCare(app)).toBe(false); expect(asked).toHaveLength(1); expect(asked[0]).toContain(`dei ${all.length} edifici`); expect(asked[0].replace(/\D/g, '')).toContain(String(cost)); answer = true; expect(await firstCare(app)).toBe(true);
  });
  it('is not asked again once the care has begun', async () => { g.state.heritage = { fund: 100 }; expect(await firstCare(app)).toBe(true); expect(asked).toEqual([]); });
});
