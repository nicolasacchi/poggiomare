// Walks over a layer that is mostly empty, however wide the land is: four bytes at a time where nothing has been written.
import { words } from './pack.js';

/** Calls fn(place, value) for every place of the land where the layer (one or two bytes a tile) is not zero, by rows; stops when fn returns true. */
export function eachSet(w, a, fn) {
  const n = w.size, W = words(a), s = a.BYTES_PER_ELEMENT === 1 ? 2 : 1, step = 1 << s, m = step - 1;
  for (let y = w.y0; y < w.y1; y++) for (let i = y * n + w.x0, to = y * n + w.x1; i < to;) {
    if (!(i & m)) { let k = i >> s; const e = to >> s; while (k < e && !W[k]) k++; i = k << s; if (i >= to) break; }
    for (const e = Math.min(to, (i | m) + 1); i < e; i++) if (a[i] && fn(i, a[i])) return;
  }
}
