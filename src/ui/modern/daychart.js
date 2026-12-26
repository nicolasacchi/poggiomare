// Twenty-four hours in columns. Colours checked for colour-blind separation on the paper of the sheets, in the order in which they touch; hatching and the
// written legend say the same thing a second time. One drawing for the day of electricity, one for the traffic of a street.
import { h, s, fmt, fmt1, isPhone, nextId } from '../dom.js';
import { niceTicks, dataTable } from '../charts.js';
/** Bottom to top. */
export const SOURCES = [
  { k: 'other', name: 'Altre centrali', color: '#6f4fb0' }, { k: 'import', name: 'Comprata dai vicini', color: '#cf5a35', hatch: 45 }, { k: 'wind', name: 'Vento', color: '#1a6fa8' }, { k: 'sun', name: 'Sole e tetti', color: '#b9850a' }, { k: 'battery', name: 'Accumulatori', color: '#1f8f72', hatch: -45 },
];
export const hourName = q => `${String(q).padStart(2, '0')}:00`;
/** Pure: totals of a day. short: what nobody gives; over: what exceeds the demand and the batteries. */
export function dayTotals(rows) {
  const t = { demand: 0, lack: 0, over: 0, charged: 0, parts: Object.fromEntries(SOURCES.map(q => [q.k, 0])), top: 0 };
  for (const r of rows) { const give = SOURCES.reduce((a, q) => a + Math.max(0, r[q.k]), 0), charge = Math.max(0, -r.battery); t.demand += r.demand; t.charged += charge; t.lack += lackOf(r); t.over += Math.max(0, give - charge - r.demand); for (const q of SOURCES) t.parts[q.k] += Math.max(0, r[q.k]); t.top = Math.max(t.top, r.demand, give); }
  return t;
}
/** Pure: megawatts missing in an hour. Below a hundredth of the demand it is only rounding. */
export const lackOf = r => { const v = r.demand + Math.max(0, -r.battery) - SOURCES.reduce((a, q) => a + Math.max(0, r[q.k]), 0); return v > Math.max(.3, r.demand * .01) ? v : 0; };
const huge = () => document.body.classList.contains('huge');
/** The same day in figures, for those who prefer a table or listen to it. */
export const dayTable = rows => dataTable(['Ora', 'Richiesta', ...SOURCES.map(q => q.name), 'Manca'], rows.map((r, q) => [hourName(q), fmt(r.demand), ...SOURCES.map(k => (r[k.k] < -.5 ? `−${fmt(-r[k.k])}` : fmt(r[k.k]))), fmt(lackOf(r))]), 'Megawatt ora per ora. Un segno meno vuol dire accumulatori in carica.');
export const chartWidth = () => (isPhone() ? (huge() ? 250 : 352) : 560);

/** Shared skeleton: axis, columns drawn by `paint(hour, x, width, Y)`, a readout for pointer, finger and arrow keys. */
function hours({ top, low = 0, height, title, unit, paint, read, mark, keep, width = chartWidth() }) {
  const m = { l: 44, r: 8, t: 18, b: 24 }, W = width - m.l - m.r, H = height - m.t - m.b, cw = W / 24;
  const ty = niceTicks(0, top, 4), lo = low < 0 ? Math.min(low, -ty.at(-1) * .05) : 0, hi = ty.at(-1), X = q => m.l + q * cw, Y = v => m.t + H - (v - lo) / (hi - lo || 1) * H;
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart td-chart', role: 'group', 'aria-roledescription': 'grafico', tabindex: 0, 'data-k': 'chart', 'aria-label': `${title} Con le frecce si legge ora per ora.` });
  for (const v of ty) svg.append(s('line', { x1: m.l, x2: width - m.r, y1: Y(v), y2: Y(v), class: v === 0 ? 'ax0' : 'grid' }), s('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
  svg.append(s('text', { x: m.l - 6, y: 11, 'text-anchor': 'end' }, unit));
  for (const q of width < 300 ? [0, 12] : [0, 6, 12, 18]) svg.append(s('text', { x: X(q) + cw / 2, y: height - 7, 'text-anchor': q ? 'middle' : 'start' }, `ore ${q}`)); svg.append(s('text', { x: width - m.r, y: height - 7, 'text-anchor': 'end' }, '23'));
  for (let q = 0; q < 24; q++) svg.append(...paint(q, X(q) + cw * .09, cw * .82, Y));
  if (mark != null) svg.append(s('path', { d: `M${X(mark) + cw / 2 - 5} ${m.t - 11}h10l-5 7z`, class: 'td-peak' }));
  return { svg, X, Y, cw, wrap() {
    const box = s('rect', { y: m.t, height: H, width: cw, class: 'td-cur', visibility: 'hidden' }), tip = h('div', { class: 'chart-tip', hidden: true, 'aria-live': 'polite' }), el = h('div', { class: 'chart-wrap' }, svg, tip); svg.append(box); let cur = mark ?? 12;
    const show = q => { cur = Math.max(0, Math.min(23, q)); if (keep) keep.at = cur; box.setAttribute('x', X(cur)); box.setAttribute('visibility', 'visible'); tip.replaceChildren(h('b', null, hourName(cur)), ...read(cur).map(([n, v, c]) => h('span', null, c && h('i', { class: 'sw', style: { '--c': c } }), n, h('em', null, v)))); tip.hidden = false; const f = (X(cur) + cw / 2) / width; tip.style.left = f * 100 + '%'; tip.style.transform = `translateX(${f > .5 ? 'calc(-100% - 12px)' : '12px'})`; };
    const hide = () => { if (keep) keep.at = null; tip.hidden = true; box.setAttribute('visibility', 'hidden'); }, at = e => { const r = svg.getBoundingClientRect(); show(Math.floor(((e.clientX - r.left) / r.width * width - m.l) / cw)); };
    svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at); svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); }); svg.addEventListener('blur', hide); svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) show(cur); });
    svg.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1, PageUp: -6, PageDown: 6, Home: -24, End: 24 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); show(cur + d); } }); if (keep?.at != null) show(keep.at); return el;
  } };
}
const hatch = (id, turn, color) => s('pattern', { id, width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: `rotate(${turn})` }, s('rect', { width: 5, height: 5, fill: color }), s('rect', { width: 1.4, height: 5, fill: '#fbf5e6', opacity: .75 }));
/** rows: grid.hours. top: shared height of the scale, so that two days can be compared. */
export function dayChart(rows, { title, top, mark, keep }) {
  const id = nextId('dc'), T = dayTotals(rows), low = -Math.max(0, ...rows.map(r => -r.battery)), used = SOURCES.filter(q => T.parts[q.k] > 0 || q.k === 'battery' && T.charged > 0), fill = q => (q.hatch ? `url(#${id}-${q.k})` : q.color);
  const c = hours({ keep, top: top || T.top, low, height: isPhone() ? 220 : innerHeight < 960 ? 226 : 250, title, unit: 'MW', mark,
    paint: (h0, x, w, Y) => { const r = rows[h0], out = []; let v = 0; for (const q of used) { const a = Math.max(0, r[q.k]); if (a > 0) { const y = Y(v + a), g = Math.max(.4, Y(v) - y - (v ? 1 : 0)); out.push(s('rect', { x, y, width: w, height: g, fill: fill(q) })); v += a; } } const k = lackOf(r); if (k) out.push(s('rect', { x, y: Y(v + k), width: w, height: Math.max(1, Y(v) - Y(v + k)), class: 'td-lack' })); if (r.battery < 0) out.push(s('rect', { x, y: Y(0), width: w, height: Math.max(1, Y(r.battery) - Y(0)), fill: fill(SOURCES[4]), opacity: .55 })); return out; },
    read: h0 => { const r = rows[h0], k = lackOf(r); return [['Richiesta', fmt1(r.demand) + ' MW', 'var(--ink)'], ...used.filter(q => Math.abs(r[q.k]) >= .1).map(q => [q.k === 'battery' && r.battery < 0 ? 'In carica' : q.name, fmt1(Math.abs(r[q.k])) + ' MW', q.color]), ...(k ? [['Manca', fmt1(k) + ' MW', 'var(--bad)']] : [])]; } });
  c.svg.prepend(s('defs', null, used.filter(q => q.hatch).map(q => hatch(`${id}-${q.k}`, q.hatch, q.color))));
  const pts = rows.flatMap((r, q) => { const y = c.Y(r.demand).toFixed(1); return [`${c.X(q).toFixed(1)},${y}`, `${(c.X(q) + c.cw).toFixed(1)},${y}`]; }).join(' ');
  c.svg.append(s('polyline', { points: pts, class: 'td-halo' }), s('polyline', { points: pts, class: 'td-line' }));
  const all = Object.values(T.parts).reduce((a, v) => a + v, 0) || 1;
  const key = h('ul', { class: 'td-key' }, h('li', null, h('i', { class: 'td-dash', 'aria-hidden': 'true' }), 'Richiesta', h('b', null, `${fmt(T.demand)} MWh`)), used.map(q => h('li', null, h('i', { class: 'sw' + (q.hatch ? q.hatch > 0 ? ' h1' : ' h2' : ''), style: { '--c': q.color } }), q.name, h('b', null, `${fmt(T.parts[q.k])} MWh, ${Math.round(T.parts[q.k] / all * 100)}%`))), T.lack > 0 && h('li', { class: 'tone-bad' }, h('i', { class: 'sw td-lk' }), 'Manca', h('b', null, `${fmt(T.lack)} MWh`)));
  return h('figure', { class: 'td-fig' }, c.wrap(), key);
}
/** Vehicles an hour on a street. keep: {at} remembers the hour being read when the sheet is rebuilt, so that the readout stays. */
export function flowChart(list, peak, title, keep) {
  const c = hours({ keep, width: Math.min(352, chartWidth()), top: Math.max(4, ...list), height: 150, title, unit: 'mezzi', mark: peak, paint: (q, x, w, Y) => [s('rect', { x, y: Y(list[q]), width: w, height: Math.max(.5, Y(0) - Y(list[q])), rx: 1.5, class: q === peak ? 'td-col on' : 'td-col' })], read: q => [['Mezzi', fmt(list[q])]] });
  return h('figure', { class: 'td-fig' }, c.wrap());
}
