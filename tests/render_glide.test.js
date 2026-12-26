// The picture carried along by a camera on its way (glide.js), what it asks of the camera, the houses and the governor, and the fading of the kept picture (panes.js).
import { describe, it, expect, beforeEach } from 'vitest';
import { PerspectiveCamera, Scene, Mesh, Group, DirectionalLight, BufferGeometry, MeshBasicMaterial } from 'three';
import { Turn, PARTS, reach, partOf, sort, stray, leash } from '../src/render/glide.js';
import { Rota, live, LIVE } from '../src/render/panes.js';
import { Rig } from '../src/render/camera.js';
import { Governor, ladder } from '../src/render/quality.js';
import { Buildings } from '../src/render/buildings.js';
import { Movers } from '../src/render/movers.js';
import { Sky } from '../src/render/sky.js';
import { createUniforms } from '../src/render/materials.js';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/scenarios.js';

describe('which part of the carried picture is due', () => {
  let T; const frame = (go = true, moving = true, covers = true) => { const s = T.next(go, moving, covers); if (s === 'start' || s === 'go') T.done(); return s; };
  beforeEach(() => { T = new Turn(4); });
  it('begins with a whole picture and goes on part by part', () => { expect(Array.from({ length: 10 }, () => frame())).toEqual(['seed', 'start', 'go', 'go', 'go', 'start', 'go', 'go', 'go', 'start']); });
  it('says nothing while the camera rests and nothing is on show', () => { expect([frame(true, false), frame(true, false)]).toEqual([null, null]); });
  it('shows the last picture when the camera stops, and begins a new one when it goes on', () => { for (let i = 0; i < 3; i++) frame(); expect([frame(true, false), frame(true, false), frame()]).toEqual(['hold', 'hold', 'start']); });
  it('draws everything again at once when the picture no longer fills the screen', () => { for (let i = 0; i < 3; i++) frame(); expect(frame(true, true, false)).toBe('seed'); expect(frame()).toBe('start'); });
  it('forgets the picture when something has jumped', () => { for (let i = 0; i < 6; i++) frame(); expect(frame(false)).toBe(null); expect(T.on).toBe(false); expect(frame()).toBe('seed'); });
  it('never holds a picture that leaves a gap', () => { frame(); expect(frame(true, false, false)).toBe(null); });
});

describe('the camera of the next picture', () => {
  let rig, eye, other; const run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); rig.update(.02); } }, seen = () => reach(eye, rig.cam, -1.7, rig.ty + 4);
  beforeEach(() => { rig = new Rig(192, () => 1); rig.resize(1440, 900); rig.focus(96, 96, { animate: false, dist: 60 }); eye = new PerspectiveCamera(); other = new PerspectiveCamera(); });
  it('stands where the camera stands when nothing moves', () => { rig.place(eye, rig.ahead(200)); expect(eye.position.distanceTo(rig.cam.position)).toBeLessThan(1e-9); expect(seen()).toBeCloseTo(1, 6); });
  for (const [name, f] of [['a pan', r => r.pan(6, 4)], ['a zoom', r => r.zoomBy(1.012)], ['a turn', r => r.rotateBy(.014)]]) it(`foresees ${name}`, () => { run(40, () => f(rig)); rig.place(eye, rig.ahead(120)); rig.place(other, rig.ahead(0)); const near = eye.position.distanceTo(other.position); run(6, () => f(rig)); expect(near).toBeGreaterThan(.2); expect(eye.position.distanceTo(rig.cam.position)).toBeLessThan(near * .2); });
  it('foresees how a glide runs out', () => { run(30, () => rig.pan(12, 0)); rig.goal.d = 40; run(3); const a = rig.ahead(100, 0); run(5); expect(Math.abs(a.d - rig.cur.d)).toBeLessThan(.6); });
  it('does not take a jump for speed', () => { rig.focus(40, 40, { animate: false }); run(1); expect(Math.abs(rig.ahead(100).x - 40)).toBeLessThan(1e-9); });
  it('follows its own position when it is placed again and again', () => { for (const x of [20, 90, 150]) rig.place(eye, { ...rig.cur, x, ty: 1 }); rig.focus(150, 96, { animate: false }); expect(seen()).toBeCloseTo(1, 6); });
  it('knows when the picture no longer reaches the edge', () => { rig.place(eye, rig.ahead(0)); run(5, () => rig.pan(40, 0)); expect(seen()).toBeGreaterThan(1.02); });
  it('arrives soon, so that the sharp picture comes back', () => { run(10, () => rig.pan(8, 5)); let n = 0; while (rig.busy && n < 400) { rig.update(.02); n++; } expect(n).toBeLessThan(75); });
});

describe('the parts of a picture', () => {
  let scene, add; beforeEach(() => { scene = new Scene(); add = (name, group, mat = {}) => { const m = new Mesh(new BufferGeometry(), new MeshBasicMaterial(mat)); m.name = name; (group || scene).add(m); return m; }; });
  it('take in everything that stands still, once, and nothing that moves', () => {
    const ground = new Group(); ground.name = 'terrain'; scene.add(ground); const all = [add('buildings'), add('flora_pine'), add('', ground), add('sky_back'), add('', null, { transparent: true }), add('something new')], car = live(add('movers')); sort(scene);
    for (const m of all) { let n = 0; for (let k = 0; k < PARTS; k++) if (m.layers.mask & 1 << 8 + k) n++; expect(n, m.name).toBe(m.name === 'buildings' ? 2 : 1); } expect(car.layers.mask).toBe(1 << LIVE);
  });
  it('leave the ground to what hides it, and glass and streets to the end', () => { const g = new Group(); g.name = 'terrain'; expect(partOf(add('buildings'))).toBeLessThan(partOf(add('flora_pine'))); expect(partOf(add('flora_pine'))).toBeLessThan(partOf(add('', g))); expect(partOf(add('', null, { transparent: true }))).toBe(PARTS - 1); });
});

describe('the houses in two goes', () => {
  let b, cam; const list = share => { b.share = share; b.draw(cam, b.mesh.geometry, false); return Array.from(b.mesh._indirectTexture.image.data.slice(0, b.mesh._multiDrawCount)); };
  beforeEach(() => { const g = Game.create({ seed: 5, size: 'small', year: 2000 }); buildDemoCity(g); b = new Buildings(g.world, createUniforms(), new Scene(), 2000); const rig = new Rig(g.world.size, () => 1); rig.resize(1440, 900); cam = rig.cam; }, 40000);
  it('are the same houses, nearest first, none twice', () => { const all = list(null), a = list([0, .4]), c = list([.4, 1]); expect(all.length).toBeGreaterThan(20); expect(a.length).toBeGreaterThan(0); expect([...a, ...c]).toEqual(all); });
});

describe('a house that changes under a kept picture', () => {
  let b, cam, it0; const ids = part => { b.part = part; b.share = null; b.draw(cam, b.mesh.geometry, false); b.part = 0; return new Set(b.mesh._indirectTexture.image.data.slice(0, b.mesh._multiDrawCount)); };
  beforeEach(() => { const g = Game.create({ seed: 5, size: 'small', year: 2000 }); buildDemoCity(g); b = new Buildings(g.world, createUniforms(), new Scene(), 2000); const rig = new Rig(g.world.size, () => 1); rig.resize(1440, 900); cam = rig.cam; const seen = ids(0); it0 = [...b.items.values()].find(i => seen.has(i.id)); b.pictures = 7; it0.cut = .2; b.growing.add(it0); b.write(it0); }, 40000);
  it('is drawn in every frame and left out of the picture while it grows', () => { expect(ids(1).has(it0.id)).toBe(false); expect([...ids(2)]).toEqual([it0.id]); expect(ids(0).has(it0.id)).toBe(true); });
  it('stays until a picture begun afterwards has faded in, and not longer', () => { while (b.growing.size) b.update(.1); expect(ids(1).has(it0.id)).toBe(true); for (const n of [8, 9]) { b.pictures = n; b.update(.01); expect(ids(2).has(it0.id), `${n}`).toBe(true); } b.pictures = 10; b.update(.01); expect(ids(2).size).toBe(0); expect(ids(1).has(it0.id)).toBe(true); });
  it('is forgotten when it is pulled down', () => { b.remove(it0.b.id); expect(ids(2).size).toBe(0); expect(b.apart.size).toBe(0); });
});

describe('leaps', () => {
  let rig, eye, sky; beforeEach(() => { rig = new Rig(192, () => 1); rig.resize(1440, 900); rig.focus(96, 96, { animate: false, dist: 60 }); eye = new PerspectiveCamera(); rig.place(eye, rig.ahead(0)); sky = { size: 192, sun: new DirectionalLight(), dir: { x: .4, y: .8, z: .3 } }; sky.sun.shadow.camera.right = 50; Sky.prototype.drawn.call(sky, rig); });
  const off = () => stray(eye, rig.cam, rig.ty, 4), lost = () => Sky.prototype.lost.call(sky, rig);
  it('a small pan keeps the towers in reach of the search, a quarter turn does not', () => { expect(off()).toBeLessThan(1e-9); rig.focus(97, 96, { animate: false }); expect(off()).toBeLessThan(leash(rig)); rig.rotateBy(.8); for (let i = 0; i < 60; i++) rig.update(.02); expect(off()).toBeGreaterThan(leash(rig)); });
  it('a quarter turn and a notch of the wheel are not taken for speed', () => { rig.update(.02); const a = rig.goal.d; rig.zoomBy(1.18); rig.update(.02); expect(rig.goal.d).toBeLessThan(a); expect(Math.abs(rig.ahead(100, 1).d - rig.cur.d)).toBeLessThan(a - rig.goal.d + .5); });
  it('the shadows wait for a pan but not for a leap', () => { expect(lost()).toBe(false); rig.focus(100, 96, { animate: false }); expect(lost()).toBe(false); rig.focus(150, 40, { animate: false }); expect(lost()).toBe(true); rig.focus(96, 96, { animate: false, dist: 12 }); expect(lost()).toBe(true); });
});

describe('what moves', () => {
  let m, cam, stock; const list = () => Array.from(m.mesh._indirectTexture.image.data.slice(0, m.mesh._multiDrawCount)).sort((a, b) => a - b);
  beforeEach(() => { m = new Movers(createUniforms(), new Scene()); const rig = new Rig(96, () => 1); rig.resize(900, 700); rig.focus(48, 48, { animate: false, dist: 30 }); cam = rig.cam; stock = Object.getPrototypeOf(m.mesh)._updateDrawParameters; for (let i = 0; i < 300; i++) { const id = m.get(['car', 'bus', 'person'][i % 3]); m.set(id, i * 7.3 % 96, 1, i * 41.7 % 96, i, 0, 0, i % 11 ? 1 : 0); if (i % 13 === 0) m.put(id); } });
  it('is listed without missing anything the stock way would draw', () => { stock.call(m.mesh, cam, m.mesh.geometry, m.mat); const all = list(); m.draw(cam, m.mesh.geometry); const own = new Set(list()), A = m.mesh._matricesTexture.image.data; expect(own.size).toBeGreaterThan(8); expect(own.size).toBeLessThan(200); for (const id of all) if (A[id * 16 + 5]) expect(own.has(id), `${id}`).toBe(true); for (const id of own) expect(m.on[id]).toBe(1); });
});

describe('the governor and a carried picture', () => {
  let g; const feed = (secs, carried) => { for (let t = 0; t < secs * 1000; t += 16.7) g.sample(16.7, false, carried); };
  it('does not take it as a promise for the rung that draws directly', () => { g = new Governor(2, ladder(1)); feed(120, true); expect(g.level[0]).toBe('medium'); feed(20, false); expect(g.level[0]).toBe('high'); });
  it('goes back to the rung the card was measured for', () => { g = new Governor(0, ladder(1)); g.go(1); feed(60, true); expect(g.level[0]).toBe('high'); });
});

describe('the fading of a new kept picture', () => {
  let R, now; const round = gap => { do now += 20; while (R.due(now, true, true) < 0); while (!R.done(now, gap)) { now += 20; R.due(now, true, true); } };
  beforeEach(() => { R = new Rota(4); now = 1000; round(700); });
  it('grows from nothing to all', () => { expect(R.shows(now)).toBe(0); expect(R.shows(now + 80)).toBeCloseTo(.5, 1); expect(R.shows(now + 200)).toBe(1); });
  it('is over before the old picture is drawn over', () => { for (const gap of [0, 40, 130, 260, 700]) { round(gap); while (R.due(now += 5, true, true) < 0); expect((now - R.since) >= R.fade).toBe(true); } });
  it('does not hold up what changes fast', () => { round(40); expect(R.shows(now)).toBe(1); });
});
