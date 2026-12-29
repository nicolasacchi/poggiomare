// A - Quartieri: names over the city. They are letters of the page, not of the map: always sharp, always the size the person has chosen. Each stands where its district is widest. When two would touch, the
// smaller district waits; nothing goes over a sign put up by the mayor.
import { h } from '../dom.js';
import { hook } from '../../render/life/districts.js';
import { COLOURS } from '../../core/life/districts-palette.js';
import { listOf } from './districts-parts.js';

const KEY = 'poggiomare.nomi-quartieri', FAR = 62; // distance of the eye from which names appear by themselves
export class Labels {
  constructor(app) {
    this.app = app; this.els = new Map(); this.sizes = new Map(); try { this.wanted = localStorage.getItem(KEY) !== 'no'; } catch { this.wanted = true; }
    hook.frame = (part, view) => this.frame(part, view);
  }
  want(on) { this.wanted = on; try { localStorage.setItem(KEY, on ? 'si' : 'no'); } catch { /* private browsing */ } this.last = ''; }
  city() { this.box?.replaceChildren(); this.els.clear(); this.last = ''; }
  element(d) {
    let e = this.els.get(d.id); const key = `${d.name}|${d.color}`; if (e && e.key === key) return e; e?.el.remove(); const el = h('div', { class: 'd-label', style: { '--dc': COLOURS[d.color]?.css || '#555' } }, h('i'), h('span', null, d.name)); this.box.append(el); e = { el, key, w: 0, h: 0 }; this.els.set(d.id, e); return e;
  }
  /** With the map open each district has its name where it can be seen: in the middle of its part on the screen, worked out when the eye stops. */
  inside(part, view) {
    const all = part.anchors(), still = performance.now() - this.moved > 140; this.late = !still; if (still || !this.spots) {
      const w = this.app.game.world, by = new Map(), W = innerWidth, H = innerHeight, X = 11, Y = 7; for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const t = view.pick(W * (i + .5) / X, H * (.12 + .74 * (j + .5) / Y)), d = t && w.inb(t.x, t.y) && w.district?.[w.idx(t.x, t.y)]; if (d) { if (!by.has(d)) by.set(d, []); by.get(d).push([t.x + .5, t.y + .5, i, j]); } }
      this.spots = new Map([...by].map(([id, l]) => { const mx = l.reduce((a, q) => a + q[2], 0) / l.length, my = l.reduce((a, q) => a + q[3], 0) / l.length, best = l.reduce((a, q) => (Math.hypot(q[2] - mx, q[3] - my) < Math.hypot(a[2] - mx, a[3] - my) ? q : a)); return [id, { x: best[0], y: best[1], many: l.length }]; }));
    }
    return all.map(a => { const p = view.worldToScreen(a.x, a.y), s = this.spots.get(a.id), k = this.app.scale || 1, m = ((this.els.get(a.id)?.w || 140) / 2 + 8) * k; return s && (!p.visible || p.x < m || p.x > innerWidth - m || p.y < 90 * k || p.y > innerHeight - 90 * k) ? { ...a, x: s.x, y: s.y } : a; });
  }
  frame(part, view) {
    const { app } = this, map = app.overlay === 'districts', on = app.playing && !app.photo && !app.stage && (map || this.wanted && app.overlay === 'none' && !view.underground && view.rig.dist > FAR && !app.tool); if (!this.box) { if (!on) return; this.box = h('div', { id: 'd-names', 'aria-hidden': 'true' }); app.ui.prepend(this.box); } if (this.box.hidden === on) this.box.hidden = !on; if (!on) return;
    const c = view.rig.cam.matrixWorldInverse.elements, k = app.scale || 1, L = listOf(app), key = `${c[0].toFixed(4)},${c[4].toFixed(4)},${c[12].toFixed(2)},${c[13].toFixed(2)},${c[14].toFixed(2)}|${innerWidth}x${innerHeight}|${k}|${part.stamp}|${map}|${L.length}`; if (key === this.last && !this.late) return; if (key !== this.last) this.moved = performance.now(); this.last = key;
    const seen = new Set(), set = [], w = app.game.world; for (const q of w.signs || []) { const p = view.worldToScreen(q.x + .5, q.y + .5); if (p.visible) set.push({ x: p.x / k, y: p.y / k - 16, w: Math.min(260, String(q.text).length * 9 + 40), h: 34 }); }
    const side = map && app.ui.querySelector('#side')?.getBoundingClientRect(), pins = [...(app.ui.querySelector('#pins')?.children || [])].map(e => e.getBoundingClientRect()).filter(b => b.width).map(b => ({ l: b.left / k, r: b.right / k, t: b.top / k, b: b.bottom / k })); // the notices: a name steps under them
    for (const a of map ? this.inside(part, view) : part.anchors()) {
      const d = L.find(q => q.id === a.id); if (!d) continue; seen.add(d.id); const e = this.element(d), p = view.worldToScreen(a.x, a.y), edge = view.worldToScreen(a.x + a.size / 2, a.y), wide = Math.hypot(edge.x - p.x, edge.y - p.y) * 2 / k; if (!e.w) { e.el.hidden = false; e.w = e.el.offsetWidth; e.h = e.el.offsetHeight; }
      const r = { x: p.x / k, y: p.y / k, w: e.w + 8, h: e.h + 4 }; if (map) for (const q of pins) if (r.x - r.w / 2 < q.r && r.x + r.w / 2 > q.l && r.y - r.h / 2 < q.b && r.y + r.h / 2 > q.t) r.y = q.b + r.h / 2 + 3; if (map && side?.width && r.x + r.w / 2 > side.left / k && r.x < side.right / k && r.y + r.h / 2 > side.top / k && r.y - r.h / 2 < side.bottom / k) r.x = side.left / k - r.w / 2 - 2; const ok = p.visible && r.x > -r.w && r.y > -r.h && r.x < innerWidth / k + r.w && r.y < innerHeight / k + r.h && wide > (map ? 14 : 26) && !set.some(q => Math.abs(q.x - r.x) < (q.w + r.w) / 2 && Math.abs(q.y - r.y) < (q.h + r.h) / 2); if (e.el.hidden === ok) e.el.hidden = !ok; if (!ok) continue; set.push(r); e.el.style.transform = `translate(${r.x.toFixed(1)}px,${r.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    for (const [id, e] of this.els) if (!seen.has(id)) { e.el.remove(); this.els.delete(id); }
  }
}
