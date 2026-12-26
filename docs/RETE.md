# La regione in rete: contratto fra le parti

Più sindaci, ognuno con la propria città, in un golfo comune. Le città confinanti sostituiscono i vicini inventati dal gioco.
Senza server di regione il gioco resta identico a prima: nessuna funzione attuale dipende dalla rete.

## Decisioni
1. **Ogni città gira nel browser del suo sindaco.** Il server custodisce la regione (lotti, sindaci, contratti, cassa comune, messaggi, ultima copia pubblicata) e non simula. I giocatori sono persone invitate, non anonimi: il server controlla forma, limiti e conti fra città, non la simulazione di ciascuno.
2. **Ogni città ha il suo calendario.** Si gioca anche in momenti diversi. Chi è assente resta con l'ultima fotografia pubblicata, e i suoi contratti continuano.
3. **Contratti continuativi** (corrente, acqua, rifiuti): ciascuno li registra nei propri libri, nei propri mesi, come già accade coi vicini. **Trasferimenti una tantum** (doni, aiuti, quote delle opere comuni): partita doppia sul server, con id unico. Una somma parte una volta e arriva una volta, anche se cade la linea o si ricarica un salvataggio vecchio.
4. **Il collegamento vale se arriva da tutte e due le parti**: strada, ferrovia, linea o tubo devono toccare il confine nelle due città. Finché uno solo è arrivato l'altro lo vede scritto.
5. **Il server è l'autorità su chi sei.** L'identità non arriva mai dal messaggio del client.

## Regione
Griglia di lotti `w`×`h` (da 2×2 a 6×6), `lots[{x,y,city|null}]`. Lato N = y-1, E = x+1, S = y+1, W = x-1. Un lotto libero o fuori griglia tiene il vicino inventato. Un sindaco può avere più città, una per lotto, al massimo quattro per golfo. La stessa città sta in un golfo solo: il server rifiuta (`elsewhere`) se quel sindaco la tiene già in un altro. L'id usato da un altro sindaco non conta, altrimenti si potrebbe tenere fuori qualcuno.
Una città già esistente si può portare nella regione; si può lasciare il lotto, e i contratti si chiudono con avviso all'altro.

`Snapshot` pubblicato ogni mese di gioco (al massimo uno ogni 5 s): `{ name, mayor, year, month, population, approval, funds?:null, jobs, unemployment, power:{supply,demand}, water:{supply,demand}, waste:{capacity,produced}, links:{N:{road,rail,wire,pipe},E,S,W}, tourism, evShare, renewable, over }`, più `age` (mesi giocati), `workforce`, `smoke`, `crews:{fire,police,medic}`, `emergency` (tipo del disastro in corso o null) e `failing` (contratti che questa città non riesce a onorare). Quando comincia o finisce un disastro, o finisce il mandato, la fotografia si manda subito. I fondi non si pubblicano. Numeri finiti, limitati e arrotondati dal server.
`Visit`: salvataggio completo compresso, pubblicato solo se il sindaco lo permette (predefinito: sì, si può spegnere), al massimo ogni 2 minuti e 1,5 MB. Chi visita apre una copia in sola lettura. Restano fuori cassa, prestiti, bilancio e identità; dei contratti resta la quantità che arriva o parte, senza prezzo né nomi: senza, una città che compra corrente apparirebbe al buio.

## Moduli e proprietari
- **`src/net/protocol.js`** (puro, usato da client e server): versioni, costanti, limiti, `cleanX()` per ogni messaggio, `applyOp(region, op, who, now, opId?) -> {ok, region, events, error}` come riduttore puro e deterministico; `applySnap` e `ackEntries` per fotografie e ricevute; `viewFor(region, chi)` è l'unica forma in cui la regione esce dal server (senza identificativi e libri altrui). Tutte le regole della regione stanno qui, con i test.
- **`src/core/region.js`** (puro): aggancio fra simulazione e regione. `attachRegion(game, view, city)`, `applyRegionView(game, view)` (registra anche le partite che trova nella vista: va chiamata a ogni vista e dopo ogni caricamento), `detachRegion(game)`, `snapshotOf(game)`, `takeEntries(game, entries) -> ids`. Stato in `game.state.region` (serializzabile, assente se la città non è mai stata in rete), con il punto raggiunto in ogni libro mastro. Dopo l'uscita resta solo quel punto, con `gone: true`: senza, rientrare farebbe pagare due volte.
- **`server/`** (Node, senza dipendenze): file statici, `GET /region/me`, `GET /region/list`, `GET /region/:id/visit/:city`, WebSocket `/region/ws`, salvataggio su disco atomico. Riusa `bin/lib/ws.mjs`.
- **`src/net/client.js`**: connessione, riconnessione con attesa crescente, coda delle operazioni con id, `subscribe`. Nessun DOM.
- **`src/ui/region/`**: mappa della regione, città, contratti, opere comuni, messaggi, visita. Finestra «Il golfo».
- **`src/api/`**: comandi `region_*` per programmi e LLM, con gli stessi permessi e limiti di spesa degli altri.

## Messaggi (JSON, campo `t`)
Client → server: `hello {v, region?}`, `op {id, op}`, `snap {city, snap}`, `visit {city, data}`, `ack {city, ids}`.
Server → client: `welcome {v, you:{id,name}, regions}`, `region {region, rev}` (stato intero all'ingresso, poi `patch {rev, events, region}`), `result {id, ok, error?}`, `entries {city, entries}` finché non arriva `ack`, `presence {online}`, `error {code,text}`.
`id` di `op` è scelto dal client: ripeterlo dà lo stesso risultato e non esegue due volte.

## Operazioni
Il nome dell'operazione sta nel campo `t`. Le città si indicano sempre, perché un sindaco può averne più d'una. Per `create` l'id della regione lo mette il server.
`create {name,w,h}`, `join {x,y,city:{id,name}}`, `leave {city}`, `rename {city,name}` (o `rename {name}` per il golfo), `free {city}`,
`offer {from,to,kind:power|water|waste,dir:sell|buy,amount,price,months}`, `accept`, `decline`, `withdraw`, `cancel` `{contract}` (penale come oggi, ma va all'altra città),
`gift {from,to,amount,note}`, `aid {from,to,kind:fire|police|medic}` (solo durante un disastro),
`work_start {from,kind}`, `work_give {from,work,amount}`, `say {text}`.
Solo il proprietario agisce per la sua città. Restano fuori le città degli scenari e quelle senza limiti di spesa. Chi crea la regione può liberare un lotto abbandonato da 60 giorni veri.

## Che cosa cambia nel gioco
Nome, abitanti e collegamenti del vicino vero; corrente, acqua e rifiuti offerti da persone e limitati da ciò che esiste davvero; pendolari: posti liberi e disoccupati delle città collegate; turismo e fumi dei confinanti, in misura piccola; **opere comuni** pagate a quote, con un effetto per tutti quando sono finite; notizie della regione nel giornale; classifiche per anno di gioco raggiunto, non per tempo reale.
Un contratto non consegnato (il venditore non ha più surplus) si vede da entrambe le parti e segue le penali di oggi.

### Contratti e calendari
Ogni parte conta i propri mesi, e vale il punto più avanti mai raggiunto: rigiocare un salvataggio vecchio non aggiunge né toglie. Il contratto finisce quando **tutte e due** hanno compiuto la durata; chi è avanti continua, libero di disdire senza penale. La quantità non supera l'avanzo di chi vende né 1,2 volte la domanda di chi compra (almeno 60), il prezzo ha un tetto.
Se chi vende resta senza, nessuno dei due paga e la fornitura si ferma. Dopo tre mesi di mancanza, in tre fotografie, il contratto cade e chi ha mancato paga l'altro: 75% del prezzo annuo se vendeva, 15% se comprava e ha tagliato il collegamento.
I contratti già firmati con il vicino inventato durano fino alla loro scadenza anche se arriva una città vera. Lasciare il lotto chiude i contratti senza penale.

### Il libro mastro
Ogni città ha un libro: righe numerate `n` con il totale progressivo `sum`. Il salvataggio ricorda `n` e `sum` a cui è arrivato, e una riga vale `sum` meno il totale che il salvataggio conosce. Per questo una riga ripetuta, in ritardo, vista da due finestre o ritrovata da un salvataggio più vecchio conta una volta sola, e le righe vecchie si possono riassumere nel loro totale. `ack` è solo una cortesia: non cancella nulla. Vale sempre: somma dei libri + quote versate nelle opere + `closed` = 0.
Casi che restano scoperti:
- chi dona e poi torna a un salvataggio vecchio **senza più collegarsi** (o dopo aver lasciato il golfo) si ritrova i soldi donati, mentre l'altro li tiene;
- se il server riparte da una copia di riserva più vecchia, le righe perse e poi riscritte con lo stesso numero non vengono lette da chi era già andato oltre;
- il server ricorda i libri delle ultime 48 città uscite: chi rientra dopo comincia un libro nuovo, e ciò che non aveva ritirato è perduto;
- una penale o un dono può mandare in rosso una cassa che nel frattempo si è svuotata: il server non conosce i fondi, il client controlla prima di inviare;
- il server ricorda le ultime 200 operazioni di ogni sindaco: una ripetizione più vecchia verrebbe eseguita di nuovo.

## Sicurezza
- `REGION_AUTH=proxy`: identità da `Remote-User`/`Remote-Name`, accettata solo se la richiesta porta anche `X-Region-Proxy` uguale a `REGION_PROXY_SECRET` (lo mette Traefik). Senza segreto configurato il server non parte.
- `REGION_AUTH=local`: per casa e sviluppo. Codice d'invito e nome scelto, gettone casuale per sindaco. Solo 127.0.0.1 se non si passa `--lan`.
- `Origin` controllato sul WebSocket e sulle scritture; limiti per utente su messaggi, dimensioni, regioni, città, testi. I testi altrui si mostrano sempre come testo. I salvataggi altrui passano da `Game.load`, che li ripulisce, e mai nella memoria delle città proprie.
- Nei registri: niente gettoni, niente segreti, niente contenuto dei messaggi.

## Perdita di linea
La città continua a girare. Le operazioni in coda ripartono con lo stesso id. Se il server non c'è, la finestra lo dice e i vicini veri restano all'ultima fotografia. Il denaro delle operazioni in coda non si può più offrire. La pagina già visitata si apre dalla memoria del browser anche se il proxy risponde 502 (o 404 all'indirizzo del gioco) mentre il server riparte; finché nessuno risponde la finestra del golfo lo dice e riprova da sola ogni 6 secondi, invece di affermare che un golfo non c'è.

## Un file di città altrui
Se una città importata risulta di un altro sindaco (`not_yours`), la pagina la stacca dal golfo e le dà un'identità nuova: continua come copia e può prendere un lotto suo.

## Trasporto (server)
Indirizzi relativi alla pagina. La pagina chiede prima `GET region.json`: il gioco costruito porta un file che dice `{"region":false}`, il server risponde `{"region":true}`. Così una copia senza regione non lascia errori nella console. Un rinvio verso la pagina di accesso, qui o altrove, vuol dire accesso scaduto. Se `GET region/me` risponde 404, o non risponde JSON, il gioco è servito senza regione.
- `GET region/me` → `{v, auth:"proxy"|"local", you:{id,name}|null}`. Con `local` e `you:null` serve l'ingresso qui sotto. Con `proxy` senza identità: 401.
- `POST region/enter` (solo `local`), JSON `{code, name}` per entrare la prima volta, oppure `{code, pass}` per rientrare da un altro browser → `{v, you, pass}` e un cookie `HttpOnly` che vale anche per il WebSocket. `pass` è il codice di ritorno: la finestra lo mostra una volta, perché il sindaco lo conservi. Errori: 403 codice sbagliato, 409 nome già usato, 429 troppi tentativi.
- `POST region/leave` (solo `local`): toglie il cookie.
- `GET region/list` → `{v, regions}`; la finestra lo richiede ogni 6 secondi mentre si guarda l'elenco. `GET region/<id>/visit/<città>` → il salvataggio, già JSON (compresso con gzip dal trasporto: basta `(await fetch()).json()`), 404 se non c'è.
- Errori HTTP: `{error:{code,text}}`.
- Un programma senza cookie manda `Authorization: Bearer <pass>`; il WebSocket accetta anche il sottoprotocollo `pass.<pass>` accanto a `poggiomare.region.v1`. Il sottoprotocollo `poggiomare.region.v1` va sempre chiesto.
- `GET region/entra`: rinvia a `../?accesso=1`. Il gioco lo apre in un'altra scheda quando l'accesso è scaduto: il proxy chiede il login, poi la pagina dice che si può chiudere.
- `visit {city, data}`: `data` è il base64 di un gzip del JSON di `game.save()`; `data:null` toglie la copia pubblicata.
- `result.error` è `{code,text}`. Con i codici `rate`, `disk` e `busy` l'operazione non è stata eseguita né ricordata: si riprova con lo stesso `id`. Ogni altro esito è definitivo e si ripete uguale.
- `patch` porta la regione intera, non differenze; con una linea lenta le patch intermedie si saltano, quindi `rev` può avanzare di più di uno e gli `events` saltati non arrivano.
- Il primo messaggio è `hello`, entro 10 secondi. Un altro `hello` sulla stessa linea cambia regione. Chiusure: 1001 il server si riavvia, 1008 troppi messaggi o forma sbagliata, 1013 linea troppo lenta, 4001 identità da rinnovare (ricaricare `region/me`), 4002 troppe linee aperte dallo stesso sindaco, 4003 versione diversa: ricaricare la pagina.
- `presence {online}`: gli `id` delle città il cui sindaco è collegato alla regione (gli `id` dei sindaci altrui non si mandano mai).
- La regione mandata ha in più `visits {città: quando}`: le città che si possono visitare e la data della copia, in millisecondi.
- Voce di `regions`: `{id, name, w, h, cities, mayors, online, mine, member}` (`cities`, `mayors`, `online` sono numeri; `member` = ci ho una città).
- `op` può portare `region`, accanto a `id`: serve a chi ha cambiato regione con operazioni ancora in coda. Senza, vale la regione aperta sulla linea.
- `create`: l'`id` lo decide il server e torna in `result.made`; per entrarci si manda `hello` con quell'`id`. Al massimo 3 golfi aperti dallo stesso sindaco (`too_many_regions`) e 60 in tutto (`full_server`).
- `snap` si può mandare quando si vuole: il server ne applica una ogni 5 s per città, la più recente. `error` porta `about: "snap"|"visit"` quando riguarda quei messaggi.
- Golfi senza città da 30 giorni: tolti. Copie da visitare oltre 512 MB in tutto: tolte le più vecchie.
