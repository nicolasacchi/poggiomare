// Energy, water, waste and transport buildings.
import { M, W, P, shade, lot, dock, lawn, tree, hedge, flowers, bench, umbrella, lamp, flag, chimney, coolingTower, tank, ac, antenna, fence, wall, car, carPark, columns } from './kit.js';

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
  pp_hydro(b) {
    lot(b, 1, 1, P.stone, M.STONE); b.block(-.12, .02, -.05, .5, .42, .55, 0xe6d3ad, { style: W.ARCH, acc: 0x3f6f80, cw: .17, ch: .4 }); b.gable(-.12, .44, -.05, .5, .17, .55, P.roofs[1], { axis: 'z' });
    // big spinning-looking turbine drum with penstock
    b.at(.30, .22, .05, 0, k => { for (let i = 0; i < 10; i++) { const t = i / 10 * 6.283; k.beam([0, Math.sin(t) * .03, Math.cos(t) * .03], [0, Math.sin(t) * .23, Math.cos(t) * .23], .012, P.wood); k.beam([-.05, Math.sin(t) * .23, Math.cos(t) * .23], [.05, Math.sin(t) * .23, Math.cos(t) * .23], .014, P.woodD); const u = t + .628; for (const x of [-.05, .05]) k.beam([x, Math.sin(t) * .22, Math.cos(t) * .22], [x, Math.sin(u) * .22, Math.cos(u) * .22], .010, P.wood); } });
    b.beam([.3, .5, -.45], [.3, .36, -.12], .06, 0x5f93a8); b.box(.3, .02, .38, .26, .03, .16, 0x59b8c0, { mat: M.POOL }); b.box(-.35, .02, .38, .08, .14, .08, 0x8d8a80);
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
  g_landfill(b, r) {
    lot(b, 3, 3, 0x9a7b56, M.MATTE); b.lathe(-.25, .02, -.35, [[1.05, 0], [.9, .22], [.55, .45], [.2, .58], [0, .6]], 11, 0x86704c, { smooth: false }); b.lathe(.75, .02, .65, [[.55, 0], [.35, .22], [0, .3]], 9, 0x7a6547, { smooth: false });
    const c = [0xd9d3c4, 0x4a7fa5, 0xc65b3f, 0xe1b84a, 0x3e4245, 0x7ba05c, 0xe9e4d8]; r = r.fork(); for (let i = 0; i < (b.hi ? 90 : 26); i++) { const t = r() * 6.283, q = Math.sqrt(r()) * .95, y = .60 * (1 - Math.pow(q / 1.02, 1.6)), s = r.range(.03, .075); b.at(-.25 + Math.cos(t) * q, .0 + y, -.35 + Math.sin(t) * q, r() * 3, k => k.box(0, 0, 0, s, s * .9, s * 1.3, r.pick(c))); }
    b.at(.45, .50, -.25, .7, k => { k.box(0, .05, 0, .16, .08, .24, P.yellow).box(0, .13, -.03, .11, .09, .1, 0x35474f, { top: P.yellow }).box(0, .02, .15, .24, .10, .02, P.steelD); for (const s of [-1, 1]) k.box(s * .09, 0, 0, .04, .07, .25, P.dark); });
    b.block(1.1, .02, -1.15, .5, .3, .35, 0xe8d5af, { style: W.SMALL, cw: .25, ch: .3, top: P.roofs[2] }); fence(b, 2.85, 2.85, 0x77705f, .22); tree.bush(b, 1.3, .02, -.4, .1, 0x8b8a55);
  },
  g_recycle(b, r) {
    lot(b, 2, 2, 0xc9c0ab, M.PAVE); b.block(-.2, .02, -.42, 1.4, .46, .85, 0xf0e8d4, { style: W.STRIP, acc: 0x5f9c4c, cw: .28, ch: .46, noTop: true }); for (let i = 0; i < 3; i++) b.shed(-.67 + i * .467, .48, -.42, .467, .2, .85, 0x5f9c4c, { mat: M.RIBBED, wall: 0xf0e8d4 });
    [0x5f9c4c, 0x3f7fa8, 0xe3b64a, 0xc65b3f, 0xb9b3a4].forEach((c, i) => { const x = -.72 + i * .34; b.box(x, .02, .55, .26, .17, .24, c).box(x, .19, .55, .28, .03, .26, shade(c, .8)); if (i !== 2) for (let k = 0; k < 4; k++) b.box(x + r.range(-.08, .08), .2, .55 + r.range(-.07, .07), .05, .05, .05, shade(c, 1.2)); });
    b.beam([.55, .1, .2], [.75, .55, -.4], .05, P.steelD); b.box(.78, .02, -.45, .25, .5, .4, 0x5f9c4c, { mat: M.RIBBED }); // looping ribbon sign
    b.at(-.2, .82, .05, 0, k => { for (let i = 0; i < 12; i++) { if (i % 4 === 3) continue; const t = i / 12 * 6.283, u = (i + 1) / 12 * 6.283; k.beam([Math.cos(t) * .16, Math.sin(t) * .16, 0], [Math.cos(u) * .16, Math.sin(u) * .16, 0], .024, 0x3c8a3f, { caps: true }); } }); b.box(-.2, .5, .05, .02, .2, .02, P.dark);
  },
  t_bus(b, r) {
    lot(b, 2, 2, 0xa9a297, M.PAVE); b.block(-.55, .02, -.5, .7, .5, .8, 0xf3dfb9, { style: W.ARCH, acc: P.teal, cw: .23, ch: .25, top: 0xb7a98c }); b.box(-.55, .52, -.12, .74, .07, .06, P.teal);
    for (const x of [-.02, .42, .86]) b.box(x, .02, -.5, .025, .40, .025, P.white).box(x, .02, .05, .025, .36, .025, P.white); b.at(.42, 0, -.22, 0, k => { k.quad([-.55, .38, .4], [.55, .38, .4], [.55, .48, 0], [-.55, .48, 0], P.teal, { mat: M.RIBBED }).quad([-.55, .48, 0], [.55, .48, 0], [.55, .42, -.5], [-.55, .42, -.5], P.teal, { mat: M.RIBBED }).quad([.55, .37, .4], [-.55, .37, .4], [-.55, .47, 0], [.55, .47, 0], 0xd9d3c4).quad([.55, .47, 0], [-.55, .47, 0], [-.55, .41, -.5], [.55, .41, -.5], 0xd9d3c4); });
    for (const [x, z, c] of [[.18, -.25, P.orange], [.62, -.25, P.orange], [-.4, .55, P.orange]]) b.at(x, .02, z, x < 0 ? 1.2 : 0, k => k.box(0, .03, 0, .15, .17, .46, c).quad([-.0752, .1, -.2], [-.0752, .1, .2], [-.0752, .17, .2], [-.0752, .17, -.2], 0x2f444c).quad([.0752, .1, .2], [.0752, .1, -.2], [.0752, .17, -.2], [.0752, .17, .2], 0x2f444c).quad([-.06, .09, .231], [.06, .09, .231], [.06, .18, .231], [-.06, .18, .231], 0x2f444c).box(0, .2, 0, .13, .01, .42, P.white));
    b.cyl(-.8, .02, .78, .012, .012, .4, 5, P.steelD); b.disc(-.8, .42, .78, .07, 10, P.teal); b.box(-.8, .35, .78, .14, .1, .015, P.teal); bench(b, -.55, .15); tree.leaf(b, .82, .02, .78, .42);
  },
  t_metro(b) {
    lot(b, 1, 1, P.paving); b.box(0, .02, 0, .56, .10, .72, 0xe9dcc2); b.quad([-.2, .125, .3], [.2, .125, .3], [.2, .125, -.2], [-.2, .125, -.2], 0x1c1916); for (let i = 0; i < 5; i++) b.box(0, .125 - i * .0, .27 - i * .085, .38, .006, .035, shade(0xb9ad95, 1 - i * .14));
    // glass shell canopy
    const n = 8; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, c = Math.PI * (i + 1) / n, q = (t, z, s) => [-Math.cos(t) * .30 * s, .10 + Math.sin(t) * .36 * s, z]; b.quad(q(a, .34, 1), q(c, .34, 1), q(c, -.36, .72), q(a, -.36, .72), 0x9fd0cf, { mat: M.GLASS }).quad(q(c, .338, .98), q(a, .338, .98), q(a, -.36, .70), q(c, -.36, .70), 0x86b5b3); if (i) b.beam(q(a, .35, 1), q(a, -.37, .72), .009, P.orange); b.beam(q(a, .35, 1), q(c, .35, 1), .018, P.orange); }
    b.cyl(.38, .02, .38, .012, .012, .46, 5, P.dark); b.at(.38, .5, .38, 0, k => { k.box(0, -.07, 0, .15, .15, .03, P.orange).box(0, -.045, 0, .09, .03, .036, P.white).box(0, .015, 0, .05, .03, .036, P.white); }); tree.bush(b, -.38, .02, .36, .06); tree.leaf(b, -.36, .02, -.36, .36);
  },
  t_ferry(b, r, v = 0) {
    const wy = dock(b, v, 2, 2, [.24, .93, .06, 1]); b.block(-.45, .02, -.5, .8, .32, .55, 0xf5ead2, { style: W.ARCADE, acc: P.blue, cw: .2, ch: .32, noTop: true }); b.hip(-.45, .34, -.5, .8, .18, .55, P.roofs[2]); b.box(-.02, .02, .5, .5, .06, .9, P.wood); for (const x of wy < 0 ? [.25] : [-.27, .27]) for (const z of [.15, .5, .9]) b.cyl(x, wy < 0 ? wy - .1 : -.3, z, .025, .025, .42, 6, P.woodD);
    b.at(.60, wy < 0 ? wy - .02 : .03, .5, 0, k => { k.prism([[-.17, .38], [.17, .38], [.19, 0], [.12, -.3], [0, -.42], [-.12, -.3], [-.19, 0]], 0, .1, 0x2e5f7d, { top: P.wood }); k.block(0, .1, .06, .26, .11, .46, P.white, { style: W.PORTHOLE, acc: P.blue, cw: .08, ch: .11 }); k.box(0, .21, -.04, .18, .09, .18, P.white, { top: P.orange }).cyl(0, .21, .18, .035, .03, .14, 8, P.orange); });
    b.box(.4, .02, -.55, .05, .55, .05, P.white).box(.4, .5, -.55, .3, .10, .03, P.blue); lamp(b, -.2, .0); umbrella(b, -.7, .1, P.yellow); umbrella(b, -.45, .18, P.white); tree.palm(b, -.82, .02, .6, .55); flag(b, .85, .02, -.8, .7);
  },
};
