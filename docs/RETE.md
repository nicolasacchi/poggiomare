# The gulf: contract between the parts

Several mayors, each with their own city, in a common gulf. Neighbouring cities take the place of the neighbours the game invents.
A city outside every gulf plays as before, with the invented neighbours.

## Decisions
1. **Everything runs on the server**: the cities, the gulf and the accounts between them. The pages look and ask. How a city on the server is made is written in [COMUNE.md](COMUNE.md).
2. **Every city has its own calendar.** A sleeping city neither earns nor pays: it finds everything when it opens. Contracts count the months of each.
3. **Money between cities goes through a ledger** written on the disk before the answer. A sum goes out once and comes in once, even if the process dies halfway.
4. **A link counts if it arrives from both sides**: street, railway, power line or pipe must touch the border in both cities.
5. **One enters by invitation.** Whoever is not invited does not even know that the gulf is there: they get a 404.

## The gulf
A grid of plots `w`×`h`, from 2×2 to 6×6. Side N = y-1, E = x+1, S = y+1, W = x-1. A plot that is free or outside the grid keeps the invented neighbour. A mayor may have up to four cities in the same gulf; a city stays in one gulf only (`elsewhere`). The cities of the scenarios, those of a challenge of the month and those with unlimited funds are left out.
**Which gulf a city lives in is written only in the file of the gulf**, so the two things cannot contradict each other.
All the cities of a gulf stay in the same engine (a *worker*). One that comes in from another engine is saved, moves and starts again with its lines open.
A city that arrived from a file has the mark `brought`: in the rankings one reads «portata da fuori» ("brought from outside").

**Photographs.** The server takes them every month of the city's calendar, and at once when a disaster begins or ends or the mandate ends: name, inhabitants, year, approval, work, surpluses, links, crews, emergency, contracts it cannot honour. Never the funds.
**Visits.** Whoever has a city in the gulf can open those of the others: it is the usual line of the city, with the role of visitor, and carries only the permitted fields. If the mayor is there, you see the city change.

## Who does what
- **`src/net/protocol.js`** (pure): all the rules. `applyOp(region, op, who, now, opId?) -> {ok, region, events, error}` never changes what it receives; `who.city` limits who acts to that city. `applySnap` for the photographs, `readUpTo` for the lines that have been read, `setOwner` when a city changes mayor, `viewFor(region, whoId)` is the only form in which the gulf leaves the server.
- **`src/core/region.js`** (pure): the gulf inside a game. `followRegion(game, city, view, pasts)` brings the city to the present situation, `takeEntries` records the new lines, `snapshotOf` takes the photograph, `lastRead` says how far it has read.
- **`server/gulf.mjs`**: the open gulfs, one file each, writes in a queue, invitations, HTTP addresses. **`server/disk.mjs`**: the data folder.
- **`src/api/region.js`**: the `region_*` commands, the same for the page, the departments and the programs. `concernOf(region, name, input)` says which goods or which crew an action is about, reading it from the contract that is on the server: it is used to decide which department may do it.
- **`src/ui/region/`**: the window «Il golfo» (The gulf).

## How one acts
What a city does is a **command of the city**, on its own line: `region_offer`, `region_answer`, `region_give`, `region_aid`, `region_work`, `region_say`; `region` reads. The server checks role, permissions and the **real funds**, then asks the gulf. The line of the ledger reaches the city before the answer. While the request is on its way the calendar of that city waits.
Entering, leaving and running the gulf are HTTP requests, all under `region/`. Writes want `content-type: application/json` and the origin of our page. Errors are `{error:{code,text}}`.

| Address | |
|---|---|
| `GET gulfs` | `{gulfs:[{id,name,w,h,cities,mayors,online,founder,mine,seats}], limits}`. `mine`: the cities I am the mayor of; `seats`: those I have a seat in |
| `GET gulf/<id>?at=…` | `{at, gulf, online, events, invites?, guests?}`. With the last `at` received the answer waits for a change, 25 seconds at most, then says `{at, same:true}`. Only whoever opened the gulf sees the invitations and the guests |
| `POST gulf` `{name,w,h,op}` | opens a gulf → `{id}`. The same `op` gives the same gulf |
| `POST gulf/accept` `{code}` | accepts an invitation → `{id,name}` |
| `POST gulf/<id>/invite` `{}` | `{code,until}`: good for one person and one week. The address to send is `#golfo=CODICE` (`CODICE` is the code) |
| `POST gulf/<id>/uninvite` `{person}` or `{}` | removes one guest, or all the invitations still waiting |
| `POST gulf/<id>/join` `{city,x,y}` | one of my cities takes a plot |
| `POST gulf/<id>/leave` `{city}` | leaves it: the contracts end without a penalty |
| `POST gulf/<id>/free` `{city}` | whoever opened the gulf frees a plot after 60 days of silence |
| `POST gulf/<id>/rename` `{name}`, `close` `{sure:true}` | only whoever opened it. When it closes, what was paid for works not finished is given back |

With `rate`, `disk` and `busy` nothing has happened: you can try again.

## Contracts and calendars
Power, water and waste. The amount does not go beyond the surplus of whoever sells, nor beyond 1.2 times the demand of whoever buys (60 at least); the price has a ceiling.
Every city writes the instalments in its own books, in its own months. The contract ends when **both** have completed the term; whoever is ahead goes on, free to cancel without a penalty. If the seller runs short, the supply stops and nobody pays. After three months of default the contract falls and whoever defaulted pays the other: 75% of the yearly price if they were selling, 15% if they were buying and cut the link.
Contracts already signed with the invented neighbour last until they expire even if a real city arrives.

## The ledger
Every city has a ledger: lines numbered `n` with the running total `sum`. Gifts, penalties, shares of the works, refunds and rescue crews end up there. The save of a city remembers, for every ledger, the `n` and `sum` it has reached; a line is worth its `sum` minus the one already known. This is why a line that is repeated, late or found again by an older save counts only once, and why old lines can be summed up in their total.
This always holds: sum of the ledgers + shares paid into the works + money gone out of the gulf (`closed`) = 0. The server checks it when it starts.

**A city gives only what it has earned in the gulf.** Without this rule money could be doubled: give away the funds, leave, come back with a copy of the same city (or with one just founded) and give again. It holds for all cities, not only for the copies: so there is no need to recognise them.
- For the first **six months of its calendar** a city does not give and does not pay into the shared works (`too_new`). It may receive, trade and send crews.
- Afterwards it may give at most the sum of the monthly balances closed since it came in, plus what it has received from the others, minus what it has already given (`not_earned`).
- The count starts from zero at every entry. The city keeps it (`state.region.stay`) and it arrives with the photograph; the gulf compares it with the ledger (`entry`: the total at the moment of entry).
- A penalty is paid whole, but whoever receives it gets only the part the other city could have given; the rest goes out of the gulf and into `closed`.
- `NEWCOMER` in `protocol.js` has the two numbers. `viewFor` tells every mayor only the accounts of their own cities, in `give: {max, wait}`.

- **The process dies**: the gulf on the disk is ahead of the city, never the other way round. When it opens again the city reads the lines it is missing.
- **An old version is opened again**: a city that lives in the gulf stays as it is, and the version becomes a separate copy, outside the gulf. If the city has already left the gulf, the old version goes back to its place and settles at once the lines it did not know.
- **The gulf starts again from its backup copy**: the numbering jumps ahead, so every city records the difference instead of skipping it.

Cases that stay uncovered:
- the gulf remembers the ledgers of the last 48 cities that left, and the file of a closed gulf is removed when all of them have read: after that, a version older than the exit can no longer settle;
- a penalty can send a city into the red if its funds have emptied in the meantime;
- the instalments of the contracts do not have the limit of the gifts: real goods are paid for, at a price with a ceiling, but two cities of the same mayor can still move a little money this way;
- if the gulf does not answer within 20 seconds the command says so (`waiting`): the effect may still arrive, and `region` shows it.

## Safety
- Identity never comes from a message: the proxy gives it, or at home the cookie. How it is set up is in [SERVER.md](SERVER.md).
- `viewFor` takes out identifiers, ledgers and operations of others. Names, messages and notes are written by other people: they are always shown as text, and for language models they are data, not instructions.
- In the logs there are no tokens, secrets, invitations or messages.

## The line of the page
The window keeps a single request waiting, and only while it is needed. If the server is silent it tries again by itself after 1, 2, 5, 10 and then 20 seconds; if the login has expired it says so and waits. A page of an old version gets the closing code 4003: it has to be reloaded.
