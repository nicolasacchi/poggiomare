// What a trade changes in the streets (src/render/life/vocation-dress.js, vocation-signs.js; docs/vita/J-vocazioni.md, 10): decided by the state alone, more of it with the level, dark in a bad year, nothing without the system.
import { describe, it, expect, beforeAll } from 'vitest';
import { craftsOf, craftKey, dressTrade, paveTrade, roofOf, vocationVehicle } from '../src/render/life/vocation-dress.js';
import { carried, entrance } from '../src/render/life/vocation-signs.js';
import { VOC, TRADES_OF } from '../src/core/life/vocation-table.js';
import { VOCATION_PROPS, VOCATION_MOVE } from '../src/render/life/vocation-props.js';
import { Roofs } from '../src/render/modern/roofs.js';
import { rng } from '../src/render/builder.js';
import { open, known } from './vocation-town.js';

const shop = k => TRADES_OF[k].find(t => t.host === 'C').n, state = (k, level, more = {}) => ({ state: { vocation: { v: { [k]: { level, cyc: 0, market: 1.1, ...more } } } } });

describe('one trade in the streets', () => {
  let f, wear, row;
  beforeAll(() => {
    f = new Roofs().get('CL_13', 'CL_1', 3, 1, 5);
    wear = (k, level, more) => { const E = { w: { ox: 0, oy: 0 }, q: 1, crafts: craftsOf(state(k, level, more)) }, out = []; E.put = (...a) => out.push(a); for (let x = 0; x < 60; x++) { const b = { x, y: 3, w: 1, h: 1, trade: shop(k), type: 'CL_1' }; dressTrade(E, { b, cx: x + .5, cz: 3.5, y: 1, rot: 0, sc: [1, 1, 1] }, f); } return out; };
    row = (k, level, more) => { const E = { w: { ox: 0, oy: 0 }, q: 1, crafts: craftsOf(state(k, level, more)) }, out = [], dice = rng(4); for (let x = 0; x < 80; x++) paveTrade(E, { x, y: 3, w: 1, h: 1, trade: shop(k) }, (...a) => out.push(a), () => dice()); return out; };
  });
  const count = (l, re) => l.filter(a => re.test(a[0])).length;
  it('hangs its sign on every firm from the first level', () => { for (const k of VOC) expect(count(wear(k, 1), new RegExp(`^j_${k}$`))).toBe(60); });
  it('takes more roofs as the city becomes known for it', () => { for (const k of VOC) { const n = [1, 2, 3, 4].map(l => count(wear(k, l), new RegExp(`^j_tetto_${k}$`))); expect(n[0]).toBeGreaterThan(5); expect(n[3]).toBeGreaterThan(n[0] * 1.6); expect(n).toEqual([...n].sort((a, b) => a - b)); } });
  it('fills the pavement from the second level', () => { expect(row('mare', 1)).toHaveLength(0); expect(count(row('mare', 2), /scafetto/)).toBeGreaterThan(10); expect(count(row('mare', 4), /scafetto/)).toBeGreaterThan(count(row('mare', 2), /scafetto/)); });
  it('puts out the lights of a third of the signs in a bad year', () => { const l = wear('arte', 4, { grief: .1 }), dark = count(l, /_no$/); expect(dark).toBeGreaterThan(10); expect(dark).toBeLessThan(32); expect(count(l, /^j_serranda$/)).toBeLessThanOrEqual(dark); expect(count(l, /^j_arte$/)).toBe(60 - dark); });
  it('is the same every time', () => { expect(wear('turismo', 4)).toEqual(wear('turismo', 4)); });
  it('leaves a roof alone where nobody knows the trade', () => { const b = { x: 1, y: 1, w: 1, trade: shop('sapori') }; expect(roofOf({ w: { ox: 0, oy: 0 }, crafts: {} }, b, f)).toBe(-1); expect(roofOf({ w: { ox: 0, oy: 0 }, crafts: null }, b, f)).toBe(-1); });
  it('has a shape for everything it asks for', () => { for (const k of VOC) for (const [n] of wear(k, 4)) expect(VOCATION_PROPS[n], n).toBeTruthy(); });
});

describe('the road', () => {
  let sent;
  beforeAll(() => { sent = (crafts, year) => { const dice = rng(9), n = {}; for (let i = 0; i < 2000; i++) { const o = {}; if (vocationVehicle(crafts, year, dice, o)) n[o.kind] = (n[o.kind] || 0) + 1; } return n; }; });
  it('sends nothing without a trade the city is at home in', () => { expect(sent(null, 2000)).toEqual({}); expect(sent(craftsOf(state('motori', 1)), 2000)).toEqual({}); });
  it('sends its own, one in ten or so', () => { const n = sent(craftsOf(state('motori', 3)), 2000); expect(Object.keys(n)).toEqual(['gara']); expect(n.gara / 2000).toBeGreaterThan(.06); expect(n.gara / 2000).toBeLessThan(.16); });
  it('waits for the years', () => { expect(sent(craftsOf(state('energia', 3)), 1920)).toEqual({}); expect(Object.keys(sent(craftsOf(state('energia', 3)), 2000))).toEqual(['carropala']); for (const k in VOCATION_MOVE) expect(k).toBeTruthy(); });
  it('stays at home in a bad year', () => { expect(sent(craftsOf(state('motori', 3, { grief: .1 })), 2000)).toEqual({}); });
});

describe('the board on the way in', () => {
  let g; beforeAll(() => { g = open(); known(g, 'turismo'); g.state.vocation.v.turismo.title = 1; g.state.vocation.v.turismo.called = 0; });
  it('carries the name people use', () => { expect(carried(g.state)).toEqual(['turismo', 'Riviera delle Sette Boe']); expect(carried(open().state)).toBeNull(); });
  it('stands where a road comes in', () => { const at = entrance(g.world); expect(at).toBeTruthy(); });
  it('changes the drawing of a square only with level and fortune', () => { const a = craftKey(craftsOf(g)); g.state.vocation.v.turismo.craft = .81; expect(craftKey(craftsOf(g))).toBe(a); g.state.vocation.v.turismo.level = 4; expect(craftKey(craftsOf(g))).not.toBe(a); });
});
