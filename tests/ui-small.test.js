// Small promises of the page: what is said over a film, after an emergency, and a menu that does not move under the finger.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { overFilm, slowed, slows } from '../src/ui/notices.js';
import { Title } from '../src/ui/title.js';
import { Server } from '../src/ui/server.js';
import { PROTOCOL_VERSION } from '../src/net/protocol.js';
import { CITY_PROTOCOL } from '../src/net/city-protocol.js';
import { App } from '../src/ui/app.js';
import { Hud } from '../src/ui/hud.js';
import { TEMPLATES } from '../src/core/newspaper.js';

describe('slips while the film runs', () => {
  let app, shown; const slip = (text, more = {}) => ({ text, ...more });
  beforeEach(() => { shown = []; app = { stage: { id: 'film' }, playing: true, hud: { toast: t => shown.push(t.text) }, canvas: { focus() {} }, emit() {}, toast(t) { App.prototype.toast.call(this, t); } }; globalThis.document ??= { body: { classList: { add() {}, remove() {} } } }; });
  it('wait for the end, the last two of them', () => { for (const t of ['uno', 'due', 'tre']) app.toast(slip(t)); expect(shown).toEqual([]); App.prototype.leaveStage.call(app); expect(shown).toEqual(['due', 'tre']); });
  it('an alarm is read at once, and so is what the film itself has to say', () => { app.toast(slip('Incendio!', { slot: 'dis-fire', tone: 'bad' })); app.toast(slip('Locandina salvata.', { slot: 'filmposter' })); expect(shown).toEqual(['Incendio!', 'Locandina salvata.']); });
  it('the end of an emergency is no alarm: it waits', () => { app.toast(slip('Emergenza finita: incendio.', { slot: 'dis-fire', tone: 'good' })); expect(shown).toEqual([]); App.prototype.leaveStage.call(app); expect(shown).toEqual(['Emergenza finita: incendio.']); });
  it('what was on screen when it begins is put aside too', () => { app.stage = null; Object.assign(app, { leaveStage() {}, setPhoto() {}, setTool() {}, windows: { closeAll() {} }, palette: { close() {} }, input: { reset() {} } }); app.hud.putAside = () => [slip('uno'), slip('Frana!', { slot: 'dis-slide', tone: 'bad' })]; App.prototype.enter.call(app, { id: 'film' }); expect(shown).toEqual(['Frana!']); App.prototype.leaveStage.call(app); expect(shown).toEqual(['Frana!', 'uno']); });
  it('a note that can wait is not spent on it', () => { const hud = { waiting: [{ key: 'a', text: 'nota', day: 0 }], toasts: { children: [], childElementCount: 0 }, app: { playing: true, stage: { id: 'film' }, windows: {}, game: { state: { totalDays: 1, disasters: [] } } }, toast: t => shown.push(t.text) }; Hud.prototype.next.call(hud); expect(shown).toEqual([]); hud.app.stage = null; Hud.prototype.next.call(hud); expect(shown).toEqual(['nota']); });
  it('a newer word on the same matter takes the place of the older', () => { const l = [slip('a', { slot: 'offer' }), slip('b')]; expect(overFilm(l, slip('c', { slot: 'offer' })).later.map(t => t.text)).toEqual(['b', 'c']); });
  it('on the map, or in the street, nothing waits', () => { app.stage = { id: 'walk' }; app.toast(slip('uno')); app.stage = null; app.toast(slip('due')); expect(shown).toEqual(['uno', 'due']); });
});
describe('the calendar in an emergency', () => {
  it('slows down only if it ran fast, and only for the first alarm', () => { expect([slows(3, 1), slows(2, 1)]).toEqual([true, true]); expect([slows(1, 1), slows(0, 1), slows(undefined, 1), slows(3, 2)]).toEqual([false, false, false, false]); });
  it('says that it has slowed down, and offers the speed of before', () => { expect(slowed(3, 1, 0)).toMatchObject({ action: 'Torna a «Veloce»' }); expect(slowed(2, 1, 0).action).toMatch(/Normale/); });
  it('nothing while another emergency is on, nor when slow was chosen, nor when it runs again', () => { expect([slowed(3, 1, 1), slowed(1, 1, 0), slowed(undefined, 1, 0), slowed(3, 3, 0), slowed(3, 0, 0)]).toEqual([null, null, null, null, null]); });
});
describe('the menu of the title', () => {
  const answer = body => ({ ok: true, status: 200, type: 'basic', json: async () => body }); let routes, title, drawn, server, away;
  /** Enough of a document for the real menu: every node keeps its children and its key. */
  const node = tag => ({ nodeType: 1, tagName: tag, dataset: {}, kids: [], style: {}, classList: { add() {} }, get lastChild() { return this.kids.at(-1); }, append(...k) { this.kids.push(...k); }, appendChild(k) { this.kids.push(k); return k; }, removeChild(k) { this.kids.splice(this.kids.indexOf(k), 1); }, replaceChildren(...k) { this.kids = k; }, setAttribute(k, v) { if (k === 'data-k') this.key = v; }, addEventListener() {}, querySelector() { return null; } });
  const keys = n => (n.key ? [n.key] : []).concat((n.kids || []).flatMap(k => (k && typeof k === 'object' ? keys(k) : [])));
  beforeEach(() => {
    vi.stubGlobal('document', { activeElement: null, createElement: node, createElementNS: (_, t) => node(t), createTextNode: t => t, body: node('body') }); vi.stubGlobal('indexedDB', undefined); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
    away = false; drawn = []; routes = { 'region/me': answer({ v: PROTOCOL_VERSION, city: CITY_PROTOCOL, auth: 'local', you: { id: 'm1', name: 'Anna' } }), 'region/cities': answer({ cities: [{ id: 'c1', name: 'Prova', year: 1950, month: 2, population: 10 }] }) };
    server = new Server({ base: 'http://localhost:1/', fetch: async u => { if (away) throw new TypeError('rete'); return routes[u.replace('http://localhost:1/', '')]; } });
    title = Object.assign(Object.create(Title.prototype), { app: { server, windows: {}, life: { title: () => [] }, ahead: vi.fn() }, nav: node('nav'), old: 0 }); const menu = Title.prototype.menu; title.menu = () => { menu.call(title); const k = keys(title.nav); if (k.includes('new')) drawn.push(k.join()); }; server.subscribe(title.menu);
  });
  afterEach(() => vi.unstubAllGlobals());
  it('comes out once and whole: «Continua» pushes nothing down', async () => { title.menu(); await title.ask(); expect(drawn.length).toBeGreaterThan(0); expect(new Set(drawn).size).toBe(1); expect(drawn[0]).toMatch(/^last,cities,new,/); });
  it('later it shows what it knew while it asks again', async () => { await title.ask(); drawn = []; title.menu(); expect(drawn.length).toBe(1); await title.ask(); expect(new Set(drawn).size).toBe(1); });
  it('a list that never comes does not lock anybody out', async () => { routes['region/cities'] = { ok: false, status: 400, type: 'basic', json: async () => ({ error: { text: 'no' } }) }; await title.ask(); expect(drawn.at(-1)).toMatch(/^new,/); });
  it('nor does a server that is away', async () => { away = true; await title.ask(); expect(drawn).toEqual([]); expect(keys(title.nav)).toContain('again'); });
});
describe('a flood reads as one', () => {
  it('by its headline alone, because that is all a slip shows', () => { for (const [head] of TEMPLATES.wearFlood) expect(head).toMatch(/acqua|allagat/i); });
});
