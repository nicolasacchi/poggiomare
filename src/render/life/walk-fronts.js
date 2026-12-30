// D - Scendere in strada: the ground floor as one meets it on foot. The models of the town have a plain slab for a door, stripes for an awning and white blocks for letters: here they are found again in the shape of the
// house, each with its place, and get what one sees from a step away: panels, a stone frame, a handle, the flap of the awning with the name of the shop, the board with real words, a sign that hangs over the pavement.
// Pure: it draws in a Builder, in the frame of the wall or of the house. Nothing of it is hard: who walks passes under signs and awnings, and the doors are as thick as a hand.
import { M, shade } from '../builder.js';
import { P } from '../palette.js';
import { region, ratio } from './walk-names.js';
import { SIGN } from './walk-rooms.js';

export const TRIM = 0xf0e6d0; const STONEY = { mat: M.STONE }, IRON = 0x2f3b3a;
const light = c => ((c >> 16 & 255) * .3 + (c >> 8 & 255) * .55 + (c & 255) * .15) > 150, ink = c => light(c) ? 0x2b3a42 : 0xfff3d8;
/** Written words on a plate that looks to +z of the builder: centre x, foot y, room w x h. The letters take the size that fits. glow: lit from inside at night. */
export function words(b, text, x, y, z, w, h, col, glow = false, letters = ink(col)) {
  const R = region(text); if (!R) return false; const [u0, v0, u1, v1] = R, k = Math.min(h * .92, w * .94 / ratio(text)), a = k * ratio(text) / 2, yy = y + (h - k) / 2, o = { mat: M.MATTE }, p = (X, Y, u, v) => b.vert(X, Y, z, 0, 0, 1, u, v, col, SIGN, letters, glow ? 1 : 0); // the plate, then the words a hair in front
  b.quad([x - w / 2, y, z - .0007], [x + w / 2, y, z - .0007], [x + w / 2, y + h, z - .0007], [x - w / 2, y + h, z - .0007], col, o); const i = p(x - a, yy, u0, v0); p(x + a, yy, u1, v0); p(x + a, yy + k, u1, v1); p(x - a, yy + k, u0, v1); b.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return true;
}
/**
 * What a model has on its walls that is worth a closer look, in the frame of the model: { doors: [{ at, r, w, h, col }], awnings: [{ at, r, w, lo, rise, run, col }], boards: [{ at, r, w, h, col }] }.
 * at: the middle of the foot; r: [x, z] to the right of who looks at it. The sizes are those of models_grow.js and models_homes.js.
 */
export function finds(g) {
  const { pos, idx, col, from, to } = g, doors = [], boards = [], strips = [], near = (a, b, e = .0025) => Math.abs(a - b) < e; for (let t = from; t + 5 < to; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (idx[t + 3] !== a || idx[t + 4] !== c) continue; const d = idx[t + 5]; t += 3; const mat = col[a * 4 + 3]; if (mat !== M.MATTE && mat !== M.NEON) continue; const q = (i, k) => pos[i * 3 + k], ux = q(b, 0) - q(a, 0), uz = q(b, 2) - q(a, 2), w = Math.hypot(ux, uz), up = q(d, 1) - q(a, 1), lean = Math.hypot(q(d, 0) - q(a, 0), q(d, 2) - q(a, 2)); if (w < .02 || !near(q(a, 1), q(b, 1), .0004) || !near(q(c, 1), q(d, 1), .0004) || up < .03) continue;
    const r = [ux / w, uz / w], at = [(q(a, 0) + q(b, 0)) / 2, q(a, 1), (q(a, 2) + q(b, 2)) / 2], hue = col[a * 4] << 16 | col[a * 4 + 1] << 8 | col[a * 4 + 2]; if (lean < .001) { if (mat === M.MATTE && near(w, .11) && near(up, .155) && at[1] < .05) doors.push({ at, r, w, h: up, col: hue }); else if (mat === M.NEON && w > .16 && up > .055 && up < .16 && at[1] < .62) boards.push({ at, r, w, h: up, col: hue }); }
    else if (mat === M.MATTE && up > .05 && up < .065 && lean > .095 && lean < .115 && w < .14 && at[1] > .12 && at[1] < .3) strips.push({ at, r, w, rise: up, run: lean, col: hue });
  }
  const awnings = []; for (const s of strips) { const n = [-s.r[1], s.r[0]], l = awnings.find(o => near(o.r[0], s.r[0]) && near(o.r[1], s.r[1]) && near(o.lo, s.at[1]) && Math.abs((s.at[0] - o.x1[0]) * n[0] + (s.at[2] - o.x1[1]) * n[1]) < .004 && Math.abs((s.at[0] - o.x1[0]) * s.r[0] + (s.at[2] - o.x1[1]) * s.r[1] - s.w / 2) < .006); const e = [s.at[0] + s.r[0] * s.w / 2, s.at[2] + s.r[1] * s.w / 2]; if (l) { l.x1 = e; if (l.col === P.white) l.col = s.col; } else awnings.push({ x0: [s.at[0] - s.r[0] * s.w / 2, s.at[2] - s.r[1] * s.w / 2], x1: e, r: s.r, lo: s.at[1], rise: s.rise, run: s.run, col: s.col }); }
  for (const o of awnings) { o.at = [(o.x0[0] + o.x1[0]) / 2, o.lo, (o.x0[1] + o.x1[1]) / 2]; o.w = Math.hypot(o.x1[0] - o.x0[0], o.x1[1] - o.x0[1]); delete o.x0; delete o.x1; } return { doors, awnings, boards };
}
/** Stands the builder at a find: x to the right, z out of the wall. at in the frame of the model; sc: its scale. */
export const stand = (b, q, sc, fn) => b.at(q.at[0] * sc[0], q.at[1] * sc[1], q.at[2] * sc[2], Math.atan2(-q.r[1], q.r[0]), fn);

/** The door of a house over the slab of the model (.11 x .155): stone frame, two leaves with panels, a light on top, a handle, a letter box, a bell. H(k): numbers of this house. */
export function houseDoor(b, w, h, col, H, stone = TRIM) {
  const leaf = H(11) < .35 ? P.woodD : H(11) < .6 ? shade(P.wood, .72) : col, in1 = shade(leaf, .78), z = .0022, hh = h * .80, box = (x, y, W0, H0, d, c, o) => b.box(x, y, d / 2, W0, H0, d, c, o); for (const s of [-1, 1]) box(s * (w / 2 + .006), 0, .014, h + .004, .012, stone, H(12) < .5 ? STONEY : undefined); box(0, h + .002, w + .034, .013, .016, stone); box(0, h + .015, w + .044, .004, .021, stone); box(0, -.002, w + .03, .006, .030, 0xcdb994, STONEY);
  b.quad([-w / 2, 0, z], [w / 2, 0, z], [w / 2, h, z], [-w / 2, h, z], shade(leaf, .55)); const two = H(13) < .55, n = two ? 2 : 1, lw = (two ? w / 2 : w * .74) - .004; for (let i = 0; i < n; i++) { const x = two ? (i ? 1 : -1) * w / 4 : 0; box(x, .003, lw, hh - .004, .0052, leaf); const k = 3; for (let r = 0; r < k; r++) { const y0 = .010 + r * (hh - .012) / k, y1 = (hh - .012) / k - .010; box(x, y0, lw - .012, y1, .0062, in1); box(x, y0 + .004, lw - .022, y1 - .008, .0076, leaf); } }
  if (!two) for (const s of [-1, 1]) box(s * w * .44, .003, w * .10, hh - .004, .005, shade(leaf, .9)); b.quad([-w / 2 + .005, hh + .004, .003], [w / 2 - .005, hh + .004, .003], [w / 2 - .005, h - .004, .003], [-w / 2 + .005, h - .004, .003], 0xffd9a0, { mat: M.GLASS }); for (let i = 0; i < 4; i++) box((i - 1.5) * w * .25, hh + .003, .0022, h - hh - .006, .005, shade(leaf, .9)); box(0, hh, w - .002, .0045, .007, leaf);
  b.blob(two ? .007 : lw / 2 - .009, hh * .46, .0085, .0026, .0052, 7, P.gold, { mat: M.METAL, rings: 4 }); box(two ? -w / 4 : 0, hh * .60, .020, .0052, .0085, P.gold, { mat: M.METAL }); b.box(w / 2 + .022, .070, .0015, .008, .013, .003, 0xd8cfbd).box(w / 2 + .022, .076, .0032, .003, .003, .001, IRON);
}
/** A glazed door in the front of a shop: two leaves with a kicking plate, their handles and the step. It covers a panel of the window, w wide and h tall. */
export function shopDoor(b, w, h, col, wood) {
  const c = wood ? 0x4a2f1e : shade(col, .62), f = .0046, box = (x, y, W0, H0, d, q, o) => b.box(x, y, d / 2, W0, H0, d, q, o); for (const s of [-1, 1]) { box(s * w / 2, 0, .0058, h, .0150, c); box(s * f * .5, .004, f * .7, h - .006, .0132, c); box(s * (w / 2 - .004), .004, .005, h - .008, .0128, c); box(s * w / 4, .004, w / 2 - .006, .026, .0126, c); box(s * w / 4, .009, w / 2 - .016, .016, .0136, shade(c, 1.35)); box(s * w / 4, h * .82, w / 2, .005, .0128, c); b.beam([s * .0085, h * .36, .0165], [s * .0085, h * .60, .0165], .0011, P.gold, { mat: M.METAL }); for (const y of [.36, .60]) b.beam([s * .0085, h * y, .012], [s * .0085, h * y, .0165], .0009, P.gold, { mat: M.METAL }); }
  box(0, h, w + .008, .006, .0155, c); box(0, -.002, w + .012, .006, .026, 0xb9ab8e, STONEY);
}
/** The flap in front of an awning, with the name, and the iron arms that hold it. The builder stands at the middle of its lower edge. */
export function flap(b, w, rise, run, col, text) { const h = .021, c = col === P.white ? P.teal : col; b.box(0, -h, .001, w, h, .0016, c); if (text) words(b, text, 0, -h + .001, .0026, Math.min(w * .96, .32), h - .002, c, false, 0xfff3d8); const n = Math.max(3, Math.round(w / .022)); for (let i = 0; i < n; i++) b.lathe((i + .5) * w / n - w / 2, -h, .001, [[w / n * .48, 0], [w / n * .36, -.0045], [0, -.0062]], 8, i % 2 ? P.white : c, { sz: .10 }); for (const s of [-1, 1]) b.beam([s * (w / 2 - .008), 0, 0], [s * (w / 2 - .008), -.012, -run], .0012, IRON); b.beam([-w / 2 + .004, .001, 0], [w / 2 - .004, .001, 0], .0014, 0xc9ccc8, { mat: M.METAL }); }
/** A sign that hangs over the pavement, read from both sides. The builder stands on the wall at the height of its foot. */
export function blade(b, text, col, glow) {
  const h = .026, w = Math.min(.074, h * ratio(text) * .80 + .010), z0 = .010; b.beam([0, h + .006, 0], [0, h + .006, z0 + w], .0011, IRON); b.beam([0, h + .020, 0], [0, h + .006, z0 + w * .8], .0007, IRON); for (const q of [.15, .85]) b.beam([0, h, z0 + w * q], [0, h + .006, z0 + w * q], .0006, IRON); b.box(0, 0, z0 + w / 2, .0036, h, w, shade(col, .8)); for (const s of [1, -1]) b.at(s * .0018, 0, z0 + w / 2, s * Math.PI / 2, q => words(q, text, 0, .0015, .0012, w - .003, h - .003, col, glow));
}
/** The way into an office: a glass porch over the pavement, a frame, a bar on each leaf, the name on its edge. */
export function lobby(b, w, h, acc, name) {
  const c = shade(acc, .7), y = Math.min(h * .80, .150), box = (x, yy, z, W0, H0, d, q, o) => b.box(x, yy, z, W0, H0, d, q, o); box(0, y, .032, w + .06, .010, .064, 0xe6e2d8); box(0, y - .003, .032, w + .05, .003, .054, 0xffe9c4, { mat: M.LAMP, bottom: true }); for (const s of [-1, 1]) { box(s * w / 2, 0, .007, .007, y, .014, c); box(s * .0022, 0, .006, .0034, y, .011, c); box(s * w * .25, y * .42, .0135, w * .30, .0036, .0024, 0xd8dcdc, { mat: M.METAL }); b.beam([s * (w / 2 + .024), y + .010, .056], [s * (w / 2 + .024), y + .040, 0], .0011, IRON); } box(0, -.002, .016, w + .02, .005, .034, 0x8f8a80, STONEY); box(0, .004, .010, w * .7, .0012, .020, 0x3a3b40);
  words(b, name, 0, y + .010, .0625, Math.min(w + .056, .034 * ratio(name)), .028, c, true, 0xfff3d8);
}
/** Corner stones, long and short, up a side of the wall. */
export function quoins(b, wide, tall, col) { const c = shade(col, 1.10), n = Math.floor((tall - .03) / .030); for (let i = 0; i < n; i++) { const w = i % 2 ? .030 : .021; for (const x of [w / 2 - .002, wide - w / 2 + .002]) b.box(x, .028 + i * .030, .0022, w, .0262, .0056, c, STONEY); } }
/** Plaster over the painted wall, with the shade the town gives to the foot of its houses. */
export function plaster(b, x0, x1, y0, y1, z, col, up = 0) { const n = Math.max(1, Math.ceil((y1 - y0) / .05)), at = y => { const t = Math.min(1, Math.max(0, (y + up) / .32)); return shade(col, (.74 + .26 * t * t * (3 - 2 * t)) ** (1 / 2.2)); }; for (let k = 0; k < n; k++) { const a = y0 + (y1 - y0) * k / n, c = y0 + (y1 - y0) * (k + 1) / n, i = b.vert(x0, a, z, 0, 0, 1, 0, 0, at(a), M.PLASTER, col, 0); b.vert(x1, a, z, 0, 0, 1, 0, 0, at(a), M.PLASTER, col, 0); b.vert(x1, c, z, 0, 0, 1, 0, 0, at(c), M.PLASTER, col, 0); b.vert(x0, c, z, 0, 0, 1, 0, 0, at(c), M.PLASTER, col, 0); b.i.push(i, i + 1, i + 2, i, i + 2, i + 3); } }
