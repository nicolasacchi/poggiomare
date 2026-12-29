// E - La città che si consuma (docs/vita/E-usura.md, 11).
import { obj, pick } from '../schema.js';
import { look, act } from './common.js';

export const WEAR = [
  look('upkeep', 'Lo stato delle cose', 'Strade, tubi, fogne, binari, edifici e ponti: come stanno, quanto manca da riparare, che cosa si sta facendo e quanto costa all\'anno. Con cell, un solo quadrato di 16, 32 o 64 caselle.', () => obj({ cell: { type: 'string', description: 'Quadrato, come nella risposta senza cell', pattern: '^-?\\d{1,4}_-?\\d{1,4}$' } }), null),
  act('set_upkeep', 'Decidi la manutenzione', 'Quanto curare un tipo di opere o tutte (senza kind), quando fare i lavori, e se raddoppiare le fogne: quello non torna indietro.', () => obj({ kind: pick('Che cosa', ['strade', 'binari', 'acqua', 'edifici', 'ponti']), policy: pick('Quanto', ['rimanda', 'normale', 'previeni']), when: pick('Quando', ['subito', 'estate', 'notte']), drains: pick('Fogne separate', ['separate']) }), null, { example: { kind: 'strade', policy: 'previeni' } }),
  act('set_streets', 'Decidi come si usano le strade', 'Se il traffico scorre o rallenta, e chi può lasciare la macchina lungo i marciapiedi.', () => obj({ streets: pick('Velocità', ['scorre', 'normale', 'calma']), kerbs: pick('Sosta', ['libera', 'pagamento', 'residenti']) }), null, { example: { streets: 'calma' } }),
];
