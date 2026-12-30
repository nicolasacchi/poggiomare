// A file from outside with one number missing: the shapes throw away what is wrong, and what is left must still give accounts that are numbers and answers to who asks.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { SYSTEMS } from '../src/core/life/shapes.js';
import { City } from '../server/city.mjs';
import { people, plain } from './gente-town.js';
vi.setConfig({ testTimeout: 120000, hookTimeout: 120000 });

const broken = o => { const l = [], go = (v, p) => { if (typeof v === 'number' && !Number.isFinite(v)) l.push(p); else if (v && typeof v === 'object') for (const k in v) go(v[k], `${p}.${k}`); }; go(o, ''); return l; };
const spoils = {
  'a crop without its harvest': s => { s.country.crops[2].y = '?'; }, 'a crop without its water': s => { s.country.crops[2].wet = '?'; }, 'a crop without its months': s => { s.country.crops[2].k = '?'; },
  'a trade without its strength': s => { s.vocation.v.arte.power = '?'; }, 'a trade that is not there': s => { delete s.vocation.v.arte; }, 'no trade at all': s => { s.vocation.v = {}; },
};
let base; beforeAll(() => { const g = people(SYSTEMS); g.state.settings.disasters = false; g.state.settings.autoBudget = true; g.runDays(64); base = plain(g.save()); });
const open = spoil => { const save = structuredClone(base); spoil?.(save.state ?? save); return Game.load(save); };
/** What the mayor is answered by a city with this game. */
async function asked(g) {
  let now = 0; const city = new City({ id: 'c1', game: g, meta: { owner: 'anna', ownerName: 'Anna', members: {}, keys: [] }, out() {}, clock: () => now, grow: false }), all = {};
  for (const name of ['status', 'problems', 'country', 'vocation', 'finances']) { let r; city.order({ actor: { id: 'anna', name: 'Anna', role: 'mayor' }, name, input: {}, reply: q => { r = q; } }); for (let k = 0; k < 2000 && !r; k++) { now += 50; await city.turn(1e9, now); } all[name] = r?.ok ?? r; } city.dispose(); return all;
}

describe('a save with something missing in the new systems', () => {
  const ALL = { status: true, problems: true, country: true, vocation: true, finances: true };
  it('one with nothing missing is not touched', () => { const g = open(), s = base.state ?? base; expect(plain(g.state.vocation)).toEqual(s.vocation); expect(plain(g.state.country)).toEqual(s.country); });
  for (const [name, spoil] of Object.entries(spoils)) it(`${name}: every sum is a number and every question has its answer, now and a month later`, async () => { const g = open(spoil); expect(broken(g.state)).toEqual([]); expect(await asked(g)).toEqual(ALL); g.runDays(32); expect(broken(g.state)).toEqual([]); expect(await asked(g)).toEqual(ALL); });
});
