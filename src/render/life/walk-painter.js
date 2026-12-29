// D - Scendere in strada: paints the drawings of walk-paint.js away from the page. In: { res, T }. Out: the pixels.
import { LAYERS, paint } from './walk-paint.js';
onmessage = ({ data: { res, T } }) => { const out = new Uint8Array(LAYERS * res * res * 4); for (const _ of paint(res, out, T)); postMessage(out, [out.buffer]); };
