// I - Campagna e vita cittadina (docs/vita/I-campagna.md, 10).
import { obj, int, pick, flag } from '../schema.js';
import { look, act } from './common.js';

export const COUNTRY = [
  look('country', 'Campagna e feste', 'I campi, il raccolto, l\'acqua, il pesce e quanta tavola riempiono; le feste, la squadra, il grande evento in preparazione. part sceglie una metà.', () => obj({ part: pick('Quale metà', ['land', 'town']) }), null),
  act('set_country', 'Decidi per la campagna e per le feste', 'Se i campi sono tutelati, quanta acqua hanno, se le cascine affittano stanze, il fondo delle feste e quello della squadra. Ogni campo è di un settore: chi ne cambia più d\'uno deve averli tutti.', () => obj({ land: pick('Campi', ['aperta', 'tutelata']), water: int('Acqua per i campi: 0 niente, 1 normale, 2 tutta', 0, 2), stays: flag('Stanze in cascina'), feasts: int('Fondo delle feste, in percento', 0, 150), team: int('Fondo della squadra, in percento', 0, 150) }), null, { example: { land: 'tutelata' } }),
];
