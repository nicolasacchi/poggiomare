// E and F on the map: works on the streets, tired bridges, cracks, tents for who has arrived or is ill, heaps of snow (docs/VITA2.md, 6). create(view) gives { update, tiles, changed, other, trim, dispose }.
// Only small moving parts of the kit, the nearest to the eye: no new material and no new drawing call. Floods are drawn by the water of the game, which reads the same hazard.
import { NET } from '../../core/constants.js';
import { hash2 } from '../../core/rng.js';
import { cellOf, spanOn } from '../../core/life/wear.js';
import { home } from '../../core/life/wear-seen.js';
import { MOVE } from '../models_move.js';

export const MOST = { crack: 220, heap: 240, work: 60, tent: 48 };
const LOOK = .5, NEAR = 74, RED = 0xb4472a, WHITE = 0xfbf5e6, WOOD = 0x8a6a48, IRON = 0x3f544c, SAND = 0xd9c08a, DARK = 0x37352f, CRACK = 0x2f2e32, PATCH = 0x5a595e, DIG = 0xe0a02c, SNOW = 0xf4f8fa, CLOTH = 0xf7f2e6;
const stripes = (b, y, l, h) => { const n = 6; for (let k = 0; k < n; k++) b.box((k - (n - 1) / 2) * l / n, y, 0, l / n, h, .014, k % 2 ? WHITE : RED); };
/** A trestle with stripes, across half of the street. */
MOVE.w_trestle ??= b => { for (const x of [-.13, .13]) b.box(x, 0, -.03, .012, .15, .012, WOOD).box(x, 0, .03, .012, .15, .012, WOOD); stripes(b, .1, .32, .045); b.box(.15, .145, 0, .022, .026, .022, 0xf0c14d); };
MOVE.w_sand ??= b => { b.box(0, 0, 0, .17, .035, .14, SAND).box(0, .035, 0, .1, .03, .08, SAND).box(.02, .06, 0, .045, .02, .035, SAND).box(-.1, 0, .09, .05, .05, .05, 0xc4452f).box(.12, 0, -.05, .012, .16, .012, WOOD); };
/** The bar of a closed bridge: the whole street. */
MOVE.w_bar ??= b => { for (const x of [-.36, .36]) b.box(x, 0, 0, .035, .2, .035, IRON); stripes(b, .13, .72, .055); stripes(b, .055, .72, .035); b.box(0, .185, 0, .12, .12, .012, WHITE).box(0, .215, .008, .08, .028, .006, RED); };
/** One at a time: a sign on each side. */
MOVE.w_sign ??= b => { b.box(0, 0, 0, .014, .26, .014, IRON).box(0, .2, .008, .1, .1, .012, WHITE).box(-.02, .215, .016, .016, .07, .005, RED).box(.022, .215, .016, .016, .07, .005, DARK); };
/** Broken asphalt: a thin branching line and a patch of another age. Tones close to those of the street: seen when one looks, never a stain. */
const line = (b, l, w = .011) => { for (let k = 1; k < l.length; k++) { const [x, z] = l[k - 1], [X, Z] = l[k], L = Math.hypot(X - x, Z - z) || 1, a = -(Z - z) / L * w / 2, c = (X - x) / L * w / 2; b.quad([x + a, .003, z + c], [X + a, .003, Z + c], [X - a, .003, Z - c], [x - a, .003, z - c], CRACK); } };
MOVE.w_crack ??= b => { b.box(.17, 0, -.18, .16, .002, .2, PATCH); line(b, [[-.3, -.27], [-.21, -.15], [-.23, -.03], [-.11, .06], [-.07, .19], [.03, .28]]); line(b, [[-.23, -.03], [-.31, .06]], .008); line(b, [[-.11, .06], [.04, .05], [.12, .13]], .008); };
MOVE.w_crack2 ??= b => { b.box(-.17, 0, .15, .22, .002, .14, PATCH); line(b, [[.3, -.28], [.19, -.17], [.21, -.05], [.09, .03], [.11, .16], [.02, .27]]); line(b, [[.19, -.17], [.05, -.21], [-.07, -.16]], .008); };
/** A small digger with its bucket down, and what it has taken out. */
MOVE.w_digger ??= b => { for (const x of [-.055, .055]) b.box(x, 0, 0, .035, .04, .2, 0x34332f); b.box(0, .04, -.02, .13, .05, .15, DIG).box(-.02, .09, .01, .07, .075, .08, 0x35474f, { top: DIG }).box(.035, .09, -.06, .05, .04, .05, 0x34332f); b.beam([.03, .1, .06], [.03, .2, .17], .022, DIG).beam([.03, .2, .17], [.03, .05, .26], .018, DIG).box(.03, 0, .27, .06, .05, .05, 0x34332f); b.box(-.14, 0, .2, .14, .045, .13, 0x8d7a5c).box(-.14, .045, .2, .08, .03, .07, 0x9a876a); };
MOVE.f_tent ??= b => { b.box(0, 0, 0, .3, .1, .24, CLOTH).box(0, .1, 0, .3, .035, .17, CLOTH).box(0, .135, 0, .3, .03, .09, CLOTH).box(0, 0, .122, .07, .085, .004, 0x9a8f78).box(.17, 0, .1, .008, .2, .008, WOOD); };
MOVE.f_heap ??= b => { b.box(0, 0, 0, .2, .04, .11, SNOW).box(.02, .04, 0, .12, .03, .07, SNOW).box(-.09, 0, .02, .09, .03, .09, SNOW); };

export function create(view) { home.game = view.game; return view.scene ? new Part(view) : null; }
class Part {
  constructor(view) { this.v = view; this.ids = []; this.next = 0; this.key = ''; home.game = view.game; }
  changed() { this.key = ''; this.next = 0; if (/^(wear|drains)$/.test(this.v.overlay)) this.v.pend.fields = true; } other(of) { if (of === 'times') { this.key = ''; this.next = 0; } } tiles() { this.key = ''; } trim() { this.key = ''; }
  drop() { for (const id of this.ids) this.v.movers.put(id); this.ids.length = 0; }
  put(kind, x, z, yaw = 0, k = 1, up = .012) { const y = this.v.net.surfaceY(x, z) + up, id = this.v.movers.get(kind); this.v.movers.set(id, x, y, z, yaw, 0, 0, k); this.ids.push(id); }
  update(dt, rig, st) {
    if ((this.next -= dt) > 0) return; this.next = LOOK; const { v } = this, s = v.game.state, wear = s.wear, times = s.times; if (st.hide || rig.dist > NEAR || !wear && !times) { if (this.ids.length) this.drop(); this.key = ''; return; }
    const b = times?.blow, snow = b?.kind === 'snow' && b.m > 0, camp = !!times?.guests || b?.kind === 'epidemic' && b.m > 0, key = [Math.round(rig.tx / 4), Math.round(rig.tz / 4), Math.round(rig.dist / 6), s.year * 12 + s.month, wear?.works?.length || 0, (wear?.spans || []).filter(q => q.state).length, snow, camp].join(); if (key === this.key) return; this.key = key; this.drop();
    const w = v.world, n = w.size, r = rig.dist * .95 + 6, r2 = r * r, off = i => { const x = i % n + .5 - rig.tx, z = ((i / n) | 0) + .5 - rig.tz; return x * x + z * z; }, near = i => off(i) < r2, one = i => Math.floor(hash2(i % n - w.ox, ((i / n) | 0) - w.oy, 77) * 1048576);
    if (wear) this.works(w, n, wear, near); if (camp) this.camp(w, r2, rig); if (rig.dist < 52 && (snow || wear?.cells)) this.street(w, n, wear, snow, r, rig, near, one);
  }
  works(w, n, wear, near) {
    let left = MOST.work; for (const o of wear.works || []) {
      const T = o.tiles; if (!T?.length || left < 3 || !T.some(near) || w.net[T[0]] & (NET.BRIDGE | NET.TUNNEL) && T.length < 1) continue; const ns = T.length > 1 ? T[1] - T[0] >= n : !!(w.inb(T[0] % n, ((T[0] / n) | 0) + 1) && w.net[T[0] + n] & NET.ROAD), at = (i, along, side) => [i % n + .5 + (ns ? side : along), ((i / n) | 0) + .5 + (ns ? along : side)], yaw = ns ? 0 : Math.PI / 2;
      this.put('w_trestle', ...at(T[0], -.38, .17), yaw); this.put('w_trestle', ...at(T.at(-1), .38, .17), yaw); this.put('w_digger', ...at(T[T.length >> 1], .05, .17), yaw + .25); if (T.length > 3) this.put('w_sand', ...at(T[1], .1, .2), yaw + .4); left -= 4;
    }
    for (const s of wear.spans || []) if (s.state && left > 1) { const q = spanOn(w, s); if (!q || q.tunnel || !q.tiles.some(near)) continue; const T = q.tiles, ns = T.length > 1 ? T[1] - T[0] >= n : false, yaw = ns ? 0 : Math.PI / 2; for (const [i, d] of [[T[0], -.42], [T.at(-1), .42]]) { const x = i % n + .5, z = ((i / n) | 0) + .5; if (s.state === 'shut') this.put('w_bar', x + (ns ? 0 : d), z + (ns ? d : 0), yaw + (d > 0 ? 0 : Math.PI)); else this.put('w_sign', x + (ns ? .38 : d), z + (ns ? d : .38), yaw + (d > 0 ? 0 : Math.PI)); left--; } }
  }
  /** White tents beside the neighbourhood houses; where there is none, beside who cures. */
  camp(w, r2, rig) { const L = [], C = []; for (const it of this.v.buildings.items.values()) { const t = it.b.type; if (t !== 'f_shelter' && t !== 's_hospital' && t !== 's_clinic' || (it.cx - rig.tx) ** 2 + (it.cz - rig.tz) ** 2 > r2) continue; (t === 'f_shelter' ? L : C).push(it); } let left = MOST.tent; for (const it of L.length ? L : C) { const W = it.b.w / 2, H = it.b.h / 2, small = it.b.w < 2 ? .62 : .95; for (const [a, b, yaw] of [[-W + .32, H - .16, 0], [-W + .7, H - .16, 0], [W - .16, H - .5, Math.PI / 2]]) { if (left-- <= 0) return; const id = this.v.movers.get('f_tent'); this.v.movers.set(id, it.cx + a, it.y + .02, it.cz + b, yaw, 0, 0, small); this.ids.push(id); } } }
  street(w, n, wear, snow, r, rig, near, one) {
    const game = this.v.game, C = [], H = []; let edge = -1, c = -1; for (let y = Math.max(w.y0, Math.floor(rig.tz - r)); y < Math.min(w.y1, rig.tz + r); y++) { edge = -1; for (let x = Math.max(w.x0, Math.floor(rig.tx - r)); x < Math.min(w.x1, rig.tx + r); x++) {
      const i = y * n + x; if (!(w.net[i] & NET.ROAD) || w.net[i] & (NET.BRIDGE | NET.TUNNEL) || !near(i)) continue; const q = one(i); if (wear?.cells) { const k = Math.floor((x - w.ox) / 16); if (k !== edge) { edge = k; c = wear.cells[cellOf(game, x, y)]?.[0] ?? -1; } if (c >= 0 && c < 600 && q % 100 < (600 - c) / 5) C.push(i); } if (snow && q % 5 < 2) H.push(i); } }
    const few = (L, most) => (L.length <= most ? L : L.filter((_, k) => k % Math.ceil(L.length / most) === 0)); for (const i of few(C, MOST.crack)) { const q = one(i); this.put(q & 64 ? 'w_crack' : 'w_crack2', i % n + .5 + (q % 7 - 3) * .03, ((i / n) | 0) + .5 + (q % 5 - 2) * .04, (q >> 8 & 3) * Math.PI / 2, 1, .004); }
    for (const i of few(H, MOST.heap)) { const q = one(i), ns = !!(w.inb(i % n, ((i / n) | 0) + 1) && w.net[i + n] & NET.ROAD), s = q & 32 ? .41 : -.41, l = (q >> 6 & 7) / 7 - .5; this.put('f_heap', i % n + .5 + (ns ? s : l * .6), ((i / n) | 0) + .5 + (ns ? l * .6 : s), ns ? Math.PI / 2 : 0, .8 + (q >> 9 & 3) * .15); }
  }
  dispose() { this.drop(); if (home.game === this.v.game) home.game = null; }
}
