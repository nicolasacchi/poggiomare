// The country beyond the first land: drawn from the seed, bent to the border, never touching what is there. Ways out go on by themselves, over the sea on bridges.
import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { World } from '../src/core/world.js';
import { buildDemoCity } from '../src/core/demo.js';
import { slopesValid, neighbours, Draft } from '../src/core/terrain.js';
import { spanAt } from '../src/core/networks.js';
import { NET } from '../src/core/constants.js';
import { stripSteps, Country } from '../src/core/land.js';
import { frameFor } from '../src/core/frame.js';
import { links, waysOut, ground, changed } from './land-town.js';

/** Everything that can be wrong with the ways the province has carried on. */
function faults(w) {
  const n = w.size, r = { flooded: 0, dykes: 0, crooked: 0, banks: 0, buried: 0, steep: 0, sea: 0, bridges: 0 }, seen = new Set();
  for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) {
    const i = y * n + x, v = w.net[i]; if (w.water[i] === 1 && w.maxH(x, y) > w.seaLevel) r.sea++; if (!w.water[i] && !v && w.maxH(x, y) <= w.seaLevel && neighbours(i, n, w).some(j => w.water[j] === 1)) r.sea++;
    if (v && w.water[i] && !(v & NET.BRIDGE)) r.flooded++; if (!(w.own[i] & 1)) continue;
    const s = w.own[i] >> 2, across = s % 2 ? [n, -n] : [1, -1];
    if (!(v & NET.BRIDGE)) { if (across.every(d => w.water[i + d] === 1)) r.dykes++; if (v & (NET.ROAD | NET.RAIL | NET.HIGHWAY) && !['flat', 'slope', 'corner'].includes(new Draft(w).shape(x, y).kind)) r.steep++; continue; }
    if (seen.has(i)) continue; const sp = spanAt(w, x, y), a = sp.tiles[0], b = sp.tiles.at(-1); for (const t of sp.tiles) seen.add(t); r.bridges++;
    if (sp.axis !== (s % 2 ? 0 : 1)) { r.crooked++; continue; }
    const edge = (t, d) => { const X = t % n, Y = (t / n) | 0; return s % 2 ? [w.corner(X + d, Y), w.corner(X + d, Y + 1)] : [w.corner(X, Y + d), w.corner(X + 1, Y + d)]; }, ends = [sp.ends[0] >= 0 && edge(a, 0), sp.ends[1] >= 0 && edge(b, 1)].filter(Boolean);
    if (ends.some(([p, q]) => p !== q || p <= w.seaLevel)) r.banks++; const deck = Math.max(...ends.flat()); if (ends.length && sp.tiles.some(t => w.maxH(t % n, (t / n) | 0) > deck)) r.buried++;
  }
  return r;
}
const COASTS = ['auto', 'none', 'island', 'N', 'S', 'E'], ORDER = [3, 0, 1, 2, 0, 3, 2, 1];
describe.each(Array.from({ length: 12 }, (_, k) => 30 + k))('twelve gulfs, eight strips each: %i', seed => {
  const seen = []; let before, last;
  beforeAll(() => {
    let g = Game.create({ size: ['small', 'medium'][seed % 2], seed, year: 2010, terrain: { coast: COASTS[seed % 6] } }); if (seed % 3) buildDemoCity(g); g.state.sandbox = true; g.state.settings.disasters = false;
    waysOut(g); g.runDays(3); g = Game.widen(g, 512); before = links(g);
    for (const side of ORDER) { const was = ground(g.world); g.horizon.grow(side); const moved = changed(g.world, was); g.runDays(1); seen.push({ moved, slopes: slopesValid(g.world), links: links(g) }); }
    last = faults(g.world);
  });
  it('leaves the old land as it was, without cliffs', () => { expect(seen.map(q => [q.moved, q.slopes])).toEqual(ORDER.map(() => [0, true])); });
  it('keeps every link', () => { expect(seen.map(q => q.links)).toEqual(ORDER.map(() => before)); });
  it('carries the ways over the sea on bridges between level banks', () => { expect(last).toMatchObject({ flooded: 0, dykes: 0, crooked: 0, banks: 0, buried: 0, steep: 0, sea: 0 }); });
});

describe('the drawing of a strip', () => {
  let game, slices, whole, again, shares;
  const country = ({ world: w }) => ({ w: w.w, h: w.h, water: w.water.filter((v, i) => v && w.inb(i % w.size, (i / w.size) | 0)).length });
  beforeAll(() => {
    const make = () => Game.widen(Game.create({ size: 'small', seed: 21, year: 1950, sandbox: true, terrain: { coast: 'S', hills: 0.3, water: 0.6 } }), 512);
    game = make(); const was = JSON.stringify(game.save()); slices = 0; for (const it = stripSteps(game.world, new Country(game.world, game.state), 0); !it.next().done;) slices++; whole = JSON.stringify(game.save()) === was;
    const other = make(); for (const g of [game, other]) for (const s of [0, 1, 2, 3, 0, 1, 2, 3]) g.horizon.grow(s); again = JSON.stringify(game.save()) === JSON.stringify(other.save());
    shares = country(game);
  });
  it('comes in many slices and touches nothing', () => { expect(slices).toBeGreaterThan(30); expect(whole).toBe(true); });
  it('says the same twice', () => { expect(again).toBe(true); });
  it('is neither a desert nor an ocean', () => { expect([shares.w, shares.h]).toEqual([192, 192]); expect(shares.water / 192 ** 2).toBeGreaterThan(0.05); expect(shares.water / 192 ** 2).toBeLessThan(0.8); });
});

describe('names and frames', () => {
  let w; beforeAll(() => { w = World.framed(256, 96, 128, -32, 0); });
  it('go both ways and never check the bounds', () => { expect(w.toName(w.x0, w.y0)).toEqual({ x: -32, y: 0 }); expect(w.toPlace(-32, 0)).toEqual({ x: w.x0, y: w.y0 }); expect(w.toName(...Object.values(w.toPlace(900, -7)))).toEqual({ x: 900, y: -7 }); });
  it('tell the land with its last tile', () => { expect(w.namedBounds()).toEqual({ x0: -32, y0: 0, x1: 63, y1: 127 }); });
  it('leave 64 tiles on every side while they can', () => { expect([frameFor(64, 64), frameFor(128, 128), frameFor(160, 128), frameFor(288, 96), frameFor(416, 416), frameFor(416, 416, 512), frameFor(800, 640), frameFor(1024, 1024), frameFor(128, 128, 256), frameFor(160, 160, 256), frameFor(320, 320, 256)]).toEqual([256, 256, 384, 512, 768, 512, 1024, 1024, 256, 256, 320]); });
});
