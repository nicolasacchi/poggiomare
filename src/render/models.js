// Model registry: type + level + variant + era -> BufferGeometry (three levels of detail)
import { BUILDINGS } from '../core/catalog.js';
import { Builder, rng } from './builder.js';
import { INFRA } from './models_infra.js';
import { CIVIC } from './models_civic.js';
import { GROWERS, eraOf } from './models_grow.js';
import { MOVE } from './models_move.js';
export { eraOf };
const SPECIAL = { ...INFRA, ...CIVIC };
export const growMatch = t => /^([RCI][LH])_(\d)$/.exec(t);
export function modelKey(type, level = 1, variant = 0, era = 2) { return growMatch(type) ? `${type}|${level}|${variant & 7}|${era}` : type === 'z_runway' ? `${type}|${variant & 1}` : /^z_(cargo|pier)$/.test(type) ? `${type}|${variant & 3}` : type; }
export function buildModel(type, level = 1, variant = 0, era = 2, lod = 0, still = false) {
  const b = new Builder(lod), g = growMatch(type); let h = 0, r; for (const c of type) h = h * 31 + c.charCodeAt(0) | 0;
  if (g) { r = rng(Math.abs(h) % 9973 + variant * 131 + level * 17 + era * 1009); for (let i = 0; i < 4; i++) r(); GROWERS[g[1]](b, r, +g[2], Math.max(1, Math.min(5, level || 1)), era, variant & 7); }
  else if (SPECIAL[type]) SPECIAL[type](b, r = rng(Math.abs(h) % 9973 + (/^z_/.test(type) ? variant * 7 : 0)), variant);
  else { const s = BUILDINGS[type]?.w || 1; b.box(0, -.5, 0, s - .1, .9, s - .1, 0xd9b98a); }
  if (still && type === 'pp_wind') b.at(0, 1.645, .10, 0, k => MOVE.rotor(k)); // portraits and ghosts need blades: in town they are a moving part
  const q = b.geometry(); if (r) q.userData.dice = r(); return q; // the next roll tells whether two levels of detail made the same choices
}
export const hasModel = t => !!SPECIAL[t] || !!growMatch(t);
