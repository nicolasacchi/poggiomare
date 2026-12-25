// Shared setup of the modern-*.test.js files: a demo town with the contemporary city hung on it, wired or not.
import { registerModern, attach, isWired } from '../src/core/modern/attach.js';
import { Game } from '../src/core/game.js';
import { buildDemoCity, placeNear, wireTo } from '../src/core/scenarios.js';
registerModern();
export function town(year, { size = 'small', seed = 42, build = [], laws = [] } = {}) {
  const g = Game.create({ seed, size, year, terrain: {}, sandbox: true }); g.state.settings.disasters = false; buildDemoCity(g); const m = attach(g), n = g.world.size;
  build.forEach((t, k) => { const at = placeNear(g, t, Math.round(n / 2 + Math.cos(k * 2.4) * n * .2), Math.round(n / 2 + Math.sin(k * 2.4) * n * .2), n, { access: false }); if (at) wireTo(g, at, 40); });
  for (const o of laws) g.state.ordinances[o] = true; if (build.length) g.refreshUtilities(); m.settle(); return g;
}
export const wired = isWired(Game.create({ size: 'small', seed: 1 }));
/** Every text and number inside a value, to look for holes. */
export const holes = v => { const bad = []; const walk = (q, p) => { if (typeof q === 'number') { if (!Number.isFinite(q)) bad.push(p); } else if (typeof q === 'string') { if (/undefined|NaN|\[object|null|Infinity/.test(q)) bad.push(`${p}: ${q}`); } else if (q === undefined) bad.push(p + ' assente'); else if (q && typeof q === 'object') for (const k in q) walk(q[k], `${p}.${k}`); }; walk(v, ''); return bad; };
