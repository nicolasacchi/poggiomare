// A town in which every slot of "vita" is full of believable things, for the tests of what carries them about (docs/VITA.md, 1). Nothing here says what the features do.
import { Game } from '../src/core/game.js';
import { SLOTS } from '../src/core/life/shapes.js';
import { demo } from './land-town.js';

export const town = (o = {}) => demo('small', 12, o);
/** The first `most` buildings, by number. */
export const houses = (g, most = 3) => [...g.world.buildings.values()].sort((a, b) => a.id - b.id).slice(0, most);
/** Tiles of a street, in a row: the first one long enough. */
export function street(g, long = 6) { const w = g.world; for (let y = w.y0; y < w.y1; y++) for (let x = w.x0, k = 0; x < w.x1; x++) { k = w.net[y * w.size + x] & 1 ? k + 1 : 0; if (k === long) return Array.from({ length: long }, (_, q) => y * w.size + x - long + 1 + q); } throw new Error('no street'); }
/** Fills layer, slots and buildings. Two districts share the town, the second only in a corner. */
export function fill(g) {
  const w = g.world, n = w.size, s = g.state, d = w.district = new Uint8Array(n * n), way = street(g), at = i => ({ x: i % n, y: (i / n) | 0 }), [a, b, c] = houses(g);
  for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) d[y * n + x] = x < w.x0 + 10 && y < w.y0 + 10 ? 2 : (x + y) % 5 ? 1 : 0;
  s.districts = { next: 3, list: [{ id: 1, name: 'La Marina', color: 4, rules: { tax_r: -2, height: 3, calm: true, historic: true }, f: { tiles: 900, people: 1200, jobs: 300, value: 44.5, mood: 61, income: 5200, expense: 900, why: ['traffic'] } }, { id: 2, name: 'Colle', color: 7 }] };
  s.heritage = { fund: 100, f: { guarded: 3, neglected: 1, charm: 12.5, cost: 840 } }; a.decay = 40; b.guard = 1; c.restored = 12; c.decay = 0;
  s.lines = { seq: 9, list: [{ id: 4, mode: 'bus', name: 'Lungomare', color: 2, stops: [{ ...at(way[0]), id: 1, name: 'Porto', f: { on: 40, off: 12, wait: 3.5 } }, { ...at(way.at(-1)), id: 2 }], route: way, fleet: { peak: 4, day: 2, night: 0 }, fare: 1.5, f: { riders: 380, load: 0.8, income: 900, cost: 400 } }], run: { 4: 12, '4:1a': 3 } };
  s.politics = {
    on: true, next: s.totalDays + 900, seq: 12, programs: true, term: 1, office: { name: 'Ada Corsi', until: s.totalDays + 900, rival: true }, binds: [{ id: 1, kind: 'tax', key: 'R', value: 9, op: 'max', until: s.totalDays + 900, by: 'vote' }], runners: [{ id: 2, name: 'Ada Corsi', who: 'bruno', trait: 'verde', plan: [{ kind: 'law', key: 'festival', value: 1 }], poll: 48.5 }],
    promises: [{ id: 3, metric: 'population', op: '>=', value: 5000, due: s.totalDays + 800, by: 'anna', start: 900, state: 'open' }], groups: [{ id: 5, name: 'Comitato del faro', cause: 'demolition', signs: 210, until: s.totalDays + 90, at: at(way[2]), ask: { building: a.id }, state: 'open' }],
    questions: [{ id: 6, kind: 'tax', key: 'R', value: 7, day: s.totalDays + 30, by: 'mayor', state: 'called' }], polls: [{ area: 1, mood: 55, name: 'La Marina', people: 1200, why: ['traffic'], lead: 2 }], past: [{ year: 2011, name: 'Ada Corsi', share: 52, turnout: 71 }],
  };
  s.challenge = { month: '2031-04', version: 1, problem: 'debt', goal: { metric: 'funds', op: '>=', value: 1000 }, term: 3600, late: true, attempt: 2, score: 12.5, marks: { base: 3 } }; return g;
}
export const plain = v => JSON.parse(JSON.stringify(v));
/** What a save says of "vita", in names. */
export const lived = g => { const o = plain(g.save()); return { layer: o.world.layers.district, slots: Object.fromEntries(SLOTS.map(k => [k, o.state[k]])), buildings: o.world.buildings.map(b => [b.id, b.decay, b.guard, b.restored]).filter(q => q.slice(1).some(v => v !== undefined)) }; };
export const again = (g, frame) => Game.load(plain(g.save()), { frame });
/** district of a tile, by name. */
export const numberAt = (g, x, y) => g.world.district?.[(y + g.world.oy) * g.world.size + x + g.world.ox] ?? 0;
