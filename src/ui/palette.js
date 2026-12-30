// Tool index (thumb tabs), drawer with costs and locks, active tool chip, live cost tag, confirm bar.
import { h, clear, money, fmt, isPhone, roving } from './dom.js';
import { icon, toolIcon, toolMark } from './icons.js';
import { BUILDINGS } from '../core/catalog.js';
import { choices as tenders } from './life/tender.js';
import { GROUPS, SUBHEAD, LATE, headOf, isFar, toolsOf, groupOfTool, lockReason, toolFacts, toolDesc, costLabel } from './catalogue.js';
import { headOpen, under } from './calm.js';
import { DEPARTMENTS } from '../core/council/departments.js';
import { foldGroups, splitTools, deptIfForeign } from './council/logic.js';
export class Palette {
  constructor(app) {
    this.app = app; this.open = null; this.thumbs = new Map();
    this.tabs = h('nav', { id: 'tabs', role: 'tablist', 'aria-label': 'Strumenti di costruzione' }, GROUPS.map((g, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', dataset: { g: g.id }, title: i < 10 ? `${g.name} (${(i + 1) % 10})` : g.name, style: { '--tc': g.col }, onclick: () => this.toggle(g.id) }, icon(g.icon, 24), g.name))); roving(this.tabs, '[role=tab]:not([hidden])');
    this.rest = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', 'aria-expanded': 'false', class: 'tab-rest', hidden: true, title: 'Gli strumenti degli altri settori', dataset: { g: '-' }, style: { '--tc': '#4a5f6f' }, onclick: () => { this.unfolded = !this.unfolded; this.fold(); this.edges(); this.app.audio.play('tap'); if (this.unfolded) this.rest.nextElementSibling?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }, icon('people', 24), 'Degli altri');
    const more = (d, ic, l) => h('button', { type: 'button', class: `tabs-more ${d < 0 ? 'back' : 'fwd'}`, tabIndex: -1, hidden: true, 'aria-label': l, onclick: () => { const v = this.tabs.scrollHeight > this.tabs.clientHeight + 4; this.tabs.scrollBy({ [v ? 'top' : 'left']: d * (v ? this.tabs.clientHeight : this.tabs.clientWidth) * 0.7, behavior: app.settings.reducedMotion ? 'auto' : 'smooth' }); } }, icon(ic, 22)); this.back = more(-1, 'back', 'Strumenti precedenti'); this.fwd = more(1, 'back', 'Altri strumenti');
    this.tabs.addEventListener('scroll', () => this.edges(), { passive: true }); addEventListener('resize', () => this.edges());
    this.drawer = h('section', { class: 'drawer', hidden: true, 'aria-label': 'Cassetto degli strumenti' }); this.chipEl = h('div', { class: 'chip', hidden: true }); this.tagEl = h('div', { class: 'tag', hidden: true }); this.confirmEl = h('div', { class: 'confirm', hidden: true, role: 'group', 'aria-label': 'Conferma costruzione' });
    app.ui.append(this.tabs, this.back, this.fwd, this.drawer, this.chipEl, this.tagEl, this.confirmEl);
    this.drawer.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const g = this.open; this.close(); this.tabs.querySelector(`[data-g=${g}]`)?.focus(); } });
  }
  groups() { return this.app.editing ? GROUPS.filter(g => ['terrain'].includes(g.id)) : GROUPS; }
  visible(v) { this.tabs.hidden = !v; if (!v) { this.close(); this.chipEl.hidden = this.tagEl.hidden = this.confirmEl.hidden = true; } const ok = new Set(this.groups().map(g => g.id)); for (const b of this.tabs.children) b.hidden = !ok.has(b.dataset.g); this.fold(); this.edges(); }
  /** The departments that are ours, or null when there is nobody else and every tool is ours. */
  get mine() { return this.app.editing || this.app.visiting ? null : this.app.council?.mine ?? null; }
  /** In company the drawers with something of ours come first; those of the others are folded behind one tab. */
  fold() {
    const at = document.activeElement, tab = new Map([...this.tabs.children].map(b => [b.dataset.g, b])), { own, rest } = foldGroups(this.groups(), this.mine), show = !!this.unfolded || rest.some(g => g.id === this.open || g.id === (this.app.tool && groupOfTool(this.app.tool).id)), want = this.mine ? [...own.map(g => tab.get(g.id)), this.rest, ...rest.map(g => tab.get(g.id))] : GROUPS.map(g => tab.get(g.id));
    if (!this.mine) { this.rest.remove(); this.rest.hidden = true; } if (want.some((b, k) => this.tabs.children[k] !== b)) this.tabs.append(...want); this.rest.hidden = !rest.length; this.rest.setAttribute('aria-expanded', String(show)); for (const g of rest) { const b = tab.get(g.id); b.hidden = !show; b.classList.add('of-others'); } for (const g of own) { const b = tab.get(g.id); b.hidden = false; b.classList.remove('of-others'); } if (this.tabs.contains(at)) at.focus({ preventScroll: true });
  }
  /** Who holds what has changed. */
  seats() { if (this.tabs.hidden) return; this.fold(); this.edges(); if (this.open) this.render(); this.mark(); this.chip(); }
  /** The arrows at the ends of the strip say that there is more, and take you there. */
  edges() { const t = this.tabs, a = t.hidden || !isPhone(), v = getComputedStyle(t).flexDirection === 'column', p = v ? t.scrollTop : t.scrollLeft, m = v ? t.scrollHeight - t.clientHeight : t.scrollWidth - t.clientWidth; this.back.hidden = a || p < 6; this.fwd.hidden = a || p > m - 6; }
  /** Monthly: rebuild the open drawer only when some tool became available or closed. */
  months() { if (this.open && this.locks(GROUPS.find(q => q.id === this.open)) !== this.lockKey) this.render(); }
  locks(g) { const l = toolsOf(g, this.app.game?.state); return [...l.map(t => lockReason(t, this.app.game) || ''), ...LATE.map(k => +this.unrolled(k, l))].join('|'); }
  /** Are the tools under this heading in sight? What the player does with it is remembered. */
  unrolled(head, tools) { return headOpen(head, under(head, tools), this.app.game?.state, { tool: this.app.tool, chosen: this.app.settings?.folds?.[`head-${head}`] }); }
  radius(r) { this.app.input.radius = Math.max(0, Math.min(3, r)); if (this.open) this.render(); this.chip(); this.app.input.dirtyHover = true; }
  toggle(id) { this.open === id ? this.close() : this.show(id); this.app.audio.play('tap'); }
  close() { this.open = null; this.drawer.hidden = true; this.mark(); this.chip(); }
  mark() { if (this.mine) this.fold(); for (const b of this.tabs.children) b.setAttribute('aria-selected', String(b.dataset.g === (this.open || (this.app.tool && this.app.tool.id !== 'query' ? groupOfTool(this.app.tool).id : '')))); }
  /** Lights up a tab for the guide, scrolling the strip until it is in sight. */
  lead(id) { const b = this.tabs.querySelector(`[data-g=${id}]`); if (!b) return; if (b.hidden) { this.unfolded = true; this.fold(); } b.classList.add('pulse'); b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  show(id) { this.app.input?.setPending(null); if (isPhone()) this.app.windows.closeAll(); this.open = id; this.drawer.hidden = false; this.render(); this.chip(); this.app.emit('drawer', id); }
  thumb(t) {
    if (!t.building) return null; if (this.thumbs.has(t.building)) return this.thumbs.get(t.building); let u = null; try { u = this.app.view?.thumbnail?.(t.building) || null; } catch (e) { console.warn('miniatura non disponibile', t.building, e.message); }
    this.thumbs.set(t.building, u); return u;
  }
  render() {
    const { app } = this, g = GROUPS.find(q => q.id === this.open); if (!g) return; this.lockKey = this.locks(g); const top = this.shown === g.id && this.drawer.querySelector('.tools')?.scrollTop || 0, act = document.activeElement?.dataset?.tool; let last = g.groups[0]; if (this.shown !== g.id) this.ahead = this.others = this.prizes = false; this.shown = g.id; const all = toolsOf(g, app.game?.state).filter(t => !(app.editing && t.id === 'bulldoze')), far = app.editing ? [] : all.filter(t => isFar(t, app.game.state)), won = app.editing ? [] : all.filter(t => t.group === 'honour' && lockReason(t, app.game)); // works the town has not earned: one line for all of them
    const { own, rest } = splitTools(all, this.mine), alone = !own.some(t => this.ahead || !far.includes(t)), list = h('div', { class: 'tools' }), put = (t, foreign) => {
      if (!this.ahead && far.includes(t) || !this.prizes && won.includes(t)) return; const head = headOf(t), late = !foreign && LATE.includes(head), open = !late || this.unrolled(head, all);
      if (!foreign && head !== last) { last = head; const n = SUBHEAD[head] || head; list.append(h('h3', late ? { class: 'late' } : null, late ? h('button', { type: 'button', dataset: { tool: `head-${head}` }, 'aria-expanded': String(open), onclick: () => { if (open && under(head, all).includes(app.tool)) app.setTool(null); app.unfold(`head-${head}`, !open); this.render(); } }, n, h('small', null, String(under(head, all).filter(q => this.ahead || !far.includes(q)).length))) : n)); } if (!open) return;
      const lock = lockReason(t, app.game), th = h('span', { class: 'th' }, toolMark(t, 27)); if (t.building) (this.queue ||= []).push([t, th]);
      list.append(h('button', { type: 'button', class: 'tool' + (app.tutorial?.points(t.id) ? ' pulse' : ''), dataset: { tool: t.id }, 'aria-pressed': String(app.tool === t), 'aria-disabled': lock ? 'true' : null, title: lock || toolDesc(t), onclick: () => { if (lock) { app.audio.play('error'); app.toast({ text: `${t.name}: ${lock}.`, tone: 'warn' }); } else app.setTool(app.tool === t && t.id !== 'query' ? null : t.id); } }, th, h('span', null, h('b', null, t.name), lock && h('small', null, lock)), h('span', { class: 'cost' }, lock ? icon('lock', 18) : app.editing ? 'Gratis' : costLabel(t).replace(' a casella', ''))));
    }; for (const t of own) put(t);
    const nearby = rest.map(r => ({ ...r, tools: r.tools.filter(t => this.ahead || !far.includes(t)) })).filter(r => r.tools.length), many = nearby.reduce((a, r) => a + r.tools.length, 0), open = this.others || alone || rest.some(r => r.tools.includes(app.tool)); // of others: folded, and what is done with them is a proposal
    if (many && !alone) list.append(h('button', { type: 'button', class: 'btn ahead', dataset: { tool: 'others' }, 'aria-expanded': String(open), onclick: () => { this.others = !open; if (open && app.tool && this.foreign(app.tool)) app.setTool(null); this.render(); } }, icon('people', 19), `Degli altri (${many})`)); if (open) for (const r of nearby) { list.append(h('p', { class: 'of-dept', style: { '--dc': DEPARTMENTS[r.dept].col } }, icon(DEPARTMENTS[r.dept].icon, 20), h('span', null, h('b', null, app.council.whose(r.dept)), h('small', null, 'Quello che disegni diventa una proposta.')))); for (const t of r.tools) put(t, r.dept); }
    if (won.length) list.append(h('button', { type: 'button', class: 'btn ahead', dataset: { tool: 'prizes' }, 'aria-expanded': String(!!this.prizes), onclick: () => { this.prizes = !this.prizes; this.render(); } }, this.prizes ? 'Nascondi quelle da meritare' : won.length === 1 ? 'Un’altra si merita con le lodi' : `${won.length} si meritano con le lodi`));
    if (far.length) list.append(h('button', { type: 'button', class: 'btn ahead', dataset: { tool: 'ahead' }, 'aria-expanded': String(!!this.ahead), onclick: () => { this.ahead = !this.ahead; this.render(); } }, this.ahead ? 'Nascondi ciò che è lontano' : far.length === 1 ? 'Un altro arriverà più avanti' : `Altri ${far.length} arriveranno più avanti`));
    const t = app.tool && groupOfTool(app.tool) === g ? app.tool : null;
    clear(this.drawer).append(h('header', null, h('h2', null, g.name), h('button', { type: 'button', class: 'win-x', 'aria-label': 'Chiudi il cassetto', onclick: () => this.close() }, icon('close', 19))), g.id === 'opere' && !app.editing ? h('div', { class: 'actions left' }, h('button', { type: 'button', class: 'btn', onclick: () => app.windows.show('works') }, 'Grandi opere'), h('button', { type: 'button', class: 'btn', onclick: () => app.windows.show('honours') }, 'Lodi')) : '', list); if (t) this.drawer.append(this.spec(t)); list.scrollTop = top; this.mark(); if (act) this.drawer.querySelector(`[data-tool="${CSS.escape(act)}"]`)?.focus({ preventScroll: true });
  }
  spec(t) {
    const app = this.app; return h('div', { class: 'spec' }, h('p', null, toolDesc(t)), h('ul', { class: 'facts' }, !app.editing && h('li', null, 'Costo ', h('b', null, costLabel(t))), toolFacts(t).map(([k, v]) => h('li', null, k + ' ', h('b', null, v)))), app.tool === t && tenders(app),
      t.mode === 'brush' && h('div', { class: 'brush', role: 'group', 'aria-label': 'Ampiezza del pennello' }, 'Pennello', [0, 1, 2, 3].map(r => h('button', { type: 'button', class: 'btn' + (app.input.radius === r ? ' btn-sea' : ''), 'aria-pressed': String(app.input.radius === r), onclick: () => this.radius(r) }, String(r * 2 + 1)))));
  }
  /** Building thumbnails render one per frame, never in a burst. */
  frame() { const q = this.queue?.shift(); if (!q) return; const [t, th] = q; if (!th.isConnected) return; const u = this.thumb(t); if (u) th.replaceChildren(h('img', { src: u, alt: '' })); }
  chip() {
    const t = this.app.tool, c = this.chipEl; c.hidden = !t || t.id === 'query' || !!this.open && isPhone() || !!this.app.input?.pending || !this.app.playing; if (c.hidden) return;
    const ph = isPhone(), ed = this.app.editing, r = this.app.input.radius; c.classList.toggle('two', ph);
    clear(c).append(toolMark(t, 21), h('button', { type: 'button', class: 'chip-name', title: t.life ? 'Apri la finestra' : 'Apri il cassetto', onclick: () => (t.life ? t.open?.() : this.show(groupOfTool(t).id)) }, h('span', null, h('b', null, t.name), !ed && h('small', null, ' ' + (this.foreign(t) ? 'da proporre' : ph ? costLabel(t).replace(' a casella', '') : costLabel(t)))), ph && h('small', { class: 'tip' }, toolDesc(t))),
      !ed && this.turns(t) && h('button', { type: 'button', class: 'ib turn', 'aria-label': 'Volta il lotto', title: 'Volta il lotto (V)', onclick: () => { this.app.input.rotate(); this.app.audio.play('tap'); } }, icon('turn', 20)), ph && t.mode === 'brush' && h('button', { type: 'button', class: 'ib size', 'aria-label': `Pennello ${r * 2 + 1}, tocca per cambiare`, onclick: () => this.radius((r + 1) % 4) }, `${r * 2 + 1}×${r * 2 + 1}`), ph && !ed && this.app.prevTool && this.app.prevTool !== t && !lockReason(this.app.prevTool, this.app.game) && h('button', { type: 'button', class: 'ib swap', 'aria-label': `Torna a ${this.app.prevTool.name}`, onclick: () => this.app.setTool(this.app.prevTool.id) }, icon(toolIcon(this.app.prevTool), 20)),
      h('button', { type: 'button', class: 'ib drop', 'aria-label': 'Posa lo strumento', onclick: () => this.app.setTool(null) }, icon('close', 18)), !ed && !this.open && tenders(this.app));
  }
  /** The department of a tool that is not ours, or null. r: its preview; inside the districts entrusted to us every tool is ours. */
  foreign(t, r) { return t.life || r && this.app.granted(r.tiles) ? null : deptIfForeign(t.id, this.mine); }
  turns(t) { const d = t?.building && BUILDINGS[t.building]; return !!d && d.w !== d.h; }
  size(cmd) { const t = this.app.tool; if (!['rect', 'line'].includes(t?.mode)) return ''; const w = Math.abs(cmd.x1 - cmd.x0) + 1, d = Math.abs(cmd.y1 - cmd.y0) + 1; return t.mode === 'rect' ? `${w}×${d}` : `${w + d - 1} caselle`; }
  tag(o) {
    const el = this.tagEl; if (!o) { el.hidden = true; return; } const { r, cmd } = o, k = this.app.scale || 1, size = this.size(cmd); el.classList.toggle('bad', !r.ok); clear(el).append(this.app.editing || this.app.tool?.light ? (size || (this.app.tool?.light && r.tiles?.length > 1 ? `${fmt(r.tiles.length)} caselle` : 'Gratis')) : `${money(r.cost || 0)}${size ? ' · ' + size : ''}`, r.error ? h('small', null, r.error) : ''); el.hidden = false; const W = innerWidth / k, x = o.x / k; el.style.left = Math.min(x, W - el.offsetWidth - 22) + 'px'; el.style.top = Math.max(110, o.y / k) + 'px';
  }
  confirm(p) {
    const el = this.confirmEl; if (!p) { if (!el.hidden || this.chipEl.hidden) { el.hidden = true; this.chip(); } return; } if (isPhone()) this.close(); const r = p.result || {}, t = this.app.tool; this.chipEl.hidden = true; el.classList.toggle('bad', !r.ok); el.hidden = false;
    clear(el).append(!this.app.editing && r.ok && tenders(this.app), h('div', { class: 'what' }, h('b', null, `${t.name}${this.size(p.cmd) ? ' ' + this.size(p.cmd) : ''}`), h('small', null, r.ok ? (this.app.editing ? 'Gratis' : `${money(r.cost)}, in cassa restano ${this.app.game.state.sandbox ? '∞' : money(this.app.game.state.funds - r.cost)}`) : r.error || 'Qui non si può')), this.turns(t) && h('button', { type: 'button', class: 'btn', 'aria-label': 'Volta il lotto', onclick: () => this.app.input.rotate() }, icon('turn', 20)), h('button', { type: 'button', class: 'btn', onclick: () => this.app.input.setPending(null) }, 'Annulla'), h('button', { type: 'button', class: 'btn btn-main', disabled: !r.ok, onclick: () => this.app.input.confirmPending() }, this.foreign(t, r) ? 'Proponi' : 'Conferma'));
  }
}
