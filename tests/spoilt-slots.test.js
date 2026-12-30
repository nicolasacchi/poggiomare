// A file from outside with one number missing: the shapes throw away what is wrong, and what is left must still give accounts that are numbers.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { SYSTEMS } from '../src/core/life/shapes.js';
import { VOC } from '../src/core/life/vocation-table.js';
import { people, plain } from './gente-town.js';
vi.setConfig({ testTimeout: 120000, hookTimeout: 120000 });

const broken = o => { const l = [], go = (v, p) => { if (typeof v === 'number' && !Number.isFinite(v)) l.push(p); else if (v && typeof v === 'object') for (const k in v) go(v[k], `${p}.${k}`); }; go(o, ''); return l; };
const spoils = {
  'a crop without its harvest': s => { s.country.crops[2].y = '?'; }, 'a crop without its water': s => { s.country.crops[2].wet = '?'; }, 'a crop without its months': s => { s.country.crops[2].k = '?'; },
  'a trade without its strength': s => { s.vocation.v.arte.power = '?'; }, 'a trade that is not there': s => { delete s.vocation.v.arte; }, 'no trade at all': s => { s.vocation.v = {}; },
};
let base; beforeAll(() => { const g = people(SYSTEMS); g.state.settings.disasters = false; g.state.settings.autoBudget = true; g.runDays(64); base = plain(g.save()); });

describe('a save with something missing in the new systems', () => {
  const open = spoil => { const save = structuredClone(base); spoil?.(save.state ?? save); return Game.load(save); };
  it('one with nothing missing is not touched', () => { expect(plain(open().save()).state?.vocation ?? open().state.vocation).toEqual((base.state ?? base).vocation); expect(open().state.country).toEqual((base.state ?? base).country); });
  for (const [name, spoil] of Object.entries(spoils)) it(`${name}: all is still a number, now and a month later`, () => { const g = open(spoil); expect(broken(g.state)).toEqual([]); expect(VOC.every(k => Number.isFinite(g.state.vocation.v[k].power))).toBe(true); g.runDays(32); expect(broken(g.state)).toEqual([]); });
});
