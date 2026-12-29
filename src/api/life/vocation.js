// J - Vocazioni (docs/vita/J-vocazioni.md, 8).
import { obj, int, pick } from '../schema.js';
import { look, act } from './common.js';

export const VOCATIONS = ['motori', 'digitale', 'mare', 'sapori', 'salute', 'arte', 'turismo', 'energia'];
export const VOCATION = [
  look('vocation', 'La vocazione della città', 'Per che cosa la città è conosciuta, quanto è brava e quanto ne dipende, che cosa manca per crescere. Con vocation, una sola in dettaglio.', () => obj({ vocation: pick('Quale', VOCATIONS) }), null),
  act('set_vocation', 'Scegli una direzione', 'La vocazione su cui puntare, o nessuna, con quanto impegno e quanti corsi per chi lavora.', () => obj({ vocation: pick('Quale, oppure nessuna', [...VOCATIONS, 'nessuna']), effort: int('Impegno', 1, 3), training: int('Corsi, in percento', 0, 150) }, ['vocation']), null, { example: { vocation: 'mare', effort: 2 } }),
];
