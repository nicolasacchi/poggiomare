// Small pieces the council window, the proposal and the keys have in common.
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { DEPARTMENTS } from '../../core/council/departments.js';
/** The seal of a department: its colour and always its icon. */
export const badge = (dept, size = 18) => h('span', { class: 'dept-badge', style: { '--dc': dept ? DEPARTMENTS[dept].col : 'var(--ink2)' } }, icon(dept ? DEPARTMENTS[dept].icon : 'person', size));
/** Beside the name of whoever is not a person. */
export const program = () => h('span', { class: 'tone-pill bot-pill' }, icon('program', 15), 'programma');
/** What somebody wrote: always between quotes, always his. */
export const quote = t => t && h('p', { class: 'said' }, `«${t}»`);
