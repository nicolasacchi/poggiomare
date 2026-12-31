# The second group as one game (INSIEME)

Common ground of [E wear](E-usura.md), [F times](F-tempi.md), [G margins](G-margini.md), [H legality](H-legalita.md), [I country](I-campagna.md), [J vocations](J-vocazioni.md). Where this document and one of those disagree, **this one wins**. Rules R1-R6, shapes, `ctx.live`, gate of the departments: [docs/VITA.md](../VITA.md). Written before the code; the six systems are built. What differs is in the last section of E, F, G, H and I; J already describes the code. Prototype of E, F, G, H, I in one city: `scripts/proto-insieme.mjs`. J has its own and was not in these runs.

# 1. In one page
- Six systems, one slot each, on in new cities and absent elsewhere. Each runs by itself on a sensible setting.
- **One desk** asks for everything: these systems, the old proposals, the committees of politics. One card at a time.
- **One window** for the four that are policy (E, F, G, H): «La cura della città». I and J have one each. No other.
- What the systems do to the same figure is summed first, held within a ceiling, and only then given to the simulation.
- What was cut to make them fit is in section 10.

# 2. The desk
## 2.1 State and files
`src/core/life/desk.js` (skeleton). Slot `desk`, made when the first of the six is switched on, removed with the last.
```
desk: { next: int, last: figure(int day),
  open?: figure(matter), queue: figure(list(matter, 6, { key: 'id' })),
  thrift: figure({ on: flag, red: int 0..999, black: int 0..999 }),      section 5
  asked: figure(list(int day, 12)),                    days of the last cards, old proposals included
  rest:  figure(dict(rec({ day: int, blank: int 0..3 }), 48, KIND)),      last time a kind was asked, how many times in a row by default
  past:  figure(list({ id, kind, day, choice, by: 'person'|'default' }, 24)) }
matter = { id: int, kind: word, of: slot, born: day, until: day (0 in the queue), urgency: 1..3, at?: spot, data: dict(int, 8), note?: text(80) }
```
Everybody in the city sees it, but the kinds marked `private` (`favour`, `voc_lead` before the answer): those are sent as `{ id, kind: 'private', until, urgency }`, and the text is given by `matters` to who may answer. Visitors: `closed`.
Texts are never saved: `kinds[kind]` in the file of the system has `card(game, m) -> { title, text, choices: [{ id, label, price, yearly, then, allowed, why }], def }`, `answer(sim, m, choice)`, `valid(sim, m)` (false: it goes away without a word, the bridge is no longer there) and `dept`.

## 2.2 Rules
| | Urgency 1, a choice | 2, better soon | 3, now |
|---|---|---|---|
| How long it stays open | 60 days | 45 | 20 |
| After the last card of any sort | 60 days | 30 | at once |
| More than 5 cards in 360 days | waits | opens | opens |
| Waits in the queue at most | 180 days, then default, unseen, told in the summary | the same | 5 days |

1. Step of the desk once a day, last of the day: close what is over (default), drop what is not `valid`, open the first by urgency, then `born`, then `id`.
2. `desk.put(sim, m)` is false, and nothing is queued, if the kind is open or waiting, or is resting. Rest = that of its table, **x1.5 on easy**, x2 for each default in a row up to x4, back to normal at the first answer by a person. Queue full: the lowest and newest goes.
3. **Nothing of urgency 1 or 2 in the first 24 months** of a city or of a system switched on later, nor in the 30 days before a vote, nor while a card of urgency 3 is open.
4. **A default** never costs what was not already in the budget, never pulls anything down, never loses the game. It stands on the card: «Se non rispondi entro il 12 marzo: ...».
5. **Old proposals** (`src/core/sim/offers.js`) keep texts and rules, but with a desk: `offersMonth` makes one only if `desk.free(sim)`, at most one open. An open one counts as a card (writes `asked`). If a matter of urgency 3 arrives, the proposal steps back: hidden, its `expires` moves on by the days the matter lasts. `rescue`, the help of the region to who is in debt, comes before everything and stops urgency 1 and 2.
6. **Politics**: a committee asks `desk.free` before it is born, one at most open with a desk (three without), and counts as a card. A call to vote is not a card. Its default stays «rifiutata», and says so.
7. `desk.free(sim)`: nothing open, nothing waiting, no old proposal, no committee, 60 days since the last. `desk.calm(sim)`: nothing of urgency 2 or 3 open or waiting (F asks it before a blow).
8. In a city left alone only urgency 2 and 3 count as «una scelta da fare» for the brake of `COMUNE.md` 2.4; without the brake the default applies.
9. An answer is a command: `answer_matter { id, choice }`, `preview: true` for the price, refused if `allowed` is false, no undo. With several members the first answer holds; the second is told who answered.

## 2.3 All the kinds
| System | Urgency 1 (rest, years) | 2 | 3 |
|---|---|---|---|
| E | `drains` 10, `bill` 5 | `bridge_tired` 2 | `bridge_shut` |
| F | `lean` 8, `arrivals` by its calendar | `closing`, `drought`, `woods` | `epidemic`, `snow`, `bridge_down` |
| G | `evictions` 4, `dear` 5, `emptying` 5, `cemetery` 6, `winter` 3 | | |
| H | `flaw` 4, `houses` 6, `blackmail` 6, `favour` 3 | | |
| I | `fields_law` 15, `nets` 10, `bid` 3 (6 after a no), `legacy` | `blight` 15 | |
| J | `voc_lean`, `voc_turn`, `voc_lead`, 180 days between two | | |

28 kinds. Departments are in the tables of the six documents; `matterRule(kind)` gives them to the gate as `answer_offer` does. No system opens a window by itself, ever.

## 2.4 How often
Section 9: over a century **1.1 to 1.4 new cards a year, 1.9 to 2.4 with the old proposals** (in single periods of 8 years up to 1.9 and 3); the fullest 360 days had 7. The ceiling that was asked for is about 12. J adds at most 0.05 a year, committees of politics are not counted.

# 3. Hooks the second skeleton must add
In `src/core/life/index.js`, which builders do not touch. Without slots each returns the neutral value and no number changes.

| Hook | Called | Who |
|---|---|---|
| `effects(sim, fx)` | after **both** calls of `ordinanceFx`: `monthlyFactors` and `refreshTask`. The second runs at every building placed and sets `fx` to zero: an effect written only in the first would vanish until the next month. Pure, from the slots only | all |
| `factors(sim)` | end of `monthlyFactors`: `sim.eff`, `sim.automation` | E, F |
| `people(sim)` | in `populationMonth`, after `sim.workShare` is set and before `state.workforce` | G |
| `losses(sim) -> { n, weights } \| null` | in `populationMonth`, after the deaths of the month | F |
| `market(sim, s, d) -> d` | `updateMarkets`, before the clamp | F, I, J |
| `rain(sim)` | in the task of the day, after `weatherDay` and `modern.daily` | F first (drought, snow), then E |
| `quiet(sim) -> bool` | `disasters.roll()`, for the great ones only | F |
| `crowd(T, sim)` | last thing before `Traffic.commit`, day 29 | I |
| `takes(game, tiles) -> { cost, note }` | `planCommand`, for zones, places and lines | I |
| `price(game, plan, input) -> factor` | `planCommand`, after the sum | H (tender) |
| `built(sim, b)`, `gone(game, b)` | after a building is placed by a command; before one is removed | H, F, J |
| `felt(sim)` | as today, but the **maximum** of the arrays of all the live systems | districts, E, F (snow) |
| `ways(T, sim)` | as today, for every live slot | lines, E |
| `field`, `book`, `worries`, `month`, `check`, `barred`, `visitors` | as today; `field` also for `'education'` (`fields.js`) | |

- `effects` works on an empty record: each system adds, the sum is held (section 4), then added to `fx`. A system never writes `sim.fx` itself.
- **`felt` and `ways` read only slots and constants**, never today's traffic or the day. Whoever changes one of their inputs (works, `calma`, snow, a closed bridge) does it in his monthly step, in a step of the desk or in a command, and calls `feel()` or `stale()` there. `changed(game, id)` calls both for `wear` and `times`. Otherwise a city saved and opened again would find other streets (R2).
- `book` runs also on a fake `sim` (`running.js`, `against`): it writes only its two arguments.
- `LIFE_LINES` ties a row to the slot of the same name. The new rows are not named so: it needs a table row -> slot (`rents: 'margins'`, `civic: 'country'`), for income too.
- **Shapes** (`shape.js`): `dark(shape)` = saved, cleaned, moved, kept through undo as a figure, and never sent to anyone, member or visitor, nor printed by the API. Used for every `rng` and for F `next`, H `works known grip traces shield`. `open()` of a `dict` whose records hold something `closed` gives nothing at all today: it must leave out the field, not the dict.
- **Chance**: each system has its own generator in its slot (`rng: dark(figure(int 0..2^32-1))`). `sim.rng` is never touched, so with a system on the weather and the disasters of the seed stay those.

# 4. The month, and ceilings on sums
**Order** of `month(sim)`, fixed by `SHAPES`: districts, heritage, lines, `times`, `wear`, `margins`, `legality`, `country`, `vocation`; then politics and challenge as today. F first because all read its season; E before H, whose bad works reach the square through `wear.shoddy` and are billed from the next month; J last because it reads everybody. A value read from a system that comes later is that of the month before: said here once, not an error.

**Ceilings.** One table `LIFE_LIMIT` in `index.js`, on the sum of E..J, before it meets ordinances and modern (which has its own `LIMIT`):

| Term of `fx` | From | To | Who adds |
|---|---|---|---|
| approval | -.08 | .04 | F, I |
| health | -.12 | .05 | E, F, G, I, J |
| education | -.02 | .04 | G, J |
| tourism | -.40 | .45 | F, I, J |
| demandR / C / I (doubled later by `demand.js`) | -.05 / -.08 / -.08 | .03 / .05 / .06 | F, G, H, I, J |
| water | -.20 | .35 | E, F, I |
| traffic / transit | 0 / -.25 | .15 / 0 | E |
| crime | 0 | .05 | J |
| sea | -.10 | .02 | E, J |
| pollution / waste / power | -.10 / 0 / -.05 | .15 / .10 / .06 | J |
| quake, fire / surge, slide | -.25 / 0 | 0 / .25 | F |
| loans | 0 | 2.25 | F |

`pull` is not used by E..J: one road for demand, so one ceiling. (The demand figures of J are `fx.demand*` as they were measured: they are **not** to be halved.) Taxes: product of the factors of all on `taxC`, `taxR`, `taxI` not under .75.
- **Poll.** The reasons of E..J are summed and pressed together: `sum' = cap*(1 - exp(-sum/cap))`, each keeps its share, `cap` .35 easy, .50 normal, .60 hard. Without it the one who neglects everything reached .95: alone, 28 points of approval. The names in the poll stay true: the largest is still the largest.
- **Goodwill** given by E..J: what is standing (x.94 a month, like the rest) stays between -12 and +10.
- In the century runs the ceilings were touched in up to 9% of the months for demand of homes, about 1% for visitors and health, almost never for the others: they are a railing, not the way the game works. The window «Perché» never has to explain them.

**One owner for each figure**
| Figure | Owner | The others |
|---|---|---|
| value of land | `field(sim, 'value')`: E floods, I fields, G cemetery and closed quarters, J noise | heritage and districts add theirs by the same hook; nobody writes `world.value` elsewhere |
| crime by place | H (grip), before police | G never writes crime |
| health | E accidents, F epidemic, G old and nights outside, I table: `fx.health` | deaths only by F, through `losses` |
| rents | `housing.burden` of modern | G reads it; its reason weighs people outside, not rents |
| streets | `felt`: the maximum, so `calm` of a district and `calma` of E do not add up | |
| wear | E. With E on, H gives points of condition, not florins | heritage's `decay` is value and look, not services |
| visitors | `fx.tourism`, one ceiling | heritage and lines keep `visitors` |

**No spiral.** Every loop that feeds itself has a stop: deterioration under 25 is mended from the cash whatever the policy, if there is any (E); a loan is never taken by default; F gives no blow within 720 days of the last nor recession after recession; people without a home stop at 2.5% (G); grip is bounded by what the shops are worth and falls with police (H); fields and boats grow back (I); strengths saturate (J). In the red all of them go to their cheapest setting by themselves (section 5).

# 5. Money
Share of the income over 100 years, final levels (4 towns ignored, 3 average, 3 careful):

| | Ignores (defaults) | Average | Careful |
|---|---|---|---|
| E | 2.3-3.6% | 2.5-3.9 | 2.6-3.5 |
| F | 0.9-2.2 | 1.4-2.6 | 3.6-3.9 |
| G and H, buildings included | 2.5-2.9 | 4.9-7.2 | 7.5-11.3 |
| I | 0.8-1.8 | 1.5-2.7 | 3.4-4.8 |
| **All** | **8.6-8.9** | **12.1-14.0** | **18.7-23.3** |

**On the real code** (`scripts/whole_games.mjs`, all six on from the founding, new towns, 50 years, 12 towns with two runs of luck each, 24 games for each mayor; rows of the six, upkeep and price of their buildings): **8.6% who ignores (7.0-10.7), 9.2% the average mayor (7.5-10.6), 18.6% the careful one (15.1-23.0)**, of which streets and nets 3.1, feasts, team and events 4.3, buildings 2.4, the other four about 2 each. What comes back in the rows of the six is 1.6, 1.8 and 4.0%. The average mayor of the prototype took more upper levels than that of the script, who leaves the settings as they are founded and only answers the desk.

**First try: the careful mayor spent 24.5% of the income of a century**, 14.3 on G and H. The upper levels were too dear for what they gave: Largo went from 30 to 22 florins for 1000 people, Normale from 12 to 10, controls from 8 and 20 to 7 and 14, reporting and open accounts from 5 to 3. It is still a lot: it is what one pays who takes the top of everything **and** builds everything, and the window must show it before each choice. If the builders find it too much, the next to lower is the staff of `c_hall` (60) and `c_law` (44), flat costs that weigh on small towns.
The window shows one sum: «Tutto insieme: 1.240 ƒ l'anno, il 7% delle entrate».

**In economia.** Without this rule the defaults went on costing 7% while the city was in debt, and one town that alone came out of it was lost. After **2 months in the red** all the settings work as their cheapest (E Rimanda, F slider 0, Minimo, Leggeri without extras, feasts at most 60, team at most 20); what the person chose stays written and comes back by itself after **6 months in the black**. No question, one notice, a line in the window: «In economia da marzo: la cassa è in rosso. Torna tutto come prima dopo sei mesi in attivo.» Kept in `desk.thrift: figure({ on: flag, red: int, black: int })`; systems read `lean(sim)` and never the red themselves. What E mends under 25 waits too until the cash is positive. A setting may still be raised by hand: it will count when the regime ends.

# 6. Switches, slots, buildings
**Switch** = the slot is there. `Game.create({ systems: ['wear', 'times', 'margins', 'legality', 'country', 'vocation'] })`, absent = none (so every caller of today makes the same city). The founding page sends all six, but for free money, scenarios, editor. One line there: «Vita della città: completa», with «scegli» that opens six lines. Later: `set_life { system, on }`, owner only, one a month, never in a challenge; `peek` tells what goes. Off: slot away, rows away, matters of that system dropped, its buildings stay as the documents say. The challenge of the month states `systems` in its options (`challengeOf`), and adds nothing by itself.

**Slots, in order** (`shapes.js`): `times wear margins legality country vocation desk`. Bounds: 6, 200, 40, 25, 20, 6, 8 kB. Layer `world.farm` of I. Fields of a building: `illegal slope shut` (H), `trade` (J).

**Buildings**: one field `system: '<slot>'` (never `life:`), or a list of two: `c_hall`, `c_law` are of `margins` and `legality`. Read in one place, `toolLock`: «Fa parte di "Regole e controlli", spento in questa città». Hidden tools are not in palette, `techYear`, `sites`, `problems`.

| Drawer, heading | Buildings |
|---|---|
| Trasporti | `e_yard` Magazzino comunale, `e_silo` Autosilo |
| Acqua | `e_basin` Vasca di pioggia |
| Servizi, «Case comunali» | `h_court`, `h_block`, `h_tower` |
| Servizi, «Cura» | `s_nursery`, `s_elders`, `s_daycentre`, `s_hostel`, `s_desk`, `s_cemetery`, `f_shelter` Casa di quartiere |
| Servizi, «Comune» | `c_hall`, `c_law`, `f_hall` Sala della protezione civile |
| Svago | `c_market`, `c_meeting`, `k_pitch`, `k_fair`, `k_pavilion` (only when won) |
| Officine e mare, under Trasporti beside the harbours | `k_press`, `k_landing` |
| «Mestieri» | the seeds of J |

23 without J. A heading is folded until the first of its buildings has its year **and** the city has 1,000 people; a need that shows (first people without a home, first flood) unfolds it once.

# 7. Windows, maps, keys
| Window | What | Where, key |
|---|---|---|
| `care` «La cura della città» | four rows, each with its three buttons (F: the slider), price a year, one line of what it gives and «Dettagli» that unfolds the section written in the document of the system: **Manutenzione** (E), **Protezione civile** (F), **Casa e cura** (G), **Regole e controlli** (H). On top the sum of section 5 | menu «La città», shift+B |
| `country` «Campagna e feste» | I | «La città», shift+K |
| `vocation` «Vocazione» | J | «La città», shift+O |
| `offers`, as today, renamed «Sulla scrivania» | the open card, old or new; under it the last 24 answers, folded | as today, O |

A row appears when it means something: maintenance from the first day, care and rules from 1,000 people, civil protection from 600, with one notice each, never two in a month. A system off has no row. The bar gets **one** sign for the desk (the one of the proposals), no other new sign. «I tempi» is a line on top of the accounts.
**Maps**, one group «Vita della città»: `wear`, `drains` (E), `incomes`, `care` (G, shelters of F in it), `legality` (H), `crops` (I), `vocation` (J). Seven; `danger`, `prep`, `rents` were cut.
**Phone** (360 px): the card is a sheet from below, at most half the screen, buttons 44 px high one under the other with the price in the same button; it can be put away with a swipe or «Più tardi» and stays in the sign of the bar. `care` is one column, one row open at a time. Nothing is told by colour alone. Keyboard: 1..4 choose, Enter confirms, Esc puts away. Choice that costs more than a tenth of the cash: asks again.

# 8. Commands
| Command | Input | Department | File |
|---|---|---|---|
| `matters` | `{}`: the open card in full, how many wait, last answers | read | skeleton `api/life/desk.js` |
| `answer_matter` | `{ id, choice }` | by kind | skeleton |
| `set_life` | `{ system, on }` | owner | skeleton |
| `upkeep` / `set_upkeep` / `set_streets` | E 11 | read / strade, acqua, servizi, sindaco by kind / strade | E |
| `times` / `set_protection` | F 10 | read / servizi | F |
| `margins` / `set_margins` | G 8 | read / servizi | G |
| `legality` / `set_legality`, `tender` in `build` | H 8 | read / sindaco / that of the tool | H |
| `country` / `set_country` | I 10 | read / piano, acqua, verde by field | I |
| `vocation` / `set_vocation` | J 8 | read / J 8 | J |

No name of today is taken (`works` was, hence `upkeep`). `status` gives, only for slots that exist, the record of each document and `desk: { open: kind, until }`. The return summary has one section «Vita della città»: defaults applied first, then at most one line for each system, the largest thing.

# 9. What the prototype says
`node scripts/proto-insieme.mjs <case> <mayor> --years 100 [--fixed] [--asis]`. The three mayors are the careful (best setting, answers in 10 days), the average (default settings, answers 3 times in 4 after 25 days), and the one who ignores everything; a fourth does the worst on purpose; `none` is the same town without the systems. `--asis` = the five documents as they were written, each with its own queue and no ceiling. `--fixed` = levels and cap of sections 4 and 5.
`--thrift` = the regime «in economia». 138 runs. **What is in them**: E, F, G, H, I on the real simulation, real money, fx, reasons, goodwill, one desk (one card, spacing, deadlines, queue), old proposals held back while a card is open or waiting. **What is not**: J, all the first group (districts, politics, lines), `felt`, `ways`, floods on tiles, buildings not open yet, dead taken from homes, the 24 months without questions, answers to old proposals by the same rule (the automatic mayor takes them all at once). `club` and `village` were still asked in them.

**A hundred years, automatic mayor building** (final levels; mean approval / people at the end / months in the red):

| Town | Without | Ignores | Average | Careful |
|---|---|---|---|---|
| 1908, normal | 66 / 49,600 / 0 | 62 / 52,300 / 12 | 65 / 58,900 / 13 | 76 / 55,300 / 16; with «economia» 66 / 53,400 / 16 |
| 1908, easy | 63 / 66,400 / 0 | 58 / 51,100 / 0 | first levels: 66 / 48,900 / 0 | |
| 1930, hard | 65 / 32,700 / 0 | 56 / 58,800 / 0 | 61 / 73,400 / 0 | 56 / 77,000 / 0 |
| 1949, normal | 66 / 50,800 / 0 | 58 / 27,900 / 9 | 60 / 48,000 / 0 | 54 / 59,600 / 0 |

No town lost. **One game proves nothing about growth**: the two careful games of the first row differ by one rule and by 10 points of approval. What repeats is the cost, the number of cards and that nobody goes bankrupt.

**The same saved town for 8 years, nobody building, disasters off** (approval):

| Town | Without | Careful | Average | Ignores | Worst |
|---|---|---|---|---|---|
| Lampare 1930, 33,000 people | 68.4 | 67.8 | 65.7 | 64.3 | 60.1 |
| 1908 seed 42, 1950, 43,000 | 48.7 | 49.1 | 48.4 | 46.6 | 42.6 |
| Lampare 1990, 21,000 | 80.9 | 78.4 | 74.9 | 71.9 | 67.6 |
| Mareggiata 1960, hard, 41,000 | 47.5 | 46.1 | 43.4 | 42.7 | 39.0 |
| Litoranea 2020, 20,000, cash near zero | 66.8 | 65.9 | 65.3 | 65.3 | 60.1 |

The order is the right one everywhere: who takes care is within 2.5 points of today's game, who ignores loses 1.5 to 9, who does the worst 6 to 13. Population at the end within 5% of that without, but for Litoranea and Lampare 1990 ignored (-9 and -7%). **The systems as a whole take a little and give little back in approval**: the reward of care is what does not happen.

**From a debt of 70% of the income**, eight years, nobody building; with the systems a deep recession is added, without them there is none (months in the red):

| | Without | Ignores, first rule | Ignores, «economia» | Average, «economia» |
|---|---|---|---|---|
| Lampare 1930 | 21 | 31 | 27 | 27 |
| 1908 seed 42, 1950 | 19 | 26 | 23 | 22 |
| Lampare 1990 | **lost** in the sixth year | 35 | 30 | 30 |
| Mareggiata 1960, hard | 16 | 21 | 18 | 18 |
| Litoranea 2020 | 32 | **lost** after 71 | 55, still at zero | 54, still at zero |

**The desk**: never two cards, never a card beside an old proposal (two old ones together did happen: the rule of 2.2.5 is for the builder); wait in the queue 11-18 days on average, 151 at most; a card open 3-4% of the time for the careful, 18-21% for who ignores; 2 matters in 138 games expired unseen. Per century, mean of ten games: recession 14 (before its rest of 8 years), bid 11, blackmail 9, arrivals 9, favour 8, epidemic 7, employer 7, emptying 7, winter 7, houses 6, drains 4, legacy 4, nets 3, blight 3, dear 3, flaw 2, drought 2, snow 2, cemetery 1, woods 1, fields 1, evictions under 1. No bridge ever asked: E 13 has them for who puts off.

## 9b. The whole game on the real code
Twelve new towns (small and medium, founded from 1908 to 2000, two hard and four easy), 50 years, each played twice with other luck by four mayors: 96 games. The builder is the same, `scripts/mayor.mjs`; only the care changes. Against the same town with the systems off, mean and its error:

| | People at the end | People, mean | Income | Approval (points) | Votes lost | Cards a year | Floods | Large employers closed |
|---|---|---|---|---|---|---|---|---|
| off | - | - | - | 71.7 | 14% | 0 | - | - |
| ignores | -8.8 +-2.4% | -11.5 +-1.9% | -9.9 +-1.7% | 66.4 (-5.3) | 24% | .79 | 30 | 2.3 |
| average | -8.2 +-2.9% | -9.2 +-1.8% | -5.2 +-2.0% | 69.5 (-2.3) | 10% | 1.20 | 23 | .5 |
| careful | -11.9 +-3.1% | -13.4 +-2.0% | -3.5 +-2.1% | 77.4 (+5.7) | 2% | 1.12 | 9 | 0 |

- **Nobody was lost**, at no level. One month in the red in 96 games. Lowest month 42-51, also with the systems off: rubbish in a young town.
- **Care against neglect**, same town and luck: approval +11.0 +-.9, income +7.6 +-2.5%, people -3.2 +-2.4% (nothing proven), cash the same. What care brings in, it spends. Average against neglect: approval +3.1 +-.8, income +5.6 +-2.3%, cash +1.3 +-.7 years of income.
- **A town with the six on has about a tenth fewer people than one without.** It pays 8.6% of its income for them, by design, and that is money it does not build with in its first forty years; at the end its land holds more services and fewer homes. In towns that are already grown the difference goes away (below).
- **Two games of the same town with other luck differ by 5-10% in people.** Under ten pairs a table shows chance.
- **A town of over 100,000** (Mareggiata, 102,071 people when the systems were switched on, 15 more years): careful 116,000 people and approval 90, average 118,400 and 81, ignoring 117,600 and 79, off 111,700 and 83. One game each.
- **A poor old town** (Litoranea 2020, 49,600 people, till at zero, switched on one a month, 15 years): 47,000 / 46,300 / 47,700 people careful, average, ignoring, 46,300 without; approval 73 / 66 / 66 / 71. With a debt of 70% of the income and nobody building: 18 months in the red in eight years with every mayor, as without the systems; none lost. One game each.
- **Two at once does happen**: an urgent card (epidemic, snow) is laid beside a committee that waits. `may()` in `desk.js` asks for an empty desk only under urgency 3, and committees, unlike the old proposals, do not step back.
- **The automatic mayor was most of the first bad figures.** It left districts in the dark with money in the bank, let the dumps fill, and once the land was over never built homes on the empty ground among the services. Mended in `scripts/mayor.mjs`; tables made before (J 11 among them) carry those faults.
- **A last fault of the automatic mayor, found after the table**: it gave up a whole block when a home without a licence stood on it, which happens only with the systems on. Mended, and played again by who ignores (24 games, same towns and luck): people at the end **-4.7 +-1.8%** instead of -8.9, mean -6.9 +-1.8%, income -4.6 +-1.3%, approval 67.1. For the careful and the average mayor the games were stopped after 5 towns of 12, too few to say anything: in those five they were at -14 and -16% with errors of 5-7. So neglect costs little, and it stays open whether care costs people; what it surely gives is approval and votes.
- **Not done**: nobody has tried to refute these figures.

# 10. What was cut or changed
| | Why |
|---|---|
| Buildings `e_rain`, `f_tower`, `k_cistern` | a second, smaller version of something else, or an effect seen once in thirty years |
| Commands `fix_now`, `convert_drains`, `civic`, `set_feasts`, `plant` (with `edit.farm`) | chores, or two commands for one thing |
| Questions `junction`, `club`, `village` | a setting already says the same |
| Maps `danger`, `prep`, `rents` | in other maps |
| Four sections in four windows | one window |
| H: `abandoned` for a building not open yet | it means ruin in twenty files; `shut` works through the current (H 3.2) |
| H: `sim.rng` | own generator |
| E: `averages.sea -= 1.5` | that figure goes from 0 to 1 and is rewritten monthly: `fx.sea` |
| E: `-1` in cells `0..1000` | the shape would have dropped it and moved the others |
| F: `pull` | `fx.demand*`, what the prototype did |
| G: `workShare` in `effects` | would have been overwritten: `people` |

# 11. With the first group
- **Districts**: `calm` and E's `calma`: the greater. `trade`, `relief` (J) are two new rules in A's file and `RULE_DEPT`, done by J after A is merged. H's houses without a licence may stand in any district and take its number. Reports by district (G, H, E) use the sum of squares whose centre is in it.
- **Elections**: reasons `margins cemetery blackmail trust wear times campagna feste vocation` go in the poll, hence in promises of rivals; new measures for a promise: people without a home, mean condition of streets, both read from `sum`. Challenger's programme never names a group of people. A vote closes the desk to urgency 1-2 for 30 days before. H: traces x3 in the 180 days before.
- **Heritage**: a protected building cannot be demolished by an answer (`kept`); `case comunali` in old houses is not offered. E counts a listed public building; `decay` stays A's.
- **Lines**: E clears bits in `ways`; a line cut by a limited bridge says why («ponte limitato») through the state it has already; `calma` slows buses as cars.
- **Film**: works, floods, feasts, fields through the year, white tents, titles of J are events with date and place in `past` of each slot: D reads `past`, never the slot's inside. Nothing of an epidemic is filmed but the reopening.
- **Challenge**: states `systems`, may fix F's seed; score may read `sum`. Default all off, so that the challenges written by B stay the same.
- **Street view**: people at the hostel, stalls, trades: from the pools of the drawing that exist.

# 11b. What J has to follow
Its document is by another designer and is not touched here. Where it says «E-usura 2», read sections 2 and 3 above. (1) `effects(sim, fx)` has two arguments and is called more often than once a month; all the keys J lists are set to zero before it, so it only adds. (2) Its demand figures, those of the large company too, are already values of `fx.demand*`: nothing is to be halved. (3) Its visitors (+.28) and those of I share one ceiling: a town of tourism with feasts will touch it, and J must measure with I on. (4) `rng: dark`, `lastLead`, `lastAsk` in `desk.rest`. (5) Order is F, E, G, H, I, J. (6) `lead?.aid` is `closed` inside a `figure` record: needs the `open()` of section 3. (7) `voc_lead` only with `desk.free` and never while `times.season` is `down`. (8) Window and key as it says; the map is the seventh. (9) Its costs come on top of section 5: with effort 3 and seeds J must say what the careful total becomes (without J it is 19-23% already).

# 12. Eras, levels, beginner
| | What there is |
|---|---|
| 1900-1930 | wear of streets and pipes, bad water fever, wheat and boats, homes without a licence, nurseries count a third |
| 1930-1960 | pitch, yards, vaccines, arrivals, tower homes from 1948, first car parks |
| 1960-2000 | cars and accidents at their top, kerbs, dear prices of 1974, greenhouses, rooms on farms, great events, unknown virus |
| 2000-2150 | heavy rain, drought, woods; fewer accidents, fewer burials, fewer farmers and more yield; vertical farms do not count in the table |

**Easy**: poll cap .35, rests x1.5, blows and seasons as F says (gap 1.6), aids of the game. **Hard**: cap .60, gap .7. Prices are the same at every level: a price that changes with the level cannot be learnt.
**A beginner sees**: in the first two years nothing but the row «Manutenzione: Normale», and fields around the city. First card about the third year. The guide has one page, «La cura della città», and one tip the first time a card opens: «Puoi anche non rispondere: qui sotto c'è scritto che cosa succede».

# 13. Who touches what
**First the second skeleton** (one builder, after the first group is merged): `core/life/desk.js`, `shapes.js` (slots, `dark`, `open` of a dict), `index.js` (hooks, order, `LIFE_LIMIT`, rows -> slot, issues, `changed`), the calls in `core/sim/{index,shared,population,industry,offers,economy}.js`, `core/disasters.js`, `core/commands.js` (`takes`, `price`, `system` in `toolLock`), `fields.js` (`'education'`), layer `world.farm` (save, growth, protocol, `MAP_LAYERS`), `Game.create({ systems })`, founding page and options, `api/life/desk.js`, `ui/life/desk.js`, `ui/life/care.js` (empty rows that call `row(app)` of each system), politics' question to `desk.free`, six files with `ready = false`, marks `vita E..J` in the shared files, test of R1.

| | E+F | G+H | I | J (after the others) |
|---|---|---|---|---|
| core | `life/wear.js`, `life/times.js` | `life/margins.js`, `life/legality.js`, `life/squares.js` | `life/country.js`, `country-land.js`, `country-town.js` | `life/vocation.js`, `vocation-table.js` |
| commands | `api/life/wear.js`, `times.js` | `api/life/margins.js`, `legality.js` | `api/life/country.js` | `api/life/vocation.js` |
| page | `ui/life/wear.js`, `times.js` | `ui/life/margins.js`, `legality.js` | `ui/life/country.js` | `ui/life/vocation.js` |
| drawing | `render/life/wear.js` | `render/life/margins.js`; `render/buildings.js` only `stateOf` (scaffolding) | `render/life/country.js` | `render/life/vocation.js` |
| tests | `tests/wear*`, `times*`, `life-cases/` | `tests/margins*`, `legality*` | `tests/country*` | `tests/vocation*` |

| Shared file, exact place | Who |
|---|---|
| `core/model.js` `INPUTS`, `core/catalog.js` | each under his mark, only his own ids |
| `core/sim/economy.js`: first line of `potholes` | E |
| `core/disasters.js`: `trigger` is called, not changed | F, H |
| `core/sim/growth.js`: `habitat` skips `social` (G) and `shut` (H); copy of `trade` in rebuild and merge | G+H; J |
| `core/sim/economy.js`: `taxR` of `social`, upkeep of `shut`, `illegal` without taxes | G+H |
| `core/sim/demand.js`: `if (b.shut) continue`; `core/sim/power.js`: two places | G+H |
| `core/sim/fields.js`: density of `social` homes | G+H |
| `core/game.js`, `core/sim/index.js`, `core/modern/detail.js`: the words of `shut` | G+H |
| `core/life/overlays.js`, `api/life/maps.js`, `render/life/legends.js`, `ui/life/words.js`, `ui/icons.js`, `api/problems.js`, `core/advisors.js`, `api/hints.js`, `ui/why.js`, `core/newspaper.js`, `api/look.js` (`status`) | each one line under his mark, calling his own file |
| `core/life/districts.js` rules `trade`, `relief` | J |
| `core/life/index.js`, `desk.js`, `ui/life/care.js`, `shape.js` | nobody: asked to the coordinator |
| `SPEC.md`, `README.md`, `docs/API.md` | coordinator |

E+F, G+H and I can work side by side from the skeleton: they read each other only through exported getters that answer neutrally when the slot is absent: `times.season(sim)`, `times.dryness(sim)`, `times.blow(sim)`, `times.strain(sim, trade)`, `wear.shoddy(sim, tiles, points)`, `margins.strain(sim)`, `country.table(sim)`, `country.readiness(sim, kind)`. The skeleton ships them as empty functions. **Merge**: E+F, G+H, I, then J.

# 14. Cost
Ceilings of a month: E 3%, F 2, G and H 1.5, I 3, J 2, desk and sums 0.2: **11.7%**, under the 15 allowed. `squares.js` counts buildings by square once for E, G, H, I: whoever comes first asks for it. The prototype took 6 to 13 ms a month, all counted anew and not in slices, on a busy machine: it says the order of size, not the price.

# 15. Acceptance of the whole
1. No slot: ten saves of the tests, 20 years, byte for byte as before; `Game.create` without `systems` the same city as before.
2. Every one of the 64 combinations of switches runs 3 years on a small town without an exception; each system alone, 30 years.
3. All on, 100 years, 8 seeds, three levels, defaults: never two cards at once (old proposals and committees included), never over 12 in 360 days, never one of urgency 1 or 2 in the first 24 months; every default free of charge.
4. Placing a road in the middle of the month leaves `sim.fx` as it was, to the last digit.
5. Saved and opened again on each of the 30 days of a month: same city a year later.
6. Easy, nobody answers or touches anything, 8 seeds, 50 years: no more bankruptcies than without; approval at most 8 points lower on average.
7. From a cash of -70% of the income and a recession, nobody answers, 8 saved towns: months in the red at most a third more than without the systems in 7 of 8, and no town lost that is not lost without them. (The prototype: 4 of 5; Litoranea 2020 is the one to look at.)
8. Default settings: at most 11% of the income over 100 years; average 15; careful 24, J apart.
9. The sum of the rows is what the cash gives and takes; the sum in the window «cura» is that of the rows.
10. `dark` fields are in no frame, answer or error, for any role: test on the bytes.
11. Time of a month with all six within 15%.
12. Pictures of the card, `care`, the three tenders at 360 px and 200% text.

# 16. Left open
1. **Reward of care.** In the paired towns the best mayor does not go over today's approval. If testers find it thankless, raise first what is seen (approval of `kk` over 1 in I, `sum` of streets over 80 in E as goodwill), not money.
2. **A poor old town** (Litoranea 2020): the systems are off there by rule, but a new city can become one. It is the case to run first on the real code.
3. **1949, average**: approval touched 27 in one month of a century. One case, not explained.
4. **Three new windows and 23 buildings** are the most that the menu bears. If a test with beginners goes badly, `care` opens only after the first card.
5. **The first group is not in the runs.** Committees and votes on the desk, `felt` of districts with that of E, taxes by district with the ceiling of 0.75: to be tried on the merged code before E..J are switched on by default.
6. **`shut` through the current** is read from the code, not tried.
7. **Private kinds** (`favour`) reveal that something waits for the mayor: accepted.
8. **J**: visitors near the ceiling with I, and its costs on top.
