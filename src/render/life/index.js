// What "vita" adds to the drawn city (docs/VITA.md, 1.9). One object per town, made by the View after everything else; a part exists only when its feature is ready, so without any nothing is
// made, asked or drawn. Walking and the film hold the camera instead: see View.setGuide, and walk.js, film.js.
import { ready } from '../../core/life/index.js';
import * as districts from './districts.js';
import * as heritage from './heritage.js';
import * as lines from './lines.js';
import * as wear from './wear.js';
import * as margins from './margins.js';
import * as country from './country.js';
import * as vocation from './vocation.js';
/** Drawn in this order. */
const PARTS = { districts, heritage, lines, wear, margins, country, vocation };
const none = () => {};
export class Life {
  /** view: with world, game, U, scene, rig, buildings, net, traffic, modern already made. create(view) of a part gives an object with any of the methods used below, or null. */
  constructor(view, parts = PARTS, on = ready) { this.parts = []; for (const id in parts) if (on(id)) { const p = parts[id].create(view); if (p) this.parts.push([id, p]); } }
  call(name, ...a) { for (const [, p] of this.parts) p[name]?.(...a); }
  part(id) { return this.parts.find(p => p[0] === id)?.[1] || null; }
  /** Every picture. st: { speed, year, wind, rain, night, residents, hide }, as Traffic and Modern have it; hide: a data map or the underground is on show. */
  update(dt, rig, st) { if (this.parts.length) this.call('update', dt, rig, st); }
  /** Is something moving that wants the full pace even with the calendar stopped? */
  get busy() { return this.parts.some(([, p]) => p.busy); }
  /** Rectangles of tiles that have changed: { x0, y0, x1, y1 }, ends included. */
  tiles(rects) { this.call('tiles', rects); }
  /** The slot `of` has changed, by a command or by the days. */
  changed(of) { for (const [id, p] of this.parts) (id === of ? p.changed : p.other)?.call(p, of); }
  /** The window of a wide land has moved. */
  trim() { this.call('trim'); }
  dispose() { this.call('dispose'); this.parts = []; this.call = none; }
}
