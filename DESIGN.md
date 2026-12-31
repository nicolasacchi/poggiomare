# Poggiomare: where the numbers and the progression come from

This document explains the reasons behind the numbers and the rules that shape a game. The numbers of the catalogue are not written by hand: they are computed in `src/core/model.js` from physical quantities. To change one, change its cause, then run `node scripts/model_table.mjs --write`, which rewrites the table at the end. An automatic test checks that the table and the game agree.

The game speaks Italian. Here places and tools have an English name; the table at the end puts beside each one the name shown on screen.

## 1. Premises

1. The protagonist is **a gulf**, not just any city: hills that slide, a sea that gives work and now and then takes something back, neighbours to deal with.
2. A city is judged by **how people live in it**, not by how many they are. That is why no award depends on a number of inhabitants to reach.
3. Big things are done **over many years and together**: they cost money, hands and materials, and halfway through there is a choice to make.
4. Every era begins in **a place where people already live**, with a problem of its own.

## 2. The economic model

### Units
- **One florin pays for a hundred days of work.** A permanent worker does 250 days a year, and so costs ƒ 2.5 a year.
- **One tile is a lot of 40 metres by 40**, that is 1,600 m².

### Cost of building
`ground + green + floor × finish + furnishings and machines + MW × price of the technique`

| Item | Value | Reason |
| --- | --- | --- |
| Opening a tile | ƒ 9 | 900 days: survey, digging, drains, dry-stone walls |
| Green | ƒ 5 a tile | plants, paths, benches |
| Finishes, for every 100 m² | open roof 0.9 · shed 2 · ordinary 3.2 · civic 4.6 · fine work 8 | labour and materials together |

The built floor is lot × share covered × storeys. A school takes six tiles because it has a yard, not because it is worth more. Lots are not square when what they are for is not: chain of buoys 3×1, lido 3×1, library 2×1, tidal barrage 4×2, school and fire station 3×2, sewage works 4×3. They can be turned.

### Yearly upkeep
`staff × 2.5 + 1.2% of the cost for repairs + MW × fuel + supplies`

### Energy
Each technique has machines of its own size (number × MW), a price for each MW, fuel, smoke for each MW, a crew and a rate of wear. From these come the roles:

- **coal**: cheap power and a lot of smoke, on a large lot;
- **diesel**: cheap to buy and dear to run, fits anywhere, does not last long. It is the power station of the first day;
- **gas**: the clean middle way;
- **steam vents**: a lot of capital, no fuel and little room, but the wells tire in 26 years and have to be dug again;
- **deep wells**: the same virtues, with machines that last twice as long;
- **waterfall, wind, sun, waves, tide**: no smoke, but they depend on the place or on the weather;
- **nuclear and fusion**: they pay only for a city that really uses a lot, because the crew has to be paid all the same.

The **chain of buoys** costs less than the tidal barrage and takes up little shore, but lasts a third as long.

No power station is better than another in everything (price, cost of a year with its wear, room, air, smallest purchase, year): a test checks it. The same test covers care, leisure, water, waste and the works given by merits.

### Services
- **Capacity** = staff × people one worker can look after: 125 for a teacher, 165 at the university, 190 for those who care for the sick.
- **Radius** = acceptable minutes × speed of the means of travel, divided by 40 metres and divided by 1.3, because streets do not go straight. An ambulance has 7.5 minutes, the patrol 8, and the walk to school may take 11. A service reached on foot has a short radius, and so costs little.
- **Clinic or hospital**: the clinic gives basic care, 72% of what the hospital gives, and is enough for a village. A city that wants to live long needs both.
- **Leisure**: small gardens and squares cost little but take up land; the city park cleans the air around it; the sports arena, the wildlife park and the marina bring visitors; the lido is cheap, the marina makes better use of the shore.
- **Water**: the pump is the cheapest, but suffers from drought, height and dirt; the desalination plant always gives the same and drinks power; fog nets go high up, where pumps do not reach, and use nothing.

### Homes, shops, workshops
People per tile = built floor of the level ÷ space for each person: 54 m² in low homes and 62 in high ones, where stairs and courtyards weigh; 53 and 49 in trade (shops, offices and stores); 60 in workshops with a yard and 33 in factories, which work two shifts.

### Lines and earthworks
Days of work and of materials for one tile (40 metres): a road 560 + 340, a railway 1,100 + 1,200, a tunnel 9,800 + 3,700. **Bridge**: deck 1.6 + piers and caissons 2.1 + boats instead of carts 0.8 = 4.5 times the line on land.

### Years
Each technique reaches the gulf a certain number of years after its first use in the world. The delay depends on how hard it is to bring it to a small place: 3 years for recycling, 9 for wind, 46 for the tide. The techniques from 2031 to 2118 are our own guesses.

### Taxes
The **neutral rate is 10%** and the highest is 24%. Three florins in ten are lost to exemptions and arrears, so a rate brings in less than the sheet says. Above 16% arrivals fall away much faster.

## 3. The merits

The city is watched for twelve qualities (in italics the name in the game): clean sea (*Mare pulito*), a city that reads (*Città che legge*), quiet nights (*Notti tranquille*), life in the squares (*Vita di piazza*), open doors (*Porte aperte*), back on its feet (*Di nuovo in piedi*), accounts in order (*Conti in ordine*), benches in the sun (*Panchine al sole*), busy hands (*Mani occupate*), light step (*Passo leggero*), clean light (*Luce pulita*), good neighbours (*Buon vicinato*).

- A quality has to be **kept**: 24 months for the first merit, 84 for the second, 180 for the third. One bad month wipes out two good ones, it does not reset everything.
- At least 30 months pass between two merits: twelve works fill some thirty years, not ten. Below 900 inhabitants nobody writes words of praise: everybody knows everybody.
- These are the months of the middle difficulty; the other two shorten or lengthen them (see [section 6](#6-the-difficulty)).
- "Back on its feet" is earned in another way: after a disaster the rubble must be cleared and people brought back home within two years.
- Every merit lets the city choose **one of three works**: the first belongs to the quality that earned it, the second to the strongest of the other qualities, the third is drawn from those that are left. The city builds them by itself: the town hall pays only the upkeep.

The twelve works are places of a gulf and almost all of them change a rule (loans, sea, water, fires, school), not only the value of the area: lemon steps, sea pools, fish loggia, stone theatre, physic garden, archive of voices, mutual aid hall, overhanging lookout, fishermen's bank, seagrass nursery, water wheel, workshop of trades. None of them celebrates whoever governs.

## 4. The great works

Four building sites, one for each place of the gulf: the hill, the tidal flat, the saltworks, the open sea.

| Work | Place | What changes | The choice |
| --- | --- | --- | --- |
| Terraced quarter | high up, on the hill | homes, and the slope stops sliding | stairs and shops, or hanging gardens |
| Tidal lagoon | shore | cleans the water and stops sea storms | mussel beds, or paths over the water |
| Saltworks of learning | shore | education and skilled work | sea laboratories, or workshop schools |
| Floating quarter | sea, against the shore | new ground where there is none | quay of trades, or seaweed gardens |

- Every work has **four phases**, and each finished phase is already good for something. It remains part of the city: it has streets, neighbours and needs like everything else.
- Every phase asks for florins month by month, **hands** from those who are looking for work and **materials** from local industry. When these are missing, the site slows down or pays more to have them brought from outside.
- The pace can be set: still, quiet (half the spending and half the speed), full. After the second phase the city **chooses**; if nobody answers for a year, the crews decide.
- Opening a site takes two to four merits: people trust those who have already governed well.
- Cost: on a steep slope, on a tidal flat or in the sea the ground asks for twenty times the work of a flat lot, and everything else for 60% more, because it arrives by boat or on somebody's shoulders.

## 5. The eras

| Year | Era | What is there |
| --- | --- | --- |
| 1908 | The village of the lamp boats, *Il borgo delle lampare* | a street, an oil engine, a pier, buses before their time |
| 1949 | After the great sea storm, *Dopo la grande mareggiata* | damaged homes to clear away, a clinic, help from the region, gas before its time |
| 1974 | The coast road, *La strada litoranea* | a busy village, holidaymakers, smoke, a windmill on trial |
| 2012 | The gulf rediscovered, *Il golfo riscoperto* | empty sheds, a museum, power from two mirror fields, the chain of buoys before its time |
| 2058 | Return from the high water, *Ritorno dal mare alto* | an outpost that runs on mirrors and tides, fusion before its time |
| 2103 | The quiet gulf, *Il golfo quieto* | a village in the woods, with a tram and a house of reuse, deep wells before their time |

In every era the homes lived in on the first day have power: after the damage the cut lines are repaired, and in 1949 there are two small diesel power stations. After that it is up to the mayor: whoever starts from mirrors may run short in the very first winter.

The years are those of the premises and do not come at regular intervals. Every era brings one technique ahead of its time. Those who prefer can start from empty land or from a year of their choice.

## 6. The difficulty

It is named after the wind: **Bonaccia** (dead calm), **Brezza** (breeze), **Maestrale** (mistral). No level begins with a debt. What changes: the funds at the start, help from the region (six years, four, none), how many people and firms want to come, the cost of living in big cities, the mood of the neighbours in contracts, the patience of the prefecture, how often disasters strike, and how strict those who award merits are.

### Debt and the ways out

The patience of the prefecture is counted in months with the funds in the red. One warning comes at once, one halfway, then the commissioner; from there, others at 12, 6, 3 and 1 month from the end, for as long as a normal month closes at a loss, and one when the debt comes close to the limit beyond which nobody waits. Every warning says what can still be done: how much the bank lends, how much one point of tax is worth, whether the plan of the region is on the desk. The recovery plan (once every fifteen years, not in scenarios) replaces the red and the old loans with a single one at 3% over thirty years, and costs approval. The council is not dissolved while a normal month closes with something left, unless the debt goes past that limit: whoever is climbing back has the time to do it.

### Long games

`scripts/long_games.mjs` plays from 1908 to 2150 with an automatic mayor. The cities that failed had precise causes: blocks full of people pulled down to make room for services and workshops, shops that vanished and never opened again, roads and power lines cut by a flood and never repaired, power stations bought far beyond the need, no loan in the months in the red. The automatic mayor keeps shops and workshops each above a tenth of the city's blocks, mends the networks after every misfortune and puts aside the money for the old power stations. After 2040 proposals arrive that did not exist before, each with a price on both sides. Very large funds become a question in their turn: the citizens ask for part of it back, a neighbour asks for a hand and then grows.

A quarter on the water reaches the nearest road within three tiles by a footbridge: those who live there go to work like everybody else. A bridge that passes beside it does not count. If the road is missing, the map says so.

## 7. The colours of the zones

Terracotta for homes, sea green for shops, violet grey for workshops, blue for the port, ochre for the airport. The dark shade always means high density. The same colours hold on the land, in the minimap, in the legend, in the icons and in the indicators. The variant for colour-blind players is a second palette, chosen by looking for the greatest distance between the pairs in the three forms of colour blindness.

## 8. Trades, rules, troubles

- **Nine trades** of the gulf: canneries, looms, kilns, foundries, soapworks, shipyards, machine shops, instruments, seaweed (*conserve, telai, fornaci, fonderie, saponi, cantieri, officine, strumenti, alghe*). Each has a curve of demand over the years, an education it asks for, a smoke of its own and sometimes a need (the port, a living sea).
- **The ordinances** are measures of a Mediterranean town: street doorkeepers, books by boat, tie rods in the walls, shutters and insulation, a closed season for fishing, starry nights.
- **The disasters** are those of a gulf: among them the ship adrift, which can be towed; the bloom of jellyfish, which closes the lidos; the sirocco wind. No monsters, and nothing that falls from the sky.
- **The toxic cloud** stays over the roofs for about a month: you can see where it goes, and there is time to send rescuers, who disperse it. In return it moves only a few people out each day.
- **Landfills** give warning well ahead: a piece of news at 80%, the adviser when fewer than five years are left at the present rate, and more news when they are almost full. A city left alone therefore has several years to put things right.

## 9. Cities saved before

`src/core/migrate.js` opens the saves of the first version. Buildings stay where they are, on the lot they had, even if that kind takes up a different one today. The old awards and habitats become the place of ours that comes closest in what it does. Tax rates are converted so that the accounts do not change overnight; loans keep the rate and the instalment they had. The tests use four real cities of the first version and compare their population after one year with the one they would have had then.

## 10. The table

<!-- table:start -->
| Building | In the game | Lot | Cost ƒ | Upkeep ƒ/year | MW | Staff | Capacity | Radius | Leisure | Life | From |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Coal power station | *Centrale a carbone* | 5×4 | 2,550 | 320 | 135 | 44 |  |  |  | 42 | 1900 |
| Small diesel power station | *Centralina diesel* | 3×2 | 570 | 175 | 44 | 12 |  |  |  | 26 | 1908 |
| Gas power station | *Centrale a metano* | 3×3 | 1,900 | 300 | 114 | 20 |  |  |  | 34 | 1958 |
| Waterfall turbine | *Turbina di cascata* | 1×1 | 400 | 10 | 14 | 2 |  |  |  |  | 1900 |
| Windmills | *Mulini a vento* | 2×2 | 250 | 6 | 9 | 1 |  |  |  | 28 | 1984 |
| Mirror field | *Campo di specchi* | 4×3 | 1,050 | 23 | 33 | 4 |  |  |  | 32 | 1994 |
| Nuclear power station | *Centrale nucleare* | 5×5 | 19,500 | 960 | 620 | 180 |  |  |  | 60 | 1964 |
| Tidal barrage | *Sbarramento di marea* | 4×2 | 4,150 | 75 | 76 | 10 |  |  |  | 70 | 2012 |
| Steam vents | *Soffioni* | 3×3 | 3,850 | 85 | 84 | 16 |  |  |  | 26 | 1921 |
| Chain of buoys | *Catena di boe* | 3×1 | 840 | 20 | 24 | 4 |  |  |  | 24 | 2031 |
| Fusion power station | *Centrale a fusione* | 5×4 | 33,000 | 840 | 1,800 | 150 |  |  |  | 46 | 2072 |
| Deep wells | *Pozzi profondi* | 2×2 | 7,950 | 140 | 230 | 18 |  |  |  | 55 | 2118 |
| Water pump | *Pompa idrica* | 1×1 | 75 | 6 |  | 2 |  |  |  |  | 1900 |
| Water tower | *Serbatoio pensile* | 1×1 | 130 | 4 |  | 1 |  |  |  |  | 1900 |
| Sewage works | *Depuratore* | 4×3 | 740 | 50 |  | 16 | 15,200 |  |  |  | 1928 |
| Desalination plant | *Dissalatore* | 3×2 | 850 | 100 |  | 12 |  |  |  |  | 1982 |
| Fog nets | *Reti da nebbia* | 2×1 | 170 | 5 |  | 1 |  |  |  |  | 2007 |
| Landfill | *Discarica* | 4×4 | 360 | 40 |  | 14 |  |  |  |  | 1900 |
| Recycling centre | *Centro di riciclo* | 3×2 | 930 | 90 |  | 32 |  |  |  |  | 1973 |
| Waste-to-energy plant | *Forno a recupero* | 4×3 | 3,250 | 135 | 34 | 38 |  |  |  | 38 | 1969 |
| House of reuse | *Casa del riuso* | 3×3 | 3,200 | 100 |  | 24 |  |  |  |  | 2096 |
| Police station | *Posto di polizia* | 2×2 | 280 | 85 |  | 32 |  | 12 |  |  | 1900 |
| Prison | *Penitenziario* | 5×4 | 1,200 | 155 |  | 56 |  |  |  |  | 1900 |
| Fire station | *Caserma dei pompieri* | 3×2 | 400 | 90 |  | 34 |  | 13 |  |  | 1900 |
| Hospital | *Ospedale* | 4×3 | 1,150 | 175 |  | 64 | 12,200 | 19 |  |  | 1900 |
| Neighbourhood clinic | *Ambulatorio di quartiere* | 1×1 | 95 | 26 |  | 10 | 1,900 | 8 |  |  | 1900 |
| School | *Scuola* | 3×2 | 300 | 100 |  | 38 | 4,800 | 13 |  |  | 1900 |
| University | *Università* | 5×4 | 1,200 | 220 |  | 82 | 13,500 | 30 |  |  | 1900 |
| Library | *Biblioteca* | 2×1 | 185 | 25 |  | 9 |  | 12 | 960 |  | 1900 |
| Museum | *Museo* | 3×2 | 780 | 60 |  | 20 |  | 18 | 3,720 |  | 1900 |
| Bus depot | *Rimessa degli autobus* | 3×2 | 270 | 50 |  | 18 |  | 14 |  |  | 1919 |
| Railway station | *Stazione ferroviaria* | 3×2 | 390 | 40 |  | 14 |  | 10 |  |  | 1900 |
| Metro station | *Stazione della metropolitana* | 1×1 | 240 | 23 |  | 8 |  | 8 |  |  | 1926 |
| Metro and train interchange | *Interscambio metro e treno* | 2×2 | 440 | 30 |  | 10 |  | 10 |  |  | 1938 |
| Ferry pier | *Molo dei traghetti* | 2×2 | 440 | 45 |  | 16 |  | 11 |  |  | 1900 |
| Small garden | *Giardinetto* | 1×1 | 14 | 1 |  |  |  |  | 220 |  | 1900 |
| Square with a fountain | *Piazza con fontana* | 2×2 | 110 | 6 |  |  |  |  | 1,360 |  | 1900 |
| City park | *Parco urbano* | 4×3 | 200 | 12 |  | 4 |  |  | 2,880 |  | 1900 |
| Wildlife park | *Oasi faunistica* | 5×4 | 1,550 | 110 |  | 36 |  |  | 8,600 |  | 1900 |
| Sports arena | *Arena sportiva* | 5×4 | 2,550 | 140 |  | 44 |  |  | 15,200 |  | 1900 |
| Marina | *Porticciolo* | 4×2 | 630 | 45 |  | 14 |  |  | 7,200 |  | 1900 |
| Lido | *Stabilimento balneare* | 3×1 | 125 | 17 |  | 6 |  |  | 2,100 |  | 1900 |
| Lemon steps | *Scalinata dei limoni* | 3×2 | gift | 6 |  | 2 |  |  | 2,580 |  | 1900 |
| Sea pools | *Vasche del mare* | 3×2 | gift | 21 |  | 8 |  |  | 3,840 |  | 1900 |
| Fish loggia | *Loggia del pesce* | 3×2 | gift | 85 |  | 34 |  |  | 1,260 |  | 1900 |
| Stone theatre | *Teatro di pietra* | 4×3 | gift | 30 |  | 12 |  | 24 | 5,400 |  | 1900 |
| Physic garden | *Orto dei semplici* | 3×3 | gift | 17 |  | 6 |  |  | 1,620 |  | 1900 |
| Archive of voices | *Archivio delle voci* | 2×2 | gift | 25 |  | 9 |  | 16 | 1,320 |  | 1900 |
| Mutual aid hall | *Sala del mutuo soccorso* | 2×2 | gift | 35 |  | 14 |  |  | 640 |  | 1900 |
| Overhanging lookout | *Belvedere a sbalzo* | 2×2 | gift | 5 |  | 2 |  |  | 2,240 |  | 1900 |
| Fishermen's bank | *Cassa dei pescatori* | 2×2 | gift | 30 |  | 12 |  |  |  |  | 1900 |
| Seagrass nursery | *Vivaio di posidonia* | 2×2 | gift | 18 |  | 7 |  |  | 360 |  | 1900 |
| Water wheel | *Ruota dell'acqua* | 2×2 | gift | 8 |  | 3 |  |  | 880 |  | 1900 |
| Workshop of trades | *Officina dei mestieri* | 3×2 | gift | 90 |  | 34 |  |  |  |  | 1900 |
| Battery park | *Parco di accumulatori* | 2×2 | 920 | 14 | 40 | 1 |  |  |  | 18 | 2023 |
| Offshore wind | *Vento al largo* | 3×1 | 3,700 | 80 | 96 | 14 |  |  |  | 27 | 2028 |
| Yard-built reactor | *Reattore da cantiere* | 3×3 | 7,300 | 310 | 220 | 46 |  |  |  | 60 | 2036 |
| House of heat | *Casa del calore* | 2×2 | 700 | 40 |  | 12 |  |  |  |  | 2006 |
| Hydrogen works | *Officina dell'idrogeno* | 3×2 | 1,000 | 50 |  | 10 |  |  |  |  | 2032 |
| Air sieve | *Setaccio dell'aria* | 3×3 | 2,750 | 130 |  | 22 |  |  |  |  | 2034 |
| Charging plaza | *Piazzale di ricarica* | 2×1 | 180 | 9 |  | 1 |  |  |  |  | 2017 |
| Electric bus depot | *Rimessa dei bus elettrici* | 3×2 | 580 | 55 |  | 20 |  | 14 |  |  | 2021 |
| Shared vehicle stand | *Posteggio condiviso* | 1×1 | 70 | 11 |  | 4 |  | 7 |  |  | 2011 |
| Quayside socket | *Presa di banchina* | 2×1 | 270 | 11 |  | 3 |  |  |  |  | 2014 |
| Parcel centre | *Centro pacchi* | 4×3 | 700 | 170 |  | 64 |  |  |  |  | 2010 |
| Parcel lockers | *Armadio dei pacchi* | 1×1 | 35 | 3 |  |  |  |  |  |  | 2014 |
| Drone port | *Pista dei droni* | 2×2 | 430 | 40 |  | 14 |  |  |  |  | 2029 |
| Fibre exchange | *Centrale della fibra* | 1×1 | 180 | 19 |  | 5 |  |  |  |  | 1999 |
| Neighbourhood mast | *Antenna di quartiere* | 1×1 | 105 | 7 |  | 1 |  |  |  |  | 1990 |
| Data hall | *Sala dati* | 4×3 | 2,450 | 155 |  | 34 |  |  |  |  | 2010 |
| Undersea data hall | *Sala dati sommersa* | 3×1 | 1,700 | 70 |  | 8 |  |  |  |  | 2031 |
| Control room | *Sala di regia* | 2×2 | 690 | 75 |  | 26 |  |  |  |  | 2019 |
| Start-up forge | *Fucina delle imprese* | 2×2 | 520 | 60 |  | 22 |  |  |  |  | 2001 |
| Vertical farm | *Orto a piani* | 2×2 | 940 | 85 |  | 26 |  |  |  |  | 2022 |
| Municipal yard | *Magazzino comunale* | 2×2 | 150 | 30 |  | 12 |  |  |  |  | 1900 |
| Rain basin | *Vasca di pioggia* | 2×2 | 150 | 4 |  |  |  |  | 240 |  | 1900 |
| Multi-storey car park | *Autosilo* | 2×2 | 790 | 19 |  | 4 |  |  |  |  | 1958 |
| Civil protection hall | *Sala della protezione civile* | 2×1 | 230 | 25 |  | 9 |  |  |  |  | 1960 |
| Neighbourhood house | *Casa di quartiere* | 2×2 | 175 | 10 |  | 3 |  | 12 | 640 |  | 1900 |
| Municipal courtyard homes | *Corte comunale* | 2×1 | 160 | 4 |  | 1 |  |  |  |  | 1900 |
| Municipal block | *Palazzina comunale* | 2×2 | 460 | 11 |  | 2 |  |  |  |  | 1900 |
| Large municipal block | *Caseggiato comunale* | 3×3 | 1,600 | 35 |  | 6 |  |  |  |  | 1948 |
| Nursery | *Nido* | 2×1 | 95 | 35 |  | 14 | 3,600 | 10 |  |  | 1900 |
| Home for the elderly | *Residenza per anziani* | 2×2 | 480 | 70 |  | 26 | 12,000 |  |  |  | 1900 |
| Day centre | *Centro diurno* | 1×1 | 60 | 21 |  | 8 | 4,000 |  |  |  | 1900 |
| Wayfarers' inn | *Locanda dei passi* | 2×1 | 190 | 35 |  | 14 |  |  |  |  | 1900 |
| Housing desk | *Sportello della casa* | 1×1 | 80 | 21 |  | 8 |  |  |  |  | 1900 |
| Cemetery | *Camposanto* | 4×4 | 370 | 19 |  | 6 |  |  |  |  | 1900 |
| Town hall | *Palazzo del comune* | 3×2 | 1,200 | 165 |  | 60 |  |  |  |  | 1900 |
| Covered market | *Mercato coperto* | 3×2 | 400 | 30 |  | 10 |  |  | 960 |  | 1900 |
| House of quiet | *Casa del raccoglimento* | 2×1 | 230 | 8 |  | 2 |  |  | 640 |  | 1900 |
| Courthouse | *Palazzo di giustizia* | 3×2 | 730 | 120 |  | 44 |  |  |  |  | 1900 |
| Olive press and winery | *Frantoio e cantina* | 2×2 | 220 | 35 |  | 12 |  |  |  |  | 1900 |
| Lamp boat landing | *Approdo delle lampare* | 2×1 | 130 | 14 |  | 5 |  |  |  |  | 1900 |
| Sunday pitch | *Campo della domenica* | 3×2 | 115 | 9 |  | 3 |  |  | 1,980 |  | 1900 |
| Feast meadow | *Prato delle feste* | 3×3 | 185 | 10 |  | 3 |  |  | 2,340 |  | 1900 |
| Gulf pavilion | *Padiglione del golfo* | 3×2 | 560 | 40 |  | 14 |  |  | 2,520 |  | 1900 |
| Technical institute | *Istituto tecnico* | 4×3 | 860 | 125 |  | 46 |  |  |  |  | 1900 |
| Business fund | *Fondo per le imprese* | 2×1 | 185 | 120 |  | 12 |  |  |  |  | 1958 |
| Test track | *Pista di prova* | 5×4 | 1,000 | 100 |  | 24 |  |  |  |  | 1917 |
| Computing centre | *Centro di calcolo* | 2×2 | 1,300 | 95 |  | 24 |  |  |  |  | 1963 |
| Shipwrights' slipway | *Scalo dei maestri d’ascia* | 4×2 | 980 | 100 |  | 30 |  |  |  |  | 1900 |
| Cookery school | *Scuola di cucina* | 3×2 | 650 | 95 |  | 26 |  |  |  |  | 1904 |
| Research centre | *Polo della ricerca* | 4×3 | 2,150 | 230 |  | 58 |  |  |  |  | 1950 |
| Film studios | *Teatri di posa* | 5×4 | 1,450 | 145 |  | 40 |  |  |  |  | 1916 |
| Conference centre | *Palazzo dei convegni* | 4×3 | 1,550 | 110 |  | 30 |  |  |  |  | 1954 |
| Wind and sun test field | *Campo prove del vento e del sole* | 4×3 | 1,300 | 105 |  | 26 |  |  |  |  | 1910 |

| Tool | In the game | ƒ per tile | From |
| --- | --- | --- | --- |
| Raise land | *Alza terreno* | 21 | 1900 |
| Lower land | *Abbassa terreno* | 21 | 1900 |
| Level | *Livella* | 21 | 1900 |
| Trees | *Alberi* | 2 | 1900 |
| Fresh water | *Acqua dolce* | 75 | 1900 |
| Demolish | *Demolisci* | 1 | 1900 |
| Remove zone | *Rimuovi zona* | 1 | 1900 |
| Clear all the rubble | *Sgombera tutte le macerie* | 1 | 1900 |
| Low homes | *Case basse* | 4 | 1900 |
| High homes | *Case alte* | 9 | 1900 |
| Shops | *Botteghe* | 6 | 1900 |
| Offices and stores | *Uffici e negozi* | 12 | 1900 |
| Workshops | *Officine* | 5 | 1900 |
| Factories | *Fabbriche* | 10 | 1900 |
| Port zone | *Zona portuale* | 125 | 1900 |
| Airport zone | *Zona aeroportuale* | 190 | 1900 |
| Road | *Strada* | 9 | 1900 |
| Highway | *Superstrada* | 44 | 1934 |
| Highway junction | *Svincolo* | 31 | 1934 |
| Railway | *Ferrovia* | 23 | 1900 |
| Tram | *Tram* | 18 | 1900 |
| Cycle lane | *Pista ciclabile* | 4 | 1978 |
| Tunnel | *Galleria* | 135 | 1900 |
| Metro | *Metropolitana* | 115 | 1926 |
| Power line | *Linea elettrica* | 2 | 1900 |
| Water pipes | *Tubature* | 3 | 1900 |

| Private lots | In the game | People per tile, levels 1–5 |
| --- | --- | --- |
| Low homes | *Case basse* | 7 · 11 · 15 · 20 · 26 |
| High homes | *Case alte* | 33 · 54 · 87 · 130 · 195 |
| Shops | *Botteghe* | 6 · 9 · 14 · 20 · 28 |
| Offices and stores | *Uffici e negozi* | 29 · 59 · 110 · 176 · 279 |
| Workshops | *Officine* | 8 · 11 · 15 · 19 · 24 |
| Factories | *Fabbriche* | 24 · 44 · 70 · 102 · 141 |

| Great work | Phase | In the game | ƒ | Months | Hands | Materials |
| --- | --- | --- | --- | --- | --- | --- |
| Terraced quarter, *Quartiere a gradoni* (5×4, from 1928) | Dry-stone walls and cisterns | *Muri a secco e cisterne* | 5,050 | 20 | 260 | 220 |
|  | The first terraces | *Le prime terrazze* | 5,550 | 26 | 420 | 420 |
|  | The middle terraces | *I gradoni di mezzo* | 6,550 | 26 | 420 | 460 |
|  | The crest and the rack railway | *La cresta e la cremagliera* | 10,000 | 32 | 560 | 620 |
| Tidal lagoon, *Laguna delle maree* (5×3, from 1965) | Banks and sluices | *Argini e chiuse* | 5,750 | 22 | 240 | 260 |
|  | The reed bed that filters | *Il canneto che filtra* | 6,050 | 24 | 200 | 160 |
|  | The life of the lagoon | *La vita della laguna* | 5,200 | 22 | 220 | 180 |
|  | The house of the tides | *La casa delle maree* | 7,800 | 26 | 300 | 300 |
| Saltworks of learning, *Saline del sapere* (4×4, from 1985) | The salt pans turn white again | *Le vasche tornano bianche* | 5,300 | 18 | 180 | 140 |
|  | Classrooms in the warehouses | *Aule nei magazzini* | 5,450 | 26 | 300 | 300 |
|  | A trade for the saltworks | *Un mestiere per la salina* | 7,150 | 24 | 300 | 320 |
|  | The hall of light | *La sala della luce* | 9,250 | 28 | 380 | 380 |
| Floating quarter, *Quartiere galleggiante* (5×4, from 2005) | The mother rafts | *Le zattere madri* | 7,750 | 22 | 320 | 420 |
|  | The moored homes | *Le case ormeggiate* | 7,300 | 26 | 420 | 480 |
|  | Beside the homes | *Accanto alle case* | 8,100 | 24 | 400 | 460 |
|  | The avenues of water | *I viali d'acqua* | 12,500 | 32 | 580 | 640 |
<!-- table:end -->
