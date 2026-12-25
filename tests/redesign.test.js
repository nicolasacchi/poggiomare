// The redesign of numbers and progression: the cost model and its table, honours, great works, eras, and towns saved by the first edition.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Game, flatGame, addSea, inconsistency } from './world-fixtures.js';
import { StubGame } from './sim_stub.js';
import { BUILDINGS, TOOLS, ORDINANCES, buildingDef, kindOf } from '../src/core/catalog.js';
import { ERAS, DIFFICULTY } from '../src/core/constants.js';
import { GREAT, greatOf, phaseType, greatTotal, CHOICE_MONTHS } from '../src/core/great.js';
import { QUALITIES, LEVELS, HONOUR_POP } from '../src/core/honours.js';
import { modelTable } from '../scripts/lib/table.mjs';

const v1 = name => JSON.parse(gunzipSync(readFileSync(new URL(`./fixtures/v1-${name}.json.gz`, import.meta.url))));
const OLD_ID = /^(r_|h_)/;

describe('the cost model', () => {
  let doc, plants;
  beforeEach(() => { doc = readFileSync('DESIGN.md', 'utf8'); plants = Object.values(BUILDINGS).filter(b => b.cat === 'power'); });
  it('prints the very table that is in DESIGN.md', () => { const [, table] = /<!-- tabella:inizio -->\n([\s\S]*?)\n<!-- tabella:fine -->/.exec(doc); expect(table.trim()).toBe(modelTable().trim()); });
  it('gives every placeable building a cost, a year and a size', () => { for (const b of Object.values(BUILDINGS)) if (TOOLS['b_' + b.id]) { expect(b.honour ? b.cost === 0 : b.cost > 0, b.id).toBe(true); expect(b.w * b.h, b.id).toBeGreaterThan(0); expect(b.year, b.id).toBeGreaterThanOrEqual(1900); } });
  // lower is better everywhere; q makes p pointless when it is at least as good in all and may stand wherever p does
  const pointless = (list, score) => list.flatMap(p => list.filter(q => q !== p && (!q.terrain || q.terrain === p.terrain) && score(q).every((v, k) => v <= score(p)[k])).map(q => `${q.id} > ${p.id}`));
  const FX_GOOD = { approval: 1, health: 1, demandC: 1, demandI: 1, education: 1, sea: 1, fire: -1, quake: -1, loans: -1, pollution: -1, water: -1 };
  it('makes no plant pointless: price, cost of a year with its wear, room, air, smallest purchase', () => {
    const yieldOf = { pp_wind: .7, pp_solar: .7, pp_wave: .9, pp_hydro: .95 };
    expect(pointless(plants, p => { const mw = p.power * (yieldOf[p.id] || 1); return [p.cost / mw, (p.upkeep + (p.life ? p.cost / p.life : 0)) / mw, p.w * p.h / mw, p.pollution / mw, p.cost, p.year]; })).toEqual([]);
  });
  it('makes no place of leisure, cure or water pointless', () => {
    const of = f => Object.values(BUILDINGS).filter(b => TOOLS['b_' + b.id] && !b.honour && !b.great && f(b)), per = (b, v, ...more) => [b.cost / v, b.upkeep / v, b.w * b.h / v, ...more];
    expect(pointless(of(b => b.cat === 'leisure'), b => per(b, b.leisure, -(b.tourism || 0) / b.leisure, -b.landValue))).toEqual([]);
    expect(pointless(of(b => b.service === 'health'), b => per(b, b.capacity, -(b.care || 1)))).toEqual([]);
    expect(pointless(of(b => b.cat === 'water' && b.water > 0), b => per(b, b.water, -b.power / b.water))).toEqual([]);
    expect(pointless(of(b => b.cat === 'waste'), b => per(b, b.waste, b.pollution, -b.power, b.year))).toEqual([]);
  });
  it('makes no honour pointless', () => {
    const list = Object.values(BUILDINGS).filter(b => b.honour); for (const b of list) for (const k in b.fx) expect(FX_GOOD[k], k).toBeTruthy();
    expect(pointless(list, b => [b.upkeep, -b.landValue, -(b.tourism || 0), -(b.leisure || 0), -(b.crews || 0), -(b.water || 0), b.service ? -b.radius : 0, ...Object.keys(FX_GOOD).map(k => -(b.fx?.[k] || 0) * FX_GOOD[k])])).toEqual([]);
  });
  it('keeps something new for every generation up to 2150', () => { const years = [...Object.values(TOOLS), ...ORDINANCES].map(t => t.year || 1900).filter(y => y > 1900).sort((a, b) => a - b); for (let k = 1; k < years.length; k++) expect(years[k] - years[k - 1]).toBeLessThanOrEqual(35); expect(years.at(-1)).toBeGreaterThan(2100); });
});

describe('honours', () => {
  let g, H, months;
  beforeEach(() => { g = new StubGame({ year: 1974 }); g.state.population = 5000; H = g.sim.honours; months = (n, held = true) => { for (let k = 0; k < n; k++) { g.state.totalDays += 30; H.grade = id => (id === 'notti' && held ? 1.2 : 0); H.month(); } }; });
  it('praise a quality kept for two years, with three different works', () => {
    months(LEVELS[0] - 1); expect(g.state.honours.proposals).toEqual([]); months(1); const [p] = g.state.honours.proposals; expect(p).toMatchObject({ quality: 'notti', level: 1 });
    expect(new Set(p.options).size).toBe(3); expect(p.options.every(id => BUILDINGS[id].honour)).toBe(true); expect(QUALITIES.find(q => q.id === 'notti').works).toContain(p.options[0]); expect(g.state.honours.merits).toBe(1);
  });
  it('forgive a bad month at the price of two good ones', () => { months(10); months(2, false); expect(g.state.honours.held.notti).toBe(6); });
  it('ask more for the second praise', () => { months(LEVELS[0]); const [first] = g.state.honours.proposals; months(LEVELS[1] - 1); expect(g.state.honours.proposals).toEqual([first]); months(1); expect(g.state.honours.proposals).toHaveLength(2); });
  it('say nothing to a hamlet', () => { g.state.population = HONOUR_POP - 1; months(60); expect(g.state.honours.merits).toBe(0); });
  it('reward a town that rises again after a disaster', () => { g.sim.scars = 0; H.struck(0); g.sim.scars = 30; H.recover(); expect(g.state.honours.scar).toBeTruthy(); g.sim.scars = 1; H.recover(); expect(g.state.honours.proposals[0]).toMatchObject({ quality: 'rimessa' }); });
  describe('when the town chooses', () => {
    let game, p;
    beforeEach(() => { game = flatGame({ year: 1974 }); game.sim.honours.award('piazze'); [p] = game.state.honours.proposals; });
    it('opens one work only, free of charge, once', () => {
      const [mine, other] = p.options; expect(game.chooseHonour(p.id, 'hw_nessuna').ok).toBe(false); expect(game.chooseHonour(p.id, mine)).toMatchObject({ ok: true }); expect(game.chooseHonour(p.id, other).ok).toBe(false);
      const funds = game.state.funds; expect(game.exec({ tool: 'b_' + mine, x0: 10, y0: 10 }).ok).toBe(true); expect(game.state.funds).toBe(funds); expect(game.exec({ tool: 'b_' + other, x0: 20, y0: 20 }).ok).toBe(false);
    });
    it('never proposes twice what is already waiting or standing', () => { game.chooseHonour(p.id, p.options[0]); game.sim.honours.award('mestieri'); expect(game.state.honours.proposals[0].options).not.toContain(p.options[0]); });
  });
});

describe('great works', () => {
  let g, b, log, month;
  beforeEach(() => {
    g = flatGame({ year: 1974 }); addSea(g, 40); g.state.honours.merits = 9; g.exec({ tool: 'road', x0: 30, y0: 5, x1: 30, y1: 30 });
    const d = BUILDINGS.gw_laguna; expect(g.exec({ tool: 'b_gw_laguna', x0: 40 - d.w, y0: 10 })).toMatchObject({ ok: true, cost: d.cost }); b = [...g.world.buildings.values()].find(q => kindOf(q.type) === 'gw_laguna'); g.exec({ tool: 'road', x0: b.x - 1, y0: 5, x1: b.x - 1, y1: 30 });
    log = []; g.on('work', e => log.push([e.kind, e.phase])); g.sim.works.hands = () => 1e4; g.sim.works.materials = () => 1e3; month = (n = 1) => { for (let k = 0; k < n; k++) g.sim.works.month(); };
  });
  it('rise phase by phase, stop to ask, and end as the town decided', () => {
    const P = GREAT.gw_laguna.phases; month(P[0].months + 1); expect(b.type).toBe('gw_laguna_1'); month(P[1].months + 1); expect(b.type).toBe('gw_laguna_2'); month(3); expect(b).toMatchObject({ type: 'gw_laguna_2', site: 'scelta' });
    expect(g.chooseWork(b.id, 'c').ok).toBe(false); expect(g.chooseWork(b.id, 'b').ok).toBe(true); expect(g.chooseWork(b.id, 'a').ok).toBe(false);
    month(P[2].months + P[3].months + 3); expect(b).toMatchObject({ type: 'gw_laguna_4b', site: 'finita' }); expect(log.map(q => q[0])).toEqual(['phase', 'phase', 'choice', 'phase', 'done']);
    expect(b.spent).toBeGreaterThan(greatTotal(GREAT.gw_laguna) * .95); expect(b.spent).toBeLessThan(greatTotal(GREAT.gw_laguna) * 1.05); expect(inconsistency(g.world)).toBe(null);
  });
  it('are finished by the crews in their own way when nobody answers', () => { const P = GREAT.gw_laguna.phases; month(P[0].months + P[1].months + 2 + CHOICE_MONTHS + P[2].months + 2); expect(b.type).toBe('gw_laguna_3a'); });
  it('cost nothing while still, half as much when quiet, more when materials come from afar', () => {
    const f = () => g.sim.works.forecast(b), full = f(); g.setWorkPace(b.id, 1); expect(f().cost).toBeCloseTo(full.cost / 2, 0); g.setWorkPace(b.id, 0); expect(f()).toMatchObject({ cost: 0, status: 'ferma' }); expect(g.setWorkPace(b.id, 7).ok).toBe(false);
    g.setWorkPace(b.id, 2); g.sim.works.materials = () => 0; expect(f().cost / f().speed).toBeGreaterThan(full.cost / full.speed * 1.2);
  });
  it('wait when the purse is empty and when hands are missing', () => { g.state.funds = 10; month(); expect(b.site).toBe('cassa'); expect(b.progress || 0).toBe(0); g.state.funds = 1e6; g.sim.works.hands = () => 0; month(); expect(b.site).toBe('braccia'); expect(b.progress).toBeGreaterThan(0); });
  it('count as the same work in every phase and survive a save', () => {
    month(25); expect(g.preview({ tool: 'b_gw_laguna', x0: 40 - BUILDINGS.gw_laguna.w, y0: 40 }).error).toMatch(/già/); const l = Game.load(JSON.parse(JSON.stringify(g.save()))), c = l.world.buildings.get(b.id); expect(c).toMatchObject({ type: b.type, progress: b.progress, spent: b.spent });
  });
  it('change the town in four different ways', () => { const end = id => buildingDef(phaseType(id, 4, 'a')); expect(end('gw_gradoni').housing).toBeGreaterThan(5000); expect(end('gw_laguna').treat).toBeGreaterThan(10000); expect(end('gw_saline').service).toBe('college'); expect(end('gw_deriva').docks).toBeGreaterThan(0); expect(greatOf('gw_deriva_4b')).toEqual({ id: 'gw_deriva', done: 4, choice: 'b' }); });
});

describe('eras', () => {
  let games; beforeAll(() => { games = ERAS.flatMap(e => [11, 23].map(seed => { const g = Game.create({ era: e.id, seed, size: 'medium' }), start = g.state.population, unserved = g.state.power.unserved; g.state.settings.disasters = false; const news = g.state.funds; g.runDays(180); return { e, g, start, unserved, news }; })); }, 90000);
  it('open on a small town that is lit, lived in and not yours to undo', () => { for (const { e, g, start, unserved } of games) { expect(g.state.startYear, e.id).toBe(e.year); expect(start, e.id).toBeGreaterThan(100); expect(start, e.id).toBeLessThan(1500); expect(unserved, e.id).toBeLessThan(1); expect(g.canUndo()).toBe(false); expect(inconsistency(g.world), e.id).toBe(null); } });
  it('keep their people through the first half year', () => { for (const { e, g, start } of games) expect(g.state.population, e.id).toBeGreaterThan(start * .85); });
  it('open one invention before its time', () => { for (const { e, g } of games) { expect(e.ahead.length, e.id).toBeGreaterThan(0); for (const id of e.ahead) { expect(TOOLS['b_' + id]?.year, `${e.id} ${id}`).toBeGreaterThan(e.year); expect(g.toolLock('b_' + id), `${e.id} ${id}`).toBe(null); } } });
  it('leave bare land when asked, or when a year is chosen instead', () => { const [bare, year] = [Game.create({ era: 'lampare', settle: false, seed: 3, size: 'small' }), Game.create({ year: 1960, seed: 3, size: 'small' })]; expect(bare.world.buildings.size).toBe(0); expect(year.world.buildings.size).toBe(0); });
  describe('after shaping the land', () => {
    let g; beforeEach(() => { g = Game.create({ era: 'litoranea', settle: false, seed: 5, size: 'medium' }); g.setEditor(true); g.pendingEra = 'litoranea'; g.exec({ tool: 'raise', x0: 5, y0: 5 }); });
    it('the town of the era settles on it', () => { g.found(); expect(g.state.editor).toBe(false); expect(g.world.buildings.size).toBeGreaterThan(50); expect(g.canUndo()).toBe(false); expect(g.state.power.unserved).toBeLessThan(1); });
  });
});

describe('levels of difficulty', () => {
  let year; beforeAll(() => { year = Object.fromEntries(Object.keys(DIFFICULTY).map(d => { const g = Game.create({ era: 'mareggiata', difficulty: d, seed: 11, size: 'medium' }); g.state.settings.disasters = false; g.runDays(360); return [d, g]; })); }, 60000);
  it('differ in aid, purse and never in debts', () => { const aid = d => year[d].state.budget.last.income.grants || 0; expect(aid('easy')).toBeGreaterThan(aid('normal')); expect(aid('normal')).toBeGreaterThan(aid('hard')); for (const d in year) expect(year[d].state.loans, d).toEqual([]); expect(year.easy.state.funds).toBeGreaterThan(year.normal.state.funds); expect(year.normal.state.funds).toBeGreaterThan(year.hard.state.funds); });
});

// People after one more year under the rules of the first edition: the town must not notice the change.
describe.each([['metropoli', 112838], ['prestito', 0], ['orizzonte', 3525], ['chele', 2297]])('a town saved by the first edition (%s)', (name, yearLater) => {
  let old, g, then;
  beforeAll(() => { old = v1(name); g = Game.load(structuredClone(old)); then = { pop: g.state.population, kinds: new Set([...g.world.buildings.values()].map(b => b.type)), bug: inconsistency(g.world), funds: g.state.funds, size: g.world.buildings.size }; g.runDays(360); }, 60000);
  it('opens with every building known and on its own lot', () => { expect(then.bug).toBe(null); for (const t of then.kinds) { expect(t).not.toMatch(OLD_ID); expect(buildingDef(t), t).toBeTruthy(); } expect(then.size).toBe(old.world.buildings.length); expect(then.funds).toBeCloseTo(old.state.funds, 0); });
  it('keeps no trace of rules that are gone', () => { const s = g.state; for (const id in s.ordinances) expect(ORDINANCES.some(o => o.id === id), id).toBe(true); expect(s.unlocked.some(u => OLD_ID.test(u))).toBe(false); expect(JSON.stringify(s.disasters)).not.toMatch(/crab|plane|meteor/); });
  it('goes on living for a year and saves in the new form', () => { expect(g.state.population).toBeGreaterThanOrEqual(yearLater * .8); expect(g.state.population).toBeLessThanOrEqual(yearLater * 1.2); const l = Game.load(JSON.parse(JSON.stringify(g.save()))); expect(l.state.population).toBe(g.state.population); expect(inconsistency(l.world)).toBe(null); });
});
