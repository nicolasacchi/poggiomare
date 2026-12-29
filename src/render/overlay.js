// Data map colours. Ramps are built from the game's own palette; good→bad always moves teal→ochre→brick.
import { LIFE_LEGENDS, LIFE_PAINT } from './life/legends.js';
import { MODERN_LEGENDS, modernField } from './modern/overlay.js';
import { NET, ZONE_SECTOR } from '../core/constants.js';
const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255];
const ramp = (...cs) => { const s = cs.map(hex); return v => { const t = Math.max(0, Math.min(1, v)) * (s.length - 1), i = Math.min(s.length - 2, t | 0), f = t - i; return [0, 1, 2].map(k => s[i][k] + (s[i + 1][k] - s[i][k]) * f); }; };
const BAD = ramp(0x5fb6a4, 0xe9d27a, 0xe0893f, 0xb8372b), BAD2 = ramp(0xe8dcbc, 0xd9a07a, 0xa8486a, 0x5b2350), GOOD = ramp(0xe9dfc6, 0xa9d0b0, 0x3c9c8f, 0x15505a), GOLD = ramp(0xe9e0cb, 0xefcf7a, 0xd98a35, 0x8c3f1f), VIO = ramp(0xe9e0d2, 0xc7b2dc, 0x8a68b8, 0x432f7a), BLUE = ramp(0xe6e2d3, 0x9fc9e2, 0x4288c4, 0x1d3f7d), GROW = ramp(0xb23a30, 0xe5a583, 0xece4d2, 0x9fc78a, 0x2f8a55);
export const ZONE_COLORS = [0, 0xd98a63, 0x9c4327, 0x4fb8ab, 0x17696c, 0xa99cc2, 0x5b4c78, 0x2a4676, 0xe2b04e];
export const LEGENDS = { ...MODERN_LEGENDS, ...LIFE_LEGENDS,
  traffic: { ramp: BAD, field: 'traffic' }, pollution: { ramp: BAD2, field: 'pollution' }, value: { ramp: GOLD, field: 'value' }, crime: { ramp: BAD, field: 'crime' }, police: { ramp: BLUE, field: 'police' }, fire: { ramp: GOLD, field: 'fire' },
  fireRisk: { ramp: BAD, field: 'fireRisk' }, health: { ramp: GOOD, field: 'health' }, education: { ramp: VIO, field: 'education' }, density: { ramp: GOLD, field: 'density' }, growth: { ramp: GROW, field: 'growth' }, transit: { ramp: GOOD, field: 'transit' }, waste: { ramp: BAD2, field: 'waste' },
};
export const isFieldOverlay = id => id in LEGENDS && id !== 'traffic';
// UI helper: css colour stops for a legend bar
export function legendStops(id, n = 6) { const l = LEGENDS[id]; return l ? Array.from({ length: n }, (_, i) => `rgb(${l.ramp(i / (n - 1)).map(Math.round).join(',')})`) : null; }
/** For the data maps that are one field through one scale: tile -> value 0..255, with the colours of all values in `table`. Null for the others. */
export function fieldPainter(w, id) {
  const l = LEGENDS[id]; if (!l || id === 'traffic') return null; const a = l.modern ? modernField(w, id) : w[l.field], f = a ? i => a[i] ?? 0 : () => 0; f.table = l.table ??= Uint8Array.from({ length: 768 }, (_, k) => l.ramp((k / 3 | 0) / 255)[k % 3]); return f;
}
export function overlayColor(w, id, i, out) {
  if (LIFE_PAINT[id]) return void LIFE_PAINT[id](w, i, out);
  let c, a = 225;
  if (id === 'zones') { const z = w.zone[i]; if (z) c = hex(ZONE_COLORS[z] || 0x999999); else if (w.bld[i]) c = [196, 176, 150]; else { c = [214, 206, 186]; a = 90; } }
  else if (id === 'power' || id === 'water') {
    const p = id === 'power', on = p ? w.powered[i] : w.watered[i], net = p ? w.net[i] & NET.WIRE : w.under[i] & 1, b = w.bld[i];
    if (on) c = p ? [242, 196, 72] : [74, 150, 208]; else if (b) c = [190, 58, 46]; else if (net) c = [120, 100, 90]; else if (w.zone[i] && ZONE_SECTOR[w.zone[i]]) c = [214, 160, 140]; else { c = [214, 206, 186]; a = 90; }
  } else if (LEGENDS[id]) { const l = LEGENDS[id], v = (l.modern ? modernField(w, id) : w[l.field])?.[i] ?? 0; if (id === 'traffic' && !(w.net[i] & 0x7f & ~NET.WIRE)) { c = [222, 214, 196]; a = 120; } else c = l.ramp(v / 255); }
  else { c = [0, 0, 0]; a = 0; }
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = a;
}
