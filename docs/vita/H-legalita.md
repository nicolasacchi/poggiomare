# H. Rules kept and broken (Legalità)

Built. This is the design, written before the code: section 13 says where the game differs. Prototype and measures: those of [G-margini.md](G-margini.md) (`scripts/proto-gh*.mjs`).
Common ground: [docs/VITA.md](../VITA.md); desk of decisions, hooks and the mark `dark`: [INSIEME.md](INSIEME.md), sections 2 and 3. **[c]** to calibrate, **[n]** not in the prototype. Slot `state.legality`, files `src/core/life/legality.js`, `src/api/life/legality.js`, `src/ui/life/legality.js`.
**What is common to all the systems (desk, hooks, order of the month, ceilings, windows, maps, switches, files) is in [INSIEME.md](INSIEME.md), which wins where this document says otherwise.**

# 1. In one page
- **Controls** have three levels: **Leggeri / Normali / Fitti**. One choice; the offices do the rest.
- Works from 700 florins are given by **tender**: al ribasso, equa or rapida. The standing choice is made once; each work can differ. Cheap ones save 10% and break more often: over a century what is saved is spent on repairs.
- Where homes are few and controls light, somebody **builds without a licence** on a slope or by the sea. They are real houses with real people. Pull down, regularise or leave: each comes back later.
- Where shops are poor and nobody looks, somebody asks them for money. It is called **ricatto alle botteghe**: it takes takings, never blood on the screen.
- Now and then a firm offers the city money for a favour. It is tempting, it leaves a trace, and traces come out, more so before a vote.

# 2. State
A new mark of `src/core/life/shape.js` is needed: **`dark(shape)`** = saved, moved, cleaned, kept through undo like `figure`, but never sent to anyone: neither stream of `src/net/city-stream.js` carries it, `open()` and `reserved()` both leave it out, API answers never print it. F needs it for `next`, `nextGuests`, and all for their `rng`. What a person may see of it is told by the command `legality`, which knows who asks.
```
legality: {
  controls: word /^(leggeri|normali|fitti)$/ default normali       tender: word /^(ribasso|equa|rapida)$/ default equa
  safe: flag   protected reporting            books: flag   open accounts of the works
  works: dark(figure(list({ id: int, type: word, born: int day, at: spot, day, how: word, cost: int, late: int, flaw: int 0..100, known?: day, fixed?: flag, wait?: day }, 120, { key: 'id' })))
  open:  figure(list({ id, at: spot, until: day, late: flag }, 24, { key: 'id' }))            works not open yet: everybody sees them
  known: dark(figure(list({ id, at: spot, dept: word, price: int, day }, 24, { key: 'id' })))    bad works found
  grip:  dark(figure(dict(int 0..100, 512, SQUARE))), shield: dark(figure(dict(int day, 8, SQUARE)))
  kept:  figure(int 0..400)   houses regularised so far        amnesty?: figure(int day)      seen: figure(int)   houses at the last question
  traces: dark(figure(list({ day, gain: int, by: text(40), bound?: flag }, 24)))              by: id of who said yes
  hand?: dark(figure(text(80)))   in a city of the server: who owned it when these were signed (13)
  trust?: figure({ from: day, until: day, big: real 0..1 })      boost?: figure(int day)
  asked: closed(figure(dict(int day, 8)))
  rng:   dark(figure(int 0..2^32-1))      state of its own SimRng, seed hashSeed(seed + ':regole')
  sum:   closed(figure({ k, grip, leak, houses, slopes, waiting }))
}
```
- `BUILDING_LIFE` gains `illegal` (flag), `slope` (flag), `shut` (day, see 3.2). `illegal` is public: a house without a licence can be seen from the street.
- `works` and `known` go with the building: `check` drops an entry if there is no building with that `id`, `type` and `builtDay` (undo gives an id back). Over 120 the oldest fixed or sound ones go first.
- About 80 bytes a work: 10 kB at most; whole slot under 25 kB. Bad records are dropped one by one, wrong words become the default.
- Undo covers `controls`, `tender`, `safe`, `books`. The outcome of a tender is drawn in the first monthly step after the work, so undoing and building again tells nothing.
- Chance: only its own generator, as every system of the group: with `sim.rng` turning H on would change the weather and the disasters of the same city. Order: works by id, houses, slope, blackmail, traces, offer.
- Switched on in an existing city: works built before are not looked at; `grip` 0; no question for 24 months. Off: `illegal` is cleared and the land under those houses becomes a zone of low homes, `shut` buildings open at once, traces are forgotten.

# 3. The monthly step
## 3.1 Controls
| | Cost, florins a year for 1000 people | `c` |
|---|---|---|
| Leggeri | 2 | .2 |
| Normali | 7 | .45 |
| Fitti | 14 **[c 12..20]** | .7 |

`k = clamp01(c*(.75 + .15 open c_hall + .10 open c_law) + .1 safe + .05 books + .1 boost)`. `safe` costs 2 and `books` 1 for 1000 people (measured in section 9 with 8, 20, 3 and 2; lowered for the reasons of INSIEME.md 5). k is .15 / .34 / .45 / .85-.95 for the worst, the one who ignores it, the average with hall and court, the careful mayor.

## 3.2 Tenders
For a building (not grown, not an honour or great work of the gulf, not in ruins being replaced after a disaster: `emergency` of 180 days) or a single bridge or tunnel whose price is 700 or more, from 3,000 people on. Measured: 0.4 to 2.7 works a year.

| | Price | Opens after | Late, 60-240 days more | Bad work | Flaw if bad |
|---|---|---|---|---|---|
| Al ribasso | x.90 | 1.3 w | .45 - .3k | .5 - .4k | 20-70 |
| Equa | x1 | w | .10 - .07k | .10 - .07k | 15-45 |
| Rapida | x1.18 | at once | never | .18 - .10k | 15-50 |

`w = clamp(20 + cost/30, 30, 150)` days. Sound works have a flaw under 8, which does nothing.
- **The price is the price of the plan**: `planCommand` (`src/core/commands.js`) takes `tender` and multiplies `p.cost`, so preview, ceilings of the departments, journal and refund of undo all see the same number. Never settled afterwards.
- **Not open yet**: the building carries `shut` (the day it opens) and **has no current**, instead of being `abandoned` as this document first had it: `abandoned` means a ruin in some twenty files (value -14, crime +45, broken glass, «Abbandonato») and is not looked at where jobs and upkeep are counted. Without current a public building already gives no coverage, no stop, no water need, no effect of its own (`fields.js`, `traffic.js`, `water.js`, `ordinanceFx`). What has to change is:
  1. `sim/power.js`: `switchLights` gives `powered && !b.shut`; `powerNeed` is 0 with `shut`.
  2. `sim/demand.js`, branch of what is not grown: `if (b.shut) continue` before jobs, leisure and homes (without current they would count at 30%).
  3. `sim/economy.js`: no upkeep while `shut`. `sim/growth.js` `habitat`: nobody moves in.
  4. The words «senza corrente» become «non ancora aperto: a marzo» in `game.js`, `sim/index.js`, `api/problems.js`, `api/look.js`, `ui/why.js`, `modern/detail.js`.
  5. `render/buildings.js` `stateOf`: scaffolding and net.
  On its day `changeBuilding(b, { shut: undefined })`, `touchUtilities()`, news. Without the field nothing changes for anybody (R1).
- Waiting applies to `service`, `leisure`, `transport`, municipal homes, and only to buildings that ask for current (`d.power < 0`): a park is open at once. **Power, water, waste, bridges and tunnels never wait**: nobody is left in the dark by a form; for these only price and quality change.
- **A bad work** is unknown at first. Each month: found with chance `.012 + .02k`; breaks with chance `.004*flaw/40`: `1.4 * repair`, taken from the row `legality`, shut 30 days if it can wait.
  `repair = cost*(.15 + flaw/120)`; until repaired it costs `.0004*flaw*cost` a year more.
- **With E on**, a bad work calls `wear.shoddy(sim, tiles, min(30, flaw/2))` at opening and the extra upkeep above is **not** charged: E bills it as wear. Bridges and tunnels only have this effect.
- Measured, average mayor who always goes cheap: saved 9,000 to 44,000 florins in 80 years, repairs 14,000 to 59,000. Cheap is worth it for one urgent school, not as a habit.

## 3.3 Houses without a licence
From 1,200 people. Each month:
```
want  = clamp01((demand.R - .25)/.5) * (.6 + .8*clamp01(4*strain))              strain from G, .3 without
tries = min(4, .9*want*(1 - k)^1.3*sqrt(population/10000)*(1.6 for ten years after an amnesty))      whole part, plus one by chance
most  = min(80, population/300, min(160, population/150) - kept)
```
Each try looks at 400 tiles by chance: no zone, building, water, net, hazard; a street within the usual three tiles; and either a slope of one step (`slope`) or sea within 2 tiles. With I, a tilled tile is allowed and loses its crop. There the house `RL_1` is placed with `illegal`; `growth.lot` gives it up to 7 people and never raises it, sells it or empties it.
- It counts in people, traffic, thirst, density and built share as every house (so it raises the run-off of E). It pays **no taxes**.
- With slopes built: `chance = .0002*slopes*(.5 + weather.wetness)` a month of `triggerDisaster('landslide', x, y)` on one of them, only if no disaster is on. It is added to the frequency of `disasters.roll()`, which does not change; `settings.disasters = false` stops it. Measured: 5 to 16 landslides in 80 years with 70 houses standing, 0 to 2 otherwise.
- No tool or button for a single house. The player may bulldoze one as any building.

## 3.4 Blackmail of the shops
By square of 16 tiles with 40 shop workers or more:
```
weak   = clamp01((130 - value)/90)         alone = 1 - clamp01(police/150)          means weighted by the workers
target = 100*clamp01((population - 2500)/5000) * clamp01(.18 + .55 weak + .45 alone + .3*clamp01((unemployment - 6)/15) - .6k - .2 (c_market in the square) - .25 (shield))
grip  += (target - grip)*.035
G      = mean of grip weighted by workers / 100
```
`taxC *= 1 - .25G` in `book`; `fx.demandC -= .05G` in `effects`; `field(sim, 'crime')` +`.22*grip` on the shops of the square, before police **[n]**.
Measured G: careful 0-10%, 27% in the town founded in 2012 where shops stay poor; average 14-43%; ignores 4-34%; worst 28-56%. It is always possible to bring it down: value, police, market, controls.

## 3.5 Favours
Over 3,000 people, with a large work in the last 360 days, chance `.06*(1 - .6k)` a month: the desk card `favour`. Accepting gives 3 to 6% of a year's income **to the cash of the city** (row `grants`) and `bound`: the next large work goes to that firm, at the fair price with the odds of the cheap one **[n]**.
The trace comes out each month with chance `(.004 + .012k) * (.5 after ten years)`, x3 in the 180 days before a vote when politics is on **[n]**, and is dropped after 20 years. When it comes out: fine of twice the money (row `penalties`), `goodwill -12`, reason `trust` .35 falling to 0 in three years. If another person is mayor by then: half of all three, «la giunta di allora», no name. With `books` and `safe` it comes out sooner: they are also a promise to oneself.
Measured: who accepts all gets 3,200 to 9,500 florins in small towns and 40,000 in a very large one, and 2 to 7 come out.

# 4. What it does to the figures that exist
| Figure | Where | Not counted twice because |
|---|---|---|
| price of works | `planCommand` | once, in the plan |
| takings of shops | `book`: `taxC` | the fall of demand C is small for this reason |
| crime | `field(sim, 'crime')` on squares with shops | through police and value like the rest; `fx.crime` not used |
| homes, traffic, run-off | the houses are buildings | no other term |
| taxes | `illegal` skipped in `projectTask` | |
| `admin` | -5% with the hall, in `effects`/`book` | once, even with G and H both on |
| landslides | `triggerDisaster` | own chance, own cause in the news |
| wear | `wear.shoddy` or extra upkeep, never both | |
| mood | `worries.blackmail = .35*clamp01((G - .15)/.5)`, `worries.trust`; goodwill of the answers | `crime` weighs the street, this the shops |

`LIFE_LINES.expense.legality` «Controlli e trasparenza»: controls, reporting, books, repairs, answers. `LIFE_ISSUES`: `blackmail` «Botteghe sotto ricatto», `trust` «Poca fiducia nel comune».
«Perché non cresce?»: `blackmail` «Qui le botteghe pagano chi le ricatta», `notyet` «Non ancora aperto: i lavori finiscono a marzo», `nolicence` «Casa senza licenza: non cresce».
Elections (politics): only through the poll reasons and `trust`; the programme of a rival may name them.

# 5. Building
| Id | Name | Inputs | Price, year | What it gives | Look |
|---|---|---|---|---|---|
| `c_law` | Palazzo di giustizia | `size [3,2], cover .45, floors 3, finish civico, kit 80, staff 44` | 730, 120 | `k` +.10 of the level, evictions -15% (mediation, G), +20 points when suing a builder | sober front, wide steps, tall narrow windows, a pair of stone pines |

Department sindaco. `c_hall` (G-margini 6) gives +.15. Auditors are the level of the controls, not a building.

# 6. Decisions
Same rule as G (none in the first 24 months, none during a blow of F, rests half as long again on easy): one matter at a time from H, the one longest overdue for its rest; doubled rest after two defaults **[n]**. The words in bold are the buttons.

| Kind | When | Choices: price, consequence | If nobody answers | Rest | Department, urgency |
|---|---|---|---|---|---|
| `flaw` | a bad work of 1,000 or more is found | **Ripara ora**: `repair`. **Chiedi i danni**: .35 of it; repaired at the firm's cost with chance `.25 + .35k + .2 c_law`, otherwise hidden again. **Aspetta**: the extra cost goes on, it may break for 1.4 times | Aspetta | 4 years | that of the building, 1 |
| `houses` | 10 more than last time | **Demolisci**: 30 each; a municipal home is offered first, 5% remain without; goodwill -3; the ground is free. **Regolarizza**: +20 each; they pay taxes, their tile becomes a zone, for ten years x1.6 new ones. **Lascia stare**: no taxes, landslides | Lascia stare | 6 years | piano, 1 |
| `blackmail` | a square over 50 | **Sostieni chi denuncia**: 60 + 1.5% of the income; grip x.4, 6 years of shield, controls +.1 for 2 years. **Più pattuglie**: 30 + .4%; grip x.65, comes back. **Non ora**: grip +8 | Non ora | 6 years | sindaco, 1 |
| `favour` | see 3.5 | **Accetta**: +3-6% of the income, a trace. **Rifiuta**: goodwill +.5. **Rifiuta e denuncia**: controls +.1 for 3 years, goodwill +1 | Rifiuta | 3 years | sindaco, 1; only the mayor sees the card |

The card of `favour` says it in full: «Se accetti può venire fuori, anche fra anni: multa doppia e tre anni di sfiducia.»
Measured in 100 years, six towns:

| | careful | average | ignores | does the worst |
|---|---|---|---|---|
| flaw / houses | 3.2 / 6.0 | 16.3 / 7.4 | 10.2 / 4.4 | 19.7 / 6.2 |
| blackmail / favour | 1.4 / 7.6 | 8.2 / 10.0 | 9.8 / 12.0 | 12.2 / 10.2 |
| all of H | 18 | 42 | 36 | 48 |
| **G and H** | **28** | **57** | **67** | **85** |

So 0.2 to 1 a year for the two in any single game, against a ceiling of about 12 a year for all the systems; with E (0.01-0.2) and F (0.3-0.55) under 2. Matters held back because another was open: 0 to 5 in a century.

# 7. Who sees what in a shared city
| | Visitor | Member without office | Head of a department | Mayor |
|---|---|---|---|---|
| works not open yet, houses without a licence | yes | yes | yes | yes |
| bad works found | only with `books` | only with `books` | those of the department; all with `books` | all |
| grip by square | no | the mean | piano and servizi: map | map |
| offers and accepted favours | when they come out | when they come out | when they come out | all of the present term; earlier ones when they come out |
| hidden flaws, day a trace will come out | nobody | nobody | nobody | nobody |

The streams of the page go to groups (visitors, members), not to single persons: so everything that differs by office is `dark`, and is asked with `legality` and with the map `legality`, answered by role. The streams carry only `open`, `sum` (mean grip, not by square; left out for visitors by `closed`), `illegal` on the buildings.
`safe`: with protected reporting the news of a trace never says who told.

# 8. Commands, windows, words
| Command | Input | Department |
|---|---|---|
| `legality` | `{ square? }`: controls, works by state, houses, grip, favours, as in section 7 | read |
| `set_legality` | `{ controls?, tender?, safe?, books? }` with `peek` of the yearly cost | sindaco |
| `build` | new optional `tender: ribasso\|equa\|rapida`, only for works of 3.2; otherwise the standing one. Refused with `not_allowed` when H is off | that of the tool |
| `matters`, `answer_matter` | of the desk | by kind |

- **Where**: the row «Regole e controlli» of the window «La cura della città» (INSIEME.md 7): three buttons with the price, standing tender, two switches, four lines (lavori in corso, lavori fatti male, case senza licenza, botteghe sotto ricatto).
- **The tool of a large work** shows three small choices under the price, the standing one already chosen: «Al ribasso 1.080 ƒ, apre a giugno, rischio alto» / «Equa 1.200 ƒ, aprile» / «Rapida 1.416 ƒ, subito». No dialog. Keys 1, 2, 3 while the tool is held.
- **Words**: «Lo stadio apre a marzo: due mesi di ritardo.» «Nella biblioteca piove dentro: il tetto è stato fatto male.» «23 case senza licenza, 14 su un pendio.» «In tre vie le botteghe pagano chi le ricatta: perdi 210 ƒ l'anno di tasse.» «Una ditta offre 640 ƒ alla città e vorrebbe il prossimo cantiere.» Never the name of a real organisation, never a word for a people or a region; "chi le ricatta" is always who does it, not where they are from.
- **Maps**: `legality` («Regole»): grip by square in five steps with hatching over 50, houses without a licence as small open squares (with a line under those on a slope), works in progress as cranes. For who may not see the grip only the last two.
- **On the map**: scaffolding and crane on works in progress; raw brick and an iron rod on the roof for a house without a licence; a lowered shutter in a square over 50.
- **Newspaper**: opening of a large work, a trace, an amnesty, a street free of blackmail. **Return summary**: «Aperto: Palazzo di giustizia»; «Nessuna risposta sulle 12 case senza licenza: restano».
- **For programs**: `status.legality = { controls, tender, openings: [...], flawed, unlicensed: { houses, on_slopes }, blackmail }`; `problems`: `flawed_work`, `unlicensed`, `blackmail`. A program with a key has the eyes of its person. `favour` can be answered by a program only if it holds the mayor's key, as every matter.
- 360 px: the three tenders stack; risk is a word, not a colour.

# 9. What the measures say
Six towns, 73-87 years, G and H together (the other columns are in G-margini 9):

| | Cost of H, share of the income | Houses without a licence, mean and most | Landslides from them | Shop taxes lost over the game | Bad works broken |
|---|---|---|---|---|---|
| careful | 3.1-4.0% | 3-7, 9-18 | 0-2 | 0-24,000 | 1-3 |
| average | 1.3-1.9% | 5-8, 40-64 | 0-1 | 11,000-34,000 | 14-23 |
| ignores | 1.1-1.3% | 64-75, 80 | 5-16 | 4,000-43,000 | 2-11 |
| does the worst | 0.6-1.3% | 6-8, 45-80 | 0-2 | 24,000-108,000 | 13-75 |

`does the worst` has few houses because it regularises them: 160 in a game, the bound of `kept`. 976 to 10,600 days of waiting for openings in a game, 50-160 days each work. No game lost.

# 10. Cost
In the 0.5% of G and H together. `site()` is at most 1,600 cheap looks a month. Ceiling: 1.5% for the two.

# 11. Acceptance
1. A save without `legality` is byte for byte as today over 20 years; `build` without `tender` plans the same price; no draw of `sim.rng` added, with or without the slot.
2. Same seed and commands, same slot after 30 years, through save, growth of the land and another frame.
3. Price: preview = taken from the cash = refund of undo, for the three tenders, with the ceiling of a department in between.
4. A work with `shut` gives no coverage, jobs or crime and no fall of value; on its day it gives all of them; power, water and waste works are open at once.
5. No stream, API answer, or error text holds `flaw` before `known`, `works`, `traces` (test on the bytes sent to visitor, member, head, mayor). The save file itself holds them: whoever exports it can read them, and the document of the save says so.
6. 400 cheap and 400 fair works, k .45: bad .32 +-.05 and .07 +-.03; over 40 years cheap as a habit costs more than fair.
7. Houses: never on a zone, a tile with something on it, or away from a street; never over `most`; demolishing gives back the ground; regularising pays taxes the next month and adds to `kept`.
8. Fitti against Leggeri, same town, 20 years, 8 seeds: a third of the houses or less; grip in the same squares lower by 25 points or more.
9. A trace comes out in 62% +-8 of cases within 10 years at k .34, no vote near, never twice; the fine is exactly double.
10. The mayor changed: the new one does not see the old traces; the fall of trust is halved.
11. A default never costs, never pulls down, never accepts. At most 0.8 questions a year from H over 80 years.
12. Easy, no answers, 50 years, 8 seeds: no more bankruptcies than without H.
13. E on: a bad work changes the condition of its square and `legality` charges no extra upkeep for it.
14. Words: no name of an organisation, people or region; the list is in the test.

# 12. Open risks
- Not in the prototype: crime from the grip, `bound`, the triple chance before a vote, E and F together with this, doubled rest, tenders of bridges.
- `shut` touches ten files, one line each. If testers find the wait only a nuisance, drop it: «Rapida» and «Equa» then differ by price and quality.
- The town founded in 2012 keeps a grip of 27% even with a careful mayor: its shops stay under 110 of value. Watch it when J gives shops a trade.
- At k .85 the careful mayor sees very little of H: right as a reward, but `favour` is then half of what is asked. If it feels like a quiz, rest 5 years.
- Opening after 50 to 150 days changes the rhythm of the first large works. In a town under 3,000 people nothing changes; the tutorial and the first school are outside.

# 13. As built
Where the game differs from the text above:
- **Money taken in secret** (3.5) does not come at once in the row `grants`: everybody reads the accounts and would have seen it. It comes a twelfth each month for a year inside `taxC`, **when the month is closed**, and is in no forecast: neither in the income of a year nor in the balance, the credit or the words of the advisors. In the row of the year it jumped by the whole sum the day of the yes. `sum.leak` is worked out from the whole row: without the secret part, whoever knew the mean grip could have worked that part out. What cannot be hidden is the money itself: who writes down each month the cash and every row can find a twelfth too much.
- **The goodwill of the answers** (`desk.thanks`) is `dark`: accepting gives 0, refusing half a point, and every member received the figure.
- **A city given to another person** (server): a favour is signed `state.mayor`, which does not change. `hand` says who owned the city: when it is another, the signature goes, so the new mayor does not read of it and pays half.
- **With E on**, a hidden bad work can still be guessed: `wear.shoddy` (section 3) lowers the condition of its square at once, and that is public.
- **What a bad work costs more each year** is in the row of its department, among the upkeep, not in `legality`: that row would have told everybody that there is one.
- **`bound`**: the preview and the price stay those of the tender that was chosen; only the odds are those of the cheap way. Only the answer to the mayor says it (`next_work_is_theirs`).
- **The buildings with lowered shutters** are not drawn in the town: pictures and the film are for everybody, and that figure is dark. It is only on the map «Regole» of who may know it; the others see there the houses without a licence and the works not open yet.
- The tender counts only from 700 florins and 3,000 people, never on rubble, for what is a gift, or for what grows by phases. `tender` in a small job is ignored; where H is off it is refused.
- **Controls pay back** (new numbers): `thanks` .016 of approval and `paid` .03 of the taxes on homes and works, by how much is seen above the ordinary.
- With G off, `strain` counts as .3 in the houses without a licence.
- Who sees what is tried on the bytes in `tests/gente-eyes.test.js`: visitor, member without an office, head of a department, mayor, and the programs of each.
- Measured: see G-margini.md, 13. A month of both systems takes about half a millisecond in a town of 350 buildings, where thirty days take 150 to 300.
