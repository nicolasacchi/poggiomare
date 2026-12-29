// A person with a district and no department, with the real commands (docs/VITA.md, 2.6 number 5): inside with every tool, outside not one tile, and nothing that would make his district larger.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { City } from '../server/city.mjs';
import { cleanAlone } from '../server/clock.mjs';

const anna = { id: 'anna', name: 'Anna', role: 'mayor' }, bruno = { id: 'bruno', name: 'Bruno', role: 'member' }, zeno = { id: 'zeno', name: 'Zeno', role: 'member' };
const META = { owner: 'anna', ownerName: 'Anna', alone: cleanAlone(null), ceiling: 3, members: { bruno: { name: 'Bruno' }, zeno: { name: 'Zeno' } }, seats: { piano: 'bruno' }, ceilings: {}, areas: { zeno: { ids: [1], ceiling: 4000 } }, keys: [] };
let base, city, w, spot, now, order, count, old; const road = (x0, y0, x1 = x0, y1 = y0) => ({ tool: 'road', x0, y0, x1, y1 }), code = r => (r.ok ? 'ok' : r.error.code), code2 = r => `${code(r)} ${r.error?.message ?? ''}`;
beforeAll(async () => {
  const g = Game.create({ size: 'small', seed: 'prova', era: 'mareggiata' }), v = g.world; g.state.settings.disasters = false; g.state.settings.autoBudget = true; g.state.funds = 60000;
  const free = i => !v.net[i] && !v.bld[i] && !v.zone[i] && !v.water[i] && !v.under[i] && !v.hazard[i]; for (let y = v.y0 + 2; y < v.y1 - 14 && !spot; y++) for (let x = v.x0 + 2; x < v.x1 - 14 && !spot; x++) { let ok = true; for (let b = -1; b < 11 && ok; b++) for (let a = -1; a < 11 && ok; a++) ok = free((y + b) * v.size + x + a); if (ok && g.preview(road(x, y, x + 9, y)).ok) spot = { x: x - v.ox, y: y - v.oy }; }
  base = g.save();
});
beforeEach(async () => {
  now = 0; city = new City({ id: 'c1', game: Game.load(structuredClone(base)), meta: structuredClone(META), out: () => {}, clock: () => now });
  order = async (actor, name, input) => { let r; city.order({ actor, name, input, reply: q => { r = q; } }); for (let k = 0; k < 20000 && !r; k++) { now += 25; await city.turn(5, now); } w = city.game.world; return r; }; count = id => { let n = 0; for (const v of w.district) if (v === id) n++; return n; };
  const { x, y } = spot; await order(bruno, 'create_district', { name: 'Ponente', x0: x, y0: y, x1: x + 4, y1: y + 9 }); await order(bruno, 'create_district', { name: 'Levante', x0: x + 5, y0: y, x1: x + 9, y1: y + 9 });
  old = city.game.addBuilding('RL_1', x + w.ox + 1, y + w.oy + 5, { level: 1, free: true }); old.builtDay = -50 * 360;
});
afterEach(() => city.dispose());

describe('who has been given a district', () => {
  it('builds and changes the ground inside, whatever the tool', async () => { const { x, y } = spot; for (const c of [road(x, y, x + 4, y), { tool: 'z_rl', x0: x, y0: y + 1, x1: x + 4, y1: y + 2 }, { tool: 'pipe', x0: x, y0: y + 1, x1: x + 1, y1: y + 1 }, { tool: 'wire', x0: x, y0: y + 3, x1: x + 3, y1: y + 3 }]) expect(code2(await order(zeno, 'build', c))).toBe('ok '); });
  it('not one tile outside', async () => { const { x, y } = spot; expect(code(await order(zeno, 'build', road(x, y, x + 5, y)))).not.toBe('ok'); expect(code(await order(zeno, 'build', road(x + 5, y)))).not.toBe('ok'); expect(w.net[w.idx(x + 5 + w.ox, y + w.oy)]).toBe(0); });
  it('sets every rule of his own and none of the other', async () => { for (const [rule, value] of [['tax_r', 1], ['height', 2], ['calm', true], ['rentals', 40], ['style', 'calce'], ['quiet', true], ['green', 1], ['historic', true]]) { expect(code2(await order(zeno, 'set_district_rule', { district: 1, rule, value })), rule).toBe('ok '); expect(code(await order(zeno, 'set_district_rule', { district: 2, rule, value })), rule).not.toBe('ok'); } });
  it('cannot draw himself more land', async () => { const { x, y } = spot, was = count(1); for (const [n, i] of [['paint_district', { district: 1, x0: x, y0: y, x1: x + 9, y1: y + 9 }], ['merge_districts', { from: 2, into: 1 }], ['delete_district', { district: 1 }], ['create_district', { name: 'Mio' }], ['edit_district', { district: 1, name: 'Mio' }], ['suggest_districts', {}]]) expect(code(await order(zeno, n, i)), n).not.toBe('ok'); expect(count(1)).toBe(was); });
  it('nor may the one who plans the city do it for him: whoever governs has to agree', async () => { const { x, y } = spot; const r = await order(bruno, 'paint_district', { district: 1, x0: x + 5, y0: y, x1: x + 5, y1: y }); expect(r.data?.pending ?? r.pending ?? r.data?.proposal, JSON.stringify(r)).toBeTruthy(); expect(count(1)).toBe(50); expect(code(await order(bruno, 'paint_district', { district: 2, x0: x + 4, y0: y, x1: x + 4, y1: y }))).toBe('ok'); expect(count(1)).toBe(49); });
  it('protects the old houses of his district, and only those', async () => { expect(code2(await order(zeno, 'protect_building', { building: old.id, protect: true }))).toBe('ok '); const { x, y } = spot, b = city.game.addBuilding('RL_1', x + w.ox + 7, y + w.oy + 5, { level: 1, free: true }); b.builtDay = -50 * 360; expect(code(await order(zeno, 'protect_building', { building: b.id, protect: true }))).not.toBe('ok'); expect(code(await order(zeno, 'set_heritage_fund', { percent: 10 }))).not.toBe('ok'); });
  it('a district taken back takes the grant with it: the next one with its number is not his', async () => { const { x, y } = spot; for (let k = 0; k < 2; k++) await order(bruno, 'undo', { count: 1 }); expect(city.game.state.districts).toBeUndefined(); expect(code2(await order(bruno, 'create_district', { name: 'Altro', x0: x, y0: y, x1: x + 9, y1: y + 9 }))).toBe('ok '); expect(city.game.state.districts.list[0].id).toBe(1); expect(code(await order(zeno, 'build', road(x, y)))).not.toBe('ok'); });
});
