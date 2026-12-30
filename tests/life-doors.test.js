// Where "vita" is reached from in the page, and how it is drawn (docs/VITA.md, 1.8 and 1.9): nothing until a feature is ready, and then only where it says.
import { describe, it, expect, beforeEach } from 'vitest';
import { Life } from '../src/ui/life/index.js';
import { Life as Drawn } from '../src/render/life/index.js';
import { groupOfTool, toolDesc, costLabel, GROUPS } from '../src/ui/catalogue.js';
import { toolIcon } from '../src/ui/icons.js';
import { foundingOf } from '../src/ui/title.js';
import { overlayColor } from '../src/render/overlay.js';
import { LIFE_PAINT, LIFE_LEGENDS, LIFE_META, LIFE_ICONS } from '../src/render/life/legends.js';
import { LIFE_OVERLAYS } from '../src/core/life/overlays.js';
import { LIFE_LAYERS } from '../src/api/life/maps.js';
import { FEATURES } from '../src/core/life/index.js';
import * as walk from '../src/ui/life/walk.js';
import * as care from '../src/ui/life/care.js'; // the window the four rows share: there when one of them is
import * as care from '../src/ui/life/care.js';

const bus = () => { const subs = {}; return { subs, visiting: null, windows: { define() {} }, on: (e, f) => { (subs[e] ??= []).push(f); }, emit: (e, p) => (subs[e] || []).forEach(f => f(p)) }; };
describe('the doors', () => {
  let app, life, seen; const part = { install: () => ({ menu: [{ group: 'La città', id: 'quartieri', title: 'Quartieri', icon: 'map' }, { group: 'La città', id: 'mai', title: 'Mai', icon: 'map', when: () => false }], guests: ['quartieri'], keys: { KeyJ: () => seen.push('j'), 'shift+KeyJ': () => seen.push('J') }, city: g => { seen.push(g); }, inspect: x => (x > 3 ? 'pezzo' : null), options: o => ({ politics: o.life !== 'no' }), escape: () => true }) };
  beforeEach(() => { seen = []; app = bus(); life = new Life(app, { uno: part, due: { install: () => { throw new Error('non pronta'); } } }, id => id === 'uno'); });
  it('a feature that is not ready is not even called', () => { expect(life.parts.length).toBe(1); const now = new Life(bus()); expect(now.parts.length).toBeLessThanOrEqual(Object.values(FEATURES).filter(f => f.ready).length + (walk.ready ? 1 : 0) + (care.usable() ? 1 : 0)); }); // the window of care is a door of its own
  it('an entry of the menu is seen in its group, when it makes sense, by a visitor only if he may open it', () => { expect(life.menu('La città').map(m => m.id)).toEqual(['quartieri']); expect(life.menu('I conti')).toEqual([]); app.visiting = {}; expect(life.menu('La città').length).toBe(1); expect(life.guests('mai')).toBe(false); expect(life.guests(undefined)).toBe(false); });
  it('keys, sections, options and the end of a city', () => { expect(life.shortcut({ code: 'KeyJ' })).toBe(true); expect(life.shortcut({ code: 'KeyJ', shiftKey: true })).toBe(true); expect(life.shortcut({ code: 'toString' })).toBe(false); expect(life.inspect(1, 1)).toEqual([]); expect(life.inspect(5, 1)).toEqual(['pezzo']); expect(life.options({ life: 'no' })).toEqual({ politics: false }); app.emit('game', 'città'); app.emit('title'); expect(seen).toEqual(['j', 'J', 'città', null]); expect(life.escape()).toBe(true); });
  it('what is chosen at the founding goes with it, and without anything the request is that of always', () => { const o = { seed: 1, size: 'small', era: 'x', difficulty: 'normal', settle: true, terrain: { coast: 'auto', hills: 0.5 } }, was = foundingOf(o, { name: 'A', mayor: 'B' }); expect(foundingOf({ ...o, more: {} }, { name: 'A', mayor: 'B' })).toEqual(was); expect(foundingOf({ ...o, more: undefined }, { name: 'A', mayor: 'B' })).toEqual(was); expect(foundingOf({ ...o, more: { politics: false } }, { name: 'A', mayor: 'B' })).toEqual({ ...was, politics: false }); });
});

describe('a gesture in the place of a tool', () => {
  let t; beforeEach(() => { t = { life: true, id: 'life:quartiere', name: 'La Marina', icon: 'map', mode: 'brush', tip: 'Trascina.', price: 'Gratis' }; });
  it('has a name, an icon and a price, and no drawer', () => { expect(toolIcon(t)).toBe('map'); expect(toolDesc(t)).toBe('Trascina.'); expect(costLabel(t)).toBe('Gratis'); expect(GROUPS.includes(groupOfTool(t))).toBe(false); });
});

describe('what is drawn', () => {
  let made, life; const part = name => ({ create: v => { if (name === 'nulla') return null; const p = { calls: [], update: (...a) => p.calls.push(['update', a.length]), tiles: r => p.calls.push(['tiles', r]), changed: of => p.calls.push(['changed', of]), dispose: () => p.calls.push(['dispose']) }; made[name] = p; return p; } });
  beforeEach(() => { made = {}; life = new Drawn({}, { a: part('a'), b: part('b'), c: part('nulla'), d: part('d') }, id => id !== 'd'); });
  it('only what is ready is made; each hears of its own changes', () => { expect(Object.keys(made)).toEqual(['a', 'b']); life.update(0.1, {}, {}); life.tiles([1]); life.changed('b'); expect(made.a.calls).toEqual([['update', 3], ['tiles', [1]]]); expect(made.b.calls.at(-1)).toEqual(['changed', 'b']); expect(life.busy).toBe(false); });
  it('after the end nothing is called', () => { life.dispose(); life.update(0.1, {}, {}); life.tiles([1]); expect(made.a.calls).toEqual([['dispose']]); });
  it('today draws nothing for what is not ready', () => { const now = new Drawn({}); expect(now.parts.every(([id]) => FEATURES[id].ready)).toBe(true); });
});

describe('data maps', () => {
  it('each has a way to be drawn, a key, an icon and a text for programs', () => { for (const id in LIFE_OVERLAYS) { expect(!!(LIFE_PAINT[id] || LIFE_LEGENDS[id]), id).toBe(true); expect(LIFE_META[id], id).toBeTruthy(); expect(LIFE_ICONS[id], id).toBeTruthy(); expect(LIFE_LAYERS[id], id).toBeTruthy(); } for (const o of [LIFE_PAINT, LIFE_LEGENDS, LIFE_META, LIFE_ICONS, LIFE_LAYERS]) for (const id in o) expect(LIFE_OVERLAYS, id).toHaveProperty(id); });
  it('a map that paints by itself is asked for each tile', () => { const out = [0, 0, 0, 0]; LIFE_PAINT.prova = (w, i, o) => { o[0] = i; o[3] = 200; }; overlayColor({}, 'prova', 7, out); delete LIFE_PAINT.prova; expect(out).toEqual([7, 0, 0, 200]); });
});
