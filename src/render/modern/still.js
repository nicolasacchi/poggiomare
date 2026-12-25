// Portraits and ghosts of the new buildings: their moving parts drawn in place, at rest.
import { PARTS, BAYS } from './parts.js';
import { PROPS } from './props.js';
import { MODERN_MOVE } from './vehicles.js';
export function stillParts(b, type) {
  for (const [k, x, y, z, yaw, size, p,] of PARTS[type] || []) { if (k === 'v:ehatch') paint(b, x, y, z, yaw, size, p, MODERN_MOVE.ehatch); else if (PROPS[k]) b.at(x, y, z, yaw, c => { const t = k === 'parkedtaxi' ? p : 0; if (t) tinted(c, t, PROPS[k].make); else PROPS[k].make(c); }, size); }
  if (type === 'm_charge') BAYS.forEach(([x, y, z], i) => { if (i === 2 || i === 4) return; paint(b, x, y, z, i % 3 ? 0 : Math.PI, .95, [0x3aa39b, 0xf4efe4, 0, 0xc4694a, 0, 0xe0b45a][i], MODERN_MOVE[['ehatch', 'ecross', '', 'emicro', '', 'esport'][i]]); b.at(x, .02, -.335, 0, PROPS.plug.make, 1.55); });
  return b;
}
// tinted shapes keep their colour in the instance; a portrait has none, so the paint goes on the shape
function tinted(b, col, make) { const from = b.c.length; make(b); for (let i = from; i < b.c.length; i += 4) if (b.c[i + 3] === 13) { b.c[i] = b.c[i] * (col >> 16 & 255) / 255; b.c[i + 1] = b.c[i + 1] * (col >> 8 & 255) / 255; b.c[i + 2] = b.c[i + 2] * (col & 255) / 255; b.c[i + 3] = 0; } }
function paint(b, x, y, z, yaw, s, col, make) { b.at(x, y, z, yaw, k => tinted(k, col, make), s); }
/** The same service for the pictures of vehicles. */
export const paintOver = tinted;
