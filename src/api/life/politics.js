// B - Elezioni (docs/VITA.md, 4).
import { obj, int, real, str, pick, flag, list } from '../schema.js';
import { look, act } from './common.js';

const KIND = () => pick('Che cosa', ['tax', 'law', 'fund']), KEY = () => str('Quale: chiave della tassa, ordinanza o fondo, come in set_tax, set_ordinance, set_funding', { maxLength: 24 }), VALUE = () => real('Valore: percentuale, oppure 1 e 0 per un\'ordinanza', -1000, 1000);
export const POLITICS = [
  look('politics', 'Vita politica', 'Quando si vota, chi si presenta e con quale programma, che cosa dicono i sondaggi e perché, promesse, comitati, referendum e scelte vincolate.', () => obj(), null),
  act('set_politics', 'Accendi o spegni la vita politica', 'Solo chi ha fondato la città. Spenta, chi governa resta e nessuna scelta è più vincolata. programs permette ai programmi di candidarsi.', () => obj({ on: flag('true per accendere'), programs: flag('Anche i programmi possono candidarsi') }), null, { example: { on: true } }),
  act('make_promise', 'Fai una promessa', 'Promette un risultato misurabile entro il prossimo voto, tra le misure di politics. Al massimo tre.', () => obj({ metric: str('Misura', { maxLength: 24 }), op: pick('Verso', ['>=', '<=']), value: real('Valore da raggiungere', -1e9, 1e9) }, ['metric', 'op', 'value']), null, { example: { metric: 'population', op: '>=', value: 5000 } }),
  act('drop_promise', 'Ritira una promessa', 'Ritira una promessa: qualcuno se ne ricorderà.', () => obj({ id: int('Numero della promessa', 1) }, ['id']), null, { example: { id: 1 } }),
  act('answer_group', 'Rispondi a un comitato', 'Dice sì o no alla richiesta di un comitato. Il sì impegna a farlo entro la scadenza.', () => obj({ id: int('Numero del comitato', 1), accept: flag('true per accettare') }, ['id', 'accept']), null, { example: { id: 1, accept: true } }),
  act('call_referendum', 'Indici un referendum', 'Chiede ai cittadini di una tassa, un\'ordinanza o un fondo. Il risultato vincola fino al prossimo voto.', () => obj({ kind: KIND(), key: KEY(), value: VALUE() }, ['kind', 'key', 'value']), null, { example: { kind: 'tax', key: 'R', value: 8 } }),
  act('stand', 'Candidati', 'Chi chiama si presenta al prossimo voto, con un programma di due o tre scelte che vincoleranno chi vince.', () => obj({ plan: list(obj({ kind: KIND(), key: KEY(), op: pick('Limite', ['max', 'min', 'is']), value: VALUE() }, ['kind', 'key', 'op', 'value']), 'Il programma', 3, { minItems: 1 }) }, ['plan']), null, { example: { plan: [{ kind: 'tax', key: 'R', op: 'max', value: 9 }] } }),
  act('stand_down', 'Ritira la candidatura', 'Chi chiama non si presenta più.', () => obj(), null),
];
