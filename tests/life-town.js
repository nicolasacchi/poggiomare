// A town in which every slot of "vita" is full of believable things, for the tests of what carries them about (docs/VITA.md, 1). Nothing here says what the features do.
import { Game } from '../src/core/game.js';
import { SLOTS, BUILDING_LIFE } from '../src/core/life/shapes.js';
import { farmable } from '../src/core/life/index.js';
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
  // the second group (docs/VITA2.md): every field of every shape is written at least once
  const t = s.totalDays, spot = at(way[0]), sq = '1_2'; w.farm = new Uint8Array(n * n); for (let k = 0, y = w.y0; y < w.y1 && k < 40; y++) for (let x = w.x0; x < w.x1 && k < 40; x++) if (farmable(w, y * n + x)) w.farm[y * n + x] = 1 + k++ % 8 + (k % 6 << 4);
  a.illegal = 1; a.slope = 1; [...w.buildings.values()].find(q => /^C/.test(q.type)).trade = 7; c.shut = t + 40;
  s.times = {
    ready: 60, rng: 77, phase: 'slow', until: t + 90, level: -0.4, deep: 1.5, prop: 'works', dear: 0.03, prep: 55, blow: { kind: 'flu', from: t, m: 2, len: 90, cm: 4.5, at: spot, ill: 'flu', S: 900, I: 40, V: 60, dead: 2, peak: 80, shut: t + 5, act: 'schools' }, next: t + 400, last: t, prev: 'snow',
    shut: { id: a.id, day: t, choice: 'help' }, lastShut: t, guests: { came: 200, left: 40, until: t + 300, choice: 'houses' }, nextGuests: t + 800, immune: { flu: t }, retrain: { until: t + 100, n: 120 }, past: [{ kind: 'snow', day: t, figure: -300, at: spot }],
  };
  s.wear = { policy: { strade: 'previeni', acqua: 'normale' }, when: 'estate', streets: 'calma', kerbs: 'residenti', separate: true, convert: 12, over: 30, grain: 16, cells: { [sq]: [800, 700, -1, 650, 900], '-1_0': [500, -1, -1, -1, -1] }, spans: [{ id: 3, at: spot, c: 420, state: 'limit', day: t }], works: [{ cell: sq, kind: 0, left: 5, tiles: way.slice(0, 3) }], purse: 1200, spent: [10, 20], floods: [{ at: spot, day: t, n: 2 }], sum: { c: [750, 700, -1, 640, 880], backlog: 5200, leak: 0.12, hurt: 3, tight: 0.1, low: 0.2, blocked: 0, need: [300, 0, 90, 200, 20], care: [40, 0, 6, 90, 0], calm: 44, stalls: 12, mains: 600 }, since: t, was: { [sq]: [360, 90, 120, 0, 700] } };
  s.margins = { aid: 'largo', street: 12.5, beds: 30, year: [10, 12], jobless: 8, was: { [sq]: 44 }, pact: { [sq]: t + 300 }, tombs: 1200, dead: [3, 4], now: 1, turn: 20, away: false, winter: true, asked: { cemetery: t }, sum: { out: 12, strain: 0.3, own: 420, share: 0.31, mixed: 0.6, nursery: 0.4, elders: 0.5, left: -20, homes: { free: 30, asked: 55 }, rising: sq, falling: '-1_0' } };
  s.legality = {
    controls: 'fitti', tender: 'equa', safe: true, books: true, works: [{ id: c.id, type: 's_school', born: t, at: { x: c.x, y: c.y }, day: t, how: 'ribasso', cost: 900, late: 20, flaw: 35, known: t, fixed: false, wait: t + 30 }], open: [{ id: c.id, at: { x: c.x, y: c.y }, until: t + 40, late: true }], known: [{ id: b.id, at: { x: b.x, y: b.y }, dept: 'servizi', price: 400, day: t }],
    grip: { [sq]: 22 }, shield: { [sq]: t + 90 }, kept: 3, amnesty: t, seen: 4, traces: [{ day: t, gain: 4000, by: 'anna', bound: true }], hand: 'login-anna', trust: { from: t, until: t + 300, big: 0.4 }, boost: t + 60, asked: { flaw: t }, rng: 99, sum: { k: 0.4, grip: 0.1, leak: 90, houses: 4, slopes: 1, waiting: 2 },
  };
  s.country = {
    land: 'tutelata', water: 1, stays: true, feasts: 110, team: 90, since: t, sign: 6, rng: 5, vigour: 0.7, crops: [40, 3, 9, 12, 0, 1, 20].map(n => ({ n, y: 0.9, wet: 3, k: 2 })), blight: { crop: 2, k: 0.2, until: t + 90 }, lost: [3], peak: 60, sea: { stock: 0.6, boats: 12, rest: t + 20, quota: true }, mean: { tiles: 40, idle: 2, table: 0.3, product: 900, water: 12, dry: 0.1, stays: 1, sight: 0.4, old: 6 }, novelty: 0.8, crowd: 1200,
    league: { div: 3, played: 4, table: [7, 9, 4, 6, 3, 8, 2, 1].map(p => ({ p, s: 44.5 })), rank: 2, ups: 1, downs: 0, titles: 0 }, event: { kind: 'regata', big: false, phase: 'prep', answer: t + 10, start: t + 100, until: t + 107, ready: 0.5, done: 0.2, good: 12, visitors: 900, cost: 4000, at: spot }, last: { feast: t }, glow: 0.05, past: [{ year: 2010, kind: 'event_gusto', value: 90, day: t, at: spot }],
  };
  s.vocation = { effort: 2, train: 100, goal: 'mare', from: t, since: t, rng: 12, v: { mare: { craft: 0.5, fame: 0.3, turn: 0.1, cyc: 1.5, stance: 'rinnova', shield: t, title: t, called: 1, held: 3, low: 0, share: 0.2, near: 0.1, chain: 0.3, place: 0.4, seed: 0.6, market: 0.9, power: 0.5, lived: 0.22, grief: 0.01, zoned: 80, level: 2, crisis: false } }, bid: { k: 'mare', jobs: 200, odds: 61, until: t + 20, name: 'Cantieri Orlustra', to: 'Portalto', full: true, pay: 640, aid: 110 }, lead: { k: 'mare', name: 'Cantieri Dorsale', jobs: 240, first: 200, until: t + 900, day: t, mood: 60, id: b.id, aid: 1200, leaving: t + 400 }, young: [{ id: b.id, k: 'mare', name: 'Vele Righi', day: t, big: true, rent: 0.7 }], past: [{ day: t, kind: 'title', k: 'mare', n: 2, at: spot }], sum: { dep: 0.2, best: 'mare', cost: 90, gain: 300, work: 1400, trades: { 9: 200, 11: 80 }, season: 1, open: 0.4, hill: 0.1, born: 3, shut: 2, dear: 1, grown: 1, told: t } };
  s.desk = { next: 9, last: t, open: { id: 8, kind: 'favour', of: 'legality', born: t, until: t + 60, urgency: 1, at: spot, data: { gain: 4000 }, note: 'Dorsale' }, queue: [{ id: 7, kind: 'bill', of: 'wear', born: t, until: 0, urgency: 1 }], thrift: { on: true, red: 3, black: 0, since: t }, asked: [t], rest: { favour: { day: t, blank: 1 } }, past: [{ id: 5, kind: 'voc_lead', day: t, choice: 'yes', by: 'person', who: 'anna', label: 'Sì' }], since: { wear: t }, turned: t, thanks: 2.5 };
  s.challenge = { month: '2031-04', version: 1, problem: 'debt', goal: { metric: 'funds', op: '>=', value: 1000 }, term: 3600, late: true, attempt: 2, score: 12.5, marks: { base: 3 } }; return g;
}
export const plain = v => JSON.parse(JSON.stringify(v));
/** What a save says of "vita", in names. */
export const lived = g => { const o = plain(g.save()); return { layer: o.world.layers.district, farm: o.world.layers.farm, slots: Object.fromEntries(SLOTS.map(k => [k, o.state[k]])), buildings: o.world.buildings.map(b => [b.id, ...Object.keys(BUILDING_LIFE).map(k => b[k])]).filter(q => q.slice(1).some(v => v !== undefined)) }; };
export const again = (g, frame) => Game.load(plain(g.save()), { frame });
/** district of a tile, by name. */
export const numberAt = (g, x, y) => g.world.district?.[(y + g.world.oy) * g.world.size + x + g.world.ox] ?? 0;
