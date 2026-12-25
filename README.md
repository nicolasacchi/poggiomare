# Poggiomare

Un gioco di città originale, ambientato tra le colline e le coste di un golfo mediterraneo. Sei il sindaco: tracci strade, assegni le zone, porti corrente e acqua, tieni i conti in ordine e accompagni la città dal 1900 fino a oltre il 2150. Le case le costruiscono i cittadini, se il posto li convince.

Gira nel browser, su computer e telefono, senza account e anche senza rete dopo la prima visita. Modelli, texture, icone, musica ed effetti sonori sono generati dal codice: il gioco non scarica nulla da altri siti.

## Come si avvia

Serve Node.js 22.12 o successivo e un browser con WebGL 2.

```
npm install
npm run dev        # versione di sviluppo, di solito su http://localhost:5173
npm run build      # versione da pubblicare, nella cartella dist
npm run preview    # prova della versione costruita
npm test           # prove automatiche
```

La cartella `dist` si può mettere su qualsiasi server di file statici, anche in una sottocartella. Per giocare senza rete serve HTTPS (oppure `localhost`).

Per provare in fretta si possono aggiungere parametri all'indirizzo: `?demo=1` apre una città già fatta, `?autostart=1` una mappa vuota. Con entrambi valgono `seed=42`, `size=small|medium|large`, `year=1949` e `quality=low|medium|high|auto`.

## Come si gioca

1. Traccia una strada.
2. Disegna accanto zone per case, botteghe e officine.
3. Costruisci una centrale e collegala con la linea elettrica.
4. Fai scorrere il tempo. Quando arriva gente, aggiungi pompe e tubature.
5. Apri scuole, ambulatori, polizia e pompieri man mano che le entrate lo permettono.

Se qualcosa non va, tocca l'edificio o la zona e scegli **Perché non cresce?**. Il **Manuale** (tasto `H`, oppure dal menu) spiega ogni sistema e ha una ricerca.

Si può cominciare da sei epoche, dal borgo delle lampare del 1908 al golfo quieto del 2103, ognuna con un piccolo paese già abitato, oppure da una terra vuota. Le qualità che la città mantiene negli anni le valgono **lodi** (tasto `K`): ogni lode fa scegliere una di tre opere. Con le lodi si aprono le **grandi opere** (tasto `J`), quattro cantieri lunghi anni sul colle, sulla riva e sul mare.

Ci sono anche otto scenari con obiettivi e scadenza, la partita libera con fondi illimitati e l'editor del terreno.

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
| Salvare | menu, Salva | `Ctrl S` |

Si annullano le ultime venti costruzioni, entro un mese di gioco, se in quel punto non è cambiato nulla.

Nelle impostazioni si trovano la grandezza dei testi fino al 200%, il movimento ridotto, i colori adatti ai daltonici, la richiesta di conferma prima di costruire e i volumi.

Le città restano nel browser. Per tenerne una copia, o spostarla su un altro dispositivo, usa **Esporta in un file** nella finestra delle città salvate.

## Struttura

| Percorso | Contenuto |
| --- | --- |
| `src/core` | il gioco vero e proprio: mondo, comandi, simulazione, disastri, scenari, salvataggi. Non conosce né la pagina né la grafica e gira anche in Node |
| `src/render` | la vista 3D con three.js |
| `src/ui` | finestre, comandi, gesti, manuale (`guide.js`), diagnosi (`why.js`) |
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
node scripts/ui-cost.mjs           # tempo speso dall'interfaccia
node scripts/ui-prod.mjs dist      # versione costruita: uso senza rete, sicurezza, audio
node scripts/ui-update.mjs         # passaggio a una versione nuova, con e senza rete
node scripts/ui-long.mjs           # dieci anni di gioco e dieci città di fila: memoria e ascoltatori
node scripts/ui-firefox.mjs        # le stesse mani in Firefox, desktop e telefono
node scripts/sim_scenarios.mjs     # gli scenari giocati da un sindaco automatico
```
