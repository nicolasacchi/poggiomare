// I - Campagna e vita cittadina (docs/vita/I-campagna.md, 10).
import { obj, int, pick, flag } from '../schema.js';
import { look, act } from './common.js';
import { landView, townView, returns, troubles, feastsAt, teamAt, supposed, MONTHS } from '../../core/life/country-view.js';
import { L, landLaw } from '../../core/life/country-land.js';
import { feastsCost, teamCost, BASE } from '../../core/life/country-town.js';

const OFF = 'In questa città la campagna e le feste non sono accese (set_life, system country).', WATER = ['niente', 'normale', 'tutta'], pct = v => Math.round((v || 0) * 100), r1 = v => Math.round(v * 10) / 10;
/** Florins a year that these settings ask. */
const bill = s => feastsCost({ ...s, desk: undefined }, s.country.feasts) + teamCost({ ...s, desk: undefined }, s.country.team) + (s.country.land === 'tutelata' ? (s.country.mean?.tiles || 0) * L.keep : 0);
const STEPS = [0, 25, 50, 75, 100, 125, 150];
const FIELDS = ['land', 'water', 'stays', 'feasts', 'team'], changes = (c, i) => Object.fromEntries(FIELDS.filter(k => i[k] !== undefined && i[k] !== c[k]).map(k => [k, i[k]]));
const more = (ctx, i) => { const c = ctx.s.country; return c ? Math.ceil(bill(supposed(ctx.s, changes(c, i))) - bill(ctx.s)) : 0; };
const place = (ctx, p) => (p ? { x: p.x, y: p.y } : null);

function landOf(ctx) {
  const v = landView(ctx.game); return {
    fields: v.fields, idle_fields: v.idle, hectares: v.hectares, families: v.families, yearly_product: v.product, condition_percent: pct(v.vigour), fed_by_the_country_percent: pct(v.table.all), table: v.table.parts.map(q => ({ food: q.name, percent: pct(q.share), weight_percent: pct(q.weight) })),
    crops: v.crops.filter(q => q.tiles).map(q => ({ crop: q.id, name: q.name, tiles: q.tiles, last_harvest_percent: pct(q.last), last_harvest: q.word, harvest_month: MONTHS[q.harvest], ...(q.sick ? { sick: true } : {}), ...(q.thirsty ? { thirsty: true } : {}), cost_to_build_on_a_tile: q.price })),
    water: { setting: ctx.s.country.water, name: WATER[ctx.s.country.water], now_percent_of_the_city: r1(v.water_now * 100), in_a_dry_summer_percent: v.water_dry.map(q => r1(q * 100)), thirsty_percent: pct(v.dry), ...(v.held ? { held_back: v.held } : {}) },
    sea: v.sea ? { fish_percent: pct(v.sea.stock), boats: v.sea.boats, tonnes_a_year: v.sea.tonnes, quota: v.sea.quota, ...(v.sea.rest ? { resting_until: v.sea.rest.text } : {}) } : null, rooms_on_farms: v.rooms, ...(v.blight ? { disease: { crop: v.blight.name, until: v.blight.until.text, harvest_percent: pct(v.blight.part) } } : {}),
    lost_in_five_years: v.lost, land: v.set.land, yearly_cost_of_protecting: v.keep, problems: troubles(ctx.game).filter(q => q.id !== 'no_feasts').map(q => ({ title: q.title, cause: q.cause })), stays: v.set.stays, ...(landLaw(ctx.s) ? {} : { note: 'Nei primi due anni costruire sui campi non costa niente in più; poi il prezzo sale piano, per sei anni.' }),
  };
}
function townOf(ctx) {
  const v = townView(ctx.game), T = v.team, E = v.event; return {
    calendar: v.dates.map(q => ({ month: MONTHS[q.month], year: q.year, name: q.name, ...(q.big ? { main_feast: true } : {}), ...(q.now ? { now: true } : {}) })), held_at: place(ctx, v.place), grounds: v.grounds, people_in_the_square: v.crowd, feasts: { percent: v.feasts.percent, yearly_cost: v.feasts.cost, approval_points: v.feasts.approval, approval_points_in_two_years: v.feasts.later, visitors_percent: v.feasts.visitors, ...(v.saving ? { spent_percent: v.feasts.real } : {}), choices: STEPS.map(q => { const f = feastsAt(ctx.s, q); return { percent: q, yearly_cost: f.cost, approval_points: f.approval, approval_points_in_two_years: f.later, visitors_percent: f.visitors }; }) },
    team: T ? { name: T.name, league: T.league, division: T.division, rank: T.rank, played: T.played, of: 14, supporters: T.fans, percent: v.team_fund.percent, yearly_cost: v.team_fund.cost, yearly_tickets: v.team_fund.tickets, strength: v.team_fund.strength, strength_of_the_others: BASE[T.division], titles: T.titles, promoted_in: T.ups, relegated_in: T.downs, choices: STEPS.map(q => { const f = teamAt(ctx.game, q); return { percent: q, yearly_cost: f.cost, strength: f.strength, yearly_tickets: f.tickets }; }), table: T.table.map((q, k) => ({ rank: k + 1, name: q.name, points: q.points, ...(q.ours ? { ours: true } : {}) })) } : { percent: v.team_fund.percent, note: `La squadra nasce a ${v.team_from} abitanti.` },
    event: E ? { name: E.name, phase: { bid: 'candidatura', prep: 'in preparazione', on: 'in corso', after: 'finito' }[E.phase], when: E.when.text, ready_percent: pct(E.ready), missing: E.missing, visitors: E.visitors, cost: E.cost, yearly_cost: E.yearly, ...(E.phase === 'prep' ? { done_percent: pct(E.done), ...(E.waiting ? { waiting: 'Rimandato di un mese: la città ha altro a cui pensare.' } : {}) } : {}) } : null,
    ready_for: v.ready.map(q => ({ name: q.name, ready_percent: pct(q.ready), chance_percent: pct(q.chance), missing: q.missing })), ...(v.gift ? { gift: 'Un Padiglione del golfo si può costruire senza pagarlo.' } : {}),
  };
}

export const COUNTRY = [
  look('country', 'Campagna e feste', 'I campi, il raccolto, l\'acqua, il pesce e quanta tavola riempiono; le feste, la squadra, il grande evento in preparazione; che cosa ne torna alla città. part sceglie una metà.', () => obj({ part: pick('Quale metà', ['land', 'town']) }), (ctx, i) => {
    if (!ctx.s.country) return { on: false, note: OFF }; const back = returns(ctx.s); return { on: true, ...(i.part !== 'town' ? { land: landOf(ctx) } : {}), ...(i.part !== 'land' ? { town: townOf(ctx) } : {}), gives_back: Object.values(back).map(q => ({ what: q.name, total: q.total, unit: q.unit, from: q.parts.map(p => ({ id: p.id, name: p.from, value: p.value })) })) };
  }),
  act('set_country', 'Decidi per la campagna e per le feste', 'Se i campi sono tutelati, quanta acqua hanno, se le cascine affittano stanze, il fondo delle feste e quello della squadra. Ogni campo è di un settore: chi ne cambia più d\'uno deve averli tutti. preview dice solo spesa ed effetto.', () => obj({ land: pick('Campi: aperta, tutelata (costruirci sopra costa il triplo)', ['aperta', 'tutelata']), water: int('Acqua per i campi: 0 niente, 1 normale, 2 tutta', 0, 2), stays: flag('Stanze nei poderi'), feasts: int('Fondo delle feste, in percento', 0, 150), team: int('Fondo della squadra, in percento', 0, 150), preview: flag('Solo dire spesa ed effetto', false) }), (ctx, i) => {
    const { s, game } = ctx, c = s.country; if (!c) ctx.refuse(OFF); if (!FIELDS.some(k => i[k] !== undefined)) ctx.fail('invalid_input', 'Dimmi che cosa cambiare: land, water, stays, feasts o team.', 'Per esempio { "feasts": 120 }.');
    const ch = changes(c, i), keys = Object.keys(ch), extra = more(ctx, i), out = { ...(i.preview ? { preview: true } : {}), changed: keys, more_a_year: extra, notes: [] }, say = t => out.notes.push(t);
    if (ch.land) say(ch.land === 'tutelata' ? 'Costruire sui campi costa il triplo, le case accanto valgono di più e la campagna sta meglio; arriva un po’ meno gente nuova.' : 'I campi si comprano di nuovo al prezzo solito.');
    if (ch.water !== undefined) say(ch.water ? `In un’estate secca i campi chiederanno fino al ${r1(landView(game).water_dry[ch.water] * 100)}% in più d’acqua alla rete.` : 'Senz’acqua gli orti e gli agrumi vivono di pioggia: in un anno secco il raccolto si dimezza.');
    if (ch.stays !== undefined) say(ch.stays ? 'Le cascine affittano stanze: più visitatori, e un po’ più di viavai.' : 'Le cascine non affittano più stanze.');
    if (ch.feasts !== undefined) { const f = feastsAt(s, ch.feasts); say(`Feste: ${f.cost} fiorini l’anno, ${f.approval > 0 ? '+' : ''}${String(f.approval).replace('.', ',')} punti di gradimento${Math.abs(f.later - f.approval) >= .3 ? `, fra due anni ${f.later > 0 ? '+' : ''}${String(f.later).replace('.', ',')}` : ''}.`); } if (ch.team !== undefined) { const f = teamAt(game, ch.team); say(`Squadra: ${f.cost} fiorini l’anno; ci mette qualche stagione a farsi vedere.`); }
    if (!keys.length) return { ...out, unchanged: true }; if (i.preview) return out;
    ctx.live('country', q => { Object.assign(q, ch); }, { yearly: Math.max(0, extra), text: said(ch) }); return { ...out, land: s.country.land, water: s.country.water, stays: s.country.stays, feasts: s.country.feasts, team: s.country.team };
  }, { peek: i => !!i.preview, price: (ctx, i) => ({ yearly: Math.max(0, more(ctx, i)) }), say: i => said(i), example: { land: 'tutelata' } }),
];
function said(i) {
  const l = []; if (i.land) l.push(i.land === 'tutelata' ? 'campi tutelati' : 'campi aperti'); if (i.water !== undefined) l.push(`acqua ai campi: ${WATER[i.water]}`); if (i.stays !== undefined) l.push(i.stays ? 'stanze nei poderi' : 'niente stanze nei poderi'); if (i.feasts !== undefined) l.push(`fondo delle feste al ${i.feasts}%`); if (i.team !== undefined) l.push(`fondo della squadra al ${i.team}%`);
  const t = l.join(', '); return t ? t[0].toUpperCase() + t.slice(1) : 'Campagna e feste';
}
