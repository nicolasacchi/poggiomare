// B - Elezioni: small pieces shared by the window and by the evening of the vote.
import { h, pct, slider, segmented } from '../dom.js';
import { ORDINANCES } from '../../core/catalog.js';
import { DEPTS, DEPT_NAMES } from '../../core/sim/state.js';
import { FUND_RANGE, TAX_RANGE, choiceText, holds, limitOf } from '../../core/life/politics-choices.js';

/** One colour for each on the ballot, who governs first; the initial is written beside, for whoever does not tell colours. */
export const INKS = ['#1a6fa8', '#cf5a35', '#1f8f72', '#b9850a', '#6f4fb0', '#c4508a'];
export const inkOf = (names, name) => INKS[Math.max(0, names.indexOf(name)) % INKS.length];
/** Two letters, and never the same for two on one ballot. */
export function initials(names) { const out = []; for (const n of names) { const w = n.split(/\s+/).filter(Boolean), l = [(w[0]?.[0] || '?') + (w[1]?.[0] || ''), (w[0] || '?').slice(0, 2), (w.at(-1) || '?').slice(0, 2), ...[...Array(9).keys()].map(k => `${w[0]?.[0] || '?'}${k + 1}`)].map(t => t.toUpperCase()); out.push(l.find(t => !out.includes(t)) || '?'); } return out; }
export const seal = (names, name, size = '') => h('span', { class: `pv-seal ${size}`, style: { '--ink-of': inkOf(names, name) }, 'aria-hidden': 'true' }, initials(names)[Math.max(0, names.indexOf(name))]);
export const span = d => { const m = Math.round(d / 30); return d < 45 ? `${Math.max(1, d)} ${d === 1 ? 'giorno' : 'giorni'}` : m < 24 ? `${m} mesi` : `${Math.floor(m / 12)} anni${m % 12 ? ` e ${m % 12} mesi` : ''}`; };
export const shareBar = (share, colour, label) => h('div', { class: 'pv-bar', role: 'img', 'aria-label': label }, h('i', { style: { width: `${Math.max(1, Math.min(100, share))}%`, background: colour } }), h('span', { class: 'pv-half', 'aria-hidden': 'true' }));

const TAX_NAMES = { R: 'Tasse sulle case', C: 'Tasse sulle botteghe', I: 'Tasse sulle officine' };
/** Everything that may be put to the vote in this year: [[group, [[value, name]]]]. */
export const subjects = s => [['Tasse', Object.entries(TAX_NAMES).map(([k, t]) => [`tax:${k}`, t])], ['Fondi ai settori', DEPTS.map(d => [`fund:${d}`, DEPT_NAMES[d]])], ['Ordinanze', ORDINANCES.filter(o => (o.year || 0) <= s.year).map(o => [`law:${o.id}`, o.name])]];
/** A first value that makes sense: something that is not already so. */
export function opening(s, id) { const [kind, key] = id.split(':'); if (kind === 'law') return { kind, key, value: s.ordinances[key] ? 0 : 1 }; if (kind === 'tax') { const v = s.taxes[key]; return { kind, key, value: Math.max(TAX_RANGE[0], Math.min(TAX_RANGE[1], v > TAX_RANGE[0] + 1 ? Math.floor(v) - 1 : v + 1)) }; } const v = s.funding[key] ?? 100; return { kind, key, value: v < 110 ? Math.max(FUND_RANGE[0], Math.min(FUND_RANGE[1], v + 5)) : 100 }; }
/**
 * A choice made with a list and a slider. c: { kind, key, value }; change(c) when it is another one; say(c): a line under it.
 */
export function chooser({ state: s, c, change, k = 'c', label = 'Che cosa' }) {
  const id = `${k}-what`, now = c.kind === 'tax' ? s.taxes[c.key] : c.kind === 'fund' ? s.funding[c.key] ?? 100 : null, tell = h('p', { class: 'pv-choice', 'aria-live': 'polite' }), write = q => { const full = { ...q, op: limitOf(s, q) }; tell.textContent = `${choiceText(full)}.${holds(s, full) ? ' È già così.' : ''}`.replaceAll('\'', '’'); }; write(c);
  return h('div', { class: 'pv-chooser' }, h('div', { class: 'form-row' }, h('label', { for: id }, label), h('select', { class: 'field', id, 'data-k': id, onchange: e => change(opening(s, e.target.value), true) }, subjects(s).map(([g, l]) => h('optgroup', { label: g }, l.map(([v, t]) => h('option', { value: v, selected: v === `${c.kind}:${c.key}` }, t)))))),
    c.kind === 'law' ? segmented({ label: 'Come', value: String(c.value), options: [['1', 'In vigore'], ['0', 'Ritirata']], onChange: v => { const q = { ...c, value: +v }; write(q); change(q); } })
      : slider({ label: 'Quanto', hint: `Oggi ${c.kind === 'tax' ? now.toLocaleString('it-IT') + '%' : pct(now)}`, min: (c.kind === 'tax' ? TAX_RANGE : FUND_RANGE)[0], max: (c.kind === 'tax' ? TAX_RANGE : FUND_RANGE)[1], step: c.kind === 'tax' ? 0.5 : 5, value: c.value, format: v => `${v.toLocaleString('it-IT')}%`, onInput: v => { const q = { ...c, value: v }; write(q); change(q); } }), tell);
}
export const full = (s, c) => ({ kind: c.kind, key: c.key, op: limitOf(s, c), value: c.value });
