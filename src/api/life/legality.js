// H - Legalità (docs/vita/H-legalita.md, 7 and 8). `tender`, field of `build`, is TENDER here and is added in src/api/act.js.
// Who asks decides what is told: ctx.guard.holds are the departments of the person, or of the maker of the key; there are none written in a city with one person, who may read everything a mayor may.
// What nobody may know - a flaw not found yet, the day a favour will come out, the dice - is not in any answer, for anybody.
import { obj, pick, flag } from '../schema.js';
import { look, act } from './common.js';
import { BUILDINGS, TOOLS } from '../../core/catalog.js';
import { H, byTender, offers, yearly, setting, opening, repair, doubt, mayorOf, TENDERS } from '../../core/life/legality.js';
import { keyOf, middleOf } from '../../core/life/squares.js';
import { lean } from '../../core/life/desk.js';
import { dateOf } from '../../core/life/politics.js';
import { defOf } from '../../core/sim/shared.js';

export { TENDERS };
/** Field `tender` of a job. */
export const TENDER = () => pick('Appalto, solo per i lavori da 700 florins in su nelle città con le regole accese: al ribasso costa meno e rischia di più, equa, rapida apre subito. Se manca vale quello scelto con set_legality', TENDERS);
/** A tender in a city without this part is a mistake to say, not to forget. */
export function tenderFor(ctx, c) { if (c.tender !== undefined && ctx.s.legality === undefined) ctx.fail('not_allowed', OFF, 'Togli tender: il lavoro costa il prezzo di listino.'); }
/** The three ways to give this work, with their prices, or nothing. cost: what the preview has just said, for the way of the command. */
export function tendersOf(ctx, c, cost) {
  const d = BUILDINGS[TOOLS[c.tool].building]; if (!byTender(ctx.s, d)) return {}; const chosen = c.tender ?? ctx.s.legality.tender, l = offers(ctx.s, d), one = cost / l.find(o => o.how === chosen).factor;
  return { tender: chosen, tenders: l.map(o => ({ tender: o.how, cost: r0(one * o.factor), opens: o.opens ? day(ctx.s, o.opens) : 'subito', may_be_late_percent: pct(o.late), risk: o.risk })) };
}
/** With the receipt: when it opens. */
export const opensOf = (ctx, b) => (b?.shut ? { opens: day(ctx.s, b.shut) } : {});
const OFF = 'In questa città «Regole e controlli» non è acceso (set_life).', SQUARE = { type: 'string', description: 'Quadrato, come nella risposta senza square', pattern: '^-?\\d{1,4}_-?\\d{1,4}$' };
const r0 = v => Math.round(v || 0), pct = v => Math.round((v || 0) * 100), day = (s, t) => { const d = dateOf(s, t); return `${d.day}/${d.month + 1}/${d.year}`; }, slot = ctx => ctx.s.legality ?? ctx.refuse(OFF), nameOf = b => defOf(b.type)?.name || 'Edificio';
const may = (ctx, dept) => !ctx.guard.holds || ctx.guard.holds.has(dept);
export const eyes = ctx => ({ mayor: may(ctx, 'sindaco'), grip: may(ctx, 'sindaco') || may(ctx, 'piano') || may(ctx, 'servizi'), flawed: (L, o) => !!L.books || may(ctx, 'sindaco') || may(ctx, o.dept) });
/** The works found badly done that who asks may know. */
const flawed = (ctx, E) => { const L = ctx.s.legality; return (L.known || []).filter(o => E.flawed(L, o) && ctx.w.buildings.has(o.id)); };
const place = (ctx, id, at) => { const b = ctx.w.buildings.get(id); return { building: id, name: b ? nameOf(b) : 'Edificio', x: b?.x ?? at.x, y: b?.y ?? at.y }; };
const housesOf = w => { const l = []; for (const b of w.buildings.values()) if (b.illegal) l.push(b); return l.sort((a, b) => a.id - b.id); };
export const LEVELS = Object.freeze({ leggeri: 'Si guarda poco: chi vuole fare il furbo ha spazio.', normali: 'I cantieri si visitano, le case nuove si contano.', fitti: 'Si guarda dappertutto: pochi lavori fatti male, poche case senza licenza.' });

export const LEGALITY = [
  look('legality', 'Regole e controlli', 'Quanto si controlla, gli appalti, i lavori non ancora aperti, le case senza licenza, la fiducia; a chi ne ha il diritto anche i lavori fatti male e le botteghe sotto ricatto. Con square, un solo quadrato di 16 caselle.', () => obj({ square: SQUARE }), (ctx, i) => {
    const L = slot(ctx), { s, w } = ctx, E = eyes(ctx), t = s.totalDays, on = b => !i.square || keyOf(w, b.x, b.y) === i.square, houses = housesOf(w).filter(on), bad = flawed(ctx, E).filter(o => on(o.at)), open = (L.open || []).filter(o => on(o.at) && w.buildings.has(o.id)), told = { openings: open.map(o => ({ ...place(ctx, o.id, o.at), opens: day(s, o.until), ...(o.late ? { late: true } : {}) })), unlicensed: { houses: houses.length, on_slopes: houses.filter(b => b.slope).length, some: houses.slice(0, 12).map(b => ({ building: b.id, x: b.x, y: b.y, ...(b.slope ? { slope: true } : {}) })) }, ...(L.books || !ctx.guard.holds || ctx.guard.holds.size ? { badly_done: bad.map(o => ({ ...place(ctx, o.id, o.at), repair_cost: o.price, found: day(s, o.day) })) } : {}) };
    if (i.square) return { square: i.square, ...told, ...(E.grip ? { blackmail_percent: r0(L.grip?.[i.square]), ...(L.shield?.[i.square] > t ? { shops_stand_together_until: day(s, L.shield[i.square]) } : {}) } : {}) };
    const at = setting(ctx.sim), cost = Object.fromEntries(Object.keys(H.controls).map(k => [k, { yearly_cost: r0(yearly({ ...L, controls: k }, s.population)), about: LEVELS[k] }])), trust = doubt(s), q = L.sum || {};
    const grip = E.grip ? Object.entries(L.grip || {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 24).map(([k, v]) => ({ square: k, ...middleOf(w, k), percent: r0(v) })) : null;
    return {
      controls: L.controls, tender: L.tender, safe: L.safe, books: L.books, ...(lean(ctx.sim) ? { working_as: at.controls, note: 'La città è in economia: per ora i controlli lavorano come leggeri.' } : {}), levels: cost, extra: { safe: r0(H.safe.cost * s.population / 1000), books: r0(H.books.cost * s.population / 1000) }, yearly_cost: r0(s.budget.current.expense.legality), eyes_percent: pct(q.k), ...(L.boost > t ? { eyes_wider_until: day(s, L.boost) } : {}),
      ...told, ...(L.kept ? { regularised: L.kept } : {}), blackmail: { mean_percent: pct(q.grip), taxes_lost_a_year: r0(q.leak), ...(grip ? { squares: grip } : {}) }, ...(trust ? { trust_lost_percent: pct(trust), trust_back: day(s, L.trust.until) } : {}),
      ...(E.mayor ? { favours: (L.traces || []).filter(o => o.by === mayorOf(s)).map(o => ({ day: day(s, o.day), gain: o.gain, ...(o.bound ? { next_work_is_theirs: true } : {}) })) } : {}),
    };
  }),
  act('set_legality', 'Decidi le regole', 'Quanti controlli, come si danno i lavori, se si protegge chi denuncia, se i conti dei cantieri sono aperti a tutti. preview dice quanto costa.', () => obj({ controls: pick('Controlli', ['leggeri', 'normali', 'fitti']), tender: pick('Appalti', TENDERS), safe: flag('Protegge chi denuncia'), books: flag('Conti dei cantieri aperti'), preview: flag('Solo dire quanto costa', false) }), (ctx, { preview, ...want }) => {
    const L = slot(ctx), { s } = ctx, set = Object.entries(want).filter(([, v]) => v !== undefined), next = { controls: L.controls, tender: L.tender, safe: L.safe, books: L.books, ...Object.fromEntries(set) }, cost = r0(yearly(next, s.population)), before = r0(yearly(L, s.population)), row = { ...next, yearly_cost: cost, was: { controls: L.controls, tender: L.tender, safe: L.safe, books: L.books, yearly_cost: before }, ...(lean(ctx.sim) ? { note: 'La città è in economia: varrà quando la cassa si riprende.' } : {}) };
    if (preview) return { preview: true, ...row }; if (!set.length) ctx.fail('invalid_input', 'Di\' che cosa cambiare: controls, tender, safe o books.', 'Per esempio {"controls":"fitti"}.'); if (set.every(([k, v]) => L[k] === v)) return { ...row, unchanged: true }; ctx.live('legality', q => { Object.assign(q, Object.fromEntries(set)); }, { yearly: Math.max(0, cost - before), text: saying(want) }); return { done: true, ...row };
  }, { peek: i => !!i.preview, example: { controls: 'fitti' }, say: i => saying(i), price: (ctx, { preview, ...want }) => { const L = slot(ctx), p = ctx.s.population; return { yearly: Math.max(0, yearly({ ...L, ...Object.fromEntries(Object.entries(want).filter(([, v]) => v !== undefined)) }, p) - yearly(L, p)) }; } }),
];
const HOW = { ribasso: 'al ribasso', equa: 'gara equa', rapida: 'rapida' };
const saying = i => ['Regole:', [i.controls && `controlli ${i.controls}`, i.tender && `lavori con ${i.tender === 'equa' ? 'una gara equa' : `appalto ${HOW[i.tender]}`}`, i.safe !== undefined && (i.safe ? 'si protegge chi denuncia' : 'non si protegge più chi denuncia'), i.books !== undefined && (i.books ? 'conti dei cantieri aperti' : 'conti dei cantieri chiusi')].filter(Boolean).join(', ')].join(' ');

/** For status: bad works only for who may know them. */
export function legalityBrief(ctx) {
  const { s, w } = ctx, L = s.legality; if (!L) return {}; const E = eyes(ctx), q = L.sum || {}, sees = !!L.books || !ctx.guard.holds || ctx.guard.holds.size > 0;
  return { legality: { controls: L.controls, tender: L.tender, openings: (L.open || []).map(o => ({ ...place(ctx, o.id, o.at), opens: day(s, o.until), ...(o.late ? { late: true } : {}) })), ...(sees ? { badly_done: flawed(ctx, E).length } : {}), unlicensed: { houses: q.houses || 0, on_slopes: q.slopes || 0 }, blackmail_mean_percent: pct(q.grip) } };
}
/** For problems, which are the same for everybody: a work done badly is said only where the accounts are open to all, blackmail only as a mean. */
export function legalityProblems(game, add) {
  const s = game.state, L = s.legality, q = L?.sum, w = game.world; if (!L || !q) return; const more = L.controls === 'fitti' ? [] : [{ command: 'set_legality', input: { controls: L.controls === 'leggeri' ? 'normali' : 'fitti' }, why: 'più controlli: meno case senza licenza e meno ricatti' }];
  if (L.books) for (const o of (L.known || []).slice(0, 2)) { const b = w.buildings.get(o.id); if (b) add(`flawed_work_${o.id}`, 26 + Math.min(14, o.price / 100), `${nameOf(b)}: un lavoro fatto male`, `Ripararlo costa ${r0(o.price)} florins. Finché aspetta costa di più ogni anno, e può cedere.`, () => [{ command: 'matters', input: {}, why: 'la domanda arriva sulla scrivania' }], { x0: b.x, y0: b.y, x1: b.x + b.w - 1, y1: b.y + b.h - 1 }); }
  if (q.houses >= 5) add('unlicensed', 16 + Math.min(24, q.houses * .4 + q.slopes * .6), `${q.houses} case senza licenza${q.slopes ? `, ${q.slopes} su un pendio` : ''}`, 'Non pagano tasse, e quando piove forte il pendio può franare. Nascono dove le case mancano o costano troppo.', () => more);
  if (q.grip > .2) add('blackmail', 18 + Math.min(26, q.grip * 60), 'Botteghe sotto ricatto', `I negozi che pagano chi li ricatta dichiarano meno: ${r0(q.leak)} florins di tasse perse in un anno. Aiutano controlli, polizia vicina, un mercato coperto e strade dove si sta bene.`, () => [...more, ...(L.safe ? [] : [{ command: 'set_legality', input: { safe: true }, why: 'proteggere chi denuncia' }])]);
}
export { opening, repair };
