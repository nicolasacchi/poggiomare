// Who lives in a part of the city and how they are (docs/VITA.md, 1.10): one way of counting for the figures of the districts (A) and for the areas that vote (B), so that a district never has two moods.
// It only reads. Whoever calls it says which area a building belongs to; the areas are plain numbers.
import { defOf } from '../sim/shared.js';
import { clamp, clamp01 } from '../sim/util.js';
import { taxPoints } from './districts.js';

/** Reasons that differ from one street to the next; all the others are those of the whole city, from the poll of the month before. */
export const LOCAL = ['taxes', 'crime', 'pollution', 'health', 'school', 'fire', 'traffic', 'blight'];
/**
 * A generator, in slices of 500 buildings. areaOf(b): a whole number, or -1 for nobody's. Its value: Map area -> { homes, people, jobs, value, traffic, mood, why: [reason] }, areas in the order of their number.
 * people: residents; value, traffic, mood 0..100; why: up to five reasons of ISSUES, the heaviest first. An area where nobody lives has the mood of the city.
 */
export function* figures(sim, areaOf) {
  const { state, world, n } = sim, by = new Map(), T = sim.traffic; let k = 0;
  for (const b of world.buildings.values()) {
    const d = defOf(b.type), a = d ? areaOf(b) : -1; if ((++k % 500) === 0) yield; if (a < 0) continue; let q = by.get(a); if (!q) by.set(a, q = { homes: 0, people: 0, jobs: 0, all: 0, value: 0, crime: 0, pollution: 0, health: 0, school: 0, fire: 0, traffic: 0, tax: 0, grown: 0, shut: 0 });
    const i = b.y * n + b.x, home = d.sector === 'R' || !!d.housing, p = b.people || 0; if (d.g) { q.grown++; if (b.abandoned) q.shut++; }
    if (home) { q.homes++; q.people += p; } else q.jobs += d.g ? p : d.jobs || 0; const m = home ? p : p * 0.05; if (!(m > 0)) continue; // a little of who works here, so that a street of shops has figures too
    const door = T.door(i); q.all += m; q.value += world.value[i] * m; q.crime += world.crime[i] * m; q.pollution += world.pollution[i] * m; q.health += world.health[i] * m; q.school += world.education[i] * m; q.fire += world.fire[i] * m; q.traffic += (door >= 0 ? world.traffic[door] : 0) * m; if (home && state.districts) q.tax += taxPoints(sim.game, b, 'R') * p;
  }
  yield; const big = clamp01(Math.log10(Math.max(10, state.population) / 300) / 2), city = (state.poll?.issues || []).filter(q => !LOCAL.includes(q.id) && q.weight > 0), out = new Map();
  for (const a of [...by.keys()].sort((x, y) => x - y)) {
    const q = by.get(a), m = q.all || 1, at = key => q[key] / m, rate = state.taxes.R + (q.people ? q.tax / q.people : 0), w = { // the weights of pollMonth (approval.js), on the figures of these streets
      taxes: Math.max(0, rate - 10.7) * 0.147, crime: clamp01((at('crime') - 34) / 110) * 1.5, pollution: clamp01((at('pollution') - 28) / 110) * 1.5, health: (1 - clamp01(at('health') / 110)) * 0.72 * big, school: (1 - clamp01(at('school') / 110)) * 0.72 * big,
      fire: (1 - clamp01(at('fire') / 90)) * 0.34 * big, traffic: clamp01((at('traffic') / 255 - 0.16) / 0.5) * 1.1, blight: clamp01(q.shut / Math.max(1, q.grown) * 4) * 0.8,
    }; for (const c of city) w[c.id] = c.weight;
    let total = 0; for (const key in w) total += w[key]; const nice = clamp01((at('value') - 70) / 110) * 7 + Math.max(0, 10 - rate) * 0.9 + (state.commissioner ? -8 : 0), mood = q.people > 0 ? clamp(82 + nice + sim.goodwill + sim.fx.approval * 100 - 62 * (1 - Math.exp(-total * 0.62)), 2, 99) : state.approval;
    out.set(a, { homes: q.homes, people: Math.round(q.people), jobs: Math.round(q.jobs), value: Math.round(at('value') / 2.55), traffic: Math.round(at('traffic') / 2.55), mood: Math.round(mood), why: Object.keys(w).filter(key => w[key] > 0.05).sort((x, y) => w[y] - w[x] || (x < y ? -1 : 1)).slice(0, 5) });
  }
  return out;
}
