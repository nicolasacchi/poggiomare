# J. Vocations (Vocazioni)

**Built.** This is what the code does: where the two differ, the code is right and this page is to be corrected. The prototype it was tuned on stays in `scripts/proto-voc-model.mjs` (mechanism and table), `scripts/proto-voc-run.mjs` (inside a long game of the automatic mayor), `scripts/proto-voc-all.mjs` (many games); the same games on the real code: `scripts/vocation_games.mjs`. The page in a browser: `scripts/ui_vocation.mjs`.
Common ground, words (*place*, *name*, `figure`, `closed`, `ctx.live`, hooks) and rules R1-R6: [docs/VITA.md](../VITA.md). The desk of decisions, hooks, order of the month, ceilings: [INSIEME.md](INSIEME.md), which wins where the two differ.
Slot `state.vocation`. Files: `src/core/life/vocation.js` (the month and the hooks), `vocation-table.js` (constants, table, prices, money, words: data and pure functions, read by core, page and renderer alike), `vocation-view.js` (what is told), `src/api/life/vocation.js`, `src/ui/life/vocation.js`, `src/render/life/vocation*.js`. Every constant is in `P` at the head of the table.

# 1. In one page
- Workshops, offices and shops may have a **trade**: today's workshop of the `officine` may build engines, an office may write programs. An ordinary firm has none and is exactly what it is today.
- Trades belong to **eight vocations**. For each the city has a **strength** 0-100 made of four things: craft (slow), name (slow), nearness of like firms, supply chain. Strength draws more firms of that vocation, up to a ceiling shared by all: a city is strong in one or two, never in all.
- The mayor may choose a **direction** and an effort, draw a trade district, build a seed, answer when a large company looks for a town. He may also do nothing: then the city takes on some colour from what it already is, and stays varied.
- A vocation strong for two years gives a **title**. It is never bought. It is lost after five weak years.
- Markets change. Each vocation has a first chapter that fades and a second that opens (engines to electric drives, yards to platforms). The city asks **once** what to do about it.
- Living on one trade pays while it goes well and hurts when it does not. Living on many is safe and plain.
- Each town has **roots**: from its seed, two trades come easier and two harder. So the same choice is not the best one everywhere, and the window says which they are.
- Asked of the player: about 4 questions in 150 years, 8 at most in the measures.

# 2. State
The shape is `vocation` in `src/core/life/shapes.js`. In words:
```
effort 1..3 (2), train 0..150 (100)       count only with a direction
goal?   one of the eight                  the direction; absent = none (default)
from?   day of the last new direction     it is heard little by little over two years, and blocks another one for 720 days
since, rng (dark)                         its own SimRng, seed hashSeed(seed + ':mestieri')
v       { k: { craft fame turn cyc lived grief share near chain place seed market power zoned level held low
               stance? shield? title? called? crisis? } }                            the month writes it: figure
bid?    { k name jobs odds until to full pay* aid* }                                 a company that is choosing (* closed)
lead?   { k name jobs first until day mood id? aid* leaving? }                       the large company in town
young   up to 8 { id k name day rent big? }          past: up to 40 { day kind k n? at? }
sum     { work trades{n: workers} dep best season open hill born shut dear grown told cost* gain* }
```
2 to 4 kB in a played city (2.1 to 4.1 measured), under 6 kB at the bounds. No tile and no square is kept: nearness is worked out each month. Rounded to 6 decimals where it adds up slowly (craft, fame, turn, cyc, lived), to 4 elsewhere.

**Building field `trade`**: the number of the trade (section 4; numbers are never reused), only on grown shops, offices (sector C) and workshops of the right sector. Absent = an ordinary firm.
- `check` takes away a `trade` that does not exist, on a home, on a building not grown or on a workshop of another sector; `lead.id` and `young` whose building is gone; a `from` in the future. Without the slot every `trade` goes. An answer out of bounds (effort 99) makes the whole slot invalid, as for every slot: it is dropped and the trades with it.
- Rebuild and merge: `held` and `handed`, called by `growth.js`, carry the trade most of the people had, the large company and the first young firm to the new building.
- **Undo** covers `goal`, `effort`, `train`. All else is a figure. **Visitors** see all but what is `closed`.
- **Chance**: only its own generator and hashes. `sim.rng` is never touched.
- **Off**: the slot goes, every `trade` and the rules `trade` and `relief` of the districts go; seed buildings stay, with upkeep, without effect.

# 3. The monthly step
`month(sim)`, generator, the last of the six (INSIEME 4). Reads the buildings once (`yield` every 500). In this order.

## 3.1 What is counted
`W` = workers of grown C and I buildings, at least 1200. `w` = those with a trade of the vocation. `share = w/W`. `sec[s]` = workers of the industrial sector `s`. `n(type)` = open public buildings of a type. Below `has(type, per) = min(1, n(type)*per/max(60, w))` and `sect(s, q) = min(1, sec[s]/(max(60, w)*q))`.

## 3.2 Place, 0..1: what the land and the town offer
`links` = links with the outside / 3; `eq` = eq/eraEq - .35; `coast` = `sim.coastShare`/.2; `hill` = land over 5 above the sea /.35; `open` = land without zone, street or building /.5; `air` = 1.25 - pollution/60; `safe` = 1.4 - crime/60; `value` = (value - 40)/110; `sea` = clean sea; `culture` = `sim.cultureReach`; `health` = health/130. All held to 0..1. `hill` and `open` are read one tile in nine, once a year.

| Vocation | Place |
|---|---|
| Motori | .4 links + .3 eq + .3 open |
| Digitale | .45 eq + .2 value + .15 safe + .2 links |
| Mare | 0 without a coast; .6 coast + .4 min(1, .4 + portPower/30) |
| Sapori | .35 open + .3 air + .15 coast + .2 (1 - 3 thirst) |
| Salute | .45 eq + .25 air + .3 health |
| Arte | .3 value + .3 culture + .2 safe + .2 max(coast, hill) |
| Turismo | .4 coast + .2 sea*coast + .15 air + .1 safe + .15 hill |
| Energia | .3 hill + .3 coast + .2 eq + .2 open |

## 3.3 Supply chain, 0..1: who works beside it
`teach` = max(collegeRatio, min(1, n(v_istituto)*2400/max(1200, population))).

| Vocation | Chain |
|---|---|
| Motori | .3 sect(fonderie, .35) + .2 sect(officine, .5) + .25 teach + .25 max(links/2, portPower/20) |
| Digitale | .3 fibre (before 1999: links/2) + .3 teach + .2 (has(v_calcolo, 700) + has(m_datacenter, 2500) + has(m_datasea, 1500)) + .2 sect(strumenti, .25) |
| Mare | .35 portPower/16 + .2 sect(telai, .25) + .2 sect(fonderie, .2) + .25 (has(p_marina, 500) + has(t_ferry, 350)) |
| Sapori | .3 sect(conserve, .3) + .3 open/.45 + .2 leisure/(1.4 population) + .2 visitors/(5% of population) |
| Salute | .3 healthRatio + .3 teach + .2 sect(saponi, .3) + .2 sect(strumenti, .2) |
| Arte | .35 culture + .2 leisure/(1.4 population) + .2 sect(telai, .25) + .25 visitors/(5% of population) |
| Turismo | .35 (has(p_beach, 160) + has(p_marina, 500) + has(s_museum, 400) + has(p_zoo, 500) + has(hw_belvedere, 400)) + .25 (links + airPower/10 + ferries)/4 + .2 shops and offices/(2.5 w) + .2 (1.5 - crime/40) |
| Energia | .4 clean share of the power produced + .25 (officine + strumenti)/(w/2) + .2 teach + .15 spare power/25% |

In Sapori the fields are `max(open/.45, 3*country.table(sim))`: with I on, a farmland that is looked after counts more than empty land.

## 3.4 Nearness, craft, name, strength
```
near   squares of 8x8 names; for each square with workers of the vocation, those in it and in the eight around, over H = clamp(.4 w, 120, 2500), at most 1;
       mean weighted by workers * (1 + .25 * part of them in a trade district) * min(1, w/120)
learn  = clamp01(1 - (skill - eq)/60)
seed   = clamp01(.7*c(1500 n(own seed)) + .1*c(660 n(helper)) + .15*c(1300 n(v_istituto)) + .1*c(1500 n(v_fondo)))        c(x) = clamp01(x / max(500, .12 W))
Craft  goal = share^2/(share^2 + .11^2) * (.7 + .3 learn) + .10 seed + (direction: .06 train/100)
       up   (goal - craft) * pace*(1 + .4 seed + .35 train/100 if direction)/250 a month        down /340
Name   goal = (craft*(.35 + .3 near + .3 chain) + .12 large company + .08 title + .03 founders grown, at most 3) * clamp01(.15 + .75 market)
       up   /150 a month      down /200
Strength = .40 craft + .25 name + .35 sqrt(craft)*(.4 near + .6 chain)
```
Its own building is the heart of a seed: helpers and the two that serve every trade give a third at most. Craft and name are what a city has learnt: they take 20 years to come and 30 to go. The third term cannot be had without craft: a fine port in a town that has never built a boat is worth nothing by itself. `W` never falls faster than 1% a month in these shares: a town that has just lost people is not suddenly famous.

## 3.5 Market
`first(year)` and `second(year)` are curves of the table. `market = (first*(1 - turn) + second*turn) * (1 + cyc)`, +.12 while defended. `cyc = clamp(.975 cyc + (chance - .5)*.07*shock, -.4, .3)`. With F on `cyc` counts half and the market is multiplied by `1 + .18*shock*times.level`: the seasons of the economy do a part of what chance did alone. Tourism has the season of the year as well: 1.02 / 1.20 / .92 / .72 from spring.

## 3.6 From strength to firms
```
A      = roots * market*(.12 + .88 place)*(.3 + .9 strength)*(.55 + .45 learn) * (1 + push*heed + .30 seed + zone + .10 large company)       half under 900 people
roots  = 1.25 for two vocations, 1/1.25 for two, 1 for four: by hashSeed(seed + ':radici:' + vocation), the same for ever
push   = 0 / .3 / .5 / .7 by effort, only for the direction; heed = days since it was chosen / 720, at most 1
zone   = (.09 + .002 relief%) * min(1, workers in the trade districts of that vocation / 200)
target = .44 * A^2 / (1 + sum of A^2 of all eight)
```
.44 is the ceiling of all trades together: over half of every city stays ordinary. The square and the common sum are why there is no runaway: who pushes one takes from the others. A town that has just shrunk may stand over it for a while.
Each month a vocation may gain at most .4% of `W` in workers. In order of `A`:
1. Which trade: weights of the table; trades of chapter 1 weigh `1 - turn`, of chapter 2 `turn` (from .05 on), the others 1. The trade furthest under its part first.
2. Which building: an ordinary firm of the right host (workshops: of the right sector; shops and offices: any), with people, at most 1.6 times what is missing (or 30). The highest `2*min(1, like workers in the nine squares/300) + 2 in the trade district + .3 if dense`.
3. No such workshop left: **one a month in the whole city** changes `sector` among those whose trade sells badly (`demand < 1.05`).
4. A trade that is over its part (by 12% of the target or 20 workers), or a vocation over its target by 12%, gives back a few, the loneliest first: ordinary firms again. Nobody is dismissed by this step: work and closures stay of demand, as today.

## 3.7 Levels and title
| Level | Strength | Name |
|---|---|---|
| 0 | under 25, or share under 4% | «Nessun mestiere in vista» |
| 1 | 25 | «Qualche bottega» |
| 2 | 42 | «Un mestiere di casa» |
| 3 | 57, share 10%, 300 workers, 8 firms, among the two largest | «Conosciuta nel golfo» |
| 4 | 82, the title, share 15%, market .8 | «Una capitale» |

**Title**: 24 months at level 3 (a month below takes back two), 1500 people: good will of the people +4. **Lost** after 60 months under .47: -2. At most two at a time follows from the conditions of level 3.

## 3.8 The second chapter
Starts when `second > .3` and either `second > first` or an answer was given. If strength is over .42 and share over 7%, the desk asks (`voc_turn`, section 6); until then, and for a small vocation, it goes as «Lascia fare».
```
turn += r * (.45 + .55 min(1, craft/.4)) * (.7 + .5 seed) / 150        r: Rinnova 1.5; Lascia fare .22; Difendi .1 for eight years, then .22
craft *= 1 - .0012 r                                                   what is learnt anew is partly unlearnt
```
7 to 12 years with Rinnova, 45 to 65 without. In between the market is the mean of an old thing nobody wants and a new one not yet known: this is the slump of a town that lived on one trade. While the town is saving («in economia») Rinnova is paused and paid nothing.
**Memory.** `lived = max(share, .985 lived)`: how much of the city lived on the trade, forgotten in about ten years. `grief = (lived - .08) * clamp01((.75 - market)/.4)`: hands that do not turn to something else at once. It takes demand (.24 for a trade of workshops: all from industry, half from shops), mood (.14), and makes machines stand still (`automation` up to -50% times grief).
**Rebirth** of a lost title is by the same way: craft fades slowly, so a town that was great and turns late climbs in half the time of a new one.

## 3.9 What it gives and what it takes
`x = min(1, share/.2)*(.4 + .6 strength)`; `m` = market, for tourism with its season.
```
worth  = gain*strength*min(1.4, m)*(.5 + .8 seed)
income = taxes paid by the workers of the trades (each at its own rate) * .7 * 10 * worth * era      a year; era 1900 .86, 1950 1, 2000 1.08, 2150 1.2
       + large company: its people * mean rate of the trade * .7 * 9 * min(1.2, m) * era
       - grief: W * grief * mean rate * .7 * 5 * era
fx.demandC += .08*x*(min(1.3, m) - .72)      fx.demandI += .10*x*(same), x.4 if the first trade of the vocation lives in offices
```
Row of income `vocation` «Valore dei mestieri»; under zero it is written as an expense. The rest goes in `effects(sim, fx)`, pure, from the slot. The numbers are those of `fx.*`, `demand*` included: `demand.js` doubles these later and they are **not** to be halved. All times `x`:

| Vocation | Gives | Takes |
|---|---|---|
| Motori | most work in industry | pollution +.24, traffic +.07, visitors -.05, mood -.012 |
| Digitale | highest `gain`; schooling +.03 | rents +.34, power +.06, traffic +.02, mood -.01 |
| Mare | visitors +.12, mood +.008 | sea -.10, pollution +.07 |
| Sapori | visitors +.14, mood +.018, health +.03 | water +.16, waste +.04, modest `gain` |
| Salute | health +.10, schooling +.03 | waste +.10, water +.07, rents +.06; the dearest seed and the slowest craft |
| Arte | visitors +.24, mood +.026 (-.026 when `m` is under .7) | rents +.14, crime +.08, the most nervous market |
| Turismo | visitors +.50*min(1.2, m), shops +.03 | rents +.20, shops -.036 out of season, mood -.022, waste +.10, water +.10; lowest `gain` |
| Energia | pollution -.12, power asked -.10 | visitors -.10, mood -.006; comes late |

`rents` are real: `rentPush` goes into the rents of `modern/society.js`, at most +40% together, with the consequences rents already have on who can stay. Everything else is within `LIFE_LIMIT` of INSIEME 4.

# 4. The eight, as data
`[number, id, host, sector, from year, chapter, weight, words]`: chapter 1 fades with `turn`, 2 grows with it, `-` always. Words are what `Detail.firms` and the signs use in place of `WORKS`/`OFFICES`/`SHOPS`.

| Vocation | Trades |
|---|---|
| **Motori** | 1 `meccanica` I officine 1905 ch.1 w3 «Motori», «Officina di precisione», «Cambi e ingranaggi»; 2 `carrozze` I fonderie 1908 ch.1 w2 «Carrozzeria», «Telai e lamiere»; 3 `progetto` C 1948 - w1 «Studio di progetto», «Prove e collaudi»; 4 `trazione` I strumenti 2008 ch.2 w4 «Motori elettrici», «Assetti e batterie» |
| **Digitale** | 5 `calcolatori` I strumenti 1962 ch.1 w2 «Calcolatori», «Schede e circuiti»; 6 `programmi` C 1975 ch.1 w4 «Programmi», «Archivi e reti»; 7 `pagamenti` C 1984 - w2 «Conti in rete», «Pagamenti»; 8 `ragionanti` C 2022 ch.2 w4 «Macchine ragionanti», «Modelli e dati» |
| **Mare** | 9 `maestri` I cantieri 1900 ch.1 w3 «Maestri d'ascia», «Scafi»; 10 `vele` I telai 1900 ch.1 w2 «Veleria», «Corderia»; 11 `armatori` C 1900 - w2 «Armatori», «Noli e spedizioni»; 12 `piattaforme` I cantieri 2014 ch.2 w4 «Piattaforme al largo», «Scafi silenziosi» |
| **Sapori** | 13 `dispense` I conserve 1900 - w3 «Conserve fini», «Pastificio»; 14 `cucine` C 1900 - w3 «Trattoria», «Forno»; 15 `cantine` C 1900 ch.1 w1 «Cantina», «Frantoio»; 16 `fermenti` I alghe 2018 ch.2 w2 «Fermenti», «Orti di mare» |
| **Salute e ricerca** | 17 `farmaci` I saponi 1912 ch.1 w3 «Preparati medicinali»; 18 `laboratori` C 1946 - w2 «Laboratorio d'analisi», «Istituto di ricerca»; 19 `apparecchi` I strumenti 1955 - w2 «Apparecchi per ospedali»; 20 `terapie` C 2018 ch.2 w3 «Terapie su misura», «Tessuti e cellule» |
| **Arte e cinema** | 21 `riprese` C 1912 ch.1 w3 «Casa di pellicole», «Montaggio e suono»; 22 `sartorie` I telai 1900 - w2 «Sartoria», «Costumi di scena»; 23 `gallerie` C 1900 - w2 «Galleria», «Bottega di stampe»; 24 `mondi` C 2004 ch.2 w3 «Mondi da giocare», «Scenografie digitali» |
| **Turismo** | 25 `alberghi` C 1900 - w3 «Albergo», «Pensione»; 26 `barche` C 1900 ch.1 w2 «Bagni», «Gite in barca»; 27 `convegni` C 1954 - w1 «Convegni e viaggi»; 28 `soggiorni` C 2008 ch.2 w3 «Cammini e soggiorni», «Ospiti di stagione» |
| **Energia pulita** | 29 `dinamo` I officine 1905 ch.1 w3 «Dinamo e turbine»; 30 `pale` I fonderie 1980 ch.1 w2 «Pale e torri»; 31 `reti` C 1990 - w2 «Reti e risparmio»; 32 `accumuli` I strumenti 2016 - w2 «Accumulatori»; 33 `profondo` I officine 2045 ch.2 w3 «Calore profondo» |

Each trade has two words, used on its door and in its card (`TRADES` in the table). Nothing appears before its year, and all names of firms are made by the lists of `src/core/modern/names.js` plus these words.

| | First chapter: year market | Second chapter | shock | gain | pace | skill | Own seed | Helper |
|---|---|---|---|---|---|---|---|---|
| Motori | 1900 .1, 1912 .6, 1930 1, 1965 1.35, 1990 1.1, 2010 .9, 2035 .35, 2150 .15 | 2005 .1, 2020 .7, 2035 1.25, 2070 1.1, 2150 .85 | 1.1 | .95 | 1 | 66 | v_pista | - |
| Digitale | 1958 0, 1970 .35, 1985 .95, 2000 1.3, 2020 1.25, 2035 .7, 2060 .45, 2150 .35 | 2018 .1, 2030 1, 2050 1.35, 2090 1.1, 2150 .95 | 1.4 | 1.1 | 1.15 | 96 | v_calcolo | m_startup |
| Mare | 1900 1.2, 1945 1.15, 1975 .85, 2000 .7, 2040 .5, 2150 .45 | 2010 .1, 2028 .9, 2050 1.25, 2100 1.15, 2150 1.1 | 1 | 1.05 | .9 | 58 | v_scalo | p_marina |
| Sapori | 1900 .8, 1935 .9, 1970 .58, 1995 .95, 2015 1.1, 2045 .75, 2150 .55 | 2015 .2, 2040 1, 2080 1.25, 2150 1.2 | .8 | .8 | .85 | 44 | v_cucina | m_vertical |
| Salute | 1900 .3, 1930 .7, 1955 1.1, 1985 1.15, 2010 1, 2040 .6, 2150 .4 | 2012 .1, 2032 .9, 2060 1.3, 2110 1.25, 2150 1.2 | .5 | .95 | .65 | 92 | v_polo | s_hospital |
| Arte | 1905 .3, 1925 .9, 1955 1.35, 1975 1.1, 1995 .8, 2020 .65, 2150 .4 | 1998 .1, 2015 .8, 2035 1.2, 2080 1.1, 2150 1.1 | 1.7 | .75 | 1.1 | 72 | v_teatri | s_museum |
| Turismo | 1900 .45, 1925 .75, 1950 1, 1970 1.35, 1995 1.15, 2020 .95, 2045 .55, 2150 .5 | 2005 .15, 2025 .8, 2050 1.1, 2150 1.15 | 1.1 | .65 | 1.35 | 40 | v_palazzo | p_beach |
| Energia | 1900 .45, 1915 .7, 1950 .6, 1975 .65, 1990 .85, 2010 1.2, 2035 1.35, 2065 .75, 2150 .5 | 2040 .2, 2065 1, 2095 1.3, 2150 1.25 | .7 | .9 | .8 | 74 | v_prove | pp_wind |

A curve is straight between two points and flat outside them (`curve` of `src/core/sim/util.js`).

**Titles** (one of three by the seed; the first if the condition holds) and **words of decline**:

| | Titles | In crisis |
|---|---|---|
| Motori | «Valle dei Motori» (hills), «Città dei Pistoni», «Riva dei Motori» | «I banchi prova tacciono tre giorni su cinque.» |
| Digitale | «Costa del Silicio» (coast), «Colle dei Programmi», «Città delle Macchine Pensanti» (after 2030) | «Uffici pieni di sedie e nessuno seduto.» |
| Mare | «Riva delle Vele», «Porto dei Maestri d'Ascia», «Città degli Scafi» | «Sullo scalo c'è un solo scafo, ed è in riparazione.» |
| Sapori | «Tavola del Golfo», «Terra delle Dispense», «Città dei Forni» | «Si cucina ancora bene, ma per pochi.» |
| Salute | «Città dei Laboratori», «Colle della Cura», «Porto dei Rimedi» | «I fondi finiscono prima delle ricerche.» |
| Arte | «Città delle Lanterne», «Costa dei Teatri» (coast), «Borgo delle Pellicole» | «Quest'anno il gusto è altrove.» |
| Turismo | «Riviera delle Sette Boe» (coast), «Balcone del Golfo» (hills), «Città degli Ospiti» | «Le persiane degli alberghi restano chiuse anche d'estate.» |
| Energia | «Costa dei Venti» (coast), «Crinale del Vento» (hills), «Città della Luce Quieta» | «Le pale girano, gli ordini no.» |

# 5. Levers
| Lever | Cost | Default | What it does |
|---|---|---|---|
| Direction, effort 1/2/3 | 5 / 9 / 14 florins a year for 1000 people | none | `push`; only when market > .38, place > .2 and 900 people: otherwise it waits **and costs nothing**, and the window says what it waits for |
| Training 0-150% | 5 for 1000 people at 100% | 100% with a direction | craft faster, +.06 |
| Trade district: rule `trade` on a district of Quartieri | nothing | none | new firms of that vocation go there first; +.09 on `A` once 200 people work in it; nearness up to +25%; rents of young firms x.8. The window proposes where (24x24 tiles round the thickest group) and draws it |
| Relief: rule `relief` 0-50% | real tax not taken in that district (`districts.taxPoints`) | 0 | +.002 on `A` for each point: 30% makes the +.15 of the prototype |
| Seed buildings | below | none | `seed`: craft, `A`, faster turn |
| Large company | question of the desk | no | section 6 |

All costs in the row of expense `vocation` «Vocazione»; the relief is a smaller income and is told beside it. In «economia» the effort counts 1, training 0, and Rinnova is paused. What was learnt stays and fades at its pace. A new direction within 720 days of the last is refused, taking it away never is: «Hai scelto una direzione da poco: prima del ... non se ne accorgerebbe nessuno».

**Seed buildings** (`cat: 'service'`, group «Mestieri», `system: 'vocation'`, department `piano`; inputs for `derive` in `src/core/model.js`):

| Id | Name | Inputs | Price, a year, from | Other fields | Look |
|---|---|---|---|---|---|
| `v_istituto` | Istituto tecnico | size [4,3], cover .28, floors 2, civico, kit 260, staff 46, care 60, since [1878,22] | 860, 125, 1900 | power -4, water -3 | brick school with saw-tooth workshop behind; bicycles, later scooters |
| `v_fondo` | Fondo per le imprese | [2,1], .5, 2 floors, civico, kit 20, staff 12, supplies 90, since [1946,12] | 185, 120, 1958 | power -1 | small office with a glass door and a bench always taken |
| `v_pista` | Pista di prova | [5,4], .06, capanno, kit 780, staff 24, supplies 30, since [1907,10] | 1000, 100, 1917 | land value -14 around, tourism 10 | banked oval, timing hut, one car lapping by day |
| `v_calcolo` | Centro di calcolo | [2,2], .45, 2, civico, kit 980, staff 24, supplies 20, since [1951,12] | 1300, 95, 1963 | power -9 | windowless hall beside a glazed stair, cooling units on the roof |
| `v_scalo` | Scalo dei maestri d'ascia | [4,2], .35, capanno, kit 820, staff 30, supplies 12 | 980, 100, 1900 | coast; land value -4, power -4 | slipway with a wooden hull that grows by the month |
| `v_cucina` | Scuola di cucina | [3,2], .4, 2, civico, kit 240, staff 26, supplies 24, since [1895,9] | 650, 95, 1904 | land value +5, tourism 8, power -3, water -3 | courtyard house, long tables, smoke from two chimneys |
| `v_polo` | Polo della ricerca | [4,3], .3, 3, civico, kit 1250, staff 58, supplies 60, since [1932,18] | 2150, 230, 1950 | power -12, water -7 | three low wings among trees, lit late |
| `v_teatri` | Teatri di posa | [5,4], .4, 1.3, capanno, kit 960, staff 40, supplies 26, since [1909,7] | 1450, 145, 1916 | power -8, tourism 16 | two blind halls and a painted street open at the back |
| `v_palazzo` | Palazzo dei convegni | [4,3], .42, 2, opera, kit 160, staff 30, supplies 18, since [1938,16] | 1550, 110, 1954 | land value +10, tourism 40, power -6, water -3 | broad steps, flags without emblems, coaches at the side |
| `v_prove` | Campo prove del vento e del sole | [4,3], .15, 1, civico, kit 1080, staff 26, supplies 26, since [1899,11] | 1300, 105, 1910 | land value -4, power -2 | masts, one small rotor, later tilting panels |

A seed counts for all the vocations it serves (`v_istituto`, `v_fondo`: all). It saturates: one own seed is enough up to 12,500 workers. It gives three things: faster craft, a larger `A`, and more value from each worker (`.8 seed` in 3.9, by far the largest). The first own seed at a normal market and taxes of 10%, in years to pay for itself:

| Workers of the trade, strength | Motori | Digitale | Mare | Sapori | Salute | Arte | Turismo | Energia |
|---|---|---|---|---|---|---|---|---|
| 500, 35 | never | never | never | never | never | never | never | never |
| 1500, 45 | 7 | 7 | 6 | 6 | 100 | 27 | 25 | 10 |
| 4000, 85 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 1 |

The page works it out for today with the same formula: «Si ripaga in circa N anni», «Troppo presto: per ora non si ripaga», «Qui non si ripaga da solo».

**Founders** («imprese giovani»), at most 8, no question. Each month, from 1200 people: chance `min(.03, sum of .012*craft*(.5 + seed) over the vocations with craft > .22 and market > .6) * clamp(eq/eraEq, .5, 1.4)`; a firm of that vocation with fewer than 60 people gets a founder. It closes with chance `.003 + .03*clamp01((rent - .8)/.5) + .01*clamp01(.7 - market)` a month; `rent = rentFor(value, tightness)`, x.8 in the trade district. After 10 to 15 years it is grown: name +.04 and .03 more on its goal while it is there. In the measures one in three grows. A town that lets its centre grow dear loses the next generation while the present one looks well, and the window says it: «Su 12 imprese giovani che hanno chiuso, 9 non ce l'hanno fatta con l'affitto.»
Names: the word of the trade and a family name of the game (`FAMILIES`).

# 6. Decisions
On the common desk. At least 180 days between two of J.

| Kind | When | Choices: price, consequence | If nobody answers | Dept., urgency | At most |
|---|---|---|---|---|---|
| `voc_lean` | no direction, a vocation at strength 25 with 7% of the work, 2500 people | **Punta su questo**: direction with effort 1, cost a year on the card. **Lascia che cresca da sé** | Lascia che cresca da sé | sindaco, 1 | 25 years |
| `voc_turn` | 3.8 | **Rinnova**: .25 florins a year for each worker of the vocation until the turn is done (about ten years). **Difendi**: .25 for 8 years, market +.12, then the same slump, later. **Lascia fare**: free, some fifty years between the old and the new | Lascia fare | piano, 1 | once for each vocation |
| `voc_lead` | with a direction at work: market >= .85, strength >= .3, 3000 people, none now, 10 years from the last that left, `desk.free`, not in a recession of F; chance .03 a month | **Offerta piena**: 3.2 for each job at once and .55 a year for each for ten years. **Offerta sobria**: half of both, chance -12 points. Paid only if it comes: the card says «ƒ 1.536 se va bene» in place of the price (`later` of a choice, `cost_if_it_goes_well` for programs). **No, grazie** | No, grazie | sindaco, 1, `private` until answered | 4 years |

**The contest**: jobs = people of the trade who would work for it: 6% of `W` within 60 and 1500, at most .8 of the trade, at least 40. Chance = `clamp(.03 + .55 strength + .3 place + (piena .12), .08, .85)`, written on the card for each offer with the names of two other towns, always invented (`RIVALS`), never the cities of the gulf. One draw, 30 days later; the money is taken only if it is won and only if it is there then.
**If it comes**: it takes the largest building with a trade of the vocation of at most 1.5 times the jobs (`lead.id`; another one if that goes), its trade sells better for three years (hook `market` +.3 on that sector; a vocation of offices: `fx.demandC` +.01) and its people are worth more (3.9). `mood` starts at 60 and moves each month by `1.6*(market - .75 + .5(strength - .4) - 2*(rate of the trade - .1) - (.12 after the ten years))`; jobs follow within 1% a month. Under 12, or with a small chance ten years after the end of the terms, it goes: announced 180 days before, no second question; name x.85, good will -3.


Measured: 1 to 8 questions in 140 years with a direction, 4 on average; 0 or 1 without.

# 7. Links with the other systems
Each works with the other absent. J gives: `vocation.of(b)`, `vocation.strength(sim, k)` 0..1, `vocation.rank(sim)` -> `[{ k, level, title, share }]`, `vocation.dependence(sim)` = sum of the squares of the shares.

| System | Link |
|---|---|
| Quartieri | two rules more: `trade` (word VOC, `piano`) and `relief` (0..50, `sindaco`), in its shape, `RULE_DEPT` and `set_district_rule`. Without them there is no trade district; all else works |
| Rents, G | `rentPush(state)` of the table goes into the rents of `modern/society.js`, whether G is on or not. `demandR` is not touched, so nothing is counted twice |
| F | season on markets (3.5); no large company looks for a town while it is `down`. J never writes in `times`. `vocation.dependence(sim)` is there for the card `lean` of F: for who holds F |
| E | nothing |
| H | seed buildings pass through tenders like any public building. J gives no land value, so the grip on shops does not move |
| I | `country.table` in Sapori. `vocation.strength(sim, k)` is there for the readiness of the great events (`mestieri`, `gusto`, `musica`, `regata`): for who holds I |
| Tourism | only through `fx.tourism`: the ceiling of I (.40) is for the two together |
| Honours, great works | none requires a title. An honour «La città ha un nome» was left out |
| Gulf | below |
| Elections | metric of promises `vocation` (the level of the strongest, up), only where the system is on. The reason `mestieri` in the poll |
| Film | `past` gives the marks: title, lost, turn. The title is written under the name of the city from that month |
| Challenge | states whether J is on; off in the kinds of problem of today. `barred`: nothing |
| Newspaper | a title won or lost and the large company always; first founder grown, start of a crisis, a turn done: at most one in three months |

**Gulf.** The snapshot of a city has `craft?: { v, level, title? }`, only with the slot and a level; the card of a city in the gulf shows it. **Not built**: one kind of contract more, `skills` «Mestieri che si completano» (no goods, a price, 24 to 240 months, both sides linked, at most 2 for each city) between cities whose best vocations, level 2 or more, are a pair: motori-digitale, motori-energia, digitale-arte, digitale-salute, mare-energia, mare-turismo, sapori-turismo, sapori-salute, arte-turismo; chain +.10 and name +.04 for both. The contracts of the gulf are all amounts of something that is spare here and missing there (`spareOf`, `needOf`, `delivery`): this one is not, so it is work on the gulf, not on J.

# 8. Commands
| Command | Input | Department | Refusals |
|---|---|---|---|
| `vocation` | `{ vocation? }`: the whole picture, or one with its reasons, what is missing, what a direction would cost and what to expect | read | `refused` with the system off |
| `set_vocation` | `{ vocation: one of the eight or 'nessuna', effort?: 1..3, training?: 0..150 }` | sindaco | `refused`: a new direction twice in 24 months; Mare without a coast («Qui non c'è mare.»); `invalid_input` |
| `set_district_rule` | `rule: 'trade' or 'relief'` | piano, sindaco | relief without a trade |
| `build` | the ten seeds, `b_v_...` | piano | those of today; before its year or off: `refused` |
| `answer_matter` | kinds of section 6 | by kind | those of the desk |

`set_vocation` costs nothing at once; `yearly_cost` is given to the ceilings of the month. It may be given for a vocation that does not suit or has no market yet: the answer has `warnings`, and nothing is spent while it waits.

**Output of `vocation`**: `summary` (the sentence of the window), `goal effort training waiting heard saving may_change_from`, `cost { year direction turn company relief }`, `gain { year company lost }`, `dependence`, `vocations` (the direction first, then the strongest), `company`, `contest`, `young`, `past` (12). Of each vocation: `level level_name title strength craft near chain known seeds place market trend outlook workers firms share fit fit_text roots rooted gives takes would_cost turn year_value trouble`; of the one asked for, or in focus, also `why` (the four forces, each with a figure and its cause), `missing`, `effects`, `trades`, `zone`, `months_to_next`, `next_needs`.
`missing`: at most 3, the parts of place, chain and seed that would add most, each with the command that does it when there is one. `months_to_next` is the step of the month (`learnt`) run ahead with everything still, at most 240; `next_needs` says what time alone does not give. `status` has `vocation: { best, level, title, goal, share }`; `problems` and the hints tell a crisis, a direction that does not suit and young firms closing for the rent.

# 9. Window and words
**Where**: «Vocazione», in «La città», key shift+O, section in the founding page, a card in the inspection of a firm, the data map «Mestieri», a page of the handbook. Never opened by itself. Two pages.
**What the city is becoming**: the title or a sentence and a bar with four marks; taxes more and spending a year, who works in it; **Perché** (four bars, each with its cause: «Ci sono il modo di spedire e le officine; mancano le fonderie.») and when the next step comes; **Che cosa aiuterebbe di più** (up to three, each with price, years to pay back and its button); **Che cosa fa alla città, adesso** (what it gives and what it takes, with the figures of the month); **La direzione** (effort, courses, florins a year); **Gli otto mestieri** (each with its level, or one line on the place and the roots: «Adatta, e in paese lo sanno già fare.»); large company, young firms, what happened.
**One trade**: the same for a trade not chosen yet, with both sides of the coin, the market of the last forty years as a line and of the next twenty in words («Tra vent'anni i motori a scoppio non basteranno più: si passerà ad altro, i motori elettrici.»), and the button «Punta su ...». Who visits sees the sentence and the levels.

**Poll**: `mestieri` «Il lavoro della città», up to .10 during a crisis of a vocation the town lived on. **«Perché non cresce?»**, advisors, hints and problems know rents pushed by the trades, a firm whose trade does not sell, a direction without its seed, young firms that close for the rent, a first chapter about to end.
**Data map** «Mestieri»: firms in eight colours, each with the sign of its trade over it and in the key: the colour is never alone. Other work is grey.

# 10. On the map
`src/render/life/vocation-dress.js` reads `b.trade`, the level and whether it goes badly; a square with no trade is drawn as before. Everything is an instanced small thing of `Details` or a vehicle of the traffic there was already.

| | Every firm of the trade, from level 1 | In front, from level 2 | On the road, from level 2 | Its own building |
|---|---|---|---|---|
| Motori | sign with a gear | chassis on trestles | racing cars | banked track, a car at the gate |
| Digitale | sign with a chip | crates of screens | scooters and bicycles | windowless hall, coolers on the roof |
| Mare | sign with a sail | hull on a frame | lorries with a hull | slipway on the water |
| Sapori | ear of wheat | stall | small vans, cargo bicycles | courtyard house, two chimneys |
| Salute | cross with a leaf | crates with a leaf | mobile laboratory | three low wings among trees |
| Arte | lantern | spotlight on a stand | vans of the troupe | two blind halls, a painted street |
| Turismo | sunshade | luggage, groups with a guide | coaches | broad steps, flags without emblems |
| Energia | blade | panel on a trestle | long lorries with a blade | masts and a small rotor |

**On the flat roofs** (so that a trade is seen from the usual distance and not only from the pavement): a racing car on a plinth, dishes and a mast, two sails, a pergola with vines, a small greenhouse, paper lanterns with a poster, sunshades and deck chairs, a rotor with panels. Of the firms of the trade with a flat roof, 30% have it at level 1, 50% at 2, 70% at 3, 85% at 4; they take the place of the ordinary things of the roof, so nothing overlaps.

Signs grow with the level; from level 3 the large firms carry theirs on the roof, there are strings of lamps (Arte, Turismo, Sapori) or lit floors (Salute, Digitale) at night and more people in working clothes; at level 4 banners. When it goes badly a third of the signs is dark with the shutter down, and the lorries are gone. At the way into the city stands the board «Benvenuti a ..., «title»». The ten buildings are in `vocation-models.js`.

# 11. What the measures say
**The prototype**: 49 games of the automatic mayor on small towns, 1908 (or 1900) to 2058, with the constants of this document: four coast towns (`lampare:7`, `lampare:21`, `1908:42`, `1908:5`) and `1908:42` without a coast. The mayor chooses on the first day at effort 2 and training 100%, draws the district with relief 30%, builds seeds when the budget allows, takes every large company offered and answers Rinnova. The other systems are off.

**Is one better than the others?** Means of the four coast towns; between brackets the lowest and the highest game, for mood the lowest month.

| Direction | People, thousands | Mood | Income, thousands a year | Cash at the end, thousands |
|---|---|---|---|---|
| system off | 49.2 (43-55) | 67 (39) | 34.4 | 927 |
| **none** | 45.0 (40-48) | 69 (36) | 30.5 | 711 |
| what the city proposes (`lean`) | 47.1 (45-52) | 71 (36) | 32.7 | 1035 |
| Motori | 41.7 (38-44) | 69 (36) | 29.6 | 895 |
| Digitale | 44.7 (41-48) | 66 (35) | 30.5 | 923 |
| Mare | 47.2 (45-50) | 71 (44) | 34.6 | 1106 |
| Sapori | 42.0 (39-47) | 72 (43) | 29.4 | 659 |
| Salute | 46.4 (41-51) | 68 (43) | 32.1 | 905 |
| Arte | 47.1 (44-49) | 71 (44) | 33.6 | 1123 |
| Turismo | 45.4 (44-47) | 68 (37) | 32.5 | 1022 |
| Energia | 46.9 (41-52) | 71 (42) | 33.3 | 939 |

No bankruptcy; three months in the red in all 49 games. The means stay within 8% in people and 4 points in mood of «none»; two games of the same direction differ by 10-20%. First in people: Energia, Energia, Mare, Arte in the four towns; in income Mare, Energia, Mare, Arte; in mood Mare, Sapori, Energia, Arte. In one town of four (`1908:5`) Arte is first in all three, in the others nobody is: **all are playable and none wins everywhere**. The four towns without the system are not worse than those with it: a vocation does not make a town larger, it makes it something. What it gives is in the streets, in the title and in the choices.

**What each becomes** (the same towns; florins a year, means of 150 years; years of the first and last town to get there):

| Direction | Lever + upkeep of the seeds | Trades + large company | Level 1 | Level 2 | Level 3 | Level 4 | Years with the title | Largest share | Questions |
|---|---|---|---|---|---|---|---|---|---|
| none | 0 | 241 | 1932-1956 | 1949-1967, 3 of 4 | 1965-1977, 2 of 4 | - | 24 | 22% | 0.5 |
| `lean` | 994 + 504 | 2612 + 384 | 1932-1956 | 1939-1961 | 1944-1965 | 1955-1976, 3 of 4 | 105 | 47% | 6.0 |
| Motori | 1020 + 449 | 2569 + 317 | 1920-1932 | 1926-1939 | 1932-1946 | 1948-1963 | 118 | 47% | 4.3 |
| Digitale | 886 + 360 | 2965 + 385 | 1982-1989 | 1987-1995 | 1993-2004 | 2010-2024 | 60 | 48% | 2.8 |
| Mare | 1158 + 510 | 2528 + 437 | 1914-1919 | 1920-1926 | 1928-1934 | 1950-1963, 3 of 4 | 127 | 39% | 4.3 |
| Sapori | 1037 + 460 | 2053 + 388 | 1913-1915 | 1917-1922 | 1924-1929 | 1942-2005 | 131 | 43% | 5.0 |
| Salute | 1252 + 674 | 3272 + 486 | 1937-1955 | 1951-1965 | 1957-1976 | 1972-2000 | 94 | 45% | 4.0 |
| Arte | 1396 + 592 | 3589 + 457 | 1921-1926 | 1924-1931 | 1928-1936 | 1942-1947 | 126 | 56% | 4.3 |
| Turismo | 1350 + 480 | 2567 + 408 | 1918-1935 | 1925-1954 | 1932-1961 | 1956-1973 | 114 | 63% | 4.8 |
| Energia | 898 + 504 | 1839 + 282 | 1933-1999 | 1962-2022 | 1991-2032 | 2014-2052, 3 of 4 | 41 | 40% | 3.0 |

Shares over 44% are the memory of a town that has just shrunk: other firms went first. Two vocations at level 3 together happen, three never.
**The roots are felt**: Energia reaches level 1 in 1933 in `lampare:7`, 60 years before the other towns. That town has roots in Energia (and Sapori), and a dynamo workshop has a modest market from 1915. The same game with the roots off is still at level 0 in 1965, so it is the roots and it is right: it stays «qualche bottega» until 1962 and gets its name only when the market comes, in 1991. Motori is slowest in `lampare:21` and `lampare:7`, which have no roots in it.
**Inland** (`1908:42` without a coast): Mare never gets a level and the command refuses it; Motori, Digitale and Turismo get their title as on the coast (level 3 in 1932, 2002, 1978), with 45, 52 and 54 thousand people against 53 of «none».

**The turn** (an earlier calibration, one game each, 2010-2060: the order is what counts):

| | Mean market | Years with market under .75 | Value a year | Cost a year |
|---|---|---|---|---|
| Motori, Rinnova | 1.03 | 13 | 1607 | 1509 |
| Motori, Lascia fare | .69 | 33 | 814 | 1269 |
| Motori, Difendi | .65 | 37 | 788 | 1206 |
| Arte, Rinnova | 1.04 | 6 | 3090 | 2129 |
| Arte, Lascia fare | .83 | 19 | 2008 | 1776 |
| Arte, Difendi | .79 | 18 | 1862 | 1937 |

Rinnova is the good answer for who can pay it. Difendi buys calm for eight years and nothing else in florins: the card says so.
**Young firms**: 934 born, 735 closed, 322 grown up (some of them closed later). **Large companies**: 95 won, 66 gone again.

**The real code**: 14 games on small towns, 1900 or 1908 to 2000, same automatic mayor, the other systems off. "Attentive" is the mayor of the prototype; "ignoring" never touches the desk and never chooses. People and income are means of all the years; mood is mean and lowest month.

| Town | Mayor | People, thousands | Mood | Income, thousands a year | Cash in 2000, thousands | Best level, years with the title | Questions |
|---|---|---|---|---|---|---|---|
| `1908:42` | system off | 38.3 | 79 (51) | 25.3 | 302 | | |
| | ignoring | 30.9 | 72 (43) | 21.3 | 299 | Motori 3, 31 | 2 |
| | attentive, Arte | 34.6 | 78 (58) | 25.8 | 435 | 4, 68 | 3 |
| | attentive, Motori | 37.4 | 71 (43) | 27.4 | 396 | 4, 66 | 2 |
| `lampare:21` | system off | 36.9 | 75 (52) | 25.7 | 365 | | |
| | ignoring | 35.8 | 74 (53) | 24.1 | 332 | Arte 2 | 2 |
| | attentive, Turismo | 35.2 | 70 (47) | 25.2 | 415 | 4, 58 | 2 |
| `lampare:7` | system off | 37.7 | 66 (41) | 25.0 | 461 | | |
| | ignoring | 35.2 | 63 (42) | 22.8 | 317 | Arte 1 | 1 |
| | attentive, Motori | 28.4 | 62 (39) | 21.1 | 269 | 4, 62 | 4 |
| `1908:5` | system off | 35.9 | 73 (50) | 24.1 | 420 | | |
| | ignoring | 24.9 | 64 (35) | 17.0 | 128 | Arte 3, 11 | 2 |

(The other two: `lampare:7` to 2050, Motori 36.0 and «none» 45.2 thousand people, six and two questions; `1908:42` «none» is the ignoring game to the florin, because the free answer is the same.)
- **No chores**: 1 to 6 questions in 92 to 150 years. Nobody was ever in the red.
- **Care pays in florins, not in people**: against the ignoring mayor of the same town, cash in 2000 is +45%, +33%, +25% and, in `lampare:7`, -15%. That town has no roots in Motori, and Motori smokes. The window says «qui non lo ha mai fatto nessuno» before one chooses it. One game more or less is worth 10-20%, so four pairs show a direction, not a figure.
- **An ignored city plays on, but the system is not a gift**: with it and no care the three healthy towns have 3%, 7% and 19% fewer people than without it. The effects of small trades that nobody asked for are light (in `1908:5` in 1966-69: traffic +3%, crime +5%, visitors +10%, mood +1 to +2 points), so most of it is probably noise; it goes the same way in three of the four towns of the prototype, so not all of it may be.
- **`1908:5` fell from 49 to 10 thousand people between 1970 and 1977**, and trades were not the cause: their markets stood at 0.98 to 1.40. First the dump was full and the automatic mayor found no place for another (waste is 64% of the complaints of 1970), then in the winter of 1975 half of the city was cut off the grid and stayed so for years, with 170,000 florins in the bank. A person would have repaired it.
- The slot takes 2.1 to 4.1 kB.

**Mistakes found on the way**: effects added month on month on what `modern` does not reset; level 4 reached in 25 years by everybody; a second chapter that opened by itself so fast that no answer mattered; seeds that did not pay in a century; demand as the only price of a vocation, so that nobody felt it (now rents, smoke, water, crime are real: 3.9); a town that lived on one trade and forgot it in a month (now `grief`); the same trade best everywhere (now the roots).

# 12. Cost
One pass on the buildings, arithmetic over the squares that have firms, one search among ordinary firms for each vocation that grows. Measured on the real code, a town of 64,700 people and 680 buildings, Motori known, machine under load: median 7.3 ms of a month of 2,408 ms, 0.3% (the share of J is 2%). The frame: nothing with no trade in view; otherwise the small things of `Details` that were there already and some kinds more, no new pass.

# 13. What J touches outside its own files
`BUILDING_LIFE` and the slot in `shapes.js`, rows in `tables.js`; `growth.js` (`held`, `handed`); `modern/society.js` (`rentPush`), `modern/detail.js` (words of the firms); `districts.js`, `districts-rules.js` and their command and window (rules `trade`, `relief`); catalogue, departments, newspaper, film, scenarios, politics measures, region snapshot, map and legend. All under the mark `vita J: vocation`. The month runs last of the six: it reads all, nobody needs it in the same month.

# 14. Acceptance
1. Without the slot: old saves, prints, bytes and frames unchanged; no building has `trade`. J never draws from `sim.rng`.
2. Same seed and commands, same history; also saving and opening every year and growing the land.
3. Rebuild, merge and undo keep `trade` where section 2 says; a hostile save opens and plays.
4. `scripts/vocation_games.mjs`: nobody bankrupt, at most 3 months in the red; over 4 seeds or more, mean population of each direction within 15% of none and mean approval within 7 points; no vocation first in population, cash and mood together.
5. Each of the eight with a direction reaches level 3 within 45 years from the first year in which its market is over .8; without direction, no seed and no district, no city goes over level 3, and the share of a single vocation stays under 30%.
6. Never three vocations at level 3.
7. The cost shown in the window is that of the budget; every line of «Perché» is a figure of the state.
8. At most 8 questions in 150 years; none in the first 24 months; defaults never cost money.
9. A direction on a place that does not suit says so in window, API and CLI with the same words; Mare inland is refused.
10. Young firms close more where the land is dear.
11. 360 px, 200% text, keyboard alone, colour-blind palette, reduced motion.
12. No name of a company, product, person or place that exists.
13. Month within 2%, slot under 6 kB at the bounds.

# 15. Open risks
- **Games of 150 years differ by 10-20% by chance.** Four towns prove that none collapses and none runs away, not a ranking.
- **Digitale and Energia cannot be felt before 1980-1990** in most old towns. It is honest and free while it waits, and the window says from when; the player has seven others for the years before.
- With E-I all on it is not measured: with Turismo and the feasts of I the ceiling of visitors will be touched, and the mood is pressed by six systems at once.
- The automatic mayor always answers Rinnova and always takes the large company; a beginner without direction is the row «none».
- Islands and towns over 100,000 people are not measured.
