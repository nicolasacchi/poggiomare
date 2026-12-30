// I - What a month of feast looks like: where the stalls, the lamps, the stage and the people stand, and which boats are out (docs/vita/I-campagna.md, 12). No three.js: positions only, for the mesh of country.js.
// The market is in the place that the days have chosen (`places` in country-town.js): the fairground, the arena, the square, or the street of the oldest shops. Everything comes from the slot and from the land, nothing from chance.
import { NET, WATER, HEIGHT_SCALE as HS } from '../../core/constants.js';
import * as town from '../../core/life/country-town.js';
import { straight } from '../modern/place.js';
import { h2 } from '../modern/state.js';
const PI = Math.PI, CLOTHS = [0xc8452f, 0x3aa39b, 0xefb93c, 0x4a6f95, 0xd9775a, 0x7a9a5c], WARES = { semi: [0, 2], concerti: [1, 2], vendemmia: [0, 1], olio: [1, 1], luci: [2, 1], polena: [0, 1, 2] };
const step = v => (v < 300 ? 0 : v < 1200 ? 1 : v < 4000 ? 2 : v < 12000 ? 3 : 4);

/** What is to be seen now: { stamp: changes when the scene does, big, make(): list of things for Details.put }. */
export function scene(view) {
  const { game, world: w } = view, s = game.state, c = s.country, p = town.places(w), E = c.event, on = E?.phase === 'on', date = town.dateOf(s), what = on ? 'event' : date?.id || '', size = what ? 1 + step(c.crowd || 0) : 0, big = on || !!date?.big, match = p.pitch > 0 && s.population >= town.T.team && town.playing(s), boats = Math.min(12, Math.ceil((c.sea?.boats || 0) / 2)), at = p.at;
  const stamp = [what, at && what ? at.id : '', size, match ? 1 : 0, boats, view.calm ? 1 : 0, p.landing, p.marina, w.x1 - w.x0, w.y1 - w.y0].join('|');
  return { stamp, big, make: () => { const out = []; if (what && at) feast(view, at, { what, size, big, on }, out); if (match) home(view, out); if (boats) fleet(view, boats, at, out); return out; } };
}

const spot = (view, b) => { const it = view.buildings?.items.get(b.id); return { cx: b.x + b.w / 2, cz: b.y + b.h / 2, y: it ? it.y + .02 : view.world.elevation(b.x + b.w / 2, b.y + b.h / 2), rot: it?.rot || 0 }; };
/** Streets around a lot, the nearest first: tiles where the road runs straight, and which way. */
function streets(w, b, reach) {
  const L = []; for (let y = b.y - reach; y < b.y + b.h + reach; y++) for (let x = b.x - reach; x < b.x + b.w + reach; x++) { const a = straight(w, x, y); if (!a || w.maxH(x, y) !== w.minH(x, y)) continue; const dx = Math.max(b.x - x, 0, x - b.x - b.w + 1), dy = Math.max(b.y - y, 0, y - b.y - b.h + 1); L.push({ x, y, a, d: dx + dy + .4 * h2(x - w.ox, y - w.oy, 231) }); } return L.sort((p, q) => p.d - q.d);
}
function feast(view, b, { what, size, big, on }, out) {
  const w = view.world, { cx, cz, y, rot } = spot(view, b), cos = Math.cos(rot), sin = Math.sin(rot), key = b.id * 7, ground = (x, z) => view.net.surfaceY(x, z) + .013, put = (k, x, z, yaw, s = 1, p = 0, q = 0, r = 0) => out.push([k, cx + x * cos + z * sin, y, cz - x * sin + z * cos, rot + yaw, s, p, q, r]), out3 = (k, x, z, yaw, s = 1, p = 0, q = 0, r = 0) => out.push([k, x, ground(x, z), z, yaw, s, p, q, r]);
  const ware = WARES[what] || [0, 1, 2], lamp = big || what === 'luci' ? 'c_filone' : 'c_filo', stalls = Math.min(20, 5 + size * 3), people = Math.min(26, 3 + size * 5), stage = on || big || what === 'concerti'; let n = 0, g = 0; const cloth = i => CLOTHS[(i * 5 + key) % 6], good = i => 'c_banco' + ware[i % ware.length], group = (x, z) => { if (g < people) put('c_gruppo' + g++ % 3, x, z, h2(g, key, 241) * 6.28); };
  const free = view.calm ? 0 : .25; /* dancers turn; with reduced motion they stand */
  if (b.type === 'k_fair') { // a meadow of three tiles by three with a platform in the middle
    for (const [x, z, t] of [[-1.05, -1.2, 0], [-.55, -1.2, 0], [.55, -1.2, 0], [1.05, -1.2, 0], [-1.22, -.62, PI / 2], [-1.22, -.10, PI / 2], [-1.22, .42, PI / 2], [1.22, -.62, -PI / 2], [1.22, -.10, -PI / 2], [1.22, .42, -PI / 2], [-1.05, 1.22, PI], [-.60, 1.22, PI], [.60, 1.22, PI], [1.05, 1.22, PI]]) if (n < stalls) put(good(n), x, z, t, 1, cloth(n++));
    for (let k = 0; k < 8; k++) if (k % 2 || size > 2) { const t = k * PI / 4; for (const r of [.5, 1.12]) if (r < 1 || k % 2 && big) put(lamp, Math.cos(t) * r * 1.02, Math.sin(t) * r * 1.02, -t); }
    if (stage) put('c_palco', 0, -.70, 0, 1.05); if (big && !on) put('c_polena', 0, .74, 0, 1.15); for (const [x, z] of [[-.7, .75], [.72, .72], [-.62, -.62], [.66, -.6], [.3, .5], [-.34, .52], [0, 1.02], [-.86, .1], [.88, .06], [-.3, -.8], [.34, -.82], [-.92, -.86]]) group(x, z);
    if (stage) for (const [x, z] of [[-.2, .32], [.18, .40], [.44, .24], [-.46, .22]]) put('c_ballo', x, z, h2(n, key + x * 99 | 0, 243) * 6.28, 1, 1.2 * (free && 1), h2(n, key + z * 99 | 0, 244), .028);
  } else if (b.type === 'p_plaza') { // the fountain is in the middle, the trees at the corners
    for (const [x, z, t] of [[-.42, -.86, 0], [.10, -.86, 0], [.46, -.86, 0], [-.44, .86, PI], [0, .86, PI], [.46, .86, PI], [-.88, .42, PI / 2], [.88, -.42, -PI / 2], [.88, .42, -PI / 2]]) if (n < stalls) put(good(n), x, z, t, 1, cloth(n++));
    for (const s of [-1, 1]) for (const q of [-.5, .5]) { put(lamp, q, s * .96, 0); put(lamp, s * .96, q, PI / 2); } if (big && !on) put('c_polena', 0, .60, PI / 2, .9); for (const [x, z] of [[-.55, .2], [.52, .16], [-.2, -.56], [.3, -.55], [-.5, -.3], [.5, -.2], [.32, .56], [-.36, .55]]) group(x, z);
  }
  else if (b.type === 'p_arena') { // the bowl fills the lot: the market stands along its two long sides
    for (const [x, s] of [[1.05, 1], [-1.05, 1], [1.5, 1], [-1.5, 1], [1.05, -1], [-1.05, -1], [1.5, -1], [-1.5, -1], [.55, -1], [-.55, -1], [1.95, 1], [-1.95, 1]]) if (n < stalls) put(good(n), x, s * 1.80, s > 0 ? PI : 0, 1, cloth(n++)); for (const x of [-2, -1, 0, 1, 2]) for (const s of [-1, 1]) put(lamp, x, s * 1.95, 0);
    for (const [x, z] of [[-.7, 1.84], [.72, 1.9], [-2.1, 1.3], [2.12, 1.25], [-.1, -1.85], [2.1, -1.3], [-2.05, -1.35], [-1.28, 1.62], [1.3, 1.6]]) group(x, z); if (big && !on) put('c_polena', .1, 2.12, PI / 2, 1);
  }
  if (big) { const X = b.w / 2 - .08, Z = b.h / 2 - .08; for (const [x, z] of [[-X, -Z], [X, -Z], [X, Z], [-X, Z], [0, -Z], [0, Z], [-X, 0], [X, 0]]) put('c_stendardo', Math.abs(Math.sin(rot)) > .5 ? z : x, Math.abs(Math.sin(rot)) > .5 ? x : z, h2(x * 9 | 0, z * 9 | 0, 250) * 6.28, 1.1, free * 3, h2(x * 9 | 0, z * 9 | 0, 245), .35); }
  // the streets around: stalls on the pavement, lamps from one side to the other, people going to and fro
  const S = streets(w, b, big ? 6 : 4), most = big ? 14 : 4 + size * 2; let k = 0; for (const { x, y: z, a } of S) {
    if (k++ >= most) break; const X = x - w.ox, Z = z - w.oy, r = j => h2(X, Z, j), put2 = (kind, t, o, turn, s, p, q, l) => (a === 1 ? out3(kind, x + .5 + o, z + t, turn, s, p, q, l) : out3(kind, x + t, z + .5 + o, turn, s, p, q, l));
    if (k % 2 || big) out3(lamp, x + .5, z + .5, a === 1 ? 0 : PI / 2); for (const e of [-1, 1]) { const yaw = a === 1 ? -e * PI / 2 : e > 0 ? PI : 0; if (n < stalls && r(232 + e) < .7) put2(good(n), .27, e * .405, yaw, .92, cloth(n++)); if (n < stalls && r(235 + e) < .45) put2(good(n), .74, e * .405, yaw, .92, cloth(n++)); }
    if (g < people) { g++; put2('c_gruppo' + g % 3, .5, (r(238) < .5 ? -1 : 1) * .27, r(239) * 6.28, .92); } if (!view.calm) put2('c_passo', .5, (r(240) < .5 ? -1 : 1) * .36, a === 1 ? 0 : PI / 2, 1, cloth(k));
    if (big && k % 3 === 0) put2('c_stendardo', .06, .44, r(242) * 6.28, 1, free * 3, r(243), .35);
  }
  // a great event does not fit in a square: tents on the free ground near it
  if (on) { let t = 0; for (let d = 1; d < 6 && t < 7; d++) for (let q = b.y - d; q < b.y + b.h + d && t < 7; q++) for (let x = b.x - d; x < b.x + b.w + d && t < 7; x++) { if (x > b.x - d && x < b.x + b.w + d - 1 && q > b.y - d && q < b.y + b.h + d - 1 || !w.inb(x, q)) continue; const i = q * w.size + x; if (w.bld[i] || w.net[i] || w.water[i] || w.trees[i] || !w.isFlat(x, q) || h2(x - w.ox, q - w.oy, 246) > .6) continue; out3('c_tenda', x + .5, q + .5, h2(x, q, 247) * 6, 1.15, CLOTHS[t++ % 6]); out3('c_stendardo', x + .14, q + .82, h2(x, q, 248) * 6, 1, free * 3, h2(x, q, 249), .35); } }
}
/** A match at home: flags and people along the field. */
function home(view, out) { for (const b of view.world.buildings.values()) { if (b.type !== 'k_pitch') continue; const { cx, cz, y, rot } = spot(view, b), cos = Math.cos(rot), sin = Math.sin(rot), put = (k, x, z, t, ...r) => out.push([k, cx + x * cos + z * sin, y, cz - x * sin + z * cos, rot + t, ...r]); [-1.1, -.62, -.1, .4, .95].forEach((x, i) => put('c_gruppo' + i % 3, x, .84 + (i % 2) * .05, i, 1)); for (const x of [-1.38, 1.38]) put('c_stendardo', x, -.86, 0, 1, view.calm ? 0 : .8, .3 + x * .1, .35); return; } }
/** The lampare lie where the sea begins to be open, near the jetty; each keeps its place. */
function fleet(view, n, at, out) {
  const w = view.world, sea = (x, y) => w.inb(x, y) && w.water[y * w.size + x] === WATER.SEA && !w.net[y * w.size + x] && !w.bld[y * w.size + x], open = (x, y) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!sea(x + a, y + b)) return false; return true; };
  let port = null, rank = 9; for (const b of w.buildings.values()) { const r = b.type === 'k_landing' ? 0 : b.type === 'p_marina' ? 1 : b.type === 't_ferry' ? 2 : 9; if (r < rank) { rank = r; port = b; } } const o = port || at || { x: w.x0 + w.x1 >> 1, y: w.y0 + w.y1 >> 1 }, L = [];
  for (const R of [10, 26, 60]) { for (let y = Math.max(w.y0, o.y - R); y < Math.min(w.y1, o.y + R); y++) for (let x = Math.max(w.x0, o.x - R); x < Math.min(w.x1, o.x + R); x++) if ((x + y & 1) === 0 && open(x, y)) L.push([Math.hypot(x - o.x, y - o.y) * (.55 + .9 * h2(x - w.ox, y - w.oy, 251)), x, y]); if (L.length >= n * 2) break; }
  L.sort((p, q) => p[0] - q[0]); const Y = w.seaLevel * HS - .088, used = []; for (const [, x, y] of L) { if (used.length >= n) break; if (used.some(q => Math.abs(q[0] - x) + Math.abs(q[1] - y) < 3)) continue; used.push([x, y]); const X = x - w.ox, Z = y - w.oy; out.push(['c_lampara' + (h2(X, Z, 252) * 3 | 0), x + .3 + .4 * h2(X, Z, 253), Y, y + .3 + .4 * h2(X, Z, 254), h2(X, Z, 255) * 6.28, 1.25, view.calm ? 0 : .8 + .4 * h2(X, Z, 256), h2(X, Z, 257), 0]); }
}
