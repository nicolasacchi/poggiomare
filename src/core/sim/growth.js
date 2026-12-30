// Lots: sprouting, filling up, improving, merging, decaying, abandonment and recovery.
import { NET, ZONE, ZONE_SECTOR, HAZ, DIFFICULTY } from '../constants.js';
import { reopened } from '../world.js';
import { defOf, capacityOf } from './shared.js';
import { pickSector } from './industry.js';
import { clamp, clamp01, curve } from './util.js';
import { kept, maxLevel, sproutRate } from '../life/index.js';
import { held, handed } from '../life/vocation.js';
import { dressed, tooHigh } from '../life/districts.js';

const DENSE = [false, false, true, false, true, false, true];
const KIND = [null, 'RL', 'RH', 'CL', 'CH', 'IL', 'IH'];
export const PASSES = 10; // the whole map is visited every ten days

export class Growth {
  constructor(sim) { this.sim = sim; }

  // 0..1 suitability of a place for a sector, and the reason that hurts most (used by query and advisors).
  score(sector, i, b) {
    const { sim } = this, { world, state } = sim;
    const val = world.value[i] / 255, pol = world.pollution[i] / 255, cri = world.crime[i] / 255, tr = world.traffic[i] / 255, was = world.waste[i] / 255;
    const edu = world.education[i] / 255, hea = world.health[i] / 255, den = world.density[i] / 255, bus = world.transit[i] / 255;
    const go = b?.commute ?? sim.traffic.recall('trip', i);
    let s;
    if (sector === 'R') s = 0.23 + val * 0.92 + edu * 0.16 + hea * 0.14 + bus * 0.08 + (go - 0.55) * 0.35 - Math.max(0, pol - 0.06) * 1.15 - cri * 0.55 - was * 0.5;
    else if (sector === 'C') s = 0.18 + val * 0.62 + den * 0.35 + bus * 0.12 + Math.min(0.2, sim.traffic.footfall[this.near(i)] / 4000) + (state.eq - sim.eraEq) * 0.0025 + Math.min(0.08, state.tourism / 40000) - Math.max(0, pol - 0.12) * 0.6 - cri * 0.5 - was * 0.4;
    else s = 0.4 + (state.eq - sim.eraEq) * 0.0035 + (Math.max(b?.freight ?? sim.traffic.recall('ship', i), sim.localTrade) - 0.4) * 0.42 + world.fire[i] / 255 * 0.1 + bus * 0.05 - cri * 0.4 - was * 0.25 + (sim.portPower > 0 ? 0.05 : 0) + (this.sectorPull(b) - 1) * 0.2;
    if (tr > 0.75) s -= 0.05;
    return clamp01(s);
  }
  near(i) { const a = this.sim.traffic.access[i]; return a >= 0 ? a : i; }
  sectorPull(b) { const r = b?.sector && this.sim.state.industries[b.sector]; return r ? r.demand * clamp(1.5 - r.tax * 0.049, 0.2, 1.5) : 1; }

  // Highest level conditions allow.
  ceiling(b, d, score) {
    const { sim } = this, { world, state } = sim, i = b.y * sim.n + b.x, dense = d.grow[1] === 'H';
    let top = 1 + Math.floor(score * 5.6);
    if (!b.watered) top = Math.min(top, dense ? 1 : 2);
    if (d.sector === 'R' && world.education[i] < 40) top = Math.min(top, 3);
    if (d.sector === 'R' && world.health[i] < 30) top = Math.min(top, 4);
    if (dense && state.year < 1931) top = Math.min(top, 3); else if (dense && state.year < 1957) top = Math.min(top, 4); // lifts, then reinforced frames
    return clamp(top, 1, 5);
  }

  *tick(day) {
    const { sim } = this, { world } = sim, n = sim.n, A = sim.area, W = A.x1 - A.x0, N = W * (A.y1 - A.y0), phase = day % PASSES;
    let work = 0;
    // a scattered but complete walk: every tile is visited once per cycle
    for (let k = phase, x = A.x0 + phase, row = A.y0 * n; k < N; k += PASSES, x += PASSES) {
      while (x >= A.x1) { x -= W; row += n; } const i = row + x;
      const id = world.bld[i];
      if (id) { const b = world.buildings.get(id); if (b && b.y * n + b.x === i) { const d = defOf(b.type); if (d.g) { this.lot(b, d, i); work += 3; } else if (d.housing) this.habitat(b, d); } }
      else { const z = world.zone[i]; if (z && z < ZONE.PORT) { if (world.hazard[i] === HAZ.RUBBLE) this.clear(i, z); else this.sprout(i, z); work++; } }
      if (work > 60) { work = 0; yield; } else if ((k & 4095) < PASSES) yield;
    }
  }
  buildable(x, y, w, zone, own) {
    const { world, n } = this.sim; if (x < 0 || y < 0 || x + w > n || y + w > n) return false; let lo = 99, hi = 0;
    for (let yy = y; yy < y + w; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = yy * n + xx;
      if (world.zone[i] !== zone || world.water[i] || world.hazard[i] || world.net[i] & ~NET.WIRE) return false;
      if (world.bld[i]) { if (!own) return false; const o = world.buildings.get(world.bld[i]); if (!o || !own(o)) return false; if (o.x < x || o.y < y || o.x + o.w > x + w || o.y + o.h > y + w) return false; }
      const a = world.minH(xx, yy), c = world.maxH(xx, yy); if (a < lo) lo = a; if (c > hi) hi = c;
    }
    return w === 1 || hi - lo <= 1;
  }
  // Owners cart the rubble away themselves when the area is wanted.
  clear(i, z) {
    const { world, state, rng, game, n } = this.sim, x = i % n, y = (i / n) | 0;
    if (state.demand[ZONE_SECTOR[z]] > 0 && rng.chance(0.12)) { world.hazard[i] = 0; world.hazardT[i] = 0; game.emit('tiles', { x0: x, y0: y, x1: x, y1: y }); }
  }
  // Builders, bricks and movers are limited: every sector has a monthly building capacity (in residents or jobs).
  refill() {
    const { quota, state } = this.sim, D = DIFFICULTY[state.difficulty].demand, pop = state.population;
    const rate = curve([[0, 0.023], [3000, 0.0175], [12000, 0.0125], [40000, 0.0088], [120000, 0.0062], [400000, 0.0045]], pop);
    const base = { R: 46, C: 14, I: 30 }, size = { R: pop, C: state.jobs.C, I: state.jobs.I };
    for (const k of ['R', 'C', 'I']) { const add = (base[k] + size[k] * rate * (k === 'R' ? 1 : 1.5)) * D * (0.35 + 0.95 * Math.max(0, state.demand[k])); quota[k] = Math.min(quota[k], 0) + add + Math.min(add, Math.max(0, quota[k])); }
  }
  sprout(i, z) {
    const { sim } = this, { world, state, rng, game, n } = sim, sector = ZONE_SECTOR[z], dem = state.demand[sector];
    if (dem <= 0.02 || sim.quota[sector] <= 0 || !world.powered[i] || sim.traffic.access[i] < 0) return;
    const x = i % n, y = (i / n) | 0, s = this.score(sector, i, null);
    if (s < 0.14 || world.water[i] || world.hazard[i]) return;
    const dense = z === ZONE.R_HIGH || z === ZONE.C_HIGH || z === ZONE.I_HIGH;
    let p = dem * (0.35 + s) * sim.pace * (dense && !world.watered[i] ? 0.35 : 1);
    if (sector !== 'R') p *= clamp((sim.traffic.labour(i) - 0.35) * 3, 0, 1);          // employers look for hands nearby
    if (sector === 'I') p *= clamp((Math.max(sim.traffic.recall('ship', i), sim.localTrade) - 0.1) * 6, 0, 1);   // and for a way out for their goods
    if (sector === 'R') p *= clamp((sim.traffic.recall('trip', i) - 0.14) * 8, 0, 1);  // families ask the neighbours how long the ride is
    p *= sproutRate(sim, sector, i); if (!rng.chance(clamp(p, 0, 0.75))) return;
    const kind = KIND[z];
    let w = 1;
    if (rng.chance(0.3) && this.buildable(x, y, 2, z)) w = 2;
    if (dense && w === 2 && s > 0.45 && state.population > 3000 && rng.chance(0.35) && this.buildable(x, y, 3, z)) w = 3;
    if (w === 1 && !this.buildable(x, y, 1, z)) return;
    const b = game.addBuilding(`${kind}_${w}`, x, y, { level: 1, variant: dressed(game, i, rng.int(8)), free: true });
    if (!b) return;
    b.powered = true; b.watered = world.watered[i] === 1; b.stress = 0;
    if (sector === 'I') b.sector = pickSector(sim, dense);
    b.people = Math.round(capacityOf(b) * 0.45);
    // quick feedback inside the same month: new lots use up the demand that created them
    this.consume(sector, capacityOf(b)); if (sector !== 'R') sim.traffic.opened(i, capacityOf(b)); this.mark(b, 26);
  }
  consume(sector, cap) {
    const { state } = this.sim; this.sim.quota[sector] -= cap;
    const base = 60 + 0.16 * Math.max(300, sector === 'R' ? state.population : state.jobs[sector]);
    state.demand[sector] = clamp(state.demand[sector] - cap / base * (sector === 'R' ? 0.4 : 0.8), -1, 1);
  }
  mark(b, v) { const { world, n } = this.sim; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = y * n + x; world.growth[i] = clamp(world.growth[i] + v, 0, 255); } }

  lot(b, d, i) {
    if (b.illegal) { b.stress = 0; if ((b.people || 0) < 7) b.people = (b.people || 0) + 1; return; } // vita H: a house without a licence neither rises nor is sold; it stays as it is until somebody decides
    const { sim } = this, { world, state, rng, game } = sim, sector = d.sector, dem = state.demand[sector], n = sim.n;
    const linked = sim.traffic.accessOf(b) >= 0, s = this.score(sector, i, b);
    if (b.stress === undefined) b.stress = 0;
    if (sector === 'I' && !b.sector) b.sector = pickSector(sim, d.grow === 'IH');
    // --- what is going wrong (nobody commutes from or ships out of an empty building: there the neighbourhood tells)
    const trip = b.abandoned ? sim.traffic.recall('trip', i) : b.commute, ship = b.abandoned ? sim.traffic.recall('ship', i) : b.freight;
    let pain = 0, why = '';
    const add = (v, w) => { if (v > 0) { if (v > pain) why = w; pain = Math.max(pain, v) + Math.min(pain, v) * 0.5; } };
    if (!b.powered) add(1.3, 'power');
    if (!linked) add(1.6, 'road');
    if (d.grow[1] === 'H' && !b.watered && (b.level > 1 || state.totalDays > 720)) add(0.55, 'water');
    if (sector === 'R' && trip !== undefined && trip < 0.14) add(0.7, 'commute');
    if (sector === 'I' && Math.max(ship ?? 1, sim.localTrade) < 0.1) add(0.35, 'freight');
    if (s < 0.09) add(0.9, sector === 'I' ? 'market' : world.pollution[i] > 90 ? 'pollution' : world.crime[i] > 90 ? 'crime' : 'value');
    if (dem < -0.35) add((-dem - 0.35) * 1.5, 'demand');
    if (world.waste[i] > 120) add(0.4, 'waste');
    if (sector !== 'R' && (b.abandoned ? sim.traffic.labour(i) < 0.6 : (b.fill ?? 1) < 0.25)) add(0.5, 'workers');
    b.why = why; b.score = Math.round(s * 100);
    b.stress = clamp(b.stress + (pain > 0 ? pain : -1.2), 0, 40);
    if (b.abandoned) {
      b.empty = (b.empty || 0) + 1;
      if (pain < 0.2 && dem > 0.08 && rng.chance(0.12 + 0.3 * dem)) {
        b.stress = 0; b.empty = 0; b.abandoned = false; b.people = 0; reopened(b); game.changeBuilding(b, { abandoned: false, level: kept(game, b) ? b.level : Math.max(1, b.level - 1) });
        b.people = Math.round(capacityOf(b) * 0.4); if (sector !== 'R') sim.traffic.opened(i, capacityOf(b)); this.mark(b, 30); sim.count.recovered++;
      } else if (b.empty > 30 && rng.chance(0.1) && !kept(game, b)) { this.mark(b, -30); game.removeBuilding(b.id, { rubble: false }); sim.count.collapsed++; }   // about a year later the owner clears the lot
      return;
    }
    if (b.stress > 15 && rng.chance(0.18 * pain)) {
      b.people = 0; b.empty = 0; game.changeBuilding(b, { abandoned: true }); this.mark(b, -60); sim.count.abandoned++; sim.blame[why] = (sim.blame[why] || 0) + 1; return;
    }
    // --- people come and go
    const cap = capacityOf(b, d);
    let goal;
    if (sector === 'R') goal = cap * clamp(0.9 + dem * 0.25 + (s - 0.4) * 0.15 - pain * 0.45, 0.05, 1);
    else goal = cap * (sector === 'I' ? sim.automation : 1) * clamp((b.fill ?? 0.7) * (1 + Math.min(0, dem) * 0.3) - pain * 0.35, 0.03, 1);
    b.people = Math.round(b.people + (goal - b.people) * 0.4 + (goal > b.people ? 0.4 : -0.4));
    if (b.people < 0) b.people = 0;
    // land promoted to high density is rebuilt house by house
    if (d.grow[1] === 'L' && !kept(game, b) && DENSE[world.zone[i]] && dem > 0.03 && pain < 0.3 && b.watered && sim.quota[sector] > 0 && rng.chance((0.05 + 0.25 * dem) * (0.5 + s))) { this.rebuild(b, d, cap); return; }
    // --- changing level
    const top = this.ceiling(b, d, s); // the limits of districts and old houses never go under what is there: they are asked last, only for who would rise
    if (b.level < top && sim.quota[sector] > 0 && dem > 0.03 && pain < 0.3 && b.people > cap * (sector === 'R' ? 0.6 : 0.5) && (sector === 'R' || sim.traffic.labour(i) > 0.5) && b.level < maxLevel(sim, b, i) && rng.chance((0.05 + 0.32 * dem) * sim.pace * (0.6 + s))) {
      const before = cap; game.changeBuilding(b, { level: b.level + 1 }); this.consume(sector, capacityOf(b, d) - before); if (sector !== 'R') sim.traffic.opened(i, capacityOf(b, d) - before); this.mark(b, 34); sim.count.improved++;
    } else if (b.level > top && !kept(game, b) && rng.chance(0.05 * (b.level - top))) { game.changeBuilding(b, { level: b.level - 1 }); b.people = Math.min(b.people, capacityOf(b, d)); this.mark(b, -30); }
    else if (dem > 0.05 && pain < 0.3 && b.level >= 2 && b.people > cap * 0.65 && rng.chance(0.09)) this.merge(b, d, i, n);
    // an industry whose market died retools for something else
    if (sector === 'I' && this.sectorPull(b) < 0.55 && rng.chance(0.02)) { const was = b.sector; b.sector = pickSector(sim, d.grow === 'IH'); if (b.sector !== was) b.trade = undefined; }
  }
  rebuild(b, d, cap) {
    const { sim } = this, { game, rng } = sim, keep = { people: b.people, commute: b.commute, fill: b.fill, freight: b.freight }, craft = held(game, [b.id]);
    game.removeBuilding(b.id, { rubble: false });
    const nb = game.addBuilding(`${d.sector}H_${d.w}`, b.x, b.y, { level: 1, variant: dressed(game, b.y * sim.n + b.x, rng.int(8)), free: true });
    if (!nb) return;
    Object.assign(nb, { people: Math.min(keep.people, capacityOf(nb)), powered: true, watered: b.watered, stress: 0 });
    if (d.sector === 'I') nb.sector = pickSector(sim, true);
    for (const k of ['commute', 'fill', 'freight']) if (keep[k] !== undefined) nb[k] = keep[k]; handed(game, craft, nb);
    this.consume(d.sector, capacityOf(nb) - cap); if (d.sector !== 'R') sim.traffic.opened(b.y * sim.n + b.x, capacityOf(nb) - cap); this.mark(nb, 34); sim.count.improved++;
  }
  merge(b, d, i, n) {
    const { sim } = this, { world, game, rng } = sim, dense = d.grow[1] === 'H', w = d.w + 1;
    if (w > (dense ? 3 : 2)) return;
    const zone = world.zone[i], lvl = b.level;
    const own = o => { const od = defOf(o.type); return od.grow === d.grow && od.w < w && o.level <= lvl + 1 && !kept(game, o); };
    const k0 = rng.int(w * w);
    for (let k = 0; k < w * w; k++) {
      const c = (k + k0) % (w * w), x = b.x - c % w, y = b.y - ((c / w) | 0);
      if (x + w < b.x + b.w || y + w < b.y + b.h || !this.buildable(x, y, w, zone, own)) continue;
      let people = 0, com = 0, cn = 0; const ids = sim.tmpIds; ids.length = 0;
      for (let yy = y; yy < y + w; yy++) for (let xx = x; xx < x + w; xx++) { const id = world.bld[yy * n + xx]; if (id && !ids.includes(id)) { ids.push(id); const o = world.buildings.get(id); people += o.people || 0; if (o.commute !== undefined) { com += o.commute; cn++; } } }
      if (tooHigh(game, lvl, y * n + x)) return;
      const sector = b.sector, fill = b.fill, freight = b.freight, craft = held(game, ids);
      for (const id of ids) game.removeBuilding(id, { rubble: false });
      const nb = game.addBuilding(`${d.grow}_${w}`, x, y, { level: lvl, variant: dressed(game, y * n + x, rng.int(8)), free: true });
      if (!nb) return;
      nb.people = Math.min(people, capacityOf(nb)); nb.powered = true; nb.watered = b.watered; nb.stress = 0;
      if (cn) nb.commute = com / cn; if (sector) nb.sector = sector; if (fill !== undefined) nb.fill = fill; if (freight !== undefined) nb.freight = freight; handed(game, craft, nb);
      this.mark(nb, 40); sim.count.merged++;
      return;
    }
  }
  habitat(b, d) {
    if (b.shut || d.social && this.sim.state.margins !== undefined) return; // vita G+H: municipal homes (`social`) and what is `shut` do not follow the market
    const dem = this.sim.state.demand.R, goal = capacityOf(b, d) * (b.powered ? clamp(0.75 + dem * 0.4, 0.2, 1) : 0.1);
    b.people = Math.round((b.people || 0) + (goal - (b.people || 0)) * 0.05);
  }
}
export const WHY_TEXT = { power: 'manca la corrente', road: 'nessuna strada entro tre caselle', water: 'manca l\'acqua corrente', commute: 'il lavoro è troppo lontano', freight: 'le merci non trovano uno sbocco', market: 'il settore non rende', pollution: 'l\'aria è pessima', crime: 'la zona è insicura', value: 'la zona ha poco valore', demand: 'manca la domanda', waste: 'i rifiuti si accumulano', workers: 'non si trovano lavoratori' };
