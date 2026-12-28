# Il golfo: contratto fra le parti

Più sindaci, ognuno con la propria città, in un golfo comune. Le città confinanti prendono il posto dei vicini inventati dal gioco.
Una città fuori da ogni golfo gioca come prima, con i vicini inventati.

## Decisioni
1. **Tutto gira sul server**: le città, il golfo e i conti fra loro. Le pagine guardano e chiedono. Com'è fatta una città sul server è scritto in [COMUNE.md](COMUNE.md).
2. **Ogni città ha il suo calendario.** Una città addormentata non incassa e non paga: trova tutto quando si apre. I contratti contano i mesi di ciascuna.
3. **Il denaro fra città passa da un libro mastro** scritto sul disco prima di rispondere. Una somma esce una volta ed entra una volta, anche se il processo muore in mezzo.
4. **Il collegamento vale se arriva da tutte e due le parti**: strada, ferrovia, linea o tubo devono toccare il confine nelle due città.
5. **Si entra per invito.** Chi non è invitato non sa nemmeno che il golfo c'è: riceve 404.

## Il golfo
Griglia di lotti `w`×`h`, da 2×2 a 6×6. Lato N = y-1, E = x+1, S = y+1, W = x-1. Un lotto libero o fuori griglia tiene il vicino inventato. Un sindaco può avere fino a quattro città nello stesso golfo; una città sta in un golfo solo (`elsewhere`). Restano fuori le città degli scenari e quelle senza limiti di spesa.
**In quale golfo vive una città è scritto solo nel file del golfo**, così le due cose non possono contraddirsi.
Tutte le città di un golfo stanno nello stesso motore (un *worker*). Quella che entra da un altro motore si salva, si sposta e riprende con le sue linee aperte.
Una città arrivata da un file ha il segno `brought`: nelle classifiche si legge «portata da fuori».

**Fotografie.** Le fa il server a ogni mese di gioco, e subito quando comincia o finisce un disastro o finisce il mandato: nome, abitanti, anno, gradimento, lavoro, avanzi, collegamenti, squadre, emergenza, contratti che non riesce a onorare. Mai la cassa.
**Visite.** Chi ha una città nel golfo può aprire quelle degli altri: è la solita linea della città, con il ruolo di visitatore, e porta soltanto i campi ammessi. Se il sindaco è lì, si vede la città cambiare.

## Chi fa che cosa
- **`src/net/protocol.js`** (puro): tutte le regole. `applyOp(region, op, who, now, opId?) -> {ok, region, events, error}` non cambia mai ciò che riceve; `who.city` limita chi agisce a quella città. `applySnap` per le fotografie, `readUpTo` per le righe lette, `setOwner` quando una città cambia sindaco, `viewFor(region, chi)` è l'unica forma in cui il golfo esce dal server.
- **`src/core/region.js`** (puro): il golfo dentro una partita. `followRegion(game, city, view, pasts)` porta la città alla situazione di adesso, `takeEntries` registra le righe nuove, `snapshotOf` fa la fotografia, `lastRead` dice fin dove si è letto.
- **`server/gulf.mjs`**: i golfi aperti, un file ciascuno, le scritture in fila, gli inviti, gli indirizzi HTTP. **`server/disk.mjs`**: la cartella dei dati.
- **`src/api/region.js`**: i comandi `region_*`, gli stessi per la pagina, i settori e i programmi. `concernOf(region, nome, input)` dice quale merce o quale squadra riguarda un'azione, leggendola dal contratto che sta sul server: serve a decidere quale settore può farla.
- **`src/ui/region/`**: la finestra «Il golfo».

## Come si agisce
Quello che fa una città è un **comando della città**, sulla sua linea: `region_offer`, `region_answer`, `region_give`, `region_aid`, `region_work`, `region_say`; `region` legge. Il server controlla ruolo, permessi e **cassa vera**, poi chiede al golfo. La riga del libro arriva nella città prima della risposta. Mentre la richiesta è in viaggio il calendario di quella città aspetta.
Entrare, uscire e amministrare il golfo sono richieste HTTP, tutte sotto `region/`. Le scritture vogliono `content-type: application/json` e l'origine della nostra pagina. Gli errori sono `{error:{code,text}}`.

| Indirizzo | |
|---|---|
| `GET gulfs` | `{gulfs:[{id,name,w,h,cities,mayors,online,founder,mine,seats}], limits}`. `mine`: le città di cui sono sindaco; `seats`: quelle in cui ho un posto |
| `GET gulf/<id>?at=…` | `{at, gulf, online, events, invites?, guests?}`. Con l'ultimo `at` ricevuto la risposta aspetta un cambiamento, al massimo 25 secondi, poi dice `{at, same:true}`. Gli inviti e gli invitati li vede solo chi ha aperto il golfo |
| `POST gulf` `{name,w,h,op}` | apre un golfo → `{id}`. Lo stesso `op` dà lo stesso golfo |
| `POST gulf/accept` `{code}` | accetta un invito → `{id,name}` |
| `POST gulf/<id>/invite` `{}` | `{code,until}`: vale per una persona e una settimana. L'indirizzo da mandare è `#golfo=CODICE` |
| `POST gulf/<id>/uninvite` `{person}` o `{}` | toglie un invitato, o tutti gli inviti in attesa |
| `POST gulf/<id>/join` `{city,x,y}` | una mia città prende un lotto |
| `POST gulf/<id>/leave` `{city}` | lo lascia: i contratti finiscono senza penale |
| `POST gulf/<id>/free` `{city}` | chi ha aperto il golfo libera un lotto dopo 60 giorni di silenzio |
| `POST gulf/<id>/rename` `{name}`, `close` `{sure:true}` | solo chi l'ha aperto. Alla chiusura le opere non finite si restituiscono |

Con `rate`, `disk` e `busy` non è successo nulla: si può ripetere.

## Contratti e calendari
Corrente, acqua e rifiuti. La quantità non supera l'avanzo di chi vende né 1,2 volte la domanda di chi compra (almeno 60); il prezzo ha un tetto.
Ogni città segna le rate nei propri libri, nei propri mesi. Il contratto finisce quando **tutte e due** hanno compiuto la durata; chi è avanti continua, libero di disdire senza penale. Se chi vende resta senza, la fornitura si ferma e nessuno paga. Dopo tre mesi di mancanza il contratto cade e chi ha mancato paga l'altro: 75% del prezzo annuo se vendeva, 15% se comprava e ha tagliato il collegamento.
I contratti già firmati con il vicino inventato durano fino alla scadenza anche se arriva una città vera.

## Il libro mastro
Ogni città ha un libro: righe numerate `n` con il totale progressivo `sum`. Ci finiscono doni, penali, quote delle opere, rimborsi e squadre di soccorso. Il salvataggio di una città ricorda, per ogni libro, `n` e `sum` a cui è arrivato; una riga vale il suo `sum` meno quello già conosciuto. Per questo una riga ripetuta, in ritardo o ritrovata da un salvataggio più vecchio conta una volta sola, e le righe vecchie si possono riassumere nel loro totale.
Vale sempre: somma dei libri + quote versate nelle opere + denaro uscito dal golfo (`closed`) = 0. Il server lo controlla all'avvio.

**Una città dona solo quello che ha guadagnato nel golfo.** Senza questa regola il denaro si potrebbe raddoppiare: si dona la cassa, si esce, si rientra con una copia della stessa città (o con una appena fondata) e si dona di nuovo. Vale per tutte le città, non solo per le copie: così non serve riconoscerle.
- Per i primi **sei mesi del suo calendario** una città non dona e non versa nelle opere comuni (`too_new`). Può ricevere, commerciare e mandare squadre.
- Poi può dare al massimo la somma dei saldi mensili chiusi da quando è entrata, più quello che ha ricevuto dagli altri, meno quello che ha già dato (`not_earned`).
- Il conto riparte da zero a ogni ingresso. Lo tiene la città (`state.region.stay`) e arriva con la fotografia; il golfo lo confronta con il libro (`entry`: il totale al momento dell'ingresso).
- Una penale si paga tutta, ma chi la riceve ne prende solo la parte che l'altra città avrebbe potuto donare; il resto esce dal golfo e va in `closed`.
- `NEWCOMER` in `protocol.js` ha i due numeri. `viewFor` dice a ogni sindaco soltanto i conti delle sue città, in `give: {max, wait}`.

- **Il processo muore**: il golfo sul disco è più avanti della città, mai il contrario. Alla riapertura la città legge le righe che le mancano.
- **Si riapre una versione vecchia**: una città che vive nel golfo resta com'è, e la versione diventa una copia a parte, fuori dal golfo. Se la città ha già lasciato il golfo, la versione vecchia torna al suo posto e salda subito le righe che non conosceva.
- **Il golfo riparte dalla copia di riserva**: la numerazione salta avanti, così ogni città registra la differenza invece di saltarla.

Casi che restano scoperti:
- il golfo ricorda i libri delle ultime 48 città uscite, e il file di un golfo chiuso si toglie quando tutte hanno letto: dopo, una versione più vecchia dell'uscita non può più saldare;
- una penale può mandare in rosso una cassa che nel frattempo si è svuotata;
- le rate dei contratti non hanno il limite dei doni: si pagano merci vere, a un prezzo con un tetto, ma due città dello stesso sindaco possono comunque spostare così un po' di denaro;
- se il golfo non risponde entro 20 secondi il comando lo dice (`waiting`): l'effetto può ancora arrivare, e si vede con `region`.

## Sicurezza
- L'identità non arriva mai da un messaggio: la dà il proxy, o in casa il cookie. Come si configura è in [SERVER.md](SERVER.md).
- `viewFor` toglie identificativi, libri e operazioni altrui. Nomi, messaggi e biglietti sono scritti da altre persone: si mostrano sempre come testo, e per gli LLM sono dati, non istruzioni.
- Nei registri niente gettoni, segreti, inviti o messaggi.

## La linea della pagina
La finestra tiene una sola richiesta in attesa, e solo mentre serve. Se il server tace riprova da sola dopo 1, 2, 5, 10 e poi 20 secondi; se l'accesso è scaduto lo dice e aspetta. Una pagina di una versione vecchia riceve la chiusura 4003: va ricaricata.
