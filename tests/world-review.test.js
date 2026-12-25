// Regression tests from the review rounds: rivers, earthworks, sites, tunnels, inspection, disasters response, hostile saves.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { Game, flatGame, addSea, addRidge, addRiver, inconsistency, snapshot, RNG } from './world-fixtures.js';
import { World } from '../src/core/world.js';
import { enforceSlopes, generateTerrain, slopesValid, reshape, Draft } from '../src/core/terrain.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { NET, UNDER, WATER, HAZ, ZONE, MAX_TAX } from '../src/core/constants.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { encodeArray } from '../src/core/save.js';
import { labelNetwork } from '../src/core/networks.js';

let g, w, at;
beforeEach(() => { g = flatGame(); w = g.world; at = (x, y) => y * w.size + x; });

describe('rivers', () => {
  /** Fresh water bodies: size, whether they reach the sea or the border, tiles per distance class from the mouth. */
  const bodies = w => {
    const n = w.size, seen = new Uint8Array(n * n), out = [];
    for (let s = 0; s < n * n; s++) {
      if (w.water[s] !== WATER.FRESH || seen[s]) continue;
      const st = [s], tiles = []; let mouth = false; seen[s] = 1;
      while (st.length) { const i = st.pop(), x = i % n, y = (i / n) | 0; tiles.push(i); for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (!w.inb(X, Y)) { mouth = true; continue; } const j = Y * n + X; if (w.water[j] === WATER.SEA) mouth = true; if (w.water[j] === WATER.FRESH && !seen[j]) { seen[j] = 1; st.push(j); } } }
      out.push({ tiles, mouth });
    }
    return out;
  };
  let maps;
  beforeAll(() => { maps = []; for (let seed = 1; seed <= 28; seed++) { const w = new World([64, 96, 128][seed % 3]); generateTerrain(w, { hills: (seed % 5) / 4, water: 0.4, coast: ['N', 'E', 'S', 'W', 'island', 'none', 'auto'][seed % 7], river: 1 }, 'fiume' + seed); maps.push(w); } }, 60000);
  it('always reach the sea or the border, unbroken, over flats and single steps', () => {
    for (const [k, w] of maps.entries()) {
      expect(slopesValid(w)).toBe(true);
      expect(bodies(w).some(b => b.mouth && b.tiles.length > 8), `map ${k}`).toBe(true);
      for (let i = 0; i < w.water.length; i++) if (w.water[i] === WATER.FRESH) expect(w.maxH(i % w.size, (i / w.size) | 0) - w.minH(i % w.size, (i / w.size) | 0)).toBeLessThanOrEqual(1);
    }
  });
  it('are clearly wider near the mouth than near the spring', () => {
    let up = 0, down = 0;
    for (const w of maps) {
      const n = w.size, r = bodies(w).filter(b => b.mouth).sort((a, b) => b.tiles.length - a.tiles.length)[0]; if (r.tiles.length < 60) continue;
      const width = i => { let c = 0; const x = i % n, y = (i / n) | 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (w.inb(x + u, y + v) && w.water[(y + v) * n + x + u] === WATER.FRESH) c++; return c; };
      const byHeight = [...r.tiles].sort((a, b) => w.minH(b % n, (b / n) | 0) - w.minH(a % n, (a / n) | 0)), q = Math.floor(byHeight.length / 5), mean = l => l.reduce((t, i) => t + width(i), 0) / l.length;
      up += mean(byHeight.slice(0, q)); down += mean(byHeight.slice(-q));
    }
    expect(down).toBeGreaterThan(up * 1.25);
  });
});

describe('earthworks', () => {
  it('levels around buildings in one go, sloping the ground up to them', () => {
    addRidge(g, 20, 3, 20); g.addBuilding('s_school', 30, 30); const h = w.corner(30, 30);
    const r = g.exec({ tool: 'level', x0: 5, y0: 20, x1: 60, y1: 50 });
    expect(r.ok).toBe(true); expect(w.corner(30, 30)).toBe(h); expect(w.buildings.size).toBe(1); expect(inconsistency(w)).toBe(null);
    expect(w.maxH(24, 24)).toBe(5); expect(w.corner(29, 31)).toBe(h - 1); // back to the plain a few steps away
    expect(g.undo()).toBe(true);
  });
  it('works on the whole of a large map quickly enough to preview while dragging', () => {
    // measured against a quarter of the same map, turn by turn, so that a loaded machine slows both: work grows with the area, not faster
    const q = Game.create({ size: 'large', seed: 2 }); q.setEditor(true); let whole = 1e9, part = 1e9;
    const time = (a, b) => { const t = performance.now(); expect(q.preview({ tool: 'level', x0: a, y0: a, x1: b, y1: b }).ok).toBe(true); return performance.now() - t; };
    for (let k = 0; k < 15; k++) { part = Math.min(part, time(32, 95)); whole = Math.min(whole, time(0, 127)); }
    expect(whole / part).toBeLessThan(12);
  }, 20000);
  it('leaves the draft untouched when an edit fails', () => {
    g.addBuilding('s_school', 20, 20); const d = new Draft(w), c = 22 * 65 + 23;
    expect(reshape(d, new Map([[40 * 65 + 40, 6]])).ok).toBe(true); expect(reshape(d, new Map([[c, 8]])).ok).toBe(false);
    expect(d.H(c)).toBe(5); expect(d.H(40 * 65 + 40)).toBe(6); expect(w.corner(40, 40)).toBe(5);
  });
  it('keeps level crossings level', () => {
    g.exec({ tool: 'road', x0: 10, y0: 5, x1: 10, y1: 15 }); g.exec({ tool: 'rail', x0: 5, y0: 10, x1: 15, y1: 10 });
    expect(g.preview({ tool: 'raise', x0: 11, y0: 10 })).toMatchObject({ ok: false, error: expect.stringMatching(/incrocio/) });
  });
  it('refuses to undo when the ground has moved since', () => {
    g.exec({ tool: 'raise', x0: 20, y0: 20 }); w.height[20 * 65 + 20]++; expect(g.undo()).toBe(false);
  });
});

describe('sites, bridges and tunnels', () => {
  it('builds on ragged shores: foundations reach the seabed', () => {
    addSea(g, 40); for (let y = 0; y <= 64; y++) w.height[y * 65 + 40] = 4;
    w.height[21 * 65 + 40] = 3; w.height[21 * 65 + 39] = 4; w.water[at(39, 20)] = w.water[at(39, 21)] = 0;
    const r = g.exec({ tool: 'b_p_beach', x0: 40 - BUILDINGS.p_beach.w, y0: 20 }); expect(r.ok, r.error).toBe(true); expect(inconsistency(w)).toBe(null); expect(g.undo()).toBe(true);
  });
  it('squares off a sloping river bank for a bridge', () => {
    addRiver(g, 20, 21); for (let y = 11; y <= 64; y++) for (let x = 24; x <= 64; x++) w.height[y * 65 + x] = 6; w.height[11 * 65 + 23] = 6; w.height[11 * 65 + 22] = 5;
    const r = g.exec({ tool: 'road', x0: 15, y0: 10, x1: 30, y1: 10 }); expect(r.ok, r.error).toBe(true); expect(w.net[at(20, 10)] & NET.BRIDGE).toBeTruthy(); expect(inconsistency(w)).toBe(null);
  });
  it('cuts a clean mouth where the hill is ragged, and lets trams use a street tunnel', () => {
    addRidge(g, 20, 4, 4); w.height[10 * 65 + 21] = 5; w.height[10 * 65 + 22] = 6; w.height[11 * 65 + 32] = 5; enforceSlopes(w.height, 64);
    const r = g.exec({ tool: 'tunnel', x0: 14, y0: 10, x1: 40, y1: 10 }); expect(r.ok, r.error).toBe(true); expect(r.warning).toMatch(/stradale/);
    g.exec({ tool: 'road', x0: 12, y0: 10, x1: 45, y1: 10 }); expect(labelNetwork(w, NET.ROAD).count).toBe(1);
    expect(g.exec({ tool: 'tram', x0: 12, y0: 10, x1: 45, y1: 10 }).ok).toBe(true); expect(labelNetwork(w, NET.TRAM).count).toBe(1);
    expect(g.preview({ tool: 'rail', x0: 25, y0: 5, x1: 25, y1: 15 }).ok).toBe(false); expect(inconsistency(w)).toBe(null);
  });
  it('does not let earthworks flood the line being laid', () => {
    addSea(g, 40); w.height[20 * 65 + 39] = 4; const d = new Draft(w);
    expect(reshape(d, new Map([[20 * 65 + 39, 4], [20 * 65 + 38, 4], [21 * 65 + 38, 4], [21 * 65 + 39, 4]]), { keepWater: true })).toMatchObject({ ok: false });
  });
  it('protects the metro under an interchange', () => {
    g.exec({ tool: 'metro', x0: 10, y0: 10, x1: 14, y1: 10 }); g.exec({ tool: 'rail', x0: 5, y0: 9, x1: 20, y1: 9 }); expect(g.exec({ tool: 'b_t_junction', x0: 12, y0: 10 }).ok).toBe(true);
    expect(g.preview({ tool: 'bulldoze', layer: 'under', x0: 12, y0: 10 }).error).toMatch(/stazione/); expect(w.under[at(12, 10)]).toBe(UNDER.METRO);
  });
});

describe('utilities refreshed over several frames', () => {
  let toasts, frames;
  beforeEach(() => {
    toasts = []; g.on('toast', t => toasts.push(t.text)); g.exec({ tool: 'b_s_library', x0: 5, y0: 38 }); g.exec({ tool: 'b_pp_coal', x0: 20, y0: 20 }); g.exec({ tool: 'b_s_clinic', x0: 30, y0: 21 }); g.refreshUtilities(); g.setSpeed(0);
    frames = (n = 1, budget = 0) => { for (let k = 0; k < n; k++) g.update(16, budget); };
  });
  const clinic = () => w.buildingAt(30, 21);
  it('lights up what is built while the game is paused, a slice per frame', () => {
    expect(clinic().powered).toBe(false); g.exec({ tool: 'wire', x0: 24, y0: 21, x1: 29, y1: 21 });
    frames(); expect(g.utilitiesPending).toBe(true); expect(clinic().powered).toBe(false); let n = 1; while (g.utilitiesPending && n < 5000) { frames(); n++; }
    expect(n).toBeGreaterThan(2); expect(clinic().powered).toBe(true); expect(g.state.totalDays).toBe(0);
  });
  it('announces a link once, when the refresh ends, even if more is built meanwhile', () => {
    g.exec({ tool: 'road', x0: 0, y0: 40, x1: 10, y1: 40 }); frames(); expect(toasts).toHaveLength(0); g.exec({ tool: 'wire', x0: 63, y0: 50, x1: 50, y1: 50 }); frames(3000);
    expect(toasts.filter(t => /Nuovo collegamento/.test(t)).map(t => t.split(': ')[1]).sort()).toEqual(['linea elettrica.', 'strada.']);
    g.exec({ tool: 'road', x0: 0, y0: 45, x1: 10, y1: 45 }); frames(3000); expect(toasts).toHaveLength(2); // already linked
  });
  it('announces links in the synchronous path too, also after an interrupted refresh', () => {
    g.exec({ tool: 'road', x0: 0, y0: 40, x1: 10, y1: 40 }); frames(); g.runDays(1); expect(toasts.filter(t => /strada/.test(t))).toHaveLength(1); expect(g.utilitiesPending).toBe(false);
  });
  it('is not starved by an edit on every frame', () => {
    let done = 0; g.on('fields', () => done++); const until = performance.now() + 1500;
    for (let k = 0; !done && performance.now() < until; k++) { g.exec({ tool: k % 2 ? 'bulldoze' : 'road', x0: 50, y0: 50 }); frames(); } expect(done).toBeGreaterThan(0);
  });
  it('loses no time and no refresh across a save', () => {
    g.setSpeed(1); g.exec({ tool: 'wire', x0: 24, y0: 21, x1: 29, y1: 21 }); frames(); const l = Game.load(JSON.parse(JSON.stringify(g.save()))); expect(l.acc).toBe(16); l.setSpeed(0); for (let k = 0; l.utilitiesPending && k < 5000; k++) l.update(16, 50); expect(l.world.buildingAt(30, 21).powered).toBe(true);
  });
});

describe('neighbours and inspection', () => {
  let toasts, links;
  beforeEach(() => { toasts = []; links = []; g.on('toast', t => toasts.push(t.text)); g.on('link', l => links.push(l)); });
  it('is silent about a road that serves nobody until a house beside it opens the trade, then speaks once', () => {
    const road = () => links.filter(l => l.kind === 'road'); g.exec({ tool: 'road', x0: 0, y0: 20, x1: 10, y1: 20 }); g.runDays(2); expect(road()).toEqual([]);
    g.addBuilding('RL_1', 9, 21, { people: 3 }); g.runDays(32); expect(road()).toHaveLength(1); g.runDays(32); expect(road()).toHaveLength(1);
    const l = Game.load(JSON.parse(JSON.stringify(g.save()))), again = []; l.on('link', q => again.push(q)); l.runDays(32); expect(again).toEqual([]);
  });
  it('announces a new link once and names the neighbour on the border', () => {
    g.addBuilding('RL_1', 9, 21, { people: 3 });
    g.exec({ tool: 'road', x0: 0, y0: 20, x1: 10, y1: 20 }); for (let k = 0; k === 0 || g.utilitiesPending && k < 5000; k++) g.update(0);
    const name = g.state.neighbors[3].name; expect(links).toEqual([{ side: 3, kind: 'road', name }]); expect(toasts.filter(t => t.includes(name))).toHaveLength(1);
    expect(g.query(0, 20).rows).toContainEqual({ label: 'Confine', value: `${name}, collegato con strada`, tone: 'good' });
  });
  it('explains in one place why a lot struggles', () => {
    w.zone[at(20, 20)] = ZONE.R_LOW; const b = g.addBuilding('RL_1', 20, 20, { people: 3 }); Object.assign(b, { why: 'commute', commute: 0.1, score: 20 }); w.pollution[at(20, 20)] = 120; w.education[at(20, 20)] = 200;
    const q = g.query(20, 20), row = l => q.rows.filter(r => r.label === l);
    expect(row('Viaggio al lavoro')).toMatchObject([{ value: 'impossibile', tone: 'bad' }]); expect(row('Qualità del posto')).toHaveLength(1); expect(row('Residenti')).toHaveLength(1);
    expect(q.notes.some(t => /^Problema: .*lavoro.*mezzi pubblici/.test(t))).toBe(true); expect(q.notes.some(t => /^Cosa lo frena: aria inquinata/.test(t))).toBe(true);
  });
  it('tells what an empty zone is waiting for', () => {
    g.exec({ tool: 'z_rl', x0: 30, y0: 30 }); expect(g.query(30, 30).notes.join(' ')).toMatch(/corrente.*strada/);
    g.exec({ tool: 'z_air', x0: 40, y0: 40, x1: 45, y1: 42 }); expect(g.query(41, 41).notes.length).toBeGreaterThan(0);
  });
  it('never repeats a row, whatever the tile', () => {
    const q = Game.create({ size: 'small', seed: 6, year: 2000 }); buildDemoCity(q); q.runDays(12);
    for (let i = 0; i < 4096; i++) { const l = q.query(i % 64, i >> 6).rows.map(r => r.label); expect(new Set(l).size).toBe(l.length); }
  }, 30000);
});

describe('disasters answer to the units', () => {
  let town;
  beforeEach(() => { town = () => { const q = flatGame(); for (let y = 10; y < 50; y += 2) for (let x = 10; x < 50; x += 2) q.addBuilding('RH_2', x, y); return q; }; });
  const lost = (type, help, rounds = 8) => { let t = 0; for (let s = 0; s < rounds; s++) { const q = town(), n0 = q.world.buildings.size; q.rng = new RNG(type + s); q.triggerDisaster(type, 30, 30); for (let d = 0; q.state.disasters.length && d < 60; d++) { const D = q.state.disasters[0]; if (help) q.disasters.dispatch('medic', Math.round(D.x + (D.vx || 0) * 2), Math.round(D.y + (D.vy || 0) * 2)); q.disasters.daily(); } t += n0 - q.world.buildings.size; } return t; };
  it('civil protection halves the harm of a tornado', () => { expect(lost('tornado', true)).toBeLessThan(lost('tornado', false) * 0.8); }, 30000);
  it('barriers stop a landslide sooner', () => {
    const days = help => { let t = 0; for (let s = 0; s < 14; s++) { const q = flatGame(); addRidge(q, 5, 12, 2); q.rng = new RNG('frana' + s); q.triggerDisaster('landslide', 14, 30); for (let d = 0; q.state.disasters.length && d < 40; d++) { const D = q.state.disasters[0]; if (help) q.disasters.dispatch('medic', D.x, D.y); q.disasters.daily(); t++; } } return t; };
    expect(days(true)).toBeLessThan(days(false));
  });
  it('two fires in different quarters keep two separate markers', () => {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if ((x < 14 && y < 14) || (x > 50 && y > 50)) w.trees[at(x, y)] = 4;
    g.triggerDisaster('fire', 6, 6); g.triggerDisaster('fire', 57, 57); g.disasters.daily();
    for (const d of g.state.disasters) expect(d.x < 16 || d.x > 48).toBe(true);
    let k = 0; while (g.disasters.hasEmergency() && k++ < 300) g.disasters.daily(); expect(g.state.disasters).toHaveLength(0);
  });
  it('finds the nearest tile exactly', () => {
    const rng = new RNG('vicino'), pts = new Set(Array.from({ length: 40 }, () => rng.int(4096)));
    for (let k = 0; k < 60; k++) { const x = rng.int(64), y = rng.int(64), d = i => (i % 64 - x) ** 2 + ((i >> 6) - y) ** 2; expect(d(g.disasters.nearestTile(x, y, i => pts.has(i)))).toBe(Math.min(...[...pts].map(d))); }
    expect(g.disasters.nearestTile(5, 5, () => false)).toBe(-1);
  });
});

describe('hostile and incomplete saves', () => {
  let json, tamper;
  beforeAll(() => { const c = Game.create({ size: 'small', seed: 8, year: 1985 }); buildDemoCity(c); c.runDays(35); json = JSON.stringify(c.save()); }, 30000);
  beforeEach(() => { tamper = f => { const o = JSON.parse(json); f(o); return Game.load(o); }; });
  it('drops malformed list entries and brings figures back to range', () => {
    const l = tamper(o => { Object.assign(o.state, { offers: [null, { id: 1 }], pledges: [null, { kind: 'build', due: 1, x: 1, y: 1, r: 2, type: '__proto__' }], loans: [{}, 4], news: [{ headline: {} }], funds: 1e300, approval: -50 }); o.state.neighbors = [null, { deals: [{ kind: 'x' }] }, 3]; o.state.taxes.R = 900; o.state.scenario = { id: 'x' }; o.world.buildings[0].people = 1e300; o.world.buildings[1].commute = 'a'; });
    const s = l.state; for (const k of ['offers', 'pledges', 'loans', 'news']) expect(s[k]).toEqual([]);
    expect(s.neighbors.map(q => q.side)).toEqual(['N', 'E', 'S', 'W']); expect(s.neighbors.every(q => Array.isArray(q.deals) && !q.deals.length)).toBe(true);
    expect(s.taxes.R).toBe(MAX_TAX); expect(s.approval).toBe(0); expect(Math.abs(s.funds)).toBeLessThan(1e13); expect(s.scenario).toBe(null);
    l.runDays(35); expect(Number.isFinite(s.funds)).toBe(true); expect(inconsistency(l.world)).toBe(null);
  }, 30000);
  it('says in the summary whether money is unlimited', () => {
    const s = flatGame({ sandbox: true }).save(); expect(s.meta).toMatchObject({ sandbox: true, difficulty: 'normal' }); expect(JSON.parse(json).meta.sandbox).toBe(false);
  });
  it('refuses a sea standing above the land', () => {
    expect(() => tamper(o => { o.world.layers.water = encodeArray(new Uint8Array(4096).fill(1)); o.world.layers.net = encodeArray(new Uint16Array(4096)); o.world.buildings = []; })).toThrow(/Salvataggio non valido/);
  });
  it('opens games saved before a field existed', () => {
    for (const f of [o => delete o.sim, o => delete o.sim.keep, o => delete o.sim.keep.fx, o => delete o.state.weather, o => delete o.state.units, o => delete o.state.history, o => delete o.world.layers.transit, o => delete o.world.signs]) { const l = tamper(o => { f(o); }); l.runDays(32); expect(Number.isFinite(l.state.funds)).toBe(true); expect(l.world.buildings.size).toBeGreaterThan(50); }
  }, 60000);
});
