// Developer bench of the contemporary town: /render_modern.html?mode=show|city&year=2035&ev=.6&quality=high (drag pan, right drag orbit, wheel zoom)
// show = every new building and vehicle on a lawn; city = the demo town with the new buildings in it. Serve it with scripts/render_modern_server.mjs.
import { View } from '../index.js';
import { Game } from '../../core/game.js';
import { buildDemoCity } from '../../core/demo.js';
import { BUILDINGS, OVERLAYS } from '../../core/catalog.js';
import { NET, WATER } from '../../core/constants.js';
import { MODERN_SIZES, MODERN_COAST } from './buildings.js';
import { MODERN_MOVE } from './vehicles.js';
import { PROPS } from './props.js';
const q = new URLSearchParams(location.search), mode = q.get('mode') || 'show', year = +(q.get('year') || 2035), ev = q.has('ev') ? +q.get('ev') : undefined;
const real = q.get('real') === '1' ? await import('../../core/modern/attach.js') : null; real?.registerModern(); // the true simulation instead of a made up state
for (const id in MODERN_SIZES) BUILDINGS[id] ??= { id, name: id, cat: 'tech', w: MODERN_SIZES[id][0], h: MODERN_SIZES[id][1], cost: 0, upkeep: 0, power: 0, water: 0, pollution: 0, landValue: 0, year: 1900, jobs: 0, desc: '', ...(MODERN_COAST.includes(id) ? { terrain: 'coast' } : {}) }; // until the catalogue knows them
import { MODERN_LEGENDS } from './overlay.js';
for (const id in MODERN_LEGENDS) OVERLAYS[id] ??= { id, name: MODERN_LEGENDS[id].name };
const g = Game.create({ seed: +(q.get('seed') || 3), size: q.get('size') || (mode === 'show' ? 'small' : 'medium'), year, difficulty: 'easy', sandbox: true, terrain: mode === 'show' ? { hills: 0, water: .3, trees: 0, coast: 'E', river: 0 } : { hills: .5, water: .4, trees: .5, river: 1, coast: q.get('coast') || 'E' } }), w = g.world, n = w.size, spots = {};
g.state.settings.disasters = false;
const touches = (x, y, W, H) => { for (let j = y - 1; j <= y + H; j++) for (let i = x - 1; i <= x + W; i++) if (w.inb(i, j) && w.water[j * n + i] === WATER.SEA) return true; return false; };
const free = (x, y, W, H) => { for (let j = y; j < y + H; j++) for (let i = x; i < x + W; i++) if (!w.inb(i, j) || w.water[j * n + i] || w.bld[j * n + i] || w.net[j * n + i] & ~NET.WIRE) return false; return true; };
if (mode === 'show') {
  w.height.forEach((_, i) => { const x = i % (n + 1); w.height[i] = x < 40 ? 5 : 4; }); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; w.water[i] = x >= 41 ? WATER.SEA : 0; w.trees[i] = 0; if (x >= 41) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) w.height[(y + b) * (n + 1) + x + a] = Math.max(0, 4 - Math.min(3, x + a - 41)); }
  let x = 4, y = 5; for (const id in MODERN_SIZES) { const [W, H] = MODERN_SIZES[id]; if (MODERN_COAST.includes(id)) continue; if (x + W > 36) { x = 4; y += 7; } spots[id] = [x, y, W, H]; x += W + 2; }
  for (let r = 0; r < 4; r++) g.exec({ tool: 'road', x0: 2, y0: 9 + r * 7, x1: 37, y1: 9 + r * 7 }); g.exec({ tool: 'road', x0: 2, y0: 9, x1: 2, y1: 30 }); g.exec({ tool: 'road', x0: 37, y0: 9, x1: 37, y1: 30 });
  for (const id in spots) { const s = spots[id]; s[1] = s[1] + 4 - s[3]; g.addBuilding(id, s[0], s[1], { free: true }); }
  let k = 0; for (const id of MODERN_COAST) { const H = MODERN_SIZES[id][1]; for (let j = 6 + k * 9; j < n - 4; j++) { const b = g.addBuilding(id, 41 - H, j, { free: true, turn: true }) || g.addBuilding(id, 40 - H, j, { free: true, turn: true }); if (b) { spots[id] = [b.x, b.y, b.w, b.h]; k++; break; } } }
} else {
  const info = buildDemoCity(g); window.__info = info; const c = info.centre || { x: n / 2, y: n / 2 }, take = (id, x, y) => { const D = BUILDINGS[id]; for (let j = y; j < y + D.h; j++) for (let i = x; i < x + D.w; i++) { const b = w.buildingAt(i, j); if (b) g.removeBuilding(b.id); w.trees[j * n + i] = 0; } return g.addBuilding(id, x, y, { free: true }); };
  if (q.get('new') !== '0') for (const id of Object.keys(MODERN_SIZES)) { // beside a street, on grown lots, in a widening spiral around the centre
    const [W, H] = MODERN_SIZES[id], sea = MODERN_COAST.includes(id); let best = null, bd = 1e9; const all = []; const inside = (x, y) => { for (let j = y; j < y + H; j++) for (let i = x; i < x + W; i++) { if (!w.inb(i, j)) return false; const m = j * n + i, b = w.bld[m] && w.buildings.get(w.bld[m]); if (w.water[m] || w.net[m] & ~NET.WIRE || b && !/^[RCI][LH]_/.test(b.type) || !sea && (w.maxH(i, j) !== w.maxH(x, y) || w.minH(i, j) !== w.maxH(x, y))) return false; } return true; };
    for (let y = 2; y < n - H - 2; y++) for (let x = 2; x < n - W - 2; x++) { const d = Math.hypot(x - c.x, y - c.y); if (!sea && d >= bd || !inside(x, y) || sea && !touches(x, y, W, H)) continue; let road = sea; for (let i = x; i < x + W && !road; i++) road = !!(w.net[(y + H) * n + i] & NET.ROAD); if (sea) all.push([x, y, d]); else if (road) { best = [x, y]; bd = d; } }
    if (sea) { for (const [x, y] of all.sort((a, b) => a[2] - b[2])) { const b = take(id, x, y); if (b) { spots[id] = [b.x, b.y, b.w, b.h]; break; } } continue; }
    if (best) { const b = take(id, ...best); if (b) spots[id] = [b.x, b.y, b.w, b.h]; }
  }
  g.sim.prime?.();
}
if (real) real.attach(g); else if (ev !== undefined || !g.state.modern) g.state.modern = { ...(g.state.modern || {}), version: 1, evShare: ev ?? .5, ebusShare: ev ?? .5, chargeCover: ev ?? .5, roofSolar: +(q.get('sun') ?? .5), heatPumps: .5, autoShare: +(q.get('auto') ?? .2), parcels: { perDay: 4000, vans: 40, lockers: .3 }, digital: { load: 1, capacity: 2, outage: 0 } };
g.setSpeed(+(q.get('speed') ?? 1));
if (mode === 'show') for (const b of w.buildings.values()) b.powered = b.watered = true;
const el = document.getElementById('c'), v = new View(el, g, { quality: q.get('quality') || 'high' }); Object.assign(window, { __game: g, __view: v, __spots: spots, __run: true, __move: Object.keys(MODERN_MOVE), __props: Object.keys(PROPS) });
/** Lines the vehicles up on the lawn around (x, y). */
window.__fleet = (x, y, list = window.__move, step = .42, cols = 9, yaw = .6) => { const T = [0xf7f5ef, 0xc4452f, 0x3aa39b, 0xe0b45a, 0x5a7f8c, 0xc4694a, 0xa9cfc4]; return list.map((k, i) => { const id = v.movers.get(k, T[i % 7]); v.movers.set(id, x + (i % cols) * step, v.groundY(x, y) + .02, y + (i / cols | 0) * step * 1.25, yaw); return id; }); };
/** One of each small thing, on the lawn: takes over a square of the drawing. */
window.__shelf = (x, y, list = window.__props.concat(['v:car', 'v:ehatch']), step = .55, cols = 9) => { const d = v.modern.details, c = (y >> 3) * d.nc + (x >> 3); v.modern.check = () => false; d.begin(); list.forEach((k, i) => { const far = /^sea/.test(k); if (far) return; d.put(k, x + (i % cols) * step, v.groundY(x, y) + .02, y + (i / cols | 0) * step, .5, 1, /awning|cafe|kiosk|walker|couple|dog|pram|jog|bik|kick|planter|laundry|cistern|v:|taxi|crates|rack$|posters/.test(k) ? [0xc4452f, 0x3aa39b, 0xe3b64a, 0x5f86a8][i % 4] : 1, .1, .1); }); d.end(c); };
let l = performance.now(); const loop = t => { const d = t - l; l = t; if (window.__run) { if (mode !== 'show') g.update(d); v.update(d); } const s = v.stats(); document.getElementById('s').textContent = `${s.fps} fps  ${s.drawCalls} dc  ${(s.triangles / 1e6).toFixed(2)}M tri  ${s.quality}`; requestAnimationFrame(loop); }; requestAnimationFrame(loop); addEventListener('resize', () => v.resize());
let p = null; el.addEventListener('pointerdown', e => { p = e; }); el.addEventListener('pointermove', e => { if (!p) return; const x = e.clientX - p.clientX, y = e.clientY - p.clientY; p.buttons & 2 ? (v.rotateBy(x * .006), v.tiltBy(y * .004)) : v.pan(x, y); p = e; }); addEventListener('pointerup', () => { p = null; }); el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('wheel', e => { e.preventDefault(); v.zoomBy(Math.exp(-e.deltaY * .0014), e.clientX, e.clientY); }, { passive: false });
v.ready.then(() => { window.__ready = true; });
