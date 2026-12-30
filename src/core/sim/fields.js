// City-wide data maps. Each task is a generator so that a 128x128 map never blocks a frame.
import { NET, HAZ, WATER } from '../constants.js';
import { defOf, occupancy } from './shared.js';
import { blur, stamp, stampMax, wipe, copy, clamp, clamp01, curve } from './util.js';
import { SECTOR_INFO } from './industry.js';
import { treatmentLevel } from './water.js';
import { field } from '../life/index.js';

const center = b => [b.x + (b.w - 1) / 2, b.y + (b.h - 1) / 2];
// Writes a float field into a byte layer with inertia; returns the mean over inhabited tiles.
function* store(sim, src, dst, keep) {
  const n = sim.n, A = sim.area, bld = sim.world.bld; let s = 0, c = 0;
  for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
    const v = src[i] < 0 ? 0 : src[i] > 255 ? 255 : src[i];
    const o = dst[i] * keep + v * (1 - keep);
    dst[i] = o > dst[i] ? Math.ceil(o - 0.25) : Math.floor(o + 0.25);
    if (bld[i]) { s += dst[i]; c++; }
  } if ((y & 15) === 15) yield; }
  sim.mean = c ? s / c : 0;
}

export function* coverageTask(sim) {
  const { world, state, n, f1, f2, f3, f4 } = sim, E = sim.eff, V = state.averages, A = sim.area, pop = Math.max(1, state.population);
  let capH = 0, capS = 0, capC = 0, prisons = 0;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type); if (!d || !d.service || (!b.powered && d.power < 0) || b.abandoned) continue;
    if (d.service === 'health') capH += d.capacity * E.health; else if (d.service === 'school') capS += d.capacity * E.school; else if (d.service === 'college') capC += d.capacity * E.college; else if (d.service === 'prison') prisons++;
  }
  const S = sim.services;
  S.healthRatio = clamp01(capH / pop); S.schoolRatio = clamp01(capS / pop); S.collegeRatio = clamp01(capC / pop);
  S.healthCap = capH; S.schoolCap = capS; S.collegeCap = capC;
  // cells free officers from paperwork: up to +45% station effect
  S.prison = prisons ? Math.min(0.45, 0.45 * prisons * 45000 / Math.max(45000, pop)) * E.police : 0;
  wipe(f1, n, A); wipe(f2, n, A); wipe(f3, n, A); wipe(f4, n, A); yield;
  let k = 0;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type); if (!d || !d.service || b.abandoned || (!b.powered && d.power < 0) || !d.radius) continue;
    const [cx, cy] = center(b), wet = d.water < 0 && !b.watered ? 0.8 : 1, road = sim.hasRoad(b) ? 1 : 0.4;
    switch (d.service) {
      case 'police': stampMax(f1, n, cx, cy, d.radius * (0.7 + 0.3 * E.police), 200 * E.police * (1 + S.prison) * wet * road, A); break;
      case 'fire': stampMax(f2, n, cx, cy, d.radius * (0.7 + 0.3 * E.fire), 225 * E.fire * wet * road, A); break;
      case 'health': stampMax(f3, n, cx, cy, d.radius, 235 * (d.care || 1) * Math.min(1.05, E.health) * (0.25 + 0.75 * S.healthRatio) * wet * road, A); break;
      case 'school': stampMax(f4, n, cx, cy, d.radius, 165 * E.school * (0.25 + 0.75 * S.schoolRatio) * wet * road, A); break;
      case 'college': stampMax(f4, n, cx, cy, d.radius, 85 * E.college * (0.25 + 0.75 * S.collegeRatio) * wet * road, A); break;
      case 'culture': stampMax(f4, n, cx, cy, d.radius, 60 * E.culture * road, A); break;
    }
    if ((++k & 7) === 0) yield;
  }
  if (state.ordinances.secchi_campane) for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) if (f2[i] < 45) f2[i] = 45;
  yield* store(sim, f1, world.police, 0.3); V.police = sim.mean; yield* store(sim, f2, world.fire, 0.3); V.fire = sim.mean;
  yield* store(sim, f3, world.health, 0.3); V.health = sim.mean; field(sim, 'education'); yield* store(sim, f4, world.education, 0.3); V.education = sim.mean;
  // public transport reach
  wipe(f1, n, A); yield;
  if (E.transport > 0) {
    for (const b of world.buildings.values()) { const d = defOf(b.type); if (d && (d.cat === 'transport' || d.cat === 'great' && !d.service) && d.radius && b.powered) { const [cx, cy] = center(b); stampMax(f1, n, cx, cy, d.radius, 210 * Math.min(1, E.transport), A); if ((++k & 7) === 0) yield; } }
    for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) if (world.net[i] & NET.TRAM && ((((i / n) | 0) - world.oy) * world.first + i % n - world.ox) % 3 === 0) { stampMax(f1, n, i % n, (i / n) | 0, 4, 190 * Math.min(1, E.transport), A); if ((++k & 31) === 0) yield; }
  }
  yield* store(sim, f1, world.transit, 0.3); V.transit = sim.mean;
}

export function* pollutionTask(sim) {
  const { world, state, n, f1, tmp } = sim, A = sim.area, year = state.year;
  wipe(f1, n, A); yield;
  // cleaner engines and filters arrive with the decades
  const tech = curve([[1900, 1], [1950, 1.1], [1975, 1.05], [2000, 0.75], [2030, 0.5], [2100, 0.3]], year);
  const fumes = curve([[1900, 0.25], [1930, 0.6], [1960, 1.1], [1980, 1.1], [2005, 0.75], [2035, 0.35], [2100, 0.12]], year) * (state.modern?.fumes ?? 1);
  let k = 0;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type); if (!d || !d.pollution || b.abandoned) continue;
    let p;
    if (d.g) p = d.pollution * (0.35 + 0.65 * occupancy(b, d)) * (d.sector === 'I' ? (SECTOR_INFO[b.sector]?.dirt ?? 1) * tech * 6.2 : 2.2);
    else p = d.pollution * (d.cat === 'power' ? (0.3 + 0.7 * Math.min(1, state.power.demand / Math.max(1, state.power.capacity))) : 1) * 34 / (b.w * b.h) * (d.cat === 'power' ? Math.max(0.6, tech) : 1);
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) f1[y * n + x] += p;
    if ((++k & 127) === 0) yield;
  }
  // the breeze carries smoke east or west depending on season
  const drift = state.weather.season === 'winter' || state.weather.season === 'autumn' ? 1 : -1;
  for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
    f1[i] += world.traffic[i] * 0.55 * fumes + sim.wasteRatio * 220 * (world.density[i] / 255);
    if (world.hazard[i] === HAZ.TOXIC) f1[i] += 700; else if (world.hazard[i] === HAZ.RADIATION) f1[i] += 500; else if (world.hazard[i] === HAZ.FIRE) f1[i] += 160;
  } if ((y & 15) === 15) yield; }
  yield* blur(f1, tmp, n, 1, A); yield* blur(f1, tmp, n, 3, A);
  const cut = Math.max(0.2, 1 + sim.fx.pollution) * (1 - 0.3 * treatmentLevel(sim)); sim.treatment = treatmentLevel(sim);
  for (let y = A.y0; y < A.y1; y++) {
    for (let x = A.x0; x < A.x1; x++) { const i = y * n + x, up = x - drift, w = up >= A.x0 && up < A.x1 ? f1[i - drift] : 0; let v = (f1[i] * 0.75 + w * 0.25) * cut; if (world.trees[i]) v -= 6 + 3 * Math.min(3, world.trees[i]); tmp[i] = v; }
    if ((y & 15) === 15) yield;
  }
  yield* store(sim, tmp, world.pollution, 0.45); state.averages.pollution = sim.mean;
}

export function* valueTask(sim) {
  const { world, state, n, f1, f2, tmp } = sim, A = sim.area, sea = world.seaLevel, parks = sim.eff.parks;
  wipe(f1, n, A); wipe(f2, n, A); yield;
  for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { if (world.water[i]) f1[i] = 255; else if (world.trees[i]) f2[i] = 60 + 20 * Math.min(3, world.trees[i]); } if ((y & 15) === 15) yield; }
  yield* blur(f1, tmp, n, 3, A); yield* blur(f2, tmp, n, 1, A);
  for (let y = A.y0; y < A.y1; y++) {
    for (let x = A.x0; x < A.x1; x++) { const i = y * n + x; const h = world.height[y * (n + 1) + x] - sea; f1[i] = 62 + Math.min(34, f1[i] * 0.3) + f2[i] * 0.16 + clamp(h, 0, 12) * 1.6; }
    if ((y & 15) === 15) yield;
  }
  wipe(f2, n, A); let k = 0;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type); if (!d) continue;
    const [cx, cy] = center(b);
    if (b.abandoned) stamp(f2, n, cx, cy, 3, -14 * Math.min(2, d.w), A);
    else if (d.landValue) stamp(f2, n, cx, cy, 3 + Math.sqrt(b.w * b.h) * 1.6, d.landValue * (d.cat === 'leisure' || d.cat === 'honour' ? 1.5 * parks : 1.2), A);
    else if (d.sector === 'C' && b.level >= 3) stamp(f2, n, cx, cy, 3, 2 * d.w * (b.level - 2), A);
    else if (d.sector === 'R' && b.level >= 4) stamp(f2, n, cx, cy, 2, 2.5 * d.w, A);
    if ((++k & 63) === 0) yield;
  }
  for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
    if (f2[i] > 95) f2[i] = 95 + (f2[i] - 95) * 0.25; else if (f2[i] < -24) f2[i] = -24;   // blight hurts, but never past recovery
    let v = f1[i] + f2[i] + world.police[i] * 0.05 + world.fire[i] * 0.03 + world.health[i] * 0.09 + world.education[i] * 0.13 + world.transit[i] * 0.09 + world.density[i] * 0.12;
    v -= Math.max(0, world.pollution[i] - 12) * 0.62 + world.crime[i] * 0.3 + world.waste[i] * 0.3;
    const t = world.traffic[i]; if (t) v -= t * 0.06 * (state.modern?.noise ?? 1);
    if (world.hazard[i] && world.hazard[i] !== HAZ.RUBBLE) v -= 50;
    if (world.water[i] === WATER.SEA) v = 0;
    tmp[i] = v;
  } if ((y & 15) === 15) yield; }
  const g = f1; copy(g, tmp, n, A); yield* blur(g, tmp, n, 1, A);
  yield* store(sim, g, world.value, 0.6); state.averages.value = sim.mean;
}

export function* crimeTask(sim) {
  const { world, state, n, f1, tmp } = sim, A = sim.area;
  const jobless = clamp01(state.unemployment / 25), school = clamp(1 - (state.eq - sim.eraEq) / 150, 0.7, 1.25), size = clamp(0.28 + Math.log10(Math.max(100, state.population)) * 0.17, 0.6, 1.3);
  const k = Math.max(0.3, 1 + sim.fx.crime) * school * size * (1 + 0.9 * jobless);
  for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
    const d = world.density[i];
    f1[i] = d < 2 ? 0 : (17 + d * 0.62) * (1.45 - Math.min(1, world.value[i] / 210)) * k * (1 - 0.86 * Math.min(1, world.police[i] / 235));
    if (world.hazard[i] === HAZ.RIOT) f1[i] += 200;
  } if ((y & 15) === 15) yield; }
  yield;
  for (const b of world.buildings.values()) if (b.abandoned) f1[b.y * n + b.x] += 45;
  yield* blur(f1, tmp, n, 1, A);
  yield* store(sim, f1, world.crime, 0.6); state.averages.crime = sim.mean;
}

export function* densityTask(sim) {
  const { world, state, n, f1, f2, tmp } = sim, A = sim.area;
  wipe(f1, n, A); wipe(f2, n, A); yield;
  let k = 0;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type); if (!d || b.abandoned) continue;
    const v = d.g ? (b.people || 0) / (d.w * d.h) * 1.55 + 10 : d.housing ? (d.social ? Math.min(200, d.housing / (d.w * d.h)) : 200) : d.jobs ? 30 : 0;
    const danger = d.g ? { R: 30, C: 34, I: 72 }[d.sector] + (b.sector === 'saponi' ? 40 : 0) + (b.level || 1) * 5 : isRisky(d) ? 85 : 18;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { f1[y * n + x] = v; f2[y * n + x] = danger * (b.watered ? 0.85 : 1.1) * (b.powered ? 1 : 1.1); }
    if ((++k & 127) === 0) yield;
  }
  yield* blur(f1, tmp, n, 1, A); yield* store(sim, f1, world.density, 0.3); state.averages.density = sim.mean;
  const w = state.weather, dry = (w.season === 'summer' ? 1.35 : w.season === 'winter' ? 0.85 : 1) * (1.25 - 0.5 * w.wetness), law = Math.max(0.3, 1 + sim.fx.fire);
  for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
    let r = f2[i] * law + (world.trees[i] ? 26 * dry * dry : 0);
    r = r * dry * (1 - 0.72 * Math.min(1, world.fire[i] / 230));
    f2[i] = world.water[i] ? 0 : r * 1.9;
  } if ((y & 15) === 15) yield; }
  yield* store(sim, f2, world.fireRisk, 0.4); state.averages.fireRisk = sim.mean;
  for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) {
    const g = world.growth[i]; if (g !== 128) world.growth[i] = g > 128 ? 128 + ((g - 128) * 0.82 | 0) : 128 - ((128 - g) * 0.82 | 0);
    f1[i] = world.bld[i] ? clamp(sim.wasteRatio * 300 * (0.3 + world.density[i] / 255), 0, 255) : 0;
  } if ((y & 15) === 15) yield; }
  for (const b of world.buildings.values()) if (b.type === 'g_landfill') stamp(f1, n, b.x + 1, b.y + 1, 5, 160 * (0.4 + 0.6 * (b.fill || 0)), A);
  yield* store(sim, f1, world.waste, 0.4);
}
const isRisky = d => d.cat === 'power' && d.life > 0;
