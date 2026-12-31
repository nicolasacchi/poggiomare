// J - Vocazione: window «Vocazione», shift+O (docs/VITA2.md, 6; docs/vita/J-vocazioni.md, 9). Two pages: what the city is becoming, and one trade with its reasons, its price and the button to go for it.
// The server works everything out (command vocation): the page keeps the last answer and asks again when the month or a choice changes. install(app) gives back its doors: see index.js.
import './districts.css';
import './vocation.css';
import { h, s, btn, fmt, money, slider, segmented, waiting, isPhone } from '../dom.js';
import { icon } from '../icons.js';
import { TOOLS } from '../../core/catalog.js';
import { MONTH_NAMES } from '../../core/constants.js';
import { toWhen, share } from '../../core/sim/util.js';
import { placeIn } from '../../api/names.js';
import { P, VOC, VOCATIONS, TRADES, EFFORTS, LEVEL_NAMES, marketAt, pushCost, titleText, becoming } from '../../core/life/vocation-table.js';
import { lockReason } from '../catalogue.js';
import { vocationIcon } from './vocation-icons.js';

const time = m => (m === 1 ? 'un mese' : m < 24 ? `${m} mesi` : `${Math.round(m / 12)} anni`);
/** «01/2016», as the command tells a month, in words: «gennaio 2016». */
export const monthWords = t => { const [m, y] = t.split('/'); return `${MONTH_NAMES[m - 1].toLowerCase()} ${y}`; };
/** Pure: when the next step comes, in one sentence. v: a vocation as the command tells it. */
export function nextStep(v) {
  if (v.level >= 4) return 'Più in alto di così non si sale: ora si tratta di restarci.'; if (v.next_needs) return `Per salire serve ancora: ${v.next_needs}.`; if (v.months_to_next === undefined) return ''; if (v.months_to_next) return `Se tutto resta com’è, il prossimo gradino arriva fra circa ${time(v.months_to_next)}.`;
  return 'Se tutto resta com’è, il prossimo gradino non arriva nemmeno in vent’anni.';
}
/** Pure: the line under a trade in the list. */
export const lineOf = v => (v.level ? `${v.level_name}, ${v.strength} su 100${v.in_trouble ? '. Ora non tira' : ''}` : v.rooted && v.fit === 'good' ? (v.rooted === 'easy' ? 'Adatta, e in paese lo sanno già fare.' : 'Adatta, ma qui non lo ha mai fatto nessuno.') : v.fit_text);
/** Four marks on a bar: the steps of the ladder. */
const ladder = v => h('div', { class: 'v-ladder', role: 'meter', 'aria-label': 'Quanto è forte', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': v.strength, 'aria-valuetext': `${v.strength} su 100: ${v.level_name}` }, h('i', { style: { width: `${Math.max(1, v.strength)}%`, background: VOCATIONS[v.id].color } }), P.LEVEL.map((t, i) => h('b', { class: v.level > i ? 'is-on' : '', style: { left: `${t * 100}%` }, title: LEVEL_NAMES[i + 1] })));
const force = f => h('li', null, h('span', { class: 'v-force' }, h('b', null, f.name), h('span', { class: 'v-fig' }, fmt(f.value))), h('div', { class: 'meter', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(1, f.value)}%` } })), h('small', null, f.text));
/** The market of the last forty years without its good and bad moments, up to the year we are in. What comes after is told only in words. */
export function past(k, year, turn) {
  const n = 41, w = 220, ht = 44, y = v => ht - 3 - Math.min(1.5, v) / 1.5 * (ht - 6), pts = Array.from({ length: n }, (_, i) => [i / (n - 1) * (w - 6) + 2, y(marketAt(k, year - n + 1 + i, turn))]), now = marketAt(k, year, turn);
  return s('svg', { viewBox: `0 0 ${w} ${ht}`, class: 'v-line', role: 'img', 'aria-label': `Il mercato dal ${year - n + 1} a oggi: ora ${Math.round(now * 100)}, normale 100` }, s('path', { d: `M2 ${y(1)}H${w - 4}`, class: 'v-norm' }), s('path', { d: 'M' + pts.map(p => p.map(q => q.toFixed(1)).join(' ')).join('L'), class: 'v-curve' }), s('circle', { cx: pts.at(-1)[0], cy: pts.at(-1)[1], r: 3 }));
}

export function install(app) {
  if (!app.windows) return {}; // a page without windows has nowhere to show them
  const W = app.windows, G = () => app.game, S = () => app.game?.state, known = new Map(); // answers of the server, by trade; '' is the whole picture
  const act = (n, i, cue = 'paper') => app.act(n, i, { cue });
  /** What the server says of the trades: the last answer at once, a new one when the month, a choice or a building that teaches has changed. */
  const told = (w, only = '') => {
    const st = S(), V = st.vocation || {}, key = `${st.year}.${st.month}|${V.goal}|${V.effort}|${V.train}|${V.lead?.name}|${V.bid?.name}|${st.districts?.list.map(d => `${d.id}${d.rules?.trade || ''}${d.rules?.relief || ''}`)}|${app.game.world.buildings.size}`, k = known.get(only); if (k?.asked !== key) {
      known.set(only, { ...k, asked: key }); const g = G(); g.do('vocation', only ? { vocation: only } : {}).then(r => { if (G() !== g || !r.ok) return; known.set(only, { asked: key, data: r.data }); if (W.open.get('vocation') === w) W.again(w); }, () => {});
    } return k?.data || null;
  };
  const open = id => W.show('vocation', { id });
  const badge = (id, size = 34) => h('span', { class: 'v-badge', style: { background: VOCATIONS[id].color }, 'aria-hidden': 'true' }, icon(vocationIcon(id), size - 10));

  // ---- parts of both pages
  const district = async (v, row) => {
    const name = await W.confirm({ title: 'Un quartiere del mestiere', icon: 'districts', ok: 'Disegnalo', text: `Lo metto dove le ditte sono già vicine. Non costa nulla: le ditte di «${v.name}» vengono prima di tutto lì, e alle imprese giovani l’affitto pesa un quinto in meno. Confini, nome e uno sconto sulle tasse si cambiano quando vuoi in «Quartieri».`, input: { label: 'Nome del quartiere', value: row.input.name, max: 40 } }); if (name === null) return;
    const r = await act('create_district', { ...placeIn(G().world, 'create_district', row.input), name: name.trim() || row.input.name }); /* the answer names the tiles, the page counts by places */ if (!r.ok || r.pending) return; const id = r.data.district; await act('set_district_rule', { district: id, rule: 'trade', value: v.id }); app.toast({ slot: 'district', text: 'Il quartiere del mestiere è disegnato.', tone: 'good', ms: 9000, action: 'Apri', onAction: () => W.show('districts', { id }) });
  };
  const help = (v, row, i) => {
    const t = row.input?.tool && TOOLS[row.input.tool], lock = t && lockReason(t, G()), k = `need-${v.id}-${i}`; return h('li', null, h('div', { class: 'grow' }, h('b', null, row.text), (row.cost || row.note) && h('small', null, [row.cost && `${money(row.cost)}${row.yearly_cost ? `, poi ${money(row.yearly_cost)} l’anno` : ''}.`, row.note].filter(Boolean).join(' '))),
      row.command === 'build' ? btn('Scegli dove', () => { app.setTool(row.input.tool); if (isPhone()) W.close('vocation', false); }, '', { 'data-k': k, disabled: !!lock, title: lock || null, 'aria-label': `${row.text}: scegli dove` }) : row.command === 'create_district' ? btn('Disegnalo', () => district(v, row), '', { 'data-k': k }) : row.command === 'set_tax' ? btn('Tasse', () => W.show('taxes'), '', { 'data-k': k }) : null);
  };
  const reasons = (b, v, main) => {
    b.append(h('h3', { class: 'sec' }, 'Perché'), h('ul', { class: 'rows v-why' }, v.why.map(force))); b.append(h('p', { class: 'v-next' }, nextStep(v)));
    if (!app.visiting && v.missing?.length) b.append(h('h3', { class: 'sec' }, 'Che cosa aiuterebbe di più'), h('ul', { class: 'rows v-need' }, v.missing.map((r, i) => help(v, r, i))));
    if (v.effects?.length) b.append(h('h3', { class: 'sec' }, 'Che cosa fa alla città, adesso'), h('div', null, [true, false].map(good => { const l = v.effects.filter(e => e.good === good).slice(0, main ? 4 : 9); return l.length > 0 && h('div', { class: `v-gives ${good ? 'is-good' : 'is-bad'}` }, h('b', null, good ? 'Dà' : 'Toglie'), h('ul', { class: 'v-effects' }, l.map(e => h('li', null, h('span', null, e.what), h('b', null, e.value))))); })));
  };

  // ---- what the city is becoming
  const direction = (b, d) => {
    const V = S().vocation; b.append(h('h3', { class: 'sec' }, 'La direzione')); if (!d.goal) return void b.append(h('p', { class: 'q-note' }, 'Nessuna: la città va dove vuole, e non costa niente. Per spingerla scegli un mestiere qui sotto.'));
    const v = d.vocations.find(q => q.id === d.goal); b.append(h('p', null, h('b', null, `Puntiamo su «${v.name}».`), d.waiting ? ` ${d.waiting}` : d.heard < 100 ? ` La voce sta girando: per ora la ascolta ${share(d.heard)} di chi apre bottega.` : ''), d.saving && h('p', { class: 'note warn' }, 'Il comune è in economia: impegno leggero, corsi fermi, rinnovo in pausa.'), app.visiting ? '' : push(d.goal, V.effort, V.train, true));
  };
  /** Effort, courses and what they cost in a year. live: each change goes out at once. */
  const push = (id, effort, train, live, w) => {
    const st = S(), pay = h('p', { class: 'v-pay' }), now = { effort, train }, say = () => { pay.replaceChildren(h('b', null, money(pushCost(st, now.effort, now.train))), ' l’anno con gli abitanti di oggi.'); }, send = async () => { say(); if (w) w.draft = { id, ...now }; if (live) { const r = await act('set_vocation', { vocation: id, effort: now.effort, training: now.train }, 'coin'); if (!r.ok || r.pending) { const o = W.open.get('vocation'); if (o) W.render(o); } } }; say();
    return h('div', { class: 'v-push' }, segmented({ label: 'Impegno', value: String(effort), options: [1, 2, 3].map(n => [String(n), EFFORTS[n]]), onChange: v => { now.effort = +v; send(); } }), slider({ label: 'Corsi per chi lavora', min: 0, max: 150, step: 25, value: train, hint: 'si impara più in fretta', format: v => (v ? `${v}%` : 'nessuno'), onInput: v => { now.train = v; say(); }, onChange: v => { now.train = v; send(); } }), pay);
  };
  const main = (b, w) => {
    const d = told(w); if (!d) return void b.append(waiting('Conto le botteghe e le officine…')); const v = d.focus && d.vocations.find(q => q.id === d.focus);
    b.append(h('div', { class: 'v-head' }, v ? badge(v.id, 46) : h('span', { class: 'v-badge v-none' }, icon('vocation', 34)), h('p', { class: 'v-say' }, d.summary)));
    if (v) b.append(ladder(v), h('p', { class: 'v-level' }, h('b', null, v.level_name), `, ${v.strength} su 100`)); if (v?.trouble) b.append(h('p', { class: 'note warn' }, v.trouble)); if (d.dependence_text) b.append(h('p', { class: 'note' }, d.dependence_text));
    const net = d.gain.year - d.gain.lost, cost = d.cost.year + d.cost.relief; if (net || cost) b.append(h('div', { class: 'stats' }, [['Tasse in più all’anno', money(net), net < 0 && 'bad'], ['Spesa all’anno', money(cost)], v && ['Chi lo fa', fmt(v.workers)], v && ['Posti di lavoro', `${fmt(v.share)}%`]].filter(Boolean).map(([t, q, c]) => h('div', null, h('small', null, t), h('b', { class: c ? 'tone-' + c : '' }, q)))), d.cost.relief > 0 && h('p', { class: 'q-note' }, `Della spesa, ${money(d.cost.relief)} sono lo sconto sulle tasse nei quartieri del mestiere.`));
    if (v) reasons(b, v, true); direction(b, d);
    b.append(h('h3', { class: 'sec' }, 'Gli otto mestieri'), h('ul', { class: 'rows v-list' }, d.vocations.map(q => h('li', null, h('button', { type: 'button', class: 'd-open', 'data-k': `v-${q.id}`, onclick: () => open(q.id) }, badge(q.id), h('span', { class: 'grow' }, h('b', null, q.name, q.id === d.goal && h('i', { class: 'v-tag' }, 'la direzione')), h('small', null, lineOf(q))), q.level > 0 && h('span', { class: 'v-steps', 'aria-hidden': 'true' }, [1, 2, 3, 4].map(n => h('i', { class: q.level >= n ? 'is-on' : '' }))), icon('back', 16))))));
    company(b, d); if (d.past.length) b.append(h('h3', { class: 'sec' }, 'Com’è andata'), h('ul', { class: 'rows v-past' }, d.past.map(p => h('li', null, h('small', null, p.date), h('span', { class: 'grow' }, p.text), p.x !== undefined && see(p.x, p.y, p.text)))));
    b.append(h('div', { class: 'actions left' }, btn([icon('eye', 20), 'Guarda sulla mappa'], () => app.map('vocation'), 'btn-sea', { 'data-k': 'map' })));
  };
  const see = (x, y, name) => h('button', { type: 'button', class: 'ib', 'aria-label': `Vai: ${name}`, title: 'Vai', onclick: () => app.jump(x, y) }, icon('eye', 20));
  const at = id => { const q = id && G().world.buildings.get(id); return q ? see(q.x, q.y, 'sulla mappa') : null; };
  const company = (b, d) => {
    const L = d.company, B = d.contest, Y = d.young; if (L || B) b.append(h('h3', { class: 'sec' }, 'La grande azienda')); if (B) b.append(h('p', null, `${B.name} sta scegliendo dove andare: qui verrebbe con probabilità ${B.chance}%. Risponde il ${B.answer}.`));
    if (L) b.append(h('div', { class: 'v-firm' }, h('p', { class: 'grow' }, h('b', null, L.name), `: ${fmt(L.jobs)} persone lavorano per lei. È ${L.mood}${L.leaving ? `, e se ne va: ${monthWords(L.leaving)}` : L.terms_until ? `, ed è impegnata fino ${toWhen(monthWords(L.terms_until))}` : ''}.`), at(L.building)));
    if (Y.born) { b.append(h('h3', { class: 'sec' }, 'Imprese giovani'), h('p', null, Y.text)); if (Y.open.length) b.append(h('ul', { class: 'rows' }, Y.open.map(f => h('li', null, icon('voc_young', 22), h('span', { class: 'grow' }, h('b', null, f.name), h('small', null, `${VOCATIONS[f.vocation].name}${f.rent ? `, affitto ${f.rent > 1.05 ? 'caro' : f.rent > .85 ? 'giusto' : 'basso'}` : ''}`)), at(f.building))))); }
  };

  // ---- one trade
  const one = (b, w, id) => {
    const d = told(w, id), T = VOCATIONS[id]; b.append(h('div', { class: 'd-head' }, h('button', { type: 'button', class: 'btn d-back', 'data-k': 'back', onclick: () => W.show('vocation', { id: 0 }) }, icon('back', 18), 'Tutti'), badge(id), h('b', { class: 'd-name' }, T.name))); if (!d) return void b.append(waiting('Conto le botteghe e le officine…')); const v = d.vocations[0], mine = d.goal === id;
    b.append(ladder(v), h('p', { class: 'v-level' }, h('b', null, v.title ? `«${v.title}»` : v.level_name), `, ${v.strength} su 100`), h('p', { class: `v-fit is-${v.fit}` }, v.fit_text, v.roots ? ` ${v.roots}` : ''), h('div', { class: 'd-sides' }, h('p', { class: 'd-good' }, icon('plus', 16), h('span', null, T.good)), h('p', { class: 'd-bad' }, icon('minus', 16), h('span', null, T.bad)))); if (v.trouble) b.append(h('p', { class: 'note warn' }, v.trouble));
    b.append(h('h3', { class: 'sec' }, 'Il mercato'), h('div', { class: 'v-market' }, past(id, S().year, (v.turn?.done || 0) / 100), h('p', null, h('b', null, `Oggi ${v.market} su 100. `), v.outlook)));
    if (!app.visiting && v.fit !== 'no') {
      b.append(h('h3', { class: 'sec' }, mine ? 'È la direzione della città' : 'Farne la direzione della città')); const V = S().vocation, draft = w.draft?.id === id ? w.draft : V; if (v.waiting) b.append(h('p', { class: 'note' }, v.waiting));
      b.append(push(id, mine ? V.effort : draft.effort, mine ? V.train : draft.train, mine, w)); if (!mine && d.may_change_from) b.append(h('p', { class: 'note' }, `La direzione è cambiata da poco: una nuova si può prendere da ${monthWords(d.may_change_from)}.`));
      b.append(h('div', { class: 'actions left' }, mine ? btn('Togli la direzione', async () => { if (await W.confirm({ title: 'Senza direzione?', icon: 'vocation', text: 'Non si spende più niente. Quello che la città ha imparato resta, e svanisce piano. Per puntare su un altro mestiere possono servire due anni.', ok: 'Togli' })) act('set_vocation', { vocation: 'nessuna' }); }, '', { 'data-k': 'drop' }) : btn(`Punta su «${T.name}»`, () => { const q = w.draft?.id === id ? w.draft : V; act('set_vocation', { vocation: id, effort: q.effort, training: q.train }, 'coin').then(r => { if (r.ok && !r.pending) W.show('vocation', { id: 0 }); }); }, 'btn-main', { 'data-k': 'choose', disabled: !!d.may_change_from })));
    }
    reasons(b, v, false); if (v.trades?.length) b.append(h('h3', { class: 'sec' }, 'Chi lavora'), h('dl', { class: 'qrows' }, v.trades.map(t => [h('dt', null, t.name), h('dd', null, fmt(t.workers))])));
  };
  /** For who only visits: what everybody in the gulf can see. */
  const guest = b => { const V = S().vocation; b.append(h('div', { class: 'v-head' }, h('span', { class: 'v-badge v-none' }, icon('vocation', 34)), h('p', { class: 'v-say' }, becoming(S())))); const l = VOC.filter(k => V.v?.[k]?.level); if (l.length) b.append(h('ul', { class: 'rows' }, l.sort((p, q) => V.v[q].level - V.v[p].level).map(k => h('li', null, badge(k), h('span', { class: 'grow' }, h('b', null, VOCATIONS[k].name), h('small', null, V.v[k].title === undefined ? LEVEL_NAMES[V.v[k].level] : `«${titleText(k, V.v[k].called)}»`)))))); };

  W.define('vocation', {
    title: 'Vocazione', icon: 'vocation', width: 520, help: 'vocation', live: 'month',
    build(b, a, w) { const id = VOC.includes(a?.id) ? a.id : 0; if (w.page !== undefined && w.page !== id) queueMicrotask(() => { w.body.scrollTop = 0; }); w.page = id; if (!S()?.vocation) return void b.append(h('p', { class: 'empty' }, 'In questa città la vocazione è spenta. Si accende dal registro Calendario.')); if (app.visiting) guest(b); else if (id) one(b, w, id); else main(b, w); },
  });
  const on = () => !!S()?.vocation;
  return {
    menu: [{ group: 'La città', id: 'vocation', title: 'Vocazione', icon: 'vocation', when: on }], guests: ['vocation'], keys: { 'shift+KeyO': () => { if (on()) W.toggle('vocation'); } },
    /** The trade of a firm, in its own card. */
    inspect(x, y) {
      const st = S(), V = st.vocation, q = V && G().world.buildingAt(x, y), t = TRADES[q?.trade]; if (!t) return null; const v = V.v?.[t.k], lead = V.lead?.id === q.id ? V.lead : null, f = V.young?.find(o => o.id === q.id), T = VOCATIONS[t.k];
      return h('section', { class: 'v-inspect' }, h('button', { type: 'button', class: 'd-open', 'data-k': 'trade', onclick: () => { if (isPhone()) W.close('query', false); open(t.k); } }, badge(t.k), h('span', { class: 'grow' }, h('b', null, lead ? lead.name : f ? f.name : t.words[(q.id * 7) % t.words.length]), h('small', null, lead ? `La grande azienda della città: ${fmt(lead.jobs)} persone.` : f ? (f.big ? 'Nata in due stanze, ora è grande.' : `Impresa giovane: due stanze e una serranda. ${f.rent > 1.05 ? 'L’affitto è caro, e pesa.' : 'Affitto basso, per ora.'}`) : `Mestiere: ${T.name.toLowerCase()}. ${v?.level ? LEVEL_NAMES[v.level] : 'Ancora pochi, in città'}.`), v?.crisis && h('small', { class: 'tone-bad' }, T.crisis)), icon('back', 16)));
    },
    city() { known.clear(); },
  };
}
