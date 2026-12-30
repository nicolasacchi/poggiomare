// J - Vocazioni (docs/vita/J-vocazioni.md, 8 and 9): the picture of the trades of the city, for the window, the commands, the advisors and the diagnosis. It only reads, and every figure is one the month has written or works out
// with the same functions as the month: what is said is what happens.
import { clamp, clamp01, fmt, florins, dec } from '../sim/util.js';
import { BUILDINGS } from '../catalog.js';
import { finish } from '../planner.js';
import { SECTOR_NAMES } from '../sim/state.js';
import * as desk from './desk.js';
import { P, VOC, VOCATIONS, TRADES, TRADES_OF, FOR_ALL, LEVEL_NAMES, active, weightOf, feltMarket, flowOf, valueOf, costOf, pushCost, workersOf, worthOf, paidOf, eraPrice, outlook, marketAt, titleText, chapter } from './vocation-table.js';
import { look, placeParts, chainParts, seedOf, rootsOf, learnt, learnOf, heedOf, pastText } from './vocation.js';

const pc = v => Math.round(clamp01(v) * 100), signed = (v, u = '%') => `${v > 0 ? '+' : v < 0 ? '−' : ''}${dec(Math.abs(Math.round(v * 10) / 10))}${u}`, FROM = 1200, WIDE = 24;
/** Parts of place and supply chain in words: what there is, what is missing, what a mayor can do. type: a building; sector: a lower tax brings those workshops. */
const PART = {
  links: ['le vie verso fuori', 'i collegamenti con fuori', 'Una strada o una ferrovia fino al confine'], eq: ['gente che ha studiato', 'chi ha studiato', 'Più scuola', 's_school'], open: ['terra libera intorno', 'la terra libera', null], value: ['vie curate', 'il pregio delle vie', 'Piazze e giardini dove si lavora', 'p_plaza'], safe: ['notti tranquille', 'la sicurezza la sera', 'Un posto di polizia', 's_police'],
  coast: ['il mare', 'il mare', null], port: ['il porto', 'un porto che lavori', 'Una zona portuale con una strada', null, 'z_port'], air: ['aria pulita', 'l’aria pulita', 'Meno fumo vicino alle case'], thirst: ['acqua per tutti', 'l’acqua', 'Più acqua', 'w_pump'], health: ['cure vicine', 'le cure vicine', 'Un ospedale', 's_hospital'], culture: ['musei e biblioteche', 'musei e biblioteche', 'Un museo', 's_museum'], view: ['la vista', 'una vista da cartolina', null], sea: ['mare pulito', 'il mare pulito', 'Un depuratore', 'w_treat'], hill: ['colline ventose', 'le colline', null],
  fonderie: ['le fonderie', 'le fonderie', null, null, null, 'fonderie'], officine: ['le officine', 'le officine', null, null, null, 'officine'], strumenti: ['chi fa strumenti di precisione', 'chi fa strumenti di precisione', null, null, null, 'strumenti'], telai: ['i telai', 'i telai', null, null, null, 'telai'], conserve: ['i conservifici', 'i conservifici', null, null, null, 'conserve'], saponi: ['chi mescola e distilla', 'chi mescola e distilla', null, null, null, 'saponi'],
  teach: ['chi insegna il mestiere', 'chi insegna il mestiere', 'Un istituto tecnico', 'v_istituto'], out: ['il modo di spedire', 'il modo di spedire', 'Una strada, una ferrovia o un porto verso fuori'], fibre: ['cavi e fibra', 'cavi e fibra', 'La fibra fino ai portoni', 'm_exchange'], compute: ['macchine che contano', 'le macchine per contare', 'Un centro di calcolo', 'v_calcolo'], moor: ['posti barca', 'i posti barca', 'Un porticciolo', 'p_marina'], fields: ['campi intorno', 'i campi intorno', null], fun: ['posti dove uscire la sera', 'i posti dove uscire la sera', 'Piazze, parchi, un’arena', 'p_plaza'], guests: ['visitatori', 'i visitatori', 'Qualcosa da vedere', 's_museum'], care: ['gli ospedali', 'gli ospedali', 'Un ospedale', 's_hospital'],
  sights: ['spiagge e cose da vedere', 'spiagge e cose da vedere', 'Uno stabilimento balneare', 'p_beach'], arrive: ['il modo di arrivare', 'il modo di arrivare', 'Un traghetto o una linea verso fuori', 't_ferry'], shops: ['le botteghe', 'le botteghe', 'Altre zone di botteghe', null, 'z_cl'], cleanPower: ['corrente pulita', 'la corrente pulita', 'Pale o pannelli per la città', 'pp_wind'], spare: ['corrente che avanza', 'un po’ di corrente che avanzi', 'Un’altra centrale pulita', 'pp_solar'],
};
/** The effects of a vocation as people meet them: [name, unit, times, is more of it good]. */
const EFFECT = { rent: ['Affitti', '%', 100, false], pollution: ['Fumo', '%', 100, false], traffic: ['Traffico', '%', 100, false], tourism: ['Visitatori', '%', 100, true], approval: ['Gradimento', ' punti', 100, true], health: ['Durata della vita', ' anni', 22, true], education: ['Scuola: si impara', '%', 200, true], sea: ['Pulizia del mare', ' punti', 100, true], water: ['Acqua consumata', '%', 100, false], waste: ['Rifiuti', '%', 100, false], power: ['Corrente consumata', '%', 100, false], crime: ['Reati', '%', 100, false], demandC: ['Richiesta di botteghe', ' punti', 200, true], demandI: ['Richiesta di officine', ' punti', 200, true] };
/** What a vocation does to the city now: [{ what, value, good }], the largest first. */
export function effectsOf(V, k) { const f = flowOf(V, k); return Object.entries(f).map(([key, v]) => { const [what, unit, times, up] = EFFECT[key], n = v * times; return { what, value: signed(n, unit), good: n > 0 === up, n: Math.abs(v) }; }).filter(e => !/^[+−]?0(%| )/.test(e.value)).sort((a, b) => b.n - a.n).map(({ n, ...e }) => e); }

/** How a place suits a vocation: { fit: 'good' | 'hard' | 'no', text }. lacks: what is missing most. */
export function suits(sim, k) {
  const parts = placeParts(sim, k), place = clamp01(parts.reduce((a, [, v, w]) => a + v * w, 0)), lacks = parts.filter(p => p[1] < .55).sort((a, b) => b[2] * (1 - b[1]) - a[2] * (1 - a[1])).slice(0, 2).map(p => PART[p[0]][1]);
  if (k === 'mare' && sim.coastShare <= 0) return { fit: 'no', place, text: 'Qui non c’è mare.' }; if (place > .55) return { fit: 'good', place, text: 'Adatta a questa città.' }; const l = lacks.length ? `manca${lacks.length > 1 || /^(i|gli|le) /.test(lacks[0]) ? 'no' : ''} ${lacks.join(' e ')}` : 'il posto aiuta poco';
  return { fit: 'hard', place, text: place > P.GOAL_PLACE ? `Si può fare, ma controvento: ${l}.` : `Qui è quasi impossibile: ${l}.` };
}
/** Why a direction is not at work yet, or null. */
export function waits(state, k = state.vocation?.goal) {
  if (!k || active(state, k)) return null; const q = state.vocation.v?.[k]; if (!q) return 'La città comincia a lavorarci dal mese prossimo.'; if (state.population <= P.GOAL_PEOPLE) return `È presto: servono almeno ${fmt(P.GOAL_PEOPLE)} abitanti. Intanto non spendiamo nulla, e la scelta resta segnata.`;
  if (q.market <= P.GOAL_MARKET) { let y = state.year; while (y < state.year + 80 && marketAt(k, y, q.turn || 0) <= P.GOAL_MARKET + .02) y++; return `È presto: finché non c’è mercato non spendiamo nulla. La scelta resta segnata${y > state.year && y < state.year + 80 ? `; se ne riparla verso il ${y}` : ''}.`; } return 'Il posto non aiuta ancora: finché è così non spendiamo nulla, e la scelta resta segnata.';
}
/** Months until the next level if nothing else changes, at most 240; null: not in twenty years. blocked: a condition that time alone does not give. */
function ahead(sim, k, D) {
  const { state: s } = sim, V = s.vocation, q = { ...V.v[k] }, to = q.level + 1; if (to > 4) return { months: null, blocked: null }; const need = [];
  if (q.share < .04) need.push('almeno 4 posti di lavoro su 100'); if (to >= 3) { if (q.share < .1) need.push('almeno 10 posti di lavoro su 100'); if (D.wv[k] < 300) need.push('almeno 300 persone'); if (D.n[k] < P.FIRMS) need.push(`almeno ${P.FIRMS} ditte`); if (VOC.filter(o => V.v[o].share > q.share).length > 1) need.push('che sia uno dei due mestieri più grandi'); }
  if (to === 4) { need.length = 0; if (q.title === undefined) need.push('prima il nome: due anni al terzo gradino'); if (q.share < .15) need.push('almeno 15 posti di lavoro su 100'); if (q.market < .8) need.push('un mercato migliore'); } if (need.length) return { months: null, blocked: need.slice(0, 2).join(', ') };
  const how = { goal: active(s) ? V.goal : null, train: desk.lean(sim) ? 0 : V.train / 100, lead: V.lead?.k, grown: (V.young || []).filter(f => f.k === k && f.big).length, learn: learnOf(s, k) }; for (let m = 1; m <= 240; m++) { const n = learnt(q, k, how); q.craft = n.craft; q.fame = n.fame; if (n.power >= P.LEVEL[to - 1]) return { months: m, blocked: null }; } return { months: null, blocked: null };
}
/** How long a building of the trades takes to pay for itself today, in years; null: it does not. */
export function payback(sim, k, type, D) {
  const { state: s } = sim, V = s.vocation, d = BUILDINGS[type]; let gain = 0; for (const o of FOR_ALL.includes(type) ? VOC : [k]) { const paid = paidOf(s, o); if (paid && V.v[o]) gain += paid * .7 * P.GAIN * eraPrice(s.year) * (worthOf(V, o, seedOf(D, o, type)) - worthOf(V, o, seedOf(D, o))); }
  const year = gain - d.upkeep; return year > 0 && d.cost / year < 80 ? Math.max(1, Math.round(d.cost / year)) : null;
}
/** Where a trade district would go: the 24x24 tiles round the thickest group of firms. */
export function zoneFor(sim, k, D) {
  const w = sim.world; let best = null, top = 0; const list = D.firms.filter(f => TRADES[f.b.trade]?.k === k); for (const { b } of list) { let n = 0; for (const o of list) if (Math.abs(o.b.x - b.x) <= WIDE / 2 && Math.abs(o.b.y - b.y) <= WIDE / 2) n += o.b.people || 0; if (n > top || n === top && best && b.id < best.id) { top = n; best = b; } }
  return best && { x0: Math.max(w.x0, best.x - WIDE / 2), y0: Math.max(w.y0, best.y - WIDE / 2), x1: Math.min(w.x1 - 1, best.x + WIDE / 2), y1: Math.min(w.y1 - 1, best.y + WIDE / 2) };
}
/** What would help this trade most, today: at most three, each with the command that does it when there is one. */
function missing(sim, k, D) {
  const { state: s } = sim, V = s.vocation, q = V.v[k], T = VOCATIONS[k], out = [], add = (gain, row) => { if (gain > .01) out.push({ gain, ...row }); }, base = .3 + .9 * Math.max(.4, q.power), craft = Math.sqrt(Math.max(.25, q.craft)), have = t => D.bld[t] || 0, early = (chapter(k, 'old', s.year + 8) < .4 && chapter(k, 'neu', s.year + 8) < .4);
  const build = (type, gain, text) => { const d = BUILDINGS[type]; if (!d || s.year < d.year || d.terrain === 'coast' && sim.coastShare <= 0) return; const back = type.startsWith('v_') ? payback(sim, k, type, D) : undefined; add(gain, { text, command: 'build', input: { tool: `b_${type}` }, cost: d.cost, yearly_cost: d.upkeep, ...(back === undefined ? {} : back ? { pays_back_years: back, note: `Si ripaga in circa ${back === 1 ? 'un anno' : `${back} anni`}.` } : { note: early || workersOf(V, k) < 300 ? 'Troppo presto: per ora non si ripaga.' : 'Qui non si ripaga da solo.' }) }); };
  for (const [type, text] of [[T.seed, BUILDINGS[T.seed].name], ['v_istituto', 'Un istituto tecnico'], ['v_fondo', 'Un fondo per le imprese']]) { const more = seedOf(D, k, type) - seedOf(D, k); build(type, more * .3 / (1 + .3 * q.seed) + more * .12, have(type) ? `${text}: un altro` : text); }
  for (const [parts, weigh] of [[chainParts(sim, k, D), (v, w) => .9 * .35 * craft * .6 * w * (1 - v) / base], [placeParts(sim, k), (v, w) => .88 * w * (1 - v) / (.12 + .88 * Math.max(.2, q.place))]]) for (const [name, v, w] of parts) {
    const [, lacks, text, type, tool, sector] = PART[name], gain = weigh(v, w); if (v > .8) continue; if (type && !type.startsWith('v_')) build(type, gain, text); else if (tool) add(gain, { text, command: 'build', input: { tool } }); else if (sector) add(gain * .8, { text: `Mancano ${lacks}: con meno tasse su «${SECTOR_NAMES[sector].toLowerCase()}» arrivano prima`, command: 'set_tax', input: { key: sector, percent: Math.max(0, (s.taxes.industries[sector] ?? s.taxes.I) - 3) } }); else if (text && !type) add(gain, { text });
  }
  if (workersOf(V, k) >= 120 && !(s.districts?.list || []).some(d => d.rules?.trade === k)) { const z = zoneFor(sim, k, D); if (z) add(P.ZONE + .06 + .05 * q.near, { text: 'Un quartiere del mestiere, dove le ditte già sono vicine', command: 'create_district', input: { name: `Quartiere ${T.name.split(' ')[0].toLowerCase()}`, ...z }, zone: true }); }
  const seen = new Set(); return out.sort((a, b) => b.gain - a.gain || (a.text < b.text ? -1 : 1)).filter(r => !seen.has(r.input?.tool || r.text) && seen.add(r.input?.tool || r.text)).slice(0, 3).map(({ gain, ...r }) => r);
}
const list = (a, b) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} e ${a.at(-1)}` : a[0] || b);
/** The four forces, each with a figure and a cause. */
function why(sim, k, D) {
  const { state: s } = sim, V = s.vocation, q = V.v[k], n = workersOf(V, k), learn = learnOf(s, k), parts = chainParts(sim, k, D), has = parts.filter(p => p[1] >= .6).sort((a, b) => b[2] * b[1] - a[2] * a[1]).slice(0, 2).map(p => PART[p[0]][0]), no = parts.filter(p => p[1] < .45).sort((a, b) => b[2] * (1 - b[1]) - a[2] * (1 - a[1])).slice(0, 1).map(p => PART[p[0]][1]);
  const many = no.length && /^(i|gli|le) |biblioteche/.test(no[0]); return [
    { force: 'craft', name: 'Saper fare', value: pc(q.craft), text: n ? `${fmt(n)} persone lo fanno di mestiere${learn < .6 ? `, ma con poca scuola: qui la media è ${Math.round(s.eq)}, ne servirebbe ${VOCATIONS[k].skill}` : q.craft > .55 ? ', e lo insegnano ai figli' : ''}.` : 'Non lo fa ancora nessuno.' },
    { force: 'near', name: 'Vicinanza', value: pc(q.near), text: !n ? 'Nessuna ditta ha ancora una vicina.' : q.near > .6 ? 'Le ditte stanno a due passi l’una dall’altra e si aiutano.' : q.near > .3 ? 'Un po’ raccolte, un po’ sparse.' : 'Le ditte sono sparse o ancora troppo piccole: non si aiutano.' },
    { force: 'chain', name: 'Filiera', value: pc(q.chain), text: has.length ? `Ci ${has.length > 1 || /^(le|i|gli) /.test(has[0]) ? 'sono' : 'è'} ${list(has)}${no.length ? `; manca${many ? 'no' : ''} ${no[0]}` : ''}.` : `Manca${many ? 'no' : ''} ${no[0] || 'chi lavora accanto'}.` },
    { force: 'fame', name: 'Nome', value: pc(q.fame), text: q.title !== undefined ? `Nel golfo la chiamano «${titleText(k, q.called)}».` : q.fame > .4 ? 'Se ne parla anche fuori dal golfo.' : q.fame > .18 ? 'Qualcuno, nei paesi vicini, comincia a nominarla.' : 'Fuori di qui non lo sa ancora nessuno.' },
  ];
}
const trend = (k, s, q) => { const d = marketAt(k, s.year + 10, q.turn || 0) - marketAt(k, s.year, q.turn || 0); return d > .08 ? 'up' : d < -.08 ? 'down' : 'flat'; };
const mood = m => (m > 70 ? 'contenta' : m > 40 ? 'tranquilla' : m > 20 ? 'scontenta' : 'con le valigie in mano');
const dayText = (s, day) => { const d = s.year * 360 + s.month * 30 + s.day - 1 + day - s.totalDays; return `${String(Math.floor(d / 30) % 12 + 1).padStart(2, '0')}/${Math.floor(d / 360)}`; };

/** One sentence on what the city is becoming. */
export function becoming(state) {
  const V = state.vocation, l = V?.v ? VOC.filter(k => V.v[k].level) : []; if (!V?.v) return 'I mestieri della città si contano dal mese prossimo.'; const best = l.sort((a, b) => V.v[b].level - V.v[a].level || V.v[b].power * V.v[b].share - V.v[a].power * V.v[a].share)[0], top = Math.max(0, ...VOC.map(k => V.v[k].share || 0));
  if (!best) return `Un po’ di tutto: nessun mestiere supera ${Math.round(top * 100) < 1 ? 'un posto' : `${Math.max(2, Math.ceil(top * 100))} posti`} su cento. È una scelta anche questa: una crisi qui non fa cadere tutto.`; const q = V.v[best], c = VOCATIONS[best].city;
  return q.title !== undefined ? `${state.name}, «${titleText(best, q.called)}»: una città ${c}.` : q.level >= 3 ? `${state.name} è ormai una città ${c}, e nel golfo si sa.` : q.level === 2 ? `${state.name} sta diventando una città ${c}.` : `${state.name} ha qualche bottega in più ${c === 'di scena' ? 'di gente di scena' : c}: può diventare un mestiere, o restare un’abitudine.`;
}
/** The whole picture. only: one vocation, with its reasons; whole: all of them with their reasons. closed figures are here: only for who may read them. */
export function picture(game, { only = null, whole = false } = {}) {
  const { state: s, sim } = game, V = s.vocation, lean = desk.lean(sim), D = finish(look(sim)), roots = rootsOf(s), started = !!V.v && VOC.every(k => V.v[k]), value = valueOf(s), cost = costOf(s, lean), R = Math.round;
  const row = k => {
    const T = VOCATIONS[k], fit = suits(sim, k), full = whole || only === k, o = outlook(k, s.year + s.month / 12, V.v?.[k]?.turn || 0), base = { id: k, name: T.name, fit: fit.fit, fit_text: fit.text, place: pc(fit.place), gives: T.good, takes: T.bad, roots: roots[k] > 1 ? 'Qui le famiglie lo sanno fare da sempre: viene più facile.' : roots[k] < 1 ? 'Qui non lo ha mai fatto nessuno: viene più difficile.' : null, would_cost: { light: R(pushCost(s, 1, V.train)), firm: R(pushCost(s, 2, V.train)), hard: R(pushCost(s, 3, V.train)) }, waiting: waits(s, k) }; if (!started) return { ...base, level: 0, level_name: LEVEL_NAMES[0], outlook: o.text };
    const q = V.v[k], w = workersOf(V, k), a = ahead(sim, k, D); return {
      ...base, level: q.level, level_name: LEVEL_NAMES[q.level], title: q.title === undefined ? null : titleText(k, q.called), strength: pc(q.power), craft: pc(q.craft), near: pc(q.near), chain: pc(q.chain), known: pc(q.fame), seeds: pc(q.seed), market: R(feltMarket(V, k) * 100), trend: trend(k, s, q), outlook: o.text, workers: R(w), firms: D.n[k], share: R((q.share || 0) * 1000) / 10, in_trouble: !!q.crisis, trouble: q.crisis ? T.crisis : null,
      turn: q.turn || q.stance ? { done: pc(q.turn || 0), choice: q.stance ?? null, towards: T.second } : null, year_value: R(value.trades[k] || 0), ...(full ? { months_to_next: a.months, next_needs: a.blocked, why: why(sim, k, D), missing: missing(sim, k, D), zone: zoneFor(sim, k, D), effects: effectsOf(V, k), trades: TRADES_OF[k].filter(t => s.year >= t.from && V.sum.trades?.[t.n]).map(t => ({ name: t.words[0], workers: V.sum.trades[t.n] })) } : {}),
    };
  };
  const L = V.lead, B = V.bid, sum = V.sum || {}, turns = Object.values(cost.turn).reduce((t, x) => t + x, 0), relief = districtsRelief(game), order = (a, b) => (V.goal === b.id) - (V.goal === a.id) || b.level - a.level || (b.strength || 0) * (b.share || 0) - (a.strength || 0) * (a.share || 0) || VOC.indexOf(a.id) - VOC.indexOf(b.id);
  return {
    summary: becoming(s), goal: V.goal ?? null, effort: V.effort, training: V.train, waiting: waits(s), heard: V.goal ? pc(heedOf(s)) : null, saving: lean, may_change_from: V.from !== undefined && s.totalDays - V.from < P.CHANGE_DAYS ? dayText(s, V.from + P.CHANGE_DAYS) : null, cost: { year: R(cost.push + turns + cost.lead), direction: R(cost.push), turn: R(turns), company: R(cost.lead), relief: R(relief) }, gain: { year: R(Object.values(value.trades).reduce((t, x) => t + x, 0) + value.lead), company: R(value.lead), lost: R(value.grief) },
    dependence: R((sum.dep || 0) * 100) / 100, dependence_text: dependsText(V), vocations: (only ? [only] : VOC).map(row).sort(order),
    company: L ? { name: L.name, vocation: L.k, jobs: L.jobs, mood: mood(L.mood), terms_until: L.until > s.totalDays ? dayText(s, L.until) : null, leaving: L.leaving === undefined ? null : dayText(s, L.leaving), ...(L.id ? { building: L.id } : {}) } : null, contest: B ? { name: B.name, vocation: B.k, jobs: B.jobs, chance: B.odds, answer: dayText(s, B.until) } : null,
    young: { open: (V.young || []).filter(f => !f.big).map(f => ({ name: f.name, vocation: f.k, building: f.id, rent: f.rent ?? null })), grown: (V.young || []).filter(f => f.big).map(f => ({ name: f.name, vocation: f.k, building: f.id })), born: sum.born || 0, closed: sum.shut || 0, closed_for_rent: sum.dear || 0, grew: sum.grown || 0, text: youngText(V) },
    past: (V.past || []).slice(-12).reverse().map(p => ({ date: dayText(s, p.day), kind: p.kind, text: pastText(p), ...(p.at ? { x: p.at.x, y: p.at.y } : {}) })),
  };
}
/** Taxes not taken by the relief of the trade districts, by the year. */
function districtsRelief(game) { let t = 0; const s = game.state; for (const d of s.districts?.list || []) { const r = d.rules; if (r?.trade && r.relief) { const V = s.vocation, q = V.v?.[r.trade], w = workersOf(V, r.trade); if (q?.zoned && w) t += Math.min(1, q.zoned / w) * paidOf(s, r.trade) * .7 * 6.6 * r.relief / 100 * eraPrice(s.year); } } return t; }
/** How much hangs on one trade, in words, when it matters. */
export function dependsText(V) { const k = V.v && VOC.reduce((a, b) => ((V.v[b].share || 0) > (V.v[a].share || 0) ? b : a)), q = k && V.v[k]; if (!q || q.share < .18) return null; const n = Math.round(1 / q.share); return `Un posto su ${n <= 2 ? 'due' : n === 3 ? 'tre' : n === 4 ? 'quattro' : 'cinque'} dipende da un mestiere solo: ${VOCATIONS[k].name.toLowerCase()}. Se si ferma quello, si ferma anche il bilancio.`; }
/** What becomes of the young firms, in words. */
export function youngText(V) { const s = V.sum || {}, n = (V.young || []).filter(f => !f.big).length; if (!(s.born > 0)) return 'Nessuna impresa giovane: nascono dove un mestiere si sa fare e l’affitto è basso.'; const dear = s.dear || 0, shut = s.shut || 0; return shut > 2 && dear > shut / 2 ? `Su ${fmt(shut)} imprese giovani che hanno chiuso, ${fmt(dear)} non ce l’hanno fatta con l’affitto.` : n ? `${n === 1 ? 'Un’impresa giovane prova' : `${fmt(n)} imprese giovani provano`} a farcela. Finora ${s.grown === 1 ? 'una è diventata grande' : `${fmt(s.grown || 0)} sono diventate grandi`}.` : `Ne sono nate ${fmt(s.born)}; adesso non ce n’è nessuna.`; }
/** In short, for status, the gulf and the first line of the window. */
export function brief(state) { const V = state.vocation; if (!V?.v) return V ? { best: null, level: 0, title: null, goal: V.goal ?? null } : null; const k = VOC.filter(o => V.v[o].level).sort((a, b) => V.v[b].level - V.v[a].level || V.v[b].power * V.v[b].share - V.v[a].power * V.v[a].share)[0] ?? null; return { best: k, level: k ? V.v[k].level : 0, title: k && V.v[k].title !== undefined ? titleText(k, V.v[k].called) : null, goal: V.goal ?? null, share: k ? Math.round(V.v[k].share * 100) : 0 }; }
export { clamp, florins, weightOf, FROM };
