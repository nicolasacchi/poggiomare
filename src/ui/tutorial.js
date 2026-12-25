// Guided start. Each step completes when the city really reaches the goal, not when a button is pressed.
import { h, clear, isCoarse } from './dom.js';
import { icon } from './icons.js';
import { NET, UNDER, ZONE } from '../core/constants.js';
import { buildingDef } from '../core/catalog.js';
const count = (a, f) => { let n = 0; for (let i = 0; i < a.length; i++) if (f(a[i])) n++; return n; };
export const STEPS = [
  { id: 'camera', title: 'Guardati intorno', text: () => isCoarse() ? 'Trascina con un dito per spostarti, usa due dita per avvicinarti e ruotare. Il calendario aspetta.' : 'Trascina per spostarti, rotella per avvicinarti, Q ed E per ruotare. Il calendario aspetta.', done: c => c.camera >= 12, prog: c => c.camera / 12 },
  { id: 'road', title: 'Traccia la prima strada', text: () => 'Apri Trasporti, scegli Strada e trascina sulla terraferma. Servono almeno 8 caselle.', tab: 'transport', done: c => c.roads >= 8, prog: c => c.roads / 8 },
  { id: 'homes', title: 'Un posto dove abitare', text: () => 'Apri Zone e disegna un’area residenziale di almeno 12 caselle, a non più di 3 dalla strada.', tab: 'zone', done: c => c.r >= 12, prog: c => c.r / 12 },
  { id: 'work', title: 'E un posto dove lavorare', text: () => 'Aggiungi un po’ di industria e di commercio. Le fabbriche stanno bene lontano dalle case.', tab: 'zone', done: c => c.i >= 8 && c.c >= 4, prog: c => (Math.min(8, c.i) + Math.min(4, c.c)) / 12 },
  { id: 'power', title: 'Accendi la luce', text: () => 'Costruisci una centrale da Energia e portala alle zone con la linea elettrica. La corrente passa anche tra lotti vicini.', tab: 'power', done: c => c.powered >= 10, prog: c => c.powered / 10 },
  { id: 'people', title: 'Fai scorrere il tempo', text: () => 'Premi il triangolo in alto per avviare il calendario. Chi trova strada, corrente e lavoro si trasferisce qui.', speed: true, done: c => c.pop >= 60, prog: c => c.pop / 60 },
  { id: 'water', title: 'Acqua corrente', text: () => 'Metti una pompa vicino all’acqua dolce, collegala alla corrente e porta le tubature sotto le case.', tab: 'water', done: c => c.pumps >= 1 && c.pipes >= 6, prog: c => (Math.min(1, c.pumps) + Math.min(1, c.pipes / 6)) / 2 },
  { id: 'budget', title: 'Tieni d’occhio i conti', text: () => 'Tocca la cassa in alto: il bilancio mostra quanto incasserai e spenderai quest’anno.', win: 'budget', done: c => c.budget, prog: c => +c.budget },
];
export function measure(game) {
  const w = game.world; let powered = 0; for (let i = 0; i < w.zone.length; i++) if (w.zone[i] && w.powered[i]) powered++; let pumps = 0; for (const b of w.buildings.values()) if ((buildingDef(b.type)?.water || 0) > 0) pumps++;
  return { roads: count(w.net, v => v & NET.ROAD), r: count(w.zone, v => v === ZONE.R_LOW || v === ZONE.R_HIGH), c: count(w.zone, v => v === ZONE.C_LOW || v === ZONE.C_HIGH), i: count(w.zone, v => v === ZONE.I_LOW || v === ZONE.I_HIGH), powered, pumps, pipes: count(w.under, v => v & UNDER.PIPE), pop: game.state.population };
}
export class Tutorial {
  constructor(app) { this.app = app; this.step = -1; this.camera = 0; this.budget = false; app.on('camera', () => { this.camera++; }); app.on('window', e => { if (e.open && e.id === 'budget') this.budget = true; }); }
  start() { this.stop(false); this.step = 0; this.camera = 0; this.budget = false; this.el = h('aside', { class: 'tutor', 'aria-label': 'Guida ai primi passi' }); this.app.ui.append(this.el); this.ro = new ResizeObserver(() => document.body.style.setProperty('--tut', this.el ? this.el.offsetHeight + 8 + 'px' : '0px')); this.ro.observe(this.el); this.render(); }
  stop(done = true) { this.unmark(); const was = this.el; this.ro?.disconnect(); document.body.style.removeProperty('--tut'); this.el?.remove(); this.el = null; this.step = -1; if (done) { this.app.set('tutorialDone', true); if (was && this.app.playing && !this.app.game.state.speed && !this.app.game.state.totalDays) this.app.toast({ text: 'Il calendario è fermo.', action: 'Avvia', onAction: () => this.app.setSpeed(1), ms: 10000 }); } }
  unmark() { document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse')); }
  render() {
    const s = STEPS[this.step]; this.unmark(); this.bar = h('div', { class: 'meter t-ok' }, h('i', { style: { width: '0%' } }));
    clear(this.el).append(h('header', null, h('h3', null, s.title), h('small', null, `${this.step + 1} di ${STEPS.length}`), h('button', { type: 'button', class: 'btn skip', onclick: () => this.next() }, 'Salta'), h('button', { type: 'button', class: 'ib', 'aria-label': 'Chiudi la guida', title: 'Chiudi la guida', onclick: () => this.stop() }, icon('close', 18))), h('p', { 'aria-live': 'polite' }, s.text()), this.bar);
    if (s.tab) this.app.palette.tabs.querySelector(`[data-g=${s.tab}]`)?.classList.add('pulse'); if (s.win) this.app.hud.funds.classList.add('pulse'); if (s.speed) for (const b of [this.app.hud.speedBtns[2], this.app.hud.bPlay]) b.classList.add('pulse');
  }
  next() { this.step++; if (this.step >= STEPS.length) { this.app.audio.play('fanfare'); this.app.toast({ text: 'Guida completata: la città è nelle tue mani.', tone: 'good' }); this.stop(); } else this.render(); }
  tick() { if (this.step < 0 || !this.app.game) return; const s = STEPS[this.step], c = { ...measure(this.app.game), camera: this.camera, budget: this.budget }; if (s.done(c)) { this.app.audio.play('good'); this.next(); } else this.bar.firstChild.style.width = Math.min(1, s.prog(c)) * 100 + '%'; }
}
