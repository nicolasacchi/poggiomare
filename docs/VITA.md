# Vita: districts, old town, elections, lines, challenge, film, street

The contract of seven features built at the same time on one common ground. It was written for those who built them; today all seven are in the game. Section 1 is the common ground, sections 2 to 8 are one for each feature. What each builder could touch is in section 9.
Words: *place*, *name*, *frame* are those of [TERRA.md](TERRA.md); *owner*, *department*, *gate*, *key* those of [COMUNE.md](COMUNE.md). A game year has 360 days, 12 months of 30. Text shown to people is Italian; code, comments and this file are English.
Numbers marked **[c]** are a starting point to calibrate with the scripts of `scripts/`; the range beside them is binding. Numbers without the mark are fixed.

| Builder | Features | Sections |
|---|---|---|
| A | Quartieri, Centro storico | 2, 3 |
| B | Elezioni, Sfida del mese | 4, 6 |
| C | Linee | 5 |
| D | Film della città, Scendere in strada | 7, 8 |

# 1. Common ground

## 1.1 Rules
- **R1** A city that uses none of this plays, saves and draws exactly as before. A slot is absent until its feature is first used; no hook draws from the generator of chance, or adds a term, a field or a row, without its slot. The old tests of prints and bytes stay green **unchanged**.
- **R2** `src/core` has no DOM and no wall clock. Same commands, same city. Everything that changes the city is a command of the registry and passes `authorize`.
- **R3** What names a tile lives through growth of the land, undo, save, picture of the page and visits. This comes for free to what is written in the shapes of 1.2, and to nothing else.
- **R4** 360 px, touch, keyboard, 200% text, reduced motion, colours that a colour-blind person can tell apart (never colour alone).
- **R5** With everything in use a month costs at most 15% more. Shares: districts and old town 4, elections and challenge 2, lines 6, film 3. The frame of the usual view costs the same. A generator yields at least every 500 buildings or 4000 tiles.
- **R6** No save can crash or poison. Every list has a ceiling.

`ready` in each `src/core/life/<feature>.js` (and in `src/ui/life/walk.js`) is false until the feature is finished. While it is false nothing of it is offered: no command, tool of a model, door in the page, HTTP route, drawing. A builder turns on **only his own**, in his last commit. Tests of a feature still off turn it on with `vi.mock` (see `tests/life-gate.test.js`).

## 1.2 State
`src/core/life/shapes.js` has one shape for each slot of `game.state`: `districts`, `heritage`, `lines`, `politics`, `challenge`. The shape is the only place where a field is declared; from it come cleaning, moving of tiles, the view of a visitor and undo. **A field that is not in the shape does not survive.** The film has no slot (section 7).

Two marks: `figure(...)` is written by the simulation and is not brought back by an undo; `closed(...)` is never sent to a visitor. Whatever is money, or the id of a person, is `closed`. Tiles are `spot()` (`{x, y}`) or `path()` (tile numbers); a tile kept in any other form is a mistake.

The **layer of districts** is `world.district`, `Uint8Array(size*size)` or `null`: the number of the district of each tile, 0 for none. It is null until somebody draws; after an undo it may be null or all zeros, and nobody may depend on which. Always read it as `world.district?.[i] ?? 0`. Numbers are 1..255, given once from `districts.next` and not used again until 255; then the lowest free one.

**Buildings** may have `decay` (0..100), `guard` (1) and `restored` (day), absent until they mean something. The year of a building was in every save already: `builtDay`, a total day, negative for what is older than the town. `yearOf(state, b)` in `heritage.js`.

## 1.3 One change, and back
```
ctx.live(slot, fn, { blank, cost, yearly, text, x, y, undo })      // in a command: ceilings, purse, logbook, undo, refusal
game.live(slot, fn, { blank, cost, undo }) -> { ok, cost } | { ok: false, error }   // the engine below it, for scripts
fn(copy, edit)   edit.district(i, v)   edit.building(b, { guard: 1 })   return 'text' to refuse
```
- `fn` works on a copy. A text returned is the reason of the refusal: nothing has changed, nothing is paid. `blank()` makes the slot at the first use.
- `cost` is paid now and comes back with undo. `yearly` is only what the ceilings of the month must know: the simulation books the real amount in `book`.
- `text` is the line of the logbook, `x`, `y` (places) where. `undo: false` for a promise, a candidate, a vote.
- Undo takes away **this** step from the state of now: records of a keyed list that nobody has touched since come back, the others stay. If a touched record has changed since, the step is lost with the usual message. Undo of the first use deletes the slot. Undo lasts 30 days, as for buildings.
- The simulation (hooks) writes `figure` fields straight into the slot. What it decides about buildings (`decay`) is written on the building, followed by `game.emit('building', { op: 'change', b, patch })` when it can be seen.
- What `fn` writes outside its shape (a list too long, a number out of range, a tile with the number of a district that is not there) makes the call throw, with nothing changed: check first and refuse with a text. A **figure** out of its range is only dropped, silently, at the next save: **clamp every figure to the range of its shape** (`load` stops at 10).
- `game.decree(() => game.setTax(...))`: what the city itself decides, as the outcome of a vote. The logbook does not sign it with a person.
- Never keep a slot, a record or a layer between two calls: any of them may be replaced.

## 1.4 Save, page, visitors
- Save: slots go as they are, with tiles in names; the layer is `world.layers.district`, only when there is one. Versions 2 and 3 do not change. `cleanLife` cleans every slot at opening, then calls `check(slot, { world, state })` of the feature: here goes what a shape cannot say (a route whose streets are gone, an office without a vote). `check` returns the slot, or nothing to take it away. It must not throw.
- The page receives the same slots, in places, each time they change, and `building` changes with the usual frames. The event `life` `{ of: slot }` follows a command. The monthly figures arrive with the state, without an event: listen to `month`.
- A visitor receives the slots without what is `closed`, and `kept`, `barred`, `districtAt` work on that too. The gulf sends nothing of this between cities.
- The whole of a slot is compared four times a second while somebody is watching: a slot over 200 kB is a mistake (this is why the routes of all lines together are capped, 5.8).

## 1.5 Commands
In `src/api/life/<feature>.js`: name, title, description, schema and example are written; `run` is `null`. The builder writes `run(ctx, input)`; `input` is checked and has places, tiles in the answer become names by themselves (`ON_TILES` in `src/api/names.js` already knows these commands). A `say(input, ctx)` gives the sentence of a proposal. `peek` marks an input that only looks (dry run, preview): it is free for whoever may read. From there the command is in the page, over HTTP, in the CLI and in MCP with no other line. Schemas may be refined; names and required fields are this contract.

| Command | Input | Rule (1.6) |
|---|---|---|
| `districts` | `{ district? }` | read |
| `create_district` | `{ name, color?, x0,y0,x1,y1 \| points,radius }` | piano |
| `edit_district` | `{ district, name?, color? }` | piano |
| `paint_district` | `{ district, x0.. \| points,radius, erase? }` | piano; and sindaco to enlarge a district entrusted to somebody |
| `merge_districts` | `{ from, into }` | piano; and sindaco if `into` is entrusted to somebody |
| `delete_district` | `{ district }` | piano |
| `suggest_districts` | `{ count?, dry_run? }` | piano, free as dry run |
| `set_district_rule` | `{ district, rule, value }`, null takes it away | by rule, or that district |
| `heritage` | `{ }` | read |
| `protect_building` | `{ building, protect }` | piano, or the ground |
| `restore_building` | `{ building, preview? }` | piano, or the ground |
| `set_heritage_fund` | `{ percent }` 0..150 | sindaco |
| `lines` | `{ id? }` | read |
| `preview_line` | as `create_line` | read |
| `create_line` | `{ mode, stops, name?, color?, loop?, fleet?, fare? }` | strade, or the ground |
| `edit_line` | `{ id, stops?, name?, color?, loop?, fleet?, fare?, still? }`, never the mode | strade, or the ground |
| `delete_line` | `{ id }` | strade, or the ground |
| `suggest_lines` | `{ mode, count?, dry_run? }` | strade, free as dry run |
| `politics` | `{ }` | read |
| `set_politics` | `{ on?, programs? }` | owner |
| `make_promise` / `drop_promise` | `{ metric, op, value }` / `{ id }` | office |
| `answer_group` | `{ id, accept }` | office |
| `call_referendum` | `{ kind, key, value }` | office |
| `stand` / `stand_down` | `{ plan: [{ kind, key, op, value }] }` / `{ }` | person |
| `challenge` | `{ }` | read |

Refusals use the codes of the API: `invalid_input` (schema), `refused` (the game says no; the text says why and what to do), `not_found`, `limit` (ceiling of the month), `too_big` (a stroke or rectangle above `LIMITS`), `not_yours` and `not_allowed` (gate), `unknown_command` (also for a feature that is off).

## 1.6 Who may do what
The rule of each command is beside its feature, in `commands` of `src/core/life/<feature>.js`: `{ dept, areas?, tiles?, wider? }`. `wider` names the districts a command may enlarge: if one is entrusted to anybody (a key too), the consent of `sindaco` is needed, or Urbanistica could give itself the city. `dept` is a department, `'all'` (reading), `'office'`, `'owner'`, `'person'`, or a function of `(game, input)` that gives one. The gate is `authorize` in `server/gate.mjs`, called in the turn that executes the command. There is no other.

**Rules of a district.** `tax_r tax_c tax_i` sindaco; `height style historic rentals` piano; `calm` strade; `quiet` servizi; `green` verde.

**Land entrusted.** The owner may entrust one or more districts to a member, with a ceiling a month (`areas` of the meta; action `areas`), or to a key (`create.areas`, among those its maker may entrust).
1. The departments that somebody holds are asked first. What they already allow is not charged to the land.
2. Otherwise the land allows the command if **all** it touches is inside: every tile that is drawn, levelled, cleared or built, every tile of a building that goes or comes, the four tiles around a corner that moves, both ends of a stroke, the footprint of the brush (`touched` in `departments.js`). For a line, every tile of stops and route, the old and the new ones; the first line of a mode and the last one are like the others, because a line takes nothing from the rest of the city (5.2). For a rule, its district. One tile outside, or a tile that cannot be told, and the land allows nothing.
3. Inside, it stands for every department: building, zoning, demolition, protection, lines, rules. It never gives taxes and laws of the city, funds, drawing or renaming of districts, invitations, keys.
4. It is charged to the account `@member` (and to the key as well), never to a department, and stops at the ceiling of the land. Undo gives it back.
5. A series (`batch`) is asked job by job.
6. A district that is gone is taken out of every grant, at opening, each month, and at once when the first district is undone (its number is given again).
7. A key has the districts it carries **and** its maker still has. Who governs has them all; an owner who has lost the vote has none, nor have his keys.

**Owner and mayor in office.** `council.owner` is who founded the city. `council.mayor` is who governs: the winner of the last vote while `politics.on`, the term runs and he is still a member; otherwise the owner. A rival of the game (`office.rival`) leaves the owner at his desk: only the bound choices weigh.

| | owner | who governs |
|---|---|---|
| accounts (`sindaco`), departments nobody holds, answers to proposals about them | only if he governs | yes |
| ceilings, pace of the days, `advance` | also | yes |
| promises, committees, referendums | only if he governs | yes |
| departments given to somebody | he gives them; they stay with who holds them | no |
| districts entrusted, invitations, keys of others, removal, visibility, export, delete, versions, land, modes without anybody, film, `set_politics` | yes | no |

A program that wins (`office.id = 'k<key id>'`) governs through its key with the powers of its maker, and the maker with it; losing the key ends its government, and so does `politics.programs` switched off. Programs stand only with `politics.programs`. A program is never offered a command of the owner. The owner who has lost asks like anybody, and may at any time switch political life off: he governs again at once and nothing is bound any more. A department the owner gives himself while another governs stays his.

`barred(game, command, input)` is asked last, also outside the server: a text in Italian says why this command cannot be given **in this city now** (bound by a vote, forbidden by a challenge). The page calls it to grey out a control, with the reason beside it.

## 1.7 Hooks into the simulation
`src/core/life/index.js` asks only the features whose slot exists, in the order districts, heritage, lines, politics, challenge. Signatures are final.

| Hook | When | Gives |
|---|---|---|
| `taxPoints(game, b, key)` | budget, each building | points added to the rate; the sum never below 0 |
| `maxLevel(game, b, i)` | a building is about to grow | 1..5, the lowest wins |
| `sproutRate(game, sector, i)` | a lot is about to sprout, before the only draw | factor of the chance |
| `guarded(game, b)` (heritage) | growth, merging of lots, clearing, `plan` of any tool | true: not replaced, not cleared |
| `felt(sim)` | first of the month and after a rule | the traffic drivers expect, `Uint8Array(n*n)`, or null. One for everybody. It depends **only** on `world.traffic`, `world.district` and the rules: it is worked out again at every opening, and anything else would make a loaded city differ |
| `pull(sim, q)` | demand, before ceilings | changes `q.R q.C q.I` |
| `visitors(sim, v)` | demand | visitors of the month |
| `field(sim, name)` | after each data map: coverage 4, pollution 7 and 22, density 10, value 13 and 25, crime 16, waste 19 (days) | writes `world.<name>` |
| `book(sim, income, expense)` | budget | yearly amounts, in the rows of `LIFE_LINES` and in those already there |
| `worries(sim, w)` | poll of the month | `w[reason] += weight`, reasons of `LIFE_ISSUES` |
| `ways(T, sim)` | graph of the ways, after masks and stops, before the doors | changes `T.mask`, `T.board` |
| `rode(T, sim, end, people)` | a worker has arrived; `T.par` leads back | counts passengers |
| `month(sim, { newYear })` | generator: after the census, **before** the poll | figures |
| `verdict(sim, { newYear })` | generator: **after** the poll, honours and milestones | votes, scores |
| `check`, `barred` | 1.4, 1.6 | |

`book` is also called for a rehearsal (`against` in `src/api/running.js`): it must not write anywhere but in its two arguments. Rows `districts`, `heritage`, `lines` exist only with their slot. Taxes, fares, tourism and trade are multiplied by the prices of the day after `book`; expenses are not.
A hook that needs chance uses `sim.rng`, and only with its slot. A feature may import any file of `src/core/sim`; not `src/core/life/index.js` (use the file of the feature).

## 1.8 The page
`src/ui/life/<feature>.js` exports `install(app)`, called once if the feature is ready. What it gives back says where it is reached from: `menu`, `guests`, `keys`, `inspect`, `founding`, `options`, `title`, `settings`, `city`, `escape` (the list with types is at the top of `src/ui/life/index.js`). Windows are defined with `app.windows.define` as everywhere else.
- **A gesture in the hand**: `app.hold({ life: true, id, name, icon, mode, tip, price, plan(cmd), run(cmd), open, drop })`. It is shown, confirmed and put down like a tool. Escape works by itself.
- **The whole screen**: `app.enter({ id, frame(dt), key(e), leave(), draws })`, back with `app.leaveStage()`, Escape, or the change of city. What it adds to the page has the class `stage`.
- `app.governs`, `app.mayor` (founder), `app.me.areas`, `app.granted(tiles)`; `app.server.film(id)`, `app.server.board(month)`.
- **Data maps**: a line in `src/core/life/overlays.js`, how it is drawn in `src/render/life/legends.js`, how it is told in `src/api/life/maps.js`. `tests/life-doors.test.js` wants all of them.
- **Handbook**: a page for each feature in `src/ui/life/words.js`, with the page of each window in `LIFE_TOPIC_OF`.
- Styles: `<feature>.css` beside the file, imported by it. Nobody writes in `styles.css`.
- Keys: every letter alone is taken by the game, so these use shift and are asked first: A `shift+KeyU` Quartieri; B `shift+KeyP` Vita politica; C `shift+KeyL` Linee; D `shift+KeyV` Film, `shift+KeyJ` Scendi in strada. The challenge has none. `shift+KeyG` is the gulf.
- Menu: Quartieri, Edifici storici, Linee and Film in `'La città'`; Vita politica in `'La gente e i numeri'`; Sfida del mese in `'La partita'`.

## 1.9 Drawing
`src/render/life/<feature>.js` exports `create(view)`, called when a town is drawn if the feature is ready; it gives an object with any of `update(dt, rig, st)`, `tiles(rects)`, `changed(slot)`, `other(slot)`, `trim()`, `dispose()`, `busy`, or null. `null` whenever there is nothing to draw is the rule: R5 counts frames.
- `view.buildings.lookOf = b => 0..31` (A only) puts five bits in the state of each house, from 32 up, for its shader; 0 is today's look.
- `view.setGuide({ look(dt, rig) })` holds the camera (D only); `setGuide(null)` gives it back where it was. While it is held nothing is composed from kept pictures.
- `src/render/life/film.js` has a scene of its own on the same canvas (`draws: true`).

## 1.10 What one feature reads of another
Only these, and each works with the other **absent or off**:

| Who reads | What | Without it |
|---|---|---|
| Elections <- districts | `state.districts.list` (`id`, `name`) and `world.district` for the areas | areas made by itself (4.2) |
| Elections, districts | `figures(sim, areaOf)` in `src/core/life/areas.js`: people, jobs, value, traffic, mood, why of each area. Built, only reads, owned by A; its answer does not change without telling B | |
| Heritage <- districts | `byId(state, n).rules.historic` in `guarded` | only `b.guard` |
| Lines <- traffic | `T.par`, `T.mask`, `T.board`, `T.lane`, `T.loc`, `T.at`, `T.weight`, `world.traffic`, `state.transport` | |
| Elections <- heritage, lines | nothing by name: only through the poll (`state.poll.issues`) and `game.world.buildings` | |
| Challenge <- everything | only `state` and budgets; a metric never needs a feature | |
| Film <- everything | `world.district`, `b.decay b.guard b.restored`, `lines.list[].{mode,color,route}`, `politics.past`, lines of the logbook without an actor | the record has a mark for each part, absent when it is absent |
| Street <- lines, heritage | `drawn(state, mode)`, `lines.list`, `b.guard`, `yearOf` | rides only trams, buses and trains that are drawn today |

# 2. Quartieri (A)

## 2.1 State
`districts: { next, list: [{ id, name, color, rules?, f? }] }`, up to 32. `color` is a number of a palette of 32 that A makes, so that two neighbours never have the same and each has a pattern too. `f` (figures, monthly): `tiles people jobs value mood traffic income expense why`.

## 2.2 Commands
- `create_district`: next free number, colour far from those of the neighbours if not given. Up to 32 («Hai già 32 quartieri: uniscine due»). Names are different, without looking at capitals. The tiles of another district pass to this one. Only land inside the border counts; sea is allowed. A district with no tiles is allowed.
- `paint_district`: rectangle or brush; `erase` writes 0 only on tiles of this district.
- `merge_districts`: tiles of `from` pass to `into`, which keeps name, colour and rules. `delete_district`: its tiles go to 0; rules end; nothing is knocked down; protection from the rule ends with it.
- `suggest_districts`: deterministic; only tiles without a district; seeds on the densest streets at least 12 tiles apart, grown over a cost where a street costs 1, open land 3, and crossing water, rail or highway 12 **[c]**; parts under 60 tiles join a neighbour. It never exceeds 32 in all. A dry run gives name, tiles and rectangle of each. Names come from a list of words of the game (places by the sea, hills, crafts) with a separate generator made from the seed of the city (`rng.js`), not from `sim.rng`.
- `set_district_rule`: ranges in the shape. A value equal to «as the city» is written as absent. An empty `rules` is taken away.
- `districts`: for each: id, name, colour, tiles, figures, rules, who has it, what the rules cost, five problems at most. Income and expense only for who may see the accounts.
- Drawing and rules are free of charge; yearly costs are below. Undo: all.

## 2.3 Rules and their effects
Each has something in favour and something against; the window says both before the choice, with the numbers of this district.

| Rule | Value | Effect | Price |
|---|---|---|---|
| `tax_r tax_c tax_i` | -5..5 points | `taxPoints`; `sproutRate` of that sector `1 - 0.06*p` **[c 0.03..0.10]**; the poll of the residents through `figures` | income |
| `height` | 1..5 | `maxLevel` for what grows, both densities; what is already higher stays | fewer homes and offices; with 1 or 2, `sproutRate` 0.9 **[c]** |
| `calm` | true | on streets of the district the expected traffic is `max(traffic, 140)` **[c 110..200]** for everybody, by `felt` (one array for all: who lives there pays it too, on the first and last tiles); pollution of those streets -10% | longer trips and more traffic around; 30 florins a year for each 10 streets **[c]** |
| `rentals` | 0..100 % | under 100: visitors x `1 - 0.5*(1-r)*share` of the homes of the city, pull R up to +0.03 **[c]** | tourism |
| `style` | one of 4 families written by A | the look of what grows **from now on**: a family is a few of the 8 `variant` a building has already, chosen in `growth.js` after the usual draw (the draw stays, so without the rule nothing moves; no new models); value +2 **[c 0..4]** where at least 60% of the houses have it | `sproutRate` 0.93 **[c]** |
| `quiet` | true | crime -6%, value of homes +3 **[c]** | shops: `taxC` people x 0.97; tourism -0.5% for each such district with shops, to -4% |
| `green` | 1..3 | pollution of its tiles -4% a level, value +1 a level **[c]** | 0.8 florins a year for each street tile and level **[c]**; `sproutRate` of offices and workshops -4% a level |
| `historic` | true | every building older than 40 years, or restored, is protected (section 3); the others are not | height limited to 3 around, upkeep of heritage |

- `guarded` of the skeleton protects **every** building of a historic district; A brings it to the row above, keeping it pure and cheap: it is asked for every plan.
- All costs go in the row `districts`. Rules act from the next task that reads them; nothing jumps on the day of the choice.
- `felt` costs one pass on the land a month and keeps its own array. It changes only what drivers expect: the traffic that is measured is the true one.

## 2.4 Figures
In `month`: `figures(sim, b => world.district[...] || -1)`, then `tiles`, `income` (its taxes, with the same formula as the budget) and `expense` (what its rules cost). A district without figures yet shows «dal mese prossimo», not zeros.

## 2.5 Interface
Window «Quartieri» (list, one district, rules with effect and price, figures, who has it); brush and rectangle through `app.hold`, with the sizes of the terrain brush; section in «Ispezione»; data map `districts` with border lines and pattern; names on the ground from afar, never over the names of signs. In «Chi si occupa di che cosa» and in the form of a key, at the marks `vita A`, choice of the districts and ceiling. A visitor sees the map, the names and the figures without money.

## 2.6 Acceptance
1. Draw, merge, delete, undo in the middle, growth on each side, save, page and visitor agree tile by tile.
2. 32 districts and no more; a hostile layer opens.
3. Each rule moves its figure in the declared direction over 3 years against the same city without, and costs what the window says (within 10%).
4. `calm` on a street that cuts through lowers its traffic by 20% or more and raises that around; total trips made within 2%.
5. A member with a district builds inside with every tool and not one tile outside (extend `tests/life-gate.test.js` with the real commands).
6. A month with 32 districts within the share of R5.

## 2.7 Measured
Town of 45,000 people, one district with a third of them, three years with and without the rule, average of the last year. Two runs of the same town differ by about 2% in people and up to 25% in the jobs of one district, so a smaller change is said as «not seen».

| Rule | Result | Numbers kept |
|---|---|---|
| taxes +5 / -5 | income of the district +54% / -64%, contentment -12% / +11% | `sproutRate` 0.06 a point |
| `height` 2 | people -11%, jobs -20% | 0.9 |
| `calm` | traffic on its streets -26%, their pollution -30%, traffic of the whole city -2.0%, around it +0.4% (not seen). At 170 it was -44% but the city lost 6% | **140**, cost 3 florins a street tile: said 636, paid 636 |
| `rentals` 0 | visitors -17%, demand for homes +6% | 0.5, 0.03 |
| `style` | no loss that can be seen; value +2 when 60% of the houses have it | 0.93 |
| `quiet` | crime -7.5%, value of homes +3.5% | 6%, +3 |
| `green` 3 | value of homes +2.3%, pollution -2.8% (expected more: the wind brings that of the others); said 509, paid 509 | 4%, +1, 0.8 |

- Two lots joined are a new building: over the height of the rule they are not joined. New data maps keep a part of what they were (0.45 to 0.6 of it), so each month adds only the part of the change that gives the declared one in the end.
- A month (61,000 people, 970 buildings, median of 16 runs, against the common ground at the same moment, noise 4%): 32 districts without rules **-0.1%**; eight ruled districts and an old town **+1.5%**; five to seven rules in each of the 32 districts and an old town in eight of them **+6.8%**, over the share of 4. The longest slice of the monthly count is 3 to 5 ms.
- `styled` and `streets` were added to the figures, `lifted` (day and number of buildings that lost protection) to the two slots.

# 3. Centro storico (A)

## 3.1 State
`heritage: { fund, f? }`, made at the first protection, rule `historic` or fund; `fund` 0..150, 100 at the start. `f`: `guarded restored neglected lost charm cost`. On buildings `decay`, `guard`, `restored`.
Old buildings are those of growth with at least 40 years **[c 30..60]**, and civic ones at least as old that A names in a list. Before the slot exists nothing gets old: `decay` is written from then on. A city that begins shows ages at once (they come from `builtDay`), decay from 0.

## 3.2 Decay
Once a month, for old buildings only: `decay += 0.12 * age_k * (1.6 - fund_k) * use_k`, in 0..100 **[c]**; `age_k` from 0.6 (40 years) to 1.4 (120); `fund_k` is what was really paid (0..1.5); `use_k` 2 when abandoned, 1.3 without water or light, 0.8 with value above 60. Above a fund of 100 it goes slowly down, never under 0. Without any fund a house of 60 years is neglected after about 20 years.
- `neglected`: decay 60 or more. Value around -4, crime +3 **[c]**; reason `heritage` in the poll, up to weight 0.25.
- At 100: one chance in 60 a month to be lost: collapse with rubble, news, `f.lost`. Protected ones too: it is what neglect costs.
- Restoring: `cost = 0.55 * price to build that surface today * (0.3 + decay/100)` **[c]**; decay 0, `restored` = today. The look lasts 10 years. A house with decay under 10 is refused («sta già bene»).

## 3.3 Protection
- Not replaced by growth, not merged, not cleared, refused to the pickaxe with the reason that is already in `commands.js`. Disasters and fire may still take it.
- Upkeep: `4 + 0.9 * tiles * age_k` florins a year for each **[c]**, times the fund, in the row `heritage`.
- Around a protected one (radius 3) `maxLevel` is 3 **[c]**; within a historic district as well. `charm` = sum over protected ones not neglected of `age_k * (restored ? 1.5 : 1)`, with diminishing returns for each 16x16 square.
- `visitors`: `v * (1 + min(0.25, charm/400))` **[c up to 0.30]**; `field('value')`: up to +8 within 4 tiles **[c 4..12]**.
- Protecting is free now and weighs each year. Taking away protection is allowed, and costs mood: reason `heritage` for 6 months.

## 3.4 Interface and look
Section «Età e cura» in «Ispezione» for every building (year, state, buttons); window «Edifici storici» (old ones by state, fund with its yearly price, what was lost); data map `heritage` (new, old, neglected, protected: by shape too). `lookOf`: bits 0-1 patina, 2 neglected, 3 restored, 4 protected. The shader darkens, stains, cleans, and marks protected ones with something that can be seen without colour (a lamp or a plate at the door). No new geometry for each house.

## 3.5 Acceptance
1. A protected house stands for 30 years in a district that rebuilds itself; the one beside it does not.
2. With a fund of 0 for 30 years houses are lost; with 100 none; with 150 decay goes down.
3. Restoring, undo, save in the middle, growth: same numbers.
4. Tourism and value in the declared ranges; a wholly protected town grows less than a free one: both windows say it.
5. Without the slot nothing of a building changes in 50 years (R1).
6. Drawing: same calls and time of a frame with every house old.

## 3.6 Measured
Two towns of 45,000 and 61,000 people whose houses are 44 to 60 years old, 12 to 33 years.

- `wear` is **0.19** instead of 0.12: with 0.12 a house of 60 years needed 30 years to be neglected, now 20. Fund 100: decay 0.15 a year. Fund 150: back to 0 and there. Above what is needed `use_k` divides, or a dark house would heal faster.
- Fund 0: first neglected at 18 years, half of them at 24, ten lost at 30 years, 34 at 33. Fund 100: none in 21 years.
- The decay of a building is written once a year, a twelfth of the town each month: same sum, a twelfth of the work.
- An old house nobody has protected costs 30% of the care (the owners do the rest). 600 old houses, none protected: 1,050 florins a year of 34,000; all protected: 3,000 to 4,200.
- A whole town protected: visitors +19 to +25% (`charm` 114 to 220, most 0.25), average value +1 to +4, balance worse by 3,500 a year. Where the land allows more it grows less: after high density was allowed everywhere, 8 years gave +3,900 people free and +300 protected. In a town that has nothing to rebuild the number of people does not change.
- The frame: same drawing calls (52) with every house old; 22.4 ms against 24.8 ms on a loaded machine, within the noise of 3 ms.

# 4. Elezioni (B)

## 4.1 State
`politics: { on, next, seq, programs?, term?, office?, binds?, runners?, promises?, groups?, questions?, polls?, past? }`, shapes in 1.2.
- `founded(game, { politics: true })` gives `{ on: true, next: totalDays + 1440, seq: 1 }`. The server passes it for new normal cities unless the page sends `politics: false`; never for scenarios, free money, challenges, the built demo. `Game.create` alone never does (scripts and tests stay as they are).
- `set_politics { on: true }` in an old city: first vote after 1440 days. Refused in a scenario and with free money. Off: `on` false, `office binds runners questions groups` go; `past` stays. On again: a new term of 1440 days.
- With `on` false every hook does nothing. With `programs` switched off B takes the programs out of `runners` in the same command.

## 4.2 Areas that vote
- With districts: each one where at least 20 people live, by its number, and area 0 for who lives outside, if they are at least 5%.
- With none (or a single one): areas by themselves: residents gathered in squares of 16 tiles **of names**, joined to 3..8 areas **[c]** by nearness, in a fixed order; called «Centro», «Nord», «Sud-est»... by position from the centre of the residents. Worked out again each month; numbers from 1000 up, so that they are never taken for districts.
- For each: `figures` of 1.10. `lean` of an area is `mood` corrected by: promises kept +4 each, broken -7 each; committees refused that live there -5; 3 a term for who has governed long **[c]**.
- Turnout: 50..85%, more where the mood is extreme. Votes of an area = people x turnout.

## 4.3 Candidates
- Who governs always stands (if a member: with `who`). Two or three rivals **[c]**, made 360 days before the vote from the two heaviest reasons of the city and of the worst area: `trait` is one of 8 characters written by B, `plan` 2 or 3 policies **that answer to those reasons** and that can be applied to this city (a law that exists in its year, a tax within the limits). Names come from a list of first names and surnames written for the game; no real person or party.
- Chance only from `sim.rng`, only in `verdict` and with the slot.
- `stand`: any member, once, until 30 days before the vote; `plan` 1..3, each checked: the law exists, the value is allowed, no two about the same thing. A program needs `programs`; its `who` is `k<key>`, `program: true`, and it is always marked as such in the page. `stand_down` until the same day.
- At most 6. Who leaves the city leaves the list.

## 4.4 Vote
In `verdict`, on the first month with `totalDays >= next` (it happens also with nobody watching, one vote at a time after a long absence).
- Each area gives to who governs a share `s = clamp(0.5 + (lean - 50)/60, 0.08, 0.92)` **[c]**; the rest is shared among the others by how much each plan answers to the reasons of the area. A member against another is judged by the same rule: his departments' reasons count half for him, against him if they are bad **[c]**.
- Most votes wins; a tie goes to who governs. The sum of the areas is the result: what is shown is exactly what was counted.
- If who governs is confirmed: `office` stays, `binds` of the vote end, promises are cleared. If a rival wins: `office = { name, until, rival: true }`, his `plan` becomes `binds` with `by: 'vote'`. If a member wins: `office = { id, name, until }` and his own plan binds him.
- `binds` are applied **at once** to the city (a tax above the maximum comes down) with the engine of the commands (`game.setTax` and so on, inside `game.decree`) and keep the city there until `until`; at most 3 of a vote, and with those of referendums at most 6 in force.
- `past` gets a row; a news and a line of the logbook without an actor; `next += 1440`. The return summary already lists news of who was away: the title must stand alone («Elezioni: vince ..., 54%. Vincola: ...»).
- Losing never ends the game. Approval goes to `(approval + 60) / 2`: some months to breathe.

## 4.5 Promises, committees, referendums, polls
- **Promises**: up to 3 open at a time, before the vote, on the metrics of `politics` (each with name, value of today, direction and what a serious promise is). Refused if already true or if the change is under 5%. Judged at the vote, or as broken when `due` passes. Dropping one costs half of a broken one.
- **Committees**: checked each month: a new incinerator, landfill, airport, highway, a demolition of protected or inhabited houses, a school closed, a rule of a district. At most 3 active, one a quarter for the same cause **[c]**. `signs` grows with the residents within reach who are touched. They ask for **one** thing that can be checked by the game (`ask`: a policy, a building that goes, a tool not used for a time). Yes and done before `until`: `met`, +lean there. Yes and not done: a broken promise. No, or silence: `refused`; with signatures above 8% of the residents it calls a referendum if `ask` is a policy.
- **Referendums**: at most 1 in 360 days called by who governs; vote after 60 days; not in the last 90 before a vote. Share of yes from the areas, by reasons and by what the policy costs them. Passed: a bind until the next vote. Failed: the opposite cannot be asked for a year, nothing is bound.
- **Polls**: from 360 days before the vote, monthly: mood, who leads and up to 5 reasons for each area, with an error of ±3 points drawn once. Without a poll the window says since when there will be one.

## 4.6 What is bound
`barred` answers for `set_tax`, `set_ordinance`, `set_funding` and `call_referendum` when `binds` says otherwise, with who decided it and until when: «Le tasse sulle case non possono superare il 8%: l'hanno deciso le elezioni, fino a gennaio 2031.» Anything on the right side of the limit is free. A limit on the tax of a sector holds for **every** key of that sector, and for `set_district_rule` `tax_*` too: the points of a district may not take anybody over it. `take_loan`, answers to petitions and `set_option` are never bound. A proposal already waiting is checked again when it is accepted.

## 4.7 Interface
Section at the founding («Vita politica», on, one sentence), window «Vita politica» (next vote, areas with reasons, candidates, promises, committees with a button that goes there, referendums, what is bound, the past), greyed controls in taxes and laws with the reason, evening of the vote (areas closing one after the other, from the true counts; can be skipped; without motion when asked), switch for the owner in «Calendario» (`settings`) and in the Comune window. At the marks `vita B`: who governs in «Chi si occupa di che cosa», ceilings through `app.governs`, model of a key. A visitor sees everything but ids.

## 4.8 Acceptance
1. A new normal city votes after exactly 4 years, also unwatched and in `advance`; the summary says it.
2. Same city, same commands: same vote. Save the day before, load, same vote.
3. The city that is governed well (`scripts/mayor.mjs`) is confirmed at least 7 times in 10; one left to itself loses at least 7 in 10 **[c]**.
4. Every reason shown is one of the real figures of the area; moving that figure moves the vote.
5. A bound policy is refused to page, HTTP, CLI and MCP, with the reason; it ends with the term.
6. Table 1.6, row by row, on a real server with two people and a program: seats, ceilings, proposals, removal of who governs, suspension, handover.
7. Hostile saves: an office without a term, binds of laws that do not exist: the city opens and the owner governs.

## 4.9 Measured [c]
`node scripts/politics_run.mjs --terms 3`, 10 towns, three votes each; how many times who governed was confirmed: well governed (`scripts/mayor.mjs`) 21 of 30 (first vote 10 of 10, second 8, third 3); left to itself 6 of 30 (3, 2, 1); harsh taxes 6 of 30 (5, 1, 0). The mayor of the script never answers a committee, which is what brings him down at the third vote. The values, `TUNE` in `politics-vote.js`: centre 58, slope 44, limits 0.08 and 0.92, promise kept +4, broken -7, taken back -3.5, committee met +6 and refused -4 where it lives, crowd 6, -2 for each term in office down to -6, a town hall that opens no work for a year -0.6 a month from then on down to -9, a referendum asked and passed +2.
Cost on a city of 17,000 with campaign and polls (R5): 1.6% of a month by profile; 1.8 to 3.6% as the difference between interleaved runs on a loaded machine.

# 5. Linee (C)

## 5.1 State
`lines: { seq, list: [{ id, mode, name, color, stops: [{ x, y, id, name?, f? }], route?, loop?, still?, fleet?, fare?, f? }], run? }`.
`route`: tiles in order from the first stop to the last, one way (with `loop`, back to the first). `still`: stopped by the player or because it cannot run. `fleet`: vehicles by band: `peak` (7-9, 17-19), `day`, `night` (22-5). `fare`: times the usual one (0..4, 1 if absent). `f`, written each month: `riders`, `income`, `cost` of the month that ended; `mean` riders a day, `cars` (riders who left one at home) and `load`, and on a stop `on off wait left`: running means of the last months, at most six (four for `load`), a month counted only if the line ran for more than a quarter of it; `n`: how many months are in the means, 0 when the line has just been changed (stops, loop, fleet, fare), which makes the old months weigh little from then on; `grown`: its first six months are over, and changing it does not make it young again; `why`: broken, full, or why few ride it. `run`: counts of the month in progress (`'<line>'` riders, `'<line>:<stop>a'` got on, `...b` got off; stop numbers in base 36 where needed).

## 5.2 Modes and ways
- `bus` on streets (not highway); a stop is a street tile. No depot needed for the first line; `t_bus` within 4 tiles of a stop gives it +50% room. `tram` on tram tracks. `metro` on tunnels; a stop is a metro station (`t_metro`) or a junction. Rail, ferry and bicycles stay as they are.
- `routeOf(game, mode, stops, loop)`: cheapest way through the stops in order on what is built and usable, fewest turns on a tie, deterministic; null if two stops cannot be joined, and `preview_line` says which two. Bridges and tunnels as in the traffic (axes).
- **A line is added to the usual service and takes nothing away.** The usual service (buses on the streets around a depot, trams on all tracks, metro between all stations) goes on everywhere at its pace and its price, whether there are lines or not: «Dove non passano linee resta il servizio di sempre». Each worker takes what is quicker. So no drawing can strip a neighbourhood of its service, a city is improved one piece at a time, and the last line taken off leaves the city as it was before the first. In the traffic the lines are layers of their own (9 bus, 10 tram, 11 metro) above the nine of always; they exist only while there are lines: `lay` puts them on `T.mask`, `T.board` and `T.link`, `lift` takes them off, `deepen` gives the arrays the room. The numbers of the choice are in 5.10.
- When a street or a station of a route goes, `month` (and the first `ways` after it) looks for the way again; if there is none the line does not run: only `f.why: 'broken'` is written, with an advice and a news, and `lines` answers `running: false`. A way round is computed and used but not written, so an undo of the demolition always brings back the line as it was drawn.

## 5.3 Passengers
- Trips are those of the model: nothing is invented. `rode` walks back `T.par` from `end`, finds the stretches on the layers of the lines and gives each to the line whose route covers it whole in that direction, or most of it (a tie: the one with the shortest wait, then the lowest number); stops are the first and the last of the stretch. `people` is how many the trip stands for. How full a line is comes from the people it **carried** (`run['<line>:t']`), not from those who got on at stops it shares with another; `run['<line>:c']` counts those who have a car and left it. A journey on both the usual service and a line is one ticket, and it is the line's only if the line carries it farther than anything else; the place on board is counted all the same.
- Pace on board, in units a tile: the usual service stops wherever somebody asks (bus 11, tram 7, metro 3, as always); a line keeps its timetable, stops included: `PACE` bus 7, tram 4, metro 2. This, and a wait under seven minutes, is what a line gives that the usual service does not have. A line with many stops close together pays for them when boarding (`slowOf`, 0 at one stop every six tiles).
- Vehicles: `turn = 2 * length / speed + 0.4 min a stop` (loop: once), speeds in tiles a minute bus 2.2, tram 2.6, metro 4.5. `wait = turn / (2 * vehicles)` in minutes. Room of a vehicle: 60, 130, 420.
- `load` = riders at the peak / room at the peak. Above 1, `left` counts who stays behind: they go back to the rest of the model from the next month, through a cost of boarding `slow + 10 * (wait - 7) + 60 * max(0, load - 0.9) + 13 * (fare - 1) + 9 * max(0, fare - 1)^2` units, kept between -50 and 850 (seven minutes are what the usual service is taken to make one wait), that C puts in the board of that stop with an array of his own read by the search (a single addition where the search already boards; see the note in 5.8).
- `fare` moves riders: as cost of boarding: measured elasticity in 5.10.
- Who lives at a stop is served: `field(sim, 'coverage')` raises `world.transit` within 4 tiles of a stop up to 200 (tracks give 190, a depot 210), less where one waits more than seven minutes. It only raises, never lowers.
- What the poll and the budget read (`state.transport.riders`, `shares`) goes on being counted by the traffic.

## 5.4 Money
- Income: riders x 0.055 x `fare` x laws is **already** in `inc.fares`: C corrects `income.fares` in `book` by the difference that comes from fares other than 1, and shows on each line its share. The sum of the lines plus the rest equals the row.
- Cost, row `lines`: each vehicle a year bus 14, tram 26, metro 70 at the peak, 45% of it by day and 25% by night, times the funding of transport. The network itself already pays in `transport`.
- Creating a line costs a vehicle each: half a year of its cost; undo gives it back. `edit_line` with more vehicles pays half a year of those added. Deleting gives nothing.

## 5.5 Commands
- `create_line`: 2..40 stops, all different; up to 40 lines; default name «Linea N», colour the most different from those in use, `fleet` for a wait under 8 minutes, at most 60 each. `edit_line` with `stops` works out the route again and keeps the ids of the stops that stay in place. `preview_line`: route, length, turn, wait, cost a year, what is expected of the line (`riders_expected` between `riders_low` and `riders_high`, `cars_left_home`, `load`, `income`, `verdict`) and, when they are few or too many, `why`; with `id` the line being changed does not compete with itself.
- What is expected is **tried**, not guessed (`lines-try.js`): a twin of the traffic with its own ways and prices, on which the lines are laid, and some hundreds of workers followed with the searches of the game (homes near the stops, positions half taken as in the middle of a month, with and without a car). Nothing is drawn by lot, nothing is written in the city: asking twice gives the same answer.
- `suggest_lines` (`plan` in `lines-plan.js`): 600 workers followed through the city of today; the places many of them go to or come from, eight tiles by eight, and the lines between them that would bring most people sooner than now for the vehicles they need; each next line for who has none yet. Then all together with the real searches: vehicles follow the people, the line with fewest riders a vehicle goes, until each of those left would be a good line even with three quarters of the people expected. At most `count` lines, often fewer; none, with the reason, when nobody would ride them. Stops 4..8 tiles apart; for the metro the stations that are there. For the first lines of a mode the same workers are followed with and without them: `advised: false` and a sentence with the numbers when nobody arrives a minute sooner and fewer than 35 in a hundred of the riders come from a car, because then the lines mostly carry, for money, who had a ride already. As a command it creates them in **one** step of undo.
- `lines` with `id` and `advice`: remedies tried one at a time on the line as it is (more or fewer vehicles, stops in between, a longer way, the usual fare), at most two, only those that make it better, each as a command ready to send with what it would bring; `delete` when nothing helps a line that is empty.
- `lines`: every line and stop with its figures and `why`: `few_homes`, `no_jobs`, `faster_by_car`, `long_wait`, `too_dear`, `doubled` (another line does the same), `short`, `far_stops`, `beside` (the usual trams run along it), `too_many` (vehicles), `broken`, `full`. Each has a sentence and what to do. `verdict` is the judgement of 5.7; `last_month` and `usual` (the means) are told apart.
- `ground` in `lines.js` already gives the gate every tile, old and new.

## 5.6 Drawing
`src/render/life/lines.js`: vehicles of the lines on their route with the colour of the line (`rides()` of the part gives them to the street, section 8), as many as the band of the hour asks (at most 160 seen, the nearest), stopping at stops; stops drawn; nothing without lines. The usual buses and trams go on being drawn too, as they go on running. Underground, metro lines are seen in the view of the underground.

## 5.7 Interface
Window «Linee» (list with load and wait; one line; drawing on the map stop by stop with `app.hold`, stops that can be moved, by finger and by keyboard); «Mappa delle linee», a drawing with angles of 45 degrees made by the game, that never covers a name with another, readable in black and white (line number or letter at the ends), as an image to save; data map `lines` (riders per stop); stop in «Ispezione». A visitor sees everything but money.
- **One judgement** (`lines-judge.js`) for the window, the inspection, the commands, the problems and the council, from the means: `broken still idle new changed full empty thin good`. `empty`: fewer than 6 riders a stop, or vehicles less than 30% full at the peak while the city pays more than 0.40 florins a year a rider; `thin`: as full as that, and more than 0.15 (metro 0.22). It says the riders against the places, the reason, the cure, how much of the cost the tickets cover and how many cars stay at home. That a good line loses money is said to be normal, with the numbers; of an empty one it is said that it is not worth it.
- **A young line** (its first six months, `f.grown` absent) says so beside the judgement, in the window and in `young_text`: it starts slowly, usually with four fifths of the people expected, and grows; and an empty one is not condemned yet, unless it would be nearly empty with three times the people too (no line measured grew more than that): that one is told at once.
- Riders are shown as the mean, rounded to what the model can know, with the last month beside it; what is expected is shown as a range.

## 5.8 Limits
40 lines, 40 stops, 6000 tiles a route, **24000 tiles in all the routes** (refused above; also a hostile save, in `check`). `ways` and `rode` have no allocation for each trip. In `search()` the layers of the lines are met only at a stop or on board of a line; on board, the way to the next stop is followed in one go. Any change there: measure with `scripts/sim_perf.mjs`, and R1 prints must not move.

## 5.9 Acceptance
1. No line: byte for byte as before. First line: the usual service is the same on every tile and no journey costs more than before; deleting it: as before.
2. A line on the busiest street of the demo city takes riders within a month; one in the empty country says `few_homes`.
3. Riders of the lines are part of the riders of the mode; a journey is one ticket; income adds up to the row.
4. More vehicles: less wait, more riders, more cost. Overcrowding is seen, and people go elsewhere.
5. Cut the street: `broken`; put it back: it runs.
6. Growth on every side, undo of create and edit, save in the middle of the month: same figures at the end of the month.
7. Who has a district may draw a line, the first one too, only if route and stops are all inside.
8. A month with up to 4 lines within the share of R5, met; with 40 lines 7-13% (5.10, Cost). Accepted: 40 is the ceiling, not the habit, and lines that make the city worse would be a dearer fault. A frame with 160 vehicles within 0.5 ms.

## 5.10 Measured
**Was a line worth drawing?** `scripts/lines_worth.mjs`: the same city without lines and with those of `suggest_lines` (at most 4), 18 months after two of settling, mean of two runs, difference from no lines. First: the first version of the lines. Alone: lines with the pace of the timetable, proposals tried with the real searches, but the first line of a mode still took the usual service off the whole city. Now: lines are added to the usual service (5.2).

| City (year, people), buses | cars, points | public transport, points | commute, minutes | mood | accounts a year | tickets of the cost |
|---|---|---|---|---|---|---|
| | first → alone → **now** | alone → now | first → alone → **now** | alone → now | alone → now | now |
| demo small (2015, 17.000), 3 lines | 0.0 → -11.2 → **-12.1** | +11.5 → +12.7 | +0.1 → -1.9 → **-1.7** | +0.3 → +0.7 | -72 → -168 | 48-64% |
| demo medium (2015, 60.000), 2 lines | +3.8 → -4.7 → **-4.8** | +5.1 → +5.9 | +0.8 → -0.7 → **-1.0** | -0.3 → +0.1 | +137 → +207 | 84-123% |
| small 1908 (1950, 41.000), 4 | +11.3 → -17.8 → **-22.5** | +23.6 → +30.6 | +1.8 → -6.7 → **-6.8** | +2.6 → +3.6 | +307 → +527 | 47-95% |
| small 1908 (2010, 38.000), 4 | +7.3 → -16.4 → **-17.1** | +19.5 → +20.0 | +2.0 → -5.1 → **-4.9** | +1.6 → +1.2 | +583 → +69 | 47-96% |
| small lampare (1980, 19.000), 2 | +4.8 → -11.7 → **-15.4** | +13.2 → +17.5 | +0.4 → -3.2 → **-3.7** | +2.2 → +2.7 | -35 → +32 | 40-57% |
| medium lampare (1980, 119.000), 4 | +23.4 → +4.2 → **-10.3** | -8.2 → +11.1 | +5.0 → +0.5 → **-2.9** | -0.9 → +2.0 | -1582 → -762 | 55-111% |
| large litoranea (2010, 134.000), 4 | +18.9 → +13.6 → **-1.7** | -19.6 → +1.8 | +4.5 → +3.4 → **-0.1** | -3.0 → +0.2 | -1711 → -642 | 37-72% |
| trams, demo medium, 3 lines | +9.0 → +3.4 → **-0.9** | -3.5 → +2.1 | alone +0.7 → **-0.4** | -1.2 → -0.1 | -708 → -535 | 45-78% |
| trams, demo small, 2 lines | alone +2.4 → **-1.2** | -2.8 → +1.1 | alone -0.3 → **-1.3** | 0.0 → +0.2 | -248 → -227 | 19-56% |

- **No city is worse off for having drawn lines**, in cars or in minutes, the two of more than 100.000 people included. In large litoranea four lines change little (-1.7 points is near what two runs differ by): there the usual buses carry a lot already. More lines do more: with seven, all the game proposes there, -6.5 points and -1.3 minutes for 320 florins a year; in medium lampare nine lines give -19.8 points of cars and -5.7 minutes, for 1230 florins a year.
- In the five other cities there are no tracks long enough for a line of trams. In demo small the game now proposes none; the row gives the two it proposed before.
- **Three rules were tried** on the same lines, those of the old proposal, the same months. *Alone*: as above. *Reach*: within four tiles of a stop nobody gets on the usual service of that mode any more, elsewhere it stays. *Added*: the usual service stays everywhere. A fourth, where within the reach of a line the usual service stops only at the stops of the line, left fewer cars than *reach* in the two large cities and more in the others. *Added* left the fewest cars in every city, and no other rule was quicker in any.

| Same lines, cars in points and commute in minutes | alone | reach | added |
|---|---|---|---|
| large litoranea, 4 bus lines | +13.6, +3.4 | +2.1, +0.8 | **-2.5, -0.6** |
| medium lampare 1980, 4 | +4.2, +0.5 | -6.1, -2.2 | **-9.9, -3.0** |
| small 1908 1950, 4 | -17.8, -6.7 | -21.1, -6.7 | **-22.1, -7.6** |
| small 1908 2010, 4 | -16.4, -5.1 | -17.6, -5.1 | **-18.8, -5.5** |
| demo medium, 3 | -4.7, -0.7 | -5.3, -0.9 | **-5.6, -1.3** |
| demo medium, 3 tram lines | +3.4, +0.7 | +1.9, -0.2 | **-0.8, -0.4** |
| demo small, 2 tram lines | +2.4, -0.3 | +1.9, +0.1 | **-1.2, -1.3** |

- *Reach* fails where the usual service is good: whoever lives beside a stop and goes somewhere the line does not go loses the bus he had, and takes the car. So a line takes over by being quicker, never by forbidding.
- The accounts include the taxes of who comes to live there, the fares and the vehicles. They swing by a few hundred florins between runs. In the large cities lines cost money: that is said before they are made.
- Prices of the vehicles are as they were (bus 14, tram 26, metro 70). Tickets alone rarely pay a line; that is said in the window.
- `PACE` of buses was chosen by trying 7 and 6 with a usual wait of 6, 7, 8 and 9 minutes. 6, and 8 minutes, gave more riders than vehicles could hold in every city; 11, the pace of the usual service, is what made lines useless. The metro lines had the pace of the usual metro (3), and were useless once added to it: at 2 one is proposed in demo large.

**What is expected against what comes.** 53 bus lines proposed in the seven cities above and in seven others (small 1908 in 1970, medium lampare in 1950 and 2010, large litoranea in 1980, demo large 42, demo medium 7 in 1990, demo small 5 in 1960), at most five a city: the mean of the first six months is inside the range for 49 of them, that of 18 months for 48. In all about 83 in a hundred of the people expected came.
**A new line starts slowly**: the median line has 78% of what was expected in its first month, 83% over the first six, 88% in the second year; 34 of the 53 are under the figure in the first half year, and 30 are higher in the second year than in the first months. (Before, with the usual service gone, the median of the first six months was 77%.) The window says it while a line is young (5.7). The range is wide on purpose (about 0.5 to 1.6 times the figure): each trip of the model stands for 36 to 110 people, and a good line makes people move along it.

**Vehicles and fares**, riders a day of all the proposed lines, mean of six months.
- Vehicles x0.5, x1, x2, x4: bus, small 1908 in 2010, 4958, 7552, 9021, 9301; bus, medium lampare in 2010, 16613, 19971, 20790, 20791; tram, demo medium, 1185, 4407, 7116, 7116. With half the vehicles people go back to the usual service or to the car; beyond twice as many hardly anybody else comes.
- Fare 0, 0.5, 1, 1.5, 2, 3, 4: bus, small 1908, 8345, 7893, 7552, 6912, 5962, 3488, 1455; bus, medium lampare in 2010, 20790, 20474, 19971, 19368, 17581, 11116, 4357; tram, demo medium, 5019, 4581, 4407, 3332, 2323, 572, 104. Elasticity from 1 to 2: -0.34, -0.18, -0.92. The income is highest at about twice the usual fare for buses and one and a half for trams: beyond that, who has the usual service beside takes it.

**Small lines swing** from one month to the next by up to three times (few trips each worth tens of people, and streets that fill and empty): shown is the mean of up to six months.

**Cost.** A month with bus lines against the same city without: twelve months done six times over, for each month the least processor time of the six, which takes away part of what other programs do on the machine. *Alone*: the usual service gave way to the lines. *Added*: now.

| City (people) | 4 lines, alone | 4 lines, added | 40 lines, alone | 40 lines, added |
|---|---|---|---|---|
| small 1908, 1950 (42.000) | | | +12.0% | +12.3% |
| small 1908, 2010 (40.000) | -3.2% | +1.2% | +2.0% | +6.6% |
| medium lampare, 2010 (138.000) | -10.0% | +1.4% | -2.2% | +13.1% |
| large litoranea, 2010 (133.000) | -0.7% | +5.1% | -4.9% | +10.6% |

- **The added service costs more than the old rule**: the searches have the usual buses and the lines both to look at, where before the first line took the usual ones away and made the search shorter. With 4 lines a month is 1 to 5% longer than without; with 40, the most there can be, 7 to 13%, over the share of R5 (6%). A city without lines costs what it did. Two rounds of the same measure differ by up to five points: the machine had a load of 40 to 70 on 12 cores.
- What keeps it down: the layers of the lines exist only while there are lines; in `search()` they are met only at a stop or on board; on board the way to the next stop is followed in one go; the ticket of a journey is told by sets of bits. Tried without gain: tiles laid out by layer, a packed queue, a bit for the places where one gets on.
- The places of the ways are read from flat lists by tile of the working land (`T.chains`, stamped with `T.told`, so that nothing is wiped at each graph). The reason of a line is looked for only when it is doing badly, and stops counting homes at the number that is enough.
- Asking what a line would carry: 20 to 130 ms; the remedies for one line: 30 to 400 ms; `suggest_lines`: 0.3 to 1.6 s of processor on a busy machine (0.1 to 0.8 before), on the thread of the city that asks. The answer is kept until something changes: who says yes gets the lines that were shown, without a second work. A page that asked for too much waits the time the server names and asks again (`patient`, `insist` in `lines-draw.js`).
- A frame with 160 vehicles: 0.4 to 0.5 ms at the median in four runs, on a machine with a load of 32 on 12 cores; the mean was about 1.1 ms there, and has not been measured on a quiet machine.

# 6. Sfida del mese (B)

## 6.1 What a month asks
`challengeOf('YYYY-MM')` is a pure function: the month and `VERSION` make the seed of a generator of chance of its own (`rng.js`), and from it `{ month, version, options, problem, goal, term, title, text }`. `options` are those of `Game.create`: seed, size (small or medium), year, difficulty, terrain, empty or not. At least 8 kinds of `problem`, each a real state of the city built by the engine in `challengeOf` terms (debt, dirty air, an island, no neighbours, old age...), no two months in a row with the same. `goal` is one metric with a threshold; `term` 8..15 years in days (2880..5400).
Before a challenge is published by the code it must be possible: a script of B plays 24 months ahead with `scripts/mayor.mjs` and fails if a goal is met at the start or by nobody.
`VERSION` goes up when any of this changes, or when the simulation changes numbers. Results of different versions are not listed together.

## 6.2 The city
- `Game.create({ challenge: month, late, attempt, name?, mayor? })`; `begun(def, …)` gives the slot. Founding: `POST region/city { challenge: 'YYYY-MM' }`: `late` and `attempt` are written by the server, whatever the page says. A month to come is refused.
- `running(state)`: from the first day passed. The server refuses versions, restore, gulf, free money; export is allowed, and an import loses the challenge.
- `barred`: `trigger_disaster`, `region_*`, `set_option disasters`, `land`, `set_politics`. Loans are allowed: they weigh in the score. Undo is that of always (30 days, own steps). Elections are off.
- After the end (`done`) the city can be played on; the score does not move.

## 6.3 Score
`score = 1000 * goal_k + years left * 40 + quality`, in whole points **[c]**. `goal_k` 0..1 is the way made from the start to the threshold, **as an average of the last 12 months**, so that a rush of the last day gives nothing. `quality` 0..300 from the averages over the whole term of approval, solvency (funds less debts, no reward above a year of income) and people without services. Nothing that can be sold, delayed, or demolished and rebuilt gives points; money does not count beyond the ceiling. `marks` keeps the sums it needs (closed). The goal must hold for 6 months in a row: then `done`, won. At the end of the term: `done`, not won, with its score.
B proves it with 5 ways to cheat (loan at the end, selling everything, zones emptied, pausing funds, protest vote) that do not beat the honest mayor.

## 6.4 Board and code
- `sfide.json` (`server/challenge.mjs`, built): rows, attempts by owner. `GET region/challenge?month=` for who is in. The row arrives by itself when `done` appears; one for each city.
- `people`, `programs` or `mixed` is counted from the logbook: who gave commands that changed the city. The name of the model is what the owner of the key has written, and the page says so («dichiarato da ...»).
- Attempts are shown beside each result. Late results are marked and listed apart.
- `codeOf(result)`: a line of text `PG1-...` with month, version, score, won, days, who, model, attempt and a check of 32 bits (against mistakes, not against liars: the page says it), and a text in Italian to copy with it. `readCode(text)` gives it back or null; never evaluated, at most 400 characters. Nothing is sent anywhere.
- For programs: `GET /api/challenge` at the mark `vita B` in `server/agents.mjs`, and the same in the CLI (`poggiomare challenge`).

## 6.5 Several models on the same challenge
`scripts/challenge_run.mjs` (B): given a server and a list of `{ name, command }`, for each founds the same challenge, makes a key with its `model`, starts the program with the address and the key in its environment, waits, and prints the table (score, won, days, commands, refusals, time). It calls no model by itself and knows no key of a provider. A page in `docs/llm.md` explains it, with fair play (same attempts, same mode, ceiling).

## 6.6 Interface
On the title page «Sfida del mese» (title, problem, days left in the month, best of the server, mine); page of the challenge with goal, term, rules, past months; in the city a strip with goal, time and score of now, and window «Sfida» with how it is worked out; at the end the result with code and text to copy. No timer that hurries, no reminder.

## 6.7 Acceptance
1. Same month, two machines: same print of the city. 48 months: different maps, all opened, no problem twice in a row.
2. No door around the rules: versions, import, gulf, options, scenario, another city with the same code.
3. The five cheats of 6.3. 4. Save in any day: same score at the end.
5. A person and a program in the same city: `mixed`. 6. The script of 6.5 with two scripted players, on a real server.
7. The board after a crash in the middle of a write.

## 6.8 Measured [c]
`node scripts/challenge_months.mjs 2027-01 24 --full`: 24 months out of 24 are won by `scripts/mayor.mjs` with the options of `how`, none by a town left to itself. Who wins ends with 1,201 to 1,555 points (years 3.1 to 9.2), who does nothing with 104 to 323. Points: way 1000, year 40, approval 120, solvency 90, services 90; the goal holds 6 months; mean of 12. Added to the contract: `need`, the inhabitants below which the way counts in proportion (an emptied town has no smoke and no crime), and a win makes the way whole.
Simple programs on December 2026 through `scripts/challenge_run.mjs`: who follows `problems` 1,407, the same with new blocks 1,386, idle 166. Cost of the slot: at most 1% of a month, within the noise.

# 7. Film della città (D)

## 7.1 Record
- Written by the thread of the city, between two days, once a month: `record(game, last, headlines)`, a generator that yields every 4000 tiles and gives `{ bytes, whole, last } | null`. `last` is the memory of the one before (at most 2 bytes for each tile of the land); undefined after an opening: then a **whole picture**, `picture(game)`.
- In a record: total day, year and month, population, funds are **not** there (a visitor sees the film), headlines (up to 3, 60 characters, only lines without an actor), and what has changed: class of each tile (none, trees, water, street, highway, rail, tram, zones by kind, building by kind) with height of the building in 4 bits, layer of districts if there is, routes of lines when they change, state old or restored in a bit. Tiles by **name**, so that growth of the land needs nothing; heights of the ground only in whole pictures and where they change.
- `src/core/life/film.js` codes by runs, in plain bytes, and imports nothing of Node. Squeezing is of `server/film.mjs`: `append` may pass the bytes through `node:zlib` (`deflateRaw`) before writing them, and the page opens each record with `DecompressionStream('deflate-raw')` before `reel`.
- Targets: the month of a medium city 300 B..3 kB, a whole picture of 1024x1024 under 200 kB, 100 years of a normal city under 2 MB.
- The recorder only reads and never draws from `sim.rng`. A record that fails costs a month of film.

## 7.2 File
`cities/<id>/film.reel` (`server/film.mjs`, built): bytes with day, mark and check; a torn tail is cut at opening; a city that goes back films again from there; above 2 MB `thin(frames, most)` decides: the last 5 years by the month, up to 25 by the quarter, older by the year **[c]**, joining changes so that the picture stays exact, first always whole. If it fails the oldest go. `DELETE` of the city takes it away.
- `POST region/city/<id>/film { on }`, the owner. Off throws it away (the page asks first).
- `GET region/city/<id>/film`: who may look at the city. 404 `empty`.
- Export and import (mark `vita D` in `server/cities.mjs`): the envelope `poggiomare-city` may have `film`, base64, only if asked; at import only through `Films.bring`, which keeps good records, within the limits of the import. An old page that knows nothing of it imports the city all the same.

## 7.3 Replay
`reel(frames)` gives `{ from, to, duration, seek(day), at }`: goes to any day in under 60 ms with whole pictures kept in memory each 5 years or so. A record that cannot be read is skipped up to the next whole picture. The bytes come from a file: every length is checked.
`src/render/life/film.js`: scene of its own, one instanced block for each tile with colour by class and height, ground, water, day light that turns, camera that goes around by itself or by hand. Blocks rise and fall in 0.4 s; with reduced motion they change at once and the camera is still. 60 frames a second on the desktop of reference, 30 on a phone, at 512x512.
Player: play, stop, bar with years, speed (a year in 0.5, 1, 2, 4 seconds), date, people, headlines, music on or off, format 16:9, 1:1, 9:16, export with `MediaRecorder` where there is (otherwise it says so and offers an image), progress and stop. Nothing leaves the browser but the file for who asked for it.

## 7.4 Interface and acceptance
Entry «Film della città» (for a visitor, who has no «Registri», a button in «Ispezione»), switch in «Calendario», an offer at the end of a term or a challenge is allowed, at most once.
1. 100 years, reopened 20 times, land grown on each side: the last frame of the film equals the picture of the city, tile by tile.
2. Kill the server in a write: at most a month is lost. 3. Under 2 MB with 300 years. 4. A month within the share of R5, no turn longer than 8 ms.
5. A visitor finds no money and no id; of names only those in the headlines, as the page already shows them to him (who won a vote is public). 6. Export and import, with and without. 7. Hostile bytes: no loop, no memory above 64 MB.
8. Export in the three formats, opened by a player.

# 8. Scendere in strada (D)
Changes nothing in the city: no slot, no command, `ready` in `src/ui/life/walk.js`.
- **In**: from «Ispezione» («Scendi qui»), from the menu, `shift+KeyJ`: to the nearest street, square or shore within 12 tiles; otherwise it says why not. A house is reached from its street, a park or a square is entered; of the places at hand the one with the best view is taken (`outlook` in `walk.js`): nothing close ahead, a long street, no wall at the elbow. **Out**: Escape, a button always in sight, or a pinch out: the same view, the same place.
- **Eye**: 1.65 m over `surfaceY`, stairs and slopes followed; stops at buildings, walls and water with a body of 0.3 m, slides along them. Towards a wall the step gets shorter and ends a metre and a half away, unless one can pass straight on (`apart`); posts and low things do not count. Unit: one tile is about 20 m. Walk 1.5 m/s of the game x 4 **[c]**, run x2.2. WASD or arrows, mouse drag or Q/E to turn; on touch a stick for the left thumb and drag on the right. No motion that the person has not asked for; bobbing off, and never with reduced motion.
- **Riding**: buses, trams, trains, ferries and cars that are drawn, from `rides()` of `view.traffic` (built, in `render/traffic.js`) and of `view.life.part('lines')` (C, same records with `line`): `{ key, kind: 'car' | 'bus' | 'tram' | 'train' | 'ferry', x, y, z, yaw, still }`, where `key` is the same object from one picture to the next. D reads nothing else of the traffic: a button when one is near, a seat inside, off at the next stop or whenever it stops. When there is none it is not offered. No vehicle is added for this.
- **Near**: kerbs, lamps, doors, shop windows, trees and benches within 40 tiles **[c]**, made in slices under 3 ms, taken away afterwards; three levels by `quality.js`, going down by themselves under 28 frames a second. The usual view after leaving has the same memory and calls as before entering (measured).
- **Walls from a step away**: the usual shader paints windows on flat walls; near the eye the same windows get relief, a room behind the glass worked out in the shader (`walk-rooms.js`: four corners each, no picture), doors, awnings with a name, signs with invented names (`walk-names.js`, one sheet of letters), corner stones, crates (`walk-fronts.js`). Everything is found again in the shape of the model or in what `modern/place.js` hangs on it, so nothing has to be told twice. It is only for `Dress`: the material of the town is not changed, and `graft` throws in the tests when that shader moves away from under it.
- **Who is there**: a tap on a person or a house opens a card: house from `building`, person invented from the figures of that house (age, work, how he goes there, what he thinks: a reason of the poll). No name of the players; who visits a city reads no money on the card of a house. It is always the same person for the same place and month.
- **Sound**: `src/audio/street.js`: steps by ground, traffic, sea, birds, bells, rain; through the present mixer and its volumes.
- Weather, hour and lights are those of the city, which goes on. The land that grows or a street that goes under the feet moves the walker to the nearest way.
- Text of the controls at the first time, readable at 200%; keyboard alone is enough.

Acceptance: 1. in and out 50 times without a leak; 2. ten minutes of random walk never inside a wall or under the ground, on the demo and on a coast with stairs; 3. 60 frames on the desktop, 30 on the phone of reference; 4. a whole ride; 5. keyboard only and touch only; 6. visitor in another city; 7. growth of the land and a new picture (`replaced`) while walking.

# 9. Who touches what
Each works in his own worktree from the commit of the common ground. **New files** are of who makes them. **Files of the skeleton** in the first table belong to one builder. A **shared file** may be changed only at the places named here; anything else is asked to the coordinator, or done in a commit of its own, small and named in the report.

| | A | B | C | D |
|---|---|---|---|---|
| core | `life/districts.js`, `life/heritage.js`, `life/areas.js` | `life/politics.js`, `life/challenge.js` | `life/lines.js` | `life/film.js` |
| commands | `api/life/districts.js`, `heritage.js` | `api/life/politics.js`, `challenge.js` | `api/life/lines.js` | none |
| page | `ui/life/districts.js`, `heritage.js` | `ui/life/politics.js`, `challenge.js` | `ui/life/lines.js` | `ui/life/film.js`, `walk.js` |
| drawing | `render/life/districts.js`, `heritage.js` | none | `render/life/lines.js`, `render/traffic.js` | `render/life/film.js`, `walk.js` |
| server | none | `server/challenge.mjs` | none | `server/film.mjs` |
| other | `render/buildings.js` and `materials.js` (only the bits of `lookOf`), `core/sim/growth.js` (only style) | `scripts/challenge_run.mjs`, `docs/llm.md`, `bin/` for the challenge | `core/sim/traffic.js` (only the cost of boarding) | `audio/street.js` |
| tests | `tests/districts*.test.js`, `heritage*.test.js` | `tests/politics*.test.js`, `challenge*.test.js` | `tests/lines*.test.js` | `tests/film*.test.js`, `walk*.test.js` |

New files that are needed go beside these with the name of the feature first (`districts-suggest.js`, `film-codec.js`), styles too (`src/ui/life/lines.css`).

| Shared file | Place | Who |
|---|---|---|
| `src/core/life/shapes.js` | the part under one's own line of comment | A, B, C |
| `src/core/life/index.js` | nobody: hooks and engine are closed. A new kind of question is asked to the coordinator. `LIFE_ISSUES`, `LIFE_LINES` already have the rows | |
| `src/core/life/overlays.js`, `src/api/life/maps.js`, `src/render/life/legends.js` | under `// A`, `// C` | A, C |
| `src/ui/life/words.js` | under `// A`, `// B`, `// C`, `// D` | all |
| `src/ui/council/window.js` | `vita A`, `vita B` | A, B |
| `src/ui/council/keys.js` | `vita A`, `vita B` | A, B |
| `src/audio/audio.js` | `vita B`, `vita D` | B, D |
| `server/agents.mjs` | `vita B` | B |
| `server/cities.mjs`, `server/import-worker.mjs` | `vita D`, and the envelope of the import | D |
| `src/api/problems.js`, `src/core/advisors.js` | under `vita A`, `vita B`, `vita C`: one line that calls a function of one's own file | A, B, C |
| `src/ui/icons.js` | under `vita A`..`vita D`, name beginning with the feature | all |
| `src/api/hints.js` | under `vita A`, `vita B`, `vita C` | A, B, C |
| `tests/life*.test.js` | nobody: they stay true as they are when a feature is switched on. New tests go in one's own files | |
| `tests/life-cases/<feature>.js` | the proof of each command of the feature, wanted by `tests/api-commands.test.js` as soon as it is ready | the owner of the feature |
| `docs/API.md` | made by `node scripts/api_docs.mjs`. **Not committed by builders**: the coordinator makes it at the merge. Its test (`tests/api-commands.test.js`, the only one) is therefore red in the worktree of a builder whose commands are on: make the file, run the test, put the old one back | |
| `SPEC.md`, `README.md`, `docs/VITA.md` | the coordinator at the merge; a builder writes in his report what should change | |

Order of merging: A, C, B, D. Before giving back: whole suite (only `docs/API.md` may be red), `npm run build`, own checks of R5 with numbers in the report, pictures at 1440 and 360 px of each window (not committed).
