# Poggiomare: specifica

City builder **originale** (nome, stile, testi, musica, edifici nostri): colline e golfo mediterraneo, diorama low-poly dai colori caldi.
Non usare nomi, testi, grafica, layout di interfaccia, personaggi, scenari o musica di giochi esistenti. Interfaccia in italiano, valuta fiorini (ƒ).
Obiettivo: profondità completa di un gestionale classico, più funzioni moderne; fluido su desktop e telefono.

## Regole
- JavaScript ES modules, Vite, three r188. Nessuna risorsa esterna a runtime (niente CDN, font remoti, immagini scaricate): tutto procedurale.
- `src/core/**` è puro (niente DOM/three), deterministico con RNG a seme, testabile in Node.
- Contratto dati: `src/core/constants.js`, `catalog.js`, `world.js`. Si possono estendere in modo additivo, non rompere.
- Coordinate: tile (x,y) copre [x,x+1]×[y,y+1]; mondo three: X=x, Z=y, Y=quota*HEIGHT_SCALE.

## API Game (`src/core/game.js`)
```
class Game {
  static create({seed,size:'small|medium|large',year,era,settle,difficulty,name,mayor,terrain:{hills,water,trees,coast,river},sandbox,scenario}) -> Game
  world; state; rng
  on(event, fn) -> unsubscribe ; emit(event, payload)
  preview(cmd) -> {ok, cost, tiles:[{x,y,ok}], error, warning?}  // never mutates
  exec(cmd) -> {ok, cost, changed, error}                 // charges funds, emits events, pushes undo
  undo() -> bool ; canUndo()                              // vedi «Annulla»
  update(realMs, budgetMs=6)                              // advances simulation by speed; spreads work across frames; refreshes utilities even while paused
  setSpeed(0..3) ; query(x,y) -> {title, rows:[{label,value,tone}], building, notes[]}
  save() -> plain JSON-able object ; static load(obj) -> Game
  chooseHonour(id, opera) ; chooseWork(edificio,'a'|'b') ; setWorkPace(edificio, 0..2) ; found()   // lodi, grandi opere, inizio dopo l'editor
  setTax(sector|industry, pct) ; setFunding(dept, pct 0..120) ; setOrdinance(id,bool)
  takeLoan(amount) ; repayLoan(index) ; answerOffer(id,bool) ; triggerDisaster(type,x?,y?)
}
cmd = {tool, x0,y0,x1,y1, points?, text?, radius?, turn?}   // x1,y1 default to x0,y0. 'place' anchors the footprint NW at x0,y0
```
Eventi: `tiles` {x0,y0,x1,y1} (rete/zone/alberi/hazard cambiati), `terrain` {x0,y0,x1,y1}, `building` {op:'add'|'remove'|'change', b}, `day`, `month`, `year`,
`fields` (mappe dati aggiornate), `news` {id,date,headline,body,tone,x?,y?}, `edition` {date,articles[]}, `toast` {text,tone}, `disaster` {phase:'start'|'move'|'end', d}, `offer` {id,title,text,x?,y?},
`unlock` {what}, `achievement` {id,name}, `speed`, `funds`, `dispatch`, `scenario` {status}, `honour` {proposta}, `work` {kind,phase,building}, `gameover`, `weather`,
`link` {side,kind,name} (collegamento con un vicino che si apre: strada e ferrovia solo quando ci passano davvero le merci, cioè portano a un edificio o a una stazione; anche se ad aprirlo è una casa cresciuta dopo), `signs`, `policy` {kind,key,value}, `command` {tool,cost}, `editor`.

**Annulla**: ultimi 20 comandi di costruzione, entro 30 giorni di gioco, dal più recente, con rimborso intero nel bilancio dell'anno della spesa. Lo strumento `rubble` sgombera in un solo passo tutte le macerie della città, ovunque si tocchi, e l'anteprima ne dà il costo. Zone, `dezone` e `rubble` si annullano casella per casella: ciò che nel frattempo è stato costruito resta e la sua quota non viene rimborsata. Ogni altro passo si può annullare solo se le caselle che aveva toccato non sono cambiate da allora (edifici cresciuti, danni, terreno mosso accanto); altrimenti `undo()` dà false con un avviso e resta possibile annullare i passi precedenti. Non si conserva nei salvataggi.
**Linee**: una linea di superficie i cui estremi cadono su un edificio si ferma accanto; un edificio a metà percorso resta un ostacolo. Tram e ciclabili possono seguire la propria strada attraverso un incrocio.
**Utenze**: dopo una modifica si aggiornano a fette (`sim.requestUtilities` / `pumpUtilities`), prima del giorno successivo; `runDays` le aggiorna in un colpo solo.
**Salvataggio**: `meta` {name,mayor,year,month,day,population,funds,size,scenario,sandbox,difficulty} riassume la città senza leggere il resto.

`game.state` (serializzabile): name, mayor, seed, year, month(0-11), day(1-30), totalDays, speed, funds, difficulty, sandbox, taxes{R,C,I,industries{}}, funding{police,fire,health,school,college,culture,transport,parks},
ordinances{}, loans[{amount,rate,year,remaining}], demand{R,C,I} (-1..1), population, jobs{C,I}, unemployment, approval(0..100), eq (istruzione), lifeExpectancy, ages[20], industries{sector:{size,demand,tax}},
power{supply,demand}, water{supply,demand,stored}, waste{capacity,produced,stored}, tourism, cityValue, budget{current,last,ytd: {income{},expense{}}}, history{key:[mensile,...]}, neighbors[4]{name,side,population,links{road,rail,wire,pipe},deals[]},
weather{type,temp,wind,season}, active disasters[], units{police,fire,medic: [{x,y}]}, offers[], news[], achievements[], unlocked[], scenario{id,goals[],deadline,status}, settings{autoBudget,disasters}.

## Funzioni richieste
1. **Terreno**: generatore a seme con colline, golfi, fiumi, cascate, boschi; editor pre-partita gratuito; alza/abbassa/livella che rispetta l'invariante; acqua, alberi.
2. **Zone** R/C/I basse e alte, porto, aeroporto. Crescita per domanda, valore, servizi, accesso ai trasporti (≤3 tile), energia, acqua; 5 livelli, fusione in lotti 2x2/3x3, abbandono e recupero. Bonifica, epoche estetiche.
3. **Reti**: strade, superstrade+svincoli, ferrovia, tram, ciclabili, metropolitana, gallerie, ponti, linee elettriche, tubature, incroci (strada×rotaia, filo×strada…), collegamenti ai vicini al bordo mappa. L'energia passa anche fra edifici/zone contigui.
4. **Traffico** da viaggi casa-lavoro reali (campionati) con scelta del mezzo, congestione, rumore/inquinamento.
5. **Utenze**: centrali che invecchiano ed esplodono/vanno sostituite, resa eolica/solare col meteo, distacchi se manca potenza; acqua con stagioni, torri; rifiuti.
6. **Servizi**: polizia, carcere, pompieri, sanità, scuola, università, cultura, finanziamento per settore, scioperi se tagliato troppo.
7. **Popolazione**: piramide d'età, istruzione, aspettativa di vita, occupazione; 9 mestieri industriali con domanda esterna variabile per anno e tasse dedicate.
8. **Economia**: bilancio annuale con proiezione per voce, autobilancio, tasse, 27 ordinanze, prestiti con interesse in base al merito, accordi coi vicini (energia/acqua/rifiuti), commissariamento dopo debito prolungato.
9. **Consiglieri** (5, originali), petizioni/offerte, sondaggio di gradimento con problemi principali, giornale cittadino generato, traguardi, lodi e grandi opere (vedi [`DESIGN.md`](DESIGN.md)).
10. **Disastri** (14) con propagazione vera, unità d'emergenza da inviare, attivabili/disattivabili.
11. **Anni e tecnologia** 1900-2150+, sblocchi annunciati. **Meteo e stagioni**, giorno/notte.
12. **Scenari** (≥6 originali con obiettivi e scadenza), partita libera, sandbox. Tutorial breve.
13. **Interfaccia**: mappa dati, minimappa, grafici storici, finestra popolazione, industrie, vicini, statistiche, ispeziona, cartelli, annulla, salvataggi multipli+autosalvataggio+export/import, scorciatoie, vista sotterranea, foto, impostazioni qualità/audio/accessibilità.
14. **Mobile**: tocco un dito = strumento o pan, due dita = pan/zoom/rotazione, conferma prima di costruire, bersagli ≥44px, safe-area, verticale e orizzontale.
15. **Vita della città** ([`docs/VITA.md`](docs/VITA.md)): quartieri con regole, centro storico, elezioni e comitati, linee di trasporto, sfida del mese, film, discesa in strada.
16. **Sei sistemi** ([`docs/VITA2.md`](docs/VITA2.md)): manutenzione, tempi che cambiano, casa e cura, regole e controlli, campagna e feste, vocazione. Accesi nelle città nuove, spenti in quelle di prima; una sola domanda alla volta, con una risposta gratuita se nessuno risponde.

## Prestazioni
Mappa 128² con città piena: ≤250 draw call, istanze per i modelli, qualità adattiva; tick di simulazione mai >8 ms per frame (lavoro spezzato).
Oltre i 700 edifici la città si aggiorna a turno: corrente nei giorni dispari, acqua e strade nei pari; tutto insieme dopo un disastro, durante un blackout o dopo un ordine di costruzione. A fotogrammi regolari `update` distribuisce il lavoro di un giorno sulla sua durata (`dayCost`, mai salvato).
La città pronta nasce a fette: `demoCitySteps(game, {fill, level, modern})` è un generatore che cede `{part, text}` e restituisce ciò che restituisce `buildDemoCity`. Mentre lavora non si avanza né si salva la partita. Dal 2025 contiene anche gli edifici contemporanei.
Sulla costa un edificio non quadrato si gira da solo verso il mare, se chi gioca non ha scelto il verso (`turn`).

## Proprietà dei file e interfacce
- **Mondo/comandi** (agente A): `src/core/{game,terrain,commands,networks,save,rng,emitter,disasters,scenarios}.js`. `game.js` importa `Sim` da `./sim/index.js`.
- **Simulazione** (agente B): `src/core/sim/*.js` + `src/core/{advisors,newspaper}.js`. Esporta `class Sim { constructor(game); step(budgetMs):avanza al massimo un giorno, spezzando i lavori lunghi; onNewGame(); recomputeUtilities(); serialize(); restore(obj) }` e `createInitialState(opts)`. Usa `game.addBuilding(type,x,y,{level,variant,free})`, `game.removeBuilding(id,{rubble})`, `game.changeBuilding(b,patch)`, `game.emit`, `game.rng` (A li fornisce). A chiama `sim.step` da `update`, gestisce `day/month/year`? NO: è **Sim** che avanza calendario ed emette day/month/year; a ogni giorno chiama `game.disasters.daily()`.
- **Rendering** (agente C): `src/render/*.js`. Esporta `class View { constructor(canvas, game, opts); setGame(game); update(dtMs); resize(); dispose(); pick(clientX,clientY)->{x,y}|null (tile); setCursor({tiles,ok,label}|null); setOverlay(id); setUnderground(bool); setQuality('low'|'medium'|'high'|'auto'); setTimeOfDay(h|null); focus(x,y,{animate}); pan(dx,dy px); zoomBy(f, cx, cy); rotateBy(rad); tiltBy(rad); rotateStep(±1); screenshot()->dataURL; stats()->{fps,drawCalls,triangles}; getViewQuad()->[{x,y}x4]; thumbnail(buildingType)->dataURL }`. La View non ascolta input.
- **Interfaccia/input/audio** (agente D): `index.html`, `src/main.js`, `src/ui/*`, `src/audio/*`, manifest+service worker+icone SVG originali. Traduce i gesti in chiamate a View e Game. In `main.js` espone `window.__game`, `window.__view` per i test. Parametri URL: `?autostart=1&seed=..&size=..&quality=low&demo=1`.
- Ognuno testa la propria parte con stub finché le altre non esistono; non modificare file altrui: segnala nel rapporto finale.
