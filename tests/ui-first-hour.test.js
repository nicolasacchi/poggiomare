// What a first hour of play found, held without a browser: the space bar, a new city that waits, the guide taken up again, all the rubble in one go.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { App } from '../src/ui/app.js';
import { Input } from '../src/ui/input.js';
import { Tutorial } from '../src/ui/tutorial.js';
import { TOOLS } from '../src/core/catalog.js';
import { HAZ, NET } from '../src/core/constants.js';
import { Game } from '../src/core/game.js';

let classes, app;
/** The methods of the page over a page of nothing: only what a test looks at is real. */
const page = own => Object.defineProperties(Object.create(App.prototype), Object.getOwnPropertyDescriptors(own));
beforeEach(() => { classes = new Set(); vi.stubGlobal('document', { hidden: false, body: { classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c), toggle() {} }, style: { setProperty() {}, removeProperty() {} } }, querySelectorAll: () => [] }); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} }); });
afterEach(() => vi.unstubAllGlobals());

describe('the space bar', () => {
  let speeds, button, press;
  beforeEach(() => {
    speeds = []; app = page({ playing: true, windows: { modal: null }, speed: 3, lastSpeed: 3, setSpeed: n => speeds.push(n), life: null, editing: false, visiting: null, input: {}, overlay: 'none' });
    button = { blurred: 0, inside: '#city', matches: () => false, closest(sel) { return sel.split(',').some(q => q === 'button' || q === this.inside) ? this : null; }, blur() { this.blurred++; } };
    press = () => { const e = { key: ' ', code: 'Space', target: button, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; Input.prototype.key.call({ app, keys: new Set(), el: {} }, e); return e; };
  });
  it('stops the clock even when «Veloce» has just been pressed with the mouse', () => { const e = press(); expect(speeds).toEqual([0]); expect(button.blurred).toBe(1); expect(e.defaultPrevented).toBe(true); });
  it('and starts it again at the speed of before', () => { Object.defineProperty(app, 'speed', { value: 0 }); press(); expect(speeds).toEqual([3]); });
  it('is left to the button for who moves with the keyboard', () => { classes.add('kbd'); press(); expect(button.blurred).toBe(0); expect(speeds).toEqual([]); });
  it('is left to the buttons of a window', () => { button.inside = '.win'; press(); expect(button.blurred).toBe(0); expect(speeds).toEqual([]); });
});

describe('a city that opens', () => {
  let game, asked, open;
  beforeEach(() => {
    asked = []; game = { ready: Promise.resolve(true), you: { mayor: true }, state: { name: 'Prova', editor: false }, on: () => () => {}, setSpeed: n => asked.push(n), visible() {}, close() {} };
    app = page({ server: { card: () => null, line: '' }, loader: { open() {}, close() {}, set() {}, fixed() {}, step: async () => {} }, windows: { load: async () => {}, rest: async () => {} }, hud: { paint() {} }, engine: async () => ({ RemoteGame: function () { return game; } }), attach() { this.game = game; }, draw: async () => {}, lookAgain() {}, greet() {}, emit() {}, playing: false, game: null, city: null, title: { show() {}, ask() {} }, toast() {}, setPlaying() {} }); open = more => app.open('c1', more);
  });
  it('for the first time waits for its mayor, before it is drawn', async () => { app.attach = () => asked.push('drawn'); await open({ fresh: true }); expect(asked).toEqual([0, 'drawn']); });
  it('later goes on as it was', async () => { await open(); expect(asked).toEqual([]); });
  it('is not touched by a guest, nor while the land is being shaped', async () => { game.you = null; await open({ fresh: true }); game.you = { mayor: true }; game.state.editor = {}; app.city = null; await open({ fresh: true }); expect(asked).toEqual([]); });
});

describe('the guide left half way', () => {
  let said, back, g;
  beforeEach(() => { said = []; back = []; g = { state: { name: 'Prova', totalDays: 40, scenario: null }, people: { clock: { speed: 0 } } }; app = page({ game: { you: { mayor: true } }, city: 'c1', settings: { tutorialDone: false, guide: 'c1' }, editing: false, visiting: null, tutorial: { el: null }, toast: t => said.push(t), guide: v => back.push(v), windows: { show() {} } }); });
  it('is offered again in the same city, and taken up where it was', () => { app.greet(g, false, false); expect(said[0]).toMatchObject({ action: 'Riprendi' }); said[0].onAction(); expect(back).toEqual([true]); });
  it('not in another city, nor when it is over', () => { app.settings.guide = 'c2'; app.greet(g, false, false); app.settings = { tutorialDone: true, guide: 'c1' }; app.greet(g, false, false); expect(said.map(t => t.action)).toEqual(['Avvia', 'Avvia']); });
  it('a city that opens with its guide says nothing over it', () => { app.tutorial.el = {}; app.greet(g, true, true); expect(said).toEqual([]); });
});
describe('taking the guide up again', () => {
  let guide, start; const ids = () => guide.steps.map(s => s.id);
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }); const node = () => ({ append() {}, remove() {}, setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, style: { setProperty() {} }, dataset: {}, appendChild() {} }); document.createElement = document.createElementNS = node; document.createTextNode = node;
    app = { on() {}, ui: node(), city: 'c1', settings: { tutorialDone: false }, set(k, v) { this.settings[k] = v; }, game: Game.create({ seed: 42, size: 'small', year: 1950 }), view: null }; guide = new Tutorial(app); guide.render = () => {}; start = again => guide.start(again);
  });
  it('looking around is asked once only', () => { start(); expect(ids()[0]).toBe('camera'); start(true); expect(ids()).not.toContain('camera'); expect(ids().length).toBeGreaterThan(3); });
  describe('the tool it lights up in an open drawer', () => {
    let lit;
    const tool = id => { const on = new Set(); return { dataset: { tool: id }, on, classList: { contains: c => on.has(c), toggle: (c, v) => (v ? on.add(c) : on.delete(c)) } }; };
    beforeEach(() => { const L = ['b_pp_oil', 'wire'].map(tool); app.palette = { drawer: { querySelectorAll: () => L } }; lit = () => L.filter(b => b.on.has('pulse')).map(b => b.dataset.tool); guide.steps = [{ id: 'power', tools: c => [c.plants ? 'wire' : 'b_pp_oil'], prog: () => 0 }]; guide.step = 0; guide.say = { textContent: '' }; guide.now = {}; guide.show = {}; guide.bar = { firstChild: { style: {} } }; });
    it('follows what is missing now: the plant, then the wire', () => { guide.paint({ plants: 0 }); expect(lit()).toEqual(['b_pp_oil']); guide.paint({ plants: 1 }); expect(lit()).toEqual(['wire']); });
  });
  it('the city it belongs to is remembered', () => { start(); expect(app.settings.guide).toBe('c1'); });
});

describe('all the rubble in one go', () => {
  let ran, asked, game;
  beforeEach(() => {
    ran = []; asked = []; game = Game.open(Game.create({ seed: 42, size: 'small', year: 1950 })); /* a land that can grow does not begin at 0, 0 */ const w = game.world; let n = 0; for (let y = w.y0; y < w.y1 && n < 5; y++) for (let x = w.x0; x < w.x1 && n < 5; x++) { const i = w.idx(x, y); if (!w.water[i] && !w.bld[i] && !(w.net[i] & NET.ROAD)) { w.hazard[i] = HAZ.RUBBLE; n++; } }
    app = page({ game, guest: () => false, toast: t => asked.push(t.text), windows: { confirm: async q => { asked.push(q.text); return true; } }, palette: { close() {} }, run: c => { ran.push(c); return game.exec(c).ok; } });
  });
  it('asks once, with the price, for a place that is inside the land', async () => { expect(await app.clearRubble()).toBe(true); expect(asked).toEqual([expect.stringMatching(/^5 caselle, ƒ/)]); expect(ran[0].tool).toBe(TOOLS.rubble.id); expect(game.world.inb(ran[0].x0, ran[0].y0)).toBe(true); expect(app.heaps()).toBe(0); });
  it('says so when there is none', async () => { game.world.hazard.fill(0); expect(await app.clearRubble()).toBe(false); expect(asked).toEqual(['In città non ci sono macerie.']); expect(ran).toEqual([]); });
});
