// A whole town for the walk, as the page has it but without a card: the demo city with its real ground, streets, houses, gardens and trees.
import { Scene } from 'three';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { createUniforms } from '../src/render/materials.js';
import { Terrain } from '../src/render/terrain.js';
import { Networks } from '../src/render/networks.js';
import { Buildings } from '../src/render/buildings.js';
import { Grounds } from '../src/render/grounds.js';
import { Flora } from '../src/render/flora.js';
import { TIERS } from '../src/render/quality.js';

export function town({ seed = 5, size = 'small', year = 2000, build = true, open = 3 } = {}) {
  const game = Game.create({ seed, size, year, difficulty: 'normal', sandbox: true, terrain: {} }); if (build) buildDemoCity(game); const w = game.world, U = createUniforms(), scene = new Scene(); U.uOrg.value.set(w.ox ?? 0, w.oy ?? 0);
  const terrain = new Terrain(w, U, scene, true), net = new Networks(w, U, scene, terrain, true), flora = new Flora(w, U, scene); while (terrain.flush?.(1e9)) { /* all the ground */ } while (net.flush?.(1e9)) { /* all the streets */ }
  const buildings = new Buildings(w, U, scene, year), grounds = new Grounds(w, U, scene, terrain); while (grounds.busy) grounds.flush(1e9); for (const c of [...flora.dirty || []]) flora.build(c); for (const it of buildings.items.values()) { it.cut = 1000; }
  let around = w.buildings.values().next().value; const cars = [], view = { game, world: w, U, scene, terrain, net, flora, buildings, grounds, year, tier: 'high', w: 800, h: 600, cars, traffic: { cars, peds: [], list: cars, rides(out = []) { out.length = 0; for (const c of cars) out.push({ key: c, kind: c.kind, ...c.o, still: c.still }); return out; }, bits: () => 5, hidden: () => false }, sky: { wx: { rain: 0, snow: 0 }, density: 1 }, applyTier() { this.applied = (this.applied || 0) + 1; this.sky.density = TIERS.high.rain; }, movers: null, open, around };
  return view;
}
/** Triangles of a house in map coordinates that cross the height `up` above `y`, as flat segments: what a leg would hit, read from the model itself. */
export function cut(view, id, y) {
  const it = view.buildings.items.get(id), M = view.buildings.mesh, gi = it.m.g.find(k => k >= 0), q = M._geometryInfo[gi], P = M.geometry.attributes.position.array, I = M.geometry.index.array, c = Math.cos(it.rot), s = Math.sin(it.rot), out = [];
  for (let t = q.start; t < q.start + q.count; t += 3) { const T = [0, 1, 2].map(k => { const i = I[t + k] * 3, x = P[i] * it.sc[0], z = P[i + 2] * it.sc[2]; return [x * c + z * s + it.cx, P[i + 1] * it.sc[1] + it.y, -x * s + z * c + it.cz]; }), S = []; for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3]; if ((a[1] - y) * (b[1] - y) < 0) { const f = (y - a[1]) / (b[1] - a[1]); S.push([a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]); } } if (S.length === 2) out.push(S); } return out;
}
const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
export const cross = (a, b, [p, q]) => side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0;
export const random = (n = 7) => () => { n |= 0; n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
