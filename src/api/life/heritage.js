// A - Centro storico (docs/VITA.md, 3).
import { obj, int, flag } from '../schema.js';
import { look, act, ground } from './common.js';

const BUILDING = () => int('Numero dell\'edificio (in buildings o tile)', 1), { x0, y0, x1, y1 } = ground();
export const HERITAGE = [
  look('heritage', 'La città vecchia', 'Edifici antichi, tutelati, restaurati e trascurati, con quello che costano e quello che rendono. Una finestra x0, y0, x1, y1 limita l\'elenco.', () => obj({ x0, y0, x1, y1, limit: int('Quanti edifici', 1, 100, 20) }), null),
  act('protect_building', 'Tutela un edificio', 'Un edificio tutelato non viene sostituito dalla crescita e non si demolisce; costa manutenzione. protect false toglie la tutela.', () => obj({ building: BUILDING(), protect: flag('false per togliere la tutela') }, ['building', 'protect']), null, { example: { building: 120, protect: true } }),
  act('restore_building', 'Restaura un edificio', 'Paga un restauro: l\'edificio torna sano e per qualche anno si vede. preview dice il prezzo soltanto.', () => obj({ building: BUILDING(), preview: flag('Solo il prezzo', false) }, ['building']), null, { peek: i => i.preview, example: { building: 120 } }),
  act('set_heritage_fund', 'Fondo per i restauri', 'Quanto la città spende ogni anno per tenere sane le case antiche, in percentuale del necessario.', () => obj({ percent: int('Percentuale', 0, 150) }, ['percent']), null, { example: { percent: 100 } }),
];
