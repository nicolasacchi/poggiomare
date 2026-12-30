// Per-tile data textures: tTile (nearest: zone, hazard, hazardT, flags), tSoft (linear: occupancy, street light, dirt, traffic), tOver (overlay colour).
import { DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, NearestFilter, RepeatWrapping } from 'three';
import { HAZ, NET } from '../core/constants.js';
import { overlayColor, isFieldOverlay, fieldPainter } from './overlay.js';

const make = (n, f) => { const t = new DataTexture(new Uint8Array(n * n * 4), n, n, RGBAFormat, UnsignedByteType); t.magFilter = t.minFilter = f; t.needsUpdate = true; return t; };
/** Sends a rectangle of texels to the card: with a wide frame the rest is the same, or not known yet. The first time, or when it is most of it, everything goes. */
export function send(t, x0, y0, x1, y1) {
  const n = t.image.width; if (!t.onUpdate) t.onUpdate = () => { t.whole = false; }; t.whole ??= true;
  if ((x1 - x0 + 1) * (y1 - y0 + 1) * 2 > n * n) t.whole = true; if (t.whole) t.clearUpdateRanges(); else for (let y = y0; y <= y1; y++) t.addUpdateRange((y * n + x0) * 4, (x1 - x0 + 1) * 4); t.needsUpdate = true;
}
/** The same for tables that go round: a, b, c, d are places, `side` texels to a tile. The rectangle may fall across the seam. */
export function sendRound(t, x0, y0, x1, y1, side = 1) {
  const T = t.image.width / side, cut = (a, b) => { if (b - a + 1 >= T) return [[0, T - 1]]; a %= T; b %= T; return a <= b ? [[a, b]] : [[a, T - 1], [0, b]]; };
  for (const [a, b] of cut(y0, y1)) for (const [c, d] of cut(x0, x1)) send(t, c * side, a * side, d * side + side - 1, b * side + side - 1);
}
/** A worked tile, for the ground (life/country-ground.js): 16 + crop, and 16 more when the plants are old. 0 where the city has no country to look after. */
const fieldOf = (w, i) => { const v = w.farm ? w.farm[i] : 0; return v ? 16 + (v & 15) + (v >> 4 >= 3 ? 16 : 0) : 0; };
export class TileMaps {
  constructor(world, U) {
    this.world = world; this.U = U; const n = this.T = world.table ?? world.size; // on a very wide land the tables hold a window that goes round, see window.js
    this.tile = make(n, NearestFilter); this.soft = make(n, LinearFilter); this.over = make(n, LinearFilter); this.overlay = 'none'; if (world.table) for (const t of [this.tile, this.soft, this.over]) t.wrapS = t.wrapT = RepeatWrapping;
    U.tTile.value = this.tile; U.tSoft.value = this.soft; U.tOver.value = this.over; U.uSize.value = n;
    this.refresh();
  }
  refresh(x0 = this.world.x0, y0 = this.world.y0, x1 = this.world.x1 - 1, y1 = this.world.y1 - 1, last = true) {
    const w = this.world, n = w.size, T = this.T, a = this.tile.image.data, b = this.soft.image.data;
    x0 = Math.max(w.x0, x0 - 1); y0 = Math.max(w.y0, y0 - 1); x1 = Math.min(w.x1 - 1, x1 + 1); y1 = Math.min(w.y1 - 1, y1 + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * n + x, k = (y % T * T + x % T) * 4, bl = w.bld[i], net = w.net[i];
      a[k] = !bl && !(net & ~NET.WIRE) ? w.zone[i] || fieldOf(w, i) : 0; a[k + 1] = w.hazard[i]; a[k + 2] = w.hazardT[i]; a[k + 3] = (w.zone[i] ? 1 : 0) | (bl ? 2 : 0) | (net ? 4 : 0);
      const bd = bl ? w.buildings.get(bl) : null;
      b[k] = bl ? 255 : 0;
      b[k + 1] = (net & (NET.ROAD | NET.HIGHWAY | NET.RAMP)) && !(net & NET.TUNNEL) ? 235 : bd ? (bd.powered !== false && !bd.abandoned && w.powered[i] ? 120 : 0) : 0;
      b[k + 2] = w.hazard[i] === HAZ.RUBBLE || w.hazard[i] === HAZ.FIRE ? 255 : w.pollution[i] >> 1; b[k + 3] = w.traffic[i];
    }
    if (!last) return; const all = this.U.uHaz.value; let any = 0; for (let y = all ? w.y0 : y0; y < (all ? w.y1 : y1 + 1) && !any; y++) for (let q = y * n + w.x0, to = y * n + w.x1; q < to; q++) if (w.hazard[q]) { any = 1; break; } this.U.uHaz.value = any; sendRound(this.tile, x0, y0, x1, y1); sendRound(this.soft, x0, y0, x1, y1);
  }
  /** The whole land again, and the data map that is open, a few rows at a time; the card gets each table when it is complete. */
  *renewSteps() {
    const w = this.world, X = w.x1 - 1, Y = w.y1 - 1; for (let y = w.y0; y <= Y; y += 8) { this.refresh(w.x0, y + 1, X, Math.min(Y, y + 6), false); yield; } this.refresh(w.x0, Y, X, Y); sendRound(this.tile, w.x0, w.y0, X, Y); sendRound(this.soft, w.x0, w.y0, X, Y); yield; yield* this.paintSteps();
  }
  setOverlay(id) { this.overlay = id; const f = isFieldOverlay(id) ? LinearFilter : NearestFilter; if (this.over.magFilter !== f) { this.over.dispose(); this.over.magFilter = this.over.minFilter = f; } this.paint(); }
  paint() { for (const _ of this.paintSteps()); }
  *paintSteps() {
    if (this.overlay === 'none') return;
    const w = this.world, id = this.overlay, d = this.over.image.data, c = [0, 0, 0, 0], f = fieldPainter(w, id), x0 = w.x0, y0 = w.y0, x1 = w.x1, y1 = w.y1;
    for (let y = y0; y < y1; y++) { for (let i = y * w.size + x0, x = x0, T = this.T, r = y % T * T, to = y * w.size + x1; i < to; i++, x++) { const k = (r + x % T) * 4; if (f) { const v = f(i) * 3, t = f.table; d[k] = t[v]; d[k + 1] = t[v + 1]; d[k + 2] = t[v + 2]; d[k + 3] = 225; } else { overlayColor(w, id, i, c); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = c[3]; } } if (y % 8 === 7) { yield; if (this.overlay !== id) return; } }
    sendRound(this.over, x0, y0, x1 - 1, y1 - 1);
  }
  dispose() { this.tile.dispose(); this.soft.dispose(); this.over.dispose(); }
}
