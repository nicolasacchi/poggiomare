// The people of the city around the table, on the page: the strip under the bar, the markers on the map, what is said when a proposal comes or ends, and the registers (window.js, keys.js).
// Alone nothing of this is seen. Everything is read from RemoteGame: people, proposals, log.
import './council.css';
import { h, money } from '../dom.js';
import { icon } from '../icons.js';
import { badge } from './parts.js';
import { DEPARTMENTS } from '../../core/council/departments.js';
import { inCompany, seatsOf, purse, titleOf, sortProposals, priceText, spotOf, outcome, newsText, faces, initial } from './logic.js';
import { part } from '../late.js';
/** ms a program stays on the map after its last work; how many outcomes the page remembers. */
const STAYS = 45000, ENDED = 12;

export class CouncilView {
  constructor(app) {
    this.app = app; this.ended = []; this.reset(); app.on('game', g => this.city(g)); app.on('title', () => this.city(null)); app.on('proposals', () => this.proposals()); app.on('replaced', () => { this.look(this.shown); }); app.on('window', ({ id, open }) => { if (id === 'proposal' && !open) this.look(null); });
    if (app.game) this.city(app.game);
  }
  reset() { this.known = null; this.key = this.seatKey = ''; this.shown = null; this.ended = []; this.works = new Map(); this.seq = -1; for (const t of this.timers || []) clearTimeout(t); this.timers = new Set(); }
  city(g) {
    this.reset(); this.g = g && !this.app.visiting ? g : null; if (this.g) for (const [e, f] of [['people', () => this.people()], ['answered', l => this.answered(l)], ['log', l => this.log(l)], ['state', () => this.people()], ['month', () => this.windows()]]) this.app.off.push(g.on(e, f)); this.people(); if (this.g) { this.log(g.log); this.proposals(); }
  }
  get you() { return this.g?.you?.id; }
  /** Is there anybody else, and is this a city already? */
  get on() { return !!this.g && !this.app.editing && inCompany(this.g.people); }
  /** Our departments, or null when there is nobody else. */
  get mine() { return this.on ? seatsOf(this.g.people, this.you) : null; }
  get seats() { return this.g ? seatsOf(this.g.people, this.you) : []; }
  sorted() { return sortProposals(this.g ? this.g.proposals.values() : [], this.you, this.seats); }
  /** «Trasporti, Ivo». */
  whose(dept) { const s = this.g?.people.seats[dept]; return DEPARTMENTS[dept].name + (s?.name ? `, ${s.id === this.you ? 'tu' : s.name}` : ''); }

  // ---- what changes
  people() {
    const g = this.g; document.body.classList.toggle('company', this.on); this.strip(); this.marks(); const key = JSON.stringify(this.mine); if (key !== this.seatKey) { const was = this.seatKey && JSON.parse(this.seatKey); this.seatKey = key; this.app.palette.seats(); if (g && was && this.mine && !this.app.mayor && String(was) !== String(this.mine)) this.app.toast({ slot: 'seat', text: this.mine.length ? `Ora ti occupi di ${this.mine.map(d => DEPARTMENTS[d].name).join(', ')}.` : 'Non hai più un settore: puoi guardare tutto.', tone: 'info', ms: 9000 }); this.proposals(); } this.windows();
  }
  proposals() {
    if (!this.g) return; const { ask } = this.sorted(), fresh = this.known ? ask.filter(p => !this.known.has(`${p.id}.${p.rev}`)) : ask; this.known = new Set(ask.map(p => `${p.id}.${p.rev}`));
    if (fresh.length && this.on) { this.app.audio.play('bell'); this.app.toast({ slot: 'propose', text: newsText(fresh), tone: 'info', ms: 12000, action: 'Guarda', onAction: () => this.open(fresh[0]) }); } else if (!ask.length) this.hush();
    this.strip(); this.marks(); if (this.shown && !this.g.proposals.has(this.shown.id)) this.look(null); this.windows();
  }
  answered(list) {
    for (const o of list) { const t = outcome(o, this.you, this.g.log); if (o.by.id === this.you) { this.ended.unshift({ ...o, says: t?.text }); this.ended.length = Math.min(this.ended.length, ENDED); } if (t) { this.app.audio.play(t.tone === 'good' ? 'coin' : 'paper'); this.app.toast({ slot: `over-${o.id}`, ...t, ms: 12000 }); } } this.windows();
  }
  /** Where the programs are working: they have no eye on the map, only works. */
  log(list) {
    const last = list.at(-1)?.seq ?? -1, first = this.seq < 0; if (!first) for (const e of list) if (e.seq > this.seq && e.agent && Number.isFinite(e.x)) { const id = e.who || e.by; this.works.set(id, { name: e.by, dept: e.dept, x: e.x, y: e.y, seq: e.seq }); const t = setTimeout(() => { this.timers.delete(t); if (this.works.get(id)?.seq === e.seq) { this.works.delete(id); this.marks(); } }, STAYS); this.timers.add(t); }
    this.seq = Math.max(this.seq, last); this.marks(); const w = this.app.windows.open.get('council'); if (w) this.app.windows.again(w);
  }
  /** force: something was just chosen in that sheet, so it is drawn again even with the hand still on the field. */
  windows() { for (const id of ['council', 'proposal', 'keys']) { const w = this.app.windows.open.get(id); if (w?.force) { w.force = false; this.app.windows.render(w); } else if (w) this.app.windows.again(w); } }

  // ---- the strip
  strip() {
    const { app } = this, slot = app.hud.slot; if (!this.on) { if (slot.childElementCount) { slot.replaceChildren(); this.key = ''; app.hud.dodge(); } return; }
    const P = this.g.people, mine = this.mine, p = purse(mine, P.books), { ask } = this.sorted(), others = faces(P, this.you), here = others.filter(f => f.here), programs = P.agents?.length || 0, stop = P.clock.pauses || [], halt = stop.map(q => (q.id === this.you ? 'tu' : q.name));
    const key = JSON.stringify([mine, p, ask.length, here.map(f => [f.name, f.dept, f.paused]), programs, halt]); if (key === this.key) return; this.key = key; const focus = slot.contains(document.activeElement) ? document.activeElement.dataset.k : null, plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
    slot.replaceChildren(
      h('button', { type: 'button', class: 'co-mine' + (p.tight ? ' is-tight' : ''), dataset: { k: 'co-mine' }, 'aria-label': `${titleOf(mine)}. Spesa: ${p.text}. Apri il consiglio`, title: mine.map(d => DEPARTMENTS[d].name).join(', '), onclick: () => this.council('chi') }, h('span', { class: 'co-icons', 'aria-hidden': 'true' }, mine.length ? mine.slice(0, 3).map(d => badge(d, 19)) : badge(null, 19), mine.length > 3 && h('i', null, `+${mine.length - 3}`)), h('span', { class: 'co-text' }, h('b', null, titleOf(mine)), h('small', null, p.text), p.share !== null && h('span', { class: 'co-meter' }, h('i', { style: { width: `${Math.round(p.share * 100)}%` } })))),
      h('button', { type: 'button', class: 'co-ask' + (ask.length ? ' is-on' : ''), dataset: { k: 'co-ask' }, 'aria-label': ask.length ? `${plural(ask.length, 'proposta aspetta', 'proposte aspettano')} la tua risposta` : 'Nessuna proposta ti aspetta', title: 'Proposte', onclick: () => (ask.length === 1 && spotOf(ask[0]) ? this.open(ask[0]) : this.council('proposte')) }, icon('deal', 22), h('b', null, String(ask.length))),
      h('button', { type: 'button', class: 'co-here', dataset: { k: 'co-here' }, 'aria-label': `${here.length ? `Qui adesso: ${here.map(f => f.name).join(', ')}` : 'Non c’è nessun altro'}${programs ? `. ${plural(programs, 'programma', 'programmi')} con una chiave` : ''}${halt.length ? `. In pausa: ${halt.join(', ')}` : ''}`, title: here.map(f => f.name).join(', ') || 'Non c’è nessun altro', onclick: () => this.council('chi') },
        halt.length ? h('span', { class: 'co-halt' }, icon('pause', 17), h('span', null, halt[0] + (halt.length > 1 ? ` +${halt.length - 1}` : ''))) : null, here.length ? h('span', { class: 'co-faces', 'aria-hidden': 'true' }, here.slice(0, 3).map(f => h('i', { style: { '--dc': f.dept ? DEPARTMENTS[f.dept].col : 'var(--ink2)' } }, initial(f.name))), here.length > 3 && h('em', null, `+${here.length - 3}`)) : !halt.length && h('span', { class: 'co-none' }, programs ? '' : 'solo tu'), programs > 0 && h('span', { class: 'co-bots', 'aria-hidden': 'true' }, icon('program', 20), programs > 1 && String(programs))),
    ); if (focus) slot.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true }); app.hud.dodge();
  }
  council(tab) { const w = this.app.windows, o = w.open.get('council'); if (o && !o.tab && (o.arg?.tab || 'chi') === tab) w.close('council'); else w.show('council', { tab }); }
  /** For the index of the registers: [tab, name, icon, badge], or null when alone. */
  menu() { if (!this.on) return null; const n = this.sorted().ask.length; return [['chi', 'Chi fa che cosa', 'people', null], ['proposte', 'Proposte', 'deal', n ? String(n) : null], ['registro', 'Registro', 'book', null]]; }

  // ---- on the map
  marks() {
    const M = this.app.onmap, keep = new Set(), put = (id, label, o) => { keep.add(id); const el = M.mark(id, o); if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label); el.title = label; };
    if (this.on) {
      const P = this.g.people; for (const f of faces(P, this.you)) if (f.here && Number.isFinite(f.x)) put(`p-${f.id}`, `${f.name}${f.dept ? `, ${DEPARTMENTS[f.dept].name}` : ''}, guarda qui`, { at: f, text: f.name, colour: f.dept ? DEPARTMENTS[f.dept].col : '#4a5f6f', icon: icon(f.dept ? DEPARTMENTS[f.dept].icon : 'person', 16), cls: 'mark-who' });
      for (const [id, w] of this.works) put(`a-${id}`, `${w.name}, programma, ha lavorato qui`, { at: w, text: w.name, colour: w.dept ? DEPARTMENTS[w.dept].col : '#4a5f6f', icon: icon('program', 16), cls: 'mark-who mark-bot' });
      const { ask, own, other } = this.sorted(); for (const [cls, list] of [['mark-ask', ask], ['mark-own', own], ['mark-other', other]]) for (const p of list) { const at = spotOf(p); if (at) put(`q-${p.id}`, `Proposta di ${p.by.name}: ${p.text}. ${priceText(p)}`, { at, text: p.cost > 0 ? money(p.cost) : p.by.name, colour: DEPARTMENTS[p.to].col, icon: icon(DEPARTMENTS[p.to].icon, 18), cls: `mark-prop ${cls}`, act: () => this.open(p) }); }
    }
    for (const id of [...M.marks.keys()]) if (/^[apq]-/.test(id) && !keep.has(id)) M.unmark(id);
  }
  /** Draws a proposal over the map like a work of our own, or takes it away. */
  look(p) {
    const M = this.app.onmap; this.shown = p || null; if (!p || !this.g) return M.outline(null); const i = this.g.wanted(p), l = ['build', 'batch'].includes(p.command) ? this.g.touched(p.command, i) : [], at = spotOf({ command: p.command, input: i });
    M.outline(l.length ? l : at ? [at] : null, DEPARTMENTS[p.to].col); return l.length ? l : at ? [at] : [];
  }
  /** The slip about new proposals has done its work. */
  hush() { [...this.app.hud.toasts.children].find(t => t.dataset.slot === 'propose')?.remove(); }
  /** The proposal with its question, and the map on it. */
  open(p) {
    if (!p) return; this.hush(); const { app } = this, tiles = this.look(p); app.windows.close('council', false); app.setTool(null); app.palette.close(); app.windows.show('proposal', { id: p.id }); if (!tiles?.length) return; const X = tiles.map(t => t.x), Y = tiles.map(t => t.y), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y), x = (a + b) / 2, y = (c + d) / 2, wide = Math.max(b - a, d - c) + 1;
    const now = app.view.rig.goal.d, dist = Math.max(18, wide * 2.2, Math.min(now, wide * 5 + 30)); app.view.focus(x + 0.5, y + 0.5, { animate: false, dist }); const clear = () => requestAnimationFrame(() => { if (this.shown === p) app.reveal(x, y, 'proposal'); }); clear(); if (app.windows.open.get('proposal')?.def.from) { const off = app.on('written', id => { if (id === 'proposal') { off(); clear(); } }); }
  }
  /** Yes or no. Resolves with true when the server took it. */
  async answer(p, yes, why) {
    const { app } = this; if (!app.ready()) return false; const r = await this.g.answer(p, yes, why || undefined); if (!r.ok) { app.audio.play('error'); app.toast({ slot: 'answer', text: r.error.message, tone: 'warn', ms: 9000 }); return false; }
    app.audio.play(yes ? 'coin' : 'paper'); app.toast({ slot: 'answer', text: r.data.state === 'waiting' ? 'Il tuo sì c’è. Ora manca quello degli altri.' : yes ? `Fatto: ${p.text}` : `Hai detto no a ${p.by.name}. Lo saprà.`, tone: yes ? 'good' : 'info' }); return true;
  }
  async withdraw(p) { const r = await this.app.act('withdraw_proposal', { id: p.id }); if (r.ok) this.app.toast({ slot: 'answer', text: 'Proposta ritirata.', tone: 'info' }); return r.ok; }
  /** Before asking the others: the reason, if there is one to give. Null when he thinks better of it. */
  async reason(dept, { tool, cost } = {}) {
    const { app } = this; if (!dept) return ''; if (this.on && !this.seats.length) { app.toast({ slot: 'seat', text: 'Non hai ancora un settore. Te lo affida il sindaco.', tone: 'info' }); return null; } const s = this.g?.people.seats[dept];
    return app.windows.confirm({ title: s?.name ? `Lo proponi a ${s.name}?` : 'Lo proponi?', icon: DEPARTMENTS[dept].icon, ok: 'Proponi', text: `${tool ? `${tool.name}, ${cost > 0 ? money(cost) : 'gratis'}. ` : ''}${DEPARTMENTS[dept].says} ${tool ? 'Chi decide lo vede sulla mappa e risponde.' : 'La risposta ti arriva qui.'}`, input: { label: 'Perché serve (se vuoi)', max: 200, placeholder: 'Perché serve (se vuoi)' } });
  }
}
export function council(app) {
  app.council = new CouncilView(app); app.palette.seats(); const W = app.windows, late = (id, head, load) => W.define(id, { ...head, from: part(load) }); // the three sheets are fetched when they are opened
  late('council', { title: 'Il consiglio', icon: 'people', width: 660, help: 'council' }, () => import('./window.js').then(m => m.councilWindow(app))); late('proposal', { title: 'Una proposta', icon: 'deal', width: 384 }, () => import('./proposal.js').then(m => m.proposalWindow(app))); late('keys', { title: 'Affida un settore a un programma', icon: 'program', width: 560, help: 'council' }, () => import('./keys.js').then(m => m.keysWindow(app)));
}
