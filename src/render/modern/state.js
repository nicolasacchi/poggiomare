// What the drawing needs to know about the contemporary town. Reads game.state.modern when the simulation keeps it; until then it guesses from the calendar.
const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, wave = (y, mid, w) => 1 / (1 + Math.exp((mid - y) / w));
export const createState = () => ({ year: 2000, evShare: 0, ebusShare: 0, chargeCover: 0, autoShare: 0, vans: 0, lockers: 0, parcels: 0, roofSolar: 0, heatPumps: 0, outage: false, heat: 0, fields: null });
/** The maps of the modern layer: a city that lives on a server hands them over itself, one that runs in the page keeps them with its simulation. Null when there are none. */
export const fieldsOf = game => { const f = game?.fields ?? game?.sim?.modern?.fields; return f && typeof f === 'object' ? f : null; };
/** Fills `out`, which the caller keeps. Called now and then, not every frame. */
export function readState(game, out) {
  const s = game?.state || {}, m = s.modern, y = out.year = s.year ?? 2000, has = m && typeof m === 'object', v = (k, guess) => cl(Number.isFinite(has ? m[k] : NaN) ? m[k] : guess);
  out.evShare = y < 2008 ? 0 : v('evShare', wave(y, 2031, 5)); out.ebusShare = y < 2008 ? 0 : v('ebusShare', wave(y, 2028, 4)); out.chargeCover = v('chargeCover', y < 2010 ? 0 : wave(y, 2030, 6) * .8); out.autoShare = v('autoShare', y < 2024 ? 0 : wave(y, 2046, 6) * .8);
  out.roofSolar = v('roofSolar', y < 2004 ? 0 : wave(y, 2029, 7) * .75); out.heatPumps = v('heatPumps', y < 1996 ? 0 : wave(y, 2030, 8) * .8); out.heat = v('heatwave', 0);
  const p = has && m.parcels, people = Math.max(1, s.population || 1); out.parcels = p && Number.isFinite(p.perDay) ? p.perDay : y < 1998 ? 0 : people * .08 * wave(y, 2016, 6); out.lockers = p && Number.isFinite(p.lockers) ? cl(p.lockers) : 0; out.vans = y < 1998 ? 0 : cl(out.parcels / people * 1.3) * .5 * (1 - out.lockers * .4);
  out.outage = !!(has && m.digital && m.digital.outage > 0); out.fields = fieldsOf(game); return out;
}
/** A number that changes only when the street looks different: 1/16 steps are enough for the eye. */
export const stateKey = S => { const q = v => v * 16 | 0; return ((((q(S.evShare) * 17 + q(S.chargeCover)) * 17 + q(S.roofSolar)) * 17 + q(S.heatPumps)) * 7 + period(S.year)) * 2 + (S.outage ? 1 : 0); };
export const period = y => y < 1922 ? 0 : y < 1946 ? 1 : y < 1968 ? 2 : y < 1992 ? 3 : y < 2012 ? 4 : y < 2035 ? 5 : 6;
/** Chance from a place: always the same for the same tile and the same question. */
export const h2 = (x, y, k) => { let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2147483647) ^ Math.imul(k + 97, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
