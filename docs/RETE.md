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
Griglia di lotti `w`×`h` (da 2×2 a 6×6), `lots[{x,y,city|null}]`. Lato N = y-1, E = x+1, S = y+1, W = x-1. Un lotto libero o fuori griglia tiene il vicino inventato. Un sindaco può avere più città, una per lotto.
Una città già esistente si può portare nella regione; si può lasciare il lotto, e i contratti si chiudono con avviso all'altro.

`Snapshot` pubblicato ogni mese di gioco (al massimo uno ogni 5 s): `{ name, mayor, year, month, population, approval, funds?:null, jobs, unemployment, power:{supply,demand}, water:{supply,demand}, waste:{capacity,produced}, links:{N:{road,rail,wire,pipe},E,S,W}, tourism, evShare, renewable, over }`. I fondi non si pubblicano. Numeri finiti, limitati e arrotondati dal server.
`Visit`: salvataggio completo compresso, pubblicato solo se il sindaco lo permette (predefinito: sì, si può spegnere), al massimo ogni 2 minuti e 1,5 MB. Chi visita apre una copia in sola lettura.

## Moduli e proprietari
- **`src/net/protocol.js`** (puro, usato da client e server): versioni, costanti, limiti, `cleanX()` per ogni messaggio, `applyOp(region, op, who, now) -> {ok, region, events, error}` come riduttore puro e deterministico. Tutte le regole della regione stanno qui, con i test.
- **`src/core/region.js`** (puro): aggancio fra simulazione e regione. `attachRegion(game, view)`, `applyRegionView(game, view)`, `snapshotOf(game)`, `takeEntries(game, entries) -> ids`. Stato in `game.state.region` (serializzabile, assente se la città non è in rete), con gli id delle partite già registrate.
- **`server/`** (Node, senza dipendenze): file statici, `GET /region/me`, `GET /region/list`, `GET /region/:id/visit/:city`, WebSocket `/region/ws`, salvataggio su disco atomico. Riusa `bin/lib/ws.mjs`.
- **`src/net/client.js`**: connessione, riconnessione con attesa crescente, coda delle operazioni con id, `subscribe`. Nessun DOM.
- **`src/ui/region/`**: mappa della regione, città, contratti, opere comuni, messaggi, visita. Finestra «Il golfo».
- **`src/api/`**: comandi `region_*` per programmi e LLM, con gli stessi permessi e limiti di spesa degli altri.

## Messaggi (JSON, campo `t`)
Client → server: `hello {v, region?}`, `op {id, op}`, `snap {city, snap}`, `visit {city, data}`, `ack {city, ids}`.
Server → client: `welcome {v, you:{id,name}, regions}`, `region {region, rev}` (stato intero all'ingresso, poi `patch {rev, events, region}`), `result {id, ok, error?}`, `entries {city, entries}` finché non arriva `ack`, `presence {online}`, `error {code,text}`.
`id` di `op` è scelto dal client: ripeterlo dà lo stesso risultato e non esegue due volte.

## Operazioni
`create {name,w,h}`, `join {region,x,y,city:{id,name}}`, `leave`, `rename`,
`offer {from,to,kind:power|water|waste,dir,amount,price,months}`, `accept`, `decline`, `withdraw`, `cancel` (penale come oggi),
`gift {from,to,amount,note}`, `aid {from,to,kind:fire|police|medic}` (solo durante un disastro),
`work_start {kind}`, `work_give {work,amount}`, `say {text}`.
Solo il proprietario agisce per la sua città. Chi crea la regione può liberare un lotto abbandonato da 60 giorni veri.

## Che cosa cambia nel gioco
Nome, abitanti e collegamenti del vicino vero; corrente, acqua e rifiuti offerti da persone e limitati da ciò che esiste davvero; pendolari: posti liberi e disoccupati delle città collegate; turismo e fumi dei confinanti, in misura piccola; **opere comuni** pagate a quote, con un effetto per tutti quando sono finite; notizie della regione nel giornale; classifiche per anno di gioco raggiunto, non per tempo reale.
Un contratto non consegnato (il venditore non ha più surplus) si vede da entrambe le parti e segue le penali di oggi.

## Sicurezza
- `REGION_AUTH=proxy`: identità da `Remote-User`/`Remote-Name`, accettata solo se la richiesta porta anche `X-Region-Proxy` uguale a `REGION_PROXY_SECRET` (lo mette Traefik). Senza segreto configurato il server non parte.
- `REGION_AUTH=local`: per casa e sviluppo. Codice d'invito e nome scelto, gettone casuale per sindaco. Solo 127.0.0.1 se non si passa `--lan`.
- `Origin` controllato sul WebSocket e sulle scritture; limiti per utente su messaggi, dimensioni, regioni, città, testi. I testi altrui si mostrano sempre come testo. I salvataggi altrui passano da `Game.load`, che li ripulisce, e mai nella memoria delle città proprie.
- Nei registri: niente gettoni, niente segreti, niente contenuto dei messaggi.

## Perdita di linea
La città continua a girare. Le operazioni in coda ripartono con lo stesso id. Se il server non c'è, la finestra lo dice e i vicini veri restano all'ultima fotografia.
