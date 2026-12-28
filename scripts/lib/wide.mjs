// Towns on wide land, for the benches: the same demo town with nothing but country around it, and towns built over as much of the land as is asked.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { cardOf } from '../../server/card.mjs';
import { Game } from '../../src/core/game.js';
import { buildDemoCity } from '../../src/core/demo.js';
import { BUILDINGS } from '../../src/core/catalog.js';
import { hash2 } from '../../src/core/rng.js';
import { populate, placeNear, attach, wireTo, spine, mend } from '../../src/core/planner.js';

const L = 6; // block pitch, as in the demo town
/**
 * A demo town on 128, opened, with land grown evenly on every side up to `land`, in a frame of `frame` (0: the one the game would choose with this `max`).
 * built: the side of the square that is laid out with streets, lots, services, mains and power plants around the first town; 0 = nothing more than the demo.
 * spread: so many villages a side instead, from corner to corner: the land that costs most for what is on it, because the simulation works on all that lies between them.
 */
export function wideTown({ land = 512, built = 0, spread = 0, max = Math.max(1024, land), frame = 0, seed = 42, year = built || spread ? 2060 : 1998, log = () => {} } = {}) {
  let g = Game.create({ seed, size: 'large', year, sandbox: true }); buildDemoCity(g); g.state.settings.disasters = false; g.state.settings.autoBudget = true; g.runDays(5);
  g = Game.open(g, { max }); if (land > 128) { g = Game.widen(g, frame || Math.max(256, land)); for (let k = 0; g.world.w < land || g.world.h < land; k++) if (!g.horizon.grow(k % 4)) throw new Error(`the land stops at ${g.world.w} x ${g.world.h}`); }
  if (built) fill(g, built, log); if (spread) scatter(g, spread, log); g.clearUndo(); return g;
}
/** Streets, zones, services and buildings over a square, in the middle of the land unless told otherwise, all with ordinary commands. */
function fill(g, side, log) { finish(g, lots(g, side, log), log); }
function lots(g, side, log, c = (g.world.x0 + g.world.x1) >> 1, d = (g.world.y0 + g.world.y1) >> 1) {
  const w = g.world, n = w.size, X0 = c - (side >> 1), Y0 = d - (side >> 1), K = Math.floor((side - 1) / L), run = (tool, x0, y0, x1 = x0, y1 = y0) => g.exec({ tool, x0, y0, x1, y1 }).ok, blocks = []; g.undoMost = 1;
  for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) {
    const X = X0 + a * L, Y = Y0 + b * L; let ok = X > w.x0 && Y > w.y0 && X + L < w.x1 - 1 && Y + L < w.y1 - 1, lo = 99, hi = 0;
    for (let y = Y; ok && y <= Y + L; y++) for (let x = X; x <= X + L; x++) { const i = y * n + x; if (w.water[i] || w.bld[i] || w.zone[i] || w.net[i] && !(w.own?.[i])) { ok = false; break; } lo = Math.min(lo, w.minH(x, y)); hi = Math.max(hi, w.maxH(x, y)); } if (ok && hi - lo <= 4) blocks.push({ X, Y, a, b, h: hash2(a, b, 31) });
  }
  for (const { X, Y } of blocks) { run('road', X, Y, X + L, Y); run('road', X, Y, X, Y + L); run('road', X + L, Y, X + L, Y + L); run('road', X, Y + L, X + L, Y + L); } log('streets');
  blocks.forEach((q, k) => {
    const { X, Y, h } = q, near = (q.a >> 3) * 7 + (q.b >> 3) * 13, kind = near % 5 === 0 ? (h > .4 ? 'z_ih' : 'z_il') : near % 5 === 1 && h > .4 ? (h > .7 ? 'z_ch' : 'z_cl') : h > .3 ? 'z_rh' : 'z_rl';
    const has = k % 90 === 0 ? 'pp_fusion' : { 3: 's_police', 9: 's_fire', 15: 's_school', 22: 's_hospital', 30: 'p_big', 41: 'g_incin', 50: 's_college', 57: 'g_recycle', 64: 't_bus', 72: 's_school' }[k % 80]; if (has) run('b_' + has, X + 1, Y + 1);
    run(kind, X + 1, Y + 1, X + L - 1, Y + L - 1); if (has) spine(g, X, Y, L); run('wire', X + L, Y + 3); run('wire', X + 3, Y + L); run('pipe', X, Y + 3, X + L, Y + 3); if (q.a % 8 === 0) run('pipe', X + 3, Y, X + 3, Y + L);
  }); log('lots');
  populate(g, { share: .93, level: 3, x0: X0, y0: Y0, x1: X0 + side, y1: Y0 + side }); log('people');
  return blocks.filter((_, k) => k % 40 === 0);
}
/** Water, the last wires and a first life, once for everything that has been laid. */
function finish(g, spots, log) {
  g.sim.recomputeUtilities(); for (const { X, Y } of spots) { const at = placeNear(g, 'w_desal', X, Y, 60, { access: false, gap: 5 }); if (at) attach(g, at); } log('water');
  mend(g, 60); g.sim.prime(); log('lived in');
}
/** k x k villages of 64 tiles a side over the whole land, the first and the last near its corners. */
export function scatter(g, k, log = () => {}) { const w = g.world, at = (a, b, i) => Math.round(a + 56 + (b - a - 112) * i / (k - 1)), spots = []; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) if (i * 2 !== k - 1 || j * 2 !== k - 1) spots.push(...lots(g, 64, () => {}, at(w.x0, w.x1, i), at(w.y0, w.y1, j))); log('villages'); finish(g, spots, log); }
/** The gzip of its save and its card. dir: where to keep them, so that several benches build each town once. */
export function packedTown(o, dir) {
  const file = dir && join(dir, `${o.land}-${o.spread ? 'x' + o.spread : o.built || 0}-${o.frame || 0}.json`); if (file && existsSync(file)) { const q = JSON.parse(readFileSync(file, 'utf8')); return { gz: Buffer.from(q.gz, 'base64'), card: q.card }; }
  const g = wideTown(o), r = { gz: gzipSync(JSON.stringify(g.save())), card: cardOf(g) }; if (file) writeFileSync(file, JSON.stringify({ gz: r.gz.toString('base64'), card: r.card })); return r;
}
export const about = g => ({ frame: g.world.size, land: [g.world.w, g.world.h], area: [g.sim.area.x1 - g.sim.area.x0, g.sim.area.y1 - g.sim.area.y0], people: g.state.population, buildings: g.world.buildings.size, dark: [...g.world.buildings.values()].filter(b => !b.powered && BUILDINGS[b.type]?.power < 0).length });
