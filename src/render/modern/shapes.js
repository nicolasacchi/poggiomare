// Small shapes shared by the contemporary models: extruded outlines, two-faced sheets, vaults, wheels, chargers.
import { M, W, P, shade } from '../kit.js';
export const tau = Math.PI * 2;
export const ring = (n, fn, a0 = 0) => { for (let i = 0; i < n; i++) { const t = a0 + i / n * tau; fn(Math.cos(t), Math.sin(t), i, t); } };
export const sheet = (b, p, q, s, t, col, o = {}) => b.quad(p, q, s, t, col, o).quad(q, p, t, s, o.back ?? shade(col, .88), o);
export const LIVE = { mat: M.NEON }, METAL = { mat: M.METAL }, STONE = { mat: M.STONE }, RIB = { mat: M.RIBBED }, TINT = { mat: M.TINT, topMat: M.TINT }, GLASS = { mat: M.GLASS };
export const SCREEN = 0xc4704a, SCREEN_D = 0xa9583a, PALE = 0xf4ecdc, MIST = 0xdfe6e2, VOLT = 0x53d0b4, INK = 0x26343b;
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
/** A quad turned so that it looks away from the point c, whatever the order of its corners. */
export function face(b, A, B, C, D, col, o, c = [0, .05, 0]) {
  const ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], vx = D[0] - B[0], vy = D[1] - B[1], vz = D[2] - B[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const back = nx * ((A[0] + B[0] + C[0] + D[0]) / 4 - c[0]) + ny * ((A[1] + B[1] + C[1] + D[1]) / 4 - c[1]) + nz * ((A[2] + B[2] + C[2] + D[2]) / 4 - c[2]) < 0;
  // two corners in one place make a triangle: as a quad it would have no normal and would stay black
  const t = same(A, B) ? [A, C, D] : same(B, C) ? [A, B, D] : same(C, D) || same(D, A) ? [A, B, C] : null; if (t) return back ? b.tri(t[2], t[1], t[0], col, o) : b.tri(...t, col, o);
  return back ? b.quad(D, C, B, A, col, o) : b.quad(A, B, C, D, col, o);
}
/** Side outline [[z, y], ...] from tail to nose, drawn across the width w: the body of a vehicle. wt = width at the highest point, for leaning sides. pick(i) = colour and options of the i-th stretch. */
export function loaf(b, w, y0, pts, col, o = {}, wt = w, pick = null) {
  pts = pts.map(p => [p[0], Math.max(p[1], y0)]); let top = y0; for (const p of pts) top = Math.max(top, p[1]); const c = [0, (y0 + top) / 2, (pts[0][0] + pts[pts.length - 1][0]) / 2], X = y => (w + (wt - w) * (y - y0) / (top - y0 || 1)) / 2;
  const all = [[pts[0][0], y0], ...pts, [pts[pts.length - 1][0], y0]];
  for (let i = 0; i < all.length - 1; i++) { const [z0, a] = all[i], [z1, e] = all[i + 1]; if (Math.abs(z0 - z1) + Math.abs(a - e) < 1e-6) continue; const q = pick?.(i - 1); face(b, [-X(a), a, z0], [X(a), a, z0], [X(e), e, z1], [-X(e), e, z1], q?.[0] ?? col, q?.[1] ?? o, c); }
  for (let i = 0; i < pts.length - 1; i++) { const [z0, a] = pts[i], [z1, e] = pts[i + 1]; if (Math.abs(z0 - z1) < 1e-6 || a - y0 + e - y0 < 1e-6) continue; for (const s of [-1, 1]) face(b, [s * X(y0), y0, z0], [s * X(y0), y0, z1], [s * X(e), e, z1], [s * X(a), a, z0], col, o, c); }
  return b;
}
export function wheel(b, x, z, r, w = .02, y = r, hub = 0x9aa3a6) {
  if (!b.hi) { b.box(x, y - r, z, w, r * 2, r * 1.7, 0x232327, { noTop: true }); return; }
  const s = Math.sign(x) || 1, n = 7, k = .55, X = x + s * w / 2; for (let i = 0; i < n; i++) { const a = i / n * tau, c = (i + 1) / n * tau, A = [Math.sin(a) * r + y, Math.cos(a) * r + z], B = [Math.sin(c) * r + y, Math.cos(c) * r + z], q = v => [X, y + (v[0] - y) * k, z + (v[1] - z) * k]; face(b, [x - w / 2, ...A], [x + w / 2, ...A], [x + w / 2, ...B], [x - w / 2, ...B], 0x232327, undefined, [x, y, z]); face(b, [X, ...A], [X, ...B], q(B), q(A), 0x232327, undefined, [x - s, y, z]); face(b, [X, y, z], [X, y, z], q(A), q(B), hub, undefined, [x - s, y, z]); }
}
export const wheels4 = (b, x, zs, r, hub) => { for (const z of zs) for (const s of [-1, 1]) wheel(b, s * x, z, r, .02, r, hub); };
/** Half-barrel roof along x. */
export function vault(b, x, y, z, w, h, d, col, o = {}) {
  const n = b.far ? 4 : 9; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, c = Math.PI * (i + 1) / n, A = [Math.sin(a) * h, Math.cos(a) * d / 2], B = [Math.sin(c) * h, Math.cos(c) * d / 2]; b.quad([x - w / 2, y + A[0], z + A[1]], [x + w / 2, y + A[0], z + A[1]], [x + w / 2, y + B[0], z + B[1]], [x - w / 2, y + B[0], z + B[1]], col, o); for (const s of [-1, 1]) { const X = x + s * w / 2, q = [[X, y, z], [X, y + B[0], z + B[1]], [X, y + A[0], z + A[1]]]; b.tri(...(s > 0 ? q : [q[0], q[2], q[1]]), o.wall ?? col, { mat: o.wallMat ?? 0 }); } }
  return b;
}
/** A tilted solar panel, its back and one leg. t = lift of the rear edge. */
export function panel(b, x, y, z, w, d, t = d * .55, leg = true) {
  b.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y + t, z - d / 2], [x - w / 2, y + t, z - d / 2], 0x21466f, { mat: M.SOLAR, uv: [w * 1.6, d * 1.6] }).quad([x + w / 2, y - .008, z + d / 2], [x - w / 2, y - .008, z + d / 2], [x - w / 2, y + t - .008, z - d / 2], [x + w / 2, y + t - .008, z - d / 2], 0xb8bcb8);
  if (leg && b.hi) b.box(x, y, z - d * .3, w * .8, t * .75, .012, P.steel); return b;
}
/** Upright terracotta slats in front of a wall that runs along x. */
export function slats(b, x, y, z, w, h, step, col = SCREEN, dep = .035, th = .018) { const n = Math.max(2, Math.round(w / step / (b.hi ? 1 : 2))); if (b.far) return b; for (let i = 0; i <= n; i++) b.box(x - w / 2 + w * i / n, y, z, th * (b.hi ? 1 : 1.8), h, dep, i % 5 === 2 ? shade(col, .88) : col); return b; }
/** Round drum lying along x (axis 'x') or z. */
export function drum(b, x, y, z, r, len, col, o = {}) { const n = b.far ? 6 : b.hi ? 14 : 9, X = o.axis === 'z'; for (let i = 0; i < n; i++) { const a = i / n * tau, c = (i + 1) / n * tau, p = (t, k) => X ? [x + Math.cos(t) * r, y + Math.sin(t) * r, z + k * len / 2] : [x + k * len / 2, y + Math.sin(t) * r, z + Math.cos(t) * r]; const u = [x, y, z]; face(b, p(a, -1), p(a, 1), p(c, 1), p(c, -1), col, o, u); for (const k of [-1, 1]) { const m = X ? [x, y, z + k * len / 2] : [x + k * len / 2, y, z]; face(b, m, m, p(a, k), p(c, k), o.cap ?? shade(col, .92), { mat: o.capMat ?? 0 }, [m[0] - (X ? 0 : k), y, m[2] - (X ? k : 0)]); } } return b; }
/** Post for charging a car: slim body, lit strip, cable on its hook. */
export function charger(b, x, z, rot = 0, y = .02, h = .17) { return b.at(x, y, z, rot, k => { k.box(0, 0, 0, .042, h, .034, PALE).box(0, h * .62, .0175, .028, h * .22, .003, INK).box(0, h, 0, .044, .012, .036, VOLT, LIVE); if (k.hi) k.beam([.02, h * .55, .012], [.034, h * .18, .03], .0035, INK).beam([.034, h * .18, .03], [.012, h * .42, .022], .0035, INK); }); }
/** Low planting bed with a mixed top. */
export function bed(b, x, z, w, d, cols = [P.lavender, P.bloom, 0x9aa35c], y = .02) { b.box(x, y, z, w, .045, d, 0xd6b78e, { mat: M.STONE, top: 0x7f9150, topMat: M.GRASS }); if (b.far) return b; const n = Math.max(2, Math.round(w / .11)), m = Math.max(1, Math.round(d / .12)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.blob(x - w / 2 + w * (i + .5) / n, y + .03, z - d / 2 + d * (j + .5) / m, .052, .085, 5, cols[(i * 2 + j) % cols.length], { mat: M.EVERGREEN, rings: 3 }); return b; }
export { M, W, P, shade };
