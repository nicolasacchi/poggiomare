// DOM helpers. Every string child becomes a text node: user text can never turn into markup.
const SVGNS = 'http://www.w3.org/2000/svg';
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  apply(el, props); add(el, kids); return el;
}
export function s(tag, props, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in props || {}) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  add(el, kids); return el;
}
function apply(el, props) {
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') for (const p in v) el.style.setProperty(p, v[p]);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (['value', 'checked', 'disabled', 'selected', 'hidden', 'tabIndex'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}
/** The rules write straight apostrophes; on paper they are curly, except in what is meant to be typed. */
export const curly = t => String(t).replaceAll("'", '’');
export function add(el, kids) {
  const raw = /^(code|pre|kbd)$/i.test(el.tagName);
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.appendChild(c.nodeType ? c : document.createTextNode(raw ? String(c) : curly(c)));
  return el;
}
/** Empties el and returns a filler that accepts nested arrays, null and false. */
export const clear = el => { el.replaceChildren(); return { append: (...k) => add(el, k) }; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const num = v => (Number.isFinite(+v) ? +v : 0);

const nf = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const nf1 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1, useGrouping: 'always' });
export const fmt = v => nf.format(Math.round(num(v)));
export const fmt1 = v => nf1.format(num(v));
export const money = v => `${num(v) < 0 ? '−' : ''}ƒ\u00a0${nf.format(Math.abs(Math.round(num(v))))}`;
export const signed = v => `${num(v) >= 0 ? '+' : '−'}ƒ\u00a0${nf.format(Math.abs(Math.round(num(v))))}`;
/** A figure with its unit, money and percentages the way they are written elsewhere. */
export const measured = (v, unit) => unit === 'ƒ' ? money(v) : unit === '%' ? pct(v) : fmt(v) + (unit ? '\u00a0' + unit : '');
export const compact = v => {
  v = num(v); const a = Math.abs(v);
  if (a >= 1e9) return nf1.format(v / 1e9) + ' mrd'; if (a >= 1e6) return nf1.format(v / 1e6) + ' mln';
  if (a >= 1e4) return nf1.format(v / 1e3) + ' mila'; return a < 10 && v % 1 ? nf1.format(v) : nf.format(v);
};
export const pct = v => nf.format(num(v)) + '%';

/** Strip control and bidi characters, collapse whitespace, cut. */
export function cleanText(v, max = 40) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** What a register shows while the server has not answered yet. */
export const waiting = (t = 'Un momento…') => h('p', { class: 'empty', role: 'status' }, t);

let uid = 0;
export const nextId = p => `${p}-${++uid}`;

/** Accessible labelled range. onInput fires live, onChange on release. */
export function slider({ label, min = 0, max = 100, step = 1, value, format = v => v, onInput, onChange, hint }) {
  const id = nextId('sl');
  const out = h('output', { for: id, class: 'sl-out' }, format(value));
  const input = h('input', { type: 'range', id, min, max, step, value });
  const paint = () => {
    const v = +input.value; out.textContent = format(v);
    input.style.setProperty('--fill', ((v - min) / (max - min || 1)) * 100 + '%'); input.setAttribute('aria-valuetext', String(format(v)));
  };
  input.addEventListener('input', () => { paint(); onInput?.(+input.value); });
  input.addEventListener('change', () => onChange?.(+input.value));
  input.value = value; paint();
  const el = h('div', { class: 'slider' }, h('label', { for: id }, label, hint && h('small', null, hint)), out, input);
  el.set = v => { if (document.activeElement !== input) { input.value = v; paint(); } };
  el.input = input; return el;
}
export function toggle({ label, desc, value, onChange, disabled, extra }) {
  const id = nextId('tg');
  const input = h('input', { type: 'checkbox', role: 'switch', id, checked: !!value, disabled: !!disabled, onchange: () => onChange(input.checked, input) });
  const el = h('div', { class: 'toggle' + (disabled ? ' is-off' : '') }, h('label', { for: id }, h('span', { class: 'tg-name' }, label), desc && h('small', null, desc)), extra, h('span', { class: 'tg-box' }, input, h('i', { 'aria-hidden': 'true' })));
  el.input = input; return el;
}
export function segmented({ label, options, value, onChange }) {
  const name = nextId('sg');
  const el = h('fieldset', { class: 'segmented' }, h('legend', null, label),
    h('div', null, options.map(([v, text, dis]) => h('label', null, h('input', { type: 'radio', name, value: v, checked: v === value, disabled: !!dis, onchange: () => onChange(v) }), h('span', null, text)))));
  return el;
}
export const btn = (label, onclick, cls = '', props = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...props }, label);

/** Focusable descendants, in order. */
export const focusables = root => [...root.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')]
  .filter(e => !e.disabled && e.tabIndex >= 0 && e.getClientRects().length);
/** Arrow-key roving inside a tablist. */
export function roving(list, selector = '[role=tab]') {
  list.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    const it = [...list.querySelectorAll(selector)], i = it.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); e.stopPropagation(); it[(i + d + it.length) % it.length].focus();
  });
}
export const isPhone = () => matchMedia('(max-width: 720px), (max-height: 500px)').matches;
export const isCoarse = () => !!globalThis.matchMedia?.('(pointer: coarse)').matches;
