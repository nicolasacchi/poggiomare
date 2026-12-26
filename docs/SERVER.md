# Il server della regione

Un solo processo Node, senza pacchetti: serve il gioco costruito (`dist`) e tiene il golfo in rete. Che cosa si dicono pagina e server è scritto in [RETE.md](RETE.md).
Senza questo server il gioco funziona lo stesso, da solo.

## In casa
```
npm run build
npm run region                 # solo questo computer
npm run region -- --lan        # anche telefoni e computer della rete di casa
```
Scrive gli indirizzi da aprire e il **codice d'invito**. Ogni sindaco entra con l'invito e un nome, e riceve un **codice di ritorno**: serve per tornare da un altro browser, quindi va conservato. Il server non può ridarlo: ne conserva solo l'impronta.

Opzioni: `--port N` (8080), `--data CARTELLA` (predefinita `~/.local/share/poggiomare/regione`). Se la porta è occupata il server lo dice e non parte.
Con `--lan` il traffico non è cifrato: va bene fra persone di casa, non su una rete pubblica.

## Dietro un proxy con accesso
Il server si fida del nome che arriva dal proxy solo se la richiesta porta anche un segreto che conosce il proxy e nessun altro.

| Variabile | |
|---|---|
| `REGION_AUTH=proxy` | identità da `Remote-User` e `Remote-Name` |
| `REGION_PROXY_SECRET` | almeno 24 caratteri, uguale all'intestazione `X-Region-Proxy` messa dal proxy. Senza, il server non parte. In alternativa `REGION_PROXY_SECRET_FILE` |
| `REGION_ORIGIN` | l'indirizzo pubblico, per esempio `https://gioco.example.org`; più d'uno con la virgola. Solo le pagine di questo indirizzo aprono il WebSocket. Se manca, deve coincidere con `Host` |
| `REGION_DATA` | la cartella dei dati (`/data` nell'immagine) |
| `HOST`, `PORT` | `0.0.0.0` e `8080` |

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
- Tutto l'indirizzo sta dietro l'accesso, anche `/region/ws`. Chi passa l'accesso può giocare: chi ammettere si decide in Authelia.
- Chi legge le etichette o l'ambiente del contenitore legge il segreto: è gente che già comanda quella macchina.

L'immagine gira senza privilegi (utente `node`, uid 1000) e con il disco in sola lettura, tranne `/data`. Se al posto del volume si usa una cartella, deve appartenere all'uid 1000.
`/healthz` risponde 200 finché il gioco si può servire; se il disco non accetta scritture lo dice nel testo, ma resta 200, perché un proxy che vede il contenitore malato nasconderebbe anche il gioco.
Un accesso revocato chiude le linee già aperte entro 12 ore; riavviare il contenitore le chiude subito.

## I dati
```
server.json              la chiave degli id interni, l'invito, i sindaci di casa
regions/<id>.json        un golfo
visits/<id>/<città>.gz   le copie da visitare
```
- Ogni file si scrive accanto al vecchio e poi ne prende il posto. Un'operazione riceve risposta solo quando è sul disco; delle fotografie delle città, se il server cade di colpo, si perdono al più gli ultimi 15 secondi.
- I `.bak` sono copie fatte all'avvio e ogni sei ore: servono solo se il disco rovina un file. Quello rovinato resta accanto, col nome `.rovinato-…`.
- **Copia di sicurezza**: basta copiare la cartella. `server.json` è indispensabile: senza la sua chiave i sindaci non sarebbero più riconosciuti, e il server si rifiuta di partire.
- Un solo server per cartella. I file portano una versione: un server più vecchio dei dati non parte e non li tocca.
- Tetti: 60 golfi, 3 per sindaco, 300 linee, 8 per sindaco, 512 MB di copie da visitare. I golfi senza città si tolgono dopo 30 giorni; i sindaci di casa senza città dopo 180.
- I registri contengono id interni, mai nomi, gettoni, segreti o messaggi.

## Provarlo
```
npx vitest run tests/region-server.test.js
node scripts/region_bots.mjs --mayors 8 --seconds 60   # sindaci automatici; a metà il server viene ucciso, alla fine si controllano i conti
```
