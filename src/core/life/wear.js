// E - La città che si consuma (docs/vita/E-usura.md). Condition by square of streets, pipes, drains, rails and public buildings; bridges one by one. State in state.wear.
// What every hook may do and when it is called: docs/VITA2.md, 3. The constants and the formulas that need only the slot are in wear-table.js: the window and the commands read the same ones.
// Chance: none of its own is kept. What has to be uncertain comes from a hash of the seed, the day and the place, so nothing is drawn from the city's dice and a town opened again goes on the same.
import { NET, UNDER, WATER, HAZ } from '../constants.js';
import { DEPTS } from '../sim/state.js';
import { TOOL_PRICE, LINE_KEEP, BRIDGE } from '../model.js';
import { buildingDef } from '../catalog.js';
import { defOf } from '../sim/shared.js';
import { instalment } from '../sim/economy.js';
import { spanAt } from '../networks.js';
import { SimRng, hashSeed, clamp, clamp01, curve, florins } from '../sim/util.js';
import * as desk from './desk.js';
import * as times from './times.js';
import { hubsOf } from './lines-names.js';
import { GRAIN, MOST, FRESH, GROUPS, GROUP_OF, BRIDGES, KINDS, KIND_WORD, LIFE, SPAN_LIFE, MONTHS, SPAN_MONTHS, POLICY, W, dear, mending, leakOf, policyOf, mean, bill, worth, forecast, spread, MOOD, SLOWER, wornStep, ACCIDENTS, GARAGE, CLOUDBURST } from './wear-table.js';

export const ready = true;
export const commands = {
  upkeep: { dept: 'all' }, set_upkeep: { dept: (game, i) => upkeepDepts(i) }, set_streets: { dept: 'strade' },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game) { return { policy: { strade: 'normale', binari: 'normale', acqua: 'normale', edifici: 'normale', ponti: 'normale' }, when: 'subito', streets: 'normale', kerbs: 'libera', since: game.state.totalDays }; }
/** What switching off leaves behind and has to be put right, before the slot goes: the fund goes back to the cash. */
export function end(game) { const p = game.state.wear?.purse || 0; if (p > 0) game.earn(p, 'grants'); }
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export function leaving(game) { const w = game.state.wear, l = ['Strade, tubi ed edifici tornano a non consumarsi: lo stato di ogni zona si perde.']; if (w?.purse > 0) l.push(`Il fondo dei lavori, ${florins(w.purse)}, torna nella cassa.`); if (w?.spans?.some(s => s.state)) l.push('I ponti chiusi o limitati riaprono.'); return l; }

const DEPT_OF = { strade: 'strade', binari: 'strade', ponti: 'strade', acqua: 'acqua', edifici: 'servizi' };
/** Every department a change of upkeep is about: that of its kind, or who keeps the accounts when it is about all of them. */
export function upkeepDepts(i) { const l = new Set(); if (i.policy !== undefined || i.when !== undefined) l.add(i.kind ? DEPT_OF[i.kind] : 'sindaco'); if (i.mend !== undefined) l.add('strade'); if (i.drains !== undefined) l.add('acqua'); return [...l]; }

// ------------------------------------------------------------------------------------------------ small things
const YEAR = 360, CIVIL = { transport: 'transport', leisure: 'parks', honour: 'parks', great: 'parks' };
/** A fraction that goes with the city, the day and a word: the same for who plays on and for who opens the save. */
const luck = (state, what) => new SimRng(hashSeed(`${state.seed}:usura:${what}`)).next();
const grainOf = slot => slot.grain ?? GRAIN, keyAt = (w, g, x, y) => `${Math.floor((x - w.ox) / g)}_${Math.floor((y - w.oy) / g)}`;
/** The square of a tile, by place. */
export const cellOf = (game, x, y) => keyAt(game.world, grainOf(game.state.wear), x, y);
/** What people call a place. */
export function nearBy(world, x, y) { const n = hubsOf(world, [{ id: 0, stops: [{ id: 1, x, y }] }])[0]?.name || 'il centro'; return /^(Via|Piazza|Viale|Largo|Corso|Salita)/.test(n) ? n : `zona ${n}`; }
const wears = new WeakMap(), isWear = d => { if (!d || d.g) return false; let v = wears.get(d); if (v === undefined) wears.set(d, v = d.cat !== 'power' && !(d.power > 0) && !/^(z_|gw)/.test(d.id)); return v; }; // asked for every building, every month
const deptOf = d => d.dept || (d.service ? (d.service === 'prison' ? 'police' : d.service) : CIVIL[d.cat]);
/** Florins in a bridge or a tunnel. */
export function spanValue(w, tiles) { const v = w.net[tiles[0]]; return tiles.length * (v & NET.TUNNEL ? TOOL_PRICE.tunnel : ((v & NET.HIGHWAY ? TOOL_PRICE.highway : 0) + (v & NET.ROAD ? TOOL_PRICE.road : 0) + (v & NET.RAIL ? TOOL_PRICE.rail : 0) + (v & NET.TRAM ? TOOL_PRICE.tram : 0)) * BRIDGE); }
const WAYS = NET.ROAD | NET.HIGHWAY | NET.RAIL | NET.TRAM | NET.BIKE | NET.RAMP;
/** The bridge or tunnel of a record, as it stands now: { tiles, tunnel, value, price }, or null when it is no longer there. */
export function spanOn(w, s) { if (!w.inb(s.at.x, s.at.y)) return null; const i = s.at.y * w.size + s.at.x; if (!(w.net[i] & (NET.BRIDGE | NET.TUNNEL)) || !(w.net[i] & WAYS)) return null; const q = spanAt(w, s.at.x, s.at.y); if (!q) return null; const value = spanValue(w, q.tiles); return { tiles: q.tiles, tunnel: q.flag === NET.TUNNEL, value, price: Math.max(1, Math.round(mending(value, s.c / 10) * W.span)) }; }
/** The record of the bridge that stands on this tile, or null. */
export function spanHere(game, x, y) { const w = game.world, l = game.state.wear?.spans; if (!l?.length || !w.inb(x, y) || !(w.net[y * w.size + x] & (NET.BRIDGE | NET.TUNNEL))) return null; const q = spanAt(w, x, y); if (!q) return null; const on = new Set(q.tiles); return l.find(s => on.has(s.at.y * w.size + s.at.x)) ?? null; }

// ------------------------------------------------------------------------------------------------ what each square owns
const blank = key => ({ key, v: [0, 0, 0, 0, 0], roads: 0, load: 0, cross: 0, hot: 0, paved: 0, green: 0, land: 0, sea: 0, low: 0, people: 0, villas: 0, jobs: 0, basin: 0, silo: 0, keep: [0, 0, 0, 0, 0], age: 0, blds: 0 });
const squareAt = (cells, key) => { let c = cells.get(key); if (!c) cells.set(key, c = blank(key)); return c; };
const COST = { road: TOOL_PRICE.road, highway: TOOL_PRICE.highway, bike: TOOL_PRICE.bike, rail: TOOL_PRICE.rail, tram: TOOL_PRICE.tram, metro: TOOL_PRICE.metro * .35, pipe: TOOL_PRICE.pipe }, KEEP = { ...LINE_KEEP }; // read for every tile: two small records of their own
/** Sixteen rows of `survey`, in a plain function: the engine compiles those while they run, the body of a generator only between two calls. row: the squares met by the rows of now, so that their names are written once. */
function rowsOf({ world: w, n, area: A }, g, only, S, from, to) {
  const { net, under, water, bld, trees, traffic, height, own, ox, oy } = w, { cells, seen, grid } = S, row = [], STREET = NET.ROAD | NET.HIGHWAY, OVER = NET.BRIDGE | NET.TUNNEL, SEA = WATER.SEA, ROAD = NET.ROAD, level = w.seaLevel, M = n + 1; let last = NaN;
  for (let y = from; y < to; y++) {
    const Y = Math.floor((y - oy) / g), X0 = Math.floor((A.x0 - ox) / g), base = y * n; if (Y !== last) { last = Y; row.length = 0; for (let X = X0; X * g + ox < A.x1; X++) { const key = `${X}_${Y}`; row.push(!only || only.has(key) ? squareAt(cells, key) : null); } if (Y > S.top) { S.top = Y; for (const c of row) grid.push(c); } }
    for (let q = 0; q < row.length; q++) {
      const c = row[q], x0 = Math.max(A.x0, (X0 + q) * g + ox), x1 = Math.min(A.x1, (X0 + q + 1) * g + ox); if (!c) continue; let land = 0, sea = 0, paved = 0, green = 0; const { v: V, keep } = c;
      for (let x = x0, i = base + x0; x < x1; x++, i++) {
        const v = net[i]; if (water[i]) { if (water[i] === SEA) sea++; if (!v) continue; } land++;
        if (v & STREET || bld[i]) paved++; else if (trees[i]) green++; const u = under[i]; if (!v && !u || own && own[i] & 1) continue; // the region keeps what it carried here
        if (v & OVER) { if (v & WAYS && !seen.has(i)) { const s = spanAt(w, x, y); if (s) { for (const t of s.tiles) seen.add(t); S.spans.push(s); } } } else if (v) {
          if (v & ROAD) { const T = traffic[i], cross = (x + 1 < w.x1 && net[i + 1] & ROAD ? 1 : 0) + (x > w.x0 && net[i - 1] & ROAD ? 1 : 0) + (y + 1 < w.y1 && net[i + n] & ROAD ? 1 : 0) + (y > w.y0 && net[i - n] & ROAD ? 1 : 0) > 2, h = y * M + x; V[0] += COST.road; keep[0] += KEEP.road; c.roads++; c.load += T; if (cross) c.cross++; c.hot += T / 255 * (cross ? 2.5 : 1); if (Math.min(height[h], height[h + 1], height[h + M], height[h + M + 1]) - level <= 1.5) c.low++; }
          if (v & (NET.HIGHWAY | NET.RAMP)) { V[0] += COST.highway; keep[0] += KEEP.highway; c.roads++; c.load += traffic[i]; } if (v & NET.BIKE) { V[0] += COST.bike; keep[0] += KEEP.bike; }
          if (v & NET.RAIL) { V[3] += COST.rail; keep[1] += KEEP.rail; } if (v & NET.TRAM) { V[3] += COST.tram; keep[1] += KEEP.tram; }
        }
        if (u & UNDER.METRO) { V[3] += COST.metro; keep[1] += KEEP.metro; } if (u & UNDER.PIPE) { V[1] += COST.pipe; V[2] += W.drain; keep[2] += KEEP.pipe; }
      }
      c.land += land; c.sea += sea; c.paved += paved; c.green += green;
    }
  }
}
/** What a building adds to its square. */
function owned(S, { w, A, X0, Y0, W: across, only, g, today }, b) {
  const d = defOf(b.type); if (!d) return; const c = b.x >= A.x0 && b.x < A.x1 && b.y >= A.y0 && b.y < A.y1 ? S.grid[(Math.floor((b.y - w.oy) / g) - Y0) * across + Math.floor((b.x - w.ox) / g) - X0] : !only || only.has(keyAt(w, g, b.x, b.y)) ? squareAt(S.cells, keyAt(w, g, b.x, b.y)) : null; if (!c) { if (b.type === 'e_basin' && !b.abandoned) S.wide.push(['basin', b]); return; } c.blds++; c.age += Math.max(0, today - (b.builtDay ?? 0)) / YEAR; if (b.abandoned) return;
  if (d.g) { if (d.sector === 'R') { c.people += b.people || 0; if (d.grow === 'RL') c.villas += b.people || 0; } else c.jobs += b.people || 0; return; } c.jobs += d.jobs || 0; if (d.housing) c.people += b.people || 0; if (d.cat === 'leisure') c.green += d.w * d.h;
  if (b.type === 'e_yard') S.yards++; else if (b.type === 'e_basin' || b.type === 'e_silo') S.wide.push([b.type === 'e_basin' ? 'basin' : 'silo', b]); if (isWear(d)) { c.v[4] += d.cost; c.keep[3] += d.cost * W.building; }
}
/** One pass over the worked land and one over the buildings: value of each kind, streets, crossings, traffic, what is built, low streets, people. only: a Set of squares, when the others do not matter. */
export function* survey(sim, g = GRAIN, only = null) {
  const { world: w, state, area: A } = sim, cells = new Map(), X0 = Math.floor((A.x0 - w.ox) / g), S = { cells, spans: [], seen: new Set(), grid: [] /* the squares again, row by row: null for one that does not matter */, top: -Infinity, wide: [], yards: 0 }; let k = 0;
  for (let y = A.y0; y < A.y1; y += 16) { rowsOf(sim, g, only, S, y, Math.min(A.y1, y + 16)); if (y + 16 <= A.y1) yield; }
  yield; const at = { w, A, X0, only, Y0: Math.floor((A.y0 - w.oy) / g), W: Math.floor((A.x1 - 1 - w.ox) / g) - X0 + 1, g, today: state.totalDays }; for (const b of w.buildings.values()) { if ((++k & 1023) === 0) yield; owned(S, at, b); }
  const { wide } = S;
  for (const [what, b] of wide) { const X = Math.floor((b.x - w.ox) / g), Y = Math.floor((b.y - w.oy) / g); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = cells.get(`${X + i}_${Y + j}`); if (c) c[what] += i || j ? .5 : 1; } }
  for (const [key, c] of cells) if (!c.v.some(v => v > 0)) cells.delete(key); return { cells, spans: S.spans, yards: S.yards };
}
/** A town wider than the bound: four squares become one, by what they are worth. */
function coarser(slot) {
  const g = grainOf(slot) * 2, was = slot.was || {}, V = {}, C = {}; for (const k in slot.cells) { const [x, y] = k.split('_').map(Number), to = `${Math.floor(x / 2)}_${Math.floor(y / 2)}`, v = V[to] ??= [0, 0, 0, 0, 0], c = C[to] ??= [0, 0, 0, 0, 0]; for (let j = 0; j < 5; j++) if (slot.cells[k][j] >= 0) { const m = Math.max(1, was[k]?.[j] || 0); v[j] += m; c[j] += m * slot.cells[k][j]; } }
  slot.cells = {}; slot.was = {}; for (const k in V) { slot.cells[k] = V[k].map((v, j) => (v ? Math.round(C[k][j] / v) : -1)); slot.was[k] = V[k].map(Math.round); } slot.works = []; slot.grain = g;
}

// ------------------------------------------------------------------------------------------------ the month
export function* month(sim, { newYear } = {}) {
  const { state, world: w, n } = sim, slot = state.wear, t = state.totalDays, lean = desk.lean(sim), summer = state.month >= 5 && state.month <= 8, first = !slot.cells; let changed = false;
  slot.purse = Math.round((slot.purse || 0) + bill(slot, lean).fund / 12); // what the accounts of this month have just taken for the works
  let S = yield* survey(sim, grainOf(slot)); while (S.cells.size > MOST && grainOf(slot) < 64) { coarser(slot); S = yield* survey(sim, grainOf(slot)); }
  const G = grainOf(slot), k2 = (G / GRAIN) ** 2, names = [...S.cells.keys()].sort().slice(0, MOST), old = slot.cells || {}, was = slot.was || {}, cells = {}, now = {}; const Q = GROUPS.map((_, g) => policyOf(slot, g, lean)), wet = .9 + .25 * (state.weather.wetness ?? .4), worn = 1 + .6 * Math.max(0, 1 - state.funding.transport / 100);
  // --- each square grows older, in one go: an answer from the desk may write on the squares between two turns
  const E = curve(ACCIDENTS, state.year) * W_HURT[slot.streets === 'calma' && lean ? 'normale' : slot.streets], garage = curve(GARAGE, state.year), cars = state.year < 1950 ? 0 : (state.modern?.cars?.total || 0) / Math.max(1, state.population);
  const need = [0, 0, 0, 0, 0], care = [0, 0, 0, 0, 0], sum = [0, 0, 0, 0, 0], all = [0, 0, 0, 0, 0], T = { slot, first, k2, Q, wet, worn, E, garage, cars, need, care, sum, all, backlog: 0, hurt: 0, calm: 0, stalls: 0, tight: 0, people: 0, low: 0, streets: 0, mains: 0 };
  for (const k of names) { const v = cells[k] = S.cells.get(k).v.map(Math.round); now[k] = older(T, k, S.cells.get(k), v, old[k], was[k] ?? v, new SimRng(hashSeed(`${state.seed}:${k}:${t}`))); }
  const { backlog, hurt, calm, stalls, tight, people, low, streets, mains } = T;
  slot.cells = now; slot.was = cells; yield;
  // --- bridges and tunnels, one by one
  const at = i => i % n + '_' + ((i / n) | 0), known = new Map((slot.spans || []).map(s => [s.at.x + '_' + s.at.y, s])); let next = 1; for (const s of known.values()) next = Math.max(next, s.id + 1); const spans = [];
  for (const q of S.spans) {
    if (spans.length >= 200) break; let s = null; for (const i of q.tiles) if ((s = known.get(at(i)))) break; const tunnel = q.flag === NET.TUNNEL, value = spanValue(w, q.tiles); let load = 0, sea = false; for (const i of q.tiles) { load = Math.max(load, w.traffic[i] / 255); sea ||= w.water[i] === WATER.SEA; }
    if (!s) { const home = S.cells.get(keyAt(w, G, q.tiles[0] % n, (q.tiles[0] / n) | 0)), age = first && home?.blds ? home.age / home.blds : 0; s = { id: next++, at: { x: q.tiles[0] % n, y: (q.tiles[0] / n) | 0 }, c: Math.round(10 * clamp(FRESH - Math.min(38, 50 * age / SPAN_LIFE), 57, FRESH)) }; } else s = { ...s, at: { ...s.at } };
    const r = 100 / (12 * SPAN_LIFE) * (.7 + .9 * load) * (sea && !tunnel ? 1.3 : 1) * (.6 + .8 * (1 - s.c / 1000)) * Q[BRIDGES].rush; s.c = clamp(Math.floor(s.c - r * 10 + luck(state, `${t}:${s.at.x - w.ox}:${s.at.y - w.oy}`)), 0, 1000); need[BRIDGES] += value / SPAN_LIFE * dear(52); s.load = load; s.tiles = q.tiles; s.value = value; s.tunnel = tunnel; spans.push(s); known.delete(s.at.x + '_' + s.at.y);
  }
  spans.sort((a, b) => a.id - b.id);
  // --- works that end, works that begin
  let spent = 0; const jobs = []; for (const o of slot.works || []) { o.left--; if (o.left > 0) jobs.push(o); else if (now[o.cell]?.[o.kind] >= 0 && !(o.tiles?.length && w.net[o.tiles[0]] & (NET.BRIDGE | NET.TUNNEL))) now[o.cell][o.kind] = Math.max(now[o.cell][o.kind], FRESH * 10); }
  const cash = v => { sim.charge('wear', v); return v; }, night = slot.when === 'notte' ? W.nightPrice : 1, yards = Math.min(2, S.yards, 1 + Math.floor(state.population / 25000)), off = (1 - .06 * yards) * night, room = Math.min(40, 2 + Math.ceil(names.length / 5) + (Q.some(q => q === POLICY.previeni) ? 1 : 0) + 3 * yards) * (slot.when === 'estate' && summer ? 2 : 1), quick = state.times?.prop === 'works' ? 1 : 0;
  const mend = (s, own) => { const price = Math.max(1, Math.round(mending(s.value, s.c / 10) * W.span * off)); if (own) slot.purse -= price; else cash(price); spent += price; if (s.state === 'shut' || s.state === 'limit') changed = true; s.c = FRESH * 10; delete s.state; s.day = t; if (jobs.length < 40) jobs.push({ cell: keyAt(w, G, s.at.x, s.at.y), kind: 0, left: SPAN_MONTHS, tiles: s.tiles.slice(0, 12) }); };
  for (const s of spans) { const P = Q[BRIDGES], c = s.c / 10; if (P.pay && c < (P === POLICY.previeni ? W.early : W.tired) && mending(s.value, c) * W.span * off <= slot.purse) { const told = s.state; mend(s, true); if (told) desk.news(sim, 'wearMended', { name: spanName(w, s), x: s.at.x, y: s.at.y }, 'good'); } }
  const list = []; for (const k of names) for (let j = 0; j < 5; j++) { const c = now[k][j] / 10, P = Q[GROUP_OF[j]]; if (c < 0 || P.floor + MOOD <= c) continue; const under = P.floor + spread(k, j) - c; if (under <= 0 || j < 3 && slot.when === 'estate' && !summer && c >= W.urgent || jobs.some(o => o.cell === k && o.kind === j)) continue; list.push([under + (j === 2 ? 4 : 0), k, j, Math.max(1, Math.round(mending(cells[k][j], c) * off))]); }
  list.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[2] - b[2])); const opened = [];
  for (const [, k, j, price] of list) { if (jobs.length >= Math.min(40, room)) break; if (price > slot.purse && (now[k][j] >= W.urgent * 10 || lean || !state.sandbox && state.funds < price)) continue; const own = Math.min(slot.purse, price); slot.purse -= own; if (price > own) cash(price - own); spent += price; const o = { cell: k, kind: j, left: Math.max(1, MONTHS[j] - quick) }; jobs.push(o); if (j < 3) opened.push(o); }
  if (opened.length) yield* stretches(sim, S, G, opened); slot.works = jobs; if (slot.separate && (slot.convert || 0) < 100) slot.convert = Math.min(100, (slot.convert || 0) + W.convert);
  // --- the state of the bridges, and what is asked
  slot.spans = spans; for (const s of spans) if (ages(sim, s, t)) changed = true; // on the slot before anything is asked: the cards look there
  slot.spans = spans.filter(s => !s.gone).map(({ id, at: p, c, state: st, day }) => ({ id, at: p, c, ...(st ? { state: st } : {}), ...(day === undefined ? {} : { day }) }));
  // --- the month in figures
  const c = all.map((v, j) => (v ? Math.round(10 * sum[j] / v) : -1)); delete slot.over;
  slot.sum = { c, backlog: Math.round(backlog), leak: Math.round(1e4 * leakOf(c[1] < 0 ? null : c[1] / 10)) / 1e4, hurt: Math.round(100 * hurt / Math.max(1, state.population) * 1000) / 100, tight: people ? Math.round(1e4 * tight / people) / 1e4 : 0, low: streets ? Math.round(1e4 * low / streets) / 1e4 : 0, blocked: slot.spans.filter(s => s.state === 'shut').length, need: need.map(v => Math.round(v * 10) / 10), care: care.map(v => Math.round(v * 10) / 10), calm: Math.round(calm), stalls: Math.round(stalls), mains: Math.round(mains) };
  slot.spent = [...(slot.spent || []).slice(-11), spent]; asks(sim, slot, S, t);
  // --- streets that are looked after are noticed, month after month
  const kept = c[0] < 0 || state.population < 200 ? 0 : clamp01((c[0] / 10 - 68) / 14); if (kept > 0) desk.thank(sim, W.good * kept); if (newYear && kept >= 1 && t - slot.since > 5 * YEAR && luck(state, 'vanto' + state.year) < .2) desk.news(sim, 'wearGood', { streets: Math.round(c[0] / 10) }, 'good');
  if (changed) { sim.traffic.stale(); sim.game.touchUtilities(); } sim.game.emit('life', { of: 'wear' });
}
const W_HURT = { scorre: W.flowHurt, normale: 1, calma: W.calmHurt };
const DEAR = dear(52);
/** One square, one month older: its new conditions; what it adds to the figures of the town goes in T. v: what it is worth now, w: a month ago, c1: its conditions then. A function of its own, so that the engine compiles it. */
function older(T, k, c, v, c1, w, born) {
  const { slot, first, k2, Q, wet, worn, E, garage, cars, need, care, sum, all } = T, q = [], salt = 1 + .35 * clamp01(c.sea / 90 / k2), busy = c.roads ? c.load / c.roads / 255 : 0, age = c.blds ? c.age / c.blds : 0;
  for (let j = 0; j < 5; j++) {
    const dice = born.next(); if (!(v[j] > 0)) { q.push(-1); continue; } const g = GROUP_OF[j], load = j ? 1 : .55 + 1.6 * busy; let c0 = c1?.[j] ?? -1;
    if (c0 < 0) c0 = first ? 10 * clamp(FRESH - Math.min(45, 50 * age / LIFE[j]) + clamp(age, 0, 8) * spread(k, j) / 9, 40, FRESH) : 10 * FRESH; else if (v[j] > w[j]) c0 = (c0 * w[j] + 1000 * (v[j] - w[j])) / v[j]; // what has just been laid is new
    const x = Math.max(0, c0 / 10 - 100 / (12 * LIFE[j]) * load * salt * (j ? 1 : wet) * (j === 0 || j === 3 ? worn : 1) * (.6 + .8 * (1 - c0 / 1000)) * Q[g].rush); q.push(clamp(Math.floor(x * 10 + dice), 0, 1000)); // whole numbers, right on average
    need[g] += v[j] / LIFE[j] * load * salt * .8 * DEAR; sum[j] += x * v[j]; all[j] += v[j]; if (x < 52) T.backlog += mending(v[j], x);
  }
  for (let g = 0; g < 4; g++) care[g] += c.keep[g]; T.mains += v[2]; const cs = q[0] < 0 ? 100 : q[0] / 10; T.streets += c.roads; if (cs < W.limit) T.low += c.roads;
  T.hurt += c.hot * E * .45 * (1 + .5 * clamp01((60 - cs) / 60)); if (c.roads >= 30 * k2) T.calm += c.cross * W.calmCross + c.roads * W.calmTile;
  if (cars > 0 && c.people > 0) { const paid = slot.kerbs === 'pagamento' ? .8 : 1, places = Math.max(1, c.roads * 14 - c.cross * 6 + c.silo * W.silo), r = ((c.people - c.villas) * cars * (1 - garage) + c.villas * cars * .25 + c.jobs * .12 * Math.min(1, cars * 2) * (slot.kerbs === 'residenti' ? .5 : 1)) * paid / places; T.tight += clamp01((r - 1) / 3) * c.people; if (r > .7) T.stalls += places * W.stall; }
  T.people += c.people; return q;
}
/** The busiest street of the square, up to six tiles in a row: where the barriers stand. */
function* stretches(sim, S, G, opened) {
  const { world: w, n, area: A } = sim, by = new Map(opened.map(o => [o.cell, []])); for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) { const i = y * n + x; if (!(w.net[i] & NET.ROAD) || w.net[i] & (NET.BRIDGE | NET.TUNNEL | NET.HIGHWAY)) continue; by.get(keyAt(w, G, x, y))?.push(i); } yield;
  for (const o of opened) { const l = by.get(o.cell); if (!l.length) continue; const top = Math.max(...l.map(i => w.traffic[i])), most = l.filter(i => w.traffic[i] === top), from = most[spread(o.cell, o.kind) + 9 > 0 ? (spread(o.cell, o.kind) + 9) % most.length : 0], here = new Set(l), out = [from]; let i = from; for (const [a, b] of [[1, 0], [0, 1]]) { const run = [from]; for (const s of [1, -1]) for (i = from + s * (b * n + a); run.length < 6 && here.has(i); i += s * (b * n + a)) run.push(i); if (run.length > out.length) out.splice(0, out.length, ...run); } o.tiles = out.sort((p, q) => p - q); }
}
const isTunnel = (w, s) => s.tunnel ?? !!(w.net[s.at.y * w.size + s.at.x] & NET.TUNNEL);
export const spanName = (w, s) => `${isTunnel(w, s) ? 'La galleria' : 'Il ponte'} di ${nearBy(w, s.at.x, s.at.y)}`;
/** The ending that goes with it: chiuso, chiusa. */
export const spanEnds = (w, s) => (isTunnel(w, s) ? 'a' : 'o');
/** A tired bridge: first the limit, then the closure. true when what may pass has changed. It falls only where a person has chosen to keep it open, after a year at least and three warnings. A closed one asks nothing more: the fund mends it, or who governs does, from its page. */
function ages(sim, s, t) {
  const { state } = sim, c = s.c / 10, told = { name: spanName(sim.world, s), x: s.at.x, y: s.at.y }, ask = kind => desk.put(sim, { kind, at: { ...s.at }, data: { cost: Math.round(mending(s.value, c) * W.span) } }), be = (what, news) => { s.state = what; s.day = t; desk.news(sim, news, told, 'bad'); return true; };
  if (s.state === 'risk') {
    if (s.tunnel) return c < W.fall ? be('shut', 'wearShut') : false; const since = t - (s.day ?? t); if (since > 0 && since % 120 < 30) desk.news(sim, 'wearWarn', told, 'bad');
    if (!(c < W.fall && since > W.risk) || state.times?.blow || luck(state, `crollo:${t}:${s.id}`) >= W.chance) return false; fall(sim, s, told); return s.gone = true;
  }
  if (s.state === 'shut' || c >= W.limit) return false; const fresh = s.state !== 'limit' && be('limit', 'wearLimit'); if (c >= W.shut) { if (s.load * 255 > 20) ask('bridge_tired'); return fresh; }
  return ask('bridge_shut') || waits(state, 'bridge_shut', s) ? fresh : be('shut', 'wearShut');
}
const waits = (state, kind, s) => [state.desk?.open, ...(state.desk?.queue || [])].some(m => m?.kind === kind && m.at?.x === s.at.x && m.at?.y === s.at.y);
function fall(sim, s, told) {
  const D = sim.game.disasters, w = sim.world, n = w.size, bits = w.net[s.tiles[0]] & (WAYS | NET.BRIDGE), data = { cost: Math.round(s.value), len: s.tiles.length, axis: s.tiles[1] === s.tiles[0] + n ? 1 : 0, bits }; for (const i of s.tiles) { D.cut(i); if (!w.water[i] && !w.hazard[i] && !w.bld[i]) D.setHaz(i, HAZ.RUBBLE); }
  D.flush(); sim.dirtyUtilities = true; sim.game.touchUtilities(); desk.thank(sim, -8); desk.news(sim, 'wearFall', told, 'bad'); times.bridgeFell(sim, s.at, data);
}
const laidOn = (w, m) => Array.from({ length: m.data.len }, (_, k) => (m.at.y + (m.data.axis ? k : 0)) * w.size + m.at.x + (m.data.axis ? 0 : k));
/** Can the bridge that fell be laid again where it was? m: the matter of F, with place, length, axis and what passed over it. */
export const canRelay = (w, m) => m.data.len > 0 && m.data.len < 200 && w.inb(m.at.x, m.at.y) && w.inb(m.at.x + (m.data.axis ? 0 : m.data.len - 1), m.at.y + (m.data.axis ? m.data.len - 1 : 0)) && laidOn(w, m).every(i => !(w.net[i] & ~NET.WIRE) && !w.bld[i] && !w.zone[i]);
/** Lays it: 'rifai' as new, 'provvisorio' for one at a time. */
export function relay(sim, m, how) {
  const w = sim.world, n = w.size, slot = sim.state.wear; if (!canRelay(w, m)) return false; const l = laidOn(w, m), t = sim.state.totalDays; for (const i of l) { if (w.hazard[i] === HAZ.RUBBLE) w.hazard[i] = 0; if (w.trees[i]) w.trees[i] = 0; w.net[i] |= m.data.bits & (WAYS | NET.BRIDGE); }
  sim.game.emit('tiles', { x0: l[0] % n, y0: (l[0] / n) | 0, x1: l.at(-1) % n, y1: (l.at(-1) / n) | 0 }); const id = (slot.spans || []).reduce((a, s) => Math.max(a, s.id), 0) + 1, s = { id, at: { ...m.at }, c: how === 'rifai' ? 1000 : 440, ...(how === 'rifai' ? {} : { state: 'limit' }), day: t }; if ((slot.spans ??= []).length < 200) slot.spans.push(s);
  if (how === 'rifai' && (slot.works ??= []).length < 40) slot.works.push({ cell: keyAt(w, grainOf(slot), m.at.x, m.at.y), kind: 0, left: 6, tiles: l.slice(0, 12) }); sim.dirtyUtilities = true; sim.game.touchUtilities(); return true;
}

// ------------------------------------------------------------------------------------------------ rain
/** The drains of a square against the rain of today: over 0, the water stays in the street. */
export const doubled = (slot, key) => (slot.convert || 0) > 0 && (spread(key, 7) + 9) * 100 / 19 < slot.convert;
/** What the drains of a square take, from the slot alone: without the ponds. */
function holds(sim, slot, key) {
  const { state } = sim, q = slot.cells?.[key]?.[2], fall = state.month === 9 || state.month === 10 ? .1 : 0;
  return (.38 + .72 * (q === undefined || q < 0 ? FRESH : q / 10) / 100) * (doubled(slot, key) ? W.room : 1) * (1 - (policyOf(slot, 2, desk.lean(sim)) === POLICY.previeni ? .3 : 1) * fall) * (1 - .4 * clamp01(sim.wasteRatio));
}
function swallow(sim, slot, c, heavy) {
  const L = sim.state.ordinances, built = Math.max(0, c.paved / Math.max(1, c.land) - .12 * c.green / Math.max(1, c.land) - (L.acqua_piovana ? .03 : 0) - (L.tetti_vivi ? .03 : 0));
  return heavy * (.46 + .58 * built) * (.85 + W.lowland * c.low / Math.max(1, c.roads)) - (holds(sim, slot, c.key) + W.basin * Math.min(1, c.basin));
}
/** The squares where this rain could stay in the street if they were all stone and all low: the others need not be looked at. */
function mayFlood(sim, slot, heavy) { const most = heavy * 1.04 * (.85 + W.lowland), out = new Set(); for (const k in slot.cells) if (slot.cells[k][2] >= 0 && most > holds(sim, slot, k)) out.add(k); return out; }
/** After the weather of the day, and after F has had its say. true when something `effects` reads has changed. */
export function rain(sim) {
  const { state, world: w, n } = sim, slot = state.wear, t = state.totalDays, sky = state.weather, last = slot.floods?.at(-1); if (last && t - last.day > 0 && t - last.day < 5) sim.dirtyUtilities = true; // the water has gone: the streets are open again for everybody on the same day
  const storm = sky.type === 'storm'; if (!slot.cells || !slot.sum || !storm && !(sky.type === 'rain' && sky.wetness > .82) || last && t - last.day < W.again) return false;
  const heavy = (storm ? 1 : .88) * curve(CLOUDBURST, state.year) * (.5 - .088 * Math.log(1 - luck(state, 'pioggia' + t))); if (heavy < .55) return false; const near = mayFlood(sim, slot, heavy); if (!near.size) return false; // most rains are only rain
  const it = survey(sim, grainOf(slot), near); let r = it.next(); while (!r.done) r = it.next(); const S = r.value, hit = []; for (const c of S.cells.values()) if (c.v[2] && c.roads >= 8) { const v = swallow(sim, slot, c, heavy); if (v > 0) hit.push([v, c]); } if (!hit.length) return false;
  hit.sort((a, b) => b[0] - a[0] || (a[1].key < b[1].key ? -1 : 1)); const all = hit.length, mixed = hit.filter(q => !doubled(slot, q[1].key)).length, G = grainOf(slot), A = sim.area, D = sim.game.disasters; let first = null, wet = 0;
  for (const [v, c] of hit.slice(0, 4)) {
    const [X, Y] = c.key.split('_').map(Number), l = []; for (let y = Math.max(A.y0, Y * G + w.oy); y < Math.min(A.y1, (Y + 1) * G + w.oy); y++) for (let x = Math.max(A.x0, X * G + w.ox); x < Math.min(A.x1, (X + 1) * G + w.ox); x++) { const i = y * n + x; if (w.net[i] & NET.ROAD && !(w.net[i] & (NET.BRIDGE | NET.TUNNEL)) && !w.hazard[i] && !w.bld[i]) l.push([w.minH(x, y), i]); }
    if (!l.length) continue; l.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const [, from] = l[0], fx = from % n, fy = (from / n) | 0; l.sort((a, b) => a[0] + Math.hypot(a[1] % n - fx, ((a[1] / n) | 0) - fy) * .4 - b[0] - Math.hypot(b[1] % n - fx, ((b[1] / n) | 0) - fy) * .4 || a[1] - b[1]);
    for (const [, i] of l.slice(0, clamp(3 + Math.round(v * 30), 3, 10))) { D.setHaz(i, HAZ.FLOOD, v > .15 ? 3 : 2); wet++; } first ??= { x: fx, y: fy }; const q = slot.cells[c.key]; if (q && q[2] > 50) q[2] -= 50;
  }
  if (!first) return false; D.flush(); sim.dirtyUtilities = true; slot.floods = [...(slot.floods || []).slice(-11), { at: first, day: t, n: Math.min(4, all) }]; slot.over = clamp((slot.over || 0) + mixed, 0, 400); if (!slot.over) delete slot.over;
  desk.news(sim, 'wearFlood', { place: nearBy(w, first.x, first.y), n: Math.min(4, all), tiles: wet, x: first.x, y: first.y }, 'bad'); sim.game.emit('life', { of: 'wear' }); return true;
}

// ------------------------------------------------------------------------------------------------ the questions
/** Two floods in the same square within three years. */
export function floodedTwice(game) { const slot = game.state.wear, t = game.state.totalDays, seen = new Map(); for (const f of slot?.floods || []) { if (t - f.day > 3 * YEAR) continue; const k = cellOf(game, f.at.x, f.at.y); if (seen.has(k)) return f; seen.set(k, f); } return null; }
/** Florins to double the drains that are still single. */
export const drainsPrice = game => { const s = game.state.wear; return Math.round((s?.sum?.mains || 0) * W.separate); };
function asks(sim, slot, S, t) {
  const f = !slot.separate && floodedTwice(sim.game); if (f && !(S.cells.get(cellOf(sim.game, f.at.x, f.at.y))?.basin >= 1)) desk.put(sim, { kind: 'drains', at: { ...f.at }, data: { cost: drainsPrice(sim.game) } });
  if (slot.sum.backlog > .6 * sim.lastIncome && slot.sum.backlog > 400 && !desk.lean(sim)) desk.put(sim, { kind: 'bill' });
}
/** Up to three free lots of two by two in the square of the flood, the lowest first. */
export function basinSites(game, at) {
  const w = game.world, n = w.size, def = buildingDef('e_basin'); if (!def || (def.year || 0) > game.state.year) return []; const G = grainOf(game.state.wear), X = Math.floor((at.x - w.ox) / G) * G + w.ox, Y = Math.floor((at.y - w.oy) / G) * G + w.oy, l = [], used = new Set(), free = i => !w.bld[i] && !w.zone[i] && !w.net[i] && !w.water[i] && !w.trees[i] && !w.hazard[i];
  for (let y = Y; y < Y + G - 1; y++) for (let x = X; x < X + G - 1; x++) { if (!w.inb(x, y) || !w.inb(x + 1, y + 1)) continue; const q = [y * n + x, y * n + x + 1, (y + 1) * n + x, (y + 1) * n + x + 1]; if (!q.every(free)) continue; let lo = 99, hi = 0; for (const i of q) { lo = Math.min(lo, w.minH(i % n, (i / n) | 0)); hi = Math.max(hi, w.maxH(i % n, (i / n) | 0)); } if (hi - lo <= 1) l.push([lo, y * n + x, q]); }
  l.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const out = []; for (const [, i, q] of l) { if (out.length >= 3) break; if (q.some(j => used.has(j))) continue; for (const j of q) used.add(j); out.push(i); } return out;
}
const find = (game, m) => (m.at ? spanHere(game, m.at.x, m.at.y) : null), years = v => `${v} ${v === 1 ? 'anno' : 'anni'}`;
/** Mends a bridge at once, on the slot it is given: who does it pays outside. */
export function mendSpan(game, slot, id) { const s = slot.spans?.find(q => q.id === id), q = s && spanOn(game.world, s); if (!q) return false; s.c = FRESH * 10; delete s.state; s.day = game.state.totalDays; if ((slot.works ??= []).length < 40) slot.works.push({ cell: keyAt(game.world, grainOf(slot), s.at.x, s.at.y), kind: 0, left: SPAN_MONTHS, tiles: q.tiles.slice(0, 12) }); return true; }
const put_right = (sim, s) => mendSpan(sim.game, sim.state.wear, s.id);
export const kinds = {
  bridge_tired: {
    needs: ['at', 'cost'], valid: (sim, m) => { const s = find(sim.game, m); return !!s && s.state === 'limit' && s.c >= W.shut * 10; },
    card(game, m) {
      const s = find(game, m), q = spanOn(game.world, s), later = Math.max(1, Math.round((s.c / 10 - W.shut) / (100 / SPAN_LIFE * 1.3)));
      return { title: `${spanName(game.world, s)} è stanc${spanEnds(game.world, s)}`, text: `Sta a ${Math.round(s.c / 10)} su 100. Per prudenza adesso si passa uno alla volta, senza autobus né tram, e davanti si fa la coda.`, def: 'limita', choices: [
        { id: 'ripara', label: 'Ripara adesso', price: q?.price || 1, then: 'Torna come nuovo. Per tre mesi c’è il cantiere, poi passano tutti.' },
        { id: 'limita', label: 'Lascia il limite', price: 0, then: `Non costa nulla. Continua a consumarsi: fra circa ${years(later)} andrà chiuso, e ripararlo costerà di più.` }] };
    },
    answer(sim, m, choice) { const s = find(sim.game, m); if (!s) return; if (choice === 'ripara') put_right(sim, s); },
  },
  bridge_shut: {
    needs: ['at', 'cost'], valid: (sim, m) => { const s = find(sim.game, m); return !!s && s.state !== 'risk' && s.state !== 'shut' && s.c < W.shut * 10; },
    card(game, m) {
      const s = find(game, m), q = spanOn(game.world, s), o = spanEnds(game.world, s), tunnel = !!q?.tunnel;
      return { title: `${spanName(game.world, s)} non è più sicur${o}`, text: `Sta a ${Math.round(s.c / 10)} su 100: i tecnici chiedono di chiuderl${o}. Riparare adesso costa più di qualche anno fa.`, def: 'chiudi', choices: [
        { id: 'ripara', label: 'Ripara adesso', price: q?.price || 1, then: 'Riapre a tutti e torna come nuovo, dopo tre mesi di cantiere.' }, { id: 'chiudi', label: 'Chiudi', price: 0, then: 'Non passa più nessuno e il traffico cerca un’altra strada. Riapre quando il fondo dei lavori può ripararl' + o + ', o quando lo decidi tu dalla sua scheda.' },
        { id: 'aperto', label: tunnel ? 'Tienila aperta' : 'Tienilo aperto', price: 0, then: tunnel ? 'Resta aperta finché regge, poi si chiude da sola.' : 'Contro il parere dei tecnici. Dopo un anno, se non lo ripari, può crollare.' }] };
    },
    answer(sim, m, choice) { const s = find(sim.game, m); if (!s) return; const t = sim.state.totalDays; if (choice === 'ripara') put_right(sim, s); else if (choice === 'aperto') { s.state = 'risk'; s.day = t; } else if (s.state !== 'shut') { s.state = 'shut'; s.day = t; desk.news(sim, 'wearShut', { name: spanName(sim.world, s), x: s.at.x, y: s.at.y }, 'bad'); } },
  },
  drains: {
    needs: ['at', 'cost'], valid: sim => !sim.state.wear?.separate,
    card(game, m) {
      const cost = drainsPrice(game), sites = basinSites(game, m.at), one = buildingDef('e_basin')?.cost || 150, place = nearBy(game.world, m.at.x, m.at.y);
      return { title: `${place} finisce sott’acqua`.replace(/^zona/, 'La zona'), text: 'Due allagamenti in tre anni nello stesso posto. Pioggia e scarichi corrono nello stesso tubo: quando piove forte non basta.', def: 'pulizia', choices: [
        { id: 'pulizia', label: 'Pulizia straordinaria', price: 0, then: 'La fa la squadra dei lavori. Le fogne di quella zona respirano per qualche anno.' },
        { id: 'vasche', label: sites.length > 1 ? `Scava ${sites.length} vasche di pioggia` : 'Scava una vasca di pioggia', price: sites.length * one, allowed: sites.length > 0, why: 'In quella zona non c’è un prato libero di due caselle per due.', then: 'Prati bassi che raccolgono l’acqua e la lasciano andare piano: lì gli allagamenti quasi spariscono.' },
        { id: 'raddoppia', label: 'Raddoppia le fogne', price: Math.max(1, cost), then: 'Pioggia da una parte, scarichi dall’altra, in tutta la città. Servono venti mesi e non si torna indietro. Anche il mare ringrazia.' }] };
    },
    answer(sim, m, choice) {
      const slot = sim.state.wear; if (choice === 'raddoppia') { slot.separate = true; return; } if (choice === 'vasche') { const w = sim.world; for (const i of basinSites(sim.game, m.at)) sim.game.addBuilding('e_basin', i % w.size, (i / w.size) | 0); return; }
      const X = cellOf(sim.game, m.at.x, m.at.y), q = slot.cells?.[X]; if (q && q[2] >= 0) q[2] = Math.min(1000, q[2] + 150);
    },
  },
  bill: {
    valid: sim => (sim.state.wear?.sum?.backlog || 0) > .4 * sim.lastIncome,
    card(game, m) {
      const s = game.state, slot = s.wear, due = Math.round(slot.sum?.backlog || 0), tenth = Math.max(1, Math.round(due / 10)), most = Math.floor(Math.min(due, s.loanLimit || 0) / 500) * 500, now = forecast(slot, slot.policy, 10).cost, ten = now.reduce((a, v) => a + v, 0) / 10;
      return { title: 'Il conto delle cose rimandate', text: `Strade, tubi ed edifici da rifare valgono ${florins(due)}. Lasciando tutto com’è, nei prossimi dieci anni se ne andranno circa ${florins(Math.max(0, ten))} l’anno in riparazioni d’urgenza.`, def: 'avanti', choices: [
        { id: 'avanti', label: 'Avanti così', price: 0, then: 'Si ripara solo quello che cade a pezzi. È la strada che costa di più, un poco alla volta.' },
        { id: 'piano', label: 'Un piano di dieci anni', price: tenth, then: 'La manutenzione passa a Normale per tutto, e il primo decimo va subito nel fondo dei lavori.' },
        { id: 'prestito', label: 'Un prestito per i lavori', price: 0, loan: true, yearly: most >= 500 ? instalment(most, s.loanRate) : 0, allowed: most >= 500, why: 'La banca adesso non presta abbastanza.', then: `La banca dà ${florins(most)}: vanno tutti nel fondo dei lavori, e la manutenzione passa a Normale. Le rate durano vent’anni.` }] };
    },
    answer(sim, m, choice) {
      const s = sim.state, slot = s.wear, due = Math.round(slot.sum?.backlog || 0); if (choice === 'avanti') return; const all = () => { for (const g of GROUPS) if (slot.policy[g] === 'rimanda') slot.policy[g] = 'normale'; };
      if (choice === 'prestito') { const a = Math.floor(Math.min(due, s.loanLimit || 0) / 500) * 500, r = sim.takeLoan(a); if (!r?.ok) return r?.error || 'La banca adesso non presta.'; sim.charge('wear', a); slot.purse = Math.round((slot.purse || 0) + a); all(); return; } slot.purse = Math.round((slot.purse || 0) + Math.max(1, Math.round(due / 10))); all();
    },
  },
};

// ------------------------------------------------------------------------------------------------ what the others may ask
/** Points of condition taken away from the squares of these tiles by work done badly (H). It writes only state.wear. */
export function shoddy(sim, tiles, points) {
  const slot = sim.state.wear, w = sim.world; if (!slot?.cells || !(points > 0)) return; const G = grainOf(slot), done = new Set();
  for (const i of tiles) { const x = i % w.size, y = (i / w.size) | 0, s = spanHere(sim.game, x, y), k = s ? 's' + s.id : keyAt(w, G, x, y), j = w.bld[i] ? 4 : 0; if (done.has(k)) continue; done.add(k); if (s) s.c = Math.max(0, Math.round(s.c - points * 10)); else { const q = slot.cells[k]; if (q && q[j] >= 0) q[j] = Math.max(0, Math.round(q[j] - points * 10)); } }
}
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export function summary(game, since) {
  const slot = game.state.wear, w = game.world; if (!slot) return null; const shut = (slot.spans || []).find(s => s.day >= since && s.state === 'shut'), tight = (slot.spans || []).find(s => s.day >= since && s.state === 'limit'), wet = (slot.floods || []).filter(f => f.day >= since);
  if (shut) return `${spanName(w, shut)} è chius${spanEnds(w, shut)}.`; if (wet.length) return wet.length === 1 ? `Un allagamento, in ${nearBy(w, wet[0].at.x, wet[0].at.y)}.` : `Allagamenti: ${wet.length}, l’ultimo in ${nearBy(w, wet.at(-1).at.x, wet.at(-1).at.y)}.`; if (tight) return `${spanName(w, tight)}: si passa uno alla volta.`;
  const months = Math.min(12, Math.round((game.state.totalDays - since) / 30)), v = (slot.spent || []).slice(-months || 12).reduce((a, q) => a + q, 0); return months > 2 && v > 0 ? `Lavori per ${florins(v)}: strade a ${Math.round(mean(slot, 0) ?? 0)} su 100.` : null;
}
/** What windows, commands and programs say of it, in one record. Nothing here is dark; what a visitor may not have is missing by itself. */
export function report(game) {
  const s = game.state, slot = s.wear, q = slot.sum || {}, lean = !!s.desk?.thrift?.on, pct = j => { const c = mean(slot, j); return c === null ? undefined : Math.round(c); }, spans = slot.spans || [], B = bill(slot, lean);
  const condition = {}; KINDS.forEach((k, j) => { const c = pct(j); if (c !== undefined) condition[k] = c; }); if (spans.length) condition.ponti = Math.round(spans.reduce((a, p) => a + p.c, 0) / spans.length / 10);
  return { policy: { ...slot.policy }, lean, when: slot.when, streets: slot.streets, kerbs: slot.kerbs, condition, leak: q.leak || 0, backlog: q.backlog || 0, hurt: q.hurt || 0, tight: q.tight || 0, low: q.low || 0, bill: B, purse: slot.purse, works: (slot.works || []).length, separate: slot.separate ? slot.convert || 0 : null, limited: spans.filter(p => p.state === 'limit' || p.state === 'risk'), shut: spans.filter(p => p.state === 'shut'), floods: slot.floods || [], measured: !!slot.cells };
}

// ------------------------------------------------------------------------------------------------ hooks (docs/VITA2.md, 3)
/** Called for a save. What no longer agrees with the town is dropped by the month, not here: the first look at a city must not change it. */
export function check(slot, { state }) { const t = state.totalDays; if (slot.since > t) slot.since = t; if (slot.floods) slot.floods = slot.floods.filter(f => f.day <= t); return slot; }
export function effects(sim, fx) {
  const slot = sim.state.wear, s = slot.sum; if (!s) return; const rails = mean(slot, 3), works = (slot.works || []).filter(o => o.kind === 3).length;
  fx.water += 1 / (1 - (s.leak ?? .04)) - 1 / .96; if (mean(slot, 1) === null) fx.water -= 1 / (1 - (s.leak ?? 0)) - 1 / .96; if (rails !== null) fx.transit -= W.transit * clamp01((55 - rails) / 55) + Math.min(.05, .01 * works);
  fx.traffic += W.tight * (s.tight || 0); fx.health -= W.health * clamp01((s.hurt || 0) / 4); fx.sea -= W.sea * clamp01((slot.over || 0) / 4); if (slot.kerbs === 'residenti') fx.tourism -= .01; if (slot.kerbs === 'pagamento') fx.demandC -= .004;
}
/** A department whose buildings fall to pieces works worse. */
export function factors(sim) {
  const { state, world: w } = sim, slot = state.wear; if (!slot.cells) return; const G = grainOf(slot), sum = {}, all = {}; for (const b of w.buildings.values()) { const d = defOf(b.type); if (!isWear(d) || b.abandoned) continue; const dep = deptOf(d), c = slot.cells[keyAt(w, G, b.x, b.y)]?.[4]; if (!dep || c === undefined || c < 0) continue; sum[dep] = (sum[dep] || 0) + d.cost * c / 10; all[dep] = (all[dep] || 0) + d.cost; }
  for (const d of DEPTS) if (all[d]) sim.eff[d] *= 1 - W.eff * clamp01((50 - sum[d] / all[d]) / 50);
}
const expected = new WeakMap();
/** What drivers expect: worn streets are slower, a work is a queue, thirty an hour is thirty. It reads world.traffic, world.net and the slot, and is worked out again whenever the streets are (ways, below). */
export function felt(sim) {
  const { state, world: w, n, area: A } = sim, slot = state.wear, G = grainOf(slot), calm = slot.streets === 'calma' && !desk.lean(sim), flow = slot.streets === 'scorre', worn = Object.values(slot.cells || {}).some(c => c[0] >= 0 && c[0] < 600); if (!worn && !calm && !flow && !slot.works?.length && !slot.spans?.some(s => s.state)) return null;
  let out = expected.get(sim); if (!out || out.length !== n * n) expected.set(sim, out = new Uint8Array(n * n)); const keys = new Map();
  if (calm) for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) if (w.net[y * n + x] & NET.ROAD) { const k = Math.floor((x - w.ox) / G) * 65536 + Math.floor((y - w.oy) / G); keys.set(k, (keys.get(k) || 0) + 1); }
  const X0 = Math.floor((A.x0 - w.ox) / G), steps = [], slows = []; let last = NaN; for (let y = A.y0; y < A.y1; y++) {
    const Y = Math.floor((y - w.oy) / G), row = y * n; if (Y !== last) { last = Y; steps.length = slows.length = 0; for (let X = X0; X * G + w.ox < A.x1; X++) { const c = slot.cells?.[`${X}_${Y}`]?.[0] ?? -1; steps.push(c < 0 ? 0 : wornStep(c / 10)); slows.push(calm && (keys.get(X * 65536 + Y) || 0) >= 30 * (G / GRAIN) ** 2); } }
    for (let x = A.x0, q = 0; x < A.x1; q++) {
      const step = steps[q], T = SLOWER[step], slow = slows[q], edge = Math.min(A.x1, (X0 + q + 1) * G + w.ox);
      if (!flow && !slow) { if (step) for (let i = row + x, e = row + edge; i < e; i++) out[i] = T[w.traffic[i]]; else out.set(w.traffic.subarray(row + x, row + edge), row + x); }
      else for (let i = row + x, e = row + edge; i < e; i++) { let v = T[w.traffic[i]]; if (flow) v = Math.round(v * W.flow); if (slow && v < W.calm && w.net[i] & NET.ROAD && !(w.net[i] & NET.HIGHWAY)) v = W.calm; out[i] = v; }
      x = edge;
    }
  }
  const floor = slot.when === 'notte' ? W.night : W.busy; for (const o of slot.works || []) for (const i of o.tiles || []) if (out[i] < floor) out[i] = floor; for (const s of slot.spans || []) if (s.state === 'limit') { const q = spanOn(w, s); if (q) for (const i of q.tiles) if (out[i] < W.oneWay) out[i] = W.oneWay; } return out;
}
const BUS = 1 << 3 | 1 << 9, TRAM = 1 << 4 | 1 << 10, BOAT = 1 << 8; // the usual service and the lines of the player (lines.js)
/** A limited bridge takes neither buses nor trams, a closed one nobody; the boats below go on. T.light: these tiles, for who tries lines on a copy of the ways. The expected traffic is read again here, so that a street laid in the middle of a month is the same for who opens the save. */
export function ways(T, sim) {
  const slot = sim.state.wear, w = sim.world; for (const s of slot.spans || []) if (s.state === 'shut' || s.state === 'limit') { const q = spanOn(w, s); if (q) for (const i of q.tiles) { const keep = s.state === 'shut' ? BOAT : 65535 ^ (BUS | TRAM); T.mask[i] &= keep; T.board[i] &= keep; (T.light ??= new Set()).add(i); } } T.feel();
}
const STEP = new Int32Array(16);
/** One row of a square: STEP[k] more, where there is something. */
function nudge(value, water, from, to, k) { for (let i = from; i < to; i++, k += 7) { const d = STEP[k & 15], v = d && value[i]; if (v && !water[i]) { const t = v + d; value[i] = t < 1 ? 1 : t > 255 ? 255 : t; } } }
/** Streets that are looked after are worth more, and so are the homes along them; where they fall to pieces, or the water has been, less. */
export function field(sim, name) {
  if (name !== 'value') return; const { state, world: w, n, area: A } = sim, { value, water } = w, slot = state.wear; if (!slot.cells) return; const G = grainOf(slot), t = state.totalDays, wet = new Set((slot.floods || []).filter(f => t - f.day < YEAR).map(f => keyAt(w, G, f.at.x, f.at.y))), loud = new Set(slot.when === 'notte' ? (slot.works || []).filter(o => o.kind < 3).map(o => o.cell) : []), by = {};
  for (const k in slot.cells) { const c = slot.cells[k][0]; let v = 0; if (c >= 0) v += W.goodValue * clamp01((c / 10 - 68) / 14) - W.badValue * clamp01((50 - c / 10) / 35); if (wet.has(k)) v -= W.floodValue; if (loud.has(k)) v -= W.noise; if (v) by[k] = v * .4; }
  for (const k in by) { const [X, Y] = k.split('_').map(Number), x0 = Math.max(A.x0, X * G + w.ox), x1 = Math.min(A.x1, (X + 1) * G + w.ox), y1 = Math.min(A.y1, (Y + 1) * G + w.oy); for (let r = 0; r < 16; r++) STEP[r] = Math.floor(by[k] + r / 16 + 1 / 32); for (let y = Math.max(A.y0, Y * G + w.oy); y < y1; y++) nudge(value, water, y * n + x0, y * n + x1, (x0 - w.ox) * 7 + (y - w.oy) * 11); }
}
/** One row, the figure of a year: what goes into the fund, more or less care than every day, thirty an hour, less what the kerbs give. It can be under zero: putting off saves on the rows of the others. */
export function book(sim, income, expense) { expense.wear += bill(sim.state.wear, desk.lean(sim)).total; }
export function worries(sim, q) {
  const slot = sim.state.wear, low = (j, from) => { const c = mean(slot, j); return c === null ? 0 : clamp01((from - c) / from); }; if (!slot.sum) return; const v = Math.min(.35, .5 * low(0, 55) + .25 * low(4, 45) + .15 * low(1, 45) + .02 * (slot.sum.blocked || 0)); if (v > 0) q.wear = v; if (slot.sum.tight > 0) q.parking = Math.min(.08, .14 * slot.sum.tight);
}
/** The figures of one square: { cell, kinds: { strade: { c, price } }, works, flooded }, or null. */
export function squareOf(game, cell) {
  const slot = game.state.wear, q = slot?.cells?.[cell]; if (!q) return null; const kinds = {}; KINDS.forEach((k, j) => { if (q[j] >= 0) kinds[k] = { c: Math.round(q[j] / 10), price: Math.max(0, Math.round(mending(slot.was?.[cell]?.[j] || 0, q[j] / 10))) }; }); const t = game.state.totalDays;
  return { cell, kinds, works: (slot.works || []).filter(o => o.cell === cell).map(o => ({ kind: KINDS[o.kind], bridge: !!o.tiles?.length && !!(game.world.net[o.tiles[0]] & (NET.BRIDGE | NET.TUNNEL)), left: o.left })), flooded: (slot.floods || []).filter(f => t - f.day < 3 * YEAR && cellOf(game, f.at.x, f.at.y) === cell).length };
}
/** Middle tile of a square, inside the frame. */
export function centreOf(game, cell) { const w = game.world, G = grainOf(game.state.wear), [X, Y] = cell.split('_').map(Number); return { x: clamp(X * G + (G >> 1) + w.ox, 0, w.size - 1), y: clamp(Y * G + (G >> 1) + w.oy, 0, w.size - 1) }; }
const rooms = new WeakMap();
/** How the drains of each square would take a strong storm: Map square -> 1 they hold even the strongest, 2 only just, 3 they do not, 4 flooded within the year. Worked out once a month. */
export function drainRoom(game) {
  const s = game.state, w = game.world, slot = s.wear, key = `${s.year}:${s.month}:${slot.floods?.length || 0}:${slot.convert || 0}`, was = rooms.get(slot.cells || slot); if (was?.key === key) return was.map; const map = new Map(), sim = { world: w, state: s, n: w.size, area: { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 }, wasteRatio: game.sim?.wasteRatio || 0 }, now = curve(CLOUDBURST, s.year);
  const it = survey(sim, grainOf(slot)); let r = it.next(); while (!r.done) r = it.next(); for (const c of r.value.cells.values()) if (c.v[2] > 0) map.set(c.key, swallow(sim, slot, c, .7 * now) > 0 ? 3 : swallow(sim, slot, c, .9 * now) > 0 ? 2 : 1); for (const f of slot.floods || []) if (s.totalDays - f.day < YEAR) { const k = cellOf(game, f.at.x, f.at.y); if (map.has(k)) map.set(k, 4); } rooms.set(slot.cells || slot, { key, map }); return map;
}
/** The worst squares by their streets, or by the kind asked for: [{ cell, c, x, y }]. */
export function worst(game, kind = 0, most = 6) { const slot = game.state.wear, l = []; for (const k in slot?.cells || {}) { const c = slot.cells[k][kind]; if (c >= 0) l.push([c, k]); } l.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)); return l.slice(0, most).map(([c, cell]) => ({ cell, c: Math.round(c / 10), ...centreOf(game, cell) })); }
export { mending, forecast, bill, mean, worth, KIND_WORD, KINDS, GROUPS, POLICY, W };
