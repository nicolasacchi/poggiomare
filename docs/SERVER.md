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
| `CITY_WORKERS` | quanti motori fanno girare le città: 2, da 1 a 16. Le città di un golfo stanno tutte nello stesso |
| `CITY_ALONE_SPEED` | la velocità massima di una città che continua da sola: 1, da 1 a 3 |
| `AGENT_PORT`, `AGENT_HOST` | la porta dei programmi; se manca è chiusa. **Non va messa dietro il proxy né pubblicata**: vi si entra con una chiave, non con l'accesso. Come arrivarci da un altro computer: [llm.md](llm.md#raggiungere-il-server) |

Un esempio completo per Traefik e Authelia è in [`deploy/compose.example.yml`](../deploy/compose.example.yml):
```
openssl rand -hex 32           # il segreto: va nel file .env accanto al compose, mai nel repository
docker build -t poggiomare .
docker compose -f deploy/compose.example.yml up -d
```
Da controllare:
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

## I dati
```
server.json                    la chiave degli id interni, l'invito, i sindaci di casa
cities/<id>/meta.json          sindaco, posti, chiavi, versioni di una città
cities/<id>/v-<n>.json.gz      i suoi salvataggi
gulfs/<id>.json                un golfo: lotti, contratti, opere, messaggi, inviti e libri mastri
```
- Ogni file si scrive accanto al vecchio e poi ne prende il posto. Ciò che riguarda un golfo riceve risposta solo quando è sul disco. Di una città, se il server cade di colpo, si perde al più circa l'ultimo minuto.
- I `.bak` di `server.json` e dei golfi sono copie fatte all'avvio e ogni sei ore: servono solo se il disco rovina un file. Quello rovinato resta accanto, col nome `.rovinato-…`. Se un golfo riparte dalla copia, i conti delle città si rimettono d'accordo da soli.
- **Copia di sicurezza**: basta copiare la cartella intera. `server.json` è indispensabile: senza la sua chiave i sindaci non sarebbero più riconosciuti, e il server si rifiuta di partire. Non rimettere al suo posto solo `cities` o solo `gulfs`: vanno insieme.
- Un solo server per cartella. I file portano una versione: un server più vecchio dei dati non parte e non li tocca.
- **La cartella di una versione vecchia** (con `regions/` o `visits/` dentro) è rifiutata con un messaggio, senza toccarla: indica una cartella nuova. Allora le città stavano nei browser: si riportano dal titolo, con «Porta le tue città sul server», o da un file esportato. I golfi vecchi non si convertono.
- Tetti: 60 golfi, 3 per sindaco; 20 città per sindaco, 4 sveglie, 40 sveglie in tutto; 300 linee, 4 per sindaco sulla stessa città. I golfi senza città si tolgono dopo 30 giorni; i sindaci di casa senza città né golfi dopo 180.
- I registri contengono id interni, mai nomi, gettoni, segreti o messaggi.

## Provarlo
```
npx vitest run tests/region-server.test.js tests/gulf-server.test.js
node scripts/region_bots.mjs --mayors 8 --seconds 60 --kills 4   # sindaci automatici con città vere; il server viene ucciso più volte, alla fine si controllano i conti
```
