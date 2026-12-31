// A - Centro storico: section of «Ispezione», window of the protected buildings (docs/VITA.md, 3).
import './districts.css';
import { h, btn, fmt, fmt1, money, slider, isPhone } from '../dom.js';
import { icon } from '../icons.js';
import { H, STATES, guarded, isOld, lasts, yearOf, ageOf, stateOf, careOf, upkeepOf, restoreCost, nameOf, tourismOf } from '../../core/life/heritage.js';
import { findOf } from './districts-parts.js';

const MARK = { new: 'house', old: 'heritage', worn: 'heritage', neglected: 'heritage_crack', restored: 'heritage_restore' }, TABS = [['bad', 'Da curare'], ['guard', 'Tutelati'], ['old', 'Tutti']], PAGE = 12;
const WORDS = { new: 'Non ha ancora quarant’anni.', old: 'In buono stato.', worn: 'I muri cominciano a segnarsi.', neglected: 'Trascurato: toglie valore alla strada e, prima o poi, cade.', restored: 'Restaurato da poco.' };
/** Pure: every house the care is paid for once it has begun. */
export const cared = game => { const l = []; for (const b of game.world.buildings.values()) if (b.decay !== undefined || b.guard !== undefined || isOld(game.state, b)) l.push(b); return l; };
const yearlyOf = (game, l, pct) => l.reduce((t, b) => t + careOf(game, b), 0) * pct / 100;
/** The first protection of a town, of one house or of a whole district, starts the care of all its old houses: said, with its price, before. True when it may go on. */
export async function firstCare(app) {
  const g = app.game, l = cared(g); if (g.state.heritage || !l.length) return true;
  return !!(await app.windows.confirm({ title: 'Prendersi cura delle case antiche', icon: 'heritage', text: `Da oggi il Comune paga la cura ${l.length === 1 ? 'dell’unico edificio' : `dei ${fmt(l.length)} edifici`} con più di quarant’anni: circa ${money(yearlyOf(g, l, 100))} l’anno, con il fondo pieno. Il fondo si può abbassare, ma le case si rovinano.`, ok: 'Cominciamo', cancel: 'Non ora' }));
}
export function install(app) {
  if (!app.windows) return {}; // a page without windows has nowhere to show them
  const W = app.windows, G = () => app.game, S = () => app.game.state, act = (n, i, cue = 'paper') => app.act(n, i, { cue });
  const olds = () => cared(G()), yearly = (l, pct) => yearlyOf(G(), l, pct);
  const patronOf = b => { const w = G().world, d = findOf(app, w.district?.[b.y * w.size + b.x]); return d?.rules?.historic ? d : null; };
  const mark = (look, g) => h('span', { class: `h-mark m-${look}${g && look !== 'neglected' ? ' m-guard' : ''}`, 'aria-hidden': 'true' }, icon(g && look !== 'neglected' ? 'shield' : MARK[look], 19));
  const first = () => firstCare(app);
  const protect = async (b, on) => { if (on && !(await first())) return; if (!on && !(await W.confirm({ title: 'Togliere la tutela?', icon: 'shield', text: `${nameOf(b)} potrà essere demolito o sostituito. Per sei mesi qualcuno se ne lamenterà.`, ok: 'Togli la tutela' }))) return; await act('protect_building', { building: b.id, protect: on }); };
  const restore = async b => { const cost = restoreCost(b); if (!(await W.confirm({ title: `Restaurare per ${money(cost)}?`, icon: 'heritage_restore', text: `${nameOf(b)}, del ${yearOf(S(), b)}. Torna sano e per dieci anni si vede.`, ok: 'Restaura', cancel: 'Non ora' }))) return; await act('restore_building', { building: b.id }, 'coin'); };
  const meter = d => h('div', { class: 'meter ' + (d >= H.neglected ? 't-bad' : d >= 25 ? 't-mid' : 't-ok'), role: 'meter', 'aria-label': 'Rovina', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(d) }, h('i', { style: { width: Math.max(2, d) + '%' } }));

  const row = b => { const s = S(), look = stateOf(s, b), g = guarded(G(), b); return h('li', null, mark(look, g), h('div', { class: 'grow' }, h('b', null, nameOf(b)), h('small', null, `${yearOf(s, b)}, ${STATES[look]}${g ? ', tutelato' : ''}${b.decay >= 1 ? `, rovinato al ${Math.round(b.decay)}%` : ''}`)), !app.visiting && b.decay >= H.sound && btn(money(restoreCost(b)), () => restore(b), look === 'neglected' ? 'btn-main' : '', { 'data-k': `fix-${b.id}`, 'aria-label': `Restaura ${nameOf(b)} per ${money(restoreCost(b))}` }), h('button', { type: 'button', class: 'ib', 'data-k': `go-${b.id}`, 'aria-label': `Vai: ${nameOf(b)}`, title: 'Vai', onclick: () => { app.jump(b.x, b.y); if (!isPhone()) app.query(b.x, b.y); } }, icon('eye', 21))); };
  W.define('heritage', {
    title: 'Edifici storici', icon: 'heritage', width: 500, help: 'heritage', live: 'live',
    build(b, a, w) {
      const s = S(), L = olds(), slot = s.heritage, f = slot?.f, guest = app.visiting, g = L.filter(q => guarded(G(), q)), bad = L.filter(q => q.decay >= H.neglected), tab = w.tab ||= bad.length ? 'bad' : g.length ? 'guard' : 'old';
      b.append(h('div', { class: 'stats' }, [['Più di 40 anni', fmt(L.length)], ['Tutelati', fmt(g.length)], ['Trascurati', fmt(bad.length), bad.length && 'bad'], ['Persi', fmt(f?.lost || 0), f?.lost && 'bad'], ['Visitatori in più', `${fmt1(tourismOf(s) * 100)}%`]].map(([t, v, c]) => h('div', null, h('small', null, t), h('b', { class: c ? 'tone-' + c : '' }, v)))));
      if (!slot && !guest) b.append(h('p', { class: 'lead' }, L.length ? `Qui ci sono ${fmt(L.length)} edifici con più di quarant’anni. Se li tuteli non si possono abbattere, la crescita non li sostituisce e la gente viene a vederli. In cambio vanno curati, e intorno a loro si costruisce basso.` : 'La città è ancora giovane: si tutelano gli edifici con più di quarant’anni.'));
      if (slot && !guest) { const pay = h('p', { class: 'q-note' }), say = v => { pay.textContent = `${money(yearly(L, v) * (s.commissioner ? 0.5 : 1))} l’anno. ${v < 50 ? 'Le case si rovinano in fretta: fra una ventina d’anni cominciano a cadere.' : v < 95 ? 'Le case si rovinano piano: ogni tanto servirà un restauro.' : v <= 106 ? 'Le case restano come sono.' : 'Le case migliorano un poco ogni anno.'}${s.commissioner ? ' Il commissario ne paga solo metà.' : ''}`; }; say(slot.fund); b.append(slider({ label: 'Fondo per i restauri', min: 0, max: 150, step: 5, value: slot.fund, format: v => `${v}%`, onInput: say, onChange: async v => { const r = await act('set_heritage_fund', { percent: v }, 'coin'); if (!r.ok || r.pending) W.render(w); } }), pay); }
      if (g.length) b.append(h('p', { class: 'q-note' }, 'Una città tutta tutelata è bella ma cresce meno: entro tre caselle da un edificio protetto niente sale oltre il terzo livello.'));
      const l = (tab === 'bad' ? L.filter(q => q.decay >= 25) : tab === 'guard' ? g : L).sort((p, q) => (q.decay || 0) - (p.decay || 0) || (p.builtDay ?? 0) - (q.builtDay ?? 0) || p.id - q.id), most = w.most || PAGE;
      if (L.length) b.append(h('div', { class: 'checks', role: 'group', 'aria-label': 'Quali edifici' }, TABS.map(([id, t]) => h('button', { type: 'button', 'data-k': `t-${id}`, 'aria-pressed': String(tab === id), onclick: () => { w.tab = id; w.most = PAGE; W.render(w); } }, t))), l.length ? h('ul', { class: 'rows h-list' }, l.slice(0, most).map(row)) : h('p', { class: 'empty' }, tab === 'bad' ? 'Nessun edificio ha bisogno di restauri.' : 'Nessun edificio tutelato.'), l.length > most && btn('Altri', () => { w.most = most + PAGE; W.render(w); }, '', { 'data-k': 'more' }));
      b.append(h('div', { class: 'actions left' }, btn('Guarda sulla mappa', () => app.map('heritage'), 'btn-sea', { 'data-k': 'map' }), !guest && btn('Fare un centro storico', () => W.show('districts'), '', { 'data-k': 'old-town' })));
    },
  });
  return {
    menu: [{ group: 'La città', id: 'heritage', title: 'Edifici storici', icon: 'heritage', badge: () => S().heritage?.f?.neglected || 0 }], guests: ['heritage'],
    inspect(x, y, w) {
      const s = S(), b = G().world.buildingAt(x, y); if (!b) return null; const years = Math.floor(ageOf(s, b)), look = stateOf(s, b), g = guarded(G(), b), d = patronOf(b), can = lasts(b), d0 = b.decay || 0, guest = app.visiting; if (look === 'new' && years < H.old - 10 && !b.guard && !g && !w?.more) return null; // a young building has nothing to say here, unless one asks for everything
      return h('section', { class: 'h-care' }, h('h3', null, mark(look, g), 'Età e cura'), h('p', null, `Costruito nel ${yearOf(s, b)}, ${years === 0 ? 'meno di un anno fa' : years === 1 ? 'un anno fa' : `${years} anni fa`}. `, can ? (look === 'new' && years >= H.old - 10 && years < H.old ? `Fra ${H.old - years === 1 ? 'un anno' : `${H.old - years} anni`} si potrà tutelare.` : WORDS[look]) : 'Non è fra gli edifici che si tutelano.'),
        s.heritage && look !== 'new' && h('div', { class: 'h-state' }, h('small', null, 'Rovina'), meter(d0), h('b', null, `${Math.round(d0)}%`)), g && h('p', null, d && !b.guard ? `Lo protegge il centro storico «${d.name}».` : 'Tutelato: non si demolisce e la crescita non lo sostituisce.', !guest && ` La cura costa ${money(upkeepOf(G(), b))} l’anno.`),
        !guest && can && h('div', { class: 'actions left' }, !b.guard && !g && look !== 'new' && btn('Tutela', () => protect(b, true), 'btn-sea', { 'data-k': 'guard' }), !!b.guard && btn('Togli la tutela', () => protect(b, false), '', { 'data-k': 'unguard' }), d0 >= H.sound && btn(`Restaura, ${money(restoreCost(b))}`, () => restore(b), look === 'neglected' ? 'btn-main' : '', { 'data-k': 'restore' })));
    },
  };
}
