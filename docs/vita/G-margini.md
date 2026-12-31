# G. People at the margins (Le persone ai margini)

Built. This is the design, written before the code: section 13 says where the game differs. Prototype of G and H together, on the real simulation in a closed loop: `scripts/proto-gh-modello.mjs` (the step), `scripts/proto-gh.mjs` (four mayors), `scripts/proto-gh-misura.mjs` (what towns have today).
Common ground, words (*place*, *name*, `figure`, `closed`, `ctx.live`, hooks) and rules R1-R6: [docs/VITA.md](../VITA.md). The desk of decisions and the hooks: [INSIEME.md](INSIEME.md), sections 2 and 3. **[c]** = starting value to calibrate, **[n]** = not in the prototype. Slot `state.margins`, files `src/core/life/margins.js`, `src/api/life/margins.js`, `src/ui/life/margins.js`. All constants in one table at the head of the first.
**What is common to all the systems (desk, hooks, order of the month, ceilings, windows, maps, switches, files) is in [INSIEME.md](INSIEME.md), which wins where this document says otherwise.**

# 1. In one page
- Rents and lost jobs push some families out of their home. Few in a town that looks after it (about 0.7 in 1000), 2 to 3 in 1000 where nobody does.
- The mayor has **one choice**: help **Minimo / Normale / Largo**. The rest runs by itself.
- What changes things for good are buildings: municipal homes in three sizes, nursery, homes and day centre for the old, hostel, help desk, town hall, covered market, a quiet house for every faith, a cemetery.
- Municipal homes spread about do well; a whole quarter of them costs less for each home and closes on itself.
- A quarter can grow dear and one can empty: both have a price, and both are asked about, seldom.
- The game never says that people without a home bring crime, dirt or fear. No formula and no text links the two. The cause shown is always rent, work or a missing service.

# 2. State
```
margins: {
  aid:    word /^(minimo|normale|largo)$/            default normale
  street: figure(real 0..1e6)      people without a home of their own, beds included
  beds:   figure(int)              of these, who sleeps in a hostel
  year:   figure(list(real, 12))   people evicted, last twelve months
  jobless: figure(real 0..100)     unemployment of the month before
  was:    figure(dict(real 0..255, 2048, SQUARE))     slow average of the land value by square
  pact:   figure(dict(int day, 8, SQUARE))            squares with a rent pact, until
  tombs:  figure(real 0..1e7), dead: figure(list(int, 30))     places taken; burials of the last years, the newest last
  now:    figure(int)              burials of the year in progress
  turn:   int 15..30               years a place is kept, default 30
  away:   figure(flag)             burials go to the neighbours
  winter: flag                     gyms open every winter (answer of the desk)
  asked:  closed(figure(dict(int day, 8)))
  sum:    figure({ out, strain, own, share, mixed, nursery, elders, left, homes: { free, asked }, rising?: SQUARE, falling?: SQUARE })      what windows, maps and hooks read
}
SQUARE = /^-?\d{1,4}_-?\d{1,4}$/       the same squares of names as E, side 16
```
- `street` and people of `sum.out` are **not** in `state.population`, which counts who lives in a building (`src/core/sim/population.js`). They are shown beside it, never subtracted.
- `was` keeps only squares where somebody lives; over 2048 the emptiest go (ties by name). About 14 bytes each: 28 kB at the bound, under 1 kB in a town of 40,000.
- Building fields: none of its own. A municipal home is a building with `b.people`. `pact` and `was` are keys and not tiles: `moveSlot` has nothing to do.
- `check`: numbers rounded to 0.01, squares without homes dropped at the next month.
- Undo covers `aid`. `turn`, `winter`, pacts are answers and do not come back.
- Visitors: everything but `asked`. Money is in the budget, which they do not see.
- Switched on in an existing city: `street = 0.0006 * population`, `was` = values of today, `tombs = 0`; no question in the first 24 months; the poll reason `cemetery` starts after 5 years.
- Off: the slot goes, municipal buildings stay and work as ordinary homes at full taxes; the others keep upkeep and jobs without effect. Their tools are hidden and `techYear` (`milestones.js`) does not announce them: rule `system: 'margins'` on the building (the same field for all the systems, INSIEME.md 6), read by `toolLock` («Fa parte di "Le persone ai margini", spento in questa città»).

# 3. The monthly step
Generator in `month(sim)`, after `modern.month`; `yield` every 500 buildings. One pass, shared with H (`src/core/life/squares.js`): whoever of the two is on asks for it, once a month.

## 3.1 Three incomes
`I = sim.modern.income` (florins a year for a home of 2.4). Low `0.55 I`, middle `I`, high `2 I`. For each home building, `V` = mean value of the city's homes (`modern.S.value`):
```
low0 = 0.3 + 0.9*max(0, u - 0.04) - 0.25*(clamp(eq/eraEq, .75, 1.35) - 1)          u: unemployment 0..1
z    = (value - V)/60 + 0.12*(level - 3)
low  = clamp(low0 - 0.16 z, .06, .72)      high = clamp(0.16 + 0.14 z, .02, .7)     middle = the rest
```
Municipal homes count as all low. Nothing is saved for a building: the split is worked out again. It is a reading of what the simulation has (value, height, work, schooling); it does not change `homeIncome`.
Measured: low 34% in a new town, 18-28% in a grown one.

## 3.2 Rent that is too much
```
rent   = rentFor(value, tight) * (pact ? .8 : 1)              rentFor, tightness: src/core/modern/society.js
tight  = tightness(M) * (1 - 0.5*min(.3, share))              share = people in municipal homes / population
load   = rent*0.62 / (0.55*I*(1 + .04 if there is an open c_market))
strained = people*low * clamp01((load - .33)/.22)             [c .30.. .36]
```
Measured `strain` (strained/population): 5-6.5% in growth years, 0-3% later.
**evicted a month** `= (strained*.006 + max(0, du)*.0003*low0*population) * (1 - stop) * hard`, `du` = rise of unemployment in points this month, `hard = 1 + 0.6*max(0, -level)` from `times.season` when F is on **[n]**.
`stop = 1 - (1 - aid.stop)*(1 - .15 if an open c_law)`.

## 3.3 Without a home
| Aid | Cost, florins a year for 1000 people | `stop` | `out` a month |
|---|---|---|---|
| Minimo | 3 | 0 | .03 |
| Normale | 10 | .35 | .045 |
| Largo | 22 **[c 18..30]** | .65 | .07 |

The measures of section 9 were taken with 12 and 30. Put together with the other systems the careful mayor spent a quarter of the income of the century on them, more than half of it on G and H: hence 10 and 22.
```
street += evicted*.3 + population*.00008 - street*(out + .05*desk)          0 .. 2.5% of the population
desk    = clamp01(150 * open s_desk / street)         beds = min(street, 80 * open s_hostel)         out of doors = street - beds
```
The other 70% of the evicted find a smaller home in town: `sim.demand` and the homes they leave follow by themselves.
Municipal homes take up to 12% of their places a month, **half of them for people without a home** (`street` falls by that number), the rest for the families of the waiting list `sum.homes.asked = 1.2*strained*.25 + street`. `growth.habitat` (`src/core/sim/growth.js`), which fills `d.housing` by the demand, skips `d.social`.
Arrivals of F waiting in shelters are **not** in `street`; who leaves after 18 months goes elsewhere and is not added.

## 3.4 Quarters that grow dear and quarters that empty
For each square: `was += (value - was)/48`, `trend = value/max(20, was) - 1`.
- **Dear**: `trend > .12`, more than 400 people, strained over 30% of the low incomes.
- **Emptying**: over 12 lots with 12% or more of them empty, or `trend < -.15`, value under 110, more than 200 people.
Each has a cost without any question: dear squares feed 3.2; empty ones have already `blight`, crime on the abandoned building and lower value. G adds nothing there.

## 3.5 Together or apart
`m` = municipal share of the people of a square.
```
shut  = clamp01((m - .35)/.4)       schooling of those squares x (1 - .12 shut), land value -6 shut        field(sim, 'coverage' and 'value')  [n]
mixed = part of the municipal tenants living where m <= .25       fx.education += .008 * mixed * clamp01(share/.04)
```
`field(sim, name)` must accept `'education'`: the coverage of schools as `S.health` and the others are now (`fields.js`).
Said in the preview of the tool: «Qui le case comunali sarebbero il 18% del quartiere: mescolate bene.» / «...il 61%: più servizi da portare, e la scuola qui faticherà di più.» Never about who lives there.

## 3.6 Children and the old
```
nursery = clamp01(3600 * open s_nursery / population)       elders = clamp01((12000 s_elders + 4000 s_daycentre)/population + .3*clamp01(6000 c_meeting/population))
sim.workShare *= 1 + .035*nursery*era + .012*elders*clamp01(elderly/.06)          era: 1900 .3, 1960 .6, 1990 1
fx.health += .010*elders - .02*clamp01(out of doors per 1000/15)
```
`workShare` is set anew each month by `populationMonth`, which runs **after** `monthlyFactors`: the factor goes in the hook `people(sim)`, called there just before `state.workforce` is worked out. In `effects` it would be lost. Measured +0 to +4.7%.

## 3.7 The cemetery
A cemetery has 10,325 places (4x4 tiles, 55% of the ground in graves of 3 m2, 2.2 for each: ground and walls). Burials of a year: `state.deaths * (1 - .83*ashes)`, `ashes` 1960 0, 1980 .05, 2005 .15, 2025 .4, 2060 .65. After `turn` years the place is free again. No room, or no cemetery: burials go to the neighbour towns at 0.12 florins each, and over 3,000 people the reason `cemetery` weighs .08 (.12 in the prototype: the only voice that every town of the paired runs had, always at its top).
One takes 344 burials a year at 30 years: about 31,000 people before 1980, 47,000 in 2025. `sum.left` = years left at the present pace, shown from 15 down.

# 4. Money
| Row | Formula |
|---|---|
| `LIFE_LINES.expense.margins` «Casa e cura» | aid, pacts (0.06 a person a year), burials outside, answers |
| rows of the departments | upkeep of the buildings, by `d.dept`: `health` for elders, daycentre, cemetery, hostel; `school` for the nursery; `margins` for homes and desk; `admin` for the hall |
| `LIFE_LINES.income.rents` «Affitti comunali» | tenants * `0.2 * 0.55 * I / 2.4` |
| `taxR` | `economy.js` counts `(b.people)*5.5*tr` for every `d.housing`: for `d.social` x .35 |

Measured share of the income (30 games, section 9): careful 6-9% with the buildings, less 0.4-0.9% of rents; average 3-4%; who ignores it 1.6-2%.

# 5. What it does to the figures that exist
| Figure | Where | Not counted twice because |
|---|---|---|
| `housing.burden`, `pressure` | not touched, only read through `tight` | they already push demand (-.045), crime (+.02) and the reason `rent`. `margins` weighs people out of doors, not rents |
| rents | `tight` of the municipal share | the laws `affitto_calmo` (.84) and `case_comune` (.93) stay and multiply; floor of the whole: .6 |
| population | municipal homes add `b.people` within the capacity | taken out of `street` first; the rest are new residents by the same count of `population.js` |
| demand R | none by hand | places of municipal homes count in `capR` of `demand.js` as those of every `d.housing`, at 60% |
| work | `sim.workShare` | set anew monthly |
| health, schooling | `fx.health`, `fx.education` | through `effects`; `elderly` in `society.js` has its own term only over 16% of old people |
| crime | **nothing**, by design | |
| mood | `worries.margins = .5*clamp01((out per 1000 - 1)/7)`, `worries.cemetery` .08; goodwill of the answers | out of doors only, so that a hostel is seen at once |
| approval | through the poll | elections read `state.poll.issues` and need nothing else |

`LIFE_ISSUES`: `margins` «Persone senza casa», `cemetery` «Cimitero senza posto» (a reason without a label breaks `newspaper.js`: a test holds the two lists together).
«Perché non cresce?»: `dear` «Qui l'affitto è troppo alto per chi cerca casa», `emptying` «Il quartiere si svuota: un edificio su sei è vuoto», `nocare` «Mancano posti al nido: molti genitori non possono lavorare».

# 6. Buildings
In the way of `INPUTS` of `src/core/model.js`; prices are what `derive` gives. All from 1900, `h_tower` from 1948 (nine floors need lifts). All want street, light, water.

| Id | Name | Inputs | Price, year | What it gives | Look |
|---|---|---|---|---|---|
| `h_court` | Corte comunale | `size [2,1], cover .45, floors 3, finish corrente, kit 6, staff 1` | 160, 4 | 86 people | three-storey house round a court with a fig tree and washing lines |
| `h_block` | Palazzina comunale | `size [2,2], cover .4, floors 5, finish corrente, kit 14, staff 2` | 460, 11 | 256 | two long blocks with coloured loggias, benches and a bicycle shed |
| `h_tower` | Caseggiato comunale | `size [3,3], cover .35, floors 9, finish corrente, kit 90, staff 6, since [1938, 10]` | 1600, 35 | 907 | stepped slabs, terraces, a covered walk at the foot |
| `s_nursery` | Nido | `size [2,1], cover .4, floors 1, finish civico, kit 20, staff 14, care 260, minutes 9, by piedi` | 95, 35 | care of 3,600 residents | low house, round windows at a child's height, sandpit |
| `s_elders` | Residenza per anziani | `size [2,2], cover .4, floors 3, finish civico, kit 90, staff 26, care 460` | 480, 70 | 12,000 | balconies to the south, garden with a rail along the path |
| `s_daycentre` | Centro diurno | `size [1,1], cover .5, floors 1, finish civico, kit 12, staff 8, care 500` | 60, 21 | 4,000 | veranda, bowls court |
| `s_hostel` | Locanda dei passi | `size [2,1], cover .5, floors 2, finish civico, kit 24, staff 14` | 190, 35 | 80 beds | wide lit doorway, long table behind the glass |
| `s_desk` | Sportello della casa | `size [1,1], cover .4, floors 2, finish civico, kit 10, staff 8` | 80, 21 | follows 150 people | small office with a big sign shaped as a key |
| `s_cemetery` | Camposanto | `size [4,4], green 1, cover .04, floors 1, finish opera, kit 60, staff 6` | 370, 19 | 10,325 places | walls, cypresses, small lamps at night; value of the ground beside -3 **[c]** |
| `c_hall` | Palazzo del comune | `size [3,2], cover .45, floors 3, finish opera, kit 120, staff 60`, one only | 1200, 165 | `admin` -5% **[n]**, controls +.15 (H) | arcade, clock, balcony with the flag of the city |
| `c_market` | Mercato coperto | `size [3,2], cover .7, floors 1, finish civico, kit 40, staff 10, places 160` | 400, 30 | leisure 960; low incomes reach 4% further; shops of the square less exposed to blackmail (H); small dates of I x1.2 | iron and glass vault, striped awnings |
| `c_meeting` | Casa del raccoglimento | `size [2,1], cover .5, floors 1.5, finish opera, kit 20, staff 2, places 320` | 230, 8 | leisure 640, part of `elders` | plain round hall with light from above, no sign of any faith, an olive tree |

`c_law` is in [H-legalita.md](H-legalita.md). Hall and `c_law` are allowed when G **or** H is on; everything else needs G.
Homes: `housing` = floor area/50. The value of `d.housing` in the density field (fixed at 200 in `fields.js`) must be `min(200, people per tile)` for `d.social`: 43, 64, 101.
Departments: `h_*`, `c_market` piano; `s_*`, `c_meeting` servizi; `c_hall` sindaco.
Buying a municipal home is never done tenant by tenant; nobody is chosen, moved or named by the player.

# 7. Decisions
All urgency 1 of the desk. G puts at most **one** matter at a time in the queue, and none in the first 24 months or while a blow of F is on: of those whose rest is over, the one that has waited longest in proportion to its rest. On easy every rest is half as long again. If the same default is applied twice in a row, the rest of that kind doubles until a person answers once **[n]**.

| Kind | When | Choices: price, consequence | If nobody answers | Rest | Department |
|---|---|---|---|---|---|
| `evictions` | over 30 people a year and 3 homes in 1000 | **Paga gli arretrati**: 1.2 a home; `street` x.7, goodwill +2. **Piano a rate**: 0.4; x.85, +1. **Lascia ai proprietari**: goodwill -2 | Lascia | 4 years | servizi |
| `dear` | a dear square | **Patto sugli affitti**: 0.06 a person a year for 5 years; rents x.8 there, sprouting there x.85 **[n]**. **Lascia fare**: value goes on rising, taxes with it; goodwill -1 | Lascia | 5 years | piano |
| `emptying` | an emptying square | **Ripara e riapri**: 200 + 40 a lot; empty lots there restart (`stress = 0`), goodwill +2. **Fai verde**: 60 + 6 a lot; half of the empty lots become gardens, +2. **Lascia fare**: -1 | Lascia | 5 years | piano |
| `cemetery` | under 4 years left | **Tieni i posti cinque anni in meno** (to 15): free, goodwill -1.5. **Allarga** the one there: 110, +3,097 places, twice at most each. **Accordo coi vicini**: 0.12 a burial | five years less | 6 years | servizi |
| `winter` | November, over 40 out of doors, 3 in 10 | **Apri le palestre ogni inverno**: 40 + 0.6 a person, every year it is needed; goodwill +1.5 once. **Solo quest'anno**: same price. **No**: -1.5 | No | 3 years | servizi |

In the prototype «ogni inverno» was asked again each time: with the standing answer the figure of `winter` below is an upper bound.
Measured in 100 years, mean of six towns:

| | careful | average | ignores | does the worst |
|---|---|---|---|---|
| evictions / dear / emptying | 0 / 2.4 / 6.0 | 1.2 / 2.4 / 9.8 | 2.8 / 4.0 / 5.8 | 4.2 / 3.4 / 10.8 |
| cemetery / winter | 1.6 / 0 | 1.6 / 0.4 | 0 / 17.3 | 0 / 17.9 |
| all of G | 10 | 15 | 30 | 36 |

# 8. Commands, windows, words
| Command | Input | Department |
|---|---|---|
| `margins` | `{ square? }`: people without a home, beds, strained, municipal homes and waiting list, coverage of nursery and old age, cemetery, incomes by square | read |
| `set_margins` | `{ aid }`, with `peek`: cost a year now and after | servizi |
| `matters`, `answer_matter` | of the desk | by kind |

Buildings through `build` as always. The switch of the system is the common one of the city options, owner only.
- **Where**: the row «Casa e cura» of the window «La cura della città» (INSIEME.md 7): three buttons with the price a year, four lines (senza casa, case comunali, nido e anziani, camposanto), each with the building that helps.
- **Words**: «41 persone senza casa: 28 dormono alla Locanda, 13 fuori.» «Una famiglia su dodici spende più di metà di quello che ha per l'affitto.» «Case comunali: 640 persone, 38 posti liberi, 120 in attesa.» «Posti al nido per un bambino su due.» «Al camposanto restano 9 anni.» «Normale: 400 ƒ l'anno. Ferma uno sfratto su tre.»
- **Maps**: `incomes` («Redditi»: share of low, middle, high in each square; colour by the largest with one, two or three dots, never a ranking; legend «Chi può spendere quanto»; a dear square has an arrow up, an emptying one an arrow down, a pact a border; the figure under the pointer adds how many spend too much on rent), `care` (reach of nursery, elders, desk and of the shelters of F). The map of rents alone was cut: it said the same thing as the arrows. Text versions in `src/api/life/maps.js`.
- **On the map**: people at the door of the Locanda in the evening, prams near a nursery; no figures lying in the street.
- **Inspect**: a home building shows the three shares and «affitto 0,31 di quello che guadagna»; a municipal one, places and waiting list.
- **Newspaper**: a home for the hundredth family, the market opens, a dear quarter («In via del Molo gli affitti corrono»); at most two a year.
- **Return summary**: «Senza casa: da 34 a 21»; «Nessuna risposta sul camposanto: i posti si tengono 25 anni».
- **For programs**: `status.margins = { aid, without_home, beds, strained, municipal: { people, free, waiting }, nursery, elders, cemetery_years }`; `problems`: `homeless`, `rents`, `cemetery`, `nursery`, each with the command that helps.
- 360 px: the four lines stack, buttons in one row; a map is never told by colour only.

# 9. What the measures say
Six towns (1908, 1930 hard, 1949, 1949 easy, 1974, 2012), 73 to 87 years each, G and H together, automatic mayor for everything else.

| | People without a home, per 1000: mean, worst year | Municipal homes | Work | Mean approval against the same town without G and H, in the order above |
|---|---|---|---|---|
| careful | 0.6-0.8, 0.9-2.4 (in most towns all have a bed) | 1.8-3.8% | +1.7 to +4.3% | +4, +5, +5, +7, +4, -5 |
| average | 1.1-1.4, 2.4-3.3 | 1.9-3.7% | +0.5 to +1.9% | -6, -3, -3, +6, -2, +3 |
| ignores | 2.1-3.2, 3.3-3.9 | 0 | 0 | -7, +1, -8, -5, -8, -1 |
| does the worst | 3.1-4.4, 4.7-6.5 | 0 | 0 | -17, -3, -13, -8, -13, -10 |

No game was lost. Population at the end is from 28% under to 75% over that of the same town without them, with no order among the four mayors: long games are chaotic, and a single pair proves nothing about growth. The easy town ignored for 86 years ends with 46,900 people and a mean approval of 63 (59,400 and 68 without the systems).

# 10. Cost
G and H together: 0.29 s of 61 s of simulation in a profiled game of 36 years to 45,000 people, **0.5% of a month**; 1.1-1.7 ms for each month in one piece, in slices when built. Ceiling for the builder: 1.5% for the two.

# 11. Acceptance
1. A save without `margins` opens, runs 20 years and is written byte for byte as today; no tool of G in lists, news of the year, sites or problems.
2. Same seed and commands, same slot after 30 years; also through save, three strips of land, another frame, the page of a visitor.
3. `street` never over 2.5%, never NaN, 0 under 300 people; with 0 months of history nothing divides by zero.
4. Population = sum of `b.people` of homes as today; assigning a municipal home lowers `street` by exactly the people taken from it.
5. Same town, same day, only `aid` different, 5 years, 8 seeds: Largo has at most half the people without a home of Minimo.
6. Municipal homes at 60% of a square: schooling there lower than with the same homes in four squares; total people equal.
7. Cemetery: year 1960, 1.1% of deaths, 30,000 people for 40 years: never full; 60,000: full, question, and each of the three answers does what it says.
8. The rows `margins`, `rents` are what the cash gives and takes, florin for florin.
9. A default never costs, never pulls anything down. At most 0.6 questions a year from G over 80 years, never two open.
10. No text or formula sets crime, dirt or fear beside people without a home, tenants, the old or arrivals (word list in the test; `fx.crime` never written by `margins.js`).
11. Easy, no answers, 50 years, 8 seeds: no more bankruptcies than without G; mean approval within 8 points.
12. Every tool, command and kind of question has a department. Every reason of the poll has a label.
13. Time of a month within 1.5% with H.

# 12. Open risks
- Concentration (3.5), `hard`, the pact's effect on sprouting and the doubled rest are not in the prototype.
- `+4%` of work and the municipal homes help growth: the careful mayor is rewarded in approval but pays 6-9%. The five together did ask too much: Largo is now 22 and Fitti (H) 14, see INSIEME.md 5.
- The step for `h_tower` of 907 people arriving in 9 months is visible in demand: check the preview of schools and water.
- `s_desk` and the law `sportello` (`departments.js`) are different things with near names: rename in the window if testers mix them up.

# 13. As built
Where the game differs from the text above:
- **The map of reach** (`care`) is not there: nurseries, homes for the old and cemeteries serve the whole town, so a map of reach would tell something untrue. The maps are «Redditi» and, for H, «Regole».
- **Care pays back** (new numbers): `thanks` .024 of approval with nurseries and the old looked after, `come` .014 of `demandR` with a place for every child, besides the work and the health of section 5.
- `homes.asked` is who still waits after the month has given its homes.
- Measured with `scripts/gente_run.mjs --same 10 --to 8` (ten years by the automatic mayor, then the same town three times, G and H together, nobody building anything else):

| Town | Approval: without / ignored / cared for | People at the end | Funds at the end |
|---|---|---|---|
| small 1908, seed 7 | 60.8 / 58.8 / 63.9 | 22,992 / 23,209 / 23,838 | 59,400 / 54,100 / 43,300 |
| small 1908, seed 21 | 60.4 / 54.4 / 61.1 | 25,394 / 25,821 / 28,977 | 53,400 / 47,800 / 38,200 |
| small 1950, seed 3 | 60.2 / 56.1 / 62.4 | 30,652 / 30,186 / 29,049 | 74,000 / 67,700 / 48,100 |
| medium 1930, seed 5 | 69.4 / 64.5 / 73.1 | 30,329 / 30,909 / 31,168 | 78,200 / 73,600 / 56,200 |
| medium 1930, seed 12 | 63.7 / 57.0 / 65.8 | 22,651 / 22,999 / 24,566 | 38,600 / 32,200 / 19,500 |
| small 1950, seed 5 | 71.8 / 65.9 / 74.0 | 22,094 / 22,246 / 24,318 | 48,000 / 45,600 / 33,700 |

Games left to the automatic mayor from the first day say less, because after a few years the towns are different ones. Mean approval, ignored / cared for:
- forty years (small 1908 seeds 7 and 21, small 1950 seed 3): 59.7 / 70.3, 64.6 / 70.8, 65.0 / 70.9; without the systems 66.3, 66.2, 73.1. In the third the town cared for ends smaller (18,200 people against 32,700, and 50,800 without the systems): this mayor spends on care what would have made it grow.
- twenty years (small 1950 seeds 11, 5 and 8, medium 1930 seed 12): 62.3 / 71.6, 60.6 / 62.7, 68.5 / 73.0, 62.9 / 62.0.

**Why medium 1930 seed 12 did not reward care.** It was not G or H: it was rubbish, which weighs more than anything else in the poll, and the automatic mayor who leaves it there.
- 1936 to 1938: the town had one landfill for 1.6 times what it takes, and 700 to 1,000 florins in the till. This mayor buys a new landfill only from 1,160 and spends on other things before, so it took him 33 months; the attentive one, who bought nurseries from 1,090, made about nine of them.
- From 1946: he opened a sloping block, drew his own power lines across it, and the landfill was refused because of them. What did not fit he does not try again for eight years, not even with 6,000 florins in hand (`vain` in `scripts/mayor.mjs`). Approval fell from 71 to 49 while the ignored town, with a landfill more, stayed at 66.
- The same town with one cause taken away at a time, mean approval of twenty years, approval and people at the end:

| | Mean | End | People |
|---|---|---|---|
| ignored | 62.9 | 66 | 67,300 |
| cared for | 62.0 | 50 | 61,900 |
| cared for, rubbish first (`--tidy`) | 63.8 | 63 | 69,700 |
| cared for, the landfill tried again after a year (`--again`) | 64.2 | 58 | 67,200 |
| cared for, both | 67.3 | 70 | 72,900 |

- The same town with 7, 14, 21 and 28 florins more on the first day (`--nudge`), ignored / cared for: 60.1 / 65.6, 57.2 / 65.6, 60.8 / 66.4, 62.4 / 64.3. With the first one, five histories: 60.7 / 64.8. One history alone moves by three to six points for nothing: only the pairs from the same day (`--same`, the table above) say what care is worth.

**With all six systems on** (nobody looks after the other four: their questions go by the default, so only the care of G and H differs).

From the same day, `--same 10 --to 8 --with times,wear,country,vocation`:

| Town | Approval: without G and H / ignored / cared for | People at the end | Funds at the end |
|---|---|---|---|
| medium 1930, seed 12 | 66.0 / 59.6 / 67.8 | 22,728 / 23,045 / 24,658 | 35,900 / 29,000 / 17,100 |
| small 1950, seed 3 | 61.1 / 56.9 / 64.6 | 30,134 / 29,939 / 29,482 | 70,900 / 63,500 / 48,500 |
| small 1908, seed 21 | 62.7 / 57.0 / 64.1 | 25,233 / 25,730 / 29,185 | 50,500 / 43,900 / 35,300 |

Left to the automatic mayor for twenty years, `--systems times,wear,margins,legality,country,vocation`, ignored / cared for:

| Town | Mean approval | Approval in the last month | People | Cards a year, all six |
|---|---|---|---|---|
| medium 1930, seed 12 | 69.0 / 74.9 | 70 / 57 | 52,300 / 71,400 | 1.25 / 1.40 |
| small 1950, seed 3 | 69.4 / 72.7 | 69 / 62 | 34,100 / 36,200 | 1.15 / 1.00 |
| small 1908, seed 21 | 64.0 / 72.2 | 57 / 73 | 25,200 / 28,800 | 0.90 / 0.90 |

Two of the towns cared for end below the ignored one. In the first there was rubbish in the streets again (25 months of 240). In the second the last five years are even (65.6 / 65.7): it had one hospital where the other had three. The attentive mayor builds on the blocks that the automatic one opened for his services; on blocks of its own (`--apart`) the town got two hospitals but less care, and a mean of 69.3. That is one history against another, so it settles nothing.
