// Town planner: finds sites and lays out inhabited towns with ordinary commands. Used by scenarios, demo city and headless mayors.
import { NET, UNDER, WATER, ZONE, DIRS } from './constants.js';
import { BUILDINGS, buildingDef, GROW } from './catalog.js';
import { turned, facesSea, seaFront, SITE_WATER } from './commands.js';
import { labelPower } from './networks.js';
import { hash2 } from './rng.js';
import { NEWCOMER_AGES } from './sim/state.js';

/** Finds the squarest patch of dry, mostly flat land; score favours the coast a little. */
export function findSite(world, w, h, { margin = 2, near = null } = {}) {
  const n = world.size, good = new Int32Array((n + 1) * (n + 1)), S = n + 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, wat = world.water[i];
    const v = wat ? -6 : world.net[i] || world.bld[i] ? -8 : world.isFlat(x, y) ? 1 : -1;
    good[(y + 1) * S + x + 1] = v + good[y * S + x + 1] + good[(y + 1) * S + x] - good[y * S + x];
  }
  let best = null, bs = -Infinity;
  for (let y = margin; y + h <= n - margin; y++) for (let x = margin; x + w <= n - margin; x++) {
    const v = good[(y + h) * S + x + w] - good[y * S + x + w] - good[(y + h) * S + x] + good[y * S + x];
    const cx = near ? near.x : n / 2, cy = near ? near.y : n / 2, sc = v - Math.hypot(x + w / 2 - cx, y + h / 2 - cy) * (near ? w * 0.12 : w * 0.05);
    if (sc > bs) { bs = sc; best = { x, y, score: v / (w * h) }; }
  }
  return best;
}
/** Tries to place a building as close as possible to a point, at least `gap` tiles from its twins; returns the anchor or null. */
export const placeNear = (...a) => finish(placeNearSteps(...a));
export function* placeNearSteps(game, type, cx, cy, maxR = 30, { access = true, gap = 0 } = {}) {
  const both = [BUILDINGS[type], turned(BUILDINGS[type])], base = both[0], w = game.world, n = w.size, same = gap ? [...w.buildings.values()].filter(b => b.type === type) : [];
  // on the shore a place where the whole front looks at the sea is worth a walk; failing that, any stretch of coast
  const long = Math.max(base.w, base.h), coast = base.terrain === 'coast' && base.w !== base.h;
  for (const whole of coast ? [true, false] : [false]) for (let r = 0, seen = 0; r <= (whole ? Math.min(maxR, 30) : maxR); r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if ((++seen & 511) === 0) yield;
    if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r || x < 0 || y < 0) continue;
    if (same.some(b => Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) < gap)) continue;
    for (const def of base.w === base.h ? [base] : facesSea(w, base, x, y) ? both.toReversed() : both) {
    if (x + def.w > n || y + def.h > n) continue;
    let ok = true;
    for (let yy = y; yy < y + def.h && ok; yy++) for (let xx = x; xx < x + def.w && ok; xx++) { const i = yy * n + xx; ok = !w.bld[i] && w.zone[i] < ZONE.PORT && !(w.net[i] & ~NET.WIRE) && w.water[i] === (SITE_WATER[def.terrain] || 0); }
    if (!ok || (def.terrain === 'coast' && !byTheSea(w, x, y, def.w, def.h)) || (whole && seaFront(w, x, y, def.w, def.h) < long - 1) || (access && !nextToRoad(w, x, y, def.w, def.h))) continue;
    if (game.exec({ tool: 'b_' + type, x0: x, y0: y, turn: def !== base }).ok) return { x, y, w: def.w, h: def.h };
    }
  }
  return null;
}
function byTheSea(w, x, y, dw, dh) {
  for (let yy = Math.max(0, y - 1); yy <= Math.min(w.size - 1, y + dh); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w.size - 1, x + dw); xx++) if (w.water[yy * w.size + xx] === WATER.SEA) return true;
  return false;
}
export function nextToRoad(w, x, y, dw, dh) {
  for (let k = 0; k < dw; k++) for (const yy of [y - 1, y + dh]) if (w.inb(x + k, yy) && w.net[yy * w.size + x + k] & NET.ROAD) return true;
  for (let k = 0; k < dh; k++) for (const xx of [x - 1, x + dw]) if (w.inb(xx, y + k) && w.net[(y + k) * w.size + xx] & NET.ROAD) return true;
  return false;
}
/** Shortest wire run (over dry, unbuilt ground) from a tile set to the live grid, laid with ordinary commands. */
export function wireTo(game, from, limit = 60) {
  const w = game.world, n = w.size, prev = new Int32Array(n * n).fill(-2), q = [];
  const def = w.buildings.get(w.bld[from.y * n + from.x]); if (def) from = def;
  for (let y = from.y; y < from.y + (def?.h || 1); y++) for (let x = from.x; x < from.x + (def?.w || 1); x++) { prev[y * n + x] = -1; q.push(y * n + x); }
  // the grid worth joining is the biggest connected one
  const grid = labelPower(w), mine = grid.label[from.y * n + from.x];
  let main = 0; for (let k = 1; k <= grid.count; k++) if (grid.sizes[k] > (grid.sizes[main] || 0)) main = k;
  if (!main || main === mine) return true;
  const live = i => grid.label[i] === main;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % n, y = (i / n) | 0;
    if (live(i)) {
      const path = []; for (let j = prev[i]; j >= 0 && prev[j] !== -1; j = prev[j]) path.push([j % n, (j / n) | 0]);
      if (path.length > limit) return false;
      if (!path.length) return true;
      return path.length === 1 ? game.exec({ tool: 'wire', x0: path[0][0], y0: path[0][1] }).ok : game.exec({ tool: 'wire', points: path }).ok;
    }
    for (const [dx, dy] of DIRS) {
      const X = x + dx, Y = y + dy, j = Y * n + X;
      if (!w.inb(X, Y) || prev[j] !== -2 || w.water[j] || w.hazard[j]) continue;
      if (!crossable(w, X, Y, dx, dy) || (w.net[i] & OTHER && prev[i] >= 0 && j - i !== i - prev[i])) continue;
      prev[j] = i; q.push(j);
    }
  }
  return false;
}
/** Wires the empty tiles on the two middle lines of a block, so that power crosses it whatever stands there. */
export function spine(game, X, Y, L) {
  const w = game.world, n = w.size;
  for (let k = 1; k < L; k++) for (const [x, y] of [[X + k, Y + 3], [X + 3, Y + k]]) { const i = y * n + x; if (w.inb(x, y) && !w.bld[i] && !w.zone[i] && !w.net[i] && !w.water[i]) game.exec({ tool: 'wire', x0: x, y0: y }); }
}
/** A line may cross one street, railway or highway, straight and at a right angle; not a ramp, a bridge or a junction. */
const WAYS = [NET.ROAD | NET.TRAM | NET.BIKE, NET.RAIL, NET.HIGHWAY], OTHER = WAYS[0] | WAYS[1] | WAYS[2];
function crossable(w, x, y, dx, dy) {
  const n = w.size, v = w.net[y * n + x]; if (v & (NET.RAMP | NET.BRIDGE | NET.TUNNEL)) return false;
  const over = WAYS.filter(f => v & f); if (!over.length) return true; if (over.length > 1) return false;
  return ![[x + dx, y + dy], [x - dx, y - dy]].some(([a, b]) => w.inb(a, b) && w.net[b * n + a] & over[0]);
}

/** Puts finished houses, shops and works on zoned lots so that a town starts inhabited. */
/** Runs a stepwise job to its end. */
export function finish(it) { for (;;) { const r = it.next(); if (r.done) return r.value; } }
export const populate = (game, o) => finish(populateSteps(game, o));
export function* populateSteps(game, { share = 0.8, level = 2, crowd = 1, x0 = 0, y0 = 0, x1 = 1e9, y1 = 1e9, big = true } = {}) {
  const w = game.world, n = w.size, code = [null, 'RL', 'RH', 'CL', 'CH', 'IL', 'IH'];
  let made = 0;
  const free = (x, y, s, z) => { for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) { if (!w.inb(xx, yy)) return false; const i = yy * n + xx; if (w.zone[i] !== z || w.bld[i] || w.net[i] || w.hazard[i]) return false; } return true; };
  for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) {
    const z = w.zone[y * n + x];
    if (!z || z >= ZONE.PORT || w.bld[y * n + x] || hash2(x, y, 5) > share) continue;
    const k = code[z], dense = k[1] === 'H', h = hash2(x, y, 9);
    let size = big && dense && h > 0.72 && free(x, y, 3, z) ? 3 : big && h > (dense ? 0.3 : 0.7) && free(x, y, 2, z) ? 2 : 1;
    const lv = Math.max(1, Math.min(5, Math.round(level + (hash2(x, y, 3) - 0.5) * 2.4)));
    let b = null;
    while (size && !(b = game.addBuilding(`${k}_${size}`, x, y, { level: lv, variant: Math.floor(hash2(x, y, 7) * 8), people: Math.round((k[0] === 'R' ? crowd : 1) * GROW[k].people[lv - 1] * size * size * (0.8 + 0.2 * hash2(x, y, 11))) }))) size--;
    if (b) made++; if ((made & 15) === 15) yield;
  }
  // the registry office counts them at once; from the first month on the simulation takes over
  let residents = 0; for (const b of w.buildings.values()) if (/^R[LH]_/.test(b.type) || buildingDef(b.type).housing) residents += b.people || 0;
  game.state.population = residents;
  game.state.ages = NEWCOMER_AGES.map(a => a * residents);
  return made;
}

/** Pumps strung along the bank of the nearest fresh water, a few tiles apart, each with its line and its pipe. Returns how many were built. */
export const waterside = (...a) => finish(watersideSteps(...a));
export function* watersideSteps(game, cx, cy, count, { gap = 3, reach = 40 } = {}) {
  const w = game.world, n = w.size, spots = [];
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const i = y * n + x; if (w.water[i] || w.bld[i] || w.net[i] || w.zone[i] || !w.isFlat(x, y)) continue;
    const far = Math.hypot(x - cx, y - cy); if (far > reach) continue; let wet = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (w.water[i + v * n + u] === WATER.FRESH) wet++;
    if (wet > 1) spots.push([far - wet, x, y]);
  }
  spots.sort((a, b) => a[0] - b[0]); const done = []; let tries = 0;
  for (const [, x, y] of spots) {
    if (done.length >= count || tries > count * 3) break;
    if (done.some(p => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) < gap)) continue;
    tries++; yield; if (game.exec({ tool: 'b_w_pump', x0: x, y0: y }).ok && attach(game, { x, y })) done.push({ x, y });
  }
  return done.length;
}
/** Line and pipe for a waterworks building; one that cannot be wired is worse than none and goes away. */
export function attach(game, at) {
  const w = game.world, n = w.size;
  if (!wireTo(game, at)) { game.exec({ tool: 'bulldoze', x0: at.x, y0: at.y }); return false; }
  let t = null, td = 1e9;
  for (let i = 0; i < n * n; i++) if (w.under[i] & UNDER.PIPE) { const d = Math.abs(i % n - at.x) + Math.abs(((i / n) | 0) - at.y); if (d < td) { td = d; t = { x: i % n, y: (i / n) | 0 }; } }
  game.exec({ tool: 'pipe', x0: at.x, y0: at.y, x1: t ? t.x : at.x, y1: t ? t.y : at.y });
  return true;
}

/** A straight line over water to the main grid, for groups on the other bank. */
function hop(game, b, label, main) {
  const { size: n } = game.world, W = b.w, H = b.h;
  for (const [dx, dy] of DIRS) for (let k = 1; k < 24; k++) {
    const x0 = b.x + (dx > 0 ? W - 1 : 0) + dx, y0 = b.y + (dy > 0 ? H - 1 : 0) + dy, x = x0 + dx * k, y = y0 + dy * k; if (!game.world.inb(x, y)) break;
    if (label[y * n + x] === main) { if (game.exec({ tool: 'wire', x0, y0, x1: x, y1: y }).ok) return true; break; }
  }
  return false;
}
/** Rejoins to the main grid whatever later works cut off. Returns how many groups stay dark. */
export const mend = (game, limit) => finish(mendSteps(game, limit));
export function* mendSteps(game, limit = 60) {
  const w = game.world, n = w.size, given = new Set(); let dark = 0;
  for (let pass = 0; pass < 400; pass++) { yield;
    const grid = labelPower(w); let main = 0; for (let k = 1; k <= grid.count; k++) if (grid.sizes[k] > (grid.sizes[main] || 0)) main = k;
    const groups = new Map(); for (const b of w.buildings.values()) { const k = grid.label[b.y * n + b.x]; if (k !== main && !given.has(b.id)) groups.has(k) ? groups.get(k).push(b) : groups.set(k, [b]); }
    if (!groups.size) break; const list = [...groups.values()].sort((a, b) => b.length - a.length)[0], step = Math.max(1, list.length >> 2); let ok = false;
    for (let k = 0; k < list.length && !ok; k += step) ok = wireTo(game, list[k], limit);
    for (let k = 0; k < list.length && !ok; k++) ok = hop(game, list[k], grid.label, main);
    if (!ok) { dark++; for (const b of list) given.add(b.id); }
  }
  return dark;
}

/**
 * A starting town of about blocks x blocks, with an irregular outline and a few streets missing.
 * t: blocks, plant, plants, crowd (how full the homes are), services[], industry (columns of works), mixed (works among the homes), dense, seaside, wounds.
 */
export function buildTown(game, t = {}) {
  const w = game.world, n = w.size, L = 6, k = t.blocks || 3, span = k * L + 1, seed = n + k;
  const site = findSite(w, Math.min(n - 6, span + 8), Math.min(n - 6, span + 8)), ox = site.x + 4, oy = site.y + 4, run = c => game.exec(c).ok;
  const cx = ox + (span >> 1), cy = oy + (span >> 1), mid = (k - 1) / 2, inds = t.industry || 1;
  for (const [x1, y1] of [[ox, oy], [ox + span - 1, oy + span - 1], [ox + span - 1, oy], [ox, oy + span - 1]]) run({ tool: 'level', x0: cx, y0: cy, x1, y1 });
  // blocks far from the centre may be missing, so that no two towns share the same outline
  const cells = new Map(), at = (a, b) => cells.get(b * k + a);
  for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
    const d = Math.hypot(a - mid, b - mid), rim = a === 0 || b === 0 || a === k - 1 || b === k - 1;
    if (k > 3 && rim && d > mid * (1.08 + 0.3 * hash2(a, b, seed))) continue;
    const works = t.mixed ? (a + b * 2) % 4 === 0 && d > 0.9 : a >= k - inds, heavy = t.mixed ? true : inds > 1 && a >= k - inds + 1;
    const kind = k < 3 ? ['z_rl', 'z_cl', 'z_rl', 'z_il'][b * k + a] : d < 0.9 ? 'z_cl' : works ? (heavy ? 'z_ih' : 'z_il') : hash2(a, b, 41) < (k > 6 ? 0.2 : 0.16) ? 'z_cl' : t.dense && hash2(a, b, 43) < t.dense ? 'z_rh' : 'z_rl';
    cells.set(b * k + a, { a, b, x: ox + a * L, y: oy + b * L, kind });
  }
  // streets are laid block by block so that one bad tile does not cancel a whole avenue
  for (const { x, y } of cells.values()) for (const [x0, y0, x1, y1] of [[x, y, x + L, y], [x, y, x, y + L], [x + L, y, x + L, y + L], [x, y + L, x + L, y + L]]) run({ tool: 'road', x0, y0, x1, y1 });
  for (const s of t.services || []) placeNear(game, s, cx, cy, 24);
  for (const c of cells.values()) run({ tool: c.kind, x0: c.x + 1, y0: c.y + 1, x1: c.x + L - 1, y1: c.y + L - 1 });
  for (const c of cells.values()) {
    spine(game, c.x, c.y, L);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const o = at(c.a + dx, c.b + dy); if (!o || (dx && c.a === k - 1)) continue;
      if (!c.joined && !o.joined && c.kind === o.kind && k > 2 && hash2(c.a * 2 + dx, c.b * 2 + dy, 47) < 0.45 && joinBlocks(game, c.x, c.y, dx, dy, c.kind, L)) c.joined = o.joined = true;
      else run({ tool: 'wire', x0: c.x + (dx ? L : 3), y0: c.y + (dx ? 3 : L) });
    }
  }
  const plants = [];
  for (let p = 0; p < (t.plants || 1); p++) { const q = placeNear(game, t.plant, ox + span + 2, cy + p * 5, 40, { access: false }); if (q) plants.push(q); }
  for (const p of plants) wireTo(game, p);
  // one main under every row of blocks and one across; pumps on the nearest bank, or on groundwater when there is none
  for (let y = oy + 3; y < oy + span; y += L) run({ tool: 'pipe', x0: ox, y0: y, x1: ox + span - 1, y1: y });
  run({ tool: 'pipe', x0: cx, y0: oy, x1: cx, y1: oy + span - 1 });
  const pumps = 2 + (cells.size >> 2); let left = pumps - waterside(game, cx, cy, pumps, { gap: 2 });
  while (left-- > 0) for (let q = 0; q < 2; q++) { const p = placeNear(game, 'w_pump', ox - 3, cy, 24, { access: false, gap: 2 }); if (p) attach(game, p); }
  if (t.seaside) for (const s of ['p_beach', 'p_beach', 'p_marina', 'p_plaza']) { const p = placeNear(game, s, cx, cy, 60, { access: false }); if (p) wireTo(game, p, 60); }
  populate(game, { share: t.share ?? 0.72, level: t.level ?? 1.6, x0: ox, y0: oy, x1: ox + span, y1: oy + span, big: !!t.dense, crowd: t.crowd });
  mend(game);
  if (t.wounds) { // traces of the flood: razed lots and rubble, streets cleared
    const homes = [...w.buildings.values()].filter(b => buildingDef(b.type).cat === 'grow').sort((a, b) => hash2(a.x, a.y, 21) - hash2(b.x, b.y, 21)).slice(0, t.wounds);
    for (const b of homes) game.removeBuilding(b.id, { rubble: true });
  }
}
/** Two neighbouring blocks become one: the street between them gives way to lots of the same kind. */
export function joinBlocks(game, X, Y, dx, dy, zone, L) {
  const x0 = X + (dx ? L : 1), y0 = Y + (dx ? 1 : L), x1 = X + (dx ? L : L - 1), y1 = Y + (dx ? L - 1 : L);
  return game.exec({ tool: 'bulldoze', x0, y0, x1, y1 }).ok && game.exec({ tool: zone, x0, y0, x1, y1 }).ok;
}
