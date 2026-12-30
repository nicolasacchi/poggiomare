// D - Film della città (docs/VITA.md, 7). Pure codec, used by the worker that writes and by the page that shows: it only reads the game, and never draws a number from it.
// The file and its safety are in server/film.mjs, the words of a record in film-codec.js.
import { NET, HAZ, WATER } from '../constants.js';
import { BUILDINGS } from '../catalog.js';
import * as C from './film-codec.js';
const { KIND, Out, Tiles } = C;

export const ready = true;

// ------------------------------------------------------------------------------------------------ what is on a tile
/** How tall what is built is, measured on the models of the page (world units); what is not here is .9. */
const HIGH = { e_yard: .6, e_basin: .3, e_silo: 1.2, f_hall: .9, f_shelter: .6, pp_coal: 2.8, pp_oil: 1.2, pp_gas: 1.1, pp_hydro: .6, pp_wind: 1.9, pp_solar: .3, pp_nuclear: 2, pp_tidal: .5, pp_geo: 1, pp_wave: .5, pp_fusion: 2.3, w_pump: .6, w_tower: 1.4, w_treat: .5, w_desal: .7, g_landfill: .5, g_recycle: 1, g_incin: 1.9, g_reuse: 1, s_police: 1.2, s_prison: 1.2, s_fire: 1.3, s_hospital: 1.5, s_clinic: .6, s_school: 1.1, s_college: 1.6, s_library: .7, s_museum: 1, t_bus: .5, t_rail: .8, t_metro: .5, t_ferry: .6, p_garden: .15, p_plaza: .15, p_big: .15, p_zoo: .3, p_arena: 1.4, p_marina: .15, p_beach: .06, m_battery: .5, pp_offshore: 1.9, m_heat: 1.3, m_capture: 1.4, m_charge: .3, m_mobility: .4, m_shore: .5, m_locker: .3, m_droneport: 1.5, m_mast: 2.4, m_control: 1.2, m_vertical: 1.9, hw_scalinata: 1, hw_vasche: .3, hw_loggia: 1.3, hw_teatro: 1, hw_orto: .3, hw_vivaio: .3, hw_ruota: 1.5, gw_gradoni: 2, gw_laguna: .3, gw_saline: 1.6, gw_deriva: 1.8, z_runway: .06, z_terminal: .6, z_tower: 2, z_hangar: .6, z_pier: .15, z_crane: 1.5, z_cargo: .5, v_istituto: .9, v_fondo: .6, v_pista: .35, v_calcolo: 1.1, v_scalo: .8, v_cucina: .8, v_polo: .7, v_teatri: 1, v_palazzo: 1.1, v_prove: 1.5 };
const CAT = { power: KIND.POWER, water: KIND.WATER, waste: KIND.WASTE, service: KIND.SERVICE, transport: KIND.TRANSPORT, leisure: KIND.LEISURE, honour: KIND.HONOUR, great: KIND.GREAT, port: KIND.PORT, airport: KIND.AIRPORT };
const OWN = { pp_wind: KIND.WIND, pp_offshore: KIND.WIND, pp_solar: KIND.SOLAR, z_runway: KIND.RUNWAY, w_tower: KIND.WATER };
const grew = /^([RCI][LH])_(\d)$/;
/** Tall homes and offices by level and by the age they were built in; low ones stay low. */
const rise = (g, n, level, age) => (g === 'RH' ? [.85, .95, 1.2, 1.25][age] + [.22, .4, .6, .85][age] * (level - 1) + n * .08 : g === 'CH' ? [1.2, 1.35, 1.3, 1.5][age] + [.32, .6, .98, 1.15][age] * (level - 1) + (n - 1) * .2 : g === 'IH' ? .9 + .15 * level + n * .12 : g === 'IL' ? .5 + .07 * level : g === 'CL' ? .4 + .07 * level : .4 + .06 * level);
const plain = new Map(); // kind of the types that do not grow: read only
/** The bits a building gives to all its tiles. year: when it was put up. */
export function codeOf(b, year) {
  const age = C.ageOf(year), m = grew.exec(b.type); let kind, tall; if (m) { kind = KIND[m[1]]; tall = rise(m[1], +m[2], Math.min(5, Math.max(1, b.level || 1)), age); }
  else { let p = plain.get(b.type); if (!p) { const d = Object.hasOwn(BUILDINGS, b.type) ? BUILDINGS[b.type] : null, root = b.type.replace(/^(gw_[a-z]+).*/, '$1'); p = { kind: OWN[b.type] ?? CAT[d?.cat] ?? KIND.SERVICE, tall: HIGH[root] ?? .9 }; if (plain.size < 400) plain.set(b.type, p); } ({ kind, tall } = p); }
  return kind | C.tallOf(tall) << 6 | (b.restored !== undefined ? C.RESTORED : 0) | (b.abandoned || b.decay > 65 ? C.FORLORN : 0) | age << 14;
}
const WAYS = NET.ROAD | NET.HIGHWAY | NET.RAIL;
const HAZARD = { [HAZ.FIRE]: KIND.FIRE, [HAZ.RUBBLE]: KIND.RUBBLE, [HAZ.RADIATION]: KIND.TOXIC, [HAZ.FLOOD]: KIND.FLOOD, [HAZ.RIOT]: KIND.FIRE, [HAZ.TOXIC]: KIND.TOXIC, [HAZ.LAVA]: KIND.LAVA };
/** Open land, with what grows on it (country-land.js). */
const land = (farm, i) => KIND.LAND | (farm ? (farm[i] & 15) << 6 : 0);
/** A tile without a building. */
function bare(w, i, x, y) {
  const hz = w.hazard[i]; if (hz) return HAZARD[hz] ?? KIND.RUBBLE; const net = w.net[i];
  if (net & WAYS) { const kind = net & NET.HIGHWAY ? KIND.HIGHWAY : net & NET.ROAD ? net & NET.TRAM ? KIND.TRAM : KIND.STREET : KIND.RAIL, like = kind === KIND.RAIL ? NET.RAIL : NET.ROAD | NET.HIGHWAY, n = w.size; const l = (y > w.y0 && w.net[i - n] & like ? 1 : 0) | (x < w.x1 - 1 && w.net[i + 1] & like ? 2 : 0) | (y < w.y1 - 1 && w.net[i + n] & like ? 4 : 0) | (x > w.x0 && w.net[i - 1] & like ? 8 : 0); return kind | l << 6 | (net & NET.BRIDGE || w.water[i] ? C.RESTORED : 0) | (net & NET.TUNNEL ? C.FORLORN : 0); }
  if (w.water[i]) return w.water[i] === WATER.FRESH ? KIND.FRESH : KIND.SEA; if (w.zone[i]) return KIND.ZONE + w.zone[i]; if (net & NET.WIRE) return KIND.WIRE; const t = w.trees[i]; return t ? KIND.TREES | Math.min(4, t) << 6 : land(w.farm, i);
}

/** The rectangle the film keeps, in places: the whole land while it is no wider than 2048 x 2048 or as much; beyond that a window of that size around the town, that only grows. was: that of the record before, in names. */
export function frameOf(w, was) {
  if (w.tiles <= C.MOST_TILES) return { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 }; const L = 2048, t = w.hull || w.settled() || w, side = (lo, hi, a, b, o) => { if (hi - lo <= L) return [lo, hi]; const mid = Math.round(((a + b) / 2 - o - L / 2) / 32) * 32 + o, s = Math.max(lo, Math.min(hi - L, mid)); return [s, s + L]; };
  if (was && was.w === L && was.h === L) return { x0: was.x0 + w.ox, y0: was.y0 + w.oy, x1: was.x0 + w.ox + L, y1: was.y0 + w.oy + L }; const [x0, x1] = side(w.x0, w.x1, t.x0, t.x1, w.ox), [y0, y1] = side(w.y0, w.y1, t.y0, t.y1, w.oy); return { x0, y0, x1, y1 };
}

// ------------------------------------------------------------------------------------------------ headlines
const WEIGHT = { gameover: 12, scenario: 11, disaster: 10, life: 9, work: 9, achievement: 8, honour: 8, strike: 7, modern: 6, news: 5, unlock: 4, link: 4 }, MONEY = /^sulla scrivania:|lettera riservata|: nessuno ha risposto|scegli|si può costruire|fiorin|\bcass[ae]\b|debit|prestit|bilanci|\d[\d. ]*\s*ƒ|ƒ\s*\d/i;
/** The three lines of a month worth remembering: nothing that somebody ordered, nothing about money, no invitation to do something, nothing of what is on the desk of the mayor: strangers see the film. */
export function headlinesOf(list) {
  const seen = new Set(), l = []; for (const [k, e] of (Array.isArray(list) ? list : []).entries()) {
    if (!e || e.actor || !WEIGHT[e.kind] || e.phase === 'end' || typeof e.text !== 'string' || MONEY.test(e.text)) continue; let t = e.text.replace(/: in corso$/, '').replace(/\s+/g, ' ').trim(); const first = /^(.{8,60}?)[.:;!?](\s|$)/.exec(t); if ([...t].length > 60) t = first ? first[1] : [...t].slice(0, 59).join('').replace(/\s+\S*$/, '') + '…'; if (!t || seen.has(t)) continue; seen.add(t); l.push({ t, k, w: WEIGHT[e.kind] + (e.alarm ? 2 : 0) });
  }
  return l.sort((a, b) => b.w - a.w || a.k - b.k).slice(0, 3).sort((a, b) => a.k - b.k).map(q => q.t);
}

// ------------------------------------------------------------------------------------------------ recording
const mix = (h, v) => Math.imul(h ^ v, 16777619) >>> 0, REST = 4096;
function linesOf(game, F) {
  const L = game.state.lines?.list; if (!Array.isArray(L)) return null; const { ox, oy, size } = game.world, l = []; let h = 2166136261;
  for (const q of L.slice(0, C.MOST_LINES)) { const route = []; if (Array.isArray(q.route)) for (const i of q.route.slice(0, C.MOST_ROUTE)) route.push([i % size - ox, ((i / size) | 0) - oy]); h = mix(mix(h, q.color | 0), q.mode === 'tram' ? 2 : q.mode === 'metro' ? 3 : 1); for (const [x, y] of route) h = mix(mix(h, x + 40000), y + 40000); l.push({ mode: q.mode, color: q.color | 0, route }); } return { list: l, hash: h };
}
/**
 * What has changed since `last`, the memory of this recorder (undefined at the start and whenever the city has been opened again: then it has to be a whole picture).
 * A generator, driven a few milliseconds at a time between one day and the next (server/city.mjs), so it yields every 4096 tiles or 500 buildings.
 * Its value: { bytes, whole, last }, or null when there is nothing to write. whole: it stands alone.
 * The memory is changed as it goes: 2 bytes for each tile and 4 for each block of 256 corners. Whoever stops half way must not go on from it.
 */
export function* record(game, last, headlines) {
  const w = game.world, S = game.state, n = w.size; if (!w || !w.tiles) return null; const F = frameOf(w, last), W = F.x1 - F.x0, H = F.y1 - F.y0, x0 = F.x0 - w.ox, y0 = F.y0 - w.oy, G = C.blocks(x0, y0, W, H); let left = REST;
  if (last && !(last.tiles instanceof Uint16Array && x0 <= last.x0 && y0 <= last.y0 && x0 + W >= last.x0 + last.w && y0 + H >= last.y0 + last.h)) last = undefined; // a smaller land is another land
  let m = last; if (!m || m.x0 !== x0 || m.y0 !== y0 || m.w !== W || m.h !== H) { // the land has grown: what was known moves to its new place, the rest is new
    m = { x0, y0, w: W, h: H, tiles: new Uint16Array(W * H), marks: new Uint32Array(G.across * G.down), district: 0, lines: 0, vote: '' };
    if (last) { for (let y = 0; y < last.h; y++) { m.tiles.set(last.tiles.subarray(y * last.w, (y + 1) * last.w), (y + last.y0 - y0) * W + last.x0 - x0); if ((left -= last.w) <= 0) { left = REST; yield; } } const g = C.blocks(last.x0, last.y0, last.w, last.h); for (let y = 0; y < g.down; y++) for (let x = 0; x < g.across; x++) m.marks[(y + g.b - G.b) * G.across + x + g.a - G.a] = last.marks[y * g.across + x]; Object.assign(m, { district: last.district, lines: last.lines, vote: last.vote }); }
  }
  // the buildings first, once each: a tile only asks which one it has
  const codes = new Map(); let k = 0; for (const b of w.buildings.values()) { codes.set(b.id, codeOf(b, S.startYear + Math.floor((b.builtDay ?? 0) / 360))); if (++k % 500 === 0) yield; }
  const body = new Out(4096), T = new Tiles(body), mem = m.tiles, { bld, net, zone, water, trees, hazard } = w;
  for (let y = F.y0; y < F.y1; y++) {
    const row = y * n, base = (y - F.y0) * W - F.x0; for (let x = F.x0; x < F.x1; x++) {
      const i = row + x, id = bld[i]; let v; if (id) { v = codes.get(id) ?? KIND.RUBBLE; if (hazard[i] === HAZ.FIRE) v = KIND.FIRE | v & 0x3c0; else { if (x > F.x0 && bld[i - 1] === id) v |= C.WEST; if (y > F.y0 && bld[i - n] === id) v |= C.NORTH; } }
      else if (net[i] | zone[i] | water[i] | trees[i] | hazard[i]) v = bare(w, i, x, y); else v = land(w.farm, i); if (mem[base + x] !== v) { mem[base + x] = v; T.put(base + x, v); }
    } if ((left -= W) <= 0) { left = REST; yield; }
  } T.end();
  // the ground, by blocks: a block that weighs what it weighed is the same
  let flags = last ? 0 : C.WHOLE, gap = 1, ground = false; const Q = n + 1, hgt = w.height, read = (X, Y) => hgt[(Y + w.oy) * Q + X + w.ox];
  for (let by = 0; by < G.down; by++) for (let bx = 0; bx < G.across; bx++) {
    const X0 = Math.max(x0, (G.a + bx) * 16) + w.ox, X1 = Math.min(x0 + W, (G.a + bx) * 16 + 15) + w.ox, Y0 = Math.max(y0, (G.b + by) * 16) + w.oy, Y1 = Math.min(y0 + H, (G.b + by) * 16 + 15) + w.oy; let h = mix(2166136261, (X1 - X0) * 16 + Y1 - Y0); for (let y = Y0; y <= Y1; y++) for (let i = y * Q + X0, to = y * Q + X1; i <= to; i++) h = Math.imul(h ^ hgt[i], 16777619); h = h >>> 0 || 1;
    const at = by * G.across + bx; if (m.marks[at] === h) gap++; else { m.marks[at] = h; body.int(gap); gap = 1; ground = true; C.block(body, x0, y0, W, H, G, bx, by, read); } if ((left -= 256) <= 0) { left = REST; yield; }
  } if (ground) { flags |= C.GROUND; body.int(0); }
  // what only some cities have: told when it is no longer what it was
  const D = w.district; if (D || m.district) {
    let h = 2166136261; if (D) for (let y = F.y0; y < F.y1; y++) { for (let i = y * n + F.x0, to = y * n + F.x1; i < to; i++) h = Math.imul(h ^ D[i], 16777619); if ((left -= W) <= 0) { left = REST; yield; } } h = D ? h >>> 0 || 1 : 0;
    if (h !== m.district || last && (last.w !== W || last.h !== H)) { m.district = h; flags |= C.DISTRICT; let run = 0, v = -1; for (let y = F.y0; y < F.y1; y++) { for (let i = y * n + F.x0, to = y * n + F.x1; i < to; i++) { const q = D ? D[i] : 0; if (q === v) run++; else { if (run) { body.int(run); body.u8(v); } run = 1; v = q; } } if ((left -= W) <= 0) { left = REST; yield; } } body.int(run); body.u8(v); }
  }
  const L = linesOf(game, F); if ((L?.hash ?? 0) !== m.lines) { m.lines = L?.hash ?? 0; flags |= C.LINES; C.routes(body, L?.list ?? []); yield; }
  const p = S.politics?.past?.at?.(-1), vote = p ? `${p.year} ${p.name} ${S.politics.past.length}` : ''; if (vote !== m.vote) { m.vote = vote; if (p && Number.isFinite(p.share)) { flags |= C.VOTE; body.int(Math.max(0, Math.min(9999, p.year | 0))); body.int(Math.max(0, Math.min(1000, Math.round(p.share * 10)))); body.text([...String(p.name)].slice(0, 40).join('')); } }
  const heads = headlinesOf(headlines); if (heads.length) flags |= C.HEADS; const o = new Out(256 + heads.length * 80); C.head(o, { flags, day: S.totalDays, year: S.year, month: S.month, people: S.population, x0, y0, w: W, h: H, sea: w.seaLevel, heads });
  const bytes = new Uint8Array(o.p + body.p); bytes.set(o.b.subarray(0, o.p)); bytes.set(body.b.subarray(0, body.p), o.p); return { bytes, whole: !last, last: m };
}
const whole = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
/** A whole picture of today, in names: Uint8Array. The first record of every reel, and again when changes would no longer follow (a city opened again). */
export function picture(game) { return whole(record(game, undefined, []))?.bytes ?? null; }

// ------------------------------------------------------------------------------------------------ reading
/** Heads of the records that can be used, in order: one that cannot be read takes with it all those that go on from it, up to the next whole one. Those beyond `most` units of work are left out. */
function* sift(frames, most = 6e8) {
  const out = []; let open = false, day = -1, work = 0, X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity, was = null, n = 0;
  for (const f of Array.isArray(frames) ? frames : []) {
    if (++n % 50 === 0) yield; const b = f?.bytes, H = b?.length && b.length <= C.RECORD_BYTES ? C.look(b) : null; if (!H || H.day <= day) { if (!H) open = false; continue; } const first = !!(H.flags & C.WHOLE); if (!first && (!open || H.x0 > was.x0 || H.y0 > was.y0 || H.x0 + H.w < was.x0 + was.w || H.y0 + H.h < was.y0 + was.h)) { open = false; continue; }
    const a = Math.min(X0, H.x0), c = Math.min(Y0, H.y0), d = Math.max(X1, H.x0 + H.w), e = Math.max(Y1, H.y0 + H.h); if ((d - a) * (e - c) > C.MOST_TILES || (work += H.work + (first ? H.w * H.h / 8 : 0)) > most) { open = false; continue; } X0 = a; Y0 = c; X1 = d; Y1 = e; open = true; was = H; day = H.day; out.push(Object.assign(H, { bytes: b, first }));
  }
  return { list: out, box: out.length ? { x0: X0, y0: Y0, w: X1 - X0, h: Y1 - Y0 } : null };
}
const blank = box => ({ ...box, tiles: new Uint16Array(box.w * box.h), ground: new Uint8Array((box.w + 1) * (box.h + 1)), district: null, lines: [], vote: null });
/** One record laid on a state. */
function lay(S, H, touch) { if (H.first) { S.tiles.fill(0); S.ground.fill(0); S.district = null; S.lines = []; S.vote = null; } const r = new C.In(H.bytes); C.readHead(r); const q = C.readBody(r, H, S, touch); if (q.lines) S.lines = q.lines; if (q.vote) S.vote = q.vote; return q; }

/** Seconds of thought between two pictures kept in memory: units of work of readBody. 60 ms on a slow telephone. */
const KEY = 5e5, KEYS = 40 << 20;
export class Reel {
  constructor(list, box) {
    this.list = list.map(({ bytes, ...q }) => q); this.records = list; this.box = box; this.from = list[0].day; this.to = list.at(-1).day; this.duration = this.to - this.from; this.S = blank(box); this.k = -1; this.keys = []; const one = box.w * box.h * 3 + box.w * 2; this.most = Math.max(1, Math.floor(KEYS / one)); this.since = 0; this.total = list.reduce((s, q) => s + q.work, 0); this.gap = Math.max(KEY, this.total / this.most);
  }
  /** The record a day belongs to: the last one that is not after it. */
  find(day) { const l = this.records; let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l[m].day <= day) a = m; else b = m - 1; } return a; }
  step(touch) {
    const H = this.records[++this.k], q = lay(this.S, H, touch); this.since += H.work; if (this.since >= this.gap && this.keys.length < this.most && !(this.keys.at(-1)?.k >= this.k)) { const S = this.S; this.keys.push({ k: this.k, tiles: S.tiles.slice(), ground: S.ground.slice(), district: S.district?.slice() ?? null, lines: S.lines, vote: S.vote }); this.since = 0; } return q;
  }
  /**
   * Goes to a day. Returns what is to be seen: { day, year, month, people, headlines, vote, x0, y0, w, h (the land of that day), box (of the whole film), tiles, ground, district, lines, sea,
   * changed: the tiles that are no longer what they were, as places in `box`, or null when it has to be looked at from the beginning; soil: the ground has moved }.
   */
  seek(day) {
    const to = this.find(day); let all = this.k < 0, soil = all, parts = all, l = [];
    let key = null; for (const q of this.keys) if (q.k <= to && (!key || q.k > key.k)) key = q; if (to < this.k || key && key.k > this.k + 1) { all = soil = parts = true; const S = this.S; if (key && !(this.k <= to && this.k > key.k)) { S.tiles.set(key.tiles); S.ground.set(key.ground); S.district = key.district?.slice() ?? null; S.lines = key.lines; S.vote = key.vote; this.k = key.k; this.since = 0; } else if (to < this.k) { this.k = -1; this.since = 0; } }
    while (this.k < to) { const first = this.records[this.k + 1].first; if (first) all = soil = true; const q = this.step(all ? null : (i, n) => { if (l.length + n > 60000) all = true; else for (let j = 0; j < n; j++) l.push(i + j); }); if (q.ground) soil = true; if (q.lines || q.district || first) parts = true; }
    const H = this.records[this.k], S = this.S; return this.at = { index: this.k, day: H.day, year: H.year, month: H.month, people: H.people, headlines: H.heads, vote: S.vote, x0: H.x0, y0: H.y0, w: H.w, h: H.h, sea: H.sea, box: this.box, tiles: S.tiles, ground: S.ground, district: S.district, lines: S.lines, changed: all ? null : l, soil, parts };
  }
}
/** Reads a reel: [{ day, whole, bytes }] -> an object the viewer walks (duration, seek(day), at), or null when nothing in it can be read. */
export function reel(frames) { return whole(reelSteps(frames)); }
/** The same in slices, for a page that must not stand still. */
export function* reelSteps(frames) { const { list, box } = yield* sift(frames); if (!list.length) return null; const R = new Reel(list, box); let n = 0; while (R.k < list.length - 1) { R.step(null); if ((n += R.records[R.k].work + 500) > 4e5) { n = 0; yield; } } return R; }

// ------------------------------------------------------------------------------------------------ thinning
/** How sparse a film gets, by age: years by the month, years by the quarter, then every so many months. Tried in this order until it fits. */
export const SPARSE = [[5, 25, 12], [3, 15, 12], [2, 8, 12], [1, 5, 24], [1, 3, 60], [0, 0, 120]];
/** One level of thinning: the records to keep, made anew where they have to tell more than one month. The last state is exactly the same. Pure and in slices. */
export function* thinSteps(frames, [months, quarters, far]) {
  const { list, box } = yield* sift(frames, Infinity); if (!list.length) return null; const last = list.at(-1), ages = list.map(q => (last.day - q.day) / 360), slot = (q, k) => (ages[k] <= months ? `m${k}` : ages[k] <= quarters ? `q${Math.floor((q.year * 12 + q.month) / 3)}` : `y${Math.floor((q.year * 12 + q.month) / far)}`);
  const out = [], S = blank(box), K = blank(box); let heads = [], vote = null, sure = false /* the record before was kept as it is, or tells the same */, was = null;
  for (let k = 0; k < list.length; k++) {
    const H = list[k], keep = !k || k === list.length - 1 || slot(H, k) !== slot(list[k + 1], k + 1); lay(S, H); if (H.vote) vote = H.vote; for (const t of H.heads) if (!heads.includes(t)) heads.push(t); yield;
    if (!keep) { sure = false; continue; }
    if (!k || sure && !H.first) out.push({ day: H.day, whole: !!H.first, bytes: H.bytes });
    else {
      const small = H.x0 <= was.x0 && H.y0 <= was.y0 && H.x0 + H.w >= was.x0 + was.w && H.y0 + H.h >= was.y0 + was.h, o = new Out(4096), some = []; if (!small) for (const f of ['tiles', 'ground']) K[f].fill(0); if (!small) { K.district = null; K.lines = []; }
      for (let j = 0; j < 3 && j < heads.length; j++) some.push(heads[Math.floor(j * heads.length / Math.min(3, heads.length))]); let flags = small ? 0 : C.WHOLE; const body = new Out(4096), T = new Tiles(body), at = (H.y0 - box.y0) * box.w + H.x0 - box.x0;
      for (let y = 0; y < H.h; y++) { const q = at + y * box.w; for (let x = 0; x < H.w; x++) if (S.tiles[q + x] !== K.tiles[q + x]) T.put(y * H.w + x, S.tiles[q + x]); if ((y & 127) === 127) yield; } T.end();
      const G = C.blocks(H.x0, H.y0, H.w, H.h), R = box.w + 1, read = (X, Y) => S.ground[(Y - box.y0) * R + X - box.x0]; let gap = 1, soil = false; for (let by = 0; by < G.down; by++) for (let bx = 0; bx < G.across; bx++) { const X0 = Math.max(H.x0, (G.a + bx) * 16), X1 = Math.min(H.x0 + H.w, (G.a + bx) * 16 + 15), Y0 = Math.max(H.y0, (G.b + by) * 16), Y1 = Math.min(H.y0 + H.h, (G.b + by) * 16 + 15); let same = true; for (let Y = Y0; Y <= Y1 && same; Y++) for (let i = (Y - box.y0) * R + X0 - box.x0, to = i + X1 - X0; i <= to; i++) if (S.ground[i] !== K.ground[i]) { same = false; break; } if (same) gap++; else { body.int(gap); gap = 1; soil = true; C.block(body, H.x0, H.y0, H.w, H.h, G, bx, by, read); } } if (soil) { flags |= C.GROUND; body.int(0); }
      const D = S.district; if (D && (!K.district || D.some((v, i) => v !== K.district[i])) || !D && K.district) { flags |= C.DISTRICT; let run = 0, v = -1; for (let y = 0; y < H.h; y++) for (let i = at + y * box.w, to = i + H.w; i < to; i++) { const q = D ? D[i] : 0; if (q === v) run++; else { if (run) { body.int(run); body.u8(v); } run = 1; v = q; } } body.int(run); body.u8(v); } yield;
      if (S.lines !== K.lines) { flags |= C.LINES; C.routes(body, S.lines); } if (vote) { flags |= C.VOTE; body.int(vote.year); body.int(Math.round(vote.share * 10)); body.text(vote.name); } if (some.length) flags |= C.HEADS;
      C.head(o, { ...H, flags, heads: some }); const bytes = new Uint8Array(o.p + body.p); bytes.set(o.b.subarray(0, o.p)); bytes.set(body.b.subarray(0, body.p), o.p); out.push({ day: H.day, whole: !small, bytes });
    }
    K.tiles.set(S.tiles); K.ground.set(S.ground); K.district = S.district?.slice() ?? null; K.lines = S.lines; heads = []; vote = null; sure = true; was = H;
  }
  return out;
}
/** Which records to give up when the file is too large: the older the sparser. Returns the frames to keep, some of them made anew; the same ones when nothing in them can be read. weigh(frame): what one costs on the disk. */
export function thin(frames, most, weigh = f => f.bytes.length + 13) { let best = null; for (const s of SPARSE) { const l = whole(thinSteps(frames, s)); if (!l) return frames; best = l; if (l.reduce((n, f) => n + weigh(f), 8) <= most) break; } return best; }
