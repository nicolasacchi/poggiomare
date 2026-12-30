// A - Centro storico (docs/VITA.md, 3).
import { obj, int, flag } from '../schema.js';
import { look, act, ground } from './common.js';
import { H, STATES, guarded, isOld, lasts, yearOf, ageOf, stateOf, careOf, upkeepOf, restoreCost, nameOf, lift, tourismOf } from '../../core/life/heritage.js';
import { districtAt } from '../../core/life/districts.js';
import { florins } from '../../core/sim/util.js';

const BUILDING = () => int('Numero dell\'edificio (in buildings o tile)', 1), { x0, y0, x1, y1 } = ground(), blank = () => ({ fund: 100 });
const found = (ctx, id) => ctx.w.buildings.get(id) || ctx.fail('not_found', `L'edificio ${id} non c'è più.`, 'I numeri degli edifici antichi sono in heritage; quelli di tutti in buildings.'), where = (ctx, b) => `${nameOf(b)} a ${b.x - ctx.w.ox},${b.y - ctx.w.oy}`;
const historic = (ctx, b) => { const d = districtAt(ctx.game, b.y * ctx.w.size + b.x); return d?.rules?.historic ? d : null; };
/** What the care of all the old buildings asks in a year, with the fund at `pct`. */
const careAll = (ctx, pct) => { let t = 0; for (const b of ctx.w.buildings.values()) if (b.decay !== undefined || isOld(ctx.s, b)) t += careOf(ctx.game, b); return Math.round(t * pct / 100); };
/** What the first use of the old town begins to cost: said once, before anybody is surprised by the accounts. */
const begins = ctx => (ctx.s.heritage ? {} : { note: `Da oggi il Comune si occupa delle case antiche: con il fondo al 100% la loro cura costa circa ${florins(careAll(ctx, 100))} l'anno. Il fondo si cambia con set_heritage_fund.` });
const told = (ctx, b) => { const { s, game } = ctx, d = historic(ctx, b), g = guarded(game, b), decay = Math.round(b.decay || 0); return { building: b.id, name: nameOf(b), x: b.x, y: b.y, year: yearOf(s, b), age: Math.floor(ageOf(s, b)), state: STATES[stateOf(s, b)], decay, protected: g, ...(g && !b.guard && d ? { protected_by: d.name } : {}), ...(b.abandoned ? { empty: true } : {}), yearly_care: Math.round(upkeepOf(game, b) * 10) / 10, ...(decay >= H.sound ? { restore_cost: restoreCost(b) } : {}) }; };

export const HERITAGE = [
  look('heritage', 'La città vecchia', 'Edifici antichi, tutelati, restaurati e trascurati, con quello che costano e quello che rendono. Una finestra x0, y0, x1, y1 limita l\'elenco.', () => obj({ x0, y0, x1, y1, limit: int('Quanti edifici', 1, 100, 20) }),
    (ctx, i) => {
      const { w, s } = ctx, r = i.x0 === undefined || i.y0 === undefined ? null : { x0: Math.min(i.x0, i.x1 ?? i.x0), y0: Math.min(i.y0, i.y1 ?? i.y0), x1: Math.max(i.x0, i.x1 ?? i.x0), y1: Math.max(i.y0, i.y1 ?? i.y0) }, all = []; for (const b of w.buildings.values()) if ((b.decay !== undefined || b.guard !== undefined || isOld(s, b)) && (!r || b.x + b.w > r.x0 && b.x <= r.x1 && b.y + b.h > r.y0 && b.y <= r.y1)) all.push(b);
      all.sort((a, b) => (b.decay || 0) - (a.decay || 0) || (a.builtDay ?? 0) - (b.builtDay ?? 0) || a.id - b.id); const f = s.heritage?.f, is = {}; for (const b of all) { const k = STATES[stateOf(s, b)]; is[k] = (is[k] || 0) + 1; } const list = all.slice(0, i.limit).map(b => told(ctx, b));
      return { in_use: !!s.heritage, fund: s.heritage?.fund ?? 100, yearly_cost: Math.round(s.budget.current.expense.heritage ?? 0), cost_at_100: careAll(ctx, 100), old_buildings: all.length, by_state: is, protected: all.filter(b => guarded(ctx.game, b)).length, lost: f?.lost || 0, charm: Math.round(f?.charm || 0), tourism_bonus_percent: Math.round(tourismOf(s) * 1000) / 10, buildings: list, ...(all.length > list.length ? { more: all.length - list.length } : {}), ...(s.heritage ? {} : { note: 'Finché nessuno tutela un edificio, regola il fondo o dichiara un centro storico, le case non invecchiano e non costano nulla.' }) };
    }),
  act('protect_building', 'Tutela un edificio', 'Un edificio tutelato non viene sostituito dalla crescita e non si demolisce; costa manutenzione. protect false toglie la tutela.', () => obj({ building: BUILDING(), protect: flag('false per togliere la tutela') }, ['building', 'protect']),
    (ctx, i) => {
      const { s, game } = ctx, b = found(ctx, i.building), d = historic(ctx, b), at = { x: b.x, y: b.y };
      if (i.protect) {
        if (!lasts(b)) ctx.refuse(`${nameOf(b)}: non è un edificio che si tutela. Si tutelano case, botteghe, officine e gli edifici pubblici che invecchiano con la città`); if (!isOld(s, b) && b.restored === undefined && b.decay === undefined) ctx.refuse(`${nameOf(b)} ha ${Math.floor(ageOf(s, b))} anni: si tutela dai ${H.old} in su`); if (b.guard) ctx.refuse(`${nameOf(b)} è già tutelato`);
        const more = begins(ctx), was = upkeepOf(game, b), yearly = s.heritage ? careOf(game, { ...b, guard: 1 }) * s.heritage.fund / 100 - was : careAll(ctx, 100); ctx.live('heritage', (h, edit) => { edit.building(b, { guard: 1 }); }, { blank, yearly: Math.ceil(yearly), text: `Tutelato: ${where(ctx, b)}`, ...at }); return { building: b.id, protected: true, yearly_care: Math.round(upkeepOf(game, b) * 10) / 10, effect: `Resta com'è: non si demolisce e la crescita non lo sostituisce. Entro ${H.near} caselle niente sale oltre il livello ${H.top}.`, ...more };
      }
      if (!b.guard) ctx.refuse(d ? `Questo edificio lo protegge il centro storico «${d.name}»: per toglierlo va cambiata la regola del quartiere` : `${nameOf(b)} non è tutelato`); const freed = !d; ctx.live('heritage', (h, edit) => { edit.building(b, { guard: undefined }); if (freed) h.lifted = lift(s, h.lifted, 1); }, { blank, text: `Tolta la tutela: ${where(ctx, b)}`, ...at });
      return { building: b.id, protected: guarded(game, b), ...(freed ? { note: 'Per sei mesi qualcuno se ne lamenterà.' } : { note: `Resta protetto dal centro storico «${d.name}».` }) };
    }, { say: (i, ctx) => { const b = ctx.w.buildings.get(i.building); return `${i.protect ? 'Tutela' : 'Toglie la tutela a'}: ${b ? where(ctx, b) : `edificio ${i.building}`}`; }, price: (ctx, i) => { const b = ctx.w.buildings.get(i.building); return b && i.protect ? { yearly: ctx.s.heritage ? careOf(ctx.game, { ...b, guard: 1 }) * ctx.s.heritage.fund / 100 : careAll(ctx, 100) } : 0; }, example: { building: 120, protect: true } }),
  act('restore_building', 'Restaura un edificio', 'Paga un restauro: l\'edificio torna sano e per qualche anno si vede. preview dice il prezzo soltanto.', () => obj({ building: BUILDING(), preview: flag('Solo il prezzo', false) }, ['building']),
    (ctx, i) => {
      const { s } = ctx, b = found(ctx, i.building), cost = restoreCost(b), decay = Math.round(b.decay || 0); if (!lasts(b)) ctx.refuse(`${nameOf(b)}: non è un edificio che si restaura`); if ((b.decay || 0) < H.sound) { if (i.preview) return { building: b.id, decay, needed: false, note: 'Sta già bene.' }; ctx.refuse(`${nameOf(b)}: sta già bene. Si restaura quando i muri ne hanno bisogno`); }
      if (i.preview) return { building: b.id, decay, needed: true, cost, enough_money: s.sandbox || s.funds >= cost }; const r = ctx.live('heritage', (h, edit) => { edit.building(b, { decay: 0, restored: s.totalDays }); }, { blank, cost, text: `Restaurato: ${where(ctx, b)}`, x: b.x, y: b.y }); return { building: b.id, cost: r.cost, decay: 0, was: decay };
    }, { peek: i => i.preview, say: (i, ctx) => { const b = ctx.w.buildings.get(i.building); return `Restaura: ${b ? where(ctx, b) : `edificio ${i.building}`}`; }, price: (ctx, i) => { const b = ctx.w.buildings.get(i.building); return b ? restoreCost(b) : 0; }, example: { building: 120 } }),
  act('set_heritage_fund', 'Fondo per i restauri', 'Quanto la città spende ogni anno per tenere sane le case antiche, in percentuale del necessario.', () => obj({ percent: int('Percentuale', 0, 150) }, ['percent']),
    (ctx, i) => {
      const { s } = ctx, was = s.heritage?.fund, yearly = careAll(ctx, i.percent), before = s.heritage ? careAll(ctx, was) : 0; if (was === i.percent) return { fund: i.percent, yearly_cost: yearly, unchanged: true };
      ctx.live('heritage', h => { h.fund = i.percent; }, { blank, yearly: Math.max(0, yearly - before), text: `Fondo per i restauri al ${i.percent}%` }); return { fund: i.percent, yearly_cost: yearly, effect: i.percent < 50 ? 'Le case antiche si rovineranno in una ventina d\'anni, e poi qualcuna cadrà.' : i.percent < 95 ? 'Le case antiche si rovinano piano: ogni tanto servirà un restauro.' : i.percent <= 106 ? 'Le case antiche restano come sono.' : 'Le case antiche migliorano un poco ogni anno.' };
    }, { say: i => `Fondo per i restauri al ${i.percent}%`, price: (ctx, i) => ({ yearly: Math.max(0, careAll(ctx, i.percent) - (ctx.s.heritage ? careAll(ctx, ctx.s.heritage.fund) : 0)) }), example: { percent: 100 } }),
];
