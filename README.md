# Poggiomare

Un gioco di città originale, ambientato tra le colline e le coste di un golfo mediterraneo. Sei il sindaco: tracci strade, assegni le zone, porti corrente e acqua, tieni i conti in ordine e accompagni la città dal 1900 fino a oltre il 2150. Le case le costruiscono i cittadini, se il posto li convince.

Gira nel browser, su computer e telefono, senza account. Con un piccolo server, facoltativo, più città si collegano in un [golfo in rete](#il-golfo-in-rete). Pubblicato su HTTPS funziona anche senza rete, dopo la prima visita. Modelli, texture, icone, musica ed effetti sonori sono generati dal codice: il gioco non scarica nulla da altri siti.

## Come si avvia

Serve Node.js 22.12 o successivo e un browser con WebGL 2.

```
npm install
npm run dev        # versione di sviluppo, di solito su http://localhost:5173
npm run build      # versione da pubblicare, nella cartella dist
npm run preview    # prova della versione costruita
npm test           # prove automatiche
```

### Sul telefono

Telefono e computer devono essere sulla stessa rete Wi-Fi. `npm run dev` e `npm run preview` scrivono anche un indirizzo **Network**, per esempio `http://192.168.1.20:5173`: aprilo nel browser del telefono. Se non risponde, di solito è il firewall del computer che blocca quella porta.

La cartella `dist` si può mettere su qualsiasi server di file statici, anche in una sottocartella. Per installare il gioco sul telefono e usarlo senza rete serve un indirizzo HTTPS: con quello della rete di casa si gioca, ma solo finché il computer è acceso.

## Come si comincia

Dalla pagina iniziale si sceglie fra tre strade:

- **Nuova città**: sei epoche, dal borgo delle lampare del 1908 al golfo quieto del 2103, ognuna con un piccolo paese già abitato, oppure una terra vuota. Una guida breve accompagna i primi passi.
- **Scenari**: otto città con un problema, un obiettivo e una scadenza.
- **Città pronte**: due città grandi, una di fine secolo e una di oggi, con fondi illimitati. Servono per guardarsi intorno prima di costruire.

I primi passi in una terra vuota:

1. Traccia una strada.
2. Disegna accanto zone per case, botteghe e officine.
3. Costruisci una centrale e collegala con la linea elettrica.
4. Fai scorrere il tempo. Quando arriva gente, aggiungi pompe e tubature.
5. Apri scuole, ambulatori, polizia e pompieri man mano che le entrate lo permettono.

Se qualcosa non va, tocca l'edificio o la zona e scegli **Perché non cresce?**. Il **Manuale** (tasto `H`, oppure dal menu) spiega ogni sistema e ha una ricerca.

Le qualità che la città mantiene negli anni le valgono **lodi** (tasto `K`): ogni lode fa scegliere una di tre opere. Con le lodi si aprono le **grandi opere** (tasto `J`), quattro cantieri lunghi anni sul colle, sulla riva e sul mare.

## La città di oggi

Dagli anni Novanta in poi la città cambia mestiere: arrivano fibra e antenne, auto elettriche, sale dati, pacchi a domicilio, affitti che corrono, ondate di caldo. Tutto si legge in una finestra sola, **Città di oggi** (tasto `Y`, oppure dal menu), con sei schede:

| Scheda | Che cosa mostra |
| --- | --- |
| Corrente | la giornata ora per ora: chi chiede, chi dà, quando non basta |
| Strade | auto con la spina, pacchi, bus, posteggi condivisi |
| Rete | fibra, copertura mobile, calcolo, guasti e intrusioni |
| Casa | affitti, alloggi per turisti, età di chi abita |
| Clima | da dove esce il carbonio, riparo dal caldo |
| Gente | persone con casa, lavoro e opinioni |

Accanto a ogni cifra c'è che cosa si può fare: un edificio da costruire, un'ordinanza da firmare o una mappa da guardare. Nella scheda **Gente**, o con **Chi ci abita** su una casa, si sceglie una persona e si segue la sua giornata sulla mappa.

Regole e numeri sono in [`docs/MODERN.md`](docs/MODERN.md).

## Comandi

| Azione | Tocco | Mouse e tastiera |
| --- | --- | --- |
| Spostare la mappa | un dito, o due con uno strumento in mano | trascina, tasto destro, `W A S D` |
| Avvicinare | due dita | rotella |
| Ruotare e inclinare | ruota due dita | `Q E`, `R F`, `Alt` e trascina |
| Ispezionare | tocca una casella | clic, oppure `I` |
| Costruire | scegli lo strumento, trascina, poi conferma o tocca l'area scelta | trascina e rilascia |
| Costruire senza mouse | | frecce e `Invio` |
| Cassetti degli strumenti | linguette in basso | `1` … `0` |
| Voltare un lotto | pulsante nella conferma | `V` |
| Annullare | freccia sulla mappa | `Z` |
| Demolire | cassetto Demolisci | `X` |
| Pausa, velocità | pulsanti in alto | `Spazio`, `,` e `.` |
| Bilancio, tasse, mappe, grafici | cassa in alto, menu | `B`, `T`, `M`, `G` |
| Città di oggi | menu | `Y` |
| Salvare | menu, Salva | `Ctrl S` |

Si annullano le ultime venti costruzioni, entro un mese di gioco, se in quel punto non è cambiato nulla.

Nelle impostazioni si trovano la grandezza dei testi fino al 200%, il movimento ridotto, i colori adatti ai daltonici, la richiesta di conferma prima di costruire e i volumi.

Le città restano nel browser. Per tenerne una copia, o spostarla su un altro dispositivo, usa **Esporta in un file** nella finestra delle città salvate.

## Il golfo in rete

Più sindaci, ognuno con la sua città, collegati in un solo golfo. Ogni città continua a girare nel browser di chi la governa, con il suo calendario; un piccolo server custodisce la mappa dei lotti, i contratti, i doni, le opere comuni e i messaggi. Senza server il gioco resta quello di sempre.

```
npm run build
node server/index.mjs --lan     # scrive l'indirizzo e il codice d'invito
```

Nel gioco apri **Golfo in rete** dal titolo, oppure **Il golfo** dal menu (**Maiusc G**):

1. entra con l'invito, apri un golfo (da 2 a 6 lotti per lato) o scegline uno;
2. metti su un lotto la città che stai giocando, una salvata o una nuova. Restano fuori gli scenari e le città senza limiti di spesa;
3. porta una strada, un binario, una linea o una tubatura al bordo della mappa verso un'altra città: quando anche lei fa lo stesso, i due tratti si incontrano e si possono firmare contratti.

La finestra dice sempre che cosa aspettano gli altri da te. Se lo permetti, gli altri possono visitare una copia della tua città: si guarda e basta, e non contiene i conti. La stessa città si governa da una sola scheda alla volta. Il server si può mettere anche dietro un proxy che controlla gli accessi: vedi [docs/SERVER.md](docs/SERVER.md).

## Giocare insieme a un modello linguistico

Un programma, un modello linguistico o la riga di comando possono lavorare nella stessa città, mentre giochi. È spento finché non lo accendi tu.

1. Nella cartella del gioco: `node bin/poggiomare.mjs serve`. Stampa un codice per la pagina e un gettone per i programmi.
2. Nel gioco: **Registri**, poi **Comando esterno**. Accendilo, scegli che cosa può fare, scrivi il codice e collega.
3. Da un altro terminale: `node bin/poggiomare.mjs status`.

Decidi tu se il programma può solo guardare, se deve chiederti il permesso o se può agire da solo entro un limite di spesa. Lo fermi quando vuoi.

- [`docs/API.md`](docs/API.md): riga di comando, HTTP, MCP, permessi, risposte. Funziona anche senza browser, su un file di città.
- [`docs/llm.md`](docs/llm.md): la guida da dare al modello, con regole, strategia e metodo.

## Parametri dell'indirizzo

Per provare in fretta: `?demo=1` apre una città già fatta, `?autostart=1` una mappa vuota. Con entrambi valgono `seed=42`, `size=small|medium|large`, `year=1949` e `quality=low|medium|high|auto`.

## Struttura

| Percorso | Contenuto |
| --- | --- |
| `src/core` | il gioco vero e proprio: mondo, comandi, simulazione, disastri, scenari, salvataggi. Non conosce né la pagina né la grafica e gira anche in Node |
| `src/render` | la vista 3D con three.js. Ciò che sta fermo si ridisegna solo quando cambia (`panes.js`); a inquadratura in moto si riporta l’ultima immagine finita, un pezzo per fotogramma (`glide.js`) |
| `src/ui` | finestre, comandi, gesti, manuale (`guide.js`), diagnosi (`why.js`) |
| `src/api`, `bin` | il comando esterno: elenco dei comandi, server locale, riga di comando, MCP |
| `src/net`, `server` | il golfo in rete: regole comuni e collegamento della pagina; il server, senza pacchetti |
| `src/audio` | musica ed effetti, composti sul momento |
| `public` | icone, manifesto e service worker |
| `tests` | prove automatiche con Vitest |
| `scripts` | prove nel browser, misure e simulazioni |

Le regole comuni e i contratti fra le parti sono in [`SPEC.md`](SPEC.md). Il perché di prezzi, lodi, grandi opere ed epoche è in [`DESIGN.md`](DESIGN.md): i numeri si calcolano da `src/core/model.js` e `node scripts/model_table.mjs --write` ne riscrive la tabella.

## Prove

`npm test` controlla la logica. Gli script in `scripts` aprono un browser vero: usano Chromium in `/usr/bin/chromium` e salvano le immagini in `shots`.

```
node scripts/ui-play.mjs p390      # prima partita con soli tocchi (anche p360, land, desk)
node scripts/ui-sessions.mjs       # partite intere al telefono, con il conto dei tocchi: 2.000 abitanti su tre mappe, un disastro, uno scenario vinto (anche city 42, disaster, scenario). Richiede parecchi minuti
node scripts/ui-flows.mjs          # mouse, dita, tastiera, salvataggi
node scripts/ui-stages.mjs         # debito, fine mandato, scenari, rotazione, disco pieno
node scripts/ui-shots.mjs          # immagini di tutte le finestre
node scripts/ui-modern-shots.mjs   # la città di oggi: schede, persone, giornata seguita, testi al 200%
node scripts/ui-cost.mjs           # tempo speso dall'interfaccia
node scripts/ui-prod.mjs dist      # versione costruita: uso senza rete, sicurezza, audio
node scripts/ui-update.mjs         # passaggio a una versione nuova, con e senza rete
node scripts/ui-long.mjs           # dieci anni di gioco e dieci città di fila: memoria e ascoltatori
node scripts/ui-firefox.mjs        # le stesse mani in Firefox, desktop e telefono
node scripts/region_bots.mjs        # sindaci automatici su un server vero, ucciso a metà: alla fine si controllano i conti
node scripts/sim_scenarios.mjs     # gli scenari giocati da un sindaco automatico
node scripts/long_games.mjs        # partite intere fino al 2150, una per processo (--jobs 2, small:lampare:7, --from salvataggio, --full)
```
