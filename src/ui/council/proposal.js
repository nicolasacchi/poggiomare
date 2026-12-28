// One proposal, drawn on the map: what it is, what it costs, why, and the answer. The sheet is small, because the map is what matters.
import { h, btn, money } from '../dom.js';
import { icon } from '../icons.js';
import { DEPARTMENTS } from '../../core/council/departments.js';
import { priceText, ageText, deciders, spotOf } from './logic.js';
import { badge, program, quote } from './parts.js';

export function proposalWindow(app) {
  const W = app.windows, C = app.council;
  W.define('proposal', {
    title: 'Una proposta', icon: 'deal', width: 384,
    build(b, a, w) {
      const g = C.g, p = a && g?.proposals.get(a.id), { ask, own } = C.sorted(), next = ask.find(q => q.id > (a?.id ?? 0)) || ask.find(q => q.id !== a?.id); if (w.of !== a?.id) { w.of = a?.id; w.no = false; }
      const list = btn('Tutte le proposte', () => { W.close('proposal', false); W.show('council', { tab: 'proposte' }); }, 'btn-link', { 'data-k': 'all' });
      if (!p) return void b.append(h('p', null, 'A questa proposta è già stata data una risposta.'), h('div', { class: 'actions' }, list, next && btn('La prossima', () => C.open(next), 'btn-main', { 'data-k': 'next' })));
      const mine = ask.includes(p), funds = g.state.sandbox ? null : g.state.funds, due = p.needs.filter(d => !p.given.includes(d) && !C.seats.includes(d)); w.title.textContent = own.includes(p) ? 'La tua proposta' : `${p.by.name} propone`;
      b.append(h('div', { class: 'prop-what' }, badge(p.to, 22), h('div', null, h('b', null, p.text), p.by.agent && program(), h('small', null, ageText(p, g.state.totalDays)))), quote(p.why),
        h('div', { class: 'stats' }, h('div', null, h('small', null, 'Costa'), h('b', null, priceText(p))), funds !== null && p.cost > 0 && h('div', null, h('small', null, 'In cassa restano'), h('b', { class: funds < p.cost ? 'neg' : '' }, money(funds - p.cost)))), p.note && h('p', { class: 'note warn' }, p.note));
      if (!mine) return void b.append(h('p', { class: 'q-note' }, `Decide ${deciders(p, g.people)}.`), h('div', { class: 'actions' }, list, own.includes(p) && btn('Ritira', async () => { if (await C.withdraw(p)) W.close('proposal'); }, '', { 'data-k': 'take' })));
      const go = async (yes, why) => { if (w.busy) return; w.busy = true; const ok = await C.answer(p, yes, why); w.busy = false; if (!ok || W.open.get('proposal') !== w) return; if (next && g.proposals.has(next.id)) C.open(next); else W.close('proposal'); };
      if (w.no) { const f = h('input', { class: 'field', type: 'text', maxlength: 200, 'aria-label': 'Perché no (se vuoi)', placeholder: 'Perché no (se vuoi)', 'data-k': 'why' }); b.append(h('form', { onsubmit: e => { e.preventDefault(); go(false, f.value.trim()); } }, f, h('div', { class: 'actions' }, btn('Indietro', () => { w.no = false; W.render(w); }, '', { 'data-k': 'back' }), h('button', { type: 'submit', class: 'btn btn-main', 'data-k': 'send' }, 'Manda il no')))); return; }
      b.append(due.length > 0 && h('p', { class: 'q-note' }, `Dopo il tuo sì serve anche quello di ${due.map(d => DEPARTMENTS[d].name).join(' e ')}.`), h('div', { class: 'actions sticky' }, btn('Rifiuta', () => { w.no = true; W.render(w); w.body.querySelector('[data-k=why]')?.focus(); }, '', { 'data-k': 'no' }), btn('Va bene', () => go(true), 'btn-main', { 'data-k': 'yes' })),
        h('div', { class: 'prop-nav' }, list, next && ask.length > 1 && h('button', { type: 'button', class: 'btn btn-link', 'data-k': 'next', onclick: () => C.open(next) }, `Prossima (${ask.indexOf(p) + 1} di ${ask.length})`), spotOf(p) && h('button', { type: 'button', class: 'btn btn-link', 'data-k': 'see', 'aria-label': 'Rimetti la mappa sulla proposta', onclick: () => C.open(p) }, icon('eye', 19), 'Rivedi')));
    },
  });
}
