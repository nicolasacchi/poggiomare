# I. Countryside and city life (Campagna e vita cittadina)

Built: section 18 says what is there and where it differs from the design. Prototype: `scripts/proto-i-model.mjs` (the step), run by `proto-i-run.mjs` (whole histories), `proto-i-pair.mjs` (same town with and without), `proto-i-stress.mjs` (drought, great event), `proto-i-league.mjs` (the team alone), `proto-i-trace.mjs`, `proto-i-tables.mjs` (prices).
Common ground and words (*place*, *name*, `figure`, `closed`, `ctx.live`, hooks): [docs/VITA.md](../VITA.md). The desk of decisions and the new hooks: [INSIEME.md](INSIEME.md), sections 2 and 3. **[c]** = starting value, to calibrate. Slot `state.country`, one switch for the whole system.
Files: `src/core/life/country.js` (hooks, entry), `country-land.js` (fields, sea), `country-town.js` (feasts, team, events), `src/api/life/country.js`, `src/ui/life/country.js`, `src/render/life/country.js`. Every constant below sits in one table at the head of the file that uses it.
**What is common to all the systems (desk, hooks, order of the month, ceilings, windows, maps, switches, files) is in [INSIEME.md](INSIEME.md), which wins where this document says otherwise.**

# 1. In one page
- The empty land near the streets is **worked**: wheat, vegetables, vines, olives, lemons, greenhouses, pasture. Farmers choose by themselves, by ground, water, sea and town. The land changes with the seasons.
- What grows here is **eaten here**: a small part of the table of the town, which gives a little mood, health and trade. The larger the city, the smaller the part: a village eats a third of its own, a city of 50,000 four parts in a hundred.
- **Building on a field costs** what the farmer loses. The price is in the preview, before confirming.
- The sea has fish and boats. Too many boats, fewer fish.
- The town has a **calendar**: markets, a feast of its own, concerts; a **team** with a season; now and then a **great event** to bid for.
- The mayor has five settings, all with a good default, and is asked something about once in three or four years.

# 2. State
```
country: {
  land:   word /^(aperta|tutelata)$/        default aperta
  water:  int 0..2                          Niente / Normale / Tutta; default 1
  stays:  flag                              rooms on farms, default on
  feasts: int 0..150                        fund of the feasts, default 100
  team:   int 0..150                        fund of the team, default 60
  since:  int day
  rng:    dark(figure(int 0..2^32-1))       state of its own SimRng, seed hashSeed(seed + ':campagna')
  vigour: figure(real 0..1)                 how the country is doing, starts 0.6
  crops:  figure(list(rec({ n: COUNT, y: real 0..1.2, wet: real 0..12, k: int 0..12 }), 7))     tiles, last harvest, wetness gathered, months gathered
  blight?: figure({ crop: int 1..7, k: real 0..1, until: day })
  lost:   figure(list(int, 60))             tiles built over, month by month;  peak: figure(COUNT)
  sea:    figure({ stock: real 0..1, boats: real 0..500, rest?: day, quota?: flag })
  mean:   figure({ tiles, idle, table: 0..1, product, water, dry: 0..1, stays, sight: 0..1, old })      what windows and effects read
  novelty: figure(real 0..1), crowd: figure(int)
  league: figure({ div: int 1..3, played: int 0..14, table: list({ p: int 0..42, s: real 0..150 }, 8), rank?, ups, downs, titles })
  event?: figure({ kind: word, big: flag, phase: word /^(bid|prep|on|after)$/, answer?: day, start?: day, until?: day, ready: 0..1, done: 0..1, good?: real, visitors: int, cost: closed(real) })
  last:   closed(figure(dict(int day, 12)))     when each question was asked
  glow:   figure(real 0..0.1)
  past:   figure(list({ year, kind: word, value: int }, 60))       titles, events, harvests worth telling
}
```
About 3 kB. No place inside: the venue is found again each month (section 6).

**Layer `world.farm`**: `Uint8Array(size*size)` or `null`, treated in every point as `world.district` (save `world.layers.farm`, growth of the land, `MAP_LAYERS` and `MAY_LACK` in `city-protocol.js`, picture of the page, visitors). Bits 0-3 the crop (0 none, 1 grano, 2 orto, 3 vigna, 4 ulivi, 5 agrumi, 6 serra, 7 pascolo, 8 incolto), bits 4-6 the age class (0, 4, 10, 25, 50, 90 years), bit 7 always 0.
Measured with `packSteps`: 1.2 kB on 64x64, 2.5 kB on 96x96, in saves of 355 and 579 kB, with the age **by square** as below. By tile it is 1.6 and 2.9.
- `load`: values over 8 in the low bits become 0; a tile that is no longer free is cleared by `check`.
- **Undo**: there is no command that writes the layer. A building or a zone clears `farm` in the same command, and undo puts it back with the rest of the tile.
- Chance: only `country.rng` and `hash2`. `sim.rng` is never touched, so with the system on the old draws stay the same ones.
- Visitors see everything but `closed`. Money of the league and of feasts is only in the budget, which they do not see.

# 3. The land
## 3.1 Who works what
Decided by **squares of 4x4 tiles** anchored on names (`floor((x - ox)/4)`), within `sim.area`. A tile is **free** when it has no building, zone, water, trees, net (a wire is allowed), hazard, and its corners differ by one step at most. A square is considered with 4 free tiles or more and at most 3 squares from a road or tram.
Each month one square in twelve, `(7X + 13Y) mod 12 = month`, thinks again; all of them on the first day.
```
share  = clamp(worked(year) * (0.55 + 0.65*vigour), 0.12, 0.97)       worked: 1900 .92, 1950 .86, 1985 .6, 2020 .55, 2100 .7
tilled if hash2(X, Y, seed) < share * (tilled already ? 1.05 : 0.95)     otherwise incolto
score (n = hash2(X, Y, 50 + crop) * 0.35)
  grano   0.55 - 0.15 slope - 0.02 up + n           orto   (slope < 2 ? .3) + (fresh water near ? .35) + (built near ? .2) + n
  vigna   0.3 + 0.1 min(3, slope) + (2 < up < 12 ? .15) + n        ulivi  0.32 + 0.08 min(3, slope) + (coast ? .1) + n
  agrumi  (coast and up < 6 ? .55) + (water ? .08) + n             serra  from 1962, slope < 2, up < 5: 0.3 + n
  pascolo 0.3 + (up > 8 ? .3) + (3 squares from the road ? .12) + n
```
`up` = steps above the sea, `slope` = highest less lowest of the square, near = the square or one beside it. The best wins; what is there stays unless beaten by 0.3. Age: in January a square passes to the next class with chance `1/(years of the class)`, by `hash2(X, Y, year)`. On the first day ages 0-3 by hash.
Trees stay woods: fields never take them, and the old proposal `forest` counts what it always counted.

## 3.2 What a crop is
A florin is 100 days of work, a tile 0.16 hectares (`src/core/model.js`).

| | days / ha | t / ha 1950 | t eaten a head | dry range | water m3/ha | plants, days/ha | years to bear | harvest | worth a tile, a year | feeds, 1950 | to build over it |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Grano | 45 | 1.6 | .14 | .30-.46 | 800 | 0 | 0 | June | 0.12 | 1.8 | 0.35 |
| Orto | 420 | 20 | .25 | .38-.62 | 4500 | 60 | 0 | September | 1.08 | 12.8 | 3.3 |
| Vigna | 160 | 6 | - | .28-.43 | 1200 | 900 | 4 | September | 0.41 | - | 2.7 |
| Ulivi | 70 | .45 | .012 | .25-.40 | 700 | 500 | 9 | November | 0.18 | 6 | 1.3 to 7.3 with age |
| Agrumi | 230 | 18 | .25 | .36-.56 | 4000 | 1100 | 6 | January | 0.59 | 11.5 | 3.5 |
| Serra | 1400 | 90 | .25 | .05-.20 | 6000 | 11000 | 0 | April | 3.58 | 57.6 | 19.5 |
| Pascolo | 18 | 1.2 | .20 | .33-.50 | 0 | 0 | 0 | May | 0.05 | 1 | 0.14 |

`worth = .16 * days/100 * 1.6`. Yield over the years, x 1950: grano 1900 .6, 2000 2.8, 2100 3.2; orto .75, 1.6, 1.9; vigna .8, 1.3, 1.4; ulivi .8, 1.5, 1.7; agrumi .75, 1.6, 1.8; serra 2000 1.6, 2100 2.6; pascolo .8, 1.5, 1.6. A plant younger than its years to bear gives a third.

## 3.3 Water
Each month of growth (grano, pascolo autumn to spring; vigna, orto March or April to August; ulivi May to October; agrumi May to November; serra November to March):
```
base  = clamp01((weather.wetness - lo)/(hi - lo))
cover = [0, 0.6, 1][water]      0 while state.water.shortage > 0.02: houses drink first
hose  = (1 - base) * cover * 0.9
asked = sum(tiles * .16 * m3 * season[month] * (1 - base) * cover)/1000 * 1.05      season: .05 .03 .02 .04 .08 .13 .17 .16 .12 .08 .06 .06
fx.water += min(0.25, asked/state.water.demand)
```
`fx.water` multiplies what the city asks, so shortage, pumps and bills follow by the present formulas. Measured: 0 to 2.5% in a usual year, 5% in a drought with everything irrigated.

## 3.4 Harvest
In its month: `y = clamp((0.3 + 0.7*mean(base + hose)) * dirt * (0.8 + 0.35*random) * blight, 0.1, 1.15)`, `dirt = 1 - 0.6*clamp01((mean pollution of the fields - 30)/120)`. The crop keeps `y` until the next one.
`product = sum(tiles * worth * y)`, x1.2 for vines and olives with a press.
Measured in usual years: grano .8-1.1, orto .7-1.0, vigna and ulivi .8-1.1 (.35-.5 with a blight). **Drought** with the curve of F: without irrigation orto .43-.50, vigna .51, ulivi .40-.43; Normale .62, .71, .73-.77; Tutta .77, .87, .95-1.0.

## 3.5 Vigour
Moves by a thirtieth of the way each month to `0.12 + 0.55*(0.3 grano + 0.4 orto + 0.3 ulivi) + (tutelata ? 0.18) + 0.15*taste - 0.2*clamp01(pollution/90) - 0.25*clamp01(lost in 5 years / max(80, tiles) / 1.2)`. In the long games it stays between .49 and .86.

## 3.6 Losing the land
Zoning or building on a tilled tile adds to the **price of the plan**: `3 years of worth + plants (greenhouses at half) + old olives [0, 0, .5, 1.5, 3, 6] by age`, x3 with the land `tutelata`, x `clamp01((day - since - 720)/2160)`: two free years, then full in six more. One place for it: where `planCommand` in `src/core/commands.js` counts the trees to clear, for zones, places and lines alike. The preview says «Campi: 14 caselle, 31 ƒ ai contadini». It stands in the row `construction`; nothing is charged again when houses grow on the zone.
`tutelata` also: `fx.demandR` -0.012, 0.05 florins a year for each tilled tile, value +30% beside the fields. It is a price, not a prohibition.

# 4. The sea
Only with 45 tiles of sea or more in the worked area. `grounds = sea tiles/45`.
```
effort = boats * era * law / grounds                era 1900 .55, 1950 .85, 1975 1.25, 2000 1.6
law    = (fermo_pesca ? .83 : 1) * (resting ? .25 : 1) * (quota ? .8 : 1)
r      = 0.55*(0.35 + 0.65*averages.sea)
stock += (r*stock*(1 - stock) - 0.5*r*effort*stock)/12 + 0.0012           .03..1, starts .8
room   = 5 + 0.5 grounds + 6 marinas + 12 landings
boats -> min(room, 1.8 grounds) * clamp01((2*stock*(.6 + .4 sea) - .25)/.55)      1/60 of the way up, 1/30 down
fish   = boats * t(year) * stock * 1.6 * law        t 1900 5, 1950 12, 1990 20
```
Worth 0.9 florins a tonne; a person eats 18 kg a year. Measured: stock .8 at the start, .4-.55 after eighty years, 14 to 26 boats in the bay of Lampare.
The ordinance `fermo_pesca` keeps its effects on sea, industry and tourism; here it only takes part in `law`.

# 5. The table, and what the land gives
```
table = .25 pane + .35 orto + .12 olio + .13 latte + .15 pesce        each min(1, people fed / population)
taste = sqrt(table)
```
| Effect | Formula **[c]** | Existing variable |
|---|---|---|
| mood | `+0.010 taste` | `fx.approval` |
| health | `+0.015 taste` | `fx.health` |
| shops | `+0.010 taste` | `fx.demandC` |
| trade `conserve` | `d * (1 + min(.12, .10 taste + (press ? .02)))` | hook `market` |
| visitors | `0.05*sight + min(.12, 9*stays/tourism)` | `fx.tourism` |
| value | up to +6 within two tiles of tilled land (not of greenhouses), by count of 10 tiles of 25 | `field(sim, 'value')` |
| takings | `(product + fish) * taxes.I/100 * 0.7` | row `country` |

`sight = clamp01(tiles/500) * clamp01(variety/.7) * dirt`, variety `1 - sum(share^2)`: many crops are looked at more than one.
**Rooms on farms** from 1974: `stays = tiles/16 * (1974 0, 1995 .06, 2030 .16, 2100 .2) * (.4 + .6 sight)`. They are not short lets of `src/core/modern`: they take no home from anybody and are in no other count.
Farm families are not in `population` nor in jobs: the window says «vivono di campagna circa 90 famiglie» (`product/2.5/4`) as a figure of the country, beside and not inside the census.

# 6. City life
## 6.1 The calendar
From 150 people. `k = feasts/100`, `kk = k^0.6 * novelty`; novelty goes to `1 - 0.3*clamp01(k - 1)` by 1/24 a month: more money always gives something more, and always less (`kk` 1 at 100, 1.05 at 120, 1.08 at 150).
**A normal year of feasts is what today's game takes for granted**: with the default fund the effect on the mood is nil, above it people are pleased, below they miss them. Without this rule every city gained about 3 points of approval for nothing, which was measured and taken away.

| Month | What | small |
|---|---|---|
| January, February | nothing | 0 |
| March, April | «Mercato delle sementi» | .15 |
| May to August | concerts in the square | .20 to .45 |
| September to December | «Vendemmia in piazza», «Olio nuovo», «Luci d'inverno» | .10 to .35 |
| one between June and September, by the seed | **the feast of the town**, three days: «Festa della Polena», the old figurehead that the sea gave back | full |

```
cost        (12 + 0.009*population) * k         a year, row civic
fx.approval += (kk < 1 ? 0.012 : 0.020) * (kk - 1)
fx.tourism  += (0.02 + 0.10 feast + 0.04 small) * kk
goodwill    += 1.6*(kk - 1) in the month of the feast
crowd        = (feast ? .55 : .18 small) * population * kk + (feast ? .4 tourism)
```
With `festa_lampare` in force the three effects are x0.6: the ordinance has its own row, its own mood (+.038) and visitors (+.08) already. `canone_banchi` is untouched. A covered market of G (`c_market`) makes the small dates x1.2, no more; without G nothing is missing.
**Venue**: `k_fair`, else the arena, else the first `p_plaza`, else the oldest shop street; lowest building id. With crowds, on the day of the count (hook `crowd(T, sim)`, before `Traffic.commit`): `crowd * share * (1 - .5*clamp01(transit/160)) * 12 / streets within 7 tiles` vehicles on each of those streets, share .01 for a feast (a tenth of the crowd, three days of thirty), .25 for a great event.

## 6.2 The team
From 900 people. **The city team**, with a colour of the city and a name made from the town's: «Lampara di <città>», «Vogatori di <città>», «Polisportiva <città>», by the seed. Sport is never named: they play, at home and away. Three leagues of eight: **Girone dei Moli**, **Serie del Golfo**, **Lega delle Coste**. Rivals are neighbours of the gulf, then invented towns of the list the game has.
Fourteen rounds, September to May: `[2,1,2,2,1,0,0,0,2,2,1,1]` by month from January.
```
strength = 24 + 15*place + 16*(team/100)^0.7 + 7*log10(people/900) + 5*clamp((approval - 60)/25, -1, 1) + 4*schoolRatio
place    = arena 1, pitch .55, nothing .15           rivals 38 / 54 / 68, +-9 each season
result   d = (home - away + 3)/8:  won .76/(1 + e^-d), drawn .24, lost the rest;  3, 1, 0
goodwill +.06 won, -.05 lost;  first: up, +2.5 (in the top league a title, +3.5);  last: down, -1.5
cost     (18 + 0.0035*population) * [1, 1.5, 2.2] * team/100           a year
tickets  12 * supporters * .012 * [.5, 1, 1.6] a home match;  supporters min(9000 arena | 1500 pitch | 300, population * [.03, .05, .08])
fx.tourism += [0, .01, .025] in months with a home match
```
The arena keeps its 56 visitors and its leisure; the team adds only what is above. Nobody follows matches: one line in «Oggi», the table in the window, a notice only at the end of the season.

## 6.3 Great events
From 3,000 people, one at a time.

| Kind | Name | size | Ready for it, 0..1 |
|---|---|---|---|
| `regata` | Regata delle sette boe | 1 | .6 clean sea, .4 marinas (2) |
| `mestieri` | Esposizione dei mestieri | 1.1 | .6 industrial jobs/6000, .4 arena |
| `giochi` | Giochi delle coste | 1.5 | .7 arena (pitch .4), .3 transit/120 |
| `musica` | Settimana delle voci | .8 | .5 fairground (square .45), .5 feasts |
| `gusto` | Tavola del golfo | .7 | .6 taste x1.6, .4 fairground |
| `luce` | Mostra della luce | .9 | .6 culture, .4 value/150 |

```
visitors = (700 + 3.2*population^0.82) * size * (grande ? 1.5 : 1)        cost = 0.30 * visitors, in 24 monthly parts
won after 90 days with chance clamp((.12 + .75 ready + (grande ? .08)) * deals, .08, .9)         deals: DIFFICULTY[level].deals
held 720 days later:  good = clamp(.35 + .45 done + .2 ready +- .12, .2, 1.1)       done: 24 parts, half a part while the cash is in the red
income 0.13 a visitor who came (tourism) + 22% of the cost (grants);  tourism of the month + a tenth of them
good over .7: goodwill 4*good, fx.tourism .05*good (x1.4 grande), x.985 a month;  otherwise goodwill -2.5
```
Chance and what is missing are on the card before the bid: «Probabilità 64%. Manca un'arena.» An event in preparation waits, if a great blow of F is on, up to 180 days; the parts wait with it. The old proposal `regatta` stays; it is not made while an event is open.

# 7. Ceilings, purse, voices
- `fx.tourism` from I at most **.40**, `fx.approval` at most **.035**, `fx.water` at most .25. They go through the hook `effects`, worked out again each month, never summed on the last ones, and through the ceilings of all the systems together (INSIEME.md 4).
- Rows (`LIFE_LINES`): income `country` «Campagna e pesca», `civic` «Biglietti e feste»; expense `civic` «Feste, squadra ed eventi», `country` «Tutela dei campi». `book` writes them after `living`. Payments made once: `construction` (fields, answers), `tourism` and `grants` (events).
- Worries (`LIFE_ISSUES`): `campagna` up to .12 when more than 30% of the highest number of fields is gone, from the fifth year (x.4 if tutelata); `feste` up to .10 with the fund under 60; `folla` up to .12, `crowd/population * .06`.
- «Perché non cresce?»: `farmland` «Qui è campagna: serve una zona» on tilled tiles; nothing else, I never stops growth.

**Not counted twice**
| Already there | What I does |
|---|---|
| `state.tourism`, `inc.tourism` (`sim/economy.js`) | only the factor `fx.tourism`; no tourism row of its own |
| leisure, `caps.R` | feasts give none; only the buildings do, as all others |
| `m_vertical` (`src/core/modern`) | its 4,200 meals a day are not in `table`; it has its own health |
| `sim.boosts` | not used: `market` |
| `averages.sea` | read only |
| `goodwill` | small sums, x.94 a month by the present rule: a title is gone in two years |
| wetness | read only; F lowers it, I sees the harvest |
| G: `c_market` | x1.2 on small dates; its trade is of G |

# 8. Decisions
On the common desk, all of urgency 1 but the blight (2). None in the first 24 months. At least 240 days between two of I, none during a great blow of F, no `bid` while `times.season(sim).phase` is `down`. Money in the default: never.

| Kind | When | Choices: price, consequence | If nobody answers | Dept. | At most |
|---|---|---|---|---|---|
| `fields_law` | after 5 years, 120 fields, over 30% gone, 60 in five years | **Tutela i campi**: `tutelata`, goodwill +2, building there costs x3, demand for homes a little lower. **Lascia costruire**: goodwill -1 | Lascia costruire | piano | 15 years |
| `blight` | more than 60 tiles of olives, vines or lemons; chance .008 x `disaster` a month | **Taglia e ripianta**: .25 a tile, harvest .8 for 2 years. **Cura pianta per pianta**: .6 a tile, .9 for 1 year. **Aspetta**: free, .45 for 5 years | Aspetta | verde | 15 years |
| `nets` | stock under .42, more than 3 boats, no quota yet | **Fermo lungo**: 9 a boat, eighteen months at a quarter. **Quote**: 3 a boat, a fifth less for good. **Niente**: fewer fish, then fewer boats | Niente | verde | 10 years |
| `bid` | no event for 4 years, cash not in the red; chance .03 a month | **Candidatura sobria**: .8% of the income, then the cost in 24 parts. **Grande**: 1.6%, event x1.5. **No, grazie** | No, grazie | sindaco | 3 years, 6 after a no |
| `legacy` | the event is over | **Tieni un padiglione**: a free `k_pavilion` to place within 2 years (then its running cost), goodwill +1. **Vendi le strutture**: 15% of the cost, goodwill -1.5. **Smonta tutto**: nothing | Smonta tutto | sindaco | each event |

Two questions were cut after counting them all together: `club` (a sponsor for the team: the most frequent after `bid`, and the slider of the fund says the same) and `village` (rare, and it took 64 fields at one stroke).

The price of every choice is a round figure in florins on the card, and the whole cost of an event is there before the bid.
**Drought is asked by F only.** While it lasts, the answer of F holds for the hose too: Razionamento `cover` 0, Risparmio half, Niente as set. F asks only if water would be short by over 3%; otherwise the setting holds. Its card gains one line: «I campi: senz'acqua il raccolto si dimezza.» Without F there is no question: natural dryness never reached the fields in any of the long games. The prototype still has a question of its own, which this replaces.

**Measured**, all of I: **0.19 to 0.48 a year**, most often a quarter (section 13). The one that comes most is `bid` (one in 7 to 10 years); `club`, one in 12, is in these figures and is no longer asked.

# 9. Buildings
In the way of `INPUTS`; prices are those `derive` gives.

| Id | Name | Inputs | Price, year | Effect | Look |
|---|---|---|---|---|---|
| `k_press` | Frantoio e cantina | `size [2,2], cover .4, floors 1, finish 'capanno', kit 130, staff 12` | 220, 35 | vines and olives x1.2, `conserve` +2%; one counts | long low shed, a stone wheel under the porch, barrels in rows |
| `k_landing` | Approdo delle lampare | `size [2,1], cover .2, floors 1, finish 'tettoia', kit 105, staff 5`, coast | 130, 14 | room for 12 boats | wooden jetty, nets drying, boats with lamps |
| `k_pitch` | Campo della domenica | `size [3,2], cover .06, floors 1, finish 'tettoia', green 1, kit 28, staff 3, places 330` | 115, 9 | `place` .55; leisure 1,980 | grass field, chalk lines, one wooden stand |
| `k_fair` | Prato delle feste | `size [3,3], cover .03, floors 1, finish 'tettoia', green 1, kit 55, staff 3, places 260` | 185, 10 | venue; readiness for `musica`, `gusto`; leisure 2,340 | meadow with poles for lights and a round platform |
| `k_pavilion` | Padiglione del golfo | `size [3,2], cover .45, floors 1, finish 'opera', kit 160, staff 14, minutes 10, by 'piedi', places 420` | free once for each event, 40 a year | leisure 2,520; `mestieri` and `luce` ready +.2 | glass hall with sail-shaped roof |

All `verde`, but `k_press` piano. A cistern for the fields was cut: the setting of the water does its work. In the catalogue they carry `system: 'country'`: hidden and refused without the slot; one already there stays if the system is switched off, with leisure and jobs only. E wears them as public buildings.

# 10. Commands
| Command | Input | Department |
|---|---|---|
| `country` | `{ part?: land\|town }`: fields by crop with last harvest and next month, table with its five parts, sea, water asked, settings, what building over fields cost in the last year; calendar of the next 12 months, team, table of the league, event, chances | read |
| `set_country` | `{ land?, water?, stays?, feasts?, team? }`, the last two 0..150 | land piano; water acqua; the others verde |
| `set_life` of the common ground | the switch of I | owner |

A mixed `set_country` needs every department it touches. All through `ctx.live`; the yearly cost of the two funds is `yearly` for the ceilings. Answers: `answer_matter` of the desk. A brush to plant by hand was cut: it was never needed, and cost a command, a tool, a bit of the layer and an undo of its own.

# 11. Interface
- **Window «Campagna e feste»** in `'La città'`, `shift+KeyK` (not in the list of VITA 1.8; R, Q, E, W, A, S, D, F turn and move the camera while held, so they are out). Two tabs.
  - *Campagna*: «571 campi, 109 incolti. Dal territorio arriva il 6% di quello che si mangia.» Five bars with name and figure (pane, orto, olio, latte, pesce); a strip of twelve months with sowing and harvest; then «Campi: Aperti / Tutelati», «Acqua ai campi: Niente / Normale / Tutta» with cost in water beside it, «Stanze nei poderi».
  - *Feste*: the next three dates; two sliders «Feste» and «Squadra» with florins a year; the table of the league; the event with what has been done and what is missing.
- **Main words**: «Raccolto dell'olio: buono, 1,08 volte il solito.» «Gli orti hanno avuto sete: raccolto a metà.» «Costruire qui: 14 campi, 31 ƒ ai contadini.» «Le reti tornano leggere: 14 barche, pesce al 41%.» «Stasera la Festa della Polena: 15.600 persone in piazza.» «La squadra sale in Serie del Golfo.» «Abbiamo i Giochi delle coste, fra due anni.» «Candidatura non accolta: mancava un'arena.»
- **Map** `crops` «Campi e colture»: eight colours **and** eight patterns (rows, dots, waves, grid), incolto plain; the figure under the pointer says crop, age, last harvest, price to build. Told as text by `api/life/maps.js`: tiles for each crop, and by district when there are any.
- **Newspaper**: harvests under .5 or over 1.1 (one a year at most), the feast, promotions, titles, events, the old olives felled for a street. At most one item of I a month.
- **Return summary**, titles that stand alone: «Tenuta la Regata delle sette boe: 18.200 visitatori, 2.400 ƒ di incasso»; «La squadra ha vinto la Lega delle Coste»; «Costruiti 38 campi in quattro anni»; «Ulivi malati: nessuna risposta, raccolto dimezzato fino al 1956».
- **For programs**: `status.country = { fields, idle, table, water, stock, land }`, `status.civic = { feasts, team: { league, rank }, event }`; `problems`: `dry_fields`, `farmland_lost`, `empty_nets`, `blight`, each with the command or matter that helps.
- 360 px: tabs, one column; the league shows place, name, points. Reduced motion: no moving crowd, fields change at once.

# 12. On the map
`src/render/life/country.js`, `null` without the layer.
- **Fields**: one more texture of the ground, sampled from `world.farm` as the zones are, with a pattern for each crop and a colour for each month: wheat green in March, gold in June, stubble in July; vines red in October. The month comes from the clock: no rebuilding when it changes. Olives, lemons: instances of the trees that exist, 1 every 2 tiles near the camera, none beyond the distance at which trees go. Greenhouses: one box each 2 tiles, instanced.
- **Feast**: 6 to 20 stalls and a string of lights at the venue, 200 people at most, from the pool of people of the street; the day of the feast only at the usual speed, a fixed scene when time runs fast.
- **Boats**: the ones that exist, with lamps at night, as many as `min(12, boats/2)`.
- Budget: at most 4 more drawing calls, no more than 3% of the frame in the usual view.

# 13. What the measures say
**The same saved town for 7 years, nobody building, disasters off** (means of the last 6 years; careful has the five buildings, funds 120 and 100, all irrigated, land tutelata; off is today's game).

| Town | | approval | visitors | congestion | people | net a year |
|---|---|---|---|---|---|---|
| Lampare 1910 | off / ignore / average / careful | 60.5 / 61.3 / 61.2 / 63.4 | 27 / 29 / 29 / 41 | .162 / .167 / .166 / .162 | 6,890 / 6,970 / 6,910 / 6,920 | 1,464 / 1,410 / 1,431 / 1,030 |
| Lampare 1930 | | 68.6 / 70.3 / 71.2 / 72.3 | 1,497 / 1,645 / 1,702 / 1,728 | .242 / .243 / .243 / .243 | 33,700 / 33,650 / 33,800 / 33,680 | 6,432 / 6,370 / 5,642 / 4,972 |
| Lampare 1950 | | 47.6 / 49.2 / 50.0 / 51.1 | 2,215 / 2,431 / 2,500 / 2,537 | .285 / .287 / .285 / .285 | 36,010 / 36,350 / 36,140 / 36,280 | 4,362 / 4,454 / 3,401 / 2,840 |
| Lampare 1970 | | 46.6 / 48.3 / 47.6 / 51.4 | 3,420 / 3,723 / 3,733 / 3,907 | .249 / .252 / .251 / .253 | 25,410 / 25,620 / 25,520 / 25,400 | 4,520 / 4,404 / 4,386 / 3,501 |
| Mareggiata 1960, hard | | 45.8 / 45.7 / 46.3 / 47.2 | 444 / 480 / 524 / 484 | .251 / .255 / .263 / .256 | 42,160 / 42,530 / 42,510 / 42,280 | 14,326 / 14,056 / 13,121 / 13,620 |

- Who ignores everything gets from 0 to 1.7 points of approval and 8 to 10% more visitors, and pays at most 1.5% of the income. The careful mayor gets 1.4 to 4.8 points and pays 2 to 12% of the income: a preference, not a better way to earn.
- With both funds at zero, no water and no rooms, approval is 3 to 5 points under today's game: the price of a town without feasts.
- Population stays within 2% of today's. **Disasters must be off in such a comparison**: a waterspout drawn in one run and not in the others took 20,000 people out of one of them, and looked like an effect.

**Six seeds from 1908 to 1970**, small Lampare, the automatic mayor, disasters off, means at the end of each decade from 1919 to 1969: without I 36,100 people and approval 63.5; with I, nobody answering, 36,600 and 64.0. Single towns differ by tens of thousands of people in either direction from one decade to the next: no conclusion can be drawn from one game, nor from the last year of a few.

**Whole histories** with the automatic mayor, disasters on. These ran before the default fund was made neutral, so their approval is about 1 to 3 points high; questions, events and leagues do not depend on it:
| Game | Hand | Years | Questions a year | Events held | Up / down / titles | Lowest approval, months in the red |
|---|---|---|---|---|---|---|
| small, Lampare, seed 7 | careful | 84 | 0.38 | 8 | 5 / 3 / 16 | 44, 0 |
| | average | 84 | 0.33 | 5 | 14 / 13 / 0 | 46, 0 |
| | ignores | 84 | 0.24 | 0 | 8 / 6 / 3 | 45, 0 |
| small, empty land 1908, seed 42 | average | 82 | 0.27 | 4 | 10 / 9 / 0 | 50, 0 |
| small, Litoranea, seed 9, nobody building from 1984 | ignores | 60 | 0.30 | 0 | 10 / 9 / 0 | 41, 0 |
| medium, Mareggiata, hard, seed 11 | average | 50 | 0.38 | 4 | 4 / 2 / 5 | 54, 0 |
| small, Ritorno, easy, seed 4 | careful | 52 | 0.48 | 4 | 3 / 1 / 11 | 65, 0 |
| | ignores | 52 | 0.37 | 0 | 5 / 3 / 3 | 59, 0 |

**The team alone** (with `strength` of 6.2), 200 seasons, 30,000 people, seasons in the first / second / third league: fund 0 and no ground 164 / 36 / 0; default fund and no ground 35 / 162 / 3; with the pitch 3 / 146 / 51; with an arena 1 / 49 / 150; arena and fund 100, 1 / 10 / 189 and 22 titles; arena and fund 150, 66 titles.

**Great event** in a town of 33,900 (1930): visitors of the month x2.4 (sobrio) and x3 (grande), mean congestion .206 to .212-.216, mean trip unchanged within .1 minutes, approval +2 to +3 after three months. The load is felt around the venue, not in the city.

# 14. Cost of a month
Prototype, on a machine that was running other work (so only the ratio means something): 1.3 to 5 ms against months of 90 to 190 ms, **1.4 to 5%**, most often 2.5%. It counts everything again each month; the product must not:
- the monthly pass over the area (free tiles, crops, pollution) is one loop over `sim.area`, `yield` every 4000 tiles;
- distances from the road only for the twelfth of the squares that thinks, or when a road has changed;
- value beside the fields once a month, kept for the two days on which `field` is asked.
Ceiling for the builder: **3% of a month**. Venue, league, sea, events are arithmetic.

# 15. Common ground needed
1. The desk and the hooks `effects`, `market`, `rain` (INSIEME.md).
2. New hook **`crowd(T, sim)`**, last thing before `Traffic.commit` on the day of the count: may add to `T.flow` of streets, no more.
3. The layer `world.farm` beside `world.district`, in the places named in section 2; no `edit.farm`.
4. **Price of taken land**: `takes(game, tiles) -> { cost, note }` asked by `planCommand` for zones, places and lines. H (unlicensed building) must clear the layer too, by the same function, without the price.
5. `system: 'country'` in the catalogue, read by the palette, `planCommand` and `status`.
6. The switch at the founding and in the options.
Getters used if present: `times.dryness(sim)` and the answer to the drought (F), a blow that is on (F), `c_market` (G). `country.table(sim)` and `country.readiness(sim, kind)` are given to others.

# 16. Acceptance
1. Without the slot: saves, prints and frames byte for byte as today; `world.farm` is null and no building of section 9 is offered.
2. With it, `sim.rng` gives the same sequence of numbers when asked the same questions; `country` uses only its own.
3. Same seed and commands: same slot and same layer after 30 years, through save and reopening, three strips of land added in the middle, and in the page of a visitor.
4. Undo of a zone on fields gives back fields, ages and florins. 
5. 20 seeds, 50 years: tilled tiles never on water, trees, streets, zones, buildings; tilled share of the reachable land within .25-.95; no crop over 65% where the ground has both plain and hill.
6. Harvests in usual years: mean .8-1.05 for each crop; with F's drought and no irrigation orto and ulivi under .55, with Tutta over .75.
7. A city short of water gives none to the fields in that month, and says so.
8. Preview price of a zone = what is taken from the cash, to the hundredth; the second building on the same tile pays nothing.
9. Paired towns (`proto-i-pair.mjs`, calm): ignoring gives from -1 to +3 of approval, at most +12% visitors, population within 3%, at most 3% of the income; funds at zero never lower approval by more than 6.
    And over 8 seeds and 60 years the mean of the decades of population stays within 8% of today's.
10. Questions of I between .15 and .5 a year over 80 years, never two in 240 days, none during a blow; every default free of charge.
11. Easy, 50 years, no answers and nothing touched, 8 seeds: no more bankruptcies than without I.
12. League: 14 rounds a season, points of the 8 add up; with fund 0 and no pitch, never in the top league over 50 seasons; with arena, fund 100 and 30,000 people, in the top one at least 8 seasons of 10.
13. An event is held only after a yes; its cost over 24 months is that of the card within 1%; one at a time.
14. A hostile slot or layer opens; lists stop at their ceilings; slot under 20 kB, layer under 1% of the save.
15. The map `crops` can be read in grey; the window works at 360 px, by keyboard, at 200% text.
16. No name of a real team, feast, saint, competition or town (list of words in the test).
17. Time of a month within 3%.

# 17. Open risks
1. **Not prototyped**: price of fields inside `planCommand` (the prototype takes it at the end of the month), the layer in save and growth, undo, the free pavilion, the feast calendar with G, answers of F for the hose, the common desk, all the drawing.
2. **Cost of the monthly pass** goes over 3% in small towns as the prototype does it: section 14 is a condition, not advice.
3. **Everything that pleases adds up.** E, F, G, H and I each move `approval` and `tourism`. I is neutral at its defaults; the others must be tried together, with the same paired script, before turning them all on.
4. **Visitors +8-10% for all** remains: it is the sight of the land and the feasts. If the whole is too rich, lower `0.05 sight` first, then the `0.02` of the feasts.
5. **The load of an event is small** on the city's figures (+.006 to +.010 of congestion). If testers do not feel it, raise the share .25, never the days.
6. **Fields are poor beside houses**: a tile of wheat gives a tenth of a florin. `tutelata` is chosen for looks, table and value, and the window must say so, not promise money.
7. **Farmers' squares show** on flat ground as 4x4 blocks: the drawing should break edges with paths and hedges, without changing who works what.
8. Questions of all systems: E and F under .5 a year, I about .3, G at most .6, H at most .8 by their own documents: about 2 a year together, far from the ceiling of one a month. Tried together they are 1.0 to 1.6 a year (INSIEME.md 9); `club` and `village` are gone all the same.

# 18. As built
`core/life/country.js` (hooks, questions), `country-land.js` (fields, water, sea, table), `country-town.js` (calendar, team, events), `country-view.js` (what windows, commands and advisors read), `country-news.js`; `api/life/country.js`; `ui/life/country.js` and `.css`; in `render/life`: `country.js` (entry), `country-ground.js` (the colours of the months, inside the ground), `country-props.js` (vines, trees, bales, greenhouses), `country-feast.js`, `country-glow.js` (lights of the evening), `country-tint.js` (the map), `country-models.js` (the five buildings).
Tests: `tests/country.test.js`, `tests/country-view.test.js`, `tests/life-cases/country.js`. Measures on the real code: `scripts/country_years.mjs` (whole histories), `scripts/country_pair.mjs` (the same town with and without). In a browser: `scripts/ui_country.mjs`.

**Different from the design**
- `sign` (0..11) is one figure more in the slot: the month of the feast and the name of the team come from the seed, and a visitor is not told the seed.
- Care pays back more than in the prototype: feasts over the usual please more (`T.please` .17, it was .02), and a country in good health is worth a little mood of its own (`L.pride`, up to +.014 and down to -.010 around a vigour of `L.usual`). The ceilings of section 7 are applied to the parts themselves, so the parts the window tells add up to what counts.
- `fields_law` is asked when over a quarter of the fields is gone and 30 in five years (it was 30% and 60: in small towns it never came). `bid`: chance .05 a month (it was .03), and four years of rest after a no (it was six).
- With a drought that nobody has answered yet the fields keep the water that was set. The window says why they have less, and the card of F says what each answer does to the fields.
- «Houses drink first» counts only when the water itself is short (supply under demand). Houses without a pipe are in `shortage` too, and left the fields dry in cities with water to spare.
- In the drawer «Svago» the five buildings stand under a heading of their own, «Campagna e feste».
- The free pavilion is a placement with no price within two years, by the ordinary tool.
- The film of the city shows the fields by crop with their rows, all in one season.
- In the walking view fields, trees, stalls and lights are the same as on the map; nothing was made for it alone.

**The same town for 8 years, nobody building, disasters off** (means of the last 6 years; careful: funds 125 and 100, all irrigated, four of the buildings, answers to every question; "nothing": both funds zero, no water, no rooms).

| Town | | approval | visitors | people | net a year | income a year |
|---|---|---|---|---|---|---|
| Lampare 1935, seed 7 | off / ignore / careful / nothing | 51.8 / 53.3 / 56.1 / 48.2 | 2,107 / 2,327 / 2,448 / 2,233 | 30,071 / 30,481 / 30,121 / 30,318 | 1,156 / 1,222 / -112 / 1,389 | 15,772 |
| Lampare 1950, seed 3 | | 45.6 / 46.6 / 49.4 / 41.4 | 2,304 / 2,509 / 2,599 / 2,397 | 18,675 / 18,862 / 19,026 / 19,675 | -2,773 / -2,753 / -3,316 / -2,265 | 9,599 |
| Empty land, 1960, seed 42 | | 44.0 / 45.7 / 48.4 / 40.8 | 2,034 / 2,206 / 2,323 / 2,103 | 40,620 / 40,630 / 40,567 / 40,207 | 4,444 / 4,444 / 3,093 / 4,521 | 22,729 |
| Lampare 1975, seed 21 | | 49.0 / 49.1 / 51.5 / 44.0 | 3,549 / 3,788 / 3,904 / 3,603 | 48,414 / 48,212 / 49,200 / 48,322 | 9,645 / 9,015 / 7,989 / 9,461 | 30,517 |

Who ignores it: 0 to +1.7 points of approval, 7 to 10% more visitors, at most 2% of the income. Who takes care: 2.4 to 2.8 points over who ignores it (2.5 to 4.4 over a city without), for 3 to 8% of the income. Care gives approval, not money.

**Whole histories**, 1908 to 1985, the automatic mayor, disasters on (four towns: small Lampare seeds 3, 7, 21, small empty land seed 42), before the last change to the questions:

| | off | ignore | careful |
|---|---|---|---|
| mean approval | 64.2 | 67.4 | 70.6 |
| people at the end, mean of four | 41,900 | 48,400 | 59,400 |
| questions a year | - | .10 to .13 | .29 to .31 |

Nobody went bankrupt. After that change, two of these towns to 1970: .11 and .13 questions a year for who ignores them, .27 in both for who answers. The first is under the .15 of section 16 on purpose: the desk asks less often what is never answered. The approval of the careful is over that of who ignores it in all four, by 1.5 to 5.3 points; the people at the end differ by tens of thousands between two runs of the same town and prove nothing.

**With all six systems on** (`--all` of the two scripts: the other five at their defaults, nobody answers for them).

| The same town for 8 years | without I / ignore / careful / nothing | visitors | net a year |
|---|---|---|---|
| Lampare 1935, seed 7: approval | 51.3 / 52.3 / 55.6 / 48.1 | 2,326 / 2,532 / 2,655 / 2,447 | -337 / -389 / -1,602 / -197 |
| Empty land, 1960, seed 42: approval | 41.6 / 42.6 / 45.8 / 38.2 | 2,275 / 2,435 / 2,558 / 2,325 | 1,896 / 1,881 / 335 / 2,366 |

The common ceiling of approval does not swallow what care gives: 3.2 and 3.3 points over who ignores it.

| 1908 to 1980, the automatic mayor | without I / ignore / careful |
|---|---|
| mean approval, seed 7 and seed 42 | 60.3 / 62.2 / 65.1 and 59.3 / 62.2 / 69.1 |
| questions a year of I | - / .10 / .26 and - / .10 / .28 |
| questions a year of all six | .67 / .76 / .93 and .64 / .76 / .85 |

**A drought of F** in a medium town (one spring, 7 months without rain), last harvest of vegetables / vines / olives / lemons: no drought .88 / .97 / 1.07 / .87; water on Normale and no answer .69 / .71 / .79 / .66; «invito» .57 / .57 / .63 / .51; «razionamento» .45 / .42 / .45 / .35; with Tutta and no answer .88 / .91 / 1.01 / .86. The fields asked the mains for 4.3% more (Normale) and 7.2% (Tutta); the window had said 4.7 and 7.8.

**Cost of a month**, everything of I together (a profile of 12 months of the demo towns, other work running on the machine): small 6.4 ms of 291, 2.2%; medium 3.5 of 215, 1.6%; large 4.4 of 252, 1.7%. The monthly step alone: 3 to 5 ms on land of 128, 512 and 1024 with one town; 29 ms of 6,750 to 8,550 on 1024 with 41,000 buildings and 16,000 fields, in turns of 19 ms at most; 7.5 ms on empty land of 4096. Land of 8192 was not tried.
**Cost of a picture**, a page of 390x844 at the low quality a phone gets, on an integrated Intel UHD 630 shared with other work. Trees, vines and stalls: one or two calls, a few thousand triangles, no time that can be told from the noise. The ground with its rows, when fields fill the whole screen: .4 to .9 ms more on 3.5 to 4.9 of the card (the emptied and the full ground in turns, same page). On land of 1024 with 25 villages and 27,600 fields, the processor slowed four times: 34 to 60 ms a picture with all six systems, 38 to 68 with the other five, 41 to 71 with none: the difference between two runs is larger than the difference between the cities. On a real phone it was not measured. The six systems together take 3.7 to 6.8% of a month (I: .9 to 2.2).

**Weak points**
- Care does not earn money, it costs a little; only events bring some back.
- The visitors 7 to 10% more for all (section 17, point 4) are still there.
- On average years the difference between giving water and not giving it is small: it is seen in a drought, which comes once or twice in seventy years.
