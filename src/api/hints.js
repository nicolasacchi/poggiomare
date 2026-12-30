// From the refusals of the game to what to do next.
/** A part of the city that is off. No command of a key turns it on, so no command is named. */
export const DARK = 'La accende chi ha fondato la città, dalla pagina del gioco: registro Calendario, «Vita della città». Una chiave non può, e in una sfida resta com\'è. matters, alla voce systems, dice quali parti sono accese: usa quelle.';
const HINTS = [
  [/spent[aoe] in questa città|In questa città .*(spent[ae]|non (è|sono) acces|non si consumano|non cambiano)|«Casa e cura» non è acceso|vocazione è spenta|fa parte di «Vocazione»|campagna e le feste|non è ancora in uso/, DARK],
  [/Fondi insufficienti|Servono ƒ|Non ci sono fondi/, 'Guarda finances. Aspetta che entrino soldi o scegli qualcosa di più piccolo. Tasse e prestiti (set_tax, take_loan) sono di chi tiene i conti: se non sei tu, si chiedono con propose: true.'],
  [/Disponibile dal/, 'Quella tecnica non esiste ancora: catalog con available=true mostra solo ciò che si può costruire oggi.'],
  [/Fuori dalla mappa/, 'I confini della terra conosciuta sono in status.land.'], [/editor del terreno/, 'Il sindaco sta ancora modellando il terreno: riprova quando la città è fondata.'],
  [/riva al mare|sul mare|accanto alla riva/, 'Chiedi a sites i luoghi adatti: considera già la costa.'], [/cascata/, 'Chiedi a sites: se non trova nulla, su questa mappa non ci sono cascate.'],
  [/binari/, 'Posa prima la ferrovia con lo strumento rail, poi la stazione accanto.'], [/metropolitana qui sotto/, 'Scava prima la linea con lo strumento metro, poi la stazione sopra.'],
  [/troppo irregolare|Pendenza|dislivello/, 'Livella con lo strumento level oppure cerca un posto piano con sites.'], [/edificio/, 'Guarda che cosa c\'è con tile; per liberare il posto usa bulldoze, oppure cerca altrove con sites.'],
  [/linea di trasporto|occupato/, 'Il posto è preso da una strada, da binari o da un filo: tile dice da che cosa. Un filo si toglie con bulldoze; altrimenti scegli caselle libere con map, livello base.'], [/acqua/, 'Sull\'acqua passano solo i ponti: guarda map per trovare la terraferma.'],
  [/ad angolo retto|curvare|incrocio/, 'Attraversa l\'altra linea in linea retta e ad angolo retto, un tratto alla volta.'], [/Ponte|ponti|sponde|Sponda/, 'Il ponte deve essere dritto e finire su terra da tutte e due le parti: allunga il tratto o spostalo di qualche casella.'],
  [/già costruito|già così|già in piano|dice già/, 'Non serve rifarlo: passa al lavoro successivo.'], [/Nessuna emergenza/, 'Le squadre si inviano solo durante un disastro.'], [/lodi|Lodi/, 'Le opere speciali si ottengono governando bene: guarda honours.'],
  [/macerie/, 'Lo strumento rubble le sgombera tutte insieme.'], [/Incendio|incendio|radiazioni|allagata|sommossa|tossica|lava/i, 'Aspetta la fine dell\'emergenza o invia le squadre con dispatch.'], [/Ne esiste già uno/, 'Se ne può avere uno solo.'], [/partita è finita/, 'Il mandato è finito: si può solo guardare.'],
  [/la banca (non|presta)/i, 'finances, alla voce credit, dice quanto presta la banca, a che tasso e perché.'], [/per estinguerlo/, 'finances dice quanto resta di ogni prestito: aspetta di avere i soldi, o continua con le rate.'], [/Accordo sconosciuto|già un contratto di questo tipo/, 'neighbours dice che cosa si può scambiare con ognuno (can_sign) e i contratti in corso.'], [/finestra «Il golfo»/, 'È la città di un\'altra persona: con i programmi si tratta con region, region_offer e region_answer.'],
  [/domanda non (ha più senso|c.è più)|domanda che non è più|non c.è tra le scelte/, 'matters dice la domanda di adesso, con il suo id e le scelte.'], [/abbastanza guai/, 'Prima va risolta l\'emergenza in corso: status, alla voce disasters.'],
  [/lavori da annullare|più di trenta giorni|Non si può più annullare/, 'Quello che è rimasto si corregge con un lavoro nuovo, o con bulldoze.'],
  [/quartiere non si unisce/, 'Servono due numeri diversi: sono in districts.'], [/sta già bene. Si restaura/, 'heritage elenca gli edifici antichi dal più rovinato.'],
  [/Contratto inesistente/, 'I contratti in corso, con il loro index, sono in neighbours.'], [/Cantiere sconosciuto|Scelta sconosciuta|scelta da fare|già deciso/i, 'I cantieri aperti, con il loro numero e che cosa aspettano, sono in works.'], [/proposta non c'è più|proposta non è più/, 'Le proposte aperte sono in honours (lodi) e in offers (petizioni e contratti).'], [/prestito/i, 'Prestiti in corso, limite e tasso sono in finances.'],
  [/linea elettrica fino al confine|tubatura fino al confine|strada fino al confine/, 'Porta la linea fino al bordo della mappa dal lato di quel vicino, poi chiedi di nuovo neighbours.'],
  // vita A
  [/Hai già 32 quartieri/, 'Con merge_districts un quartiere entra in un altro; con delete_district si toglie.'], [/C'è già un quartiere/, 'I nomi già usati sono in districts.'], [/non è più del quartiere|niente del quartiere|già tutto del quartiere/, 'Il livello districts di map fa vedere dove arriva ogni quartiere.'],
  [/tutelat|centro storico/i, 'Gli edifici antichi, con la loro età e chi li protegge, sono in heritage; la tutela di un edificio si toglie con protect_building e protect false, quella di un quartiere con set_district_rule historic null.'], [/si restaura quando|si tutela dai/, 'heritage elenca gli edifici antichi dal più rovinato.'],

  // vita B
  [/programma\b.*(Un'ordinanza|Per un'ordinanza|ordinanza non esiste|«)|^Un'ordinanza è in vigore|^Per un'ordinanza/, 'Le ordinanze, con id e anno, sono in catalog con topic ordinances. In un programma si scrivono con kind law, op is e value 1 o 0.'],
  [/tasse di un voto|tassa da mettere ai voti/, 'Ai voti vanno le tre tasse: kind tax, key R, C o I. Quelle dei singoli mestieri no.'], [/non ha fondi suoi|fondi da mettere ai voti/, 'I settori con fondi, e il valore di oggi, sono in finances alla voce funding_percent.'],
  [/i programmi non possono candidarsi/, 'Quello che pensi scrivilo con note: lo legge chi governa.'], [/Chi governa è già in corsa/, 'Il tuo programma è quello che fai da qui al voto, e le promesse (make_promise).'],
  [/promess[ae]|referendum|scelte vincolate|candidati: la scheda|di questo si parla già|mesi al voto|ha già detto di no/i, 'politics dice che cosa è aperto adesso, che cosa è vincolato e fino a quando.'],
  [/hanno deciso le elezioni|ha deciso un referendum/, 'È vincolato dal voto fino a quella data: politics, alla voce bound, dice tutto ciò che è vincolato. Fino ad allora cerca un\'altra strada.'], [/Le liste sono chiuse|Mancano meno di \d+ mesi al voto/, 'I tempi sono in politics: next, promise_until, stand_until.'], [/vita politica è spenta/, 'Senza vita politica non ci sono voto, promesse e comitati: il resto del gioco è lo stesso.'],
  [/non si guida con|In una sfida/, 'Le regole della sfida sono in challenge, alla voce rules: valgono uguali per tutti.'],

  // vita C
  [/^La metropolitana ferma|galleria della metropolitana|ponte o in galleria non si può scendere/, 'La metropolitana ferma solo a t_metro o t_junction, costruiti sopra una galleria (strumento metro). map con il livello underground le fa vedere.'], [/Ci sono già \d+ linee/, 'lines le elenca con i passeggeri: delete_line toglie quella che serve meno.'],
  [/fermata|fermate|circolare/i, 'Le fermate di un autobus vanno su una strada, quelle del tram sui binari del tram, quelle della metropolitana su una stazione (t_metro) o un interscambio (t_junction): guarda map con il livello base e prova con preview_line.'],
  [/linee (sono|al massimo)|40 linee|percorso è troppo lungo/, 'Accorcia o togli una linea: lines le elenca con i passeggeri di ognuna.'],

  // vita E: wear
  [/Questo ponte non c'è più|non c'è niente da riparare/, 'Lo stato di strade, tubi ed edifici, con il numero di ogni ponte, è in upkeep.'], [/fogne si stanno già|fogne da raddoppiare/, 'In upkeep, alla voce separate_drains_percent, si vede a che punto sono le fogne separate.'],

  // vita F: times
  [/non c'è un'epidemia|La misura si cambia una volta al mese|già stati chiusi sei mesi/, 'times dice se c\'è un\'emergenza, da quanto, e come andrebbe con ogni misura.'],

  // vita G: margins
  [/otto quartieri con un patto/, 'I patti in corso, con la loro fine, sono in margins alla voce agreements.'],

  // vita H: legality

  // vita I: country
  [/un anno nei campi|sui campi|ai contadini/, 'country dice quali campi ci sono e quanto costa costruirci sopra; map con il livello crops dice dove.'],

  // vita J: vocation
  [/scelto una direzione da poco/, 'Impegno e corsi si cambiano quando si vuole con lo stesso mestiere; togliere la direzione, con nessuna, si può sempre.'], [/Prima scegli il mestiere del quartiere/, 'Con set_district_rule, rule trade, si sceglie il mestiere; poi relief è lo sconto sulle tasse di chi lo fa.'], [/Qui non c’è mare/, 'vocation dice quali mestieri sono adatti a questa terra: fit good, hard o no.'],

];
/** command: whose refusal it is. A place is looked at with tile; for all the rest the way out is the card of the command. */
const PLACED = new Set([undefined, 'build', 'batch', 'preview', 'dispatch', 'sites', 'tile']);
const TENDER = `${DARK} Per costruire togli tender: il lavoro costa il prezzo di listino.`;
export const hintFor = (error, command) => (/«Regole e controlli» non è acces/.test(error || '') ? (PLACED.has(command) ? TENDER : DARK) : null) || HINTS.find(([re]) => re.test(error || ''))?.[1] || (PLACED.has(command) ? 'Guarda la casella con tile e prova prima con preview, che non costa nulla.' : `I campi e un esempio sono nella scheda: help {"command":"${command}"}.`);
