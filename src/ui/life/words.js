import { offered } from '../../core/life/desk.js';
import { SYSTEM_NAMES, SYSTEM_TEXT } from '../../core/life/desk-kinds.js';
const P = (panel, label) => ({ panel, label }), some = offered();
// Pages of the handbook about "vita": records like TOPICS of src/ui/guide.js, written when the feature can be used; and the page that explains each window (TOPIC_OF).
export const LIFE_TOPICS = [
  // A: districts, heritage
  { id: 'districts', part: 'Governare', title: 'I quartieri', icon: 'districts', words: 'quartiere rione zona regole confine nome trenta all’ora altezza stile turisti quiete verde unire dividere', links: [{ panel: 'districts', label: 'Quartieri' }, { overlay: 'districts', label: 'Mappa dei quartieri' }], text: [
    'Un quartiere è una parte della città con un nome, un colore e, se vuoi, regole sue. Se ne possono fare trentadue. Disegnarli e cambiarli non costa nulla.', 'Per cominciare c’è «Dividi la città»: i confini seguono strade, acqua e ferrovie. Oppure ne disegni uno: scegli il pennello o il rettangolo e passa sulla mappa. Con due dita la mappa si sposta anche mentre disegni.', 'Una casella appartiene a un solo quartiere: se la dipingi con un altro, passa a quello.', 'Ogni regola dà qualcosa e chiede qualcosa. La finestra dice tutte e due le cose con i numeri di quel quartiere, prima che tu scelga. Quello che costa ogni anno sta nel bilancio, alla voce «Regole dei quartieri».', 'La Zona 30 manda altrove chi attraversa soltanto, ma il traffico non sparisce: va nelle strade intorno. L’altezza massima e lo stile valgono per quello che nasce da oggi.', 'Abitanti, contenti, pregio e tasse di ogni quartiere si rifanno il primo di ogni mese.'] },
  { id: 'heritage', part: 'Governare', title: 'Il centro storico', icon: 'heritage', words: 'antico storico tutela restauro vecchio monumento protetto rovina trascurato fondo età', links: [{ panel: 'heritage', label: 'Edifici storici' }, { overlay: 'heritage', label: 'Mappa degli edifici storici' }], text: [
    'Dopo quarant’anni un edificio è antico. Toccalo: in «Età e cura» puoi tutelarlo. Da quel momento non si demolisce e la crescita non lo sostituisce.', 'Per proteggere una via intera fai un quartiere e accendi la regola «Centro storico»: vale per tutti gli edifici che hanno più di quarant’anni, e per gli altri quando ci arrivano.', 'Gli edifici tutelati richiamano visitatori e alzano il pregio delle strade vicine. In cambio, entro tre caselle nessuno costruisce alto: una città tutta tutelata è bella e cresce poco.', 'Le case antiche si rovinano. Con il fondo per i restauri al 100% restano come sono, sopra migliorano, sotto peggiorano. Oltre il 60% di rovina una casa è trascurata: macchie sui muri, meno pregio, più reati. In fondo cade.', 'Un restauro la rimette a nuovo subito e costa di più quanto più si aspetta.', 'Finché non tuteli niente, le case non invecchiano e non costano nulla.'] },

  // B: politics, challenge

  // C: lines
  { id: 'lines', part: 'Muoversi', title: 'Linee di autobus, tram e metro', icon: 'lines_net', words: 'linea fermata percorso capolinea circolare biglietto attesa passeggeri orario mappa schema disegnare mezzi', links: [{ panel: 'lines', label: 'Linee' }, { panel: 'linemap', label: 'Mappa delle linee' }, { overlay: 'lines', label: 'Linee e fermate' }], text: [
    'Finché non disegni linee, autobus, tram e metropolitana passano dappertutto. Dalla prima linea di un mezzo, quel mezzo passa solo sulle sue linee; se togli l’ultima, torna su tutta la rete. I treni e i traghetti restano come sono.',
    'Per disegnare apri Linee (maiuscolo e L), scegli il mezzo e tocca dove comincia e dove finisce: la via la trova il gioco. «Fermate in mezzo» riempie il percorso; toccando il percorso ne metti una dove vuoi. Una fermata si sposta trascinando il suo numero, o con le frecce; Canc la toglie, «Indietro» annulla l’ultimo gesto. L’autobus ferma sulle strade, il tram sui suoi binari, la metropolitana alle stazioni.',
    '«Fammi le linee» segue i tragitti di chi va al lavoro e propone una rete, con passeggeri attesi e spesa: la vedi prima di dire di sì.',
    'I passeggeri sono persone vere della città: scelgono la linea se fra strada a piedi, attesa e biglietto conviene più dell’auto. Più mezzi vuol dire meno attesa e più spesa; un biglietto caro rende di più a testa ma manda via gente. Se i mezzi sono troppo pieni qualcuno resta a terra, e il mese dopo cambia strada. Una rimessa vicino alle fermate dà metà posti in più agli autobus.',
    'Quando una linea è vuota, la sua pagina dice il motivo, per esempio poche case vicino, attesa lunga, o un’altra linea che fa lo stesso giro, e che cosa fare. Se togli un pezzo di strada i mezzi girano intorno; se non c’è un’altra via la linea aspetta che la rimetti.',
    'La mappa delle linee si disegna da sola, come quella appesa alle fermate: si può salvare come immagine. Le fermate prendono il nome da quello che hanno vicino, ma puoi chiamarle come vuoi.'] },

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
  districts: 'districts', heritage: 'heritage',

  // B

  // C
  lines: 'lines', linemap: 'lines',

  // D

  ...(some.length ? { care: 'care' } : {}),
  // E

  // F

  // G

  // H

  // I

  // J

};
