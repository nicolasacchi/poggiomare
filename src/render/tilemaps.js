// Per-tile data textures: tTile (nearest: zone, hazard, hazardT, flags), tSoft (linear: occupancy, street light, dirt, traffic), tOver (overlay colour).
import { DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, NearestFilter } from 'three';
import { HAZ, NET } from '../core/constants.js';
import { overlayColor, isFieldOverlay } from './overlay.js';

const make = (n, f) => { const t = new DataTexture(new Uint8Array(n * n * 4), n, n, RGBAFormat, UnsignedByteType); t.magFilter = t.minFilter = f; t.needsUpdate = true; return t; };
export class TileMaps {
  constructor(world, U) {
    this.world = world; this.U = U; const n = world.size;
    this.tile = make(n, NearestFilter); this.soft = make(n, LinearFilter); this.over = make(n, LinearFilter); this.overlay = 'none';
    U.tTile.value = this.tile; U.tSoft.value = this.soft; U.tOver.value = this.over; U.uSize.value = n;
    this.refresh();
  }
  refresh(x0 = 0, y0 = 0, x1 = this.world.size - 1, y1 = this.world.size - 1) {
    const w = this.world, n = w.size, a = this.tile.image.data, b = this.soft.image.data;
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(n - 1, x1 + 1); y1 = Math.min(n - 1, y1 + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * n + x, k = i * 4, bl = w.bld[i], net = w.net[i];
      a[k] = !bl && !(net & ~NET.WIRE) ? w.zone[i] : 0; a[k + 1] = w.hazard[i]; a[k + 2] = w.hazardT[i]; a[k + 3] = (w.zone[i] ? 1 : 0) | (bl ? 2 : 0) | (net ? 4 : 0);
      const bd = bl ? w.buildings.get(bl) : null;
      b[k] = bl ? 255 : 0;
      b[k + 1] = (net & (NET.ROAD | NET.HIGHWAY | NET.RAMP)) && !(net & NET.TUNNEL) ? 235 : bd ? (bd.powered !== false && !bd.abandoned && w.powered[i] ? 120 : 0) : 0;
      b[k + 2] = w.hazard[i] === HAZ.RUBBLE || w.hazard[i] === HAZ.FIRE ? 255 : w.pollution[i] >> 1; b[k + 3] = w.traffic[i];
    }
    const all = this.U.uHaz.value; let q = all ? 0 : y0 * n; const end = all ? n * n : (y1 + 1) * n; while (q < end && !w.hazard[q]) q++; this.U.uHaz.value = q < end ? 1 : 0; this.tile.needsUpdate = true; this.soft.needsUpdate = true;
  }
  setOverlay(id) { this.overlay = id; const f = isFieldOverlay(id) ? LinearFilter : NearestFilter; if (this.over.magFilter !== f) { this.over.dispose(); this.over.magFilter = this.over.minFilter = f; } this.paint(); }
  paint() {
    if (this.overlay === 'none') return;
    const w = this.world, d = this.over.image.data, c = [0, 0, 0, 0];
    for (let i = 0, k = 0; i < w.size * w.size; i++, k += 4) { overlayColor(w, this.overlay, i, c); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = c[3]; }
    this.over.needsUpdate = true;
  }
  dispose() { this.tile.dispose(); this.soft.dispose(); this.over.dispose(); }
}
