import { offered } from '../../core/life/desk.js';
import { SYSTEM_NAMES, SYSTEM_TEXT } from '../../core/life/desk-kinds.js';
import { VOC, VOCATIONS } from '../../core/life/vocation-table.js'; // J
const low = t => t[0].toLowerCase() + t.slice(1);
const P = (panel, label) => ({ panel, label }), some = offered();
// Pages of the handbook about "vita": records like TOPICS of src/ui/guide.js, written when the feature can be used; and the page that explains each window (TOPIC_OF).
export const LIFE_TOPICS = [
  // A: districts, heritage
  { id: 'districts', part: 'Governare', title: 'I quartieri', icon: 'districts', words: 'quartiere rione zona regole confine nome trenta all’ora altezza stile turisti quiete verde unire dividere', links: [{ panel: 'districts', label: 'Quartieri' }, { overlay: 'districts', label: 'Mappa dei quartieri' }], text: [
    'Un quartiere è una parte della città con un nome, un colore e, se vuoi, regole sue. Se ne possono fare trentadue. Disegnarli e cambiarli non costa nulla.', 'Per cominciare c’è «Dividi la città»: i confini seguono strade, acqua e ferrovie. Oppure ne disegni uno: scegli il pennello o il rettangolo e passa sulla mappa. Con due dita la mappa si sposta anche mentre disegni.', 'Una casella appartiene a un solo quartiere: se la dipingi con un altro, passa a quello.', 'Ogni regola dà qualcosa e chiede qualcosa. La finestra dice tutte e due le cose con i numeri di quel quartiere, prima che tu scelga. Quello che costa ogni anno sta nel bilancio, alla voce «Regole dei quartieri».', 'La Zona 30 manda altrove chi attraversa soltanto, ma il traffico non sparisce: va nelle strade intorno. L’altezza massima e lo stile valgono per quello che nasce da oggi.', 'Abitanti, contenti, pregio e tasse di ogni quartiere si rifanno il primo di ogni mese.'] },
  { id: 'heritage', part: 'Governare', title: 'Il centro storico', icon: 'heritage', words: 'antico storico tutela restauro vecchio monumento protetto rovina trascurato fondo età', links: [{ panel: 'heritage', label: 'Edifici storici' }, { overlay: 'heritage', label: 'Mappa degli edifici storici' }], text: [
    'Dopo quarant’anni un edificio è antico. Toccalo: in «Età e cura» puoi tutelarlo. Da quel momento non si demolisce e la crescita non lo sostituisce.', 'Per proteggere una via intera fai un quartiere e accendi la regola «Centro storico»: vale per tutti gli edifici che hanno più di quarant’anni, e per gli altri quando ci arrivano.', 'Gli edifici tutelati richiamano visitatori e alzano il pregio delle strade vicine. In cambio, entro tre caselle nessuno costruisce alto: una città tutta tutelata è bella e cresce poco.', 'Le case antiche si rovinano. Con il fondo per i restauri al 100% restano come sono, sopra migliorano, sotto peggiorano. Oltre il 60% di rovina una casa è trascurata: macchie sui muri, meno pregio, più reati. In fondo cade.', 'Un restauro la rimette a nuovo subito e costa di più quanto più si aspetta.', 'Finché non tuteli niente, le case non invecchiano e non costano nulla.'] },

  // B: politics, challenge
  { id: 'politics', part: 'Persone', title: 'Elezioni e vita politica', icon: 'politics_vote', words: 'voto elezioni sondaggi candidati rivali sindaco campagna quartieri zone spoglio programma vincolo perdere mandato', links: [{ panel: 'politics', label: 'Vita politica' }, { panel: 'approval', label: 'Gradimento' }], text: [
    'Ogni quattro anni la città vota. Un anno prima si presentano i rivali: ognuno parla di qualcosa che va storto davvero, con la cifra di oggi. Se la sistemi, il suo discorso regge meno.',
    'Si vota per zone: i quartieri che hai disegnato, oppure il centro e i punti cardinali. In ogni zona contano l’umore di chi ci abita, le promesse, i comitati del posto, gli anni di governo e i cantieri: un Comune fermo da più di un anno perde voti.',
    'Se perdi non è finita. Resti alla scrivania, ma due o tre scelte di chi ha vinto valgono fino al voto dopo: tasse, fondi e ordinanze vincolati si riconoscono dal lucchetto e dalla data.',
    'Una persona che gioca con te può candidarsi e, se vince, governa: conti, tetti e proposte passano a lei. Un programma può farlo solo se lo permette chi ha fondato la città.',
    'La vita politica si accende e si spegne nel Calendario. Le città lasciate andare da sole votano lo stesso: al ritorno trovi scritto com’è andata.'] },
  { id: 'committees', part: 'Persone', title: 'Promesse, comitati, referendum', icon: 'politics_group', words: 'promessa comitato petizione firme referendum protesta inceneritore discarica demolizione chiedere votare', links: [{ panel: 'politics', label: 'Vita politica' }], text: [
    'Una promessa è una cifra che la città misura: abitanti, aria, lavoro. Tre al massimo, fino a sei mesi dal voto. Mantenuta porta voti ovunque; non mantenuta ne toglie quasi il doppio; ritirata, la metà.',
    'I comitati nascono da quello che fai: una discarica vicino alle case, case demolite, una scuola chiusa. Chiedono una cosa sola. Dire di sì impegna a farla entro la scadenza. Dire di no si paga dove abitano loro; se hanno raccolto le firme di otto abitanti su cento, decide un referendum.',
    'Un referendum all’anno lo puoi indire tu, su una tassa, un’ordinanza o un fondo. Se passa, vale fino al prossimo voto e non lo può toccare nessuno, nemmeno tu.'] },
  { id: 'challenge', part: 'Usare il gioco', title: 'La sfida del mese', icon: 'challenge_month', words: 'sfida mese punteggio classifica obiettivo codice tentativi modello programma gara risultato', links: [], text: [
    'Ogni mese c’è un paese con un guaio, uguale per tutti: stessa terra, stesse case, stessa cassa, stesso obiettivo. Si apre dalla pagina iniziale. I mesi passati si giocano ancora, ma i risultati stanno a parte.',
    'Vinci se tieni l’obiettivo per sei mesi di fila prima che finisca il tempo. Il punteggio conta la strada fatta, gli anni risparmiati e come hai governato in mezzo: gradimento, conti, servizi. La finestra «Sfida» lo spiega voce per voce.',
    'Puoi riprovare quante volte vuoi: accanto al risultato si legge quale tentativo era. Una città della sfida non entra nel golfo, non vota e non torna a una versione vecchia.',
    'Alla fine c’è un codice da copiare, per confrontarti con chi gioca su un altro server. Se ha giocato un programma si vede, con il nome del modello che ha dichiarato chi ha fatto la chiave.'] },

  // C: lines
  { id: 'lines', part: 'Muoversi', title: 'Linee di autobus, tram e metro', icon: 'lines_net', words: 'linea fermata percorso capolinea circolare biglietto attesa passeggeri orario mappa schema disegnare mezzi', links: [{ panel: 'lines', label: 'Linee' }, { panel: 'linemap', label: 'Mappa delle linee' }, { overlay: 'lines', label: 'Linee e fermate' }], text: [
    'Autobus, tram e metropolitana girano già da soli: gli autobus intorno alle rimesse, i tram sui binari, la metropolitana fra le stazioni. Le linee che disegni si aggiungono. Dove non passano linee resta il servizio di sempre, e se ne togli una nessuno perde quello che aveva prima: puoi migliorare la città un pezzo alla volta. I treni e i traghetti non hanno linee.',
    'Per disegnare apri Linee (maiuscolo e L), scegli il mezzo e tocca dove comincia e dove finisce: la via la trova il gioco. «Fermate in mezzo» riempie il percorso; toccando il percorso ne metti una dove vuoi. Una fermata si sposta trascinando il suo numero, o con le frecce; Canc la toglie, «Indietro» annulla l’ultimo gesto. L’autobus ferma sulle strade, il tram sui suoi binari, la metropolitana alle stazioni.',
    'Una linea disegnata va più svelta del servizio di sempre, perché ha il suo orario e le sue fermate invece di fermarsi a ogni cenno. Rende bene lunga almeno una dozzina di caselle, fra dove si abita e dove si lavora, con una fermata ogni sei caselle circa: troppo vicine rallentano tutti, troppo lontane non le raggiunge nessuno. Chi abita vicino a una fermata dove si aspetta poco vive meglio, e il suo terreno vale di più.',
    '«Fammi le linee» segue qualche centinaio di lavoratori da casa al posto di lavoro, prova le linee tutte insieme e propone solo quelle che avrebbero gente, con quanti mezzi servono, la spesa e che cosa cambia per la città. Se viaggerebbero vuote, o porterebbero solo chi usa già il servizio di sempre, te lo dice.',
    'I passeggeri sono persone vere della città: scelgono la linea se fra strada a piedi, attesa e biglietto conviene più dell’auto. Più mezzi vuol dire meno attesa e più spesa; un biglietto caro rende di più a testa ma manda via gente. Di rado una linea si paga da sola: i biglietti di un autobus ben pieno coprono metà o più della spesa, e il resto lo mette la città in cambio di meno auto per strada. Se i mezzi sono troppo pieni qualcuno resta a terra, e il mese dopo cambia strada. Una rimessa vicino alle fermate dà metà posti in più agli autobus.',
    'I passeggeri attesi sono una stima e si leggono come un intervallo; quelli veri sono la media degli ultimi mesi, perché un mese da solo può essere fiacco o pieno per caso. Quando una linea è vuota, piena o troppo cara la sua pagina lo dice, con il motivo, e prova dei rimedi: più mezzi o meno, altre fermate, un percorso più lungo, con quanta gente porterebbero. Se togli un pezzo di strada i mezzi girano intorno; se non c’è un’altra via la linea aspetta che la rimetti.',
    'La mappa delle linee si disegna da sola, come quella appesa alle fermate: si può salvare come immagine. Le fermate prendono il nome da quello che hanno vicino, ma puoi chiamarle come vuoi.'] },

  // D: film, walk
  { id: 'film', part: 'Usare il gioco', title: 'Il film della città', icon: 'film', words: 'video ripresa anni storia passato crescita salvare condividere locandina musica mostrare amici registrare', links: [{ panel: 'clock', label: 'Calendario' }], text: [
    'Una volta al mese la città viene ripresa dall’alto: strade, case, boschi, acqua e notizie più importanti. Dal menu, «Film della città» le mette in fila e in un minuto o poco più rivedi tutta la sua storia, anche quella di quando la terra era più piccola.', 'Trascina la barra per andare a un anno preciso. Trascina la città per girarle intorno, avvicinati con la rotella o con due dita. Con le frecce vai avanti e indietro di un anno, con lo spazio fermi e riparti.', 'Il tasto dei quartieri mostra sulla pellicola le zone e le linee, se la città le ha.', '«Salva il video» prepara un file da mandare a chi vuoi: orizzontale, quadrato o verticale per il telefono. La registrazione dura quanto il film, perciò lascia la pagina in vista finché non finisce. Se preferisci un’immagine sola, c’è la locandina, con quattro momenti della città.', 'Le riprese più vecchie si diradano da sole: gli ultimi anni restano mese per mese, quelli lontani a passi più lunghi. Il primo e l’ultimo fotogramma non si perdono mai.', 'Chi visita la tua città può vedere il film, ma non i conti. Se non vuoi riprese, il sindaco le spegne nel Calendario; spegnerle cancella anche quelle già fatte.'] },
  { id: 'walk', part: 'Muoversi', title: 'Scendere in strada', icon: 'walk', words: 'camminare passeggiata piedi persone autobus tram treno traghetto auto marciapiede vista occhi', links: [{ tool: 'query', label: 'Ispeziona' }], text: [
    'Da «Scendi in strada» nel menu, o da «Scendi qui» quando ispezioni una casella, ti ritrovi sul marciapiede più vicino con gli occhi all’altezza di una persona. La città continua a vivere come prima: da laggiù non puoi cambiarla.', 'Al computer cammini con W A S D o con le frecce, ti giri con Q ed E o trascinando, corri con Maiusc. Sul telefono il pollice sinistro cammina e il destro gira lo sguardo.', 'Tocca una persona per sapere chi è, dove abita e che cosa pensa; tocca una casa per sapere chi ci vive o ci lavora.', 'Vicino a un’auto, a una fermata, a una stazione o a un molo compare il tasto per salire. A bordo guardi fuori dal finestrino e scendi quando vuoi, alla prima occasione buona.', 'Con Esc, con «Torna su» o aprendo due dita torni sopra la città, nello stesso punto da cui eri partito.', 'Se le immagini vanno a scatti, il gioco alleggerisce da solo i particolari lontani. Una qualità più bassa nelle Impostazioni aiuta i dispositivi più lenti.'] },

  // the desk and what is common to the six systems: there when one of them is
  ...(some.length ? [{ id: 'care', part: 'Conti', title: 'La cura della città', icon: 'leaf', words: `scrivania domanda carta risposta manutenzione protezione controlli economia ${some.map(k => SYSTEM_NAMES[k]).join(' ').toLowerCase()}`, links: [P('offers', 'Sulla scrivania'), P('care', 'La cura della città'), P('clock', 'Calendario')], text: [
    'Ogni tanto la città fa una domanda al sindaco: arriva una carta sulla scrivania, una sola per volta, con le risposte e il loro prezzo. Non c’è fretta: in fondo alla carta c’è scritto che cosa succede se nessuno risponde, e quella strada non costa mai soldi in più.',
    'Nei primi due anni nessuno domanda niente che possa aspettare: c’è il tempo di costruire. Chi risponde per primo decide, e non si torna indietro.',
    'Quanto curare strade, soccorsi, case e regole si sceglie in «La cura della città», che dice anche quanto costa tutto insieme. Le righe compaiono quando servono.',
    'Dopo due mesi con la cassa in rosso il comune va in economia: ogni regolazione lavora come la più economica. Torna tutto com’era dopo sei mesi in attivo.',
    `Le parti della città si accendono e si spengono dal Calendario, una al mese: ${some.map(k => `${SYSTEM_NAMES[k]} (${SYSTEM_TEXT[k].toLowerCase().replace(/\.$/, '')})`).join('; ')}.`,
  ] }] : []),

  // E: wear
  ...(some.includes('wear') ? [{ id: 'wear', part: 'Conti', title: 'Le cose si consumano', icon: 'pick', words: 'manutenzione strade buche tubi fogne binari edifici ponti ponte crollo chiuso limite cantiere lavori riparare allagamento pioggia vasca autosilo sosta parcheggio incidenti trenta all’ora rimanda previeni', links: [P('care', 'La cura della città'), { overlay: 'wear', label: 'Stato delle cose' }, { overlay: 'drains', label: 'Fogne e allagamenti' }], text: [
    'Strade, tubi, fogne, binari ed edifici pubblici invecchiano, una zona alla volta: più traffico e più mare, più in fretta. In «La cura della città» si sceglie una volta sola quanto curarli, poi ci pensa la squadra dei lavori.',
    '«Rimanda» costa poco oggi e molto domani: riparare una cosa a pezzi costa più del doppio che ripararla quando è consumata. «Normale» tiene il passo. «Previeni» rifà le cose prima: le strade restano belle, e la gente se ne accorge.',
    'Strade sopra 68 su 100 valgono punti di gradimento e alzano il valore delle case lungo la via. Sotto 60 si viaggia più piano e gli incidenti aumentano. I tubi vecchi perdono acqua, e negli edifici sotto 50 si lavora peggio.',
    'Un ponte stanco prima si percorre uno alla volta, senza autobus né tram; poi va chiuso. Non cade mai da solo: può cadere soltanto se scegli di tenerlo aperto contro il parere dei tecnici. Si ripara quando vuoi: tocca il ponte con «Ispeziona».',
    'Quando piove forte le fogne vecchie non bastano e le strade più basse vanno sott’acqua per un paio di giorni. Aiutano prati e alberi, una Vasca di pioggia nella zona, e le fogne separate. Un Magazzino comunale fa costare meno i lavori e ne apre di più insieme; un Autosilo libera i marciapiedi intorno.'] }] : []),

  // F: times
  ...(some.includes('times') ? [{ id: 'times', part: 'Conti', title: 'I tempi che cambiano', icon: 'siren', words: 'crisi recessione espansione affari prezzi epidemia febbre malati siccità neve nevicata boschi incendio protezione civile preparazione arrivi persone fabbrica chiusura casa di quartiere', links: [P('care', 'La cura della città'), P('budget', 'Bilancio')], text: [
    'Gli affari vanno a stagioni: anni buoni, un rallentamento, un anno o due di magra, poi la ripresa. A che punto siamo è scritto in cima al bilancio. Non dipende da te, ma puoi arrivarci con qualcosa da parte. Negli anni buoni salgono anche i prezzi.',
    'Ogni tanto arriva un colpo grosso: una febbre, una siccità, una nevicata, i boschi secchi. Uno alla volta, a distanza di anni e sempre con un avviso. Se non rispondi, la città fa la cosa più prudente fra quelle che non costano.',
    'La protezione civile è un fondo solo: più è alto, più la città è pronta. Senza costruzioni arriva a 50; una Sala della protezione civile e qualche Casa di quartiere la portano a 100. Cresce piano e cala piano: non si compra il giorno prima.',
    'Essere pronti si vede: strade libere dalla neve in metà del tempo, letti in più per i malati, danni minori in terremoti e incendi, avvisi più lunghi. Una città pronta ha anche più consenso, soprattutto dopo un’emergenza superata bene.',
    'A volte un gruppo di persone cerca una città nuova. Trovano casa dove c’è posto, poco alla volta: portano lavoro e tasse. E a volte una grande fabbrica parla di chiudere: ci sono sei mesi per decidere.'] }] : []),

  // G: margins
  { id: 'margins', part: 'Persone', title: 'Casa e cura', icon: 'court', words: 'affitto sfratto senza casa locanda letti comunali palazzina nido bambini anziani camposanto cimitero redditi patto quartiere caro vuoto', links: [{ panel: 'care', label: 'La cura della città' }, { overlay: 'incomes', label: 'Mappa dei redditi' }, { tool: 'b_h_court', label: 'Corte comunale' }], text: [
    'Quando l’affitto corre più della paga, o il lavoro finisce, qualcuno perde la casa. Non è colpa sua: il numero sale se le case mancano o costano troppo, e scende con le case comunali, un lavoro e un po’ di aiuto. In «Casa e cura» si sceglie quanto: minimo, normale o largo.',
    'Le case comunali si costruiscono come gli altri edifici. Metà dei posti va a chi è senza casa, l’altra metà alle famiglie in attesa; pagano un affitto basso, che si legge nel bilancio. Una qui e una là funzionano meglio di un quartiere intero tutto uguale: lì la scuola fa più fatica.',
    'La Locanda dei passi ha ottanta letti; lo Sportello della casa aiuta a ritrovarne una. Il Nido fa tornare al lavoro chi ha figli piccoli; la Residenza e il Centro diurno si prendono cura di chi è vecchio. Un nido basta per 3.600 abitanti. Dove si sta bene la gente arriva più volentieri, ed è più contenta di chi governa.',
    'Un quartiere può diventare troppo caro o svuotarsi. Sulla scrivania arriva una domanda: un patto sugli affitti, riaprire le case chiuse, o lasciar fare. Sulla mappa «Redditi» una freccia in su dice dove si sale, una in giù dove si scende.',
    'Dal terzo migliaio di abitanti serve un camposanto. I posti tornano liberi dopo trent’anni, o prima se lo decidi. Se manca, chi muore riposa nei paesi vicini, e in città ci restano male.'] },

  // H: legality
  { id: 'legality', part: 'Governare', title: 'Regole e controlli', icon: 'rules', words: 'appalto gara ribasso cantiere ritardo lavoro fatto male licenza abusivo pendio frana ricatto botteghe fiducia favore denuncia tribunale', links: [{ panel: 'care', label: 'La cura della città' }, { overlay: 'legality', label: 'Mappa delle regole' }, { tool: 'b_c_law', label: 'Palazzo di giustizia' }], text: [
    'Dai tremila abitanti i lavori da 700 fiorini in su si danno con un appalto. Al ribasso costa meno, ma più spesso è in ritardo o fatto male; la gara equa costa il giusto; quella rapida costa di più e apre subito. Vale la scelta di «Regole e controlli», oppure si cambia con lo strumento in mano: tasti 1, 2 e 3.',
    'Un lavoro grande apre dopo qualche mese: intanto si vedono i ponteggi, e l’edificio non serve ancora a nessuno. Centrali, acquedotti e discariche invece lavorano dal primo giorno.',
    'Dove le case mancano o costano troppo, qualcuna viene su senza licenza: mattoni nudi e ferri sul tetto. Non paga tasse, e su un pendio può franare. Si può regolarizzare, demolire o lasciar stare.',
    'Dove le botteghe sono sole e la zona è trascurata, c’è chi chiede soldi ai negozianti per lasciarli in pace. Chi paga dichiara meno. Aiutano i controlli, la polizia vicina, un mercato coperto e strade dove si sta bene.',
    'Qualche volta una ditta offre soldi alla città per avere il prossimo cantiere. La lettera la legge solo il sindaco. Quello che si accetta può venire fuori anche dopo anni, più facilmente poco prima del voto: multa doppia e tre anni di sfiducia.',
    'I controlli si pagano ogni anno, ma chi guarda bene trova meno lavori fatti male, meno case senza licenza, e più persone che pagano le tasse.'] },

  // I: country
  ...(some.includes('country') ? [{ id: 'country', part: 'Governare', title: 'La campagna', icon: 'country', words: 'campi campagna raccolto grano orto vigna ulivi agrumi serre pascolo incolto contadini siccità sete acqua pesce barche lampare reti poderi agriturismo tutela terra cibo frantoio cantina', links: [P('country', 'Campagna e feste'), { overlay: 'crops', label: 'Mappa dei campi' }, { tool: 'b_k_press', label: 'Frantoio e cantina' }], text: [
    'Dove nessuno costruisce, vicino alle strade, la terra si coltiva da sola: grano, orti, vigne, ulivi, agrumi, pascoli e, dagli anni Sessanta, serre. Che cosa cresce dipende dal terreno, dall’acqua e da quanto il posto è in salita. I colori cambiano con i mesi.',
    'I campi danno da mangiare alla città. Più la tavola è piena di roba di qui, meglio sta la gente. Se la campagna è curata, il paesaggio porta visitatori e le cascine affittano stanze.',
    'Le zone vincono sempre: se tracci case su un campo il campo sparisce, e chi lo coltivava va pagato. Una vigna o un uliveto vecchio costano di più del grano. Nei primi due anni non si paga niente. In «Campagna e feste» puoi tutelare i campi: costruirci costa il triplo. Si fa per il paesaggio, non per i soldi.',
    'In un’estate secca i campi hanno sete. L’acqua che ricevono la decidi tu, e viene dalla stessa rete delle case: se alle case non basta, ai campi non ne arriva.',
    'Con il mare vicino ci sono barche e reti. Se si pesca più di quanto nasce, le reti tornano leggere: aiutano un periodo di riposo, un mare pulito e meno barche.'] },
  { id: 'feasts', part: 'Governare', title: 'Feste, squadra e grandi eventi', icon: 'country_fair', words: 'festa mercato bancarelle concerto polena patrono lampare squadra campionato classifica partita tifosi evento candidatura regata padiglione prato piazza luci calendario biglietti', links: [P('country', 'Campagna e feste'), { tool: 'b_k_fair', label: 'Prato delle feste' }, { tool: 'b_k_pitch', label: 'Campo della domenica' }], text: [
    'Da centocinquanta abitanti il paese fa le sue feste: mercati, concerti, la notte delle lampare e, una volta l’anno, la Festa della Polena. Si tengono nel Prato delle feste; se non c’è, all’arena, in piazza o nelle vie dei negozi. Vai a vedere: ci sono le bancarelle, la gente e la sera le luci.',
    'Il fondo delle feste decide quanto sono belle. Il cursore dice prima che cosa costano e che cosa danno. Senza fondo non c’è festa, e dopo un po’ manca a tutti. Sopra il cento per cento la gente piano piano ci si abitua: il di più vale sempre un po’ meno.',
    'Da novecento abitanti nasce la squadra. Gioca da settembre a primavera in un girone di otto: la prima sale di categoria e tutta la città fa festa, l’ultima scende. Contano il fondo, un campo suo e le scuole, ma un po’ anche la fortuna.',
    'Da tremila abitanti può arrivare sulla scrivania una candidatura per un grande evento, uno solo per volta. Costa per due anni e riempie la città per un mese. Più la città è pronta, più è facile vincere e più gente viene: la finestra dice che cosa manca. Dire di no non costa niente.'] }] : []),

  // J: vocation
  ...(some.includes('vocation') ? [{ id: 'vocation', part: 'Governare', title: 'La vocazione della città', icon: 'vocation', words: `vocazione mestiere mestieri direzione titolo azienda corsi officina crisi rinnova giovani imprese ${VOC.map(k => VOCATIONS[k].name).join(' ').toLowerCase()}`, links: [P('vocation', 'Vocazione'), { overlay: 'vocation', label: 'Mappa dei mestieri' }], text: [
    'Ogni città finisce per saper fare qualcosa meglio di altre. I mestieri sono otto: nascono da soli tra botteghe, uffici e officine, e si vedono dalle insegne. Quando uno arriva a pesare davvero, nel golfo cominciano a chiamare la città con un nome nuovo.',
    'Quattro cose fanno forte un mestiere. L’arte: chi lo fa da anni lo sa fare, e servono decenni. Il luogo: scuole, porto, terra, visitatori, a ognuno il suo. La filiera: chi gli lavora accanto. Il nome: quanto se ne parla fuori. Ne bastano due buone, e una sola non basta.',
    'Se non fai niente la città resta un po’ di tutto, ed è una scelta buona: quando un mercato cade se ne accorgono in pochi. Se scegli una direzione, i corsi e gli aiuti costano ogni anno e il cambiamento arriva in dieci o vent’anni, non prima.',
    'I mercati cambiano. Un mestiere che oggi tira tra trent’anni può non bastare più: allora la città lo rinnova, lo difende o lo lascia andare. Rinnovare costa anni magri e poi rende di nuovo. Chi vive di un mestiere solo, in una crisi soffre di più: posti vuoti, umore basso, cassa magra.',
    `Che cosa danno e che cosa chiedono. ${VOC.map(k => `${VOCATIONS[k].name}: ${low(VOCATIONS[k].good)} ${VOCATIONS[k].bad}`).join(' ')}`,
    'Dieci edifici insegnano i mestieri: due servono a tutti, gli altri a uno solo. Stanno tra i servizi, sotto «Mestieri della città». La finestra «Vocazione» (maiuscolo e O) dice che cosa sta diventando la città, perché, che cosa manca e quanto costa.',
  ] }] : []),

];
export const LIFE_TOPIC_OF = {
  // A
  districts: 'districts', heritage: 'heritage',

  // B
  politics: 'politics', election: 'politics', challenge: 'challenge', challenge_month: 'challenge',

  // C
  lines: 'lines', linemap: 'lines',

  // D
  film: 'film', filmsave: 'film', walk: 'walk',

  ...(some.length ? { care: 'care' } : {}),
  // E

  // F

  // G

  // H

  // I
  ...(some.includes('country') ? { country: 'country' } : {}),

  // J
  ...(some.includes('vocation') ? { vocation: 'vocation' } : {}),

};
