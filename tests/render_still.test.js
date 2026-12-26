// The kept picture of a camera that stands still (panes.js), the quality governor that must not be fooled by it, and how far the camera may go.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Scene, DirectionalLight, Vector3 } from 'three';
import { Sky } from '../src/render/sky.js';
import { Rota, strips, live, LIVE } from '../src/render/panes.js';
import { Governor, ladder } from '../src/render/quality.js';
import { Rig } from '../src/render/camera.js';
import { Baked } from '../src/render/baked.js';
import { Game } from '../src/core/game.js';
import { createUniforms } from '../src/render/materials.js';

describe('strips of the kept picture', () => {
  it('cover every row of pixels once', () => { for (const h of [1, 7, 765, 900, 1055]) for (const k of [4, 5, 6]) { const L = strips(h, k); let y = 0; for (const [a, n] of L) { expect(a).toBe(y); y += n; } expect(y).toBe(h); expect(L.length).toBe(k); } });
});

describe('when the kept picture may be shown', () => {
  let R, now; const frame = (steady = true, eager = false, gap = 700) => { now += 20; const k = R.due(now, steady, eager); if (k >= 0) R.done(now, gap); return k; };
  beforeEach(() => { R = new Rota(4); now = 1000; });
  it('waits for a few calm frames, then draws one strip per frame from the bottom', () => { expect([1, 2, 3, 4, 5, 6].map(() => frame())).toEqual([-1, -1, 0, 1, 2, 3]); expect(R.on).toBe(true); });
  it('is not on show before its last strip is there', () => { for (let i = 0; i < 5; i++) frame(); expect(R.on).toBe(false); expect(R.busy).toBe(true); });
  it('is dropped by the first frame that jumps, even in the middle of a round', () => { for (let i = 0; i < 8; i++) frame(); expect(frame(false)).toBe(-1); expect(R.on).toBe(false); expect(R.busy).toBe(false); expect(frame()).toBe(-1); });
  it('rests between rounds, less when the town has changed', () => { const rest = eager => { R.drop(); for (let i = 0; i < 6; i++) frame(); let n = 0; while (frame(true, eager) < 0) n++; return n * 20; }; const calm = rest(false), town = rest(true); expect(calm).toBeGreaterThan(600); expect(town).toBeLessThan(200); expect(town).toBeGreaterThan(100); });
  it('goes on refreshing for ever', () => { let n = 0; for (let i = 0; i < 1000; i++) if (frame() === 3) n++; expect(n).toBeGreaterThan(20); });
});

describe('objects that move', () => {
  let scene; beforeEach(() => { scene = live(new Scene()); });
  it('are on their own layer only', () => { expect(scene.layers.mask).toBe(1 << LIVE); });
});

describe('the governor and a picture that costs little because it stands still', () => {
  let g; const feed = (ms, secs, rest) => { for (let t = 0; t < secs * 1000; t += ms) g.sample(ms, rest); };
  beforeEach(() => { g = new Governor(2, ladder(1)); });
  it('never raises quality on such evidence', () => { feed(16.7, 120, true); expect(g.rung).toBe(2); });
  it('still gives something up when even that stutters', () => { let ms = 55; for (let t = 0; t < 14000; t += ms) { g.sample(ms, true); ms = 55 - (g.rung - 2) * 15; } expect(g.rung).toBeGreaterThan(2); });
  it('leaves a picture alone that is only a little slow', () => { feed(32, 30, true); expect(g.rung).toBe(2); });
  it('climbs when a moving picture is quick', () => { feed(16.7, 60, false); expect(g.rung).toBeLessThan(2); });
  it('ignores pauses such as a hidden tab', () => { for (let i = 0; i < 50; i++) g.sample(900, true); expect(g.rung).toBe(2); });
});

describe('how far the camera goes', () => {
  const n = 192; let rig; const make = (w, h) => { rig = new Rig(n, () => 1); rig.resize(w, h); rig.goal.d = 40; };
  const push = (dx, dy, k = 1500) => { rig.goal.x = rig.goal.z = n / 2; for (let i = 0; i < k; i++) rig.pan(dx * 8, dy * 8); return rig.goal; };
  const land = () => { rig.cur = { ...rig.goal }; let k = 0; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { const p = rig.plane((i + .5) / 20 * rig.w, (j + .5) / 20 * rig.h); if (p && p[0] >= 0 && p[1] >= 0 && p[0] <= n && p[1] <= n) k++; } return k / 400; };
  describe('on a phone held upright', () => {
    beforeEach(() => make(390, 844));
    it('reaches the left and the right corner of a turned map', () => { const a = push(1, 0), L = [a.x, a.z]; const b = push(-1, 0), Rr = [b.x, b.z]; for (const [x, z] of [L, Rr]) { expect(Math.min(x, n - x)).toBeLessThan(6); expect(Math.min(z, n - z)).toBeLessThan(6); } });
    it('never shows mostly table', () => { for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { push(x, y); expect(land()).toBeGreaterThan(.3); } });
  });
  describe('on a wide screen', () => {
    beforeEach(() => make(1440, 900));
    it('never shows mostly table', () => { for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { push(x, y); expect(land()).toBeGreaterThan(.5); } });
    it('comes to rest exactly, so that a picture can be kept', () => { rig.focus(80, 80, { dist: 50 }); let was = ''; for (let i = 0; i < 400; i++) rig.update(1 / 60); was = rig.cam.matrixWorld.elements.join(); rig.update(1 / 60); rig.cam.updateMatrixWorld(); expect(rig.cam.matrixWorld.elements.join()).toBe(was); });
  });
});

describe('the light map', () => {
  let baked, t; const change = () => { baked.dirty.add(0); baked.flush(5, 700); return baked.tex.version; };
  beforeEach(() => { t = 5000; vi.spyOn(performance, 'now').mockImplementation(() => t); baked = new Baked(Game.create({ seed: 3, size: 'small', year: 1990 }).world, createUniforms(), { items: new Map() }); t += 5000; });
  afterEach(() => vi.restoreAllMocks());
  it('goes to the card at once after a rest, then at most once per rest', () => { const v = baked.tex.version; expect(change()).toBe(v + 1); expect([change(), change()]).toEqual([v + 1, v + 1]); });
  it('does not forget the last change', () => { const v = change(); change(); t += 800; baked.flush(5, 700); expect(baked.tex.version).toBe(v + 1); baked.flush(5, 700); expect(baked.tex.version).toBe(v + 1); });
});

describe('the box of the shadows', () => {
  const res = 1024; let sky, rig; const fit = () => Sky.prototype.fitShadow.call(sky, rig, res), half = () => sky.sun.shadow.camera.right;
  beforeEach(() => { sky = { size: 192, sun: new DirectionalLight(), dir: new Vector3(.4, .8, .3).normalize() }; rig = { tx: 90, ty: 1, tz: 90, dist: 60 }; });
  it('is drawn again only now and then while the camera travels', () => { const seen = new Set(); for (let i = 0; i < 200; i++) { rig.tx += .1; seen.add(fit()); } expect(seen.size).toBeLessThan(8); });
  it('is drawn again only now and then while the camera zooms', () => { const seen = new Set(); for (let i = 0; i < 200; i++) { rig.dist *= .995; seen.add(fit()); } expect(seen.size).toBeLessThan(14); });
  it('always covers what it covered when it followed every step', () => { for (let i = 0; i < 300; i++) { rig.tx = 60 + i * .137; rig.tz = 70 + i * .071; rig.dist = 12 + i * .3; fit(); const t = sky.sun.target.position, need = Math.min(192 * .74, rig.dist * .72 + 5); if (half() < 192 * .74) { expect(half() - Math.abs(t.x - rig.tx)).toBeGreaterThanOrEqual(need); expect(half() - Math.abs(t.z - rig.tz)).toBeGreaterThanOrEqual(need); } } });
  it('moves by whole texels, so that edges do not crawl', () => { fit(); const a = sky.sun.target.position.x, texel = 2 * half() / res; rig.tx += 9; fit(); const n = (sky.sun.target.position.x - a) / texel; expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-6); });
});
