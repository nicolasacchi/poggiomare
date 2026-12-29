import { offered } from '../../core/life/desk.js';
import { SYSTEM_NAMES, SYSTEM_TEXT } from '../../core/life/desk-kinds.js';
const P = (panel, label) => ({ panel, label }), some = offered();
// Pages of the handbook about "vita": records like TOPICS of src/ui/guide.js, written when the feature can be used; and the page that explains each window (TOPIC_OF).
export const LIFE_TOPICS = [
  // A: districts, heritage

  // B: politics, challenge

  // C: lines

  // D: film, walk

  // the desk and what is common to the six systems: there when one of them is
  ...(some.length ? [{ id: 'care', part: 'Conti', title: 'La cura della città', icon: 'leaf', words: `scrivania domanda carta risposta manutenzione protezione controlli economia ${some.map(k => SYSTEM_NAMES[k]).join(' ').toLowerCase()}`, links: [P('offers', 'Sulla scrivania'), P('care', 'La cura della città'), P('clock', 'Calendario')], text: [
    'Ogni tanto la città fa una domanda al sindaco: arriva una carta sulla scrivania, una sola per volta, con le risposte e il loro prezzo. Non c’è fretta: in fondo alla carta c’è scritto che cosa succede se nessuno risponde, e quella strada non costa mai soldi in più.',
    'Nei primi due anni nessuno domanda niente che possa aspettare: c’è il tempo di costruire. Chi risponde per primo decide, e non si torna indietro.',
    'Quanto curare strade, soccorsi, case e regole si sceglie in «La cura della città», che dice anche quanto costa tutto insieme. Le righe compaiono quando servono.',
    'Dopo due mesi con la cassa in rosso il comune va in economia: ogni regolazione lavora come la più economica. Torna tutto com’era dopo sei mesi in attivo.',
    `Le parti della città si accendono e si spengono dal Calendario, una al mese: ${some.map(k => `${SYSTEM_NAMES[k]} (${SYSTEM_TEXT[k].toLowerCase().replace(/\.$/, '')})`).join('; ')}.`,
  ] }] : []),

  // E: wear

  // F: times

  // G: margins

  // H: legality

  // I: country

  // J: vocation

];
export const LIFE_TOPIC_OF = {
  // A

  // B

  // C

  // D

  ...(some.length ? { care: 'care' } : {}),
  // E

  // F

  // G

  // H

  // I

  // J

};
