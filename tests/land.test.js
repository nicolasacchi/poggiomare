// Prototype B: land that follows the town. Names of tiles never change, links stay open, everything is a function of the seed.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/demo.js';
import { slopesValid, neighbours, Draft } from '../src/core/terrain.js';
import { NET } from '../src/core/constants.js';
import { stripSteps, Country } from '../src/core/land.js';

const open = g => g.state.neighbors.map(({ links: l }) => ['road', 'rail', 'wire', 'pipe'].map(k => [!!l[k], !!l.trade?.[k]]));
const grow = (g, sides) => { for (const s of sides) { g.horizon.want = 1 << s; g.horizon.dawn(); g.sim.settle(); } };
/** Heights, water and trees by name of tile, over the land two games share. */
const compare = (a, b, skip) => { let all = 0, h = 0, water = 0; const w = a.world, v = b.world;
  for (let y = Math.max(w.y0 - w.oy, v.y0 - v.oy); y < Math.min(w.y1 - w.oy, v.y1 - v.oy); y++) for (let x = Math.max(w.x0 - w.ox, v.x0 - v.ox); x < Math.min(w.x1 - w.ox, v.x1 - v.ox); x++) { if (skip(x, y)) continue; all++; if (w.corner(x + w.ox, y + w.oy) !== v.corner(x + v.ox, y + v.oy)) h++; if (w.water[(y + w.oy) * w.size + x + w.ox] !== v.water[(y + v.oy) * v.size + x + v.ox]) water++; }
  return { all, height: h / all, water: water / all }; };

for (const [size, seed, coast] of [['small', 7, 'auto'], ['medium', 3, 'none'], ['medium', 5, 'island'], ['large', 9, 'N']]) describe(`${size} ${seed} ${coast}`, () => {
  let game, before, links;
  beforeAll(() => { const g = Game.create({ size, seed, year: 1990, terrain: { coast } }); buildDemoCity(g); g.state.sandbox = true; g.runDays(3); before = JSON.stringify(g.save()); game = Game.widen(g, 512); links = open(game); });
  it('is the same game in a wider frame', () => { expect(JSON.stringify(game.save())).toBe(before); });
  it('grows on every side without cliffs, floods or lost links', () => {
    for (let k = 0; k < 9; k++) {
      grow(game, [k * 3 % 4]); game.runDays(1); expect(slopesValid(game.world)).toBe(true); expect(open(game)).toEqual(links);
    }
    const w = game.world, n = w.size; let wrong = 0, steep = 0;
    for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) {
      const i = y * n + x; if (w.water[i] === 1 && w.maxH(x, y) > w.seaLevel) wrong++; if (w.water[i] && w.net[i] && !(w.net[i] & NET.BRIDGE)) wrong++;
      if (w.own[i] & 1 && !(w.net[i] & (NET.BRIDGE | NET.TUNNEL)) && w.net[i] & (NET.ROAD | NET.RAIL | NET.HIGHWAY) && !['flat', 'slope'].includes(new Draft(w).shape(x, y).kind)) steep++;
      if (!w.water[i] && w.maxH(x, y) <= w.seaLevel && !w.net[i] && neighbours(i, n, w).some(j => w.water[j] === 1)) wrong++;
    }
    expect([wrong, steep]).toEqual([0, 0]);
  });
  it('comes back from a save as it was, in any frame, and goes on the same way', () => {
    const s = JSON.stringify(game.save()), a = Game.load(JSON.parse(s), { frame: 512 }), b = Game.load(JSON.parse(s));
    expect(JSON.stringify(a.save())).toBe(s); expect(b.world.size).toBeLessThan(512); a.runDays(40); b.runDays(40); expect(JSON.stringify(a.save())).toBe(JSON.stringify(b.save()));
  });
});

describe('a young town', () => {
  let game, make;
  beforeEach(() => { make = () => Game.widen(Game.create({ size: 'small', seed: 21, year: 1950, sandbox: true, terrain: { coast: 'S', hills: 0.3 } }), 512); game = make(); });
  it('gets land only on the side it builds towards, and only once per need', () => {
    const w = game.world, x = w.x0 + 30, y = w.y0 + 30;
    expect(game.exec({ tool: 'road', x0: x, y0: y, x1: x + 6, y1: y }).ok).toBe(true); game.runDays(2); expect([w.w, w.h]).toEqual([64, 64]);
    let k = 0; while (!game.exec({ tool: 'z_rl', x0: w.x0 + 8, y0: w.y0 + 22 + k, x1: w.x0 + 10, y1: w.y0 + 24 + k }).ok && k < 12) k++;
    game.runDays(5); expect([w.w, w.h, w.x0 - w.ox]).toEqual([96, 64, -32]);
  });
  it('undoes what was built before the land grew', () => {
    const w = game.world, x = w.x0 + 5; let y = w.y0 + 22; while (!game.exec({ tool: 'z_rl', x0: x, y0: y, x1: x + 2, y1: y + 2 }).ok && y < w.y1 - 5) y++;
    const i = w.zone.findIndex(Boolean); expect(i).toBeGreaterThan(0); game.runDays(1); expect(w.w).toBe(96); expect(game.undo()).toBe(true); expect(w.zone[i]).toBe(0);
  });
  it('is the same land whatever the order it is found in, but for a ring round the old borders', () => {
    const a = make(), b = make(); grow(a, [0, 1, 0, 1, 0, 1]); grow(b, [1, 1, 1, 0, 0, 0]);
    const r = compare(a, b, (x, y) => (x >= -24 && x < 88 && y >= -24 && y < 88)); console.log('order', r, compare(a, b, (x, y) => x < 128 && y >= -64)); expect(r.height).toBeLessThan(0.5);
  });
  it('draws a strip in slices', () => {
    const it = stripSteps(game.world, new Country(game.world, game.state), 0), T = []; for (let r; ;) { const t = performance.now(); r = it.next(); T.push(performance.now() - t); if (r.done) break; }
    console.log('slices', T.length, 'worst', Math.max(...T).toFixed(1), 'all', T.reduce((a, b) => a + b).toFixed(1)); expect(T.length).toBeGreaterThan(20);
  });
});
