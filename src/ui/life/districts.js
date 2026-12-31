// A - Quartieri: window, brush and labels (docs/VITA.md, 2). install(app) gives back its doors: see index.js.
import './districts.css';
import { h, btn, fmt, money, slider, toggle, segmented, isPhone, waiting } from '../dom.js';
import { icon } from '../icons.js';
import { ISSUES } from '../../core/sim/approval.js';
import { COLOURS } from '../../core/life/districts-palette.js';
import { STYLES, STYLE_IDS, RULE_NAMES, RULES, noteOf, sayValue, valueOf } from '../../core/life/districts-rules.js';
import { VOCATIONS, VOC } from '../../core/life/vocation-table.js';
import { Brush } from './districts-brush.js';
import { Labels } from './districts-labels.js';
import { swatch, colourName, listOf, findOf } from './districts-parts.js';
import { firstCare } from './heritage.js';

const GROUPS = [['Tasse', ['tax_r', 'tax_c', 'tax_i']], ['Che cosa si costruisce', ['height', 'style', 'historic']], ['Strade e aria', ['calm', 'green']], ['La vita di ogni giorno', ['quiet', 'rentals']], ['Il mestiere', ['trade', 'relief']]];
const plus = v => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'), many = (n, one, more) => `${fmt(n)} ${n === 1 ? one : more}`;

export function install(app) {
  if (!app.windows) return {}; // a page without windows has nowhere to show them
  const W = app.windows, brush = new Brush(app), labels = new Labels(app), G = () => app.game, act = (name, input, cue = 'paper') => app.act(name, input, { cue }), known = new Map(); // answers of the server about a district, until the month or a rule changes
  const undoable = text => app.toast({ slot: 'district', text, tone: 'good', ms: 9000, action: 'Annulla', onAction: () => app.undo() });

  /** What the server knows of a district and the page does not: figures of its streets, needed to say what a rule would do. */
  const facts = (w, d) => {
    const key = `${G().state.year}.${G().state.month}.${JSON.stringify(d.rules || {})}.${d.f?.tiles}`, k = known.get(d.id); if (k && k.key === key) return k.data; if (!k || k.asked !== key) { known.set(d.id, { ...k, asked: key }); const g = G(); g.do('districts', { district: d.id }).then(r => { if (G() !== g || !r.ok) return; known.set(d.id, { key, asked: key, data: r.data }); if (W.open.get('districts') === w) W.again(w); }, () => {}); } return k?.data || null;
  };
  const create = async () => {
    const n = listOf(app).length + 1, name = await W.confirm({ title: 'Un quartiere nuovo', icon: 'districts', ok: 'Vai a disegnarlo', text: 'Dagli un nome: poi lo disegni sulla mappa con il dito o con il mouse.', input: { label: 'Nome del quartiere', placeholder: `Per esempio: Quartiere ${n}`, max: 40 } }); if (name === null) return; const r = await act('create_district', { name: name.trim() || `Quartiere ${n}` }); if (!r.ok || r.pending) return; const id = r.data.district; for (let k = 0; k < 40 && !findOf(app, id); k++) await new Promise(ok => setTimeout(ok, 50)); W.close('districts', false); brush.start(id, { mode: 'brush' });
  };
  const divide = async (w, count) => { w.busy = true; W.render(w); const r = await act('suggest_districts', { count }); w.busy = false; if (W.open.get('districts') === w) W.render(w); if (!r.ok || r.pending) return; if (app.overlay !== 'districts') app.setOverlay('districts'); undoable(`${r.data.districts.length === 1 ? 'Un quartiere disegnato' : `${r.data.districts.length} quartieri disegnati`}. Nomi e confini si cambiano quando vuoi.`); };
  const go = d => { const a = app.view?.life?.part('districts')?.anchor(d.id); if (!a) return app.toast({ text: `«${d.name}» non ha ancora caselle: disegnalo.`, tone: 'info' }); if (app.overlay !== 'districts') app.setOverlay('districts'); app.jump(Math.floor(a.x), Math.floor(a.y)); };

  const figures = d => { const f = d.f; if (!f) return h('p', { class: 'note' }, 'Le cifre di questo quartiere arrivano dal mese prossimo.'); const box = [['Abitanti', fmt(f.people)], ['Posti di lavoro', fmt(f.jobs)], f.mood !== undefined && ['Contenti', `${f.mood}%`, f.mood < 40 && 'bad'], f.value !== undefined && ['Pregio', `${Math.round(f.value)}%`], f.traffic !== undefined && ['Traffico', `${Math.round(f.traffic)}%`, f.traffic > 55 && 'bad'], f.income !== undefined && ['Tasse all’anno', money(f.income)], f.expense > 0 && ['Regole all’anno', money(f.expense)]].filter(Boolean); return h('div', { class: 'stats' }, box.map(([a, b, t]) => h('div', null, h('small', null, a), h('b', { class: t ? 'tone-' + t : '' }, b)))); };

  // ---- list
  const row = d => h('li', { class: 'd-row' }, h('button', { type: 'button', class: 'd-open', 'data-k': `d-${d.id}`, onclick: () => W.show('districts', { id: d.id }) }, swatch(d.color, 34, { title: colourName(d.color) }), h('span', { class: 'grow' }, h('b', null, d.name), h('small', null, d.f ? [many(d.f.people, 'abitante', 'abitanti'), d.f.mood !== undefined && d.f.people > 0 && `contenti ${d.f.mood}%`].filter(Boolean).join(' · ') : 'cifre dal mese prossimo'), d.rules && h('small', { class: 'd-tags' }, Object.keys(d.rules).map(k => h('i', null, short(k, d.rules[k])))))), h('button', { type: 'button', class: 'ib', 'data-k': `see-${d.id}`, 'aria-label': `Guarda ${d.name} sulla mappa`, title: 'Guarda sulla mappa', onclick: () => go(d) }, icon('eye', 21)));
  const list = (b, w) => {
    const L = listOf(app), guest = app.visiting; if (!L.length) b.append(h('p', { class: 'lead' }, guest ? 'Questa città non è divisa in quartieri.' : 'Dai un nome alle parti della città. Ogni quartiere può avere le sue regole: tasse, altezza delle case, strade a trenta all’ora, un centro storico protetto.')); else b.append(h('ul', { class: 'rows' }, L.map(row)));
    if (!guest) {
      const n = w.count ||= 6, room = 32 - L.length; if (room > 0) b.append(h('h3', { class: 'sec' }, L.length ? 'Il resto della città' : 'Comincia da qui'), h('p', { class: 'q-note' }, L.length ? 'Può essere diviso seguendo le strade. Quello che hai già disegnato resta com’è.' : 'La città può dividersi da sola seguendo strade, acqua e ferrovie. Poi cambi quello che vuoi.'), segmented({ label: 'Quanti quartieri, più o meno', value: String(Math.min(n, room)), options: [...new Set([4, 6, 8, 12].map(v => Math.min(v, room)))].map(v => [String(v), String(v)]), onChange: v => { w.count = +v; } }));
      b.append(h('div', { class: 'actions left' }, room > 0 && btn(w.busy ? 'Un momento…' : L.length ? 'Dividi il resto' : 'Dividi la città', () => divide(w, Math.min(w.count, room)), L.length ? '' : 'btn-main', { 'data-k': 'divide', disabled: !!w.busy }), room > 0 && btn('Disegnane uno', create, L.length ? 'btn-main' : '', { 'data-k': 'new' }), room <= 0 && h('p', { class: 'note' }, 'Hai già 32 quartieri: per farne un altro uniscine due.')));
    }
    if (L.length) b.append(toggle({ label: 'Mostra i quartieri sulla città', value: app.overlay === 'districts', onChange: v => app.setOverlay(v ? 'districts' : 'none') }), toggle({ label: 'Nomi sulla città vista da lontano', value: labels.wanted, onChange: v => labels.want(v) }));
  };

  // ---- one district
  /** The two sides of a rule: what it gives, what it asks. Redrawn while a slider moves. */
  const sides = (rule, f) => { const el = h('div', { class: 'd-sides', 'aria-live': 'off' }); el.say = v => { const q = f && noteOf(rule, v, f); el.replaceChildren(...(q && v !== null && v !== undefined ? [h('p', { class: 'd-good' }, icon('plus', 16), h('span', null, q.good)), q.bad && h('p', { class: 'd-bad' }, icon('minus', 16), h('span', null, q.bad))].filter(Boolean) : [])); el.hidden = !el.childNodes.length; }; return el; };
  const HINT = { height: 'Vale per quello che nasce o cresce da oggi.', style: 'Come saranno le case che nasceranno.', historic: 'Protegge gli edifici con più di quarant’anni.', calm: 'Trenta all’ora in tutte le strade del quartiere.', green: 'Alberi e aiuole lungo le strade.', quiet: 'Locali e botteghe chiudono presto.', rentals: 'Quante case si possono affittare ai turisti.', trade: 'Le ditte di un mestiere si raccolgono qui.', relief: 'Meno tasse per le ditte di quel mestiere.' };
  const control = (d, rule, f) => {
    const now = d.rules?.[rule], el = sides(rule, f), set = async v => { const again = () => { const w = W.open.get('districts'); if (w) W.render(w); }; if (rule === 'historic' && v && !(await firstCare(app))) return again(); const r = await act('set_district_rule', { district: d.id, rule, value: v }, 'tap'); if (!r.ok || r.pending) again(); }, box = c => h('div', { class: 'd-rule' + (now !== undefined ? ' is-on' : '') }, c, el), name = RULE_NAMES[rule]; el.say(now);
    if (rule.startsWith('tax_')) { const key = { tax_r: 'R', tax_c: 'C', tax_i: 'I' }[rule], base = G().state.taxes[key]; return box(slider({ label: name, min: -5, max: 5, value: now || 0, hint: `in città ${String(base).replace('.', ',')}%`, format: v => (v ? `${plus(v)}, cioè ${String(Math.max(0, base + v)).replace('.', ',')}%` : 'come in città'), onInput: v => el.say(v || null), onChange: v => set(v || null) })); }
    if (rule === 'rentals') return box(slider({ label: name, min: 0, max: 100, step: 10, value: now ?? 100, hint: HINT.rentals, format: v => (v === 100 ? 'senza limite' : v ? `al massimo ${v}%` : 'nessuna'), onInput: v => el.say(v === 100 ? null : v), onChange: v => set(v === 100 ? null : v) }));
    if (rule === 'height') return box(segmented({ label: name, value: String(now ?? 5), options: [['1', 'Casette'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', 'Libera']], onChange: v => set(+v === 5 ? null : +v) }));
    if (rule === 'green') return box(segmented({ label: name, value: String(now ?? 0), options: [['0', 'Come ora'], ['1', 'Un po’'], ['2', 'Molto'], ['3', 'Ovunque']], onChange: v => set(+v || null) }));
    if (rule === 'style') return box(h('label', { class: 'd-pick' }, h('span', { class: 'tg-name' }, name), h('small', null, HINT.style), h('select', { class: 'field', 'data-k': 'style', onchange: e => set(e.target.value || null) }, h('option', { value: '', selected: !now }, 'Ognuno come vuole'), STYLE_IDS.map(k => h('option', { value: k, selected: now === k }, STYLES[k].name)))));
    if (rule === 'trade') return box(h('label', { class: 'd-pick' }, h('span', { class: 'tg-name' }, name), h('small', null, HINT.trade), h('select', { class: 'field', 'data-k': 'trade', onchange: e => set(e.target.value || null) }, h('option', { value: '', selected: !now }, 'Nessuno in particolare'), VOC.map(k => h('option', { value: k, selected: now === k }, VOCATIONS[k].name)))));
    if (rule === 'relief') return d.rules?.trade ? box(slider({ label: name, min: 0, max: 50, step: 5, value: now ?? 0, hint: HINT.relief, format: v => (v ? `${v}% in meno` : 'nessuno'), onInput: v => el.say(v || null), onChange: v => set(v || null) })) : null;
    const t = toggle({ label: name, desc: HINT[rule], value: !!now, onChange: v => set(v || null) }); t.input.dataset.k = `r-${rule}`; return box([t, !now && f && h('details', { class: 'd-ask', ontoggle: e => { if (e.target.open) { const q = noteOf(rule, true, f); e.target.lastChild.replaceChildren(h('p', { class: 'd-good' }, icon('plus', 16), h('span', null, q.good)), h('p', { class: 'd-bad' }, icon('minus', 16), h('span', null, q.bad))); } } }, h('summary', { 'data-k': `ask-${rule}` }, 'Che cosa cambierebbe'), h('div', { class: 'd-sides' }))]);
  };
  const rename = async d => { const name = await W.confirm({ title: 'Nome del quartiere', icon: 'districts', ok: 'Cambia', input: { label: 'Nome del quartiere', value: d.name, max: 40 } }); if (name === null || !name.trim() || name.trim() === d.name) return; await act('edit_district', { district: d.id, name: name.trim() }); };
  const one = (b, w, d) => {
    const guest = app.visiting, told = guest ? null : facts(w, d), f = told?.facts, others = listOf(app).filter(q => q.id !== d.id), who = holders(d.id);
    b.append(h('div', { class: 'd-head' }, h('button', { type: 'button', class: 'btn d-back', 'data-k': 'back', onclick: () => { W.show('districts', { id: 0 }); } }, icon('back', 18), 'Tutti'), swatch(d.color, 34), h('b', { class: 'd-name' }, d.name), !guest && h('button', { type: 'button', class: 'ib', 'data-k': 'name', 'aria-label': 'Cambia nome', title: 'Cambia nome', onclick: () => rename(d) }, icon('sign', 20))), figures(d));
    if (d.f?.why?.length && d.f.people > 0) b.append(h('p', { class: 'd-why' }, h('b', null, 'Di che cosa si lamentano: '), d.f.why.map(k => (ISSUES[k] || k).toLowerCase()).join(', ') + '.'));
    if (who.length) b.append(h('p', { class: 'q-note' }, `Se ne ${who.length === 1 ? 'occupa' : 'occupano'} ${who.join(' e ')}.`));
    b.append(h('div', { class: 'actions left' }, !guest && btn([icon('districts_brush', 20), 'Disegna'], () => { W.close('districts', false); brush.start(d.id, { erase: false }); }, 'btn-main', { 'data-k': 'paint' }), btn([icon('eye', 20), 'Guarda'], () => go(d), '', { 'data-k': 'see' })));
    if (guest) { if (d.rules) b.append(h('h3', { class: 'sec' }, 'Le sue regole'), h('dl', { class: 'qrows' }, RULES.filter(k => d.rules[k] !== undefined).map(k => [h('dt', null, RULE_NAMES[k]), h('dd', null, sayValue(k, d.rules[k]))]))); return; }
    if (!f) b.append(waiting('Conto le strade e le case…')); for (const [t, l] of GROUPS) if (l[0] !== 'trade' || G().state.vocation) b.append(h('h3', { class: 'sec' }, t), l.map(k => control(d, k, f)));
    b.append(h('details', { class: 'd-more', open: !!w.more, ontoggle: e => { w.more = e.target.open; } }, h('summary', { 'data-k': 'more' }, 'Colore, unione, fine'),
      h('p', { class: 'tg-name' }, 'Colore'), h('div', { class: 'd-colours', role: 'group', 'aria-label': 'Colore' }, COLOURS.map((c, k) => h('button', { type: 'button', 'data-k': `c-${k}`, 'aria-pressed': String(k === d.color), 'aria-label': colourName(k), title: colourName(k), onclick: () => k !== d.color && act('edit_district', { district: d.id, color: k }, 'tap') }, swatch(k, 32)))),
      others.length > 0 && h('div', { class: 'd-merge' }, h('label', { class: 'd-pick' }, h('span', { class: 'tg-name' }, 'Unisci a un altro'), h('small', null, `«${d.name}» sparisce; valgono nome e regole dell’altro.`), h('select', { class: 'field', 'data-k': 'into', onchange: e => { w.into = +e.target.value; } }, others.map(q => h('option', { value: q.id, selected: q.id === w.into }, q.name)))), btn('Unisci', async () => { const to = findOf(app, w.into) || others[0]; const r = await act('merge_districts', { from: d.id, into: to.id }); if (r.ok && !r.pending) { undoable(`«${d.name}» è entrato in «${to.name}».`); W.show('districts', { id: to.id }); } }, '', { 'data-k': 'merge' })),
      h('div', { class: 'actions left' }, btn('Togli il quartiere', async () => { const old = d.rules?.historic ? ' Gli edifici antichi non saranno più protetti.' : ''; if (!(await W.confirm({ title: `Togliere «${d.name}»?`, icon: 'districts', text: `Spariscono il nome, i confini e le regole. Case e strade restano dove sono.${old}`, ok: 'Togli', danger: true }))) return; const r = await act('delete_district', { district: d.id }); if (r.ok && !r.pending) { undoable(`Tolto «${d.name}».`); W.show('districts', { id: 0 }); } }, '', { 'data-k': 'end' }))));
  };
  /** Names of the people a district has been entrusted to. */
  const holders = id => { const g = G(); if (app.visiting) return []; return (g.people?.members || []).filter(m => m.areas?.ids?.includes(id)).map(m => (m.id === g.you?.id ? 'tu' : m.name)); };

  W.define('districts', {
    title: 'Quartieri', icon: 'districts', width: 500, help: 'districts', live: 'live',
    build(b, a, w) { const d = a?.id && findOf(app, a.id), page = d ? d.id : 0; if (w.page !== undefined && w.page !== page) queueMicrotask(() => { w.body.scrollTop = 0; }); w.page = page; w.title.textContent = 'Quartieri'; if (d) one(b, w, d); else list(b, w); },
  });

  return {
    menu: [{ group: 'La città', id: 'districts', title: 'Quartieri', icon: 'districts' }], guests: ['districts'], keys: { 'shift+KeyU': () => W.toggle('districts') },
    inspect(x, y) {
      const g = G(), id = g.world.district?.[y * g.world.size + x], d = id && findOf(app, id); if (!d) return null; const rules = RULES.filter(k => d.rules?.[k] !== undefined);
      return h('div', { class: 'd-inspect' }, h('button', { type: 'button', class: 'd-open', 'data-k': 'district', onclick: () => { if (isPhone()) W.close('query', false); W.show('districts', { id: d.id }); } }, swatch(d.color, 30), h('span', { class: 'grow' }, h('b', null, d.name), rules.length ? h('small', { class: 'd-tags' }, rules.map(k => h('i', null, short(k, d.rules[k])))) : h('small', null, 'quartiere senza regole sue')), icon('back', 16)));
    },
    city(g) { known.clear(); brush.put(); labels.city(g); },
    escape() { return false; },
  };
}
/** A rule in one or two words, for the lists. */
const short = (k, v) => ({ tax_r: `case ${plus(v)}`, tax_c: `botteghe ${plus(v)}`, tax_i: `officine ${plus(v)}`, height: `alto ${v}`, calm: 'zona 30', rentals: `turisti ${v}%`, style: STYLES[v]?.name.toLowerCase(), quiet: 'quiete', green: 'verde', historic: 'centro storico', trade: VOCATIONS[v]?.name.toLowerCase(), relief: `sconto ${v}%` })[k];
export { valueOf };
