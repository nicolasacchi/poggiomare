// How things stand between the page and the city: the line, who has stopped the calendar, whose city this is. One quiet strip, shown only when there is something to say.
import { h, clear, btn } from './dom.js';
import { icon } from './icons.js';
import { LINES, pauseNote, aloneText } from './clock.js';
export class Status {
  constructor(app) { this.app = app; this.g = null; this.key = ''; this.el = h('div', { id: 'linebar', class: 'paper', role: 'status', hidden: true }); this.visit = h('div', { id: 'visitbar', class: 'paper', role: 'region', 'aria-label': 'In visita', hidden: true }); app.ui.append(this.el, this.visit); }
  game(g) {
    this.g = g; const v = this.app.visiting; this.visit.hidden = !v; if (v) clear(this.visit).append(h('span', null, 'Sei in visita a ', h('b', null, v.name), v.mayor && `, la città di ${v.mayor}`), btn(v.own ? 'Torna alla tua città' : 'Torna al titolo', () => this.app.endVisit(), 'btn-main')); this.paint(); if (g) for (const k of ['slow', 'load']) this.app.off.push(g.on(k, () => this.paint()));
  }
  /** The sentence about the line, or '' when all is well. */
  line() { const g = this.g; if (!g) return ''; const l = g.link, a = g.people.clock?.alone; if (l === 'offline' || l === 'connecting') return a && a.mode !== 'pausa' ? 'Linea caduta: la città va avanti da sola. Riprovo.' : 'Linea caduta: il calendario aspetta. Riprovo.'; if (l !== 'online') return LINES[l] || ''; return g.slow ? 'La linea è lenta: le risposte arrivano in ritardo.' : g.pace < 0.8 ? `Il server è carico: il tempo scorre al ${Math.round(g.pace * 100)}%.` : ''; }
  paint() {
    const g = this.g, text = this.line(), l = g?.link, down = !!g && l !== 'online'; document.body.classList.toggle('offline', down); const key = text + l; if (key === this.key) return; this.key = key; this.el.hidden = !text; if (!text) return; const app = this.app;
    const act = { expired: ['Rientra', () => this.enter()], outdated: ['Ricarica la pagina', () => location.reload()], crowded: ['Riprova qui', () => g.reconnect()], gone: ['Torna al titolo', () => app.toTitle(true)] }[l]; this.el.classList.toggle('is-bad', down); clear(this.el).append(icon(down ? 'siren' : 'hourcity', 19), h('span', null, text), act ? btn(act[0], act[1], 'btn-main') : '');
  }
  /** Behind a proxy the login is renewed in another tab; at home the entrance is ours. */
  async enter() { const s = this.app.server; if (s.auth !== 'local') { const at = s.url('region/entra'); if (!window.open(at, '_blank')) location.assign(at); return; } await s.me(); if (s.state === 'ready') this.g?.reconnect(); else await this.app.toTitle(true); }
  /** Who has stopped the calendar, for the reminders under the bar: { text, act? } or null. */
  pause() { const g = this.g; return g && this.app.playing && !this.app.visiting && !this.app.editing ? pauseNote(g.people.clock, g.you, this.app) : null; }
  alone() { return aloneText(this.g?.people.clock?.alone); }
}
