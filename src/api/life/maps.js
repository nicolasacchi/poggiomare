// The data maps of "vita" as text, for the command map: records like SPECIAL of src/api/map.js, { title, sign(w, i), heavy(c), legend(c) }, by the id of src/core/life/overlays.js.
import { SEEN, seenAt } from '../../core/life/lines-seen.js';
export const LIFE_LAYERS = {
  // A: districts, heritage

  // C: lines
  lines: { title: 'Linee e fermate', sign: (w, i) => SEEN[seenAt(w, i)][0], heavy: c => '.-0123X'.indexOf(c), legend: c => SEEN.find(q => q[0] === c)?.[1].toLowerCase() },
};
