# J. Vocations (Vocazioni)

Design. Nothing of this is built. Prototype: `scripts/proto-voc-model.mjs` (mechanism and table), `scripts/proto-voc-run.mjs` (inside a long game of the automatic mayor), `scripts/proto-voc-all.mjs` (many games, the table).
Common ground, words (*place*, *name*, `figure`, `closed`, `ctx.live`, hooks) and rules R1-R6: [docs/VITA.md](../VITA.md). The desk of decisions, hooks, order of the month, ceilings: [INSIEME.md](INSIEME.md), which wins where the two differ. **[c]** = starting value, to calibrate in the range beside it (+-30% where none is given). **[n]** = not in the prototype, to be tried by the builder.
Slot `state.vocation`. Files: `src/core/life/vocation.js` (mechanism), `src/core/life/vocation-table.js` (section 4, data only), `src/api/life/vocation.js`, `src/ui/life/vocation.js`, `src/render/life/vocation.js`. Every constant below sits at the head of the first two.

# 1. In one page
- Workshops, offices and shops may have a **trade**: today's workshop of the `officine` may build engines, an office may write programs. An ordinary firm has none and is exactly what it is today.
- Trades belong to **eight vocations**. For each the city has a **strength** 0-100 made of four things: craft (slow), name (slow), nearness of like firms, supply chain. Strength draws more firms of that vocation, up to a ceiling shared by all: a city is strong in one or two, never in all.
- The mayor may choose a **direction** and an effort, draw a trade district, build a seed, answer when a large company looks for a town. He may also do nothing: then the city takes on some colour from what it already is, and stays varied.
- A vocation strong for two years gives a **title**. It is never bought. It is lost after five weak years.
- Markets change. Each vocation has a first chapter that fades and a second that opens (engines to electric drives, yards to platforms). The city asks **once** what to do about it.
- Living on one trade pays while it goes well and hurts when it does not. Living on many is safe and plain.
- Asked of the player: about 4 questions in 150 years, 8 at most.

# 2. State
```
vocation: {
  goal?:  word VOC                             the direction; absent = none (default)
  effort: int 1..3                             default 2, counts only with a goal
  train:  int 0..150                           default 100, counts only with a goal
  since:  figure(int day)                      when the system was switched on
  rng:    dark(figure(int 0..2^32-1))          state of its own SimRng, seed hashSeed(seed + ':mestieri')
  v:      figure(dict(one, 8, VOC))
  lead?:  figure({ k: VOC, id?: int building, name: text(40), jobs: int 0..3000, aid: closed(real), until: day, day, mood: real 0..100, leaving?: day })
  young:  figure(list({ id: int building, k: VOC, name: text(40), day, big?: flag }, 8, { key: 'id' }))
  past:   figure(list({ day, kind: word, k: VOC, n: int }, 40))        title, lost, turn, lead won, lead gone, founder grown
  sum:    figure({ dep: real 0..1, best?: VOC, cost: closed(real), gain: closed(real) })
}
one = { craft, fame, turn, cyc: real, stance?: word /^(rinnova|difendi|lascia)$/, shield?: day, title?: day, held: int 0..24, low: int 0..61,
        share, near, chain, place, market, power: real 0..2, level: int 0..4, crisis?: flag }
VOC = motori | digitale | mare | sapori | salute | arte | turismo | energia
```
About 2.5 kB, 6 kB at the bounds. No tile and no square is kept: `near` is worked out each month from the buildings. Reals are rounded to 4 decimals when written.

**Building field `trade`**, in `BUILDING_LIFE`: `int 1..63`, the number of the trade (section 4; numbers are never reused), only on grown buildings of sector C or I. Absent = ordinary. About 11 bytes in the save, on a quarter to a third of the firms.
- `check` takes away a `trade` that does not exist, on a home, on a building not grown, or on an I building of another `sector` than the trade asks; takes `lead.id` and `young` whose building is gone; without the slot takes every `trade` away.
- `growth.js`: rebuild and merge make a new record and copy `sector`, `fill`, `freight`; they must copy `trade` too when the new building is of the same sector (C or I). A merged lot takes the trade of the part with most people. Without this the vocation melts by itself.
- **Undo** covers `goal`, `effort`, `train`. All else is a figure.
- **Visitors** see all but `closed`.
- **Chance**: only its own generator and hashes of the building number. `sim.rng` is never touched: the nine sectors are still drawn by `pickSector` as today.
- **Switching on** in an existing city: every `craft` .04, `fame` 0; the first months give trades to firms that exist, at the pace of 3.6. The desk asks nothing in the first 24 months. **Off**: the slot goes, `trade` goes from every building; seed buildings stay with upkeep, jobs and power, without effect, and their tools hide (`system: 'vocation'` on the building, as in G 2).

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

With I on, `open/.45` in Sapori becomes `max(open/.45, 3*country.table(sim))` **[n]**. A contract of the gulf (section 7) adds .10.

## 3.4 Nearness, craft, name, strength
```
near   squares of 8x8 names; for each square with workers of the vocation, those in it and in the eight around, over H = clamp(.4 w, 120, 2500), at most 1;
       mean weighted by workers * (1 + .25 * part of them in a trade district) * min(1, w/120)
learn  = clamp01(1 - (skill - eq)/60)
seed   = clamp01((1500 n(own seed) + 220 n(helper) + 420 n(v_istituto) + 300 n(v_fondo)) / max(500, .12 W))
Craft  goal = share^2/(share^2 + .11^2) * (.7 + .3 learn) + .10 seed + (direction: .06 train/100)
       up   (goal - craft) * pace*(1 + .4 seed + .35 train/100 if direction)/250 a month        down /340
Name   goal = (craft*(.35 + .3 near + .3 chain) + .12 lead company + .08 title + .03 founders grown, at most 3) * clamp01(.15 + .75 market)
       up   /150 a month      down /200
Strength = .40 craft + .25 name + .35 sqrt(craft)*(.4 near + .6 chain)
```
Craft and name are what a city has learnt: they take 20 years to come and 30 to go. The third term cannot be had without craft: a fine port in a town that has never built a boat is worth nothing by itself.

## 3.5 Market
`first(year)` and `second(year)` are curves of the table. `market = (first*(1 - turn) + second*turn) * (1 + cyc)`, +.12 while defended. `cyc = clamp(.975 cyc + (chance - .5)*.07*shock, -.4, .3)`. With F on: `cyc` halved, and `* (1 + .18*shock*level)` with `level` of `times.season` **[n]**. Tourism has the season of the year as well: 1.02 / 1.20 / .92 / .72 from spring.

## 3.6 From strength to firms
```
A      = market*(.12 + .88 place)*(.3 + .9 strength)*(.55 + .45 learn) * (1 + push + .30 seed + .15 trade district + .10 lead)       half under 900 people
push   = 0 / .3 / .5 / .7 by effort, only for the direction
target = .44 * A^2 / (1 + sum of A^2 of all eight)
```
.44 **[c .38...50]** is the ceiling of all trades together: over half of every city stays ordinary. The square and the common sum are why there is no runaway: who pushes one takes from the others.
Each month a vocation may gain at most .4% of `W` in workers. In order of `A`:
1. Which trade: weights of the table; trades of chapter 1 weigh `1 - turn`, of chapter 2 `turn`, the others 1. The trade furthest under its part first.
2. Which building: an ordinary firm of the right host (I: of the right sector; C: any), with people, at most 1.6 times what is missing. The highest `2*min(1, like workers in the nine squares/300) + 2 in the trade district + .3 if dense`, ties by hash of the number.
3. No such I building left: **one a month in the whole city** changes `sector` among those whose trade sells badly (`demand < 1.05`). It is the present retool, asked by another reason.
4. A trade that is over its part (by 12% of the target or 20 workers), or a vocation over its target by 12%, gives back **one building a month**, the loneliest: an ordinary firm again. Nobody is dismissed by this step: work and closures stay of demand, as today.

## 3.7 Levels and title
| Level | Strength | Name |
|---|---|---|
| 0 | under 25, or share under 4% | (nothing is said) |
| 1 | 25 | «Qualche bottega» |
| 2 | 42 | «Un mestiere di casa» |
| 3 | 57, share 10%, 300 workers, among the two largest | «Conosciuta nel golfo» |
| 4 | 78, same conditions | «Una capitale» |

**Title**: 24 months at level 3 (a month below takes back two), 1500 people. **Lost** after 60 months under .47. At most two at a time follows from the conditions of level 3.

## 3.8 The second chapter
Starts when `second > .3` and either `second > first` or an answer was given. If strength is over .42 and share over 7%, the desk asks (`voc_turn`, section 6); until then, and for a small vocation, it goes as «Lascia fare».
```
turn += r * (.45 + .55 min(1, craft/.4)) * (.7 + .5 seed) / 150        r: Rinnova 1.5; Lascia fare .22; Difendi .1 for eight years, then .22
craft *= 1 - .0012 r                                                   what is learnt anew is partly unlearnt
```
7 to 12 years with Rinnova, 45 to 65 without. In between the market is the mean of an old thing nobody wants and a new one not yet known: this is the slump of a town that lived on one trade, and it is the largest effect of J.
**Rebirth** of a lost title is by the same way: craft fades slowly, so a town that was great and turns late still climbs in half the time of a new one.

## 3.9 What it gives and what it takes
`x = min(1, share/.2)*(.4 + .6 strength)`; `m = market`, for tourism with its season.
```
worth  = gain*strength*min(1.4, m)*(.5 + .8 seed) - .9*clamp01(.75 - m)           can be negative: the crisis of a town of one trade
income = w * 9 * worth * (rate C + rate I)/200 * .7 * era          a year; era 1900 .86, 1950 1, 2000 1.08, 2150 1.2
fx.demandC += .035*x*(min(1.3, m) - .72)      fx.demandI += .045*x*(same), x.4 if the first trade of the vocation lives in offices
```
Row of income `vocation` «Valore dei mestieri»; under zero it is written as an expense. All the rest goes in `effects(sim, fx)`, pure, from the slot. The numbers are those of `fx.*` as the prototype gave them, `demand*` included (`demand.js` doubles these later; they are **not** to be halved again). All times `x`, `demandR` for homes:

| Vocation | Gives | Takes |
|---|---|---|
| Motori | most work in industry | pollution +.13, traffic +.025, homes -.012, mood -.008 |
| Digitale | highest `gain`; schooling +.015 | homes -.042 (dear rents), mood -.012, power +.06 |
| Mare | visitors +.05, mood +.006 | sea -.08, pollution +.03 |
| Sapori | mood +.012, visitors +.07, health +.012 | water +.07, modest `gain` |
| Salute | health +.04, schooling +.02 | waste +.05, water +.03; the dearest seed and the slowest craft |
| Arte | visitors +.12, mood +.014 (-.014 when out of fashion) | crime +.035, homes -.014, the most nervous market |
| Turismo | visitors +.28*min(1.2, m), shops +.02 | shops -.024 out of season, homes -.03, mood -.016, waste +.08, water +.05; lowest `gain` |
| Energia | pollution -.08, power asked -.05 | visitors -.05, mood -.004; comes late |

All are within `LIFE_LIMIT` of INSIEME 4. The first prototype added `pollution sea waste power` on those of the month before, which `modern` does not reset, and lost half of the inhabitants: `effects` starts from an empty record.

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

Before 2008 and so on the words of today are used: nothing appears before its year, and all names of firms are made by the lists of `src/core/modern/names.js` plus these words.

| | First chapter: year market | Second chapter | shock | gain | pace | skill | Own seed | Helper |
|---|---|---|---|---|---|---|---|---|
| Motori | 1900 .1, 1912 .6, 1930 1, 1965 1.35, 1990 1.1, 2010 .9, 2035 .35, 2150 .15 | 2005 .1, 2020 .7, 2035 1.25, 2070 1.1, 2150 .85 | 1.1 | .95 | 1 | 66 | v_pista | - |
| Digitale | 1958 0, 1970 .35, 1985 .95, 2000 1.3, 2020 1.25, 2035 .7, 2060 .45, 2150 .35 | 2018 .1, 2030 1, 2050 1.35, 2090 1.1, 2150 .95 | 1.4 | 1.1 | 1.15 | 96 | v_calcolo | m_startup |
| Mare | 1900 1.2, 1945 1.15, 1975 .85, 2000 .7, 2040 .5, 2150 .45 | 2010 .1, 2028 .9, 2050 1.25, 2100 1.15, 2150 1.1 | 1 | 1.05 | .9 | 58 | v_scalo | p_marina |
| Sapori | 1900 1.05, 1935 1, 1970 .8, 1995 1, 2015 1.1, 2045 .75, 2150 .55 | 2015 .2, 2040 1, 2080 1.25, 2150 1.2 | .55 | .8 | 1.1 | 44 | v_cucina | m_vertical |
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
| Trade district: rule `trade` on a district of Quartieri | nothing | none | new firms of that vocation go there; +.15 on `A`; nearness +25%; rents of young firms x.8 |
| Relief: rule `relief` 0-50% | the tax not taken from firms of the vocation in that district: `workers there*6.6*mean rate*.7*relief` a year | 0; the page proposes 30 | in the prototype 30% goes with the district and the +.15 is of both: with 0 it is .09, with 50 .18 **[n]** |
| Seed buildings | below | none | `seed`: craft, `A`, faster turn |
| Lead company | question of the desk | no | section 6 |

All costs in the row of expense `vocation` «Vocazione». The direction may be changed at any time; what was learnt stays and fades at its pace. Changing it twice in 24 months is refused: «Hai cambiato direzione a marzo: prima di giugno 2031 non se ne accorgerebbe nessuno.»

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

A seed counts for all the vocations it serves (`v_istituto`, `v_fondo`: all). It saturates: one own seed is enough up to 12,500 workers. A seed gives three things: faster craft, a larger `A`, and more value from each worker (`.8 seed` in 3.9, by far the largest). Its yearly return is that term less its upkeep: for the first seed in a town with 1,500 workers of the vocation at strength 45 it gives 240 to 360 florins, less 95 to 230 of upkeep: paid back in 3 to 17 years (Motori 4, Arte and Turismo 11, Salute 17); under about 500 workers never; at level 4 with 4,000 workers, 2 years. The page says «Si ripaga in circa N anni» with the same formula, or «Qui non si ripaga da solo» when it does not.

**Founders** («imprese giovani»), at most 8, no question. Each month, from 1200 people: chance `min(.03, sum of .012*craft*(.5 + seed) over the vocations with craft > .22 and market > .6) * clamp(eq/eraEq, .5, 1.4)`; a firm of that vocation with fewer than 60 people gets a founder. It closes with chance `.003 + .03*clamp01((rent - .8)/.5) + .01*clamp01(.7 - market)` a month; `rent = rentFor(value, tightness)`, x.8 in the trade district. After 10 to 15 years it is grown: name +.04, and the sign gets larger. About two in three close. So a town that lets its centre grow dear loses the next generation while the present one looks well, and the window says it: «Tre imprese giovani su quattro hanno chiuso: l'affitto in centro è salito del 40%.»
Names: workshop of a family name (`FAMILIES`) or an invented word of two syllables from a list of the game; never a person described as a genius.

# 6. Decisions
On the common desk. At least 180 days between two of J.

| Kind | When | Choices: price, consequence | If nobody answers | Dept., urgency | At most |
|---|---|---|---|---|---|
| `voc_lean` **[n]** | a vocation reaches level 2 and there is no direction | **Punta su questo**: direction with effort 1, cost a year on the card. **Lascia che cresca da sé** | Lascia che cresca da sé | sindaco, 1 | 25 years |
| `voc_turn` | 3.8 | **Rinnova**: .25 florins a year for each worker of the vocation until the turn is done (about ten years). **Difendi**: .25 for 8 years, market +.12, then the same slump, later. **Lascia fare**: free, some fifty years between the old and the new | Lascia fare | piano, 1 | once for each vocation |
| `voc_lead` | with a direction: market >= .85, strength >= .3, 3000 people, none now, 10 years from the last that left (`past`), `desk.free`, not in a recession of F; chance .03 a month; cash over 6.4 a job | **Offerta piena**: 3.2 for each job at once and .55 a year for each for ten years. **Offerta sobria**: half of both, chance -12 points **[n]**. **No, grazie** | No, grazie | sindaco, 1, `private` until answered (INSIEME 2.1) | 4 years |

**The contest**: jobs = 6% of `W`, 60 to 1500. Chance = `clamp(.03 + .55 strength + .3 place + (piena .12), .08, .85)`, shown as «Probabilità 71%» with the names of the two other towns (neighbours of the gulf with their consent as names only, or invented). Only one draw, 30 days later; money is taken only if it is won.
**If it comes**: it takes the largest building with a trade of the vocation of at most 1.5 times the jobs (`lead.id`), its trade sells better (hook `market` +.3 for three years on that sector; a vocation of offices: `fx.demandC` +.01). `mood` starts at 60 and moves each month by `1.6*(market - .75 + .5(strength - .4) - .02(tax I - 10) - (.12 after the ten years))`; jobs follow within 1% a month. Under 12, or with a small chance ten years after the end of the terms, it goes: announced 180 days before, no second question («Hanno trovato di meglio altrove. Restano 340 persone che sanno fare quel lavoro.»); name x.85, goodwill -3, and founders get +.02 of chance for two years **[n]**.
F: `lead.id` is never chosen by its `closing`; a firm whose vocation is in crisis weighs x1.5 there.

Measured, all of J with a direction: 1 to 8 questions in 130-150 years, 4.3 on average; 0 or 1 without.

# 7. Links with the other systems
Each works with the other absent. J gives: `vocation.of(b)`, `vocation.strength(sim, k)` 0..1, `vocation.rank(sim)` -> `[{ k, level, title, share }]`, `vocation.dependence(sim)` = sum of the squares of the shares.

| System | Link |
|---|---|
| Quartieri | two rules more: `trade` (word VOC, `piano`) and `relief` (0..50, `sindaco`), in its shape, `RULE_DEPT` and `set_district_rule`. Without them there is no trade district; all else works |
| Rents, G | `rentPush(sim) = .10*x of Digitale + .05*x of Turismo + .03*x of Arte`, added by G to `tight`; then `demandR` of those three is halved, not to count it twice **[n]** |
| F | season on markets (3.5); a recession with `dependence > .08` gives the row «La città vive di un solo mestiere» in the card `lean`. J never writes in `times` |
| E | nothing |
| H | seed buildings pass through tenders like any public building. J gives no land value, so the grip on shops does not move |
| I | `table` in Sapori; readiness of events: `mestieri` + .2 strength of the best, `gusto` + .2 Sapori, `musica` and `luce` + .2 Arte, `regata` + .2 Mare, always within 1 **[n]** |
| Tourism | only through `fx.tourism`: the ceiling of I (.40) is for the two together |
| Honours, great works | none requires a title; `honours.js` may give one, «La città ha un nome», at the first title |
| Gulf | below |
| Elections | metric of promises `vocation` («livello della vocazione scelta», up). The reason `mestieri` in the poll. No bind |
| Film | `past` gives the marks: title, lost, turn. The title is written under the name of the city from that month |
| Challenge | states whether J is on; off in the kinds of problem of today. `barred`: nothing |
| Newspaper | title, loss, lead won or gone, first founder grown, start of a crisis: at most one of J a quarter |

**Gulf.** The snapshot of a city gains `craft?: { v: VOC, level: 0..4, title?: text(40) }`, only with the slot; the card of a city and the map of the gulf show the title. One kind of contract more, `skills` «Mestieri che si completano»: amount always 1, price 0 or more, 24 to 240 months, links road, rail or sea on both sides, at most 2 for each city, between cities whose best vocations (level 2 or more) are a pair: motori-digitale, motori-energia, digitale-arte, digitale-salute, mare-energia, mare-turismo, sapori-turismo, sapori-salute, arte-turismo. Both get chain +.10 for that vocation and name +.04 on its goal. It falls if one goes under level 1 for a year. Errors `no_pair` «Le due città fanno mestieri che non si completano.», `no_level` «Serve un mestiere di casa in tutte e due.» With an older server or a city without J the kind is not offered.

# 8. Commands
| Command | Input | Department | Refusals |
|---|---|---|---|
| `vocation` | `{ vocation? }`: the whole picture, or one with its reasons, what is missing, what a direction would cost and what to expect | read | `not_found` |
| `set_vocation` | `{ vocation: VOC \| null, effort?: 1..3, training?: 0..150 }` | sindaco | `refused`: changed twice in 24 months; Mare without a coast («Qui non c'è mare»); `invalid_input` |
| `set_district_rule` | `rule: 'trade' \| 'relief'` | piano, sindaco | `refused` «Prima scegli il mestiere del quartiere» (relief without trade) |
| `place_building` | the ten seeds | piano | those of today; before its year or off: `refused` |
| `answer_matter` | kinds of section 6 | by kind | those of the desk |

With the system off: `unknown_command` for the first two. `set_vocation` costs nothing at once; `yearly` is given to the ceilings of the month. It may be given for a vocation that does not suit: the answer has `warnings`.

**Output of `vocation`** (names of fields in English, texts in Italian, as the other commands):
```
{ goal: 'motori', effort: 2, training: 100, waiting: null, cost: { year: 612, relief: 210 }, gain: { year: 940 }, dependence: 0.07,
  vocations: [{ id: 'motori', name: 'Motori', level: 2, level_name: 'Un mestiere di casa', title: null, strength: 47, craft: 41, near: 66, chain: 72, name_known: 22,
    place: 81, market: 118, trend: 'up', workers: 1840, share: 0.14, turn: null | { done: 0.3, choice: 'rinnova' },
    why: ['Due istituti tecnici', 'Fonderie vicine'], missing: [{ text: 'Una pista di prova', command: 'place_building', input: { type: 'v_pista' }, cost: 1000 }], months_to_next: 74 }],
  lead: { name, vocation, jobs, mood: 'contenta', terms_until: '2031-04' } | null,
  young: { open: 4, born: 11, closed: 6, grown: 1, reason: 'affitti' }, past: [...] }
```
`missing`: at most 3, the terms of place, chain and seed that would add most to the strength of a mature vocation, each with a command if there is one. `months_to_next` is the present step run ahead with everything still, at most 240, otherwise null («oltre vent'anni»). `status` gains `vocation: { best, level, title, goal, share }`; `problems` gives `vocation_crisis`, `vocation_unfit`, `founders_rent`.

# 9. Window and words
**Where**: «Vocazione», in `'La città'`, key shift+O, section in the founding page («Vocazioni: la città può diventare famosa per un mestiere», on), a line in the inspection of a firm, a data map. Never opened by itself.
At 360 px one column, in this order:
1. **What it is becoming**: title or sentence, a bar with four marks. «Poggiomare sta diventando una città di motori. Un mestiere di casa, 47 su 100.» / «Un po' di tutto: nessun mestiere supera l'8% dei posti. È una scelta anche questa: una crisi qui non fa cadere tutto.»
2. **Why**: four lines, each a word, a bar, a figure and a cause. «Saper fare 41: 1.840 persone, da ventidue anni.» «Vicinanza 66: sei officine su dieci stanno tra il porto e la ferrovia.» «Filiera 72: ci sono le fonderie, manca chi progetta.» «Nome 22: fuori dal golfo non lo sa ancora nessuno.»
3. **What is missing**: up to three, each with its button and price.
4. **Direction**: nine choices as a list (the eight and «Nessuna»), each with one line on the place: «Adatta», «Si può fare, ma controvento», «Qui non c'è mare». Then effort (Leggera, Decisa, A testa bassa), training, cost a year, and always both sides: «Motori: più lavoro in officina e tasse più ricche. In cambio rumore, fumo, camion; se il mercato cala, cala tutta la città.»
5. **Markets**: small line of 40 years past, and in words the years to come: «Per vent'anni tira. Dopo il 2030 i motori a scoppio li compreranno in pochi.» The curve ahead is told only in words and only for 20 years.
6. Lead company, young firms, trade districts, contracts, past.

| Key | Text |
|---|---|
| place that does not suit | «Si può fare, ma controvento: manca chi ha studiato e il collegamento con fuori. Ci vorrà molto più tempo.» |
| waiting | «È presto: finché non c'è mercato non spendiamo nulla. La scelta resta segnata.» |
| title | «Nel golfo ora la chiamano Riva delle Vele.» |
| title lost | «Il nome resta sui cartelli, ma fuori lo usano in pochi.» |
| `voc_turn` | «I motori come li facciamo noi hanno i giorni contati. 2.300 persone sanno fare solo quelli.» |
| `voc_lead` | «Una grande azienda di motori cerca casa. Guarda anche Portalto e Castel Brina. Porterebbe 420 posti.» |
| won / lost | «Ha scelto noi.» / «Ha scelto Portalto: là il treno arriva fino al cancello.» (the term in which the city is weakest) |
| dependence | «Un posto su tre dipende dai motori. Se si fermano loro, si ferma il bilancio.» |
| young firm | «Due stanze, tre persone e una serranda che non chiude. Affitto basso, per ora.» |

**Poll** (`LIFE_ISSUES`): `mestieri` «Il lavoro della città»: weight up to .10 during a crisis of a vocation with share > 8%, times `min(1, share/.25)`; `affitti` is of G. **«Perché non cresce?»**: homes with Digitale or Turismo at `x > .5`: «Gli affitti salgono: chi non lavora nel mestiere della città cerca casa altrove»; a firm of a trade in crisis: «Il suo mestiere non tira: gli ordini sono a metà». **Advisors**: one line, when it is true: direction without a seed after 5 years; young firms that die for the rent; share over 25% within 15 years of the fall of the first chapter, told once.
**Data map** `vocation` «Mestieri»: firms by vocation, eight colours each with a sign (gear, chip, sail, ear of wheat, cross with a leaf, lantern, sunshade, blade), ordinary firms grey, border of the trade districts. **Handbook**: one page, the four forces and the price of each vocation.

# 10. On the map
`src/render/life/vocation.js` reads `b.trade` and levels only; `null` when no building has a trade. All instanced; at most one sign for each building and 400 moving or lit extras in view; nothing animated with reduced motion.

| | Level 1: signs, few things | Level 2 and 3: streets change | Level 4 and night |
|---|---|---|---|
| Motori | wrought sign with a gear; chassis on trestles in the yard | test cars with a chalk number, car carriers, tyre stacks | a car on a plinth at the gate of the city; benches lit at night, a glow behind the shutters |
| Digitale | small brass plate; antennas, then dishes | glazed ground floors, bicycles in rows, people with a case at noon | whole floors lit until late, cold light |
| Mare | anchor sign, hull frames, sails to dry | masts in the port, carts with ropes and later trailers with hulls | tall hull on the slip, lamps on the quay; second chapter: tower bases on the pier |
| Sapori | painted sign, crates, awnings | tables outside, vans at dawn | strings of lamps in the lanes, people till midnight |
| Salute | green lamp, white window frames | greenhouses, shuttle, people in light coats | one lit window in three all night |
| Arte | posters on walls, canvases to dry | a troupe with lamps and a trolley in a street, one in the city each day | marquees with bulbs, projector beam on evenings of feast |
| Turismo | shutters in colours, sunshades on terraces | coaches, small boats, luggage; in winter half the shutters down | promenade lit; in winter dark |
| Energia | blue-painted sheds, small rotor on a roof | long lorries with a blade, panels on roofs of firms | rotors at the gate; warm, low street light |

In a crisis: a third of the signs unlit and shutters down (by hash of the building). The title is on the sign at the way into the city: `Benvenuti a <città>, <titolo>`.

# 11. What the measures say
Long games of the automatic mayor on a small coast town (`small:lampare`, two seeds), 1908-2060: he chooses the direction on the first day at effort 2, training 100%, relief 30%, builds seeds when the budget allows, takes every lead company offered and answers Rinnova. E to I are **not** in these runs.

**Is one better than the others?** Means of 152 years over 74 games in five rounds of calibration (choices the same, `gain`, turn and thresholds moved); between brackets the lowest and highest game.

| Direction | Games | People, thousands | Mood | Income, thousands a year | Cash at the end, thousands |
|---|---|---|---|---|---|
| system off | 2 | 44.2 (43-45) | 64 | 31.2 | 823 |
| **none** | 7 | 45.4 (42-48) | 68 | 31.1 | 842 |
| Motori | 9 | 43.9 (38-49) | 67 | 30.4 | 823 |
| Digitale | 8 | 45.8 (42-50) | 68 | 31.3 | 803 |
| Mare | 8 | 41.6 (30-52) | 66 | 29.8 | 863 |
| Sapori | 8 | 42.6 (39-45) | 68 | 29.4 | 641 |
| Salute | 9 | 44.1 (33-50) | 66 | 30.8 | 878 |
| Arte | 9 | 45.3 (43-48) | 71 | 31.6 | 942 |
| Turismo | 8 | 41.3 (38-45) | 64 | 28.9 | 557 |
| Energia | 8 | 41.6 (36-45) | 68 | 28.9 | 605 |

No bankruptcy; one month in the red in all; lowest mood of any month 34. The means stay within 9% in people and 5 points in mood of «none», less than two games of the same direction differ. **All nine are playable and none wins**; the differences are too small for this number of games to rank them. A vocation does not make a town larger: it makes it something. Turismo and Energia are the plainest in cash, Arte and Salute the best.

**What each becomes**, with the constants of this document (first seed; florins a year, means of 152 years):

| Direction | Cost of the lever + upkeep of the seeds | Value of the trades | First year of level 1 / 2 / 3 / 4 | Years with the title | Largest share | Crises | Questions | Level every ten years, 1920-2060 |
|---|---|---|---|---|---|---|---|---|
| none | 0 | 195 | 1944 / 1962 / - / - | 0 | 20% | 0 | 0 | 0 0 0 0 1 1 2 2 2 1 1 1 0 1 1 |
| Motori | 1156 + 266 | 1461 | 1926 / 1937 / 1944 / 1957 | 114 | 38% | 0 | 5 | 0 0 1 2 3 4 4 4 4 4 4 4 3 3 3 |
| Digitale | 1154 + 0 | 1066 | 1992 / 2001 / 2008 / 2025 | 50 | 43% | 0 | 3 | 0 0 0 0 0 0 0 0 0 1 3 3 3 3 4 |
| Mare | 713 + 227 | 1178 | 1916 / 1922 / 1931 / 1947 | 126 | 53% | 1 | 5 | 0 1 2 3 4 4 4 3 3 3 3 3 3 3 4 |
| Sapori | 1164 + 370 | 2245 | 1912 / 1915 / 1919 / 1928 | 139 | 35% | 0 | 5 | 0 3 4 4 4 4 4 4 4 4 4 4 4 4 4 |
| Salute | 1198 + 425 | 2500 | 1937 / 1952 / 1958 / 1976 | 100 | 36% | 0 | 5 | 0 0 0 1 1 3 3 4 4 4 4 4 4 4 4 |
| Arte | 1137 + 245 | 1872 | 1921 / 1927 / 1931 / 1940 | 127 | 45% | 1 | 4 | 0 0 2 3 4 4 4 4 4 4 4 4 4 4 4 |
| Turismo | 1199 + 259 | 1521 | 1917 / 1926 / 1932 / 1950 | 126 | 43% | 1 | 3 | 0 1 2 3 4 4 4 4 4 4 4 4 4 4 4 |
| Energia | 928 + 289 | 1282 | 1992 / 2010 / 2017 / 2035 | 40 | 38% | 0 | 3 | 0 0 0 0 0 0 0 0 0 1 1 3 3 3 3 |

Shares over 44% are the memory of a town that has just shrunk: other firms went first. The lever costs 3 to 5% of the income (INSIEME 5).

**In its own era** (a town of 1955, to 2085, calibration before the last): Digitale level 1 in 1988, 3 in 2006, 4 in 2049; Salute 1967, 1986, 2003; Energia 2001, 2023, back to 2 and up again; none reaches 2 in 2009 and no title.

**The turn** (first seed, 2010-2060, same calibration, one game each):

| | Mean market | Years with market under .75 | Value a year | Cost a year |
|---|---|---|---|---|
| Motori, Rinnova | 1.03 | 13 | 1607 | 1509 |
| Motori, Lascia fare | .69 | 33 | 814 | 1269 |
| Motori, Difendi | .65 | 37 | 788 | 1206 |
| Arte, Rinnova | 1.04 | 6 | 3090 | 2129 |
| Arte, Lascia fare | .83 | 19 | 2008 | 1776 |
| Arte, Difendi | .79 | 18 | 1862 | 1937 |

Rinnova is the good answer for who can pay it. Difendi buys calm for eight years and nothing else in florins: the card says so.

**The levers** (Motori, first seed): with effort 1 and no seed, district, training or lead company, level 2 in 1970 and level 3 only for a while in 1995-2010, 24 years of title. The direction and the district do most; seeds move the *years* of the levels by less than the noise of one game, and are worth their price for the value they add. From the first bench to the day in which all seeds have paid for themselves: Sapori and Mare 18 years, Arte 32, Motori 37-55, Turismo 43, Salute 48-63, Energia 123: the mayor of the prototype builds them decades before there is a market. Hence the page must say «Si ripaga in circa N anni» for *today*, and «Troppo presto» when it is.

**Young firms**: of 100 born, 33 grew up. **Lead companies**: 161 won and 109 gone again in 74 games.

**Mistakes found on the way**: effects added month on month (3.9); a level 4 reached in 25 years by everybody (craft and name slowed from 144 and 96 to 250 and 150 months); a second chapter that opened by itself so fast that no answer mattered (`Lascia fare` from .75 to .22); seeds that did not pay in a century (`.8 seed` in the value).
One game (Salute, 1955) fell from 67,000 to 20,000 people in 2057: in one month half of the town was cut off from the current, with power to spare, and the automatic mayor never joined the wires. It is not J, but it is in the means.

# 12. Cost
One pass on the buildings, arithmetic over the squares that have firms, one search among ordinary firms for each vocation that grows. Measured on a busy machine: 1.2% of a month at worst in 74 games (2-7 ms where a whole month took 180-700). Ceiling for the builder: 2% of a month. The frame: nothing with no trade in view; otherwise at most 3 instanced calls more.

# 13. Common ground needed
1. Slot `vocation` with its shape; field `trade` in `BUILDING_LIFE`; copied by rebuild and merge in `growth.js`.
2. The desk (INSIEME 2) with the kinds `voc_lean voc_turn voc_lead`.
3. Hooks `effects(sim, fx)` and `market(sim, s, d)`; `built` and `gone` for `lead.id` and `young`. `book`, `worries`, `month` as they are. Before `effects`, **every key it touches is zero**, also those `modern` does not reset: `pollution sea waste power`.
4. Rows `vocation` in income and expense of `LIFE_LINES`; reason `mestieri` in `LIFE_ISSUES`; the switch at the founding and in the options; `system: 'vocation'` on buildings, read by `toolLock` (INSIEME 6). Heading «Mestieri» in the drawer of services.
5. Two rules more in `districts`.
6. `skills` in `GOODS`/`TRADE` and `craft` in the snapshot of `src/net/protocol.js`: its own commit, by who holds the gulf; J is complete without it.
7. J is the last of the six in the month: it reads all, nobody needs it in the same month. Merged after A (districts) and the other five.

# 14. Acceptance
1. Without the slot: old saves, prints, bytes and frames unchanged; no building has `trade`. With it: `sim.rng` gives the same numbers up to the first firm that differs, and J never draws from it (a spy in the test).
2. Same seed and commands, same history of 60 years; also saving and opening every year, growing the land on each side, on the page and on the server.
3. Rebuild, merge and undo keep `trade` where section 2 says; a hostile save (trade 63 on a home, 500 founders, lead on a building that is not there, NaN strengths) opens and plays.
4. `scripts/proto-voc-run.mjs` rewritten on the real system: for the eight and none, 4 seeds, 1908-2058: nobody bankrupt, at most 3 months in the red; with 4 seeds or more, mean population of each within 15% of none and mean approval within 7 points; no vocation first in population, cash and mood together.
5. Each of the eight with a direction reaches level 3 within 45 years from the first year in which its market is over .8; without direction, no seed and no district, no city goes over level 3 (a title by history alone is rare, and allowed), and the share of a single vocation stays under 30%.
6. All trades never over 48% of `W` while `W` is not falling; never three vocations at level 3.
7. Motori and Salute, years of the turn: with Rinnova strength at the end is above that with Lascia fare, and the years with market under .75 are fewer than half.
8. The cost shown in the window is that of the budget within 5%; every line of «Perché» is a figure of the state; moving it moves the bar in the said direction.
9. Questions: at most 8 in 150 years; none in the first 24 months; defaults never cost money.
10. A direction on a place that does not suit says so in the window, API and CLI with the same words; Mare inland is refused.
11. Young firms: with land value of the centre raised to 180 at least twice as many close in 20 years as at 80.
12. 360 px, 200% text, keyboard alone, simulated colour-blindness on the data map; pictures at levels 0, 2, 4 and in crisis for each vocation.
13. No name of a company, product, person or place that exists (list of words in the test).
14. Month within 2%, slot under 6 kB at the bounds.

# 15. Open risks
- **Games of 152 years differ by 10-20% by chance.** Eight games for each direction prove that none collapses and none runs away, not a ranking. Repeat with 8 seeds on the real system.
- **Sapori is too steady**: level 3 in 1919 and never down. Its market never goes under .75. To try: 1970 .6 instead of .8, `pace` .9. Arte and Turismo also stay at 4 for a century with Rinnova.
- **Digitale and Energia cannot be felt before 1990** in an old town: 80 years with the direction «in attesa». It is honest and free, but the window must propose something for today as well.
- **Not prototyped**, marked **[n]**: links with F, G, I; `voc_lean`; the sober offer; a relief other than 30%; gulf contracts; the lead company in a real building. The trade district was the squares around the thickest group, not one drawn by a player.
- J with E-I all on is not measured: with Turismo and the feasts of I the ceiling of visitors (.45) will be touched, and the mood is pressed by six systems at once.
- `trade` must survive rebuild and merge: if a builder forgets it the numbers still look plausible, only lower. Test 3 is there for this.
- Only small towns on one coast, and one of 1955: inland, islands and towns over 100,000 people are not measured.
- The automatic mayor always answers Rinnova and always takes the lead company; a beginner without direction is the row «none».
