// A town with grown land in the save file: the same after a reload, in any frame, with a disaster under way; old versions load and damaged land is refused.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Game } from '../src/core/game.js';
import { SaveError } from '../src/core/save.js';
import { demo, text, copy } from './land-town.js';

vi.setConfig({ hookTimeout: 120000 }); // building a town and running it for months is up to nine seconds of pure calculation in one hook, and ten times as much on a computer that is busy with other things

describe.each([[6, 1], [7, 2], [8, 3]])('live against reloaded, gulf %i, side %i', (seed, side) => {
  const same = []; let trip;
  beforeAll(() => {
    const g = Game.open(demo('medium', seed)); g.runDays(1); g.horizon.grow(side); g.runDays(3);
    const all = [g, Game.open(copy(g)), Game.open(copy(g, 512))]; trip = all.map(text);
    for (let k = 0; k < 3; k++) { for (const q of all) { if (k) q.horizon.grow(k === 1 ? (side + 1) % 4 : side); q.runDays(20); } same.push(new Set(all.map(text)).size); }
  });
  it('comes back as it was', () => { expect(new Set(trip).size).toBe(1); });
  it('is one game for sixty days and two more strips', () => { expect(same).toEqual([1, 1, 1]); });
});

const KINDS = ['fire', 'tornado', 'flood', 'volcano', 'quake', 'storm', 'landslide', 'riot', 'toxic', 'bloom', 'adrift'];
describe('a disaster under way in two frames', () => {
  const seen = []; beforeAll(() => {
    const g = Game.open(demo('medium', 6, { disasters: true }));
    for (const [q, kind] of KINDS.entries()) { g.triggerDisaster(kind); g.runDays(1); if (q < 8) g.horizon.grow(q % 4); g.runDays(3); const two = [copy(g, 512), copy(g, 416)]; for (const o of two) o.runDays(60); seen.push([kind, text(two[0]) === text(two[1])]); }
  });
  it('ends in the same way', () => { expect(seen).toEqual(KINDS.map(k => [k, true])); });
});

const dir = new URL('./fixtures/', import.meta.url);
describe('older games', () => {
  const files = readdirSync(dir).map(name => { try { const b = readFileSync(new URL(name, dir)), t = (name.endsWith('.gz') ? gunzipSync(b) : b).toString(); return JSON.parse(t).world ? { name, t } : null; } catch { return null; } }).filter(Boolean);
  const seen = []; beforeAll(() => { for (const { name, t } of files) { const two = [Game.load(JSON.parse(t)), Game.load(JSON.parse(t), { frame: 384 })]; for (const g of two) g.runDays(30); seen.push([name, text(two[0]) === text(two[1])]); } });
  it('load in a frame and go on as on their own map', () => { expect(files.length).toBeGreaterThan(0); expect(seen).toEqual(files.map(f => [f.name, true])); });
});

describe('a damaged land', () => {
  let good; const broken = {
    'no land': d => { delete d.world.land; }, 'a land that does not hold the first one': d => { d.world.land.x = 32; }, 'hills beyond one': d => { d.world.land.hills = 4; }, 'hills that are no number': d => { d.world.land.hills = 'alte'; }, 'land wider than any frame': d => { d.world.land.w = d.world.land.h = 1e6; }, 'land with half tiles': d => { d.world.land.w = 96.5; },
    'a due day in the past of time': d => { d.state.land = { due: -1 }; }, 'a due day that is no number': d => { d.state.land = { due: 'domani' }; }, 'a due day too far': d => { d.state.land = { due: 1e12 }; },
  };
  const tried = {}; beforeAll(() => { const g = Game.open(demo('small', 12)); g.horizon.grow(1); good = text(g); for (const [k, f] of Object.entries(broken)) { const d = JSON.parse(good); f(d); try { Game.load(d); tried[k] = 'loaded'; } catch (e) { tried[k] = e instanceof SaveError ? 'refused' : String(e); } } });
  it('is version 3', () => { expect(JSON.parse(good).version).toBe(3); expect(JSON.parse(good).meta.land).toEqual([96, 64]); });
  it.each(Object.keys(broken))('is refused: %s', k => { expect(tried[k]).toBe('refused'); });
});

describe('a save made in slices', () => {
  let whole, slices = 0, pieces; beforeAll(() => { const g = Game.open(Game.load(JSON.parse(gunzipSync(readFileSync(new URL('v1-metropoli.json.gz', dir)))))); g.horizon.grow(0); /* a town somebody has played, larger than the demo and there at once */ whole = text(g); const it = g.saveSteps(); for (;;) { const r = it.next(); if (r.done) { pieces = JSON.stringify(r.value); break; } slices++; } });
  it('is the same save', () => { expect(pieces === whole).toBe(true); expect(slices).toBeGreaterThan(10); });
});
