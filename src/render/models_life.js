// The buildings of the systems of "vita": E - Manutenzione, F - Protezione civile. Same kit and same rules as the others.
import { M, W, P, shade, lot, lawn, tree, hedge, flowers, bench, umbrella, lamp, flag, ac, antenna, fence, car, container } from './kit.js';

export const LIFE_MODELS = {
  // E: a shed of the works, heaps of gravel and sand, pipes in a stack, a steam roller
  e_yard(b) {
    lot(b, 2, 2, 0xa89878, M.MATTE); b.block(-.3, .02, -.5, 1.2, .42, .7, 0xc98a4b, { style: W.GATE, acc: 0x4a5a50, cw: .4, ch: .42, noTop: true }); b.gable(-.3, .44, -.5, 1.2, .2, .7, 0x6b5f55, { wall: 0xc98a4b, mat: M.RIBBED });
    b.block(.62, .02, -.62, .42, .34, .42, 0xf0e4c8, { style: W.SMALL, acc: 0x3f6f80, cw: .2, ch: .3, noTop: true }); b.hip(.62, .36, -.62, .42, .13, .42, P.roofs[1]);
    for (const [x, z, s, c] of [[.62, .1, .26, 0x9a958a], [.66, .55, .21, 0xd9bd84]]) b.lathe(x, .02, z, [[s, 0], [s * .55, s * .42], [0, s * .62]], 9, c, { smooth: false }); for (const x of [.42, .87]) b.box(x, .02, .32, .03, .13, .8, 0x8a7d68);
    for (const [x, y] of [[-.78, .055], [-.66, .055], [-.54, .055], [-.72, .15], [-.6, .15], [-.66, .245]]) b.beam([x, y + .02, .12], [x, y + .02, .82], .052, 0xb5735a, { caps: true });
    b.at(-.08, .02, .52, .5, k => { k.beam([-.1, .09, .16], [.1, .09, .16], .09, 0x5b5f5c, { caps: true }); k.beam([-.1, .11, -.13], [.1, .11, -.13], .11, 0x5b5f5c, { caps: true }); k.box(0, .12, 0, .13, .09, .26, 0x2f6b4f).box(0, .21, .08, .04, .13, .04, 0x2b2f33).box(0, .3, -.08, .19, .015, .2, 0xc8503a); for (const x of [-.08, .08]) k.box(x, .2, -.08, .01, .1, .01, 0x2b2f33); });
    fence(b, 1.86, 1.86, 0x7d8386, .13); lamp(b, .2, .86, .34);
  },
  // E: a lawn lower than the street, with water at the bottom after the rain
  e_basin(b) {
    lot(b, 2, 2, P.grass, M.GRASS); b.lathe(.05, .015, .02, [[.82, .035], [.74, .05], [.6, .02], [.5, .012]], 22, 0x8fae5a, { sx: 1.05, sz: .92 }); b.disc(.05, .036, .02, .5, 20, 0x6fb7bb, { mat: M.POOL, sx: 1.15 });
    for (let k = 0; k < 11; k++) { const t = k * .571 + .2, r = .5 + (k % 3) * .035; b.at(.05 + Math.cos(t) * r * 1.1, .03, .02 + Math.sin(t) * r * .92, t, q => { for (const x of [-.03, 0, .03]) q.box(x, 0, x * .5, .008, .13 + (k % 4) * .02, .008, 0x7d8f3f); }); }
    b.block(-.74, .02, -.72, .26, .16, .22, 0xb9b2a2, { style: W.BARS, acc: 0x4a4f4a, cw: .13, ch: .16 }); b.box(-.4, .05, -.62, .5, .02, .09, P.wood); for (const x of [-.6, -.4, -.2]) b.box(x, .02, -.62, .02, .05, .07, P.woodD);
    tree.leaf(b, .8, .02, -.78, .52); tree.leaf(b, -.8, .02, .74, .44); tree.olive(b, .82, .02, .76, .36); bench(b, .3, .84, Math.PI); hedge(b, 0, -.93, 1.7, .05, .07); flowers(b, .62, .84, .24, .09, P.yellow);
  },
  // E: five floors of cars and a ramp like a snail
  e_silo(b) {
    lot(b, 2, 2, P.paving); const H = .215, cols = [0xd6d2c8, 0xb8402f, 0x3f6f95, 0xe0b04a, 0x4c5257, 0x7fa08a]; for (let f = 0; f < 5; f++) {
      const y = .02 + f * H; b.box(-.16, y, -.06, 1.42, .035, 1.56, 0xe9e2d2, { top: 0x7b7a78 }).box(-.16, y + .035, .71, 1.42, .06, .02, 0xf4efe2).box(-.16, y + .035, -.83, 1.42, .06, .02, 0xf4efe2).box(-.86, y + .035, -.06, .02, .06, 1.52, 0xf4efe2);
      for (const x of [-.8, -.16, .48]) for (const z of [-.76, .64]) b.box(x, y, z, .05, H, .05, 0xd8cfba); if (!b.far) for (let k = 0; k < 6; k++) if ((k * 7 + f * 5) % 4) { car(b, -.7 + k * .21, .5, 0, cols[(k + f * 2) % 6], y + .03); car(b, -.7 + k * .21, -.58, 0, cols[(k * 3 + f) % 6], y + .03); }
    }
    b.box(-.16, .02 + 5 * H, -.06, 1.42, .035, 1.56, 0xe9e2d2, { top: 0x8a8986 }); for (let k = 0; k < 4; k++) car(b, -.62 + k * .32, .2, 0, cols[k], .055 + 5 * H); b.cyl(.72, .02, .5, .22, .22, 5 * H + .1, 18, 0xf0c98a, { noTop: true }); for (let f = 0; f < 5; f++) b.cyl(.72, .1 + f * H, .5, .235, .235, .05, 18, 0x9c4a34, { noTop: true }); b.disc(.72, .12 + 5 * H, .5, .22, 18, 0x9c4a34);
    b.block(.72, .02, -.5, .3, 5 * H + .16, .34, 0xf4efe2, { style: W.STRIP, acc: 0x3f6f80, cw: .3, ch: .215 }); b.box(.72, 5 * H + .06, -.31, .17, .17, .02, 0x1d5f8f).box(.7, 5 * H + .08, -.297, .025, .13, .006, P.white).box(.735, 5 * H + .15, -.297, .06, .025, .006, P.white).box(.76, 5 * H + .12, -.297, .02, .06, .006, P.white).box(.735, 5 * H + .11, -.297, .06, .02, .006, P.white); b.box(-.16, .02, .8, .5, .15, .03, 0x3b3b3b);
  },
  // F: maps on the walls, a siren on the tower, a van always with a full tank
  f_hall(b) {
    lot(b, 2, 1, P.paving); b.block(-.28, .02, -.1, 1.1, .56, .56, 0xefe3cc, { style: W.SHUTTER, acc: 0x9c4327, cw: .22, ch: .28, noTop: true }); b.hip(-.28, .58, -.1, 1.1, .17, .56, P.roofs[0]); b.block(.42, .02, -.1, .32, .34, .5, 0xe4d3b2, { style: W.GATE, acc: 0xb4472a, cw: .3, ch: .34, top: 0x8c8578 });
    b.block(-.72, .02, -.24, .24, .92, .24, 0xf5ecd9, { style: W.SMALL, acc: 0x5f6b66, cw: .24, ch: .46, noTop: true }); b.box(-.72, .94, -.24, .3, .03, .3, P.trim); for (const [x, z] of [[-.1, 0], [.1, 0], [0, -.1], [0, .1]]) b.box(-.72 + x, .97, -.24 + z, .06, .06, .06, 0xc8503a); antenna(b, -.72, 1.0, -.24, .42); antenna(b, .1, .72, -.1, .3); b.lathe(.5, .37, -.18, [[.02, 0], [.09, .05], [.11, .09]], 10, P.white);
    b.box(-.28, .02, .2, .22, .22, .03, 0x6b3f2a).box(-.28, .3, .19, .5, .09, .02, 0x1d5f8f); b.at(.68, .02, .26, .2, k => k.box(0, .02, 0, .13, .11, .3, 0xf0c14d).box(0, .08, .11, .12, .04, .06, 0x35474f).box(0, .05, 0, .134, .02, .31, 0xb4472a).box(0, .13, .06, .05, .02, .03, 0x4f8fd0, { mat: M.BEACON })); flag(b, .76, .02, -.36, .62); hedge(b, -.6, .42, .6, .06, .07); lamp(b, .3, .42);
  },
  // F: a low house round a yard, long tables under the trees, a small bell
  f_shelter(b) {
    lot(b, 2, 2, P.paving); const c = 0xf2dcb0, st = { style: W.ARCADE, acc: 0x7a4a34, cw: .25, ch: .3, noTop: true }; b.block(0, .02, -.6, 1.7, .32, .5, c, st); b.gable(0, .34, -.6, 1.7, .18, .5, P.roofs[1], { wall: c }); b.block(-.64, .02, .08, .42, .3, .86, shade(c, 1.05), { ...st, style: W.SHUTTER, acc: 0x3a7d6d }); b.gable(-.64, .32, .08, .42, .15, .86, P.roofs[0], { axis: 'z', wall: shade(c, 1.05) });
    b.box(0, .5, -.6, .2, .22, .06, P.trim).box(0, .72, -.6, .24, .03, .1, P.roofs[1]); b.lathe(0, .56, -.6, [[.05, 0], [.035, .05], [.012, .08]], 8, 0xc9a24a); lawn(b, .3, .4, .9, .8, P.grassL);
    for (const z of [.18, .58]) { b.box(.28, .1, z, .56, .02, .13, P.wood); for (const x of [.06, .5]) b.box(x, .03, z, .02, .07, .1, P.woodD); for (const s of [-.12, .12]) b.box(.28, .065, z + s, .56, .014, .05, P.woodD); } umbrella(b, .28, .18, 0xc8503a, .2); umbrella(b, .28, .58, 0x3a9d95, .2); tree.leaf(b, .8, .02, .82, .5); tree.leaf(b, .82, .02, -.1, .46); flowers(b, -.2, .86, .5, .08, P.bloom); bench(b, -.28, .5, Math.PI / 2); lamp(b, -.34, .86); ac(b, .6, .34, -.3); container(b, -.84, .02, .84, 1.57, 0x4f7f9a);
  },
};
