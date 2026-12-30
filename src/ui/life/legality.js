// H - Regole e controlli: the row of «La cura della città» (docs/VITA2.md, 6). install(app) gives back the doors of the feature, as in index.js; row(app) what the window puts in its row, see care.js.
// What only an office may read (bad works, which shops pay, accepted favours) is not in the page: it is asked with the command legality, which knows who asks, and kept in `told` for the month.
import { h, fmt, money, btn, toggle, segmented } from '../dom.js';
import { icon } from '../icons.js';
import { H, yearly, opening, doubt, TENDERS } from '../../core/life/legality.js';
import { buildingDef } from '../../core/catalog.js';
import { town } from '../../render/life/margins-tint.js';
import { levels, line, lines, goTo, Asked } from './gente-parts.js';
import { HOW } from './tender.js';

const LEVEL = [['leggeri', 'Leggeri', 'Si guarda poco: chi vuole fare il furbo ha spazio.'], ['normali', 'Normali', 'Si visitano i cantieri e si contano le case nuove.'], ['fitti', 'Fitti', 'Si guarda dappertutto: pochi lavori fatti male, poche case senza licenza, più tasse pagate.']];
const off = how => Math.round(Math.abs(1 - H.tender[how].price) * 100), WAY = { ribasso: `Vince chi costa meno: ${off('ribasso')} su cento in meno, ma più spesso in ritardo o fatto male.`, equa: 'Si guardano prezzo e lavoro: è il prezzo di listino.', rapida: `Si sceglie subito: costa ${off('rapida')} su cento in più e apre senza aspettare.` };
const nameOf = b => buildingDef(b?.type)?.name || 'Un edificio', houses = n => (n === 1 ? 'Una casa' : `${fmt(n)} case`);
/** Pure: the line that is always in sight; the same for whoever looks. */
export function says(s) {
  const L = s.legality, q = L.sum || {}, l = []; const late = (L.open || []).filter(o => o.late).length, n = q.houses || 0; if (n) l.push(`${houses(n)} senza licenza${q.slopes ? `, ${fmt(q.slopes)} su un pendio` : ''}.`); if (q.grip > .12) l.push('Ci sono botteghe che pagano chi le ricatta.'); if (doubt(s) > .1) l.push('La gente non ha ancora dimenticato un vecchio favore.');
  if (late) l.push(late === 1 ? 'Un cantiere è in ritardo.' : `${fmt(late)} cantieri sono in ritardo.`); return l.slice(0, 2).join(' ') || (L.open?.length ? `${L.open.length === 1 ? 'Un cantiere aperto' : `${fmt(L.open.length)} cantieri aperti`}, tutto in regola.` : 'Tutto in regola, per quello che si vede.');
}
let told = null;
export function install(app) {
  if (!app.windows) return {}; const W = app.windows, paint = d => { town.grip = d?.blackmail?.squares ? Object.fromEntries(d.blackmail.squares.map(q => [q.square, q.percent])) : null; if (app.overlay === 'legality') { app.view?.setOverlay('legality'); app.hud.showLegend('legality'); } };
  told = new Asked(app, 'legality', d => { paint(d); const w = W.open.get('care'); if (w) W.again(w); }); const map = () => { if (app.overlay === 'legality' && app.game?.state.legality) told.get(); }; app.on('overlay', map);
  return { city: g => { town.grip = null; told.stale(); if (g) app.off.push(g.on('month', map), g.on('matter', () => told.stale()), g.on('people', () => { if (told.moved()) { paint(null); map(); } })); }, // an office given or taken changes what may be read
    inspect(x, y) {
      const s = app.game.state, b = app.game.world.buildingAt(x, y); if (!s.legality || !b || !b.shut && !b.illegal) return null; if (b.shut) { const o = s.legality.open?.find(q => q.id === b.id); return h('section', { class: 'g-in' }, h('h3', null, icon('crane', 21), 'Cantiere'), h('p', null, `Si apre ${opening(s, b.shut)}${o?.late ? ', in ritardo' : ''}. Fino ad allora non serve nessuno e non costa gestione.`)); }
      return h('section', { class: 'g-in' }, h('h3', null, icon('raw', 21), 'Senza licenza'), h('p', null, b.slope ? 'È su un pendio: quando piove forte può franare.' : 'Nessuno ha dato il permesso di costruire qui.', ' Non paga tasse e non cresce finché non è in regola.'));
    } };
}
export function row(app) {
  const s = app.game.state, L = s.legality; if (!L) return null; const W = app.windows, pop = s.population, cost = s.budget.current.expense.legality ?? yearly(L, pop), set = async (input, cue = 'paper') => { const r = await app.act('set_legality', input, { cue }); if (r.ok) told?.stale(); W.refresh('care'); return r; };
  const extra = v => `${money(v * pop / 1000)} l’anno`, big = pop >= H.town;
  return {
    cost, says: says(s),
    body: h('div', null, levels({ label: 'Quanto controllare', value: L.controls, onPick: controls => set({ controls }, 'coin'), options: LEVEL.map(([id, label, text]) => ({ id, label, text, price: yearly({ controls: id }, pop) })) }),
      h('div', { class: 'g-ways' }, segmented({ label: 'I lavori grandi si danno', value: L.tender, options: TENDERS.map(id => [id, HOW[id]]), onChange: tender => set({ tender }) }), h('p', { class: 'q-note' }, big ? WAY[L.tender] : `${WAY[L.tender]} Comincia dai ${fmt(H.town)} abitanti.`)), lines(watched(app, s, L))),
    details: () => details(app, s, L, set, extra),
  };
}
function watched(app, s, L) {
  const w = app.game.world, q = L.sum || {}, open = (L.open || []).map(o => ({ ...o, b: w.buildings.get(o.id) })).filter(o => o.b), next = open.slice().sort((a, b) => a.until - b.until)[0], d = told?.get(), bad = d?.badly_done, spoilt = bad?.length && w.buildings.get(bad[0].building), n = q.houses || 0, g = q.grip || 0;
  return [
    line(app, { pic: 'crane', title: 'Lavori in corso', text: !next ? 'Nessuno.' : `${nameOf(next.b)} si apre ${opening(s, next.until)}${next.late ? ', in ritardo' : ''}.${open.length > 1 ? ` Con ${open.length === 2 ? 'un altro cantiere' : `altri ${fmt(open.length - 1)}`}.` : ''}`, more: next && goTo(app, 'go-open', next.b.x, next.b.y, nameOf(next.b)) }),
    bad !== undefined && line(app, { pic: 'pick', title: 'Lavori fatti male', tone: bad.length && 'bad', text: bad.length ? `${bad.length === 1 ? 'Uno trovato' : `${fmt(bad.length)} trovati`}: ${bad[0].name}, ripararlo costa ${money(bad[0].repair_cost)}. La domanda arriva sulla scrivania.` : 'Nessuno, fra quelli controllati.', more: bad.length && spoilt && goTo(app, 'go-bad', spoilt.x, spoilt.y, bad[0].name) }),
    line(app, { pic: 'raw', title: 'Case senza licenza', tone: n >= 10 && 'bad', text: n ? `${houses(n)}${q.slopes ? `, ${fmt(q.slopes)} su un pendio` : ''}. Nascono dove le case mancano o costano troppo.` : 'Nessuna.', tool: n >= 5 && 'z_rl', label: 'Fai posto alle case' }),
    line(app, { pic: 'shutter', title: 'Botteghe sotto ricatto', tone: g > .2 && 'bad', text: g < .03 ? 'Quasi nessuna.' : `Chi paga dichiara meno: mancano ${money(q.leak)} di tasse in un anno.`, tool: g > .1 && 'b_c_market' }),
  ];
}
function details(app, s, L, set, extra) {
  const d = told?.get(), q = L.sum || {}, k = q.k ?? 0, more = Math.max(0, Math.min(1, (k - H.even) / H.span)), f = d?.favours;
  return h('div', { class: 'g-more' }, toggle({ label: 'Proteggi chi denuncia', desc: `${extra(H.safe.cost)}. Il nome non lo saprà nessuno: si scopre di più.`, value: L.safe, onChange: safe => set({ safe }) }), toggle({ label: 'Conti dei cantieri aperti', desc: `${extra(H.books.cost)}. Tutti possono leggere quali lavori sono stati fatti male.`, value: L.books, onChange: books => set({ books }) }),
    h('h4', null, 'Che cosa dà'), h('p', { class: 'q-note' }, `Oggi si vede il ${Math.round(k * 100)}% di quello che non va. ${more > 0 ? `Vale ${(H.thanks * more * 100).toFixed(1).replace('.', ',')} punti di gradimento e il ${(H.paid * more * 100).toFixed(1).replace('.', ',')}% di tasse in più: chi sa che si controlla, paga.` : 'Con controlli più fitti, protezione e conti aperti la gente si fida di più e paga più volentieri.'}`),
    doubt(s) > 0 && h('p', { class: 'note warn' }, `Dopo quel favore venuto a galla la fiducia è più bassa del ${Math.round(doubt(s) * 100)}%: passa da sola.`), f?.length > 0 && [h('h4', null, 'Favori accettati'), h('p', { class: 'q-note' }, `Li leggi solo tu. ${f.length === 1 ? 'Uno' : fmt(f.length)}, per ${money(f.reduce((a, o) => a + o.gain, 0))}: possono venire fuori anche fra anni, più facilmente poco prima del voto.`)],
    h('div', { class: 'actions left' }, btn('Guarda la mappa delle regole', () => app.map('legality'), 'btn-sea', { 'data-k': 'map' })));
}
