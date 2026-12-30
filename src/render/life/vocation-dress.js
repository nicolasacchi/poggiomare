// J - Vocazioni: who hangs which sign, puts what in front of the door and sends which lorry through the streets, by vocation and level (docs/vita/J-vocazioni.md, 10). Called by modern/index.js and modern/place.js only for
// buildings that have a trade, so a city without vocations draws what it always drew. Everything is decided by the tile and the state: the same town always looks the same.
import { TRADES, VOCATIONS, VOC } from '../../core/life/vocation-table.js';
import { h2 } from '../modern/state.js';
import { tintOf } from './vocation-props.js';
const COLOR = Object.fromEntries(VOC.map(k => [k, tintOf(VOCATIONS[k].color)])), YARD = { motori: 'j_banco', digitale: 'j_schermi', mare: 'j_scafetto', sapori: 'j_banchetto', salute: 'j_cassette', arte: 'j_riflettore', turismo: 'j_valigie', energia: 'j_pannello' };
/** What they wear at work: the walkers in front of the firms. */
const COATS = { motori: 0x3f6f9a, digitale: 0xb9cfc6, mare: 0x17707a, sapori: 0xfff3d6, salute: 0xf8faf6, arte: 0x7b4a94, turismo: 0xe58a3a, energia: 0x7f9a2c }, HULLS = [0xf4efe4, 0x17707a, 0xb5482f, 0xe3b64a];
/** How well known each trade is and whether it goes badly: V -> { k: { level, bad } }, or null. Read once per square. */
export function craftsOf(game) { const v = game.state.vocation?.v; if (!v) return null; const out = {}; for (const k of VOC) if (v[k]?.level) out[k] = { level: v[k].level, bad: v[k].grief > .03 || v[k].cyc < -.15 && v[k].market < .75 }; return out; }
/** A number that changes when a square has to be drawn again. */
export const craftKey = c => { let n = 0; if (c) for (const k of VOC) n = n * 11 + (c[k] ? c[k].level * 2 + (c[k].bad ? 1 : 0) : 0); return n % 1e9; };
const hash = (E, b, c) => h2(b.x - E.w.ox + 13, b.y - E.w.oy + 17, c);
/** The part of the roof that the trade takes for itself: index in f.flat, or -1. The panels and aerials of the other houses (modern/place.js) leave it free. */
export function roofOf(E, b, f) {
  const t = TRADES[b.trade], C = t && E.crafts?.[t.k], n = f.flat.length; if (!n || !C || C.bad && hash(E, b, 1) < .34 || hash(E, b, 7) > [0, .3, .5, .7, .85][C.level]) return -1; if (!crowned(b, C, f)) return hash(E, b, 8) * n | 0;
  const top = f.flat.indexOf(front(f)); return n < 2 ? -1 : (top + 1 + (hash(E, b, 8) * (n - 1) | 0)) % n;
}
const front = f => f.flat.reduce((a, r) => (r.z > a.z ? r : a)), crowned = (b, C, f) => b.w > 1 && C.level >= 3 && f.flat.length > 0;
/** Sign, shutter, lights and banner of one firm. f: walls of its shape (modern/roofs.js). */
export function dressTrade(E, it, f) {
  const b = it.b, t = TRADES[b.trade], C = t && E.crafts?.[t.k], o = f.front[0]; if (!C || !o || E.q <= .15) return; const H = c => hash(E, b, c), c = Math.cos(it.rot), s = Math.sin(it.rot), [sx, sy, sz] = it.sc, on = (kind, x, y, z, yaw = 0, size = 1, p = 0) => E.put(kind, it.cx + x * sx * c + z * sz * s, it.y + y * sy, it.cz - x * sx * s + z * sz * c, it.rot + yaw, size, p);
  const wide = o.x1 - o.x0, off = C.bad && H(1) < .34, X = o.x0 + wide * (.3 + .4 * H(2)), up = o.low + Math.min(.21, (o.top - o.low) * .62), big = !off && crowned(b, C, f), roof = roofOf(E, b, f);
  if (roof >= 0) { const q = f.flat[roof]; on(`j_tetto_${t.k}`, q.x, q.y, q.z, H(9) < .5 ? 0 : Math.PI, 1.15 * q.s); }
  if (big) { const q = front(f); on(`j_${t.k}_alto`, q.x, q.y, q.z, 0, 1 + .16 * (b.w - 2)); } else on(`j_${t.k}${off ? '_no' : ''}`, X, up, o.z + .016, 0, .9 + .1 * Math.min(3, C.level) + (b.w > 1 ? .25 : 0));
  if (off) { if (o.low < .12) on('j_serranda', X, o.low, o.z + .008); return; }
  if (C.level >= 3 && E.q > .3) { if ((t.k === 'arte' || t.k === 'turismo' || t.k === 'sapori') && H(3) < .55) on('j_lanterne', X, up - .03, o.z + .006, 0, Math.min(1.3, wide / .36)); else if ((t.k === 'salute' || t.k === 'digitale') && H(3) < .6 && o.top - o.low > .4) on('j_veglia', X, o.low + (o.top - o.low) * .72, o.z + .005, 0, Math.min(1.2, wide / .32)); }
  if (C.level >= 4 && H(4) < .5) on('j_stendardo', H(5) < .5 ? o.x0 + .03 : o.x1 - .03, Math.max(o.low, o.top - .52), o.z + .004, 0, Math.min(1, (o.top - o.low) / .5), COLOR[t.k]);
}
/** In front of a firm, on the pavement: `at(kind, t, offset, size, tint, turn)` of modern/place.js. True when the place in the middle is taken. */
export function paveTrade(E, b, at, H) {
  const t = TRADES[b.trade], C = t && E.crafts?.[t.k]; if (!C || C.level < 2 || C.bad && H(61) < .5) return false; const much = [0, 0, .34, .52, .72][C.level];
  if (E.q > .5 && H(62) < much * .8) t.k === 'turismo' && C.level > 2 && H(63) < .4 ? at('j_gita', .5, .362, 1, COLOR.turismo) : at('walker', .3 + .4 * H(64), .362, 1, COATS[t.k]);
  if (H(65) > much) return false; at(YARD[t.k], .5, .388, 1, t.k === 'mare' ? HULLS[H(66) * 4 | 0] : COLOR[t.k]); return true;
}
/** One vehicle in ten, or in five, works for the trades the city is known for. Changes `out` and says so. */
export function vocationVehicle(crafts, year, r, out) {
  if (!crafts) return false; let all = 0; for (const k in crafts) if (crafts[k].level > 1 && !crafts[k].bad) all += crafts[k].level * .035; if (!all || r() > Math.min(.22, all)) return false; let q = r() * all, k = null; for (const id in crafts) if (crafts[id].level > 1 && !crafts[id].bad && (q -= crafts[id].level * .035) < 0) { k = id; break; } if (!k) return false;
  const tint = COLOR[k], set = (kind, c, L) => { out.kind = kind; out.tint = c; out.L = L; return true; };
  switch (k) {
    case 'motori': return year < 1925 ? set('torpedo', tint, .3) : set('gara', [0xb5482f, 0xf4efe4, 0x3f7fa8, 0xe3b64a][r() * 4 | 0], .3);
    case 'mare': return year < 1935 ? false : set('carroscafo', tint, .46);
    case 'energia': return year < 1978 ? year < 1935 ? false : set('furgoncino', tint, .3) : set('carropala', tint, .6);
    case 'salute': return year < 1935 ? false : set('mobilab', 0xffffff, .32);
    case 'digitale': return year < 1990 ? false : year < 2012 ? set('cyclist', tint, .2) : set(r() < .5 ? 'kickrider' : 'cargobike', tint, .2);
    case 'sapori': return year < 1922 ? false : year < 1968 ? set('treruote', tint, .3) : set(year < 2012 ? 'furgoncino' : 'cargobike', tint, .3);
    case 'arte': return year < 1922 ? false : set(year < 1968 ? 'furgoncino' : 'van', tint, .3);
    default: return year < 1922 ? false : set(year < 1972 ? 'corriera' : 'bus', tint, .5);
  }
}
