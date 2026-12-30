// Guided start. Each step completes when the town really reaches the goal, not when a button is pressed. A town that already has houses gets other steps than bare land.
import { h, clear, isCoarse, fmt } from './dom.js';
import { icon } from './icons.js';
import { NET, UNDER, ZONE, HAZ } from '../core/constants.js';
import { buildingDef } from '../core/catalog.js';
import { streetCut } from './power.js';
const count = (a, f) => { let n = 0; for (let i = 0; i < a.length; i++) if (f(a[i])) n++; return n; };
const KIND = { r: ['case', 'Case basse'], c: ['botteghe', 'Botteghe'], i: ['officine', 'Officine'] }, wantOf = c0 => c0.want || 'r', ROOM = 12;
/** A street keeps the current from a good part of the zones, and there is enough of it. */
const behind = c => !!c.cut && !c.short && c.powered >= 10 && c.powered < c.zoned * 0.8;
/** {id, title(c0), text(c, c0), tab|win|speed: what to light up, tools(c, c0): which tools of that drawer, free: with empty hands, when(c0): is it worth teaching here, done(c, c0), prog(c, c0), now(c, c0): what is still missing, spot(c): where}. c0 is the town when the guide began. */
export const STEPS = [
  { id: 'camera', title: () => 'Guardati intorno', text: () => isCoarse() ? 'Trascina con un dito per spostarti, usa due dita per avvicinarti e ruotare.' : 'Trascina per spostarti, rotella per avvicinarti, Q ed E per ruotare.', when: () => true, done: c => c.camera >= 1, prog: c => c.camera },
  { id: 'rubble', title: () => 'Sgombera le macerie', text: () => 'Apri Demolisci e scegli «Sgombera tutte le macerie». Se preferisci fare a mano, trascina lo strumento Demolisci sull’area.', tab: 'bulldoze', when: c => c.rubble >= 6, tools: () => ['rubble'], done: c => c.rubble < 3, prog: (c, c0) => 1 - c.rubble / c0.rubble, now: c => `Restano ${c.rubble} caselle di macerie.`, spot: c => c.rubbleAt },
  { id: 'road', title: () => 'Traccia la prima strada', text: () => 'Apri Trasporti, scegli Strada e trascina sulla terraferma. Servono almeno 8 caselle.', tools: () => ['road'], tab: 'transport', when: c => c.roads < 8, done: c => c.roads >= 8, prog: c => c.roads / 8, now: c => c.roads ? `${c.roads} caselle su 8.` : '' },
  { id: 'homes', title: () => 'Un posto dove abitare', text: () => 'Apri Zone e disegna almeno 12 caselle di case, a non più di 3 dalla strada.', tools: () => ['z_rl'], tab: 'zone', when: c => c.r < 12, done: c => c.r - c.farR >= 12, prog: c => (c.r - c.farR) / 12, now: c => c.farR ? `${c.farR} caselle sono troppo lontane dalla strada: lì non costruirà nessuno.` : c.r ? `${c.r} caselle su 12.` : '', spot: c => c.farR ? c.farAt : null },
  { id: 'work', title: () => 'E un posto dove lavorare', text: () => 'Aggiungi almeno 8 caselle di officine e 4 di botteghe. Il fumo delle officine sta bene lontano dalle case.', tools: c => [c.i < 8 && 'z_il', c.c < 4 && 'z_cl'], tab: 'zone', when: c => c.i < 8 || c.c < 4, done: c => c.i >= 8 && c.c >= 4, prog: c => (Math.min(8, c.i) + Math.min(4, c.c)) / 12, now: c => c.i || c.c ? `Officine ${Math.min(8, c.i)} su 8, botteghe ${Math.min(4, c.c)} su 4.` : '' },
  { id: 'power', title: c0 => behind(c0) ? 'Oltre la strada' : c0.plants ? 'Più corrente' : 'Accendi la luce', text: (c, c0) => behind(c0) ? 'La centrale basta, ma la strada non fa passare la corrente. Apri Energia, scegli «Linea elettrica» e trascina da una parte all’altra della strada.' : c0.plants ? 'Le centrali del paese non bastano a tutti. Apri Energia, costruiscine un’altra e collegala con la linea elettrica.' : 'Apri Energia, costruisci una centrale (per cominciare basta quella diesel) e portala alle zone con la linea elettrica: la strada non la fa passare, i lotti che si toccano sì.', tools: c => (!c.plants || c.short ? ['b_pp_oil'] : ['wire']), tab: 'power', when: c => c.powered < 10 || c.short || c.dark > 2 || behind(c),
    done: c => c.plants > 0 && !c.short && c.dark <= 2 && c.powered >= Math.max(10, c.zoned * 0.8), prog: c => (c.plants ? 0.3 : 0) + 0.7 * Math.min(1, c.powered / Math.max(10, c.zoned * 0.8)) * (c.short ? 0.6 : 1),
    now: c => !c.plants ? '' : c.short ? `Servono ${fmt(c.need)} MW, ne arrivano ${fmt(c.have)}.` : c.zoned - c.powered > 0 ? `${fmt(c.zoned - c.powered)} caselle su ${fmt(c.zoned)} sono al buio: ${c.cut ? 'la strada ferma la corrente, tira un tratto di linea da una parte all’altra' : 'tira la linea fin lì'}.` : '', spot: c => !c.plants || c.short ? null : c.cut?.street || c.darkAt },
  { id: 'room', title: c0 => `Fai posto a nuove ${KIND[wantOf(c0)][0]}`, text: (c, c0) => `Le frecce in alto dicono chi vuole venire: ora mancano ${KIND[wantOf(c0)][0]}. Apri Zone, scegli «${KIND[wantOf(c0)][1]}» e disegna ${ROOM} caselle accanto a una strada.`, tools: (c, c0) => [{ r: 'z_rl', c: 'z_cl', i: 'z_il' }[wantOf(c0)]], tab: 'zone', when: c => c.r >= 12, done: (c, c0) => c[wantOf(c0)] - c0[wantOf(c0)] >= ROOM, prog: (c, c0) => (c[wantOf(c0)] - c0[wantOf(c0)]) / ROOM, now: (c, c0) => { const n = c[wantOf(c0)] - c0[wantOf(c0)]; return n > 0 ? `${n} caselle su ${ROOM}.` : ''; } },
  { id: 'people', title: () => 'Fai scorrere il tempo', text: () => 'Premi il triangolo in alto per avviare il calendario. Chi trova strada, corrente e lavoro si trasferisce qui.', speed: true, when: () => true, done: (c, c0) => c.pop >= c0.pop + 60, prog: (c, c0) => (c.pop - c0.pop) / 60, now: (c, c0) => !c.speed ? 'Il calendario è fermo.' : c.pop > c0.pop ? `${fmt(c.pop - c0.pop)} nuovi abitanti su 60.` : 'I primi cantieri aprono nel giro di qualche settimana.' },
  { id: 'water', title: () => 'Acqua corrente', text: () => 'Costruisci una pompa vicino all’acqua dolce, portale la corrente e stendi le tubature sotto le case. Senza acqua le case restano piccole.', tools: c => (!c.pumps ? ['b_w_pump'] : c.pumpsOff ? ['wire'] : ['pipe']), tab: 'water', when: c => c.pumps < 1 || c.pipes < 6, done: c => c.pumps >= 1 && c.pipes >= 6 && c.wet >= 10, prog: c => (Math.min(1, c.pumps) + Math.min(1, c.pipes / 6) + Math.min(1, c.wet / 10)) / 3,
    now: c => !c.pumps ? '' : c.pumpsOff === c.pumps ? 'La pompa è senza corrente: collegala con la linea elettrica.' : c.pipes < 6 ? 'La pompa va. Ora parti da lì con le tubature.' : c.wet < 10 ? 'Le tubature non arrivano ancora sotto le case, o non toccano la pompa.' : '', spot: c => c.pumpsOff ? c.pumpAt : null },
  { id: 'ask', free: true, title: () => 'Chiedi alla città', text: c => (c.empty > 4 ? 'I segni bianchi con la casa sbarrata sono edifici abbandonati: chi trova lavoro e clienti li riapre. Toccane uno: la scheda dice che cosa gli manca.' : 'Tocca una casa o una zona vuota: la scheda dice come sta e, con «Perché non cresce?», che cosa le manca.'), when: () => true, done: c => c.asked, prog: c => +c.asked, now: c => (c.empty > 4 && !c.asked ? `${fmt(c.empty)} edifici sono vuoti.` : ''), spot: c => c.emptyAt },
  { id: 'budget', title: () => 'Tieni d’occhio i conti', text: () => 'Tocca la cassa in alto: il bilancio mostra quanto incasserai e spenderai quest’anno.', win: 'budget', when: () => true, done: c => c.budget, prog: c => +c.budget },
];
export function measure(game) {
  const w = game.world, n = w.size, st = game.state, at = i => ({ x: i % n, y: (i / n) | 0 }), P = st.power || {}; let powered = 0, zoned = 0, wet = 0, farR = 0, farAt = null, darkAt = null, rubble = 0, rubbleAt = null, pumps = 0, pumpsOff = 0, pumpAt = null, plants = 0, dark = 0, empty = 0, emptyAt = null;
  const road = i => { const x = i % n, y = (i / n) | 0; for (let v = Math.max(0, y - 3); v <= Math.min(n - 1, y + 3); v++) for (let u = Math.max(0, x - 3); u <= Math.min(n - 1, x + 3); u++) if (w.net[v * n + u] & NET.ROAD) return true; return false; };
  for (let i = 0; i < w.zone.length; i++) {
    if (w.hazard[i] === HAZ.RUBBLE) { rubble++; rubbleAt ||= at(i); } const z = w.zone[i]; if (!z || z >= ZONE.PORT || w.net[i] & ~NET.WIRE) continue;
    zoned++; if (w.powered[i]) powered++; else darkAt ||= at(i); if (w.watered[i]) wet++; if ((z === ZONE.R_LOW || z === ZONE.R_HIGH) && !w.bld[i] && !road(i)) { farR++; farAt ||= at(i); }
  }
  for (const b of w.buildings.values()) { const d = buildingDef(b.type); if (b.abandoned) { empty++; emptyAt ||= { x: b.x, y: b.y }; } if ((d?.power || 0) > 0) plants++; else if (!b.powered && (d?.power || 0) < 0) { dark++; darkAt = { x: b.x, y: b.y }; } if ((d?.water || 0) > 0) { pumps++; if (!b.powered && (d.power || 0) < 0) { pumpsOff++; pumpAt ||= { x: b.x, y: b.y }; } } }
  const D = st.demand || {}, want = ['r', 'c', 'i'].reduce((a, k) => ((D[k.toUpperCase()] || 0) > (D[a.toUpperCase()] || 0) + 0.15 ? k : a), 'r');
  return { cut: plants ? streetCut(w) : null, roads: count(w.net, v => v & NET.ROAD), r: count(w.zone, v => v === ZONE.R_LOW || v === ZONE.R_HIGH), c: count(w.zone, v => v === ZONE.C_LOW || v === ZONE.C_HIGH), i: count(w.zone, v => v === ZONE.I_LOW || v === ZONE.I_HIGH), zoned, powered, plants, dark, darkAt, short: plants > 0 && P.unserved > 0 && P.demand > P.supply * 0.98, need: P.demand || 0, have: P.supply || 0, empty, emptyAt, wet, farR, farAt, rubble, rubbleAt, pumps, pumpsOff, pumpAt, pipes: count(w.under, v => v & UNDER.PIPE), pop: st.population, speed: st.speed, want };
}
/** Pure: the lessons worth giving to this town. */
export const planFor = c0 => STEPS.filter(s => s.when(c0));
/** Pure: what one movement of the view is worth, 1 being enough. */
export const wayOf = (a, b) => Math.hypot(b.x - a.x, b.z - a.z) / 5 + Math.abs(Math.log(b.d / a.d)) / 0.25 + Math.abs(b.yaw - a.yaw) / 0.5;
export class Tutorial {
  constructor(app) {
    this.app = app; this.step = -1; this.steps = []; this.camera = 0; this.budget = this.asked = false;
    app.on('camera', () => { if (this.step >= 0) this.travel(); }); app.on('window', e => { if (e.open && e.id === 'budget') this.budget = true; if (e.open && e.id === 'query') this.asked = true; });
  }
  /** How far the view has travelled since the guide began, as a share of a decent look around. The way is measured, not the gestures: a slow phone that merges them is not asked for more, and going there and back counts. */
  travel() {
    const q = this.app.view?.rig?.goal; if (!q) return; const a = this.eye; this.eye = { x: q.x, z: q.z, d: q.d, yaw: q.yaw }; if (a) this.camera = Math.min(1, this.camera + wayOf(a, q));
  }
  get city() { return { ...measure(this.app.game), camera: this.camera, budget: this.budget, asked: this.asked }; }
  /** again: it had been left half way, by closing the page: looking around is not asked twice. */
  start(again = false) {
    this.stop(false); this.camera = 0; this.budget = this.asked = false; this.eye = null; this.travel(); this.c0 = this.city; this.steps = planFor(this.c0).filter(s => !again || s.id !== 'camera'); this.step = 0; if (!this.app.settings.tutorialDone) this.app.set('guide', String(this.app.city ?? ''));
    this.el = h('aside', { class: 'tutor', 'aria-label': 'Guida ai primi passi' }); this.app.ui.append(this.el); this.ro = new ResizeObserver(() => document.body.style.setProperty('--tut', this.el ? this.el.offsetHeight + 8 + 'px' : '0px')); this.ro.observe(this.el); this.render();
  }
  stop(done = true) { this.unmark(); const was = this.el; this.ro?.disconnect(); document.body.style.removeProperty('--tut'); this.el?.remove(); this.el = null; this.step = -1; if (done) { this.app.settings.guide = ''; this.app.set('tutorialDone', true); if (was && this.app.playing && !this.app.game.state.speed && !this.app.game.state.totalDays) this.app.toast({ slot: 'clock', text: 'Il calendario è fermo.', action: 'Avvia', onAction: () => this.app.setSpeed(1), ms: 10000 }); } }
  unmark() { document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse')); }
  render() {
    const s = this.steps[this.step], c0 = this.c0; this.unmark(); this.bar = h('div', { class: 'meter t-ok' }, h('i', { style: { width: '0%' } })); this.say = h('span'); this.show = h('button', { type: 'button', class: 'btn btn-link', hidden: true, onclick: () => { const c = this.city, q = s.spot?.(c); if (q) this.app.jump(q.x, q.y); } }, 'Mostra'); this.now = h('div', { class: 'tut-now', hidden: true }, this.say, this.show);
    clear(this.el).append(h('header', null, h('h3', null, s.title(c0)), h('small', null, `${this.step + 1} di ${this.steps.length}`), h('button', { type: 'button', class: 'btn skip', onclick: () => this.next() }, 'Salta'), h('button', { type: 'button', class: 'ib', 'aria-label': 'Chiudi la guida', title: 'Chiudi la guida', onclick: () => this.stop() }, icon('close', 18))), h('p', { 'aria-live': 'polite' }, s.text(c0, c0)), this.now, this.bar);
    if (s.free && this.app.tool) this.app.setTool(null); if (s.tab) this.app.palette.lead(s.tab); if (s.win) this.app.hud.funds.classList.add('pulse'); if (s.speed) for (const b of [this.app.hud.speedBtns[2], this.app.hud.bPlay]) b.classList.add('pulse'); this.paint(this.city);
  }
  paint(c) {
    this.seen = c; const s = this.steps[this.step], t = s.now?.(c, this.c0) || '', spot = !!t && !!s.spot?.(c); if (this.say.textContent !== t) this.say.textContent = t; if (this.now.hidden === !!t) this.now.hidden = !t; if (this.show.hidden === spot) this.show.hidden = !spot; this.bar.firstChild.style.width = Math.max(0, Math.min(1, s.prog(c, this.c0))) * 100 + '%'; this.light();
  }
  /** The tool a lesson needs changes while it goes on: first the plant, then the wire. An open drawer follows. */
  light() { for (const b of this.app.palette?.drawer?.querySelectorAll('[data-tool]') || []) { const on = this.points(b.dataset.tool); if (b.classList.contains('pulse') !== on) b.classList.toggle('pulse', on); } }
  /** Is this the tool the lesson is about? The drawer lights it up. */
  points(id) { return this.step >= 0 && !!this.steps[this.step]?.tools?.(this.seen || this.c0, this.c0).includes(id); }
  next() { this.step++; if (this.step >= this.steps.length) { this.app.audio.play('fanfare'); this.app.toast({ text: 'Guida completata. Fra poco serviranno un medico, una scuola e i pompieri: sono in Servizi. Se qualcosa si ferma, il segnalino rosso dice che cosa.', tone: 'good', ms: 12000 }); this.stop(); } else this.render(); }
  tick() { if (this.step < 0 || !this.app.game) return; const s = this.steps[this.step], c = this.city; if (s.done(c, this.c0)) { this.app.audio.play('good'); this.next(); } else this.paint(c); }
}
