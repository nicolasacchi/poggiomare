// The map «Mestieri» on the ground and on the small map (legends.js). Without three.js, because the page of the windows reads it too. The colour is never alone: over the firms stands the sign of their trade (vocation-signs.js).
import { TRADES, VOC, VOCATIONS } from '../../core/life/vocation-table.js';
export const PLAIN = '#b9b0a0', KEY = [...VOC.map(k => [VOCATIONS[k].name, VOCATIONS[k].color, `voc_${k}`]), ['Altri lavori', PLAIN]];
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), OF = Object.fromEntries(VOC.map(k => [k, rgb(VOCATIONS[k].color)])), GREY = rgb(PLAIN);
export function paint(w, i, out) {
  const id = w.bld[i], b = id && w.buildings.get(id), k = b && TRADES[b.trade]?.k, c = k ? OF[k] : b ? GREY : null; if (!c) { out[0] = 222; out[1] = 214; out[2] = 196; out[3] = 80; return; }
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = k ? 240 : 120;
}
