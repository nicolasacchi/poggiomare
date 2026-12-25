# Interfaccia della città di oggi: collegamento

Il codice sta in `src/ui/modern/` e non tocca nulla finché non è collegato. Tutto il collegamento è in `scripts/ui-modern-wire.mjs`.

| File | Che cosa contiene |
|---|---|
| `glyphs.js` | disegni 24x24: 20 edifici, 16 ordinanze, 5 mappe, 2 finestre; nomi delle scale delle mappe |
| `words.js` | dati e scelte senza DOM: sezioni, rimedi per ogni misura, che cosa arriva, manuale, prime spiegazioni, notizie |
| `daychart.js` | la giornata in 24 colonne, la tabella, il traffico di una strada |
| `today.js` | finestra `today`, «Città di oggi» (tasto Y) |
| `people.js` | parte «chi c’è dentro» dell’ispezione, finestra `citizen` |
| `index.js`, `modern.css` | installazione, avvisi, stile |

## Ordine unico per chi integra

Dalla cartella del progetto. Fermarsi se un controllo segnala punti impossibili: `ui-modern-wire.mjs` in quel caso non scrive nulla.

```sh
node scripts/modern_wire.mjs .                          # 1. simulazione: atteso «impossibili: 0»
node scripts/modern_wire.mjs . --write
node scripts/render_modern_wiring.mjs --check           # 2. grafica
node scripts/render_modern_wiring.mjs --apply
node scripts/ui-modern-wire.mjs . --check --api         # 3. interfaccia, con le due modifiche di INTEGRAZIONE-API.md
node scripts/ui-modern-wire.mjs . --write --api
node scripts/model_table.mjs --write                    # 4. tabella dei modelli in DESIGN.md
node scripts/api_docs.mjs                               # 5. documenti dell'API
npx vitest run --maxWorkers=2                           # 6. prove
```

Il passo 3 dipende dal passo 1: senza `sim.modern` la finestra dice solo che le misure devono ancora arrivare. I passi 2 e 3 toccano file diversi. Ripetere un passo non cambia nulla. Senza `--api` lo script lascia fuori `main.js` e la voce «Comando esterno».

`node scripts/ui-modern-lab.mjs` fa i passi 1-4 in una copia temporanea e ne stampa la cartella (da cancellare alla fine). Da quella copia, `node scripts/ui-modern-shots.mjs [desk|tab|p360|p390|land|huge|early]` gioca la parte nuova nel browser e cerca difetti.

## Punti toccati

`icons.js`, `mapdraw.js`, `guide.js`, `catalogue.js`, `hud.js`, `app.js`, `panels/{index,places,money,help}.js`; con `--api` anche `main.js`. `panels/places.js` riceve sia modifiche di questa parte sia la voce dell’API: stanno in punti diversi della stessa costante e convivono in qualunque ordine.

## Limiti noti

- Il giorno senza vento né sole non è salvato: dopo aver caricato una partita la finestra dà solo il numero, e il disegno torna alla fine del mese.
- Nei palazzi con più di sessanta residenti la simulazione conta le auto solo fra le case elencate, e l’etichetta lo dice.
- `citizen().rent` è l’affitto medio del palazzo, diverso da quello della famiglia: la scheda della persona non lo mostra.
