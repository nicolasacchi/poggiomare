// THROWAWAY. The prices of the buildings of system I from their physical inputs, and what a tile of each crop is worth. node scripts/proto-i-tables.mjs
import { derive } from '../src/core/model.js';
import { CROPS, HA, worth } from './proto-i-model.mjs';
export const INPUTS = {
  k_press: { size: [2, 2], cover: .4, floors: 1, finish: 'capanno', kit: 130, staff: 12 },
  k_cistern: { size: [3, 2], kit: 95, staff: 1 },
  k_landing: { size: [2, 1], cover: .2, floors: 1, finish: 'tettoia', kit: 105, staff: 5 },
  k_pitch: { size: [3, 2], cover: .06, floors: 1, finish: 'tettoia', green: 1, kit: 28, staff: 3, places: 330 },
  k_fair: { size: [3, 3], cover: .03, floors: 1, finish: 'tettoia', green: 1, kit: 55, staff: 3, places: 260 },
  k_pavilion: { size: [3, 2], cover: .45, floors: 1, finish: 'opera', kit: 160, staff: 14, minutes: 10, by: 'piedi', places: 420 },
};
for (const k in INPUTS) console.log(k, JSON.stringify(derive(INPUTS[k])));
for (const c of CROPS.slice(1)) console.log(c.id, 'valore/anno', worth(CROPS.indexOf(c)).toFixed(3), 'persone nutrite 1950', c.head ? (HA * c.t / c.head).toFixed(1) : '-', 'impianto', (HA * c.plant / 100).toFixed(2), 'indennizzo', (worth(CROPS.indexOf(c)) * 3 + HA * c.plant / 100 * (c.id === 'serra' ? .5 : 1)).toFixed(2), 'acqua m3/anno', HA * c.thirst);
