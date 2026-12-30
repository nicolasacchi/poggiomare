// Towns with fields for the tests of system I: the systems of the second group are switched on by hand, so that these tests say the same whether or not the system is offered yet.
import { Game } from '../src/core/game.js';
import { laid } from '../src/core/life/index.js';
import * as country from '../src/core/life/country.js';
import { demo } from './land-town.js';
import { plain } from './life-town.js';

/** Switches I on in a city as the desk does, `years` ago. */
export function withFields(g, years = 0) { const s = g.state; if (years) s.totalDays += years * 360; s.country = country.begin(g); s.country.since -= years * 360; s.desk ??= { next: 1 }; (s.desk.since ??= {}).country = s.country.since; laid(g, true); g.sim.policyChanged(); return g; }
export const farmTown = (o = {}, years = 0) => withFields(demo('small', 12, o), years);
export const reopen = (save, frame) => Game.load(structuredClone(save), { frame });
/** Tiles of the layer: [{ i, x, y, crop, age }]. */
export function fields(g) { const w = g.world, out = []; for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) { const i = y * w.size + x, v = w.farm[i]; if (v) out.push({ i, x, y, crop: v & 15, age: v >> 4 }); } return out; }
export const counts = g => { const n = new Array(9).fill(0); for (const f of fields(g)) n[f.crop]++; return n; };
/** The layer by name, whatever the frame: 'x,y' -> value. */
export const named = g => Object.fromEntries(fields(g).map(f => [`${f.x - g.world.ox},${f.y - g.world.oy}`, f.crop | f.age << 4]));
export { plain };
