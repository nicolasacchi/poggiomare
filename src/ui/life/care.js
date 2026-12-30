// «La cura della città»: one window for the four systems that keep the town in order, with what they cost together (docs/VITA2.md, 6). Finished: each system writes its row in its own file.
//
//   row(app) => null | {
//     cost      florins a year, as the budget foresees them: the sum on top is made of these
//     says      one line of what it gives now: «Due strade su tre sono in buono stato»
//     body      nodes that are always there when the row is open: the three buttons or the slider
//     details?  () => nodes     the long section of the system's document, unfolded by «Dettagli»
//   }
import './care.css';
import { h, fmt, money, btn } from '../dom.js';
import { icon } from '../icons.js';
import { sum } from '../economy.js';
import { offered, lean } from '../../core/life/desk.js';
import { dayName } from './desk.js';
import { once } from '../modern/today.js';
import * as wear from './wear.js';
import * as times from './times.js';
import * as margins from './margins.js';
import * as legality from './legality.js';

/** In the order of the window: from how many people the row means something, and the one sentence that says it has appeared. */
export const ROWS = Object.freeze([
  { id: 'wear', of: wear, title: 'Manutenzione', icon: 'pick', from: 0 },
  { id: 'times', of: times, title: 'Protezione civile', icon: 'siren', from: 600, news: 'Il paese è cresciuto: ora si può preparare per i giorni difficili.' },
  { id: 'margins', of: margins, title: 'Casa e cura', icon: 'house', from: 1000, news: 'Il paese è cresciuto: qualcuno comincia ad avere bisogno di una mano.' },
  { id: 'legality', of: legality, title: 'Regole e controlli', icon: 'scroll', from: 1000, news: 'Il paese è cresciuto: servono regole, e qualcuno che le faccia rispettare.' },
]);
/** Pure: the rows a city sees. What has been seen stays, even if people leave. seen(id): has it been announced here? */
export const shown = (s, seen = () => false, rows = ROWS) => rows.filter(r => s[r.id] !== undefined && (s.population >= r.from || seen(r.id)));
/** Pure: the next row to announce, one at a time. */
export const toAnnounce = (s, seen, rows = ROWS) => rows.find(r => r.news && s[r.id] !== undefined && s.population >= r.from && !seen(r.id)) ?? null;
/** Two years in peace, as on the desk: until then a town has its streets to think of (docs/vita/INSIEME.md, 12). */
export const YOUNG = 720;
/** Pure: what to say now, or null. Everything that has ripened in the meantime goes in one slip: { ids, text }. */
export function news(s, seen, rows = ROWS) {
  if (!s || s.totalDays < YOUNG) return null; const l = []; for (let r; (r = toAnnounce(s, id => seen(id) || l.some(q => q.id === id), rows)); ) l.push(r); if (!l.length) return null; const names = l.map(r => `«${r.title}»`);
  return { ids: l.map(r => r.id), text: l.length === 1 ? l[0].news : `Il paese è cresciuto: fra le cose da curare ora ci sono anche ${names.slice(0, -1).join(', ')} e ${names.at(-1)}. Vanno avanti anche da sole.` };
}
/** Pure: «Tutto insieme: 1.240 ƒ l’anno, il 7% delle entrate». */
export function together(costs, income) { const all = sum(costs); return all < 0 ? `Tutto insieme risparmi ${money(-all)} l’anno.` : `Tutto insieme: ${money(all)} l’anno${income > 0 && all > 0 ? `, il ${all / income < .01 ? 'meno dell’1' : fmt(all / income * 100)}% delle entrate` : ''}.`; }

export function install(app) {
  const W = app.windows, S = () => app.game?.state, key = id => `cura:${app.city ?? ''}:${id}`, seen = id => once.has(key(id));
  const any = () => !!S() && ROWS.some(r => S()[r.id] !== undefined);
  W.define('care', {
    title: 'La cura della città', icon: 'leaf', width: 520, live: 'month',
    build(b, _, w) {
      const s = S(), rows = shown(s, seen).map(r => [r, r.of.row(app)]).filter(([, q]) => q); if (!rows.length) return void b.append(h('p', { class: 'empty' }, any() ? 'Il paese è ancora piccolo: per ora non c’è niente da regolare.' : 'In questa città non è acceso niente di tutto questo. Si accende dal registro Calendario.'));
      for (const [r] of rows) if (r.news && !seen(r.id)) once.add(key(r.id)); // whoever has read it here needs no slip
      const t = s.desk?.thrift; b.append(h('p', { class: 'care-sum' }, h('b', null, together(rows.map(([, q]) => q.cost), sum(s.budget.current.income)))), lean({ state: s }) && h('p', { class: 'note warn' }, `In economia da ${dayName(s, (t.since ?? s.totalDays) - s.totalDays).split(' ').slice(1).join(' ')}: la cassa è in rosso. Torna tutto come prima dopo sei mesi in attivo.`));
      if (w.at === undefined) w.at = rows.length === 1 ? rows[0][0].id : null; b.append(h('div', { class: 'care' }, rows.map(([r, q]) => { const on = w.at === r.id, id = `care-${r.id}`; return h('section', { class: on ? 'is-open' : '' },
        h('h3', null, h('button', { type: 'button', 'data-k': id, 'aria-expanded': String(on), 'aria-controls': id, onclick: () => { w.at = on ? null : r.id; w.more = null; W.render(w); } }, icon(r.icon, 24), h('span', { class: 'grow' }, r.title), h('span', { class: 'care-cost' }, q.cost > 0 ? `${money(q.cost)} l’anno` : q.cost < 0 ? `Risparmi ${money(-q.cost)} l’anno` : 'Gratis'))), h('p', { class: 'care-says' }, q.says),
        h('div', { id, hidden: !on }, on && [q.body, q.details && (w.more === r.id ? q.details() : btn('Dettagli', () => { w.more = r.id; W.render(w); }, 'btn-link', { 'data-k': `more-${r.id}` }))])); })));
    },
  });
  /** What has appeared is said once, when the guide is closed and nothing burns: hud.later waits for the place, and if it never comes the next month tries again. */
  const month = () => { const s = S(); if (!s || app.visiting) return; const q = news(s, seen); if (q) app.hud.later({ key: 'care', text: q.text, tone: 'info', action: 'Apri', onAction: () => W.show('care'), ms: 12000, onShow: () => q.ids.forEach(id => once.add(key(id))) }); };
  return { menu: [{ group: 'La città', id: 'care', title: 'La cura della città', icon: 'leaf', when: any }], keys: { 'shift+KeyB': () => { if (any()) W.toggle('care'); } }, city: g => { g?.on('month', month); } };
}
/** Is there anything to take care of in this version of the game? */
export const usable = () => offered().some(k => ROWS.some(r => r.id === k));
