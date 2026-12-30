// At night whoever has a tool in hand sees enough to build; the night comes back when the tool is put down.
import { describe, it, expect, beforeEach } from 'vitest';
import { Scene, PerspectiveCamera } from 'three';
import { Sky, lamplight } from '../src/render/sky.js';
import { createUniforms } from '../src/render/materials.js';
import { App } from '../src/ui/app.js';
import { TOOLS } from '../src/core/catalog.js';

describe('the light', () => {
  let sky, cam, rig, light;
  beforeEach(() => { sky = new Sky(new Scene(), createUniforms(), 64); cam = new PerspectiveCamera(); rig = { dist: 40, tx: 32, ty: 0, tz: 32 }; sky.update(90, cam, rig, null, true); /* the weather has settled */ light = (hour, work) => { sky.hour = hour; sky.work = work; sky.update(.016, cam, rig, null, true); return Object.fromEntries([['night', sky.night], ['sun', sky.sun.intensity], ['around', sky.hemi.intensity]].map(([k, v]) => [k, +v.toFixed(6)])); }; });
  it('at midnight it is dark with empty hands, and light with a tool', () => { const dark = light(0, 0), work = light(0, 1); expect(dark.night).toBe(1); expect(work.night).toBeLessThan(.25); expect(work.night).toBeGreaterThan(0); expect(work.sun).toBeGreaterThan(dark.sun * 3); expect(light(0, 0)).toEqual(dark); });
  it('in full day a tool changes nothing', () => { expect(light(12, 1)).toEqual(light(12, 0)); expect(lamplight(0, 1)).toBe(0); });
  it('at dusk it never gets darker by taking a tool', () => { for (const h of [5, 6, 7, 18, 19, 20, 21, 23]) expect(light(h, 1).night, h).toBeLessThanOrEqual(light(h, 0).night); });
});
describe('when it is wanted', () => {
  let hands; const wanted = more => Object.getOwnPropertyDescriptor(App.prototype, 'building').get.call({ ...hands, ...more });
  beforeEach(() => { hands = { tool: TOOLS.road, photo: false, stage: null }; });
  it('with a tool, or a gesture held as one', () => { expect(wanted()).toBe(true); expect(wanted({ tool: { life: true, id: 'line' } })).toBe(true); });
  it('not with empty hands or the lens, not in photo, film or walk', () => { expect([{ tool: null }, { tool: TOOLS.query }, { photo: true }, { stage: { id: 'film' } }].map(wanted)).toEqual([false, false, false, false]); });
});
