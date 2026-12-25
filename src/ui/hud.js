// Top cartouche, vital signs, minimap, map instruments, legend, toasts.
import { h, s, clear, fmt, money, signed, compact, clamp, isPhone } from './dom.js';
import { icon, weatherIcon } from './icons.js';
import { MONTH_NAMES } from '../core/constants.js';
import { OVERLAYS } from '../core/catalog.js';
import { paintMap, MAP_META } from './mapdraw.js';
import { legendStops } from '../render/overlay.js';
import { netYear } from './economy.js';
const SPEEDS = [['pause', 'Pausa'], ['slow', 'Lenta'], ['play', 'Normale'], ['fast', 'Veloce']];
export class Hud {
  constructor(app) {
    this.app = app; const ui = app.ui, ib = (ic, label, fn, x = {}) => h('button', { type: 'button', class: 'ib', 'aria-label': label, title: label, onclick: fn, ...x }, icon(ic));
    this.ticks = Array.from({ length: 30 }, () => h('i')); this.frameEl = h('div', { id: 'frame', 'aria-hidden': 'true' }, this.ticks);
    this.name = h('b'); this.date = h('span'); this.speedBtns = SPEEDS.map(([ic, l], i) => ib(ic, l, () => app.setSpeed(i), { 'aria-pressed': 'false' }));
    this.menu = ib('menu', 'Registri e menu', () => app.windows.toggle('menu'), { id: 'menuBtn' }); this.menuDot = h('span', { class: 'dot', hidden: true }); this.menu.append(this.menuDot);
    this.city = h('header', { id: 'city', class: 'hud' }, h('button', { type: 'button', class: 'city-name', title: 'Statistiche della città', onclick: () => app.windows.toggle('stats') }, this.name, this.date), h('div', { class: 'speed', role: 'group', 'aria-label': 'Velocità' }, this.speedBtns), this.menu);
    const vit = (cls, label, win) => { const b = h('b'), em = h('em'), el = h('button', { type: 'button', class: 'vit ' + cls, onclick: () => app.windows.toggle(win) }, h('small', null, label), b, em); el.b = b; el.em = em; return el; };
    this.funds = vit('v-fund', 'Cassa', 'budget'); this.pop = vit('v-pop', 'Abitanti', 'population'); this.appr = vit('v-app', 'Consenso', 'approval'); this.wx = vit('v-wx', 'Meteo', 'stats'); this.pop.em.remove(); this.appr.em.remove(); this.wx.em.remove();
    this.bars = ['R', 'C', 'I'].map(k => { const i = h('i'); const d = h('div', null, i, h('span', null, k)); d.i = i; return d; });
    this.dem = h('button', { type: 'button', class: 'vit v-dem', onclick: () => app.windows.toggle('industry') }, h('div', { class: 'demand', 'aria-hidden': 'true' }, this.bars), this.demSr = h('span', { class: 'sr' }));
    this.vitals = h('div', { id: 'vitals', class: 'hud', role: 'group', 'aria-label': 'Stato della città' }, this.funds, this.pop, this.dem, this.appr, this.wx);
    this.deskBtns = {}; const desk = [['budget', 'coins', 'Bilancio'], ['datamap', 'map', 'Mappe dei dati'], ['graphs', 'chart', 'Grafici', 'opt'], ['advisors', 'bubble', 'Consiglieri'], ['news', 'news', 'Giornale'], ['offers', 'scroll', 'Proposte e petizioni'], ['menu', 'menu', 'Tutti i registri']];
    this.desk = h('nav', { id: 'desk', class: 'hud', 'aria-label': 'Registri' }, desk.map(([w, ic, l, c]) => { const b = ib(ic, l, () => app.windows.toggle(w), { 'aria-expanded': 'false' }); if (c) b.classList.add(c); b.dot = h('span', { class: 'dot', hidden: true }); b.append(b.dot); this.deskBtns[w] = b; return b; }));
    this.canvas = h('canvas', { width: 256, height: 256, tabindex: 0, role: 'img', 'aria-label': 'Minimappa: tocca per spostarti' });
    this.mini = h('aside', { class: 'minimap', 'aria-label': 'Minimappa' }, this.canvas, h('div', { class: 'mini-row' }, ib('rotl', 'Ruota a sinistra (Q)', () => { app.view.rotateStep(-1); app.emit('camera', 'rotate'); }), ib('plus', 'Avvicina', () => app.view.zoomBy(1.35)), ib('minus', 'Allontana', () => app.view.zoomBy(1 / 1.35)), ib('rotr', 'Ruota a destra (E)', () => { app.view.rotateStep(1); app.emit('camera', 'rotate'); })));
    this.bindMini(this.canvas);
    this.bUndo = ib('undo', 'Annulla l’ultima costruzione', () => app.undo()); this.bUnder = ib('under', 'Vista sotterranea (U)', () => app.setUnderground(!app.underground), { 'aria-pressed': 'false' }); this.bPan = ib('hand', 'Un dito muove la mappa', () => app.setPanMode(!app.panMode), { 'aria-pressed': 'false' }); this.bMini = ib('compass', 'Mostra la minimappa', () => { this.mini.classList.toggle('small'); this.bMini.setAttribute('aria-pressed', !this.mini.classList.contains('small')); this.paint(); }, { 'aria-pressed': 'false' });
    this.side = h('div', { id: 'side', role: 'group', 'aria-label': 'Strumenti di vista' }, this.bPan, this.bUndo, this.bUnder, this.bMini);
    this.legend = h('aside', { class: 'legend', hidden: true, 'aria-label': 'Legenda' }); this.toasts = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); this.live = h('div', { class: 'sr', 'aria-live': 'assertive' });
    ui.append(this.frameEl, this.city, this.vitals, this.desk, this.mini, this.side, this.legend, this.toasts, this.live); this.layout(); addEventListener('resize', () => this.layout());
    app.on('window', ({ id, open }) => this.deskBtns[id]?.setAttribute('aria-expanded', open));
  }
  layout() { const ph = isPhone(); this.bMini.hidden = !ph; if (ph !== this.ph) { this.mini.classList.toggle('small', ph); this.bMini.setAttribute('aria-pressed', 'false'); this.ph = ph; } this.bPan.hidden = !(matchMedia('(any-pointer: coarse)').matches || ph); }
  visible(v) { for (const e of [this.frameEl, this.city, this.vitals, this.desk, this.mini, this.side]) e.hidden = !v; if (!v) this.legend.hidden = true; }
  update() {
    const game = this.app.game; if (!game) return; const st = game.state, T = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    this.ticks.forEach((t, i) => t.classList.toggle('on', i < st.day)); T(this.name, st.name); T(this.date, `${st.day} ${MONTH_NAMES[st.month].toLowerCase()} ${st.year}`);
    this.speedBtns.forEach((b, i) => b.setAttribute('aria-pressed', st.speed === i)); const net = netYear(st.budget?.current);
    T(this.funds.b, st.sandbox ? 'ƒ ∞' : Math.abs(st.funds) > 999999 ? 'ƒ ' + compact(st.funds) : money(st.funds)); this.funds.b.classList.toggle('neg', st.funds < 0); T(this.funds.em, `${net >= 0 ? '▲' : '▼'} ${signed(net)}`); this.funds.em.classList.toggle('neg', net < 0); this.funds.title = 'Saldo previsto a fine anno: ' + signed(net);
    T(this.pop.b, fmt(st.population)); T(this.appr.b, Math.round(st.approval) + '%'); this.appr.b.classList.toggle('neg', st.approval < 35);
    ['R', 'C', 'I'].forEach((k, i) => { const v = clamp(st.demand[k] || 0, -1, 1), b = this.bars[i].i; this.bars[i].classList.toggle('down', v < 0); b.style.height = Math.abs(v) * 48 + '%'; b.style.background = v < 0 ? 'var(--bad)' : ['#2f8f57', '#1d6fae', '#c98a1f'][i]; b.style[v >= 0 ? 'bottom' : 'top'] = '50%'; b.style[v >= 0 ? 'top' : 'bottom'] = 'auto'; });
    const word = v => (v > 0.5 ? 'forte' : v > 0.12 ? 'discreta' : v > -0.12 ? 'ferma' : 'in calo'), dt = `Domanda. Residenziale ${word(st.demand.R)}, commerciale ${word(st.demand.C)}, industriale ${word(st.demand.I)}`; T(this.demSr, dt); this.dem.title = dt;
    const w = st.weather || {}; if (this.wxType !== w.type) { this.wxType = w.type; this.wx.querySelector('small').replaceChildren(icon(weatherIcon(w.type), 21)); } T(this.wx.b, Math.round(w.temp ?? 0) + '°'); this.wx.title = `${w.label || ''}, ${w.seasonLabel || ''}`; this.wx.setAttribute('aria-label', `Meteo: ${this.wx.title}, ${Math.round(w.temp ?? 0)} gradi`);
    const nOff = st.offers?.length || 0; for (const d of [this.deskBtns.offers.dot, this.menuDot]) { d.hidden = !nOff; T(d, String(nOff)); }
  }
  paint() {
    const { game, view } = this.app; if (!game || this.mini.classList.contains('small') || this.mini.hidden) return; const key = this.app.overlay + this.app.settings.cvd, now = performance.now();
    // the terrain layer is costly: repaint it every 2.4 s, move the view frame over it in between
    if (this.base?.key !== key || this.base.world !== game.world || now - this.base.at > 2400) { this.base ||= { cv: h('canvas', { width: 256, height: 256 }) }; Object.assign(this.base, { key, at: now, world: game.world }); paintMap(this.base.cv, game.world, { mode: this.app.overlay }); }
    this.canvas.getContext('2d').drawImage(this.base.cv, 0, 0);
    this.quad(this.canvas, view, game.world.size);
  }
  quad(canvas, view, n) {
    const q = view?.getViewQuad?.(), c = canvas.getContext('2d'), k = canvas.width / n; if (!q || q.length < 4 || q.some(p => !p || !Number.isFinite(p.x))) return; c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x * k, p.y * k)); c.closePath(); c.lineWidth = 5; c.strokeStyle = '#fbf5e6'; c.stroke(); c.lineWidth = 2.2; c.strokeStyle = '#b4472a'; c.stroke();
    for (const d of this.app.game.state.disasters || []) if (Number.isFinite(d.x)) { c.beginPath(); c.arc(d.x * k, d.y * k, 7, 0, 7); c.fillStyle = '#d6341ecc'; c.fill(); c.strokeStyle = '#fff'; c.stroke(); }
  }
  bindMini(cv) {
    const go = e => { const r = cv.getBoundingClientRect(), n = this.app.game.world.size; this.app.view.focus(clamp((e.clientX - r.left) / r.width * n, 0, n), clamp((e.clientY - r.top) / r.height * n, 0, n), { animate: false }); this.app.emit('camera', 'pan'); };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); go(e); }); cv.addEventListener('pointermove', e => { if (cv.hasPointerCapture(e.pointerId)) go(e); });
    cv.addEventListener('keydown', e => { const d = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); this.app.view.pan(...d); } });
  }
  showLegend(id) {
    const m = MAP_META[id]; this.legend.hidden = !m || !this.app.playing; if (!m) return; clear(this.legend).append(h('header', null, icon('map', 20), h('span', null, OVERLAYS[id]), h('button', { type: 'button', class: 'ib', 'aria-label': 'Chiudi la mappa dei dati', onclick: () => this.app.setOverlay('none') }, icon('close', 18))), legendBody(id));
  }
  toast({ text, tone, x, y, action, onAction, ms }) {
    if (!text) return; const same = [...this.toasts.children].find(t => t.dataset.text === text); if (same) { clearTimeout(same.timer); same.timer = setTimeout(() => same.remove(), 4000); return; }
    const place = Number.isFinite(x) && Number.isFinite(y), el = h('div', { class: `toast t-${tone || 'info'}`, dataset: { text } }, h('span', null, text), place && h('button', { type: 'button', onclick: () => { this.app.jump(x, y); el.remove(); } }, 'Vai'), action && h('button', { type: 'button', onclick: () => { onAction(); el.remove(); } }, action), h('button', { type: 'button', 'aria-label': 'Chiudi avviso', onclick: () => el.remove() }, icon('close', 15)));
    this.toasts.append(el); while (this.toasts.children.length > (isPhone() ? (this.app.windows.open.size ? 1 : 2) : 4)) this.toasts.firstChild.remove(); el.timer = setTimeout(() => el.remove(), ms || (place || action ? 8000 : 4500));
  }
}
export const legendBody = (id, m = MAP_META[id]) => m.cat ? h('ul', { class: 'cats' }, m.cat.map(([n, c]) => h('li', null, h('i', { class: 'sw', style: { '--c': c } }), n))) : h('div', null, h('div', { class: 'ramp', style: { background: `linear-gradient(90deg,${legendStops(id, 8).join(',')})` } }), h('div', { class: 'ramp-l' }, h('span', null, m.lo), h('span', null, m.hi)));
