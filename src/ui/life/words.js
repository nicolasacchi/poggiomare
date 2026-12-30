// Pages of the handbook about "vita": records like TOPICS of src/ui/guide.js, written when the feature can be used; and the page that explains each window (TOPIC_OF).
export const LIFE_TOPICS = [
  // A: districts, heritage

  // B: politics, challenge

  // C: lines
  { id: 'lines', part: 'Muoversi', title: 'Linee di autobus, tram e metro', icon: 'lines_net', words: 'linea fermata percorso capolinea circolare biglietto attesa passeggeri orario mappa schema disegnare mezzi', links: [{ panel: 'lines', label: 'Linee' }, { panel: 'linemap', label: 'Mappa delle linee' }, { overlay: 'lines', label: 'Linee e fermate' }], text: [
    'Finché non disegni linee, autobus, tram e metropolitana passano dappertutto. Dalla prima linea di un mezzo, quel mezzo passa solo sulle sue linee; se togli l’ultima, torna su tutta la rete. I treni e i traghetti restano come sono.',
    'Per disegnare apri Linee (maiuscolo e L), scegli il mezzo e tocca dove comincia e dove finisce: la via la trova il gioco. «Fermate in mezzo» riempie il percorso; toccando il percorso ne metti una dove vuoi. Una fermata si sposta trascinando il suo numero, o con le frecce; Canc la toglie, «Indietro» annulla l’ultimo gesto. L’autobus ferma sulle strade, il tram sui suoi binari, la metropolitana alle stazioni.',
    'Una linea disegnata va più svelta del servizio libero, perché ha il suo orario e le sue fermate invece di fermarsi a ogni cenno. Rende bene lunga almeno una dozzina di caselle, fra dove si abita e dove si lavora, con una fermata ogni sei caselle circa: troppo vicine rallentano tutti, troppo lontane non le raggiunge nessuno. Chi abita vicino a una fermata dove si aspetta poco vive meglio, e il suo terreno vale di più.',
    '«Fammi le linee» segue qualche centinaio di lavoratori da casa al posto di lavoro, prova le linee tutte insieme e propone solo quelle che avrebbero gente, con quanti mezzi servono, la spesa e che cosa cambia per la città. Se oggi il servizio libero porta di più, o se le linee viaggerebbero vuote, te lo dice.',
    'I passeggeri sono persone vere della città: scelgono la linea se fra strada a piedi, attesa e biglietto conviene più dell’auto. Più mezzi vuol dire meno attesa e più spesa; un biglietto caro rende di più a testa ma manda via gente. Di rado una linea si paga da sola: i biglietti di un autobus ben pieno coprono metà o più della spesa, e il resto lo mette la città in cambio di meno auto per strada. Se i mezzi sono troppo pieni qualcuno resta a terra, e il mese dopo cambia strada. Una rimessa vicino alle fermate dà metà posti in più agli autobus.',
    'I passeggeri attesi sono una stima e si leggono come un intervallo; quelli veri sono la media degli ultimi mesi, perché un mese da solo può essere fiacco o pieno per caso. Quando una linea è vuota, piena o troppo cara la sua pagina lo dice, con il motivo, e prova dei rimedi: più mezzi o meno, altre fermate, un percorso più lungo, con quanta gente porterebbero. Se togli un pezzo di strada i mezzi girano intorno; se non c’è un’altra via la linea aspetta che la rimetti.',
    'La mappa delle linee si disegna da sola, come quella appesa alle fermate: si può salvare come immagine. Le fermate prendono il nome da quello che hanno vicino, ma puoi chiamarle come vuoi.'] },

  // D: film, walk

];
export const LIFE_TOPIC_OF = {
  // A

  // B

  // C
  lines: 'lines', linemap: 'lines',

  // D

};
