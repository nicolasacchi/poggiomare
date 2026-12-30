// J - Vocazioni (docs/vita/J-vocazioni.md, 8).
import { obj, int, pick } from '../schema.js';
import { look, act } from './common.js';
import { P, VOC, VOCATIONS as TABLE, pushCost } from '../../core/life/vocation-table.js';
import { picture, suits, waits, brief } from '../../core/life/vocation-view.js';
import { fmt, dateLabel } from '../../core/sim/util.js';

export const VOCATIONS = [...VOC];
const on = ctx => ctx.s.vocation || ctx.refuse('La vocazione è spenta in questa città'), name = k => `«${TABLE[k].name}»`;
/** The day after a number of days from now, as it is read in a sentence. */
const later = (s, days) => { const d = s.year * 360 + s.month * 30 + s.day - 1 + days; return dateLabel({ year: Math.floor(d / 360), month: Math.floor(d / 30) % 12, day: d % 30 + 1 }); };
/** The price in a year of what is asked, as it is now. */
const yearly = (s, k, effort, train) => (k ? Math.round(pushCost(s, effort, train)) : 0);
const asked = (s, i) => { const V = s.vocation, k = i.vocation === 'nessuna' ? null : i.vocation; return { k, effort: i.effort ?? V.effort, train: i.training ?? V.train }; };

export const VOCATION = [
  look('vocation', 'La vocazione della città', 'Per che cosa la città è conosciuta, quanto è brava e quanto ne dipende, che cosa manca per crescere, quanto costa e quanto rende. Con vocation, una sola in dettaglio, con i motivi (why) e i passi che la aiuterebbero di più, con il loro comando (missing). Senza, a una chiave racconta per intero solo la direzione scelta o la più forte, e delle altre una riga.', () => obj({ vocation: pick('Quale', VOCATIONS) }), (ctx, i) => {
    on(ctx); const p = picture(ctx.game, { only: i.vocation ?? null }); if (i.vocation || !ctx.host?.who?.().program) return p; // eight cards in full are a long read every month
    return { ...p, vocations: p.vocations.map(q => (q.id === p.focus ? q : { id: q.id, name: q.name, fit: q.fit, fit_text: q.fit_text, ...(q.roots ? { roots: q.roots } : {}), level: q.level, ...(q.strength === undefined ? {} : { strength: q.strength, market: q.market, trend: q.trend, share: q.share, year_value: q.year_value }) })), more: 'Una vocazione per intero: vocation con il suo id.' };
  }),
  act('set_vocation', 'Scegli una direzione', `La vocazione su cui puntare, o nessuna, con quanto impegno (1 leggera, 2 decisa, 3 a testa bassa) e quanti corsi per chi lavora. Una direzione nuova si può prendere una volta ogni due anni; toglierla, sempre.`, () => obj({ vocation: pick('Quale, oppure nessuna', [...VOCATIONS, 'nessuna']), effort: int('Impegno', 1, 3), training: int('Corsi, in percento', 0, 150) }, ['vocation']), (ctx, i) => {
    const V = on(ctx), { s, sim } = ctx, { k, effort, train } = asked(s, i), was = V.goal ?? null; if (k === was && effort === V.effort && train === V.train) return { vocation: k, effort, training: train, unchanged: true };
    if (k && k !== was) { const fit = suits(sim, k), left = V.from === undefined ? 0 : P.CHANGE_DAYS - (s.totalDays - V.from); if (fit.fit === 'no') ctx.refuse(fit.text); if (left > 0) ctx.refuse(`Hai scelto una direzione da poco: prima del ${later(s, left)} non se ne accorgerebbe nessuno`); }
    const before = yearly(s, was, V.effort, V.train), after = yearly(s, k, effort, train);
    ctx.live('vocation', slot => { if (k) slot.goal = k; else delete slot.goal; slot.effort = effort; slot.train = train; if (k && k !== was) slot.from = s.totalDays; }, { yearly: Math.max(0, after - before), text: k ? `La città punta su ${name(k)}` : 'La città non punta più su un mestiere solo' });
    const fit = k && suits(sim, k), wait = k && waits(s, k), warnings = [fit?.fit === 'hard' && fit.text, wait].filter(Boolean); return { vocation: k, effort, training: train, yearly_cost: wait ? 0 : after, ...(k ? { gives: TABLE[k].good, takes: TABLE[k].bad } : { note: 'Quello che la città ha imparato resta, e svanisce piano.' }), ...(warnings.length ? { warnings } : {}) };
  }, { example: { vocation: 'mare', effort: 2 }, price: (ctx, i) => { const { s } = ctx; if (!s.vocation) return 0; const { k, effort, train } = asked(s, i), V = s.vocation; return { yearly: Math.max(0, yearly(s, k, effort, train) - yearly(s, V.goal ?? null, V.effort, V.train)) }; }, say: i => (i.vocation === 'nessuna' ? 'Non puntare più su un mestiere solo' : `Puntare su ${name(i.vocation)}${i.effort ? `, impegno ${['', 'leggero', 'deciso', 'a testa bassa'][i.effort]}` : ''}${i.training === undefined ? '' : `, corsi al ${i.training}%`}`) }),
];
/** For status. */
export const vocationBrief = s => { const b = brief(s); return b ? { vocation: { ...b, best: b.best && TABLE[b.best].name, goal: b.goal && TABLE[b.goal].name } } : {}; };
export { fmt };
