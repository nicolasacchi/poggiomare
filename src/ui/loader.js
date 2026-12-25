// The page shown while a town is being opened: what is happening and how far it is. Work goes on between two paints, so that the bar really moves.
import { h } from './dom.js';
/** Lets the browser draw once. A hidden page never paints: there a short timer is enough. */
export const painted = () => new Promise(res => { if (document.hidden) return setTimeout(res, 0); let done = false; const go = () => { if (!done) { done = true; res(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 250); });
export class Loader {
  constructor(app) { this.app = app; this.depth = 0; }
  open(title) {
    this.close(); this.from = document.activeElement; this.value = 0; this.fill = h('i', { style: { width: '0%' } }); this.note = h('p', { 'aria-live': 'polite' }, 'Un momento…'); this.bar = h('div', { class: 'route', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'aria-label': `Apertura di ${title}` }, this.fill);
    this.el = h('div', { id: 'loading', tabindex: -1 }, h('div', { class: 'paper' }, h('h2', null, title), this.note, this.bar)); for (const c of this.app.ui.children) c.inert = true; this.app.ui.append(this.el); this.el.focus({ preventScroll: true }); document.body.classList.add('loading');
  }
  /** v: 0..1, never backwards. */
  set(v, text) { if (!this.el) return; this.value = Math.max(this.value, Math.min(1, Number(v) || 0)); this.fill.style.width = this.value * 100 + '%'; this.bar.setAttribute('aria-valuenow', Math.round(this.value * 100)); if (text && this.note.textContent !== text) this.note.textContent = text; }
  async step(v, text) { this.set(v, text); await painted(); }
  close() { if (!this.el) return; for (const c of this.app.ui.children) c.inert = false; this.el.remove(); this.el = null; document.body.classList.remove('loading'); if (this.from?.isConnected) this.from.focus?.({ preventScroll: true }); this.from = null; }
}
