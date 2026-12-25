// Energy, water, waste and transport buildings.
import { M, W, P, shade, lot, lawn, tree, hedge, flowers, bench, umbrella, lamp, flag, chimney, coolingTower, tank, ac, antenna, fence, wall, car, carPark, boat, steps, columns, container, balcony } from './kit.js';

export const INFRA = {
  pp_coal(b, r) {
    lot(b, 4, 4, 0x8c7c68, M.MATTE); const br = 0xa65d42;
    b.block(-.55, .02, -.75, 1.9, 1.0, .95, br, { style: W.FACTORY, acc: 0x2f3438, cw: .3, ch: .5, noTop: true }); b.gable(-.55, 1.02, -.75, 1.9, .28, .95, 0x5f4a42, { wall: br, mat: M.RIBBED });
    b.block(-.55, .02, .02, 1.9, .55, .6, shade(br, 1.1), { style: W.ARCH, acc: 0x3b3b3b, cw: .24, ch: .5, top: 0x6b5f55 });
    for (const x of [-1.15, -.55, .05]) chimney(b, x, .2, -1.45, .15, 2.55, 0xb44a33);
    // coal heaps, conveyor, rail hopper
    for (const [x, z, s] of [[1.15, .95, .52], [.45, 1.25, .40], [1.45, .25, .34]]) b.lathe(x, .02, z, [[s, 0], [s * .55, s * .42], [0, s * .62]], 9, 0x2d2b2d, { smooth: false });
    b.beam([1.1, .28, .9], [.35, 1.05, -.6], .055, 0x7d8386, { caps: true }); for (const t of [.25, .6]) b.box(1.1 - .75 * t, .02, .9 - 1.5 * t, .04, .28 + .77 * t, .04, P.steelD);
    b.block(1.2, .02, -1.2, .7, .8, .9, 0x9a8f80, { style: W.STRIP, acc: 0x6a6258, cw: .3, ch: .27 }); ac(b, 1.1, .82, -1.3, 1.6); b.box(-1.5, .02, .95, .6, .3, .5, 0xc9b28c, { top: 0x8d5a42 }); car(b, -.9, 1.5, 0, 0xc8902f); car(b, -.6, 1.5, 0, 0x4c5257);
  },
  pp_oil(b, r) {
    lot(b, 4, 4, 0xa9997f, M.MATTE);
    b.block(-.7, .02, -.8, 1.6, .8, 1.0, 0xd8c39a, { style: W.FACTORY, acc: 0x3d5866, cw: .32, ch: .4, top: 0x8a7e6d }); b.box(-.7, .82, -.8, .9, .18, .5, 0x3d6b7a, { mat: M.RIBBED });
    for (const x of [-1.2, -.2]) chimney(b, x, .4, -1.52, .13, 2.0, P.orange);
    for (const [x, z] of [[1.1, -1.05], [1.1, .15], [1.1, 1.3]]) tank(b, x, z, .48, .55, 0xf0e6d0, { band: P.orange });
    b.box(1.1, .02, .1, 1.3, .1, .03, P.stoneD); for (let i = 0; i < 4; i++) b.beam([-.6, .12 + i * .035, .9 - i * .05], [.62, .12 + i * .035, .9 - i * .05], .014, [P.red, P.steel, P.teal, P.yellow][i]); b.beam([-.6, .12, .9], [-.6, .12, -.3], .014, P.red);
    // distillation columns
    for (const [x, h] of [[-1.35, 1.15], [-1.05, .9], [-.8, .65]]) { b.cyl(x, .02, .95, .075, .075, h, 9, 0xc9cfcd, { mat: M.METAL }); b.dome(x, .02 + h, .95, .075, .05, 9, 0xc9cfcd); for (let k = 1; k < 4; k++) b.lathe(x, h * k / 4, .95, [[.10, 0], [.10, .02]], 9, P.steelD); }
    b.beam([-1.35, .9, .95], [-1.05, .9, .95], .012, P.steel); fence(b, 3.8, 3.8, 0x7f7a6e);
  },
  pp_gas(b, r) {
    lot(b, 4, 4, 0xb9ad93, M.MATTE); lawn(b, 1.0, 1.2, 1.6, 1.2);
    for (const x of [-1.05, -.05]) { b.block(x, .02, -.7, .78, .6, 1.5, 0xdfe3dc, { style: W.STRIP, acc: P.blue, cw: .4, ch: .3, top: 0xb9c1be }); b.box(x, .62, -.35, .5, .22, .7, 0x5f93a8, { mat: M.RIBBED }); chimney(b, x, .02, -1.62, .11, 1.25, P.blue); b.beam([x, .5, -1.4], [x, .5, -1.62], .08, P.steel); }
    // spherical gas holders on legs
    for (const [x, z] of [[1.15, -1.1], [1.15, -.05]]) { b.blob(x, .18, z, .42, .84, 14, 0xf6f1e4, { rings: 7, mat: M.METAL }); b.lathe(x, .56, z, [[.435, 0], [.435, .05]], 14, P.blue); for (let k = 0; k < 6; k++) { const t = k / 6 * 6.283; b.beam([x + Math.cos(t) * .42, .02, z + Math.sin(t) * .42], [x + Math.cos(t) * .40, .55, z + Math.sin(t) * .40], .017, P.steelD); } }
    b.block(-.9, .02, 1.2, 1.0, .35, .5, 0xead9b8, { style: W.SMALL, cw: .2, ch: .35, top: 0xc77a50 }); carPark(b, .1, 1.35, 4, 1, r); tree.cypress(b, 1.6, .02, 1.6, .6); tree.cypress(b, .6, .02, 1.6, .55); tree.leaf(b, 1.1, .02, 1.3, .5); fence(b, 3.8, 3.8, 0x8b9a94);
  },
  pp_hydro(b) {
    lot(b, 1, 1, P.stone, M.STONE); b.block(-.12, .02, -.05, .5, .42, .55, 0xe6d3ad, { style: W.ARCH, acc: 0x3f6f80, cw: .17, ch: .4 }); b.gable(-.12, .44, -.05, .5, .17, .55, P.roofs[1], { axis: 'z' });
    // big spinning-looking turbine drum with penstock
    b.at(.30, .22, .05, 0, k => { for (let i = 0; i < 10; i++) { const t = i / 10 * 6.283; k.beam([0, Math.sin(t) * .03, Math.cos(t) * .03], [0, Math.sin(t) * .23, Math.cos(t) * .23], .012, P.wood); k.beam([-.05, Math.sin(t) * .23, Math.cos(t) * .23], [.05, Math.sin(t) * .23, Math.cos(t) * .23], .014, P.woodD); const u = t + .628; for (const x of [-.05, .05]) k.beam([x, Math.sin(t) * .22, Math.cos(t) * .22], [x, Math.sin(u) * .22, Math.cos(u) * .22], .010, P.wood); } });
    b.beam([.3, .5, -.45], [.3, .36, -.12], .06, 0x5f93a8); b.box(.3, .02, .38, .26, .03, .16, 0x59b8c0, { mat: M.POOL }); b.box(-.35, .02, .38, .08, .14, .08, 0x8d8a80);
  },
  pp_wind(b) { // tower only; rotor is animated separately
    lot(b, 1, 1, P.grass, M.GRASS); b.cyl(0, .02, 0, .16, .13, .05, 10, P.concrete); b.lathe(0, .06, 0, [[.062, 0], [.045, .8], [.028, 1.62]], 10, 0xf4efe4); b.box(0, 1.60, -.03, .085, .085, .22, 0xf4efe4).box(0, 1.685, -.09, .02, .03, .02, 0xff4030, { mat: M.BEACON }); b.box(.28, .02, .28, .14, .12, .1, 0xd9ccb0, { top: P.teal }); tree.bush(b, -.3, .02, .25, .08);
  },
  pp_solar(b, r) {
    lot(b, 4, 4, P.grassL, M.GRASS);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { if (i === 3 && j > 3) continue; const x = -1.38 + i * .92, z = -1.6 + j * .62; b.quad([x - .41, .10, z + .19], [x + .41, .10, z + .19], [x + .41, .36, z - .15], [x - .41, .36, z - .15], 0x1f3f6b, { mat: M.SOLAR, uv: [1, .5] }); b.quad([x + .41, .08, z + .19], [x - .41, .08, z + .19], [x - .41, .34, z - .15], [x + .41, .34, z - .15], 0xb8bcb8); for (const s of [-.3, .3]) b.box(x + s, .02, z - .08, .02, .28, .02, P.steel); }
    b.block(1.4, .02, 1.25, .7, .34, .5, 0xf1e6cf, { style: W.SMALL, cw: .23, ch: .34, top: P.teal }); b.box(1.2, .02, .85, .25, .16, .16, 0xd6d2c6); antenna(b, 1.65, .36, 1.15, .4); flowers(b, 1.4, 1.75, .9, .1, P.lavender); fence(b, 3.86, 3.86, 0x9aa79a);
  },
  pp_nuclear(b, r) {
    lot(b, 4, 4, 0xc6bca4, M.PAVE); coolingTower(b, -1.05, .02, -1.0, .72, 1.75); coolingTower(b, .75, .02, -1.05, .72, 1.75);
    b.cyl(-.65, .02, .75, .48, .48, .62, 20, 0xefe7d6, { noTop: true }); b.dome(-.65, .64, .75, .48, .38, 20, 0xf7f1e4); b.lathe(-.65, .50, .75, [[.487, 0], [.487, .07]], 20, P.yellow);
    b.block(.55, .02, .75, 1.3, .55, .75, 0xe0d5bd, { style: W.STRIP, acc: 0x4a7d83, cw: .3, ch: .28, top: 0xaaa292 }); b.box(.4, .57, .75, .6, .12, .4, 0x4a7d83, { mat: M.RIBBED }); ac(b, .95, .57, .65, 1.5);
    chimney(b, 1.45, .02, .2, .055, 1.5, P.red); b.beam([-.2, .35, .75], [.0, .35, .75], .09, P.steel); for (const x of [-.95, -.65, -.35]) b.quad([x - .06, .1, 1.235], [x + .06, .1, 1.235], [x + .06, .32, 1.235], [x - .06, .32, 1.235], P.steelD);
    b.box(1.5, .02, 1.5, .4, .24, .34, 0xead9b8, { top: P.roofs[0] }); carPark(b, .55, 1.62, 6, 1, r); wall(b, 3.86, 3.86, .14, 0xb8ae98, .3, .04);
  },
  pp_tidal(b) {
    lot(b, 2, 2, 0xcfc4ab, M.PAVE); b.box(0, .02, .45, 1.9, .10, .85, 0x3fa7b4, { mat: M.POOL, topMat: M.POOL });
    b.box(0, .02, -.02, 1.9, .5, .20, 0xd9d1bf, { mat: M.STONE }); for (let i = 0; i < 4; i++) { const x = -.69 + i * .46; b.quad([x - .15, .04, .085], [x + .15, .04, .085], [x + .15, .36, .085], [x - .15, .36, .085], 0x24404a); for (let k = 0; k < 3; k++) b.beam([x, .2, .10], [x + Math.cos(k * 2.094 + i) * .13, .2 + Math.sin(k * 2.094 + i) * .13, .10], .016, P.orange); b.box(x + .23, .02, -.02, .1, .72, .26, 0xc7bda9).box(x + .23, .74, -.02, .14, .06, .3, P.teal); }
    b.block(-.3, .02, -.62, 1.1, .45, .5, 0xf1e6cf, { style: W.PORTHOLE, acc: P.teal, cw: .22, ch: .22, noTop: true }); b.lathe(-.3, .47, -.62, [[.5, 0], [.42, .14], [0, .22]], 14, P.teal, { sx: 1.12, sz: .55 }); antenna(b, .65, .02, -.7, .8); lamp(b, .8, -.5);
  },
  pp_geo(b, r) {
    lot(b, 3, 3, 0xb58f68, M.MATTE); for (const [x, z, s] of [[-.95, .85, .30], [.05, 1.05, .20], [1.1, .95, .24]]) { b.lathe(x, .02, z, [[s * 1.4, 0], [s, s * .30], [s * .7, s * .34]], 11, 0x9b6d4d, { smooth: false }); b.disc(x, .02 + s * .31, z, s * .72, 11, 0x4fd0c8, { mat: M.POOL }); b.smokeAt(x, .1 + s * .3, z, s * .4, 1); }
    b.block(.35, .02, -.75, 1.5, .55, .8, 0xe9ddc3, { style: W.STRIP, acc: 0xc8603d, cw: .3, ch: .28, noTop: true }); b.lathe(.35, .57, -.75, [[.42, 0], [.36, .16], [.22, .27], [0, .32]], 12, 0xc8603d, { sx: 1.75, sz: .95 });
    for (const x of [-1.15, -.75]) { b.cyl(x, .02, -.85, .15, .12, 1.0, 12, 0xe4dccb, { noTop: true }); b.lathe(x, .8, -.85, [[.14, 0], [.13, .1]], 12, P.orange); b.disc(x, 1.0, -.85, .12, 10, 0x4b443c); }
    for (const [x, z] of [[-.95, .85], [.05, 1.05], [1.1, .95]]) { b.beam([x, .12, z - .2], [x * .5 + .1, .22, -.1], .035, 0xd9dcd6, { mat: M.METAL }).beam([x * .5 + .1, .22, -.1], [x * .5 + .1, .22, -.4], .035, 0xd9dcd6, { mat: M.METAL }); } tree.bush(b, 1.3, .02, .3, .12, 0x9aa35c); tree.bush(b, -1.3, .02, 0, .1, 0x9aa35c);
  },
  pp_fusion(b, r) {
    lot(b, 4, 4, 0xe4ddcd, M.PAVE); const R = 1.15; // torus on a stepped plinth
    b.cyl(0, .02, -.1, 1.62, 1.55, .16, 28, 0xd3cab6); const ring = 26; for (let i = 0; i < ring; i++) { const t0 = i / ring * 6.2832, t1 = (i + 1) / ring * 6.2832; for (let k = 0; k < 8; k++) { const a0 = k / 8 * 6.2832, a1 = (k + 1) / 8 * 6.2832, q = (t, a) => [Math.cos(t) * (R + Math.cos(a) * .3), .5 + Math.sin(a) * .3, -.1 + Math.sin(t) * (R + Math.cos(a) * .3)]; b.quad(q(t0, a0), q(t0, a1), q(t1, a1), q(t1, a0), i % 2 ? 0xf6f2e8 : 0xdfe6e4, { mat: k === 0 || k === 7 ? M.NEON : M.METAL }); if (k === 0 || k === 7) for (let z = b.c.length - 16; z < b.c.length; z += 4) { b.c[z] = 70; b.c[z + 1] = 226; b.c[z + 2] = 214; } } }
    b.lathe(0, .18, -.1, [[.55, 0], [.42, .5], [.30, 1.1], [.36, 1.35], [0, 1.6]], 16, 0xf6f2e8); b.lathe(0, .95, -.1, [[.345, 0], [.325, .14]], 16, 0x54e6d6, { mat: M.NEON }); b.lathe(0, .60, -.1, [[.43, 0], [.41, .10]], 16, 0x54e6d6, { mat: M.NEON }); antenna(b, 0, 1.75, -.1, .5);
    for (let i = 0; i < 6; i++) { const t = i / 6 * 6.2832 + .26; b.beam([Math.cos(t) * .45, .75, -.1 + Math.sin(t) * .45], [Math.cos(t) * .95, .62, -.1 + Math.sin(t) * .95], .055, 0xcfd6d3, { mat: M.METAL }); }
    b.block(0, .02, 1.6, 1.3, .3, .45, 0xf6f2e8, { style: W.CURTAIN, acc: 0x58b7bf, cw: .16, ch: .3, top: P.teal }); for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.55]) tree.cypress(b, x, .02, z, .7);
  },
  w_pump(b) {
    lot(b, 1, 1, P.paving); b.cyl(-.1, .02, -.05, .26, .26, .30, 14, 0xe8d6b2, { noTop: true, mat: M.STONE }); b.lathe(-.1, .32, -.05, [[.30, 0], [.18, .13], [0, .18]], 14, P.blue); b.box(-.1, .49, -.05, .05, .07, .05, P.trim);
    b.beam([.12, .12, -.05], [.40, .12, -.05], .045, P.blue).beam([.38, .12, -.05], [.38, .12, .4], .045, P.blue); b.at(.38, .22, .15, 0, k => { for (let i = 0; i < 6; i++) { const t = i / 6 * 6.283, u = t + 1.047; k.beam([Math.cos(t) * .07, 0, Math.sin(t) * .07], [Math.cos(u) * .07, 0, Math.sin(u) * .07], .010, P.red); } }); b.box(.38, .15, .15, .015, .08, .015, P.dark);
    b.quad([-.17, .02, .215], [-.03, .02, .215], [-.03, .2, .215], [-.17, .2, .215], P.shutters[4]); tree.bush(b, -.36, .02, .34, .07);
  },
  w_tower(b) {
    lot(b, 2, 2, P.grass, M.GRASS); b.disc(0, .025, 0, .72, 18, P.paving, { mat: M.PAVE });
    for (let i = 0; i < 6; i++) { const t = i / 6 * 6.283, c = Math.cos(t), s = Math.sin(t); b.beam([c * .46, .02, s * .46], [c * .34, 1.2, s * .34], .045, 0xe9dcc0); const u = t + 1.047; for (const [h, q] of [[.42, .425], [.82, .385]]) b.beam([c * q, h, s * q], [Math.cos(u) * q, h, Math.sin(u) * q], .025, 0xd9caa8); }
    b.cyl(0, .02, 0, .10, .10, 1.2, 10, 0xcdbf9f); b.lathe(0, 1.18, 0, [[.30, 0], [.55, .16], [.58, .55], [.60, .57], [.60, .62]], 18, 0xf4e7cb, { cols: [0xd9c8a2, 0xf4e7cb, P.blue, P.blue] }); b.lathe(0, 1.80, 0, [[.62, 0], [.34, .17], [.07, .25], [.05, .34], [0, .36]], 18, P.roofs[0], { mat: M.TILES, uv: [4, .5] });
    b.lathe(0, 1.46, 0, [[.588, 0], [.592, .06]], 18, P.blue); tree.cypress(b, -.78, .02, -.7, .62); tree.leaf(b, .72, .02, .68, .42); bench(b, 0, .8);
  },
  w_treat(b) {
    lot(b, 2, 2, 0xc9c0ab, M.PAVE); for (const [x, z] of [[-.5, -.42], [.42, -.42], [.42, .48]]) { b.lathe(x, .02, z, [[.40, 0], [.40, .16], [.34, .16], [.34, .10]], 18, 0xe4dcc8, { smooth: false }); b.disc(x, .12, z, .345, 18, x < 0 ? 0x7fa05a : 0x49b3bd, { mat: M.POOL }); b.beam([x - .36, .20, z], [x + .36, .20, z], .018, P.steel).cyl(x, .1, z, .05, .05, .13, 8, P.orange); }
    b.block(-.5, .02, .52, .62, .36, .6, 0xefd9b4, { style: W.ARCH, acc: P.teal, cw: .2, ch: .36, noTop: true }); b.hip(-.5, .38, .52, .62, .16, .6, P.roofs[1]); b.beam([-.1, .08, -.42], [.02, .08, -.42], .04, P.teal); hedge(b, 0, .94, 1.7, .05);
  },
  w_desal(b, r) {
    lot(b, 3, 3, 0xd3c8b0, M.PAVE); b.block(-.45, .02, -.8, 1.8, .55, .9, 0xf2eee2, { style: W.STRIP, acc: P.blue, cw: .3, ch: .28, noTop: true }); for (let i = 0; i < 4; i++) b.lathe(-1.12 + i * .45, .57, -.8, [[.225, 0], [.16, .14], [0, .2]], 12, 0x4d9cc4, { sz: 2 });
    for (let j = 0; j < 5; j++) for (const y of [.08, .17]) b.beam([-1.25, y, .05 + j * .13], [.25, y, .05 + j * .13], .038, j % 2 ? 0x5fb3cf : 0xe9eef0, { mat: M.METAL, caps: true }); for (const x of [-1.28, .28]) b.box(x, .02, .31, .06, .26, .72, P.steelD);
    tank(b, 1.0, -.8, .36, .7, 0xf2eee2, { band: P.blue }); tank(b, 1.0, .1, .36, .5, 0xf2eee2, { band: P.blue }); b.beam([.6, .1, 1.1], [.6, .1, 1.5], .07, P.blue).beam([.9, .1, .5], [.9, .1, 1.5], .07, P.teal); for (const x of [-1.05, -.65, -.25]) { b.lathe(x, .02, 1.12, [[.17, 0], [.03, .34], [0, .36]], 10, 0xfbfaf6, { smooth: false }); } tree.palm(b, 1.3, .02, 1.2, .55);
  },
  g_landfill(b, r) {
    lot(b, 3, 3, 0x9a7b56, M.MATTE); b.lathe(-.25, .02, -.35, [[1.05, 0], [.9, .22], [.55, .45], [.2, .58], [0, .6]], 11, 0x86704c, { smooth: false }); b.lathe(.75, .02, .65, [[.55, 0], [.35, .22], [0, .3]], 9, 0x7a6547, { smooth: false });
    const c = [0xd9d3c4, 0x4a7fa5, 0xc65b3f, 0xe1b84a, 0x3e4245, 0x7ba05c, 0xe9e4d8]; for (let i = 0; i < (b.hi ? 90 : 26); i++) { const t = r() * 6.283, q = Math.sqrt(r()) * .95, y = .60 * (1 - Math.pow(q / 1.02, 1.6)), s = r.range(.03, .075); b.at(-.25 + Math.cos(t) * q, .0 + y, -.35 + Math.sin(t) * q, r() * 3, k => k.box(0, 0, 0, s, s * .9, s * 1.3, r.pick(c))); }
    b.at(.45, .50, -.25, .7, k => { k.box(0, .05, 0, .16, .08, .24, P.yellow).box(0, .13, -.03, .11, .09, .1, 0x35474f, { top: P.yellow }).box(0, .02, .15, .24, .10, .02, P.steelD); for (const s of [-1, 1]) k.box(s * .09, 0, 0, .04, .07, .25, P.dark); });
    b.block(1.1, .02, -1.15, .5, .3, .35, 0xe8d5af, { style: W.SMALL, cw: .25, ch: .3, top: P.roofs[2] }); fence(b, 2.85, 2.85, 0x77705f, .22); tree.bush(b, 1.3, .02, -.4, .1, 0x8b8a55);
  },
  g_recycle(b, r) {
    lot(b, 2, 2, 0xc9c0ab, M.PAVE); b.block(-.2, .02, -.42, 1.4, .46, .85, 0xf0e8d4, { style: W.STRIP, acc: 0x5f9c4c, cw: .28, ch: .46, noTop: true }); for (let i = 0; i < 3; i++) b.shed(-.67 + i * .467, .48, -.42, .467, .2, .85, 0x5f9c4c, { mat: M.RIBBED, wall: 0xf0e8d4 });
    [0x5f9c4c, 0x3f7fa8, 0xe3b64a, 0xc65b3f, 0xb9b3a4].forEach((c, i) => { const x = -.72 + i * .34; b.box(x, .02, .55, .26, .17, .24, c).box(x, .19, .55, .28, .03, .26, shade(c, .8)); if (i !== 2) for (let k = 0; k < 4; k++) b.box(x + r.range(-.08, .08), .2, .55 + r.range(-.07, .07), .05, .05, .05, shade(c, 1.2)); });
    b.beam([.55, .1, .2], [.75, .55, -.4], .05, P.steelD); b.box(.78, .02, -.45, .25, .5, .4, 0x5f9c4c, { mat: M.RIBBED }); // looping ribbon sign
    b.at(-.2, .82, .05, 0, k => { for (let i = 0; i < 12; i++) { if (i % 4 === 3) continue; const t = i / 12 * 6.283, u = (i + 1) / 12 * 6.283; k.beam([Math.cos(t) * .16, Math.sin(t) * .16, 0], [Math.cos(u) * .16, Math.sin(u) * .16, 0], .024, 0x3c8a3f, { caps: true }); } }); b.box(-.2, .5, .05, .02, .2, .02, P.dark);
  },
  g_incin(b, r) {
    lot(b, 3, 3, 0xc6bca4, M.PAVE); // terraced, brightly tiled
    const c = [0xe8a23c, 0xd4633f, 0x3f8f98, 0xf2e6c9]; b.block(-.3, .02, -.55, 1.9, .75, 1.3, c[3], { style: W.SMALL, acc: c[2], cw: .27, ch: .25 }); b.block(-.55, .77, -.7, 1.2, .5, .9, c[0], { style: W.PORTHOLE, acc: c[1], cw: .24, ch: .25 }); b.block(-.7, 1.27, -.8, .7, .35, .6, c[1], { style: W.PORTHOLE, acc: c[2], cw: .23, ch: .35 });
    for (const [x, z, y] of [[-.05, -.2, .77], [.45, -.9, .77], [-.2, -.95, 1.27]]) tree.leaf(b, x, y, z, .3); b.lathe(1.0, .02, -.85, [[.17, 0], [.13, .7], [.12, 1.9], [.21, 2.0], [.24, 2.14], [.17, 2.26], [.09, 2.32]], 14, 0xf2e6c9, { cols: [c[2], 0xf2e6c9, c[0], c[0], c[1], c[1]] }); b.lathe(1.0, 2.32, -.85, [[.09, 0], [.08, .3]], 12, 0xf2e6c9); b.disc(1.0, 2.61, -.85, .08, 10, 0x2a2622); b.smokeAt(1.0, 2.62, -.85, .07, 1);
    b.box(.2, .02, .55, .9, .42, .55, 0xd9d1bf, { top: 0x9d9686 }); for (const x of [-.05, .4]) b.quad([x - .15, .02, .83], [x + .15, .02, .83], [x + .15, .33, .83], [x - .15, .33, .83], 0x4b4a47); for (const [x, z] of [[-.05, 1.12], [.5, 1.2]]) b.box(x, .05, z, .14, .16, .32, 0x5f9c4c).box(x, .05, z + .2, .13, .11, .08, P.white); tree.cypress(b, -1.2, .02, 1.1, .6); tree.cypress(b, -.95, .02, 1.2, .5);
  },
  t_bus(b, r) {
    lot(b, 2, 2, 0xa9a297, M.PAVE); b.block(-.55, .02, -.5, .7, .5, .8, 0xf3dfb9, { style: W.ARCH, acc: P.teal, cw: .23, ch: .25, top: 0xb7a98c }); b.box(-.55, .52, -.12, .74, .07, .06, P.teal);
    for (const x of [-.02, .42, .86]) b.box(x, .02, -.5, .025, .40, .025, P.white).box(x, .02, .05, .025, .36, .025, P.white); b.at(.42, 0, -.22, 0, k => { k.quad([-.55, .38, .4], [.55, .38, .4], [.55, .48, 0], [-.55, .48, 0], P.teal, { mat: M.RIBBED }).quad([-.55, .48, 0], [.55, .48, 0], [.55, .42, -.5], [-.55, .42, -.5], P.teal, { mat: M.RIBBED }).quad([.55, .37, .4], [-.55, .37, .4], [-.55, .47, 0], [.55, .47, 0], 0xd9d3c4).quad([.55, .47, 0], [-.55, .47, 0], [-.55, .41, -.5], [.55, .41, -.5], 0xd9d3c4); });
    for (const [x, z, c] of [[.18, -.25, P.orange], [.62, -.25, P.orange], [-.4, .55, P.orange]]) b.at(x, .02, z, x < 0 ? 1.2 : 0, k => k.box(0, .03, 0, .15, .17, .46, c).quad([-.0752, .1, -.2], [-.0752, .1, .2], [-.0752, .17, .2], [-.0752, .17, -.2], 0x2f444c).quad([.0752, .1, .2], [.0752, .1, -.2], [.0752, .17, -.2], [.0752, .17, .2], 0x2f444c).quad([-.06, .09, .231], [.06, .09, .231], [.06, .18, .231], [-.06, .18, .231], 0x2f444c).box(0, .2, 0, .13, .01, .42, P.white));
    b.cyl(-.8, .02, .78, .012, .012, .4, 5, P.steelD); b.disc(-.8, .42, .78, .07, 10, P.teal); b.box(-.8, .35, .78, .14, .1, .015, P.teal); bench(b, -.55, .15); tree.leaf(b, .82, .02, .78, .42);
  },
  t_rail(b, r) {
    lot(b, 2, 2, P.paving); const wl = 0xeec08e; b.block(0, .02, -.45, 1.7, .48, .55, wl, { style: W.ARCH, acc: P.shutters[4], cw: .2, ch: .24, noTop: true }); b.hip(0, .50, -.45, 1.7, .17, .55, P.roofs[1]); b.block(0, .02, -.42, .5, .70, .66, shade(wl, 1.06), { style: W.ARCH, acc: P.shutters[4], cw: .25, ch: .35, noTop: true }); b.hip(0, .72, -.42, .5, .16, .66, P.roofs[1]);
    b.box(.60, .5, -.45, .18, .55, .18, wl).lathe(.6, 1.05, -.45, [[.15, 0], [0, .2]], 4, P.roofs[1], { smooth: false }); for (const [x, z, ro] of [[.6, -.357, 0], [.693, -.45, Math.PI / 2]]) b.at(x, .92, z, ro, k => k.box(0, -.055, 0, .11, .11, .006, P.trim).box(0, .0, .004, .008, .04, .004, P.dark).box(.015, -.003, .004, .03, .008, .004, P.dark));
    b.box(0, .02, .15, 1.9, .06, .36, 0xd9cdb4); for (let i = 0; i < 6; i++) b.box(-.8 + i * .32, .08, .15, .022, .30, .022, 0x355a54); b.quad([-.92, .36, .36], [.92, .36, .36], [.92, .44, -.05], [-.92, .44, -.05], 0x5d8f86, { mat: M.RIBBED }); b.quad([.92, .35, .36], [-.92, .35, .36], [-.92, .43, -.05], [.92, .43, -.05], 0xe8e2d2);
    for (const z of [.56, .82]) { b.box(0, .02, z, 1.95, .02, .2, 0x8a7e70); for (const s of [-.055, .055]) b.box(0, .04, z + s, 1.95, .016, .012, 0xb9b6b0, { mat: M.METAL }); if (b.hi) for (let i = 0; i < 14; i++) b.box(-.92 + i * .141, .038, z, .04, .008, .17, P.woodD); }
    bench(b, -.4, .12, 0, .08); bench(b, .3, .12, 0, .08); tree.palm(b, -.85, .02, -.85, .5); tree.palm(b, .85, .02, -.85, .5);
  },
  t_metro(b) {
    lot(b, 1, 1, P.paving); b.box(0, .02, 0, .56, .10, .72, 0xe9dcc2); b.quad([-.2, .125, .3], [.2, .125, .3], [.2, .125, -.2], [-.2, .125, -.2], 0x1c1916); for (let i = 0; i < 5; i++) b.box(0, .125 - i * .0, .27 - i * .085, .38, .006, .035, shade(0xb9ad95, 1 - i * .14));
    // glass shell canopy
    const n = 8; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, c = Math.PI * (i + 1) / n, q = (t, z, s) => [-Math.cos(t) * .30 * s, .10 + Math.sin(t) * .36 * s, z]; b.quad(q(a, .34, 1), q(c, .34, 1), q(c, -.36, .72), q(a, -.36, .72), 0x9fd0cf, { mat: M.GLASS }).quad(q(c, .338, .98), q(a, .338, .98), q(a, -.36, .70), q(c, -.36, .70), 0x86b5b3); if (i) b.beam(q(a, .35, 1), q(a, -.37, .72), .009, P.orange); b.beam(q(a, .35, 1), q(c, .35, 1), .018, P.orange); }
    b.cyl(.38, .02, .38, .012, .012, .46, 5, P.dark); b.at(.38, .5, .38, 0, k => { k.box(0, -.07, 0, .15, .15, .03, P.orange).box(0, -.045, 0, .09, .03, .036, P.white).box(0, .015, 0, .05, .03, .036, P.white); }); tree.bush(b, -.38, .02, .36, .06); tree.leaf(b, -.36, .02, -.36, .36);
  },
  t_junction(b) {
    lot(b, 1, 1, 0xcfc4ab, M.PAVE); b.block(-.05, .02, -.1, .66, .34, .5, 0xf5ead2, { style: W.CURTAIN, acc: P.orange, cw: .13, ch: .17, noTop: true }); b.at(-.05, .36, -.1, 0, k => { k.box(0, 0, 0, .78, .035, .62, P.white); k.box(0, .035, 0, .5, .05, .3, 0xe58a3a); }); b.box(-.05, .02, .36, .9, .05, .16, 0xe4d9c2); for (const s of [-.04, .04]) b.box(-.05, .07, .36 + s, .9, .012, .01, 0xb9b6b0);
    b.box(.36, .02, -.3, .13, .75, .13, 0xe9b18a).box(.36, .77, -.3, .18, .04, .18, P.trim); for (const ro of [0, Math.PI / 2]) b.at(.36, .62, -.3, ro, k => k.box(0, 0, .068, .08, .08, .006, P.orange).box(0, 0, -.068, .08, .08, .006, P.blue));
  },
  t_ferry(b) {
    lot(b, 2, 2, P.paving); b.block(-.45, .02, -.5, .8, .32, .55, 0xf5ead2, { style: W.ARCADE, acc: P.blue, cw: .2, ch: .32, noTop: true }); b.hip(-.45, .34, -.5, .8, .18, .55, P.roofs[2]); b.box(.0, .02, .5, .5, .06, .9, P.wood); for (const x of [-.27, .27]) for (const z of [.15, .5, .9]) b.cyl(x, -.3, z, .025, .025, .42, 6, P.woodD);
    b.box(.55, .02, .52, .75, .02, .9, 0x3fa7b4, { mat: M.POOL, topMat: M.POOL }); b.at(.60, .03, .5, 0, k => { k.prism([[-.17, .38], [.17, .38], [.19, 0], [.12, -.3], [0, -.42], [-.12, -.3], [-.19, 0]], 0, .1, 0x2e5f7d, { top: P.wood }); k.block(0, .1, .06, .26, .11, .46, P.white, { style: W.PORTHOLE, acc: P.blue, cw: .08, ch: .11 }); k.box(0, .21, -.04, .18, .09, .18, P.white, { top: P.orange }).cyl(0, .21, .18, .035, .03, .14, 8, P.orange); });
    b.box(.4, .02, -.55, .05, .55, .05, P.white).box(.4, .5, -.55, .3, .10, .03, P.blue); lamp(b, -.2, .0); umbrella(b, -.7, .1, P.yellow); umbrella(b, -.45, .18, P.white); tree.palm(b, -.82, .02, .6, .55); flag(b, .85, .02, -.8, .7);
  },
};
