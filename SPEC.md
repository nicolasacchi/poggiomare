# Poggiomare: specification

An **original** city builder (name, style, texts, music and buildings are ours): hills and a Mediterranean gulf, a low-poly diorama in warm colours.
Do not use names, texts, artwork, interface layouts, characters, scenarios or music of existing games. The interface is in Italian, the currency is the florin (ƒ).
Goal: the full depth of a classic management game, plus modern features; smooth on desktop and phone.

## Rules
- JavaScript ES modules, Vite, three r188. No external resource at run time (no CDN, remote fonts or downloaded images): everything is procedural.
- `src/core/**` is pure (no DOM, no three), deterministic with a seeded RNG, testable in Node.
- Data contract: `src/core/constants.js`, `catalog.js`, `world.js`. They may be extended by adding, never broken.
- Coordinates: tile (x,y) covers [x,x+1]×[y,y+1]; three world: X=x, Z=y, Y=height*HEIGHT_SCALE.

## Game API (`src/core/game.js`)
```
class Game {
  static create({seed,size:'small|medium|large',year,era,settle,difficulty,name,mayor,terrain:{hills,water,trees,coast,river},sandbox,scenario}) -> Game
  world; state; rng
  on(event, fn) -> unsubscribe ; emit(event, payload)
  preview(cmd) -> {ok, cost, tiles:[{x,y,ok}], error, warning?}  // never mutates
  exec(cmd) -> {ok, cost, changed, error}                 // charges funds, emits events, pushes undo
  undo() -> bool ; canUndo()                              // see "Undo"
  update(realMs, budgetMs=6)                              // advances simulation by speed; spreads work across frames; refreshes utilities even while paused
  setSpeed(0..3) ; query(x,y) -> {title, rows:[{label,value,tone}], building, notes[]}
  save() -> plain JSON-able object ; static load(obj) -> Game
  chooseHonour(id, work) ; chooseWork(building,'a'|'b') ; setWorkPace(building, 0..2) ; found()   // merits, great works, start after the editor
  setTax(sector|industry, pct) ; setFunding(dept, pct 0..120) ; setOrdinance(id,bool)
  takeLoan(amount) ; repayLoan(index) ; answerOffer(id,bool) ; triggerDisaster(type,x?,y?)
}
cmd = {tool, x0,y0,x1,y1, points?, text?, radius?, turn?}   // x1,y1 default to x0,y0. 'place' anchors the footprint NW at x0,y0
```
Events: `tiles` {x0,y0,x1,y1} (network, zones, trees or hazards have changed), `terrain` {x0,y0,x1,y1}, `building` {op:'add'|'remove'|'change', b}, `day`, `month`, `year`,
`fields` (data maps updated), `news` {id,date,headline,body,tone,x?,y?}, `edition` {date,articles[]}, `toast` {text,tone}, `disaster` {phase:'start'|'move'|'end', d}, `offer` {id,title,text,x?,y?},
`unlock` {what}, `achievement` {id,name}, `speed`, `funds`, `dispatch`, `scenario` {status}, `honour` {the proposal: id,quality,level,options[]}, `work` {kind:'phase'|'choice'|'done',id,phase?,b}, `gameover`, `weather`,
`link` {side,kind,name} (a link with a neighbour that opens: road and railway only when goods really pass, that is when they lead to a building or a station; also when what opens it is a house grown later), `signs`, `policy` {kind,key,value}, `command` {tool,cost}, `editor`.
Later parts add their own: `modern` ([`docs/MODERN.md`](docs/MODERN.md)), `life` ([`docs/VITA.md`](docs/VITA.md)), `matter` ([`docs/VITA2.md`](docs/VITA2.md)), `land`, `frame` and `limit` ([`docs/TERRA.md`](docs/TERRA.md)), `region` (the gulf, [`docs/RETE.md`](docs/RETE.md)).

**Undo**: the last 20 building commands, within 30 days of the game, starting from the most recent, with a full refund in the accounts of the year of the spending. The tool `rubble` clears all the rubble of the city in one step, wherever it is used, and the preview gives its cost. Zones, `dezone` and `rubble` are undone tile by tile: what has been built in the meantime stays, and its share is not refunded. Any other step can be undone only if the tiles it touched have not changed since (buildings grown, damage, land moved beside them); otherwise `undo()` gives false with a notice, and the earlier steps can still be undone. None of this is kept in saves.
**Lines**: a surface line whose ends fall on a building stops beside it; a building halfway along the route remains an obstacle. Tram lines and cycle lanes can follow their own road through a junction.
**Utilities**: after a change they are refreshed in slices (`sim.requestUtilities` / `pumpUtilities`), before the next day; `runDays` refreshes them in one go.
**Save**: `meta` {name,mayor,year,month,day,population,funds,size,scenario,sandbox,difficulty} sums up the city without reading the rest.

`game.state` (serialisable): name, mayor, seed, year, month(0-11), day(1-30), totalDays, speed, funds, difficulty, sandbox, taxes{R,C,I,industries{}}, funding{police,fire,health,school,college,culture,transport,parks},
ordinances{}, loans[{amount,rate,year,remaining,years,payment}], demand{R,C,I} (-1..1), population, jobs{C,I}, unemployment, approval(0..100), eq (education), lifeExpectancy, ages[20], industries{sector:{size,demand,tax}},
power{supply,demand}, water{supply,demand,stored}, waste{capacity,produced,stored}, tourism, cityValue, budget{current,last,ytd: {income{},expense{}}}, history{key:[monthly,...]}, neighbors[4]{name,side,population,links{road,rail,wire,pipe},deals[]},
weather{type,temp,wind,season}, disasters[] (the active ones), units{police,fire,medic: [{x,y}]}, offers[], news[], achievements[], unlocked[], scenario{id,goals[],deadline,status}, settings{autoBudget,disasters}.

## Required features
1. **Terrain**: seeded generator with hills, gulfs, rivers, waterfalls, woods; free editor before the game; raise/lower/level that respects the invariant; water, trees.
2. **Zones** R/C/I low and high, port, airport. Growth by demand, value, services, access to transport (≤3 tiles), power, water; 5 levels, merging into 2x2/3x3 lots, abandonment and recovery. Reclamation, looks that change with the era.
3. **Networks**: roads, highways and their junctions, railway, tram, cycle lanes, metro, tunnels, bridges, power lines, pipes, crossings (road×rail, wire×road…), links to the neighbours at the edge of the map. Power also passes between adjoining buildings and zones.
4. **Traffic** from real trips between home and work (sampled), with choice of transport, congestion, noise and pollution.
5. **Utilities**: power stations that age and explode or have to be replaced, wind and solar output that follows the weather, power cuts when there is not enough; water with the seasons, water towers; waste.
6. **Services**: police, prison, firefighters, health care, school, university, culture, funding by department, strikes if cut too much.
7. **Population**: age pyramid, education, life expectancy, employment; 9 industrial trades with an outside demand that varies by year and taxes of their own.
8. **Economy**: yearly budget with a projection for each line, automatic budget, taxes, 43 ordinances (27 general, 16 of the city of today), loans with interest according to credit rating, deals with the neighbours (power/water/waste), a commissioner after a long debt.
9. **Advisers** (5, original), petitions and offers, approval poll with the main problems, generated city newspaper, milestones, merits and great works (see [`DESIGN.md`](DESIGN.md)).
10. **Disasters** (14) that really spread, emergency units to send, can be switched on and off.
11. **Years and technology** 1900-2150+, with new arrivals announced. **Weather and seasons**, day and night.
12. **Scenarios** (at least 6, today 8, original, with goals and a deadline), free play, sandbox. Short tutorial.
13. **Interface**: data maps, minimap, historical charts, population window, industries, neighbours, statistics, inspect, signs, undo, several saves + autosave + export/import, shortcuts, underground view, photos, settings for quality, audio and accessibility.
14. **Mobile**: a one-finger touch = tool or pan, two fingers = pan/zoom/rotation, confirmation before building, targets ≥44px, safe area, portrait and landscape.
15. **City life** ([`docs/VITA.md`](docs/VITA.md)): districts with rules, old town, elections and committees, transport lines, challenge of the month, film, going down to the street.
16. **Six systems** ([`docs/VITA2.md`](docs/VITA2.md)): upkeep, changing times, homes and care, rules and controls, countryside and feasts, vocation. On in new cities, off in earlier ones and in scenarios, where the mayor can switch them on; one question at a time, with a free answer if nobody replies.

## Performance
A 128² map with a full city: ≤250 draw calls, instances for the models, adaptive quality; simulation tick never >8 ms per frame (the work is split).
Above 700 buildings the city is refreshed by turns: power on odd days, water and streets on even ones; everything together after a disaster or a building order, and power every day during a blackout. When frames are regular `update` spreads the work of a day over its length (`dayCost`, never saved).
The ready-made city is born in slices: `demoCitySteps(game, {fill, level, modern})` is a generator that yields `{part, text}` and returns what `buildDemoCity` returns. While it works the game must be neither advanced nor saved. From 2025 it also contains the buildings of [the city of today](docs/MODERN.md).
On the coast a building that is not square turns by itself towards the sea, if the player has not chosen which way it faces (`turn`).

## File ownership and interfaces
The division of the work when the game was first written, among four agents (A-D).
- **World and commands** (agent A): `src/core/{game,terrain,commands,networks,save,rng,emitter,disasters,scenarios}.js`. `game.js` imports `Sim` from `./sim/index.js`.
- **Simulation** (agent B): `src/core/sim/*.js` + `src/core/{advisors,newspaper}.js`. Exports `class Sim { constructor(game); step(budgetMs): advances by one day at most, splitting the long jobs; onNewGame(); recomputeUtilities(); serialize(); restore(obj) }` and `createInitialState(opts)`. It uses `game.addBuilding(type,x,y,{level,variant,free})`, `game.removeBuilding(id,{rubble})`, `game.changeBuilding(b,patch)`, `game.emit` (supplied by A), and draws from a random sequence of its own, `sim.rng`. A calls `sim.step` from `update`, but does not handle `day/month/year`: it is **Sim** that moves the calendar forward and emits day/month/year; every day it calls `game.disasters.daily()`.
- **Rendering** (agent C): `src/render/*.js`. Exports `class View { constructor(canvas, game, opts); setGame(game); update(dtMs); resize(); dispose(); pick(clientX,clientY)->{x,y}|null (tile); setCursor({tiles,ok,label}|null); setOverlay(id); setUnderground(bool); setQuality('low'|'medium'|'high'|'auto'); setTimeOfDay(h|null); focus(x,y,{animate}); pan(dx,dy px); zoomBy(f, cx, cy); rotateBy(rad); tiltBy(rad); rotateStep(±1); screenshot()->dataURL; stats()->{fps,drawCalls,triangles}; getViewQuad()->[{x,y}x4]; thumbnail(buildingType)->dataURL }`. The View does not listen to input.
- **Interface, input, audio** (agent D): `index.html`, `src/main.js`, `src/ui/*`, `src/audio/*`, manifest + service worker + original SVG icons. Translates gestures into calls to View and Game. Exposes `window.__game` and `window.__view` for the tests. URL parameters: `?autostart=1&seed=..&size=..&quality=low&demo=1` (`autostart` and `demo` need the server to be up).
- Each tests its own part with stubs until the others exist; do not change other people's files: say so in the final report.
