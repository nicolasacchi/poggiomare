// H - Legalità (docs/vita/H-legalita.md, 8). `tender`, field of `build`, is TENDER here and is added in src/api/act.js only when the system is ready.
import { obj, pick, flag } from '../schema.js';
import { look, act } from './common.js';

export const TENDERS = ['ribasso', 'equa', 'rapida'];
export const LEGALITY = [
  look('legality', 'Regole e controlli', 'Quanto si controlla, gli appalti, i lavori non ancora aperti, le case senza licenza, la fiducia; a chi ne ha il diritto anche i lavori fatti male e le botteghe sotto ricatto. Con square, un solo quadrato di 16 caselle.', () => obj({ square: { type: 'string', description: 'Quadrato, come nella risposta senza square', pattern: '^-?\\d{1,4}_-?\\d{1,4}$' } }), null),
  act('set_legality', 'Decidi le regole', 'Quanti controlli, come si danno i lavori, se si protegge chi denuncia, se i conti dei cantieri sono aperti a tutti. preview dice quanto costa.', () => obj({ controls: pick('Controlli', ['leggeri', 'normali', 'fitti']), tender: pick('Appalti', TENDERS), safe: flag('Protegge chi denuncia'), books: flag('Conti dei cantieri aperti'), preview: flag('Solo dire quanto costa', false) }), null, { peek: i => !!i.preview, example: { controls: 'fitti' } }),
];
