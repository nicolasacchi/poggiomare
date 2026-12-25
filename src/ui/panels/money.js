// Budget, taxes, loans, ordinances.
import { h, fmt, money as ƒ, signed, slider, toggle, btn, roving } from '../dom.js';
import { dataTable } from '../charts.js';
import { sum, netYear, annuity } from '../economy.js';
import { ORDINANCES, DISASTERS } from '../../core/catalog.js';
import { INDUSTRY_SECTORS } from '../../core/constants.js';
import { BUDGET_LINES } from '../../core/sim/economy.js';
import { DEPTS, DEPT_NAMES, SECTOR_NAMES } from '../../core/sim/state.js';
export const tabset = (tabs, cur, onPick) => { const el = h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, t]) => h('button', { type: 'button', role: 'tab', 'data-k': 'tab-' + id, 'aria-selected': String(id === cur), tabIndex: id === cur ? 0 : -1, onclick: () => onPick(id) }, t))); roving(el); return el; };
export const statBox = items => h('div', { class: 'stats' }, items.filter(Boolean).map(([k, v, tone]) => h('div', null, h('small', null, k), h('b', { class: tone ? 'tone-' + tone : '' }, v))));
const forecast = (cost, income, pop) => { const th = pop / 1000, v = Math.round(((income || 0) - (cost || 0)) * th); return v === 0 && !(income || cost) ? 'gratis' : `${signed(v)}/anno`; };
export function money(app) {
  app.names = { disasters: DISASTERS }; const W = app.windows, G = () => app.game, S = () => app.game.state;
  const links = () => h('div', { class: 'actions left' }, btn('Tasse', () => W.show('taxes')), btn('Prestiti', () => W.show('loans')), btn('Ordinanze', () => W.show('ordinances')));
  W.define('budget', {
    title: 'Bilancio comunale', icon: 'coins', width: 600, live: 'month',
    build(b) {
      const st = S(), B = st.budget, out = h('div'), v = (o, k) => o?.[k] || 0;
      const head = () => { const n = netYear(S().budget.current); return statBox([['Cassa', st.sandbox ? 'Illimitata' : ƒ(S().funds), S().funds < 0 && 'bad'], ['Saldo previsto', signed(n), n < 0 ? 'bad' : 'good'], ['Cassa a fine anno', st.sandbox ? '∞' : ƒ(S().funds + n - netYear(S().budget.ytd)), S().funds + n < 0 && 'bad'], ['Merito di credito', S().creditRating || 'n.d.']]); };
      out.append(head()); if (st.commissioner) out.append(h('p', { class: 'note bad' }, 'La città è commissariata. Riporta la cassa in positivo per riavere pieni poteri.')); else if (st.funds < 0) out.append(h('p', { class: 'note bad' }, `Cassa in rosso da ${st.monthsInRed} mesi. Al dodicesimo arriva il commissario.`));
      for (const [d, left] of Object.entries(st.strikes || {})) out.append(h('p', { class: 'note warn' }, `${DEPT_NAMES[d] || d}: sciopero per altri ${left} giorni. Riporta i fondi sopra l’80%.`));
      const table = (side, name) => { const names = { ...BUDGET_LINES[side], ...(side === 'expense' ? { construction: BUDGET_LINES.expense.construction || 'Costruzioni' } : {}) }; for (const o of [B.ytd, B.current, B.last]) for (const k in o[side]) names[k] ||= 'Altre voci'; const keys = Object.keys(names).filter(k => v(B.current[side], k) || v(B.last[side], k) || v(B.ytd[side], k)); const t = dataTable([name, 'Finora', 'Previsto', 'Anno scorso'], [...keys.map(k => [names[k], ƒ(v(B.ytd[side], k)), ƒ(v(B.current[side], k)), ƒ(v(B.last[side], k))]), ['Totale', ƒ(sum(B.ytd[side])), ƒ(sum(B.current[side])), ƒ(sum(B.last[side]))]]); t.querySelector('tbody tr:last-child').className = 'total'; return t; };
      const fund = h('div', null, h('h3', { class: 'sec' }, 'Fondi ai settori'), DEPTS.map(d => slider({ label: DEPT_NAMES[d], hint: `Previsti ${ƒ(v(B.current.expense, d))}`, min: 0, max: 120, step: 5, value: st.funding[d], format: x => x + '%', onChange: x => { G().setFunding(d, x); out.firstChild.replaceWith(head()); } })), h('p', null, h('small', null, 'Sotto l’80% crescono malumore e scioperi. Sopra il 100% il servizio migliora di poco.')));
      b.append(out, fund, h('h3', { class: 'sec' }, 'Entrate'), table('income', 'Voce'), h('h3', { class: 'sec' }, 'Uscite'), table('expense', 'Voce'), toggle({ label: 'Approva il bilancio da solo', desc: 'Se spento, ogni gennaio il gioco si ferma su questo registro.', value: st.settings.autoBudget, onChange: x => { S().settings.autoBudget = x; } }), 'autoReplace' in st.settings && toggle({ label: 'Rinnova gli impianti scaduti', desc: 'Le centrali a fine vita vengono ricostruite a prezzo pieno.', value: st.settings.autoReplace, onChange: x => { S().settings.autoReplace = x; } }), links());
    },
  });
  W.define('taxes', {
    title: 'Tasse', icon: 'percent', width: 480, live: 'month',
    build(b) {
      const st = S(), est = h('p', { class: 'note', 'aria-live': 'polite' }), upd = () => { const c = S().budget.current.income; est.textContent = `Gettito previsto quest’anno: ${ƒ((c.taxR || 0) + (c.taxC || 0) + (c.taxI || 0))}. Le aliquote sopra il 9% frenano la crescita.`; }; upd();
      const row = (k, label, val, live) => slider({ label, hint: live, min: 0, max: 20, step: 0.5, value: val, format: v => v.toLocaleString('it-IT') + '%', onChange: v => { G().setTax(k, v); upd(); if (k === 'I') W.render(W.open.get('taxes')); } });
      b.append(est, h('h3', { class: 'sec' }, 'Per settore'), row('R', 'Residenziale', st.taxes.R, `Previsti ${ƒ(st.budget.current.income.taxR || 0)}`), row('C', 'Commerciale', st.taxes.C, `Previsti ${ƒ(st.budget.current.income.taxC || 0)}`), row('I', 'Industriale', st.taxes.I, `Previsti ${ƒ(st.budget.current.income.taxI || 0)}. Imposta tutti i comparti`), h('h3', { class: 'sec' }, 'Per comparto industriale'), INDUSTRY_SECTORS.map(k => row(k, SECTOR_NAMES[k], st.taxes.industries[k], `${fmt(st.industries[k].size)} addetti, mercato ${market(st.industries[k].demand)}`)));
    },
  });
  W.define('loans', {
    title: 'Prestiti', icon: 'bank', width: 500, live: 'month',
    build(b, _, w) {
      const st = S(), lim = Math.max(0, st.loanLimit || 0), rate = st.loanRate || 6, max = Math.floor(lim / 500) * 500, done = r => { if (r && r.ok === false || r === false) { app.audio.play('error'); app.toast({ text: r?.error || 'La banca ha rifiutato.', tone: 'warn' }); } else app.audio.play('coin'); W.render(w); app.hud.update(); };
      b.append(statBox([['Merito', st.creditRating], ['Interesse', rate.toLocaleString('it-IT') + '%'], ['Debito', ƒ(st.loans.reduce((a, l) => a + l.remaining, 0))], ['Ancora disponibile', ƒ(lim)]]));
      if (max >= 500 && st.loans.length < 10) { let amt = Math.min(max, Math.max(500, Math.round(max / 2 / 500) * 500)); const p = h('p', { class: 'note' }), upd = () => { const a = annuity(amt, rate, 20); p.textContent = `Rata annuale ${ƒ(a)} per 20 anni. In tutto restituirai ${ƒ(a * 20)}.`; }; upd(); b.append(slider({ label: 'Importo da chiedere', min: 500, max, step: 500, value: amt, format: ƒ, onInput: v => { amt = v; upd(); } }), p, h('div', { class: 'actions' }, btn('Chiedi il prestito', () => done(G().takeLoan(amt)), 'btn-main'))); } else b.append(h('p', { class: 'note warn' }, st.loans.length >= 10 ? 'Hai già dieci prestiti aperti.' : 'Per ora la banca non concede credito. Migliora il saldo e riprova.'));
      b.append(h('h3', { class: 'sec' }, 'Prestiti in corso'), st.loans.length ? h('ul', { class: 'rows' }, st.loans.map((l, i) => h('li', null, h('div', { class: 'grow' }, h('b', null, `${ƒ(l.amount)} del ${l.year}, al ${l.rate.toLocaleString('it-IT')}%`), h('small', null, `Restano ${ƒ(l.remaining)}, rata ${ƒ(l.payment)}, ancora ${Math.max(1, Math.ceil(l.years))} anni`)), btn('Estingui', () => done(G().repayLoan(i)), '', { disabled: !st.sandbox && st.funds < Math.ceil(l.remaining) })))) : h('p', { class: 'empty' }, 'Nessun debito.'));
    },
  });
  W.define('ordinances', {
    title: 'Ordinanze', icon: 'scroll', width: 560, live: 'year',
    build(b) {
      const st = S(), tot = h('p', { class: 'note', 'aria-live': 'polite' }), upd = () => { let n = 0, c = 0; for (const o of ORDINANCES) if (S().ordinances[o.id]) { n += ((o.income || 0) - (o.cost || 0)) * S().population / 1000; c++; } tot.textContent = `${c} in vigore, effetto sui conti ${signed(n)} l’anno.`; }; upd(); b.append(tot);
      for (const g of [...new Set(ORDINANCES.map(o => o.group))]) b.append(h('h3', { class: 'sec' }, g), h('div', null, ORDINANCES.filter(o => o.group === g).map(o => { const lock = !st.sandbox && (o.year || 0) > st.year; return toggle({ label: o.name, desc: lock ? `Disponibile dal ${o.year}` : o.desc, value: st.ordinances[o.id], disabled: lock, extra: h('small', null, forecast(o.cost, o.income, st.population)), onChange: (v, inp) => { const r = G().setOrdinance(o.id, v); if (r === false || r?.ok === false) { inp.checked = !v; app.toast({ text: r?.error || 'Ordinanza non applicabile ora.', tone: 'warn' }); } else app.audio.play('paper'); upd(); } }); })));
    },
  });
}
export const market = d => (d > 1.15 ? 'in espansione' : d > 0.85 ? 'stabile' : d > 0.55 ? 'debole' : 'in crisi');
