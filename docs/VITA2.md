# Vita della città, second group: the common ground

Six systems share one city: **E** `wear` (Manutenzione), **F** `times` (Tempi che cambiano), **G** `margins` (Casa e cura), **H** `legality` (Regole e controlli), **I** `country` (Campagna e feste), **J** `vocation` (Vocazione). What each does is in `docs/vita/E..J`; how they agree is in `docs/vita/INSIEME.md`, which wins. This file says what is already built and how to use it. Rules R1-R6 are those of `VITA.md`: a city without them is byte for byte the city of before.

Finished here: slots, desk, switches, ceilings, hooks, the window «La cura della città», the layer of the fields, commands `matters`, `answer_matter`, `set_life`. The six systems started from here as empty stubs with their real signatures and `ready = false`; today all six are built and `ready`. While it is false a system is in no list, no page and no command.

## 1. Start
1. Write your file `src/core/life/<slot>.js`: the head of the stub says what each export is. A hook you do not need can be removed; `ready, commands, begin, end, leaving, kinds, summary, check` stay.
2. The shape of your slot is in `shapes.js`, already bounded. What a person decides is needed, what the simulation writes is optional: read it with `?.` and `??`. New fields are asked to the coordinator.
3. Turn `ready` on in the last commit. From then on: the founding page offers it, `set_life` takes it, `tests/desk.test.js` tries all 64 combinations with stand-ins, and `tests/life.test.js` breaks its slot in a thousand ways.
4. Give a case to each command in `tests/life-cases/<slot>.js`.

**Traps**
- Never `sim.rng`: your generator is the `rng` of your slot. News go through `desk.news(sim, type, data, tone)`, because the paper draws its words with `sim.rng`.
- Never write `sim.fx`, `sim.goodwill`, `state.offers`. Use `effects`, `desk.thank`, `desk.put`.
- `dark(...)` in a shape: in the save and nowhere else. Do not copy such a figure into an open one, a text, an event or an error.
- Tiles in a slot are `spot()` or `path()`, so they are renamed with the land. Squares are keyed by `SQUARE` (name divided by the side), never by place.
- A file that imports `index.js` or `desk.js` is evaluated around them: do not call them at the top level of your file.
- Fields of a slot are saved in the order of the shape; names of a `dict` in the order in which they were written. Write them in a fixed order.

## 2. The desk (`core/life/desk.js`, finished)
One open question for the whole city. `desk.put(sim, { kind, at?, data?, note?, urgency? })` gives false and keeps nothing when the kind is open, waiting or resting, when the queue is full of better things, and for urgency 1 and 2 in the first 24 months of the city or of the system. Ask again another month: do not remember that you asked.

`data` is at most 8 whole numbers, `note` 80 letters. Everybody reads them on his page, except for the two private kinds: put there nothing that is dark. A place goes in `at`, never in `data`: only `at` is renamed when the land grows. A building is its number, and `valid` looks whether it is there.

Kinds are in `desk-kinds.js`: name, system, urgency, years of rest, department. Correct your own rows only. In your file:

```js
export const kinds = { drains: {
  card: (game, m) => ({ title, text, def: 'leave', choices: [{ id, label, price, yearly, then, allowed, why }] }),   // pure, asked many times a day; at most 4 choices, label within 60 letters
  answer: (sim, m, choice, { byDefault }) => { /* writes your slot */ },   // may return a sentence: refused, nothing is paid; or { rest: years }
  valid: (sim, m) => true,                                                  // false: it goes away without a word. Asked before every `card` and `dept`: say here that the building is still there
  needs: ['at', 'cost'],                                                    // what `card` and `answer` read: 'at', 'note' or a name of `data`
  dept: (game, m) => 'strade',                                              // only when the table says null
} };
```
The desk charges `price` to the row of the system, **not** you; `yearly` is only told, your `book` makes it true. The default (`def`) never costs money that was not in the budget, never pulls anything down. After an answer, and after a default, the desk calls `changed(game, slot)`.

**`put` throws** (a mistake of yours, to be seen in your tests) when: something in `needs` is missing; a figure does not fit; the card has no title, no text or more than four choices; two choices have the same `id`; a price is negative or not a number; the default is missing, not allowed or not free. So write your slot first, if the card reads it, and then ask.

**Limits you do not have to keep yourself.** Any kind rests a month at least, also with 0 years in the table or when its subject has gone. No more than 12 cards in 360 days, urgent ones included: the one over waits its days and closes with its default. A private question can be answered, never proposed, not even by a key of the mayor that may only propose.

| Also | |
|---|---|
| `desk.lean(sim)` | «In economia»: work as the cheapest setting; do not change what was chosen |
| `desk.free(sim)` / `desk.calm(sim)` | room for a proposal / no urgent question, a blow may come (F) |
| `desk.since(sim, slot)` | days since the system asked something (J wants 180, I 240) |
| `desk.asCard(sim, make)` | for what asks outside the desk: `make()` runs only if there is room, and counts as a card |
| `desk.thank(sim, v)` | goodwill, held between -12 and +10 for all six; gives back what was really given |
| `desk.committees(state)` | the only place that looks at politics |

Old proposals go through the desk only when `state.desk` exists: at most one visible (`desk.offers(state)`), hidden ones lose no day, `rescue` first. In every place that shows them read `desk.offers(state)`, never `state.offers`.

**Committees (B).** `asCard` is the function for them. In `politics.js`, where a group is born, write `desk.asCard(sim, () => found(sim, p, c))`: with a desk at most one is open, without one nothing changes. `found` must return the group, or something false when it did not make one. `committees(state)` counts groups whose `state` is `'open'` and that have no `yes`; if B names it otherwise, correct that line.

Event `matter`: `{ op: 'open' | 'answered' | 'default' | 'gone', id, kind, of, urgency, until, title, label, then, choice, x, y }`; a private one has only `kind: 'private'`. The log, the page, the brake (urgency 2 and 3) and the summary of the server listen to it: a system adds nothing.

## 3. Hooks (`core/life/index.js`, nobody edits it)
| Export of your file | When | Rule |
|---|---|---|
| `effects(sim, fx)` | every time `sim.fx` is written again, also at each building placed | `fx` is empty: only add, and only keys of `LIFE_LIMIT` (another one throws). `pull` and `visitors` of the first group are not asked to the six. Read slots and constants of the month, never today's state |
| `factors(sim)` | end of `monthlyFactors` | `sim.eff`, `sim.automation` |
| `people(sim)` | after `sim.workShare`, before the workforce | |
| `losses(sim)` | in the month of the people: `{ n, weights[20] }` or null | the only way to make people die |
| `market(sim, sector, d)` | in the markets, before the clamp; gives `d` back | |
| `rain(sim)` | every day after the weather | **true** when something `effects` reads has changed |
| `quiet(sim)` | true: no great disaster today | |
| `crowd(T, sim)` | day 29, before the traffic is written | |
| `takes(game, tiles)` | plan of what covers fields: `{ cost, note }` or null | tiles are places; pure |
| `price(game, plan, input)` | plan, factor on the price | pure |
| `built(sim, b, { command } \| { back: true })`, `gone(game, b)` | a building placed by a command or given back by an undo; one that goes, by any way | |
| `felt(sim)`, `ways(T, sim)` | each search of ways; the most of all `felt` | slots and constants only, or a city opened again finds other streets. Changed one? call `changed(game, slot)` |
| `taxes(sim, t)` | factors on `t.R`, `t.C`, `t.I`; together never under .75 | |
| `book(sim, income, expense)` | your rows. Runs also on a rehearsal: write only the two arguments | year figures |
| `field(sim, name)` | `'value'`, `'crime'`, `'health'`... as in VITA 1, and `'education'` | |
| `*month(sim, { newYear })` | once a month in the order times, wear, margins, legality, country, vocation; `yield` every few ms | who comes later reads you fresh; you read him a month old |
| `worries(sim, w)` | reasons of the poll, words in `tables.js` | pressed together at `POLL_CAP` |
| `check(slot, { world, state })` | after every slot of a save has been cleaned: what does not agree with the rest of the city goes. A slot whose turn is later has the right shape, but its own `check` has not run | must not throw |
| `summary(game, since)` | one sentence for who comes back, or null | |

`LIFE_LIMIT`, rows (`LIFE_LINES`), their slot (`ROW_SLOT`: `rents` of margins, `civic` of country) and reasons (`LIFE_ISSUES`) are in `tables.js`. **To do something now**: a command calls `game.live(slot, fn, { cost })` as in VITA 1.3 (undo included). **Buildings**: `illegal`, `slope`, `shut` (H) and `trade` (J) are plain fields that travel to everybody; delete them rather than write 0. **Fields**: `world.farm`, null without I, one byte: bits 0-3 crop 1..8, 4-6 class of age; write only where `farmable(world, i)`, then `game.emit('tiles', rect)`. What is built clears it, the undo gives it back. Fire, rubble and trees that grow by themselves do not: a number may stand on a tile that is not `farmable` now, so ask `farmable` too when you count, and clear it in your month if it must go.

**Getters between systems**, neutral when the slot is absent: `times.season, dryness, blow, strain`; `wear.shoddy`; `margins.strain`; `country.table, readiness`; `vocation.of, strength, rank, dependence`. Fill your own, keep the signature. They read only.

## 4. Commands
| Command | Input | Who | File |
|---|---|---|---|
| `matters` | `{}` | read; a private card only to who answers it | `api/life/desk.js` |
| `answer_matter` | `{ id, choice, preview? }` | department of the card; others propose it, never for a private one | the same |
| `set_life` | `{ system, on, preview? }` | the owner, one a month, never in a challenge or in the editor | the same |

Each system writes `run` in `api/life/<slot>.js`; the schema and the department are there. `tender` of `build` is H's: add it to the input in `act.js` when H is ready (its values are `TENDERS` in `api/life/legality.js`); it reaches `price` as `input.tender`.

## 5. Switches
`Game.create({ systems: [...] })`; absent, none. The founding page sends all that are ready, none in a free game, nothing for the editor, scenarios and demos. A challenge reads only `systems` in its own options. Afterwards `set_life`: `begin(game, { later: true })`, and for 24 months nothing that can wait is asked. Off: `end(game)`, then slot, rows, cards and rest go, and `illegal`, `slope`, `shut`, `trade` from the buildings; `leaving(game)` tells what goes, in sentences.

A building of a system has `system: 'wear'` in the catalogue, or a list of which one is enough. `switchedOff` in `commands.js` does the rest: not in the drawers, in `catalog`, in `sites`, nor among the novelties; `build` refuses it and says why.

## 6. The page
`ui/life/<slot>.js` has `install(app)`, as in VITA 1.8. E, F, G, H also export `row(app)`: null, or `{ cost, says, body, details? }`, described in `care.js`. `care` opens with shift+B; shift+K is of `country`, shift+O of `vocation`. The rows appear by themselves (maintenance at once, protection from 600 people, care and rules from 1,000) and are announced once, one a month. No system opens a window or adds a sign to the bar. `render/life/<name>.js` draws, `node scripts/ui_desk.mjs` takes the pictures of the common part at 1280 and 360 pixels and at 200%.

### What is fetched when

The page comes in three steps, so that a first visit stays small.

- **Title**: `app.js`, `panels/title.js`, and the title parts in `ui/life/index.js`. Import nothing heavy from there.
- **City**: the engine and `panels/index.js`, with the city parts in `ui/life/city.js`. `app.ahead()` fetches them as soon as a city is likely, `app.open()` always.
- **When wanted**: the heavy windows. In `ui/life/parts.js` each has a door: the head of its window, its menu entry, its keys, and three questions. `soon(state)` says that it speaks by itself, so it comes when the town is drawn and quiet. `here(x, y)` says that a tile has something of it. `guests` are the windows a visitor may open. The real `install(app)` takes the place of the door when the file is here.

`Windows.define(id, { ...head, from })` opens the sheet at once and writes it when the file comes. The head must be the same as in the real window: `tests/late.test.js` compares them. Everything fetched goes through `part()` in `ui/late.js`, which forgets a failure, so it can be tried again; a failure always tells the player why and gives a button.

The service worker keeps the title at install (`FIRST`) and the rest after a city has been quiet for a while (`FILES`).

## 7. Who writes where
| | E+F | G+H | I | J |
|---|---|---|---|---|
| core/life | `wear.js`, `times.js` | `margins.js`, `legality.js`, `squares.js` (new) | `country.js`, new `country-land.js`, `country-town.js` | `vocation.js`, new `vocation-table.js` |
| api/life, ui/life | `wear.js`, `times.js` | `margins.js`, `legality.js` | `country.js` | `vocation.js` |
| render/life | `wear.js` | `margins.js`; of `render/buildings.js` only `stateOf` | `country.js` | `vocation.js` |
| tests | `wear*`, `times*`, their `life-cases` | `margins*`, `legality*` | `country*` | `vocation*` |

**Shared files: only under your mark**, a line or two that call your file.
| File | Mark |
|---|---|
| `core/catalog.js`, `core/model.js` (`INPUTS`), `core/newspaper.js`, `core/advisors.js`, `api/hints.js`, `ui/icons.js`, `ui/why.js` | `// vita E: wear` ... `// vita J: vocation` |
| `api/problems.js` | `// --- vita E: wear` ... |
| `core/life/overlays.js`, `api/life/maps.js` | `// E: wear` ... |
| `render/life/legends.js` (four tables), `ui/life/words.js` (pages and topics) | `// E` ... `// J` |
| `api/look.js` (`status`) | `// vita E, F, G, H, I, J: one line each` |
| `core/sim/economy.js`, `potholes` | `// vita E: with the slot` |
| `core/sim/economy.js`, taxes of a lot | `// vita G+H: \`social\`` ; upkeep of what is `shut` in the same loop |
| `core/sim/growth.js`, `habitat` | `// vita G+H: municipal homes`; J copies `trade` where `rebuild` and `merge` call `game.addBuilding` |
| `core/sim/demand.js` | `// vita G+H: if (b.shut) continue` |
| `core/sim/power.js` | G+H, no mark: the two loops over `world.buildings`, for `shut` |
| `core/sim/fields.js` | G+H, no mark: density of `social` homes |
| `core/game.js`, `core/sim/index.js`, `core/modern/detail.js` | G+H, no mark: the words of `shut` where a building is described |
| `core/life/desk-kinds.js` | your rows |
| `core/life/districts.js`, rules `trade` and `relief` | J, after the first group is in |

Nobody: `core/life/index.js`, `desk.js`, `shape.js`, `shapes.js`, `tables.js`, `ui/life/index.js`, `desk.js`, `care.js`, `tests/desk*`, `tests/life-town.js`, `SPEC.md`, `README.md`, `docs/API.md`: ask the coordinator. `docs/API.md` is made by `node scripts/api_docs.mjs`.

Merge in the order E+F, G+H, I, J.

## 8. Before you hand over
Suite with `--maxWorkers=3` and `npm run build` green; the prints of the city without slots unchanged; your default free; your `effects` the same before and after a street built in the middle of a month; saved and opened on any day, the same city; your row in the budget equal to what leaves the cash; no dark figure in a frame, an answer or an error, for any role; pictures at 360 pixels.
