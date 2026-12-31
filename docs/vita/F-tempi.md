# F. Changing times (I tempi che cambiano)

Built. This is the design, written before the code: section 15 says where the game differs. Prototype: `scripts/proto-times.mjs`, run by `scripts/proto-ef-frozen.mjs` and `scripts/proto-ef-run.mjs`.
Common ground and words: [docs/VITA.md](../VITA.md). The desk of decisions and the new hooks: [INSIEME.md](INSIEME.md), sections 2 and 3. **[c]** = starting value to calibrate. Slot `state.times`, files `src/core/life/times.js` and `src/api/life/times.js`.
**What is common to all the systems (desk, hooks, order of the month, ceilings, windows, maps, switches, files) is in [INSIEME.md](INSIEME.md), which wins where this document says otherwise.**

# 1. In one page
- Business has **seasons**: ripresa, espansione, rallentamento, recessione. A round lasts 5 to 9 years. Every trade feels them in its own way. Prices drift up in long booms and come down by themselves.
- Now and then **something big** happens: an epidemic, a long drought, a great snowfall, a fire in the woods. One at a time, announced, every 5 to 11 years on the middle level.
- Sometimes a **large employer** wants to close, and sometimes **people arrive** all together and look for a home and work.
- **Civil protection** is one slider and a few buildings. What is ready before counts; it cannot be bought on the day.
- All of it asks the mayor about 0.41 questions a year (0.32 on easy, 0.54 on hard).

# 2. State
```
times: {
  ready:  closed(int 0..100)          the slider «Protezione civile», default 40
  rng:    dark(figure(int 0..2^32-1)) state of its own SimRng, seeded with hashSeed(seed + ':tempi')
  phase:  figure(word /^(up|boom|slow|down)$/), until: figure(int day), level: figure(real -1.25..1), deep: figure(real), prop?: word /^(works|relief)$/
  dear:   figure(real 0..0.09)        how much running costs are above usual
  prep:   figure(real 0..100)         preparation reached
  blow?:  figure({ kind: word, from: day, m: int, len?, cm?, at?: spot, ill?: word, S?, I?, V?, dead?, peak?, shut?, act?: word })
  next:   dark(figure(int day))       not before this day; last: figure(int day) end of the last one; prev?: word
  shut?:  figure({ id: building, day, choice?: word }), lastShut: figure(int)
  guests?: figure({ came, left, until, choice }), nextGuests: dark(figure(int))
  immune: figure(dict(int day, 8)),   retrain?: figure({ until, n })
  past:   figure(list({ kind, day, figure: int }, 40))      for the newspaper, the film and the window
}
```
About 1.5 kB. No tiles except `at`. `next`, `nextGuests` and `rng` are `dark` (INSIEME.md 3): saved, but sent to nobody, not even to the owner's page, and never shown by the API. `closed` would not do: members receive it.
**Chance:** only its own generator, kept in the slot, as `mem.rng` does in `src/core/modern`. `sim.rng` is never touched. A city with the same seed and the same commands has the same history; what the city did changes the odds, not the draws.
Switching on in an existing city: phase `up`, `next` and `nextGuests` at least 3 years away.

# 3. Seasons of business
| Phase | Months | Level goes to |
|---|---|---|
| `up` Ripresa | 14-30 | 0.25 |
| `boom` Espansione | 22-46 | 1 |
| `slow` Rallentamento | 6-12 | -0.1 |
| `down` Recessione | 9-22 | -deep |

`level += (target - level)*0.16` each month. `deep = clamp((0.45 + 0.55*random)*H*(0.85 + 0.4*top), 0.3, 1.25)`, H 0.7 / 1 / 1.2 by difficulty, `top` = share of the largest industrial sector: a town of one trade falls deeper. First phase: `up`, 3 years. No recession before 1,200 people are there (it passes without being felt or told).

`pos = max(0, level)`, `neg = max(0, -level)*(1 - prop)`:
| Where | Formula **[c, +-40%]** |
|---|---|
| `fx.demandR` / `C` / `I`, hook `effects` | `+0.02 pos - 0.035 neg` / `+0.035 pos - 0.05 neg` / `+0.045 pos - 0.07 neg` |
| trades (`market`) | `d * (1 + sense[s]*(0.10 pos - 0.22 neg))`; `sense`: conserve .3, saponi .4, alghe .6, telai .8, strumenti 1, officine 1.1, fornaci 1.2, fonderie 1.3, cantieri 1.3 |
| work | `sim.automation *= 1 - 0.15 neg`, hook `factors`, set anew each month by `monthlyFactors`; unemployment follows |
| tourism | `fx.tourism += 0.06 pos - 0.12 neg` |
| takings | in `book`: `taxR` and `taxC` x `(1 + 0.03 pos - 0.07 neg)`; **`taxI` is left alone**, it already follows `row.demand` |

`demand.js` doubles `fx.demand*`, and so did the prototype: what was measured is this. `pull` is not used by any system of the second group.

`sim.cycles[s]` stays: that is the wobble of a trade, this is the weather of all of them. The `sectorUp/sectorDown` news is not repeated in the three months after a change of phase.
**Prices.** `dear += 0.0022*pos*shock(year) - 0.0011*neg - 0.045*dear`, small noise, 0..0.09; `shock` 1900 .5, 1965 .8, 1974 1.7, 1984 1, 2000 .5. In `book`: running costs of departments, energy, water and waste `x (1 + dear)`, written **in the row `times`** and not inside the others, so each row still says what was decided; `fx.loans += 25*dear` (up to 1.5 points in practice). The mayor is not asked about it: the window says «Tutto costa il 3% in più: la corsa dura da tre anni.»

# 4. A large employer
Every month without one, if at least `7 * gap` years have passed since the last (gap 1.6 / 1 / 0.7) and the desk is free: among industrial buildings with 60 workers or more, and at most 10% of the industrial jobs (or 150 workers, if that is more), the one with most `people*(1.5 - demand of its trade)`. Chance a month: 0.07 when `level < -0.2`, plus 0.02 when its trade is under 0.6.
The ceiling comes from the long games: without it the largest works, 700 places of 3,500, closed every six years, and a town could not stand it. Announced **180 days before**. While it is open the building shows a notice and its workers are counted in «a rischio». If the building is gone or the demand is back over 1.1, it stays by itself: «Ci ripensa».

| Answer | Price | What follows |
|---|---|---|
| Aiutala a restare | 1.6 florins for each place, once | stays 8 years; in 1 case of 4 asks again after 5 (said on the card) |
| Corsi per chi resta senza posto | 0.7 for each place | closes; for 18 months those people fill new places first: `workforce` counted as skilled for `sectorAppeal` (+8 `eq`); goodwill -2 |
| Lasciala andare (**default**) | 0 | closes; goodwill -5; the lot is empty land with a building to use again |

It closes through the present abandonment of a building (`abandoned: true`, `WHY.closed`), not by pulling it down. **The old proposal `employer`** (a factory that would like to come) is not touched; for 24 months after a closure it is twice as likely.

# 5. Great blows
**The director.** `next` starts 5 years after foundation; after each blow `next = day + 360*(5..11)*gap`, and never less than 720 days after its end. A blow starts only if: 600 people, no disaster on the map and none in the last 180 days, no bridge fallen in the last 180, `desk.calm` (nothing of urgency 2 or 3 open or waiting). Weights, x 0.25 for the kind of the last time:

| Kind | Weight | When |
|---|---|---|
| epidemic | `1.2 - 0.5*health/120 + 0.4*density/120` | always |
| drought | 1.1 x (1900 .6, 2000 .9, 2060 1.6) | starts in spring |
| snow | 0.8 x (1900 1.2, 2000 .8, 2060 .35) | December to February |
| woods | 1.3 | summer, at least 5% of woods in the worked area |

**Side by side with the disasters that exist.** `disasters.roll()` keeps its everyday fires. For its great ones, `quiet(sim)` is true while a blow is on and for 180 days after, and otherwise lets 6 in 10 through: with F on, the total of great events does not rise (0.37 a year before in a large town; 0.22 + 0.13 after). `settings.disasters = false` stops blows too, not business, employers and arrivals.
**Warnings.** Each is told before it hurts: epidemic, first cases in another town of the gulf 20 days before (40 with `prep` over 60); drought, dry spring two months before water is short; snow 3 days; woods, days of danger in the bar. Preparation makes the warning longer.

## 5.1 Epidemics
Invented names, no country and no group: «Febbre dei pozzi» (1900-1960, dirty water), «Febbre dei bambini» (to 1968), «Grande influenza», «Virus sconosciuto» (from 1955).

| | r | days | needs a bed | dies with a bed | vaccine: year, strength, months after the first case |
|---|---|---|---|---|---|
| pozzi | 1.7 | 10 | 6% | 0.6% | none; water treatment -40% of r |
| bambini | 1.9 | 12 | 3% | 0.2% | 1956, .9, 1 |
| influenza | 1.75 | 6 | 1.2% | 0.12% | 1948, .5, 3 |
| nuovo | 2.2 | 9 | 3% | 0.3% | 1998, .8, 11 |

Four numbers for the whole city (`S I V`, removed), 30 small steps a month:
```
R = r * crowd * season * water * (1 - act) * (1 - 0.10 prep - 0.06 schooling)
crowd = clamp(0.82 + 0.55*density/255 + 0.25*share of trips by transit, 0.8, 1.25);  season winter 1.12, summer 0.88
beds  = services.healthCap * 0.0035 * (1 + 0.25 prep)            prep and schooling as 0..1
dead  = recovered * die * (0.4 + 4*share over 60) * (1 + 1.6*share without a bed)
```
Starts with 0.06% ill and 3-20% already immune; immunity of a kind lowers its weight to 0.15 for ten years. Ends when the ill are under 0.06%, or 8% of the peak.
The question comes when 0.2% are ill:

| Answer | `act` | Price a month | Consequence |
|---|---|---|---|
| Chiudi scuole, teatri e mercati | 0.34 while the ill are over 0.4%, at most 6 months | 0.012 florins a head | shops demand -0.05, tourism -0.5, work -5%, mood -0.03; peak 3 to 4 times lower |
| Informa e proteggi (**default**) | 0.12 | 0.003 a head | little trouble; peak about a third lower |
| Lascia fare | 0 | 0 | shortest and highest; beds may run out |

Vaccine, when there is one: doses for 0.9% / 0.4% / 0.15% of the people a day by answer, times its strength; it arrives up to 3 months earlier with full preparation. Care costs `0.2*I` florins a head a month.
The slot keeps `act`: the section of «Oggi» can change it once in 30 days, by `set_protection { measure }`.
Meanwhile: `fx.health -= 0.12*clamp01(25 I)`, work `x (1 - 0.9 I)`, shops `-0.6 I`, industry `-0.3 I`, tourism `-2 I`, mood `-0.05*clamp01(30 I)`.
**Deaths**, once only: `losses(sim)` gives a number and weights by age; `populationMonth` takes them from `ages` and from `b.people` of homes chosen by hash, and adds them to `state.deaths`. The part of `fx.health` is recovery, not mortality: `lifeExpectancy` moves 3% a month of a target 2.6 years lower at the worst, less than half a year.
Measured on six cases in real towns: with closures 13-54% infected, peak 0.4-4.1%, 0-1.6 dead per thousand, 3 to 19 months; with information 44-79%, 3.5-12.4%, 0.3-2.0, 5 to 8 months; with nothing 72-87%, 9-18%, 0.4-2.5, 4 to 6 months, and beds short by up to a third in the largest. Whole cost 5-25%, 6-12% and 4-9% of one year's income. The long tail of closures costs most in towns of before 1950 without a vaccine: the card gives the expected months. **Closing saves lives and costs money: it is not made to look free.**

## 5.2 Drought
5 to 10 months from spring. `rain(sim)` holds `weather.wetness` under `0.48 - 0.34*sin(pi*m/len)`: pumps, dams, fire risk and fields follow by the formulas that exist. Thirst `fx.water += 0.16*sin(...)`.
Question: **Razionamento** (`fx.water -0.20`, mood -0.045, shops -0.01), **Invito al risparmio** (default: -0.10, mood -0.03), **Niente**. The answer holds for the fields of I too: 0, half, as set. With prep, 0.06 more. **Asked only if the forecast shortage is over 3%**: in the long games towns with a margin of pumps went through seven months of drought without anybody going thirsty, and then there is nothing to decide, only news («La riserva ha retto»). Tanks, fog nets, desalination, contracts of the gulf and mended pipes (E) are the true defence; the card names the one that is missing. For I: `times.dryness(sim)` 0..1.

## 5.3 Snow
25 to 90 cm in a day. `days = max(1, round(cm/12*(1.3 - 0.9*prep)))` with streets at half speed (`felt` floor 170) and shops -0.004 a day; 3 days at best against 10 at worst. Cost `0.6*cm*(2 + 0.0005*population)`. Question: **Spazza tutto** (price x2, days x0.6), **Prima ospedali e scuole** (default), **Aspetta il sole** (free, days x1.4). Drawn with the snow that exists.

## 5.4 Woods
Uses the present disaster `fire`, started with `trigger('fire', x, y)` in the woods nearest to homes, only where there are 25 tiles of wood together within 12 tiles of a home. Before it, a question at the first day of danger: **Fasce pulite e volontari** (0.6 florins for each tile of edge; the fire stops at the edge in 3 of 4), **Divieto di fuochi** (default, free; it starts 1 time in 2), **Niente**. With `prep`, units leave earlier (`fx.fire`). If it never starts the news says so: prevention that worked is told.

## 5.5 Bridge
The collapse of E (its section 5) counts as a blow: `last` = that day. F adds one question, urgency 3: **Traghetto e ponte provvisorio** (a quarter of the price of the bridge; the way works in 30 days), **Rifallo** (the price; 6 months), **Lascia così** (default).

# 6. Arrivals
Every `8..16 * gap` years, from 800 people on, never during a blow: 1.2-4% of the population, 40 to 2,500 persons. The card says why in one line and never who: «Una valle dell'interno si svuota», «Ha chiuso una miniera lontana», «Una piena ha preso un paese».

| Answer | Price | Consequence |
|---|---|---|
| Apri le porte e prepara i posti | 0.24 florins a head a month until housed | x1.25 people; homes, school and work found sooner |
| Accogli chi arriva (**default**) | 0.16 | as many as planned |
| Solo chi ha già un posto | 0.10 | half; goodwill -2 |

They wait in shelters, then fill **free homes that exist**: each month at most 10% of the free places and 16% of who came. `b.people` grows within the capacity of the building; from there they are citizens as all others, with their own work, school, taxes. After 18 months who has found no home goes on elsewhere. Demand R +0.03 at most while they wait; mood -0.03 at most **if shelters are full**, and the cause shown is «mancano case», never the people. They bring: the ages of `NEWCOMER_AGES`, work for shops at once, and for 5 years +10% of new firms in `sectorAppeal` **[c 0..20%]**.
In long games of the automatic mayor 7% to 100% of them were housed, by free homes alone: a large town with full homes that opens its doors to 1,755 people and builds nothing houses 123. The card therefore says the free places before the choice, and «Apri le porte» is marked when they are fewer than a third.

# 7. Civil protection
One slider, 0-100, with the funds in the accounts. `prep += clamp(ready - prep, -1.2, +1.6)` a month: from 0 to 80 takes 4 years. Yearly cost `1.2*ready/100*(12 + 0.006*population)`: at 40, about 75 florins in a town of 24,000 (0.6% of the income).
Ceiling of `prep` without buildings 50; `f_hall` +30; shelters up to +20 by the share of people within reach. A drill, every spring by itself when `ready >= 30`: +3 `prep`, no question.

What it does, always shown beside the event («Con la protezione civile: 3 giorni invece di 9»): warnings longer; snow, epidemic, drought, woods as above; for the disasters that exist `fx.quake -0.25`, `fx.fire -0.20`, `fx.surge +0.25`, `fx.slide +0.25`, all times `prep/100`. These add to the ordinances `tiranti`, `cisterne`, `secchi_campane` under the limits those keys have already.

| Id | Name | Inputs | Price, year | Effect | Look |
|---|---|---|---|---|---|
| `f_hall` | Sala della protezione civile | `size [2,1], cover .45, floors 2, finish civico, kit 75, staff 9, since [1951, 9]` | 230, 25 a year, from 1960 | `prep` to 80 or more; one is enough, the second counts half | low building with an aerial mast and an orange van under the porch |
| `f_shelter` | Casa di quartiere | `size [2,2], cover .4, floors 1, finish corrente, kit 55, staff 3, places 160, minutes 10, by piedi` | 175, 10 | leisure for 640 every day; in need, 250 beds for arrivals and evacuated | long room with wide doors, tables outside, a bell |

Departments: all `servizi`; both carry `system: 'times'`. A tower for the woods was cut: one day sooner on a fire that comes once in thirty years is not worth a building.

# 8. Decisions
| Kind | How often on the middle level | Department, urgency |
|---|---|---|
| `lean` a recession begins, not within 8 years of the last time it was asked | 6-8 in 100 years (14 without the rest) | sindaco, 1 |
| `closing` a large employer | 6-10 | piano, 2 |
| `arrivals` | 8-9 | sindaco, 1 |
| `epidemic` | 2-9 | servizi, 3 |
| `drought` | 0-3, fewer with a margin of water | acqua, 2 |
| `snow` | 1-3 | strade, 3 |
| `woods` | 1-4 | servizi, 2 |
| `bridge_down` | only after a choice of E | strade, 3 |

**`lean`**: **Cantieri pubblici** (3% of the income a year until it ends; `prop` 0.35: it bites a third less, and E does its works 15% faster); **Sconto alle botteghe** (shops' takings -10%, `prop` 0.2 on C only); **Tieni duro** (default, free).
Total measured: **0.41 a year** (0.38-0.44 over 4 seeds and two towns), 0.32 easy, 0.54 hard; with E less than 0.5. The desk keeps 30 to 60 days between any two.

# 9. What it does to the figures that exist
| Figure | Where it enters | Not counted twice because |
|---|---|---|
| demand | `fx.demand*`, once | `effects` writes them anew; `sim.boosts` is not used |
| trades | `market` | `cycles` untouched; `taxI` not multiplied |
| costs | row `times`: prices, care, measures, civil protection | the other rows stay as decided, `living` is worked out before |
| takings | `book`, `taxR taxC` | unemployment lowers them by itself through people: the factor is small for this reason |
| people | `losses`, `b.people` | `fx.health` carries illness, not deaths |
| thirst | `fx.water` | wetness acts on what pumps give, this on what people ask |
| mood | `worries.times` at most 0.12; goodwill | unemployment, health and water have their own voices |
| loans | `fx.loans` | |

`LIFE_LINES.expense.times = 'Tempi difficili e protezione civile'`. Reason of the poll: `times` «I tempi». «Perché non cresce?»: `slump` «Gli affari sono fermi: di solito passa in un anno o due», `ill` «Epidemia in corso», `nobeds`.
**Neighbours**: `times.season(sim) -> { phase, level }` for G (evictions in hard times), I (event money), J (a trade in crisis: J calls `times.strain(sim, trade)` and never writes the phase); G gets the waiting arrivals from `guests.left`. A challenge of the month states the switch, and may fix the seed of `times`.

# 10. Commands
| Command | Input | Department |
|---|---|---|
| `times` | `{}`: phase, how long it has been going, prices, preparation with its reasons, blow in progress, employer, arrivals | read |
| `set_protection` | `{ level?: 0..100, measure?: chiudi\|proteggi\|niente }`, the second only in an epidemic, once in 30 days | servizi |
| `matters`, `answer_matter` | of the desk | by kind |

Nothing else: everything else is an answer or a building. The next blow is never told, to people or programs.

# 11. Interface
- **Where**: one line «I tempi» on top of the accounts: «Espansione, da 14 mesi. Prezzi +2%.», with a small line of the last 20 years. The slider is the row «Protezione civile» of the window «La cura della città» (INSIEME.md 7), with what it is worth: «Pronti al 46%: neve 6 giorni invece di 9, letti +12%».
- Section of a blow in the window «Oggi», only while there is one: ill people, beds free, what has been chosen, a button to change it once a month.
- **Words**: «Gli affari rallentano. Le fonderie lo sentono per prime.» «Febbre dei pozzi: 210 malati, 96 letti liberi.» «Arrivano 390 persone: ci sono 114 posti liberi in casa.» «La Fornace del Molo vuole chiudere fra sei mesi: 67 posti.»
- **Maps**: none of its own: the reach of a shelter is in `care` (G). Free homes are already in the data map of homes; the card opens it.
- **On the map**: shutters down in a recession (share of shops by hash), white tents beside a shelter, snow heaps at the sides. No ambulance queue, no coffins.
- **Newspaper**: change of phase, start and end of a blow with figures, what preparation spared. At most one a month.
- **Return summary**: «È passata una recessione (13 mesi)»; «Grande influenza: 3 mesi, 1 morto»; «Arrivate 412 persone, 396 hanno casa».
- **For programs**: `status.times = { phase, months, prices, preparation, blow, arrivals }`, `problems` gives `epidemic`, `dry`, `arrivals`, `closing` with the answer or building that helps.

# 12. What the measures say
A century on a town of 74,000 that stands still, 4 seeds each, share of the yearly income; questions; dead per 1000 in the whole century:

| | Prepared (slider 85, strong answers) | Average (45, defaults) | Ignores all (slider 0, does nothing) |
|---|---|---|---|
| easy | 1.9-2.3%, 32-34, 0.6-2.4 | 0.5-0.7%, 29-34, 0.7-7.5 | -0.3-0%, 29-34, 1.7-8.9 |
| normal | 2.7-3.1%, 40-44, 0.8-3.0 | 1.2-1.5%, 40-42, 2.6-10.0 | 0.2-0.4%, 40-42, 4.5-12.7 |
| hard | 3.2-4.5%, 51-56, 1.6-4.2 | 1.8-2.2%, 52-56, 3.7-9.8 | 0.5-0.9%, 52-57, 5.7-13.2 |
| normal, town of 24,000 | 3.4-4.1%, 38-40, 1.2-3.3 | 1.7-1.9%, 40-42, 3.1-5.4 | 0.4-0.5%, 40-42, 5.0-7.1 |

Of 1,200 months: boom 480-540, recovery 310-360, slowdown 120-140, recession 180-240. Losses of work and trade are not in the cost: they are in the long games.
**Inside long games**: the table is in E 13. In small litoranea (55 years, 7 recessions, 4 closures of 70 to 330 places after the ceiling of section 4) the three mayors end with 41,000 to 49,000 people against 48,000 without E and F: within the noise of one game. With the ceiling not yet there, the one who put everything off ended with 39,000.
**Not prototyped**, to be tried by the builder: `quiet` on the disasters, the woods as a real fire, deaths taken from homes, the reopening of an employer, snow in the streets, the desk itself (the prototype only keeps 30 days between questions).

# 13. Cost
The monthly step is arithmetic, plus one pass over the buildings when there are arrivals or an employer is looked for. Measured with E together: see E 14. Ceiling for the builder: 2% of a month.

# 14. Acceptance
1. Without the slot every byte is as today; with it, `sim.rng` gives the same numbers as without.
2. Same seed and commands, same history of 60 years; also through save, growth of the land and another frame.
3. 100 years, 8 seeds, three levels: never two blows together, nor a blow within 180 days of a great disaster or a fallen bridge; questions a year within 0.2-0.45 / 0.3-0.55 / 0.4-0.7; never two open.
4. Recessions take 12-22% of the time; none longer than 22 months; `dear` never over 0.09.
5. In the same town and seed, a recession lowers `conserve` by less than a third of what it takes from `cantieri`.
6. Epidemic: with closures the peak is at most 40% of that with nothing; dead at most 75%; people taken from `ages` = from homes = told, to the unit.
7. `prep` 80 against 0: days of snow at most 45%; warning at least double; cost of the slider as the window says, within 5%.
8. Arrivals never go over the capacity of a home; who has none leaves within 18 months; nobody appears without a home in `population`.
9. An employer closes no earlier than 180 days after the notice, and only once in 7 years on the middle level.
10. A beginner on easy who answers nothing: 8 seeds, 50 years, no more bankruptcies than without F, population at the end within 15% on average.
11. No name of illness, trade, place or person that exists; no text that gives a cause to a group of people (list of words in the test).
12. `next` and `nextGuests` never leave the server, not even to the owner.
13. Time of a month within 2%.

# 15. As built
The code is in `src/core/life/times.js`, `times-table.js`, `src/api/life/times.js` and `src/ui/life/times.js`; tents and heaps of snow are drawn by `src/render/life/wear.js`. Where it differs from the above:
- **Being ready pays back**: up to two points of approval while preparation is over 50, and up to six points of goodwill when a blow ends in a city that was ready.
- The free default for a large employer that wants to close is «Lasciala andare».
- What is going on now is told in the row «Protezione civile» of «La cura della città», not in «Città di oggi». The row costs what the fund costs; dear prices, works and beds are in the row of the accounts.
- «I tempi» is a line under the figures of the accounts window.
- Who is hurt in the streets is a figure of the row, not a map.
- In an epidemic «Informa e proteggi» costs nothing, because a default is always free. Instead shops sell a little less (demand -0.015, tourism -0.1) while more than 0.4% are ill. «Lascia fare» says that it ends sooner only when the forecast says so.
