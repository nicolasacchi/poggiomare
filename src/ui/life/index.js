// The doors of "vita" in the page (docs/VITA.md, 1.8). Each feature has a file here with `install(app)`, called once by registerPanels when the feature is ready; what it gives back says where
// it is reached from. A feature that is not ready is not called: no entry, no window, no key. This file only puts the answers together.
import './life.css';
import { ready } from '../../core/life/index.js';
import * as districts from './districts.js';
import * as heritage from './heritage.js';
import * as lines from './lines.js';
import * as politics from './politics.js';
import * as challenge from './challenge.js';
import * as film from './film.js';
import * as walk from './walk.js';
import * as desk from './desk.js';
import * as care from './care.js';
import * as wear from './wear.js';
import * as times from './times.js';
import * as margins from './margins.js';
import * as legality from './legality.js';
import * as country from './country.js';
import * as vocation from './vocation.js';
const PARTS = { districts, heritage, lines, politics, challenge, film, walk, desk, care, wear, times, margins, legality, country, vocation };
/** Walking changes nothing in the city, so it has its own flag. */
const offered = id => (id === 'walk' ? walk.ready : id === 'care' ? care.usable() : ready(id)); // the window of care is there when one of its four rows is
/**
 * What install(app) may give back, every field optional:
 *   menu      [{ group, id?, title, icon, badge?(), run?(), when?() }]   entries of «Registri»: group is one of 'I conti', 'La città', 'La gente e i numeri', 'La partita'; id opens that window, run does something else
 *   guests    [id]                             windows that a visitor may open
 *   keys      { KeyF: fn }                     shortcuts, by event.code. With shift: 'shift+KeyF', asked before those of the game; the letters alone are all taken. With a visitor in the city too: see app.visiting.
 *   inspect   (x, y, w) => node | null         a section of the window «Ispezione»
 *   founding  (o, redraw) => node | null       a section of «Nuova città»; o.life is kept with the rest of the form
 *   options   o => ({ ... })                   what goes with it to POST region/city
 *   title     () => [{ id, title, small?, run }]buttons of the title page, for who is in
 *   accounts  () => (() => string) | null      a line on top of the accounts («Bilancio»), read again while the window is open
 *   settings  () => node | null                a section of «Calendario», where the choices about a city are
 *   city      game => void                     a town has opened (null: none is open)
 *   escape    () => bool                       something of this feature was open and is now closed
 */
export class Life {
  constructor(app, parts = PARTS, on = offered) {
    this.app = app; this.parts = []; for (const id in parts) if (on(id)) { const p = parts[id].install(app); if (p) this.parts.push(p); }
    app.on('game', g => this.each('city', g)); app.on('title', () => this.each('city', null)); if (app.game) this.each('city', app.game);
  }
  each(name, ...a) { const out = []; for (const p of this.parts) { const r = p[name]?.(...a); if (r) out.push(r); } return out; }
  get(name) { return this.parts.flatMap(p => p[name] || []); }
  /** Entries of a group of the menu, for who is looking. */
  menu(group) { const { visiting } = this.app; return this.get('menu').filter(m => m.group === group && (!m.when || m.when()) && (!visiting || this.guests(m.id))); }
  guests(id) { return !!id && this.get('guests').includes(id); }
  shortcut(e) { const k = (e.shiftKey ? 'shift+' : '') + e.code; for (const p of this.parts) if (p.keys && Object.hasOwn(p.keys, k)) { p.keys[k](); return true; } return false; }
  inspect(x, y, w) { return this.each('inspect', x, y, w); }
  founding(o, redraw) { return this.each('founding', o, redraw); }
  options(o) { return Object.assign({}, ...this.each('options', o)); }
  title() { return this.each('title').flat(); }
  settings() { return this.each('settings'); }
  escape() { return this.parts.some(p => p.escape?.()); }
}
export function life(app) { app.life = new Life(app); if (app.life.parts.length && !app.playing) app.title.menu(); }
