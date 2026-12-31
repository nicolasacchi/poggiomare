// I - Campagna e feste: window «Campagna e feste», shift+K (docs/VITA2.md, 6; docs/vita/I-campagna.md, 11). Two pages: the land with its harvests, and the square with its feasts, the team and the great event.
// The server works the figures out (command country): the page keeps the last answer and asks again when the month or a choice changes. install(app) gives back its doors: see index.js.
import './country.css';
import { h, btn, fmt, fmt1, money, slider, segmented, toggle, waiting, isPhone } from '../dom.js';
import { icon } from '../icons.js';
import { tabset } from '../panels/money.js';
import { lockReason } from '../catalogue.js';
import { TOOLS } from '../../core/catalog.js';
import { toWhen, share } from '../../core/sim/util.js';
import { CROPS, FALLOW, cropOf, cropName, ageOf, landPrice, landLaw } from '../../core/life/country-land.js';
import { dateOf, teamName, standings, eventName, LEAGUES } from '../../core/life/country-town.js';
import { MONTHS, harvestWord, dayOf } from '../../core/life/country-view.js';
import { shadeOf } from '../../render/life/country-ground.js';

const TABS = [['land', 'Campagna'], ['town', 'Feste']], cap = t => t.charAt(0).toUpperCase() + t.slice(1), OF_TOWN = new Set(['feasts', 'team', 'event']), PHASE = { bid: 'Candidatura mandata', prep: 'Si prepara', on: 'In corso', after: 'È finito' };
/** Pure: «il 6% di quello che si mangia», «quasi niente», «tutto». */
export const fed = p => (p >= 97 ? 'tutto quello che si mangia' : p < 1 ? 'quasi niente di quello che si mangia' : `${share(p)} di quello che si mangia`);
/** Pure: how a last harvest is told. 100 is a full year. */
export const harvest = (word, p, month) => `${cap(word)}: ${p >= 100 ? 'pieno' : `${fmt(p)} parti su 100 di un anno pieno`}${month ? `, ${month}` : ''}`;
/** Pure: the age of a field in words. cls: the class of the layer. */
export const oldness = (crop, cls) => (crop === 4 || crop === 5 || crop === 3 ? ['Piante appena messe: per qualche anno non danno frutto.', 'Piante giovani.', 'Piante adulte.', 'Piante di più di venticinque anni.', 'Piante di più di cinquant’anni.', 'Piante quasi centenarie: chi ci costruisce sopra le paga care.'][cls] ?? '' : '');
/** Pure: a figure with its sign, in the words of what it is. */
export const gain = (v, unit) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt1(Math.abs(v))}${unit === '%' ? '%' : ` ${Math.abs(v) === 1 ? 'punto' : 'punti'}`}`;
/** Pure: the dates that come, one line each, for who has only the state: a visitor. */
export function datesOf(s, n = 3) { const out = []; for (let k = 0; k < 12 && out.length < n; k++) { const m = (s.month + k) % 12, q = dateOf(s, m); if (q) out.push({ month: MONTHS[m], name: q.name, main_feast: q.big, now: k === 0 }); } return out; }

export function install(app) {
  if (!app.windows) return {}; // a page without windows has nowhere to show them
  const W = app.windows, G = () => app.game, S = () => app.game?.state; let kept = null;
  /** What the server says: the last answer at once, a new one when the month, a choice, the event or the buildings have changed. */
  const told = w => {
    const s = S(), c = s.country, key = [s.year, s.month, c.land, c.water, c.stays, c.feasts, c.team, c.event?.kind, c.event?.phase, !!s.desk?.thrift?.on, G().world.buildings.size].join('|'), g = G(); if (kept?.game !== g) kept = { game: g };
    if (kept.asked !== key) { kept.asked = key; const mine = kept; g.do('country', {}).then(r => { if (kept !== mine || !r.ok) return; mine.data = r.data; if (W.open.get('country') === w) W.again(w); }, () => {}); } return kept.data || null;
  };
  const set = async (input, cue = 'paper') => { const r = await app.act('set_country', input, { cue }), w = W.open.get('country'); if (kept) kept.asked = ''; if (w) W.render(w); return r; };

  // ---- parts of both pages
  const back = (d, town) => {
    const rows = d.gives_back.map(q => [q, q.from.filter(p => OF_TOWN.has(p.id) === town)]).filter(q => q[1].length); if (!rows.length) return h('p', { class: 'q-note' }, 'Per ora non torna niente che si possa misurare.');
    return h('ul', { class: 'k-back' }, rows.map(([q, l]) => { const v = l.reduce((a, p) => a + p.value, 0), t = Math.round(v * 10) / 10; return h('li', { class: t < 0 ? 'is-bad' : '' }, h('b', null, gain(t, q.unit)), h('span', null, `${q.what}: `, h('small', null, l.map(p => `${p.name.toLowerCase()} ${gain(p.value, '').replace(/ punt[io]/, '')}`).join(', ')))); }));
  };
  const put = (id, text, note, k) => { const t = TOOLS[`b_${id}`], lock = t && lockReason(t, G()); return t && h('li', null, icon(`country_${id.slice(2)}`, 24), h('div', { class: 'grow' }, h('b', null, t.name), h('small', null, `${text} Costa ${money(t.cost)}.${note ? ` ${note}` : ''}`)), btn('Scegli dove', () => { app.setTool(`b_${id}`); if (isPhone()) W.close('country', false); }, '', { 'data-k': `put-${id}`, disabled: !!lock, title: lock || null, 'aria-label': `${t.name}: scegli dove` })); };
  const helps = l => { const q = l.filter(Boolean); return q.length > 0 && [h('h3', { class: 'sec' }, 'Che cosa aiuterebbe'), h('ul', { class: 'rows k-help' }, q)]; };

  // ---- the land
  /** A crop: its year as twelve colours, the ones the fields have now on the map, with the sowing and the harvest marked. */
  const year = (id, now) => { const C = CROPS[id]; return h('div', { class: 'k-year', role: 'img', 'aria-label': `Si semina o si pota in ${MONTHS[C.sow]}, si raccoglie in ${MONTHS[C.harvest]}` }, MONTHS.map((m, k) => h('i', { class: `${k === now ? 'is-now' : ''}`, style: { background: shadeOf(id, k + .5) }, title: cap(m) }, k === C.harvest ? h('b', { class: 'k-cut' }) : k === C.sow ? h('b', { class: 'k-sow' }) : null))); };
  const crops = (L, now) => h('div', { class: 'k-crops' }, h('div', { class: 'k-months', 'aria-hidden': 'true' }, h('span'), h('div', null, MONTHS.map((m, k) => h('i', { class: k === now ? 'is-now' : '' }, m[0].toUpperCase())))), L.map(q => { const id = CROPS.findIndex(C => C?.id === q.crop); return h('div', { class: 'k-crop' }, h('span', { class: 'k-name' }, h('b', null, q.name), h('small', null, q.tiles === 1 ? '1 campo' : `${fmt(q.tiles)} campi`)), year(id, now), h('p', { class: q.last_harvest_percent < 55 || q.sick ? 'tone-bad' : '' }, `Ultimo raccolto ${q.last_harvest}, ${fmt(q.last_harvest_percent)} su 100.${q.sick ? ' È malata.' : ''}${q.thirsty ? ' Ora ha sete.' : ''}`)); }), h('p', { class: 'k-key' }, h('span', null, h('b', { class: 'k-sow' }), 'si semina o si pota'), h('span', null, h('b', { class: 'k-cut' }), 'si raccoglie')));
  const bars = T => h('ul', { class: 'k-table' }, T.map(q => h('li', null, h('span', null, q.food), h('div', { class: 'meter', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(1, Math.min(100, q.percent))}%` } })), h('b', null, `${fmt(q.percent)}%`))));
  const landPage = (b, d, s) => {
    const v = d.land, c = s.country, W3 = v.water.in_a_dry_summer_percent; b.append(h('p', { class: 'lead' }, v.fields ? `${fmt(v.fields)} campi coltivati${v.idle_fields ? ` e ${fmt(v.idle_fields)} incolti` : ''}. Dal territorio arriva ${fed(v.fed_by_the_country_percent)}.` : 'Intorno alla città non c’è ancora niente di coltivato: i campi nascono da soli vicino alle strade, dove nessuno costruisce.'));
    if (v.problems.length) b.append(v.problems.map(q => h('p', { class: 'note warn' }, h('b', null, `${q.title}. `), q.cause)));
    if (v.disease && !v.problems.some(q => q.title.startsWith(v.disease.crop))) b.append(h('p', { class: 'note warn' }, `${v.disease.crop}: la malattia dura fino ${toWhen(v.disease.until)}.`)); if (!v.fields) return;
    b.append(h('h3', { class: 'sec' }, 'In tavola'), bars(v.table), h('p', { class: 'q-note' }, `Quanta parte di ogni cibo viene da qui. Di campagna vivono circa ${fmt(v.families)} famiglie. Le terre stanno ${v.condition_percent >= 75 ? 'bene' : v.condition_percent >= 50 ? 'così così' : 'male'}: ${fmt(v.condition_percent)} su 100.`));
    b.append(h('h3', { class: 'sec' }, 'L’anno dei campi'), crops(v.crops, s.month));
    if (v.sea) b.append(h('h3', { class: 'sec' }, 'Il mare'), h('p', null, v.sea.boats < 1 ? 'Nessuna barca, per ora: ne arrivano con gli approdi e con la gente.' : `${fmt(v.sea.boats)} ${v.sea.boats === 1 ? 'barca' : 'barche'}, circa ${fmt(v.sea.tonnes_a_year)} tonnellate di pesce l’anno.${v.sea.resting_until ? ` Le reti riposano fino ${toWhen(v.sea.resting_until)}.` : v.sea.quota ? ' Si pesca a quote.' : ''}`), h('div', { class: 'h-state' }, h('small', null, 'Pesce nel golfo'), h('div', { class: `meter ${v.sea.fish_percent < 42 ? 't-bad' : ''}`, 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(2, v.sea.fish_percent)}%` } })), h('b', null, `${fmt(v.sea.fish_percent)}%`)));
    const pay = landLaw(s), note = t => h('p', { class: 'q-note k-under' }, t);
    b.append(h('h3', { class: 'sec' }, 'Che cosa decide il Comune'),
      segmented({ label: 'I campi', value: c.land, options: [['aperta', 'Aperti'], ['tutelata', 'Tutelati']], onChange: q => set({ land: q }) }), note(c.land === 'tutelata' ? `Costruirci sopra costa il triplo e la tutela costa ${money(v.yearly_cost_of_protecting)} l’anno. In cambio il paesaggio resta: più visitatori, case che valgono di più.` : `Chi costruisce su un campo lo compra dai contadini${pay ? '' : ', ma nei primi due anni è gratis'}. Tutelarli costerebbe ${money(v.yearly_cost_of_protecting)} l’anno e triplicherebbe il prezzo: si fa per il paesaggio, non per guadagnarci.`),
      segmented({ label: 'Acqua ai campi', value: String(c.water), options: [['0', 'Niente'], ['1', 'Normale'], ['2', 'Tutta']], onChange: q => set({ water: +q }) }), note([`Niente acqua dalla rete: in un’estate secca gli orti e gli agrumi perdono metà del raccolto.`, `Il giusto: in un’estate secca i campi chiedono alla rete il ${fmt1(W3[1])}% in più.`, `Tutta quella che serve: in un’estate secca i campi chiedono alla rete il ${fmt1(W3[2])}% in più, e il raccolto non ne soffre.`][c.water] + (v.water.held_back ? ` ${v.water.held_back}` : v.water.now_percent_of_the_city >= .1 ? ` Oggi è il ${fmt1(v.water.now_percent_of_the_city)}%.` : ' Oggi non ne chiedono.')),
      toggle({ label: 'Stanze nei poderi', desc: v.rooms_on_farms ? `Le cascine affittano ${fmt(v.rooms_on_farms)} stanze a chi viene da fuori.` : 'Le cascine possono affittare qualche stanza a chi viene da fuori.', value: c.stays, onChange: q => set({ stays: q }) }));
    b.append(h('h3', { class: 'sec' }, 'Che cosa ne torna alla città'), back(d, false));
    const p = d.town.grounds, wine = v.crops.filter(q => q.crop === 'vigna' || q.crop === 'ulivi').reduce((a, q) => a + q.tiles, 0); b.append(helps([!p.press && wine >= 20 && put('k_press', 'Vino e olio rendono un quinto in più.'), v.sea && !p.landing && put('k_landing', 'Dodici barche in più, e le reti stese ad asciugare.', v.sea.fish_percent < 50 ? 'Ma il pesce ora è poco.' : '')]) || '');
  };

  // ---- the square
  const dates = l => h('ol', { class: 'k-dates' }, l.map(q => h('li', { class: q.now ? 'is-now' : '' }, h('small', null, q.now ? 'Adesso' : cap(q.month)), h('b', null, q.name), q.main_feast && h('small', null, 'la festa del paese'))));
  /** A fund: what each step costs and gives is known before the hand lets go. */
  const fund = (key, label, f, say) => { const at = v => f.choices.reduce((a, q) => (Math.abs(q.percent - v) < Math.abs(a.percent - v) ? q : a)), pay = h('p', { class: 'q-note k-under' }), tell = v => { pay.textContent = say(v === f.percent ? { ...at(v), percent: v } : at(v), v); }; tell(f.percent); return [slider({ label, min: 0, max: 150, step: 25, value: f.percent, format: v => (v ? `${v}%` : 'niente'), onInput: tell, onChange: v => set({ [key]: v }, 'coin') }), pay]; };
  const table = (T, own) => h('table', { class: 'k-league' }, h('caption', null, own), h('thead', null, h('tr', null, h('th', { scope: 'col' }, h('span', { class: 'sr' }, 'Posto')), h('th', { scope: 'col' }, 'Squadra'), h('th', { scope: 'col' }, 'Punti'))), h('tbody', null, T.map((q, k) => h('tr', { class: q.ours ? 'is-ours' : '' }, h('td', null, String(k + 1)), h('th', { scope: 'row' }, q.name), h('td', null, fmt(q.points))))));
  const see = p => p && btn('Vedi il posto', () => { app.jump(p.x, p.y); if (isPhone()) W.close('country'); }, 'btn-link', { 'data-k': 'place' });
  const wish = l => h('ul', { class: 'k-miss' }, l.map(t => h('li', null, icon('minus', 16), h('span', null, `${cap(t)}.`))));
  const event = (b, t) => {
    const E = t.event; b.append(h('h3', { class: 'sec' }, 'Un grande evento'));
    if (E) return void b.append(h('div', { class: 'k-event' }, h('b', { class: 'k-big' }, E.name), h('p', null, `${{ bid: `Candidatura mandata: la risposta arriva ${toWhen(E.when)}.`, prep: `Comincia ${toWhen(E.when)}. Fatto il ${fmt(E.done_percent ?? 0)}%, ${money(E.yearly_cost)} l’anno fino ad allora.`, on: `È in corso, fino ${toWhen(E.when)}.`, after: `È finito: chi è venuto lo racconta, e l’effetto dura fino ${toWhen(E.when)}.` }[E.phase === 'candidatura' ? 'bid' : E.phase === 'in preparazione' ? 'prep' : E.phase === 'in corso' ? 'on' : 'after']}${E.visitors ? ` ${E.phase === 'in preparazione' || E.phase === 'candidatura' ? 'Si aspettano' : 'Sono venute'} ${fmt(E.visitors)} persone.` : ''}`), E.waiting && h('p', { class: 'note' }, E.waiting), E.phase !== 'finito' && [h('div', { class: 'h-state' }, h('small', null, 'La città è pronta'), h('div', { class: 'meter', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(2, E.ready_percent)}%` } })), h('b', null, `${fmt(E.ready_percent)}%`)), E.missing.length > 0 && wish(E.missing)]));
    if (t.gift) b.append(h('p', { class: 'note tip' }, t.gift)); if (S().population < 3000) return void b.append(h('p', { class: 'q-note' }, 'Da tremila abitanti qualcuno può chiedere alla città di ospitarne uno: arriva una carta sulla scrivania, e si può dire di no.'));
    b.append(h('p', { class: 'q-note' }, 'La proposta arriva sulla scrivania, una ogni qualche anno. Più la città è pronta, più è facile vincere e più gente viene. Ecco quanto sarebbe pronta oggi.'), h('ul', { class: 'rows k-ready' }, t.ready_for.map(q => h('li', null, h('div', { class: 'grow' }, h('b', null, q.name), h('small', null, q.missing.length ? `${cap(q.missing.join('; '))}.` : 'Non manca niente.')), h('b', { class: 'k-part' }, `${fmt(q.ready_percent)}%`)))));
  };
  const townPage = (b, d, s) => {
    const t = d.town, F = t.feasts, M = t.team, guestless = t.calendar.length; b.append(guestless ? dates(t.calendar.slice(0, 3)) : h('p', { class: 'lead' }, s.population < 150 ? 'Con centocinquanta abitanti il paese comincia a fare le sue feste.' : 'Senza un fondo non c’è nessuna festa in calendario.')); if (guestless) b.append(h('p', { class: 'q-note k-under' }, t.people_in_the_square > 0 ? `In piazza ${t.people_in_the_square === 1 ? 'c’è una persona' : `ci sono ${fmt(t.people_in_the_square)} persone`}. ` : 'In piazza oggi non c’è nessuno. ', see(t.held_at)));
    if (F.spent_percent !== undefined) b.append(h('p', { class: 'note warn' }, `Il Comune è in economia: per ora le feste lavorano come se il fondo fosse al ${F.spent_percent}%.`));
    b.append(h('h3', { class: 'sec' }, 'Quanto spendere'), fund('feasts', 'Feste e mercati', F, q => `${money(q.yearly_cost)} l’anno. ${q.approval_points ? `${gain(q.approval_points, '')} di gradimento${Math.abs(q.approval_points_in_two_years - q.approval_points) >= .3 ? ` (fra due anni ${gain(q.approval_points_in_two_years, '')}: ci si abitua)` : ''}` : 'La gente lo dà per scontato: il gradimento non cambia'}${q.visitors_percent ? `, ${gain(q.visitors_percent, '%')} di visitatori` : ''}.${q.percent === 0 ? ' Dopo un anno le feste mancano a tutti.' : ''}`));
    if (M.name) b.append(fund('team', 'La squadra', M, q => `${money(q.yearly_cost)} l’anno, circa ${money(q.yearly_tickets)} di biglietti. Forza ${fmt(q.strength)}: le altre stanno intorno a ${fmt(M.strength_of_the_others)}.`)); else b.append(h('p', { class: 'q-note' }, M.note));
    if (M.name) b.append(h('h3', { class: 'sec' }, M.name), h('p', null, `${M.league}: ${M.rank ? `l’anno scorso ${M.rank}ª su 8. ` : ''}${M.played >= M.of ? 'La stagione è finita. ' : M.played ? `${fmt(M.played)} partite su ${M.of}. ` : 'La stagione comincia a settembre. '}La seguono circa ${fmt(M.supporters)} persone.${M.titles ? ` Campionati vinti: ${fmt(M.titles)}.` : ''}`), table(M.table, 'La classifica'), h('p', { class: 'q-note k-under' }, 'La prima sale di categoria e tutti fanno festa; l’ultima scende.'));
    event(b, t); b.append(h('h3', { class: 'sec' }, 'Che cosa ne torna alla città'), back(d, true));
    const p = t.grounds; b.append(helps([!p.fair && s.population >= 150 && put('k_fair', p.arena ? 'I mercati e i concerti hanno il loro posto.' : 'Le feste hanno il loro posto e ci sta più gente.'), !p.pitch && !p.arena && M.name && put('k_pitch', 'La squadra gioca in casa, e gioca meglio.'), (t.gift || !p.pavilion && s.population >= 3000) && put('k_pavilion', 'Mostre tutto l’anno, e la città è più pronta per un grande evento.', t.gift ? 'Questo è già pagato.' : '')]) || '');
  };
  /** For who only visits: what everybody in the gulf can see. */
  const guest = (b, s) => {
    const c = s.country, m = c.mean || {}, l = datesOf(s); b.append(h('p', { class: 'lead' }, m.tiles ? `${fmt(m.tiles)} campi intorno alla città. Dal territorio arriva ${fed((m.table || 0) * 100)}.` : 'Intorno alla città non c’è niente di coltivato.')); if (l.length) b.append(h('h3', { class: 'sec' }, 'Le prossime feste'), dates(l));
    if (c.event) b.append(h('h3', { class: 'sec' }, 'Un grande evento'), h('p', null, h('b', null, eventName(c.event.kind)), `: ${PHASE[c.event.phase].toLowerCase()}${c.event.phase === 'prep' && c.event.start !== undefined ? `, comincia a ${dayOf(s, c.event.start).text}` : ''}.`)); if (c.league?.table.length === 8) b.append(h('h3', { class: 'sec' }, teamName(s)), table(standings(s), LEAGUES[c.league.div]));
  };
  const on = () => !!S()?.country;
  W.define('country', {
    title: 'Campagna e feste', icon: 'country', width: 520, help: 'country', live: 'month',
    build(b, a, w) {
      const s = S(); if (!s?.country) return void b.append(h('p', { class: 'empty' }, 'In questa città la campagna e le feste sono spente. Si accendono dal registro Calendario.')); if (app.visiting) return void guest(b, s);
      if (a?.part && a !== w.asked) { w.asked = a; w.tab = a.part === 'town' ? 'town' : 'land'; } const tab = w.tab ||= 'land', d = told(w); b.append(tabset(TABS, tab, id => { w.tab = id; W.render(w); w.body.scrollTop = 0; })); if (!d) return void b.append(waiting('Conto i campi…'));
      if (d.on) (tab === 'town' ? townPage : landPage)(b, d, s); if (tab === 'land') b.append(h('div', { class: 'actions left' }, btn([icon('eye', 20), 'Guarda sulla mappa'], () => app.map('crops'), 'btn-sea', { 'data-k': 'map' })));
    },
  });
  return {
    menu: [{ group: 'La città', id: 'country', title: 'Campagna e feste', icon: 'country', when: on }], guests: ['country'], keys: { 'shift+KeyK': () => { if (on()) W.toggle('country'); } },
    /** A field in «Ispezione»: what grows here, how old it is, how the last harvest went, what it costs to build on it. */
    inspect(x, y) {
      const s = S(), w = G().world, f = w.farm; if (!s.country || !f || !w.inb(x, y) || w.buildingAt(x, y)) return null; const v = f[y * w.size + x], c = cropOf(v); if (!c) return null; const C = CROPS[c], q = s.country.crops?.[c - 1], sick = s.country.blight?.crop === c, price = landPrice(v) * landLaw(s);
      if (app.view?.grounds?.garden?.(x, y)) return h('section', { class: 'k-field' }, h('h3', null, icon('leaf', 21), 'Un giardino'), h('p', null, 'Chi abita qui intorno ci ha fatto un giardino. Non è una zona: per costruirci bisogna tracciarne una.'));
      return h('section', { class: 'k-field' }, h('h3', null, h('span', { class: 'k-sw', style: { background: shadeOf(c, s.month + .5) } }), c === FALLOW ? 'Campo incolto' : cropName(c)), h('p', null, c === FALLOW ? 'Nessuno lo lavora: la terra riposa, o chi la coltivava ha smesso. ' : `${oldness(c, ageOf(v))} Si raccoglie in ${MONTHS[C.harvest]}. `, q && c !== FALLOW && `In tutto il territorio l’ultimo raccolto è stato ${harvestWord(q.y)}, ${fmt(q.y * 100)} su 100.`, sick && ' Quest’anno c’è una malattia.'),
        h('p', { class: 'q-note' }, `Qui è campagna: per farci case o negozi serve una zona.${app.visiting ? '' : price >= .5 ? ` Costruirci costa ${money(Math.max(1, price))} in più, che vanno a chi coltiva.` : ''}`), !app.visiting && btn('Campagna e feste', () => { if (isPhone()) W.close('query', false); W.show('country', { part: 'land' }); }, 'btn-link', { 'data-k': 'country' }));
    },
    city() { kept = null; },
  };
}
