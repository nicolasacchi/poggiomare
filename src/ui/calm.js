// What a small town has no use for yet waits one tap away: doors of «Registri», data maps, headings of the drawers. Pure, no DOM. Nothing is ever locked here: a fold opens with a tap, keys and links work as always.
import { LATE, headOf } from './catalogue.js';
export { LATE };
const some = l => !!l?.length, old = s => (s.population || 0) >= 3000 && (s.totalDays || 0) >= 1800, year = y => s => (s.year || 0) < y;
/** Does this door have something to say only later? One line each: true while there is nothing in it for this town. s: state, w: world. */
const LATER = {
  scenario: s => !s.scenario, signs: (s, w) => !some(w?.signs), honours: s => !s.honours?.merits && !some(s.honours?.proposals), works: s => (s.honours?.merits || 0) < 2 && !old(s),
  gulf: s => s.population < 1000, care: s => s.population < 600, country: s => s.population < 600, education: s => s.population < 1000, industry: s => s.population < 1000, politics: s => s.population < 1000,
  districts: s => !some(s.districts?.list) && s.population < 2000, heritage: s => !s.heritage?.f?.old && !old(s), lines: s => !some(s.lines?.list) && s.population < 2000, vocation: s => !s.vocation?.goal && !old(s), film: s => s.totalDays < 360, keys: () => true,
};
/** The same for the maps. */
const MAPS = {
  charge: year(2005), fibre: year(1990), mobile: year(1985), heat: s => s.population < 3000, rent: s => s.population < 1000, incomes: s => s.population < 1000, legality: s => s.population < 1000, wear: s => s.population < 600, drains: s => s.population < 600, crops: s => s.population < 600,
  districts: LATER.districts, heritage: LATER.heritage, lines: LATER.lines, vocation: LATER.vocation, growth: s => s.population < 500, transit: s => s.population < 500,
};
/** known(id): has it been opened before? A free game with everything open has nothing folded. */
const says = (table, id, s, w) => Object.hasOwn(table, id) && !!table[id](s, w);
export const doorLater = (id, s, w, known = () => false) => !!s && !s.sandbox && says(LATER, id, s, w) && !known(id);
export const mapLater = (id, s, w, known = () => false) => !!s && !s.sandbox && says(MAPS, id, s, w) && !known(id);
/** One or two are not worth a fold: they stay where they are. { near, far } of a list, in its order. */
export function fold(list, later) { const far = list.filter(later); return far.length < 2 ? { near: list, far: [] } : { near: list.filter(q => !far.includes(q)), far }; }
/** Are the tools under a heading in sight? tools: those under it. chosen: what the player did with it last time. A tool in hand is always in sight, and a need that shows opens homes and care (docs/vita/INSIEME.md, 6 and 12). */
export function headOpen(head, tools, s, { tool = null, chosen } = {}) {
  if (!LATE.includes(head) || !s || s.sandbox || s.editor || tools.includes(tool)) return true; if (typeof chosen === 'boolean') return chosen;
  if (['care', 'lodge'].includes(head) && (s.margins?.street || 0) >= 10) return true; return s.population >= 1000 && s.totalDays >= 720 && tools.some(t => (t.year || 0) <= s.year);
}
/** What is under a heading of a drawer. */
export const under = (head, tools) => tools.filter(t => headOf(t) === head);
/** Pure: the folds as they come out of the browser: names with yes or no, not too many. */
export const cleanFolds = o => Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {}).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && typeof v === 'boolean').slice(0, 120));
