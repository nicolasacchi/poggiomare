// Five original council portraits drawn in SVG, in the style of a two-colour municipal print.
import { s } from './dom.js';
const INK = '#17324a', SK = ['#e6b48c', '#b97d57', '#d79c72', '#f0c6a2', '#8f5a3c'];
const p = (d, f, x = {}) => s('path', { d, fill: f || 'none', stroke: INK, 'stroke-width': 1.7, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...x });
const face = (sk, mood) => [
  p('M34 34c0-15 28-15 28 0 0 17-6 26-14 26S34 51 34 34z', sk), p('M42 58v9h12v-9', sk), p('M40 38c1-1 3-1 4 0M52 38c1-1 3-1 4 0', null, { 'stroke-width': 2.4 }), p('M48 39c-1 4-2 6 1 7'),
  p(mood > 0 ? 'M42 51c4 4 8 4 12 0' : mood < 0 ? 'M42 53c4-3.5 8-3.5 12 0' : 'M42 52h11'), p(mood < 0 ? 'M39 33l6 1.500M57 33l-6 1.5' : 'M39 33c2-2 4-2 6-1M51 32c2-1 4-1 6 1'),
];
const WHO = [
  { bg: '#d9b45b', skin: 0, pre: () => [p('M31 38C27 14 69 14 65 38c4 14 1 22-3 24H34c-4-2-7-10-3-24z', '#6b3f2a')], post: () => [p('M33 33c2-13 12-14 18-13 7 1 11 5 12 14-8 0-13-3-16-8-3 5-8 7-14 7z', '#6b3f2a'), p('M24 88c1-16 12-20 24-20s23 4 24 20z', '#1a6fa8'), p('M42 68l6 8 6-8', '#fbf5e6'), p('M37 38a5 5 0 1 0 .1 0zM54 38a5 5 0 1 0 .1 0zM47 39h2')] },
  { bg: '#7fb3a6', skin: 4, pre: () => [], post: () => [p('M33 34c-3-20 33-20 30 0-2-7-6-9-15-9s-13 2-15 9z', '#2a2523'), p('M28 27h40l-5-10c-9-4-21-4-30 0z', '#e8a33a'), p('M48 15v11'), p('M24 88c1-16 12-20 24-20s23 4 24 20z', '#e8a33a'), p('M36 70v18M60 70v18', null, { stroke: '#fbf5e6', 'stroke-width': 4 })] },
  { bg: '#c9d7de', skin: 3, pre: () => [p('M46 8a9 8 0 1 0 .1 0z', '#b9b4ad')], post: () => [p('M33 36c-3-24 33-24 30 0-3-9-9-12-15-12s-12 3-15 12z', '#cfcac2'), p('M24 88c1-16 12-20 24-20s23 4 24 20z', '#fbf5e6'), p('M39 69c0 12 18 12 18 0', null, { stroke: '#c8553d', 'stroke-width': 2.6 }), p('M48 78a3 3 0 1 0 .1 0z', '#c8553d'), p('M43 49.500h1M52 49.500h1')] },
  { bg: '#e2a08a', skin: 1, pre: () => [p('M30 30C32 8 64 8 66 30c8 4 4 16-2 16H32c-6 0-10-12-2-16z', '#3a2620')], post: () => [p('M33 33c3-11 27-11 30 0-5-4-10-5-15-5s-10 1-15 5z', '#3a2620'), p('M24 88c1-16 12-20 24-20s23 4 24 20z', '#2f8f6b'), p('M34 72c8 8 20 8 28 0l3 5c-10 9-24 9-34 0z', '#f0c14d'), p('M33 44a2 3 0 1 0 .1 0zM63 44a2 3 0 1 0 .1 0z', '#f0c14d')] },
  { bg: '#a9b78a', skin: 2, pre: () => [], post: () => [p('M35 44c0 22 7 24 13 24s13-2 13-24c-3 5-6 3-13 3s-10 2-13-3z', '#7a7067'), p('M43 53c3 2 7 2 10 0', null, { stroke: '#fbf5e6' }), p('M32 27c2-13 30-13 32 0 3 1 3 4 0 4H32c-3 0-3-3 0-4z', '#17324a'), p('M24 88c1-16 12-20 24-20s23 4 24 20z', '#17324a'), p('M36 70l12 10 12-10', null, { stroke: '#d9b45b', 'stroke-width': 2.5 }), p('M47 20l1-3 1 3 3 .3-2.2 2 .7 3-2.5-1.6-2.5 1.6.7-3-2.2-2z', '#d9b45b', { 'stroke-width': 0.8 })] },
];
/** @param i 0..4  @param mood -1|0|1 */
export function portrait(i, mood = 0, size = 72, name = '') {
  const w = WHO[((i % 5) + 5) % 5];
  return s('svg', { viewBox: '0 0 96 96', width: size, height: size, class: 'portrait', role: name ? 'img' : null, 'aria-label': name || null, 'aria-hidden': name ? null : 'true' },
    s('rect', { x: 3, y: 5, width: 90, height: 83, rx: 5, fill: w.bg, stroke: INK, 'stroke-width': 1.7 }), Array.from({ length: 9 }, (_, k) => s('line', { x1: 5, x2: 91, y1: 13 + k * 8, y2: 12 + k * 8, stroke: INK, 'stroke-opacity': 0.13 })), w.pre(), face(SK[w.skin], mood), w.post());
}
