// Drawing a line on the map, stop by stop (docs/VITA.md, 5.7). A tap is a stop; a tap on the way puts one in between; a stop is moved by dragging its number, or with the arrows; everything can be taken back one step at a
// time. The way is worked out here, on the page, with the same functions as the server, so that it follows the finger; only the riders expected are asked. Nothing is sent until «Crea».
import { h, btn, clear, fmt, isCoarse, isPhone, money } from '../dom.js';
import { icon } from '../icons.js';
import { stopAt, snap, way } from '../../core/life/lines-ways.js';
import { between, draft, fill } from '../../core/life/lines-edit.js';
import { LINE_COLORS, freshColor, inkOn, signsOf } from '../../core/life/lines-look.js';
import { stopNames } from '../../core/life/lines-names.js';
import { span } from '../../core/life/lines-judge.js';

export const MODE = { bus: { icon: 'bus', name: 'Autobus', of: 'di autobus', on: 'la strada', none: 'Qui vicino non c’è una strada dove fermarsi.', gap: 'manca una strada continua', only: 'gli autobus passeranno solo sulle linee' }, tram: { icon: 'tram', name: 'Tram', of: 'di tram', on: 'i binari del tram', none: 'Qui vicino non ci sono binari del tram.', gap: 'mancano binari continui', only: 'i tram passeranno solo sulle linee' }, metro: { icon: 'tunnel', name: 'Metro', of: 'di metropolitana', on: 'la stazione della metropolitana', none: 'Qui vicino non c’è una stazione della metropolitana.', gap: 'manca una galleria continua', only: 'i treni della metropolitana passeranno solo sulle linee' } };
/** Minutes, as they are said. */
export const minutes = v => (!(v < 1e4) ? 'mai' : v < 1 ? 'meno di 1 min' : `${fmt(v)} min`);
/** Asks for something that takes the server some work, and asks again after the wait it names when it says that it has done enough for now. */
export async function patient(g, name, input, tries = 4) { for (;;) { const r = await g.do(name, input), { code, wait } = r.error || {}; if (code !== 'busy' || !(wait > 0) || --tries < 1) return r; await new Promise(f => setTimeout(f, Math.min(15000, wait + 50))); } }
/** The same for a command: it waits quietly and tells only what is refused for good. A refusal changes nothing, so asking once more, aloud, is safe. */
export async function insist(app, name, input, opts) { for (let k = 0; ; k++) { const aloud = k > 2, r = await app.act(name, input, { ...opts, quiet: !aloud }), { code, wait } = r.error || {}; if (r.ok || aloud || !code) return r; if (code === 'busy' && wait > 0) await new Promise(f => setTimeout(f, Math.min(15000, wait + 50))); else k = 2; } }
const REACH = { bus: 4, tram: 5, metro: 6 };
/** The next place where a stop can stand going from (x, y) in this direction: straight on, then a little to the sides. */
export function onward(w, mode, x, y, dx, dy, taken) { for (let k = 1; k <= 14; k++) for (const s of k < 2 ? [0] : [0, 1, -1, 2, -2]) { const X = x + dx * k + dy * s, Y = y + dy * k + dx * s; if (!w.inb(X, Y)) continue; const q = stopAt(w, mode, X, Y); if (!q.error && !taken.has(q.i) && q.i !== y * w.size + x) return { x: q.i % w.size, y: (q.i / w.size) | 0 }; } return null; }

export class Drawing {
  /** line: the one to change, or null for a new one; stops: with which to begin; done(id): what to do once it is made. */
  constructor(app, { mode, line = null, stops, loop, done, put }) {
    this.app = app; this.mode = mode; this.id = line?.id ?? null; this.done = done; this.put = put; const g = app.game, w = g.world, list = g.state.lines?.list || []; this.game = g; this.o = [w.ox, w.oy];
    this.stops = (stops || line?.stops || []).map(({ x, y, name }) => ({ x, y, ...(name ? { name } : {}) })); this.loop = !!(loop ?? line?.loop); this.color = line?.color ?? freshColor(list); this.start = this.tag(); this.first = !line && !list.some(l => l.mode === mode); this.past = []; this.pick = -1; this.note = ''; this.hope = null; this.asked = 0;
    this.bar = h('div', { id: 'lines-bar', role: 'region', 'aria-label': line ? `Percorso di ${line.name}` : `Nuova linea ${MODE[mode].of}`, style: { '--lc': LINE_COLORS[this.color][1], '--li': inkOn(LINE_COLORS[this.color][1]) } }); this.pins = h('div', { id: 'lines-pins', style: { '--lc': LINE_COLORS[this.color][1], '--li': inkOn(LINE_COLORS[this.color][1]) } }); app.ui.append(this.pins, this.bar); document.body.classList.add('lining');
    this.bar.addEventListener('pointerdown', () => { this.down = true; }); this.letGo = () => { if (this.down) setTimeout(() => { this.down = false; if (this.stale) this.paint(); }, 0); }; for (const t of ['pointerup', 'pointercancel']) addEventListener(t, this.letGo, true); // a button is not changed under the finger that is pressing it
    this.key = e => this.keys(e); addEventListener('keydown', this.key, true); this.name = line?.name; this.work(); if (mode === 'metro') app.setUnderground(true); const S = this.stops; if (S.length && line) app.view.focus((Math.min(...S.map(q => q.x)) + Math.max(...S.map(q => q.x))) / 2 + .5, (Math.min(...S.map(q => q.y)) + Math.max(...S.map(q => q.y))) / 2 + .5, { animate: !app.settings.reducedMotion });
    app.hold({ life: true, id: 'line', name: line ? line.name : `Linea ${MODE[mode].of}`, icon: MODE[mode].icon, mode: 'point', plan: c => this.plan(c), run: c => this.tap(c), drop: () => this.end(true) }); const loopIt = () => { if (this.over) return; this.frame(); requestAnimationFrame(loopIt); }; requestAnimationFrame(loopIt);
  }
  tag() { return JSON.stringify([this.stops, this.loop]); }
  get w() { return this.game.world; }
  get part() { return this.app.view?.life?.part?.('lines'); }
  taken(but = -1) { const n = this.w.size; return new Set(this.stops.filter((q, k) => k !== but).map(q => q.y * n + q.x)); }
  // ---- what the map asks
  plan(c) { const s = snap(this.w, this.mode, c.x0, c.y0, REACH[this.mode]); return s ? { ok: true, cost: 0, tiles: [{ x: s.x, y: s.y, ok: true }] } : { ok: false, cost: 0, tiles: [{ x: c.x0, y: c.y0, ok: false }] }; }
  async tap(c) {
    const { w } = this, n = w.size, s = snap(w, this.mode, c.x0, c.y0, REACH[this.mode], this.taken()); if (!s) { const same = snap(w, this.mode, c.x0, c.y0, 1); if (same) { this.choose(this.stops.findIndex(q => q.x === same.x && q.y === same.y)); return true; } this.say(MODE[this.mode].none); this.app.audio.play('error'); return false; }
    if (this.stops.length >= 40) { this.say('Una linea ha al massimo 40 fermate.'); return false; } const here = this.stops.findIndex(q => Math.abs(q.x - c.x0) + Math.abs(q.y - c.y0) <= 0); if (here >= 0) { this.choose(here); return true; }
    const at = this.d && !this.d.error && !this.loose ? between(w, this.d.line, this.d.route, s.y * n + s.x) : -1; this.keep(); if (at > 0) this.stops.splice(at, 0, { x: s.x, y: s.y }); else this.stops.push({ x: s.x, y: s.y }); this.app.audio.play('zone'); if (this.app.settings.haptics) navigator.vibrate?.(8); this.pick = -1; this.work(); this.app.say(this.told()); return true;
  }
  // ---- changes, each one step
  keep() { this.past.push({ stops: this.stops.map(q => ({ ...q })), loop: this.loop }); if (this.past.length > 120) this.past.shift(); this.note = ''; }
  back() { const p = this.past.pop(); if (!p) return false; this.stops = p.stops; this.loop = p.loop; this.pick = -1; this.note = ''; this.app.audio.play('undo'); this.work(); return true; }
  drop(k) { if (!this.stops[k]) return; this.keep(); this.stops.splice(k, 1); this.pick = -1; if (this.stops.length < 3) this.loop = false; this.app.audio.play('undo'); this.work(); this.bar.querySelector('button')?.focus({ preventScroll: true }); }
  move(k, to) { const q = this.stops[k]; if (!q || (q.x === to.x && q.y === to.y)) return; this.stops[k] = { x: to.x, y: to.y }; this.work(); }
  more() { const r = fill(this.w, this.mode, this.stops, this.loop); if (!r.added) return this.say(this.mode === 'metro' ? 'Le stazioni sul percorso ci sono già tutte.' : 'Le fermate sono già abbastanza vicine.'); this.keep(); this.stops = r.stops; this.pick = -1; this.app.audio.play('zone'); this.work(); this.say(r.added === 1 ? 'Una fermata in più lungo il percorso.' : `${r.added} fermate in più lungo il percorso.`); }
  round() { this.keep(); this.loop = !this.loop; this.work(); }
  choose(k) { this.pick = this.pick === k ? -1 : k; this.paint(); }
  say(t) { this.note = t; this.paint(); this.app.say(t); }
  // ---- the way
  work() {
    const g = this.game, w = this.w, n = w.size, S = this.stops; this.d = null; let routes = [], broken = []; if (S.length > 1) {
      const old = this.id === null ? null : g.state.lines?.list.find(l => l.id === this.id) || null; this.d = draft(g, { mode: this.mode, stops: S, loop: this.loop && S.length > 2 }, old); if (!this.d.error) routes = [this.d.route];
      else { const at = S.map(q => q.y * n + q.x), all = this.loop && at.length > 2 ? [...at, at[0]] : at; for (let k = 1; k < all.length; k++) { const r = stopAt(w, this.mode, all[k] % n, (all[k] / n) | 0).error ? null : way(w, this.mode, [all[k - 1], all[k]], false).route; if (r) routes.push(r); else broken.push([all[k - 1], all[k]]); } }
    } this.broken = broken; this.part?.draft({ routes, broken, color: LINE_COLORS[this.color][1] }); this.hope = null; clearTimeout(this.wait); if (this.d && !this.d.error) this.wait = setTimeout(() => this.ask(), 260); this.set(); this.paint();
  }
  /** How many would ride it: only the simulation knows. */
  async ask() { if (this.over) return; const no = ++this.asked, r = await patient(this.game, 'preview_line', { mode: this.mode, stops: this.stops.map(({ x, y }) => ({ x, y })), loop: this.loop, ...(this.id === null ? {} : { id: this.id }) }); if (this.over || no !== this.asked) return; this.hope = r.ok ? r.data : null; this.paint(); }
  told() { const d = this.d; return this.stops.length < 2 ? `Fermata ${this.stops.length}.` : d.error ? this.wrong() : `${this.stops.length} fermate, un giro di ${minutes(d.turn)}.`; }
  wrong() { const d = this.d; return d.from !== undefined ? `Fra la ${d.from + 1} e la ${d.to + 1} ${MODE[this.mode].gap}: sposta una fermata o costruisci il pezzo.` : `${d.stop !== undefined ? `Fermata ${d.stop + 1}: ${d.error[0].toLowerCase()}${d.error.slice(1)}` : d.error}.`; }
  // ---- the bar
  paint() {
    if (this.over) return; if (this.down) { this.stale = true; return; } this.stale = false; const S = this.stops, d = this.d, good = d && !d.error, k = this.pick, app = this.app, old = this.id !== null, had = document.activeElement?.dataset?.k, seen = app.visiting ? null : this.hope, one = isCoarse() ? 'Tocca' : 'Scegli'; this.bar.classList.toggle('bad', !!d?.error);
    const small = (ic, label, run, more = {}) => h('button', { type: 'button', class: 'btn ln-tool', onclick: run, ...more }, icon(ic, 20), h('span', null, label)), text = this.note || (!S.length ? `${one} ${MODE[this.mode].on} dove la linea comincia.` : S.length === 1 ? `${one} dove deve arrivare. Le fermate in mezzo si aggiungono dopo.` : d.error ? this.wrong() : '');
    const names = k >= 0 ? stopNames(this.w, [{ id: 0, stops: S.map((q, j) => ({ ...q, id: j })) }]).get(`0:${k}`) : ''; clear(this.bar).append(
      h('div', { class: 'ln-head' }, h('span', { class: 'ln-sign' }, icon(MODE[this.mode].icon, 20)), h('b', null, old ? this.name : `Nuova linea ${MODE[this.mode].of}`), h('button', { type: 'button', class: 'ib', 'data-k': 'ln-x', 'aria-label': 'Lascia il disegno', title: 'Lascia (Esc)', onclick: () => app.setTool(null) }, icon('close', 20))),
      k >= 0 && S[k] ? h('div', { class: 'ln-pick' }, h('p', null, h('b', null, `Fermata ${k + 1}`), ` ${names}. `, h('small', null, isCoarse() ? 'Trascina il numero per spostarla.' : 'Trascina il numero, o usa le frecce, per spostarla.')), small('bin', 'Togli', () => this.drop(k), { 'data-k': 'ln-drop' }), small('back', 'Chiudi', () => this.choose(k), { 'data-k': 'ln-unpick' }))
        : [good && h('dl', { class: 'ln-sums' }, h('div', null, h('dt', null, 'Fermate'), h('dd', null, S.length)), h('div', null, h('dt', null, 'Giro'), h('dd', null, minutes(d.turn))), h('div', null, h('dt', null, 'Attesa'), h('dd', null, minutes(d.wait))), h('div', { class: 'ln-hope' }, h('dt', null, 'Persone al giorno'), h('dd', null, !seen ? '…' : seen.riders_expected < 5 ? 'quasi nessuno' : span(seen.riders_low, seen.riders_high))), !old && h('div', null, h('dt', null, 'Costo'), h('dd', null, money(d.price)))),
          text && h('p', { class: 'ln-text', role: 'status' }, text), good && !this.note && seen?.why && h('p', { class: 'ln-text ln-poor' }, h('b', null, seen.why === 'full' ? 'Piacerebbe a molti. ' : 'Pochi la prenderebbero. '), seen.why === 'full' ? 'I mezzi di partenza non basteranno: aggiungine appena la linea è nata.' : seen.why === 'far_stops' && this.mode !== 'metro' ? 'Ci sono poche fermate: «Fermate in mezzo» ne aggiunge lungo la via.'.replace('«Fermate in mezzo»', isPhone() ? '«Fermate»' : '«Fermate in mezzo»') : `${seen.why_text}. ${seen.cure}`), good && !this.note && !seen?.why && this.first && h('p', { class: 'ln-text ln-first' }, `È la prima linea ${MODE[this.mode].of}: da quando c’è, ${MODE[this.mode].only}.`)],
      h('div', { class: 'ln-acts' }, small('undo', 'Indietro', () => this.back(), { 'data-k': 'ln-back', disabled: !this.past.length }), small('plus', isPhone() ? 'Fermate' : 'Fermate in mezzo', () => this.more(), { 'data-k': 'ln-more', disabled: !good, 'aria-label': 'Aggiungi fermate lungo il percorso' }), small('turn', 'Circolare', () => this.round(), { 'data-k': 'ln-loop', disabled: S.length < 3, 'aria-pressed': String(this.loop) }), h('button', { type: 'button', class: 'btn btn-main ln-go', 'data-k': 'ln-go', disabled: !good || (old && this.tag() === this.start) || this.sending, onclick: () => this.send() }, old ? 'Salva' : 'Crea')));
    if (had) this.bar.querySelector(`[data-k="${had}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
  async send() {
    if (this.sending || !this.app.ready()) return; const d = this.d; if (!d || d.error) return; this.sending = true; this.paint(); const stops = this.stops.map(({ x, y, name }) => ({ x, y, ...(name ? { name } : {}) })), r = await insist(this.app, this.id === null ? 'create_line' : 'edit_line', this.id === null ? { mode: this.mode, stops, ...(this.loop ? { loop: true } : {}) } : { id: this.id, stops, loop: this.loop }, { cue: 'good' });
    this.sending = false; if (this.over) return; if (!r.ok) return this.paint(); this.saved = true; this.end(false); this.app.setTool(null); if (!r.pending) this.done?.(r.data.id ?? this.id, this.id === null, this.first);
  }
  // ---- the numbers on the map
  set() { while (this.pins.childElementCount > this.stops.length) this.pins.lastChild.remove(); while (this.pins.childElementCount < this.stops.length) this.pins.append(this.pin(this.pins.childElementCount)); }
  pin(k) {
    let s = null; const el = h('button', { type: 'button', class: 'ln-pin', 'data-n': k }, h('span', null, k + 1));
    el.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); el.focus({ preventScroll: true }); try { el.setPointerCapture(e.pointerId); } catch { /* already up */ } s = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; this.lift = e.pointerType === 'mouse' ? 0 : 34; });
    el.addEventListener('pointermove', e => { if (!s || e.pointerId !== s.id) return; if (!s.moved) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 7) return; s.moved = true; this.keep(); this.pick = k; el.classList.add('held'); } this.hand = { k, x: e.clientX, y: e.clientY - this.lift }; });
    const up = e => { if (!s || e.pointerId !== s.id) return; const m = s.moved; s = null; this.hand = null; el.classList.remove('held'); if (!m) this.choose(k); else { this.pick = -1; this.app.audio.play('zone'); if (this.far) { this.far = false; this.say(MODE[this.mode].none); } else this.paint(); } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('click', e => { if (!e.detail) this.choose(k); });
    el.addEventListener('keydown', e => { const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], q = this.stops[k]; if (!D || !q) return; e.preventDefault(); e.stopPropagation(); const to = onward(this.w, this.mode, q.x, q.y, ...D, this.taken(k)); if (!to) return this.say('Da quella parte non c’è posto per una fermata.'); this.keep(); this.move(k, to); this.app.view.focus(to.x + .5, to.y + .5, { animate: !this.app.settings.reducedMotion }); this.app.say(this.told()); });
    return el;
  }
  frame() {
    const { view, game } = this.app; if (!view || game !== this.game) return; const w = this.w; if (this.o[0] !== w.ox || this.o[1] !== w.oy) { const dx = w.ox - this.o[0], dy = w.oy - this.o[1], f = q => ({ ...q, x: q.x + dx, y: q.y + dy }); this.o = [w.ox, w.oy]; this.stops = this.stops.map(f); for (const p of this.past) p.stops = p.stops.map(f); this.work(); } // the land has grown on that side
    if (this.id !== null && !this.sending && !game.state.lines?.list.some(l => l.id === this.id)) { this.id = null; this.start = ''; this.work(); this.say('Questa linea non c’è più: «Crea» la rifà com’è disegnata qui.'); } // taken away meanwhile, by another hand or by an undo
    if (this.hand) { const { k, x, y } = this.hand; this.hand = null; const t = view.pick(x, y, { solid: false }), s = t && snap(w, this.mode, t.x, t.y, REACH[this.mode] + 2, this.taken(k)); this.far = !s; if (s) this.move(k, s); }
    const z = this.app.scale || 1; this.stops.forEach((q, k) => { const el = this.pins.children[k]; if (!el) return; const p = view.worldToScreen(q.x + .5, q.y + .5), on = p.visible && p.x > -30 && p.y > -30 && p.x < innerWidth + 30 && p.y < innerHeight + 30; if (el.hidden === on) el.hidden = !on; if (on) el.style.transform = `translate(${(p.x / z).toFixed(1)}px,${(p.y / z).toFixed(1)}px) translate(-50%,-50%)`; const on1 = String(this.pick === k); if (el.getAttribute('aria-pressed') !== on1) el.setAttribute('aria-pressed', on1); const lab = `Fermata ${k + 1} di ${this.stops.length}`; if (el.ariaLabel !== lab) el.ariaLabel = lab; el.classList.toggle('end', k === 0 || k === this.stops.length - 1); });
  }
  keys(e) {
    if (this.app.windows.modal || e.target.matches?.('input,textarea,select')) return; const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { stop(); this.back(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; const at = e.target.classList?.contains('ln-pin') ? +e.target.dataset.n : this.pick;
    if (e.key === 'Delete' || (e.key === 'Backspace' && at >= 0)) { if (at >= 0) { stop(); this.drop(at); } } else if (e.key === 'Backspace') { stop(); this.back(); } else if (e.key === 'Escape' && this.pick >= 0) { stop(); this.choose(this.pick); }
  }
  /** Put down. What was not sent is kept by the window, to go on later. */
  end(kept) { if (this.over) return; this.over = true; clearTimeout(this.wait); removeEventListener('keydown', this.key, true); for (const t of ['pointerup', 'pointercancel']) removeEventListener(t, this.letGo, true); this.bar.remove(); this.pins.remove(); document.body.classList.remove('lining'); this.part?.draft(null); if (this.mode === 'metro' && this.app.underground) this.app.setUnderground(false); if (kept && !this.saved && this.stops.length && this.tag() !== this.start) this.put?.({ mode: this.mode, id: this.id, stops: this.stops.map(q => ({ ...q, x: q.x - this.o[0], y: q.y - this.o[1] })), loop: this.loop, city: this.app.city }); }
}
export const signOf = (list, id) => signsOf(list).get(id) || '';
