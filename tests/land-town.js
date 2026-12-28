// Towns and measures shared by the tests of the land that grows.
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/demo.js';
import { NET } from '../src/core/constants.js';

/** A demo town at rest: nobody pays, nothing burns. */
export function demo(size, seed, { year = 2015, disasters = false, ...o } = {}) { const g = Game.create({ size, seed, year, ...o }); buildDemoCity(g); g.state.sandbox = true; g.state.settings.disasters = disasters; g.runDays(5); return g; }
export const text = g => JSON.stringify(g.save());
export const copy = (g, frame) => Game.load(JSON.parse(text(g)), { frame });
export const links = g => g.state.neighbors.map(({ links: l }) => ['road', 'rail', 'wire', 'pipe'].map(k => (l[k] ? 1 : 0) + (l.trade?.[k] ? 2 : 0)).join('')).join(' ');
/** Drives a way out of every border, wherever the ground lets it through. Returns how many went. */
export function waysOut(g, sides = [0, 1, 2, 3]) {
  const { x0, y0, x1, y1 } = g.world, n = x1 - x0; let done = 0;
  for (const s of sides) for (const [tool, from] of [['road', 9], ['rail', 17], ['wire', 25], ['pipe', 33], ['highway', 41]]) for (let k = 0; k < 12; k++) {
    const u = (from + k * 5) % n, [a, b] = [[[x0 + u, y0 + 14], [x0 + u, y0]], [[x1 - 15, y0 + u], [x1 - 1, y0 + u]], [[x0 + u, y1 - 15], [x0 + u, y1 - 1]], [[x0 + 14, y0 + u], [x0, y0 + u]]][s];
    if (g.exec({ tool, x0: a[0], y0: a[1], x1: b[0], y1: b[1] }).ok) { done++; break; }
  }
  return done;
}
/** The ground as it is: rectangle, heights, water and trees. */
export const ground = ({ x0, y0, x1, y1, height, water, trees }) => ({ x0, y0, x1, y1, height: height.slice(), water: water.slice(), trees: trees.slice() });
/** Tiles and corners of an older ground that are not what they were. */
export function changed(w, was) {
  let bad = 0; const n = w.size;
  for (let y = was.y0; y <= was.y1; y++) for (let x = was.x0; x <= was.x1; x++) { const i = y * n + x; if (was.height[i + y] !== w.height[i + y] || x < was.x1 && y < was.y1 && (was.water[i] !== w.water[i] || was.trees[i] !== w.trees[i])) bad++; }
  return bad;
}
/** The first tile of a kind that is wholly free around, or null: searched along the rows of the land. */
export function find(g, test) { const w = g.world; for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) if (test(y * w.size + x, x, y)) return { x, y, i: y * w.size + x }; return null; }
export const WAYS = NET.ROAD | NET.RAIL | NET.HIGHWAY | NET.WIRE;
