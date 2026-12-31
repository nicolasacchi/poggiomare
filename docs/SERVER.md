# Il server

Un solo processo Node, senza pacchetti: serve il gioco costruito (`dist`), fa vivere le città e tiene i golfi. È l'unico modo di giocare, anche da soli. Che cosa si dicono pagina e server è scritto in [COMUNE.md](COMUNE.md) per le città e in [RETE.md](RETE.md) per il golfo.

## In casa
```
npm start                      # costruisce se serve, parte e apre la pagina
npm run build && npm run region -- --lan   # anche telefoni e computer della rete di casa
```
Scrive gli indirizzi da aprire e il **codice d'invito**. Ogni sindaco entra con l'invito e un nome, e riceve un **codice di ritorno**: serve per tornare da un altro browser, quindi va conservato. Il server non può ridarlo: ne conserva solo l'impronta.

Opzioni: `--port N` (8080), `--data CARTELLA` (predefinita `~/.local/share/poggiomare/regione`), `--agents N` per aprire la porta dei programmi; `--help` le dice tutte. Se la porta è occupata il server lo dice e non parte.
Con `--lan` il traffico non è cifrato: va bene fra persone di casa, non su una rete pubblica.

## Dietro un proxy con accesso
Il server si fida del nome che arriva dal proxy solo se la richiesta porta anche un segreto che conosce il proxy e nessun altro.

| Variabile | |
|---|---|
| `REGION_AUTH=proxy` | identità da `Remote-User` e `Remote-Name` |
| `REGION_PROXY_SECRET` | almeno 24 caratteri, uguale all'intestazione `X-Region-Proxy` messa dal proxy. Senza, il server non parte. In alternativa `REGION_PROXY_SECRET_FILE` |
| `REGION_ORIGIN` | l'indirizzo pubblico, per esempio `https://gioco.example.org`; più d'uno con la virgola. Solo le pagine di questo indirizzo aprono il WebSocket e possono scrivere. Se manca, deve coincidere con `Host` |
| `REGION_DATA` | la cartella dei dati (`/data` nell'immagine) |
| `HOST`, `PORT` | `0.0.0.0` e `8080` |
| `CITY_LAND` (o `--land N`) | quante caselle può diventare larga la terra di una città: da 256 a 8192, altrimenti 1024. Vedi «Quanta terra» |
| `CITY_WORKERS` | quanti motori fanno girare le città: 2, da 1 a 16. Le città di un golfo stanno tutte nello stesso |
| `CITY_ALONE_SPEED` | la velocità massima di una città che continua da sola: 1, da 1 a 3 |
| `AGENT_PORT`, `AGENT_HOST` | la porta dei programmi; se manca è chiusa. **Non va messa dietro il proxy né pubblicata**: vi si entra con una chiave, non con l'accesso. Come arrivarci da un altro computer: [llm.md](llm.md#raggiungere-il-server) |

### Installare
L'esempio completo è [`deploy/compose.example.yml`](../deploy/compose.example.yml), per Traefik e Authelia. Serve la rete Docker `proxy`, la stessa di Traefik.
```
git clone <indirizzo del repository> poggiomare && cd poggiomare
cp deploy/compose.example.yml deploy/compose.yml          # qui dentro si cambia il nome dell'indirizzo, in due punti
(umask 077; echo "REGION_PROXY_SECRET=$(openssl rand -hex 32)" > deploy/.env)
cd deploy && docker compose up -d --build
docker compose logs poggiomare                            # deve dire «server pronto sulla porta 8080 (proxy)»
```
Poi, da fuori, tre prove: senza accesso l'indirizzo porta alla pagina di accesso; con l'accesso si apre il titolo e «Nuova città» propone il proprio nome; dentro una città il calendario va avanti, quindi anche il WebSocket passa.

Gli altri comandi di questa pagina si danno dalla stessa cartella `deploy`.

### Aggiornare
```
git pull
docker compose build                # la vecchia versione intanto continua
docker compose up -d                # salva le città, si ferma e riparte: pochi secondi
```
Le pagine aperte aspettano e si ricollegano da sole. Se la lingua fra pagina e server è cambiata, chiedono di ricaricare. Prima di un aggiornamento conviene una copia: i dati scritti da una versione nuova non si aprono con una più vecchia.

### Copia di sicurezza
Da fermo: bastano pochi secondi, e i file sono certamente tutti dello stesso momento.
```
docker compose stop
docker run --rm --volumes-from "$(docker compose ps -aq poggiomare):ro" -v "$PWD":/fuori alpine tar czf "/fuori/poggiomare-$(date +%F).tgz" -C /data .
docker compose start
```
Per tornare a una copia si riempie un volume **nuovo e vuoto**, così quello di adesso resta dov'è, poi lo si indica nel compose:
```
docker volume create poggiomare-ripreso
docker run --rm -v poggiomare-ripreso:/data -v "$PWD":/fuori:ro alpine tar xzpf /fuori/poggiomare-AAAA-MM-GG.tgz -C /data
#   volumes: { poggiomare: { external: true, name: poggiomare-ripreso } }
```
La copia contiene la chiave del server e i nomi dei sindaci: si tiene come una cosa privata.

### Misurare quanto regge
Sulla macchina vera, con gli stessi limiti del contenitore e senza toccare le città che ci sono:
```
docker run --rm --memory 2g --memory-swap 2g --pids-limit 128 --user node --read-only --tmpfs /tmp -v "$PWD/..":/app:ro -w /app \
  node:24-alpine node scripts/city_load.mjs --cities 40 --speed 1 --seconds 30 --stop
```
In casa, dalla cartella del gioco: `npm run load -- --cities 12`. Si guarda `pace_percent` (sotto 95 il calendario rallenta), `answer_ms` (sopra 200 si sente), `rss_mb` e `stop_s` (deve stare molto sotto i 60 secondi). Con `--mix wide1024:1 --cities 2` si provano le terre larghe.

| Città aperte (portatile con 6 core, 2 motori, 2 GB) | Ritmo | Risposta, 95% | Processori | Memoria | Chiusura |
|---|---|---|---|---|---|
| 12, velocità normale | 100% | 38 ms | 1,0 | 0,5 GB | |
| 24, velocità lenta | 100% | 37 ms | 1,0 | 0,6 GB | 1,0 s |
| 40, velocità lenta (il massimo) | 100% | 42 ms | 1,6 | 0,9 GB | 1,7 s |

### Da controllare
- Nessuna porta pubblicata: al contenitore arriva solo il proxy.
- Prima il controllo dell'accesso, poi l'intestazione con il segreto: così il segreto non arriva al servizio di accesso.
- `authResponseHeaders` di Authelia deve comprendere `Remote-User` e `Remote-Name`.
- Tutto l'indirizzo sta dietro l'accesso, anche `/region/ws`. Chi passa l'accesso può giocare: chi ammettere si decide in Authelia. In un golfo si entra comunque solo per invito.
- Il proxy non deve chiudere prima di 30 secondi una richiesta senza risposta: la finestra del golfo aspetta le novità fino a 25.
- Chi legge le etichette o l'ambiente del contenitore legge il segreto: è gente che già comanda quella macchina.
- **`stop_grace_period: 60s`**: alla chiusura si salvano tutte le città aperte. Con meno tempo si può perdere l'ultimo minuto, mai il denaro fra città.

L'immagine gira senza privilegi (utente `node`, uid 1000) e con il disco in sola lettura, tranne `/data`. Se al posto del volume si usa una cartella, deve appartenere all'uid 1000.
`/healthz` risponde 200 finché il gioco si può servire; se il disco non accetta scritture lo dice nel testo, ma resta 200, perché un proxy che vede il contenitore malato nasconderebbe anche il gioco.
Un accesso revocato chiude le linee già aperte entro 12 ore; riavviare il contenitore le chiude subito.

## Quanta terra
`node server/index.mjs --land 4096`, oppure `CITY_LAND=4096`. All'avvio il server dice quanta memoria servirebbe. Il numero è solo un limite: la memoria segue la terra aperta e la città costruita, e una città piccola costa uguale con qualsiasi limite.

| Lato (`--land`) | Server: città piccola / paesi fino agli angoli | Pagina | Per chi |
|---|---|---|---|
| 1024 (normale) | 0,3 / 0,5 GB; 1,4 GB se costruita quasi tutta | 0,25 GB | qualsiasi computer |
| 2048 | 0,4 / 1,1 GB | 0,3 GB | un computer con 8 GB. Con paesi fino agli angoli la velocità lenta va, le altre rallentano |
| 4096 | 0,8 / 2,8 GB | 0,5 GB | un computer con 16 GB. Piacevole finché la città resta raccolta; sparsa fino agli angoli va a metà della velocità lenta |
| 8192 | 1,6 / 7 GB, fino a 13 mentre ridisegna la carta | 0,9 GB | almeno 32 GB e una città raccolta: si apre in mezzo minuto e poi scorre bene. Sparsa fino agli angoli funziona, ma un mese dura un minuto e mezzo |

Misure di processi interi con una città aperta, su un portatile con 6 core. La colonna del server è per una città sola: più città si sommano.

- Prima di allargare la carta il server guarda la memoria libera, anche quella concessa a un contenitore. Se non basta la terra si ferma lì, il giornale lo dice e nel registro resta una riga. Si riprova riaprendo la città.
- Una città già più larga del limite si apre e si gioca: smette solo di crescere. Se per aprirla non c'è memoria, il server lo dice e non cade.
- Oltre 1024 la pagina disegna la terra intorno al punto che guardi; saltando lontano dalla minimappa passa qualche secondo. Un telefono con 4 GB arriva a circa 6000 caselle per lato, uno con 2 GB a circa 3000; oltre, la pagina lo dice e non apre.
- Oltre 2048 si può portare qui una città fino a 96 MB; fino a 2048 il limite è 20 MB.

## I dati
```
server.json                    la chiave degli id interni, l'invito, i sindaci di casa
cities/<id>/meta.json          sindaco, posti, chiavi, versioni di una città
cities/<id>/v-<n>.json.gz      i suoi salvataggi
gulfs/<id>.json                un golfo: lotti, contratti, opere, messaggi, inviti e libri mastri
```
- Ogni file si scrive accanto al vecchio e poi ne prende il posto. Ciò che riguarda un golfo riceve risposta solo quando è sul disco. Di una città, se il server cade di colpo (`kill -9`, `docker rm -f`, la corrente), si perdono i lavori fatti al più circa nell'ultimo minuto; una città in cui il tempo corre e nessuno costruisce si salva ogni cinque minuti, e può tornare indietro fino a lì. Fermandolo bene (`docker stop`, `docker restart`, `docker compose up -d`) non si perde niente.
- I `.bak` di `server.json` e dei golfi sono copie fatte all'avvio e ogni sei ore: servono solo se il disco rovina un file. Quello rovinato resta accanto, col nome `.rovinato-…`. Se un golfo riparte dalla copia, i conti delle città si rimettono d'accordo da soli.
- **Copia di sicurezza**: basta copiare la cartella intera, a server fermo (i comandi sono più su). `server.json` è indispensabile: senza la sua chiave i sindaci non sarebbero più riconosciuti, e il server si rifiuta di partire. Non rimettere al suo posto solo `cities` o solo `gulfs`: vanno insieme.
- Un solo server per cartella. I file portano una versione: un server più vecchio dei dati non parte e non li tocca.
- **La cartella di una versione vecchia** (con `regions/` o `visits/` dentro) è rifiutata con un messaggio, senza toccarla: indica una cartella nuova. Allora le città stavano nei browser: si riportano dal titolo, con «Porta le tue città sul server», o da un file esportato. I golfi vecchi non si convertono.
- Tetti: 60 golfi, 3 per sindaco; 20 città per sindaco, 4 sveglie, 40 sveglie in tutto; 300 linee, 4 per sindaco sulla stessa città. I golfi senza città si tolgono dopo 30 giorni; i sindaci di casa senza città né golfi dopo 180.
- I registri contengono id interni, mai nomi, gettoni, segreti o messaggi.

## Provarlo
```
npx vitest run tests/region-server.test.js tests/gulf-server.test.js
node scripts/region_bots.mjs --mayors 8 --seconds 60 --kills 4   # sindaci automatici con città vere; il server viene ucciso più volte, alla fine si controllano i conti
```
