// People: twenty five-year cohorts with their own schooling, births, deaths, ageing and migration.
import { NEWCOMER_AGES } from './state.js';
import { clamp, clamp01, curve } from './util.js';
import { losses, people } from '../life/index.js';
import { hash2 } from '../rng.js';

export const eraLife = y => curve([[1900, 46], [1930, 56], [1950, 65], [1980, 73], [2000, 78], [2050, 84], [2150, 92]], y);
export const eraEq = y => curve([[1900, 42], [1930, 55], [1950, 66], [1980, 80], [2000, 88], [2050, 98], [2150, 110]], y);
const birthRate = y => curve([[1900, 0.125], [1935, 0.1], [1960, 0.095], [1985, 0.07], [2010, 0.06], [2060, 0.058], [2150, 0.06]], y);
const FERTILE = [0, 0, 0, 0.35, 1, 1.1, 0.8, 0.35, 0.05];
const WORKING = [0, 0, 0, 0.45, 0.78, 0.86, 0.87, 0.87, 0.86, 0.84, 0.78, 0.62, 0.38, 0.12, 0.04, 0, 0, 0, 0, 0];

export function workingShare(state) {
  const p = state.population; if (p <= 0) return 0.5;
  let w = 0, t = 0; for (let a = 0; a < 20; a++) { w += state.ages[a] * WORKING[a]; t += state.ages[a]; }
  return t ? w / t : 0.5;
}

/** The dead of a great blow leave their homes too, or somebody else would have moved in by the end of the month. A whole number of people from each, by chance of the house and the day: never from sim.rng. */
function empty(sim, dead) {
  let n = 0, all = 0; for (const q of dead) n += q.n; for (const b of sim.world.buildings.values()) if (b.people > 0 && sim.isHome(b)) all += b.people; if (!(all > 0)) return; const part = Math.min(1, n / all); let due = hash2(sim.state.totalDays, n, 77), gone = 0; // what is left over goes on to the next home: together they lose just those who have been told
  for (const b of sim.world.buildings.values()) if (b.people > 0 && sim.isHome(b)) { due += b.people * part; const k = Math.min(b.people, Math.floor(due + 1e-9) - gone); if (k > 0) { b.people -= k; gone += k; } }
}
/** Takes n people out of the ages, by weight; returns how many there were to take. */
function bury(ages, { n, weights }) { let sum = 0, out = 0; for (let a = 0; a < 20; a++) sum += ages[a] * (weights[a] || 0); if (!(sum > 0)) return 0; for (let a = 0; a < 20; a++) { const v = Math.min(ages[a], n * ages[a] * (weights[a] || 0) / sum); ages[a] -= v; out += v; } return out; }

export function populationMonth(sim) {
  const { state } = sim, ages = state.ages, know = sim.know, S = sim.services, A = state.averages;
  let housed = 0; const dead = losses(sim); if (dead) empty(sim, dead);
  for (const b of sim.world.buildings.values()) { if (b.people > 0 && sim.isHome(b)) housed += b.people; }
  housed = Math.round(housed);
  let total = 0; for (let a = 0; a < 20; a++) total += ages[a];
  // --- health and life expectancy
  const care = clamp01(A.health / 200), smoke = clamp01(A.pollution / 170);
  const target = eraLife(state.year) - 7 + care * 15 - smoke * 9 + sim.fx.health * 22 - (state.water.shortage || 0) * 6 - (sim.wasteRatio || 0) * 4;
  state.lifeExpectancy += (target - state.lifeExpectancy) * 0.03;
  let births = 0, deaths = 0;
  if (total > 0) {
    for (let a = 0; a < 9; a++) births += ages[a] * FERTILE[a];
    births *= birthRate(state.year) / 12 * (0.9 + 0.2 * state.approval / 100);
    const L = state.lifeExpectancy;
    for (let a = 19; a >= 0; a--) {
      const mid = a * 5 + 2.5;
      const rate = clamp(Math.exp((mid - L - 7) / 10.5) * 0.16 + (a === 0 ? 0.045 * Math.exp((46 - L) / 12) : 0.0008), 0, 0.75) / 12;
      const dead = ages[a] * rate; ages[a] -= dead; deaths += dead;
      if (a < 19) { const up = ages[a] / 60; ages[a] -= up; const k1 = ages[a + 1]; ages[a + 1] += up; know[a + 1] = ages[a + 1] > 0 ? (know[a + 1] * k1 + know[a] * up) / ages[a + 1] : know[a]; }
    }
    ages[0] += births; if (dead) for (const q of dead) deaths += bury(ages, q);
  }
  // --- homes decide how many people really live here; the difference moves in or out
  total = 0; for (let a = 0; a < 20; a++) total += ages[a];
  const move = housed - total, eraKnow = eraEq(state.year) * 0.92;
  if (move > 0) for (let a = 0; a < 20; a++) {
    const add = move * NEWCOMER_AGES[a], k = ages[a] + add;
    if (k > 0) know[a] = (know[a] * ages[a] + (a < 3 ? eraKnow * 0.4 * a : eraKnow) * add) / k;
    ages[a] = k;
  } else if (total > 0) { const f = housed / total; for (let a = 0; a < 20; a++) ages[a] *= f; }
  state.births = Math.round(births * 12); state.deaths = Math.round(deaths * 12); state.migration = Math.round(move);
  const prev = state.population; state.population = housed;
  // --- schooling
  const eqSchool = 40 + 78 * S.schoolRatio * Math.min(1.05, sim.eff.school) * clamp(0.35 + A.education / 190, 0.35, 1);
  const eqCollege = 46 * S.collegeRatio * Math.min(1.05, sim.eff.college);
  const libs = clamp01(sim.cultureReach) * sim.eff.culture, fx = 1 + sim.fx.education * 2;
  know[0] = 0;
  for (let a = 1; a < 20; a++) {
    if (a <= 3) know[a] += (Math.min(1, a / 3) * eqSchool * fx - know[a]) * 0.035;
    else if (a === 4) know[a] += (know[3] * 0.2 + know[4] * 0.8 + eqCollege * fx - know[a]) * 0.03 * (S.collegeRatio > 0 ? 1 : 0);
    else know[a] += (-0.045 + 0.055 * libs) + Math.max(0, sim.fx.education) * 0.35;
    know[a] = clamp(know[a], 0, 160);
  }
  let e = 0, n = 0; for (let a = 4; a < 14; a++) { e += know[a] * ages[a]; n += ages[a]; }
  state.eq = n > 0 ? e / n : eraKnow;
  sim.workShare = workingShare(state); people(sim);
  state.workforce = Math.round(housed * sim.workShare);
  sim.popGrowth = prev > 50 ? (housed - prev) / prev : 0;
}
