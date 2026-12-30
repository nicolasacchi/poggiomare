// G - Le persone ai margini (docs/vita/G-margini.md, 8).
import { obj, pick, flag } from '../schema.js';
import { look, act } from './common.js';
import { G, aidOf, aidCost, placesOf, burials, perThousand, courseOf, trendOf, tenants, mourned, gyms, graves } from '../../core/life/margins.js';
import { now, inOrder, middleOf, split, load, incomeOf } from '../../core/life/squares.js';
import { lean } from '../../core/life/desk.js';
import { dateOf } from '../../core/life/politics.js';

const SQUARE = { type: 'string', description: 'Quadrato, come nella risposta senza square', pattern: '^-?\\d{1,4}_-?\\d{1,4}$' };
const OFF = 'In questa città «Casa e cura» non è acceso.', r0 = v => Math.round(v || 0), r1 = v => Math.round((v || 0) * 10) / 10, pct = v => Math.round((v || 0) * 100), day = (s, t) => { const d = dateOf(s, t); return `${d.day}/${d.month + 1}/${d.year}`; };
const slot = ctx => ctx.s.margins ?? ctx.refuse(OFF);
export const AIDS = Object.freeze({ minimo: 'Un pasto e una coperta: nessuno sfratto si ferma.', normale: 'Ferma uno sfratto su tre.', largo: 'Ferma due sfratti su tre, e chi è rimasto senza casa la ritrova prima.' });
const COURSE = { dear: 'sempre più caro', emptying: 'si svuota' };
/** A square in figures: how much its people can spend, never who they are. */
function square(ctx, S, a) {
  const { s, w } = ctx, m = s.margins, T = S.terms, at = middleOf(w, a.key), c = courseOf(m, a), until = m.pact?.[a.key]; if (!a.people) return { square: a.key, x: at.x, y: at.y, people: 0 }; const free = Math.max(1, a.people), pact = until > s.totalDays;
  return { square: a.key, x: at.x, y: at.y, people: r0(a.people), low_percent: pct(a.low / free), middle_percent: Math.max(0, 100 - pct(a.low / free) - pct(a.high / free)), high_percent: pct(a.high / free), rent_too_heavy: r0(a.strained), rent_percent_of_low_income: pct(load(T, a.value, pact)), ...(a.own ? { municipal: r0(a.own) } : {}), ...(c ? { course: COURSE[c], over_its_past_percent: pct(trendOf(m, a)) } : {}), ...(a.empty ? { empty_buildings: a.empty, of: a.lots } : {}), ...(pact ? { rents_agreed_until: day(s, until) } : {}) };
}
const choices = s => Object.fromEntries(Object.keys(G.aid).map(k => [k, { yearly_cost: r0(aidCost(k, s.population)), about: AIDS[k] }]));

export const MARGINS = [
  look('margins', 'Casa e cura', 'Chi ha perso la casa, i posti letto, le case comunali, nidi e anziani, il cimitero, quali quartieri salgono e quali scendono. Con square, un solo quadrato di 16 caselle.', () => obj({ square: SQUARE }), (ctx, i) => {
    const m = slot(ctx), { s, w } = ctx, S = now(w, s), q = m.sum || {}; if (i.square) { const a = S.by.get(i.square); if (!a) ctx.fail('not_found', 'In quel quadrato non abita nessuno.', 'I nomi dei quadrati sono in margins, alla voce squares.'); return square(ctx, S, a); }
    const own = tenants(w), cemeteries = S.count.s_cemetery || 0, all = inOrder(S).filter(a => a.people > 0), top = all.slice().sort((a, b) => b.people - a.people || (a.key < b.key ? -1 : 1)).slice(0, 24), of = k => all.filter(a => courseOf(m, a) === k).map(a => a.key).slice(0, 12), need = burials(s);
    return {
      aid: m.aid, ...(lean(ctx.sim) && m.aid !== 'minimo' ? { working_as: aidOf(ctx.sim), note: 'La città è in economia: per ora l\'aiuto lavora come minimo.' } : {}), aids: choices(s), yearly_cost: r0(s.budget.current.expense.margins), yearly_rents: r0(s.budget.current.income.rents),
      without_home: r0(m.street), beds: m.beds || 0, sleeping_outside: r0(q.out), outside_per_thousand: r1(perThousand(s)), ...(gyms(s) ? { gyms_open: true } : {}), gyms_every_winter: !!m.winter, homes_lost_in_a_year: r0((m.year || []).reduce((a, b) => a + b, 0) / 2.4), rent_too_heavy: { people: r0(S.strained), percent: pct(S.strained / Math.max(1, S.people)) },
      municipal: { buildings: own.homes, people: own.people, places: own.places, free: Math.max(0, own.places - own.people), waiting: q.homes?.asked || 0, percent_of_people: r1(own.people / Math.max(1, S.people) * 100), in_mixed_streets_percent: pct(q.mixed) },
      nursery_percent: pct(q.nursery), elders_percent: pct(q.elders), cemetery: { cemeteries, places: r0(placesOf(m, cemeteries)), taken: r0(m.tombs), kept_for_years: m.turn, needed_a_year: r0(need), years_left: cemeteries ? q.left ?? 99 : 0, ...(m.away ? { going_to_neighbours: true } : {}), ...(m.asked?.accord > s.totalDays ? { agreed_until: day(s, m.asked.accord) } : {}), ...(mourned(s) ? { missed: true } : {}) },
      growing_dear: of('dear'), emptying: of('emptying'), agreements: Object.entries(m.pact || {}).filter(([, t]) => t > s.totalDays).map(([k, t]) => ({ square: k, until: day(s, t) })), squares: top.map(a => square(ctx, S, a)), ...(all.length > top.length ? { more_squares: all.length - top.length } : {}),
    };
  }),
  act('set_margins', 'Decidi quanto aiutare', 'L\'aiuto a chi rischia la casa: minimo, normale o largo. preview dice quanto costa.', () => obj({ aid: pick('Aiuto', ['minimo', 'normale', 'largo']), preview: flag('Solo dire quanto costa', false) }, ['aid']), (ctx, { aid, preview }) => {
    const m = slot(ctx), { s } = ctx, was = m.aid, cost = r0(aidCost(aid, s.population)), before = r0(aidCost(was, s.population)), row = { aid, yearly_cost: cost, was: { aid: was, yearly_cost: before }, about: AIDS[aid], ...(lean(ctx.sim) ? { note: 'La città è in economia: varrà quando la cassa si riprende.' } : {}) };
    if (preview) return { preview: true, ...row }; if (was === aid) return { ...row, unchanged: true }; ctx.live('margins', q => { q.aid = aid; }, { yearly: Math.max(0, cost - before), text: `Aiuto a chi rischia la casa: ${aid}` }); return { done: true, ...row };
  }, { peek: i => !!i.preview, example: { aid: 'largo' }, say: i => `Aiuto a chi rischia la casa: ${i.aid}`, price: (ctx, i) => ({ yearly: Math.max(0, aidCost(i.aid, ctx.s.population) - aidCost(slot(ctx).aid, ctx.s.population)) }) }),
];

/** For status. */
export const marginsBrief = s => { const m = s.margins, q = m?.sum || {}; return m ? { margins: { aid: m.aid, without_home: r0(m.street), beds: m.beds || 0, strained_percent: pct(q.strain), municipal: { people: r0(q.own), free: q.homes?.free || 0, waiting: q.homes?.asked || 0 }, nursery_percent: pct(q.nursery), elders_percent: pct(q.elders), cemetery_years: q.left ?? 99 } } : {}; };
/** For problems. place(ids, why): a site for one of these buildings. */
export function marginsProblems(game, add, place) {
  const s = game.state, m = s.margins, q = m?.sum; if (!q || s.population < 1000) return; const v = perThousand(s), up = m.aid !== 'largo' && { command: 'set_margins', input: { aid: m.aid === 'minimo' ? 'normale' : 'largo' }, why: `fermare più sfratti: ${r0(aidCost(m.aid === 'minimo' ? 'normale' : 'largo', s.population) - aidCost(m.aid, s.population))} fiorini in più l'anno` }, homes = s.population > 8000 ? 'h_block' : 'h_court';
  if (v > 1) add('homeless', 24 + Math.min(34, v * 6), `${r0(m.street)} persone senza casa`, `${r0(q.out)} dormono fuori. L'affitto è cresciuto più della paga, o il lavoro è finito.`, () => [up, place(['s_hostel'], 'ottanta letti'), place([homes], 'case comunali: metà dei posti va a chi non ne ha una')]);
  if (q.strain > .1) add('rents', 16 + Math.min(20, q.strain * 60), `Per ${pct(q.strain)} persone su cento l'affitto è troppo`, 'Spendono più della metà di quello che hanno per la casa: servono più case, anche comunali, o paghe migliori.', () => [place([homes], 'case comunali, con l\'affitto che si può pagare')]);
  if (mourned(s) || q.left < 4 && s.population > 3000) add('cemetery', mourned(s) ? 40 : 22, mourned(s) ? 'Il camposanto non ha posto' : !graves(game.world) ? 'In città manca un camposanto' : q.left < 1 ? 'Il camposanto è quasi pieno' : q.left < 2 ? 'Al camposanto resta un anno' : `Al camposanto restano ${Math.floor(q.left)} anni`, 'Chi non trova posto riposa nei paesi vicini, e in città ci restano male.', () => [place(['s_cemetery'], 'un camposanto nuovo')]);
  if (s.population > 3000 && q.nursery < .4) add('nursery', 18, `Posti al nido per ${pct(q.nursery)} bambini su cento`, 'Chi ha un bambino piccolo e non trova posto resta a casa dal lavoro.', () => [place(['s_nursery'], 'un nido per 3.600 abitanti')]);
}
