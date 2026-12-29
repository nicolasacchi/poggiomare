// F - I tempi che cambiano (docs/vita/F-tempi.md, 10).
import { obj, int, pick } from '../schema.js';
import { look, act } from './common.js';

export const TIMES = [
  look('times', 'I tempi', 'Se gli affari vanno bene o male e da quanto, i prezzi, quanto la città è preparata e perché, l\'emergenza in corso, chi è in arrivo.', () => obj(), null),
  act('set_protection', 'Prepara la città', 'Il fondo della protezione civile, da 0 a 100, e che cosa fare in un\'epidemia: chiudere, proteggere i più deboli, niente.', () => obj({ level: int('Quanto, da 0 a 100', 0, 100), measure: pick('In un\'epidemia', ['chiudi', 'proteggi', 'niente']) }), null, { example: { level: 60 } }),
];
