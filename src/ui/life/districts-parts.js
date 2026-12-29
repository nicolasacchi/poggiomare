// A - Quartieri: small things that the window, the bar and the names on the map share.
import { h, s } from '../dom.js';
import { COLOURS, PATTERNS } from '../../core/life/districts-palette.js';

const LINES = [['M-3 9 9-3M3 15 15 3M-3 21 21-3M9 21 21 9'], ['M-3 9 9 21M-3-3 21 21M3-3 21 15M15-3 21 3'], ['M0 4h18M0 9.500h18M0 15h18'], ['M4 0v18M9.500 0v18M15 0v18'], ['M4.500 4.500h.01M13.500 4.500h.01M9 9h.01M4.500 13.500h.01M13.500 13.500h.01'], ['M0 6h18M0 12h18M6 0v18M12 0v18'], ['M-3 9 9-3M-3 21 21-3M9 21 21 9M-3 9 9 21M-3-3 21 21M9-3 21 9'], ['M2 4h5M11 4h5M6 9h6M2 14h5M11 14h5']];
/** The colour of a district with its pattern, as on the map. */
export function swatch(k, size = 26, props = {}) {
  const c = COLOURS[k] || COLOURS[0], p = c.pattern; return h('span', { class: 'd-sw', style: { '--dc': c.css, width: size + 'px', height: size + 'px' }, ...props }, s('svg', { viewBox: '0 0 18 18', width: size, height: size, 'aria-hidden': 'true' }, s('path', { d: LINES[p][0], fill: 'none', stroke: k >= 16 ? '#0006' : '#fffa', 'stroke-width': p === 4 ? 3.4 : 1.5, 'stroke-linecap': 'round' })));
}
export const colourName = k => `${COLOURS[k].name}, ${PATTERNS[COLOURS[k].pattern]}`;
export const listOf = app => app.game?.state.districts?.list || [];
export const findOf = (app, id) => listOf(app).find(d => d.id === id) || null;
