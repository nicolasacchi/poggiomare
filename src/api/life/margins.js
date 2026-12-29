// G - Le persone ai margini (docs/vita/G-margini.md, 8).
import { obj, pick, flag } from '../schema.js';
import { look, act } from './common.js';

export const MARGINS = [
  look('margins', 'Casa e cura', 'Chi ha perso la casa, i posti letto, le case comunali, nidi e anziani, il cimitero, quali quartieri salgono e quali scendono. Con square, un solo quadrato di 16 caselle.', () => obj({ square: { type: 'string', description: 'Quadrato, come nella risposta senza square', pattern: '^-?\\d{1,4}_-?\\d{1,4}$' } }), null),
  act('set_margins', 'Decidi quanto aiutare', 'L\'aiuto a chi rischia la casa: minimo, normale o largo. preview dice quanto costa.', () => obj({ aid: pick('Aiuto', ['minimo', 'normale', 'largo']), preview: flag('Solo dire quanto costa', false) }, ['aid']), null, { peek: i => !!i.preview, example: { aid: 'largo' } }),
];
