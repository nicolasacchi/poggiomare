// Cached catalogue lookups and derived per-building quantities shared by every subsystem.
import { buildingDef, GROW, ORDINANCES } from '../catalog.js';
import { NET } from '../constants.js';
import { clamp } from './util.js';

const cache = new Map();
export function defOf(type) {
  let d = cache.get(type);
  if (!d) { d = buildingDef(type); if (!d) return null; d = { ...d }; d.g = d.cat === 'grow' ? GROW[d.grow] : null; d.sector = d.g ? d.g.sector : null; cache.set(type, d); }
  return d;
}
// Residents (R) or jobs (C/I) a grown building can hold at its level.
export function capacityOf(b, d = defOf(b.type)) {
  if (d.g) return b.abandoned ? 0 : d.g.people[clamp((b.level || 1) - 1, 0, 4)] * d.w * d.h;
  return b.homes || d.housing || 0; // homes: habitats of old saves keep all their people
}
export const occupancy = (b, d) => { const c = capacityOf(b, d); return c ? clamp((b.people || 0) / c, 0, 1) : 0; };

export const ROADS = NET.ROAD | NET.HIGHWAY | NET.RAMP;
// Anything a person can step on from the front door: streets, tram stops, cycle paths. (Highways only through ramps.)
export const DOORS = NET.ROAD | NET.TRAM | NET.BIKE;

// Sum of every active ordinance effect. All fx keys used by the catalogue are listed here and consumed by a subsystem:
// traffic,transit (traffic.js) health,education (population.js) demandR/C/I (demand.js) crime,pollution,fire (fields.js)
// approval (approval.js) tourism (demand.js) quake (Sim.quakeResistance, read by disasters) waste (waste.js) water (water.js) power (power.js) sea (honours.js, disasters) surge, slide (disasters) loans (economy.js, percentage points)
export const FX_KEYS = ['traffic', 'transit', 'health', 'education', 'demandR', 'demandC', 'demandI', 'crime', 'pollution', 'fire', 'approval', 'tourism', 'quake', 'waste', 'water', 'power', 'sea', 'surge', 'slide', 'loans'];
/** Works that change the whole town (honours and great works) add theirs when a world is given. */
export function ordinanceFx(state, out = {}, world = null) {
  for (const k of FX_KEYS) out[k] = 0;
  if (world) for (const b of world.buildings.values()) { const d = defOf(b.type); if (d?.fx && !b.abandoned && (d.power >= 0 || b.powered)) for (const k in d.fx) out[k] = (out[k] || 0) + d.fx[k]; }
  for (const k in state.modern?.fx) out[k] = (out[k] || 0) + state.modern.fx[k];
  for (const o of ORDINANCES) if (state.ordinances[o.id] && (o.year || 0) <= state.year) for (const k in o.fx) out[k] = (out[k] || 0) + o.fx[k];
  return out;
}
export const isPlant = d => d.cat === 'power' || (d.cat === 'waste' && d.power > 0);
