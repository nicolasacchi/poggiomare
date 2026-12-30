// A small studio for the tests of the film of a city (docs/VITA.md, 7).
import { Game } from '../src/core/game.js';
import * as F from '../src/core/life/film.js';
import * as C from '../src/core/life/film-codec.js';

export const whole = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
/** A camera on a city: shoot() adds a record, open() is the city opened again. */
export class Studio {
  constructor(g) { this.g = g; this.frames = []; this.last = undefined; }
  shoot(heads = []) { const r = whole(F.record(this.g, this.last, heads)); this.last = r.last; this.frames.push({ day: this.g.state.totalDays, whole: r.whole, bytes: r.bytes }); return r; }
  /* as the server does it: straight into the frame it will be opened in */ open() { this.g = Game.open(Game.load(JSON.parse(JSON.stringify(this.g.save())), { max: 512 }), { max: 512 }); this.last = undefined; }
  /** One strip more on this side, in a wider frame if there is no room. */
  grow(side) { if (!this.g.horizon.grow(side)) { this.g = Game.widen(this.g, this.g.world.size + 128); return this.g.horizon.grow(side); } return true; }
}
/** How many tiles, corners and districts of the last picture of a film are not those of the city. */
export function wrong(frames, g) {
  const a = F.reel(frames).seek(9e9), p = F.reel([{ day: g.state.totalDays, whole: true, bytes: F.picture(g) }]).seek(9e9), w = g.world, n = w.size; let bad = a.w !== w.w || a.h !== w.h ? 1 : 0; const B = a.box;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const j = (y + p.y0 - B.y0) * B.w + x + p.x0 - B.x0; if (p.tiles[y * p.w + x] !== a.tiles[j] || (w.district?.[(y + w.y0) * n + x + w.x0] ?? 0) !== (a.district?.[j] ?? 0)) bad++; }
  for (let y = 0; y <= p.h; y++) for (let x = 0; x <= p.w; x++) if (w.height[(y + w.y0) * (n + 1) + x + w.x0] !== a.ground[(y + p.y0 - B.y0) * (B.w + 1) + x + p.x0 - B.x0]) bad++;
  return bad;
}
export const sameState = (a, b) => { const p = a.seek(9e9), q = b.seek(9e9); return Buffer.compare(Buffer.from(p.tiles.buffer), Buffer.from(q.tiles.buffer)) === 0 && Buffer.compare(Buffer.from(p.ground), Buffer.from(q.ground)) === 0; };
/** A record by hand: tiles [[skip, run, code], ...]. */
export function handmade({ day = 1, flags = C.WHOLE, x0 = 0, y0 = 0, w = 8, h = 8, people = 0, heads = [], tail = [] } = {}, tiles = [[0, 64, 1]]) { const o = new C.Out(); C.head(o, { flags, day, year: 1900 + (day / 360 | 0), month: 0, people, x0, y0, w, h, sea: 4, heads }); for (const [s, r, v] of tiles) { o.int(s); o.int(r); o.u16(v); } o.int(0); o.int(0); for (const b of tail) o.u8(b); return { day, whole: !!(flags & C.WHOLE), bytes: o.end() }; }
export const dice = n => () => (n = n * 16807 % 2147483647) / 2147483647;
