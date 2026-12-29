// The colours of the districts of the town on show, for its map on the ground and on the small one (legends.js). Written by districts.js; without three.js, because the page of the windows reads it too.
import { COLOURS, inked } from '../../core/life/districts-palette.js';
const lin = v => (v / 255) ** 2.2;
export const tints = {
  /** By the number of a district: colour, and by the same number in linear light for the border. ahead: Map tile -> district, what the hand has painted and the server has not answered yet. */
  of: [], linear: [], cat: [], key: '', ahead: null,
  set(list) {
    const key = list.map(d => `${d.id}:${d.color}:${d.name}`).join('|'); if (key === this.key) return; this.key = key; this.of = []; this.linear = []; this.cat.length = 0; for (const d of list) { const c = COLOURS[d.color] || COLOURS[0]; this.of[d.id] = c; this.linear[d.id] = c.rgb.map(lin); this.cat.push([d.name, c.css]); }
  },
};
/** Colour of a tile. The pattern takes four tiles by four: it is read from afar, where the borders are thin. */
export function paint(w, i, out) {
  const d = tints.ahead?.get(i) ?? w.district?.[i] ?? 0, c = d && tints.of[d]; if (!c) { out[0] = 222; out[1] = 214; out[2] = 196; out[3] = 70; return; } const n = w.size, x = ((i % n - w.ox) % 4 + 4) % 4, y = ((((i / n) | 0) - w.oy) % 4 + 4) % 4, on = inked(c.pattern, (x + .5) / 4, (y + .5) / 4), [r, g, b] = c.rgb, dark = r + g + b < 420;
  if (on) { const k = dark ? .34 : -.2, m = v => (k > 0 ? v + (255 - v) * k : v * (1 + k)); out[0] = m(r); out[1] = m(g); out[2] = m(b); } else { out[0] = r; out[1] = g; out[2] = b; } out[3] = 215;
}
