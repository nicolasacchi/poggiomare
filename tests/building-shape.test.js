// Every building keeps the same fields for its whole life. The engine reads records of one shape many times faster than records that have lost a field (`delete`), and all the daily loops go over the buildings:
// one lost field made the month of an old city a third dearer. Nothing is timed here: only the names of the fields are looked at.
import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { SLOTS } from '../src/core/life/shapes.js';
import { fill, town } from './life-town.js';

const names = b => Object.keys(b).sort().join(), shapes = g => new Set([...g.world.buildings.values()].map(names));
describe('the fields of a building', () => {
  let one, bare, lived, save;
  beforeAll(() => {
    const g = town(); one = names(g.world.buildings.values().next().value); fill(g); save = g.save();
    const old = structuredClone(save); for (const k of SLOTS) delete old.state[k]; bare = Game.load(old); lived = Game.load(structuredClone(save)); lived.state.settings.disasters = false; lived.runDays(200);
  });
  it('are the same for every building of a new town', () => expect(shapes(town())).toEqual(new Set([one])));
  it('stay when a city without the systems is opened, even if its buildings still carry something of them', () => expect(shapes(bare)).toEqual(new Set([one])));
  it('stay while the city lives with every system', () => expect(shapes(lived)).toEqual(new Set([one])));
  it('are not written in the save when they say nothing', () => { for (const b of bare.save().world.buildings) expect(Object.values(b)).not.toContain(undefined); });
});
