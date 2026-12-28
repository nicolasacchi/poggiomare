// Where can I build this? Sites are ranked with the same measures the simulation will use, and each one is proven with a preview before it is offered.
import { NET, UNDER, WATER, HAZ } from '../core/constants.js';
import { BUILDINGS, TOOLS } from '../core/catalog.js';
import { SITE_WATER, turned } from '../core/commands.js';
import { touchesSea } from '../core/terrain.js';
import { conducts } from '../core/networks.js';
import { plantOutput } from '../core/sim/power.js';
import { pumpOutput } from '../core/sim/water.js';
import { defOf } from '../core/sim/shared.js';
import { TRAITS } from '../core/modern/definitions.js';
import { fmt } from '../core/sim/util.js';
import { SERVED, HEAT_REUSE, burdenOf } from './today.js';

const STREETS = NET.ROAD | NET.TRAM | NET.BIKE;
/** The columns and rows of the known land, both ends included. */
export const spanOf = w => ({ x0: w.x0, y0: w.y0, x1: w.x1 - 1, y1: w.y1 - 1 });
/** The tiles beside a tile, inside the land; -1 where it ends. */
export const beside = (w, i) => { const n = w.size, x = i % n, y = (i / n) | 0; return [x > w.x0 ? i - 1 : -1, x < w.x1 - 1 ? i + 1 : -1, y > w.y0 ? i - n : -1, y < w.y1 - 1 ? i + n : -1]; };
/** Tiles a side that one question looks at: on a wider land the town, or as much of it as fits around `c`, so that nobody waits for whoever asks. */
const LOOK = 1024;
/** The same world with borders no farther than that. */
export function quarter(w, c) {
  if (w.w <= LOOK && w.h <= LOOK) return w; const Q = Object.create(w), t = w.hull || w, cut = (a, b, lo, hi, m) => { a = Math.max(lo, a - 64); b = Math.min(hi, b + 64); if (m < a || m >= b) { a = Math.min(a, Math.max(lo, m - 64)); b = Math.max(b, Math.min(hi, m + 64)); } if (b - a > LOOK) { a = Math.max(a, Math.min(b - LOOK, Math.round(m) - LOOK / 2)); b = a + LOOK; } return [a, b]; };
  [Q.x0, Q.x1] = cut(t.x0, t.x1, w.x0, w.x1, c.x); [Q.y0, Q.y1] = cut(t.y0, t.y1, w.y0, w.y1, c.y); return Q;
}
const middleOf = ({ x0, y0, x1, y1 }) => ([x0, y0, x1, y1].every(Number.isFinite) ? { x: (x0 + x1) >> 1, y: (y0 + y1) >> 1 } : null);
/** Steps to the nearest tile that passes a test, by breadth over the whole land (4 directions). `found`: whether any does. Only the rows of the land are filled in. */
export function distances(w, test, through = () => true) {
  const n = w.size, d = new Int16Array(n * n).fill(-1, w.y0 * n, w.y1 * n), q = new Int32Array(w.tiles); let a = 0, b = 0;
  for (let y = w.y0; y < w.y1; y++) for (let i = y * n + w.x0, to = i + w.w; i < to; i++) if (test(i)) { d[i] = 0; q[b++] = i; }
  d.found = b > 0;
  while (a < b) { const i = q[a++]; for (const j of beside(w, i)) if (j >= 0 && d[j] < 0 && through(j)) { d[j] = d[i] + 1; q[b++] = j; } }
  return d;
}
/** Summed table: how many tiles of a rectangle, which must be inside r (the land, or the part looked at), pass a test. */
function table(w, test, r = spanOf(w)) { const n = w.size, S = n + 1, t = new Int32Array(S * S); for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) t[(y + 1) * S + x + 1] = (test(y * n + x) ? 1 : 0) + t[y * S + x + 1] + t[(y + 1) * S + x] - t[y * S + x]; return (x, y, w, h) => t[(y + h) * S + x + w] - t[y * S + x + w] - t[(y + h) * S + x] + t[y * S + x]; }

export const homesOf = game => { const out = []; for (const b of game.world.buildings.values()) if (b.people > 0 && !b.abandoned && (defOf(b.type)?.sector === 'R' || defOf(b.type)?.housing)) out.push(b); return out; };
/** The middle of the town, weighted by people; on an empty map the middle of the widest gentle land. */
export function centreOf(game) {
  const w = game.world, n = w.size, H = homesOf(game); if (H.length) { let x = 0, y = 0, t = 0; for (const b of H) { x += b.x * b.people; y += b.y * b.people; t += b.people; } return { x: Math.round(x / t), y: Math.round(y / t), of: 'centro abitato' }; }
  if (w.buildings.size) { let x = 0, y = 0; for (const b of w.buildings.values()) { x += b.x; y += b.y; } return { x: Math.round(x / w.buildings.size), y: Math.round(y / w.buildings.size), of: 'primi edifici' }; }
  const good = table(w, i => !w.water[i] && w.isFlat(i % n, (i / n) | 0)), k = Math.min(24, w.w >> 1, w.h >> 1), mx = w.x0 + w.w / 2, my = w.y0 + w.h / 2; let best = { x: mx | 0, y: my | 0 }, bs = -1; for (let y = w.y0; y + k <= w.y1; y += 2) for (let x = w.x0; x + k <= w.x1; x += 2) { const v = good(x, y, k, k) - Math.hypot(x + k / 2 - mx, y + k / 2 - my) * 0.8; if (v > bs) { bs = v; best = { x: x + (k >> 1), y: y + (k >> 1) }; } } return { ...best, of: 'terra più ampia e dolce' };
}
/** Contemporary services that work by distance: how far, and the map that tells who already has them. */
const NEAR = { m_exchange: 'fibre', m_mast: 'mobile', m_charge: 'charge', m_heat: null, m_locker: null, m_mobility: null, t_bus: 'transit', m_ebus: 'transit' };
/** People within reach of a point who are not yet served. */
export function thirstOf(game, type) {
  let d = BUILDINGS[type]; if (d && Object.hasOwn(NEAR, type)) d = NEAR[type] === 'transit' ? { ...d, field: game.world.transit } : { ...d, radius: (d.reach || 7) / 0.85, field: game.sim.modern?.fields?.[NEAR[type]] || null }; if (!d?.radius) return null; const w = game.world, n = w.size, layer = { health: 'health', school: 'education', college: null, culture: 'education', police: 'police', fire: 'fire' }[d.service];
  if (layer === undefined && !Object.hasOwn(NEAR, type)) return null; const same = [...w.buildings.values()].filter(b => b.type === type), H = homesOf(game).map(b => { let v = b.people; const twin = same.some(o => Math.hypot(o.x - b.x, o.y - b.y) <= d.radius * 0.85); if (d.field ? d.field[b.y * n + b.x] >= SERVED : false) v *= 0.03; else if (twin) v *= 0.15; else if (layer) v *= Math.max(0.1, 1 - w[layer][b.y * n + b.x] / 200); return { x: b.x, y: b.y, v }; });
  const cells = new Map(), memo = new Map(), r2 = (d.radius * 0.85) ** 2; for (const h of H) { const k = (h.y >> 2) * 4096 + (h.x >> 2), c = cells.get(k) || { x: 0, y: 0, v: 0, m: 0 }; c.x += h.x; c.y += h.y; c.m++; c.v += h.v; cells.set(k, c); }
  const C = [...cells.values()].map(c => ({ x: c.x / c.m, y: c.y / c.m, v: c.v })); // homes gathered in blocks of 4x4: close enough, and quick on a big town
  return (x, y) => { x |= 0; y |= 0; const k = (y >> 1) * 8192 + (x >> 1); let t = memo.get(k); if (t === undefined) { t = 0; for (const h of C) if ((h.x - x) ** 2 + (h.y - y) ** 2 <= r2) t += h.v; memo.set(k, t); } return t; };
}

const nearHomes = (w, H) => { const set = new Set(H.map(b => b.y * w.size + b.x)); return distances(w, i => set.has(i)); };

/** A rectangle that somebody asked for, cut to the land. */
const within = (w, { x0, y0, x1, y1 }) => { const L = spanOf(w); return { x0: Math.max(L.x0, x0 ?? L.x0), y0: Math.max(L.y0, y0 ?? L.y0), x1: Math.min(L.x1, x1 ?? L.x1), y1: Math.min(L.y1, y1 ?? L.y1) }; };

/** On a land that has grown, whoever does not say where is shown the places around the town or around `near`; the country beyond is searched only when those give nothing. */
function around(w, near, { x0, y0, x1, y1 }) {
  if (!w.grown || [x0, y0, x1, y1].some(v => v !== undefined)) return null; const t = near ? { x0: near.x, y0: near.y, x1: near.x + 1, y1: near.y + 1 } : w.town || { x0: w.ox, y0: w.oy, x1: w.ox + w.first, y1: w.oy + w.first }, far = near ? 40 : 24;
  return within(w, { x0: t.x0 - far, y0: t.y0 - far, x1: t.x1 - 1 + far, y1: t.y1 - 1 + far });
}

export function sitesFor(game, tool, { near, limit = 5, max_cost, ...region } = {}) {
  const box = around(game.world, near, region); if (box) { const r = sitesFor(game, tool, { near, limit, max_cost, ...box }); if (r.sites.length) return r; }
  const w = quarter(game.world, near || middleOf(region) || centreOf(game)), n = w.size, def = BUILDINGS[TOOLS[tool].building], wet = SITE_WATER[def.terrain] || 0, R = within(w, region);
  const taken = table(w, i => w.bld[i] || w.net[i] & ~NET.WIRE || (wet ? w.water[i] !== wet : w.water[i]) || (w.hazard[i] && w.hazard[i] !== HAZ.RUBBLE), R), slope = table(w, i => !w.isFlat(i % n, (i / n) | 0), R), zoned = table(w, i => w.zone[i], R);
  const road = distances(w, i => w.net[i] & STREETS), grid = distances(w, i => conducts(w, i)), c = near || centreOf(game), need = thirstOf(game, def.id), pipes = def.water > 0 || def.storage ? distances(w, i => w.under[i] & UNDER.PIPE) : null, dirty = def.pollution > 0 || def.landValue < (def.modern ? -6 : -8), homes = dirty ? nearHomes(w, homesOf(game)) : null, town = w.buildings.size > 0, roads = road.found;
  // a hall of machines wants cables and a pipe; a house of heat wants a hall of machines not far away
  const M = game.sim.modern, data = !!TRAITS[def.id]?.compute, fibre = data ? M?.fields?.fibre : null, drain = def.water <= -10 ? distances(w, i => w.under[i] & UNDER.PIPE) : null, halls = def.id === 'm_heat' ? [...w.buildings.values()].filter(b => TRAITS[b.type]?.compute) : [], hall = (x, y) => halls.some(b => Math.hypot(b.x + b.w / 2 - x - def.w / 2, b.y + b.h / 2 - y - def.h / 2) <= HEAT_REUSE);
  const fresh = def.cat === 'water' && def.water > 0 && !wet, list = [];
  for (const d of def.w === def.h ? [def] : [def, turned(def)]) for (let y = R.y0; y + d.h - 1 <= R.y1; y++) for (let x = R.x0; x + d.w - 1 <= R.x1; x++) {
    if (taken(x, y, d.w, d.h)) continue; if (def.terrain === 'coast' && !touchesSea(j => w.water[j], n, x, y, d.w, d.h)) continue; if (def.terrain === 'waterfall' && w.isFlat(x, y)) continue;
    let rd = 99, gd = 99; for (let b = y; b < y + d.h; b++) for (let a = x; a < x + d.w; a++) { const i = b * n + a; if (road[i] >= 0) rd = Math.min(rd, road[i]); if (grid[i] >= 0) gd = Math.min(gd, grid[i]); }
    const far = Math.hypot(x + d.w / 2 - c.x, y + d.h / 2 - c.y); let v = -far * (near ? 1.5 : 0.35) - (wet ? 0 : slope(x, y, d.w, d.h) * 2) - zoned(x, y, d.w, d.h) * 1.5;
    if (roads) v -= rd <= 3 ? 0 : (rd - 3) * 2.5 + 12; if (town && def.power) v -= Math.max(0, gd - 1) * 1.2; if (need) v += Math.min(60, need(x + d.w / 2, y + d.h / 2) / 40);
    if (dirty) { const close = homes[y * n + x]; if (close >= 0 && close < 16) v -= (16 - close) * 3; }
    if (fresh) { let k = 0; for (let b = y - 1; b <= y + d.h; b++) for (let a = x - 1; a <= x + d.w; a++) if (w.inb(a, b) && w.water[b * n + a] === WATER.FRESH) k++; v += Math.min(3, k) * 14 - Math.max(0, w.minH(x, y) - w.seaLevel) * 1.5; }
    if (pipes && pipes[y * n + x] > 1) v -= Math.min(20, pipes[y * n + x]) * 0.8; if (def.id === 'pp_wind' || def.id === 'w_fog') v += (w.minH(x, y) - w.seaLevel) * 3; if (def.landValue > 0 && !need) v += w.density[y * n + x] / 12;
    if (fibre && fibre[y * n + x] < SERVED) v -= 30; if (drain) v -= drain[y * n + x] < 0 ? 0 : Math.max(0, drain[y * n + x] - 3) * 1.2; if (halls.length && hall(x, y)) v += 25;
    list.push([v, x, y, d, rd, gd]);
  }
  list.sort((p, q) => q[0] - p[0] || p[2] - q[2] || p[1] - q[1]);
  const out = [], gap = Math.max(def.w, def.h) + 2; let tries = 0, error = null;
  for (const [, x, y, d, rd, gd] of list) {
    if (out.length >= limit || tries >= 260) break; if (out.some(o => Math.max(Math.abs(o.x0 - x), Math.abs(o.y0 - y)) < gap)) continue; tries++;
    const turn = d !== def, p = game.preview({ tool, x0: x, y0: y, turn }), dear = !p.ok && /^Fondi insufficienti/.test(p.error || ''); if (!p.ok && !dear) { error ??= p.error; if (/Disponibile|lodi|Lodi|esiste/.test(p.error)) break; continue; } if (max_cost !== undefined && p.cost > max_cost) continue;
    const o = { x0: x, y0: y, turn, w: d.w, h: d.h, cost: p.cost, road_distance: rd > 90 ? null : rd, grid_distance: gd > 90 ? null : gd, ...(dear ? { affordable: false } : {}) }; if (p.warning) o.warning = p.warning; if (def.power) o.power_joined = gd <= 1; if (need) o.people_reached = Math.round(need(x + d.w / 2, y + d.h / 2));
    const twin = { ...defOf(def.id) }, b = { type: def.id, x, y, w: d.w, h: d.h, powered: true, builtDay: game.state.totalDays, level: 1 }; if (def.power > 0) o.expected_mw = Math.round(def.cat === 'waste' ? def.power : plantOutput(game.sim, b, twin)); if (def.water > 0) o.expected_water = Math.round(pumpOutput(game.sim, b, twin)); if (pipes && pipes[y * n + x] >= 0) o.pipe_distance = pipes[y * n + x]; if (drain) o.water_joined = drain[y * n + x] >= 0 && drain[y * n + x] <= 3; if (fibre) o.fibre = fibre[y * n + x] >= SERVED; if (def.id === 'm_heat') o.reuses_data_heat = hall(x, y);
    out.push(o);
  }
  return { tool, name: def.name, footprint: [def.w, def.h], price: def.cost, sites: out, candidates: list.length, ...(out.some(o => o.affordable === false) ? { note: `In cassa ci sono ${fmt(game.state.funds)} fiorini: questi posti vanno bene, ma prima servono i soldi.` } : {}), ...(burdenOf(game, tool).length && out.length ? { needs: burdenOf(game, tool) } : {}), ...(out.length ? {} : { why_none: error || (list.length ? 'Nessun posto entro il costo richiesto.' : 'Nessuno spazio libero adatto in questa regione.') }) };
}

/** Free rectangles for a new quarter, gentle and close to a street. */
export function areasFor(game, { w: W, h: H, near, limit = 5, ...region }) {
  const box = around(game.world, near, region); if (box) { const r = areasFor(game, { w: W, h: H, near, limit, ...box }); if (r.sites.length) return r; }
  const w = quarter(game.world, near || middleOf(region) || centreOf(game)), n = w.size, R = within(w, region), taken = table(w, i => w.bld[i] || w.zone[i] || w.water[i] || w.net[i] & ~NET.WIRE || (w.hazard[i] && w.hazard[i] !== HAZ.RUBBLE), R), steep = table(w, i => { const x = i % n, y = (i / n) | 0; return w.maxH(x, y) - w.minH(x, y) > 1; }, R), slope = table(w, i => !w.isFlat(i % n, (i / n) | 0), R);
  const road = distances(w, i => w.net[i] & STREETS), c = near || centreOf(game), far = table(w, i => road[i] < 0 || road[i] > 3, R), roads = road.found, list = [];
  for (let y = R.y0; y + H - 1 <= R.y1; y++) for (let x = R.x0; x + W - 1 <= R.x1; x++) {
    if (taken(x, y, W, H)) continue; let rd = 99; for (const [a, b] of [[x, y], [x + W - 1, y], [x, y + H - 1], [x + W - 1, y + H - 1], [x + (W >> 1), y], [x + (W >> 1), y + H - 1], [x, y + (H >> 1)], [x + W - 1, y + (H >> 1)]]) { const v = road[b * n + a]; if (v >= 0) rd = Math.min(rd, v); }
    list.push([-Math.hypot(x + W / 2 - c.x, y + H / 2 - c.y) * (near ? 1.5 : 0.5) - slope(x, y, W, H) * 0.5 - steep(x, y, W, H) * 3 - (roads ? Math.max(0, rd - 1) * 2 : 0), x, y, rd]);
  }
  list.sort((p, q) => q[0] - p[0] || p[2] - q[2] || p[1] - q[1]); const out = []; for (const [, x, y, rd] of list) { if (out.length >= limit) break; if (out.some(o => x < o.x1 + 1 && x + W > o.x0 && y < o.y1 + 1 && y + H > o.y0)) continue; out.push({ x0: x, y0: y, x1: x + W - 1, y1: y + H - 1, sloping_tiles: slope(x, y, W, H), steep_tiles: steep(x, y, W, H), road_distance: rd > 90 ? null : rd, ...(rd <= 3 && far(x, y, W, H) ? { beyond_road_reach: far(x, y, W, H) } : {}), pollution: Math.round(w.pollution[(y + (H >> 1)) * n + x + (W >> 1)] / 2.55) }); }
  return { area: [W, H], sites: out, candidates: list.length, ...(out.length ? {} : { why_none: 'Nessun rettangolo libero di questa misura: provane uno più piccolo.' }) };
}
