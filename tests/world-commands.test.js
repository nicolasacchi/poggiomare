import { describe, it, expect, beforeEach } from 'vitest';
import { flatGame, naturalGame, addSea, addRiver, addRidge, snapshot, inconsistency, randomCommand, price, RNG } from './world-fixtures.js';
import { NET, UNDER, WATER, HAZ, ZONE } from '../src/core/constants.js';
import { TOOLS, BUILDINGS, BRIDGE_MULT } from '../src/core/catalog.js';
import { UNDO_LIMIT, UNDO_DAYS } from '../src/core/game.js';
import { founded } from '../src/core/life/desk.js';
import { founded, SYSTEMS } from '../src/core/life/desk.js';
import { spanAt, bridgeDeck, isTunnelMouth, edgeConnections, neighborMask, roadDistance, labelNetwork, labelPower, roadNeighbors, findRoadAccess } from '../src/core/networks.js';
import { founded } from '../src/core/life/desk.js';

let g, w, at;
beforeEach(() => { g = flatGame(); w = g.world; at = (x, y) => y * w.size + x; });

describe('lines', () => {
  it('draws an L, long side first, and charges per tile', () => {
    const r = g.exec({ tool: 'road', x0: 10, y0: 10, x1: 16, y1: 13 });
    expect(r).toMatchObject({ ok: true, cost: 10 * price('road') });
    expect(w.net[at(16, 10)]).toBe(NET.ROAD); expect(w.net[at(16, 13)]).toBe(NET.ROAD); expect(w.net[at(10, 13)]).toBe(0);
    expect(g.state.funds).toBe(1e6 - 10 * price('road'));
  });
  it('uses the other elbow when the first is blocked', () => {
    g.exec({ tool: 'b_s_clinic', x0: 14, y0: 10 });
    expect(g.exec({ tool: 'road', x0: 10, y0: 10, x1: 16, y1: 13 }).ok).toBe(true);
    expect(w.net[at(10, 13)]).toBe(NET.ROAD);
  });
  it('stops beside the buildings its ends lie on', () => {
    g.exec({ tool: 'b_s_school', x0: 5, y0: 9 }); g.exec({ tool: 'b_s_clinic', x0: 20, y0: 10 });
    const c = { tool: 'road', x0: 6, y0: 10, x1: 20, y1: 10 }, p = g.preview(c); expect(p).toMatchObject({ ok: true, cost: 12 * price('road') }); expect(p.tiles.map(t => t.x)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    expect(g.exec({ ...c, tool: 'wire' }).ok).toBe(true); expect(g.exec({ tool: 'rail', x0: 6, y0: 14, points: [[6, 14], [20, 14], [20, 10]] }).ok).toBe(true); expect(w.net[at(20, 11)]).toBe(NET.RAIL);
    expect(g.preview({ tool: 'road', x0: 5, y0: 9, x1: 7, y1: 9 })).toMatchObject({ ok: false, error: 'Un edificio blocca il percorso' }); // nothing outside
    expect(g.preview({ tool: 'road', x0: 2, y0: 10, x1: 9, y1: 10 }).ok).toBe(false); // in the middle it is still an obstacle
  });
  it('only charges missing tiles and refuses a complete duplicate', () => {
    g.exec({ tool: 'road', x0: 10, y0: 10, x1: 14, y1: 10 });
    expect(g.preview({ tool: 'road', x0: 10, y0: 10, x1: 16, y1: 10 }).cost).toBe(2 * price('road'));
    expect(g.exec({ tool: 'road', x0: 10, y0: 10, x1: 14, y1: 10 })).toMatchObject({ ok: false, error: 'Qui è già costruito' });
  });
  it('crosses at right angles only', () => {
    g.exec({ tool: 'road', x0: 10, y0: 5, x1: 10, y1: 15 });
    expect(g.exec({ tool: 'rail', x0: 5, y0: 10, x1: 15, y1: 10 }).ok).toBe(true);
    expect(w.net[at(10, 10)]).toBe(NET.ROAD | NET.RAIL);
    expect(g.preview({ tool: 'rail', x0: 10, y0: 6, x1: 10, y1: 8 }).error).toMatch(/angolo retto/);
    expect(g.preview({ tool: 'wire', x0: 8, y0: 10, x1: 12, y1: 10 }).ok).toBe(false);
  });
  it('lets trams and cycle lanes share a street', () => {
    g.exec({ tool: 'road', x0: 5, y0: 5, x1: 12, y1: 9 });
    expect(g.exec({ tool: 'tram', x0: 5, y0: 5, x1: 12, y1: 9 }).ok).toBe(true);
    expect(g.exec({ tool: 'bike', x0: 5, y0: 5, x1: 12, y1: 9 }).ok).toBe(true);
    expect(w.net[at(12, 5)]).toBe(NET.ROAD | NET.TRAM | NET.BIKE);
  });
  it('lets trams and cycle lanes follow their street over a level crossing and under a highway', () => {
    g.exec({ tool: 'road', x0: 10, y0: 5, x1: 10, y1: 25 }); g.exec({ tool: 'rail', x0: 5, y0: 10, x1: 15, y1: 10 }); g.exec({ tool: 'highway', x0: 5, y0: 15, x1: 15, y1: 15 }); g.exec({ tool: 'wire', x0: 5, y0: 20, x1: 15, y1: 20 });
    for (const tool of ['tram', 'bike']) expect(g.exec({ tool, x0: 10, y0: 5, x1: 10, y1: 25 })).toMatchObject({ ok: true });
    expect(w.net[at(10, 10)]).toBe(NET.ROAD | NET.TRAM | NET.BIKE | NET.RAIL); expect(labelNetwork(w, NET.TRAM).count).toBe(1);
    expect(g.preview({ tool: 'tram', x0: 9, y0: 10, x1: 11, y1: 10 }).ok).toBe(false); // never along the rails
  });
  it('joins highways to streets only through ramps', () => {
    g.exec({ tool: 'highway', x0: 5, y0: 10, x1: 20, y1: 10 }); g.exec({ tool: 'road', x0: 12, y0: 5, x1: 12, y1: 15 });
    expect(w.net[at(12, 10)]).toBe(NET.HIGHWAY | NET.ROAD);
    expect(g.preview({ tool: 'ramp', x0: 30, y0: 30 }).ok).toBe(false);
    expect(g.exec({ tool: 'ramp', x0: 11, y0: 11 }).ok).toBe(true);
    const N = w.size ** 2;
    expect(roadNeighbors(w, at(12, 9))).toEqual([at(12, 8), at(12, 10)]);
    expect(roadNeighbors(w, at(11, 11))).toContain(at(11, 10) + N);
    expect(roadNeighbors(w, at(12, 10) + N).sort((a, b) => a - b)).toEqual([at(11, 10) + N, at(13, 10) + N]);
  });
  it('lays pipes and metro under buildings, and digs them up again', () => {
    g.exec({ tool: 'b_s_school', x0: 10, y0: 10 });
    expect(g.exec({ tool: 'pipe', x0: 8, y0: 11, x1: 15, y1: 11 }).ok).toBe(true);
    expect(g.exec({ tool: 'metro', x0: 8, y0: 11, x1: 15, y1: 11 }).ok).toBe(true);
    expect(w.under[at(11, 11)]).toBe(UNDER.PIPE | UNDER.METRO);
    expect(g.exec({ tool: 'bulldoze', layer: 'under', x0: 8, y0: 11, x1: 15, y1: 11 }).ok).toBe(true);
    expect(w.under[at(11, 11)]).toBe(0); expect(w.buildings.size).toBe(1);
  });
});

describe('bridges', () => {
  beforeEach(() => { addRiver(g, 20, 23); });
  it('spans water between two banks at a multiple of the price', () => {
    expect(g.exec({ tool: 'road', x0: 17, y0: 10, x1: 26, y1: 10 })).toMatchObject({ ok: true, cost: (6 + 4 * BRIDGE_MULT) * price('road') });
    expect(spanAt(w, 21, 10)).toMatchObject({ axis: 0, tiles: [20, 21, 22, 23].map(x => at(x, 10)) });
    expect(bridgeDeck(w, 21, 10)).toMatchObject({ h0: 5, h1: 5 });
    expect(neighborMask(w, 21, 10, NET.ROAD)).toBe(10);
  });
  it('refuses to end or bend on water', () => {
    expect(g.preview({ tool: 'road', x0: 17, y0: 10, x1: 22, y1: 10 }).error).toMatch(/sponde/);
    expect(g.preview({ tool: 'road', x0: 17, y0: 10, points: [[17, 10], [21, 10], [21, 14], [27, 14]] }).ok).toBe(false);
    expect(g.preview({ tool: 'bike', x0: 17, y0: 10, x1: 26, y1: 10 }).ok).toBe(false);
  });
  it('limits length by type', () => {
    addRiver(g, 20, 40);
    expect(g.preview({ tool: 'wire', x0: 17, y0: 10, x1: 45, y1: 10 }).error).toMatch(/troppo lungo/);
    expect(g.preview({ tool: 'highway', x0: 17, y0: 10, x1: 45, y1: 10 }).ok).toBe(true);
  });
  it('starts sea bridges from the top of the beach', () => {
    g = flatGame(); w = g.world; addSea(g, 40);
    for (let y = 0; y <= w.size; y++) for (let x = 46; x <= w.size; x++) w.height[y * 65 + x] = Math.min(5, 2 + x - 45 + 0);
    for (let y = 0; y < w.size; y++) for (let x = 46; x < w.size; x++) if (w.maxH(x, y) > 4) w.water[at(x, y)] = 0;
    for (let y = 0; y <= w.size; y++) for (let x = 40; x < 46; x++) w.height[y * 65 + x] = [4, 3, 2, 2, 2, 2][x - 40];
    expect(inconsistency(w)).toBe(null);
    expect(g.exec({ tool: 'road', x0: 35, y0: 20, x1: 55, y1: 20 }).ok).toBe(true);
    expect(w.net[at(39, 20)] & NET.BRIDGE).toBeTruthy(); // the sloping beach is under the deck
    expect(bridgeDeck(w, 42, 20)).toMatchObject({ h0: 5, h1: 5 });
  });
  it('demolishes the whole span at once', () => {
    g.exec({ tool: 'road', x0: 17, y0: 10, x1: 26, y1: 10 });
    expect(g.exec({ tool: 'bulldoze', x0: 21, y0: 10 })).toMatchObject({ ok: true, cost: 4 });
    expect(w.net[at(23, 10)]).toBe(0); expect(w.net[at(24, 10)]).toBe(NET.ROAD);
  });
});

describe('tunnels and slopes', () => {
  beforeEach(() => { addRidge(g, 20, 4, 6); });
  it('digs through a hill from a click at its foot', () => {
    const r = g.exec({ tool: 'tunnel', x0: 20, y0: 10 });
    expect(r).toMatchObject({ ok: true, cost: 14 * price('tunnel') });
    expect(isTunnelMouth(w, 20, 10)).toBe(true); expect(isTunnelMouth(w, 33, 10)).toBe(true); expect(isTunnelMouth(w, 25, 10)).toBe(false);
    g.exec({ tool: 'road', x0: 15, y0: 10, x1: 19, y1: 10 }); g.exec({ tool: 'road', x0: 34, y0: 10, x1: 40, y1: 10 });
    const l = labelNetwork(w, NET.ROAD);
    expect(l.count).toBe(1);
  });
  it('accepts a loose drag across the hill and refuses flat ground', () => {
    expect(g.preview({ tool: 'tunnel', x0: 16, y0: 12, x1: 38, y1: 13 }).ok).toBe(true);
    expect(g.preview({ tool: 'tunnel', x0: 5, y0: 12 }).ok).toBe(false);
  });
  it('protects tunnels and bridges from landscaping', () => {
    g.exec({ tool: 'tunnel', x0: 20, y0: 10 });
    expect(g.preview({ tool: 'lower', x0: 25, y0: 10 }).ok).toBe(false);
  });
  it('runs rail straight up a slope but never sideways without earthworks', () => {
    expect(g.preview({ tool: 'rail', x0: 15, y0: 20, x1: 40, y1: 20 })).toMatchObject({ ok: true, cost: 26 * price('rail') });
    const along = g.preview({ tool: 'rail', x0: 21, y0: 5, x1: 21, y1: 12 });
    expect(along.ok).toBe(true); expect(along.cost).toBeGreaterThan(8 * price('rail'));
    expect(g.preview({ tool: 'road', x0: 21, y0: 5, x1: 21, y1: 12 }).cost).toBe(8 * Math.round(price('road') * 1.5)); // retaining walls
  });
});

describe('terrain tools', () => {
  it('raises with a cascade and keeps the invariant', () => {
    for (let k = 0; k < 6; k++) expect(g.exec({ tool: 'raise', x0: 20, y0: 20 }).ok).toBe(true);
    expect(w.corner(20, 20)).toBe(11); expect(w.corner(17, 20)).toBe(8); expect(inconsistency(w)).toBe(null);
  });
  it('refuses to undermine buildings and roads', () => {
    g.exec({ tool: 'b_s_school', x0: 20, y0: 20 });
    expect(g.exec({ tool: 'lower', x0: 20, y0: 20 })).toMatchObject({ ok: false, error: expect.stringMatching(/edificio/) });
    expect(g.exec({ tool: 'raise', x0: 19, y0: 21 }).ok).toBe(false);
  });
  it('floods land dug below sea level next to the sea and reclaims it', () => {
    addSea(g, 40);
    g.exec({ tool: 'lower', x0: 39, y0: 20 });
    expect(w.water[at(39, 20)]).toBe(WATER.SEA);
    for (let k = 0; k < 6; k++) g.exec({ tool: 'raise', x0: 42, y0: 20 });
    expect(w.water[at(42, 20)]).toBe(0); expect(inconsistency(w)).toBe(null);
  });
  it('levels an area to the height of the first tile', () => {
    addRidge(g, 20, 4, 6);
    expect(g.exec({ tool: 'level', x0: 26, y0: 10, x1: 18, y1: 14 }).ok).toBe(true);
    for (let x = 18; x <= 26; x++) expect(w.isFlat(x, 12)).toBe(true);
    expect(w.minH(18, 12)).toBe(9);
  });
});

describe('zones and buildings', () => {
  it('clips zones to the map and skips roads and water', () => {
    g.exec({ tool: 'road', x0: 0, y0: 2, x1: 5, y1: 2 });
    const r = g.exec({ tool: 'z_rl', x0: -4, y0: -4, x1: 4, y1: 4 });
    expect(r).toMatchObject({ ok: true, cost: 20 * price('z_rl') });
    expect(w.zone[at(0, 2)]).toBe(0); expect(w.zone[at(4, 4)]).toBe(ZONE.R_LOW);
  });
  it('rezones inhabited land only within the same sector', () => {
    g.exec({ tool: 'z_rl', x0: 5, y0: 5, x1: 6, y1: 6 }); g.addBuilding('RL_1', 5, 5);
    expect(g.preview({ tool: 'z_cl', x0: 5, y0: 5 }).ok).toBe(false);
    expect(g.exec({ tool: 'z_rh', x0: 5, y0: 5 }).ok).toBe(true);
    expect(g.preview({ tool: 'dezone', x0: 5, y0: 5 }).error).toMatch(/Demolisci/);
  });
  it('checks ports and airports', () => {
    expect(g.preview({ tool: 'z_port', x0: 5, y0: 5, x1: 9, y1: 9 }).error).toMatch(/mare/);
    addSea(g, 40);
    expect(g.preview({ tool: 'z_port', x0: 35, y0: 5, x1: 39, y1: 9 }).ok).toBe(true);
    expect(g.preview({ tool: 'z_air', x0: 5, y0: 5, x1: 6, y1: 6 }).error).toMatch(/piccola/);
  });
  it('enforces placement constraints', () => {
    addSea(g, 40);
    expect(g.preview({ tool: 'b_p_beach', x0: 10, y0: 10 }).error).toMatch(/mare/);
    expect(g.preview({ tool: 'b_p_beach', x0: 40 - BUILDINGS.p_beach.w, y0: 10 }).ok).toBe(true);
    expect(g.preview({ tool: 'b_t_rail', x0: 10, y0: 10 }).error).toMatch(/binari/);
    expect(g.preview({ tool: 'b_t_metro', x0: 10, y0: 10 }).error).toMatch(/metropolitana/);
    g.exec({ tool: 'metro', x0: 10, y0: 10, x1: 14, y1: 10 });
    expect(g.preview({ tool: 'b_t_metro', x0: 10, y0: 10 }).ok).toBe(true);
    expect(g.preview({ tool: 'b_pp_hydro', x0: 10, y0: 10 }).error).toMatch(/cascata/);
    addRidge(g, 20, 3, 3); w.water[at(21, 30)] = WATER.FRESH;
    expect(g.preview({ tool: 'b_pp_hydro', x0: 21, y0: 30 }).ok).toBe(true);
    expect(g.preview({ tool: 'b_pp_coal', x0: 62, y0: 10 }).ok).toBe(false);
  });
  it('wants height for the great terraces and nets, and open water by the shore for the floating quarter', () => {
    const deriva = BUILDINGS.gw_deriva; Object.assign(g.state, { year: 2030 }); g.state.honours.merits = 9; addSea(g, 40);
    expect(g.preview({ tool: 'b_gw_gradoni', x0: 10, y0: 10 }).error).toMatch(/alto/); expect(g.preview({ tool: 'b_w_fog', x0: 10, y0: 10 }).ok).toBe(false);
    expect(g.preview({ tool: 'b_gw_deriva', x0: 10, y0: 10 }).ok).toBe(false); expect(g.preview({ tool: 'b_gw_deriva', x0: 50, y0: 10 }).ok).toBe(false);
    expect(g.exec({ tool: 'b_gw_deriva', x0: 40, y0: 10 })).toMatchObject({ ok: true }); const b = w.buildingAt(40, 10); expect([b.w, b.h].sort()).toEqual([deriva.w, deriva.h].sort()); expect(inconsistency(w)).toBe(null);
  });
  it('turns a long lot by itself when only the other way fits, and on request', () => {
    const [id, d] = Object.entries(BUILDINGS).find(([, q]) => q.cat === 'service' && q.w > q.h); g.state.year = 2200; const tool = 'b_' + id;
    expect(g.preview({ tool, x0: 10, y0: 10 }).tiles).toHaveLength(d.w * d.h); g.exec({ tool: 'road', x0: 10 + d.h, y0: 5, x1: 10 + d.h, y1: 20 });
    expect(g.preview({ tool, x0: 10, y0: 10, turn: false }).ok).toBe(false); expect(g.exec({ tool, x0: 10, y0: 10 }).ok).toBe(true); expect(w.buildingAt(10, 10)).toMatchObject({ w: d.h, h: d.w }); expect(inconsistency(w)).toBe(null);
    expect(g.exec({ tool, x0: 30, y0: 30, turn: true }).ok).toBe(true); expect(w.buildingAt(30, 30)).toMatchObject({ w: d.h, h: d.w }); expect(g.undo()).toBe(true); expect(w.buildingAt(30, 30)).toBeFalsy();
  });
  it('explains locks: year, praises, uniqueness, ordinances', () => {
    expect(g.preview({ tool: 'b_pp_fusion', x0: 10, y0: 10 }).error).toBe(`Disponibile dal ${BUILDINGS.pp_fusion.year}`);
    g.state.population = 95000;
    expect(g.preview({ tool: 'b_hw_orto', x0: 10, y0: 10 }).error).toMatch(/lodi/);
    g.state.unlocked.push('hw_orto');
    expect(g.exec({ tool: 'b_hw_orto', x0: 10, y0: 10 })).toMatchObject({ ok: true, cost: 0 });
    expect(g.preview({ tool: 'b_hw_orto', x0: 20, y0: 10 }).error).toMatch(/già uno/);
    addRidge(g, 20, 4, 20); expect(g.preview({ tool: 'b_gw_gradoni', x0: 28, y0: 20 }).error).toMatch(/Servono 2 lodi/); g.state.honours.merits = 2; expect(g.preview({ tool: 'b_gw_gradoni', x0: 28, y0: 20 }).ok).toBe(true);
  });
  it('checks funds, and sandbox is free', () => {
    g.state.funds = 100;
    expect(g.exec({ tool: 'b_s_police', x0: 10, y0: 10 })).toMatchObject({ ok: false, error: 'Fondi insufficienti: servono ƒ\u00a0' + price('b_s_police') });
    g.state.sandbox = true;
    expect(g.exec({ tool: 'b_s_police', x0: 10, y0: 10 })).toMatchObject({ ok: true, cost: 0 });
    expect(g.state.funds).toBe(100);
  });
  it('builds nothing on burning or contaminated ground', () => {
    w.hazard[at(10, 10)] = HAZ.RADIATION; w.hazard[at(12, 10)] = HAZ.FIRE;
    expect(g.preview({ tool: 'road', x0: 8, y0: 10, x1: 11, y1: 10 }).error).toMatch(/radiazioni/);
    expect(g.preview({ tool: 'bulldoze', x0: 12, y0: 10 }).ok).toBe(false);
  });
  it('terraces a gentle slope for large buildings and charges the work', () => {
    addRidge(g, 20, 1, 20);
    const r = g.preview({ tool: 'b_s_police', x0: 19, y0: 10 });
    expect(r.ok).toBe(true); expect(r.cost).toBeGreaterThan(price('b_s_police'));
  });
});

describe('robustness', () => {
  it.each([null, {}, { tool: 'nope' }, { tool: 'constructor', x0: 1, y0: 1 }, { tool: 'road' }, { tool: 'road', x0: 'a', y0: 1 }, { tool: 'road', x0: -1, y0: 1 }, { tool: 'z_rl', x0: 900, y0: 900, x1: 999, y1: 999 }, { tool: 'raise', x0: 1e5, y0: 5 }])('rejects %j without throwing', cmd => {
    expect(g.preview(cmd)).toMatchObject({ ok: false, error: expect.any(String) });
    expect(g.exec(cmd).ok).toBe(false);
  });
  it('strips control characters from signs and limits their length', () => {
    g.exec({ tool: 'sign', x0: 3, y0: 3, text: '  Porto\n\u0007 vecchio ' + 'x'.repeat(90) });
    expect(w.signs[0].text.startsWith('Porto vecchio x')).toBe(true); expect(w.signs[0].text.length).toBeLessThanOrEqual(60);
    expect(g.query(3, 3).notes.join()).toMatch(/Porto vecchio/);
    g.exec({ tool: 'sign', x0: 3, y0: 3, text: '' }); expect(w.signs).toHaveLength(0);
  });
});

describe('connectivity helpers', () => {
  it('finds border links, road access and shared grids', () => {
    g.exec({ tool: 'road', x0: 0, y0: 10, x1: 20, y1: 10 }); g.exec({ tool: 'rail', x0: 30, y0: 0, x1: 30, y1: 20 }); g.exec({ tool: 'pipe', x0: 50, y0: 63, x1: 50, y1: 50 });
    const e = edgeConnections(w);
    expect(e.map(s => [s.road, s.rail, s.wire, s.pipe])).toEqual([[false, true, false, false], [false, false, false, false], [false, false, false, true], [true, false, false, false]]);
    const d = roadDistance(w); expect(d[at(5, 13)]).toBe(3); expect(d[at(5, 14)]).toBe(255);
    expect(findRoadAccess(w, 5, 12, 2, 2)).toMatchObject({ dist: 2 });
    g.exec({ tool: 'z_rl', x0: 5, y0: 11, x1: 8, y1: 12 }); g.exec({ tool: 'wire', x0: 9, y0: 11, x1: 12, y1: 11 });
    expect(labelPower(w).count).toBe(1);
  });
});

describe('fuzzing every tool', () => {
  it.each([1, 2, 3, 4])('preview equals exec, undo restores exactly, invariants hold (seed %i)', seed => {
    const q = naturalGame(seed), rng = new RNG('fuzz' + seed), n = q.world.size, done = new Set();
    q.exec({ tool: 'b_s_police', x0: 30, y0: 30 }); let ok = 0;
    for (let k = 0; k < 2600; k++) {
      const c = randomCommand(rng, n), before = snapshot(q), p = q.preview(c);
      expect(snapshot(q)).toEqual(before); // preview never mutates
      const r = q.exec(c);
      expect({ ok: r.ok, cost: r.cost, error: r.error }, JSON.stringify(c)).toEqual({ ok: p.ok, cost: p.cost, error: p.error });
      if (!r.ok) { expect(typeof r.error).toBe('string'); expect(snapshot(q)).toEqual(before); continue; }
      ok++; done.add(c.tool);
      const bug = inconsistency(q.world);
      expect(bug, JSON.stringify(c)).toBe(null);
      if (c.tool !== 'query' && rng.chance(0.5)) { const after = snapshot(q); expect(q.undo()).toBe(true); expect(snapshot(q), JSON.stringify(c)).toEqual(before); if (rng.chance(0.6)) { q.exec(c); expect(snapshot(q)).toEqual(after); } }
    }
    expect(ok).toBeGreaterThan(400); expect(done.size).toBeGreaterThan(30);
  }, 120000);
  it('undoes a whole session back to the start', () => {
    const q = naturalGame(9), rng = new RNG('sessione'), first = snapshot(q);
    let n = 0; while (n < UNDO_LIMIT) if (q.exec(randomCommand(rng, q.world.size, Object.keys(TOOLS).filter(t => t !== 'query'))).ok) n++;
    while (q.canUndo()) expect(q.undo()).toBe(true);
    expect(snapshot(q)).toEqual(first);
  });
});

describe('clearing all the rubble', () => {
  const heaps = [[3, 3], [40, 50], [60, 9]]; let before;
  beforeEach(() => { for (const [x, y] of heaps) w.hazard[at(x, y)] = HAZ.RUBBLE; w.hazard[at(30, 30)] = HAZ.FIRE; before = snapshot(g); });
  const cmd = { tool: 'rubble', x0: 20, y0: 20 };
  it('shows every heap and the whole price, wherever the click falls', () => { const p = g.preview(cmd); expect(p).toMatchObject({ ok: true, cost: heaps.length }); expect(p.tiles.map(t => [t.x, t.y]).sort()).toEqual([...heaps].sort()); });
  it('clears them in one step, leaves the fires, and one undo brings them back', () => { expect(g.exec(cmd)).toMatchObject({ ok: true, cost: heaps.length }); expect(w.hazard.includes(HAZ.RUBBLE)).toBe(false); expect(w.hazard[at(30, 30)]).toBe(HAZ.FIRE); expect(g.undo()).toBe(true); expect(snapshot(g)).toEqual(before); });
  it('says so when there is nothing to clear, or no money', () => { g.exec(cmd); expect(g.preview(cmd)).toMatchObject({ ok: false, error: expect.stringMatching(/non ci sono macerie/) }); g.undo(); g.state.funds = 1; expect(g.preview(cmd)).toMatchObject({ ok: false, error: expect.stringMatching(/Fondi/) }); });
});

describe('undo limits', () => {
  const road = (y, x1 = 8) => g.exec({ tool: 'road', x0: 5, y0: y, x1, y1: y });
  let toasts;
  beforeEach(() => { toasts = []; g.on('toast', t => toasts.push(t.text)); });
  it('works for a month and then forgets', () => {
    road(20); g.runDays(UNDO_DAYS - 5); const f = g.state.funds; road(30); expect(g.undo()).toBe(true); expect(g.undo()).toBe(true); expect(w.net.every(v => !v)).toBe(true); expect(g.state.funds).toBeCloseTo(f + 4 * price('road'), 6);
    road(20); g.runDays(UNDO_DAYS); expect(g.canUndo()).toBe(true); g.runDays(1); expect(g.canUndo()).toBe(false); expect(g.undo()).toBe(false); expect(w.net[at(5, 20)]).toBe(NET.ROAD);
  });
  it('keeps the last steps only', () => {
    for (let k = 0; k < UNDO_LIMIT + 5; k++) road(10 + k); let n = 0; while (g.undo()) n++; expect(n).toBe(UNDO_LIMIT); expect(w.net[at(5, 14)]).toBe(NET.ROAD); expect(w.net[at(5, 15)]).toBe(0);
  });
  it('refuses a step whose tiles have changed, tells why, and still offers the older ones', () => {
    road(20); road(30); g.disasters.wreck(at(6, 30));
    expect(g.undo()).toBe(false); expect(toasts.at(-1)).toMatch(/proprio lì/); expect(w.net[at(5, 30)]).toBe(NET.ROAD);
    expect(g.undo()).toBe(true); expect(w.net[at(5, 20)]).toBe(0);
  });
  it('takes back the empty part of a zone, refunds that part only and leaves the houses', () => {
    const f = g.state.funds; g.exec({ tool: 'z_rl', x0: 5, y0: 5, x1: 8, y1: 8 }); g.addBuilding('RL_1', 5, 5);
    expect(g.undo()).toBe(true); expect(toasts.at(-1)).toMatch(/solo in parte: una casella/); expect(w.zone[at(5, 5)]).toBe(ZONE.R_LOW); expect(w.zone[at(6, 5)]).toBe(0); expect(w.buildings.size).toBe(1); expect(g.state.funds).toBe(f - price('z_rl')); expect(inconsistency(w)).toBe(null); expect(g.canUndo()).toBe(false);
  });
  it('refuses a zone that is all built up', () => { g.exec({ tool: 'z_rl', x0: 5, y0: 5, x1: 5, y1: 5 }); g.addBuilding('RL_1', 5, 5); const f = g.state.funds; expect(g.undo()).toBe(false); expect(toasts.at(-1)).toMatch(/proprio lì/); expect(g.state.funds).toBe(f); });
  it('survives a disaster elsewhere but not on the spot', () => {
    road(20); road(40); for (let x = 5; x < 9; x++) g.disasters.wreck(at(x, 40)); w.trees[at(60, 5)] = 3; g.triggerDisaster('fire', 60, 5);
    expect(g.undo()).toBe(false); expect(g.undo()).toBe(true); expect(w.net[at(6, 20)]).toBe(0);
  });
  it('never opens a cliff when the ground beside has moved meanwhile', () => {
    g.exec({ tool: 'raise', x0: 20, y0: 20 }); g.disasters.terraform(new Map([[20 * 65 + 23, 7]])); expect(inconsistency(w)).toBe(null);
    g.undo(); expect(inconsistency(w)).toBe(null);
  });
  it('gives the money back in the books of the year it came from', () => {
    Object.assign(g.state, { month: 11, day: 25 }); road(20); g.runDays(10); expect(g.state.year).toBe(2001);
    const f = g.state.funds, spent = g.state.budget.last.expense.construction, ytd = JSON.stringify(g.state.budget.ytd); expect(spent).toBe(4 * price('road'));
    expect(g.undo()).toBe(true); expect(g.state.funds).toBeCloseTo(f + 4 * price('road'), 6); expect(g.state.budget.last.expense.construction ?? 0).toBe(0); expect(JSON.stringify(g.state.budget.ytd)).toBe(ytd);
  });
  it('is closed when the game is over', () => { road(20); g.state.over = true; expect(g.canUndo()).toBe(false); expect(g.undo()).toBe(false); });
  it('can place every building somewhere on a prepared site', () => {
    g.state.population = 200000; g.state.year = 2200; g.state.sandbox = true; founded(g, [...new Set(Object.values(BUILDINGS).flatMap(d => d.system ?? []))])SYSTEMS); addSea(g, 56);
    founded(g, [...new Set(Object.values(BUILDINGS).map(d => d.system).filter(Boolean))]); // some belong to a system of the city, and only a city that has it can place them
 // what belongs to a system is there where the system is on
 // with every system on: some buildings belong to one
    for (const y of [4, 5]) w.under.fill(UNDER.METRO, at(0, y), at(40, y)); g.exec({ tool: 'rail', x0: 0, y0: 9, x1: 40, y1: 9 });
    addSea(g, 56); for (const d of Object.values(BUILDINGS)) {
      if (d.system) g.state[d.system] ??= {}; // the buildings of a system are there only with it
      if (d.grown || d.terrain === 'waterfall' || !TOOLS['b_' + d.id]) continue; w.height.fill(d.terrain === 'hill' ? 9 : 5); if (d.terrain !== 'hill') addSea(g, 56); else w.water.fill(0);
      const c = { tool: 'b_' + d.id, x0: d.terrain === 'coast' ? 56 - d.w : d.terrain === 'sea' ? 56 : 10, y0: d.terrain === 'coast' || d.terrain === 'sea' ? 30 : d.id === 't_junction' ? 10 : d.adj ? 10 : d.needsUnder ? 4 : 20 };
      if (d.id === 't_junction') w.under[at(10, 10)] = UNDER.METRO;
      expect(g.exec(c), d.id).toMatchObject({ ok: true, cost: 0 }); expect(g.undo()).toBe(true);
    }
  });
});
