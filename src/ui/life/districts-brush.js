// A - Quartieri: drawing on the map, with a finger or with the mouse. The gesture is the one of every other tool (app.hold); this file adds the bar that stays below while it is in hand.
import { h, clear, fmt, isPhone } from '../dom.js';
import { icon } from '../icons.js';
import { LIMITS } from '../../net/city-protocol.js';
import { tilesOf } from '../../core/life/districts-draw.js';
import { swatch, listOf, findOf } from './districts-parts.js';

const POINTS = 380; // of one command, which takes 400
/** Points of a stroke without those that lie on the line between two others: a long stroke stays one command. */
export function thin(P) { const o = []; P.forEach((p, k) => { const a = o.at(-1), b = P[k + 1]; if (a && b) { const u = [p.x - a.x, p.y - a.y], v = [b.x - p.x, b.y - p.y]; if (Math.max(Math.abs(v[0]), Math.abs(v[1])) === 1 && u[0] * v[1] === u[1] * v[0] && u[0] * v[0] + u[1] * v[1] > 0 && (!u[0] || !u[1] || Math.abs(u[0]) === Math.abs(u[1]))) return; } if (!a || a.x !== p.x || a.y !== p.y) o.push(p); }); return o; }
/** The stroke in pieces a command can carry; each begins where the one before ends. */
export function pieces(P) { const l = thin(P), o = []; for (let k = 0; k < Math.max(1, l.length - 1); k += POINTS - 1) o.push(l.slice(k, k + POINTS).map(p => [p.x, p.y])); return o; }

export class Brush {
  constructor(app) { this.app = app; this.id = 0; this.mode = 'brush'; this.erase = false; }
  /** The bar, made the first time somebody draws. */
  bar() { if (this.el) return; const { app } = this; this.el = h('div', { class: 'd-bar', role: 'toolbar', 'aria-label': 'Disegno dei quartieri', hidden: true }); app.ui.append(this.el); this.el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.stop(); } }); addEventListener('keyup', e => { if (this.on && /^Bracket/.test(e.code)) this.draw(); }); }
  get on() { return !!this.id; }
  /** Takes the brush for a district. */
  start(id, { mode = this.mode, erase = false } = {}) {
    const { app } = this, d = findOf(app, id); if (!d) return; this.bar(); if (!this.id) { this.was = app.overlay; if (app.input.radius < 1) app.input.radius = 1; } this.id = id; this.mode = mode; this.erase = erase; this.turning = true;
    app.hold({ life: true, light: true, id: 'district', name: `${erase ? 'Togli da' : 'Disegna'} «${d.name}»`, icon: 'districts', mode, price: 'Gratis', tip: erase ? 'Passa sopra le caselle da togliere.' : 'Passa sopra le caselle da aggiungere.', plan: c => this.plan(c), run: c => this.run(c), open: () => app.windows.show('districts', { id }), drop: () => { if (!this.turning) this.put(); } });
    this.turning = false; if (app.tool?.id !== 'district') return this.put(); if (app.overlay !== 'districts') app.setOverlay('districts'); document.body.classList.add('d-drawing'); this.draw();
  }
  stop() { if (this.app.tool?.id === 'district') this.app.setTool(null); else this.put(); }
  /** Put down: the map that was there before comes back. */
  put() { if (!this.id) return; this.id = 0; this.el.hidden = true; document.body.classList.remove('d-drawing'); if (this.app.game && this.app.overlay === 'districts' && this.was !== 'districts') this.app.setOverlay(this.was || 'none'); }
  shape(c) { return this.mode === 'rect' ? { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 } : { points: c.points.map(p => [p.x, p.y]), radius: c.radius || 0 }; }
  plan(c) {
    const { app } = this, w = app.game.world, area = this.mode === 'rect' ? (Math.abs(c.x1 - c.x0) + 1) * (Math.abs(c.y1 - c.y0) + 1) : 0, n = w.size; if (area > LIMITS.rectangle) return { ok: false, cost: 0, tiles: [{ x: c.x0, y: c.y0, ok: false }, { x: c.x1, y: c.y1, ok: false }], error: `Troppo grande in una volta: al massimo ${fmt(LIMITS.rectangle)} caselle.` };
    const tiles = tilesOf(w, this.shape(c)).map(i => ({ x: i % n, y: (i / n) | 0, ok: true })); return tiles.length ? { ok: true, cost: 0, tiles } : { ok: false, cost: 0, tiles: [], error: 'Fuori dalla mappa.' };
  }
  async run(c) {
    const { app, id, erase } = this, w = app.game.world, me = tilesOf(w, this.shape(c)).filter(i => ((w.district?.[i] ?? 0) === id) === erase); if (!me.length) { app.toast({ slot: 'district', text: erase ? 'Qui non c’è niente da togliere a questo quartiere.' : 'Qui è già tutto di questo quartiere.', tone: 'info', ms: 2200 }); return false; }
    const all = this.mode === 'rect' ? [this.shape(c)] : pieces(c.points).map(points => ({ points, radius: c.radius || 0 })); let some = false; app.audio.play('tap');
    app.view?.life?.part('districts')?.ahead(me, erase ? 0 : id); // the hand does not wait for the server
    for (const p of all) { const r = await app.act('paint_district', { district: id, ...p, ...(erase ? { erase: true } : {}) }, { quiet: all.length > 1 && some }); if (r.ok) some = true; else if (!some) break; } if (!some) app.view?.life?.part('districts')?.ahead(null); if (this.on) this.draw(); return some;
  }
  size(r) { this.app.input.radius = r; this.app.input.dirtyHover = true; this.app.audio.play('tap'); this.draw(); }
  draw() {
    const { app, el } = this, d = findOf(app, this.id); if (!d) return void (this.id && this.stop()); const key = el.contains(document.activeElement) ? document.activeElement.dataset.k : null, r = app.input.radius, ph = isPhone(), B = (k, text, on, f, ic, cls = '') => h('button', { type: 'button', class: `d-b ${cls}`, 'data-k': k, 'aria-pressed': on === null ? null : String(on), 'aria-label': text, title: text, onclick: f }, ic);
    const done = () => h('button', { type: 'button', class: 'btn btn-main', 'data-k': 'done', onclick: () => { const id = this.id; this.stop(); app.windows.show('districts', { id }); } }, 'Fatto'), pick = h('select', { class: 'field', 'aria-label': 'Quartiere da disegnare', 'data-k': 'who', onchange: e => this.start(+e.target.value, { erase: this.erase }) }, listOf(app).map(q => h('option', { value: q.id, selected: q.id === d.id }, q.name)));
    clear(el).append(h('div', { class: 'd-who' }, swatch(d.color, 28), pick), h('div', { class: 'd-set', role: 'group', 'aria-label': 'Che cosa fa' }, B('add', 'Aggiungi caselle', !this.erase, () => this.start(d.id, { erase: false }), icon('plus', 20)), B('less', 'Togli caselle', this.erase, () => this.start(d.id, { erase: true }), icon('districts_eraser', 20))),
      h('div', { class: 'd-set', role: 'group', 'aria-label': 'Come' }, B('free', 'A mano libera', this.mode === 'brush', () => this.start(d.id, { mode: 'brush', erase: this.erase }), icon('districts_brush', 20)), B('rect', 'A rettangolo', this.mode === 'rect', () => this.start(d.id, { mode: 'rect', erase: this.erase }), icon('districts_frame', 20))),
      !ph && this.mode === 'brush' && h('div', { class: 'd-set d-size', role: 'group', 'aria-label': 'Ampiezza' }, [0, 1, 2, 3].map(k => B(`r${k}`, `Largo ${k * 2 + 1} ${k ? 'caselle' : 'casella'}`, r === k, () => this.size(k), h('i', { style: { width: 5 + k * 5 + 'px', height: 5 + k * 5 + 'px' } })))),
      ph && this.mode === 'brush' && B('size', `Largo ${r * 2 + 1}, tocca per cambiare`, null, () => this.size((r + 1) % 4), h('b', null, `${r * 2 + 1}×${r * 2 + 1}`), 'd-wide'), !ph && h('div', { class: 'd-set d-end' }, B('undo', 'Annulla l’ultima cosa fatta', null, () => app.undo(), icon('undo', 20)), done())); if (ph) el.firstChild.append(done());
    el.hidden = false; if (key) el.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
  }
}
