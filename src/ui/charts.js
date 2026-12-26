// SVG charts: one axis, 2px lines, hover crosshair, keyboard readout. Palette validated for colour-blind separation on --paper.
import { h, s, compact, fmt, isPhone } from './dom.js';
export const SERIES = ['#1a6fa8', '#cf5a35', '#1f8f72', '#b9850a', '#6f4fb0', '#c4508a'];
const DASH = ['', '7 3', '2 3', '10 3 2 3', '', '7 3'];
export function niceTicks(lo, hi, n = 4) {
  if (!(hi > lo)) { hi = lo + 1; }
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= raw) || raw;
  const out = []; for (let v = Math.floor(lo / st) * st; v < hi + st * 0.999; v += st) out.push(+v.toFixed(8)); return out;
}
/** Pure: ticks whose written labels all differ. A series that hardly moves gets a wider scale, not the same number five times; whole figures get whole steps, because 63, 65, 68, 70 look uneven. */
export function axis(lo, hi, format) {
  const whole = format(0.5) === format(0) || format(0.5) === format(1), twin = l => new Set(l.map(format)).size < l.length || (whole && l.some(v => !Number.isInteger(v))); let t = niceTicks(lo, hi); for (let n = 3; n > 1 && twin(t); n--) t = niceTicks(lo, hi, n);
  for (let k = 0; k < 8 && twin(t); k++) { const grow = (hi - lo || 1) / 2; lo = lo >= 0 ? Math.max(0, lo - grow) : lo - grow; hi += grow; t = niceTicks(lo, hi, 2); } return t;
}
/** Halve a series by bucket averages so that long histories stay light. */
export function thin(arr, max = 240) {
  if (arr.length <= max) return arr.map((v, i) => [i, v]);
  const k = arr.length / max, out = [];
  for (let i = 0; i < max; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)); let t = 0; for (let j = a; j < b; j++) t += arr[j]; out.push([(a + b - 1) / 2, t / (b - a)]); }
  return out;
}
export function lineChart({ series, labelAt, width = isPhone() ? 352 : 640, height = 260, format = compact, title }) {
  if (width < 400) height = Math.min(height, 210);
  const len = Math.max(0, ...series.map(q => q.data.length));
  if (!series.length || len < 2) return h('p', { class: 'empty' }, series.length ? 'Il grafico si disegna dopo i primi due mesi di gestione.' : 'Scegli almeno una serie qui sotto.');
  const m = { l: 58, r: 14, t: 12, b: 26 }, W = width - m.l - m.r, H = height - m.t - m.b;
  let lo = Infinity, hi = -Infinity; for (const q of series) for (const v of q.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo > 0 && lo < hi * 0.6) lo = 0; if (lo === hi) { hi += 1; lo -= lo ? 1 : 0; }
  const ty = axis(lo, hi, format); lo = ty[0]; hi = ty.at(-1);
  const X = i => m.l + (i / (len - 1)) * W, Y = v => m.t + H - ((v - lo) / (hi - lo)) * H;
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart', role: 'img', tabindex: 0, 'aria-label': title });
  for (const v of ty) svg.append(s('line', { x1: m.l, x2: width - m.r, y1: Y(v), y2: Y(v), class: v === 0 ? 'ax0' : 'grid' }), s('text', { x: m.l - 7, y: Y(v) + 4, 'text-anchor': 'end' }, format(v)));
  const nx = Math.min(width < 400 ? 3 : 5, len); for (let k = 0; k < nx; k++) { const i = Math.round(k * (len - 1) / (nx - 1 || 1)); svg.append(s('text', { x: X(i), y: height - 7, 'text-anchor': k === 0 ? 'start' : k === nx - 1 ? 'end' : 'middle' }, labelAt(i))); }
  for (const q of series) {
    const off = len - q.data.length, pts = thin(q.data).map(([i, v]) => `${X(i + off).toFixed(1)},${Y(v).toFixed(1)}`);
    svg.append(s('polyline', { points: pts.join(' '), fill: 'none', stroke: q.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': DASH[q.slot ?? 0] || null }),
      s('circle', { cx: X(len - 1), cy: Y(q.data.at(-1)), r: 4, fill: q.color, stroke: 'var(--paper)', 'stroke-width': 2 }));
  }
  const cross = s('line', { y1: m.t, y2: m.t + H, class: 'cross', visibility: 'hidden' }), tip = h('div', { class: 'chart-tip', hidden: true, role: 'status' });
  svg.append(cross);
  const wrap = h('div', { class: 'chart-wrap' }, svg, tip); let cur = len - 1;
  const show = i => {
    cur = Math.max(0, Math.min(len - 1, i)); const x = X(cur);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('b', null, labelAt(cur)), ...series.map(q => h('span', null, h('i', { class: 'sw', style: { '--c': q.color } }), q.name, h('em', null, q.data[cur - (len - q.data.length)] == null ? 'n.d.' : format(q.data[cur - (len - q.data.length)])))));
    tip.hidden = false; const f = x / width; tip.style.left = f * 100 + '%'; tip.style.transform = `translateX(${f > 0.55 ? 'calc(-100% - 10px)' : '10px'})`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(); show(Math.round((((e.clientX - r.left) / r.width) * width - m.l) / W * (len - 1))); });
  svg.addEventListener('pointerdown', e => { const r = svg.getBoundingClientRect(); show(Math.round((((e.clientX - r.left) / r.width) * width - m.l) / W * (len - 1))); });
  svg.addEventListener('pointerleave', hide); svg.addEventListener('blur', hide); svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) show(cur); });
  svg.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1, PageUp: -12, PageDown: 12 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); show(cur + d); } });
  return wrap;
}
export function spark(data, { w = 90, ht = 24, color = 'var(--sea)' } = {}) {
  const el = s('svg', { viewBox: `0 0 ${w} ${ht}`, width: w, height: ht, class: 'spark', 'aria-hidden': 'true' });
  if (!data || data.length < 2) return el;
  const d = data.slice(-48), lo = Math.min(...d), hi = Math.max(...d);
  el.append(s('polyline', { points: d.map((v, i) => `${(2 + i / (d.length - 1) * (w - 4)).toFixed(1)},${(ht - 3 - ((v - lo) / (hi - lo || 1)) * (ht - 6)).toFixed(1)}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 1.8, 'stroke-linejoin': 'round' })); return el;
}
/** Horizontal bars, single measure, value at the tip. */
export function bars(rows, { format = fmt, color = SERIES[0], max } = {}) {
  max ||= Math.max(1, ...rows.map(r => Math.abs(r.value)));
  return h('ul', { class: 'bars' }, rows.map(r => h('li', { title: `${r.label}: ${format(r.value)}` }, h('span', null, r.label), h('div', { class: 'bar-track' }, h('i', { style: { width: Math.min(100, Math.abs(r.value) / max * 100) + '%', background: r.color || color } })), h('b', null, format(r.value)))));
}
export function meter(value, max, { invert = false, label } = {}) {
  const f = max > 0 ? Math.max(0, Math.min(1, value / max)) : value > 0 ? 1 : 0, bad = invert ? 1 - f : f, tone = bad > 0.97 ? 'bad' : bad > 0.82 ? 'warn' : 'ok';
  return h('div', { class: `meter t-${tone}`, role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': Math.round(max), 'aria-valuenow': Math.round(value), 'aria-label': label }, h('i', { style: { width: f * 100 + '%' } }));
}
export const dataTable = (head, rows, caption) => h('div', { class: 'table-wrap', tabindex: 0 }, h('table', null, caption && h('caption', null, caption), h('thead', null, h('tr', null, head.map(c => h('th', { scope: 'col' }, c)))), h('tbody', null, rows.map(r => h('tr', null, r.map((c, i) => h(i ? 'td' : 'th', i ? null : { scope: 'row' }, c)))))));
