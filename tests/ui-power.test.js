// What the page says about buildings without current, and the cables it brings out.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { steady, darkWords, roundOff, streetCut, tellCut, WAIT } from '../src/ui/power.js';
import { stretches } from '../src/render/cables.js';
import { STEPS, measure } from '../src/ui/tutorial.js';
import { Game } from '../src/core/game.js';
import { ZONE, NET } from '../src/core/constants.js';

describe('the number on the pin', () => {
  let said; const winter = [7, 25, 9, 24, 7, 26, 8]; beforeEach(() => { said = steady(25, 100, null); });
  it('is round, and has no number when they are few', () => { expect([0, 2, 3, 9, 10, 25, 99, 40000].map(roundOff)).toEqual([0, 0, 3, 3, 10, 20, 75, 5000]); expect([0, 3, 20].map(darkWords)).toEqual(['', 'Alcuni edifici sono senza corrente', 'Più di 20 edifici sono senza corrente']); });
  it('does not dance through a winter', () => { let was = null; const words = winter.map((n, k) => (was = steady(n, k * 5, was)) && darkWords(was.n)); expect(new Set(words.slice(1))).toEqual(new Set(['Più di 20 edifici sono senza corrente'])); });
  it('says at once that they are more, and later that they are fewer', () => { expect(steady(60, 101, said).n).toBe(50); expect(steady(4, 100 + WAIT - 1, said).n).toBe(20); expect(steady(4, 100 + WAIT, said).n).toBe(3); expect(steady(0, 100 + WAIT, said).n).toBe(0); });
  it('another town, with an earlier calendar, starts again', () => { expect(steady(4, 3, said).n).toBe(3); });
});
describe('a street that stops the current', () => {
  let g, w, at;
  beforeEach(() => {
    g = Game.create({ seed: 42, size: 'small', year: 1950 }); w = g.world; at = null; for (let y = 4; y < w.size - 14 && !at; y++) for (let x = 4; x < w.size - 14 && !at; x++) { let ok = true; for (let j = 0; j < 10 && ok; j++) for (let i = 0; i < 10; i++) if (w.water[w.idx(x + i, y + j)] || !w.isFlat(x + i, y + j)) { ok = false; break; } if (ok) at = { x, y }; }
    g.state.sandbox = true; const { x, y } = at, job = (tool, a, b, c, d) => { const r = g.exec({ tool, x0: x + a, y0: y + b, x1: x + c, y1: y + d }); if (!r.ok) throw new Error(`${tool}: ${r.error}`); };
    job('road', 0, 4, 9, 4); job('z_rl', 0, 2, 5, 3); job('z_rl', 0, 5, 5, 6); job('b_pp_oil', 6, 2, 6, 2); g.refreshUtilities();
  });
  const wire = () => { g.exec({ tool: 'wire', x0: at.x + 2, y0: at.y + 3, x1: at.x + 2, y1: at.y + 5 }); g.refreshUtilities(); };
  it('the far side is dark: it is found, with the street to cross', () => { const c = streetCut(w); expect(c.street.y).toBe(at.y + 4); expect(c.dark.y).toBe(at.y + 5); expect(c.count).toBe(6); });
  it('a stretch of line over the street settles it', () => { wire(); expect(streetCut(w)).toBeNull(); expect(w.powered[w.idx(at.x + 1, at.y + 6)]).toBeTruthy(); });
  it('the guide says it in its own step', () => { const step = STEPS.find(s => s.id === 'power'), c = measure(g); expect(step.now(c, c)).toMatch(/la strada ferma la corrente/); expect(step.spot(c)).toEqual(c.cut.street); });
  it('dark plots with no current near are another matter', () => { w.zone.fill(0); for (let i = 0; i < 5; i++) w.zone[w.idx(at.x + i, at.y + 9)] = ZONE.R_LOW; expect(streetCut(w)).toBeNull(); });
  it('a cable is a run of short pieces, bright where the current runs', () => { wire(); const l = stretches(w).filter(q => q[0] === at.x + 2); expect(l.length).toBe(2); expect(l.every(q => q[4] === 1)).toBe(true); w.powered.fill(0); expect(stretches(w).every(q => q[4] === 0)).toBe(true); });
  it('one piece over a street reaches the houses on both sides', () => { g.exec({ tool: 'wire', x0: at.x + 2, y0: at.y + 4, x1: at.x + 2, y1: at.y + 4 }); g.refreshUtilities(); expect(stretches(w).filter(q => q[0] !== q[2] || q[1] !== q[3]).map(q => [q[3] - at.y, q[4]])).toEqual([[4.5, 1], [3.5, 1]]); });
  it('one cable alone is a dot', () => { const i = w.idx(at.x + 8, at.y + 8); w.net[i] |= NET.WIRE; expect(stretches(w)).toContainEqual([at.x + 8, at.y + 8, at.x + 8, at.y + 8, 0]); });
});
describe('the slip of the first time', () => {
  let app, said, heard, known, clock;
  beforeEach(() => {
    vi.useFakeTimers(); said = []; known = new Set(); const w = { size: 8, x0: 0, y0: 0, x1: 8, y1: 8, zone: new Uint8Array(64), net: new Uint16Array(64), bld: new Uint32Array(64), powered: new Uint8Array(64), water: new Uint8Array(64), inb: (x, y) => x >= 0 && y >= 0 && x < 8 && y < 8 };
    for (let x = 0; x < 4; x++) { w.zone[8 + x] = w.zone[24 + x] = ZONE.R_LOW; w.net[16 + x] = NET.ROAD; w.powered[8 + x] = 1; }
    app = { game: { world: w, state: { power: { unserved: 0, demand: 1, supply: 9 } } }, tutorial: { el: null }, on: (_, f) => { heard = f; }, hud: { later: q => said.push(q) } }; tellCut(app, { has: k => known.has(k), add: k => known.add(k) }); clock = () => vi.advanceTimersByTime(2000);
  });
  afterEach(() => vi.useRealTimers());
  const draw = (id = 'z_rl') => { heard({ tool: { id } }); clock(); };
  it('comes after zones drawn beyond a street, and only once it has been seen', () => { draw(); expect(said.map(q => q.text)).toEqual([expect.stringMatching(/non attraversa la strada/)]); said[0].onShow(); draw(); expect(said.length).toBe(1); });
  it('not while the guide speaks, nor when there is too little for all, nor for another tool', () => { app.tutorial.el = {}; draw(); app.tutorial.el = null; Object.assign(app.game.state.power, { unserved: 3, demand: 9 }); draw(); app.game.state.power.unserved = 0; draw('b_p_big'); expect(said).toEqual([]); });
});
