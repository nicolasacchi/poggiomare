// «Città di oggi»: electricity hour by hour, streets, network, homes, climate and people. Every figure says what causes it and offers what can be done now.
import { h, fmt, fmt1, money, signed, btn, segmented, isPhone, waiting } from '../dom.js';
import { icon } from '../icons.js';
import { bars, lineChart, SERIES } from '../charts.js';
import { tabset, statBox } from '../panels/money.js';
import { TOOLS, OVERLAYS } from '../../core/catalog.js';
import { MONTH_NAMES } from '../../core/constants.js';
import { hourRows } from '../../core/modern/energy.js';
import { BUILDING_ICON, LAW_ICON, MAP_ICON } from './glyphs.js';
import { TABS, MAP_OF, coming, deeds, inForce, effectsOf, nice } from './words.js';
import { dayChart, dayTable, dayTotals, hourName } from './daychart.js';

const share = v => `${Math.round((v || 0) * 100)}%`, pill = { bad: 'Da risolvere', good: 'A posto' }, KIND = { edificio: 'Edificio', ordinanza: 'Ordinanza', svolta: 'Svolta' };
const ICON = { ev: 'plugpost', parcels: 'parcelvan', buses: 'ebus', grid: 'bolt', bank: 'cells', curtailed: 'wind', roofs: 'panelroof', fibre: 'strands', mobile: 'mast', data: 'racks', rent: 'rentcoin', old: 'heartcall', carbon: 'cloud', heat: 'thermo' };
const READ = 'poggiomare.oggi', seen = () => { try { return JSON.parse(localStorage.getItem(READ)) || {}; } catch { return {}; } };
/** Things already explained once in this browser. */
export const once = { has: k => !!seen()[k], add(k) { try { localStorage.setItem(READ, JSON.stringify({ ...seen(), [k]: 1 })); } catch { /* it will be explained again */ } } };

export function defineToday(app) {
  const W = app.windows, G = () => app.game, view = { tab: 'corrente', bad: false, table: false, keep: {} };
  const doIt = async (d, w) => {
    if (d.kind === 'build') return app.go({ tool: d.tool });
    const r = await app.act('set_ordinance', { id: d.law, active: true }, { cue: 'paper' }); if (!r.ok || r.pending) return;
    if (W.open.get('today') === w) W.render(w); app.toast({ slot: 'oggi', text: `In vigore: ${d.name}. ${d.hint}`, tone: 'good', ms: 9000, action: 'Revoca', onAction: async () => { await app.act('set_ordinance', { id: d.law, active: false }); const o = W.open.get('today'); if (o) W.render(o); } });
  };
  const deedButton = (d, w) => h('button', { type: 'button', class: 'td-do', 'data-k': d.key, onclick: () => doIt(d, w) }, icon(d.kind === 'law' ? LAW_ICON[d.law] || 'scroll' : BUILDING_ICON[d.tool.slice(2)] || 'pick', 26), h('span', null, h('b', null, `${d.kind === 'law' ? 'Approva' : TOOLS[d.tool].building ? 'Costruisci' : 'Usa'}: ${d.name}`), h('small', null, d.kind === 'law' ? (d.yearly ? `${signed(d.yearly)} l’anno` : 'Quasi gratis') : money(d.cost) + (d.each ? ' a casella' : ''))));
  const card = (row, w) => {
    const g = G(), acts = deeds(g, row), on = inForce(g, row.id), map = MAP_OF[row.id];
    return h('article', { class: 'td-card' + (row.tone === 'bad' ? ' is-bad' : '') }, h('header', null, icon(ICON[row.id] || 'chart', 26), h('h3', null, nice(row.title)), h('b', { class: 'td-val' }, nice(row.value)), pill[row.tone] && h('span', { class: 'tone-pill ' + row.tone }, pill[row.tone])), h('p', null, nice(row.text)),
      on.length > 0 && h('p', { class: 'td-on' }, icon('check', 15), `In vigore: ${nice(on.join(', '))}`), (acts.length > 0 || map) && h('div', { class: 'td-acts' }, acts.map(d => deedButton(d, w)), map && btn([icon(MAP_ICON[map] || 'map', 19), 'Mappa'], () => app.map(map), 'td-map', { 'data-k': 'm-' + row.id, 'aria-label': `Mappa: ${OVERLAYS[map]}` })));
  };
  const future = (tab, empty) => {
    const y = G().state.year, l = coming(tab, y, empty ? 6 : 3); if (!l.length) return null;
    return [h('h3', { class: 'sec' }, 'Che cosa arriva'), h('ol', { class: 'td-next' }, l.map(q => h('li', null, h('b', { class: 'yr' }, q.year), h('div', null, h('b', null, q.title), h('small', null, q.text)), h('span', { class: 'td-kind' }, KIND[q.kind], h('small', null, q.year - y === 1 ? 'l’anno prossimo' : `fra ${q.year - y} anni`)))))];
  };
  const effects = tab => { const l = effectsOf(G().sim.modern, tab).slice(0, 7); return l.length ? [h('h3', { class: 'sec' }, 'Che cosa cambia in città'), h('ul', { class: 'td-fx' }, l.map(r => h('li', null, h('span', null, h('b', null, r.why), h('small', null, r.label)), h('b', { class: r.good ? 'tone-good' : 'tone-bad' }, r.florins ? `${signed(r.florins)} l’anno` : `${r.value > 0 ? '+' : '−'}${fmt1(Math.abs(r.value))}%`))))] : null; };
  const years = (keys, title, format = v => share(v)) => { const H = G().state.modern.history; if ((H.year?.length || 0) < 3) return null; return [h('h3', { class: 'sec' }, title), lineChart({ title, format, labelAt: i => String(H.year[i] ?? ''), series: keys.map(([k, name], i) => ({ name, data: H[k], color: SERIES[i], slot: i })), height: 190 }), keys.length > 1 && h('ul', { class: 'cats' }, keys.map(([, n], i) => h('li', null, h('i', { class: 'sw', style: { '--c': SERIES[i] } }), n)))]; };

  const PART = {
    corrente(b, w) {
      const g = G(), q = g.state.modern.grid, m = g.sim.modern, bad = m.day?.bad, rows = view.bad && bad ? hourRows(bad) : q.hours, T = dayTotals(rows), both = bad ? Math.max(dayTotals(q.hours).top, dayTotals(hourRows(bad)).top) : T.top;
      if (!g.state.population && !T.top) { b.append(h('p', { class: 'empty' }, 'Quando arriveranno i primi abitanti, qui vedrai la loro giornata di corrente.')); return; }
      const mark = view.bad && bad ? bad.peak : q.peakHour, at = rows.reduce((a, r, i) => (r.demand > rows[a].demand ? i : a), 0);
      b.append(statBox([['Ora più tirata', hourName(mark), T.lack > 0 && 'bad'], [`Consumo massimo, ore ${at}`, `${fmt(rows[at].demand)}\u00a0MW`], !view.bad && ['Corrente pulita', share(q.clean), q.clean > .7 && 'good']]));
      const pick = segmented({ label: 'Che giorno è', value: view.bad ? 1 : 0, options: [[0, 'Tipico'], [1, 'Senza vento né sole']], onChange: v => { view.bad = !!+v; W.render(w); } }); pick.querySelectorAll('input').forEach((q, i) => { q.dataset.k = 'day-' + i; }); b.append(pick);
      if (view.bad && !bad) b.append(h('p', { class: 'note' }, q.badShort > .5 ? `Nel giorno peggiore mancherebbero ${fmt(q.badShort)} MW.` : 'Anche nel giorno peggiore la corrente basta.', ' Il disegno ora per ora torna alla fine del mese.'));
      else b.append(dayChart(rows, { top: both, mark, keep: view.keep, title: `${view.bad ? 'Giorno cattivo' : 'Giorno tipico'}: richiesta massima ${fmt(rows[at].demand)} megawatt alle ${at}, ora più tirata alle ${mark}, ${T.lack > 0 ? `mancano ${fmt(T.lack)} megawattora` : 'la corrente basta'}.` }), h('p', { class: 'q-note' }, T.lack > 0 ? 'Il triangolo segna l’ora più tirata. Il tratteggio rosso è la corrente che nessuno dà.' : 'Il triangolo segna l’ora con meno margine. Ciò che supera la linea carica gli accumulatori o va perso.'), btn(view.table ? 'Chiudi la tabella' : 'Numeri ora per ora', () => { view.table = !view.table; W.render(w); }, '', { 'data-k': 'table', 'aria-expanded': String(view.table) }), view.table && dayTable(rows));
    },
    strade(b) {
      const c = G().state.modern.cars; if (!(c.total > 0) || G().state.year < 2008) return;
      b.append(statBox([['Auto in città', fmt(c.total)], ['Con la spina', fmt(c.electric)], ['Colonnine e prese', fmt(c.points)], ['Distributori', fmt(c.pumps)], c.shared > 0 && ['Auto in meno, condivise', fmt(c.shared), 'good']]));
    },
    rete(b) {
      const s = G().state.modern, D = s.digital, y = G().state.year; if (D.outage) b.append(h('p', { class: 'note bad' }, D.cause === 'attack' ? `Un’intrusione tiene ferma la rete ancora per ${D.outage} giorni.` : `Un guasto tiene ferma la rete ancora per ${D.outage} giorni.`)); if (y < 1999) return;
      b.append(statBox([['Ufficio da casa', share(s.remote)], ['Spesa sullo schermo', share(s.online)], D.capacity > 0 && ['Sale dati al lavoro', share(D.used / D.capacity)]]));
    },
    casa(b) { const H = G().state.modern.housing, s = G().state; if (s.population) b.append(statBox([['Affitto medio l’anno', `ƒ\u00a0${H.rent.toLocaleString('it-IT', { maximumFractionDigits: 2 })}`], ['Peso sul reddito', share(H.burden), H.burden > .36 && 'bad'], ['Alloggi ai turisti', share(H.shortLets), H.shortLets > .1 && 'warn'], ['Oltre i 65 anni', share(s.modern.elderly)]])); },
    clima(b) {
      const C = G().state.modern.carbon, P = C.parts, L = [['power', 'Centrali'], ['cars', 'Traffico'], ['heating', 'Caldaie e stufe'], ['works', 'Officine'], ['waste', 'Rifiuti']].map(([k, label]) => ({ label, value: Math.max(0, P[k] || 0) })).sort((a, z) => z.value - a.value); if (!L[0].value) return;
      b.append(h('h3', { class: 'sec' }, 'Da dove esce il carbonio'), bars(L, { format: v => `${fmt(v)} t`, color: SERIES[1] })); const back = -((P.trees || 0) + (P.capture || 0)); if (back > 0) b.append(h('p', { class: 'td-back' }, icon('leaf', 18), `Alberi${P.capture ? ' e setaccio' : ''} ne riprendono ${fmt(back)} t l’anno.`));
    },
    gente(b) {
      const l = G().sim.modern.detail.sample(8); if (!l) return void b.append(waiting()); if (!l.length) { b.append(h('p', { class: 'empty' }, 'Non c’è ancora nessuno. Le prime famiglie arrivano quando le case hanno strada e corrente.')); return; }
      b.append(h('ul', { class: 'td-people' }, l.map(p => h('li', null, h('button', { type: 'button', 'data-k': 'p-' + p.id, onclick: () => { if (!isPhone()) W.close('today', false); W.show('citizen', { id: p.id, back: 'today' }); } }, icon('person', 26), h('span', null, h('b', null, p.name), h('small', null, `${p.age} anni, ${p.job}`)), h('span', { class: 'td-go' }, 'Segui')))))); b.append(h('p', { class: 'q-note' }, 'Per una famiglia precisa tocca la sua casa sulla mappa e scegli «Chi ci abita». Domani in questo elenco ci saranno altre persone.'));
    },
  };
  const AFTER = { strade: () => years([['ev', 'Auto elettriche']], 'Auto elettriche, anno per anno'), rete: () => years([['fibre', 'Case con la fibra'], ['remote', 'Ufficio da casa']], 'Rete, anno per anno'), casa: () => years([['burden', 'Affitto sul reddito']], 'Peso dell’affitto, anno per anno', v => `${fmt1(v * 100)}%`), clima: () => (G().state.year >= 1998 ? years([['carbon', 'Tonnellate a testa'], ['target', 'Tetto della regione']], 'Carbonio a testa e tetto', fmt1) : null) };
  W.define('today', {
    title: 'Città di oggi', icon: 'hourcity', width: 620, live: 'month', help: 'm_grid',
    build(b, arg, w) {
      if (arg?.tab) { if (TABS.some(q => q.id === arg.tab)) { if (view.tab !== arg.tab) requestAnimationFrame(() => { w.body.scrollTop = 0; }); view.tab = arg.tab; } w.arg = null; } const t = TABS.find(q => q.id === view.tab), st = G().state, m = G().sim.modern; w.def.help = t.topic;
      b.append(tabset(TABS.map(q => [q.id, q.name]), view.tab, id => { view.tab = id; W.render(w); w.body.scrollTop = 0; w.body.querySelector(`[data-k="tab-${id}"]`)?.focus({ preventScroll: true }); }));
      const page = h('div', { role: 'tabpanel', 'aria-label': t.name, class: 'td-page' }), P = { append: (...k) => page.append(...k.flat(9).filter(q => q != null && q !== false)) }; b.append(page);
      if (!once.has('t-' + t.id)) P.append(h('div', { class: 'td-hint' }, icon('hourcity', 24), h('p', null, t.intro), btn('Ho capito', () => { once.add('t-' + t.id); W.render(w); }, 'btn-link', { 'data-k': 'ok' })));
      if (!m) { P.append(h('p', { class: 'empty' }, 'Le misure arrivano alla fine del primo mese.')); return; }
      PART[t.id](P, w); const all = t.group && m.report(), rows = all ? all.filter(r => r.group === t.group) : []; if (t.group && !all) return void P.append(waiting()); if (rows.length) P.append(h('div', { class: 'td-cards' }, rows.map(r => card(r, w))));
      if (t.group && !rows.length && !page.querySelector('.stats,.bars')) P.append(h('p', { class: 'lead' }, `Nel ${st.year} qui c’è ancora poco da misurare. Intanto puoi prepararti.`));
      if (t.group) P.append(effects(t.id), AFTER[t.id]?.(), future(t.id, !rows.length), h('p', { class: 'q-note td-end' }, `Misure di ${MONTH_NAMES[st.month].toLowerCase()} ${st.year}. Si rifanno alla fine di ogni mese.`));
    },
  });
}
