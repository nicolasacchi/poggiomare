import { describe, it, expect, beforeEach } from 'vitest';
import { BUILDINGS, GROW } from '../src/core/catalog.js';
import { GREAT } from '../src/core/great.js';
import { buildModel, modelKey, eraOf } from '../src/render/models.js';
import { MOVE, moveGeometry } from '../src/render/models_move.js';

const finite = g => g.attributes.position.array.every(Number.isFinite) && g.index.count > 0 && Array.from(g.index.array).every(i => i < g.attributes.position.count);
describe('render models', () => {
  let special, growables;
  beforeEach(() => { special = Object.keys(BUILDINGS); growables = Object.entries(GROW).flatMap(([k, v]) => v.sizes.map(s => `${k}_${s}`)); });
  it('has a finite model at both detail levels for every catalogue building', () => { for (const t of special) for (const hi of [true, false]) expect(finite(buildModel(t, 1, 0, 2, hi)), `${t} ${hi}`).toBe(true); });
  it('has every growable for every level and era', () => { for (const t of growables) for (let l = 1; l < 6; l++) for (let e = 0; e < 4; e++) expect(finite(buildModel(t, l, (l + e) & 7, e, false)), `${t} ${l} ${e}`).toBe(true); });
  it('keeps every building inside its lot (only the port crane reaches over the quay)', () => { for (const t of special) { const b = buildModel(t, 1, 0, 2, true).boundingBox, d = BUILDINGS[t], reach = t === 'z_crane' ? .6 : .35; expect(Math.max(b.max.x, -b.min.x), t).toBeLessThanOrEqual(d.w / 2 + reach); expect(Math.max(b.max.z, -b.min.z), t).toBeLessThanOrEqual(d.h / 2 + reach); } });
  it('grows every great work phase by phase, with two different endings', () => { for (const id in GREAT) { const m = ['', '_1', '_2', '_3a', '_3b', '_4a', '_4b'].map(p => buildModel(id + p, 1, 0, 2, true)); expect(new Set(m.map(g => g.index.count)).size, id).toBe(7); expect(Math.min(m[5].boundingBox.max.y, m[6].boundingBox.max.y), id).toBeGreaterThan(m[1].boundingBox.max.y); } });
  it('makes later levels and eras different models', () => { expect(modelKey('CH_2', 1, 0, 1)).not.toBe(modelKey('CH_2', 5, 0, 1)); expect([1900, 1950, 2000, 2050].map(eraOf)).toEqual([0, 1, 2, 3]); });
  it('builds every moving model', () => { for (const k of Object.keys(MOVE)) expect(finite(moveGeometry(k)), k).toBe(true); });
});
