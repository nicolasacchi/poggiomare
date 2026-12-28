# The land that grows: contract between the parts

> **Cities are moving to the server** (see docs/COMUNE.md when it exists). Then `Game.open`, `horizon` and `Game.widen` run where the simulation runs, and the browser receives the strips. For this reason nothing in the core may depend on the page, everything that crosses a line is a name, and sections 11-13 are built together with that move.

The land of a city widens as the city is built. Nothing that exists ever moves or changes name.

## 1. Words
- **Frame**: the square the arrays are allocated for. Its side is `world.size`, the stride of every index: `i = y * size + x`.
- **Land**: the known rectangle inside the frame, `x0 <= x < x1`, `y0 <= y < y1`. It only grows.
- **First land**: the map the city was born on (64, 96 or 128).
- **Place**: private coordinates in the frame. They may differ from one session to the next.
- **Name**: public coordinates. (0,0) is the north-west tile of the first land, for ever. Names are negative to the west and north.
- **Strip**: 32 tiles added along one whole side.
- **Worked area**: the rectangle the simulation walks.
- **Carried way**: a stretch of road, rail, wire or pipe laid by the province.

**Golden rule:** a place never leaves the running session. Saves, API, CLI, texts, journal, camera in the save and hashes of position use names.

## 2. Data model (`src/core/world.js`)
    size                 side of the frame
    x0, y0, x1, y1       land, in places; x1 and y1 excluded
    ox, oy               place of the tile named (0,0)
    grown                true after the first strip
    own                  Uint8Array or null: bit 0 net carried, bit 1 pipe carried, bits 2-3 side (N E S W)
    town                 smallest rectangle with everything the player laid, or null
    worked               worked area, or null
    static framed(F, w, h, lx, ly)   land centred in the frame, on multiples of 32
    w, h, tiles          getters
    inb(x, y)            inside the LAND
    edge(x, y)           on the border of the land
    nth(k), rank(i)      k-th tile of the land by rows, and back
    settled()            recomputes `town`
    toName(x, y)  -> { x, y }     place -> name
    toPlace(X, Y) -> { x, y }     name -> place; does not check bounds
    namedBounds() -> { x0, y0, x1, y1 }   names, x1 and y1 INCLUDED (public form)
A bare world has land = frame, ox = oy = 0, grown = false, and behaves exactly as before.
Tiles outside the land are empty and are never drawn, counted or drawn by lot.
Any hash of a position takes names: `hash2(x - ox, y - oy, k)`. So does any other formula made of x and y.

## 3. Opening a city to growth (`src/core/game.js`)
    Game.create(opts)                 unchanged: a bare, bounded world
    Game.load(obj, { frame = 0 })     frame 0: the smallest that fits
    Game.loadSteps(obj, { max, own }) the same in slices; max: straight into the frame `open` would choose; own: the data need not be copied
    Game.open(game, { max = WIDEST }) -> the same city in a frame with room, and a Horizon; returns `game` itself when it must stay bounded
    Game.widen(game, frame)           -> the same city in another frame, land centred again; carries the undo stack over
    Game.widenSteps(game, frame)      the same in slices: until the last one the old game may be looked at, not changed
    game.horizon                      Horizon or null; null = bounded
    game.boundedWhy()                 null | 'editor' | 'visit' | 'closed' | 'limit'
    game.visit = true                 set by whoever opens somebody else's city: `open` and `widen` then leave it bounded
- Era settling and demo towns are built on the bare world, BEFORE `Game.open`.
- Whoever creates or loads a city to play calls `Game.open`: the server's workers, the API hosts, the scripts.
- Frames: 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192. The widest land is chosen by whoever starts the server (`--land`, `CITY_LAND`); in `src/core/frame.js`, `WIDEST` (1024) is only the default and `UTMOST` (8192) the end of the choice. `open` picks the smallest that leaves at least 64 tiles on each side, up to `max`. When even `max` leaves less, it uses `max`.
- `max`: the setting, from `server/index.mjs` through the pool to every worker; the page is told in `city.most`. The land belongs to the city, not to the page that looks at it: a phone does not narrow it, it draws less of it (section 10).
- A land already wider than `max` opens and plays; it only stops growing.
- **Changing frame**: when a side is wanted, the frame has no room there and the land may still grow, the game emits `frame { size }` once.
  The host answers with `Game.widen` between two days and replaces its game as when a save is opened. Undo survives, moved to the new indexes.
  On the server this, like opening and saving a city and writing the first picture for a page, goes in turns of 4 ms: a wide city must not stop the others. Commands wait, and nothing reaches a page before its first picture.

## 4. When land arrives (`src/core/horizon.js`)
    NEAR = 20, NOTICE = 15, STEP = 32
    horizon.built(journal)   after every applied command, building or undo
    horizon.look()           recomputes the wanted sides from the whole town
    horizon.pump(ms)         draws the strip for at most ms
    horizon.dawn()           at midnight: lays one strip when it is due
- A building or zone within NEAR tiles of a side asks for land there. A way asks only when it reaches the very border: its link opens first, then the land takes it along.
- Carried ways never ask. Commands that only remove never ask.
- The first request sets `state.land = { due: totalDays + NOTICE }`. The strip joins at the first midnight on or after `due`, one strip a day. When no side is wanted any more, `state.land` is deleted. The key is absent in a town that asks for nothing.
- While paused, or at speed 0, the strip joins as soon as it is ready: a host that does not call `game.update` calls `horizon.idle(ms)` for this, never `dawn()`. `horizon.grow(side)` adds one strip at once, for tests and benches.
- Budget: 2 ms a frame, 5 ms when fewer than 5 days are left. If it is still not ready on the day, it is finished at once, so the day of arrival never depends on the machine.
- Whatever calls `sim.step` directly (API `advance`, `runDays`, tests) gets the same arrival day as the page.
- If the border changed since the drawing (`sameBorder`), the strip is drawn again.

## 5. The generator (`src/core/land.js`)
    new Country(world, state)
    stripSteps(world, country, side)   generator, touches nothing, yields at least every 5 ms of desktop work
    laySteps(world, strip)             the only function that writes new land; returns { side, x0, y0, x1, y1 }
- Pure function of seed, names and the border it grows from. No random stream is consumed; `Math.random` is forbidden.
- Within about 6 tiles of the first land it is the original formula evaluated outside; by 90 tiles the wide country has taken over: gulfs, islets, inland seas, winding rivers, hills, woods.
- The mismatch at the border fades over 24 tiles. `lay()` guarantees that corners sharing a tile edge differ by at most 1.
- **The strength of the hills is fitted once**, on the border of the first land, before the first strip, and saved as `land.hills`. It is never fitted again.
- Lakes: at most one per cell of 24 tiles, hashed by name, only on nearly level ground, away from ways and rivers, never across the border of a strip.
- Old land is never altered: heights, water and trees stay byte for byte.
- The order of growth may change details near old borders. Reloading may not change anything.

## 6. Links across growth
- Every way that points out of the border goes straight on to the new border. One that only runs along the border gets a single continuation.
- **Over the sea a carried way is a bridge**, and the water under it stays sea. A single tile of low ground may be filled. Pipes run under the sea and need no embankment. BRIDGE_MAX does not apply to carried ways.
- Carried tiles cost no upkeep, get no potholes, and are not a link to another neighbour.
- **Any change to the net or the pipe of a carried tile clears its bit in `own`**: player, disaster or building. From then on it belongs to the town and pays. The change of `own` is in the undo journal.
- `gate()`: distances to the neighbours are counted from the original exit. It walks back only over carried tiles that still hold the way, and never returns a tile without it.
- `state.region`, contracts and `edgeConnections` flags are identical before and after every strip.
- A disaster may cut a carried way, as it may cut any way today.

## 7. Simulation
    sim.area   { x0, y0, x1, y1 }     sim.lots   tiles in it     sim.nth(k)
    sim.settle()                      recomputes the area
- Until the first strip the area is the whole land and every loop, order and draw is as before.
- Then: the first land together with `town` plus 24 tiles, rounded to 8. It only grows, and is saved.
- Every loop over the map walks `sim.area`. The only exceptions are loading, saving, `look()` and the search for fires and rubble, which walk the land.
- **When the area or the land changes, `settle()` invalidates the cached networks**: power, water mains, traffic graph and the caches of the modern layer.
- Rates follow the first land. Everyday fires and potholes make `round(tries * lots / firstTiles)` draws, which is the old number until the land grows, so a wide town is not safer than a small one.
- The search arrays of traffic are sized to the worked area. What is still sized to the frame is zero-filled and touched only inside the area, so it costs address space more than memory.

## 8. Save (`src/core/save.js`)
- A town that never grew is written as version 2, byte for byte as before.
- A grown town is version 3:
      world.size   side of the first land
      world.land   { x, y, w, h, worked: [x0, y0, x1, y1] or null, hills }     names
      world.layers cropped to the land, plus `own`
      meta.size    side of the first land;  meta.land [w, h]
- Tile indexes in a save count by rows of the land. `rename()` is the only place that lists what names a tile: buildings, signs, news, offers, pledges, units, disasters (flows, path, trail, tx/ty, sx/sy), scenario spot, survey, newspaper pool and edition, traffic, districts, **camera**.
- A new field that names a tile MUST be added to `rename()`.
- Input is untrusted: land made of multiples of 8, at least the first land, at most `UTMOST` a side, whatever the setting; `hills` a finite number between 0 and 1; `due` a whole number.
- On a land wider than 1024 the lists by district of the traffic are written as runs `{ n, runs }`.
- `game.saveSteps()` is a generator that returns the same object as `save()`; between its steps the town must not change.
- Versions 1 and 2 load as today and may then be opened to growth. An older game refuses version 3 with its present message.

## 9. Undo
- Places do not change during play, so journals stay valid across strips.
- `Game.widen` moves the undo stack: cells, heights, touched, buildings, signs. If an entry cannot be moved, it is dropped with all the older ones.
- Undo never removes land. Undoing a road leaves its carried stretch in place, as an ordinary loose end.

## 10. Picture (`src/render/`)
- Event `land`: `view.lands` queue, worked off by `landSteps`, nearest to the eye first.
- Ground, water and nets are 32x32 chunks built by generators. Water is computed on a window 12 tiles wider. Every builder yields; none may hold a frame more than 6 ms on the reference desktop.
- New land rises or fades in for about 0.6 s, at once with reduced motion.
- No loop over the frame: use the land, or known chunks. Includes traffic, events, modern layer, `surfaceY` and the decks of bridges.
- **Memory**: drop the JS copy of ground and water geometry after upload; pack normals and colours; draw flat open sea in fans of 8 by 8 tiles (not one quad per chunk: the depth that colours the water changes near the coast). When the graphics context is lost, rebuild from the world, not from the dropped copies.
  Targets with the reference town: JS heap at most 180 MB with land 256, 280 MB with land 448.
- **Opening a wide city**: only what lies within 272 tiles of the eye is drawn before the town is shown; the rest follows, 4 ms a frame.
- **Phones** (any device with a coarse pointer) on a frame above 512: ground, water and woods exist only within 176 tiles of the eye, plus every 32x32 piece with a street or a building; the rest is let go and made again when the eye goes there. The light map has two texels per tile instead of four. The simulation data of the whole land are there, so the small map, the data maps and the questions work everywhere.
- **Frames above 1024** (`src/render/window.js`): the view works on a window of the land, 960 tiles a side (448 on a phone): the same world with nearer borders. The tables of the tiles go round, so the window slides by strips as the eye moves. A jump outside it is a new picture behind a short screen. This replaces the rule for phones above.
- `tooWide` in `src/ui/remote-game.js`: a page that would need more than a fifth of the memory of the device does not open the city, and says so.
- Camera: `rig.setBounds(world)`. The farthest distance is capped, not proportional to the land.
- `pick`, `getViewQuad` and overlays use places and stay inside the land.

## 11. Minimap and interface (`src/ui/`)
- `paintMap(canvas, world, opts)` draws the land, not the frame, with its true proportions and centred.
- It exports `mapToTile(world, u, v)` and `tileToMap(world, x, y)`: the only conversions for clicks and for the outline of the view.
- Coordinates shown to the player are names. The camera is kept in names.
- On `land`: repaint the minimap, keep tool, selection and camera as they are. A quiet notice only for the first strip of a game.
- On `frame`: a short screen, "I geometri ridisegnano la carta", then the same city, camera and undo.

## 12. API, CLI and language models (`src/api/`, `bin/`)
- **Everything that goes in or comes out is a name.** Coordinates may be negative. They never change under a client.
- One conversion at the edge: `src/api/names.js` with `placeIn(world, command, input)` and `nameOut(world, command, data)`; which commands name tiles depends on the command, and the gulf's coordinates are not tiles. Texts containing coordinates are built from names.
- Schemas accept -8192..8447, which holds every name of a land of 8192. Outside the land: "Fuori dalla mappa", with the current bounds as the hint.
- `status` keeps `size` (side of the first land) and adds `land: { x0, y0, x1, y1 }`, bounds included, and `growing: true|false`.
- `map` without a rectangle: the whole land while it is ungrown, as today; afterwards the town with its surroundings, at most 128x128, and it says what was left out.
- Each strip writes a journal line: side and new bounds.
- After a frame change the journal of the room goes on; cursors stay valid. The host calls `carryBook(old, new)` right after `Game.widen`.
- Problems and sites look at no more than 1024 x 1024 tiles, around the town or the place asked for: in a town spread wider than that, what is farther away is not reported.
- `sites` without a rectangle looks around the town or `near` once the land has grown, and further out only when that gives nothing.

## 13. Region and visits
- The protocol does not change. Limits stay 1.5 MB sent and 24 MB unpacked.
- A visit is opened bounded: `horizon = null`.
- If a copy is too large, the city is not published and its mayor is told; play goes on.

## 14. Scenarios and editor
- **Scenarios grow too** (owner's decision). Their first land, goals, deadlines and starting state do not change. Every scenario must stay winnable, and must not become trivial because of the added land: check with the scripted mayors, with growth on and off, and correct single goals only when the numbers show it. Until the first strip a scenario evolves exactly as before.
- The editor stays bounded; the land opens when the city is founded.
- Existing free towns open to growth when loaded.

## 15. Events
    land   { side, x0, y0, x1, y1 }   places, bounds included; the world is already updated
    frame  { size }                   the host must call Game.widen
    limit  { side }                   once per side: the land will not grow there

## 16. The limit
Free cities grow up to the side chosen at start: 1024 unless told otherwise, at most 8192 (section 19). Before a wider frame `City.fits` compares what it would need (`server/memory.mjs`) with what is free, limit of a container included; when it does not fit the land ends there until the city is opened again (`horizon.halted`). The same happens when a save passes 320 million letters. On reaching the end the building goes on normally up to the border and the newspaper says once:
"Il catasto si ferma qui: oltre questo confine comincia la terra di {vicino}." No error, no lock.

## 17. Acceptance tests
1. Fingerprints of d55a14a, kept as a fixture: demo towns, eras, all scenarios; same saves year by year.
2. Fuzz: 2,500 commands per seed on a bare map and in a frame, half of them along the border: same previews, costs, errors and saves.
3. 12 maps, five kinds of way to four borders, 8 strips each: same links, valid slopes, no land strip across open sea.
4. Old heights, water and trees unchanged by every strip.
5. **Live against reloaded**: save after a strip, then 60 days and two more strips in both. Same save, without disasters.
6. Same save in two frame sizes, 60 days on, also with each disaster under way.
7. Demolishing and rebuilding a carried tile makes the town pay for it; undo gives the mark back.
8. A served area widens after a strip without touching a pipe.
9. A contract with a real mayor through 8 strips: never cut.
10. Same arrival day through `update` at speeds 1, 2, 3 and through `sim.step`.
11. Undo before and after a strip and across `Game.widen`: zones, ways, ground, buildings, signs.
12. API: a building placed at a name is found at that name after west and north strips, a reload and a frame change. No text shows a place.
13. Versions 1, 2 and 3 load; damaged land fields are refused with a SaveError.
14. Speed: worst JS frame in a strip under 50 ms on the reference desktop up to land 256; month on land 512 at most 1.4 times the month on land 128, same town.
15. Memory targets of section 10. One real phone, by hand: an emulated one opens and crosses a land of 1024, a real one has not been tried yet.
16. Slices give what one block gives: loading, widening, the text of a save, the first picture (`tests/land-wide.test.js`).

## 18. What a land of 1024 costs
Measured on a 12-thread i7-9750H (2.6 GHz) with `scripts/land_wide.mjs`, `land_page.mjs` and `city_load.mjs`. Reference town: 944 buildings, 60,000 people. Large: 9,300 buildings. Built over: 37,000 buildings on a square of 490 tiles. "512" is the frame of 512.

| | Reference 512 | Reference 1024 | Large 512 | Large 1024 | Built over 512 | Built over 1024 |
|---|---|---|---|---|---|---|
| A month, ms | 157 | 156-200 | 666 | 755 | 2,074 | 2,252 |
| Core memory, MB | 37 | 136 | 47 | 146 | 78 | 180 |
| Load / longest block, ms | 155 / 11 | 349 / 33 | 340 / 32 | 450 / 47 | 774 / 105 | 828 / 105 |
| Change of frame / longest block, ms | 191 / 11 | 517 / 67 | 362 / 12 | 692 / 26 | 911 / 19 | 1,071 / 39 |
| First picture, KB on the wire | 137 | 457 | 255 | 577 | 634 | 954 |
| First picture / longest block, ms | 42 / 12 | 129 / 36 | 48 / 9 | 136 / 33 | 92 / 16 | 179 / 33 |
| Save, MB of text | 0.8 | 2.0 | 3.3 | 4.5 | 11.4 | 12.7 |

Page at 1440x900, high quality, land 512 against 1024 (here both frames had room to grow: 768 and 1024): reference town 169 and 309 MB of heap after a tour of the land, 6.7 and 7.1 s to open, median frame 16.7 ms near and 33.3 ms far on both. A town over the whole of 1024 (10 million people) opens in 50 s, takes 387 MB and is not pleasant to play: median frame 50 ms near, 233 ms far. There the town is the limit, not the land.
Server: 12 mixed cities, 2 of them on 1024, at speed 2: pace 99-100%, 971 MB in all (718 MB with those two on 512). Longest silence of a worker while it opens and serves a built over city: 116 ms.

## 19. What a land up to 8192 costs
Arrays are still as wide as the frame, but zeroed memory that nobody has written is not resident (checked on Node 22 and Chromium 159). So nothing fills a whole frame with a value other than zero: use value + 1, or fill the land only. What the page has been told is kept in blocks by name (`src/net/told.js`).

Same machine as section 18. Compact: the demo town (60,000 people) on land opened to the border. Spread: 25 villages from corner to corner (about 500,000 people), so that the simulation works on the whole land. Real process sizes; blocks in turns of 4 ms.

| | 1024 compact | 1024 spread | 2048 compact | 2048 spread | 4096 compact | 4096 spread | 8192 compact | 8192 spread |
|---|---|---|---|---|---|---|---|---|
| Server, peak MB | 340 | 530 | 420 | 1,110 | 740 | 2,780 | 1,590 | 6,930; 12,600 in a change of frame (core alone) |
| Page, MB | 220 | 240 | 260 | 280 | 450 | 460 | 840 | 880 |
| A month, s | 0.17 | 1.6 | 0.21 | 5.7 | 0.35 | 23 | 0.94 | 91 |
| Load, s | 0.3 | 0.9 | 0.7 | 2.5 | 1.7 | 7 | 4.8 | 24 |
| Change of frame, s / longest block, ms | 0.2 / 15 | 0.9 / 34 | 0.4 / 40 | 1.9 / 65 | 1.1 / 49 | 5.8 / 152 | 2.9 / 101 | 19 / 471 |
| Save in turns, s / MB of text | 0.15 / 2 | 0.24 / 7 | 0.5 / 5 | 0.7 / 16 | 1.5 / 19 | 2.1 / 49 | 5.4 / 74 | 7.7 / 183 |
| First picture on the wire, MB | 0.4 | 0.6 | 1.7 | 1.9 | 6.8 | 7.0 | 27 | not measured |
| Opening in the browser, s | 8 | 11 | 9 | 12 | 13 | 18 | 25 | 39 |

A month lasts 12 s at the slow pace, 4 at the normal one, 1.3 at the fast one. Frames of the page do not depend on the side: median 17 ms near and 33 ms far.
- **Pleasant**: 1024 and 2048; 4096 and 8192 as long as the town is compact.
- **Merely works**: 2048 spread (slow pace only), 4096 spread (half of the slow pace).
- **Opens and moves, not a game**: 8192 spread. The cost is that of the rectangle around everything built, about 180 bytes a tile and searches over all of it.
