// I - The country: who works the land, what it gives, what it costs to take it, the calendar, the team, the great events (docs/vita/I-campagna.md, 16).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Game } from '../src/core/game.js';
import * as country from '../src/core/life/country.js';
import * as land from '../src/core/life/country-land.js';
import * as life from '../src/core/life/country-town.js';
import { farmable, SHAPES, changed } from '../src/core/life/index.js';
import { clean } from '../src/core/life/shape.js';
import * as desk from '../src/core/life/desk.js';
import { SimRng } from '../src/core/sim/util.js';
import { COUNTRY_NEWS } from '../src/core/life/country-news.js';
import { farmTown, reopen, fields, counts, named, plain } from './country-town.js';
import { demo } from './land-town.js';

let young, old; beforeAll(() => { const a = farmTown(); a.runDays(3); young = plain(a.save()); const b = farmTown({}, 12); b.state.desk.last = b.state.totalDays; b.runDays(400); old = plain(b.save()); });
/** A free, flat, worked tile. */
const worked = (g, crop) => fields(g).find(f => (crop ? f.crop === crop : f.crop < land.FALLOW));
const zoneOn = f => ({ tool: 'z_rl', x0: f.x, y0: f.y, x1: f.x + 2, y1: f.y + 2 });

describe('the land', () => {
  let g; beforeEach(() => { g = reopen(young); });
  it('is worked from the first day, and only where there is nothing else', () => { const l = fields(g); expect(l.length).toBeGreaterThan(300); for (const f of l) expect(farmable(g.world, f.i), `${f.x},${f.y}`).toBe(true); expect(Math.max(...l.map(f => f.crop))).toBeLessThanOrEqual(8); expect(g.state.country.mean.tiles).toBe(l.filter(f => f.crop < 8).length); });
  it('has more than one crop, and none takes it all', () => { const n = counts(g), all = n.slice(1, 8).reduce((a, b) => a + b, 0); expect(n.slice(1, 8).filter(v => v > 0).length).toBeGreaterThanOrEqual(3); expect(Math.max(...n.slice(1, 8)) / all).toBeLessThan(.65); });
  it('stays that way for years: never on water, trees, streets, zones or houses, and never all or nothing', () => { for (let y = 0; y < 3; y++) { g.runDays(360); for (const f of fields(g)) if (f.crop < 8) expect(farmable(g.world, f.i) || g.world.trees[f.i] > 0 || g.world.hazard[f.i] > 0).toBe(true); const n = counts(g), all = n.reduce((a, b) => a + b, 0), share = 1 - n[8] / all; expect(share).toBeGreaterThan(.25); expect(share).toBeLessThan(.97); } });
  it('follows a new street within a month, without holes', () => {
    const w = g.world, n = w.size, before = new Set(fields(g).map(f => f.i)); let best = null; g.state.sandbox = true;
    for (let y = w.y0 + 2; y < w.y1 - 2; y++) for (let x = w.x0 + 1; x < w.x1 - 13; x++) { let ok = true; for (let k = 0; k < 12 && ok; k++) ok = farmable(w, y * n + x + k) && !before.has(y * n + x + k); if (ok) { best = { x, y }; break; } } if (!best) return; // a town that has its whole land worked already has nothing to show here
    const p = { tool: 'road', x0: best.x, y0: best.y, x1: best.x + 11, y1: best.y }; if (!g.exec(p).ok) return; g.runDays(31); const holes = []; for (let x = best.x; x < best.x + 12; x++) for (const d of [-1, 1]) { const i = (best.y + d) * n + x; if (farmable(w, i) && !w.farm[i] && !before.has(i)) holes.push(i); } expect(holes.length).toBeLessThanOrEqual(6); expect(fields(g).length).toBeGreaterThan(before.size);
  });
  it('grass closes over a square that no street reaches any more', () => { const s = g.state; g.world.net.fill(0); g.runDays(360); expect(fields(g).filter(f => f.crop < 8).length).toBe(0); expect(s.country.mean.tiles).toBe(0); });
  it('its choices follow the ground', () => { const s = { year: 1950, seed: 1 }, at = { X: 5, Y: 9, up: 3, slope: 0, water: true, coast: false, town: true, far: false, was: 0, lives: true }; const pick = more => { const n = new Array(9).fill(0); for (let X = 0; X < 60; X++) n[land.choose(s, { ...at, X, ...more })]++; return n; }; expect(pick({})[2]).toBeGreaterThan(40); const slope = pick({ slope: 4, up: 8, water: false, town: false }); expect(slope[3] + slope[4]).toBeGreaterThan(45); expect(pick({ coast: true, water: false, town: false })[5]).toBeGreaterThan(15); expect(pick({ up: 12, water: false, town: false })[7]).toBeGreaterThan(15); expect(pick({ year: 1950 })[6]).toBe(0); expect(land.choose(s, { ...at, lives: false })).toBe(land.FALLOW); });
  it('what grows there stays, unless something is much better', () => { const s = { year: 1950, seed: 1 }; let kept = 0; for (let X = 0; X < 60; X++) kept += land.choose(s, { X, Y: 3, up: 3, slope: 1, water: false, coast: false, town: false, far: false, was: 4, lives: true }) === 4; expect(kept).toBeGreaterThan(40); });
});

describe('the same city whatever carries it', () => {
  it('a save and another frame go on alike, for months', () => { const a = reopen(old), b = reopen(old, 384); a.runDays(90); b.runDays(90); const was = plain(a.save()); expect(plain(b.save())).toEqual(was); const c = reopen(was); a.runDays(45); c.runDays(45); expect(plain(c.save())).toEqual(plain(a.save())); });
  it('land added in the middle keeps every field on its name', () => { const g = Game.open(reopen(young)), was = named(g); g.runDays(1); for (const side of ['n', 'e', 's']) g.growLand?.(side); const now = named(g); let same = 0; for (const k in was) if (now[k] === was[k]) same++; expect(same / Object.keys(was).length).toBeGreaterThan(.97); });
  it('never draws from the chance of the city', () => { const g = reopen(young), was = g.sim.rng.s; const rng = plain(was); for (const _ of country.month(g.sim, {})); expect(plain(g.sim.rng.s)).toEqual(rng); expect(g.state.country.rng).toBeGreaterThan(0); });
  it('a street in the middle of the month moves no effect', () => { const g = reopen(old), f = worked(g), was = plain(g.sim.fx); g.state.sandbox = true; expect(g.exec(zoneOn(f)).ok).toBe(true); g.sim.gatherFx(); expect(plain(g.sim.fx)).toEqual(was); });
  it('the slot always fits its shape, and stays small', () => { const g = reopen(old), c = g.state.country; expect(clean(c, SHAPES.country, g.world)).toEqual(plain(c)); expect(JSON.stringify(c).length).toBeLessThan(6000); });
  it('a hostile slot opens as an ordinary one', () => { const s = structuredClone(old); Object.assign(s.state.country, { crops: [{ n: 4 }], league: { div: 2, played: 3, table: [{ p: 1, s: 4 }] }, event: { kind: 'guerra', big: true, phase: 'prep' }, novelty: -4, crowd: 1e30, lost: new Array(500).fill(1), water: 1 }); const g = Game.load(s), c = g.state.country; expect([c.crops, c.league, c.event, c.novelty, c.crowd]).toEqual([undefined, undefined, undefined, undefined, undefined]); expect(c.lost.length).toBe(60); g.runDays(62); expect(g.state.country.crops.length).toBe(7); expect(Number.isFinite(g.state.approval)).toBe(true); });
});

describe('taking a field', () => {
  let g, f; beforeEach(() => { g = reopen(old); g.state.funds = 1e6; g.state.sandbox = false; f = worked(g, 2) ?? worked(g); });
  it('costs what the farmer loses, said before and paid to the florin', () => { const p = g.preview(zoneOn(f)); expect(p.warning).toMatch(/Campi: \d+ casell/); const { funds } = g.state; expect(g.exec(zoneOn(f)).ok).toBe(true); expect(funds - g.state.funds).toBeCloseTo(p.cost, 2); expect(g.world.farm[f.i]).toBe(0); });
  it('is paid once: what is built on the zone afterwards asks nothing', () => { g.exec(zoneOn(f)); const again = g.preview({ tool: 'road', x0: f.x, y0: f.y, x1: f.x, y1: f.y }); expect(again.warning || '').not.toMatch(/Campi/); });
  it('goes back with an undo: field, age and money', () => { const { funds } = g.state, was = named(g); g.exec(zoneOn(f)); expect(named(g)).not.toEqual(was); g.undo(); expect(named(g)).toEqual(was); expect(g.state.funds).toBeCloseTo(funds, 6); });
  it('costs nothing in the first two years, and three times as much where the land is kept', () => { const tiles = [f.i], c = g.state.country, k = () => country.takes(g, tiles).cost, was = c.since; g.world.farm[f.i] = 4 | 4 << 4; expect(k()).toBeGreaterThan(0); const open = land.landLaw(g.state); c.land = 'tutelata'; expect(land.landLaw(g.state)).toBeCloseTo(open * 3); c.since = g.state.totalDays; expect(k()).toBe(0); expect(country.takes(g, tiles).note).toMatch(/Qui si coltiva/); c.since = was; });
  it('an old olive is worth more than a young one, fallow nothing', () => { expect(land.landPrice(4 | 5 << 4)).toBeGreaterThan(land.landPrice(4) + 5); expect(land.landPrice(8)).toBe(0); expect(land.landPrice(0)).toBe(0); });
  it('is counted among the land lost', () => { const c = g.state.country, was = c.lost.length; g.exec(zoneOn(f)); g.runDays(31); expect(g.state.country.lost.length).toBe(Math.min(60, was + 1)); expect(g.state.country.lost.at(-1)).toBeGreaterThan(0); });
});

describe('water and harvests', () => {
  const year = (wetness, cover) => { const c = { crops: land.newCrops() }, by = [0, 90, 90, 90, 90, 90, 90, 90, 0], d = new SimRng(5), sum = new Array(8).fill(0), n = new Array(8).fill(0); for (let m = 0; m < 12 * 40; m++) for (const q of land.grow(c, { month: m % 12, weather: { wetness: typeof wetness === 'function' ? wetness(m % 12) : wetness } }, by, 20, cover, d)) { sum[q.crop] += q.y; n[q.crop]++; } return sum.map((v, k) => v / n[k]); };
  const usual = m => [.62, .6, .55, .52, .5, .44, .4, .39, .45, .55, .6, .63][m], arid = m => [.45, .42, .38, .33, .28, .22, .17, .15, .2, .3, .35, .4][m];
  it('an ordinary year gives an ordinary crop', () => { const y = year(usual, .6); for (let k = 1; k <= 7; k++) { expect(y[k], land.CROPS[k].id).toBeGreaterThan(.75); expect(y[k], land.CROPS[k].id).toBeLessThan(1.05); } });
  it('a drought halves it without water, and water saves it', () => { const dry = year(arid, 0), wet = year(arid, 1); for (const k of [2, 4]) { expect(dry[k]).toBeLessThan(.55); expect(wet[k]).toBeGreaterThan(.75); } });
  it('houses drink first', () => { const g = reopen(old), s = g.state; s.country.water = 2; s.water.shortage = 0; expect(land.coverOf(s, null)).toBe(1); s.water.shortage = .1; expect(land.coverOf(s, null)).toBe(0); s.water.shortage = 0; expect(land.coverOf(s, { kind: 'drought', act: 'razionamento' })).toBe(0); expect(land.coverOf(s, { kind: 'drought' })).toBe(.5); expect(land.coverOf(s, { kind: 'drought', act: 'niente' })).toBe(1); expect(land.coverOf(s, { kind: 'flu' })).toBe(1); });
  it('is asked of the mains and never over a quarter', () => { const g = reopen(old), c = g.state.country; expect(country.gives(g.state).water.hose).toBeLessThanOrEqual(.25); c.mean.water = 900; expect(country.gives(g.state).water.hose).toBe(.25); expect(land.thirst(c.crops, 6, .2, 1)).toBeGreaterThan(land.thirst(c.crops, 6, .2, .6)); expect(land.thirst(c.crops, 6, .2, 0)).toBe(0); });
  it('a sick crop gives less', () => { const c = { crops: land.newCrops(), blight: { crop: 4, k: .45, until: 9e5 } }, well = { crops: land.newCrops() }, by = [0, 9, 9, 9, 9, 9, 9, 9, 0]; for (const q of [c, well]) { const d = new SimRng(5); for (let m = 0; m < 12; m++) land.grow(q, { month: m, weather: { wetness: .6 } }, by, 0, 0, d); } expect(c.crops[3].y / well.crops[3].y).toBeCloseTo(.45, 1); expect(c.crops[0].y).toBe(well.crops[0].y); });
});

describe('the sea and the table', () => {
  const run = (years, more = {}, room = 0) => { const s = { year: 1990, totalDays: 0, ordinances: {}, averages: { sea: .8 }, population: 9000, country: { crops: land.newCrops() }, ...more }; for (let m = 0; m < years * 12; m++) { s.totalDays += 30; land.fish(s.country, s, 400, room); } return s; };
  it('many boats empty it, quotas and a rest fill it again', () => { const many = run(40, {}, 60), kept = run(40, {}, 60); expect(many.country.sea.stock).toBeLessThan(.6); kept.country.sea.quota = true; const s = kept.country.sea.stock; for (let m = 0; m < 240; m++) land.fish(kept.country, kept, 400, 60); expect(kept.country.sea.stock).toBeGreaterThan(s); });
  it('without a sea there are no boats', () => { const c = { sea: { stock: .5, boats: 3 } }; land.fish(c, { ordinances: {}, averages: {}, totalDays: 1, year: 1950, country: c }, 20, 0); expect(c.sea).toBeUndefined(); });
  it('a village feeds itself more than a city', () => { const g = reopen(old), s = g.state, small = (s.population = 900, land.tableOf(s).all); s.population = 60000; const large = land.tableOf(s).all; expect(small).toBeGreaterThan(large * 3); expect(small).toBeLessThanOrEqual(1); });
  it('what the country gives stays under its ceilings', () => { const g = reopen(old), s = g.state; Object.assign(s.country, { vigour: 1, novelty: 1, feasts: 150, glow: .1 }); Object.assign(s.country.mean, { table: 1, sight: 1, stays: 1e6, tiles: 9999 }); const fx = { approval: 0, health: 0, demandC: 0, demandR: 0, water: 0, tourism: 0 }; country.effects(g.sim, fx); expect(fx.approval).toBeLessThanOrEqual(.035); expect(fx.tourism).toBeLessThanOrEqual(.4); expect(fx.approval).toBeGreaterThan(.02); });
  it('homes beside the fields are worth more, up to six points', () => { const g = reopen(old), w = g.world, was = w.value.slice(); country.field(g.sim, 'value'); let up = 0, most = 0; for (let i = 0; i < was.length; i++) { const d = w.value[i] - was[i]; if (d) { up++; most = Math.max(most, d); expect(w.bld[i] || w.zone[i]).toBeTruthy(); } } expect(up).toBeGreaterThan(5); expect(most).toBeLessThanOrEqual(4); });
});

describe('the calendar', () => {
  let g, s; beforeEach(() => { g = reopen(old); s = g.state; s.population = 5000; });
  it('has one feast of the town, between June and September, and something in ten months', () => { for (let seed = 0; seed < 9; seed++) { const m = life.patron({ seed }); expect(m).toBeGreaterThanOrEqual(5); expect(m).toBeLessThanOrEqual(8); } const l = Array.from({ length: 12 }, (_, m) => life.dateOf(s, m)); expect(l.filter(Boolean).length).toBe(10); expect(l.filter(q => q?.big).length).toBe(1); });
  it('at the usual fund it changes no mood; less is missed, more is liked, each step by less', () => { const c = s.country; c.novelty = 1; const at = v => { c.feasts = v; return life.moodOf(s); }; expect(at(100)).toBeCloseTo(0, 9); expect(at(0)).toBeLessThan(-.01); expect(at(0)).toBeGreaterThan(-.02); expect(at(120)).toBeGreaterThan(.015); expect(at(150) - at(120)).toBeLessThan(at(130) - at(100)); });
  it('nobody makes a feast in a hamlet, nor without a florin', () => { s.population = 100; expect(life.dateOf(s, 6)).toBeNull(); expect(life.moodOf(s)).toBe(0); expect(life.feastsCost(s)).toBe(0); s.population = 5000; s.country.feasts = 0; expect(life.dateOf(s, 6)).toBeNull(); });
  it('a city that saves spends no more than its cheapest', () => { s.country.feasts = 140; s.country.team = 90; s.desk.thrift = { on: true, red: 3, black: 0 }; expect(life.fundOf(s, 'feasts')).toBe(60); expect(life.fundOf(s, 'team')).toBe(20); expect(s.country.feasts).toBe(140); });
  it('people gather at the fairground, else in the square, else by the oldest shops', () => { const shop = life.places(g.world); expect(shop.at).toBeTruthy(); const w = { buildings: new Map([[3, { id: 3, type: 'CL_1', x: 1, y: 1, w: 1, h: 1 }], [2, { id: 2, type: 'CL_1', x: 2, y: 2, w: 1, h: 1 }]]) }; expect(life.places(w).at.id).toBe(2); w.buildings.set(9, { id: 9, type: 'p_plaza', x: 5, y: 5, w: 2, h: 2 }); expect(life.places(w).at.id).toBe(9); w.buildings.set(12, { id: 12, type: 'k_fair', x: 8, y: 8, w: 3, h: 3 }); expect(life.places(w).at.type).toBe('k_fair'); });
});

describe('the team', () => {
  const seasons = (n, { fund, people, p }) => { const s = { seed: 4, name: 'Prova', month: 8, year: 1950, totalDays: 1e5, population: people, approval: 60, neighbors: [], country: { feasts: 100, team: fund } }, sim = { state: s, services: { schoolRatio: .6 }, goodwill: 0 }, d = new SimRng(11), out = [0, 0, 0, 0]; let titles = 0; for (let y = 0; y < n; y++) for (let m = 0; m < 12; m++) { s.month = (8 + m) % 12; const r = life.league(sim, s.country, s, p, d); if (r === 'title') titles++; if (s.month === 3) { out[s.country.league.div]++; if (y) expect(s.country.league.played).toBeGreaterThan(11); } } return { out, titles, league: s.country.league }; };
  const none = { arena: 0, pitch: 0 }, arena = { arena: 1, pitch: 0 };
  it('without a ground and without money never reaches the top', () => { expect(seasons(50, { fund: 0, people: 30000, p: none }).out[3]).toBe(0); });
  it('with an arena and its fund plays in the first league, and wins it now and then', () => { const r = seasons(60, { fund: 100, people: 30000, p: arena }); expect(r.out[3]).toBeGreaterThanOrEqual(48); expect(r.titles).toBeGreaterThan(0); });
  it('fourteen rounds, and the points of the eight add up', () => { const r = seasons(1, { fund: 60, people: 9000, p: none }), t = r.league.table; expect(r.league.played).toBe(14); const sum = t.reduce((a, q) => a + q.p, 0); expect(sum).toBeGreaterThanOrEqual(14 * 4 * 2); expect(sum).toBeLessThanOrEqual(14 * 4 * 3); });
  it('has seven different rivals in each league, and a table in order', () => { const s = { neighbors: [{ name: 'Cala Corvina' }, { name: 'Porto Lunaria' }], seed: 3, name: 'Prova' }; for (const div of [1, 2, 3]) { const l = life.rivals(s, div); expect(new Set(l).size).toBe(7); } const g = reopen(old); g.state.population = 5000; g.runDays(360); const t = life.standings(g.state); expect(t.length).toBe(8); expect(t.filter(q => q.ours).length).toBe(1); for (let k = 1; k < 8; k++) expect(t[k - 1].points).toBeGreaterThanOrEqual(t[k].points); });
});

describe('a great event', () => {
  let g, s; beforeEach(() => { g = reopen(old); s = g.state; s.population = 9000; s.funds = 1e6; s.country.last ??= {}; delete s.country.event; });
  const ask = kind => { s.desk.queue = []; delete s.desk.open; s.desk.last = -1e4; s.desk.rest = {}; expect(desk.put(g.sim, { kind: 'bid', data: { kind: life.KIND_LIST.indexOf(kind), pop: 9000, price: 60, large: 120 } })).toBe(true); desk.daily(g.sim); return s.desk.open; };
  it('says its chance, its price and what is missing before the yes', () => { ask('giochi'); const c = desk.card(g); expect(c.title).toContain('Giochi delle coste'); expect(c.text).toMatch(/pronta al \d+%/); expect(c.def).toBe('no'); expect(c.choices.find(q => q.id === 'sobria').then).toMatch(/Probabilità \d+%/); expect(c.choices.find(q => q.id === 'no').price).toBe(0); });
  it('is held only after a yes, and what it cost is what the card said', () => {
    const m = ask('musica'), said = Math.round(life.visitorsOf(9000, 'musica', false) * life.T.price); expect(g.answerMatter(m.id, 'sobria').ok).toBe(true); expect(s.country.event).toMatchObject({ phase: 'bid', cost: said }); const E = s.country.event, d = { chance: () => true, range: () => 0, next: () => .5, int: () => 0 }, p = life.places(g.world); let paid = 0, months = 0;
    s.totalDays += 90; expect(life.great(g.sim, s.country, s, p, d).news).toBe('won'); while (s.country.event.phase === 'prep' && months < 60) { paid += life.eventCost(s) / 12; s.totalDays += 30; months++; life.great(g.sim, s.country, s, p, d); } expect(months).toBe(24); expect(paid / said).toBeCloseTo(1, 2); expect(E.phase).toBe('on'); expect(E.done).toBeCloseTo(1); expect(s.country.crowd).toBeGreaterThan(0);
    s.totalDays += 30; life.great(g.sim, s.country, s, p, d); expect(s.country.event.phase).toBe('after');
  });
  it('waits while a great blow is on, and pays nothing meanwhile', () => { s.country.event = { ...life.bid(s, 'luce', false, .5, 4000), phase: 'prep', answer: s.totalDays, start: s.totalDays + 720, done: 0 }; s.times = { ready: 40, blow: { kind: 'snow', from: s.totalDays } }; const was = s.country.event.start, d = new SimRng(3), p = life.places(g.world); for (let k = 0; k < 9; k++) { s.totalDays += 30; life.great(g.sim, s.country, s, p, d); } expect(s.country.event.start - was).toBe(180); expect(s.country.event.done).toBeCloseTo(3 / 24, 3); });
  it('leaves a question, and a promised pavilion is free once', () => {
    s.country.event = { ...life.bid(s, 'luce', false, .5, 4000), phase: 'after', until: s.totalDays + 300 }; s.desk.queue = []; delete s.desk.open; s.desk.last = -1e4; expect(desk.put(g.sim, { kind: 'legacy', data: { kind: 5, cost: 1200 } })).toBe(true); desk.daily(g.sim); expect(country.gift(g)).toBe(false); expect(g.answerMatter(s.desk.open.id, 'tieni').ok).toBe(true); expect(s.country.event).toBeUndefined(); expect(country.gift(g)).toBe(true);
    expect(country.price(g, null, { tool: 'b_k_pavilion' })).toBe(0); expect(country.price(g, null, { tool: 'b_k_fair' })).toBe(1); g.world.buildings.set(99999, { id: 99999, type: 'k_pavilion', x: 1, y: 1, w: 3, h: 2, builtDay: s.totalDays }); expect(country.gift(g)).toBe(false); g.world.buildings.delete(99999);
  });
  it('is not asked while the till is in the red, in a village, or beside another', () => { s.country.last.event = -1e5; expect(life.mayBid(g.sim)).toBe(true); s.sandbox = false; s.funds = -5; expect(life.mayBid(g.sim)).toBe(false); s.funds = 9; s.population = 2000; expect(life.mayBid(g.sim)).toBe(false); s.population = 9000; s.country.event = {}; expect(life.mayBid(g.sim)).toBe(false); });
});

describe('the questions', () => {
  const data = { fields_law: { lost: 80, tiles: 300 }, nets: { boats: 12, stock: 31 }, blight: { crop: 4, n: 90 }, bid: { kind: 0, pop: 9000, price: 60, large: 120 }, legacy: { kind: 0, cost: 900 } };
  let g; beforeEach(() => { g = reopen(old); const c = g.state.country; c.sea = { stock: .3, boats: 12 }; c.crops[3].n = 90; c.event = { ...life.bid(g.state, 'regata', false, .4, 3000), phase: 'after', until: g.state.totalDays + 300 }; });
  it.each(Object.keys(data))('%s: a free default, short labels, every answer accepted', kind => { const m = { kind, data: data[kind] }, K = country.kinds[kind]; if (kind === 'bid') delete g.state.country.event; const card = K.card(g, m); expect(card.choices.find(q => q.id === card.def).price || 0).toBe(0); expect(card.choices.length).toBeLessThanOrEqual(4); for (const q of card.choices) { expect(q.label.length).toBeLessThan(40); expect(q.then).toMatch(/\.$/); const h = reopen(plain(g.save())); const r = K.answer(h.sim, m, q.id, { byDefault: false }); expect(typeof r).not.toBe('string'); expect(clean(h.state.country, SHAPES.country, h.world)).toEqual(plain(h.state.country)); } });
  it('what is chosen is done', () => { const c = g.state.country; country.kinds.fields_law.answer(g.sim, { data: data.fields_law }, 'tutela', {}); expect(c.land).toBe('tutelata'); country.kinds.nets.answer(g.sim, { data: data.nets }, 'quote', {}); expect(c.sea.quota).toBe(true); country.kinds.blight.answer(g.sim, { data: data.blight }, 'aspetta', { byDefault: true }); expect(c.blight).toMatchObject({ crop: 4, k: .45 }); expect(country.summary(g, 0)).toMatch(/\.$/); });
});

describe('words', () => {
  it('nothing here has the name of a real competition, saint or town, nor says a sport', () => { const all = JSON.stringify([COUNTRY_NEWS, life.EVENTS, life.CALENDAR, life.FEAST, life.LEAGUES, [1, 2, 3].map(d => life.rivals({ neighbors: [] }, d))]); expect(all).not.toMatch(/olimp|mondial|calci|palla|gol[^f]|scudetto|coppa|serie [abc]\b|biennale|expo\b|san[t']? |santa|patron[oa]|rom[ae]\b|napoli|milano|venezia|genova/i); });
  it('every line of the paper has two ways to be said, and only known names in brackets', () => { const known = new Set('crop part why team league city event came gain feast crowd'.split(' ')); for (const k in COUNTRY_NEWS) { expect(COUNTRY_NEWS[k].length).toBe(2); for (const q of COUNTRY_NEWS[k].flat()) for (const [, n] of q.matchAll(/\{(\w+)\}/g)) expect(known.has(n), n).toBe(true); } });
  it('says what goes when it is switched off', () => { const l = country.leaving(reopen(old)); expect(l.length).toBeGreaterThan(0); for (const q of l) expect(q).toMatch(/\.$/); });
});
