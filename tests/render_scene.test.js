import { describe, it, expect, beforeEach } from 'vitest';
import { Scene } from 'three';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';
import { OVERLAYS } from '../src/core/catalog.js';
import { NET, HEIGHT_SCALE as HS } from '../src/core/constants.js';
import { createUniforms } from '../src/render/materials.js';
import { Terrain } from '../src/render/terrain.js';
import { Networks } from '../src/render/networks.js';
import { Buildings } from '../src/render/buildings.js';
import { Flora } from '../src/render/flora.js';
import { Movers } from '../src/render/movers.js';
import { Traffic } from '../src/render/traffic.js';
import { Rig } from '../src/render/camera.js';
import { overlayColor, LEGENDS } from '../src/render/overlay.js';
import { LIFE_PAINT, LIFE_META } from '../src/render/life/legends.js';

const fin = a => a.every(Number.isFinite);
describe('render scene against the real game', () => {
  let game, w, U, scene, terrain, net;
  beforeEach(() => { game = Game.create({ seed: 5, size: 'small', year: 2000 }); buildDemoCity(game); w = game.world; U = createUniforms(); scene = new Scene(); terrain = new Terrain(w, U, scene); net = new Networks(w, U, scene, terrain); }, 40000);
  it('produces finite ground, water and road geometry', () => { for (const m of [...terrain.chunks, terrain.water, ...net.roads, ...net.props]) { const p = m.geometry.attributes.position; if (p) expect(fin(p.array)).toBe(true); } });
  it('never carves the ground under buildings and roads', () => { for (let i = 0; i < w.size ** 2; i++) if (!w.water[i] && (w.bld[i] || w.net[i])) expect(terrain.carve(i % w.size + .3, (i / w.size | 0) + .7)).toBe(0); });
  it('carves neighbouring tiles without a crack', () => { for (let y = 1; y < w.size; y++) for (let x = 1; x < w.size; x++) expect(Math.abs(terrain.carve(x - 1e-5, y + .5) - terrain.carve(x + 1e-5, y + .5))).toBeLessThan(.002); });
  it('keeps bridge decks above the water', () => { for (let i = 0; i < w.size ** 2; i++) if (w.net[i] & NET.BRIDGE && w.water[i] === 1) expect(net.surfaceY(i % w.size + .5, (i / w.size | 0) + .5)).toBeGreaterThan(w.seaLevel * HS); });
  it('mirrors every building and removes them', () => { const b = new Buildings(w, U, scene, 2000); expect(b.items.size).toBe(w.buildings.size); for (const id of [...b.items.keys()]) b.remove(id); expect(b.mesh.instanceCount).toBe(0); });
  it('grows no trees on roads, water or lots', () => { const f = new Flora(w, U, scene); for (const c of f.dirty) f.build(c); for (const c of f.chunks) for (const s of c.d) for (let k = 0; k < s.n; k++) { const i = (s.m[k * 16 + 14] | 0) * w.size + (s.m[k * 16 + 12] | 0); expect(w.bld[i] || w.water[i] || w.net[i] & ~NET.WIRE).toBeFalsy(); } });
  it('drives cars only on roads', () => { w.traffic.fill(200); const m = new Movers(U, scene), t = new Traffic(w, net, m, { items: new Map() }), rig = { tx: w.size / 2, tz: w.size / 2, dist: 40 }; for (let k = 0; k < 400; k++) t.update(.05, rig, { speed: 1, year: 2000, wind: .3, rain: 0, night: 0 }); expect(t.cars.length).toBeGreaterThan(20); for (const c of t.cars) expect(w.net[c.i] & (NET.ROAD | NET.HIGHWAY | NET.RAMP)).toBeTruthy(); });
  it('colours every overlay, with a gradient legend for the non categorical ones', () => { const o = [0, 0, 0, 0]; for (const id of Object.keys(OVERLAYS)) if (id !== 'none') { if (LIFE_PAINT[id]) { expect(Array.isArray(LIFE_META[id].cat), id).toBe(true); for (const [name, colour] of LIFE_META[id].cat) { expect(name, id).toBeTruthy(); expect(colour, id).toMatch(/^#[0-9a-f]{6}$/i); } } else if (!['zones', 'power', 'water'].includes(id)) expect(LEGENDS[id], id).toBeTruthy(); for (let i = 0; i < w.size ** 2; i += 37) { overlayColor(w, id, i, o); expect(fin(Array.from(o)), id).toBe(true); } } });
});
describe('camera rig', () => {
  let rig; beforeEach(() => { rig = new Rig(64, () => 1); rig.resize(800, 600); });
  it('keeps the ground point under the pointer while zooming', () => { const a = rig.plane(600, 200); rig.zoomBy(1.4, 600, 200); const b = rig.plane(600, 200); expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-6); });
  it('stays within bounds', () => { rig.pan(1e6, 1e6); rig.zoomBy(1e9); rig.tiltBy(9); for (let i = 0; i < 200; i++) rig.update(.05); expect(rig.dist).toBeGreaterThanOrEqual(rig.minD - 1e-6); expect(rig.tx).toBeGreaterThanOrEqual(-3); expect(rig.tz).toBeLessThanOrEqual(67); expect(rig.goal.pitch).toBeLessThanOrEqual(1.45); });
  it('snaps quarter turns', () => { const a = rig.goal.yaw; rig.rotateStep(1); expect(rig.goal.yaw - a).toBeCloseTo(Math.PI / 2); });
});
