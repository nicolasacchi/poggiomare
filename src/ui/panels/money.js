// Budget, taxes, loans, ordinances.
import { h, fmt, money as ƒ, signed, slider, toggle, btn, roving } from '../dom.js';
import { sum, netYear, running, annuity } from '../economy.js';
import { icon } from '../icons.js';
import { lawIcon } from '../modern/glyphs.js';
import { ORDINANCES } from '../../core/catalog.js';
import { INDUSTRY_SECTORS, DIFFICULTY, NEUTRAL_TAX, MAX_TAX } from '../../core/constants.js';
import { BUDGET_LINES, LINE_NAMES, mandateLeft, waysOut } from '../../core/sim/economy.js';
import { DEPTS, DEPT_NAMES, SECTOR_NAMES } from '../../core/sim/state.js';
import { limits, tie, whyNot } from '../life/politics-bound.js';
export const tabset = (tabs, cur, onPick) => { const el = h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, t]) => h('button', { type: 'button', role: 'tab', 'data-k': 'tab-' + id, 'aria-selected': String(id === cur), tabIndex: id === cur ? 0 : -1, onclick: () => onPick(id) }, t))); roving(el); return el; };
export const statBox = items => h('div', { class: 'stats' }, items.filter(Boolean).map(([k, v, tone]) => h('div', null, h('small', null, k), h('b', { class: tone ? 'tone-' + tone : '' }, v))));
const forecast = (cost, income, pop) => { const th = pop / 1000, v = Math.round(((income || 0) - (cost || 0)) * th); return v === 0 && !(income || cost) ? 'gratis' : `${signed(v)}/anno`; };
export function money(app) {
  const W = app.windows, G = () => app.game, S = () => app.game.state;
  const links = () => h('div', { class: 'actions left' }, btn('Tasse', () => W.show('taxes')), btn('Prestiti', () => W.show('loans')), btn('Ordinanze', () => W.show('ordinances')));
  // The sheet is built once and then only its numbers change: every live text is a node with the function that writes it. A different set of lines builds it again.
  const amount = (B, when, side, k) => B[when][side]?.[k] || 0, line = (side, k) => { const B = S().budget; return amount(B, 'current', side, k) || amount(B, 'last', side, k) || amount(B, 'ytd', side, k); };
  const lines = side => { const names = { ...BUDGET_LINES[side] }, B = S().budget; for (const o of [B.ytd, B.current, B.last]) for (const k in o[side]) names[k] ||= LINE_NAMES[side][k] || 'Altre voci'; return Object.keys(names).filter(k => line(side, k)).map(k => [k, names[k]]); };
  const shape = () => [lines('income').map(l => l[0]).join(), lines('expense').map(l => l[0]).join(), S().commissioner, S().funds < 0, Object.keys(S().strikes || {}).join(), S().sandbox, S().settings.autoBudget, S().settings.autoReplace, (S().politics?.binds || []).filter(b => b.kind === 'fund').map(b => b.id).join()].join('|');
  const option = async (key, value, inp, w) => { const r = await app.act('set_option', { option: key, value }); if (!r.ok || r.pending) inp.checked = !value; w.shape = shape(); };
  W.define('budget', {
    title: 'Bilancio comunale', icon: 'coins', width: 600, live: 'month',
    refresh(w) { if (w.shape !== shape()) return W.render(w); for (const f of w.cells) f(); },
    build(b, _, w) {
      const cells = w.cells = [], live = (tag, write, tone) => { const n = document.createTextNode(''), el = h(tag, null, n); cells.push(() => { const t = write(); if (n.data !== t) n.data = t; const c = tone?.() || ''; if (el.className !== c) el.className = c; }); return el; }; w.shape = shape();
      const st = S(), left = () => { const B = S().budget; return S().funds + netYear(B.current) - netYear(B.ytd); };
      const head = [['Cassa', () => (st.sandbox ? 'Illimitata' : ƒ(S().funds)), () => S().funds < 0 && 'tone-bad'], ['Gestione dell’anno', () => signed(running(S().budget.current)), () => (running(S().budget.current) < 0 ? 'tone-bad' : 'tone-good')], ['Cassa a fine anno', () => (st.sandbox ? '∞' : ƒ(left())), () => !st.sandbox && left() < 0 && 'tone-bad'], ['Merito di credito', () => S().creditRating || 'n.d.']];
      const table = (side, name) => { const cols = [['ytd', 'Finora'], ['current', 'Previsto'], ['last', 'Anno scorso']], row = (title, read, cls) => h('tr', { class: cls }, h('th', { scope: 'row' }, title), cols.map(([when]) => live('td', () => ƒ(read(when))))); return h('div', { class: 'table-wrap', tabindex: 0, role: 'region', 'aria-label': name }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, name), cols.map(([, t]) => h('th', { scope: 'col' }, t)))), h('tbody', null, lines(side).map(([k, t]) => row(t, when => amount(S().budget, when, side, k))), row('Totale', when => sum(S().budget[when][side]), 'total')))); };
      b.append(h('div', { class: 'stats' }, head.map(([t, write, tone]) => h('div', null, h('small', null, t), live('b', write, tone)))), (app.life?.each('accounts') || []).map(say => h('p', { class: 'q-note' }, live('span', say))), st.commissioner ? h('p', { class: 'note bad' }, live('span', () => { const left = mandateLeft(G().sim), ways = waysOut(G().sim); return `La città è commissariata. Riporta la cassa in positivo per riavere pieni poteri.${left === null ? '' : ` ${left <= 1 ? 'Fra un mese' : `Fra ${left} mesi`} il consiglio sarà sciolto, se la gestione è ancora in perdita.`}${ways.length ? ` Che cosa resta da fare: ${ways.join('; ').replaceAll('\'', '’')}.` : ''}`; }), st.offers.some(o => o.kind === 'rescue') && [' ', btn('Leggi il piano', () => W.show('offers'))]) : st.funds < 0 && h('p', { class: 'note bad' }, live('span', () => `Cassa in rosso da ${S().monthsInRed} mesi. Dopo ${DIFFICULTY[S().difficulty].patience[0]} arriva il commissario.`)),
        Object.keys(st.strikes || {}).map(d => h('p', { class: 'note warn' }, live('span', () => `${DEPT_NAMES[d] || d}: sciopero per altri ${S().strikes[d]} giorni. Riporta i fondi sopra l’80%.`))), links(),
        h('h3', { class: 'sec' }, 'Fondi ai settori'), DEPTS.map(d => { const hint = live('span', () => `Previsti ${ƒ(amount(S().budget, 'current', 'expense', d))}`), tied = limits(G(), 'set_funding', x => ({ department: d, percent: x }), { min: 0, max: 120, step: 5 }), el = slider({ label: DEPT_NAMES[d], hint, min: 0, max: 120, step: 5, value: st.funding[d], format: x => x + '%', onChange: async x => { await app.act('set_funding', { department: d, percent: x }); for (const f of cells) f(); } }); cells.push(() => { if (+el.input.value !== S().funding[d]) el.set(S().funding[d]); }); return [tie(el, tied), tied.note]; }), h('p', null, h('small', null, 'Sotto l’80% crescono malumore e scioperi. Sopra il 100% il servizio migliora di poco.')),
        h('h3', { class: 'sec' }, 'Entrate'), table('income', 'Voce'), h('h3', { class: 'sec' }, 'Uscite'), table('expense', 'Voce'), toggle({ label: 'Approva il bilancio da solo', desc: 'Se spento, ogni gennaio il gioco si ferma su questo registro.', value: st.settings.autoBudget, onChange: (x, inp) => option('autoBudget', x, inp, w) }), 'autoReplace' in st.settings && toggle({ label: 'Rinnova gli impianti scaduti', desc: 'Le centrali a fine vita vengono ricostruite a prezzo pieno.', value: st.settings.autoReplace, onChange: (x, inp) => option('autoReplace', x, inp, w) }));
      for (const f of cells) f();
    },
  });
  W.define('taxes', {
    title: 'Tasse', icon: 'percent', width: 480, live: 'month',
    build(b) {
      const st = S(), est = h('p', { class: 'note', 'aria-live': 'polite' }), upd = () => { const c = S().budget.current.income; est.textContent = `Gettito previsto quest’anno: ${ƒ((c.taxR || 0) + (c.taxC || 0) + (c.taxI || 0))}. Le aliquote sopra il ${NEUTRAL_TAX}% frenano la crescita.`; }; upd();
      const row = (k, label, val, live) => { const tied = limits(G(), 'set_tax', v => ({ key: k, percent: v }), { min: 0, max: MAX_TAX, step: 0.5 }); return [tie(slider({ label, hint: live, min: 0, max: MAX_TAX, step: 0.5, value: val, format: v => v.toLocaleString('it-IT') + '%', onChange: async v => { await app.act('set_tax', { key: k, percent: v }); const o = W.open.get('taxes'); if (o) W.render(o); } }), tied), tied.note]; };
      b.append(est, h('h3', { class: 'sec' }, 'Per settore'), row('R', 'Case', st.taxes.R, `Previsti ${ƒ(st.budget.current.income.taxR || 0)}`), row('C', 'Botteghe e uffici', st.taxes.C, `Previsti ${ƒ(st.budget.current.income.taxC || 0)}`), row('I', 'Officine e fabbriche', st.taxes.I, `Previsti ${ƒ(st.budget.current.income.taxI || 0)}. Imposta tutti i comparti`), h('h3', { class: 'sec' }, 'Per mestiere'), INDUSTRY_SECTORS.map(k => row(k, SECTOR_NAMES[k], st.taxes.industries[k], `${fmt(st.industries[k].size)} addetti, mercato ${market(st.industries[k].demand)}`)));
    },
  });
  W.define('loans', {
    title: 'Prestiti', icon: 'bank', width: 500, live: 'month',
    build(b, _, w) {
      const st = S(), lim = Math.max(0, st.loanLimit || 0), rate = st.loanRate || 6, max = Math.floor(lim / 500) * 500, ask = async (name, input) => { await app.act(name, input, { cue: 'coin' }); if (W.open.get('loans') === w) W.render(w); };
      b.append(statBox([['Merito', st.creditRating], ['Interesse', rate.toLocaleString('it-IT') + '%'], ['Debito', ƒ(st.loans.reduce((a, l) => a + l.remaining, 0))], ['Ancora disponibile', ƒ(lim)]]));
      if (max >= 500 && st.loans.length < 10) { let amt = Math.min(max, Math.max(500, Math.round(max / 2 / 500) * 500)); const p = h('p', { class: 'note' }), upd = () => { const a = annuity(amt, rate, 20); p.textContent = `Rata annuale ${ƒ(a)} per 20 anni. In tutto restituirai ${ƒ(a * 20)}.`; }; upd(); b.append(slider({ label: 'Importo da chiedere', min: 500, max, step: 500, value: amt, format: ƒ, onInput: v => { amt = v; upd(); } }), p, h('div', { class: 'actions' }, btn('Chiedi il prestito', () => ask('take_loan', { amount: amt }), 'btn-main'))); } else b.append(h('p', { class: 'note warn' }, st.loans.length >= 10 ? 'Hai già dieci prestiti aperti.' : 'Per ora la banca non concede credito. Migliora il saldo e riprova.'));
      b.append(h('h3', { class: 'sec' }, 'Prestiti in corso'), st.loans.length ? h('ul', { class: 'rows' }, st.loans.map((l, i) => h('li', null, h('div', { class: 'grow' }, h('b', null, `${ƒ(l.amount)} del ${l.year}, al ${l.rate.toLocaleString('it-IT')}%`), h('small', null, `Restano ${ƒ(l.remaining)}, rata ${ƒ(l.payment)}, ancora ${Math.max(1, Math.ceil(l.years))} anni`)), btn('Estingui', () => ask('repay_loan', { index: i }), '', { disabled: !st.sandbox && st.funds < Math.ceil(l.remaining) })))) : h('p', { class: 'empty' }, 'Nessun debito.'));
    },
  });
  W.define('ordinances', {
    title: 'Ordinanze', icon: 'scroll', width: 560, live: 'year',
    build(b) {
      const st = S(), tot = h('p', { class: 'note', 'aria-live': 'polite' }), upd = () => { let n = 0, c = 0; for (const o of ORDINANCES) if (S().ordinances[o.id]) { n += ((o.income || 0) - (o.cost || 0)) * S().population / 1000; c++; } tot.textContent = c ? `${c} in vigore, effetto sui conti ${signed(n)} l’anno.` : 'Nessuna ordinanza in vigore.'; }; upd(); b.append(tot);
      for (const g of [...new Set(ORDINANCES.map(o => o.group))]) b.append(h('h3', { class: 'sec' }, g), h('div', null, ORDINANCES.filter(o => o.group === g).map(o => { const lock = !st.sandbox && (o.year || 0) > st.year, tied = !lock && whyNot(G(), 'set_ordinance', { id: o.id, active: !st.ordinances[o.id] }); return toggle({ label: h('span', { class: 'law' }, icon(lawIcon(o), 24), o.name), desc: lock ? `Disponibile dal ${o.year}` : tied ? tied : o.then ? `${o.desc} ${o.then}` : o.desc, value: st.ordinances[o.id], disabled: lock || !!tied, extra: h('small', null, forecast(o.cost, o.income, st.population)), onChange: async (v, inp) => { const r = await app.act('set_ordinance', { id: o.id, active: v }, { cue: 'paper' }); if (!r.ok || r.pending) inp.checked = !v; upd(); } }); })));
    },
  });
}
export const market = d => (d > 1.15 ? 'in espansione' : d > 0.85 ? 'stabile' : d > 0.55 ? 'debole' : 'in crisi');
