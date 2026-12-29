// Pages of the handbook about "vita": records like TOPICS of src/ui/guide.js, written when the feature can be used; and the page that explains each window (TOPIC_OF).
export const LIFE_TOPICS = [
  // A: districts, heritage
  { id: 'districts', part: 'Governare', title: 'I quartieri', icon: 'districts', words: 'quartiere rione zona regole confine nome trenta all’ora altezza stile turisti quiete verde unire dividere', links: [{ panel: 'districts', label: 'Quartieri' }, { overlay: 'districts', label: 'Mappa dei quartieri' }], text: [
    'Un quartiere è una parte della città con un nome, un colore e, se vuoi, regole sue. Se ne possono fare trentadue. Disegnarli e cambiarli non costa nulla.', 'Per cominciare c’è «Dividi la città»: i confini seguono strade, acqua e ferrovie. Oppure ne disegni uno: scegli il pennello o il rettangolo e passa sulla mappa. Con due dita la mappa si sposta anche mentre disegni.', 'Una casella appartiene a un solo quartiere: se la dipingi con un altro, passa a quello.', 'Ogni regola dà qualcosa e chiede qualcosa. La finestra dice tutte e due le cose con i numeri di quel quartiere, prima che tu scelga. Quello che costa ogni anno sta nel bilancio, alla voce «Regole dei quartieri».', 'La Zona 30 manda altrove chi attraversa soltanto, ma il traffico non sparisce: va nelle strade intorno. L’altezza massima e lo stile valgono per quello che nasce da oggi.', 'Abitanti, contenti, pregio e tasse di ogni quartiere si rifanno il primo di ogni mese.'] },
  { id: 'heritage', part: 'Governare', title: 'Il centro storico', icon: 'heritage', words: 'antico storico tutela restauro vecchio monumento protetto rovina trascurato fondo età', links: [{ panel: 'heritage', label: 'Edifici storici' }, { overlay: 'heritage', label: 'Mappa degli edifici storici' }], text: [
    'Dopo quarant’anni un edificio è antico. Toccalo: in «Età e cura» puoi tutelarlo. Da quel momento non si demolisce e la crescita non lo sostituisce.', 'Per proteggere una via intera fai un quartiere e accendi la regola «Centro storico»: vale per tutti gli edifici che hanno più di quarant’anni, e per gli altri quando ci arrivano.', 'Gli edifici tutelati richiamano visitatori e alzano il pregio delle strade vicine. In cambio, entro tre caselle nessuno costruisce alto: una città tutta tutelata è bella e cresce poco.', 'Le case antiche si rovinano. Con il fondo per i restauri al 100% restano come sono, sopra migliorano, sotto peggiorano. Oltre il 60% di rovina una casa è trascurata: macchie sui muri, meno pregio, più reati. In fondo cade.', 'Un restauro la rimette a nuovo subito e costa di più quanto più si aspetta.', 'Finché non tuteli niente, le case non invecchiano e non costano nulla.'] },

  // B: politics, challenge

  // C: lines

  // D: film, walk

];
export const LIFE_TOPIC_OF = {
  // A
  districts: 'districts', heritage: 'heritage',

  // B

  // C

  // D

};
