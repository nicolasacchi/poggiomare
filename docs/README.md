# The documents of Poggiomare

The game is played in Italian; its documents are in English, except the [Italian README](../README.it.md). Some files keep an Italian name: the table gives each one an English title.

If you only want to play, the [README](../README.md) is enough: everything else you need is in the **Manuale** (Handbook, key `H`) inside the game.

| Who you are | Start from |
|---|---|
| You play | [README](../README.md), then [The city of today](MODERN.md) if you want the numbers |
| You run a server | [The server](SERVER.md) |
| You write a program that plays, or use a language model | [Governing from a program](llm.md), then [The commands](API.md) |
| You change the game | [The specification](../SPEC.md), [Where the numbers come from](../DESIGN.md), then the contract of the part you touch |

## For players

| Document | English title | What it is for |
|---|---|---|
| [README.md](../README.md) | Poggiomare | how to start the game, the first steps, the controls, what there is to do |
| [README.it.md](../README.it.md) | Poggiomare, in Italian | the same page in the language of the game |
| [MODERN.md](MODERN.md) | The city of today | rules and numbers of electric cars, the 24-hour grid, data halls, rents, carbon and heat. Also for those who change them |

## For those who run a server

| Document | English title | What it is for |
|---|---|---|
| [SERVER.md](SERVER.md) | The server | playing at home and with others, installing behind a proxy with a login, updating, backups, how much memory a wide land takes, what is on the disk |
| [llm.md, last section](llm.md#reaching-the-server) | Reaching the server | how a program reaches the server from another computer, without publishing its door |

## For those who write a program that plays

| Document | English title | What it is for |
|---|---|---|
| [llm.md](llm.md) | Governing Poggiomare from a program | the guide to the game for a language model, a brief for every department, a simple loop, the challenge of the month between several models |
| [API.md](API.md) | Governing the city from a program: the commands | command line, HTTP, MCP, keys, answers and errors, and the card of every command |

## For those who change the game

| Document | English title | What it is for |
|---|---|---|
| [SPEC.md](../SPEC.md) | The specification | common rules, what the game must do, which part owns which files. To be read first |
| [DESIGN.md](../DESIGN.md) | Where the numbers come from | why prices, merits, great works, eras and difficulty are what they are; the table of the catalogue |
| [COMUNE.md](COMUNE.md) | One city, many hands | the contract of the city on the server: departments, proposals, keys, the protocol between page and server, the disk ("comune" is the town hall) |
| [RETE.md](RETE.md) | The gulf | the contract of the cities linked together: plots, contracts, the ledger, what a city may give ("rete" is the network) |
| [TERRA.md](TERRA.md) | The land that grows | how the map widens as the city is built, and what a wide land costs ("terra" is the land) |
| [VITA.md](VITA.md) | The life of the city, first group | districts, old town, elections, lines, challenge of the month, film, going down to the street ("vita" is life) |
| [VITA2.md](VITA2.md) | The life of the city, second group | the common ground of the six systems below: the desk, the switches, the hooks |

The six systems of the second group have a document each, in [`vita/`](vita). They were written as designs, before the code: the last word is in the section on what was built, and in the code.

| Document | English title | What it is for |
|---|---|---|
| [vita/INSIEME.md](vita/INSIEME.md) | The six systems together | how they share the desk, the money, the month and the windows. Where it disagrees with one of the others, this one wins ("insieme" is together) |
| [vita/E-usura.md](vita/E-usura.md) | E. The city that wears out | streets, pipes, sewers, bridges and public buildings grow old; upkeep |
| [vita/F-tempi.md](vita/F-tempi.md) | F. Changing times | seasons of business, epidemics, drought, snow, fires in the woods, civil protection |
| [vita/G-margini.md](vita/G-margini.md) | G. Margins: homes and care | who loses their home, municipal homes, nurseries, the elderly, the cemetery |
| [vita/H-legalita.md](vita/H-legalita.md) | H. Legality: rules and controls | tenders, houses without a licence, blackmail of the shops, favours |
| [vita/I-campagna.md](vita/I-campagna.md) | I. Countryside and feasts | fields, fishing, the food of the city, feasts, the team, great events |
| [vita/J-vocazioni.md](vita/J-vocazioni.md) | J. Vocations | the eight trades a city can become known for |
