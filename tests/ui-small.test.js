// Small promises of the page: what is said over a film, after an emergency, and a menu that does not move under the finger.
import { describe, it, expect, beforeEach } from 'vitest';
import { overFilm, slowed } from '../src/ui/notices.js';
import { waits } from '../src/ui/title.js';
import { App } from '../src/ui/app.js';
import { TEMPLATES } from '../src/core/newspaper.js';

describe('slips while the film runs', () => {
  let app, shown; const slip = (text, more = {}) => ({ text, ...more });
  beforeEach(() => { shown = []; app = { stage: { id: 'film' }, playing: true, hud: { toast: t => shown.push(t.text) }, canvas: { focus() {} }, emit() {}, toast(t) { App.prototype.toast.call(this, t); } }; globalThis.document ??= { body: { classList: { remove() {} } } }; });
  it('wait for the end, the last two of them', () => { for (const t of ['uno', 'due', 'tre']) app.toast(slip(t)); expect(shown).toEqual([]); App.prototype.leaveStage.call(app); expect(shown).toEqual(['due', 'tre']); });
  it('an alarm is read at once, and so is what the film itself has to say', () => { app.toast(slip('Incendio!', { slot: 'dis-fire' })); app.toast(slip('Locandina salvata.', { slot: 'filmposter' })); expect(shown).toEqual(['Incendio!', 'Locandina salvata.']); });
  it('a newer word on the same matter takes the place of the older', () => { const l = [slip('a', { slot: 'offer' }), slip('b')]; expect(overFilm(l, slip('c', { slot: 'offer' })).later.map(t => t.text)).toEqual(['b', 'c']); });
  it('on the map, or in the street, nothing waits', () => { app.stage = { id: 'walk' }; app.toast(slip('uno')); app.stage = null; app.toast(slip('due')); expect(shown).toEqual(['uno', 'due']); });
});
describe('the calendar after an emergency', () => {
  it('says that it has slowed down, and offers the speed of before', () => { expect(slowed(3, 1, 0)).toMatchObject({ action: 'Torna a «Veloce»' }); expect(slowed(2, 1, 0).action).toMatch(/Normale/); });
  it('nothing while another emergency is on, nor when slow was chosen, nor when it runs again', () => { expect([slowed(3, 1, 1), slowed(1, 1, 0), slowed(undefined, 1, 0), slowed(3, 3, 0), slowed(3, 0, 0)]).toEqual([null, null, null, null, null]); });
});
describe('the menu of the title', () => {
  it('is drawn when the list of the cities is there, so that «Continua» pushes nothing down', () => { expect(waits({ known: false, state: 'asking' })).toBe(true); expect(waits({ known: false, state: 'ready' }, true)).toBe(true); expect(waits({ known: true, state: 'ready' }, true)).toBe(false); });
  it('a list that never came does not lock anybody out', () => { expect(waits({ known: false, state: 'ready' }, false)).toBe(false); expect(waits({ known: false, state: 'away' }, true)).toBe(false); });
});
describe('a flood reads as one', () => {
  it('by its headline alone, because that is all a slip shows', () => { for (const [head] of TEMPLATES.wearFlood) expect(head).toMatch(/acqua|allagat/i); });
});
