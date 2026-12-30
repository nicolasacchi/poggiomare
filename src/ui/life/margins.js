// G - Casa e cura: the row of «La cura della città» (docs/VITA2.md, 6). install(app) gives back the doors of the feature, as in index.js; row(app) what the window puts in its row, see care.js.
import { h, fmt, money, btn } from '../dom.js';
import { icon } from '../icons.js';
import { G, aidCost, placesOf, perThousand, mourned, gyms } from '../../core/life/margins.js';
import { keyOf } from '../../core/life/squares.js';
import { buildingDef } from '../../core/catalog.js';
import { capacityOf } from '../../core/sim/shared.js';
import { levels, line, lines, first, goTo, Asked } from './gente-parts.js';

const AID = [['minimo', 'Minimo', 'Un pasto e una coperta. Nessuno sfratto si ferma.'], ['normale', 'Normale', 'Ferma uno sfratto su tre.'], ['largo', 'Largo', 'Ferma due sfratti su tre, e chi ha perso la casa ne ritrova una prima.']];
/** Pure: «quattro bambini su dieci», «tutti i bambini». */
export const outOfTen = (v, one, all) => { const n = Math.round(v * 10); return n >= 10 ? all : n <= 0 ? (v > .005 ? `meno di un ${one} su dieci` : 'nessuno') : `${n === 1 ? `un ${one}` : `${fmt(n)} ${one.replace(/o$/, 'i').replace(/a$/, 'e')}`} su dieci`; };
const people = n => (Math.round(n) === 1 ? 'Una persona' : `${fmt(n)} persone`);
/** Pure: the line that is always in sight. */
export function says(s) {
  const m = s.margins, q = m.sum; if (!q) return 'I conti di questa riga arrivano alla fine del mese.'; const n = Math.round(m.street || 0); if (mourned(s)) return 'Il camposanto non ha più posto: chi muore riposa nei paesi vicini.';
  if (n < 1) return q.strain > .08 ? `Tutti hanno un tetto, ma per ${Math.round(q.strain * 100)} persone su cento l’affitto è troppo.` : 'Tutti hanno un tetto sopra la testa.'; const out = Math.round(q.out || 0), inn = Math.min(n, m.beds || 0);
  return `${people(n)} senza casa${inn && out ? `: ${fmt(inn)} alla locanda, ${fmt(out)} fuori.` : inn ? ', e tutte hanno un letto.' : gyms(s) ? ': la notte dormono quasi tutte nelle palestre.' : '.'}`;
}
let told = null;
export function install(app) {
  if (!app.windows) return {}; const W = app.windows, S = () => app.game.state, seen = () => { for (const id of ['care', 'query']) { const w = W.open.get(id); if (w) W.again(w); } }; told = new Asked(app, 'margins', seen); let place = null;
  return {
    city: g => { told.stale(); if (g) app.off.push(g.on('matter', () => told.stale())); },
    /** A home in «Ispezione»: what the people of these streets can spend, never of one house who lives in it. */
    inspect(x, y) {
      const s = S(), m = s.margins, w = app.game.world, b = w.buildingAt(x, y), d = b && buildingDef(b.type); if (!m || !d || b.abandoned || b.shut) return null;
      if (d.social) { const room = Math.max(0, capacityOf(b) - Math.round(b.people || 0)), q = m.sum?.homes; return h('section', { class: 'g-in' }, h('h3', null, icon('key', 21), 'Casa comunale'), h('p', null, `${people(b.people || 0)}, ${room === 1 ? 'un posto libero' : `${fmt(room)} posti liberi`}.${q?.asked ? ` In lista d’attesa in tutta la città: ${fmt(q.asked)}.` : ' Nessuno in lista d’attesa.'}`), !b.powered && h('p', { class: 'note bad' }, 'Senza corrente nessuno ci resta a lungo.')); }
      if (!(b.people > 0) || !(d.housing || d.grow?.[0] === 'R' || d.sector === 'R') || app.visiting || s.population < 1000) return null; const key = keyOf(w, x, y); if (place?.input.square !== key) place = new Asked(app, 'margins', seen, { square: key }); const q = place.get(); if (!q?.people) return null;
      return h('section', { class: 'g-in' }, h('h3', null, icon('purse', 21), 'Redditi in queste vie'), share(q), h('p', null, rentWords(q), q.rents_agreed_until && ` C’è un patto sugli affitti fino al ${q.rents_agreed_until}.`), q.course && h('p', null, courseWords(q)));
    },
  };
}
/** Pure: for how many the rent is too much, which is what the city counts. The share of the pay is said once, by the house itself: that of who has little is of a smaller home, and beside the other looked like a mistake. */
export const rentWords = q => { const n = q.rent_too_heavy; return n > 0 ? q.rent_percent_of_low_income > 100 ? `Chi ha poco qui non riesce a pagare l’affitto: ${n === 1 ? 'una persona' : `${fmt(n)} persone`} su ${fmt(q.people)}.` : `Per ${n === 1 ? 'una persona' : `${fmt(n)} persone`} su ${fmt(q.people)} l’affitto è troppo: ${n === 1 ? 'rischia' : 'rischiano'} la casa.` : 'Qui nessuno rischia la casa per l’affitto.'; };
/** Pure: where these streets are going. They may be worth less and less with every home full: nobody is leaving then. */
export const courseWords = q => (q.course !== 'si svuota' ? 'Il quartiere è sempre più caro.' : q.empty_buildings ? 'Il quartiere si svuota.' : 'Queste vie valgono sempre meno.');
/** Three parts of a bar, told in words as well. */
const share = q => { const P = [q.low_percent, q.middle_percent, q.high_percent], text = `Con poco ${P[0]}%, vie di mezzo ${P[1]}%, con tanto ${P[2]}%`; return [h('div', { class: 'g-share', role: 'img', 'aria-label': text }, P.map((v, k) => v > 0 && h('i', { class: `p${k}`, style: { width: `${v}%` } }))), h('p', { class: 'q-note' }, `${text}.`)]; };

export function row(app) {
  const s = app.game.state, m = s.margins; if (!m) return null; const W = app.windows, q = m.sum || {}, pop = s.population, cost = s.budget.current.expense.margins ?? aidCost(m.aid, pop);
  const pick = async aid => { const r = await app.act('set_margins', { aid }, { cue: 'coin' }); if (r.ok) told?.stale(); W.refresh('care'); };
  return {
    cost, says: says(s),
    body: h('div', null, levels({ label: 'Quanto aiutare', value: m.aid, onPick: pick, options: AID.map(([id, label, text]) => ({ id, label, text, price: aidCost(id, pop) })) }), lines(helped(app, s, m, q))),
    details: () => details(app, s, m, q),
  };
}
/** Four things, each with the building that helps. */
function helped(app, s, m, q) {
  const w = app.game.world, count = t => { let n = 0; for (const b of w.buildings.values()) if (b.type === t && !b.shut) n++; return n; }, homes = q.homes || { free: 0, asked: 0 }, own = q.own || 0, hard = perThousand(s) > 1, graves = count('s_cemetery'), low = s.population > 3000, v = q.nursery || 0, e = q.elders || 0;
  return [
    line(app, { pic: 'bed', title: 'Senza casa', tone: hard && 'bad', text: Math.round(m.street || 0) < 1 ? 'Nessuno.' : `${people(m.street)}, ${m.beds > 0 ? `${fmt(m.beds)} con` : 'senza'} un letto alla locanda.${m.winter ? ' D’inverno si aprono le palestre.' : ''}`, tool: (q.out || 0) > 8 && 'b_s_hostel' }),
    line(app, { pic: 'key', title: 'Case comunali', text: `${own ? `${people(own)}, ${fmt(homes.free)} posti liberi` : 'Ancora nessuna'}${homes.asked ? `, ${fmt(homes.asked)} in attesa` : ''}.${own > 200 && q.mixed < .5 ? ' Sono tutte insieme: mescolate alle altre la scuola va meglio.' : ''}`, tool: homes.asked > homes.free + 20 && first(app, s.population > 8000 ? 'b_h_block' : 'b_h_court', 'b_h_court'), label: 'Costruisci' }),
    line(app, { pic: 'pram', title: 'Nido e anziani', tone: low && v < .3 && 'bad', text: `C’è posto al nido per ${outOfTen(v, 'bambino', 'tutti i bambini')}; una mano a ${outOfTen(e, 'anziano', 'tutti gli anziani')}.`, tool: v < .9 ? 'b_s_nursery' : e < .9 && first(app, 'b_s_elders', 'b_s_daycentre') }),
    line(app, { pic: 'cypress', title: 'Camposanto', tone: mourned(s) && 'bad', text: !graves ? (low ? 'Non c’è: chi muore riposa nei paesi vicini.' : 'Non serve ancora: ci pensano i paesi vicini.') : m.away ? 'Non ha più posto.' : q.left >= 99 ? 'I posti bastano: si liberano prima di finire.' : `Al ritmo di oggi restano ${q.left === 1 ? 'un anno' : `${fmt(q.left)} anni`}.`, tool: low && (!graves || m.away || q.left < 8) && 'b_s_cemetery' }),
  ];
}
function details(app, s, m, q) {
  const d = told?.get(), w = app.game.world, spot = key => { const [a, b] = key.split('_').map(Number); return { x: a * 16 + w.ox + 8, y: b * 16 + w.oy + 8 }; }, sign = k => { const p = spot(k), i = Math.max(w.x0, Math.min(w.x1 - 1, p.x)), j = Math.max(w.y0, Math.min(w.y1 - 1, p.y)); return { x: i, y: j }; }, by = new Map((d?.squares || []).map(a => [a.square, a]));
  const quarter = (k, pic, title) => { const p = sign(k), a = by.get(k); return line(app, { pic, title, text: a ? `${people(a.people)}${a.rent_too_heavy ? `, per ${fmt(a.rent_too_heavy)} l’affitto è troppo` : ''}${a.empty_buildings ? `, ${a.empty_buildings === 1 ? 'un edificio vuoto' : `${fmt(a.empty_buildings)} edifici vuoti`} su ${fmt(a.of)}` : ''}.` : 'Poche persone.', more: goTo(app, `go-${k}`, p.x, p.y, title) }); };
  const L = d ? [...d.growing_dear.map(k => quarter(k, 'raise', 'Sempre più caro')), ...d.emptying.map(k => quarter(k, 'lower', by.get(k) && !by.get(k).empty_buildings ? 'Vale sempre meno' : 'Si svuota')), ...d.agreements.map(a => { const p = sign(a.square); return line(app, { pic: 'purse', title: 'Patto sugli affitti', text: `Fino al ${a.until}.`, more: goTo(app, `pact-${a.square}`, p.x, p.y, 'Patto sugli affitti') }); })] : [];
  const good = ((q.nursery || 0) + (q.elders || 0)) / 2, rents = s.budget.current.income.rents || 0;
  return h('div', { class: 'g-more' }, h('h4', null, 'Quartieri che cambiano'), !d ? h('p', { class: 'empty', role: 'status' }, 'Un momento…') : L.length ? lines(L) : h('p', { class: 'q-note' }, 'Nessuno corre troppo e nessuno si svuota.'),
    h('h4', null, 'Che cosa dà'), h('p', { class: 'q-note' }, `Nidi e cura degli anziani valgono oggi ${(G.thanks * good * 100).toFixed(1).replace('.', ',')} punti di gradimento su ${(G.thanks * 100).toFixed(1).replace('.', ',')}, più gente al lavoro e più famiglie che arrivano. Le case comunali rendono ${money(rents)} l’anno di affitti.`),
    h('p', { class: 'q-note' }, `Per ${Math.round((q.strain || 0) * 100)} persone su cento l’affitto è più della metà di quello che hanno.`, q.left !== undefined && ` Al camposanto i posti si tengono ${m.turn} anni.`), h('div', { class: 'actions left' }, btn('Guarda i redditi sulla mappa', () => app.map('incomes'), 'btn-sea', { 'data-k': 'map' })));
}
