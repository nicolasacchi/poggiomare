// Window manager: draggable paper sheets on desktop, bottom sheets on phones, modal dialogs with focus trap.
import { h, add, btn, focusables, isPhone, clamp, nextId, waiting } from './dom.js';
import { icon } from './icons.js';
import { reason, missing } from './late.js';
const same = (a, b) => a.childNodes.length === b.childNodes.length && [...a.childNodes].every((n, i) => n.isEqualNode(b.childNodes[i])) && (q => [...a.querySelectorAll('input')].every((n, i) => n.value === q[i].value && n.checked === q[i].checked))(b.querySelectorAll('input'));
/** What a guest may open in the town of somebody else: only what is read. */
const FOR_GUESTS = new Set(['confirm', 'query', 'gulf', 'help', 'settings', 'datamap', 'stats', 'graphs', 'population', 'approval', 'education', 'industry']);
/** Pure: does a sheet reach under the lower edge of the page? */
export const over = (r, height) => r.bottom > height + 1;
/** Sheets of the title page that lead to no city. */
const AT_TITLE = new Set(['settings', 'credits', 'help', 'bring']);
export class Windows {
  constructor(root, app) {
    this.root = root; this.app = app; this.open = new Map(); this.defs = new Map(); this.z = 10; this.pos = new Map();
    addEventListener('resize', () => { this.app.fit?.(); for (const w of this.open.values()) { if (!isPhone()) this.untuck(w); this.place(w); } });
  }
  /** The registers live in their own files: those of the title, fetched when idle, and those of a city, fetched while it opens. Both at the first request, if it comes before. */
  load() { return this.loading ||= this.loader().catch(e => { this.loading = null; this.lost(e); throw e; }); }
  rest() { return this.resting ||= this.load().then(() => this.city()).then(() => { this.whole = true; }).catch(e => { if (this.loading) this.lost(e); this.resting = null; throw e; }); }
  async lost(e) { console.warn('registri non caricati', e); const q = missing(await reason(), this.losses = (this.losses || 0) + 1); this.app.toast({ slot: 'late', text: q.reload ? q.text : 'Non riesco ad aprire i registri: controlla la connessione.', tone: 'bad', ...(q.reload ? { action: q.action, onAction: () => location.reload() } : {}) }); }
  /** Something asked for before its file is here. */
  later(run) { if (this.whole) return false; this.rest().then(run, () => {}); return true; }
  define(id, def) { if (!def.help && !def.noHelp && this.topics?.[id]) def.help = this.topics[id]; this.defs.set(id, def); }
  toggle(id, arg) { return this.open.has(id) && !arg ? this.close(id) : this.show(id, arg); }
  /**
   * def: {title, icon, width, build(body, arg, win), refresh(win)?, live:'day'|'month', modal, onClose}
   * Or only the head of it, with `from` instead of `build`: a function that fetches the file of the sheet, which defines it again whole. The sheet opens at once, and is written as soon as the file is here.
   */
  show(id, arg, inline) {
    if (this.app.visiting && !inline && !FOR_GUESTS.has(id) && !this.app.life?.guests(id)) { if (!this.later(() => this.show(id, arg))) this.app.guest(); return null; }
    const def = inline || this.defs.get(id); if (!def) { this.later(() => { if (this.defs.has(id)) this.show(id, arg); }); return null; }
    if (!this.app.playing && !inline && !AT_TITLE.has(id)) this.app.ahead?.(); // whoever opens this at the title is about to open a city
    if (this.open.has(id)) { const w = this.open.get(id); w.arg = arg ?? w.arg; this.untuck(w); this.render(w); this.front(w); w.el.focus({ preventScroll: true }); return w; }
    if (isPhone() && !def.modal) for (const w of [...this.open.values()]) if (!w.def.modal) this.close(w.id, false);
    const tid = nextId('wt'), title = h('h2', { id: tid }, def.title), body = h('div', { class: 'win-body' }); body.append = (...k) => add(body, k); // nested arrays and false are welcome in build()
    const el = h('section', { class: `win win-${id}${def.modal ? ' is-modal' : ''}${def.cls ? ' ' + def.cls : ''}`, role: 'dialog', 'aria-modal': def.modal ? 'true' : null, 'aria-labelledby': tid, tabindex: -1, style: { '--w': (def.width || 460) + 'px' } },
      h('header', { class: 'win-head' }, def.icon && icon(def.icon, 26), title, def.help && h('button', { type: 'button', class: 'win-q', 'aria-label': `Spiegazione: ${def.title}`, title: 'Come funziona', onclick: () => this.show('help', { topic: def.help, back: isPhone() ? id : null }) }, icon('help', 20)), !def.locked && h('button', { type: 'button', class: 'win-x', 'aria-label': `Chiudi ${def.title}`, onclick: () => this.close(id) }, icon('close', 20))), body);
    const w = { id, def, el, body, title, arg, from: document.activeElement };
    if (def.modal) { w.scrim = h('div', { class: 'scrim', onpointerdown: () => { if (!def.locked && !def.sticky) this.close(id); } }); this.root.append(w.scrim); }
    this.root.append(el); this.open.set(id, w); this.drag(w);
    el.addEventListener('pointerdown', () => { this.front(w); w.press = true; const free = () => { removeEventListener('pointerup', free, true); removeEventListener('pointercancel', free, true); setTimeout(() => { w.press = false; if (w.late && this.open.get(id) === w) { w.late = false; this.again(w); } }, 60); }; addEventListener('pointerup', free, true); addEventListener('pointercancel', free, true); });
    el.addEventListener('keydown', e => this.keys(e, w));
    w.fade = () => { const b = w.body, on = b.scrollHeight - b.scrollTop - b.clientHeight > 12; if (on !== w.faded) { w.faded = on; el.classList.toggle('more', on); } }; body.addEventListener('scroll', w.fade, { passive: true }); w.watch = [new ResizeObserver(() => { w.fade(); this.keepIn(w); }), new MutationObserver(w.fade)]; w.watch[0].observe(body); w.watch[1].observe(body, { childList: true, subtree: true });
    this.render(w); this.front(w); this.place(w);
    (el.querySelector('[data-autofocus]') || el).focus({ preventScroll: true });
    this.app.audio?.play('paper'); this.app.emit('window', { id, open: true }); return w;
  }
  render(w, gentle = false) {
    if (w.def.from) return this.fetch(w);
    const top = w.body.scrollTop, key = document.activeElement && w.body.contains(document.activeElement) ? document.activeElement.dataset.k || document.activeElement.id : null;
    // built aside first: an unchanged sheet keeps its nodes, so a finger already on a button never loses it
    const next = h('div'); next.append = (...k) => add(next, k); this.reading(w, () => w.def.build(next, w.arg, w)); if (gentle && same(next, w.body)) return; w.body.replaceChildren(...next.childNodes); w.body.scrollTop = top;
    if (key) w.body.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  /** The file of a sheet that is open: what it says is written when it is here, or why it is not. */
  async fetch(w) {
    if (w.coming) return; w.coming = true; const { id } = w; w.body.replaceChildren(waiting()); let q = null; try { await w.def.from(); if (this.defs.get(id).from) throw new Error(`il registro ${id} non è arrivato`); } catch (e) { console.warn('registro non caricato', id, e); w.tries = (w.tries || 0) + 1; q = missing(await reason(), w.tries); }
    w.coming = false; if (this.open.get(id) !== w) return; if (q) return void w.body.replaceChildren(h('p', { class: 'note warn', role: 'alert' }, q.text), h('div', { class: 'actions' }, btn(q.action, () => (q.reload ? location.reload() : this.fetch(w)), 'btn-main', { 'data-k': 'late' })));
    const held = w.el.contains(document.activeElement) && document.activeElement !== w.el; w.def = this.defs.get(id); this.render(w); this.place(w); if (!held) w.el.querySelector('[data-autofocus]')?.focus({ preventScroll: true }); this.app.emit('written', id);
  }
  /** Remembers which questions to the server a sheet depends on: when one is answered the sheet is drawn again. */
  reading(w, f, more) { const sim = this.app.game?.sim; if (!sim?.track) return f(); const n = sim.track(f); w.needs = more ? new Set([...w.needs || [], ...n]) : n; }
  /** Draws a sheet again, unless a hand is on it: then as soon as it is free. */
  again(w) {
    const a = document.activeElement; if (w.body.contains(a) && a.matches('input[type=range]:active,input[type=text],input[type=number],select,textarea')) return;
    if (w.def.from) return; if (w.press) { w.late = true; return; } if (w.def.refresh && !w.def.whole?.(w)) this.reading(w, () => w.def.refresh(w), true); else this.render(w, true);
  }
  answered(key) { for (const w of [...this.open.values()]) if (w.needs?.has(key)) this.again(w); }
  /** Something was done to the city: whatever speaks of it is read again. */
  touched() { for (const w of [...this.open.values()]) if (w.needs?.size || ['live', 'month', 'year', 'day'].includes(w.def.live)) this.again(w); }
  keys(e, w) {
    if (e.key === 'Escape' && !w.def.locked) { e.preventDefault(); e.stopPropagation(); this.close(w.id); return; }
    if (e.key === 'Tab' && w.def.modal) {
      const f = focusables(w.el); if (!f.length) return e.preventDefault();
      const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || a === w.el)) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  }
  front(w) { if (w.scrim) w.scrim.style.zIndex = ++this.z; w.el.style.zIndex = ++this.z; }
  place(w) {
    const { el, def, id } = w; if (isPhone() || def.modal) { el.style.left = el.style.top = ''; return; }
    const k = this.app.settings.uiScale || 1, co = (this.app.hud?.tall || 0) * (this.app.scale || 1) / k; el.style.setProperty('--co', co + 'px'); /* the bar of the seats takes room from the sheet too */ const r = el.getBoundingClientRect(), W = innerWidth / k, H = innerHeight / k, bw = r.width / k, bh = r.height / k;
    const n = [...this.open.keys()].indexOf(id), g = this.app.tutorial?.el?.getBoundingClientRect(), x0 = g && g.right / k + 12 + bw < W - 96 ? g.right / k + 12 : 28, p = this.pos.get(id) || { x: x0 + n * 34, y: 104 + co + n * 26 }; // the guide stays in sight
    el.style.left = clamp(p.x, 8, Math.max(8, W - bw - 8)) + 'px'; el.style.top = clamp(p.y, 82 + co, Math.max(82 + co, H - bh - 24)) + 'px';
  }
  /** A sheet that grew after it was placed (a list came from the server) must not put its last button under the edge of the page. */
  keepIn(w) { if (!isPhone() && !w.def.modal && this.open.get(w.id) === w && over(w.el.getBoundingClientRect(), innerHeight)) this.place(w); }
  drag(w) {
    const head = w.el.querySelector('.win-head'); let s0 = null;
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || w.def.modal && !isPhone()) return;
      const k = this.app.settings.uiScale || 1; s0 = { x: e.clientX, y: e.clientY, l: parseFloat(w.el.style.left) || 0, t: parseFloat(w.el.style.top) || 0, k, sheet: isPhone() }; head.setPointerCapture(e.pointerId);
    });
    head.addEventListener('pointermove', e => {
      if (!s0) return; const dx = (e.clientX - s0.x) / s0.k, dy = (e.clientY - s0.y) / s0.k;
      if (s0.sheet) { w.el.style.transform = `translateY(${Math.max(0, dy)}px)`; return; }
      this.pos.set(w.id, { x: s0.l + dx, y: s0.t + dy }); this.place(w); this.app.hud?.dodge();
    });
    const end = e => { if (s0?.sheet) { w.el.style.transform = ''; if ((e.clientY - s0.y) > 90 && !w.def.locked && e.type === 'pointerup') this.close(w.id); } s0 = null; };
    head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
  }
  close(id, focus = true) {
    const w = this.open.get(id); if (!w) return false;
    this.open.delete(id); for (const o of w.watch) o.disconnect(); w.el.remove(); w.scrim?.remove(); w.def.onClose?.(w); this.app.emit('window', { id, open: false });
    if (focus && w.from?.isConnected) w.from.focus?.({ preventScroll: true });
    return true;
  }
  /** On a phone a sheet covers the map: a link to a place folds it to its title, one tap away, instead of losing it. */
  tuck() {
    if (!isPhone()) return; let kept = null; for (const w of [...this.open.values()].reverse()) if (kept || w.def.modal) this.close(w.id, false); else kept = w;
    if (!kept || kept.tab) return; const w = kept; w.el.classList.add('tucked'); w.tab = h('button', { type: 'button', class: 'tuck-tab', 'aria-label': `Riapri ${w.title.textContent}`, onclick: () => this.untuck(w) }, 'Riapri'); w.title.after(w.tab);
  }
  untuck(w) { if (!w.tab) return; w.tab.remove(); w.tab = null; w.el.classList.remove('tucked'); w.el.focus({ preventScroll: true }); }
  /** Sheets that really cover the map. */
  get covering() { return [...this.open.values()].filter(w => !w.tab).length; }
  dropTucked() { for (const w of [...this.open.values()]) if (w.tab) this.close(w.id, false); }
  closeAll() { for (const id of [...this.open.keys()]) this.close(id, false); }
  closeTop() { const t = [...this.open.values()].filter(w => !w.def.locked).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0]; return t ? this.close(t.id) : false; }
  get modal() { return [...this.open.values()].some(w => w.def.modal); }
  /** Live refresh; skipped while the user is manipulating a control inside the sheet. */
  refresh(when) {
    for (const w of this.open.values()) {
      if (w.def.live === when) this.again(w);
    }
  }
  confirm({ title, text, ok = 'Conferma', cancel = 'Annulla', danger, input, icon: ic }) {
    return new Promise(res => {
      let val = null; const field = input && h('input', { type: 'text', class: 'field', maxlength: input.max || 40, value: input.value || '', 'aria-label': input.label, placeholder: input.placeholder || '', 'data-autofocus': true });
      const done = v => { val = v; this.close('confirm'); };
      this.show('confirm', null, {
        title, icon: ic, modal: true, width: 400, onClose: () => res(val),
        build: b => b.append(h('form', { onsubmit: e => { e.preventDefault(); done(input ? field.value : true); } }, text && h('p', { class: 'lead' }, text), field || '', h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => done(input ? null : false) }, cancel), h('button', { type: 'submit', class: 'btn ' + (danger ? 'btn-danger' : 'btn-main'), 'data-autofocus': !input }, ok)))),
      });
    });
  }
}
