# Collegare il comando esterno al gioco

Tutto il resto è in file nuovi. Servono due modifiche.

## 1. `src/main.js`, dentro `boot()`

Subito dopo la riga che comincia con `const { App } = await import('./ui/app.js'), app = window.__app = new App(), …` aggiungi:

```js
  import('./ui/remote.js').then(m => m.installRemote(app)).catch(e => console.warn('comando esterno non disponibile', e));
```

Installa il pannello, `window.poggiomare` e il segnale sulla mappa. Resta tutto spento finché la persona non lo accende; i comandi si scaricano solo al primo uso.

## 2. `src/ui/panels/places.js`, costante `M`, gruppo `La partita`

Prima di `['help', 'Manuale', 'help']` aggiungi:

```js
['remote', 'Comando esterno', 'bubble'], 
```

## Facoltativo

- `README.md`: una riga in «Come si avvia»: `Per giocare insieme a uno script o a un modello linguistico: docs/API.md`.
- `package.json`: `"bin": { "poggiomare": "bin/poggiomare.mjs" }`. Senza, si usa `node bin/poggiomare.mjs`.

## Da sapere

- La politica di sicurezza di `index.html` va bene com'è: il collegamento usa `ws:`, già ammesso in `connect-src`. Se un giorno si stringe, lascia `ws://127.0.0.1:* ws://localhost:*`.
- Edifici, ordinanze e mappe nuove compaiono da soli se sono in `BUILDINGS`, `TOOLS`, `ORDINANCES` e `OVERLAYS`. La città contemporanea si legge da `state.modern`, `sim.modern.report()`, `sim.modern.fields` e dall'evento `modern`.
- Se cambia il nome di uno di questi, le prove `tests/api-*.test.js` lo dicono: `Game.exec`, `undo`, `undoStack`, `preview`, `runDays`, `pumpUtilities`, `sim.step`; `planCommand` e `applyDraft` in `commands.js`; `projectTask` in `sim/economy.js`, che deve continuare a scrivere soltanto `sim.proj` e `state.cityValue` (le spese annue si calcolano su una copia); le rate delle grandi opere in `sim/works.js`, ripetute in `src/api/running.js`; i tipi di notizia elencati in `ALARMS` di `src/api/journal.js`; in `App` gli eventi `game` e i metodi `start`, `load`, `jump`, `setOverlay`, `toast`, `autosave`, `notch`, `thumb`.
- Dopo il collegamento, e dopo ogni contenuto nuovo: `node scripts/api_docs.mjs`, `npx vitest run tests/api-*.test.js --maxWorkers=2 --testTimeout=30000`, `node scripts/api_e2e.mjs`.
