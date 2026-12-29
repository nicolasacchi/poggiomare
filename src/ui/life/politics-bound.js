// B - Elezioni: what the people have decided cannot be moved. A control that is bound stays where it is, only as far as it may go, with the reason beside it. Asks the same `barred` that the server asks.
import { h } from '../dom.js';
import { barred } from '../../core/life/index.js';

/** Pure: how far a figure may go. ask(v): the reason why not, or null. Gives { lo, hi, why }; without why nothing is bound. */
export function reach(ask, { min, max, step = 1 }) { let lo = null, hi = null, why = null; for (let v = min; v <= max + 1e-9; v += step) { const no = ask(Math.round(v * 100) / 100); if (no) why ||= no; else { lo ??= v; hi = v; } } return lo === null ? { lo: min, hi: max, why } : { lo, hi, why }; }
/** For a slider: { min, max, note }, where note is what to write under it. */
/** A slider keeps its whole run, but its knob does not go past what a vote has bound. */
export function tie(el, { min, max }) { const hold = () => { const v = +el.input.value; if (v < min || v > max) el.input.value = Math.max(min, Math.min(max, v)); }; for (const e of ['input', 'change']) el.input.addEventListener(e, hold, true); return el; }
export function limits(game, command, inputOf, range) { const { lo, hi, why } = reach(v => barred(game, command, inputOf(v)), range); return { min: lo, max: hi, note: why && h('p', { class: 'pv-bound' }, why) }; }
export const whyNot = (game, command, input) => barred(game, command, input);
