import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { Game, flatGame, naturalGame, addSea, addRiver, addRidge, inconsistency, randomCommand, RNG } from './world-fixtures.js';
import { World } from '../src/core/world.js';
import { generateTerrain, slopesValid } from '../src/core/terrain.js';
import { SCENARIOS, METRICS, monthlyScenario, buildDemoCity } from '../src/core/scenarios.js';
import { DISASTERS } from '../src/core/catalog.js';
import { HAZ, NET, WATER } from '../src/core/constants.js';
import { encodeArray, decodeArray } from '../src/core/save.js';

const hz = (g, h) => g.world.hazard.reduce((c, v) => c + (v === h), 0);

describe('rng', () => {
  let a, b;
  beforeEach(() => { a = new RNG('seme'); b = new RNG('seme'); });
  it('is reproducible and restorable', () => {
    const first = Array.from({ length: 20 }, () => a.next()), st = a.getState(), next = a.next();
    expect(Array.from({ length: 20 }, () => b.next())).toEqual(first);
    expect(new RNG(0).setState(st).next()).toBe(next);
    expect(first.every(v => v >= 0 && v < 1)).toBe(true);
    for (let k = 0; k < 200; k++) { const v = a.int(3, 5); expect(v >= 3 && v <= 5 && Number.isInteger(v)).toBe(true); }
  });
});

describe('terrain generator', () => {
  let make;
  beforeEach(() => { make = (seed, size, o) => { const w = new World(size); generateTerrain(w, o, seed); return w; }; });
  it('always respects the invariant and leaves room for a city', () => {
    for (let seed = 1; seed <= 36; seed++) {
      const o = { hills: (seed % 5) / 4, water: (seed % 4) / 3, trees: (seed % 3) / 2, coast: ['N', 'E', 'S', 'W', 'island', 'none'][seed % 6], river: seed % 3 };
      const w = make(seed, [64, 96, 128][seed % 3], o), n = w.size; let flat = 0, land = 0;
      expect(slopesValid(w), `seed ${seed}`).toBe(true);
      for (let i = 0; i < n * n; i++) if (!w.water[i]) { land++; if (w.isFlat(i % n, (i / n) | 0)) flat++; else if (w.maxH(i % n, (i / n) | 0) <= w.seaLevel) throw new Error('dry seabed'); }
      expect(flat / land, `seed ${seed} ${JSON.stringify(o)}`).toBeGreaterThan(o.hills > 0.5 ? 0.35 : 0.45);
      expect(land / n / n).toBeGreaterThan(0.3);
      if (o.coast === 'none') expect(w.water.includes(WATER.SEA)).toBe(false); else expect(w.water.includes(WATER.SEA)).toBe(true);
    }
  }, 60000);
  it('is deterministic, and rivers reach the sea with falls on the way', () => {
    expect(make('x', 96, {}).height).toEqual(make('x', 96, {}).height);
    let falls = 0, rivers = 0;
    for (let s = 1; s <= 10; s++) {
      const w = make(s, 96, { hills: 0.7, water: 0.2, river: 1, coast: 'S' }), n = 96; let mouth = false, any = false;
      for (let i = 0; i < n * n; i++) if (w.water[i] === WATER.FRESH) { any = true; if (!w.isFlat(i % n, (i / n) | 0)) falls++; if ([i - 1, i + 1, i - n, i + n].some(j => w.water[j] === WATER.SEA)) mouth = true; }
      if (any && mouth) rivers++;
    }
    expect(rivers).toBeGreaterThanOrEqual(9); expect(falls).toBeGreaterThan(20);
  });
  it('honours the sliders', () => {
    const top = o => Math.max(...make(4, 96, o).height), wood = o => make(4, 96, o).trees.reduce((a, v) => a + (v > 0), 0);
    expect(top({ hills: 0, river: 0 })).toBe(5); expect(top({ hills: 1 })).toBeGreaterThan(12);
    expect(wood({ trees: 0 })).toBe(0); expect(wood({ trees: 1 })).toBeGreaterThan(wood({ trees: 0.3 }) * 1.5);
  });
});

describe('game facade', () => {
  let g, log;
  beforeEach(() => { g = flatGame(); log = []; for (const e of ['tiles', 'terrain', 'building', 'funds', 'speed', 'day', 'news', 'policy']) g.on(e, p => log.push([e, p])); });
  it('emits the promised events with tight regions', () => {
    g.exec({ tool: 'road', x0: 5, y0: 6, x1: 9, y1: 6 });
    expect(log).toContainEqual(['tiles', { x0: 5, y0: 6, x1: 9, y1: 6 }]); expect(log).toContainEqual(['funds', 1e6 - 50]);
    g.exec({ tool: 'raise', x0: 20, y0: 20 }); expect(log).toContainEqual(['terrain', { x0: 19, y0: 19, x1: 21, y1: 21 }]);
    g.exec({ tool: 'b_s_clinic', x0: 30, y0: 30 }); const add = log.find(e => e[0] === 'building');
    expect(add[1]).toMatchObject({ op: 'add', b: { type: 's_clinic', x: 30, y: 30, w: 1, h: 1, level: 1, abandoned: false } });
  });
  it('advances only with speed and in proportion to it', () => {
    g.setSpeed(0); g.update(1000, 1e9); expect(g.state.totalDays).toBe(0);
    g.setSpeed(1); for (let k = 0; k < 10; k++) g.update(100, 1e9); expect(g.state.totalDays).toBe(2);
    g.setSpeed(3); for (let k = 0; k < 10; k++) g.update(100, 1e9); expect(g.state.totalDays).toBe(25); // 9000 ms plus the 200 left over
    g.setSpeed(99); expect(g.state.speed).toBe(3);
  });
  it('validates policies', () => {
    expect(g.setTax('R', 99)).toBe(true); expect(g.state.taxes.R).toBe(20); expect(g.setTax('x', 3)).toBe(false);
    expect(g.setFunding('fire', 500)).toBe(true); expect(g.state.funding.fire).toBe(120);
    expect(g.setOrdinance('reading', true)).toBe(true); expect(g.setOrdinance('boh', true)).toBe(false);
    expect(g.takeLoan(1000).ok).toBe(true); expect(g.repayLoan(0).ok).toBe(true); expect(g.answerOffer(123, true).ok).toBe(false);
  });
  it('describes every kind of tile', () => {
    addSea(g, 50); g.exec({ tool: 'road', x0: 5, y0: 6, x1: 9, y1: 6 }); g.exec({ tool: 'b_pp_coal', x0: 20, y0: 20 }); g.exec({ tool: 'z_rl', x0: 5, y0: 7 }); g.addBuilding('RL_1', 5, 7, { people: 5 });
    expect(g.query(5, 6).title).toBe('Strada'); expect(g.query(60, 6).title).toBe('Mare'); expect(g.query(21, 21).title).toBe('Centrale a carbone'); expect(g.query(5, 7).title).toBe('Case basse');
    expect(g.query(-1, 0)).toBe(null); for (let i = 0; i < 64 * 64; i += 7) { const q = g.query(i % 64, (i / 64) | 0); expect(q.rows.every(r => r.label && !/undefined|NaN/.test(r.value))).toBe(true); }
  });
  it('offers a free terrain editor before the start', () => {
    expect(g.setEditor(true)).toBe(true); g.state.funds = 10;
    expect(g.exec({ tool: 'raise', x0: 10, y0: 10, radius: 3 })).toMatchObject({ ok: true, cost: 0 });
    expect(g.exec({ tool: 'road', x0: 10, y0: 10 }).ok).toBe(false);
    expect(g.regenerate({ hills: 1, coast: 'N' }, 77)).toBe(true); expect(inconsistency(g.world)).toBe(null);
    g.update(5000, 1e9); expect(g.state.totalDays).toBe(0); g.setEditor(false); g.runDays(1); expect(g.setEditor(true)).toBe(false);
  });
});

describe('saves', () => {
  let g, json;
  beforeAll(() => {
    g = Game.create({ size: 'medium', seed: 11, year: 1985 }); buildDemoCity(g); g.state.settings.disasters = true;
    g.exec({ tool: 'sign', x0: 5, y0: 5, text: 'Belvedere <b>' }); g.runDays(40);
    for (const t of ['fire', 'crab', 'toxic']) g.triggerDisaster(t); g.runDays(3); json = JSON.stringify(g.save());
  }, 60000);
  it('encodes arrays compactly and exactly', () => {
    const a = Uint16Array.from({ length: 500 }, (_, i) => (i % 60 < 50 ? 0 : i));
    expect(decodeArray(encodeArray(a), new Uint16Array(500), 511)).toEqual(a);
    expect(json.length).toBeLessThan(3e6);
  });
  it('round-trips exactly, including the random stream', () => {
    const l = Game.load(JSON.parse(json));
    expect(JSON.parse(JSON.stringify(l.save()))).toEqual(JSON.parse(json));
    expect(l.world.bld).toEqual(g.world.bld); expect(l.rng.getState()).toEqual(g.rng.getState());
  });
  it('continues identically after loading', () => {
    const a = Game.load(JSON.parse(json)), b = Game.load(JSON.parse(json));
    a.runDays(45); b.runDays(20); const c = Game.load(JSON.parse(JSON.stringify(b.save()))); c.runDays(25);
    expect(c.state.population).toBe(a.state.population); expect(c.rng.getState()).toEqual(a.rng.getState());
    expect(c.save()).toEqual(a.save());
  }, 60000);
  it('rejects damaged or hostile files with a clear message', () => {
    const tamper = f => { const o = JSON.parse(json); const r = f(o); return () => Game.load(r === undefined ? o : r); };
    const cases = [() => null, () => 'ciao', () => [], () => ({}), o => { o.version = 99; }, o => { o.version = '1'; }, o => { o.world.size = 5000; }, o => { o.world.height = 'AAAA'; }, o => { o.world.height = encodeArray(Uint8Array.from({ length: 97 * 97 }, (_, i) => (i % 2) * 9)); },
      o => { o.world.layers.net = encodeArray(new Uint16Array(96 * 96).fill(600)); }, o => { o.world.layers.zone = '%%%'; }, o => { delete o.world.layers.water; }, o => { o.world.buildings.push(o.world.buildings[0]); }, o => { o.world.buildings[0].x = 95; o.world.buildings[0].type = 'pp_coal'; }, o => { o.world.buildings[0].type = '__proto__'; },
      o => { o.world.buildings[3].x = -1; }, o => { o.world.buildings = 5; }, o => { o.state = null; }, o => { o.rng = [1, 'a']; }];
    for (const [k, f] of cases.entries()) expect(tamper(f), `case ${k}`).toThrow(/Salvataggio non valido/);
  });
  it('repairs odd state values and survives them', () => {
    const o = JSON.parse(json); Object.assign(o.state, { funds: 'molti', ages: [1], taxes: null, units: 7, disasters: [{ type: 'crab' }, { type: 'boh', x: 1, y: 1 }, 3], news: {}, speed: 44, name: 5, year: -3 });
    o.state = JSON.parse(JSON.stringify(o.state).replace('{', '{"__proto__":{"polluted":1},')); o.world.signs = [{ x: 1, y: 1, text: 'a\u0000b' }, null, { x: 1e9, y: 0, text: 'z' }];
    const l = Game.load(o);
    expect({}.polluted).toBe(undefined); expect(l.state.polluted).toBe(undefined); expect(l.state.disasters).toEqual([]); expect(l.state.ages).toHaveLength(20); expect(l.world.signs).toHaveLength(1);
    expect(Number.isFinite(l.state.funds)).toBe(true); l.runDays(35); expect(inconsistency(l.world)).toBe(null);
  });
});

describe('disasters', () => {
  let city, g;
  beforeAll(() => { const c = Game.create({ size: 'small', seed: 21, year: 1990, terrain: { hills: 0.6, water: 0.5, coast: 'S', river: 1 } }); buildDemoCity(c); c.state.settings.disasters = false; city = JSON.stringify(c.save()); });
  beforeEach(() => { g = Game.load(JSON.parse(city)); });
  it.each(Object.keys(DISASTERS))('%s runs its course on a living city without corrupting it', type => {
    for (let seed = 0; seed < 4; seed++) {
      const q = Game.load(JSON.parse(city)), ph = []; q.rng = new RNG(type + seed); q.on('disaster', e => ph.push([e.phase, e.d.type]));
      if (type === 'meltdown') { for (let y = 0; y < 60 && ![...q.world.buildings.values()].some(b => b.type === 'pp_nuclear'); y += 2) for (let x = 0; x < 60; x += 2) if (q.addBuilding('pp_nuclear', x, y)) break; }
      const r = q.triggerDisaster(type, ...(seed % 2 ? [20 + seed * 5, 30] : [])); expect(r.ok, r.error).toBe(true); expect(ph[0]).toEqual(['start', type]);
      let days = 0; while (q.state.disasters.length && days < 260) { q.runDays(1); days++; const bug = inconsistency(q.world); expect(bug, `${type} day ${days}`).toBe(null); }
      expect(days, 'must end').toBeLessThan(260); expect(ph.some(e => e[0] === 'end' && e[1] === type)).toBe(true);
    }
  }, 60000);
  it('crews make fires much smaller', () => {
    const burn = help => { let lost = 0; for (let s = 0; s < 6; s++) { const q = flatGame(); for (let y = 10; y < 40; y++) for (let x = 10; x < 40; x++) q.world.trees[y * 64 + x] = 3; q.exec({ tool: 'b_s_fire', x0: 50, y0: 50 }); q.exec({ tool: 'b_s_fire', x0: 54, y0: 50 }); q.rng = new RNG('f' + s); q.triggerDisaster('fire', 25, 25); if (help) for (const [x, y] of [[25, 25], [24, 24], [26, 26], [25, 27]]) expect(q.exec({ tool: 'dispatch_fire', x0: x, y0: y }).ok).toBe(true); for (let d = 0; d < 60; d++) q.disasters.daily(); lost += 900 * 3 - q.world.trees.reduce((a, v) => a + v, 0); } return lost; };
    const alone = burn(false), helped = burn(true); expect(alone).toBeGreaterThan(300); expect(helped).toBeLessThan(alone * 0.35);
  });
  it('floods low ground only, and sandbags hold it back', () => {
    const q = flatGame(); addRidge(q, 30, 5, 4); addRiver(q, 20, 21); q.exec({ tool: 'road', x0: 5, y0: 5, x1: 8, y1: 5 });
    q.triggerDisaster('flood', 20, 30); expect(q.exec({ tool: 'dispatch_medic', x0: 14, y0: 30 }).ok).toBe(true);
    let peak = 0, high = 0, dry = 0; for (let d = 0; d < 20; d++) { q.disasters.daily(); peak = Math.max(peak, hz(q, HAZ.FLOOD)); for (let i = 0; i < 4096; i++) if (q.world.hazard[i] === HAZ.FLOOD) { if (q.world.minH(i % 64, i >> 6) > 7) high++; if (Math.max(Math.abs(i % 64 - 14), Math.abs((i >> 6) - 30)) <= 3) dry++; } }
    expect(peak).toBeGreaterThan(40); expect(high).toBe(0); expect(dry).toBe(0); expect(hz(q, HAZ.FLOOD)).toBe(0);
  });
  it('patrols disperse riots sooner', () => {
    const last = help => { let t = 0; for (let s = 0; s < 8; s++) { const q = flatGame(); q.exec({ tool: 'b_s_police', x0: 5, y0: 5 }); q.state.approval = 20; q.rng = new RNG('r' + s); q.triggerDisaster('riot', 30, 30); while (q.state.disasters.length && t < 9999) { if (help) q.exec({ tool: 'dispatch_police', x0: q.state.disasters[0].x, y0: q.state.disasters[0].y }); q.disasters.daily(); t++; } } return t; };
    expect(last(true)).toBeLessThan(last(false) * 0.6);
  });
  it('cheers up the crab with water and ices, and it pays with a pearl', () => {
    addSea(g = flatGame(), 50); g.exec({ tool: 'b_s_fire', x0: 5, y0: 5 }); g.exec({ tool: 'b_p_plaza', x0: 20, y0: 20 }); g.triggerDisaster('crab', 50, 20);
    const before = g.state.funds; let k = 0; while (g.state.disasters.length && k++ < 60) { const d = g.state.disasters[0]; for (const t of ['fire', 'medic']) g.exec({ tool: 'dispatch_' + t, x0: Math.min(63, d.x), y0: d.y }); g.disasters.daily(); }
    expect(g.state.disasters).toHaveLength(0); expect(g.state.funds).toBeGreaterThan(before); expect(g.state.news.some(n => /perla/.test(n.headline))).toBe(true);
  });
  it('explains refusals: nothing to melt down, no emergency, no units', () => {
    const q = flatGame(); expect(q.triggerDisaster('meltdown')).toMatchObject({ ok: false, error: expect.stringMatching(/nucleari/) }); expect(q.triggerDisaster('crab').ok).toBe(false); expect(q.triggerDisaster('toString').ok).toBe(false);
    expect(q.exec({ tool: 'dispatch_medic', x0: 5, y0: 5 }).error).toMatch(/Nessuna emergenza/); q.triggerDisaster('riot', 9, 9); expect(q.exec({ tool: 'dispatch_police', x0: 5, y0: 5 }).error).toMatch(/stazione di polizia/);
  });
  it('blacks the city out and lets it recover', () => {
    const lit = () => [...g.world.buildings.values()].filter(b => b.powered).length, before = lit(); g.triggerDisaster('blackout'); g.runDays(2); expect(lit()).toBe(0); g.runDays(25); expect(lit()).toBeGreaterThan(before * 0.9);
  });
  it('survives chaos: random commands, disasters, saves and loads mixed together', () => {
    const rng = new RNG('caos'), kinds = Object.keys(DISASTERS); g.state.funds = 1e7;
    for (let k = 0; k < 260; k++) {
      for (let c = 0; c < 6; c++) g.exec(randomCommand(rng, 64)); if (rng.chance(0.25)) g.undo(); if (rng.chance(0.2)) g.triggerDisaster(rng.pick(kinds), rng.int(64), rng.int(64));
      g.runDays(1); expect(inconsistency(g.world), `step ${k}`).toBe(null); if (k % 60 === 59) g = Game.load(JSON.parse(JSON.stringify(g.save())));
    }
  }, 120000);
});

describe('scenarios', () => {
  it('has at least six, each with known measures and later deadlines', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(6); expect(new Set(SCENARIOS.map(s => s.id)).size).toBe(SCENARIOS.length);
    for (const s of SCENARIOS) { expect(s.goals.every(q => METRICS[q.metric])).toBe(true); expect(s.events.every(e => DISASTERS[e.disaster] && e.month < s.years * 12)).toBe(true); expect(s.brief.length).toBeGreaterThan(40); }
  });
  it.each(SCENARIOS.map(s => s.id))('%s starts with an inhabited, powered town and is not already won', id => {
    const g = Game.create({ scenario: id }), B = [...g.world.buildings.values()]; expect(inconsistency(g.world)).toBe(null); expect(g.state.scenario).toMatchObject({ id, status: 'active' });
    expect(B.length).toBeGreaterThan(80); expect(g.state.population).toBeGreaterThan(300); expect(B.filter(b => b.powered).length / B.length).toBeGreaterThan(0.95); expect(B.filter(b => b.watered).length / B.length).toBeGreaterThan(0.9);
    expect(g.state.scenario.goals.every(q => q.done)).toBe(false); expect(g.canUndo()).toBe(false); expect(g.state.sandbox).toBe(false);
    g.runDays(65); expect(g.state.population).toBeGreaterThan(200); expect(g.state.scenario.month).toBe(2);
    const l = Game.load(JSON.parse(JSON.stringify(g.save()))); expect(l.state.scenario).toEqual(g.state.scenario);
  }, 60000);
  it('declares victory and defeat once', () => {
    const win = Game.create({ scenario: 'cambiali' }), ev = []; win.on('scenario', e => ev.push(e.status)); win.state.loans = []; win.state.funds = 1e5; win.state.approval = 80;
    for (let k = 0; k < 8; k++) monthlyScenario(win); expect(win.state.scenario.status).toBe('won'); expect(ev.filter(e => e === 'won')).toHaveLength(1);
    const lose = Game.create({ scenario: 'ginestra' }); lose.state.settings.disasters = false; lose.state.year += 12; expect(monthlyScenario(lose)).toBe('lost');
  });
  it('refuses unknown scenarios', () => { expect(() => Game.create({ scenario: 'boh' })).toThrow(/Scenario/); });
});

describe('demo city', () => {
  let g, info;
  beforeAll(() => { g = Game.create({ size: 'large', seed: 2, year: 2000 }); info = buildDemoCity(g); });
  it('is large, consistent and served', () => {
    const B = [...g.world.buildings.values()], share = f => B.filter(f).length / B.length; g.runDays(1);
    expect(info.buildings).toBeGreaterThan(2000); expect(inconsistency(g.world)).toBe(null); expect(share(b => b.powered)).toBeGreaterThan(0.95); expect(share(b => b.watered)).toBeGreaterThan(0.9);
    expect(g.world.net.some(v => v & NET.BRIDGE)).toBe(true); expect(g.state.sandbox).toBe(false);
  });
});
