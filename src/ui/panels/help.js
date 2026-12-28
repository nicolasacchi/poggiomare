// The handbook window, the diagnosis of a place or of the whole town, and the reference of gestures and keys.
import { h, btn, cleanText } from '../dom.js';
import { icon } from '../icons.js';
import { tabset } from './money.js';
import { TOPICS, searchGuide, TOPIC_OF } from '../guide.js';
import { api } from '../bridge.js';
const KEYS = [
  ['Al tocco', [['Un dito', 'Usa lo strumento, o sposta la mappa se non ne hai uno'], ['Due dita', 'Sposta, avvicina, ruota'], ['Tocco', 'Ispeziona la casella'], ['Tieni premuto', 'Ispeziona, senza strumento in mano'], ['Tocco sull’area scelta', 'Conferma la costruzione'], ['Dito al bordo', 'La mappa scorre mentre disegni']]],
  ['Vista', [['W A S D', 'Sposta'], ['Q E', 'Ruota'], ['R F', 'Inclina'], ['Rotella', 'Avvicina'], ['Tasto destro', 'Trascina la mappa'], ['Alt + trascina', 'Orbita libera'], ['U', 'Sottosuolo'], ['P', 'Fotografia']]],
  ['Costruire', [['1 … 0', 'Cassetti degli strumenti'], ['← ↑ ↓ →', 'Cursore da tastiera, con Maiusc a passi di 5'], ['Invio', 'Fissa l’angolo, poi costruisce'], ['[ ]', 'Ampiezza del pennello'], ['V', 'Volta il lotto'], ['X', 'Demolisci'], ['I', 'Ispeziona'], ['Z', 'Annulla'], ['Esc', 'Posa lo strumento o chiude']]],
  ['Tempo e registri', [['Spazio', 'Pausa'], [', .', 'Rallenta, accelera'], ['B', 'Bilancio'], ['T', 'Tasse'], ['M', 'Mappe'], ['Y', 'Città di oggi'], ['G', 'Grafici'], ['C', 'Consiglio'], ['N', 'Giornale'], ['O', 'Proposte'], ['K', 'Lodi'], ['J', 'Grandi opere'], ['Maiusc G', 'Il golfo in rete'], ['L', 'Versioni'], ['Ctrl S', 'Mette da parte una versione'], ['H', 'Questo manuale'], ['Tab', 'Passa da un comando all’altro']]],
];
const WORDS = /^(Un dito|Due dita|Tocco|Tieni premuto|Tocco sull’area scelta|Dito al bordo|Rotella|Tasto destro|Alt \+ trascina|Spazio|Invio|Maiusc G)$/;
export function help(app) {
  const W = app.windows, view = { tab: 'guide', q: '', topic: null, back: null };
  const link = l => btn(l.label, () => app.go(l), 'btn-link', { 'data-k': 'go-' + (l.tool || l.panel || l.overlay || l.group) });
  W.define('help', {
    title: 'Manuale del buon sindaco', icon: 'help', width: 600, noHelp: true,
    build(b, arg, w) {
      if (arg) { Object.assign(view, { tab: arg.tab || 'guide', topic: arg.topic || null, back: arg.back || null, q: '' }); w.arg = null; } const re = () => { W.render(w); w.body.scrollTop = 0; };
      b.append(tabset([['guide', 'Argomenti'], ['why', 'Perché non cresce?'], ['keys', 'Comandi']], view.tab, id => { view.tab = id; view.topic = null; re(); }));
      if (view.tab === 'keys') { for (const [n, l] of KEYS) b.append(h('h3', { class: 'sec' }, n), h('dl', { class: 'qrows keys' }, l.map(([k, v]) => [h('dt', null, v), h('dd', null, WORDS.test(k) ? h('kbd', null, k) : k.split(' ').map(x => [h('kbd', null, x), ' ']))]))); return; }
      if (view.tab === 'why') { if (!app.game) { b.append(h('p', { class: 'empty' }, 'Apri una città e qui troverai che cosa la trattiene.')); return; } diagnosis(b, api.whyCity(app.game)); b.append(h('p', { class: 'q-note' }, 'Per un solo edificio o una sola zona, tocca la casella e scegli «Perché non cresce?».')); return; }
      const t = view.topic && TOPICS.find(q => q.id === view.topic);
      if (t) { b.append(view.back && W.defs.get(view.back) && btn(`Torna a ${W.defs.get(view.back).title}`, () => W.show(view.back), 'btn-link back', { 'data-k': 'back' }), btn('Tutti gli argomenti', () => { view.topic = null; re(); }, 'btn-link back', { 'data-k': 'all' }), h('article', { class: 'topic' }, h('h3', null, icon(t.icon, 26), t.title), t.text.map(p => h('p', null, p))), t.links.length > 0 && app.playing && h('div', { class: 'actions left' }, t.links.map(link))); return; }
      const list = h('div', { class: 'topics', 'aria-live': 'polite' }), field = h('input', { type: 'search', class: 'field', 'data-k': 'find', 'aria-label': 'Cerca nel manuale', placeholder: 'Cerca: tasse, buio, traffico…', maxlength: 40, autocomplete: 'off', value: view.q, oninput: () => { view.q = cleanText(field.value, 40); fill(); } });
      const row = q => h('button', { type: 'button', 'data-k': 't-' + q.id, onclick: () => { view.topic = q.id; re(); } }, icon(q.icon, 24), h('span', null, h('b', null, q.title), h('small', null, q.text[0])));
      const fill = () => { const r = searchGuide(view.q), parts = view.q ? [[null, r]] : [...new Set(r.map(q => q.part))].map(p => [p, r.filter(q => q.part === p)]); list.replaceChildren(...(r.length ? parts.flatMap(([p, l]) => [p && h('h3', { class: 'sec' }, p), h('div', { class: 'topic-list' }, l.map(row))].filter(Boolean)) : [h('p', { class: 'empty' }, 'Nessuna pagina parla di questo. Prova con una parola sola, per esempio «acqua».')])); }; fill(); b.append(field, list);
    },
  });
  const MARK = { bad: ['close', 'Da risolvere'], warn: ['lens', 'Da migliorare'], ok: ['check', 'A posto'] };
  const diagnosis = (b, r) => {
    b.append(h('p', { class: 'note ' + r.tone }, r.verdict), r.stop && h('div', { class: 'actions left' }, btn('Avvia il tempo', () => app.setSpeed(app.lastSpeed || 1), 'btn-main', { 'data-k': 'run' })), h('ul', { class: 'rows why' }, r.items.map(q => h('li', { class: 'w-' + q.state }, h('span', { class: 'w-mark', role: 'img', 'aria-label': MARK[q.state][1] }, icon(MARK[q.state][0], 18)), h('div', { class: 'grow' }, h('b', null, q.title), q.text && h('small', null, q.text)), (q.act || q.at) && h('div', { class: 'w-do' }, q.act && link(q.act), q.at && btn('Mostra', () => app.jump(q.at.x, q.at.y), 'btn-link', { 'data-k': 'at-' + q.id }))))));
  };
  W.define('why', {
    title: 'Perché non cresce?', icon: 'lens', width: 440, live: 'live', help: 'zones', onClose: () => { if (!app.tool) app.view?.setCursor(null); },
    build(b, a, w) { const r = a && api.whyHere(app.game, a.x, a.y); if (!r) { w.title.textContent = 'Perché non cresce?'; b.append(h('p', { class: 'empty' }, 'Qui non c’è una zona: nessuno pensa di costruirci. Assegna una destinazione al terreno.'), link({ group: 'zone', label: 'Zone' })); return; } w.title.textContent = r.title; diagnosis(b, r); b.append(h('div', { class: 'actions left' }, btn('Scheda della casella', () => app.query(a.x, a.y), '', { 'data-k': 'card' }))); },
  });
  for (const [id, topic] of Object.entries(TOPIC_OF)) { const d = W.defs.get(id); if (d) d.help = topic; }
}
