// What the interface draws over the map: works confirmed and not yet arrived, and markers that stand on a tile (the people of the city, the proposals). Everything is in screen points, renewed at every frame.
import { h } from './dom.js';
const MOST = 260;
/** A large area is drawn as one rectangle. */
const frameOf = l => { const X = l.map(t => t.x), Y = l.map(t => t.y), a = (f, v) => v.reduce((p, q) => f(p, q)), x = a(Math.min, X), y = a(Math.min, Y); return [{ x, y, w: a(Math.max, X) - x + 1, h: a(Math.max, Y) - y + 1 }]; };
export class OnMap {
  constructor(app) {
    this.app = app; this.marks = new Map(); this.list = []; this.since = 0; this.canvas = h('canvas', { id: 'arriving', hidden: true, 'aria-hidden': 'true' }); this.box = h('div', { id: 'marks' }); this.word = h('div', { class: 'coming', hidden: true, role: 'status' }, 'In arrivo…'); this.asked = h('canvas', { id: 'asked', hidden: true, 'aria-hidden': 'true' }); this.want = null; app.ui.prepend(this.canvas, this.asked, this.box, this.word);
  }
  /** list: RemoteGame.arriving. */
  arriving(list) { if (list.length && !this.list.length) this.since = performance.now(); this.list = list; if (!list.length) { this.canvas.hidden = true; this.word.hidden = true; } }
  /**
   * A marker on the map. at: { x, y } in names; colour, icon (a node), text; act: what a tap does. The same id moves the marker it already has.
   * app.map.mark('p-ada', { at: { x: 12, y: 30 }, text: 'Ada', colour: '#1d5f8f', icon: icon('person', 16), act: () => ... })
   */
  mark(id, { at, text, colour, icon, act, cls = '' }) {
    let m = this.marks.get(id); const key = JSON.stringify([text, colour, cls]); if (!m || m.key !== key) { m?.el.remove(); const el = h(act ? 'button' : 'div', { ...(act ? { type: 'button', onclick: () => m.act?.() } : {}), class: `mark ${cls}`, style: { '--mc': colour || 'var(--sea)' } }, icon, text && h('span', null, text)); m = { el, key }; this.marks.set(id, m); this.box.append(el); } m.at = at; m.act = act; return m.el;
  }
  unmark(id) { this.marks.get(id)?.el.remove(); this.marks.delete(id); }
  clear() { for (const id of [...this.marks.keys()]) this.unmark(id); this.arriving([]); this.outline(null); }
  /** The drawing of somebody else, a proposal, until it is taken away with null. tiles: places. */
  outline(tiles, colour = '#17324a') { this.want = tiles?.length ? { tiles: tiles.length > MOST ? frameOf(tiles) : tiles, colour } : null; if (!this.want) this.asked.hidden = true; }
  ghost(view, k) {
    const c = this.asked, W = innerWidth, H = innerHeight, g = c.getContext('2d'); c.hidden = false; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } c.style.width = W / k + 'px'; c.style.height = H / k + 'px'; g.clearRect(0, 0, W, H); g.beginPath();
    for (const t of this.want.tiles) { const w = t.w || 1, d = t.h || 1, P = [[0, 0], [w, 0], [w, d], [0, d]].map(([a, b]) => view.worldToScreen(t.x + a, t.y + b)); if (P.some(p => !p.visible)) continue; P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.y)); g.closePath(); }
    g.globalAlpha = 0.5; g.fillStyle = this.want.colour; g.fill(); g.globalAlpha = 1; g.lineWidth = 3.4; g.strokeStyle = '#fbf5e6'; g.stroke(); g.lineWidth = 1.8; g.setLineDash([6, 4]); g.strokeStyle = this.want.colour; g.stroke(); g.setLineDash([]);
  }
  frame() {
    const { view, game } = this.app; if (!view || !game?.world) return; const k = this.app.scale || 1;
    if (this.marks.size) { const w = game.world, set = []; for (const m of this.marks.values()) { const p = view.worldToScreen(m.at.x + w.ox + 0.5, m.at.y + w.oy + 0.5), on = p.visible && p.x > -80 && p.y > -40 && p.x < innerWidth + 80 && p.y < innerHeight + 40; if (m.el.hidden === on) m.el.hidden = !on; if (!on) continue; let { x, y } = p; for (let n = 0; n < 6 && set.some(q => Math.abs(q.x - x) < 74 * k && Math.abs(q.y - y) < 34 * k); n++) y -= 35 * k; set.push({ x, y }); m.el.style.transform = `translate(${(x / k).toFixed(1)}px,${(y / k).toFixed(1)}px) translate(-50%,-100%)`; } } // two in the same place stand one above the other
    if (this.want) this.ghost(view, k); if (!this.list.length) return; const c = this.canvas, W = innerWidth, H = innerHeight; c.hidden = false; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } c.style.width = W / k + 'px'; c.style.height = H / k + 'px'; const g = c.getContext('2d'); g.clearRect(0, 0, W, H); let n = 0, sx = 0, sy = 0; g.beginPath();
    for (const q of this.list) for (const t of q.tiles) { if (n >= MOST) break; const P = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => view.worldToScreen(t.x + a, t.y + b)); if (P.some(p => !p.visible)) continue; P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.y)); g.closePath(); sx += P[0].x + P[2].x; sy += P[0].y + P[2].y; n++; }
    const age = performance.now() - this.since; g.globalAlpha = this.app.settings.reducedMotion ? 0.55 : 0.45 + 0.2 * Math.sin(age / 160); g.fillStyle = '#ffe9a8'; g.fill(); g.globalAlpha = 1; g.setLineDash([5, 4]); g.lineWidth = 1.6; g.strokeStyle = '#7a4a12'; g.stroke();
    const tell = n > 0 && age > 450; this.word.hidden = !tell; if (tell) this.word.style.transform = `translate(${(sx / n / 2 / k).toFixed(1)}px,${(sy / n / 2 / k).toFixed(1)}px) translate(-50%,-50%)`;
  }
}
