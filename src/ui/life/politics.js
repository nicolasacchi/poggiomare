// B - Elezioni: choice at the founding, window «Vita politica», what is asked in «Calendario», reminders under the bar (docs/VITA.md, 4.7). The evening of the vote is in politics-night.js.
import './politics.css';
import { h, btn, fmt, money, slider, toggle } from '../dom.js';
import { icon } from '../icons.js';
import { dataTable, meter } from '../charts.js';
import { METRICS } from '../../core/scenarios.js';
import { toWhen } from '../../core/sim/util.js';
import { view } from '../../core/life/politics-view.js';
import { choiceText } from '../../core/life/politics-choices.js';
import { amount, promiseText } from '../../core/life/politics-measures.js';
import { unfitCity, FEWEST } from '../../core/life/politics.js';
import { ballots } from '../../api/life/politics.js';
import { face } from './politics-faces.js';
import { chooser, full, inkOf, opening, seal, shareBar, span } from './politics-parts.js';
import { founding, options } from './politics-founding.js';
import { fetched, part } from '../late.js';
import { called } from '../mayor.js';
import { once } from '../modern/today.js';

/** The evening of the vote: fetched when it comes, once in four years. */
const night = part(() => import('./politics-night.js')), evening = async (app, how) => (await fetched(app, 'politics-night', night, () => evening(app, how)))?.evening(app, how);

const TABS = [['vote', 'Il voto'], ['promises', 'Promesse'], ['groups', 'Comitati'], ['asked', 'Referendum'], ['past', 'Com’è andata']], one = (n, a, b) => (n === 1 ? a : b);
/** Pure: what the reminders say. v: the view; governs: is it up to me? Returns { text, icon, bad?, tab } or null. */
export function reminder(v, governs) {
  if (!v.on) return null; const ask = v.groups.filter(g => g.state === 'open' && !g.promised), n = ask.length; if (governs && n) return { text: n === 1 ? 'Un comitato aspetta' : `${n} comitati aspettano`, title: 'Dire di sì o di no', icon: 'politics_group', tab: 'groups', bad: ask.some(g => g.days <= 30) };
  return v.next.days <= 180 && v.candidates.length > 1 ? { text: `Si vota fra ${span(v.next.days)}`, title: 'Candidati e sondaggi', icon: 'politics_vote', tab: 'vote' } : null;
}
/** Pure: how the race stands, and how far the polls can be trusted: the error is on who governs, so between the first two it counts twice; and what was promised is judged on the day of the vote, not before. */
export function pollWords(v) {
  const l = v.candidates.filter(c => c.poll !== null).sort((a, b) => b.poll - a.poll), [a, b] = l; if (!b) return ''; const last = l.slice(2).find(c => c.governs), gap = Math.round(a.poll - b.poll), wide = 2 * v.margin, open = v.promises.filter(q => q.state === 'open'), good = open.filter(q => q.done).length;
  const race = gap <= wide ? `Fra ${called(a.name)} e ${called(b.name)} è un testa a testa${gap ? `: ${gap} ${gap === 1 ? 'punto' : 'punti'}` : ''}.` : `${a.governs ? 'Chi governa' : a.name} è avanti di ${gap} punti su ${b.governs ? 'chi governa' : called(b.name)}${last ? `, e di ${Math.round(a.poll - last.poll)} su chi governa` : ''}.`;
  return `${race} I sondaggi possono sbagliare: ${last ? 'la distanza da chi governa' : 'fra i primi due la distanza'} può cambiare di ${wide} punti.${open.length ? ` E non contano ancora le promesse, che si giudicano il giorno del voto: oggi ${open.length === 1 ? (good ? 'la tua sarebbe mantenuta' : 'la tua non sarebbe mantenuta') : `${good === 0 ? 'nessuna' : good} su ${open.length} sarebbe${good > 1 ? 'ro' : ''} mantenut${good > 1 ? 'e' : 'a'}`}.` : ''}`;
}
/** Half of a term, in days before the vote, and for how long the moment is worth a word. */
export const HALF = 720, HALF_FOR = 90;
/** Pure: the one slip of the middle of a term, for who governs: what a promise is worth, or how the ones made are going. null at any other time. */
export function midTerm(v, governs) {
  if (!v.on || !governs || v.next.days > HALF || v.next.days <= HALF - HALF_FOR) return null; const open = v.promises.filter(q => q.state === 'open'), good = open.filter(q => q.done).length;
  if (open.length) return { text: `Metà del mandato: fra due anni si vota. ${open.length === 1 ? `La promessa «${open[0].text}» ${good ? 'oggi sarebbe mantenuta' : 'è ancora da mantenere'}.` : `Delle ${open.length} promesse, oggi ${good === 0 ? 'nessuna sarebbe mantenuta' : good === 1 ? 'una sarebbe mantenuta' : `${good} sarebbero mantenute`}.`}`, action: 'Guarda' };
  if (!v.can_promise) return null; const t = v.city_reasons.slice(0, 2).map(q => q.toLowerCase()); return { text: `Metà del mandato: fra due anni si vota. Una promessa mantenuta porta voti in tutte le zone.${t.length ? ` Oggi a toglierne sono soprattutto ${t.join(' e ')}.` : ''}`, action: 'Prometti' };
}
/** Pure: what weighs on who governs, in points, as people would say it. */
export function weights(r) {
  return [[r.kept, 'Promesse mantenute'], [r.asked, 'Ha chiesto un parere, e il sì è passato'], [r.broken, 'Parola non mantenuta'], [r.still, `Nessun cantiere da ${r.still_months || 0} mesi`], [r.long_in_office, 'Anni passati al governo']].filter(([n]) => Math.abs(n) >= 0.5).map(([n, t]) => [Math.round(n), t]);
}

export function install(app) {
  const W = app.windows, G = () => app.game, S = () => app.game?.state, mine = () => ({ id: app.game?.you?.id, governs: app.governs, owner: app.mayor }), look = measures => view(G(), { guest: !!app.visiting, me: mine(), measures }); let seen = null, race = null, heard = null;
  const act = async (w, name, input, cue = 'paper') => { if (w.busy) return { ok: false }; w.busy = true; const r = await app.act(name, input, { cue }); w.busy = false; if (W.open.get('politics') === w) W.render(w); return r; }, go = (b, x, y) => { b.blur(); app.jump(x, y); };
  const quote = t => h('blockquote', { class: 'pv-quote' }, t), when = t => h('time', null, t);

  // ---- the vote
  const calendar = v => { const term = 1440, at = d => `${Math.max(0, Math.min(100, (1 - d / term) * 100))}%`; return h('div', { class: 'pv-term', role: 'img', 'aria-label': `Mancano ${span(v.next.days)} al voto` }, h('i', { style: { width: at(v.next.days) } }), h('span', { class: 'pv-camp', style: { left: at(360) } }), h('em', { style: { left: at(360) } }, 'campagna'), h('em', { class: 'end' }, 'voto')); };
  const runner = (c, v, names, w) => h('li', { class: c.governs ? 'is-here' : '' },
    h('div', { class: 'pv-who' }, face(c, c.poll !== null && c.poll === Math.max(...v.candidates.map(q => q.poll || 0)) ? 1 : 0, 66), h('div', { class: 'grow' }, h('b', null, c.name, c.you ? ' (tu)' : ''), h('small', null, c.governs ? 'Governa adesso' : c.program ? 'Programma' : c.who ? c.who[0].toUpperCase() + c.who.slice(1) : 'Fa parte della città')), c.poll !== null && h('div', { class: 'pv-poll' }, h('b', null, `${Math.round(c.poll)}%`), h('small', null, 'nei sondaggi'))),
    c.poll !== null && h('div', { class: 'pv-line' }, seal(names, c.name), shareBar(c.poll, inkOf(names, c.name), `${c.name}: ${Math.round(c.poll)} per cento nei sondaggi`)), c.says && quote(c.says), c.says && c.still_true === false && h('p', { class: 'note ok' }, 'Questo problema oggi non c’è più: il suo discorso regge meno.'),
    c.governs ? h('small', null, 'Si presenta con quello che ha fatto.') : c.programme.length > 0 && h('details', { class: 'pv-plan', ...(w.wide?.[c.name] ? { open: true } : {}), ontoggle: e => { (w.wide ||= {})[c.name] = e.target.open; } }, h('summary', { 'data-k': `plan-${names.indexOf(c.name)}` }, `Se vince: ${c.programme.length} ${one(c.programme.length, 'scelta', 'scelte')} fino al voto dopo`), h('ul', null, c.programme.map(t => h('li', null, t)))));
  const area = (a, v, names) => h('li', null, h('div', { class: 'grow' }, h('div', { class: 'pv-area' }, h('b', null, a.name), h('small', null, `${fmt(a.people)} abitanti, umore ${a.mood}`)), a.ahead && h('div', { class: 'pv-line' }, seal(names, a.ahead), shareBar(a.share, inkOf(names, a.ahead), `${a.ahead} ${a.share} per cento`), h('small', { class: 'pv-ahead' }, `${a.ahead.split(' ')[0]} ${a.share}%`)), a.reasons.length > 0 && h('small', { class: 'pv-why' }, `Se ne parla: ${a.reasons.slice(0, 3).map(t => t.toLowerCase()).join(', ')}.`)), a.x !== undefined && btn('Guarda', e => go(e.currentTarget, a.x, a.y), '', { 'data-k': `area-${a.name}`, 'aria-label': `Guarda ${a.name} sulla mappa` }));
  const standing = (b, v, w) => {
    if (app.governs || app.visiting || !G().you) return; const me = v.candidates.find(c => c.you), s = S(); b.append(h('h3', { class: 'sec' }, me ? 'La tua candidatura' : 'Presentati tu')); if (!v.can_stand) return void b.append(h('p', { class: 'q-note' }, 'Le liste sono chiuse: manca meno di un mese al voto.')); if (me && !w.edit) return void b.append(h('p', null, 'Sei sulla scheda. Fino a ', when(v.stand_until), ' puoi cambiare idea.'), h('div', { class: 'actions left' }, btn('Cambia il programma', () => { w.edit = true; w.plan = s.politics.runners.find(r => r.who === mine().id)?.plan.map(c => ({ ...c })); W.render(w); }, '', { 'data-k': 'edit' }), btn('Ritirati', () => act(w, 'stand_down', {}), '', { 'data-k': 'down' })));
    if (!w.plan && !w.edit) return void b.append(h('p', null, 'Chi vince governa la città fino al voto dopo: conti, tetti e proposte passano a te. Il programma che scrivi adesso, poi, ti lega.'), h('div', { class: 'actions left' }, btn('Scrivi il programma', () => { w.edit = true; w.plan = [opening(s, 'tax:R')]; W.render(w); }, 'btn-main', { 'data-k': 'stand' })));
    b.append(w.plan.map((c, k) => h('div', { class: 'pv-point' }, chooser({ state: s, c, k: `p${k}`, label: `Scelta ${k + 1}`, change: (q, redraw) => { w.plan[k] = q; if (redraw) W.render(w); } }), w.plan.length > 1 && btn('Togli', () => { w.plan.splice(k, 1); W.render(w); }, '', { 'data-k': `off-${k}`, 'aria-label': `Togli la scelta ${k + 1}` }))), h('div', { class: 'actions' }, w.plan.length < 3 && btn('Un’altra scelta', () => { const used = new Set(w.plan.map(c => `${c.kind}:${c.key}`)); w.plan.push(opening(s, ['tax:R', 'fund:health', 'fund:school', 'tax:C'].find(q => !used.has(q)) || 'tax:I')); W.render(w); }, '', { 'data-k': 'more' }), btn('Annulla', () => { w.edit = false; w.plan = null; W.render(w); }, '', { 'data-k': 'undo' }), btn(me ? 'Cambia' : 'Mi candido', async () => { const r = await act(w, 'stand', { plan: w.plan.map(c => full(s, c)) }, 'good'); if (r.ok) { w.edit = false; w.plan = null; W.render(w); } }, 'btn-main', { 'data-k': 'go' })));
  };
  const vote = (b, v, w) => {
    const names = S().politics.runners?.map(r => r.name) || [], r = weights(v.record);
    b.append(h('div', { class: 'pv-head' }, face(v.governs.program ? { program: true } : { governs: true }, 0, 74), h('div', { class: 'grow' }, h('small', null, 'Governa'), h('b', { class: 'pv-name' }, v.governs.name), h('small', null, v.programme_of ? `dentro il programma di ${v.programme_of}, che ha vinto` : v.past[0]?.confirmed ? 'confermato dal voto' : 'in attesa del primo voto')), h('div', { class: 'pv-when' }, h('small', null, 'Prossimo voto'), h('b', null, v.next.text), h('small', null, `fra ${span(v.next.days)}`))), calendar(v));
    if (v.candidates.length > 1) b.append(h('h3', { class: 'sec' }, 'Chi si presenta'), h('p', { class: 'q-note' }, pollWords(v)), h('ul', { class: 'cards pv-run' }, v.candidates.map(c => runner(c, v, names, w)))); else b.append(h('p', { class: 'note' }, `La campagna comincia ${toWhen(v.polls_from || v.next.text)}: allora si saprà chi si presenta e che cosa dicono i sondaggi, zona per zona.`));
    if (v.areas.length) b.append(h('h3', { class: 'sec' }, 'Zona per zona'), h('ul', { class: 'rows pv-areas' }, v.areas.map(a => area(a, v, names)))); else if (v.city_reasons.length) b.append(h('h3', { class: 'sec' }, 'Di che cosa si parla'), h('p', null, `Oggi i motivi più sentiti in città sono ${v.city_reasons.slice(0, 4).map(t => t.toLowerCase()).join(', ')}. Chi li ascolta adesso trova meno rivali dopo.`));
    b.append(h('h3', { class: 'sec' }, 'Che cosa pesa su chi governa'), r.length ? h('ul', { class: 'pv-weigh' }, r.map(([n, t]) => h('li', { class: n > 0 ? 'up' : 'down' }, h('b', null, `${n > 0 ? '+' : '−'}${Math.abs(n)}`), t))) : h('p', null, 'Per ora solo l’umore di chi abita la città.'), h('p', { class: 'q-note' }, 'Sono punti d’umore, uguali in tutte le zone: uno sposta circa due voti su cento. Il resto lo fa come si vive in ogni zona.'));
    if (v.bound.length) b.append(h('h3', { class: 'sec' }, 'Che cosa è vincolato'), h('ul', { class: 'rows' }, v.bound.map(q => h('li', null, icon('lock', 21), h('div', { class: 'grow' }, h('b', null, q.text), h('small', null, `${q.by === 'elezioni' ? 'Lo hanno deciso le elezioni' : 'Lo ha deciso un referendum'}. Fino ${toWhen(q.until)}.`))))));
    standing(b, v, w);
  };
  // ---- promises
  const STATE = { open: ['', ''], kept: ['good', 'mantenuta'], broken: ['bad', 'non mantenuta'], dropped: ['warn', 'ritirata'] };
  const promises = (b, v, w) => {
    b.append(h('p', null, 'Una promessa è una cifra che la città misura. Al voto, mantenuta porta voti ovunque; non mantenuta ne toglie quasi il doppio.')); if (v.promises.length) b.append(h('ul', { class: 'cards' }, v.promises.map(q => h('li', null, h('b', null, q.text), h('div', { class: 'pv-way' }, meter(q.way * 100, 100, { invert: true, label: 'Strada fatta' }), h('small', null, `Oggi ${q.today}`)), h('div', { class: 'pv-foot' }, h('small', null, `Si partiva da ${q.start}. Si giudica ${toWhen(v.next.text)}.`), q.state !== 'open' ? h('span', { class: `tone-pill ${STATE[q.state][0]}` }, STATE[q.state][1]) : q.done ? h('span', { class: 'tone-pill good' }, 'ci siamo') : null, q.state === 'open' && app.governs && btn('Ritira', async () => { if (await W.confirm({ title: 'Ritirare la promessa?', text: `${q.text}. Qualcuno se ne ricorderà: pesa la metà di una non mantenuta.`, ok: 'Ritirala', cancel: 'Resta' })) act(w, 'drop_promise', { id: q.id }); }, '', { 'data-k': `drop-${q.id}`, 'aria-label': `Ritira: ${q.text}` })))))); else b.append(h('p', { class: 'empty' }, 'Nessuna promessa in questo mandato.'));
    if (!app.governs) return; if (!v.can_promise) return void b.append(h('p', { class: 'q-note' }, v.next.days <= 180 ? 'Mancano meno di sei mesi al voto: adesso contano i fatti.' : 'Tre promesse aperte sono il massimo: di più nessuno ci crede.'));
    const used = new Set(v.promises.map(q => METRICS_OF(q, S()))), l = v.measures.filter(m => !used.has(m.metric)); if (!l.length) return; const m = l.find(q => q.metric === w.metric) || l[0]; if (w.metric !== m.metric) { w.metric = m.metric; w.value = null; }
    const up = m.op === '>=', far = up ? Math.max(m.bold, m.serious_from) : Math.min(m.bold, m.serious_from), wide = Math.abs(far - m.serious_from), step = wide > 2000 ? 100 : wide > 400 ? 50 : wide > 120 ? 10 : 1, near = (up ? Math.ceil : Math.floor)(m.serious_from / step) * step, from = Math.max(0, Math.min(near, far)), to = Math.max(near, far) + (up ? Math.round(wide * 0.6 / step) * step : 0), top = METRICS[m.metric].unit === '%' ? Math.min(100, to) : to, value = Math.max(from, Math.min(top, w.value ?? near)), tell = h('p', { class: 'pv-choice', 'aria-live': 'polite' }), write = x => { w.value = x; tell.textContent = `${promiseText({ metric: m.metric, op: m.op, value: x })}. ${(up ? x >= far : x <= far) ? 'È una promessa coraggiosa.' : 'È una promessa seria.'}`; }; write(value);
    b.append(h('h3', { class: 'sec' }, 'Prometti qualcosa'), h('div', { class: 'form-row' }, h('label', { for: 'pv-metric' }, 'Che cosa'), h('select', { class: 'field', id: 'pv-metric', 'data-k': 'metric', onchange: e => { w.metric = e.target.value; w.value = null; W.render(w); } }, l.map(q => h('option', { value: q.metric, selected: q === m }, q.name)))), top > from ? slider({ label: up ? 'Almeno' : 'Non più di', hint: `Oggi ${m.shown}`, min: from, max: top, step, value, format: x => amount(m.metric, x), onInput: write }) : null, tell, h('p', { class: 'q-note' }, `Si può promettere fino ${toWhen(v.promise_until)}.`), h('div', { class: 'actions' }, btn('Prometti', async () => { const r = await act(w, 'make_promise', { metric: m.metric, op: m.op, value: w.value }, 'good'); if (r.ok) { w.metric = w.value = null; W.render(w); } }, 'btn-main', { 'data-k': 'promise' })));
  };
  /** Which measure a promise of the view is about. */
  const METRICS_OF = (q, s) => s.politics.promises.find(p => p.id === q.id)?.metric;

  // ---- committees
  const DONE = { met: ['good', 'accontentato'], refused: ['bad', 'deluso'], over: ['', 'sciolto'] };
  const groups = (b, v, w) => {
    b.append(h('p', null, 'Nascono da quello che si costruisce, si demolisce o manca. Chiedono una cosa sola. Il sì impegna a farla entro la scadenza; il no si paga dove abitano loro.')); if (!v.groups.length) return void b.append(h('p', { class: 'empty' }, 'Nessun comitato, per ora.'));
    b.append(h('ul', { class: 'cards' }, v.groups.map(g => h('li', { class: g.state === 'open' && !g.promised ? 'is-here' : '' }, h('div', { class: 'pv-who' }, icon('politics_group', 30), h('div', { class: 'grow' }, h('b', null, g.name), h('small', null, `Il motivo: ${g.about}. ${fmt(g.signatures)} ${one(g.signatures, 'firma', 'firme')}.`)), g.state !== 'open' ? h('span', { class: `tone-pill ${DONE[g.state][0]}` }, DONE[g.state][1]) : g.promised ? h('span', { class: 'tone-pill warn' }, 'promesso') : null),
      quote(g.asks), g.state === 'open' && h('small', null, g.promised ? `Hai detto di sì: va fatto entro ${g.until}, fra ${span(g.days)}.` : `Aspettano una risposta fino ${toWhen(g.until)}. Senza risposta vale come un no.`),
      h('div', { class: 'actions' }, g.x !== undefined && btn('Vai sul posto', e => go(e.currentTarget, g.x, g.y), '', { 'data-k': `at-${g.id}`, 'aria-label': `Vai sul posto: ${g.name}` }), app.governs && g.state === 'open' && !g.promised && [btn('Di’ di no', async () => { const many = g.policy && g.signatures > S().population * 0.08; if (await W.confirm({ title: `No al ${g.name.replace(/^C/, 'c')}?`, text: many ? 'Hanno firme abbastanza per un referendum: se rifiuti, deciderà la città fra due mesi.' : 'Dove abitano se ne ricorderanno al prossimo voto.', ok: 'Rifiuta', cancel: 'Indietro' })) act(w, 'answer_group', { id: g.id, accept: false }); }, '', { 'data-k': `no-${g.id}`, 'aria-label': `Di’ di no: ${g.name}` }), btn('Di’ di sì', () => act(w, 'answer_group', { id: g.id, accept: true }, 'good'), 'btn-main', { 'data-k': `yes-${g.id}`, 'aria-label': `Di’ di sì: ${g.name}` })])))));
  };
  // ---- referendums
  const RESULT = { called: ['warn', 'si vota'], passed: ['good', 'passato'], failed: ['bad', 'bocciato'] };
  const asked = (b, v, w) => {
    const s = S(); b.append(h('p', null, 'Una domanda alla città su una tassa, un’ordinanza o un fondo. Se passa, vale fino al prossimo voto e nessuno la può toccare.')); if (v.referendums.length) b.append(h('ul', { class: 'cards' }, v.referendums.slice().reverse().map(q => h('li', null, h('div', { class: 'pv-foot' }, h('b', { class: 'grow' }, q.text), h('span', { class: `tone-pill ${RESULT[q.state][0]}` }, RESULT[q.state][1])), q.yes !== undefined && h('div', { class: 'pv-line' }, shareBar(q.yes, q.state === 'passed' ? 'var(--ok)' : 'var(--bad)', `Sì ${Math.round(q.yes)} per cento`), h('small', { class: 'pv-ahead' }, `sì ${Math.round(q.yes)}%`)), h('small', null, `Lo ha chiesto ${q.by}. ${q.state === 'called' ? `Si vota ${toWhen(q.when)}, fra ${span(q.days)}.` : `Votato a ${q.when}.`}`))))); else b.append(h('p', { class: 'empty' }, 'Nessun referendum nell’ultimo anno.'));
    if (!app.governs) return; if (!v.can_ask) return void b.append(h('p', { class: 'q-note' }, v.next.days <= 90 ? 'Mancano meno di tre mesi al voto: decideranno le elezioni.' : 'Se ne può indire uno all’anno, uno alla volta.')); const c = w.ask ||= opening(s, 'tax:R'), cost = ballots(s);
    b.append(h('h3', { class: 'sec' }, 'Chiedi alla città'), chooser({ state: s, c, k: 'ask', change: (q, redraw) => { w.ask = q; if (redraw) W.render(w); } }), h('p', { class: 'q-note' }, `Schede, tavoli e gesso costano ${money(cost)}. Si vota fra due mesi. Chi vota guarda che cosa cambia per i suoi motivi, quanto costa e un po’ chi lo chiede.`), h('div', { class: 'actions' }, btn('Indici il referendum', async () => { const q = w.ask, r = await act(w, 'call_referendum', { kind: q.kind, key: q.key, value: q.value }, 'bell'); if (r.ok) { w.ask = null; W.render(w); } }, 'btn-main', { 'data-k': 'call' })));
  };
  const past = (b, v) => {
    const n = S().politics.night; if (!v.past.length) return void b.append(h('p', { class: 'empty' }, 'Qui non si è ancora votato.')); if (n) b.append(h('div', { class: 'actions left' }, btn('Rivedi l’ultima sera del voto', () => evening(app, { replay: true }), 'btn-sea', { 'data-k': 'replay' })));
    b.append(dataTable(['Anno', 'Ha vinto', 'Voti', 'Votanti'], v.past.map(q => [String(q.year), [q.name, q.rival ? ' (rivale)' : ''], `${Math.round(q.share)}%`, q.turnout === undefined ? '' : `${Math.round(q.turnout)}%`])));
  };
  const PARTS = { vote, promises, groups, asked, past };

  W?.define('politics', {
    title: 'Vita politica', icon: 'politics_vote', width: 640, live: 'month', help: 'politics',
    build(b, arg, w) {
      if (!S()) return; if (arg?.tab) { w.part = arg.tab; w.arg = null; } const v = look(w.part === 'promises'), off = unfitCity(S()); if (w.of !== app.city) { w.of = app.city; w.plan = w.ask = w.metric = null; w.edit = false; }
      if (!v.on) { b.append(h('p', null, off || 'Qui non si vota: chi ha fondato la città governa e basta. Con la vita politica accesa si vota ogni quattro anni, e intanto nascono comitati, promesse e referendum.')); if (v.past?.length) b.append(h('h3', { class: 'sec' }, 'Com’è andata finora'), dataTable(['Anno', 'Ha vinto', 'Voti'], v.past.map(q => [String(q.year), q.name, `${Math.round(q.share)}%`]))); if (!off) b.append(app.mayor ? h('div', { class: 'actions' }, btn('Accendi la vita politica', () => act(w, 'set_politics', { on: true }, 'bell'), 'btn-main', { 'data-k': 'on' })) : h('p', { class: 'q-note' }, 'La accende chi ha fondato la città.')); return; }
      const tab = PARTS[w.part] ? w.part : (w.part = 'vote'), wait = v.groups.filter(g => g.state === 'open' && !g.promised).length, tabs = h('div', { class: 'tabs pv-tabs', role: 'tablist', 'aria-label': 'Vita politica' }, TABS.map(([id, t]) => h('button', { type: 'button', role: 'tab', 'data-k': `tab-${id}`, 'aria-selected': String(id === tab), tabIndex: id === tab ? 0 : -1, onclick: () => { w.part = id; W.render(w); w.body.scrollTop = 0; w.body.querySelector(`[data-k=tab-${id}]`)?.focus({ preventScroll: true }); } }, t, id === 'groups' && wait > 0 && h('span', { class: 'pv-dot', 'aria-label': `${wait} in attesa` }, String(wait)))));
      tabs.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const k = TABS.findIndex(([id]) => id === w.part); tabs.children[(k + d + TABS.length) % TABS.length].click(); });
      b.append(tabs); const p = h('div', { role: 'tabpanel', class: 'pv' }); p.append = (...k) => { for (const c of k.flat(Infinity)) if (c != null && c !== false) p.appendChild(c.nodeType ? c : document.createTextNode(c)); }; PARTS[tab](p, v, w); b.append(p); requestAnimationFrame(() => { const e = tabs.querySelector('[aria-selected=true]'); if (tabs.scrollWidth > tabs.clientWidth && e) tabs.scrollLeft = e.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - e.offsetWidth) / 2; });
    },
  });

  /** Something has been counted, or somebody has put his name down: told once, when it happens here. */
  const watch = () => {
    const p = S()?.politics; if (!p) { seen = race = heard = null; return; } const n = p.night?.day ?? null, r = p.runners?.length ? p.next : null, q = (p.questions || []).filter(x => x.state !== 'called').at(-1)?.id ?? null;
    if (n !== seen) { seen = n; if (n !== null && p.on) { const busy = app.visiting || W.modal || app.input?.pending || app.tool && app.tool.id !== 'query' || S().disasters?.length || app.stage; app.audio.play('bell'); if (busy) app.toast({ slot: 'vote', text: 'I seggi hanno chiuso: comincia lo spoglio.', tone: 'info', action: 'Guarda', onAction: () => evening(app), ms: 20000 }); else evening(app); } }
    if (r !== race) { race = r; if (r !== null && p.runners.some(x => x.now)) { const l = p.runners.filter(x => !x.now).map(x => x.name); app.toast({ slot: 'race', text: `Comincia la campagna: ${l.length === 1 ? `si presenta ${l[0]}` : `si presentano ${l.slice(0, -1).join(', ')} e ${l.at(-1)}`}.`, tone: 'info', action: 'Leggi', onAction: () => W.show('politics', { tab: 'vote' }), ms: 14000 }); } }
    if (q !== heard) { heard = q; const x = p.questions?.find(y => y.id === q); if (x) app.toast({ slot: 'asked', text: `Referendum ${x.state === 'passed' ? 'passato' : 'bocciato'}, sì al ${Math.round(x.yes)}%. ${choiceText({ op: 'is', ...x })}.`, tone: x.state === 'passed' ? 'good' : 'info', action: 'Leggi', onAction: () => W.show('politics', { tab: 'asked' }), ms: 12000 }); }
  };
  /** Once in a term, two years before the vote. */
  const half = () => { const p = S()?.politics; if (!p?.on || S().population < FEWEST || S().challenge || app.visiting || p.next - S().totalDays > HALF || p.next - S().totalDays <= HALF - HALF_FOR) return; const key = `mid-${app.city}-${p.next}`; if (once.has(key)) return; const q = midTerm(look(), app.governs); if (q) app.hud.later({ key: 'mid', text: q.text, tone: 'info', ms: 14000, action: q.action, onAction: () => W.show('politics', { tab: 'promises' }), onShow: () => once.add(key) }); };
  const calm = () => { const p = S()?.politics; seen = p?.night?.day ?? null; race = p?.runners?.length ? p.next : null; heard = (p?.questions || []).filter(x => x.state !== 'called').at(-1)?.id ?? null; };
  const owner = () => {
    const s = S(), p = s?.politics, why = s && unfitCity(s), send = async (input, el) => { const r = await app.act('set_politics', input, { cue: 'paper' }); if (!r.ok) el.checked = !el.checked; const w = W.open.get('clock'); if (w) W.render(w); };
    return [h('h3', { class: 'sec' }, 'Vita politica'), toggle({ label: 'Si vota ogni quattro anni', desc: why || (p?.on ? 'Se la spegni governi di nuovo tu e nessuna scelta resta vincolata.' : 'Candidati, sondaggi, promesse, comitati e referendum.'), value: !!p?.on, disabled: !!why, onChange: async (v, el) => { if (!v && !(await W.confirm({ title: 'Spegnere la vita politica?', text: 'Promesse, comitati e campagna in corso si perdono. Quello che è già stato votato resta scritto.', ok: 'Spegni', cancel: 'Lascia accesa' }))) { el.checked = true; return; } send({ on: v }, el); } }), p?.on && toggle({ label: 'Anche i programmi possono candidarsi', desc: 'Se uno vince governa la città con la sua chiave, finché non cambi idea.', value: !!p.programs, onChange: (v, el) => send({ programs: v }, el) })];
  };

  return {
    menu: [{ group: 'La gente e i numeri', id: 'politics', title: 'Vita politica', icon: 'politics_vote', when: () => !S()?.challenge, badge: () => { const p = S()?.politics; return p?.on && app.governs ? (p.groups || []).filter(g => g.state === 'open' && !g.yes).length : 0; } }],
    guests: ['politics'], keys: { 'shift+KeyP': () => W.toggle('politics') },
    founding, options,
    settings: () => (app.mayor && !S()?.challenge ? owner() : null),
    city(g) { if (!g) { app.hud.addPin('politics', null); return calm(); } calm(); app.off?.push(g.on('month', () => setTimeout(() => { watch(); half(); }, 0)), g.on('news', () => setTimeout(watch, 0))); app.hud.addPin('politics', () => { const p = g.state.politics; if (!p?.on || g.state.challenge || !(p.groups?.length || p.runners?.length)) return null; const r = reminder(view(g, { guest: !!app.visiting, me: mine() }), app.governs && !app.visiting); return r && { ...r, act: () => W.show('politics', { tab: r.tab }) }; }); },
  };
}
