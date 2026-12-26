// The six beginnings: each era opens on a small lived-in place, laid with ordinary commands, that tells its premise. Words and years live in constants.js.
import { ERAS, NET, WATER } from './constants.js';
import { buildingDef } from './catalog.js';
import { buildTown, placeNear, wireTo, nextToRoad, mend } from './planner.js';
import { hash2 } from './rng.js';

export const eraOf = id => ERAS.find(e => e.id === id) || null;
/** The era a free year belongs to: used by the title screen to describe a chosen year. */
export const eraAt = year => ERAS.reduce((a, e) => (e.year <= year ? e : a), ERAS[0]);

const START = {
  lampare:    { town: { blocks: 2, plant: 'pp_oil', services: [], level: 1.2, crowd: .8, share: .55 }, extra: ['t_ferry', 'p_garden'] },
  mareggiata: { town: { blocks: 3, plant: 'pp_oil', plants: 2, services: ['s_clinic'], level: 1.4, crowd: .85, share: .7 }, wounds: 26, gift: 6000 },
  litoranea:  { town: { blocks: 3, plant: 'pp_oil', plants: 2, services: ['s_school', 's_clinic'], mixed: true, level: 1.8, crowd: .8, share: .6 }, extra: ['p_beach', 'pp_wind'], exit: true },
  riscoperta: { town: { blocks: 3, plant: 'pp_solar', plants: 2, services: ['s_museum', 's_clinic'], industry: 1, level: 2, crowd: .6, share: .62 }, extra: ['pp_wave'], idle: true, exit: true },
  ritorno:    { town: { blocks: 2, plant: 'pp_solar', plants: 2, services: ['s_clinic', 's_school'], level: 2.4, crowd: .7, share: .5 }, extra: ['pp_tidal'] },
  quieto:     { town: { blocks: 3, plant: 'pp_deep', services: ['s_library', 's_clinic'], dense: .3, level: 2.4, crowd: .7, share: .42 }, extra: ['g_reuse', 'p_big'], tram: true, woods: true },
};
/** Sets the small starting situation of an era. The town is part of the premise: it costs nothing and cannot be undone. */
export function settle(game, id) {
  const S = START[id], s = game.state, w = game.world, n = w.size; if (!S) return;
  const free = s.sandbox; s.sandbox = true;
  buildTown(game, S.town);
  const all = [...w.buildings.values()], cx = Math.round(all.reduce((t, b) => t + b.x, 0) / Math.max(1, all.length)), cy = Math.round(all.reduce((t, b) => t + b.y, 0) / Math.max(1, all.length));
  for (const t of S.extra || []) { const d = buildingDef(t), at = placeNear(game, t, cx, cy, n, { access: false }); if (!at) continue; if (d.power) wireTo(game, at, 70); if (d.cat !== 'power') street(game, at); }
  if (S.wounds) seaDamage(game, S.wounds);
  if (S.idle) for (const b of w.buildings.values()) if (b.type[0] === 'I' && hash2(b.x, b.y, 61) < .75) game.changeBuilding(b, { abandoned: true, people: 0, why: 'market' });
  if (S.tram) for (let x = 0; x < n; x++) if (w.net[cyRow(w, cx, cy) * n + x] & NET.ROAD) game.exec({ tool: 'tram', x0: x, y0: cyRow(w, cx, cy) });
  if (S.woods) for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; if (Math.hypot(x - cx, y - cy) < 20 && !w.bld[i] && !w.net[i] && !w.zone[i] && !w.water[i] && hash2(x, y, 63) < .3) game.exec({ tool: 'tree', x0: x, y0: y, radius: 0 }); }
  if (S.exit) leave(game, cx, cy);
  mend(game, 200);                                               // razed lots and new streets may have cut a line: nobody starts in the dark
  s.sandbox = free; if (S.gift && !free) s.funds += S.gift;
}
/** The street row closest to the middle of town. */
function cyRow(w, cx, cy) { const n = w.size; let best = cy, bc = -1; for (let y = Math.max(0, cy - 7); y <= Math.min(n - 1, cy + 7); y++) { let c = 0; for (let x = Math.max(0, cx - 12); x < Math.min(n, cx + 12); x++) if (w.net[y * n + x] & NET.ROAD) c++; if (c > bc) { bc = c; best = y; } } return best; }
/** The shortest street from a building to the town. */
export function street(game, at) {
  const w = game.world, n = w.size, b = w.buildingAt(at.x, at.y); if (!b || nextToRoad(w, b.x, b.y, b.w, b.h)) return; const roads = [];
  for (let i = 0; i < n * n; i++) if (w.net[i] & NET.ROAD) roads.push([Math.hypot(i % n - b.x, ((i / n) | 0) - b.y), i % n, (i / n) | 0]);
  roads.sort((p, q) => p[0] - q[0]);
  const rim = []; for (let k = 0; k < b.w; k++) rim.push([b.x + k, b.y - 1], [b.x + k, b.y + b.h]); for (let k = 0; k < b.h; k++) rim.push([b.x - 1, b.y + k], [b.x + b.w, b.y + k]);
  for (const [, x, y] of roads.slice(0, 10)) for (const [u, v] of rim) if (w.inb(u, v) && !w.water[v * n + u] && !w.bld[v * n + u] && game.exec({ tool: 'road', x0: x, y0: y, x1: u, y1: v }).ok) return;
}
/** The night of the big waves: what stood nearest to the sea is rubble now. */
function seaDamage(game, count) {
  const w = game.world, n = w.size, sea = []; for (let i = 0; i < n * n; i++) if (w.water[i] === WATER.SEA) sea.push(i);
  const far = b => { let d = 1e9; for (let k = 0; k < sea.length; k += 3) d = Math.min(d, Math.hypot(sea[k] % n - b.x, ((sea[k] / n) | 0) - b.y)); return d + hash2(b.x, b.y, 65) * 5; };
  const homes = [...w.buildings.values()].filter(b => buildingDef(b.type).cat === 'grow').map(b => [far(b), b]).sort((p, q) => p[0] - q[0]).slice(0, count);
  for (const [, b] of homes) game.removeBuilding(b.id, { rubble: true });
}
/** A road to the nearest border: trade and visitors can already get in. */
function leave(game, cx, cy) {
  const w = game.world, n = w.size, ends = []; for (let i = 0; i < n * n; i++) if (w.net[i] & NET.ROAD) { const x = i % n, y = (i / n) | 0; ends.push([y, x, y, x, 0], [n - 1 - x, x, y, n - 1, y], [n - 1 - y, x, y, x, n - 1], [x, x, y, 0, y]); }
  ends.sort((p, q) => p[0] - q[0]); for (const [, x0, y0, x1, y1] of ends.slice(0, 60)) if (game.exec({ tool: 'road', x0, y0, x1, y1 }).ok) return true;
  return false;
}
