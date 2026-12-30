// What somebody asks to who holds a department (docs/COMUNE.md, 2.7). Plain data, one list for each city awake: it is not saved, and empties when the city falls asleep. It goes along with a city that
// moves to another worker (carry). A number is never used twice: a page or a program may still have in hand the one it read before the city closed, and say yes to it.
// Nothing is decided or executed here: the city (city.mjs) plans again at the yes, in the turn that executes.
import { ApiError } from '../src/api/index.js';

export const WAITING = { each: 12, all: 40, days: 60 };
const no = (code, message, hint, extra) => { throw new ApiError(code, message, hint, extra); };

export class Proposals {
  /** list: those that wait. fresh, over: what the pages have not been told yet. */
  constructor(most = WAITING, seq = 0) { this.most = most; this.list = new Map(); this.seq = Number.isInteger(seq) && seq > 0 ? seq : 0; this.fresh = new Set(); this.over = []; this.ended = new Map(); }
  /** All of it, to go on in another copy of the same city: take() on the other side. */
  carry() { return { list: this.list, ended: this.ended, over: this.over, seq: this.seq }; }
  take({ list, ended, over, seq }) { Object.assign(this, { list, ended, over, seq: Math.max(seq, this.seq) }); }
  /** p: { by: actor, from, to, needs, command, input (names), cost, yearly, text, why, danger }. The same question asked twice stays one, with the figures of now. */
  add(p, day) {
    const says = JSON.stringify([p.command, p.input]); for (const q of this.list.values()) if (q.by.id === p.by.id && q.says === says) { if (q.text !== p.text || p.cost > q.cost || p.yearly > q.yearly || String(q.needs) !== String(p.needs)) this.renew(q, p); else if (p.why && p.why !== q.why) { q.why = p.why; this.fresh.add(q.id); } return q; }
    let own = 0; for (const q of this.list.values()) if (q.by.id === p.by.id) own++; if (own >= this.most.each) no('busy', `Hai già ${this.most.each} proposte in attesa.`, 'Aspetta che qualcuno risponda, oppure ritirane una.'); if (this.list.size >= this.most.all) no('busy', `In città ci sono già ${this.most.all} proposte in attesa.`, 'Prima va data una risposta a qualcuna.');
    const q = { id: ++this.seq, rev: 1, day, given: new Map(), says, ...p }; this.list.set(q.id, q); this.fresh.add(q.id); return q;
  }
  get(id) { return this.list.get(id) || no('not_found', this.ended.has(id) ? 'A questa proposta è già stata data una risposta.' : 'Questa proposta non c’è.', 'L’elenco è in proposals.'); }
  /** Price or meaning are no longer the same: every yes has to be said again. */
  renew(p, { cost, yearly, text, needs, why }, note) { Object.assign(p, { cost, yearly, text, needs, given: new Map(), rev: p.rev + 1, ...(why ? { why } : {}), ...(note ? { note } : {}) }); this.fresh.add(p.id); }
  agree(p, depts, actor) { for (const d of depts) p.given.set(d, actor); this.fresh.add(p.id); }
  end(p, state, more = {}) {
    if (!this.list.delete(p.id)) return; this.fresh.delete(p.id); const o = { id: p.id, state, by: { id: p.by.id, name: p.by.name }, to: p.to, text: p.text, ...more }; this.over.push(o); this.ended.set(p.id, o); if (this.ended.size > 60) this.ended.delete(this.ended.keys().next().value); return o;
  }
  /** Those nobody has answered in two months of the calendar. */
  expire(day) { for (const p of [...this.list.values()]) if (day - p.day > this.most.days || day < p.day) this.end(p, 'expired'); }
  /** gone(id): who asked is no longer in the city, or his key was stopped. */
  sift(gone) { for (const p of [...this.list.values()]) if (gone(p.by)) this.end(p, 'withdrawn'); }
  /** As the pages see it. */
  show(p) { return { id: p.id, rev: p.rev, by: { id: p.by.id, name: p.by.name, ...(p.by.key ? { agent: true } : {}) }, from: p.from, to: p.to, needs: p.needs, given: [...p.given.keys()], command: p.command, input: p.input, cost: p.cost, yearly: p.yearly, text: p.text, ...(p.why ? { why: p.why } : {}), state: 'waiting', day: p.day, ...(p.danger ? { danger: true } : {}), ...(p.note ? { note: p.note } : {}) }; }
  all() { return [...this.list.values()].map(p => this.show(p)); }
  /** What has changed since the last time, or null. */
  news() { if (!this.fresh.size && !this.over.length) return null; const list = [...this.fresh].map(id => this.list.get(id)).filter(Boolean).map(p => this.show(p)), over = this.over.splice(0); this.fresh.clear(); return { list, gone: over.map(o => o.id), over }; }
}

/** Did it stay what it was? The price may rise by two in a hundred and five florins, the yearly cost by as little; the words must be the same. */
export const sameAs = (p, now) => now.cost <= p.cost * 1.02 + 5 && now.yearly <= p.yearly * 1.02 + 5 && now.text === p.text && now.needs.every(d => p.needs.includes(d));
