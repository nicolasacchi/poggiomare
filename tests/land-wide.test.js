// Land up to 1024 a side: opening, widening, saving and the first picture go in slices and give what one block gives; a small device holds only a window of the land.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { Scene } from 'three';
import { Game } from '../src/core/game.js';
import { SaveError, textSteps } from '../src/core/save.js';
import { WIDEST } from '../src/core/frame.js';
import { WATER } from '../src/core/constants.js';
import { TILE } from '../src/api/schema.js';
import { LIMITS } from '../src/net/city-protocol.js';
import { CityStream, Mirror } from '../src/net/city-stream.js';
import { createUniforms } from '../src/render/materials.js';
import { Terrain } from '../src/render/terrain.js';
import { Baked } from '../src/render/baked.js';
import { Grid, Queue, LAND } from '../src/render/chunks.js';
import { City } from '../server/city.mjs';
import { demo, text } from './land-town.js';

const run = it => { let steps = 0; for (;;) { steps++; const r = it.next(); if (r.done) return { value: r.value, steps }; } };

describe('in slices as in one block', () => {
  let g, saved, load, wide, whole, said, one, refused;
  beforeAll(() => {
    g = Game.open(demo('medium', 7, { year: 1998 })); for (let k = 0; k < 6; k++) g.horizon.grow(k % 4); g.runDays(40); saved = text(g);
    load = run(Game.loadSteps(JSON.parse(saved), { max: WIDEST, own: true })); one = Game.load(JSON.parse(saved)); said = run(textSteps(g.save()));
    const stream = new CityStream(g); stream.frame({ live: true }); whole = [run(stream.wholeSteps()), JSON.stringify(stream.whole())];
    wide = run(Game.widenSteps(Game.load(JSON.parse(saved)), 1024)); refused = null; const bad = JSON.parse(saved); bad.world.land.w = 8224; try { run(Game.loadSteps(bad, { max: WIDEST })); } catch (e) { refused = e; }
  });
  it('a save opens the same, in the frame it will play in', () => { expect(load.steps).toBeGreaterThan(20); expect(load.value.world.size).toBe(Game.open(one).world.size); expect(text(load.value)).toBe(saved); });
  it('a wider frame changes nothing in the save', () => { expect(wide.steps).toBeGreaterThan(40); expect(wide.value.world.size).toBe(1024); expect(text(wide.value)).toBe(saved); });
  it('the text of a save is the same text', () => { expect(said.value).toBe(saved); });
  it('the first picture is the same text', () => { expect(whole[0].steps).toBeGreaterThan(10); expect(whole[0].value).toBe(whole[1]); });
  it('what is too wide is refused', () => { expect(refused).toBeInstanceOf(SaveError); });
});

describe('the widest land', () => {
  let g, sides, corners, stream, mirror, broad;
  beforeAll(() => {
    g = Game.widen(Game.open(Game.create({ seed: 42, size: 'small', sandbox: true })), 1024); for (let k = 0, stuck = 0; stuck < 4; k++) stuck = g.horizon.grow(k % 4) ? 0 : stuck + 1;
    const w = g.world; sides = [w.w, w.h]; corners = [w.x0 - w.ox, w.y0 - w.oy, w.x1 - 1 - w.ox, w.y1 - 1 - w.oy];
    // the longest straight bank of fresh water, on either axis
    broad = 0; const wet = (x, y) => w.inb(x, y) && w.water[y * w.size + x] === WATER.FRESH; for (const turn of [false, true]) for (let a = w.x0; a < w.x1; a++) { let k = 0; for (let b = w.y0; b < w.y1; b++) { const here = turn ? wet(b, a) : wet(a, b), next = turn ? wet(b, a + 1) : wet(a + 1, b); k = here && !next ? k + 1 : 0; if (k > broad) broad = k; } }
    stream = new CityStream(g); stream.frame({ live: true }); mirror = new Mirror(JSON.parse(run(stream.wholeSteps()).value));
  }, 120000);
  it('stops at 1024 a side', () => { expect(sides).toEqual([WIDEST, WIDEST]); });
  it('has names that programs and pages may say', () => { for (const v of corners) { expect(v).toBeGreaterThanOrEqual(Math.max(TILE[0], LIMITS.coordMin)); expect(v).toBeLessThanOrEqual(Math.min(TILE[1], LIMITS.coordMax)); } });
  it('reaches the page whole', () => { expect(mirror.digest()).toBe(stream.digest()); });
  it('has rivers that stay rivers, however far they run', () => { expect(broad).toBeLessThan(60); });
});

describe('a city on the server', () => {
  let now, out, city, base, free; const said = t => out.filter(m => m.text).map(m => JSON.parse(m.text)).filter(m => m.t === t);
  const look = line => { city.join({ line, who: { id: 'anna', name: 'Anna' }, role: 'mayor', tab: 'pagina-di-prova' }); city.hear({ t: 'seen', line }); }, turns = async (n, ms = 1e9) => { for (let k = 0; k < n; k++) { now += 10; await city.turn(ms, now); } };
  beforeAll(() => { const g = Game.create({ size: 'small', seed: 'prova', era: 'mareggiata', sandbox: true }); g.state.settings.disasters = false; base = JSON.stringify(g.save()); });
  beforeEach(() => { now = 0; out = []; free = []; city = new City({ id: 'c1', game: Game.load(JSON.parse(base)), meta: { owner: 'anna', ownerName: 'Anna' }, out: m => out.push(m), clock: () => now, packLater: t => new Promise(ok => { free.push(() => ok({ text: t })); }) }); });
  afterEach(() => city.dispose());
  it('nothing overtakes the first picture', async () => {
    look(1); await turns(5); city.hear({ t: 'cmd', line: 1, n: 1, name: 'set_tax', input: { key: 'R', percent: 12 } }); await turns(40); expect(out.filter(m => m.t === 'to' || m.t === 'cast' && !m.lines?.length)).toEqual([]);
    free.shift()(); await turns(20); const kinds = out.filter(m => m.text).map(m => JSON.parse(m.text).t); expect(kinds[0]).toBe('city'); expect(kinds).toContain('done'); expect(kinds).toContain('f'); expect(said('f')[0].rev).toBe(said('city')[0].rev + 1);
  });
  it('who comes while one is being packed gets his own', async () => { look(1); await turns(5); look(2); await turns(5); while (free.length) { free.shift()(); await turns(5); } expect(out.filter(m => m.whole).map(m => m.line).sort()).toEqual([1, 2]); });
  it('who has left gets nothing', async () => { look(1); await turns(5); city.leave(1); free.shift()(); await turns(5); expect(out.filter(m => m.whole)).toEqual([]); });
  it('widens in turns, and what is asked meanwhile is done afterwards', async () => {
    look(1); await turns(5); free.shift()(); await turns(5); const before = city.game; city.widening = 1024; let middle = 0; for (let k = 0; k < 4000 && city.game === before; k++) { await turns(1, 0.0001); if (city.moving && ++middle === 1) city.hear({ t: 'cmd', line: 1, n: 7, name: 'set_tax', input: { key: 'R', percent: 13 } }); }
    expect(city.game.world.size).toBe(1024); expect(middle).toBeGreaterThan(0); await turns(40); expect(said('done').at(-1).ok).toBe(true); expect(city.game.state.taxes.R).toBe(13);
  });
});

describe('the window of a small device', () => {
  let grid, q, shown, gone, town; const eye = { x: 48, z: 48 }, drain = () => { while (q.step(eye)); };
  beforeEach(() => { shown = new Set(); gone = []; town = -1; grid = new Grid({ size: 1024, x0: 0, y0: 0, x1: 1024, y1: 1024 }, 32); q = new Queue(grid, function* (c) { yield; return c; }, c => shown.add(c)); q.drop = c => { if (shown.delete(c)) gone.push(c); }; for (const c of grid.known()) q.add(c); q.reach = 100; q.keep = r => r.y0 / 32 * 32 + r.x0 / 32 === town; q.look(eye); });
  it('holds what is near and is then at rest', () => { drain(); expect(shown.size).toBe(36); expect(q.busy).toBe(false); });
  it('lets go of what is behind and draws what is ahead', () => { drain(); q.look({ x: 600, z: 600 }); while (q.step({ x: 600, z: 600 })); expect(gone.length).toBe(36); expect(shown.has(0)).toBe(false); expect(shown.has(18 * 32 + 18)).toBe(true); q.look(eye); drain(); expect(shown.has(0)).toBe(true); });
  it('never lets go of the town', () => { town = 31 * 32 + 31; q.look(eye); drain(); expect(shown.has(town)).toBe(true); });
  it('new land out of the window is not waited for', () => { drain(); q.add(900, LAND); expect(q.ready(LAND)).toBe(true); expect(q.busy).toBe(false); });
  it('before a town is shown only what is near is drawn', () => { q.reach = Infinity; q.look(eye); for (const _ of q.steps(eye, 100)); expect(shown.size).toBe(25); expect(q.busy).toBe(true); });
});

describe('ground and light on a small device', () => {
  let g, U, t, fine, half;
  beforeAll(() => { g = demo('small', 5); U = createUniforms(); t = new Terrain(g.world, U, new Scene()); const b = { items: new Map() }; fine = new Baked(g.world, U, b); half = new Baked(g.world, U, b, false, 2); });
  it('gives the shape back when it lets a piece go', () => { const c = t.known()[0]; expect(t.chunks[c]).toBeDefined(); t.land.drop(c); expect(t.chunks[c]).toBeUndefined(); t.land.build(c); expect(t.chunks[c].geometry.index.count).toBeGreaterThan(0); });
  it('a light map of half the detail is the same light', () => { const mean = b => { const d = b.tex.image.data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i]; return s / (d.length / 4); }; expect(half.tex.image.width).toBe(g.world.size * 2); expect(Math.abs(mean(half) - mean(fine))).toBeLessThan(2); });
});
