# The city of today

How electric cars, the 24-hour grid, data halls, rents, carbon and heat work in Poggiomare. The modules are in `src/core/modern/`, the tests in `tests/modern-*.test.js`.
The rule of [DESIGN.md](../DESIGN.md) holds: numbers start from physical quantities (metres, staff, MWh, kilometres) and are not taken from other games. Where a quantity is an estimate made for the game, it is said here.

The game speaks Italian: names of buildings and ordinances are given in English, with the name shown on screen beside them.

## How it runs

`sim.modern` (class `Modern`) works once a month, in small slices, and once a day for heat and faults. It writes everything in `game.state.modern`, and so in the save; the five maps (`fields.charge, fibre, mobile, heat, rent`) are drawn again on loading. It has a random sequence of its own (`mem.rng`): faults and intrusions do not change what chance brings in the rest of the simulation.

| Method | What it is for |
|---|---|
| `month()`, `daily()`, `settle()` | the work of the month, of the day, the settling of a new city |
| `sectorLoad(sector)`, `load(b)`, `output(b, wind)` | factors for the demand and the production of power |
| `bookYear(inc, exp)`, `worries()` | lines of the budget and reasons in the poll |
| `effects()` | all the effects of the month, each with its cause in words |
| `report()` | rows in Italian for the panel: `{id, group, title, value, tone, text, act}`; `act` is a piece of advice that can already be followed this year, or `null` |
| `describe(building)`, `citizen(id)`, `roadDetail(x, y)` | detail on request |
| `detail.where(id, hour)`, `detail.sample(n)` | where a person is at an hour; some residents to start from |

Events: `'modern' {kind, title, text, tone, x?, y?}` with `kind` one of `ev, remote, carbon, datacenter, gridPeak, curtailed, rent, noFibre, computeShort, carbonHigh, heatwave, attack, outage, outageEnd`.

## Buildings

Prices come out of `derive()` as for all the others; the inputs are in `definitions.js`, the full table is at the end of [DESIGN.md](../DESIGN.md#10-the-table). The year is that of the first real use plus the time to reach a small gulf.

| Building | In the game | What it does | Its hidden price |
|---|---|---|---|
| Battery park | *Parco di accumulatori* | 40 MW for four hours | lasts 18 years; after still, cloudy days it stays empty |
| Offshore wind | *Vento al largo* | steadier wind | only on the coast |
| Yard-built reactor | *Reattore da cantiere* | 220 MW, always the same | for each MW it costs as much as a large power station |
| House of heat | *Casa del calore* | heats and cools 9,000 people within 13 tiles | 14 MW, half of that near a data hall |
| Hydrogen works | *Officina dell'idrogeno* | buys the power nobody wants | without a surplus it works little |
| Air sieve | *Setaccio dell'aria* | removes 3,800 t a year | 34 MW for a few tonnes: worth it from 2050, for those still above the ceiling |
| Charging plaza | *Piazzale di ricarica* | charges 1,400 cars of people without a yard | useful once there are electric cars |
| Electric bus depot | *Rimessa dei bus elettrici* | public transport without smoke | costs more than the diesel depot |
| Shared vehicle stand | *Posteggio condiviso* | fewer privately owned cars within 7 tiles | – |
| Quayside socket | *Presa di banchina* | ships switched off at the quay, power sold | useless without a port |
| Parcel centre | *Centro pacchi* | fuller delivery rounds, 64 jobs | takes value from the homes nearby |
| Parcel lockers | *Armadio dei pacchi* | one stop instead of thirty | serves those who live within 8 tiles |
| Drone port | *Pista dei droni* | medicines and light parcels by air | hum: approval goes down |
| Fibre exchange, Neighbourhood mast | *Centrale della fibra*, *Antenna di quartiere* | coverage of homes and offices | the mast takes value away |
| Data hall | *Sala dati* | 46 MW of machines: ƒ 13 a year for each MW rented out | 60 MW, a lot of water, a staff of 34; without fibre it is worth 15%, without water 45% |
| Undersea data hall | *Sala dati sommersa* | 24 MW, cooled by the sea | only on the coast |
| Control room | *Sala di regia* | up to 5% fewer queues, shorter faults | its yield depends on the inhabitants served |
| Start-up forge | *Fucina delle imprese* | demand for shops and workshops | of little use where people have studied little |
| Vertical farm | *Orto a piani* | 4,200 meals a day, better health | 16 MW |

## Streets

* **Electric cars.** A car lasts 12 years: every month 1/144 of all cars is replaced. The share of electric ones among the new follows the year (3.5% in 2018, 46% in 2030, 92% in 2045) and shifts with charging coverage, income, taxes, grants and the engines-off centre. Every car does 12,000 km at 0.17 kWh.
* **Charging.** Those who live in low homes have a socket in the yard; those who live in blocks of flats depend on the charging plazas.
* **Effects.** Less smoke (`fumes`), less noise on the value of homes (`noise`), more power at seven in the evening, unless cars charge at night. Petrol stations decline along with the cars that have an engine.
* **Parcels.** 0.055 a day for each person in 2020, 0.1 in 2030. A van delivers 95 of them; with the lockers, many more. Double-parked vans add traffic.
* **Driverless cars** from 2031, widespread after 2050.

## The day of the grid

The simulation already had **a single** comparison a day between demand and power, and it remains the only judge of blackouts. That comparison is read as the evening peak hour. Once a month `dayBalance` builds 24 hours for a typical day and for a bad one (wind 28%, sun 30%, demand +6%), finds the hour with the thinnest margin and gives back two groups of factors:

* `load`: how much each sector asks for in that hour compared with the usual, with cars and heat pumps added and the power from the roofs taken away;
* `out`: how much mirrors, wind and batteries give in that hour.

The demand and the production that were always there are multiplied by these factors: nothing is counted twice. A city with nothing but fuel-burning power stations and none of these novelties gets factors equal to 1. Batteries first store what would be wasted, then the slack of the night, with a yield of 90%; after windless days they give only as much as the bad day lets them charge.

A common measure: 1 real MWh a year is worth 0.0036 MW in the game, because an inhabitant asks for about 25 kW of the game at the peak and uses about 5 real MWh a year.

The day without wind or sun is saved in `grid.badHours` and `grid.badPeak`: the chart stays the same after loading. Older saves work it out again at the end of the month.

## Network and data halls

Coverage = share of residents with a map value of at least 60. Working from home follows the year (24% in 2023, 36% in 2045) and stops where the fibre does not reach: fewer queues, but emptier offices and cafés. The computing asked for is 0.11 MW for every thousand inhabitants in 2025 and 0.7 in 2050; what is missing is rented far away, what is left over is sold to the region. Faults and intrusions last from 1 to 12 days, cost in proportion to the people employed and take away approval. The network guard stops two intrusions out of three; the control room shortens the repairs.

## Home, work, society

* **Rent**: `(0.36 + 0.85 × (value/255)^1.25) × tightness`. Tightness rises with the demand for homes, with the lodgings let to tourists and with some vocations (Digital, Health and research, Arts and cinema, Tourism); it falls with Calm rents and Council homes. Above 36% of income it slows arrivals and brings some crime and discontent.
* **Homes let by the night**: they grow where tourists are many for each resident, up to 22% of all homes.
* **Shops and screen**: buying online takes demand away from the shops; parcel lockers give part of it back.
* **The elderly**: their share comes from the real ages of the population. They suffer in heat waves; remote care needs fibre.

## Climate

Carbon is counted in tonnes: power stations (each with its emission for a MWh), traffic, boilers, workshops, waste, less the trees and the air sieve. The ceiling set by the region is 3.4 t a head in 2020, 2 in 2030, 0.5 in 2050; from 2025 to 2033 bonuses and quotas come in gradually. The bonus stays the same, the quota gets dearer (`quotaPrice`: 26 florins for every thousand tonnes in 2025, 56 in 2050, 72 in 2080), so paying for ever costs more than putting things right. A heat wave comes from several scorching days in a row (in the tests about 1.6 every ten years in 1950, 4.5 in 2075), and how much it weighs on homes depends on the shade (trees, parks, avenues, house of heat).

## Ordinances

| Ordinance | In the game | From | Gain | Cost besides the florins |
|---|---|---|---|---|
| Engines-off centre | *Centro a motori spenti* | 2008 | a fifth less smoke from the streets, more electric cars | shops and approval |
| Plug-in grant | *Contributo alla spina* | 2012 | electric cars sooner | more load in the evening |
| Late-night charging | *Ricarica a notte fonda* | 2019 | lower peak | approval |
| Last stretch on foot | *Ultimo tratto a piedi* | 2016 | parcel lockers fully used | approval |
| Driverless shuttles | *Navette senza autista* | 2038 | more public transport | approval, high cost |
| A panel for every roof | *Un pannello per tetto* | 2007 | power by day, lighter bills and so more arrivals | tourists, nothing in the evening |
| Farewell to boilers | *Addio alle caldaie* | 2015 | less carbon | more power in winter |
| Carbon bill | *Conto del carbonio* | 2026 | takings up, emissions down | workshops and approval |
| Heat to give back | *Calore da restituire* | 2022 | much less water for the data halls | rent of the halls −8% |
| Calm rents | *Affitto calmo* | 1951 | rents −16% | less gets built |
| Keys for residents | *Chiavi ai residenti* | 2014 | two tourist lodgings out of three go back to residents | tourists |
| Council homes | *Case del comune* | 1954 | rents −7%, less crime | the dearest of all |
| Work stays at home | *Il lavoro resta a casa* | 2013 | fewer queues | shops and offices |
| Network guard | *Guardia della rete* | 2004 | intrusions −66%, faults half as long, more trade where there is fibre | only the spending |
| Remote care | *Cura a distanza* | 2017 | health | worth little without fibre |
| Shaded avenues | *Viali all'ombra* | 1994 | milder heat waves | water |

`node scripts/modern_policies.mjs` measures each of them against the same city without it. Those that work by adoption (plugs, roofs, boilers, work from home) change little in the first year and show in eight.

`node scripts/modern_worth.mjs 2040 0` takes away one kind of building at a time (and adds one ordinance at a time) in the same city at the same instant: it shows what is lost. With a number of months in place of the zero it really plays, but there small differences get lost in chance.

## The detail

Nothing is saved: families, firms and days are worked out from the seed of the city, the building and the year, always the same for the same question. A family stays from 9 to 34 years, grows old and moves out; the identifier is `home.flat.family.person`, and whoever has left answers `{gone: true, text}`. There are as many people as the simulation counts, and they work in real buildings. The way they travel is drawn from the shares measured by the traffic. Opinions carry `cause` and `value`, the number that provokes them.

For a street, `roadDetail` works out the vehicles a day from the saturation that the traffic has already computed; the split by type, the profile over the hours, the speed and the noise are estimates in keeping with the year, not vehicles simulated one by one.

## Cities already saved

On loading, an earlier save receives the shares that its year implies. Loads, costs and effects come in over eight years (`mem.ease` from 0 to 1), so nobody ends up in the dark the next day. A damaged record is brought back within its limits.
