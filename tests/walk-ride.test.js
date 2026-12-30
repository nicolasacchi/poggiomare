// Scendere in strada: walking, riding, meeting and hearing (docs/VITA.md, 8), without a card.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { town } from './walk-helpers.js';
import { Walker, guide, SEATS, LEVELS, WALK, RUN } from '../src/render/life/walk.js';
import { EYE } from '../src/render/life/walk-solid.js';
import { person, homeOf, SAYS, CONTENT, hash } from '../src/ui/life/walk-people.js';
import { hears, STEPS } from '../src/audio/street.js';
import * as fine from '../src/render/life/walk-paint.js';
import * as plain from '../src/render/patterns.js';
import { Press, plate } from '../src/render/life/walk-press.js';
import { Builder } from '../src/render/builder.js';
import { ISSUES } from '../src/core/sim/approval.js';
import { WATER } from '../src/core/constants.js';

const thing = () => ({ dispose() {}, pump: () => true, set() {}, reach: 0, mat: null });
/** Only what needs a card is replaced: everything about moving is the real thing. */
const bare = () => { vi.spyOn(Walker.prototype, 'parts').mockImplementation(function () { this.group = { add() {}, removeFromParent() {} }; this.ground = thing(); this.dress = thing(); this.near = thing(); this.drops = thing(); this.cabinMat = thing(); this.L = LEVELS.high; }); vi.spyOn(Walker.prototype, 'setLevel').mockImplementation(function () { this.level = this.wanted; }); vi.spyOn(Walker.prototype, 'prime').mockImplementation(() => {}); };
const run = (w, seconds, each) => { for (let k = 0; k < seconds * 60; k++) { w.t += 1 / 60; each?.(k); w.step(1 / 60); if (w.ride) w.follow(1 / 60); } };

describe('who walks and who rides', () => {
  let view, w, me, bus;
  beforeAll(() => { view = town(); w = view.world; });
  beforeEach(() => { bare(); view.cars.length = 0; me = guide(view, { x: w.size >> 1, y: w.size >> 1 }); const s = Math.sin(me.yaw), c = Math.cos(me.yaw); bus = { kind: 'bus', still: false, cur: 1, life: 9, i: 0, d: 0, e: 0, o: { x: me.x + c * .25, y: me.y, z: me.z - s * .25, yaw: me.yaw } }; });
  afterEach(() => { me?.dispose(); vi.restoreAllMocks(); });
  it('is as fast as it says, and faster when running', () => { me.set({ z: 1, run: false }); run(me, .5); const v = me.walked; me.set({ z: 1, run: true }); run(me, .5); expect(v).toBeGreaterThan(WALK * .6); expect(me.speed).toBeGreaterThan(WALK * RUN * .8); expect(me.speed).toBeLessThanOrEqual(WALK * RUN * 1.001); });
  it('is not faster going slantwise', () => { me.set({ x: 1, z: 1 }); run(me, .6); expect(me.speed).toBeLessThanOrEqual(WALK * 1.001); });
  it('stops when nobody pushes', () => { me.set({ z: 1 }); run(me, .4); me.set({ z: 0 }); run(me, .6); expect(me.speed).toBe(0); const { x, z } = me; run(me, 1); expect([me.x, me.z]).toEqual([x, z]); });
  it('makes the noise of the ground under the feet', () => { me.set({ z: 1 }); run(me, 2); const L = me.events.filter(e => e.type === 'step'); expect(L.length).toBeGreaterThan(3); L.forEach(e => expect(Object.keys(STEPS)).toContain(e.on)); });
  it('never looks over its own head or under its feet', () => { me.turn(400, 99); expect(me.pitch).toBeLessThan(Math.PI / 2 - .3); me.turn(0, -999); expect(me.pitch).toBeGreaterThan(-Math.PI / 2 + .3); expect(Math.abs(me.yaw)).toBeLessThanOrEqual(Math.PI); });
  it('offers no vehicle when there is none', () => { expect(me.offer()).toBe(null); expect(me.board(null)).toBe(false); });
  it('offers the one beside, not a bicycle', () => { view.cars.push(bus); expect(me.offer().kind).toBe('bus'); bus.kind = 'car'; const key = { kind: 'cyclist' }; vi.spyOn(view.traffic, 'rides').mockReturnValue([{ key, kind: 'car', x: me.x, y: 0, z: me.z, yaw: 0 }]); expect(me.offer()).toBe(null); });
  it('sits in the bus and goes where the bus goes, and gets off when it stops', () => {
    const s = Math.sin(me.yaw), c = Math.cos(me.yaw); view.cars.push(bus); expect(me.board(me.offer())).toBe(true); const n = view.cars.length; run(me, 2, () => { bus.o.x += s * .006; bus.o.z += c * .006; }); expect(Math.hypot(me.x - bus.o.x, me.z - bus.o.z)).toBeLessThan(.2); expect(me.eyeY).toBeCloseTo(bus.o.y + SEATS.bus.y, 1); expect(view.cars.length).toBe(n);
    me.leaveRide(); run(me, .2); expect(me.ride).toBeTruthy(); bus.still = true; run(me, .3); expect(me.ride).toBe(null); expect(me.solid.free(me.x, me.z)).toBe(true); expect(me.eyeY).toBeCloseTo(me.y + EYE, 4);
  });
  describe('with the calendar stopped', () => {
    let was; beforeEach(() => { was = view.game.state.speed; view.game.state.speed = 0; view.cars.push(bus); me.board(me.offer()); }); afterEach(() => { view.game.state.speed = was; });
    it('who asks to get off gets off at once: nothing would ever pull up', () => { me.ride.off = true; run(me, 1); expect(me.ride).toBe(null); expect(me.events.at(-1)).toMatchObject({ type: 'off' }); });
    it('who does not ask stays in the seat', () => { run(me, 1); expect(me.ride).not.toBe(null); });
  });
  it('gets off by itself when the vehicle is gone', () => { view.cars.push(bus); me.board(me.offer()); run(me, .5); view.cars.length = 0; run(me, .1); expect(me.ride).toBe(null); expect(me.solid.free(me.x, me.z)).toBe(true); expect(me.events.at(-1)).toMatchObject({ type: 'off', why: 'end' }); });
  it('finds another place when a house grows where it stands', () => { const T = me.solid.now(Math.floor(me.x), Math.floor(me.z)); T.b.fill(1); expect(me.solid.free(me.x, me.z)).toBe(false); expect(me.settle()).toBe(true); expect(me.solid.free(me.x, me.z)).toBe(true); });
  it('says that there is nowhere left instead of falling', () => { vi.spyOn(me.solid, 'free').mockReturnValue(false); vi.spyOn(me.solid, 'nearest').mockReturnValue(null); expect(me.settle()).toBe(false); expect(me.gone).toBe(true); });
  it('goes round a post that is straight ahead', () => {
    const at = { x: me.x, z: me.z }, s = Math.sin(me.yaw), c = Math.cos(me.yaw), free = me.solid.free.bind(me.solid), px = at.x + s * .2, pz = at.z + c * .2; vi.spyOn(me.solid, 'free').mockImplementation((x, z, h) => Math.hypot(x - px, z - pz) > .04 && free(x, z, h)); me.set({ z: 1 }); run(me, 3); expect((me.x - at.x) * s + (me.z - at.z) * c).toBeGreaterThan(.35);
  });
});

describe('how much is drawn near', () => {
  let me;
  beforeAll(() => { globalThis.document ??= { hidden: false }; });
  beforeEach(() => { bare(); me = Object.create(Walker.prototype); Object.assign(me, { v: { tier: 'high' }, t: 10, sum: 0, n: 0, slow: 0, down: 0 }); me.setLevel(); });
  afterEach(() => vi.restoreAllMocks());
  const pictures = (fps, n) => { for (let k = 0; k < n; k++) { me.t += 1 / fps; me.measure(1 / fps); } };
  it('stays whole at sixty and at thirty pictures', () => { pictures(60, 900); pictures(30, 900); expect(me.level).toBe('high'); });
  it('goes down when that helps', () => { pictures(20, 100); expect(me.level).toBe('medium'); pictures(29, 400); expect(me.level).toBe('medium'); });
  it('comes back when giving up things did not help', () => { pictures(12, 100); expect(me.level).toBe('medium'); pictures(12, 100); expect(me.level).toBe('high'); pictures(12, 200); expect(me.level).toBe('high'); });
  it('has four levels, each no heavier than the one before', () => { const L = Object.values(LEVELS); expect(L).toHaveLength(4); for (let k = 1; k < 4; k++) for (const q of ['ground', 'relief', 'leaves', 'blades', 'close', 'nLeaves', 'nBlades', 'res', 'rain', 'far', 'top']) expect(L[k][q], q).toBeLessThanOrEqual(L[k - 1][q]); });
});

describe('who one meets', () => {
  let view, g, w, b, at;
  beforeAll(() => { view = town(); g = view.game; g.runDays(60); w = g.world; });
  beforeEach(() => { b = [...w.buildings.values()].find(q => /^RL/.test(q.type) && !q.abandoned); at = { x: b.x, y: Math.max(0, b.y - 1), who: 12, side: [0, 1] }; });
  it('is the same person when asked twice, and another in another house', () => { expect(person(g, at)).toEqual(person(g, { ...at })); const names = new Set(Array.from({ length: 30 }, (_, k) => person(g, { ...at, who: k }).name)); expect(names.size).toBeGreaterThan(10); });
  it('lives on the side of the street he walks on', () => { expect(homeOf(w, b.x, b.y - 1, [0, 1])).toBe(b); });
  it('has an age, a work and a thought that go together', () => { for (let k = 0; k < 300; k++) { const p = person(g, { ...at, who: k }); expect(p.age).toBeGreaterThanOrEqual(15); expect(p.age).toBeLessThanOrEqual(96); if (p.age >= 66) expect(p.work).toBe('In pensione'); if (p.way) expect(p.minutes).toBeGreaterThan(0); expect(p.about ? SAYS[p.about] : CONTENT).toContain(p.says); } });
  it('knows a sentence for every trouble of the poll', () => { for (const id of Object.keys(ISSUES)) expect(SAYS[id]?.length, id).toBeGreaterThan(0); });
  it('has a home, and not everybody works at the police', () => { const P = Array.from({ length: 80 }, (_, k) => person(g, { ...at, who: k })); expect(P.every(p => p.home && p.homeAt)).toBe(true); expect(new Set(P.map(p => p.work)).size).toBeGreaterThan(4); });
  it('carries nothing of who plays', () => { g.state.mayor = 'Nome Segreto'; expect(JSON.stringify(Array.from({ length: 60 }, (_, k) => person(g, { ...at, who: k })))).not.toMatch(/Segreto/); });
  it('stands broken figures', () => { const s = { ...g.state, ages: ['x', NaN], poll: { issues: [null, { id: '__proto__' }, { id: 'jobs', share: 'a' }] }, transport: { shares: { car: NaN } }, unemployment: undefined, approval: 'z' }; for (let k = 0; k < 40; k++) expect(person({ world: w, state: s }, { ...at, who: k }).says).toBeTruthy(); });
  it('has a number for everybody', () => { expect(new Set(Array.from({ length: 500 }, (_, k) => hash(k, 3))).size).toBe(500); });
});

describe('what one hears', () => {
  let w;
  beforeEach(() => { w = { size: 32, water: new Uint8Array(1024), inb: (x, y) => x >= 0 && y >= 0 && x < 32 && y < 32 }; });
  it('is a car on the side where it passes', () => { const R = hears(w, [{ x: 15.4, z: 16, kind: 'car' }], 16, 16, 0), L = hears(w, [{ x: 16.6, z: 16, kind: 'car' }], 16, 16, 0); expect(R.car).toBeGreaterThan(.3); expect(Math.sign(R.carPan)).toBe(-Math.sign(L.carPan)); expect(R.carPan).toBeGreaterThan(0); });
  it('is quieter when it stands still or is far', () => { const near = hears(w, [{ x: 16.5, z: 16, kind: 'bus' }], 16, 16, 0).car; expect(hears(w, [{ x: 16.5, z: 16, kind: 'bus', still: true }], 16, 16, 0).car).toBeLessThan(near / 2); expect(hears(w, [{ x: 24, z: 16, kind: 'bus' }], 16, 16, 0).car).toBe(0); });
  it('is the sea only near the sea, louder on the beach', () => { expect(hears(w, [], 16, 16, 0).sea).toBe(0); for (let y = 0; y < 32; y++) w.water[y * 32 + 20] = WATER.SEA; expect(hears(w, [], 19, 16, 0).sea).toBeGreaterThan(hears(w, [], 14, 16, 0).sea); });
});

describe('the fine drawings', () => {
  it('lie in the same places as the plain ones', () => { for (const k of ['LAYERS', 'FACADE', 'CLOSED', 'TILES', 'STONE', 'RIBBED', 'SOLAR', 'PAVE']) expect(fine[k], k).toBe(plain[k]); });
});

describe('the press', () => {
  let b, press;
  beforeEach(() => { b = new Builder(0); b.box(0, 0, .005, .1, .2, .01, 0xff0000); press = new Press(); });
  it('leaves out the face that leans on the wall', () => { expect(plate(b).i.length).toBe(30); expect(plate(b, true).i.length).toBe(24); expect(plate(b, true).N).toBe(16); });
  it('puts a print where the Builder would have put the shape', () => { const c = new Builder(0); c.push(3, 1, 5, .7); c.box(0, 0, .005, .1, .2, .01, 0xff0000); c.pop(); press.put(plate(b), 3, 1, 5, .7); const g = press.geometry(null, 1); expect([...g.attributes.position.array].map(v => +v.toFixed(4))).toEqual(c.p.map(v => +v.toFixed(4))); expect(g.attributes.aG.array[0]).toBeCloseTo(0, 5); });
  it('grows as much as it must', () => { const q = plate(b); for (let k = 0; k < 900; k++) press.put(q, k, 0, 0); const g = press.geometry(null, 0); expect(g.index.count).toBe(900 * 30); expect(Math.max(...g.index.array)).toBe(900 * 20 - 1); });
  it('is nothing when nothing was printed', () => expect(press.geometry(new Builder(0), 0)).toBe(null));
});
