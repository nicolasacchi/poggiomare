// Model registry: type + level + variant + era -> BufferGeometry (hi / lo detail)
import { BUILDINGS } from '../core/catalog.js';
import { Builder, rng } from './builder.js';
import { INFRA } from './models_infra.js';
import { CIVIC } from './models_civic.js';
import { GROWERS, eraOf } from './models_grow.js';
export { eraOf };
const SPECIAL = { ...INFRA, ...CIVIC };
export const growMatch = t => /^([RCI][LH])_(\d)$/.exec(t);
export function modelKey(type, level = 1, variant = 0, era = 2) { return growMatch(type) ? `${type}|${level}|${variant & 7}|${era}` : type === 'z_runway' ? `${type}|${variant & 1}` : /^z_(cargo|pier)$/.test(type) ? `${type}|${variant & 3}` : type; }
export function buildModel(type, level = 1, variant = 0, era = 2, hi = true) {
  const b = new Builder(hi), g = growMatch(type); let h = 0; for (const c of type) h = h * 31 + c.charCodeAt(0) | 0;
  if (g) { const r = rng(Math.abs(h) % 9973 + variant * 131 + level * 17 + era * 1009); for (let i = 0; i < 4; i++) r(); GROWERS[g[1]](b, r, +g[2], Math.max(1, Math.min(5, level || 1)), era); }
  else if (SPECIAL[type]) SPECIAL[type](b, rng(Math.abs(h) % 9973 + (/^z_/.test(type) ? variant * 7 : 0)), variant);
  else { const s = BUILDINGS[type]?.w || 1; b.box(0, -.5, 0, s - .1, .9, s - .1, 0xd9b98a); }
  return b.geometry();
}
export const hasModel = t => !!SPECIAL[t] || !!growMatch(t);
