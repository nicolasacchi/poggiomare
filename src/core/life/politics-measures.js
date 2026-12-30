// B - Elezioni: the things a mayor may promise, each measured by the game (the figures are METRICS of the scenarios) and with a word on what a serious promise is.
import { METRICS } from '../scenarios.js';
import { fmt, florins } from '../sim/util.js';

/** way: which direction is an improvement. step: the least that counts as a promise, besides 5% of what there is today. bold: a promise people will talk about. most: the end of the scale. */
export const MEASURES = {
  population: { way: '>=', step: 200, bold: 0.25 }, approval: { way: '>=', step: 4, bold: 12, most: 95 }, unemployment: { way: '<=', step: 2, bold: 5 }, pollution: { way: '<=', step: 2, bold: 8 }, crime: { way: '<=', step: 2, bold: 8 }, eq: { way: '>=', step: 5, bold: 18, most: 150 }, sheltered: { way: '>=', step: 5, bold: 20, most: 100 }, smoke: { way: '<=', step: 4, bold: 15 },
  leisure: { way: '>=', step: 2, bold: 6 }, tourism: { way: '>=', step: 150, bold: 0.4 }, debt: { way: '<=', step: 1000, bold: 0.5 }, neighbours: { way: '>=', step: 1, bold: 2, most: 4 }, cleanPower: { way: '>=', step: 10, bold: 0.5 }, dirtyPlants: { way: '<=', step: 1, bold: 2 }, vocation: { way: '>=', step: 1, bold: 2, most: 4 }, // J
};
/** The level of the vocation is a promise only where a direction has been chosen. */
export const known = (game, metric) => metric !== 'vocation' || !!game.state.vocation?.goal;
export const valueOf = (game, metric) => { const v = METRICS[metric]?.get(game); return Number.isFinite(v) ? v : 0; };
export const amount = (metric, v) => { const u = METRICS[metric]?.unit; return u === 'ƒ' ? florins(v) : u === '%' ? `${fmt(v)}%` : u ? `${fmt(v)}\u00a0${u}` : fmt(v); };
export const reached = ({ op, value }, v) => (op === '>=' ? v >= value : v <= value);
/** The nearest value that is a promise, starting from now. */
export const least = (metric, now) => { const m = MEASURES[metric], d = Math.max(m.step, Math.abs(now) * 0.05); return m.way === '>=' ? Math.ceil(now + d) : Math.floor(now - d); };
export const bold = (metric, now) => { const m = MEASURES[metric], d = Math.max(m.step * 1.5, m.bold < 1 ? Math.abs(now) * m.bold : m.bold), v = m.way === '>=' ? Math.min(m.most ?? Infinity, now + d) : Math.max(0, now - d); return Math.round(v); };
/** Can anything be promised about this today? Not when the scale is already at its end. */
export const open = (metric, now) => { const m = MEASURES[metric], v = least(metric, now); return m.way === '>=' ? v <= (m.most ?? Infinity) : v >= 0; };
/** Why this is not a promise, or null. */
export function idle(game, { metric, op, value }) {
  if (!Object.hasOwn(MEASURES, metric)) return 'Questa misura non si può promettere.'; if (!known(game, metric)) return 'Prima scegli una direzione in «Vocazione».'; const m = MEASURES[metric], now = valueOf(game, metric), l = METRICS[metric].label; if (op !== m.way) return `Per «${l}» si promette solo di migliorare: il verso è ${m.way}.`; if (m.most !== undefined && value > m.most || value < 0) return `«${l}» arriva al massimo a ${amount(metric, m.most ?? 0)}.`;
  if (reached({ op, value }, now)) return `È già così: oggi ${l.toLowerCase()} è ${amount(metric, now)}.`; if (!reached({ op, value: least(metric, now) }, value)) return `È troppo poco per chiamarla promessa: oggi è ${amount(metric, now)}, si parte da ${amount(metric, least(metric, now))}.`; return null;
}
export const promiseText = ({ metric, op, value }) => `${METRICS[metric]?.label || metric}: ${op === '>=' ? 'almeno' : 'non più di'} ${amount(metric, value)}`;
