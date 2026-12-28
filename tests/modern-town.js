// Shared setup of the modern-*.test.js files: a demo town of the year that is asked for.
import { Game } from '../src/core/game.js';
import { buildDemoCity, placeNear, wireTo } from '../src/core/scenarios.js';
export function town(year, { size = 'small', seed = 42, build = [], laws = [] } = {}) {
  const g = Game.create({ seed, size, year, terrain: {}, sandbox: true }); g.state.settings.disasters = false; buildDemoCity(g); const m = g.sim.modern, n = g.world.size;
  build.forEach((t, k) => { const at = placeNear(g, t, Math.round(n / 2 + Math.cos(k * 2.4) * n * .2), Math.round(n / 2 + Math.sin(k * 2.4) * n * .2), n, { access: false }); if (at) wireTo(g, at, 40); });
  for (const o of laws) g.state.ordinances[o] = true; if (build.length) g.refreshUtilities(); m.settle(); return g;
}
/** Every text and number inside a value, to look for holes. */
export const holes = v => { const bad = []; const walk = (q, p) => { if (typeof q === 'number') { if (!Number.isFinite(q)) bad.push(p); } else if (typeof q === 'string') { if (/undefined|NaN|\[object|null|Infinity/.test(q)) bad.push(`${p}: ${q}`); } else if (q === undefined) bad.push(p + ' assente'); else if (q && typeof q === 'object') for (const k in q) walk(q[k], `${p}.${k}`); }; walk(v, ''); return bad; };
