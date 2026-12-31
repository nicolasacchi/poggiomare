// F - Protezione civile: the row of «La cura della città» (docs/VITA2.md, 6) and the line «I tempi» of the accounts. install(app) gives back the doors of the feature, as in index.js; row(app) what the window puts in its row, see care.js.
import { share } from '../../core/sim/util.js';
import './wear.css';
import { h, btn, fmt, fmt1, money, slider, segmented, isPhone } from '../dom.js';
import { report, guardPrice, snowDays, freeHomes, PHASE_NAME, MEASURE } from '../../core/life/times.js';
import { nearBy } from '../../core/life/wear.js';
import { defOf } from '../../core/sim/shared.js';

const months = n => (n === 1 ? 'un mese' : `${n} mesi`), days = n => (n === 1 ? 'un giorno' : `${n} giorni`), plural = (n, a, b) => `${fmt(n)} ${n === 1 ? a : b}`;
/** Pure: the line on top of the accounts. */
export function sayTimes(R) { const p = R.prices >= .5 ? ` Prezzi +${fmt1(R.prices)}%.` : ''; if (!R.felt) return `Il paese è ancora piccolo: gli alti e bassi degli affari qui si sentono poco.${p}`; return `${R.name}${R.months > 0 ? `, da ${months(R.months)}` : ''}. ${{ up: 'Gli affari riprendono.', boom: 'Gli affari corrono: è il momento di mettere da parte qualcosa.', slow: 'Gli affari rallentano.', down: 'Gli affari vanno male e le entrate scendono: di solito passa in un anno o due.' }[R.phase]}${p}`; }
/** Pure: what being ready is worth, on figures of the simulation: [text]. */
export function worthOf(prep) {
  const at = snowDays(60, prep), bare = snowDays(60, 0), k = Math.min(1, prep / 100), l = [`Con sessanta centimetri di neve le strade restano lente ${days(at)}${bare > at ? ` invece di ${bare}` : ''}.`]; if (prep >= 1) l.push(`Terremoti, incendi e mareggiate fanno danni minori: fino al ${fmt(25 * k)}% in meno.`, `In un’epidemia ci sono ${fmt(25 * k)} letti in più ogni cento, e i vaccini arrivano ${3 * k >= 1 ? `${months(Math.round(3 * k))} prima` : 'un poco prima'}.`);
  l.push(prep > 30 ? 'Gli avvisi arrivano con più anticipo.' : 'Sopra 30 gli avvisi arrivano con più anticipo.'); const up = 2 * Math.min(1, Math.max(0, (prep - 50) / 35)); l.push(up > .05 ? `Sapere che c’è qualcuno pronto vale ${fmt1(up)} punti di gradimento, e di più dopo ogni emergenza superata bene.` : 'Sopra 50 la gente dorme più tranquilla, e il gradimento sale.'); return l;
}
/** Pure: the row in one sentence. */
export function sayGuard(R) { const b = R.blow; if (b) return b.announced ? `${b.name}: ${{ epidemic: 'per ora è altrove, ma si avvicina.', drought: 'non piove da settimane, i pozzi scendono.', snow: `arriva fra ${days(b.days)}.`, woods: 'basta una scintilla.' }[b.kind] || 'in arrivo.'}` : `${b.name}: ${{ epidemic: `${plural(b.ill || 0, 'malato', 'malati')}.`, drought: `da ${months(b.months || 1)}.`, snow: 'strade lente finché non sono sgombre.', woods: 'le squadre sono sul posto.', bridge: 'si gira intorno.' }[b.kind] || 'in corso.'}`; return `Città pronta per ${R.prep} su 100. ${R.prep < 25 ? 'Una nevicata o una febbre la troverebbero impreparata.' : R.prep < 55 ? 'Se la cava, con qualche affanno.' : 'Se succede qualcosa, sa che cosa fare.'}`; }

let act = () => {};
export function install(app) {
  if (!app.windows) return {}; const W = app.windows; act = async (name, input, cue = 'paper') => { const r = await app.act(name, input, { cue }); const w = W.open.get('care'); if (w) W.render(w); return r; };
  return { guests: [], accounts: () => (app.game?.state.times ? () => (app.game.state.times ? `I tempi: ${sayTimes(report(app.game))}` : '') : null) };
}
/** The last twenty years of business: height and colour say the season, and so does the text for who does not see it. */
function years(s) {
  const slot = s.times, from = s.totalDays - 7200, L = (slot.past || []).filter(p => PHASE_NAME[p.kind]), out = []; for (let i = 0; i < L.length; i++) { const a = Math.max(from, L[i].day), b = L[i + 1]?.day ?? s.totalDays; if (b > from && b > a) out.push([L[i].kind, a, b]); } if (!out.length) return null; const all = s.totalDays - out[0][1];
  return [h('h4', { class: 'sec' }, 'Gli affari, anno per anno'), h('div', { class: 't-years', role: 'img', 'aria-label': out.map(([k, a, b]) => `${PHASE_NAME[k]} ${months(Math.max(1, Math.round((b - a) / 30)))}`).join(', ') }, out.map(([k, a, b]) => h('i', { class: k, style: { width: `${100 * (b - a) / all}%` }, title: `${PHASE_NAME[k]}, ${months(Math.max(1, Math.round((b - a) / 30)))}` }))), h('p', { class: 'q-note' }, `Più alto è il gradino, meglio vanno gli affari. ${sayTimes(report({ state: s, world: { buildings: new Map() } }))}`)];
}
/** What is going on, only while it is: figures, what has been chosen, and the way to change it. */
function blowNow(app, R) {
  const g = app.game, s = g.state, b = R.blow, guest = app.visiting; if (!b) return null; const go = b.at && btn('Vedi il luogo', () => { app.jump(b.at.x, b.at.y); if (isPhone()) app.windows.close('care'); }, 'btn-link', { 'data-k': 't-go' });
  return h('div', { class: 't-blow' }, h('h4', null, b.name), h('p', null, b.announced ? sayGuard(R).replace(/^[^:]*: /, '').replace(/^./, c => c.toUpperCase()) : b.kind === 'epidemic' ? `${plural(b.ill, 'persona malata', 'persone malate')}${b.beds !== undefined ? `, ${fmt(b.beds)} letti per loro` : ''}${b.dead ? `. ${b.dead === 1 ? 'Una persona non ce l’ha fatta' : `${fmt(b.dead)} persone non ce l’hanno fatta`}` : ''}.` : b.kind === 'drought' ? `Dura da ${months(b.months || 1)}. ${s.water.shortage > .01 ? `Oggi manca ${share(100 * s.water.shortage)} dell’acqua.` : 'L’acqua per ora basta.'}` : b.kind === 'snow' ? `${b.cm} centimetri: le strade sono lente finché non sono sgombre.` : b.kind === 'woods' ? 'Le squadre dei pompieri sono sul posto.' : 'Chi passava di lì gira intorno.'), go,
    !guest && b.kind === 'epidemic' && !b.announced && [segmented({ label: 'Che cosa si fa', options: Object.entries({ chiudi: 'Chiudere', proteggi: 'Proteggere', niente: 'Niente' }).map(([k, t]) => [k, t, (b.change ?? 0) > 0 && b.act !== k]), value: b.act ?? 'niente', onChange: v => act('set_protection', { measure: v }) }), h('p', { class: 'q-note' }, `${MEASURE[b.act ?? 'niente'].name}. ${b.change > 0 ? `Si può cambiare fra ${days(b.change)}.` : 'Si può cambiare una volta al mese.'}`)]);
}
export function row(app) {
  const g = app.game, s = g.state, slot = s.times; if (!slot) return null; const R = report(g), guest = app.visiting, H = R.ceiling, N = s.population;
  const missing = [H.halls ? null : 'una Sala della protezione civile', H.reach >= .6 ? null : 'Case di quartiere vicino alle abitazioni'].filter(Boolean), cap = v => `${money(guardPrice(v, N))} l’anno. ${v > H.most ? `Senza ${missing.join(' e ')} la preparazione si ferma a ${H.most}.` : v < R.prep - 1 ? `Scende piano da ${R.prep} a ${v}.` : v > R.prep + 1 ? `Sale piano da ${R.prep} a ${v}: circa ${months(Math.ceil((v - R.prep) / 1.6))}.` : 'La preparazione resta com’è.'}`;
  const pay = h('p', { class: 'q-note' }, guest ? '' : cap(slot.ready)), shut = R.closing && g.world.buildings.get(R.closing.id), free = R.guests ? freeHomes(g.world).n : 0;
  return {
    cost: guest ? 0 : R.cost, says: sayGuard(R),
    body: [blowNow(app, R), !guest && slider({ label: 'Fondo della protezione civile', min: 0, max: 100, step: 5, value: slot.ready, format: v => `${v} su 100`, onInput: v => { pay.textContent = cap(v); }, onChange: v => act('set_protection', { level: v }, 'coin') }), pay, h('ul', { class: 'w-kinds' }, h('li', null, h('span', null, 'Preparazione'), h('div', { class: 'meter', role: 'meter', 'aria-label': 'Preparazione', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': R.prep }, h('i', { style: { width: Math.max(3, R.prep) + '%' } })), h('small', null, `${R.prep} su 100`, h('br'), R.prep > H.most ? `scende verso ${H.most}` : `può arrivare a ${H.most}`)))],
    details: () => [
      h('h4', { class: 'sec' }, 'Che cosa vale essere pronti'), h('ul', { class: 't-spare' }, worthOf(R.prep).map(t => h('li', null, t))), !guest && missing.length > 0 && h('div', { class: 'actions left' }, !H.halls && btn('Costruisci la sala', () => app.go({ tool: 'b_f_hall' }), '', { 'data-k': 't-hall' }), H.reach < .6 && btn('Costruisci una casa di quartiere', () => app.go({ tool: 'b_f_shelter' }), '', { 'data-k': 't-shelter' })),
      R.guests && [h('h4', { class: 'sec' }, 'Chi è arrivato'), h('p', null, `Di ${plural(R.guests.came, 'persona arrivata', 'persone arrivate')} da fuori, ${fmt(R.guests.left)} cercano ancora casa. In città ${free === 1 ? 'c’è un posto libero' : `ci sono ${fmt(free)} posti liberi`}.`)],
      shut && [h('h4', { class: 'sec' }, 'Una fabbrica in bilico'), h('p', null, `${defOf(shut.type)?.name}, in ${nearBy(g.world, shut.x, shut.y)}: ${plural(Math.round(shut.people || 0), 'posto', 'posti')}. Chiude fra ${days(Math.max(1, R.closing.days))}, a meno che la domanda del suo settore non torni alta.`), btn('Vai', () => app.jump(shut.x, shut.y), 'btn-link', { 'data-k': 't-shut' })],
      N >= 1200 && years(s), past(s),
    ],
  };
}
const TOLD = { epidemic: 'Epidemia', drought: 'Siccità', snow: 'Grande nevicata', woods: 'Fuoco nei boschi', bridge: 'Ponte caduto', arrivals: 'Arrivi da fuori', closing: 'Una fabbrica ha chiuso' };
function past(s) {
  const l = (s.times.past || []).filter(p => TOLD[p.kind]).slice(-8).reverse(); if (!l.length) return null; const year = d => Math.floor((s.year * 360 + s.month * 30 + s.day - 1 + d - s.totalDays) / 360), how = p => ({ epidemic: p.figure ? plural(p.figure, 'vittima', 'vittime') : 'nessuna vittima', drought: p.figure > 3 ? `mancava ${share(p.figure)} dell’acqua` : 'l’acqua è bastata', snow: `strade lente per ${days(p.figure || 1)}`, woods: p.figure ? 'il fuoco è arrivato' : 'il fuoco non è partito', arrivals: `${fmt(p.figure || 0)} hanno trovato casa`, closing: plural(p.figure || 0, 'posto in meno', 'posti in meno') }[p.kind]);
  return [h('h4', { class: 'sec' }, 'Che cosa è successo'), h('ul', { class: 'rows' }, l.map(p => h('li', null, h('div', { class: 'grow' }, h('b', null, `${TOLD[p.kind]}, ${year(p.day)}`), how(p) && h('small', null, how(p))))))];
}
