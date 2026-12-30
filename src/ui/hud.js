// Top cartouche, vital signs, minimap, map instruments, legend, toasts.
import { h, s, clear, fmt, money, signed, compact, isPhone } from './dom.js';
import { washed, icon, weatherIcon } from './icons.js';
import { MONTH_NAMES } from '../core/constants.js';
import { OVERLAYS } from '../core/catalog.js';
import { paintMap, tileToMap, mapToTile, MAP_META } from './mapdraw.js';
import { legendStops } from '../render/overlay.js';
import { running } from './economy.js';
import { waiting as onDesk } from '../core/life/desk.js';
const SPEEDS = [['pause', 'Pausa'], ['slow', 'Lenta'], ['play', 'Normale'], ['fast', 'Veloce']];
/** Pure: demand -1..1 as whole arrows, -3..3. */
export const pullOf = v => { const a = Math.abs(v || 0); return a < 0.06 ? 0 : Math.sign(v) * (a > 0.55 ? 3 : a > 0.25 ? 2 : 1); };
/** Pure: the widest stretch between two edges that no sheet covers. sheets: [{left, right}]. */
export function freeStrip(sheets, l, r) {
  let best = { l, r: l }, at = l; for (const q of [...sheets].sort((a, b) => a.left - b.left)) { const end = Math.min(r, q.left); if (end - at > best.r - best.l) best = { l: at, r: end }; at = Math.max(at, q.right); }
  return r - at > best.r - best.l ? { l: at, r } : best.r > best.l ? best : { l: r, r };
}
/** How long an unmade choice of a praise stays under the bar, in days: after that the number on «Registri» is enough. */
const REMIND = 360;
export class Hud {
  constructor(app) {
    this.app = app; const ui = app.ui, ib = (ic, label, fn, x = {}) => h('button', { type: 'button', class: 'ib', 'aria-label': label, title: label, onclick: fn, ...x }, icon(ic));
    this.ticks = Array.from({ length: 30 }, () => h('i')); this.frameEl = h('div', { id: 'frame', 'aria-hidden': 'true' }, this.ticks);
    this.name = h('b'); this.date = h('span'); this.sky = h('span', { class: 'sky' }); // on phones the weather sits next to the date
     this.speedBtns = SPEEDS.map(([ic, l], i) => ib(ic, l, () => app.setSpeed(i), { 'aria-pressed': 'false' }));
    this.bPlay = ib('pause', 'Ferma il tempo', () => app.setSpeed(this.now() ? 0 : app.lastSpeed || 1), { class: 'ib play' }); this.bRate = ib('slow', 'Cambia velocità', () => { const s = this.now(); app.setSpeed(s ? s % 3 + 1 : app.lastSpeed || 1); }, { class: 'ib rate' });
    this.menu = ib('menu', 'Registri e menu', () => app.windows.toggle('menu'), { id: 'menuBtn' }); this.menuDot = h('span', { class: 'dot', hidden: true }); this.menu.append(this.menuDot);
    this.slot = h('div', { id: 'company' }); // it belongs to the people of the city: council, who is here
    this.city = h('header', { id: 'city', class: 'hud' }, h('button', { type: 'button', class: 'city-name', title: 'Statistiche della città', onclick: () => app.windows.toggle('stats') }, this.name, h('span', { class: 'when' }, this.date, this.sky)), h('div', { class: 'speed', role: 'group', 'aria-label': 'Velocità' }, this.speedBtns.map(b => (b.classList.add('full'), b)), this.bPlay, this.bRate), this.slot, this.menu);
    const vit = (cls, label, win) => { const b = h('b'), em = h('em'), el = h('button', { type: 'button', class: 'vit ' + cls, onclick: () => app.windows.toggle(win) }, h('small', null, label), b, em); el.b = b; el.em = em; return el; };
    this.funds = vit('v-fund', 'Cassa', 'budget'); this.pop = vit('v-pop', 'Abitanti', 'population'); this.appr = vit('v-app', 'Consenso', 'approval'); this.wx = vit('v-wx', 'Meteo', 'stats'); this.pop.em.remove(); this.appr.em.remove(); this.wx.em.remove();
    this.bars = ['house', 'shop', 'works'].map((k, i) => h('div', null, washed(icon(k, 19), 1 + 2 * i), h('span', { class: 'pull' }, h('i'), h('i'), h('i')))); // who would like to come: arrows up, arrows down, or a flat line
    this.dem = h('button', { type: 'button', class: 'vit v-dem', onclick: () => app.windows.toggle('industry') }, h('div', { class: 'demand', 'aria-hidden': 'true' }, this.bars), this.demSr = h('span', { class: 'sr' }));
    this.vitals = h('div', { id: 'vitals', class: 'hud', role: 'group', 'aria-label': 'Stato della città' }, this.funds, this.pop, this.dem, this.appr, this.wx);
    this.deskBtns = {}; const desk = [['budget', 'coins', 'Bilancio'], ['datamap', 'map', 'Mappe dei dati'], ['graphs', 'chart', 'Grafici', 'opt'], ['today', 'hourcity', 'Città di oggi (Y)', 'opt'], ['advisors', 'bubble', 'Consiglieri'], ['news', 'news', 'Giornale'], ['offers', 'scroll', 'Sulla scrivania'], ['menu', 'menu', 'Tutti i registri']];
    this.desk = h('nav', { id: 'desk', class: 'hud', 'aria-label': 'Registri' }, desk.map(([w, ic, l, c]) => { const b = ib(ic, l, () => app.windows.toggle(w), { 'aria-expanded': 'false' }); if (c) b.classList.add(c); b.dot = h('span', { class: 'dot', hidden: true }); b.append(b.dot); this.deskBtns[w] = b; return b; }));
    this.canvas = h('canvas', { width: 256, height: 256, tabindex: 0, role: 'img', 'aria-label': 'Minimappa: tocca per spostarti' });
    this.mini = h('aside', { class: 'minimap', 'aria-label': 'Minimappa' }, this.canvas, h('div', { class: 'mini-row' }, ib('rotl', 'Ruota a sinistra (Q)', () => { app.view.rotateStep(-1); app.emit('camera', 'rotate'); }), ib('plus', 'Avvicina', () => app.view.zoomBy(1.35)), ib('minus', 'Allontana', () => app.view.zoomBy(1 / 1.35)), ib('rotr', 'Ruota a destra (E)', () => { app.view.rotateStep(1); app.emit('camera', 'rotate'); })));
    this.bindMini(this.canvas);
    this.bUndo = ib('undo', 'Annulla l’ultima costruzione', () => app.undo()); this.bUnder = ib('under', 'Vista sotterranea (U)', () => { app.dug = false; app.setUnderground(!app.underground); }, { 'aria-pressed': 'false' }); this.bPan = ib('hand', 'Un dito muove la mappa', () => app.setPanMode(!app.panMode), { 'aria-pressed': 'false' }); this.bMini = ib('compass', 'Mostra la minimappa', () => { this.mini.classList.toggle('small'); this.bMini.setAttribute('aria-pressed', !this.mini.classList.contains('small')); this.paint(); }, { 'aria-pressed': 'false' });
    this.side = h('div', { id: 'side', role: 'group', 'aria-label': 'Strumenti di vista' }, this.bPan, this.bUndo, this.bUnder, this.bMini);
    this.pinBox = h('div', { id: 'pins' }); this.extra = new Map();
    this.waiting = []; this.legend = h('aside', { class: 'legend', hidden: true, 'aria-label': 'Legenda' }); this.toasts = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); this.live = h('div', { class: 'sr', 'aria-live': 'assertive' });
    ui.append(this.frameEl, this.city, this.vitals, this.desk, this.mini, this.side, this.pinBox, this.legend, this.toasts, this.live); this.layout(); addEventListener('resize', () => this.layout());
    app.on('window', ({ id, open }) => { if (open) { const slot = { honours: 'honour', works: 'work', offers: 'offer' }[id]; if (slot) [...this.toasts.children].find(t => t.dataset.slot === slot)?.remove(); } this.deskBtns[id]?.setAttribute('aria-expanded', open); this.dodge(); });
  }
  /** Height of the strip of the company under the bar, 0 when there is nobody else. */
  get tall() { return this.slot.childElementCount ? 46 : 0; }
  layout() { const ph = isPhone(); this.bMini.hidden = !ph; if (ph !== this.ph) { this.mini.classList.toggle('small', ph); this.bMini.setAttribute('aria-pressed', 'false'); this.ph = ph; } this.tools(); this.dodge(); }
  /** The speed on the buttons: the one just asked for, until the server has answered. */
  now() { const v = this.app.speed; if (this.asked && (this.asked.v === v || performance.now() > this.asked.until)) this.asked = null; return this.asked ? this.asked.v : v; }
  /** A reminder under the bar that somebody else keeps: f(game) gives { text, icon, act, bad?, title?, button? } or null, and is asked at every turn. addPin(id, null) takes it away. */
  addPin(id, f) { if (f) this.extra.set(id, f); else this.extra.delete(id); this.pinKey = null; }
  /** Buttons that would do nothing are not shown on a phone, where every one of them hides some city. */
  tools() {
    const ph = this.ph, app = this.app, can = !!app.game?.canUndo?.(); this.bPan.hidden = !(matchMedia('(any-pointer: coarse)').matches || ph) || ph && (!app.tool || app.tool.id === 'query'); this.bUndo.hidden = ph && !can; this.bUndo.disabled = !can;
  }
  fresh() { this.day = this.wxType = this.pinKey = null; this.pinBox.replaceChildren(); this.toasts.replaceChildren(); this.waiting = []; }
  visible(v) { for (const e of [this.frameEl, this.city, this.vitals, this.desk, this.mini, this.side, this.pinBox]) e.hidden = !v; if (!v) this.legend.hidden = true; }
  update() {
    const game = this.app.game; if (!game) return; const st = game.state, T = (el, v) => { if (el.textContent !== v) el.textContent = v; }, A = (el, k, v) => { v = String(v); if (el.getAttribute(k) !== v) el.setAttribute(k, v); }, C = (el, k, v) => { if (el.classList.contains(k) !== v) el.classList.toggle(k, v); };
    if (this.day !== st.day) { this.day = st.day; this.ticks.forEach((t, i) => C(t, 'on', i < st.day)); this.tools(); } T(this.name, st.name); C(this.name, 'long', st.name.length > 18); T(this.date, `${st.day} ${(this.ph ? MONTH_NAMES[st.month].slice(0, 3) : MONTH_NAMES[st.month]).toLowerCase()} ${st.year}`);
    const sp = this.now(); if (this.spd !== sp || this.rate !== (sp || this.app.lastSpeed || 1)) {
      this.spd = sp; const k = this.rate = sp || this.app.lastSpeed || 1; this.speedBtns.forEach((b, i) => A(b, 'aria-pressed', sp === i)); this.bPlay.replaceChildren(icon(sp ? 'pause' : 'slow')); A(this.bPlay, 'aria-label', sp ? 'Ferma il tempo' : 'Avvia il tempo'); C(this.bPlay, 'stopped', !sp); C(this.city, 'stopped', !sp);
      this.bRate.replaceChildren(h('span', { class: 'gear', 'aria-hidden': 'true' }, [1, 2, 3].map(i => h('i', { class: i <= k ? 'on' : '' })))); A(this.bRate, 'aria-label', `Velocità ${SPEEDS[k][1].toLowerCase()}, tocca per cambiare`);
    }
    const net = running(st.budget?.current); T(this.funds.b, st.sandbox ? 'ƒ ∞' : Math.abs(st.funds) > 999999 ? 'ƒ ' + compact(st.funds) : money(st.funds)); C(this.funds.b, 'neg', st.funds < 0); T(this.funds.em, `${net >= 0 ? '▲' : '▼'} ${Math.abs(net) > 99999 ? 'ƒ ' + compact(Math.abs(net)) : signed(net)}`); C(this.funds.em, 'neg', net < 0); A(this.funds, 'title', 'Gestione dell’anno, senza le costruzioni: ' + signed(net));
    T(this.pop.b, fmt(st.population)); T(this.appr.b, st.population ? Math.round(st.approval) + '%' : '–'); C(this.appr.b, 'neg', st.population > 0 && st.approval < 35);
    const dk = ['R', 'C', 'I'].map(k => pullOf(st.demand[k])); if (this.dk !== dk.join()) {
      this.dk = dk.join(); dk.forEach((v, i) => { this.bars[i].className = v > 0 ? 'up' : v < 0 ? 'down' : 'flat'; [...this.bars[i].lastChild.children].forEach((a, k) => C(a, 'on', k < Math.abs(v))); });
      const word = v => (v > 0.5 ? 'forte' : v > 0.12 ? 'discreta' : v > -0.12 ? 'ferma' : 'in calo'), dt = `Domanda. Case ${word(st.demand.R)}, botteghe e uffici ${word(st.demand.C)}, officine e fabbriche ${word(st.demand.I)}`; T(this.demSr, dt); this.dem.title = dt;
    }
    const w = st.weather || {}, deg = Math.round(w.temp ?? 0) + '°'; if (this.wxType !== w.type) { this.wxType = w.type; this.wx.querySelector('small').replaceChildren(icon(weatherIcon(w.type), 21)); this.skyT = h('b'); this.sky.replaceChildren(icon(weatherIcon(w.type), 15), this.skyT); } T(this.wx.b, deg); T(this.skyT, deg); const wl = `${w.label || ''}, ${w.seasonLabel || ''}`; A(this.wx, 'title', wl); A(this.wx, 'aria-label', `Meteo: ${wl}, ${deg.slice(0, -1)} gradi`); A(this.sky, 'title', wl);
    const nOff = onDesk(st), nAll = nOff + (st.honours?.proposals.length || 0) + this.pick(st); for (const [d, n] of [[this.deskBtns.offers.dot, nOff], [this.menuDot, nAll]]) { if (d.hidden !== !n) d.hidden = !n; T(d, String(n)); } this.pins(); this.next(); this.dodge();
  }
  /** Great works that wait for a decision. */
  pick(st) { let k = 0; if (st.population) for (const b of this.app.game.world.buildings.values()) if (b.site === 'scelta') k++; return k; }
  /** Standing reminders under the top bar: what is burning, how far the goals are. */
  pins() {
    const g = this.app.game, st = g?.state; if (!st) return; const all = st.honours?.proposals || [], praise = all.some(p => st.totalDays - (p.day ?? 0) < REMIND) ? all.length : 0, ill = this.trouble?.(g) || '', pick = this.pick(st), D = st.disasters || [], sc = st.scenario?.status === 'active' ? st.scenario : null, goals = sc ? this.goals?.(g) : null, far = this.app.gulf?.pin?.(), stop = this.app.status?.pause(), more = [...this.extra.values()].map(f => f(g)).filter(Boolean), key = [D.map(d => d.type).join(), goals?.join(), praise, pick, ill, far?.text, stop?.text, ...more.map(q => q.text)].join('|'); if (key === this.pinKey) return; this.pinKey = key;
    clear(this.pinBox).append(D.length > 0 && h('div', { class: 'pin pin-bad' }, h('button', { type: 'button', onclick: () => { const l = st.disasters.filter(d => Number.isFinite(d.x)); if (l.length) { const d = l[(this.nextD = ((this.nextD ?? -1) + 1) % l.length)]; this.app.jump(d.x, d.y); } } }, icon('siren', 20), D.length > 1 ? `${D.length} emergenze` : this.app.disasterName(D[0])), h('button', { type: 'button', class: 'pin-do', onclick: () => this.app.rescue() }, 'Soccorsi')),
      stop && h('div', { class: 'pin pin-stop' }, h('button', { type: 'button', onclick: () => this.app.windows.toggle('clock') }, icon('hourcity', 20), stop.text), stop.act && h('button', { type: 'button', class: 'pin-do', onclick: stop.act[1] }, stop.act[0])),
      more.map(q => h('div', { class: 'pin' + (q.bad ? ' pin-ill' : '') }, h('button', { type: 'button', title: q.title, onclick: q.act }, icon(q.icon || 'flag', 20), q.text), q.button && h('button', { type: 'button', class: 'pin-do', onclick: q.button[1] }, q.button[0]))),
      goals && h('div', { class: 'pin' }, h('button', { type: 'button', onclick: () => this.app.windows.toggle('scenario') }, icon('flag', 20), `Obiettivi ${goals[0]}/${goals[1]}`)),
      ill && h('div', { class: 'pin pin-ill' }, h('button', { type: 'button', title: 'Che cosa blocca la città', onclick: () => this.app.windows.show('help', { tab: 'why' }) }, icon('lens', 20), ill)),
      praise > 0 && h('div', { class: 'pin' }, h('button', { type: 'button', onclick: () => this.app.windows.toggle('honours') }, icon('laurel', 20), praise > 1 ? `${praise} opere da scegliere` : 'Un’opera da scegliere')), pick > 0 && h('div', { class: 'pin' }, h('button', { type: 'button', onclick: () => this.app.windows.toggle('works') }, icon('terraces', 20), 'Il cantiere aspetta te')), far && h('div', { class: 'pin' + (far.bad ? ' pin-ill' : '') }, h('button', { type: 'button', onclick: far.act }, icon('gulf', 20), far.text)));
  }
  /** On a wide screen reminders and slips keep to the part of the map that no sheet covers. On a phone the style sheet does it. */
  dodge() {
    const W = this.app.windows, k = this.app.scale || 1, put = (el, o) => { const t = JSON.stringify(o); if (el.at === t) return; el.at = t; for (const p of ['left', 'right', 'top', 'bottom', 'width', 'transform', 'justify-items', 'max-width', 'flex-flow']) el.style.setProperty(p, o[p] ?? ''); };
    const sheets = this.ph || !this.app.playing ? [] : [...W.open.values()].filter(w => !w.def.modal).map(w => w.el.getBoundingClientRect()).filter(r => r.width); if (!sheets.length) { put(this.toasts, {}); put(this.pinBox, {}); this.app.ui.style.removeProperty('--mid'); return; }
    const place = freeStrip(sheets, 16, innerWidth - (this.app.palette.open ? 412 : 88) * k), top = document.body.classList.contains('tight') ? 146 : 84, room = place.r - place.l - 20, wide = room >= 236 * k, w = Math.min(420, (wide ? room : 290 * k) / k);
    const n = this.pinBox.childElementCount, under = n > 0 && sheets.some(r => r.left < 270 * k && r.top < (84 + this.tall + n * 50) * k), px = v => Math.round(v) + 'px'; this.app.ui.style.setProperty('--mid', px(wide ? (place.l + place.r) / 2 / k : innerWidth / 2 / k));
    const left = px(wide ? (place.l + 10) / k : (innerWidth / k) - 98 - w); put(this.pinBox, under && wide ? { left, top: px(top), 'max-width': px(w), 'flex-flow': 'row wrap' } : {});
    const card = this.app.tutorial?.el?.getBoundingClientRect(), low = card && parseInt(left, 10) * k < card.right ? card.bottom / k + 8 : 0; // the card of the guide is not to be covered
    put(this.toasts, [...W.open.values()].some(w => w.def.modal) ? {} : { left, right: 'auto', ...(wide ? { bottom: 'auto', top: px(Math.max(low, top + (under ? this.pinBox.offsetHeight + 8 : 4))) } : { top: 'auto', bottom: px(18) }), width: px(w), transform: 'none', 'justify-items': 'start' });
  }
  /** now: the land itself has changed. */
  paint(now = false) {
    if (now && this.base) this.base.at = -Infinity;
    const { game, view } = this.app; if (!game || this.mini.classList.contains('small') || this.mini.hidden) return; const key = this.app.overlay + this.app.settings.cvd, at = performance.now();
    // the terrain layer is costly: repaint it every 2.4 s, move the view frame over it in between
    if (this.base?.key !== key || this.base.world !== game.world || at - this.base.at > 2400) { this.base ||= { cv: h('canvas', { width: 256, height: 256 }) }; Object.assign(this.base, { key, at, world: game.world }); paintMap(this.base.cv, game.world, { mode: this.app.overlay }); }
    const c = this.canvas.getContext('2d'); c.clearRect(0, 0, 256, 256); c.drawImage(this.base.cv, 0, 0);
    this.quad(this.canvas, view);
  }
  quad(canvas, view) {
    const w = this.app.game.world, q = view?.getViewQuad?.()?.map(p => { const m = p && tileToMap(w, p.x, p.y); return m && { x: m.u * canvas.width, y: m.v * canvas.width }; }), c = canvas.getContext('2d'); if (!q || q.length < 4 || q.some(p => !p || !Number.isFinite(p.x))) return; c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.lineWidth = 5; c.strokeStyle = '#fbf5e6'; c.stroke(); c.lineWidth = 2.2; c.strokeStyle = '#b4472a'; c.stroke();
    for (const d of this.app.game.state.disasters || []) if (Number.isFinite(d.x)) { const m = tileToMap(w, d.x, d.y); c.beginPath(); c.arc(m.u * canvas.width, m.v * canvas.width, 7, 0, 7); c.fillStyle = '#d6341ecc'; c.fill(); c.strokeStyle = '#fff'; c.stroke(); }
  }
  bindMini(cv) {
    const go = e => { const r = cv.getBoundingClientRect(), t = mapToTile(this.app.game.world, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); this.app.view.focus(t.x, t.y, { animate: false }); this.app.emit('camera', 'pan'); };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); go(e); }); cv.addEventListener('pointermove', e => { if (cv.hasPointerCapture(e.pointerId)) go(e); });
    cv.addEventListener('keydown', e => { const d = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); this.app.view.pan(...d); } });
  }
  showLegend(id) {
    const m = MAP_META[id]; this.legend.hidden = !m || !this.app.playing; if (!m) return; clear(this.legend).append(h('header', null, icon('map', 20), h('span', null, OVERLAYS[id]), h('button', { type: 'button', class: 'ib', 'aria-label': 'Chiudi la mappa dei dati', onclick: () => this.app.setOverlay('none') }, icon('close', 18))), legendBody(id));
  }
  /** «The calendar is stopped» is no longer true once it runs. */
  running(speed) { if (speed) [...this.toasts.children].find(t => t.dataset.slot === 'clock')?.remove(); }
  /** A note that can wait: it appears when the place is free, so that two explanations born together are both read. */
  later(note) { if (this.waiting.length < 6 && !this.waiting.some(q => q.key === note.key)) this.waiting.push({ ...note, day: this.app.game?.state.totalDays ?? 0 }); this.next(); }
  next() {
    const today = this.app.game?.state.totalDays ?? 0; this.waiting = this.waiting.filter(q => today - q.day <= 45); // a heat wave explained at Christmas helps nobody: it will come back with the next one
    if (!this.waiting.length || !this.app.playing || this.app.stage?.id === 'film' || this.app.tutorial?.el || this.app.game.state.disasters?.length || [...this.toasts.children].some(t => t.dataset.slot === 'note') || this.toasts.childElementCount > 1 || this.ph && this.app.windows.covering) return;
    const n = this.waiting.shift(); this.toast({ ...n, slot: 'note' }); n.onShow?.();
  }
  /** Takes the slips away from the screen and gives them back as they were said. */
  putAside() { return [...this.toasts.children].map(el => { clearTimeout(el.timer); el.remove(); return el.said; }).filter(Boolean); }
  toast(said) {
    const { text, tone, x, y, action, onAction, ms, slot } = said;
    if (!text) return; const same = [...this.toasts.children].find(t => t.dataset.text === text); if (same) { clearTimeout(same.timer); same.timer = setTimeout(() => same.remove(), 4000); return; }
    if (slot) [...this.toasts.children].find(t => t.dataset.slot === slot)?.remove(); // news on the same matter takes the place of the old slip
    const place = Number.isFinite(x) && Number.isFinite(y), el = h('div', { class: `toast t-${tone || 'info'}${text.length > 60 ? ' long' : ''}`, dataset: slot ? { text, slot } : { text } }, h('span', null, text), place && h('button', { type: 'button', onclick: () => { this.app.jump(x, y); el.remove(); } }, 'Vai'), action && h('button', { type: 'button', onclick: () => { onAction(); el.remove(); } }, action), h('button', { type: 'button', 'aria-label': 'Chiudi avviso', onclick: () => el.remove() }, icon('close', 15)));
    el.said = said; this.toasts.append(el); while (this.toasts.children.length > (isPhone() ? (this.app.windows.covering || this.app.tutorial?.el ? 1 : 2) : 2)) ([...this.toasts.children].slice(0, -1).find(t => t.dataset.slot !== 'note') || this.toasts.firstChild).remove(); el.timer = setTimeout(() => el.remove(), ms || (place || action ? 8000 : 4500));
  }
}
export const legendBody = (id, m = MAP_META[id]) => m.cat ? h('ul', { class: 'cats' }, m.cat.map(([n, c, sign, look]) => h('li', null, h('i', { class: sign ? 'sw has-sign' : 'sw', style: { '--c': look || c } }, sign && icon(sign, 15)), n))) : h('div', null, h('div', { class: 'ramp', style: { background: `linear-gradient(90deg,${legendStops(id, 8).join(',')})` } }), h('div', { class: 'ramp-l' }, h('span', null, m.lo), h('span', null, m.hi)));
