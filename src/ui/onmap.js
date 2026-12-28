// What the interface draws over the map: works confirmed and not yet arrived, and markers that stand on a tile (the people of the city, the proposals). Everything is in screen points, renewed at every frame.
import { h } from './dom.js';
const MOST = 260;
export class OnMap {
  constructor(app) {
    this.app = app; this.marks = new Map(); this.list = []; this.since = 0; this.canvas = h('canvas', { id: 'arriving', hidden: true, 'aria-hidden': 'true' }); this.box = h('div', { id: 'marks' }); this.word = h('div', { class: 'coming', hidden: true, role: 'status' }, 'In arrivo…'); app.ui.prepend(this.canvas, this.box, this.word);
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
  clear() { for (const id of [...this.marks.keys()]) this.unmark(id); this.arriving([]); }
  frame() {
    const { view, game } = this.app; if (!view || !game?.world) return; const k = this.app.scale || 1;
    if (this.marks.size) { const w = game.world; for (const m of this.marks.values()) { const p = view.worldToScreen(m.at.x + w.ox + 0.5, m.at.y + w.oy + 0.5), on = p.visible && p.x > -80 && p.y > -40 && p.x < innerWidth + 80 && p.y < innerHeight + 40; if (m.el.hidden === on) m.el.hidden = !on; if (on) m.el.style.transform = `translate(${(p.x / k).toFixed(1)}px,${(p.y / k).toFixed(1)}px) translate(-50%,-100%)`; } }
    if (!this.list.length) return; const c = this.canvas, W = innerWidth, H = innerHeight; c.hidden = false; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } c.style.width = W / k + 'px'; c.style.height = H / k + 'px'; const g = c.getContext('2d'); g.clearRect(0, 0, W, H); let n = 0, sx = 0, sy = 0; g.beginPath();
    for (const q of this.list) for (const t of q.tiles) { if (n >= MOST) break; const P = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => view.worldToScreen(t.x + a, t.y + b)); if (P.some(p => !p.visible)) continue; P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.y)); g.closePath(); sx += P[0].x + P[2].x; sy += P[0].y + P[2].y; n++; }
    const age = performance.now() - this.since; g.globalAlpha = this.app.settings.reducedMotion ? 0.55 : 0.45 + 0.2 * Math.sin(age / 160); g.fillStyle = '#ffe9a8'; g.fill(); g.globalAlpha = 1; g.setLineDash([5, 4]); g.lineWidth = 1.6; g.strokeStyle = '#7a4a12'; g.stroke();
    const tell = n > 0 && age > 450; this.word.hidden = !tell; if (tell) this.word.style.transform = `translate(${(sx / n / 2 / k).toFixed(1)}px,${(sy / n / 2 / k).toFixed(1)}px) translate(-50%,-50%)`;
  }
}
