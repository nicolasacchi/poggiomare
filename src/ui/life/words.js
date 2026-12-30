// Pages of the handbook about "vita": records like TOPICS of src/ui/guide.js, written when the feature can be used; and the page that explains each window (TOPIC_OF).
export const LIFE_TOPICS = [
  // A: districts, heritage

  // B: politics, challenge

  // C: lines

  // D: film, walk
  { id: 'film', part: 'Usare il gioco', title: 'Il film della città', icon: 'film', words: 'video ripresa anni storia passato crescita salvare condividere locandina musica mostrare amici registrare', links: [{ panel: 'clock', label: 'Calendario' }], text: [
    'Una volta al mese la città viene ripresa dall’alto: strade, case, boschi, acqua e notizie più importanti. Dal menu, «Film della città» le mette in fila e in un minuto o poco più rivedi tutta la sua storia, anche quella di quando la terra era più piccola.', 'Trascina la barra per andare a un anno preciso. Trascina la città per girarle intorno, avvicinati con la rotella o con due dita. Con le frecce vai avanti e indietro di un anno, con lo spazio fermi e riparti.', 'Il tasto dei quartieri mostra sulla pellicola le zone e le linee, se la città le ha.', '«Salva il video» prepara un file da mandare a chi vuoi: orizzontale, quadrato o verticale per il telefono. La registrazione dura quanto il film, perciò lascia la pagina in vista finché non finisce. Se preferisci un’immagine sola, c’è la locandina, con quattro momenti della città.', 'Le riprese più vecchie si diradano da sole: gli ultimi anni restano mese per mese, quelli lontani a passi più lunghi. Il primo e l’ultimo fotogramma non si perdono mai.', 'Chi visita la tua città può vedere il film, ma non i conti. Se non vuoi riprese, il sindaco le spegne nel Calendario; spegnerle cancella anche quelle già fatte.'] },
  { id: 'walk', part: 'Muoversi', title: 'Scendere in strada', icon: 'walk', words: 'camminare passeggiata piedi persone autobus tram treno traghetto auto marciapiede vista occhi', links: [{ tool: 'query', label: 'Ispeziona' }], text: [
    'Da «Scendi in strada» nel menu, o da «Scendi qui» quando ispezioni una casella, ti ritrovi sul marciapiede più vicino con gli occhi all’altezza di una persona. La città continua a vivere come prima: da laggiù non puoi cambiarla.', 'Al computer cammini con W A S D o con le frecce, ti giri con Q ed E o trascinando, corri con Maiusc. Sul telefono il pollice sinistro cammina e il destro gira lo sguardo.', 'Tocca una persona per sapere chi è, dove abita e che cosa pensa; tocca una casa per sapere chi ci vive o ci lavora.', 'Vicino a un’auto, a una fermata, a una stazione o a un molo compare il tasto per salire. A bordo guardi fuori dal finestrino e scendi quando vuoi, alla prima occasione buona.', 'Con Esc, con «Torna su» o aprendo due dita torni sopra la città, nello stesso punto da cui eri partito.', 'Se le immagini vanno a scatti, il gioco alleggerisce da solo i particolari lontani. Una qualità più bassa nelle Impostazioni aiuta i dispositivi più lenti.'] },

];
export const LIFE_TOPIC_OF = {
  // A

  // B

  // C

  // D
  film: 'film', filmsave: 'film', walk: 'walk',

};
