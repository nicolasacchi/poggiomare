// Tool index (thumb tabs), drawer with costs and locks, active tool chip, live cost tag, confirm bar.
import { h, clear, money, isPhone, roving } from './dom.js';
import { icon, toolIcon } from './icons.js';
import { GROUPS, SUBHEAD, toolsOf, groupOfTool, lockReason, toolFacts, toolDesc, costLabel } from './catalogue.js';
export class Palette {
  constructor(app) {
    this.app = app; this.open = null; this.thumbs = new Map();
    this.tabs = h('nav', { id: 'tabs', role: 'tablist', 'aria-label': 'Strumenti di costruzione' }, GROUPS.map((g, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', dataset: { g: g.id }, title: `${g.name} (${(i + 1) % 10})`, style: { '--tc': g.col }, onclick: () => this.toggle(g.id) }, icon(g.icon, 24), g.name))); roving(this.tabs);
    this.drawer = h('section', { class: 'drawer', hidden: true, 'aria-label': 'Cassetto degli strumenti' }); this.chipEl = h('div', { class: 'chip', hidden: true }); this.tagEl = h('div', { class: 'tag', hidden: true }); this.confirmEl = h('div', { class: 'confirm', hidden: true, role: 'group', 'aria-label': 'Conferma costruzione' });
    app.ui.append(this.tabs, this.drawer, this.chipEl, this.tagEl, this.confirmEl);
    this.drawer.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const g = this.open; this.close(); this.tabs.querySelector(`[data-g=${g}]`)?.focus(); } });
  }
  groups() { return this.app.editing ? GROUPS.filter(g => ['terrain'].includes(g.id)) : GROUPS; }
  visible(v) { this.tabs.hidden = !v; if (!v) { this.close(); this.chipEl.hidden = this.tagEl.hidden = this.confirmEl.hidden = true; } const ok = new Set(this.groups().map(g => g.id)); for (const b of this.tabs.children) b.hidden = !ok.has(b.dataset.g); }
  toggle(id) { this.open === id ? this.close() : this.show(id); this.app.audio.play('tap'); }
  close() { this.open = null; this.drawer.hidden = true; this.mark(); this.chip(); }
  mark() { for (const b of this.tabs.children) b.setAttribute('aria-selected', String(b.dataset.g === (this.open || (this.app.tool && this.app.tool.id !== 'query' ? groupOfTool(this.app.tool).id : '')))); }
  show(id) { if (isPhone()) this.app.windows.closeAll(); this.open = id; this.drawer.hidden = false; this.render(); this.chip(); this.app.emit('drawer', id); }
  thumb(t) {
    if (!t.building) return null; if (this.thumbs.has(t.building)) return this.thumbs.get(t.building); let u = null; try { u = this.app.view?.thumbnail?.(t.building) || null; } catch (e) { console.warn('miniatura non disponibile', t.building, e.message); }
    this.thumbs.set(t.building, u); return u;
  }
  render() {
    const { app } = this, g = GROUPS.find(q => q.id === this.open); if (!g) return; const top = this.drawer.querySelector('.tools')?.scrollTop || 0, act = document.activeElement?.dataset?.tool; let last = g.groups[0];
    const list = h('div', { class: 'tools' }); for (const t of toolsOf(g)) {
      if (app.editing && t.id === 'bulldoze') continue; if (t.group !== last) { last = t.group; list.append(h('h3', null, SUBHEAD[t.group] || t.group)); }
      const lock = lockReason(t, app.game), th = h('span', { class: 'th' }, icon(toolIcon(t), 27)); if (t.building) (this.queue ||= []).push([t, th]);
      list.append(h('button', { type: 'button', class: 'tool', dataset: { tool: t.id }, 'aria-pressed': String(app.tool === t), 'aria-disabled': lock ? 'true' : null, title: lock || toolDesc(t), onclick: () => { if (lock) { app.audio.play('error'); app.toast({ text: `${t.name}: ${lock}.`, tone: 'warn' }); } else app.setTool(app.tool === t && t.id !== 'query' ? null : t.id); } }, th, h('span', null, h('b', null, t.name), lock && h('small', null, lock)), h('span', { class: 'cost' }, lock ? icon('lock', 18) : app.editing ? 'Gratis' : costLabel(t).replace(' a casella', ''))));
    }
    const t = app.tool && groupOfTool(app.tool) === g ? app.tool : null;
    clear(this.drawer).append(h('header', null, h('h2', null, g.name), h('button', { type: 'button', class: 'win-x', 'aria-label': 'Chiudi il cassetto', onclick: () => this.close() }, icon('close', 19))), list); if (t) this.drawer.append(this.spec(t)); list.scrollTop = top; this.mark(); if (act) this.drawer.querySelector(`[data-tool="${CSS.escape(act)}"]`)?.focus({ preventScroll: true });
  }
  spec(t) {
    const app = this.app; return h('div', { class: 'spec' }, h('p', null, toolDesc(t)), h('ul', { class: 'facts' }, !app.editing && h('li', null, 'Costo ', h('b', null, costLabel(t))), toolFacts(t).map(([k, v]) => h('li', null, k + ' ', h('b', null, v)))),
      t.mode === 'brush' && h('div', { class: 'brush', role: 'group', 'aria-label': 'Ampiezza del pennello' }, 'Pennello', [0, 1, 2, 3].map(r => h('button', { type: 'button', class: 'btn' + (app.input.radius === r ? ' btn-sea' : ''), 'aria-pressed': String(app.input.radius === r), onclick: () => { app.input.radius = r; this.render(); } }, String(r * 2 + 1)))));
  }
  /** Building thumbnails render one per frame, never in a burst. */
  frame() { const q = this.queue?.shift(); if (!q) return; const [t, th] = q; if (!th.isConnected) return; const u = this.thumb(t); if (u) th.replaceChildren(h('img', { src: u, alt: '' })); }
  chip() {
    const t = this.app.tool, c = this.chipEl; c.hidden = !t || t.id === 'query' || !!this.open && isPhone() || !!this.app.input?.pending || !this.app.playing; if (c.hidden) return;
    clear(c).append(icon(toolIcon(t), 21), h('b', null, t.name), !this.app.editing && h('small', null, costLabel(t)), h('button', { type: 'button', class: 'ib', 'aria-label': 'Posa lo strumento', onclick: () => this.app.setTool(null) }, icon('close', 18)));
  }
  size(cmd) { const t = this.app.tool; if (!['rect', 'line'].includes(t?.mode)) return ''; const w = Math.abs(cmd.x1 - cmd.x0) + 1, d = Math.abs(cmd.y1 - cmd.y0) + 1; return t.mode === 'rect' ? `${w}×${d}` : `${w + d - 1} caselle`; }
  tag(o) {
    const el = this.tagEl; if (!o) { el.hidden = true; return; } const { r, cmd } = o, k = this.app.settings.uiScale, size = this.size(cmd); el.classList.toggle('bad', !r.ok); clear(el).append(this.app.editing ? (size || 'Gratis') : `${money(r.cost || 0)}${size ? ' · ' + size : ''}`, r.error ? h('small', null, r.error) : ''); el.hidden = false; const W = innerWidth / k, x = o.x / k; el.style.left = Math.min(x, W - el.offsetWidth - 22) + 'px'; el.style.top = Math.max(110, o.y / k) + 'px';
  }
  confirm(p) {
    const el = this.confirmEl; if (!p) { el.hidden = true; this.chip(); return; } if (isPhone()) this.close(); const r = p.result || {}, t = this.app.tool; this.chipEl.hidden = true; el.classList.toggle('bad', !r.ok); el.hidden = false;
    clear(el).append(h('div', { class: 'what' }, h('b', null, `${t.name}${this.size(p.cmd) ? ' ' + this.size(p.cmd) : ''}`), h('small', null, r.ok ? (this.app.editing ? 'Gratis' : `${money(r.cost)}, in cassa restano ${this.app.game.state.sandbox ? '∞' : money(this.app.game.state.funds - r.cost)}`) : r.error || 'Qui non si può')), h('button', { type: 'button', class: 'btn', onclick: () => this.app.input.setPending(null) }, 'Annulla'), h('button', { type: 'button', class: 'btn btn-main', disabled: !r.ok, onclick: () => this.app.input.confirmPending() }, 'Conferma'));
  }
}
