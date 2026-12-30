// The mayor's desk in the page (docs/VITA2.md, 2 and 5): the window «Sulla scrivania» with the open card, old or new; the line at the founding and the switches afterwards. Finished: a system only
// writes its cards in src/core/life/<system>.js. No system opens a window by itself: a card is a slip of paper, a number on the button of the desk, and nothing else.
import './desk.css';
import { h, btn, fmt, money, toggle, waiting } from '../dom.js';
import { icon } from '../icons.js';
import { MONTH_NAMES } from '../../core/constants.js';
import { offers, offered, daysLeft } from '../../core/life/desk.js';
import { SYSTEM_NAMES, SYSTEM_TEXT } from '../../core/life/desk-kinds.js';

const days = n => (n === 1 ? '1 giorno' : `${fmt(n)} giorni`), PRESS = ['', '', 'Meglio decidere presto', 'Da decidere adesso'];
/** A day of the calendar `after` days from now, as people say it. */
export const dayName = (s, after) => { const d = s.year * 360 + s.month * 30 + s.day - 1 + after, y = Math.floor(d / 360); return `${d % 30 + 1} ${MONTH_NAMES[Math.floor(d / 30) % 12].toLowerCase()}${y === s.year ? '' : ` ${y}`}`; };
/** Pure: what a choice costs, in the words of its button. */
export const priceOf = c => [c.cost > 0 ? money(c.cost) : null, c.yearly_cost ? `${c.yearly_cost < 0 ? 'rende ' : ''}${money(Math.abs(c.yearly_cost))} l’anno` : null].filter(Boolean).join(' e ') || (c.cost_if_it_goes_well ? `${money(c.cost_if_it_goes_well)} se va bene` : 'Gratis');
/** Pure: does this answer ask to be sure? More than a tenth of what is in the bank. */
export const heavy = (c, s) => !s.sandbox && c.cost > 0 && c.cost > Math.max(0, s.funds) / 10;
/** Pure: what the founding sends. null: as if nobody had spoken of it. */
export function chosen(o, all = offered()) { if (o.editor || !all.length) return null; const l = o.systems ?? (o.sandbox ? [] : all); return all.filter(k => l.includes(k)); }
/** Pure: the line of the founding page. */
export function lineOf(l, all = offered()) { return l.length === all.length ? 'completa' : l.length ? `${l.length} ${l.length === 1 ? 'parte' : 'parti'} su ${all.length}` : 'come una volta'; }

export function install(app) {
  const W = app.windows, S = () => app.game?.state;
  /** The answer of the server about the open card: asked again when another one is laid or something has been answered. */
  const read = () => { const d = S().desk; return d ? app.game.sim.get(`matters:${d.open?.id ?? 0}:${d.past?.at(-1)?.id ?? 0}`, 'matters') : null; };
  const again = w => { if (W.open.get('offers') === w) W.render(w); };

  const reply = async (c, q, w) => {
    if (w.busy) return; if (heavy(q, S()) && !(await W.confirm({ title: `${q.label}?`, text: `Costa ${money(q.cost)}: in cassa ce ne sono ${money(S().funds)}.`, ok: 'Sì, procedi', cancel: 'Ci penso' }))) return;
    w.busy = true; try { await app.act('answer_matter', { id: c.id, choice: q.id }, { cue: q.cost ? 'coin' : 'paper' }); } finally { w.busy = false; } again(w);
  };
  const card = (c, s, w) => {
    const left = daysLeft(s), when = dayName(s, left); if (c.private && !c.choices) return h('article', { class: 'matter' }, h('h3', null, c.title), h('p', { class: 'q-note' }, `Resta sulla scrivania fino al ${when}.`));
    const def = c.choices.find(q => q.id === c.if_nobody_answers);
    return h('article', { class: 'matter', 'data-urgency': PRESS[c.urgency_level] ? c.urgency_level : null }, PRESS[c.urgency_level] && h('p', { class: 'matter-press' }, icon('hourcity', 18), PRESS[c.urgency_level]), h('h3', null, c.title), h('p', null, c.text), Number.isFinite(c.x) && h('p', null, btn('Vedi il luogo', () => app.jump(c.x, c.y), 'btn-link', { 'data-k': 'place' })),
      h('div', { class: 'choices', role: 'group', 'aria-label': 'Risposte' }, c.choices.map((q, k) => h('button', { type: 'button', class: 'choice', 'data-k': `choice-${k}`, 'data-choice': k + 1, 'aria-disabled': q.allowed ? null : 'true', onclick: () => (q.allowed ? reply(c, q, w) : app.toast({ slot: 'matter', text: q.why || 'Questa risposta adesso non si può dare.', tone: 'warn' })) },
        h('kbd', { 'aria-hidden': 'true' }, String(k + 1)), h('span', { class: 'choice-text' }, h('b', null, q.label), h('small', null, q.allowed ? q.then : q.why)), h('span', { class: 'choice-price' }, q.allowed ? priceOf(q) : 'Non si può')))),
      !c.you_may_answer && h('p', { class: 'q-note' }, `Risponde chi si occupa di ${c.department_name}: se scegli tu, parte una proposta.`), !(s.desk.past?.length) && h('p', { class: 'note tip' }, 'Puoi anche non rispondere: qui sotto c’è scritto che cosa succede.'), def && h('p', { class: 'matter-end' }, h('b', null, `Se non rispondi entro il ${when}: `), `${def.label}. ${def.then || ''}`),
      h('div', { class: 'actions' }, btn('Più tardi', () => W.close('offers'), '', { 'data-k': 'later' })));
  };
  const old = (o, s, w) => {
    const ans = async v => { await app.act('answer_offer', { id: o.id, accept: v }, { cue: v ? 'coin' : 'paper' }); again(w); };
    return h('article', { class: 'advisor', style: { display: 'block' } }, h('h3', null, o.title), h('p', null, o.text), o.expires && h('small', null, `Risposta entro ${days(Math.max(1, o.expires - s.totalDays))}.`), h('div', { class: 'actions' }, Number.isFinite(o.x) && btn('Vedi il luogo', () => app.jump(o.x, o.y)), btn(o.noLabel || 'Rifiuta', () => ans(false)), btn(o.yesLabel || 'Accetta', () => ans(true), 'btn-main')));
  };
  const answers = l => l.length > 0 && h('details', { class: 'matter-past' }, h('summary', { 'data-k': 'past' }, `Le ultime risposte (${l.length})`), h('ul', { class: 'rows' }, l.map(p => h('li', null, h('div', { class: 'grow' }, h('b', null, p.private ? 'Una domanda riservata' : p.title || 'Una domanda'), h('small', null, `${p.date}${p.answered ? (p.who ? `, risposta di ${p.who}` : '') : ', nessuno ha risposto'}${p.label ? `: ${p.label}` : ''}`))))));
  W.define('offers', {
    title: 'Sulla scrivania', icon: 'scroll', width: 500, live: 'offer',
    build(b, _, w) {
      const s = S(), l = offers(s), q = read(); if (!w.keyed) { w.keyed = true; w.el.addEventListener('keydown', e => { const t = /^Digit([1-4])$/.exec(e.code); if (!t || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return; const c = w.body.querySelector(`[data-choice="${t[1]}"]`); if (c) { e.preventDefault(); e.stopPropagation(); c.focus(); } }); }
      if (s.desk?.open) b.append(q ? (q.open ? card(q.open, s, w) : h('p', { class: 'empty' }, 'La domanda che c’era non ha più senso: la città è cambiata. Domani la scrivania è di nuovo libera.')) : waiting()); else if (!l.length) b.append(h('p', { class: 'empty' }, 'Sulla scrivania non c’è nulla in attesa.'));
      b.append(l.map(o => old(o, s, w)), q && answers(q.last || []));
    },
  });

  const row = (k, on, change, extra) => toggle({ label: SYSTEM_NAMES[k], desc: SYSTEM_TEXT[k], value: on, onChange: change, extra });
  return {
    city: g => { if (!g) return; const told = e => { W.refresh('offer'); W.refresh('care'); if (e.op !== 'open' || W.open.has('offers')) return; app.audio.play(e.urgency > 2 ? 'alarm' : 'bell'); app.notice('offer', { slot: 'offer', text: e.title || 'Una domanda riservata per chi governa', tone: e.urgency > 2 ? 'bad' : undefined, action: 'Leggi', onAction: () => W.show('offers'), ms: 12000 }); }; g.on('matter', told); },
    founding: (o, redraw) => {
      const all = offered(); if (!all.length) return null; const l = chosen({ ...o, editor: false }); if (!o.pick) return h('div', { class: 'life-line' }, h('span', null, 'Vita della città: ', h('b', null, lineOf(l))), btn('Scegli', () => { o.pick = true; redraw(); }, 'btn-link', { 'data-k': 'life-pick' }));
      return h('fieldset', { class: 'life-pick' }, h('legend', null, 'Vita della città'), all.map(k => row(k, l.includes(k), v => { const now = chosen({ ...o, editor: false }); o.systems = all.filter(q => (q === k ? v : now.includes(q))); })), h('p', { class: 'q-note' }, 'Si possono accendere e spegnere anche dopo, una al mese, dal registro Calendario.'));
    },
    options: o => { const l = chosen(o); return l?.length ? { systems: l } : {}; },
    settings: () => {
      const all = offered(), s = S(); if (!all.length || !s || !app.mayor || s.challenge || s.editor) return null;
      const flip = async (k, v, inp) => {
        const p = await app.act('set_life', { system: k, on: v, preview: true }), no = () => { inp.checked = !v; }; if (!p.ok) return no(); if (!p.data.possible) { no(); return app.toast({ slot: 'life', text: p.data.why, tone: 'warn' }); }
        if (!(await W.confirm({ title: `${v ? 'Accendere' : 'Spegnere'} «${p.data.name}»?`, text: v ? `${p.data.about} ${p.data.note}` : (p.data.leaves || []).join(' '), ok: v ? 'Accendi' : 'Spegni', cancel: 'Lascia così', danger: !v }))) return no(); const r = await app.act('set_life', { system: k, on: v }, { cue: 'paper' }); if (!r.ok) no();
      };
      return h('section', { class: 'life-pick' }, h('h3', { class: 'sec' }, 'Vita della città'), all.map(k => row(k, s[k] !== undefined, (v, inp) => flip(k, v, inp))), h('p', { class: 'q-note' }, 'Un cambio al mese. Quello che si spegne si porta via i suoi dati; gli edifici restano.'));
    },
  };
}
