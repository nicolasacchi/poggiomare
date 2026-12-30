// "Il Grecale": the city paper. Articles are written from what really happened; editions add columns computed from live figures.
import { SECTOR_NAMES, DEPT_NAMES } from './sim/state.js';
import { MONTH_NAMES } from './constants.js';
import { DISASTERS } from './catalog.js';
import { fmt, florins, elide, at } from './sim/util.js';
import { COUNTRY_NEWS } from './life/country-news.js';

export const PAPER_NAME = 'Il Grecale';
const KIND = { power: 'l\'elettricità', water: 'l\'acqua', waste: 'i rifiuti' };
// Each event has several headline/body pairs. {x} placeholders come from the event data plus city, mayor, year.
export const TEMPLATES = {
  // vita E: wear
  wearMended: [['{name}: si torna a passare', 'Travi nuove e asfalto liscio. Per qualche settimana resta il cantiere, poi autobus e carri passano come prima.'], ['{name} rimesso a nuovo', 'La squadra dei lavori ha finito prima del previsto e si è fermata a mangiare sul posto.']],
  wearGood: [['Strade che si fanno guardare', 'Una buca ogni tanto, tappata il giorno dopo: le strade di {city} stanno a {streets} su 100. Le case lungo la via valgono di più.'], ['Il selciato che non fa rumore', 'Chi arriva da fuori rallenta per guardare le strade: stanno a {streets} su 100. In municipio qualcuno arrossisce.']],
  wearShut: [['{name}: non passa più nessuno', 'I tecnici hanno messo le sbarre. Il traffico cerca un\'altra strada, finché non arriva la riparazione.'], ['Sbarre bianche e rosse', '{name} chiude al traffico: la struttura non è più sicura. I pescatori ci vanno a piedi.']],
  wearWarn: [['{name}: i tecnici scrivono ancora', 'La struttura è aperta contro il loro parere. Una riparazione oggi costa meno di un crollo domani.'], ['Terza lettera sullo stesso argomento', '{name}: le crepe si allargano, e in municipio la pratica è sempre in cima alla pila.']],
  wearLimit: [['{name}: si passa uno alla volta', 'La struttura è stanca. Per prudenza autobus e tram girano al largo, e davanti si fa la coda.'], ['Un cartello, una fila', '{name}: passaggio alternato finché non arrivano i lavori.']],
  wearFall: [['{name}: il crollo all\'alba', 'La struttura ha ceduto dopo mesi di avvisi. I soccorsi sono sul posto; adesso manca una strada.']],
  wearFlood: [['Acqua alta in {place}', 'Le fogne non hanno tenuto la pioggia: {tiles} tratti di strada sono sott\'acqua. Domani si asciuga, dicono.'], ['Strade allagate in {place}', 'Un\'ora di pioggia e la via è diventata un canale. Si vendono stivali, e si parla solo di tombini e di vasche di pioggia.']],

  // vita F: times
  timesUp: [['Si riaprono i cancelli', 'Gli affari riprendono: poche assunzioni, molti sospiri di sollievo.'], ['Il peggio è passato', 'Le ditte tornano a chiamare e le vetrine a cambiare.']],
  timesBoom: [['Ordini fino a Natale', 'Gli affari corrono in tutta la regione. Davanti a tutti: {who}. I prezzi salgono un poco.'], ['Anni buoni', 'Si assume, si costruisce, si brinda. Chi è prudente mette da parte qualcosa.']],
  timesSlow: [['Il telefono squilla meno', 'Gli affari rallentano: non è ancora una crisi, ma in fabbrica se ne parla.'], ['Aria di fiacca', 'Le ditte rimandano gli acquisti. Le prime a sentirlo: {who}.']],
  timesDown: [['Tempi magri', 'Gli affari vanno male in tutta la regione. Chi soffre di più: {who}.'], ['La crisi bussa alle porte', 'Meno ordini, meno assunzioni. Di solito dura un anno o due, poi passa.']],
  timesClosing: [['{name}: voci di chiusura', 'In {place} {n} persone aspettano di sapere. Se gli affari tornano, la fabbrica resta.'], ['L\'ultimo turno, forse', 'La direzione di uno stabilimento in {place} parla di chiudere fra sei mesi: {n} posti di lavoro.']],
  timesClosed: [['{name}: spente le luci', 'In {place} hanno chiuso i cancelli: {n} persone cercano un altro posto. L\'edificio resta, e aspetta qualcuno.']],
  timesStays: [['Ci hanno ripensato', '{name}: gli ordini sono tornati e la fabbrica in {place} resta aperta.']],
  timesArrive: [['Valigie alla stazione', '{n} persone arrivano da fuori in cerca di casa e lavoro. Qualcuno ha portato una pentola di minestra.'], ['Facce nuove in piazza', 'Arrivano in {n}. Cercano una stanza, un mestiere e il forno migliore.']],
  timesArrived: [['Hanno trovato casa', 'Delle {came} persone arrivate da fuori {n} vivono ormai qui. I bambini hanno già l\'accento di {city}.']],
  timesRumour: [['Si parla di una febbre', 'Dalle città vicine arrivano notizie di malati: {ill}. I medici contano i letti.'], ['I medici guardano fuori', '{ill}: per ora è altrove. Lavarsi le mani, dicono, non è mai stato di troppo.']],
  timesIll: [['{ill}: i primi casi in città', 'Tosse in tram, banchi vuoti a scuola. Gli ambulatori restano aperti fino a tardi.']],
  timesIllOver: [['Le finestre si riaprono', '{ill}: è finita dopo {months} mesi. {dead} {ready}']],
  timesDry: [['Non piove', 'I pozzi scendono e i campi si spaccano. Se continua così, l\'estate sarà lunga.'], ['Un cielo troppo bello', 'Da settimane non cade una goccia. I giardinieri guardano le nuvole che non ci sono.']],
  timesDryOver: [['Finalmente piove', 'La siccità è finita dopo {months} mesi. {how} {ready}']],
  timesSnow: [['Neve in arrivo', 'Fra {days} giorni ne cadrà molta. Pale, sale e candele spariscono dai negozi.']],
  timesSnowOver: [['{cm} centimetri, poi il sole', 'Strade di nuovo libere dopo {days}.{spared} Nei cortili restano pupazzi di ogni statura.']],
  timesWoods: [['Boschi secchi', 'In {place} basta una scintilla: caldo, vento e foglie secche a due passi dalle case.']],
  timesWoodsSpared: [['Il bosco è ancora lì', '{how} {ready}']],

  // vita G: margins
  marginsHomes: [['{n} famiglie nelle case del Comune', 'Una sedia alla finestra, i nomi nuovi sul citofono: la chiave numero {n} l\'ha ritirata una nonna con il cappello buono.'], ['La chiave numero {n}', 'Le case comunali hanno {n} famiglie. In cortile hanno già litigato per il fico, e fatto pace.']],
  marginsMarket: [['Apre il mercato coperto', 'Banchi sotto il vetro anche quando piove. Il primo pesce spada è stato applaudito.']],
  marginsDear: [['Dove gli affitti corrono', 'C\'è un quartiere in cui il fornaio non può più abitare sopra il forno. Il valore sale, e con lui gli scatoloni sul marciapiede.'], ['Bella via, cara via', 'In un quartiere di {city} le case valgono di più ogni anno: chi ha la stessa paga di prima fa i conti due volte.']],

  // vita H: legality
  legalityOpen: [['{name}: si apre', 'Tolti i ponteggi, spazzata la soglia. La prima persona è entrata prima ancora che finissero i discorsi.'], ['Aperto: {name}', 'La gru se n\'è andata di notte, senza salutare. Da stamattina la porta è aperta.']],
  legalityLateOpen: [['{name} apre, finalmente', 'Con calma, ma apre. Il guardiano del cantiere ha chiesto se può restare.'], ['{name}: si apre in ritardo', 'I bambini che avevano visto la prima buca sono cresciuti di una taglia. Ma la porta, oggi, è aperta.']],
  legalityLate: [['{name}: il cantiere rallenta', 'Mancano le travi, poi manca chi le monta. Ora si parla di {when}.'], ['Ritardi al cantiere: {name}', 'La gru gira piano e i manovali fanno la settimana corta. Nuova data: {when}.']],
  legalitySlide: [['Frana il pendio, giù una casa', 'La pioggia ha portato via un pezzo di collina e una casa costruita senza licenza. I vicini hanno dormito nella palestra.']],
  legalityBroke: [['{name}: ha ceduto', 'Un rumore secco, poi la polvere. Nessun ferito, molta vergogna: i materiali erano più poveri di quelli pagati. Rimetterlo a posto costa {cost}.'], ['Cede un pezzo: {name}', 'Qualcuno aveva risparmiato sul cemento, e il conto è arrivato oggi: {cost}.']],
  legalityTrace: [['Un favore viene a galla', 'La città aveva preso soldi da una ditta che voleva un cantiere. Multa di {fine}, e al mercato non si parla d\'altro. {how}']],
  legalityOldTrace: [['Un vecchio favore viene a galla', 'È una storia della giunta di allora, ma la multa la paga la città: {fine}. {how}']],
  legalityWon: [['{name}: ripara la ditta', 'Il giudice ha dato ragione alla città: il lavoro era fatto male e chi l\'ha fatto lo rifà, gratis.']],
  legalityLost: [['{name}: causa persa', 'Per il giudice le prove non bastano. La ditta saluta, la città paga l\'avvocato.']],
  legalityAmnesty: [['Case senza licenza, si regolarizza', '{n} case hanno un numero civico e le tasse da pagare. Sul pendio, intanto, c\'è chi misura il terreno.']],
  legalityTogether: [['La fila davanti al forno', 'Il panettiere ha raccontato tutto, e stamattina la fila girava l\'angolo. Le botteghe della via hanno deciso di parlare insieme.']],
  legalityTold: [['La lettera è finita dal giudice', 'Una ditta offriva soldi per avere un cantiere. Il comune ha risposto no, e ha portato la lettera in tribunale.']],

  // vita I: country
  ...COUNTRY_NEWS,

  // vita J: vocation
  vocTitle: [['«{title}»', 'Nel golfo {city} ormai la chiamano così. Nessuno ricorda chi ha cominciato, e in tre dicono di essere stati loro.'], ['Un nome per {city}', 'Fuori di qui la chiamano «{title}». In municipio si rifanno i cartelli all\'ingresso della città.']],
  vocLost: [['Il nome resta solo sui muri', '«{title}»: in città si dice ancora, fuori non lo usa più nessuno.'], ['Una volta la chiamavano «{title}»', 'Da qualche anno nel golfo dicono soltanto {city}. I cartelli nuovi sono più corti.']],
  vocTurned: [['Stesse mani, mestiere nuovo', 'Prima {first}, adesso {second}. Chi ha imparato da capo insegna a chi arriva.'], ['Finiti gli anni di mezzo', 'I corsi serali hanno chiuso le iscrizioni: {first} li insegna la nonna, in officina si parla d\'altro, {second}.']],
  vocCrisis: [['Pochi ordini, molte sedie vuote', '{line} In città {n} persone vivono di questo mestiere.'], ['Il mestiere della città non tira', '{line} Se ne parla in {n} famiglie, e a bassa voce al mercato.']],
  vocGrown: [['{name}: dal garage all\'insegna grande', 'Erano due stanze e una serranda che non chiudeva. Adesso cercano personale.'], ['Ce l\'hanno fatta: {name}', 'Più di dieci anni con i conti in un quaderno, e da oggi una sede vera.']],
  vocWon: [['{name} ha scelto {city}', '{n} persone del mestiere lavoreranno per loro, con paghe più alte. Il bar di fronte ha ordinato altre sedie.'], ['La grande azienda viene qui', '{name} apre in città: {n} posti pagati meglio, e una fila di curiosi al cancello.']],
  vocMissed: [['{name} ha scelto {to}', 'Il motivo, detto a mezza voce: {why}.'], ['Sarà per un\'altra volta', '{name} apre a {to}: {why}.']],
  vocNotice: [['{name} prepara le casse', 'Fra sei mesi se ne va: hanno trovato di meglio altrove. Restano {n} persone che sanno fare quel lavoro.'], ['Un cartello al cancello', '{name} lascia {city} fra sei mesi. In {n} cercano già un altro banco.']],
  vocGone: [['{name}: cancello chiuso', '{n} persone tornano alle ditte di prima, con paghe più basse. Qualcuno pensa di mettersi in proprio.'], ['L\'ultimo turno di {name}', 'La grande azienda se n\'è andata. Il mestiere resta: lo sanno fare in {n}.']],

  // the desk of the second group
  lean: [['Il comune va in economia', 'La cassa è in rosso da due mesi: manutenzioni, controlli e aiuti scendono al minimo. Torna tutto come prima dopo sei mesi in attivo.'], ['Si spegne una lampadina su due', 'Conti in rosso: ogni voce che si può stringere è stata stretta, e in municipio si scrive sul retro dei fogli.']],
  leanOver: [['Finita l\'economia', 'Sei mesi in attivo: le regolazioni tornano come il sindaco le aveva scelte.'], ['Il comune riapre i cordoni', 'I conti tengono da mezzo anno: manutenzioni e servizi riprendono il passo di prima.']],
  plantOld: [['{name}: le caldaie tossiscono', 'I tecnici danno all\'impianto altri {years} anni di vita, a voler essere gentili.'], ['Centrale stanca, tecnici preoccupati', '{name}: secondo la perizia restano circa {years} anni. Il comune valuta la sostituzione.']],
  plantReplaced: [['Macchine nuove alla centrale', '{name} rimessa a nuovo per {cost}. Gli operai hanno conservato la vecchia sirena.'], ['Turno di notte, turbine nuove', 'Spesi {cost} per sostituire gli impianti: {name} riparte da zero.']],
  plantExplodes: [['Boato all\'alba: salta la centrale', '{name} ha ceduto dopo anni di avvisi. Vetri rotti in tutto il quartiere.'], ['La centrale non ha aspettato la riunione', 'Esplosione all\'impianto: {name} è fuori uso e la zona è isolata.']],
  landfillSoon: [['La collina cresce', 'Una discarica è piena per quattro quinti: restano pochi anni per trovare un altro posto, o per dividere meglio i rifiuti.'], ['Discarica: si vede il bordo', 'I tecnici chiedono di decidere adesso dove andranno i camion fra tre anni.']],
  landfillFull: [['La discarica ha finito lo spazio', 'I camion fanno la fila al cancello: serve un altro sito o meno rifiuti.'], ['Una collina che nessuno voleva', 'Il cumulo ha raggiunto il limite. Gli autisti chiedono dove andare.']],
  sectorUp: [['{sectorName}: ordini a pieno ritmo', 'I mercati chiedono di più e i cancelli restano aperti anche di sabato.'], ['Buon vento per il settore {sectorLow}', 'Le ditte cittadine cercano personale e spazi.']],
  sectorDown: [['{sectorName}: magazzini pieni', 'La domanda cala e qualche azienda rinvia le assunzioni.'], ['Il settore {sectorLow} tira la cinghia', 'Commesse in calo: i sindacati chiedono un incontro in comune.']],
  portProblem: [['Porto sulla carta', 'Le gru non arrivano: {why}.'], ['Bitte senza navi', 'La zona portuale resta vuota perché {why}.']],
  airProblem: [['Aeroporto, decollo rinviato', 'I lavori sono fermi: {why}.'], ['Per ora volano solo i gabbiani', 'Zona aeroportuale ferma: {why}.']],
  loanPaid: [['Ultima rata, brindisi in ragioneria', 'Estinto il prestito da {amount}.']],
  loanTaken: [['La banca apre il cassetto', 'Il comune ottiene {amount}. Interesse annuo: {rate}%.'], ['Nuovo prestito per {city}', 'Firmati {amount}: le rate dureranno vent\'anni.']],
  inTheRed: [['Casse comunali in rosso', 'Il saldo segna {funds}. Senza rimedi arriverà un commissario.'], ['In ragioneria finisce l\'inchiostro nero', 'Conti a {funds}: servono entrate o tagli.']],
  lastCall: [['La prefettura scrive un\'altra volta', 'Il consiglio sarà sciolto {when}, se i conti restano in perdita. Vie ancora aperte: {ways}.']],
  commissionerIn: [['Il commissario ha già le chiavi', 'Tasse al tredici per cento e servizi ridotti finché i conti non tornano.']],
  commissionerOut: [['Conti a posto, il commissario saluta', 'Il consiglio riprende i pieni poteri. Lascia una pianta e un lungo promemoria.']],
  mandateOver: [['Sciolto il consiglio comunale', 'Dopo un debito senza fine il mandato si chiude qui: le chiavi di {city} passano ad altri.']],
  dealSigned: [['Stretta di mano con {town}', 'Firmato il contratto per {kindName}.'], ['{town} e {city}, affari di confine', 'L\'accordo riguarda {kindName} e durerà dieci anni.']],
  dealBroken: [['Contratto saltato con {town}', 'La penale costa {fee}.']],
  dealEnded: [['Scade l\'accordo con {town}', 'Il contratto per {kindName} è arrivato a termine senza rinnovo.']],
  regionNear: [['Al confine c\'è {town}', 'Dove il cartello diceva solo «fine del comune» adesso governa {who}. Il primo scambio: due casse di limoni.'], ['{town} accende le luci oltre il crinale', 'La città di {who} confina con la nostra. Per parlarsi serve una strada, da tutte e due le parti.']],
  regionFar: [['{town} lascia il confine', 'Gli uffici hanno chiuso senza rumore. Da quella parte resta {back}, come una volta.']],
  regionDeal: [['{town} e {city}, affari di famiglia', 'L\'accordo per {kindName} vale {months} mesi, ciascuno con il suo calendario.']],
  regionDealEnd: [['Finisce l\'accordo con {town}', 'Il contratto per {kindName} non è più in vigore.']],
  regionLate: [['{town} non consegna', 'Il contratto per {kindName} è fermo: finché resta così nessuno paga.']],
  regionGift: [['Un dono da {town}', 'In cassa arrivano {amount}. {note}'], ['{town} manda {amount}', '{note} In municipio si cerca una carta da lettere all\'altezza.']],
  regionAid: [['Arrivano da {town}', 'Una squadra di {crew} ha passato il confine senza fermarsi. Resterà qualche settimana.']],
  regionWork: [['{name}: finita, ed è di tutti', '{what} Al taglio del nastro c\'erano tutte le bande del golfo, e nessuna suonava lo stesso pezzo.']],
  strikeStarts: [['Braccia incrociate: {deptName}', 'I fondi sono scesi troppo e il servizio si ferma.'], ['Sciopero: {deptName}', 'Presidio sotto il municipio con caffè e striscioni.']],
  strikeEnds: [['Si torna al lavoro: {deptName}', 'Rientra lo sciopero, restano le richieste.']],
  roadCollapse: [['Cede l\'asfalto', 'Una strada senza manutenzione è sprofondata nella notte.'], ['Voragine in strada', 'Il cratere ha già un soprannome, la riparazione no.']],
  dryness: [['Fontane al minimo', 'Piove poco e le pompe rendono meno: le torri piezometriche fanno la differenza.'], ['Il torrente è un sentiero', 'La siccità riduce la portata degli acquedotti.']],
  promiseKept: [['Promessa mantenuta', '{name}: il quartiere ringrazia con una tavolata in strada.']],
  promiseBroken: [['Promessa dimenticata', '{name}: è passato un anno e non si è visto un mattone.']],
  forestLost: [['Tagliati i boschi, tagliato il contributo', 'La regione ritira i fondi promessi per gli alberi.']],
  offerYes: [['Il municipio dice sì', '«{title}»: la proposta è accolta.'], ['Firma in giornata', '«{title}»: il consiglio approva senza chiedere una pausa.']],
  offerNo: [['Il municipio dice no', '«{title}»: la proposta torna al mittente.'], ['Grazie, ma no', '«{title}»: il consiglio ringrazia e passa al punto successivo.']],
  achievement: [['{city} festeggia: {name}', 'La giunta appende una nuova targa nell\'atrio.'], ['Una targa in più: {name}', 'Traguardo raggiunto, banda in piazza alle sei.']],
  honour: [['{name}: {level} per {city}', '{what} La banda suona, il consiglio sceglie un\'opera fra tre.'], ['Lode alla città: {name}', '{level}. {what} In municipio aspettano tre disegni.']],
  workChoice: [['{name}: ora tocca decidere', '{what} Il cantiere aspetta la scelta del consiglio.']],
  workPhase: [['{name}: finita «{phase}»', 'Si toglie un ponteggio e se ne monta un altro. Pane e acciughe per le squadre.'], ['Una fase in meno', '{name}: compiuta «{phase}», si passa alla prossima.']],
  workDone: [['{name}: opera compiuta', 'Anni di polvere, una mattina di silenzio e poi gli applausi. {city} ha una cosa che prima non c\'era.']],
  popMark: [['Siamo in {n}', 'L\'anagrafe di {city} supera quota {n} abitanti.'], ['Quota {n}', 'La nuova residente numero {n} ha tre giorni e dorme molto.']],
  tech: [['Novità: {name}', 'Da quest\'anno il progetto è alla portata di {city}. Gli uffici tecnici hanno già finito i lucidi.'], ['Arriva il futuro: {name}', 'Il progetto è disponibile dal {year}.']],
  techLaw: [['Nuova ordinanza possibile: {name}', 'Il consiglio può adottarla da quest\'anno.']],
  unlock: [['{name}: si può cominciare', 'Il progetto è in municipio: manca solo il posto giusto.'], ['Scelta fatta: {name}', 'I mastri regalano le giornate, il comune trova il terreno.']],
  blight: [['Persiane chiuse in {n} edifici', 'La causa più citata dai proprietari: {cause}.'], ['Vetrine vuote, {n} indirizzi spenti', 'Chi se ne va racconta che {cause}.']],
  blackout: [['Serata a lume di candela', 'Le centrali non bastano: una parte di {city} resta al buio.'], ['Corrente a turni', 'Manca {pct}% dell\'energia richiesta.']],
  thirst: [['Rubinetti a singhiozzo', 'All\'acquedotto manca {pct}% dell\'acqua richiesta.']],
  jam: [['In coda con filosofia', 'Il viaggio medio verso il lavoro dura {min} minuti.']],
  disasterStart: [['Emergenza: {dis}', 'Le squadre di soccorso sono in allerta in tutta la città.'], ['{dis}: {city} trattiene il fiato', 'Il municipio invita a seguire le indicazioni dei soccorritori.']],
  disasterEnd: [['Fine dell\'emergenza', '{dis}: si contano i danni e si ringraziano le squadre.']],
};
// Days before the same recurring story may return (default 25).
const ECHO = { blight: 240, blackout: 60, thirst: 150, jam: 360, dryness: 180, portProblem: 180, airProblem: 180, roadCollapse: 90, inTheRed: 60 };
// Events that enter the edition without an instant flash.
const QUIET = new Set(['offerYes', 'offerNo', 'techLaw']);

const fill = (t, d) => t.replace(/\{(\w+)\}/g, (_, k) => (d[k] ?? '…'));
export class Newspaper {
  constructor(sim) { this.sim = sim; this.pool = []; this.seq = 0; this.last = {}; this.columns = []; }
  serialize() { return { seq: this.seq, pool: this.pool, last: this.last }; }
  restore(o) { if (o) { this.seq = o.seq || 0; this.pool = o.pool || []; this.last = o.last || {}; } }
  expand(d) {
    const s = this.sim.state;
    return { city: s.name, mayor: s.mayor, year: s.year, sectorName: SECTOR_NAMES[d.sector], sectorLow: (SECTOR_NAMES[d.sector] || '').toLowerCase(), deptName: DEPT_NAMES[d.dept]?.toLowerCase(), kindName: KIND[d.kind], ...d };
  }
  event(type, data = {}, tone = 'neutral', silent = false) {
    const set = TEMPLATES[type]; if (!set) return null;
    const s = this.sim.state, key = type + (ECHO[type] ? '' : (data.x === undefined || data.x === null ? '' : data.x - this.sim.world.ox)) + (data.sector ?? data.dept ?? data.name ?? '');
    if (s.totalDays - (this.last[key] ?? -999) < (ECHO[type] || 25)) return null;       // no echo of the same story
    this.last[key] = s.totalDays;
    const [h, b] = this.sim.rng.pick(set), d = this.expand(data);
    const a = { id: ++this.seq, date: { year: s.year, month: s.month, day: s.day }, type, headline: fill(h, d), body: fill(b, d), tone };
    if (data.x !== undefined) { a.x = data.x; a.y = data.y; }
    this.pool.push(a); if (this.pool.length > 24) this.pool.shift();
    if (silent) return a;
    s.news.push(a); if (s.news.length > 200) s.news.splice(0, s.news.length - 200);   // newest last
    if (!QUIET.has(type)) this.sim.game.emit('news', a);
    return a;
  }
  // Columns written from current numbers: every sentence is checked against the state.
  column() {
    const { sim } = this, s = sim.state, r = sim.rng, A = s.averages, out = [], add = (headline, body, tone = 'neutral') => out.push({ headline, body, tone });
    const top = s.poll.issues[0];
    if (top) add(r.pick(['Sondaggio: di cosa si parla al bar', 'La voce del mercato', 'Il termometro di piazza']), `Il gradimento del municipio è ${at(Math.round(s.approval))}%. Il problema più citato è «${top.label.toLowerCase()}», con ${elide(top.share)}% delle risposte.`, s.approval >= 55 ? 'good' : s.approval < 40 ? 'bad' : 'neutral');
    else if (s.population > 100) add('Sondaggio: nessuno si lamenta', `Gradimento ${at(Math.round(s.approval))}%. L'intervistatore ha dovuto insistere per avere una critica.`, 'good');
    const w = s.weather;
    add(r.pick(['Il tempo', 'Cielo e mare', 'Dal belvedere']), `${w.seasonLabel}, ${w.label.toLowerCase()}, ${w.temp} gradi. ${w.wetness < 0.4 ? 'I pozzi sono bassi: meglio non sprecare acqua.' : w.wind > 0.7 ? 'Vento teso: ottimo per i mulini, meno per i cappelli.' : w.rain ? 'Ombrello consigliato.' : w.type === 'clear' ? 'Panchine al sole contese dal primo mattino.' : w.type === 'heat' ? 'Si cerca l\'ombra, si trova solo quella del campanile.' : 'Chi stende i panni tiene d\'occhio le nuvole.'}`);
    if (s.population > 300) {
      if (s.unemployment > 10) add('Cercasi lavoro', `La disoccupazione è ${at(Math.round(s.unemployment))}%. All'ufficio di collocamento la fila gira l'angolo.`, 'bad');
      else if (s.demand.R > 0.4) add('Cercasi casa', 'Le stanze in affitto spariscono in un pomeriggio: servono nuovi quartieri.', 'neutral');
      if ((s.transport.avgCommute || 0) > 0) add('Pendolari', `Si arriva al lavoro in ${Math.round(s.transport.avgCommute)} minuti in media; ${elide(Math.round(s.transport.shares.car * 100))}% dei viaggi è su strada con mezzi privati, ${elide(Math.round(s.transport.shares.walk * 100))}% a piedi.`);
      if (A.pollution > 60) add('Panni grigi al balcone', 'Chi stende il bucato accanto alle officine lo ritira più scuro di prima.', 'bad');
      if (A.crime > 70) add('Lucchetti esauriti', 'Il ferramenta non ha mai venduto tanto: i quartieri chiedono più pattuglie.', 'bad');
      if (s.eq > 100) add('Tesi e tisane', 'La città legge molto: le conferenze del giovedì sono sempre piene.', 'good');
      if (s.tourism > 500) add('Valigie in arrivo', `${fmt(s.tourism)} visitatori l'anno e granite finite entro mezzogiorno.`, 'good');
    }
    const best = Object.entries(s.industries).filter(([, v]) => v.size > 20).sort((a, b) => b[1].size - a[1].size)[0];
    if (best) add('Fischio d\'inizio turno', `Il settore che dà più lavoro è ${SECTOR_NAMES[best[0]].toLowerCase()}: ${fmt(best[1].size)} addetti.`);
    const net = (sim.lastIncome || 0) - (sim.lastExpense || 0);
    add(r.pick(['Dalla ragioneria', 'Conti in piazza']), net >= 0 ? `Il bilancio promette un avanzo di ${florins(net)} l'anno.` : `A questo ritmo il comune perde ${florins(-net)} l'anno.`, net >= 0 ? 'good' : 'bad');
    if (s.population > 50) add(r.pick(['Piccoli annunci', 'Avvisi']), r.pick(['Smarrito ombrello giallo sul molo. Il vento sa dov\'è.', 'Scambio limoni con lezioni di fisarmonica. Orari da concordare.', 'Vendesi barca quasi asciutta. Astenersi capitani severi.', 'Il coro del quartiere cerca un tenore, o almeno qualcuno puntuale.', 'Il gatto della stazione ha compiuto dieci anni: rinfresco al binario.', 'Cercasi proprietario di una scarpa trovata in cima al campanile.', 'La gara di torte salate è rinviata: la giuria ha già pranzato.', 'Corso serale di nodi marinai. Portare corda e pazienza.']));
    return out;
  }
  edition() {
    const s = this.sim.state, main = this.pool.slice().sort((a, b) => weight(b) - weight(a)).slice(0, 4), cols = this.column();
    for (let i = cols.length - 1; i > 0; i--) { const j = this.sim.rng.int(i + 1); [cols[i], cols[j]] = [cols[j], cols[i]]; }
    const articles = [...main, ...cols.slice(0, Math.max(3, 6 - main.length)).map(c => ({ id: ++this.seq, date: { year: s.year, month: s.month, day: s.day }, ...c }))];
    this.pool = [];
    const ed = { name: PAPER_NAME, number: ++this.sim.editionNo, date: { year: s.year, month: s.month, day: s.day }, dateLabel: `${MONTH_NAMES[s.month]} ${s.year}`, articles };
    s.edition = ed; this.sim.game.emit('edition', ed); return ed;
  }
}
const weight = a => (a.tone === 'bad' ? 2 : a.tone === 'good' ? 1 : 0) + ({ plantExplodes: 9, disasterStart: 9, commissionerIn: 8, lastCall: 8, mandateOver: 9, popMark: 4, honour: 6, workDone: 8, workPhase: 5, workChoice: 5, blackout: 5, tech: 3, strikeStarts: 5 }[a.type] || 0);
export const disasterName = t => DISASTERS[t]?.name || 'Emergenza';
