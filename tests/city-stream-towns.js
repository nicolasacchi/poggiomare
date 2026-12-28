// Towns that keep changing, for the tests of the stream (not a test itself): works, demolitions, land that grows, troubles and one great work, always the same for a given seed.
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/demo.js';
import { GREAT } from '../src/core/great.js';
import { BUILDINGS, TOOLS } from '../src/core/catalog.js';
import { fromServer } from '../src/net/city-protocol.js';

/** What the other side reads. */
export const wire = m => { const r = fromServer(JSON.stringify(m)); if (!r.ok) throw new Error(r.why); return r.m; };
export const dice = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const grow = (g, side) => g.horizon.grow(side);
export function town({ size = 'small', year = 2030, frame, seed = 5, sides = [], coast = 'S' } = {}) {
  let g = Game.create({ size, seed, year, terrain: { coast } }); buildDemoCity(g); g.state.sandbox = true; g.runDays(2); if (frame) g = Game.widen(g, frame); for (const s of sides) grow(g, s); return g;
}
const SMALL = ['b_p_garden', 'b_p_plaza', 'b_s_school', 'b_s_police', 'b_s_fire', 'b_s_clinic'].filter(t => TOOLS[t]);
/** One command somebody might give, in names. */
export function whim(land, r) {
  const x = land.x0 + (r() * (land.w - 12) | 0), y = land.y0 + (r() * (land.h - 12) | 0), k = r() * 9 | 0, n = 2 + (r() * 7 | 0), pick = l => l[r() * l.length | 0];
  if (k < 2) return { tool: 'road', x0: x, y0: y, x1: x + n, y1: y }; if (k < 4) return { tool: pick(['z_rl', 'z_cl', 'z_il', 'z_rh']), x0: x, y0: y, x1: x + 3, y1: y + 3 }; if (k === 4) return { tool: 'bulldoze', x0: x, y0: y, x1: x + 1, y1: y + 1 };
  if (k === 5) return { tool: 'tree', x0: x, y0: y, x1: x + 3, y1: y + 2 }; if (k === 6) return { tool: pick(SMALL), x0: x, y0: y }; if (k === 7) return { tool: 'sign', x0: x, y0: y, text: `Località ${x + 100}` }; return { tool: 'pipe', x0: x, y0: y, x1: x, y1: y + n };
}
export const place = (g, c) => { const { ox, oy } = g.world, o = { ...c, x0: c.x0 + ox, y0: c.y0 + oy }; if (c.x1 !== undefined) { o.x1 += ox; o.y1 += oy; } return o; };
/** Begins a great work wherever one fits, after pulling down those the town already has. */
export function greatWork(g) {
  const w = g.world; g.state.honours.merits = 99; for (const id in GREAT) if (!g.state.unlocked.includes(id)) g.state.unlocked.push(id);
  for (const b of [...w.buildings.values()]) if (b.type.startsWith('gw_')) g.exec({ tool: 'bulldoze', x0: b.x, y0: b.y, x1: b.x + b.w - 1, y1: b.y + b.h - 1 });
  for (const id in GREAT) { const d = BUILDINGS[id]; for (let y = w.y0 + 1; y < w.y1 - d.h; y++) for (let x = w.x0 + 1; x < w.x1 - d.w; x++) if (!w.bld[y * w.size + x] && g.exec({ tool: `b_${id}`, x0: x, y0: y }).ok) return id; } return null;
}
