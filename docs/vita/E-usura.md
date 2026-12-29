# E. The city that wears out (La città che si consuma)

Design. Nothing of this is built. The prototypes are `scripts/proto-wear.mjs` (the step), `scripts/proto-ef-frozen.mjs` (a hundred years on a real town that stands still), `scripts/proto-ef-run.mjs` (inside long games), `scripts/proto-ef-felt.mjs` (slower streets), `scripts/proto-ef-assets.mjs` (what towns own).
Common ground, words (*place*, *name*, `figure`, `closed`, `ctx.live`, hooks) and rules R1-R6 are those of [docs/VITA.md](../VITA.md) of the first group. **[c]** = starting value, to calibrate inside the range beside it. Slot: `state.wear`. Feature file `src/core/life/wear.js`, commands `src/api/life/wear.js`. Every constant below sits in one table at the head of `wear.js`.

# 1. In one page
- Streets, rails, pipes, drains and public buildings have a **condition** from 100 (new) to 0, kept for squares of 16 tiles, not for each tile. Bridges and tunnels have their own, one by one.
- The mayor makes one choice: **Rimanda / Normale / Previeni**. The works department does the rest, in order of need, with a fund that fills every month.
- Putting off costs less for the first ten to fifteen years, then about 1.4 times as much for ever, with worse streets, more water lost and more floods in between.
- The player is asked only about a tired bridge, repeated floods, a bill put off for too long, a dangerous junction. About once in 30 years with Normale, once in 6 with Rimanda.
- Rain falls into drains. A square whose drains cannot swallow a storm floods in its low streets for one or two days.

# 2. The desk of decisions (common to E, F, G, H, I, J)
Not part of E: it belongs to the common ground of the second group and must exist before any of the systems. E and F need exactly this; if the common ground settles another form, only this section changes.

**Slot `desk`** (made when the first of the systems is on)
```
{ next: int, last: figure(int day),
  open:  figure(one matter) or absent,
  queue: figure(list(matter, 6, { key: 'id' })),
  past:  figure(list({ id, kind, day, choice, by: 'person'|'default' }, 24)) }
matter = { id, kind: word, of: slot, day, until, urgency: 1..3, at?: spot, data: rec of ints and one text of 80 }
```
Texts, choices, price and consequence are never saved: `kinds[kind].card(game, matter) -> { title, text, choices: [{ id, label, price, yearly, then, allowed, why }], def }` works them out each time, in the file of the system.

**Rules**
1. `put(sim, matter)` puts it in the queue. One of the same kind and place is never queued twice.
2. Once a day `desk.step`: if nothing is open and `day - last >= 30`, the most urgent opens (urgency, then day, then id). Urgency 3 does not wait the 30 days, but never opens beside another.
3. No answer by `until` (urgency 1: 90 days, 2: 60, 3: 20) applies `def`. A matter still in the queue after 90 days applies its default without being shown; it is written in the logbook.
4. A default never costs money that was not already in the budget, never pulls anything down, never makes the city lose. It is always written on the card: «Se non rispondi: ...».
5. While a matter is open `offersMonth` (`src/core/sim/offers.js`) makes no new proposal, and a matter does not open in the 10 days after a new proposal. The old proposals keep their rules.
6. `desk.free(sim)` tells a system whether it may start something that will ask.
7. In a city left alone only urgency 2 and 3 count as «una scelta da fare» for the emergency brake (`COMUNE.md` 2.4). Without the brake the default applies.

**Commands**: `matters {}` read; `answer_matter { id, choice }`, department by kind (`matterRule(kind)`, as `answer_offer` does), `undo: false`. `answer_matter` with `preview: true` is a `peek`.
**Page**: one card in the place where proposals are now, same keys, sheet from below on a phone; the bar shows one sign, never two. **Return summary**: every default applied while away: «Nessuna risposta sul ponte del Vallone: chiuso ai mezzi pesanti».

**Hooks the skeleton must add or widen** (`src/core/life/index.js`)

| Hook | Called | Used by |
|---|---|---|
| `effects(sim, fx, eff)` | end of `Sim.monthlyFactors`, after `ordinanceFx` and `sim.eff` | E, F: monthly terms, worked out again from the slot each time, never summed on the old ones |
| `felt(sim)` | as today, but the answer is the **maximum** of the arrays of all systems | E, districts |
| `ways(T, sim)` | as today, for every live slot | E: closed bridges |
| `rain(sim)` | after `weatherDay` in the task of the day | E: storms; F: drought and snow |
| `market(sim, s, d)` | in `updateMarkets`, before `clamp` | F |
| `quiet(sim)` | in `disasters.roll()`, after the everyday fires | F |
| `losses(sim)` | in `populationMonth`, after the deaths of the month | F |
| `potholes` off | `eco.potholes` returns at once when `state.wear` exists | E |

# 3. State
```
wear: {
  policy:  dict of word /^(rimanda|normale|previeni)$/ for 'strade' 'binari' 'acqua' 'edifici', plus 'ponti'      default normale
  when:    word /^(subito|estate|notte)$/                                       default subito
  streets: word /^(scorre|normale|calma)$/                                      default normale
  kerbs:   word /^(libera|pagamento|residenti)$/                                default libera
  separate: flag                    true once the drains are doubled (the conversion lasts, see 6)
  convert:  figure(int 0..100)      share of the squares already doubled, absent when 0
  grain:   figure(int 16|32|64)     side of a square
  cells:   figure(dict(list(int 0..1000, 5), 4096, /^-?\d{1,4}_-?\d{1,4}$/))    condition x10: strade, tubi, fogne, binari, edifici; -1 where there is nothing
  spans:   figure(list({ id, at: spot, c: int 0..1000, state?: word /^(limit|shut|risk)$/, day?: int }, 200, { key: 'id' }))
  works:   figure(list({ cell, kind: 0..4, left: int, tiles: path(12) }, 40))
  purse:   closed(figure(int))      the fund of the works
  spent:   closed(figure(list(int, 12)))     the last twelve months
  floods:  figure(list({ at: spot, day, n: int 1..4 }, 12))
  sum:     figure({ c: list(int,5), backlog, leak, hurt, tight, low, blocked })   what windows and effects read
  since:   int                      day it was switched on
}
```
- **Squares are squares of names**: `Math.floor((x - ox)/grain) + '_' + Math.floor((y - oy)/grain)`, written by the slot code itself. They do not move when the land grows; `moveSlot` has nothing to do with `cells`, which are keys and not tiles. `works.tiles`, `spans.at`, `floods.at` are places.
- **Bound**: about 34 bytes a square; 4096 squares make 140 kB, under the 200 kB of VITA 1.4. When a 4097th is needed, `grain` doubles and four squares become one, averaged by value. Real towns have 9 to 57 squares; a demo city 43.
- More than 200 bridges: the extra ones follow the average of `cells` for streets, without limits or closure.
- `check`: sorts, takes away spans whose tile has no bridge or tunnel, squares without assets are dropped at the next monthly step.
- Undo covers `policy`, `when`, `streets`, `kerbs`. Works, answers and conversions do not come back.
- Visitors: condition, floods, works, closed bridges. Not the purse nor what is spent.

# 4. The monthly step
Runs in `month(sim)`, a generator (yield every 4000 tiles), after `modern.month`. Four parts.

## 4.1 Survey
One pass over the worked area and one over the buildings. For each square: value of each kind, street tiles, crossings, mean of `world.traffic`, built share (`net` streets or `bld`), share of green, low streets (`minH - seaLevel <= 1.5`), residents, jobs, sea tiles.

| Kind | What is in it | Value | Life in years **[c]** |
|---|---|---|---|
| 0 strade | road, highway, ramp, bike | `TOOL_PRICE` | 24 (18..30) |
| 1 tubi | pipe | 3 | 62 (50..75) |
| 2 fogne | the drains that come with every pipe tile | 4 | 72 (60..90) |
| 3 binari | rail, tram, metro at 35% of its price | `TOOL_PRICE` | 32 (25..40) |
| 4 edifici | public buildings: `def.cost` | `def.cost` | 46 (40..60) |
| bridges, tunnels | one by one: price x length, `BRIDGE` 4.5 or `tunnel` 135 | | 68 (55..80) |

**Left out:** power plants and incinerators (they have `b.wear`, `d.life`, `agePlants` and the row `rebuild`); private homes, shops, workshops; carried ways of the province (`world.own`); ruins; buildings of the old town already followed by `b.decay` **count here too**, but see 8.

## 4.2 Wear
```
c -= 100/(12*life) * load * salt * climate * lean * rush * (0.6 + 0.8*(1 - c/100))
load     streets 0.55 + 1.6*(mean traffic/255); bridges 0.7 + 0.9*(max traffic/255); others 1
salt     1 + 0.35*min(1, sea tiles of the square/90); bridges over the sea 1.3
climate  streets 0.9 + 0.25*weather.wetness; others 1
lean     streets, rails: 1 + 0.6*max(0, 1 - funding.transport/100); pipes, drains and buildings 1
rush     Rimanda 1.22, Normale 1, Previeni 0.86
```
New assets enter at 100: `c = (c*old value + 100*(value - old value))/value`.
A new square starts at 95. **A city that switches E on** starts at `95 - min(45, 50*age/life)`, `age` = mean age of the buildings of the square, plus or minus 8 by hash of its name: no bill on the first day. No question in the first 24 months.

## 4.3 Money
```
price of bringing a square from c to 95 = value/100 * (95 - c) * k(c)      k(c) = 0.8 + 1.5*((100-c)/100)^2     0.83 at 85, 1.15 at 52, 1.64 at 25, 2.3 at 0
need   = sum of value/life * load * salt * 0.8 * k(52)      what a year of ordinary wear costs
fund   += need * pay * young * clamp01(3 - purse/yearly) / 12      Rimanda pay 0, Normale 1, Previeni 1.12;  yearly = need*pay*young
young  = 0.35 + 0.65*clamp01((98 - mean condition)/18)      a new town sets aside a third
routine care = (LINE_KEEP of the lines + 1.2% of the buildings) * (Rimanda -0.45, Normale 0, Previeni +0.60)
```
- **No double counting.** `LINE_KEEP` and the 1.2% inside `def.upkeep` are the care of every day (sweeping, lamps, greasing) and are already in the rows `transport`, `water`, `waste` and in those of the departments. E does not add them again: the policy only makes them smaller or larger, and the difference stands in the row of E.
- Row of the budget: `LIFE_LINES.expense.wear = 'Lavori e manutenzione'`: fund + difference of care + answers. It is written by `book`, after `living` has been worked out, so the cost of life does not multiply it.
- The purse belongs to the city: turning E off gives it back; it counts in `cityValue`.
- `funding.transport` keeps its present effect on services and gains `lean`.

## 4.4 Works
A square enters the list when `c < floor + spread`, floor 25 / 52 / 72 by policy, `spread` from -9 to +9 by hash of square and kind, so that a district built in one year does not fall due in one year. Order: lowest below its own floor first, drains 4 points ahead. At once: `2 + ceil(squares/5)`, one more with Previeni, 3 more for each works yard, to 40.
- Paid by the purse. Not enough: it waits. **Below 25 the work is done all the same**, whatever the policy, from the cash of the city if this is not in the red: nothing falls to pieces only because nobody looked.
- Length: streets 2 months, pipes 3, drains 4, rails 2, buildings 3. At the end `c = 95`.
- Streets, pipes and drains take **one stretch of up to 6 tiles**, the busiest street of the square that is not the only way to a home. For who neither leaves nor arrives there the expected traffic is `max(traffic, 235)` (`felt`). Nobody is cut off, no tile is removed. Rails: `fx.transit -= 0.01` for each work, to -0.05.
- `when`: **subito**; **estate** works on streets, pipes and drains open only from June to September, more at once (room x2); **notte** costs 20% more, the floor of `felt` is 130 instead of 235, noise on the homes beside (value -2 while it lasts).

# 5. Bridges and tunnels
| Condition | State | Effect |
|---|---|---|
| under 52 | | with Normale the fund mends it if the price is within the purse; with Previeni at 65 |
| under 45 | `limit` | no buses, trams, goods: lines stop there (`ways` clears the bit), freight finds another way; **question** |
| under 25 | `shut` | closed to all (`ways` clears the mask), barriers drawn; **question** |
| under 14, `risk` | open against advice | after at least 360 days of `risk`, 1 in 60 each month **[c 40..90]** it falls |

- Price of the repair as in 4.3, times 1.2.
- A bridge only falls if a person has **chosen** to keep it open. Before it falls there have been: the limit, the closure refused, a warning every six months in the newspaper and in «Oggi». It never falls by default, by negligence of a beginner or while nobody is there (a city alone closes it).
- Falling: the tiles of the bridge become `HAZ.RUBBLE` on land and go on water; news with place; `goodwill -8`; medics sent as for other disasters; F counts it as a great blow (no other within 180 days). Injured by the traffic of that moment, told soberly; no number of dead in a headline.
- Tunnels follow the same table but never fall: under 14 they close by themselves.

# 6. Rain and drains
Every pipe tile brings its drain, without a new tool. Combined by default: rain and waste water in one pipe.
On the day of a storm (first two days in a row) and on the fifth day of steady rain, `rain(sim)`, at most once every 45 days:
```
heavy   = (storm 1 | long rain 0.88) * climate(year) * (0.5 + E),  E exponential with mean 0.088       climate: 1950 1, 2000 1.04, 2050 1.12, 2100 1.18
run-off = heavy * (0.46 + 0.58*built share - 0.12*share of trees and parks **[c]**, not in the prototype) * (0.85 + 0.5*share of low streets)
room    = (0.38 + 0.72*c/100) * (separate 1.22) * (1 - leaves) * (1 - 0.4*wasteRatio) + 0.3*basins
leaves  = 0.1 in October and November, 0.03 with Previeni
```
`basins` = tiles of basins and rain gardens in the square and in the eight around, over 4, to 1. Squares with `run-off > room`, the worst four: their lowest 3 to 10 street tiles take `HAZ.FLOOD` for 1 day, 2 if the excess is over 0.15. Traffic goes round by itself (a hazard closes a tile). Buildings under water lose nothing; homes beside it lose 3 points of value for a year; the square goes `clogged` until cleaned, -5 condition of the drains.
- **It is not the disaster `flood`** of `disasters.js`, which is the river or the sea coming out: that keeps its frequency, does not touch `floods`, and is not lowered by drains.
- Combined drains that overflow go to the sea: `state.averages.sea -= 1.5` for each such day through the term already used by `seaTask`; separate ones 0.
- **Doubling the drains** costs 0.7 of their value (2.8 florins for each pipe tile), 5% of the squares a month; `separate` counts by `convert`.
- Ordinance `acqua_piovana` and roofs `tetti_vivi`: -0.03 each on the built share.

# 7. Streets: accidents, speed, kerbs
**Accidents** (each month, per square; a rate in a year):
```
hurt = 0.45 * E(year) * sum(traffic/255, x2.5 at crossings) * (1 + 0.5*clamp01((60-c)/60)) * streets        E: 1900 .12, 1930 .4, 1960 .95, 1975 1.15, 2000 .78, 2030 .4, 2060 .2, 2100 .08
streets: scorre 1.15, normale 1, calma 0.6
```
In the long games: 3-5 injured for 1000 people a year in 1950-1980, 2-3 in 2000, 1.3 in 2020; 0.3 in a town of 2030. Deaths are 2.5% of the injured, never shown one by one. Effect: `fx.health -= 0.02 * clamp01(hurt per 1000 / 4)`. They do not take people away: `lifeExpectancy` already does.
- **calma**: safe crossings and 30 km/h in every dense square. Expected traffic at least 60 there; costs `0.35` florins a year for each crossing and `0.04` for each street tile (0.25% of the income of a town of 74,000). In a district with the rule `calm` the **greater** of the two floors holds, not the sum; the reduction of the injured too.
- **scorre**: streets 6% faster (`felt` x 0.94), more injured.

**Kerbs**, dense squares only:
```
cars at the kerb = (residents - those of villas) * cars per head * (1 - own garage) + villas * cars per head * 0.25 + jobs * 0.12 * min(1, 2*cars per head)
own garage: 1950 5%, 1970 20%, 2000 45%, 2050 60%;  stalls = 14 per street tile - 6 per crossing + 400 per autosilo
tight = mean over residents of clamp01((cars/stalls - 1)/3)      cars per head = state.modern.cars.total / population
```
`fx.traffic += 0.10*tight` (cars going round looking for a place) and worry `parking` up to 0.10. **A pagamento**: cars x0.8, `0.1` florins a year for each stall of full squares (about 1% of the income), shops there `score -2`. **Residenti**: cars of those who come from outside x0.5, nothing earned, visitors -1%. Before 1950 `tight` is 0 and the choice is not shown.

# 8. What it does to the figures that exist
| Figure | How | Not counted twice because |
|---|---|---|
| trips | `felt`: `t' = 255*sqrt(((1+s)*(1+2.6 j^2) - 1)/2.6)`, `s = 0.45*clamp01((60-c)/60)` by square, `j = traffic/255` | only what drivers expect; `state.transport.avgCommute`, `congestion`, growth and poll follow from the routes |
| water | `fx.water += 1/(1-leak) - 1/0.96`, `leak = 0.04 + 0.34*(1-c/100)^1.4` of the pipes | the base 4% is what towns had already |
| departments | `eff[d] *= 1 - 0.3*clamp01((50-c)/50)`, c of the public buildings, weighted by department | `eff` is set anew each month; heritage works on value and mood, never on `eff`; a building under restoration is not in the average |
| transit | `fx.transit -= 0.25*clamp01((55-c)/55)` of the rails, by the share of rails in the trips | |
| health | accidents | |
| value | flooded squares, noise of night works: `field(sim, 'value')` | |
| sea | combined overflow | term of `seaTask` |
| mood | `worries.wear = 0.5*clamp01((55-streets)/55) + 0.25*clamp01((45-buildings)/45) + 0.15*clamp01((45-pipes)/45)`, at most 0.35 | the trips, health and services have their own voices: this is only the look of it |
| purse | row `wear`; `rateCredit`: backlog over 40% of the income takes half a grade | |

`eco.potholes` is off while the slot exists: E is its successor, and streets are not deleted any more.
«Perché non cresce?»: `flooded` «La strada si allaga», `shut` «Il ponte è chiuso», `worn` «Servizi in edifici malandati» (`eff` lost over 8%).
**H feeds E**: a bad work of a tender calls `wear.shoddy(sim, tiles, points)`, which takes 5 to 30 points from the square, or from the span.

# 9. Decisions
Bridges of a town cannot ask more than one every 24 months; all kinds of E together one every 6 months at most.

| Kind | When | Choices: price, consequence | If nobody answers | Department, urgency |
|---|---|---|---|---|
| `bridge_tired` | bridge under 45 and not mended by the fund | **Ripara**: price of 5; closed 3 months. **Limita**: free; no heavy vehicles, tired in about 8 years. **Rifai più largo**: x1.8, new, life +20% | Limita | strade, 2 |
| `bridge_shut` | under 25 | **Ripara** (now 1.6 times dearer than at 45). **Chiudi**. **Tienilo aperto**: free; from there on it may fall, said in full | Chiudi | strade, 3 |
| `drains` | two floods in the same square in three years; at most every 10 years; never again once separate or with full basins | **Raddoppia le fogne**: 2.8 florins a pipe tile over 20 months. **Vasche e giardini di pioggia** in the squares that flood: 3 x 150. **Pulizia straordinaria**: 0.4 florins a pipe tile, +15 condition | Pulizia, inside the fund if there is one; otherwise nothing | acqua, 1 |
| `bill` | backlog over 60% of the income for 12 months | **Un piano di dieci anni**: policy Normale and a tenth of the backlog each year. **Un prestito**: a loan by the present rules, everything within 4 years. **Avanti così**: the card shows the bill of today and that of five years from now, by 4.3 | Avanti così | sindaco, 1 |
| `junction` | a square with more than 4 times the mean of injured per street, for 24 months; at most every 8 years | **Rotatoria e attraversamenti**: 45; injured there -45%. **Semafori**: 15; -25%, slower. **Niente** | Niente | strade, 1 |

Measured: careful and average mayor 1 to 3 questions in a century, mostly drains; who puts everything off, 12 to 20.

# 10. Buildings and tools
In the way of `INPUTS`; prices are those `derive` gives.

| Id | Name | Inputs | Price, year | Effect | Look |
|---|---|---|---|---|---|
| `e_yard` | Magazzino comunale | `size [2,2], cover .35, floors 1, finish capanno, kit 70, staff 12` | 150, 30 a year | 3 more squares at work, works 6% cheaper; two at most count, one for each 25,000 people | shed with ribbed roof, heaps of gravel and sand, a small steamroller, stacked pipes |
| `e_basin` | Vasca di pioggia | `size [2,2], green 1, kit 95, supplies 2, places 60, leaves 1.5` | 150, 4 | `basins` +1 in its square, +0.5 in the eight around | sunken lawn with stone steps, water in it for some days after a storm |
| `e_rain` | Giardino di pioggia | `size [1,1], green 1, kit 14, supplies 1, places 90, leaves 2` | 28, 1 | `basins` +0.25 | reeds and irises in a hollow beside the pavement |
| `e_silo` | Autosilo | `size [2,2], cover .7, floors 5, finish corrente, kit 40, staff 4, since [1934, 24]` | 790, 19, from 1958 | 400 stalls for its square and those that touch it | open floors with a spiral ramp and a tiled front |

Departments: `e_yard`, `e_silo` strade; `e_basin`, `e_rain` acqua. Goods needed: light and street as every building; basins nothing. All wear as kind 4.

# 11. Commands
| Command | Input | Department |
|---|---|---|
| `works` | `{ cell? }`: conditions by kind, backlog, cost now and later, bridges, works open, floods | read |
| `set_works` | `{ kind?: strade\|binari\|acqua\|edifici\|ponti, policy }`, without `kind` all; `{ when }` | strade; `acqua` for acqua; `edifici` servizi; all together sindaco |
| `set_streets` | `{ streets?, kerbs? }` | strade |
| `fix_now` | `{ x, y, kind?, preview? }`: brings one square, or one bridge, to 95 now, for its price x 1.15, from the cash | by kind |
| `convert_drains` | `{ preview? }` | acqua |

`fix_now` is the only per-place action, and nothing ever requires it. All go through `ctx.live`; ceilings of departments count `cost` and `yearly`.

# 12. Interface
- **Where**: a section «Manutenzione» in the window of the accounts, not a new window. Three buttons Rimanda / Normale / Previeni (one row; «per tipo» opens five); below, two bars: «Quest'anno» and «Fra vent'anni», worked out with the formulas of 4.3 on the city of today; then streets and kerbs in one row each.
- **Main words**: «Normale: 2.140 ƒ l'anno. Strade 76, tubi 71, fogne 75, edifici 72.» «Rimandando risparmi 1.900 ƒ l'anno per circa dodici anni; poi ne spendi 1.200 in più ogni anno.» «Perdi il 10% dell'acqua: i tubi hanno in media 48 anni.» «Lavori in via dei Lampari fino a marzo: il traffico gira intorno.»
- **Maps** (overlay group «La città che si consuma»): `wear` (worst of the kinds that are there; five steps, with hatching under 45), `drains` (room left in a storm: sì / al limite / si allaga, and the last floods), `danger` (injured by square). No smoothing: squares are shown as squares.
- **On the map**: patches and cracks on streets under 45 (one more variant of the street material, no new geometry), barriers, a small excavator at works, a bar with stripes on closed bridges, puddles that shine on flooded streets. Seen from the usual height, within the drawing calls of today.
- **Inspect**: a street or a bridge shows condition, when it was last done, what it would cost.
- **Newspaper**: works finished in a district (at most one a year), floods, bridge limited or closed, best streets of the gulf after ten years over 80.
- **Return summary**: «Allagamenti: 2, l'ultimo in via del Molo»; «Il ponte del Vallone è chiuso ai mezzi pesanti»; «Lavori: 1.240 ƒ, 6 tratti rifatti».
- **For programs**: `status.wear = { policy, condition: {...}, leak, backlog, bridges: { limited, shut }, floods }`; `problems` gives `worn_streets`, `leaks`, `floods`, `bridge` with the command that helps; `matters`.
- 360 px: the table of five kinds becomes a list; nothing is told by colour only (figure and hatching).

# 13. What the measures say
**A century on a town that stands still** (`proto-ef-frozen.mjs`, all assets starting new; share of the income):

| Town | Policy | Cost | Streets / pipes / drains / buildings, usual range | Water lost | Floods in 100 years (squares) |
|---|---|---|---|---|---|
| 24,000 people, 1990 | Previeni | 5.0% | 80-89 / 83-88 / 78-87 / 81-91 | 6% | 4 (4) |
| | Normale | 4.7% | 65-81 / 69-86 / 63-86 / 62-80 | 9% | 13 (14) |
| | Rimanda | 6.7% | 53-69 / 29-82 / 38-83 / 52-78 | 11-25% | 136 (189) |
| 74,000 people, 2030, much low ground | Previeni | 4.1% | 80-84 / 80-88 / 81-87 / 82-87 | 7% | 66 (121) |
| | Normale | 3.7% | 66-79 / 63-87 / 63-85 / 62-79 | 10% | 72 (136) |
| | Rimanda | 5.8% | 54-69 / 29-83 / 39-83 / 41-79 | 11-25% | 358 (1093) |
| 28,000 people, 1920 | Previeni / Normale / Rimanda | 5.2 / 4.7 / 6.6% | as above | 7 / 8 / 11% | 8 / 12 / 125 |

In the first ten years Rimanda saves money (-1.6% of the income against +1.4%), in the second ten they are even (2.0-2.6 against 1.7-2.5), then it pays from 9 to 16% of the income in its bad decades: the choice is real, and honest.
**Slower streets** (`proto-ef-felt.mjs`, 14 months, 24,000 people; mean trip 40.7 minutes): streets at 40, 44.7; at 20, 47.4 and queues moved elsewhere; four works open, 39.4 (within the noise); twelve, 45.3; `calma`, 41.6. Differences of population in the same test are noise of the town.
**Inside long games** of the automatic mayor, E and F together, money, water, trips and mood put back into the real simulation:

| Game | Mayor | People at the end | Cash | Months in the red | Lowest approval | Floods | Questions of E |
|---|---|---|---|---|---|---|---|
| small litoranea 9, 1974-2029 | without E and F | 47,752 | 67k | 0 | 53 | | |
| | careful | 41,264 | 125k | 3 | 45 | 4 | 0 |
| | average | 49,473 | 95k | 11 | 45 | 5 | 2 |
| | puts off everything | 48,704 | 147k | 2 | 53 | 47 | 9 |
| medium mareggiata 11, 1949-2004 | without | 129,698 | 634k | 0 | 45 | | |
| | careful | 116,131 | 379k | 2 | 60 | 6 | 1 |
| | average | 120,964 | 519k | 0 | 53 | 8 | 3 |
| | puts off everything | 119,995 | 390k | 0 | 54 | 68 | 10 |

No game failed. **What this does not show**: that caring for the city makes it grow more. The same game without E and F already moves by 10,000 people and more for small causes, and one game for each mayor cannot tell the difference: the builder must run at least 8 seeds (acceptance 10) and, if neglect still weighs too little on people, raise first the 0.45 of the streets and the 0.3 of `eff` (ranges 0.35-0.65 and 0.2-0.45). In young towns works are 1-3% of the income, because there is little to mend.
The second game was run with the first rule for employers (F 4), before the ceiling on their size. The prototypes put slower streets into `fx.traffic` instead of `felt`, take no tile for works, and do not carry dead, snow or fire back into the town.

# 14. Cost
One pass over the worked area, one over the buildings, then arithmetic over 10 to 60 squares; the array of `felt` is one more pass over the streets. Measured with F, inside long games on a machine busy with other work: 11 ms of a month of 560 (55,000 people) and 21 of 830 (120,000), **2.0-2.5% together**. Ceiling for the builder: 3% of a month, frame time unchanged.

# 15. Acceptance
1. A save without `wear` opens, runs 20 years and is written byte for byte as today; old print tests unchanged.
2. Same seed and commands, same slot after 30 years, also with three strips of land added in the middle, after a save and a reopening, and in the page of a visitor (who does not see purse and spent).
3. The three policies on three saved towns, 100 years: cost of Normale within 3-7% of the income, Rimanda at least 1.2 times Normale over the century and less than Normale in its first 12 years; no condition of Normale under 45 in the average, none of Previeni under 70.
4. A square of new streets built in one year does not fall due all in the same year.
5. Works never cut a home from the net: number of trips that fail as without works, within 0.5 points.
6. A bridge under 25 with no answer closes. In 200 centuries of default answers no bridge ever falls. With «Tienilo aperto» it falls no earlier than 360 days and three warnings later.
7. Doubling the drains or full basins lowers floods in those squares by at least 60% over 50 years. The disaster `flood` is untouched.
8. `calma` lowers the injured by 30% or more and adds at most 5% to the mean trip. With the rule `calm` of a district the result is that of the greater one.
9. The row `wear` is what is taken from the cash, florin for florin; upkeep rows of the others do not move when E is on with Normale.
10. A beginner on easy who never opens the section: 50 years, no bankruptcy more than without E over 8 seeds, approval within 4 points on average.
11. 4096 squares and 200 bridges: slot under 200 kB, a hostile slot opens.
12. Questions: never two open, at least 30 days apart, at most 1 a year from E over 100 years with Normale.
13. Time of a month within 3% on the demo city.
