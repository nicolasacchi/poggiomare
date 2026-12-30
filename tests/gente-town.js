// A town with «Casa e cura» and «Regole e controlli» on, shared by their tests (docs/vita/G-margini.md, H-legalita.md). Built once for a file, then copied.
import { Game } from '../src/core/game.js';
import * as desk from '../src/core/life/desk.js';
import { BUILDINGS } from '../src/core/catalog.js';
import { demo } from './land-town.js';

export const plain = v => JSON.parse(JSON.stringify(v));
let kept; const base = () => (kept ??= plain(demo('small', 12).save()));
/** old: the desk is no longer young, so that anything may be asked. */
export function people(systems = ['margins', 'legality'], { funds = 200000, old = true, ...state } = {}) {
  const g = Game.load(structuredClone(base())); g.state.sandbox = false; g.state.funds = funds; Object.assign(g.state, state); if (old) g.state.totalDays += 3600; desk.founded(g, systems); if (old && g.state.desk) for (const k in g.state.desk.since) g.state.desk.since[k] -= 1000; g.sim.policyChanged(); return g;
}
export const again = (g, frame) => Game.load(plain(g.save()), { frame });
/** Draws a month's generator to its end. */
export const drain = it => { let r; do r = it.next(); while (!r.done); return r.value; };
/** A place where a building fits, beside something that has current: tried for real on a copy of the command, spiral from the middle. */
export function placeFor(g, type) {
  const w = g.world, d = BUILDINGS[type], lit = (x, y) => { for (let j = -1; j <= d.h; j++) for (let i = -1; i <= d.w; i++) if ((j >= 0 && j < d.h || i >= 0 && i < d.w) && w.inb(x + i, y + j) && w.powered[(y + j) * w.size + x + i]) return true; return false; }, cx = (w.x0 + w.x1) >> 1, cy = (w.y0 + w.y1) >> 1; for (let r = 2; r < 60; r++) for (let k = -r; k <= r; k++) for (const [x, y] of [[cx + k, cy - r], [cx + k, cy + r], [cx - r, cy + k], [cx + r, cy + k]]) if (w.inb(x, y) && w.inb(x + d.w - 1, y + d.h - 1) && lit(x, y) && g.preview({ tool: 'b_' + type, x0: x, y0: y, x1: x, y1: y, turn: false }).ok) return { x, y };
  throw new Error(`no place for ${type}`);
}
/** Builds with a command, like a hand; gives back the building. */
export function put(g, type, more = {}) { const { x, y } = placeFor(g, type), r = g.exec({ tool: 'b_' + type, x0: x, y0: y, x1: x, y1: y, turn: false, ...more }); if (!r.ok) throw new Error(r.error); return g.world.buildingAt(x, y); }
/** The same, open at once and lit, whatever the tender. */
export function gift(g, type) { const b = put(g, type), L = g.state.legality; if (b.shut) g.changeBuilding(b, { shut: undefined }); delete b.shut; if (L?.open) L.open = L.open.filter(o => o.id !== b.id); if (L?.works) L.works = L.works.filter(o => o.id !== b.id); g.touchUtilities(); g.runDays(1); return b; }
export const ask = (g, kind, more = {}) => { const d = g.state.desk; d.open = undefined; d.queue = []; d.rest = {}; d.last = -1e6; d.asked = []; desk.put(g.sim, { kind, ...more }); desk.daily(g.sim); return d.open; };
