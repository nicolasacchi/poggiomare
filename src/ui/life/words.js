// Pages of the handbook about "vita": records like TOPICS of src/ui/guide.js, written when the feature can be used; and the page that explains each window (TOPIC_OF).
export const LIFE_TOPICS = [
  // A: districts, heritage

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

  // D: film, walk

];
export const LIFE_TOPIC_OF = {
  // A

  // B
  politics: 'politics', election: 'politics', challenge: 'challenge', challenge_month: 'challenge',

  // C

  // D

};
