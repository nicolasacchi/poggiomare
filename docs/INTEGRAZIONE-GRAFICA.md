# Collegare la grafica della città di oggi

Tutto il codice nuovo sta in `src/render/modern/`. Per collegarlo servono 22 piccole aggiunte in 7 file, già scritte in `scripts/render_modern_wiring.mjs` (elenco `WIRING`: file, punto, testo).

## Passi

1. `node scripts/render_modern_wiring.mjs --check` dice cosa manca. `NOT FOUND` vuol dire che la riga cercata è cambiata: si corregge il campo `at` di quella voce, oppure si fa la modifica a mano dalla tabella.
2. `node scripts/render_modern_wiring.mjs --apply` scrive le modifiche. Ripeterlo non cambia nulla.
3. `npx vitest run tests/render --maxWorkers=2`, poi una partita vera.

Il nucleo deve fornire: gli edifici in `BUILDINGS`, gli id `charge fibre mobile heat rent` in `OVERLAYS`, `game.state.modern` e `game.sim.modern.fields`. Se mancano, la grafica stima i valori dall'anno e non si rompe; le mappe però si aprono solo se l'id è in `OVERLAYS`.

## Le modifiche

| File | Dove | Cosa |
|---|---|---|
| `src/render/models.js` | import | `MODERN_MODELS`, `stillParts` |
| | inizio di `SPECIAL` | `...MODERN_MODELS,` |
| | `buildModel`, prima di `const q = b.geometry()` | `if (still) stillParts(b, type);` |
| `src/render/models_move.js` | import; prima di `moveGeometry` | `Object.assign(MOVE, MODERN_MOVE);` |
| `src/render/sprites.js` | import; inizio di `FOOT` | `...MODERN_FOOT,` |
| `src/render/buildings.js` | import; inizio di `FACE_WATER` | `...MODERN_COAST,` |
| `src/render/overlay.js` | import; inizio di `LEGENDS` | `...MODERN_LEGENDS,` |
| | lettura del campo | `v = (l.modern ? modernField(w, id) : w[l.field])?.[i] ?? 0` |
| `src/render/traffic.js` | nascita di un'auto, prima di `const hw` | `const now = this.modern?.vehicle(i); if (now) { kind = now.kind; c = now.tint; }` |
| | stessa riga | `L: now ? now.L : ...` e `v: (.75 + R() * .35) * (now?.v ?? 1)` |
| | nascita di una barca | traghetto: `this.modern?.ferry ?? kind` |
| `src/render/view.js` | import; dopo `new Traffic(...)` | `this.modern = this.traffic.modern = new Modern(this);` |
| | dopo `this.traffic.update(...)` | `this.modern.update(dt, this.rig, st);` |
| | caricamento, prima di `Accendo le luci` | passo `Arredo le strade` |
| | elenco delle maglie preparate al caricamento | `this.modern.details.mesh` |
| | `clearGame` | `'modern'` per primo: restituisce i droni a `movers` |

## Come funziona

- Edifici e veicoli entrano nelle maglie esistenti (`Buildings`, `Movers`). Arredi, parti mobili, auto in sosta e passanti stanno in una sola maglia (`details.js`): una chiamata di disegno, più una per le ombre da vicino a qualità alta.
- Le strade si ridisegnano da sole a quadrati di 8 caselle quando cambia qualcosa: nessun evento da collegare. Al più 1,2 ms circa per fotogramma.
- Densità, distanze e ombre per qualità: `tiers.js`. A `low` niente droni, un quarto circa degli arredi e distanze quasi dimezzate.
- La capienza della maglia deve restare 1024 per un quadrato (`room`): altre misure rompono il caricamento parziale delle texture di three.

## Banco di prova

    node scripts/render_modern_server.mjs 6437        # applica i collegamenti in memoria
    # /render_modern.html?mode=show                      edifici su un prato
    # /render_modern.html?mode=city&year=2035&real=1     città con la simulazione vera
    node scripts/render_modern_bench.mjs 6437 high    # costo, con e senza, alternati
