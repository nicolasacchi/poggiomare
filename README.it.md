# Poggiomare

[English](README.md) · **Italiano**

Il gioco è in italiano. Questa pagina anche; gli altri documenti sono in inglese, e [docs/README.md](docs/README.md) dice a chi serve ciascuno.

Un gioco di città originale, ambientato tra le colline e le coste di un golfo mediterraneo. Sei il sindaco: tracci strade, assegni le zone, porti corrente e acqua, tieni i conti in ordine e accompagni la città dal 1900 fino a oltre il 2150. Le case le costruiscono i cittadini, se il posto li convince.

Si gioca nel browser, su computer e telefono. Le città vivono su un piccolo server che accendi tu, anche solo sul tuo computer: si salvano da sole, si ritrovano da ogni dispositivo e, se vuoi, le governate in più persone. Modelli, texture, icone, musica ed effetti sonori sono generati dal codice: il gioco non scarica nulla da altri siti.

## Come si avvia

Serve Node.js 22.12 o successivo e un browser con WebGL 2.

```
npm install
npm start
```

`npm start` costruisce il gioco se serve, accende il server e apre la pagina. L'indirizzo che compare contiene un codice che ti fa entrare e vale una volta sola: dopo, lo stesso browser ti riconosce. Il gioco funziona finché il server è acceso.

### Sul telefono e con altri

Telefono e computer devono essere sulla stessa rete Wi-Fi.

```
npm start -- --lan     # scrive l'indirizzo per la rete di casa e il codice d'ingresso
```

Apri quell'indirizzo sul telefono e scrivi codice e nome. Se non risponde, di solito è il firewall del computer che blocca la porta. Per governare una città insieme usa **Invita qualcuno** dal menu. Per tenere il server sempre acceso, o dietro un indirizzo HTTPS, vedi [docs/SERVER.md](docs/SERVER.md).

### Quando non c'è nessuno

Una città senza nessuno resta in pausa. In **Calendario** (dal menu) il sindaco può farla andare avanti per un certo tempo, oppure finché non la ferma. Al ritorno un riassunto dice che cosa è successo.

### Una terra più larga
La terra cresce con la città fino a 1024 caselle per lato. Chi ha un computer grande può alzare il limite, fino a 8192:

```
node server/index.mjs --land 4096
```

| Lato (`--land`) | Server: città piccola / paesi fino agli angoli | Pagina | Per chi |
|---|---|---|---|
| 1024 (normale) | 0,3 / 0,5 GB; 1,4 GB se costruita quasi tutta | 0,25 GB | qualsiasi computer |
| 2048 | 0,4 / 1,1 GB | 0,3 GB | un computer con 8 GB. Con paesi fino agli angoli la velocità lenta va, le altre rallentano |
| 4096 | 0,8 / 2,8 GB | 0,5 GB | un computer con 16 GB. Piacevole finché la città resta raccolta; sparsa fino agli angoli va a metà della velocità lenta |
| 8192 | 1,6 / 7 GB, fino a 13 mentre ridisegna la carta | 0,9 GB | almeno 32 GB e una città raccolta: si apre in mezzo minuto e poi scorre bene. Sparsa fino agli angoli funziona, ma un mese dura un minuto e mezzo |

I dettagli sono in [docs/SERVER.md](docs/SERVER.md).

### Città di prima

Le città giocate quando il gioco viveva nel browser si portano sul server dalla pagina iniziale, con **Porta le tue città sul server**. Quelle vecchie restano dove sono. Un archivio appartiene a un solo indirizzo: se avevi giocato altrove, esporta la città da lì e poi scegli **Apri da un file**.

### Per chi modifica il gioco

```
npm run region     # il server, sulla porta 8080
npm run dev        # la pagina mentre la scrivi; parla con quel server (POGGIOMARE_SERVER per un altro indirizzo)
npm run build      # versione da pubblicare, nella cartella dist
npm test           # prove automatiche
```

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

## La vita della città

Oltre a costruire, si governa. Ogni parte va avanti da sola con scelte ragionevoli: chiede qualcosa solo quando c'è una vera decisione, una alla volta, e dice sempre che cosa succede se non rispondi.

| Che cosa | Tasto | In breve |
| --- | --- | --- |
| Quartieri | `Maiusc U` | si disegnano con il dito o con il mouse; ognuno ha le sue regole: tasse, altezze, strade calme, affitti brevi, stile |
| Edifici storici | menu | le case invecchiano: si tutelano, si restaurano, o si perdono |
| Vita politica | `Maiusc P` | si vota ogni quattro anni, per quartieri. Promesse, comitati, referendum |
| Linee | `Maiusc L` | bus, tram e metro disegnati fermata per fermata, con la mappa della rete |
| La cura della città | `Maiusc B` | manutenzione, protezione civile, casa e cura, regole e controlli |
| Campagna e feste | `Maiusc K` | campi, vigne, ulivi e pesca intorno alla città; mercati, feste, la squadra, un grande evento |
| Vocazione | `Maiusc O` | la città può diventare famosa per un mestiere: motori, digitale, mare, sapori, salute, cinema, turismo, energia pulita |
| Film della città | `Maiusc V` | tutta la storia dall'alto, anno dopo anno, da rivedere e salvare |
| Scendi in strada | `Maiusc J` | si cammina fra la gente, si parla con chi passa, si sale su auto, bus e tram |

Dalla pagina iniziale si gioca anche la **Sfida del mese**: la stessa città con lo stesso problema per tutti, persone e programmi. Alla fine un codice racconta il risultato e si può passare agli amici.

Cura, tempi che cambiano, campagna e vocazioni si accendono fondando una città nuova. In una città di prima, o in uno scenario, il sindaco li accende da **Calendario**, uno al mese. I contratti sono in [`docs/VITA.md`](docs/VITA.md) e [`docs/VITA2.md`](docs/VITA2.md).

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
| Mettere da parte una versione | menu, Versioni | `Ctrl S` |

Si annullano le ultime venti costruzioni, entro un mese di gioco, se in quel punto non è cambiato nulla.

Nelle impostazioni si trovano la grandezza dei testi fino al 200%, il movimento ridotto, i colori adatti ai daltonici, la richiesta di conferma prima di costruire e i volumi.

Le città si salvano da sole sul server. Per tenerne una copia usa **Esporta** in **Le tue città**; per tornare indietro, **Versioni**.

## Il golfo

Più città collegate su una sola mappa a lotti, anche di sindaci diversi. Ogni città vive sul server con il suo calendario; il golfo tiene i lotti, i contratti, i doni, le opere comuni e i messaggi.

Apri **Il golfo** dal titolo o dal menu (**Maiusc G**):

1. apri un golfo (da 2 a 6 lotti per lato) e manda un invito a ogni sindaco, oppure apri l'invito che hai ricevuto;
2. metti su un lotto una tua città, o fondane una nuova. Restano fuori gli scenari, le sfide del mese e le città senza limiti di spesa;
3. porta una strada, un binario, una linea o una tubatura al bordo della mappa verso un'altra città: quando anche lei fa lo stesso, i due tratti si incontrano e si possono firmare contratti.

La finestra dice sempre che cosa aspettano gli altri da te. Chi ha una città nel golfo può visitare le altre: guarda e basta, e non vede i conti. Le regole sono in [docs/RETE.md](docs/RETE.md).

## Giocare insieme a un modello linguistico

Un programma, un modello linguistico o la riga di comando possono tenere uno o più settori di una tua città, accanto alle persone. La porta è chiusa finché non la apri tu:

```
npm start -- --agents 8081 --key-file chiave.txt     # scrive una chiave per la tua città più recente e i comandi da copiare
```

Poi, da un altro terminale, i comandi stampati, che sono questi:

```
export POGGIOMARE_SERVER=http://127.0.0.1:8081 POGGIOMARE_KEY="$(cat chiave.txt)"
node bin/poggiomare.mjs status
```

Una chiave per un settore solo si fa nel gioco, con «Affida un settore a un programma»: può guardare, proporre o agire entro un tetto di spesa, e si ferma quando vuoi. Mentre in città c'è qualcuno il programma può costruire, ma non far passare i giorni.

- [`docs/API.md`](docs/API.md): riga di comando, HTTP, MCP, chiavi, risposte.
- [`docs/llm.md`](docs/llm.md): la guida da dare al modello, una consegna pronta per ogni settore, un ciclo semplice da copiare, e come raggiungere il server da un altro computer.

## Parametri dell'indirizzo

Per provare in fretta: `?demo=1` apre una città già fatta, `?autostart=1` una mappa vuota. Con entrambi valgono `seed=42`, `size=small|medium|large`, `year=1949` e `quality=low|medium|high|auto`.

## Struttura

| Percorso | Contenuto |
| --- | --- |
| `src/core` | il gioco vero e proprio: mondo, comandi, simulazione, disastri, scenari, salvataggi. Non conosce né la pagina né la grafica e gira anche in Node |
| `src/render` | la vista 3D con three.js. Ciò che sta fermo si ridisegna solo quando cambia (`panes.js`); a inquadratura in moto si riporta l’ultima immagine finita, un pezzo per fotogramma (`glide.js`) |
| `src/*/life` | la vita della città: quartieri, elezioni, linee, cura, tempi, campagna, vocazioni, film, strada. Un fascicolo del salvataggio per ognuna, assente finché non serve |
| `src/ui` | finestre, comandi, gesti, manuale (`guide.js`), diagnosi (`why.js`) |
| `src/api`, `bin` | i comandi della città per nome, usati da pagina e programmi; riga di comando, MCP |
| `src/net`, `server` | la lingua fra pagina e server, le regole del golfo; il server delle città, senza pacchetti |
| `src/audio` | musica ed effetti, composti sul momento |
| `public` | icone, manifesto e service worker |
| `tests` | prove automatiche con Vitest |
| `scripts` | prove nel browser, misure e simulazioni |

Le regole comuni e i contratti fra le parti sono in [`SPEC.md`](SPEC.md). Il perché di prezzi, lodi, grandi opere ed epoche è in [`DESIGN.md`](DESIGN.md): i numeri si calcolano da `src/core/model.js` e `node scripts/model_table.mjs --write` ne riscrive la tabella.

## Prove

`npm test` controlla la logica. Una parte degli script in `scripts` apre un browser vero: usano Chromium in `/usr/bin/chromium` e salvano le immagini in `shots`.

```
node scripts/ui_city.mjs           # dopo npm run build: la pagina con il suo server, una linea lenta che cade e torna (anche phone, delay=150)
node scripts/region_bots.mjs        # sindaci automatici su un server vero, ucciso a metà: alla fine si controllano i conti
node scripts/council_bots.mjs      # sette consiglieri, uno per settore, governano una città su un server vero solo con i comandi dei programmi
node scripts/sim_scenarios.mjs     # gli scenari giocati da un sindaco automatico
node scripts/long_games.mjs        # partite intere fino al 2150, una per processo (--jobs 2, small:lampare:7, --from salvataggio, --full)
```
