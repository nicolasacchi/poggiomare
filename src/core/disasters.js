// Fourteen troubles of the gulf. Hazards live on the map (world.hazard + world.hazardT as a day timer); moving things live in state.disasters.
// Everything is plain serialisable data and every random draw comes from game.rng, so a loaded game continues identically.
import { HAZ, NET, WATER, DIRS, DIFFICULTY } from './constants.js';
import { DISASTERS, ORDINANCES, buildingDef } from './catalog.js';
import { crewsAway } from './region.js';
import { Draft, reshape, tileCorners, neighbours, spanOf } from './terrain.js';
import { applyDraft } from './commands.js';
import { florins } from './sim/util.js';
import { quiet } from './life/index.js';

const NO_UNITS = { police: 'Nessuna pattuglia: serve un posto di polizia attivo', fire: 'Nessuna squadra: serve una caserma dei pompieri attiva', medic: 'Nessuna squadra di protezione civile disponibile' };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const SOLID = NET.BRIDGE | NET.TUNNEL;
const DEFS = new Map(), defOf = type => { let d = DEFS.get(type); if (d === undefined) DEFS.set(type, d = buildingDef(type)); return d; }; // the catalog rebuilds grown types on every call

export class Disasters {
  constructor(game) { this.game = game; this.dirty = null; }
  get w() { return this.game.world; }
  get s() { return this.game.state; }
  get rng() { return this.game.rng; }
  get active() { return this.s.disasters; }
  get n() { return this.w.size; }

  // ---------------------------------------------------------------- units
  /** Units of the town, plus those lent by the other cities of the region or minus those away to help them. */
  capacity(kind) { const own = this.crews(kind), away = crewsAway(this.s, kind); return away ? Math.max(0, own + away) : own; }
  crews(kind) {
    const s = this.s, f = k => ((s.strikes?.[k] || 0) > 0 ? 0 : clamp((s.funding?.[k] ?? 100) / 100, 0, 1.2));
    const seen = { s_police: 0, s_fire: 0, s_hospital: 0, s_clinic: 0 }, count = t => seen[t]; let rooms = 0;
    for (const b of this.w.buildings.values()) if (b.type[0] === 's' && seen[b.type] !== undefined && !b.abandoned) seen[b.type]++; else if (b.type === 'hw_soccorso') rooms = 1;
    if (kind === 'police') return Math.round(count('s_police') * 2 * f('police'));
    if (kind === 'fire') return Math.round(count('s_fire') * 2 * f('fire')) + (ORDINANCES.some(o => o.muster && s.ordinances?.[o.id]) ? 1 : 0);
    if (kind === 'medic') return 1 + rooms * 2 + Math.round((count('s_hospital') + count('s_clinic') / 3) * f('health'));
    return 0;
  }
  hasEmergency() {
    if (this.s.disasters.length) return true;
    const { hazard, x0, y0, x1, y1, size: n } = this.w; for (let y = y0; y < y1; y++) for (let i = y * n + x0, to = y * n + x1; i < to; i++) if (hazard[i] && hazard[i] !== HAZ.RUBBLE) return true;
    return false;
  }
  dispatchError(kind) {
    if (!this.hasEmergency()) return 'Nessuna emergenza in corso';
    return this.capacity(kind) > 0 ? null : NO_UNITS[kind];
  }
  /** Sends a unit; when all are out, the one that left first is moved. */
  dispatch(kind, x, y) {
    const list = this.s.units[kind], cap = this.capacity(kind);
    while (list.length >= cap && list.length) list.shift();
    list.push({ x, y });
    this.game.emit('dispatch', { kind, x, y, available: cap - list.length, total: cap });
  }
  /** In a frame a disaster stands on a millionth of a tile, so that its place and its name say the same whatever the frame adds to them. */
  settle(d) { const { ox, oy, grown } = this.w; if (ox || oy || grown) { d.x = Math.round(d.x * 1e6) / 1e6; d.y = Math.round(d.y * 1e6) / 1e6; } }
  near(kind, x, y, r) { let c = 0; for (const u of this.s.units[kind]) if (Math.max(Math.abs(u.x - x), Math.abs(u.y - y)) <= r) c++; return c; }

  // ---------------------------------------------------------------- map helpers
  touch(i) { const x = i % this.n, y = (i / this.n) | 0, d = (this.dirty ??= { x0: x, y0: y, x1: x, y1: y }); d.x0 = Math.min(d.x0, x); d.y0 = Math.min(d.y0, y); d.x1 = Math.max(d.x1, x); d.y1 = Math.max(d.y1, y); }
  flush() { if (this.dirty) { const d = this.dirty; this.dirty = null; this.game.emit('tiles', d); } }
  setHaz(i, h, t = 0) { const w = this.w; if (w.hazard[i] !== h || w.hazardT[i] !== t) { if (w.hazard[i] !== h) this.touch(i); w.hazard[i] = h; w.hazardT[i] = clamp(Math.round(t), 0, 255); } }
  /** Takes ways off a tile. Whoever lays them again pays for them, also where the province had. */
  cut(i, bits = 511) { this.w.net[i] &= ~bits; this.w.disown(i); this.touch(i); }
  avg(i) { const c = this.w.corners(i % this.n, (i / this.n) | 0); return (c[0] + c[1] + c[2] + c[3]) / 4; }
  *disk(cx, cy, r) { const n = this.n; for (let y = Math.max(this.w.y0, Math.floor(cy - r)); y <= Math.min(this.w.y1 - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(this.w.x0, Math.floor(cx - r)); x <= Math.min(this.w.x1 - 1, Math.ceil(cx + r)); x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r) yield [y * n + x, d]; } }
  /** Flattens whatever stands on a tile. Returns the building removed, if any. */
  wreck(i, { nets = true, rubble = true } = {}) {
    const w = this.w, b = w.buildings.get(w.bld[i]);
    if (b) this.game.removeBuilding(b.id, { rubble });
    if (nets && w.net[i]) {
      const list = w.net[i] & SOLID ? spanOf(j => w.net[j], this.n, i % this.n, (i / this.n) | 0, w).tiles : [i];
      for (const t of list) { this.cut(t); if (rubble && !w.water[t] && !w.hazard[t]) this.setHaz(t, HAZ.RUBBLE); }
    }
    if (w.trees[i]) { w.trees[i] = 0; this.touch(i); }
    return b || null;
  }
  flammable(i) {
    const w = this.w;
    if (w.water[i] || (w.hazard[i] && w.hazard[i] !== HAZ.RIOT && w.hazard[i] !== HAZ.TOXIC)) return 0;
    const b = w.buildings.get(w.bld[i]);
    if (b) return (b.abandoned ? 1.5 : 1) * ({ RL: 1, RH: 0.65, CL: 0.95, CH: 0.55, IL: 1.15, IH: 1.3 }[b.type.slice(0, 2)] ?? (b.type.startsWith('s_fire') ? 0.15 : /^(pp|w)_/.test(b.type) ? 0.22 : b.type.startsWith('p_') ? 0.4 : 0.6));
    return w.trees[i] ? 0.35 + 0.18 * w.trees[i] : 0;
  }
  ignite(i) {
    if (!this.flammable(i)) return false;
    const b = this.w.bld[i];
    this.setHaz(i, HAZ.FIRE, b ? this.rng.int(6, 11) : this.rng.int(3, 6));
    return true;
  }
  /** Any tile of the land the simulation looks after (all of it, until it grows). */
  somewhere() { const { sim } = this.game; return sim?.nth ? sim.nth(this.rng.int(sim.lots)) : this.w.nth(this.rng.int(this.w.tiles)); }
  bx(v) { return clamp(v, this.w.x0, this.w.x1 - 1); } by(v) { return clamp(v, this.w.y0, this.w.y1 - 1); }
  randomTile(test, tries = 400) { for (let k = 0; k < tries; k++) { const i = this.somewhere(); if (test(i)) return i; } return -1; }
  /** Closest tile that passes the test, searched ring by ring from the centre. */
  nearestTile(x, y, test) {
    const n = this.n, w = this.w; x = this.bx(Math.round(x)); y = this.by(Math.round(y));
    let best = -1, bd = Infinity;
    for (let r = 0; r < n && r * r < bd; r++) for (let Y = Math.max(w.y0, y - r); Y <= Math.min(w.y1 - 1, y + r); Y++) {
      const rim = Math.abs(Y - y) === r;
      for (let X = x - r; X <= x + r; X += rim || !r ? 1 : 2 * r) {
        if (X < w.x0 || X >= w.x1) continue;
        const d = (X - x) ** 2 + (Y - y) ** 2;
        if (d < bd && test(Y * n + X)) { bd = d; best = Y * n + X; }
      }
    }
    return best;
  }
  randomBuilding(test = () => true) { const l = []; for (const b of this.w.buildings.values()) if (test(b)) l.push(b); return l.length ? this.rng.pick(l) : null; }
  centre() { const b = this.randomBuilding(); if (b) return [b.x, b.y]; const i = this.randomTile(j => !this.w.water[j]); return i < 0 ? [(this.w.x0 + this.w.x1) >> 1, (this.w.y0 + this.w.y1) >> 1] : [i % this.n, (i / this.n) | 0]; }
  terraform(targets) {
    const d = new Draft(this.w), r = reshape(d, targets, { force: true });
    if (r.ok && r.steps) applyDraft(this.game, d);
    return r.ok;
  }
  dry() { const t = this.s.weather || {}; return clamp(1.25 - (t.rain || 0) * 1.1 - (t.wetness ?? 0.4) * 0.5 + (t.season === 'summer' ? 0.25 : 0), 0.15, 1.5); }
  wind() { return clamp(this.s.weather?.wind ?? 0.3, 0, 1); }
  news(headline, body, tone, d) { this.game.news({ headline, body, tone, x: d && Math.round(d.x), y: d && Math.round(d.y) }); }

  // ---------------------------------------------------------------- start / end
  /** Starts a disaster. Without coordinates it picks a plausible place. -> {ok, d, error} */
  trigger(type, x, y) {
    if (!Object.hasOwn(DISASTERS, type)) return { ok: false, error: 'Disastro sconosciuto' };
    if (this.s.editor) return { ok: false, error: 'Non disponibile nell\'editor del terreno' };
    if (this.s.disasters.length >= 12) return { ok: false, error: 'La città ha già abbastanza guai' };
    const given = Number.isFinite(x) && Number.isFinite(y);
    if (given) { x = this.bx(Math.round(x)); y = this.by(Math.round(y)); }
    this.s.disasterSeq = (this.s.disasterSeq || 0) + 1;
    const d = { id: this.s.disasterSeq, type, name: DISASTERS[type].name, x: 0, y: 0, days: 0, radius: 1 };
    const err = START[type].call(this, d, given ? x : undefined, given ? y : undefined);
    if (typeof err === 'string') { this.flush(); return { ok: false, error: err }; }
    const text = d.news; delete d.news; this.settle(d);
    this.s.disasters.push(d);
    this.flush();
    this.game.emit('disaster', { phase: 'start', d });
    if (text) this.game.emit('toast', { text: `${text[0]}. ${text[1]}`, tone: 'bad', x: Math.round(d.x), y: Math.round(d.y) }); // the newspaper files its own article
    this.game.touchUtilities?.();
    return { ok: true, d };
  }
  finish(d) {
    const k = this.s.disasters.indexOf(d);
    if (k < 0) return;
    this.s.disasters.splice(k, 1);
    this.game.emit('disaster', { phase: 'end', d });
    this.game.touchUtilities?.();
  }

  // ---------------------------------------------------------------- one day
  daily() {
    if (this.s.editor) return;
    this.roll();
    for (const d of [...this.s.disasters]) {
      d.days++;
      const done = STEP[d.type].call(this, d); this.settle(d);
      if (done) this.finish(d); else this.game.emit('disaster', { phase: 'move', d });
    }
    this.hazards();
    this.flush();
    if ((this.s.units.police.length || this.s.units.fire.length || this.s.units.medic.length) && !this.hasEmergency()) {
      this.s.units.police = []; this.s.units.fire = []; this.s.units.medic = [];
      this.game.emit('dispatch', { kind: null });
    }
    if (this.s.units) for (const k of ['police', 'fire', 'medic']) { if (!this.s.units[k].length) continue; const c = this.capacity(k); while (this.s.units[k].length > c) this.s.units[k].shift(); }
  }

  /** Random events: frequency depends on difficulty and size, kind on the actual weaknesses of the city. */
  roll() {
    const s = this.s, w = this.w, rng = this.rng;
    if (s.settings?.disasters === false || s.over) return;
    const k = DIFFICULTY[s.difficulty]?.disaster ?? 1;
    // everyday fires start where the risk map says so
    if (w.buildings.size > 12) for (let t = 0, tries = this.game.sim.tries(10); t < tries; t++) {
      const i = this.somewhere();
      if ((w.bld[i] || w.trees[i]) && rng.next() < (w.fireRisk[i] / 255) ** 2 * 0.004 * k * this.dry() && this.flammable(i)) { this.trigger('fire', i % this.n, (i / this.n) | 0); break; }
    }
    if (s.population < 400 || s.disasters.length) return;
    if (rng.next() > (k * (0.35 + Math.min(1, s.population / 25000))) / 1300 || quiet(this.game.sim)) return; // a great blow of the city's own does not come with another
    const season = s.weather?.season, has = t => { for (const b of w.buildings.values()) if (b.type === t) return true; return false; };
    const sea = this.wet(WATER.SEA), fresh = this.wet(WATER.FRESH);
    const bag = {
      fire: 2 * this.dry(), flood: fresh || sea ? (0.6 + 2.5 * (s.weather?.wetness ?? 0.3)) : 0, tornado: season === 'summer' || season === 'autumn' ? 1.1 : 0.3, quake: 0.8,
      storm: sea ? (season === 'winter' || season === 'autumn' ? 1.6 : 0.4) : 0, riot: s.approval < 45 ? (45 - s.approval) / 8 : 0.05 + (s.unemployment > 15 ? 0.6 : 0),
      toxic: (s.industries?.saponi?.size || 0) > 100 ? 0.9 : 0.15, meltdown: 0, volcano: 0.05, landslide: (0.5 + (s.weather?.wetness ?? 0)) * (1 - 0.85 * Math.min(1, this.game.sim?.fx?.slide || 0)), blackout: has('pp_coal') || has('pp_oil') || has('pp_gas') ? 0.5 : 0.1,
      sirocco: season === 'summer' ? 1.3 : season === 'spring' ? 0.4 : 0, bloom: sea ? (season === 'summer' ? 1.2 : 0.25) : 0, adrift: sea ? (season === 'winter' || season === 'autumn' ? 0.7 : 0.35) : 0,
    };
    this.trigger(rng.weighted(Object.keys(bag), t => bag[t]));
  }

  /** Is there any water of this kind? The tile found the last time is asked first: a wide land is not walked every day. */
  wet(kind) {
    const w = this.w, { water, size: n } = w, last = (this.seen ??= {})[kind]; if (last !== undefined && water[last] === kind) return true;
    for (let y = w.y0; y < w.y1; y++) { const at = water.subarray(y * n + w.x0, y * n + w.x1).indexOf(kind); if (at >= 0) { this.seen[kind] = y * n + w.x0 + at; return true; } } return false;
  }

  /** Map-wide evolution of hazards, one day at a time. */
  hazards() {
    const w = this.w, n = this.n, rng = this.rng, s = this.s, hz = w.hazard, ht = w.hazardT, fires = [];
    const rain = s.weather?.rain || 0, dry = this.dry(), gust = this.wind();
    const four = new Uint32Array(hz.buffer, hz.byteOffset, hz.length >> 2); // a wide land is nearly all quiet: four tiles at a glance
    for (let y0 = w.y0; y0 < w.y1; y0++) for (let i = y0 * n + w.x0, to = y0 * n + w.x1; i < to; i++) {
      if (!(i & 3)) { let k = i >> 2; const end = to >> 2; while (k < end && four[k] === 0) k++; i = Math.max(i, k << 2); if (i >= to) break; }
      switch (hz[i]) {
        case HAZ.NONE: break;
        case HAZ.FIRE: fires.push(i); break;
        case HAZ.RUBBLE: if (w.water[i]) this.setHaz(i, 0); else if (!w.zone[i] && rng.next() < 0.0015) { this.setHaz(i, 0); if (rng.chance(0.4)) w.trees[i] = 1; } break;
        case HAZ.RADIATION: {
          const x = i % n, y = (i / n) | 0;
          if (rng.next() < 0.0003 + 0.05 * this.near('medic', x, y, 3)) this.setHaz(i, 0);
          break;
        }
        case HAZ.LAVA: if (ht[i] > 1) ht[i]--; else this.setHaz(i, w.water[i] ? 0 : HAZ.RUBBLE); break; // what cools in a river sinks
        default: if (ht[i] > 1) ht[i]--; else this.setHaz(i, 0); // flood, riot, toxic fade unless renewed by their disaster
      }
    }
    if (!fires.length) return;
    // wind turns slowly with the calendar so that a fire has a direction to run from
    const wa = Math.sin(s.totalDays * 0.05 + (s.disasterSeq || 0)) * Math.PI, wx = Math.cos(wa) * gust, wy = Math.sin(wa) * gust;
    for (const i of fires) {
      if (hz[i] !== HAZ.FIRE) continue; // its building already collapsed
      const x = i % n, y = (i / n) | 0, cover = w.fire[i] / 255, crews = this.near('fire', x, y, 4);
      const out = 1 - (1 - 0.03) * (1 - cover * 0.3) * (1 - rain * 0.35) * (1 - 0.55) ** crews;
      if (rng.next() < out) { this.setHaz(i, 0); continue; }
      for (const [dx, dy] of [...DIRS, [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const X = x + dx, Y = y + dy;
        if (!w.inb(X, Y)) continue;
        const j = Y * n + X, f = this.flammable(j);
        if (!f) continue;
        const push = clamp(1 + (dx * wx + dy * wy) * 1.4, 0.2, 2.2), p = 0.105 * f * dry * push * (dx && dy ? 0.45 : 1) * (1 - 0.65 * w.fire[j] / 255) * 0.3 ** this.near('fire', X, Y, 4);
        if (rng.next() < p) this.ignite(j);
      }
      if (ht[i] > 1) { ht[i]--; continue; }
      const b = w.buildings.get(w.bld[i]);
      if (b && rng.next() > 1.6 / (b.w * b.h)) this.setHaz(i, 0); // big structures lose a wing, not everything
      else if (b) {
        const chem = /^I[LH]/.test(b.type) && rng.next() < 0.02 && !s.disasters.some(d => d.type === 'toxic');
        this.game.removeBuilding(b.id, { rubble: true });
        if (chem) this.trigger('toxic', x, y);
      } else {
        this.setHaz(i, 0);
        if (w.net[i] === NET.WIRE) { w.net[i] = 0; w.disown(i); }
      }
      if (w.trees[i]) { w.trees[i] = 0; this.touch(i); }
    }
  }
  /** Water spreading over low ground from a set of wet tiles. */
  inundate(sources, level, reach, inside = () => true) {
    const w = this.w, n = this.n, dist = new Map(sources.map(i => [i, 0]));
    let front = sources;
    for (let r = 1; r <= reach && front.length; r++) {
      const next = [];
      for (const i of front) for (const j of neighbours(i, n, this.w)) {
        if (dist.has(j) || !inside(j)) continue;
        const x = j % n, y = (j / n) | 0;
        if (!w.water[j]) {
          if (this.avg(j) > level || this.near('medic', x, y, 3)) continue;
          if (w.hazard[j] !== HAZ.RADIATION && w.hazard[j] !== HAZ.LAVA) this.setHaz(j, HAZ.FLOOD, 3);
        }
        dist.set(j, r); next.push(j);
      }
      front = next;
    }
    return dist;
  }
  soak(tiles, k = 1) { // slow damage under water
    const w = this.w, rng = this.rng;
    for (const i of tiles) {
      if (w.hazard[i] !== HAZ.FLOOD) continue;
      const b = w.buildings.get(w.bld[i]);
      const dry = this.near('medic', i % this.n, (i / this.n) | 0, 6) ? 0.4 : 1;
      if (b && rng.next() < (0.03 * k * dry) / (b.w * b.h) * (b.type[1] === 'L' ? 1.4 : 0.7)) this.wreck(i);
      else if (w.net[i] && !(w.net[i] & SOLID) && rng.next() < 0.012 * k) this.cut(i);
    }
  }
}

const at = (d, g) => g.by(Math.round(d.y)) * g.n + g.bx(Math.round(d.x));
const place = (d, i, n) => { d.x = i % n; d.y = (i / n) | 0; };

// Each START handler runs with `this` = Disasters. Returning a string refuses the disaster.
const START = {
  fire(d, x, y) {
    let i = x === undefined ? -1 : this.nearestTile(x, y, j => this.flammable(j) > 0);
    if (i < 0) { const b = this.randomBuilding(q => this.flammable(q.y * this.n + q.x) > 0); i = b ? b.y * this.n + b.x : this.randomTile(j => this.flammable(j) > 0); }
    if (i < 0) return 'Non c\'è nulla che possa bruciare';
    this.ignite(i); place(d, i, this.n);
    const b = this.w.buildingAt(d.x, d.y);
    d.news = ['Fiamme in città', b ? `Il fumo sale da ${defOf(b.type).name.toLowerCase()}: i vicini passano i secchi.` : 'Brucia la macchia: il vento decide dove andare.'];
  },
  flood(d, x, y) {
    const w = this.w, shore = i => w.water[i] && neighbours(i, this.n, this.w).some(j => !w.water[j] && this.avg(j) <= this.avg(i) + 1.01);
    const i = x === undefined ? (() => { const c = this.centre(); return this.nearestTile(c[0], c[1], shore); })() : this.nearestTile(x, y, shore);
    if (i < 0) return 'Non ci sono fiumi o coste basse da cui possa arrivare l\'acqua';
    place(d, i, this.n);
    d.base = Math.max(w.water[i] === WATER.SEA ? w.seaLevel : 0, w.maxH(d.x, d.y)); d.peak = this.rng.int(1, 2); d.until = this.rng.int(9, 15); d.level = d.base; d.radius = 3;
    d.news = ['L\'acqua esce dagli argini', 'Cantine piene e barchette di carta in piazza. Servono sacchi di sabbia.'];
  },
  tornado(d, x, y) {
    const n = this.n, rng = this.rng, c = x === undefined ? this.centre() : [x, y], a = rng.range(0, Math.PI * 2);
    d.vx = Math.cos(a); d.vy = Math.sin(a);
    const back = x === undefined ? 10 : 0;
    d.x = this.bx(c[0] - d.vx * back); d.y = this.by(c[1] - d.vy * back); d.until = rng.int(10, 18); d.radius = rng.chance(0.3) ? 2 : 1; d.trail = [];
    d.news = ['Tromba marina in vista', 'Una colonna di vento si è messa in viaggio, con il bucato di mezza città.'];
  },
  quake(d, x, y) {
    [d.x, d.y] = x === undefined ? (c => [this.bx(c[0] + this.rng.int(-12, 12)), this.by(c[1] + this.rng.int(-12, 12))])(this.centre()) : [x, y];
    d.magnitude = Math.round(this.rng.range(4.8, 7.4) * 10) / 10; d.radius = Math.round(d.magnitude * 3.2); d.until = this.rng.int(4, 8); d.shock = d.magnitude;
    shake.call(this, d, d.magnitude);
    d.news = [`Scossa di magnitudo ${String(d.magnitude).replace('.', ',')}`, 'Lampadari in danza e campanili storti. Si temono repliche.'];
  },
  storm(d, x, y) {
    const w = this.w, coast = i => w.water[i] === WATER.SEA && neighbours(i, this.n, this.w).some(j => !w.water[j]);
    let i = x === undefined ? -1 : this.nearestTile(x, y, coast);
    if (x === undefined) { const c = this.centre(); i = this.nearestTile(c[0], c[1], coast); }
    if (i < 0) return 'Serve una costa per una mareggiata';
    place(d, i, this.n); d.radius = this.rng.int(12, 20); d.until = this.rng.int(4, 7); d.level = w.seaLevel + this.rng.int(1, 2); d.reach = this.rng.int(3, 5); const wall = Math.min(1, this.game.sim?.fx?.surge || 0); if (wall) { d.reach = Math.max(1, Math.round(d.reach * (1 - wall))); if (wall >= 0.5) d.level = w.seaLevel + 1; }
    d.news = ['Mareggiata sul lungomare', 'Le onde salgono a salutare le terrazze. Gli ombrelloni hanno già preso il largo.'];
  },
  riot(d, x, y) {
    let c = x === undefined ? null : [x, y];
    if (!c) { let best = null, bs = -1; const all = [...this.w.buildings.values()]; for (let k = 0; k < 40 && all.length; k++) { const b = this.rng.pick(all); const s = this.w.crime[b.y * this.n + b.x] + (b.people || 0) * 0.1 + this.rng.next() * 40; if (s > bs) { bs = s; best = b; } } c = best ? [best.x, best.y] : this.centre(); }
    const i = this.nearestTile(c[0], c[1], j => !this.w.water[j] && !this.w.hazard[j]);
    if (i < 0) return 'Nessun posto dove radunarsi';
    place(d, i, this.n); d.crowd = Math.round(120 + (100 - (this.s.approval ?? 50)) * 4 + this.rng.next() * 120); d.radius = 1; d.until = 40;
    crowd.call(this, d);
    d.news = ['Piazza in subbuglio', 'Pentole, fischietti e qualche vetrina rotta: i cittadini chiedono di essere ascoltati.'];
  },
  toxic(d, x, y) {
    const b = x === undefined ? this.randomBuilding(q => /^I[LH]/.test(q.type)) : null, c = x !== undefined ? [x, y] : b ? [b.x, b.y] : this.centre(), a = this.rng.range(0, Math.PI * 2);
    d.x = c[0]; d.y = c[1]; d.vx = Math.cos(a); d.vy = Math.sin(a); d.strength = this.rng.int(60, 110); d.radius = 3; d.until = 60;
    cloud.call(this, d);
    d.news = ['Nube dall\'odore sospetto', 'Finestre chiuse e panni in casa: la protezione civile può disperderla prima che arrivi in centro.'];
  },
  meltdown(d, x, y) {
    let best = null, bd = 1e9;
    for (const b of this.w.buildings.values()) if (b.type === 'pp_nuclear') { const q = x === undefined ? 0 : Math.hypot(b.x + (b.w >> 1) - x, b.y + (b.h >> 1) - y); if (q < bd) { bd = q; best = b; } }
    if (!best) return 'Non ci sono centrali nucleari';
    d.x = best.x + (best.w >> 1); d.y = best.y + (best.h >> 1); d.radius = this.rng.int(8, 12); d.until = this.rng.int(8, 14); d.a = this.rng.range(0, Math.PI * 2);
    this.game.removeBuilding(best.id, { rubble: true });
    fallout.call(this, d, 4, 0.85);
    for (const [i, q] of this.disk(d.x, d.y, 6)) if (q > 2 && this.rng.chance(0.3)) this.ignite(i);
    d.news = ['Incidente alla centrale nucleare', 'Il nocciolo ha ceduto. Le zone contaminate resteranno chiuse per anni: la protezione civile può accelerare la bonifica.'];
  },
  volcano(d, x, y) {
    const w = this.w;
    let i = x === undefined ? this.randomTile(j => !w.water[j] && !w.bld[j] && !w.net[j] && this.avg(j) > w.seaLevel + 3) : y * this.n + x;
    if (i < 0) i = this.randomTile(j => !w.water[j]);
    if (i < 0) return 'Nessun posto adatto a un vulcano';
    place(d, i, this.n); d.x = clamp(d.x, w.x0 + 2, w.x1 - 3); d.y = clamp(d.y, w.y0 + 2, w.y1 - 3); d.until = this.rng.int(26, 36); d.grow = this.rng.int(4, 7); d.flows = []; d.radius = 2; d.stage = 'rumble';
    d.news = ['La terra borbotta', 'Fumarole e rane in fuga: tra pochi giorni qui nascerà una montagna. Conviene spostarsi.'];
  },
  landslide(d, x, y) {
    const w = this.w, relief = i => { const cx = i % this.n, cy = (i / this.n) | 0; return w.water[i] || w.isFlat(cx, cy) ? 0 : 1; };
    let best = -1, bs = -1;
    const c = x === undefined ? null : [x, y];
    for (let k = 0; k < 500; k++) {
      const i = c ? this.by(c[1] + this.rng.int(-6, 6)) * this.n + this.bx(c[0] + this.rng.int(-6, 6)) : this.somewhere();
      if (!relief(i)) continue;
      const s = this.avg(i) + (this.w.bld[i] ? 3 : 0) - (this.w.trees[i] || 0); // roots hold the soil
      if (s > bs) { bs = s; best = i; }
    }
    if (best < 0) return 'Qui il terreno è troppo piatto per franare';
    place(d, best, this.n); d.until = this.rng.int(4, 8); d.path = [best]; d.radius = 1; slide.call(this, d);
    d.news = ['Il versante si muove', 'Terra e sassi scendono a valle. Gli alberi, dove ci sono, tengono fermo il pendio.'];
  },
  blackout(d, x, y) {
    let c = null;
    for (const b of this.w.buildings.values()) if (defOf(b.type)?.cat === 'power') { c = b; break; }
    if (!c) return 'Non c\'è una rete elettrica da spegnere';
    d.x = x ?? c.x; d.y = y ?? c.y; d.until = this.rng.int(4, 9); d.radius = 0;
    this.s.blackoutUntil = this.s.totalDays + d.until;
    d.news = ['Buio in tutta la città', 'Salta la rete principale. Una squadra della protezione civile accanto a una centrale dimezza i tempi.'];
  },
  sirocco(d, x, y) {
    const c = x === undefined ? this.centre() : [x, y]; d.x = c[0]; d.y = c[1];
    d.until = this.rng.int(7, 11); d.radius = 0; this.s.siroccoUntil = this.s.totalDays + d.until;
    d.news = ['Scirocco da sud', 'Aria calda, sabbia rossa e persiane chiuse. Basta una cicca per perdere un bosco: conviene tenere i pompieri pronti.'];
  },
  bloom(d, x, y) {
    const w = this.w, c = x === undefined ? this.centre() : [x, y], i = this.nearestTile(c[0], c[1], j => w.water[j] === WATER.SEA && neighbours(j, this.n, this.w).some(k => !w.water[k]));
    if (i < 0) return 'Senza mare, niente meduse';
    place(d, i, this.n); d.strength = this.rng.int(75, 120); d.first = d.strength; d.netted = 0; d.radius = 5;
    d.news = ['Il golfo è pieno di meduse', 'Ombrelloni chiusi e prese d\'acqua intasate. Squadre con le reti sulla riva possono raccoglierle.'];
  },
  adrift(d, x, y) {
    const w = this.w, n = this.n, c = x === undefined ? this.centre() : [x, y], shore = this.nearestTile(c[0], c[1], j => w.water[j] === WATER.SEA && neighbours(j, n, this.w).some(k => !w.water[k]));
    if (shore < 0) return 'Senza mare, niente navi';
    d.tx = shore % n; d.ty = (shore / n) | 0; let far = -1, fd = -1; // it comes from the open sea, as far as the wind can see
    for (let k = 0; k < 240; k++) { const i = this.somewhere(); if (w.water[i] !== WATER.SEA) continue; const q = Math.hypot(i % n - d.tx, ((i / n) | 0) - d.ty); if (q <= 40 && q > fd) { fd = q; far = i; } }
    if (far < 0) far = shore;
    place(d, far, n); d.sx = d.x; d.sy = d.y; d.until = Math.max(8, Math.min(16, Math.round(fd / 2.2))); d.tow = 0; d.radius = 2; d.x = d.sx; d.y = d.sy;
    d.news = ['Nave senza timone nel golfo', 'Un mercantile va alla deriva verso la riva. Pompieri sul molo segnato possono lanciargli i cavi e rimorchiarlo.'];
  },
};

// Each STEP handler evolves one day; returning true ends the disaster.
const STEP = {
  fire(d) {
    // each blaze follows its own flames: two fires in different quarters are two markers, not one in between
    const n = this.n, hz = this.w.hazard; let count = 0, sx = 0, sy = 0;
    for (const reach of [d.radius + 6, 24]) {
      for (const [i] of this.disk(d.x, d.y, reach)) if (hz[i] === HAZ.FIRE) { count++; sx += i % n; sy += (i / n) | 0; }
      if (count) break;
    }
    if (count) { d.x = Math.round(sx / count); d.y = Math.round(sy / count); d.radius = Math.max(1, Math.round(Math.sqrt(count))); d.count = count; }
    return !count;
  },
  flood(d) {
    const rising = d.days <= d.peak * 2 + 1, rain = this.s.weather?.rain || 0;
    if (rain > 0.6 && d.days < d.until && !d.extended) { d.until += 3; d.extended = true; }
    d.level = d.days >= d.until - 2 ? d.base : d.base + Math.min(d.peak - 1, rising ? Math.floor((d.days - 1) / 2) : d.peak);
    if (this.near('medic', d.x, d.y, d.radius + 2) && this.rng.chance(0.4)) d.until--; // pumps at work
    if (d.days >= d.until) return true;
    const src = at(d, this), reach = Math.min(16, 3 + d.days * 2), cx = d.x, cy = d.y;
    if (!this.w.water[src]) return true;
    const got = this.inundate([src], d.level, reach + 4, j => Math.hypot(j % this.n - cx, ((j / this.n) | 0) - cy) <= reach);
    d.radius = reach; this.soak(got.keys());
    return false;
  },
  tornado(d) {
    const n = this.n, w = this.w, rng = this.rng;
    d.trail = [];
    for (let k = 0; k < 3; k++) {
      const a = Math.atan2(d.vy, d.vx) + rng.range(-0.45, 0.45);
      d.vx = Math.cos(a); d.vy = Math.sin(a); d.x += d.vx; d.y += d.vy; d.trail.push([Math.round(d.x * 10) / 10, Math.round(d.y * 10) / 10]);
      if (d.x < w.x0 || d.y < w.y0 || d.x > w.x1 - 1 || d.y > w.y1 - 1) { d.x = this.bx(d.x); d.y = this.by(d.y); return true; }
      const shored = this.near('medic', d.x, d.y, 5) > 0; // shutters nailed, scaffolding taken down
      for (const [i] of this.disk(d.x, d.y, d.radius)) {
        const b = w.buildings.get(w.bld[i]);
        if (b) { if (rng.next() < (shored ? 0.35 : 0.7) / (b.w * b.h) ** 0.55) this.wreck(i, { nets: false }); } else if (w.trees[i] && rng.chance(0.75)) { w.trees[i] = 0; this.touch(i); }
        if (w.net[i] & NET.WIRE && !(w.net[i] & SOLID)) this.cut(i, NET.WIRE); else if (w.net[i] && !(w.net[i] & SOLID) && rng.chance(0.08)) this.wreck(i);
        if (w.hazard[i] === HAZ.TOXIC || w.hazard[i] === HAZ.RIOT) this.setHaz(i, 0); // the wind sweeps everything
      }
    }
    return d.days >= d.until;
  },
  quake(d) {
    if (d.days >= d.until) return true;
    if (d.shock > 4.4 && this.rng.chance(0.55)) { d.shock = Math.round((d.shock - this.rng.range(0.7, 1.4)) * 10) / 10; if (d.shock > 4) { shake.call(this, d, d.shock); d.aftershock = d.days; } }
    return false;
  },
  storm(d) {
    if (d.days >= d.until) return true;
    const w = this.w, n = this.n, src = [];
    for (const [i] of this.disk(d.x, d.y, d.radius)) if (w.water[i] === WATER.SEA) src.push(i);
    const wave = d.level - (d.days % 2 ? 0 : 1); // waves come and go
    const got = this.inundate(src, wave, d.reach, j => Math.hypot(j % n - d.x, ((j / n) | 0) - d.y) <= d.radius);
    this.soak(got.keys(), 1.6);
    for (const [i, r] of got) if (r === 1) { const b = w.buildings.get(w.bld[i]); if (b && /^(p_beach|p_marina|t_ferry|z_pier|z_crane)$/.test(b.type) && this.rng.chance(0.05)) this.wreck(i, { nets: false }); }
    return false;
  },
  riot(d) {
    const w = this.w, n = this.n, rng = this.rng, i = at(d, this), units = this.near('police', d.x, d.y, 5), law = w.police[i] / 255, mood = this.s.approval ?? 50;
    d.crowd *= 0.97 + (50 - mood) * 0.0022 + rng.range(-0.05, 0.03) - law * 0.12; d.crowd *= 0.6 ** units; d.crowd = Math.round(d.crowd * 10) / 10;
    if (this.near('medic', d.x, d.y, 4)) d.crowd *= 0.9; // water, first aid and someone who listens
    if (this.s.weather?.rain > 0.5) d.crowd *= 0.8; // nobody riots with wet shoes
    if (d.crowd < 30 || d.days >= d.until) { this.news('Torna la calma in piazza', 'Resta da spazzare. E forse da ascoltare.', 'good', d); return true; }
    // drift towards shops, away from patrols
    let best = null, bs = -1e9;
    for (const [dx, dy] of [...DIRS, [0, 0]]) {
      const X = d.x + dx, Y = d.y + dy; if (!w.inb(X, Y) || w.water[Y * n + X]) continue;
      let sc = rng.next() * 2 - this.near('police', X, Y, 3) * 3;
      for (const [j, q] of this.disk(X, Y, 5)) { const b = w.buildings.get(w.bld[j]); if (b?.type[0] === 'C') sc += 1 / (1 + q); }
      if (sc > bs) { bs = sc; best = [X, Y]; }
    }
    if (best) [d.x, d.y] = best;
    crowd.call(this, d);
    for (const [j] of this.disk(d.x, d.y, d.radius)) if (w.bld[j] && rng.chance(0.022 * (units ? 0.25 : 1))) this.ignite(j);
    return false;
  },
  toxic(d) {
    const w = this.w, speed = 0.25 + this.wind() * 0.7, a = Math.atan2(d.vy, d.vx) + this.rng.range(-0.3, 0.3);
    d.vx = Math.cos(a); d.vy = Math.sin(a); d.x += d.vx * speed; d.y += d.vy * speed;
    // it stays over the roofs about a month: long enough to see where it goes and to send somebody
    d.strength -= 1.2 + this.wind() * 1.2 + (this.s.weather?.rain || 0) * 4; d.strength *= 0.68 ** this.near('medic', d.x, d.y, 5);
    if (d.strength < 10 || d.days >= d.until || d.x < this.w.x0 - 3 || d.y < this.w.y0 - 3 || d.x > this.w.x1 + 2 || d.y > this.w.y1 + 2) return true;
    d.radius = d.strength > 60 ? 3 : 2;
    cloud.call(this, d);
    const seen = new Set();
    for (const [i] of this.disk(d.x, d.y, d.radius)) {
      if (w.trees[i] && this.rng.chance(0.03)) { w.trees[i]--; this.touch(i); }
      const b = w.buildings.get(w.bld[i]);
      if (!b || seen.has(b.id) || !b.people) continue;
      seen.add(b.id); this.game.changeBuilding(b, { people: Math.floor(b.people * 0.95) });
    }
    return false;
  },
  meltdown(d) { if (d.days >= d.until) return true; fallout.call(this, d, d.radius, 0.05); return false; },
  volcano(d) {
    const n = this.n, w = this.w, rng = this.rng;
    if (d.days < 5) { if (d.days === 3) shake.call(this, { ...d, radius: 10 }, 4.6); return false; }
    if (d.stage === 'rumble') { d.stage = 'erupt'; this.news('Eruzione!', 'Una fontana di lava, e per ora nessuno ha scritto un desiderio.', 'bad', d); }
    if (d.grow > 0) {
      d.grow--;
      const t = new Map(tileCorners(d.x, d.y, n).map(c => [c, Math.min(24, Math.max(...tileCorners(d.x, d.y, n).map(k => w.height[k])) + 1)]));
      this.terraform(t);
      this.wreck(d.y * n + d.x); this.setHaz(d.y * n + d.x, HAZ.LAVA, 30);
    }
    if (d.days >= d.until) return true;
    if (d.flows.length < 6 && rng.chance(0.5)) d.flows.push(d.y * n + d.x);
    d.flows = d.flows.map(i => {
      for (let k = 0; k < 2 && i >= 0; k++) {
        const here = this.avg(i), opts = neighbours(i, n, this.w).filter(j => w.hazard[j] !== HAZ.LAVA && this.avg(j) <= here + 0.01 && !this.near('fire', j % n, (j / n) | 0, 2)); // crews cool the front with water
        if (!opts.length) return -1;
        opts.sort((a, b) => this.avg(a) - this.avg(b));
        const j = rng.chance(0.75) ? opts[0] : rng.pick(opts);
        if (w.water[j]) return -1; // steam
        this.wreck(j); this.setHaz(j, HAZ.LAVA, rng.int(14, 28));
        for (const q of neighbours(j, n, this.w)) if (rng.chance(0.25)) this.ignite(q);
        i = j;
      }
      return i;
    }).filter(i => i >= 0);
    d.radius = 2 + Math.floor(d.days / 6);
    return false;
  },
  landslide(d) { return d.days >= d.until || !slide.call(this, d); },
  blackout(d) {
    let help = 0;
    for (const u of this.s.units.medic) { for (const b of this.w.buildings.values()) if (defOf(b.type)?.cat === 'power' && u.x >= b.x - 3 && u.x < b.x + b.w + 3 && u.y >= b.y - 3 && u.y < b.y + b.h + 3) { help = 1; break; } }
    if (help) { d.until--; this.s.blackoutUntil--; }
    if (d.days < d.until) return false;
    this.s.blackoutUntil = this.s.totalDays;
    this.news('Torna la luce', 'Applausi dai balconi e gelati sciolti per tutti.', 'good', d);
    return true;
  },
  sirocco(d) {
    const w = this.w, n = this.n, ready = this.s.units.fire.length ? 0.5 : 1;
    if (this.s.disasters.length < 6 && this.rng.chance(0.3 * ready)) {
      const i = this.randomTile(j => (w.trees[j] || w.bld[j]) && this.rng.next() < 0.15 + w.fireRisk[j] / 255 && this.flammable(j) > 0, 120);
      if (i >= 0) this.trigger('fire', i % n, (i / n) | 0);
    }
    return d.days >= d.until;
  },
  bloom(d) {
    const w = this.w, n = this.n, s = this.s, nets = Math.min(4, this.near('fire', d.x, d.y, 6) + this.near('medic', d.x, d.y, 6)), sea = this.game.sim?.fx?.sea || 0;
    const got = Math.min(d.strength, nets * 7); d.netted += got; d.strength = (d.strength - got) * (0.978 - sea * 0.04);
    d.radius = d.strength > 70 ? 5 : d.strength > 35 ? 4 : 3;
    let shut = 0; // intakes and beaches in the swarm stand still until the next tide
    for (const b of w.buildings.values()) if (defOf(b.type)?.terrain === 'coast' && Math.hypot(b.x + b.w / 2 - d.x, b.y + b.h / 2 - d.y) < d.radius + 1.5) { b.clogged = s.totalDays + 1; shut++; }
    if (shut) s.tourism = Math.round(s.tourism * (1 - 0.004 * Math.min(5, shut)));
    if (d.strength < 16 || d.days > 90) {
      if (d.netted > d.first * 0.5) { const pay = Math.round((300 + (s.population || 0) * 0.02) / 50) * 50; this.game.earn(pay, 'grants'); this.news('Le meduse diventano concime', `Raccolte a cassette e vendute ai vivai per ${florins(pay)}. I bagnini riaprono gli ombrelloni.`, 'good', d); } else this.news('Le meduse hanno preso il largo', 'La corrente ha cambiato idea. Restano molti gelati invenduti.', 'neutral', d);
      return true;
    }
    if (this.rng.chance(0.6)) { // the swarm slides along the coast
      const o = neighbours(at(d, this), n, this.w).filter(j => w.water[j] === WATER.SEA && neighbours(j, n, this.w).some(k => !w.water[k] || neighbours(k, n, this.w).some(q => !w.water[q]))); if (o.length) place(d, this.rng.pick(o), n);
    }
    return false;
  },
  adrift(d) {
    const w = this.w, n = this.n, k = Math.min(1, d.days / d.until);
    d.tow += Math.min(3, this.near('fire', d.tx, d.ty, 6));
    d.x = d.sx + (d.tx - d.sx) * k; d.y = d.sy + (d.ty - d.sy) * k;
    if (d.tow >= 9) { const pay = Math.round((250 + (this.s.population || 0) * 0.015) / 50) * 50; this.game.earn(pay, 'grants'); this.news('Rimorchiata in porto', `I cavi hanno tenuto. L'armatore ringrazia con ${florins(pay)} e una cassa di arance.`, 'good', d); return true; }
    if (k < 1) return false;
    const c = this.nearestTile(d.tx, d.ty, j => !w.water[j]), cx = c < 0 ? d.tx : c % n, cy = c < 0 ? d.ty : (c / n) | 0; d.x = d.tx; d.y = d.ty;
    for (const [i, q] of this.disk(cx, cy, 2)) { if (!w.water[i] && this.rng.chance(q < 1.1 ? 0.9 : 0.5)) this.wreck(i, { nets: this.rng.chance(0.4) }); }
    for (const [i] of this.disk(cx, cy, 4)) if (this.rng.chance(0.18)) this.ignite(i);
    this.s.spill = Math.min(36, (this.s.spill || 0) + 14);
    this.news('Mercantile sugli scogli', 'Prua in strada e nafta in mare. Ci vorrà più di un anno perché l\'acqua torni chiara.', 'bad', d);
    return true;
  },
};

function shake(d, mag) {
  const w = this.w, rng = this.rng, n = this.n, R = mag * 3.2, safe = clamp(1 + (this.game.quakeFactor?.() ?? 0), 0.2, 1), power = clamp((mag - 3.8) / 3.8, 0, 1);
  const hit = [];
  for (const b of w.buildings.values()) {
    const q = Math.hypot(b.x + b.w / 2 - d.x, b.y + b.h / 2 - d.y); if (q > R) continue;
    const tall = b.type[1] === 'H' ? 1.25 : b.type.startsWith('pp_') ? 0.4 : 1; // power stations are built to stand
    if (rng.next() < power * (1 - q / R) * 0.42 * tall * safe * (this.near('medic', b.x, b.y, 8) ? 0.4 : 1)) hit.push(b); // rescue teams prop up cracked walls before the aftershocks
  }
  for (const b of hit) {
    if (!w.buildings.has(b.id)) continue;
    const i = b.y * n + b.x;
    if (b.type === 'pp_nuclear' && rng.chance(0.25)) { this.trigger('meltdown', b.x, b.y); continue; }
    if (rng.chance(0.18) && this.ignite(i)) continue; // broken gas pipes: a chance to save the building
    this.wreck(i, { nets: false });
  }
  for (const [i, q] of this.disk(d.x, d.y, R)) {
    if (!w.net[i]) continue;
    if (rng.next() < power * (1 - q / R) * 0.09 * safe * (w.net[i] & SOLID ? 1.4 : 1)) this.wreck(i);
  }
  // the ground settles where nothing stands
  const dr = new Draft(w); let moved = 0;
  for (let k = 0; k < mag * 3; k++) {
    const a = rng.range(0, 6.283), r = rng.range(0, R * 0.7), x = Math.round(d.x + Math.cos(a) * r), y = Math.round(d.y + Math.sin(a) * r);
    if (!w.inb(x, y) || w.water[y * n + x]) continue;
    const c = y * (n + 1) + x, h = dr.H(c) + (rng.chance(0.65) ? -1 : 1);
    if (h <= w.seaLevel || h > 24) continue;
    const res = reshape(dr, new Map([[c, h]]), { maxChanged: 6, keepWater: true });
    if (res.ok) moved += res.steps;
  }
  if (moved) applyDraft(this.game, dr);
}
function crowd(d) {
  d.radius = d.crowd > 450 ? 3 : d.crowd > 200 ? 2 : 1;
  for (const [i] of this.disk(d.x, d.y, d.radius)) if (!this.w.water[i] && (!this.w.hazard[i] || this.w.hazard[i] === HAZ.RIOT)) this.setHaz(i, HAZ.RIOT, 2);
}
function cloud(d) {
  for (const [i] of this.disk(d.x, d.y, d.radius)) if (!this.w.water[i] && (!this.w.hazard[i] || this.w.hazard[i] === HAZ.TOXIC)) this.setHaz(i, HAZ.TOXIC, 2);
}
function fallout(d, R, density) {
  const w = this.w;
  for (const [i, q] of this.disk(d.x + Math.cos(d.a) * R * 0.25, d.y + Math.sin(d.a) * R * 0.25, R)) {
    if (w.water[i] || this.rng.next() > density * (1.15 - q / R)) continue;
    const b = w.buildings.get(w.bld[i]);
    if (b && !b.abandoned) this.game.changeBuilding(b, { abandoned: true, people: 0 });
    if (w.trees[i]) { w.trees[i] = 0; }
    this.setHaz(i, HAZ.RADIATION, 255);
  }
}
function slide(d) {
  const w = this.w, n = this.n;
  let i = d.path[d.path.length - 1];
  if (d.days && this.near('medic', d.x, d.y, 5) && this.rng.chance(0.6)) return false; // nets and barriers hold the slope
  for (let k = 0; k < 2; k++) {
    const here = this.avg(i);
    this.wreck(i); if (!w.water[i]) this.setHaz(i, HAZ.RUBBLE);
    const x = i % n, y = (i / n) | 0, cs = tileCorners(x, y, n), hi = Math.max(...cs.map(c => w.height[c]));
    if (k === 0 && hi > w.seaLevel + 1) this.terraform(new Map(cs.filter(c => w.height[c] === hi).map(c => [c, hi - 1])));
    const next = neighbours(i, n, this.w).filter(j => !d.path.includes(j)).sort((a, b) => this.avg(a) - this.avg(b))[0];
    if (next === undefined || this.avg(next) > here) return false;
    i = next; d.path.push(i); place(d, i, n);
    for (const j of neighbours(i, n, this.w)) if (this.rng.chance(0.35) && !w.water[j]) { this.wreck(j); this.setHaz(j, HAZ.RUBBLE); }
  }
  return true;
}
