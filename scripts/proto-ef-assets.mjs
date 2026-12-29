// Throwaway: what a town owns that can wear out, against its real budget, traffic and people. Reads saves of long_games.mjs --keep, and demo towns.
// usage: node scripts/proto-ef-assets.mjs <dir of saves> [--demo]
import { readdirSync, readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { buildDemoCity } from '../src/core/demo.js';
import { NET, UNDER, WATER } from '../src/core/constants.js';
import { TOOL_PRICE, LINE_KEEP, BRIDGE } from '../src/core/model.js';
import { defOf } from '../src/core/sim/shared.js';
import { spanAt } from '../src/core/networks.js';

export const CELL = 16;
export function assets(g) {
  const w = g.world, n = w.size, s = g.state, A = g.sim.area, cells = new Map(), spans = new Map(), T = { road: 0, hwy: 0, rail: 0, tram: 0, bike: 0, metro: 0, pipe: 0, cross: 0, bridge: 0, tunnel: 0, civic: 0, civicN: 0, civicAge: 0, plants: 0, keep: 0 };
  const cell = (x, y) => { const k = Math.floor((x - w.ox) / CELL) + '_' + Math.floor((y - w.oy) / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { k, road: 0, pipe: 0, rail: 0, civic: 0, load: 0, cross: 0, people: 0, cars: 0, low: 0, paved: 0, green: 0, land: 0, sea: 0, tiles: [] }); return c; };
  let tr = [];
  for (let y = A.y0; y < A.y1; y++) for (let x = A.x0; x < A.x1; x++) {
    const i = y * n + x, v = w.net[i], u = w.under[i]; if (!v && !u && !w.bld[i]) { if (!w.water[i] && cells.size) { const k = cells.get(Math.floor((x - w.ox) / CELL) + '_' + Math.floor((y - w.oy) / CELL)); if (k) { k.land++; k.green++; } } continue; }
    if (!(v & ~NET.WIRE) && !(u) && !w.bld[i]) continue;
    const c = cell(x, y); c.land++; if (v & (NET.ROAD | NET.HIGHWAY) || w.bld[i]) c.paved++;
    if (v & NET.ROAD) { T.road++; c.road++; c.load += w.traffic[i]; tr.push(w.traffic[i]); c.tiles.push(i); let k = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.inb(x + a, y + b) && w.net[(y + b) * n + x + a] & NET.ROAD) k++; if (k > 2) { T.cross++; c.cross += 1; } }
    if (v & (NET.HIGHWAY | NET.RAMP)) { T.hwy++; c.road += 3; } if (v & NET.RAIL) { T.rail++; c.rail++; } if (v & NET.TRAM) { T.tram++; c.rail++; } if (v & NET.BIKE) T.bike++;
    if (u & UNDER.PIPE) { T.pipe++; c.pipe++; } if (u & UNDER.METRO) { T.metro++; c.rail += 3; }
    if (v & NET.BRIDGE) T.bridge++; if (v & NET.TUNNEL) T.tunnel++;
    if (v & (NET.BRIDGE | NET.TUNNEL) && v & ~(NET.WIRE | NET.BRIDGE | NET.TUNNEL)) { const sp = spanAt(w, x, y); if (sp && !spans.has(sp.tiles[0])) spans.set(sp.tiles[0], { len: sp.tiles.length, tunnel: sp.flag === NET.TUNNEL, net: v, peak: Math.max(...sp.tiles.map(t => w.traffic[t])) }); }
  }
  for (const b of w.buildings.values()) { const d = defOf(b.type); if (!d) continue; const c = cell(b.x, b.y); if (d.g) { c.people += d.sector === 'R' ? b.people || 0 : 0; continue; } if (d.cat === 'power' || b.type === 'g_incin' || d.id[0] === 'z') { T.plants++; continue; } T.civic += d.cost; T.civicN++; T.civicAge += (s.totalDays - (b.builtDay || 0)) / 360 * d.cost; c.civic += d.cost; }
  tr.sort((a, b) => a - b); const q = p => tr[Math.floor((tr.length - 1) * p)] || 0; T.q = [q(.5), q(.9), q(.99)];
  T.keep = T.road * LINE_KEEP.road + T.hwy * LINE_KEEP.highway + T.rail * LINE_KEEP.rail + T.tram * LINE_KEEP.tram + T.metro * LINE_KEEP.metro + T.pipe * LINE_KEEP.pipe;
  T.value = { road: T.road * TOOL_PRICE.road + T.hwy * TOOL_PRICE.highway + T.bike * TOOL_PRICE.bike, pipe: T.pipe * TOOL_PRICE.pipe, rail: T.rail * TOOL_PRICE.rail + T.tram * TOOL_PRICE.tram + T.metro * TOOL_PRICE.metro, spans: (T.bridge * 9 * BRIDGE) + T.tunnel * TOOL_PRICE.tunnel, civic: T.civic };
  return { T, cells, spans };
}
const r = v => Math.round(v);
export function show(name, g) {
  const s = g.state, { T, cells, spans } = assets(g), inc = g.sim.lastIncome, V = T.value, tot = Object.values(V).reduce((a, b) => a + b, 0);
  console.log(`${name.padEnd(34)} pop ${String(s.population).padStart(6)} ent ${r(inc)} usc ${r(g.sim.lastExpense)} cassa ${r(s.funds)} | celle ${cells.size} strade ${T.road} inc ${T.cross} sup ${T.hwy} bin ${T.rail}+${T.tram} metro ${T.metro} tubi ${T.pipe} ponti ${[...spans.values()].filter(q => !q.tunnel).length}/${T.bridge} gall ${T.tunnel} pubblici ${T.civicN} | valori s${r(V.road)} t${r(V.pipe)} b${r(V.rail)} p${r(V.spans)} c${r(V.civic)} = ${r(tot)} (${(tot / inc).toFixed(2)} anni di entrate) tenuta ${r(T.keep)} | traff ${T.q} cong ${s.transport.congestion.toFixed(2)} via ${r(s.transport.avgCommute)}`);
}
if (process.argv[1].endsWith('proto-ef-assets.mjs')) {
  const dir = process.argv[2]; if (dir && dir !== '--demo') for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) show(f, Game.load(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))));
  if (process.argv.includes('--demo')) for (const [size, year, seed] of [['small', 1960, 3], ['medium', 1990, 5], ['large', 2026, 7]]) { const g = Game.create({ size, year, seed }); buildDemoCity(g); show(`demo ${size} ${year}`, g); }
}
