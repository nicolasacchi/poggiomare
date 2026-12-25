// Shared setup for the world/command tests (agent A).
import { Game } from '../src/core/game.js';
import { World } from '../src/core/world.js';
import { NET, WATER } from '../src/core/constants.js';
import { slopesValid, spanOf } from '../src/core/terrain.js';
import { buildingDef, fitsLot, TOOLS } from '../src/core/catalog.js';
import { RNG } from '../src/core/rng.js';

/** A game on hand-made flat ground (height 5, sea level 4), sandbox off, no random disasters. */
export function flatGame({ size = 'small', year = 2000, funds = 1e6, sandbox = false } = {}) {
  const g = Game.create({ size, year, seed: 3, sandbox, terrain: { hills: 0, water: 0, trees: 0, coast: false, river: false } });
  g.world.height.fill(5); g.world.water.fill(0); g.world.trees.fill(0);
  g.state.funds = funds; g.state.settings.disasters = false;
  return g;
}
export function naturalGame(seed, opts = {}) {
  const g = Game.create({ size: 'small', year: 2060, seed, terrain: { hills: 0.7, water: 0.6, trees: 0.6, coast: true, river: 2 }, ...opts });
  g.state.funds = 1e7; g.state.population = 200000; g.state.settings.disasters = false;
  return g;
}
/** Sea on columns x >= from, with a proper beach. */
export function addSea(g, from) {
  const w = g.world, n = w.size;
  for (let y = 0; y <= n; y++) for (let x = from; x <= n; x++) w.height[y * (n + 1) + x] = x === from ? 4 : Math.max(2, 4 - (x - from));
  for (let y = 0; y < n; y++) for (let x = from; x < n; x++) w.water[y * n + x] = WATER.SEA;
}
export function addRiver(g, x0, x1) { const w = g.world, n = w.size; for (let y = 0; y < n; y++) for (let x = x0; x <= x1; x++) w.water[y * n + x] = WATER.FRESH; }
/** Ridge along y: heights rise from x=a to x=a+h, plateau, and come down again. */
export function addRidge(g, a, h, plateau) {
  const w = g.world, n = w.size, b = a + h + plateau;
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) w.height[y * (n + 1) + x] = 5 + Math.max(0, Math.min(h, x - a, b + h - x));
}
/** Everything that must be restored by undo, as comparable plain data. */
export function snapshot(g) {
  const w = g.world, o = { nextId: w.nextId, signs: JSON.stringify(w.signs), funds: Math.round(g.state.funds * 100) / 100, budget: JSON.stringify(g.state.budget.ytd), rng: g.rng.getState().join() };
  for (const l of ['height', 'water', 'trees', 'zone', 'bld', 'net', 'under', 'hazard', 'hazardT']) o[l] = Buffer.from(w[l].buffer).toString('base64');
  o.buildings = JSON.stringify([...w.buildings.values()].map(({ powered, watered, output, stored, ...b }) => b));
  return o;
}
/** Structural consistency of the whole map; returns a description of the first problem or null. */
export function inconsistency(w) {
  const n = w.size;
  if (!(w instanceof World)) return 'not a world';
  if (!slopesValid(w)) return 'slope invariant broken';
  const seen = new Int32Array(n * n);
  for (const [id, b] of w.buildings) {
    const d = buildingDef(b.type);
    if (id !== b.id || b.id >= w.nextId) return `bad id ${id}`;
    if (!fitsLot(d, b.w, b.h)) return `building ${b.type} on a ${b.w}x${b.h} lot`;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { if (!w.inb(x, y) || w.bld[y * n + x] !== id) return `building ${b.type} not on its tiles`; seen[y * n + x] = id; }
  }
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = (i / n) | 0, v = w.net[i];
    if (w.bld[i] !== seen[i]) return `ghost building at ${x},${y}`;
    if (w.bld[i] && v) return `net under building at ${x},${y}`;
    if (v && w.water[i] && !(v & NET.BRIDGE)) return `net on water at ${x},${y}`;
    if (w.water[i] === WATER.SEA && w.maxH(x, y) > w.seaLevel) return `sea on dry land at ${x},${y}`;
    if (w.water[i] && w.trees[i]) return `trees in water at ${x},${y}`;
    if (w.water[i] && w.zone[i]) return `zone in water at ${x},${y}`;
    if (v & NET.RAIL && !(v & (NET.BRIDGE | NET.TUNNEL)) && w.maxH(x, y) - w.minH(x, y) > 1) return `rail on a cliff at ${x},${y}`;
    if (v & (NET.BRIDGE | NET.TUNNEL) && !spanOf(j => w.net[j], n, x, y)) return `broken span at ${x},${y}`;
  }
  return null;
}
const IDS = Object.keys(TOOLS);
/** Random but frequently sensible commands covering every tool. */
export function randomCommand(rng, n, only = IDS) {
  const tool = rng.pick(only), t = TOOLS[tool], x0 = rng.int(n), y0 = rng.int(n), c = { tool, x0, y0 };
  if (t.mode === 'line') { const l = rng.int(1, 14); if (rng.chance(0.5)) { c.x1 = x0 + rng.int(-l, l); c.y1 = y0; } else { c.x1 = x0 + rng.int(-l, l); c.y1 = y0 + rng.int(-l, l); } if (rng.chance(0.15)) c.points = [[x0, y0], [x0 + 3, y0 + 1], [x0 + 5, y0 + 6]]; }
  if (t.mode === 'rect') { c.x1 = x0 + rng.int(-6, 6); c.y1 = y0 + rng.int(-6, 6); if (tool === 'bulldoze' && rng.chance(0.2)) c.layer = 'under'; }
  if (t.mode === 'brush') { c.radius = rng.int(4); if (rng.chance(0.3)) { c.x1 = x0 + rng.int(-5, 5); c.y1 = y0 + rng.int(-5, 5); } }
  if (tool === 'sign') c.text = rng.pick(['Mercato', 'Belvedere', '']);
  if (rng.chance(0.02)) c.x0 = rng.pick([-3, n + 2, 1.5, NaN]);
  return c;
}
/** Price of one tile, or of one building, as the catalogue has it. */
export const price = id => TOOLS[id].cost;
export { Game, RNG };
