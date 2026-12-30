// Who stands where. Pure rules: the same tile, in the same year, always gets the same things. put(kind, x, y, z, yaw, size, p, q, r, pitch, roll)
import { NET, WATER, DIRS, HEIGHT_SCALE as HS } from '../../core/constants.js';
import { neighborMask } from '../../core/networks.js';
import { h2, period } from './state.js';
import { parkedKind } from './vehicles.js';
import { PARTS, BAYS } from './parts.js';
import { paveTrade, roofOf } from '../life/vocation-dress.js'; // J

const COATS = [0xc4452f, 0x3f7fa8, 0xe3b64a, 0xf4efe4, 0x7d9a5c, 0x8d79b8, 0x3aa39b, 0xe9a0a0, 0x33414c, 0xd9b48a], CLOTHS = [0xd9775a, 0x3aa39b, 0xefb93c, 0x4a6f95, 0xb9553f, 0x7a9a5c];
const pick = (a, r) => a[r * a.length | 0], PI = Math.PI, _c = { kind: '', tint: 0, ev: false };
const count = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1);
const CARRIAGE = NET.HIGHWAY | NET.BRIDGE | NET.TUNNEL | NET.RAMP | NET.RAIL | NET.TRAM;
/** Heading of the road of a tile when it runs straight and is an ordinary street: 1 north-south, 2 east-west, 0 otherwise. */
export function straight(w, x, y) { if (!w.inb(x, y)) return 0; const v = w.net[y * w.size + x]; if (!(v & NET.ROAD) || v & CARRIAGE) return 0; const m = neighborMask(w, x, y, NET.ROAD); return m === 5 ? 1 : m === 10 ? 2 : 0; }
const kindOf = b => !b || b.abandoned ? '' : /^R/.test(b.type) ? 'R' : /^C/.test(b.type) ? 'C' : /^I/.test(b.type) ? 'I' : /^(s_|p_|t_|hw_|gw_|m_startup|m_vertical|m_control)/.test(b.type) ? 'P' : /^(m_|pp_|w_|g_|z_)/.test(b.type) ? 'I' : 'P';

/**
 * E: { w, S (state.js), q density 0..1, ground(x, z), put, bus: is there a bus service }
 */
export function dressStreet(E, x, y) {
  const { w, S, q, put } = E, n = w.size, i = y * n + x, v = w.net[i]; if (!(v & NET.ROAD) || v & (NET.HIGHWAY | NET.BRIDGE | NET.TUNNEL | NET.RAMP) || w.hazard[i]) return; const era = period(S.year), m = neighborMask(w, x, y, NET.ROAD), arms = count(m);
  if (arms > 2) { if (!(v & (NET.RAIL | NET.TRAM))) cross(E, x, y, m, era); return; }
  const ax = m === 5 ? 1 : m === 10 ? 2 : 0; if (!ax || v & NET.RAIL) return; const lo = w.minH(x, y), hi = w.maxH(x, y), flat = lo === hi, g = E.ground, wire = v & NET.WIRE, dense = w.density[i] / 255, lamp = (x + y) & 3;
  // the run of street a stroller can walk without turning: the tiles before and after must go on in the same way
  const a = ax === 1 ? [0, 1] : [1, 0], long = flat && straight(w, x - a[0], y - a[1]) === ax && straight(w, x + a[0], y + a[1]) === ax && w.maxH(x - a[0], y - a[1]) === hi && w.minH(x - a[0], y - a[1]) === lo && w.maxH(x + a[0], y + a[1]) === hi && w.minH(x + a[0], y + a[1]) === lo;
  for (const s of [-1, 1]) {
    const bx = ax === 1 ? x + s : x, by = ax === 1 ? y : y + s, b = w.inb(bx, by) ? w.buildingAt(bx, by) : null, k = kindOf(b); if (!b) continue;
    const H = c => h2((x - w.ox) * 2 + (s > 0 ? 1 : 0), y - w.oy, c), yaw = ax === 1 ? -s * PI / 2 : s > 0 ? PI : 0, X = (t, o) => ax === 1 ? x + .5 + s * o : x + t, Z = (t, o) => ax === 1 ? y + t : y + .5 + s * o, at = (kind, t, o, size = 1, p = 0, turn = 0) => { const u = X(t, o), z = Z(t, o); put(kind, u, g(u, z) + .013, z, yaw + turn, size, p); };
    const lampAt = lamp & 1 ? -9 : (lamp === 0) === (ax === 1) ? (s < 0 ? .89 : -9) : s > 0 ? .11 : -9; // the pavement already carries a lamp there
    const stopHere = E.bus && flat && k && k !== 'I' && era > 0 && H(1) < .13 * (.4 + dense) + .03; let bay = !(v & (NET.BIKE | NET.TRAM));
    if (stopHere) { at(era < 2 ? 'stop' : 'shelter', .5, .392); bay = false; }
    else if (b.trade && flat && q > .3 && paveTrade(E, b, at, H)) { /* J: the trade has taken the pavement */ }
    else if (flat && k && q > .3) {
      const r = H(2); if (k === 'C') { if (r < .30 && era > 0) at('cafe', .5, .378, 1, pick(CLOTHS, H(3))); else if (r < .40 && era > 0) at('kiosk', .5, .385, .95, pick([0x4f8f86, 0xc4694a, 0xe3b64a, 0x5f7fa0], H(4))); else if (r < .52 && era > 4) at('rack', .5, .372, .95, pick([0x3aa39b, 0xe58a3a, 0xf4efe4], H(5))); else if (r < .62) at('posters', .5, .385); else if (r < .82) at(H(6) < .5 ? 'sitter' : 'bench', .5, .392); else if (era > 4 && r < .90) at('kicks', .5, .37, 1, 0x53d0b4); }
      else if (k === 'R') { if (r < .20) at(H(6) < .3 ? 'sitter' : 'bench', .5, .392); else if (r < .27) at('spout', .5, .388); else if (r < .36 && era > 3) at('bins', .5, .392); else if (r < .42 && era > 4) at('rack', .5, .372, .9, pick(CLOTHS, H(5))); }
      else if (k === 'P') { if (r < .34) at(H(6) < .5 ? 'sitter' : 'bench', .5, .392); else if (r < .46) at('posters', .5, .385); else if (r < .58 && era > 4) at('rack', .5, .372, .95, 0xf4efe4); else if (r < .66) at('spout', .5, .388); }
      else if (r < .22) at('crates', .5, .388, 1, pick(CLOTHS, H(5)));
      if (q > .6 && k !== 'I') for (const [t, c] of [[.12, 11], [.88, 12]]) { if (Math.abs(t - lampAt) < .1 || wire && s > 0) continue; const e = H(c); if (e < .26) at('orange', t, .385, .85 + .3 * H(c + 20)); else if (e < .44) at('planter', t, .395, 1, pick([0xd8517d, 0xefb93c, 0xf4efe4, 0xe58a3a], H(c + 20))); else if (e < .52) at('basket', t, .40); }
      if (k === 'C' && q > .8 && H(15) < .22) at('bollards', .30, .315, 1, 0, 0);
    }
    // cars asleep along the kerb, some of them drinking
    if (bay && k && era > 1 && q > .25) {
      const cover = S.fields?.charge ? S.fields.charge[i] / 255 : S.chargeCover, post = S.year >= 2010 && flat && H(30) < cover * .62, crowd = (k === 'C' ? .62 : k === 'R' ? .5 : .34) * (.35 + .65 * q) * (era === 2 ? .45 : era === 3 ? .8 : 1) * (.75 + .5 * dense), dir = s > 0 === (ax === 1) ? PI : 0;
      for (let c = 0; c < 3; c++) {
        const t = .19 + c * .31; if (post && c === 1) { at('post', .5, .322); if (H(31) < .35 + S.evShare * .5) { _c.tint = 0; const e = Math.max(S.evShare, .999); parkedKind({ year: S.year, evShare: e }, 0, H(32), H(33), _c); kerb(E, _c, X(.5, .243), Z(.5, .243), ax, dir, flat); at('plug', .5, .318, 1, 0, 0); } continue; }
        if (H(34 + c) > crowd) continue; parkedKind(S, H(40 + c), H(44 + c), H(48 + c), _c); if (_c.kind === 'buggy') continue; const j = (H(52 + c) - .5) * .03, u = X(t + j, .243), z = Z(t + j, .243); kerb(E, _c, u, z, ax, dir, flat);
      }
    }
    // people: more of them where the town is dense
    if (flat && k && k !== 'I' && q > .3) for (let c = 0; c < (long ? 3 : 2); c++) { const r = H(60 + c); if (r > (.18 + .62 * dense) * q) continue; const e = H(64 + c), o = .325 + .040 * H(68 + c), kind = long && c === 2 ? (era > 3 && e < .3 ? 'jogger' : 'walkerfar') : e < .5 ? 'walker' : e < .72 ? 'couple' : e < .88 ? 'dogwalk' : 'pram', u = X(.5, o), z = Z(.5, o); put(kind, u, g(u, z) + .013, z, ax === 1 ? 0 : PI / 2, 1.22 + .16 * H(72 + c), pick(COATS, H(76 + c))); }
    if (long && v & NET.BIKE && era > 3 && q > .3 && H(80) < .55 * q) { const u = X(.5, .25), z = Z(.5, .25); put(era > 4 && H(81) < .3 ? 'kicker' : 'biker', u, g(u, z) + .014, z, ax === 1 ? 0 : PI / 2, 1.15, pick(COATS, H(82))); }
  }
}
function kerb(E, c, u, z, ax, dir, flat) { const g = E.ground, y = g(u, z) + .015; let pitch = 0; if (!flat) { const e = .1, dx = ax === 2 ? e : 0, dz = ax === 1 ? e : 0; pitch = Math.atan2(g(u + dx, z + dz) - g(u - dx, z - dz), 2 * e) * (dir ? -1 : 1); } E.put('v:' + c.kind, u, y, z, (ax === 1 ? 0 : PI / 2) + dir, .94, c.tint, 0, 0, -pitch); }
// Crossroads in town: lights on the near right corner of every arm. Their turn is the one the drivers obey (Traffic.ahead).
function cross(E, x, y, m, era) {
  const { w, q, put } = E; if (era < 2 || q < .1 || w.minH(x, y) !== w.maxH(x, y)) return; let b = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (w.inb(x + i, y + j) && w.bld[(y + j) * w.size + x + i]) b++; if (b < 2) return;
  for (let d = 0; d < 4; d++) { if (!(m & 1 << (d + 2 & 3))) continue; const D = DIRS[d]; if (count(neighborMask(w, x - D[0], y - D[1], NET.ROAD)) > 2) continue; const u = x + .5 - D[0] * .415 - D[1] * .345, z = y + .5 - D[1] * .415 + D[0] * .345; put('signal', u, E.ground(u, z) + .013, z, Math.atan2(-D[0], -D[1]), 1, d & 1); }
}

/** Roofs and fronts of the houses that grew by themselves. it: item of the buildings (cx, cz, y, rot, sc); f: shape read by roofs.js. */
export function dressHouse(E, it, f) {
  const { S, q, put } = E, b = it.b, era = period(S.year), H = c => h2(b.x - E.w.ox + 7, b.y - E.w.oy + 3, c), home = b.type[0] === 'R', shop = b.type[0] === 'C', c = Math.cos(it.rot), s = Math.sin(it.rot), sx = it.sc[0], sy = it.sc[1], sz = it.sc[2], on = (kind, x, y, z, yaw, size, p = 0, pitch = 0, roll = 0) => put(kind, it.cx + x * sx * c + z * sz * s, it.y + y * sy, it.cz - x * sx * s + z * sz * c, it.rot + yaw, size, p, 0, 0, pitch, roll);
  if (q > .15) {
    const sun = H(1) < S.roofSolar, pump = H(2) < S.heatPumps, own = b.trade ? roofOf(E, b, f) : -1; let used = 0; // own: the part of the roof taken by the trade (J)
    // panels look south: +z on the map
    for (const [k, o] of f.flat.entries()) { if (k === own) continue; const r = H(10 + k), e = o.s; if (sun && (used < 4 && r < .85)) { on('solar', o.x, o.y, o.z, -it.rot, .92 * e); used++; } else if (pump && r > .35 && used < 6) { on('heatpump', o.x, o.y, o.z, (r * 4 | 0) * PI / 2, .95 * e); used += 3; } else if (era > 1 && era < 5 && home && r < .42) on('cistern', o.x, o.y, o.z, r * 6, .95 * e, pick([0xc9cfcc, 0xb8603a, 0x8fa9b0], r * 2.3)); else if (era > 1 && era < 6 && r < (era < 5 ? .75 : .5)) on(era > 3 && r > .45 ? 'dish' : 'aerial', o.x, o.y, o.z, H(30 + k) * 1.2 - it.rot, 1.1 * e); }
    if (sun) for (const o of f.slope) { const wz = -o.nx * s + o.nz * c; if (wz < -.25) continue; const len = Math.hypot(o.nx, o.nz), yaw = Math.atan2(o.nx, o.nz), tilt = Math.atan2(len, o.ny); on('tilecells', o.x + o.nx * .012, o.y + o.ny * .012, o.z + o.nz * .012, yaw, .92, 0, tilt); if (++used > 3) break; }
    else if (era > 1 && era < 6 && f.slope.length && home && H(3) < .4) { const o = f.slope[0]; on('aerial', o.x, o.y - .02, o.z, -it.rot + .4, 1); }
  }
  if (q > .45) for (const [k, o] of f.front.entries()) {
    const wide = o.x1 - o.x0, tall = o.top - o.low, rows = Math.max(1, Math.round(tall / .23)), row = tall / rows, up = o.low > .12 ? 0 : 1; // floors of this wall; up: the first one that is not the ground floor
    if (shop && up && wide > .34) { const n = Math.min(3, Math.floor(wide / .40)) || 1, col = pick(CLOTHS, H(40 + k)); for (let j = 0; j < n; j++) if (H(44 + k * 4 + j) < .62) on('awning', o.x0 + wide * (j + .5) / n, o.low + Math.min(.20, row * .84), o.z + .004, 0, .98 * Math.min(1, wide / .36), col); }
    if (!home || rows <= up) continue; const floor = r => o.low + row * (up + Math.floor(r * (rows - up)));
    if (S.year < 2045 && wide > .3 && H(60 + k) < .5) on('laundry', o.x0 + wide * (.35 + .3 * H(70 + k)), floor(H(80 + k)) + .035, o.z + .004, 0, Math.min(1, wide / .34), pick(CLOTHS, H(90 + k)));
    if (S.year > 1978) for (let j = 0; j < 2; j++) if (H(100 + k * 2 + j) < .30 + S.heatPumps * .3) on('split', o.x0 + wide * (.12 + .76 * H(130 + j + k * 2)), floor(H(160 + j + k * 2)) + .035, o.z + .003, 0, 1);
  }
}

/** Moving parts of the new buildings; running = is there power and life in it. */
export function dressModern(E, it) {
  const b = it.b, L = PARTS[b.type], c = Math.cos(it.rot), s = Math.sin(it.rot), sx = it.sc[0], sy = it.sc[1], sz = it.sc[2], live = b.powered !== false && !b.abandoned, put = E.put, X = (x, z) => it.cx + x * sx * c + z * sz * s, Z = (x, z) => it.cz - x * sx * s + z * sz * c;
  if (L) for (const [k, x, y, z, yaw, size, p = 0, q = 0, r = 0] of L) { const tint = k[0] === 'v' || k === 'parkedtaxi' || k === 'plug'; put(k, X(x, z), it.y + y * sy, Z(x, z), it.rot + yaw, size * sy, tint ? p : live && !(k === 'racks' && E.S.outage) ? p : 0, q, r); }
  if (b.type === 'm_charge') BAYS.forEach(([x, y, z], i) => { if (h2(b.x - E.w.ox, b.y - E.w.oy, 200 + i) > .25 + .7 * Math.max(.35, E.S.evShare)) return; parkedKind({ year: Math.max(2012, E.S.year), evShare: 1 }, 0, h2(b.x - E.w.ox, b.y - E.w.oy, 210 + i), h2(b.x - E.w.ox, b.y - E.w.oy, 220 + i), _c); put('v:' + _c.kind, X(x, z), it.y + y * sy, Z(x, z), it.rot + (h2(b.x - E.w.ox, b.y - E.w.oy, 230 + i) < .6 ? PI : 0), .95 * sy, _c.tint, 0, 0); put('plug', X(x, -.335), it.y + .02, Z(x, -.335), it.rot, 1.55 * sy, 1); });
  if (b.type === 'pp_offshore') for (const [x, z, k] of offshore(E.w, b, it.rot)) { const y = E.w.seaLevel * HS - .09; put('seatower', x, y, z, .35, .92, 0); put('searotor', x + Math.sin(.35) * .10, y + 2.34 * .92, z + Math.cos(.35) * .10, .35, .92, live ? .9 + .1 * k : 0, k * .37 % 1, 0); }
  if (b.type === 'm_datasea') { const [x, z] = [X(-.3, 1.15), Z(-.3, 1.15)], w = E.w; if (w.inb(x | 0, z | 0) && w.water[(z | 0) * w.size + (x | 0)] === WATER.SEA) { put('capsule', x, w.seaLevel * HS - .085, z, it.rot + .15, 1, .8, .2, 0); put('float', X(.5, 1.25), w.seaLevel * HS - .09, Z(.5, 1.25), 0, 1, .9, .5, 0); } }
}
/** Up to six anchorages in open water in front of the shore station: [x, z, number]. */
export function offshore(w, b, rot) {
  const n = w.size, out = [], fx = Math.sin(rot), fz = Math.cos(rot), rx = Math.cos(rot), rz = -Math.sin(rot), cx = b.x + b.w / 2, cz = b.y + b.h / 2, open = (x, z) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = Math.floor(x + i * .8), c = Math.floor(z + j * .8); if (!w.inb(a, c) || w.water[c * n + a] !== WATER.SEA || w.net[c * n + a] || w.bld[c * n + a]) return false; } return true; };
  for (let d = 6; d < 27 && out.length < 6; d += 1) for (let k = 0; k < 9 && out.length < 6; k++) { const e = (k % 2 ? 1 : -1) * (k + 1 >> 1) * 1.6 + (d % 2 ? .8 : 0), x = cx + fx * d + rx * e, z = cz + fz * d + rz * e; if (!open(x, z)) continue; let near = false; for (const o of out) if (Math.hypot(o[0] - x, o[1] - z) < 2.6) near = true; if (!near) out.push([x, z, out.length]); } return out;
}
/** Small boats at anchor off the built shore, where the ground drawing left the water free. */
export function dressWater(E, x, y) {
  const { w, q, put } = E, n = w.size, i = y * n + x; if (q < .3 || w.water[i] !== WATER.SEA || w.net[i] || w.bld[i]) return; const r = h2(x - w.ox, y - w.oy, 121); if (r <= .36 || r > .36 + .22 * q) return; let shore = false, town = false; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (w.inb(x + a, y + b)) { const j = (y + b) * n + x + a; if (!w.water[j] && Math.abs(a) + Math.abs(b) < 3) shore = true; if (w.bld[j]) town = true; } if (!shore || !town) return;
  const Y = w.seaLevel * HS - .088, a = h2(x - w.ox, y - w.oy, 122) * 6.283; put(r > .54 ? 'float' : 'gozzo' + (r * 997 % 4 | 0), x + .35 + .3 * h2(x - w.ox, y - w.oy, 123), Y, y + .35 + .3 * h2(x - w.ox, y - w.oy, 124), a, 1 + .25 * h2(x - w.ox, y - w.oy, 125), .8 + .4 * h2(x - w.ox, y - w.oy, 126), h2(x - w.ox, y - w.oy, 127), 0);
}
