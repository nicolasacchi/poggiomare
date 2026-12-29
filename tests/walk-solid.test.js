// Scendere in strada: nobody walks through a wall, into water or under the ground, and nobody gets stuck (docs/VITA.md, 8).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { town, cut, cross, random } from './walk-helpers.js';
import { Solid, landings, street, shore, stand, stairOf, stairAt, BODY, CELL, axisAt, hollow, lift } from '../src/render/life/walk-solid.js';
import { landing } from '../src/render/life/walk.js';
import { WATER, HEIGHT_SCALE as HS } from '../src/core/constants.js';

/** Walks at random from p for n steps of a sixtieth of a second and tells everything that should never happen. */
function wander(view, solid, p, n, rnd, speed = .3 * 2.2 / 60) {
  const w = view.world, cuts = new Map(), bad = [], seen = new Set(); let a = rnd() * 6.28, far = 0, still = 0, most = 0; for (let k = 0; k < n; k++) {
    if (rnd() < .02) a += (rnd() - .5) * 3; const x = p.x, z = p.z, went = solid.move(p, Math.sin(a) * speed, Math.cos(a) * speed); far += went; if (went < speed * .1) { a += 1 + rnd() * 4; still++; most = Math.max(most, still); } else still = 0;
    const X = Math.floor(p.x), Y = Math.floor(p.z), i = Y * w.size + X, id = w.bld[i]; seen.add(i); if (!Number.isFinite(p.x + p.y + p.z)) bad.push('nan'); if (!w.inb(X, Y)) { bad.push('outside'); break; } if (!id && !(w.net[i] & 128)) { if (p.y < view.terrain.ground(p.x, p.z) - .02 && !(w.net[i])) bad.push(`under ground ${k}`); if (w.water[i] && p.y < view.terrain.waterY(X, Y)) bad.push(`water ${X},${Y}`); }
    if (id && w.bld[Math.floor(z) * w.size + Math.floor(x)] === id) { const h = Math.round(p.y * 50) / 50 + .05, key = id + '|' + h; let S = cuts.get(key); if (!S) cuts.set(key, S = cut(view, id, h)); if (S.some(s => cross([x, z], [p.x, p.z], s))) bad.push(`wall of ${w.buildings.get(id).type} at ${p.x.toFixed(3)},${p.z.toFixed(3)}`); }
  } return { bad, far, seen: seen.size, most };
}

describe('the map of what one bumps into', () => {
  let view, solid, w, starts;
  beforeAll(() => { view = town(); w = view.world; });
  beforeEach(() => { solid = new Solid(view); const c = w.size >> 1; starts = landings(w, c, c, 30).filter((_, i) => i % 90 === 0).slice(0, 10).map(t => landing(view, solid, t.x, t.y)).filter(Boolean); });
  it('gives somewhere to come down to', () => { expect(starts.length).toBeGreaterThan(5); for (const p of starts) { expect(solid.free(p.x, p.z)).toBe(true); expect(solid.roomy(p.x, p.z)).toBe(true); } });
  it('is never crossed in a long random walk, checked against the walls of the models themselves', () => {
    const rnd = random(3), all = starts.map(p => wander(view, solid, { ...p }, 5000, rnd)); expect(all.flatMap(r => r.bad)).toEqual([]); expect(all.reduce((n, r) => n + r.far, 0)).toBeGreaterThan(starts.length * 5000 * .011 * .4); expect(Math.max(...all.map(r => r.most))).toBeLessThan(60);
  });
  it('would be seen if it were crossed', () => { // the check itself: straight through the middle of houses it finds the walls
    let hit = 0; const H = [...view.buildings.items.values()].filter(it => /^[RC]/.test(it.b.type)).slice(0, 30); for (const it of H) { const S = cut(view, it.b.id, it.y + .05), b = it.b; for (let k = 0; k < b.w * 40; k++) if (S.some(s => cross([b.x + k / 40, b.y + b.h / 2 + .003], [b.x + (k + 1) / 40, b.y + b.h / 2 + .003], s))) { hit++; break; } } expect(hit).toBeGreaterThan(H.length * .8);
  });
  it('lets one leave every lot it lets one enter', () => { const p = starts[0], T = [...w.buildings.values()].filter(b => /^p_/.test(b.type)).slice(0, 12); for (const b of T) { const q = solid.nearest(b.x + b.w / 2, b.y + b.h / 2, 1.5); if (q) expect(solid.roomy(q.x, q.z), b.type).toBe(true); } expect(p).toBeTruthy(); });
  it('works a little at a time and gives the same map', () => {
    const p = starts[0], X = Math.floor(p.x), Y = Math.floor(p.z), now = solid.now(X, Y), other = new Solid(view); for (let k = 0; k < 4000 && !other.tiles.has(other.key(X, Y)); k++) other.pump(p.x, p.z, .01); expect(other.tiles.get(other.key(X, Y)).b).toEqual(now.b); expect(other.tiles.get(other.key(X, Y)).h).toEqual(now.h);
  });
  it('is the same when the card has the shapes and the page has let go of their numbers', () => { // upload.js: posts, parapets and garden walls must stay hard
    const w = view.world, T = []; for (let y = 1; y < w.size - 1 && T.length < 24; y++) for (let x = 1; x < w.size - 1 && T.length < 24; x++) { const v = w.net[y * w.size + x]; if (v & 1 && (x * 7 + y * 13) % 11 === 0 && !w.water[y * w.size + x]) T.push([x, y]); } const bare = new Solid(town.emptied(view)), same = T.map(([x, y]) => [solid.now(x, y), bare.now(x, y)]); expect(T.length).toBe(24); for (const [a, b] of same) { expect([...b.b]).toEqual([...a.b]); expect([...b.h]).toEqual([...a.h]); } expect(same.reduce((n, [a]) => n + a.b.reduce((q, v) => q + v, 0), 0)).toBeGreaterThan(20);
  });
  it('does not keep the whole town', () => { const p = starts[0]; for (let k = 0; k < 40; k++) for (let j = 0; j < 9; j++) solid.now(Math.min(w.size - 1, Math.floor(p.x) + j), Math.min(w.size - 1, k + 20)); for (let k = 0; k < 30; k++) solid.pump(p.x, p.z, 50); expect(solid.tiles.size).toBeLessThanOrEqual(225); });
  it('sees what is built and what is knocked down', () => { const p = starts[0], X = Math.floor(p.x), Y = Math.floor(p.z); solid.now(X, Y); solid.forget(X, Y, X, Y); expect(solid.tiles.has(solid.key(X, Y))).toBe(false); });
});

describe('a coast on several levels', () => {
  let view, solid, w;
  beforeAll(() => { view = town({ seed: 11, year: 1960 }); w = view.world; });
  beforeEach(() => { solid = new Solid(view); });
  it('keeps the feet dry on every shore', () => {
    const rnd = random(9), L = []; for (let y = 2; y < w.size - 2; y++) for (let x = 2; x < w.size - 2; x++) if (shore(w, x, y)) L.push([x, y]); const P = L.filter((_, i) => i % Math.max(1, L.length >> 3) === 0).map(([x, y]) => solid.nearest(x + .5, y + .5, 1)).filter(Boolean); expect(L.length).toBeGreaterThan(10); expect(P.length).toBeGreaterThan(2); expect(P.flatMap(p => wander(view, solid, { ...p }, 2500, rnd).bad)).toEqual([]);
  });
  it('climbs the stairs of the terraces, both ways', () => {
    const T = [...w.buildings.values()].map(b => stairOf(w, b)).filter(Boolean); expect(T.length).toBeGreaterThan(0); let ok = 0; for (const t of T.slice(0, 8)) { const along = t.side % 2 === 0, nx = [0, 1, 0, -1][t.side], nz = [-1, 0, 1, 0][t.side], cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2, at = (e, o) => along ? [cx + e, t.z0 + nz * o] : [t.x0 + nx * o, cz + e], hs = [.40, .2, 0, -.2, -.36].map(e => stairAt(t, ...at(e, .045))); expect(hs.every((h, i) => h !== null && (!i || h > hs[i - 1]))).toBe(true); const p = { x: at(.40, .045)[0], z: at(.40, .045)[1], y: 0 }; if (!solid.free(p.x, p.z)) continue; const y0 = solid.floor(p.x, p.z), d = at(-.36, .045); solid.move(p, d[0] - p.x, d[1] - p.z); if (solid.floor(p.x, p.z) - y0 > t.drop * .8) ok++; } expect(ok).toBeGreaterThan(0);
  });
});

describe('a bridge', () => {
  let view, solid, w, on;
  beforeAll(() => { view = town({ build: false, bridge: true }); w = view.world; const i = w.net.findIndex((v, k) => v === 129 && w.net[k + 2] === 129 && w.net[k - 2] === 129); on = { x: i % w.size, y: Math.floor(i / w.size) }; });
  beforeEach(() => { solid = new Solid(town.emptied(view)); });
  it('has a pavement to come down to and a parapet that nobody goes through', () => {
    const p = landing(view, solid, on.x, on.y), rnd = random(4); expect(p.kind).toBe('street'); expect(p.y).toBeGreaterThan(view.net.surfaceY(p.x, p.z) - .001); let a = 0; for (let k = 0; k < 6000; k++) { if (rnd() < .03) a = rnd() * 6.28; solid.move(p, Math.sin(a) * .011, Math.cos(a) * .011); const X = Math.floor(p.x), Y = Math.floor(p.z), i = Y * w.size + X; if (w.water[i] && !(w.net[i] & 128)) expect(p.y, `${p.x},${p.z}`).toBeGreaterThan(view.terrain.waterY(X, Y)); if (w.net[i] & 128) { on.steps = (on.steps || 0) + 1; expect(Math.abs(p.z - Y - .5)).toBeLessThan(.44); expect(p.y).toBeGreaterThan(view.net.surfaceY(p.x, p.z) - .001); } } expect(on.steps).toBeGreaterThan(500);
  });
});

describe('where one comes down', () => {
  let view, solid, w, c;
  beforeAll(() => { view = town({ build: false }); w = view.world; c = w.size >> 1; });
  beforeEach(() => { solid = new Solid(view); w.net.fill(0); view.net.forget?.(); });
  it('is nowhere when there is neither street nor sea near', () => { for (let b = -13; b <= 13; b++) for (let a = -13; a <= 13; a++) w.water[(c + b) * w.size + c + a] = 0; expect(landings(w, c, c, 12)).toEqual([]); expect(landing(view, solid, c, c)).toBe(null); expect(landing(view, solid, -5, 900)).toBe(null); });
  it('is the nearest street', () => { w.net[(c + 3) * w.size + c] = 1; w.net[(c + 7) * w.size + c] = 1; const L = landings(w, c, c, 12).filter(t => t.kind === 'street'); expect(L.map(t => t.y - c)).toEqual([3, 7]); expect(street(w, c, c + 3)).toBe(true); });
  it('is the pavement of a bridge too, where people walk', () => { w.net[(c + 3) * w.size + c] = 128 | 1; expect(street(w, c, c + 3)).toBe(true); });
  it('is not a motorway, a tunnel or the rails', () => { for (const v of [8, 2, 256 | 1, 128 | 2, 128 | 8, 64 | 8]) { w.net[(c + 3) * w.size + c] = v; expect(street(w, c, c + 3), v).toBe(false); } });
  it('is the pavement, looking along the street', () => { for (const [road, yaw] of [[5, Math.PI], [10, Math.PI / 2], [4, 0], [8, -Math.PI / 2]]) { const s = stand({ masks: () => ({ road }) }, 4, 6); expect(s.yaw).toBe(yaw); expect(Math.abs(axisAt(s.x - 4, s.z - 6, road))).toBeGreaterThan(.3); } });
});

describe('the small maps of cells', () => {
  let F;
  beforeEach(() => { F = { x0: 0, z0: 0, w: CELL, h: CELL, y: new Float32Array(CELL * CELL), b: new Uint8Array(CELL * CELL) }; });
  it('close a room nobody can enter', () => { for (let k = 8; k <= 20; k++) for (const [a, b] of [[k, 8], [k, 20], [8, k], [20, k]]) F.b[b * CELL + a] = 1; hollow(F); expect(F.b[14 * CELL + 14]).toBe(1); expect(F.b[2 * CELL + 2]).toBe(0); });
  it('climb steps one after the other and not a wall', () => { const flat = y => [0, y, 0, 1, y, 0, 0, y, 1]; lift([flat(.06), flat(.03), flat(.4)], F); expect(F.y[4 * CELL + 4]).toBeCloseTo(.06, 5); });
  it('are finer than a body', () => { expect(1 / CELL).toBeLessThan(BODY * 2); expect(HS).toBeGreaterThan(0); expect(WATER.SEA).toBe(1); });
});
