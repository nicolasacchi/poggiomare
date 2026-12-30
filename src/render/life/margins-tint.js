// The maps «Redditi» and «Regole» on the ground and on the small map (legends.js): colour is never alone, a pattern of tiles says the same thing. Without three.js: the page of the windows reads it too.
import { fresh, keyOf, SIDE } from '../../core/life/squares.js';
import { courseOf } from '../../core/life/margins.js';
export const town = { game: null, grip: null };
const NONE = [222, 214, 196], WET = [150, 178, 190], rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

// --- «Redditi»: in each square, the largest of three parts of its people. One, two or three dots; no order of merit in the colours
export const PURSE = [['Quasi tutti con poco: un punto', '#c98a4b'], ['Soprattutto vie di mezzo: due punti', '#8fae9a'], ['Molti con tanto: tre punti', '#4f7fa8']], PURSES = PURSE.map(([, c]) => rgb(c));
let kept = null; const nowMs = () => (globalThis.performance ? performance.now() : 0);
/** The squares of the town on screen, worked out again when a second and a half have passed. */
export function squares(w) { const g = town.game; if (!g?.state?.margins || g.world !== w) return null; if (!kept || kept.w !== w || nowMs() - kept.at > 1500) kept = { w, at: nowMs(), S: fresh(w, g.state) }; return kept.S; }
/** 0 little, 1 the middle, 2 plenty: the largest part, but with the middle always near, half of the people are enough for an end. */
export const largest = a => (a.low >= a.people * .45 && a.low >= a.high ? 0 : a.high >= a.people * .34 ? 2 : 1);
const DOTS = [[[1, 1]], [[0, 1], [2, 1]], [[0, 0], [2, 0], [1, 2]]];
export function paintIncomes(w, i, out) {
  const S = squares(w), n = w.size, x = i % n, y = (i / n) | 0, a = S?.by.get(keyOf(w, x, y)), c = w.water[i] ? WET : NONE; if (!a?.people || w.water[i]) { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = 80; return; }
  const k = largest(a), q = PURSES[k], X = x - w.ox, Y = y - w.oy, u = ((X % SIDE) + SIDE) % SIDE, v = ((Y % SIDE) + SIDE) % SIDE, dot = DOTS[k].some(([p, r]) => u >= 5 + p * 2 && u < 6 + p * 2 && v >= 6 + r * 2 && v < 7 + r * 2), rim = town.game.state.margins.pact?.[a.key] > town.game.state.totalDays && (u === 0 || v === 0 || u === SIDE - 1 || v === SIDE - 1), d = dot ? .42 : rim ? .55 : u === 0 || v === 0 ? .9 : 1;
  out[0] = q[0] * d; out[1] = q[1] * d; out[2] = q[2] * d; out[3] = 205;
}
/** The squares that change: [{ key, x, y (middle, in places of the frame), up }]. */
export function courses(w) { const S = squares(w), m = town.game?.state.margins, l = []; if (S) for (const a of S.by.values()) { const c = a.people ? courseOf(m, a) : null; if (c) { const [p, q] = a.key.split('_').map(Number); l.push({ key: a.key, x: p * SIDE + w.ox + SIDE / 2, y: q * SIDE + w.oy + SIDE / 2, up: c === 'dear' }); } } return l; }

// --- «Regole»: how strong the blackmail of the shops is, by square, for whoever may know it (the page asks the server and puts it here); houses without a licence; works not open yet
export const RULES = [['Casa senza licenza', '#d9553b'], ['Senza licenza e su un pendio', '#7d2f22'], ['Non ancora aperto', '#2a6ea3']], [WILD, STEEP, SHUT] = RULES.map(([, c]) => rgb(c));
export const GRIP = [['Botteghe tranquille', '#e8e0c8'], ['Qualcuno paga', '#e3c987'], ['Pagano in parecchi', '#d39a55'], ['Pagano quasi tutti: a righe', '#a8593a'], ['Pagano tutti: a righe fitte', '#6e2c3a']], GRIPS = GRIP.map(([, c]) => rgb(c));
export const step = g => Math.min(4, Math.floor(g / 18));
/** The key of the map changes with who looks: read each time it is drawn. */
export const rulesKey = { get cat() { return town.grip ? [...RULES, ...GRIP] : RULES; } };
export function paintRules(w, i, out) {
  const n = w.size, x = i % n, y = (i / n) | 0, b = w.bld[i] && w.buildings.get(w.bld[i]); let c = w.water[i] ? WET : NONE, a = 80, d = 1; if (b?.shut) { c = SHUT; a = 240; } else if (b?.illegal) { c = b.slope ? STEEP : WILD; a = 245; }
  else if (town.grip && !w.water[i]) { const g = town.grip[keyOf(w, x, y)]; if (g !== undefined) { const k = step(g); c = GRIPS[k]; a = 200; if (g >= 50 && (x - w.ox + y - w.oy) % (k === 4 ? 2 : 4) === 0) d = .68; } }
  out[0] = c[0] * d; out[1] = c[1] * d; out[2] = c[2] * d; out[3] = a;
}
