// Every player command. planCommand() validates and computes the complete effect on a Draft without touching the world;
// preview returns that plan, exec applies the very same plan. There is no second validation path.
import { NET, UNDER, WATER, HAZ, ZONE, DIRS, MAX_HEIGHT } from './constants.js';
import { TOOLS, BUILDINGS, BRIDGE_MULT, buildingDef, earthwork, kindOf } from './catalog.js';
import { Draft, reshape, RESHAPE_ERRORS, tileCorners, touchesSea, neighbours, spanOf } from './terrain.js';
import { FAMILIES, STREET, familyOf } from './networks.js';
import { hash2 } from './rng.js';
import { building } from './world.js';
import { florins } from './sim/util.js';
import { kept, takes, price, built, gone, farmable } from './life/index.js';
import { SYSTEM_NAMES } from './life/desk-kinds.js';

const LINE_BITS = { road: NET.ROAD, highway: NET.HIGHWAY, rail: NET.RAIL, tram: NET.TRAM, bike: NET.BIKE, wire: NET.WIRE };
const UNDER_BITS = { pipe: UNDER.PIPE, metro: UNDER.METRO };
export const BRIDGE_MAX = { [NET.ROAD]: 26, [NET.HIGHWAY]: 40, [NET.RAIL]: 28, [NET.TRAM]: 20, [NET.WIRE]: 12 };
export const TUNNEL_MAX = 32;
export const MAX_SIGNS = 100, MAX_TREES = 4, MAX_BRUSH = 8;
const SPECIAL = NET.BRIDGE | NET.TUNNEL;

const HAZ_ERROR = {
  [HAZ.FIRE]: 'C\'è un incendio in corso', [HAZ.RADIATION]: 'Area contaminata dalle radiazioni', [HAZ.FLOOD]: 'Area allagata: attendi che l\'acqua si ritiri',
  [HAZ.RIOT]: 'Una sommossa blocca i lavori', [HAZ.TOXIC]: 'Una nube tossica blocca i lavori', [HAZ.LAVA]: 'La lava è ancora calda',
};
const hazardError = h => (h && h !== HAZ.RUBBLE ? HAZ_ERROR[h] || 'Emergenza in corso' : null);

export class Plan {
  constructor(game, cmd) {
    this.game = game; this.cmd = cmd; this.draft = new Draft(game.world);
    this.tiles = []; this.cost = 0; this.error = null; this.warning = null; this.ok = false; this.action = null; this.seen = new Map(); // tile -> position in tiles + 1
  }
  /** Marks a tile for the cursor. The first failure on a tile wins. */
  mark(x, y, ok = true, error = null) {
    const k = y * this.game.world.size + x, at = this.seen.get(k);
    if (at) { if (!ok) this.tiles[at - 1].ok = false; } else this.seen.set(k, this.tiles.push({ x, y, ok }));
    if (error) { this.firstError ||= error; (this.reasons ??= {})[error] = (this.reasons[error] || 0) + 1; }
    return ok;
  }
  fail(error) { this.ok = false; this.error = error; return this; }
}

const isInt = v => Number.isInteger(v) && Math.abs(v) < 1e6;

function normalize(game, cmd) {
  if (!cmd || typeof cmd !== 'object') return 'Comando non valido';
  const tool = Object.hasOwn(TOOLS, cmd.tool) ? TOOLS[cmd.tool] : null;
  if (!tool) return 'Strumento sconosciuto';
  const pts = Array.isArray(cmd.points) && cmd.points.length ? cmd.points.slice(0, 4096).map(p => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p?.x, y: p?.y })) : null;
  const x0 = cmd.x0 ?? pts?.[0].x, y0 = cmd.y0 ?? pts?.[0].y, x1 = cmd.x1 ?? pts?.at(-1).x ?? x0, y1 = cmd.y1 ?? pts?.at(-1).y ?? y0;
  if (![x0, y0, x1, y1].every(isInt) || (pts && !pts.every(p => isInt(p.x) && isInt(p.y)))) return 'Coordinate non valide';
  const radius = Math.max(0, Math.min(MAX_BRUSH, Math.floor(Number(cmd.radius) || 0)));
  return { tool, id: cmd.tool, x0, y0, x1, y1, points: pts, text: cmd.text, turn: cmd.turn === undefined || cmd.turn === null ? null : !!cmd.turn, radius, layer: cmd.layer === 'under' ? 'under' : tool.layer || 'surface' };
}

/** A building that belongs to a system of docs/VITA2.md (`system: 'wear'`, or a list of which one is enough) while that system is off in this city: the reason, or null. The tool is then not shown at all. */
export function switchedOff(state, def) { const l = def?.system === undefined ? null : [def.system].flat(); return !l || l.some(k => state[k] !== undefined) ? null : `Fa parte di "${SYSTEM_NAMES[l[0]]}", spento in questa città`; }
/** Reasons that make a tool unavailable regardless of position; null when it can be used. Used by the UI to grey out buttons. */
export function toolLock(game, toolId) {
  const tool = Object.hasOwn(TOOLS, toolId) ? TOOLS[toolId] : null, s = game.state;
  if (!tool) return 'Strumento sconosciuto';
  if (s.editor) return tool.group === 'terrain' || tool.id === 'query' ? null : 'Non disponibile nell\'editor del terreno';
  if (s.over) return 'La partita è finita';
  if ((tool.year || 0) > s.year && !s.ahead?.includes(tool.building || tool.id)) return `Disponibile dal ${tool.year}`;
  const def = tool.building && BUILDINGS[tool.building];
  if (!def) return null; const off = switchedOff(s, def); if (off) return off;
  if (def.unique) for (const b of game.world.buildings.values()) if (kindOf(b.type) === def.id) return 'Ne esiste già uno in città';
  if (def.honour && !s.sandbox && !(s.unlocked || []).includes(def.id)) return 'Si ottiene con le lodi: la città sceglie una di tre opere';
  if (def.merits && !s.sandbox && !(s.unlocked || []).includes(def.id) && (s.honours?.merits || 0) < def.merits) return `Servono ${def.merits} lodi: la città ne ha ${s.honours?.merits || 0}`;
  return null;
}

/** What the systems add to the price: the tender on what is built, the fields that are taken. The tools that build, not the pickaxe and the trees. */
function costs(game, p, cmd) {
  p.cost *= price(game, p, cmd); if (!game.world.farm || !p.draft) return; const w = game.world, c = p.draft.cells, tiles = new Set();
  for (const l of ['bld', 'zone', 'net']) for (const [i, v] of c[l] || []) if (v && v !== w[l][i] && w.farm[i] && !(l === 'net' && !(v & ~NET.WIRE))) tiles.add(i); if (!tiles.size) return;
  const q = takes(game, [...tiles].sort((a, b) => a - b)); if (q) { p.cost += q.cost || 0; if (q.note) p.warning = [p.warning, q.note].filter(Boolean).join('. '); }
}
export function planCommand(game, cmd) {
  const c = normalize(game, cmd), plan = new Plan(game, c);
  if (typeof c === 'string') return plan.fail(c);
  const lock = toolLock(game, c.id);
  const w = game.world;
  if (!w.inb(c.x0, c.y0) && c.tool.mode !== 'rect' && !(c.tool.mode === 'brush')) return plan.fail('Fuori dalla mappa');
  let p = plan;
  switch (c.tool.mode) {
    case 'point': planPoint(plan, c); break;
    case 'brush': planBrush(plan, c); break;
    case 'rect': planRect(plan, c); break;
    case 'line': p = planLine(game, c); break;
    case 'place': p = planPlace(plan, c); break;
  }
  if (lock) { for (const t of p.tiles) t.ok = false; return p.fail(lock); }
  if (!p.ok) { p.error ??= p.firstError || 'Qui non si può'; return p; }
  for (const b of p.draft.removed.values()) if (kept(game, b)) return p.fail(`${buildingDef(b.type).name}: è un edificio tutelato. Prima va tolta la tutela.`);
  p.error = null; if (game.state.desk && !game.state.editor) costs(game, p, cmd);
  p.cost = game.state.editor || game.state.sandbox ? 0 : Math.round(p.cost);
  if (p.cost > game.state.funds) return p.fail(`Fondi insufficienti: servono ${florins(p.cost)}`);
  return p;
}

// ------------------------------------------------------------------ point tools

function planPoint(p, c) {
  const { game, draft: d } = p, { x0: x, y0: y } = c, w = game.world, i = w.idx(x, y);
  p.mark(x, y);
  switch (c.id) {
    case 'rubble': { // wherever the click falls: every heap in town, in one step
      p.tiles = []; p.seen.clear(); const n = w.size, { hazard } = w; // a new draft: the map itself says what there is
      for (let y = w.y0; y < w.y1; y++) for (let k = y * n + w.x0, to = y * n + w.x1; k < to; k++) if (hazard[k] === HAZ.RUBBLE) { d.set('hazard', k, 0); d.set('hazardT', k, 0); p.mark(k % n, (k / n) | 0); p.cost += c.tool.cost; p.ok = true; }
      if (!p.ok) p.mark(x, y, false, 'In città non ci sono macerie'); return;
    }
    case 'query': p.ok = true; p.action = { query: true }; return;
    case 'sign': {
      const text = cleanText(c.text), at = w.signs.findIndex(s => s.x === x && s.y === y);
      if (!text) { if (at < 0 || c.text === undefined || c.text === null) { p.error = 'Scrivi il testo del cartello'; return; } p.action = { sign: null, x, y }; } else {
        if (at < 0 && w.signs.length >= MAX_SIGNS) { p.error = `Massimo ${MAX_SIGNS} cartelli`; return; }
        if (at >= 0 && w.signs[at].text === text) { p.error = 'Il cartello dice già così'; return; }
        p.action = { sign: text, x, y };
      }
      p.ok = true; return;
    }
    case 'ramp': {
      const err = hazardError(d.get('hazard', i)) || (d.get('bld', i) && 'C\'è già un edificio') || (d.get('water', i) && 'Non si può costruire sull\'acqua');
      if (err) { p.mark(x, y, false, err); return; }
      const v = d.get('net', i);
      if (v & NET.RAMP) { p.mark(x, y, false, 'Lo svincolo c\'è già'); return; }
      if (v & ~STREET) { p.mark(x, y, false, 'Lo svincolo richiede una casella libera o una strada'); return; }
      if (d.shape(x, y).kind === 'steep') { p.mark(x, y, false, 'Pendenza troppo ripida'); return; }
      if (!neighbours(i, w.size).some(j => { const o = d.get('net', j); return o & NET.HIGHWAY && !(o & SPECIAL); })) { p.mark(x, y, false, 'Lo svincolo va accanto a una superstrada'); return; }
      if (!(v & NET.ROAD) && !neighbours(i, w.size).some(j => d.get('net', j) & NET.ROAD)) p.warning = 'Collega lo svincolo a una strada';
      layNet(d, i, NET.RAMP | NET.ROAD); p.cost = c.tool.cost; p.ok = true; return;
    }
    default: {
      const kind = c.id.slice('dispatch_'.length), err = game.disasters.dispatchError(kind);
      if (err) { p.mark(x, y, false, err); return; }
      p.action = { dispatch: kind, x, y }; p.ok = true;
    }
  }
}
export function cleanText(t, max = 60) { return typeof t === 'string' ? [...t.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : ''; }

function layNet(d, i, bits) {
  d.set('net', i, d.get('net', i) | bits);
  if (d.get('trees', i)) d.set('trees', i, 0);
  if (d.get('zone', i) && bits !== NET.WIRE) d.set('zone', i, 0); // pylons may stand on zoned land
  if (d.get('hazard', i) === HAZ.RUBBLE) { d.set('hazard', i, 0); d.set('hazardT', i, 0); }
}

// ------------------------------------------------------------------ brushes

function brushTiles(p, c) {
  const W = p.game.world, n = W.size, set = new Set(), r = c.radius;
  const path = c.points ? c.points.flatMap((q, k) => (k ? segment(c.points[k - 1], q).slice(1) : [q])) : segment({ x: c.x0, y: c.y0 }, { x: c.x1, y: c.y1 });
  for (const q of path) {
    if (q.x < W.x0 - r || q.y < W.y0 - r || q.x >= W.x1 + r || q.y >= W.y1 + r) continue;
    for (let y = Math.max(W.y0, q.y - r); y <= Math.min(W.y1 - 1, q.y + r); y++) for (let x = Math.max(W.x0, q.x - r); x <= Math.min(W.x1 - 1, q.x + r); x++) if ((x - q.x) ** 2 + (y - q.y) ** 2 <= r * r + r * 0.6) set.add(y * n + x);
    if (set.size > n * n) break;
  }
  return [...set];
}
function segment(a, b) { // straight run of tiles (Bresenham, 4-connected not required for brushes)
  const out = [], steps = Math.min(4096, Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)));
  for (let k = 0; k <= steps; k++) out.push({ x: Math.round(a.x + (b.x - a.x) * (steps ? k / steps : 0)), y: Math.round(a.y + (b.y - a.y) * (steps ? k / steps : 0)) });
  return out;
}

function planBrush(p, c) {
  const { draft: d } = p, n = p.game.world.size, list = brushTiles(p, c);
  if (!list.length) { p.error = 'Fuori dalla mappa'; return; }
  if (c.id === 'raise' || c.id === 'lower') return planSculpt(p, c, list, c.id === 'raise' ? 1 : -1);
  for (const i of list) {
    const x = i % n, y = (i / n) | 0, wat = d.get('water', i);
    const base = hazardError(d.get('hazard', i)) || (d.get('bld', i) && 'C\'è un edificio') || (d.get('net', i) && 'C\'è una linea di trasporto');
    if (base) { p.mark(x, y, false, base); continue; }
    if (c.id === 'tree') {
      if (wat) { p.mark(x, y, false, 'Gli alberi non crescono in acqua'); continue; }
      if (d.get('zone', i)) { p.mark(x, y, false, 'Terreno già destinato a una zona'); continue; }
      if (d.get('trees', i) >= MAX_TREES) { p.mark(x, y, false, 'Il bosco è già fitto'); continue; }
      d.set('trees', i, d.get('trees', i) + 1);
      if (d.get('hazard', i)) { d.set('hazard', i, 0); d.set('hazardT', i, 0); }
    } else {
      if (wat) { p.mark(x, y, false, 'C\'è già acqua'); continue; }
      if (d.shape(x, y).kind === 'steep') { p.mark(x, y, false, 'Pendenza troppo ripida per l\'acqua'); continue; }
      d.set('water', i, WATER.FRESH); d.set('trees', i, 0); d.set('zone', i, 0); d.set('hazard', i, 0); d.set('hazardT', i, 0);
    }
    p.mark(x, y); p.cost += c.tool.cost; p.ok = true;
  }
}

function planSculpt(p, c, list, dir) {
  const { draft: d } = p, n = p.game.world.size, want = new Map(), single = list.length === 1;
  for (const i of list) {
    const x = i % n, y = (i / n) | 0, sh = d.shape(x, y), pivot = dir > 0 ? sh.min : sh.max;
    // one uneven tile is levelled first; a wide brush moves as a block
    for (const k of tileCorners(x, y, n)) if (!single || d.H(k) === pivot) want.set(k, d.H(k) + dir);
  }
  const dry = i => { if (dir > 0 && d.get('water', i) === WATER.FRESH) d.set('water', i, WATER.NONE); };
  const charge = r => { p.cost += Math.ceil(r.steps / 4) * c.tool.cost; };
  const all = reshape(d, want);
  if (all.ok) { charge(all); for (const i of list) { p.mark(i % n, (i / n) | 0); dry(i); } p.ok = true; return; }
  let steps = 0;
  for (const i of list) {
    const x = i % n, y = (i / n) | 0, t = new Map();
    for (const k of tileCorners(x, y, n)) if (want.has(k) && (want.get(k) - d.H(k)) * dir > 0) t.set(k, want.get(k));
    const r = t.size ? reshape(d, t) : { ok: true, steps: 0 };
    p.mark(x, y, r.ok, r.error);
    if (r.ok) { steps += r.steps; dry(i); p.ok = true; }
  }
  charge({ steps });
}

// ------------------------------------------------------------------ rectangles

function clipRect(c, W) {
  const x0 = Math.max(W.x0, Math.min(c.x0, c.x1)), x1 = Math.min(W.x1 - 1, Math.max(c.x0, c.x1)), y0 = Math.max(W.y0, Math.min(c.y0, c.y1)), y1 = Math.min(W.y1 - 1, Math.max(c.y0, c.y1));
  return x0 > x1 || y0 > y1 ? null : { x0, y0, x1, y1 };
}
function planRect(p, c) {
  const n = p.game.world.size, r = clipRect(c, p.game.world);
  if (!r) { p.error = 'Fuori dalla mappa'; return; }
  if (c.id === 'level') return planLevel(p, c, r);
  if (c.id === 'bulldoze') return c.layer === 'under' ? planDig(p, c, r) : planBulldoze(p, c, r);
  if (c.id === 'dezone') return planDezone(p, c, r);
  planZone(p, c, r);
}

function planLevel(p, c, r) {
  const { draft: d } = p, n = p.game.world.size;
  const sx = Math.max(r.x0, Math.min(r.x1, c.x0)), sy = Math.max(r.y0, Math.min(r.y1, c.y0));
  // Height of the starting tile. Dragging out of the sea fills up to dry land.
  const sh = d.shape(sx, sy), h = Math.max(Math.round((sh.nw + sh.ne + sh.se + sh.sw) / 4), d.get('water', sy * n + sx) === WATER.SEA ? 0 : d.sea + 1);
  const want = new Map();
  for (let y = r.y0; y <= r.y1 + 1; y++) for (let x = r.x0; x <= r.x1 + 1; x++) want.set(y * (n + 1) + x, h);
  const wide = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1) > 1600;
  let fixed = false; // no point in trying the plain way through a building
  for (let y = r.y0; y <= r.y1 && !fixed; y++) for (let x = r.x0; x <= r.x1 && !fixed; x++) { const i = y * n + x; if (d.get('bld', i)) fixed = !d.world.isFlat(x, y) || d.world.maxH(x, y) !== h; }
  const all = fixed ? { ok: false, error: RESHAPE_ERRORS.building } : reshape(d, want);
  if (all.ok) {
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) p.mark(x, y);
    if (!all.steps) { p.error = 'Il terreno è già in piano'; return; }
    p.cost = Math.ceil(all.steps / 4) * c.tool.cost; p.ok = true; return;
  }
  // Something is in the way: go around buildings first, then around ways too, sloping the ground up to them.
  for (const nets of wide ? [true] : [false, true]) {
    const q = reshape(d, levelAround(d, r, h, nets));
    if (!q.ok) continue;
    if (!q.steps) { for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) p.mark(x, y, false); p.error = all.error; return; } // nothing can move here
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { const c = y * (n + 1) + x, ok = d.H(c) === h && d.H(c + 1) === h && d.H(c + n + 1) === h && d.H(c + n + 2) === h; p.mark(x, y, ok, ok ? null : RESHAPE_ERRORS[d.get('bld', y * n + x) || !nets ? 'building' : 'net']); }
    p.cost = Math.ceil(q.steps / 4) * c.tool.cost; p.ok = true; return;
  }
  if ((r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1) > 600) { // sorting obstacles out one by one is only worth it on a sane area
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) p.mark(x, y, false);
    p.error = `${all.error}: livella aree più piccole`; return;
  }
  let steps = 0;
  const order = [];
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) order.push([x, y]);
  order.sort((a, b) => Math.abs(a[0] - sx) + Math.abs(a[1] - sy) - Math.abs(b[0] - sx) - Math.abs(b[1] - sy));
  for (const [x, y] of order) {
    const s = d.shape(x, y);
    if (s.min === h && s.max === h) { p.mark(x, y); continue; }
    if (d.get('bld', y * n + x)) { p.mark(x, y, false, RESHAPE_ERRORS.building); continue; }
    const t = new Map(tileCorners(x, y, n).map(k => [k, h])), q = reshape(d, t);
    p.mark(x, y, q.ok, q.error);
    if (q.ok) steps += q.steps;
  }
  // later cascades may have disturbed tiles levelled earlier only when they were not in the rectangle, so nothing to redo
  p.cost = Math.ceil(steps / 4) * c.tool.cost; p.ok = steps > 0;
  if (!p.ok) p.error = p.firstError || 'Il terreno è già in piano';
}

/** Target heights that bring a rectangle as close to h as fixed ground allows (one step per tile away from it). */
function levelAround(d, r, h, nets) {
  const n = d.size, W = d.world, M = MAX_HEIGHT + 1; // what stands farther away than the highest hill has no say
  const x0 = Math.max(W.x0, r.x0 - M), y0 = Math.max(W.y0, r.y0 - M), x1 = Math.min(W.x1, r.x1 + 1 + M), y1 = Math.min(W.y1, r.y1 + 1 + M), s = x1 - x0 + 1, S = s * (y1 - y0 + 1), lo = new Int16Array(S).fill(-999), hi = new Int16Array(S).fill(999);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * n + x, v = d.get('net', i);
    if (!d.get('bld', i) && !(v & SPECIAL) && !(nets && v & ~NET.WIRE)) continue;
    const c = (y - y0) * s + x - x0, C = i + y;
    lo[c] = hi[c] = d.H(C); lo[c + 1] = hi[c + 1] = d.H(C + 1); lo[c + s] = hi[c + s] = d.H(C + n + 1); lo[c + s + 1] = hi[c + s + 1] = d.H(C + n + 2);
  }
  const from = (c, o) => { if (lo[o] - 1 > lo[c]) lo[c] = lo[o] - 1; if (hi[o] + 1 < hi[c]) hi[c] = hi[o] + 1; };
  for (let c = 0; c < S; c++) { if (c % s) from(c, c - 1); if (c >= s) from(c, c - s); }
  for (let c = S - 1; c >= 0; c--) { if (c % s < s - 1) from(c, c + 1); if (c < S - s) from(c, c + s); }
  const want = new Map();
  for (let y = r.y0; y <= r.y1 + 1; y++) for (let x = r.x0; x <= r.x1 + 1; x++) { const c = (y - y0) * s + x - x0; want.set(y * (n + 1) + x, Math.max(lo[c], Math.min(hi[c], h))); }
  return want;
}

function planDig(p, c, r) {
  const { draft: d } = p, n = p.game.world.size;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    const i = y * n + x, v = d.get('under', i);
    if (!v) continue;
    const id = d.get('bld', i), b = id && d.building(i);
    if (v & UNDER.METRO && b && (b.type === 't_junction' || buildingDef(b.type)?.needsUnder === 'metro')) { p.mark(x, y, false, 'Demolisci prima la stazione'); continue; }
    d.set('under', i, 0); p.mark(x, y); p.cost += c.tool.cost; p.ok = true;
  }
  if (!p.tiles.length) { p.mark(Math.max(d.world.x0, Math.min(d.world.x1 - 1, c.x0)), Math.max(d.world.y0, Math.min(d.world.y1 - 1, c.y0)), false); p.error = 'Nulla da rimuovere nel sottosuolo'; }
}

function planBulldoze(p, c, r) {
  const { draft: d } = p, n = p.game.world.size, single = r.x0 === r.x1 && r.y0 === r.y1;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    const i = y * n + x, id = d.get('bld', i), v = d.get('net', i), hz = d.get('hazard', i), trees = d.get('trees', i), wat = d.get('water', i);
    const herr = hazardError(hz);
    if (herr && (id || v || trees || hz === HAZ.RADIATION || single)) { p.mark(x, y, false, herr); continue; }
    if (id) {
      const b = p.game.world.buildings.get(id), k = b.w * b.h;
      let blocked = null;
      for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) blocked ??= hazardError(d.get('hazard', yy * n + xx));
      if (blocked) { p.mark(x, y, false, blocked); continue; }
      d.removeBuilding(id); p.cost += k * c.tool.cost;
      for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) p.mark(xx, yy);
      p.ok = true;
    } else if (v) {
      const tiles = v & SPECIAL ? spanOf(j => d.get('net', j), n, x, y, d.world).tiles : [i];
      for (const t of tiles) { d.set('net', t, 0); p.mark(t % n, (t / n) | 0); p.cost += c.tool.cost; }
      p.ok = true;
    } else if (trees || hz === HAZ.RUBBLE) { p.cost += c.tool.cost; p.mark(x, y); p.ok = true; } else { if (single) p.mark(x, y, false, wat ? 'L\'acqua non si demolisce: alza il terreno' : 'Niente da demolire'); continue; }
    if (d.get('trees', i)) d.set('trees', i, 0);
    if (hz === HAZ.RUBBLE) { d.set('hazard', i, 0); d.set('hazardT', i, 0); }
  }
  if (!p.ok) p.error = p.firstError || 'Niente da demolire';
}

function planDezone(p, c, r) {
  const { draft: d } = p, n = p.game.world.size;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    const i = y * n + x;
    if (!d.get('zone', i)) continue;
    if (d.get('bld', i)) { p.mark(x, y, false, 'Demolisci prima l\'edificio'); continue; }
    d.set('zone', i, 0); p.mark(x, y); p.cost += c.tool.cost; p.ok = true;
  }
  if (!p.ok) p.error = p.firstError || 'Nessuna zona da rimuovere';
}

const ZONE_FAMILY = [0, 1, 1, 2, 2, 3, 3, 4, 5];
function planZone(p, c, r) {
  const { draft: d, game } = p, n = game.world.size, z = c.tool.zone, w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
  if (z === ZONE.PORT || z === ZONE.AIRPORT) {
    let joins = false, coast = false;
    for (let y = Math.max(0, r.y0 - 1); y <= Math.min(n - 1, r.y1 + 1); y++) for (let x = Math.max(0, r.x0 - 1); x <= Math.min(n - 1, r.x1 + 1); x++) if (d.get('zone', y * n + x) === z) joins = true;
    for (let y = r.y0; y <= r.y1 && !coast; y++) for (let x = r.x0; x <= r.x1 && !coast; x++) if (!d.get('water', y * n + x) && touchesSea(j => d.get('water', j), n, x, y)) coast = true;
    let err = null;
    if (z === ZONE.PORT) { if (!joins && !coast) err = 'La zona portuale deve toccare il mare'; else if (!joins && (Math.min(w, h) < 2 || w * h < 8)) err = 'Zona portuale troppo piccola: almeno 2×4'; }
    else if (!joins && (Math.min(w, h) < 3 || Math.max(w, h) < 6)) err = 'Zona aeroportuale troppo piccola: almeno 3×6';
    if (err) { for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) p.mark(x, y, false); p.error = err; return; }
  }
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    const i = y * n + x, cur = d.get('zone', i), id = d.get('bld', i);
    let err = hazardError(d.get('hazard', i));
    const sh = err ? null : d.shape(x, y);
    if (err);
    else if (d.get('water', i)) err = 'Non si può edificare sull\'acqua';
    else if (d.get('net', i) & ~NET.WIRE) err = 'Già occupato da una linea di trasporto';
    else if (cur === z) err = 'La zona è già così';
    else if (id && !(cur && ZONE_FAMILY[cur] === ZONE_FAMILY[z])) err = 'Già occupato da un edificio';
    else if (sh.kind === 'steep') err = 'Pendenza troppo ripida';
    else if (z === ZONE.AIRPORT && sh.kind !== 'flat') err = 'L\'aeroporto richiede terreno in piano';
    if (err) { p.mark(x, y, false, err); continue; }
    d.set('zone', i, z);
    if (d.get('trees', i)) d.set('trees', i, 0);
    if (d.get('hazard', i)) { d.set('hazard', i, 0); d.set('hazardT', i, 0); }
    p.mark(x, y); p.cost += c.tool.cost; p.ok = true;
  }
}

// ------------------------------------------------------------------ lines

/** Candidate tile paths: long side first, then the other elbow. Freehand points are joined by elbows. */
function linePaths(game, c) {
  const W = game.world, n = W.size, cl = q => ({ x: Math.max(W.x0, Math.min(W.x1 - 1, q.x)), y: Math.max(W.y0, Math.min(W.y1 - 1, q.y)) });
  const elbow = (a, b, xFirst) => {
    const out = [{ ...a }], q = { ...a };
    const go = (k, to) => { while (q[k] !== to) { q[k] += Math.sign(to - q[k]); out.push({ ...q }); } };
    if (xFirst) { go('x', b.x); go('y', b.y); } else { go('y', b.y); go('x', b.x); }
    return out;
  };
  if (c.points && c.points.length > 1) {
    const pts = c.points.map(cl), path = [pts[0]], seen = new Set([pts[0].y * n + pts[0].x]);
    for (let k = 1; k < pts.length; k++) for (const q of elbow(pts[k - 1], pts[k], Math.abs(pts[k].x - pts[k - 1].x) >= Math.abs(pts[k].y - pts[k - 1].y)).slice(1)) {
      const id = q.y * n + q.x;
      if (seen.has(id)) { while (path.length && (path.at(-1).x !== q.x || path.at(-1).y !== q.y)) { const z = path.pop(); seen.delete(z.y * n + z.x); } continue; } // backtracking shortens the stroke
      seen.add(id); path.push(q);
    }
    return [path];
  }
  const a = { x: c.x0, y: c.y0 }, b = cl({ x: c.x1, y: c.y1 }), xf = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  return a.x === b.x || a.y === b.y ? [elbow(a, b, true)] : [elbow(a, b, xf), elbow(a, b, !xf)];
}

function planLine(game, c) {
  const make = path => {
    const p = new Plan(game, c);
    if (UNDER_BITS[c.id]) planUnder(p, c, path); else planNet(p, c, path, LINE_BITS[c.id]);
    return p;
  };
  if (c.id === 'tunnel') { const p = new Plan(game, c); planTunnel(p, c); return p; }
  let first = null;
  for (const path of linePaths(game, c)) { const p = make(LINE_BITS[c.id] ? offBuildings(game.world, path) : path); if (p.ok) return p; first ??= p; }
  return first;
}
/** A line drawn from door to door starts and stops beside the buildings its ends lie on. A path entirely indoors is left whole, to be refused. */
function offBuildings(w, path) {
  const built = q => w.bld[q.y * w.size + q.x];
  let a = 0, b = path.length;
  while (a < b && built(path[a])) a++;
  while (b > a && built(path[b - 1])) b--;
  return a < b ? path.slice(a, b) : path;
}

function planUnder(p, c, path) {
  const { draft: d } = p, n = p.game.world.size, bit = UNDER_BITS[c.id];
  let fresh = 0;
  for (const { x, y } of path) {
    const i = y * n + x, v = d.get('under', i);
    p.mark(x, y);
    if (v & bit) continue;
    d.set('under', i, v | bit); fresh++; p.cost += c.tool.cost * (d.get('water', i) ? BRIDGE_MULT : 1);
  }
  if (!fresh) p.error = 'Qui è già costruito'; else p.ok = true;
}

const axisAt = (path, k) => {
  const a = path[k - 1], q = path[k], b = path[k + 1], ax = a && (a.x !== q.x ? 0 : 1), bx = b && (b.x !== q.x ? 0 : 1);
  if (ax === undefined && bx === undefined) return null; // single tile: direction still open
  return ax === undefined ? bx : bx === undefined ? ax : ax === bx ? ax : -1; // -1: bend
};

/** Which axes the existing lines of a family run along at a tile. */
function familyAxes(d, n, i, fam) {
  const x = i % n, y = (i / n) | 0; let m = 0;
  DIRS.forEach(([dx, dy], k) => { if (d.inb(x + dx, y + dy) && d.get('net', i + dy * n + dx) & fam) m |= k % 2 ? 1 : 2; });
  return m; // 1 = along x, 2 = along y
}

/** May `bit` be laid over what is already on the tile? Returns {error} or {needFlat, factor}. */
function overlay(d, n, i, bit, axis) {
  const v = d.get('net', i);
  if (!v) return {};
  if (v & NET.TUNNEL) { // trams and cycle lanes may follow a street underground; a power line passes above
    if (bit === NET.WIRE) return {};
    if (bit & STREET && v & NET.ROAD && (axis === null || axis === spanOf(j => d.get('net', j), n, i % n, (i / n) | 0, d.world).axis)) return {};
    return { error: 'Sopra una galleria non si costruisce' };
  }
  if (v & NET.BRIDGE) {
    const s = spanOf(j => d.get('net', j), n, i % n, (i / n) | 0, d.world);
    if (bit & (NET.TRAM | NET.BIKE | NET.ROAD) && v & (NET.ROAD | NET.TRAM) && !(v & ~(STREET | NET.BRIDGE)) && (axis === null || axis === s.axis)) return { factor: BRIDGE_MULT };
    return { error: 'Un ponte occupa già questa casella' };
  }
  const mine = familyOf(bit), others = FAMILIES.filter(f => f !== mine && v & f);
  if (!others.length) return {};
  if (v & NET.RAMP) return { error: 'Uno svincolo occupa già questa casella' };
  if (others.length > 1) return { error: 'Qui c\'è già un incrocio' }; // a tram or a cycle lane may still follow its street across one
  if (axis === -1) return { error: 'Non si può curvare sopra un\'altra linea' };
  const run = familyAxes(d, n, i, others[0]), own = axis === null ? (run === 1 ? 2 : run === 2 ? 1 : 0) : axis === 0 ? 1 : 2;
  if (run === 3 || run & own) return { error: 'Gli incroci devono essere ad angolo retto' };
  return { needFlat: bit !== NET.WIRE && others[0] !== NET.WIRE };
}

function fits(sh, bit, axis, needFlat) {
  if (sh.kind === 'flat' || bit === NET.WIRE) return true;
  if (needFlat || sh.kind === 'steep') return false;
  if (bit & (NET.RAIL | NET.HIGHWAY)) return sh.kind === 'slope' && axis !== -1 && (axis === null || sh.axis === axis);
  return true;
}

/** Cuts or fills one tile so that the line fits; picks the option that moves the least earth. */
function grade(d, n, x, y, bit, axis, needFlat) {
  const sh = d.shape(x, y), [a, b, c2, e] = tileCorners(x, y, n), shapes = [];
  for (let h = sh.min; h <= sh.max; h++) {
    shapes.push([h, h, h, h]);
    if (needFlat || axis === -1 || h === sh.max) continue;
    if (axis !== 1) shapes.push([h, h + 1, h + 1, h], [h + 1, h, h, h + 1]);
    if (axis !== 0) shapes.push([h, h, h + 1, h + 1], [h + 1, h + 1, h, h]);
  }
  const cur = [sh.nw, sh.ne, sh.se, sh.sw], work = s => s.reduce((t, v, k) => t + Math.abs(v - cur[k]), 0);
  shapes.sort((p, q) => work(p) - work(q));
  let err = 'Pendenza troppo ripida: livella il terreno';
  for (const s of shapes) {
    const r = reshape(d, new Map([[a, s[0]], [b, s[1]], [c2, s[2]], [e, s[3]]]), { maxChanged: 12, keepWater: true });
    if (r.ok) return r;
  }
  return { ok: false, error: err };
}

function planNet(p, c, path, bit) {
  const { draft: d, game } = p, W = game.world, n = W.size, L = path.length, idx = path.map(q => q.y * n + q.x), inRun = new Uint8Array(L), unit = c.tool.cost;
  for (const q of path) p.mark(q.x, q.y);
  let changed = 0, error = null;
  const bad = (k, msg) => { p.mark(path[k].x, path[k].y, false); error ??= msg; };
  const wetNew = k => d.get('water', idx[k]) && !(d.get('net', idx[k]) & NET.BRIDGE) && !d.get('bld', idx[k]);

  // --- bridges: each stretch of water needs two level, aligned banks (or the map border)
  for (let k = 0; k < L; k++) {
    if (inRun[k] || !wetNew(k)) continue;
    let z = k; while (z + 1 < L && wetNew(z + 1)) z++;
    if (!BRIDGE_MAX[bit]) { for (let q = k; q <= z; q++) bad(q, 'Le piste ciclabili passano l\'acqua solo su un ponte stradale'); k = z; continue; }
    let need = 0;
    const water = q => { const w = d.get('water', idx[q]), s = d.shape(path[q].x, path[q].y); need = Math.max(need, w === WATER.SEA ? d.sea + 1 : s.max); };
    for (let q = k; q <= z; q++) water(q);
    const reach = (from, dir, dig = false) => { // dig: may square off the bank it lands on
      for (let q = from, dry = 0; ; q += dir) {
        const o = q + dir;
        if (o < 0 || o >= L) {
          const t = path[q], ax = axisAt(path, q), far = dir > 0 ? 1 : -1, pr = path[q - dir];
          const edge = ax === 0 ? (t.x === W.x0 || t.x === W.x1 - 1) : ax === 1 ? (t.y === W.y0 || t.y === W.y1 - 1) : false;
          const outward = edge && pr && !d.inb(2 * t.x - pr.x, 2 * t.y - pr.y);
          return outward && far ? { q, level: null } : { error: 'Il ponte deve poggiare su due sponde' };
        }
        let lv = edgeLevel(d, path[q], path[o]);
        if (dig && lv < need && dry && !d.get('water', idx[o])) { const r = squareEdge(d, path[q], path[o], need); if (r) { lv = r.level; p.cost += earthwork(r.steps); } }
        if (!d.get('water', idx[o]) && lv >= need && !(d.get('net', idx[o]) & SPECIAL)) return { q, level: lv };
        if (d.get('water', idx[o])) { if (d.get('net', idx[o]) & NET.BRIDGE) return { error: 'Due ponti non possono unirsi sull\'acqua' }; water(o); } else if (++dry > 3) return { error: 'Sponda irregolare: livella il terreno accanto all\'acqua' };
      }
    };
    const bank = (from, dir) => { const r = reach(from, dir); return r.error && !/bordo|sull'acqua/.test(r.error) ? reach(from, dir, true) : r; }, A = bank(k, -1), B = bank(z, 1);
    if (A.error || B.error) { for (let q = k; q <= z; q++) bad(q, A.error || B.error); k = z; continue; }
    const a = A.q, b = B.q, len = b - a + 1;
    let msg = null;
    const from = Math.max(0, a - 1), to = Math.min(L - 1, b + 1), ax = from < to ? (path[from].x !== path[from + 1].x ? 0 : 1) : null;
    for (let q = from + 1; q <= to; q++) if ((path[q].x !== path[q - 1].x ? 0 : 1) !== ax) msg = 'I ponti devono essere diritti';
    const max = Math.round(BRIDGE_MAX[bit] * (game.state.year < 1930 ? 0.6 : game.state.year >= 2000 ? 1.3 : 1));
    if (!msg && A.level === null && B.level === null) msg = 'Il ponte deve poggiare su due sponde';
    if (!msg && len > max) msg = `Ponte troppo lungo: massimo ${max} caselle`;
    if (!msg && A.level !== null && B.level !== null && Math.abs(A.level - B.level) > Math.max(1, len >> 1)) msg = 'Le due sponde hanno quote troppo diverse';
    for (let q = a; q <= b && !msg; q++) msg = d.get('bld', idx[q]) ? 'Un edificio ostacola il ponte' : d.get('net', idx[q]) ? 'Un\'altra linea ostacola il ponte' : hazardError(d.get('hazard', idx[q])) || (d.shape(path[q].x, path[q].y).max > Math.max(A.level ?? 0, B.level ?? 0) ? 'Il terreno sporge sopra il ponte' : null);
    for (let q = a; q <= b; q++) {
      inRun[q] = 1;
      if (msg) { bad(q, msg); continue; }
      layNet(d, idx[q], bit | NET.BRIDGE); p.cost += unit * BRIDGE_MULT; changed++;
    }
    k = b;
  }

  // --- dry land
  const laid = [];
  for (let k = 0; k < L; k++) {
    if (inRun[k]) continue;
    const i = idx[k], { x, y } = path[k], v = d.get('net', i), axis = axisAt(path, k);
    if (v & bit) continue;
    const herr = hazardError(d.get('hazard', i));
    if (herr) { bad(k, herr); continue; }
    if (d.get('bld', i)) { bad(k, 'Un edificio blocca il percorso'); continue; }
    const o = overlay(d, n, i, bit, axis);
    if (o.error) { bad(k, o.error); continue; }
    if (!(v & SPECIAL)) {
      if (!fits(d.shape(x, y), bit, axis, o.needFlat)) {
        const r = grade(d, n, x, y, bit, axis, o.needFlat);
        if (!r.ok) { bad(k, r.error); continue; }
        p.cost += earthwork(r.steps);
      }
      const sh = d.shape(x, y);
      if (bit !== NET.WIRE && sh.kind !== 'flat' && !(sh.kind === 'slope' && (axis === null || sh.axis === axis))) p.cost += Math.ceil(unit * 0.5); // retaining walls
    }
    if (d.get('hazard', i) === HAZ.RUBBLE) p.cost += 1;
    if (v & NET.TUNNEL) d.set('net', i, v | bit); else layNet(d, i, bit); // the wood above a tunnel stays
    p.cost += unit * (o.factor || 1); changed++; laid.push([k, axis, o.needFlat]);
  }
  // grading one tile can tilt its neighbour: check the finished line
  for (const [k, axis, flat] of laid) { const { x, y } = path[k]; if (!(d.get('net', idx[k]) & SPECIAL) && !fits(d.shape(x, y), bit, axis, flat)) bad(k, 'Pendenza troppo ripida: livella il terreno'); }
  if (error) { p.error = error; return; }
  if (!changed) { p.error = 'Qui è già costruito'; return; }
  p.ok = true;
}
/** Makes the edge between two dry tiles level, at least `need` high. */
function squareEdge(d, a, b, need) {
  const s = d.size + 1, c = Math.max(a.y, b.y) * s + Math.max(a.x, b.x), e = a.y === b.y ? c + s : c + 1, h1 = d.H(c), h2 = d.H(e);
  for (const level of h1 >= h2 ? [h1, h2] : [h2, h1]) {
    if (level < need) continue;
    const r = reshape(d, new Map([[c, level], [e, level]]), { maxChanged: 8, keepWater: true });
    if (r.ok) return { level, steps: r.steps };
  }
  return null;
}
function edgeLevel(d, a, b) { // shared edge height when level, else -1
  const s = d.size + 1, X = Math.max(a.x, b.x), Y = Math.max(a.y, b.y), c = Y * s + X;
  const h1 = d.H(c), h2 = a.y === b.y ? d.H(c + s) : d.H(c + 1);
  return h1 === h2 ? h1 : -1;
}

function planTunnel(p, c) {
  const { draft: d, game } = p, n = game.world.size;
  let { x0: x, y0: y } = c;
  const dx0 = c.x1 - c.x0, dy0 = c.y1 - c.y0;
  p.mark(x, y);
  const lean = q => ({ x: q.ne + q.se - q.nw - q.sw, y: q.sw + q.se - q.nw - q.ne }); // which way the ground rises
  let dir = dx0 || dy0 ? (Math.abs(dx0) >= Math.abs(dy0) ? [Math.sign(dx0), 0] : [0, Math.sign(dy0)]) : null, sh = d.shape(x, y);
  const nope = e => { p.mark(c.x0, c.y0, false); p.error = e; }, FOOT = 'Parti ai piedi di una collina, dove il terreno comincia a salire';
  if (!dir) {
    const g = lean(sh);
    if (!g.x && !g.y) return nope(FOOT);
    dir = Math.abs(g.x) >= Math.abs(g.y) ? [Math.sign(g.x), 0] : [0, Math.sign(g.y)];
  }
  const axis = dir[0] ? 0 : 1, sgn = dir[0] + dir[1], rises = q => (axis ? lean(q).y : lean(q).x) * sgn > 0, regular = (q, rise) => q.kind === 'slope' && q.axis === axis && q.rise === rise;
  // a drag may begin on the plain: walk to the foot of the hill
  let walk = Math.max(Math.abs(dx0), Math.abs(dy0));
  while (!rises(sh) && walk-- > 0 && d.inb(x + dir[0], y + dir[1])) { x += dir[0]; y += dir[1]; sh = d.shape(x, y); }
  if (!rises(sh)) return nope(FOOT);
  p.tiles = []; p.seen.clear();
  // Mouths need a clean slope: cut one when the hill is ragged. rise = +1 along the axis, -1 against it.
  const cut = (X, Y, rise, lows) => {
    if (d.get('water', Y * n + X) || d.get('bld', Y * n + X)) return null;
    const [nw, ne, se, sw] = tileCorners(X, Y, n), near = rise > 0 ? (axis ? [nw, ne] : [nw, sw]) : axis ? [sw, se] : [ne, se], far = [nw, ne, se, sw].filter(k => !near.includes(k));
    for (const h of lows) {
      const r = reshape(d, new Map([...near.map(k => [k, h]), ...far.map(k => [k, h + 1])]), { maxChanged: 12, keepWater: true });
      if (r.ok) { p.cost += earthwork(r.steps); return d.shape(X, Y); }
    }
    return null;
  };
  if (!regular(sh, sgn)) { sh = cut(x, y, sgn, [sh.min, sh.min + 1]); if (!sh) return nope('Imbocco troppo ripido o irregolare: livella il terreno'); }
  const base = sh.min, run = [[x, y]];
  let end = null, err = null;
  for (let k = 1; !end && !err; k++) {
    const X = x + dir[0] * k, Y = y + dir[1] * k;
    if (!d.inb(X, Y)) { err = 'La galleria non sbuca da nessuna parte'; break; }
    if (k + 1 > TUNNEL_MAX) { err = `Galleria troppo lunga: massimo ${TUNNEL_MAX} caselle`; break; }
    const s = d.shape(X, Y); run.push([X, Y]);
    if (k >= 2 && regular(s, -sgn) && s.min >= base - 1 && s.min <= base + Math.max(0, (k >> 2))) {
      // the slope we are looking for is the foot: the ground beyond must not keep falling to our level
      const bx = X + dir[0], by = Y + dir[1], after = d.inb(bx, by) ? d.shape(bx, by) : null;
      if (s.min <= base || !after || after.kind === 'flat') { end = [X, Y]; break; }
    }
    if (s.min <= base) { if (k >= 2 && cut(X, Y, -sgn, [base, base - 1, base + 1].filter(h => h >= 0))) end = [X, Y]; else err = k < 2 ? 'Qui la collina è troppo sottile per una galleria' : 'La collina finisce in un punto irregolare: livella l\'uscita'; }
  }
  const kindAt = (X, Y) => (d.inb(X, Y) ? d.get('net', Y * n + X) : 0);
  if (!err) {
    const last = run.length - 1, own = new Set(run.map(([a, b]) => b * n + a));
    const v = kindAt(x - dir[0], y - dir[1]) | kindAt(end[0] + dir[0], end[1] + dir[1]) | (d.get('net', y * n + x) & ~SPECIAL);
    const bit = v & NET.ROAD ? NET.ROAD : v & NET.HIGHWAY ? NET.HIGHWAY : v & NET.RAIL ? NET.RAIL : NET.ROAD;
    if (!v) p.warning = 'Sarà stradale: per treni o superstrade porta prima la linea fino all\'imbocco';
    run.forEach(([X, Y], k) => {
      const i = Y * n + X, net = d.get('net', i), mouth = k === 0 || k === last;
      let e = hazardError(d.get('hazard', i));
      if (!e && d.get('bld', i)) e = 'Un edificio sorge sul tracciato della galleria';
      if (!e && d.get('water', i)) e = 'C\'è acqua sul tracciato della galleria';
      if (!e && net & SPECIAL) e = 'Un\'altra galleria o un ponte è sul tracciato';
      if (!e && net && !(net === NET.WIRE && !mouth) && !(mouth && net === bit)) e = 'Una linea in superficie è sul tracciato della galleria';
      if (!e && neighbours(i, n).some(j => !own.has(j) && d.get('net', j) & NET.TUNNEL)) e = 'Troppo vicino a un\'altra galleria';
      p.mark(X, Y, !e);
      if (e) { err ??= e; return; }
      const trees = d.get('trees', i), zone = d.get('zone', i);
      layNet(d, i, bit | NET.TUNNEL);
      if (!mouth && trees) d.set('trees', i, trees); // the wood above stays
      if (zone) d.set('zone', i, 0);
      p.cost += c.tool.cost;
    });
  } else for (const [X, Y] of run) p.mark(X, Y, false);
  if (err) { p.error = err; return; }
  p.ok = true;
}

// ------------------------------------------------------------------ buildings

/** Constraint checks shared by the place tool and by programmatic construction. Returns an error string or null. */
export function siteError(d, def, x, y) {
  const n = d.size;
  if (!d.inb(x, y) || !d.inb(x + def.w - 1, y + def.h - 1)) return 'Fuori dalla mappa';
  const fall = def.terrain === 'waterfall', wet = SITE_WATER[def.terrain] || 0;
  for (let yy = y; yy < y + def.h; yy++) for (let xx = x; xx < x + def.w; xx++) {
    const i = yy * n + xx, e = tileError(d, i, wet);
    if (e) return e;
  }
  const i = y * n + x;
  if (fall && d.shape(x, y).kind === 'flat') return 'Serve un pendio con acqua dolce: una cascata';
  if (def.terrain === 'coast' && !touchesSea(j => d.get('water', j), n, x, y, def.w, def.h)) return 'Va costruito in riva al mare';
  if (def.terrain === 'sea' && !nearLand(d, x, y, def.w, def.h)) return 'Va ormeggiato accanto alla riva';
  if (def.terrain === 'hill') { let t = 0; for (let yy = y; yy < y + def.h; yy++) for (let xx = x; xx < x + def.w; xx++) t += d.shape(xx, yy).min; if (t / (def.w * def.h) < d.sea + HILL) return `Va costruito in alto: almeno ${HILL} livelli sopra il mare`; }
  const around = bit => { for (let yy = y - 1; yy <= y + def.h; yy++) for (let xx = x - 1; xx <= x + def.w; xx++) { const ox = xx < x || xx >= x + def.w, oy = yy < y || yy >= y + def.h; if (ox !== oy && d.inb(xx, yy) && d.get('net', yy * n + xx) & bit) return true; } return false; };
  if ((def.adj === 'rail' || def.id === 't_junction') && !around(NET.RAIL)) return 'Va costruito accanto ai binari';
  if ((def.needsUnder === 'metro' || def.id === 't_junction') && !(d.get('under', i) & UNDER.METRO)) return 'Serve una galleria della metropolitana qui sotto';
  return null;
}
export const HILL = 3; // levels above the sea
/** The kind of water some buildings stand on. */
export const SITE_WATER = { waterfall: WATER.FRESH, sea: WATER.SEA };
function nearLand(d, x, y, w, h) { for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) if (d.inb(xx, yy) && !d.get('water', yy * d.size + xx)) return true; return false; }
const turnedDefs = new Map();
/** The same building seen from its side: front and depth swapped. */
export function turned(def) { if (def.w === def.h) return def; let t = turnedDefs.get(def.id); if (!t) turnedDefs.set(def.id, t = { ...def, w: def.h, h: def.w }); return t; }
function tileError(d, i, wet = 0) {
  const e = hazardError(d.get('hazard', i));
  if (e) return e;
  if (d.get('bld', i)) return 'C\'è già un edificio';
  if (d.get('net', i) & ~NET.WIRE) return 'C\'è una linea di trasporto'; // buildings conduct: a lone wire is absorbed
  const w = d.get('water', i);
  if (wet ? w !== wet : w) return wet === WATER.SEA ? 'Va costruito sul mare' : wet ? 'Serve un pendio con acqua dolce: una cascata' : 'Non si può costruire sull\'acqua';
  return null;
}

/** Sea tiles along the better of the two long sides of a footprint: how much of its front looks at the water. */
export function seaFront(w, x, y, dw, dh) {
  const sea = (a, b) => (w.inb(a, b) && w.water[b * w.size + a] === WATER.SEA ? 1 : 0); let one = 0, two = 0;
  if (dw >= dh) for (let k = x; k < x + dw; k++) { one += sea(k, y - 1); two += sea(k, y + dh); } else for (let k = y; k < y + dh; k++) { one += sea(x - 1, k); two += sea(x + dw, k); }
  return Math.max(one, two);
}
/** On the shore the long side looks at the sea; elsewhere the footprint stands as it was drawn. */
export const facesSea = (w, def, x, y) => def.terrain === 'coast' && def.w !== def.h && seaFront(w, x, y, def.h, def.w) > seaFront(w, x, y, def.w, def.h);
/** Places the footprint as asked; when the mayor has not chosen a side, it turns by itself to face the sea, or when only that way fits. */
function planPlace(p, c) {
  const def = BUILDINGS[c.tool.building], swap = c.turn ?? facesSea(p.game.world, def, c.x0, c.y0), a = swap ? turned(def) : def;
  p.size = { w: a.w, h: a.h, turn: a !== def }; placeOn(p, c, a);
  if (p.ok || c.turn !== null || def.w === def.h) return p;
  const b = a === def ? turned(def) : def, q = new Plan(p.game, c); q.size = { w: b.w, h: b.h, turn: b !== def }; placeOn(q, c, b);
  return q.ok ? q : p;
}
function placeOn(p, c, def) {
  const { draft: d, game } = p, n = game.world.size, { x0: x, y0: y } = c, wet = SITE_WATER[def.terrain] || 0;
  let clear = true;
  for (let yy = y; yy < y + def.h; yy++) for (let xx = x; xx < x + def.w; xx++) {
    if (!d.inb(xx, yy)) { clear = false; p.firstError ??= 'Fuori dalla mappa'; continue; }
    const e = tileError(d, yy * n + xx, wet);
    p.mark(xx, yy, !e, e); if (e) clear = false;
  }
  if (!clear) return;
  const fail = e => { for (const t of p.tiles) t.ok = false; p.error = e; };
  const site = siteError(d, def, x, y);
  if (site) return fail(site);
  if (!wet) {
    const r = def.terrain === 'coast' ? shoreSite(d, x, y, def.w, def.h) : levelSite(d, x, y, def.w, def.h);
    if (!r.ok && !gentle(d, x, y, def.w, def.h)) return fail(r.error); // stepped foundations do when digging is impossible
    if (r.ok) p.cost += earthwork(r.steps);
    // digging must not have moved the shoreline away
    const again = siteError(d, def, x, y);
    if (again) return fail(again);
  }
  stageBuilding(d, def.id, x, y, def.w, def.h, {});
  p.cost += def.cost; p.ok = true;
  if (!['leisure', 'power', 'honour'].includes(def.cat) && !roadNear(d, x, y, def.w, def.h, 3)) p.warning = 'Nessuna strada entro 3 caselle';
}
function roadNear(d, x, y, w, h, r) {
  for (let yy = y - r; yy < y + h + r; yy++) for (let xx = x - r; xx < x + w + r; xx++) if (d.inb(xx, yy) && d.get('net', yy * d.size + xx) & STREET) return true;
  return false;
}
function gentle(d, x, y, w, h) { let lo = 99, hi = 0; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const s = d.shape(xx, yy); lo = Math.min(lo, s.min); hi = Math.max(hi, s.max); } return hi - lo <= 1 && lo >= d.sea; }
/** Makes a footprint flat with little earthwork; prefers the most common height. */
export function levelSite(d, x, y, w, h) {
  const n = d.size, s = n + 1, cs = [], count = new Map();
  for (let yy = y; yy <= y + h; yy++) for (let xx = x; xx <= x + w; xx++) { const c = yy * s + xx, v = d.H(c); cs.push(c); count.set(v, (count.get(v) || 0) + 1); }
  if (count.size === 1) return { ok: true, steps: 0 };
  let err = null;
  for (const [v] of [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])) {
    if (v <= d.sea) continue;
    const r = reshape(d, new Map(cs.map(c => [c, v])), { maxChanged: cs.length + 28, keepWater: true });
    if (r.ok) return r;
    err ??= r.error;
  }
  return { ok: false, error: err === null || /dislivello/.test(err) ? 'Terreno troppo irregolare: livellalo prima' : err };
}

/** Seafront buildings keep their feet in the sand: corners shared with the sea stay, the others are terraced one step above it. */
function shoreSite(d, x, y, w, h) {
  const n = d.size, s = n + 1, want = new Map();
  for (let yy = y; yy <= y + h; yy++) for (let xx = x; xx <= x + w; xx++) {
    let wet = false;
    for (const [a, b] of [[xx, yy], [xx - 1, yy], [xx, yy - 1], [xx - 1, yy - 1]]) if (d.inb(a, b) && d.get('water', b * n + a) === WATER.SEA) wet = true;
    if (!wet) want.set(yy * s + xx, d.sea + 1); else if (d.H(yy * s + xx) < d.sea) want.set(yy * s + xx, d.sea); // foundations on the seabed
  }
  const r = reshape(d, want, { maxChanged: (w + 1) * (h + 1) + 28, keepWater: true });
  return r.ok ? r : { ok: false, error: /dislivello/.test(r.error) ? 'Terreno troppo irregolare: livellalo prima' : r.error };
}

export function stageBuilding(d, type, x, y, w, h, props) {
  const id = d.world.nextId + d.added.length, n = d.size, def = buildingDef(type);
  d.added.push(building({ id, type, x, y, w, h, variant: Math.floor(hash2(x - d.world.ox, y - d.world.oy, id) * 8), ...props }));
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    const i = yy * n + xx;
    d.set('bld', i, id);
    if (d.get('net', i)) d.set('net', i, 0);
    if (d.get('trees', i)) d.set('trees', i, 0);
    if (d.get('hazard', i)) { d.set('hazard', i, 0); d.set('hazardT', i, 0); }
    if (d.get('zone', i) && !(def.grown || def.cat === 'grow')) d.set('zone', i, 0);
  }
  return id;
}

// ------------------------------------------------------------------ apply / undo

class Box { constructor() { this.x0 = this.y0 = 1e9; this.x1 = this.y1 = -1; } add(x, y) { if (x < this.x0) this.x0 = x; if (y < this.y0) this.y0 = y; if (x > this.x1) this.x1 = x; if (y > this.y1) this.y1 = y; } get any() { return this.x1 >= 0; } out(w) { return { x0: Math.max(w.x0, this.x0), y0: Math.max(w.y0, this.y0), x1: Math.min(w.x1 - 1, this.x1), y1: Math.min(w.y1 - 1, this.y1) }; } }
/** Everything a later change could conflict with, packed in one exact number. */
const signature = (w, i) => ((((w.bld[i] * 512 + w.net[i]) * 4 + w.under[i]) * 4 + w.water[i]) * 16 + w.zone[i]) * 8 + w.hazard[i];

/** Writes a draft to the world, emits events and returns a journal able to revert it exactly. */
export function applyDraft(game, draft, { now } = {}) {
  const w = game.world, n = w.size, s = n + 1, j = { cells: [], heights: [], removed: [], added: [], nextId: w.nextId };
  for (const b of draft.removed.values()) { gone(game, b); w.buildings.delete(b.id); j.removed.push(b); }
  for (const l in draft.cells) for (const [i, v] of draft.cells[l]) { const old = w[l][i]; if (old !== v) { w[l][i] = v; j.cells.push([l, i, old, v]); } }
  if (w.own) for (let k = 0, K = j.cells.length; k < K; k++) { const [l, i] = j.cells[k], bit = l === 'net' ? 1 : l === 'under' ? 2 : 0, old = w.own[i]; if (old & bit) { w.disown(i, bit); j.cells.push(['own', i, old, w.own[i]]); } } // whoever changes a carried way takes it over
  if (w.farm) for (const i of new Set(j.cells.map(c => c[1]))) { const old = w.farm[i]; if (old && !farmable(w, i)) { w.farm[i] = 0; j.cells.push(['farm', i, old, 0]); } } // no field under what has just been laid
  if (draft.ground) for (const c of Float64Array.from(draft.ground.keys()).sort()) { const old = w.height[c], h = draft.ground.get(c); if (old !== h) { w.height[c] = h; j.heights.push([c, old, h]); } }
  for (const b of draft.added) { Object.assign(b, now); w.buildings.set(b.id, b); w.nextId = Math.max(w.nextId, b.id + 1); j.added.push(b); }
  j.nextIdAfter = w.nextId;
  const seen = new Set(), touch = i => seen.add(i);
  for (const c of j.cells) touch(c[1]);
  for (const [c] of j.heights) { const x = c % s, y = (c / s) | 0, i = y * n + x; if (w.inb(x, y)) touch(i); if (w.inb(x - 1, y)) touch(i - 1); if (w.inb(x, y - 1)) touch(i - n); if (w.inb(x - 1, y - 1)) touch(i - n - 1); }
  const touched = j.touched = [...seen]; j.check = Float64Array.from(touched, i => signature(w, i));
  j.count = touched.length;
  notify(game, j, j.removed, j.added); widened(game, j.cells);
  return j;
}
/** The rectangle of the town and the land it asks for follow what has been laid. */
function widened(game, cells) { if (game.horizon || game.world.grown) game.world.cover(cells); game.horizon?.built({ cells }); }
function notify(game, j, removed, added) {
  const n = game.world.size, s = n + 1, ter = new Box(), til = new Box();
  for (const [l, i] of j.cells) (l === 'water' ? ter : til).add(i % n, (i / n) | 0);
  for (const [c] of j.heights) { const x = c % s, y = (c / s) | 0; ter.add(x - 1, y - 1); ter.add(x, y); }
  if (ter.any) game.emit('terrain', ter.out(game.world));
  for (const b of removed) game.emit('building', { op: 'remove', b });
  for (const b of added) game.emit('building', { op: 'add', b });
  if (til.any) game.emit('tiles', til.out(game.world));
}
/** Cells of the fields do not decide whether a step can be undone: they come back only where the ground is still as the step left it, and only while there are fields. */
const fields = (w, j) => j.cells.filter(([l, i, , v]) => l !== 'farm' || w.farm && w.farm[i] === v);
const back = cells => cells.map(([l, i, old, v]) => [l, i, v, old]);
/** Reverts a journal. Refuses (returns false) when anything it touched has changed since. */
export function revertJournal(game, j) {
  const w = game.world;
  for (let k = 0; k < j.touched.length; k++) if (signature(w, j.touched[k]) !== j.check[k]) return false;
  const cells = fields(w, j); for (const [l, i, , v] of cells) if (w[l][i] !== v) return false;
  for (const [c, , h] of j.heights) if (w.height[c] !== h) return false;
  for (const b of j.added) if (w.buildings.get(b.id) !== b) return false;
  if (j.heights.length) { // a quake or a landslide next door may have moved the ground around: putting ours back must not open a cliff
    const s = w.size + 1, was = new Map(j.heights.map(([c, old]) => [c, old]));
    const W = { x0: w.x0, y0: w.y0, x1: w.x1 + 1, y1: w.y1 + 1 }; for (const [c, h] of was) for (const q of neighbours(c, s, W)) if (Math.abs(h - (was.get(q) ?? w.height[q])) > 1) return false;
  }
  for (const b of j.added) gone(game, b); for (const [l, i, old] of cells) w[l][i] = old;
  for (const [c, old] of j.heights) w.height[c] = old;
  for (const b of j.added) w.buildings.delete(b.id);
  if (j.removed.length) {
    for (const b of j.removed) w.buildings.set(b.id, b);
    const sorted = [...w.buildings.values()].sort((a, b) => a.id - b.id);
    w.buildings.clear();
    for (const b of sorted) w.buildings.set(b.id, b);
  }
  if (w.nextId === j.nextIdAfter) w.nextId = j.nextId;
  notify(game, { ...j, cells }, j.added, j.removed); widened(game, back(cells)); if (game.state.desk) for (const b of j.removed) built(game.sim, b, { back: true });
  return true;
}
/** For steps that only paint tiles (zones, clearing): takes back the tiles nobody has touched since. Returns how many of them out of how many. */
export function revertTiles(game, j) {
  const w = game.world, changed = new Set(); let some = 0;
  j.touched.forEach((i, k) => { if (signature(w, i) !== j.check[k]) changed.add(i); });
  const all = fields(w, j); for (const [l, i, , v] of all) if (w[l][i] !== v) changed.add(i);
  const cells = all.filter(c => !changed.has(c[1])); for (const [l, i, old] of cells) w[l][i] = old;
  some = j.touched.length - changed.size; if (some) { notify(game, { cells, heights: [] }, [], []); widened(game, back(cells)); }
  return [some, j.touched.length];
}
