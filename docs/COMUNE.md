# One city, many hands: contract of the city on the server

> Every city lives on the server. Several people may run one, each with departments; a department may be entrusted to a program or a language model. The land that grows is in docs/TERRA.md.

## 2.0 Principles

1. Every city lives and is simulated on the server. The browser draws, previews and sends commands.
2. Playing alone is a shared city in which one person holds every department.
3. Nothing a client says about itself is believed: not identity, department, price, date or result.
4. Whatever is unknown, or cannot be checked, is refused.
5. The simulation (`src/core`) does not know who gives orders.

**Words**
- *Mayor*: the owner of the city.
- *Member*: a person with at least one department.
- *Visitor*: a person who may only look.
- *Agent*: a program with a key.
- *Seat*: a department held by somebody.

## 2.1 Modes

| | At home | Behind a login proxy |
|---|---|---|
| Start | `npm start` (builds if needed, opens the page) | container |
| Identity | invitation and name, then an `HttpOnly` cookie | `Remote-User` and `Remote-Name`, only with the proxy secret |
| Listens on | 127.0.0.1; `--lan` for the house | inside the proxy network only |

- At home, without `--lan`, the opened address carries a one-time code after `#`. The page trades it for the cookie, so a person alone never types an invitation.
- There is no mode without a server.

## 2.2 Processes

- **Main thread:** HTTP, WebSocket, identity, disk. It never opens a save.
- **City workers** (default 2, each with `resourceLimits`): every city belongs to one worker. All cities of a gulf share one.
- **Import worker:** one per import, 512 MB, stopped after 20 s.
- **Turns:** cities take turns of 4 ms. A worker reads its messages at least every 8 ms, except during a single command.
- **Watchdog:** a worker writes the number of the running city in shared memory. After 15 s without a sign of life the main thread stops it, restarts it and reopens the others. A city that brings a worker down twice in 10 minutes is quarantined: it can be exported and restored, not opened.
- **Too much work:** all calendars slow down and the backlog is dropped. The bar says «Il server è carico: il tempo scorre al 60%».

## 2.3 Life of a city

`asleep → loading → awake → (10 minutes with nobody) → saved → asleep`

- **States:** `privata` (default), `invitati`, `visitabile` (whoever may enter the server can look).
- **Invitation:** one-use link, 128 random bits, valid 7 days, tied to the identity that accepts it. It grants membership, not a department.
- **Closing to guests:** cuts their lines at once and suspends their keys. What they built stays.
- **Handover:** the mayor may pass the city on; the other must accept. Sending that person out, or closing the city, withdraws the offer. Money that the mayor of before took in secret stays theirs: the new one does not read of it, and if it comes out pays half (`legality.hand`).
- **Scenarios:** same life. They stay out of the gulf, as do cities without spending limits.

## 2.4 Clock

- One calendar per city, speeds 0 to 3. **Only the mayor sets the speed.** Anybody holding a seat may pause.
- A pause ends when its author or the mayor lifts it, or when its author leaves. The bar says who asked for it.
- **Present** means: a visible page that sent `seen` within the last 3 seconds. A hidden page is absent. Visitors and agents never count.
- With nobody present the calendar stops. A dropped line therefore costs at most about 3 seconds (67 days at speed 3).
- **Alone for a while** (owner's decision; paused by default). The mayor chooses: *in pausa*; *per un tempo stabilito*, a number of days or years of the city's calendar; *finché non la fermo*. The mayor also chooses the speed, up to the ceiling set by whoever runs the server (default 1). When the term ends the city stops.
  - **Emergency brake**, on by default, the mayor may switch it off: it stops on a disaster, a choice to make, accounts about to go red. The end of a scenario or of a mandate always stops it.
  - **On return** whoever enters sees what happened: days passed, money, what each department and program did, why it stopped.
  - Under load, cities nobody watches slow down first.
- An agent's `advance` uses those same days when nobody is present. When people are present, an agent cannot touch the clock. A key made by the mayor may always ask for them when nobody is there; a key of anybody else only as far as the mayor lets the city run alone, and its days are taken from that term.
- **Moved from the page to the server:** speed at most 1 when a disaster starts; stop at the end of a scenario or mandate; stop for the January budget when it is not automatic.

## 2.5 Departments

| Id | Name | Tools | Ordinances | Funds, goods, offers, commands |
|---|---|---|---|---|
| `piano` | Urbanistica | `z_rl z_rh z_cl z_ch z_il z_ih z_port z_air dezone raise lower level b_m_startup b_m_vertical` | `sportello affitto_calmo chiavi_residenti case_comune casa_ufficio` | offers `employer nightshift` |
| `strade` | Trasporti | `road highway ramp rail tram bike tunnel metro`; `b_t_` `bus rail metro junction ferry`; `b_m_` `charge ebus mobility shore logistics locker droneport` | `passo_uomo orari_sfalsati biglietto_unico merci_alba aria_quieta bonus_spina ricarica_notte consegne_piedi navette_sole` | fund `transport` |
| `energia` | Energia e reti | `wire`; `b_pp_` `coal oil gas hydro wind solar nuclear tidal geo wave fusion deep offshore smr`; `b_m_` `battery heat hydrogen capture exchange mast datacenter datasea control` | `persiane tetti_vivi tetti_lucenti addio_caldaie conto_carbonio calore_reso scudo_rete` | goods `power` |
| `acqua` | Acqua e rifiuti | `pipe`; `b_w_` `pump tower treat desal fog`; `b_g_` `landfill recycle incin reuse` | `vuoto_rendere acqua_piovana` | goods `water waste` |
| `servizi` | Servizi e soccorso | `b_s_` `hospital clinic school college library museum police prison fire`; `dispatch_police dispatch_fire dispatch_medic rubble` | `mense infermiere libri_barca banchi_sera bottega_scuola nonni_vicini portinaie cisterne secchi_campane tiranti` | funds `health school college culture police fire`; offers `elders memory warehouse eyes`; commands `dispatch region_aid` |
| `verde` | Verde, mare e svago | `tree water`; `b_p_` `garden plaza big zoo arena marina beach` | `camini notte_stellata viali_ombra fermo_pesca cartoline festa_lampare` | fund `parks`; offers `park film regatta shore forest` |
| `sindaco` | Sindaco e conti | `b_hw_` `scalinata vasche loggia teatro orto voci soccorso belvedere cassa vivaio ruota officina`; `b_gw_` `gradoni laguna saline deriva` | `canone_banchi case_vuote diritto_approdo affissioni` | offers `gulf rescue rebate`; commands `set_tax take_loan repay_loan choose_honour choose_work set_work_pace trigger_disaster set_option region_give region_work region_say` |

**Rules by parameter**
- `build` and `batch`: by tool. `set_funding`: by fund. `set_ordinance`: by ordinance.
- `answer_offer`: by kind. A petition for a building goes to who builds it, a contract to who handles the goods.
- `sign_deal`, `cancel_deal`, `region_offer`, `region_answer`: by goods. An answer to a gulf contract finds the goods **in the contract on the server**, never in the message.

**For every seat:** all reads, `preview`, `note`, `undo` of one's own works, `sign`, `bulldoze` (section 2.6).
**Mayor only, whatever the seats:** speed, ceilings, seats, invitations, versions, export, closing, deletion, gulf membership, `land`.
**Removed** (stage 5, done): `focus overlay screenshot`. `new_game start_scenario load save saves` become requests outside a city (section 2.10).

**Who holds what at the start**

| People | Seats |
|---|---|
| 1 | all |
| 2 | sindaco+piano+servizi+verde / strade+energia+acqua |
| 3 | sindaco+servizi / piano+verde / strade+energia+acqua |
| 4 | sindaco+servizi / piano+verde / strade / energia+acqua |
| 5 | sindaco+servizi / piano / strade / energia+acqua / verde |
| 6 | sindaco+servizi / piano / strade / energia / acqua / verde |

- A department nobody holds belongs to the mayor. The mayor may reassign any of them at any time.
- A test compares the table with the real catalogue. It fails on a hole, a double or an unknown name.

## 2.6 The gate

One function, `authorize(actor, name, input)`, called in the worker **in the same turn that executes the command**. For `batch`, it runs for each job at the moment that job runs.

1. The actor belongs to the city and the line belongs to the actor.
2. The command exists (`Object.hasOwn`) and the input passes its schema. Unknown fields are refused; there is no `department` or `as` field. What is nested too deep, or uses a reserved name, is refused with 400 before it reaches the worker.
3. The work is within the limits (section 2.13).
4. The department comes from the table. No answer means refusal.
5. The plan is computed. If it fails, the game's reason is given and nothing else happens.
6. **What the plan takes away is counted for every tool**, not only the bulldozer:
   - buildings, ways, wires, pipes or metro of another department → proposal to that department. Exception: a wire replaced by a building.
   - zoned empty land, by anybody but `piano` → 8 tiles free per department **per game month**, then a proposal to `piano`. Pipes, metro, tunnels and wires do not erase zoning.
   - woods and rubble belong to nobody.
7. A sign may be changed or removed by its author or the mayor.
8. The ceiling of the department, and of the key.
9. For agents: the mode of the key.
10. Execution. The log line is written with actor, department, cost and reason.

A refusal always says who can help: «Le strade le traccia Trasporti. Vuoi proporla?»

**Undo:** each person undoes only his own latest step, up to 20 steps and 30 days, if nothing changed there since. The list is not saved: it empties when the city goes to sleep.

## 2.7 Proposals

`{ id, from, to, needs, command, input, cost, yearly, text, why, state, day }`; `needs` lists all the departments that must agree when the thing touches more than one, and `to` is the one that pays.

- **Born from** an action that belongs to another department, an action that needs consent, or an agent in «Solo proposte».
- The asker draws the real thing (the wire, the road). The other department sees it on the map with its price and answers **Va bene**, **Rifiuta**, or changes it by building something else.
- On a yes the server plans again. If the price rose by more than 2% + ƒ 5, or the meaning changed, the proposal returns to waiting with the new figures.
- It is carried out in the name of the asker with the consent of the approver, who must still hold the seat at that moment. It counts against the approver's ceiling.
- **Dangerous commands** (`trigger_disaster`, `set_option` for disasters and replacement, `take_loan` by an agent, and an answer of the desk that takes a loan) always wait for a person.
- At most 12 waiting per asker and 40 per city. They expire after 60 game days, or when the city sleeps. When a city only moves (it enters a gulf, its worker changes) they go along, and so do the pauses. A number is never used twice, not even after a sleep or a crash.

## 2.8 Money

- One till, as today. The economy does not change.
- Every department shows what it spent this month and what it added to the yearly bill.
- The mayor may set a monthly ceiling per department; none by default.
- **Ceiling count:** price now, plus one twelfth of the added yearly cost for every month it lasts. Entries are plain numbers `{step, cost, yearly}`, saved with the city's record. Only undoing the step removes one, for the part of the price that the undo gives back.

## 2.9 Protocol of the page

`region/ws`, subprotocol `poggiomare.city.v1`, JSON text. The server compresses each message once for all listeners (permessage-deflate, no context). Compressed input is opened with a ceiling of 64 KB. A client that does not offer compression gets plain text.

**To the server**

| Message | Fields |
|---|---|
| `hello` | `v, city, tab, epoch?, since?` — first message, within 10 s |
| `cmd` | `n, name, input, why?` |
| `ask` | `n, q, …`: `tile council quote person diagnosis honours works digest` |
| `seen` | `rev` — every second while visible |
| `away` | — when the page is hidden |
| `clock` | `speed` or `pause` |
| `watch` | `layers` — the data maps open now |
| `look` | `x, y` — at most once a second, never saved |

**To the page**

| Message | Fields |
|---|---|
| `city` | `rev, epoch, land {x0,y0,w,h}, grows, sea, layers, buildings, state, signs, you, people` |
| `same` | `rev, epoch, you` — answer to a `hello` that can be continued; the page sends nothing else before `city` or `same` |
| `f` | `rev, day, L, a, c, r, S, signs, e` — changes only |
| `m` | `layer, d` — a data map, only to who watches it |
| `done` | `n, ok, data or error, rev, undo?, pending?` |
| `answer` | `n, …` |
| `people` | seats, presence, clock, pauses |
| `props`, `log` | proposals and log lines that changed |
| `land` | `epoch, land, grows, …` — a frame in which the land has grown |
| `load` | `pace` |

- **Rhythm:** 4 frames a second, one 20 ms after a command, none when nothing changed. Power, water, traffic, density, pollution, hazard timers and all buildings every 2 s, because the renderer always needs them.
- **Exact shapes** are in the comments of `src/net/city-protocol.js`. The layer of building numbers is never sent: the page derives it from the buildings.
- **Two streams.** Members get everything but what a shape calls `dark`. Visitors get a stream built from a **list of allowed fields**, never by removing forbidden ones, and never receive funds, loans, budget, offers, proposals, log or gulf books. Of the persons of the city they get the names, not the ids.
- **`epoch`** is random at every loading and changes when the land grows. Layer changes refer to the rectangle of their epoch.
- **Coming back:** the server keeps 120 frames. If `since` is too old or `epoch` is not one of this waking, it sends the whole city. An `epoch` from before the land grew is good too: `same` repeats it, and the missed `land` frames bring the page to the present one.
- **Repeats:** results are kept by `tab` and `n`, the last 200. With the same epoch the page resends what had no answer. With another epoch it does not, and says «Gli ultimi lavori potrebbero non essere arrivati».
- **After a crash of the engine** nobody waits for ever. The main thread knows what each line has asked and not been answered: a command gets `done` with the code `unsure` («non so se questo lavoro è stato fatto»), a question gets «chiedilo di nuovo», a program and MCP get the same words as an error. The page receives the whole city as it now is, and a notice says how many minutes may be lost. What the page had put on (a data map, the place it looks at) is asked again by the server.
- **Slow line:** above 256 KB waiting, frames stop. When it empties, one whole picture is sent. After 30 s stuck the line closes with 1013.
- **Coordinates** are always those seen from outside. They may be negative once land grows north or west.
- **Close codes:** 1001 restart, 1008 misuse, 1013 slow, 4001 identity to renew, 4002 too many lines, 4003 reload the page, 4004 no longer admitted.

## 2.10 HTTP of the page

All dynamic addresses stay under `region/`: installed service workers already refuse to store that path. Every write needs a matching `Origin` and a content type a form cannot send.

| Address | |
|---|---|
| `GET region/me`, `GET region/cities` | who I am (and `programs: { port }` when the door for programs is open, so that the keys panel can show the address); my cities, invitations, places I may visit |
| `POST region/city` | new city or scenario, same options as `new_game`, plus `systems`: which parts of the life of the city are on (`wear`, `times`, `margins`, `legality`, `country`, `vocation`). Without it none is, and only the owner can switch them on later, from the page |
| `POST region/city/import` | gzip of a save |
| `GET region/city/<id>/export` | mayor only, same format as today, without seats or keys |
| `POST region/city/<id>/<action>` | `invite accept seats ceiling alone open close handover versions restore delete keys` |

A city that exists but is not yours answers exactly like one that does not exist.

## 2.11 Keys and access for programs

**Listener.** `AGENT_PORT`, off by default. It serves only `/api/`, in the shape of `docs/API.md` (`POST /api/commands/<name>`, `GET /api/commands`, `GET /api/events`), so CLI and MCP change little. There:
- `Remote-User`, `Remote-Name`, `X-Region-Proxy` and cookies are **never read**, and any request with an `Origin` is refused;
- no key, login, creation, import, export or administration exists;
- every wrong, expired or revoked key gets the same 401.

**Key.** `pgm_` plus 128 random bits, shown once, stored as a SHA-256 hash.
- It holds the city, departments, issuer, mode, ceiling and expiry (30 days, at most 180).
- **Its power at each command is the intersection of the key's departments and those its issuer holds at that moment.** Removing a person disarms his keys.
- It never receives the mayor-only actions.
- Modes: `guarda`, `propone` (default), `agisce` (needs a ceiling).
- «Fermala subito» revokes it, closes its lines and withdraws its proposals. Works stay and can be undone.
- Keys are created and revoked only from the page. At most 3 per person per city.

**Command line**
```
node bin/poggiomare.mjs status --server http://127.0.0.1:8081
POGGIOMARE_KEY=pgm_…      # or --key-file; never on the command line
```
`mcp` stays on standard input and output, as a client of the same listener.

**At home:** the listener runs on 127.0.0.1. `npm start` offers to write a key for all departments to a file only the user can read.

**Behind a login proxy.** A login page needs a browser: a program receives a redirect and stops. Options:

| Option | Security cost |
|---|---|
| **1. Listener reachable only from the house, by VPN or by SSH tunnel (default)** | Nothing new on the internet. Excludes cloud-hosted models |
| **2. A public path `/api/` without the login, to the agents' port** | Our Node code faces the internet. A stolen key can do what its departments and ceiling allow. Needs a rate limit in the proxy too |
| 3. OAuth bearer tokens of the login service | Strongest wall; needs its OpenID provider, a registered client and the bearer scheme enabled. It identifies a client, not a department, so our key is still needed |
| 4. Basic password of the login service | Refused: a real account password inside a script |
| 5. The browser's cookie | Refused: it is the person's whole login |

For option 2: a router with an explicit priority, **without** the middleware that adds the proxy secret, and one that empties `Remote-User`, `Remote-Name` and `X-Region-Proxy`. Traefik documents that an empty value removes a header.

**Working well with a model**
- `status` for a key is a short department briefing: figures, spending, up to 3 problems, proposals to answer.
- What people write reaches a program only inside `said`. A single word of at most 20 letters (a name) inside a sentence of the game stays where it is: it cannot be an instruction, and a key called «acqua» would otherwise claim every sentence about water.
- `problems` and `sites` are computed at most once per game month per area. On land larger than 128x128 they need a window of at most 128x128.
- Waiting: `GET /api/events`, or `changes` with a cursor.
- A key in `agisce` must send `why`.

**Text written by others is never an instruction**
- Names of cities, people and signs, notes, messages and `why` reach a program only inside `said: {by, text}`: one line, 240 characters, no control or direction characters.
- The guide says that `said` is what others say. That helps but does not protect.
- **The protection is the gate.** A fully deceived model can waste its own ceiling in its own departments, and nothing else.

## 2.12 Disk

```
server.json                    server key, invitation, home identities
cities/<id>/meta.json          owner, members, seats, ceilings and counts, key hashes, alone-days, versions, current
cities/<id>/v-<n>.json.gz      a whole save, never rewritten
gulfs/<id>.json                map, contracts, works, messages, invitations, ledger; the only place that says which gulf a city lives in
```

- **When:** 60 s after a person or agent changed something, otherwise every 5 minutes while time runs, on falling asleep, on SIGTERM. Always between two days. One file at a time, from the main thread.
- **Closing:** nothing that has been answered may be missing from the save. Whoever comes while a city is falling asleep keeps it awake. When a city people play in has to close (it moves to the worker of its gulf, it goes back to a version), what had arrived is carried out and answered first; what comes later waits until the city is open again.
- **Order:** the version, then `meta.json` naming it. A crash leaves the previous one valid and loses at most about 60 s.
- **Versions:** last 3 automatic, one a day for 7 days, 10 with a name.
- **Restoring** brings back the city, never seats, ceilings or keys. A gulf city is restored as a **separate copy outside the gulf**.
- **SIGTERM:** stop the clocks, save everything, exit. The process allows itself 50 s and the container 60 s.
- **New version of the rules:** saves are converted when opened. The save from before the conversion is kept as a named version. Pages receive 4003.
- **Backup:** copying the folder is enough. A copy on another machine is part of the installation, not an extra.
- If the disk refuses writes, cities go on for 10 minutes with a visible warning, then stop their calendars.

## 2.13 Limits

| What | Limit |
|---|---|
| Processor | each actor earns 100 ms of worker time a second, up to 1 s; every command and read is charged its real time; below zero the answer is `busy` with a wait |
| Commands | 20 a second, burst 60; 64 KB each |
| Brush stroke | path length x brush area at most 60,000 tiles; 20,000 for `raise` and `lower` |
| Rectangle | 16,384 tiles; `level` 2,304 |
| `batch` | 200 jobs, run in turns of 4 ms |
| Lines | 4 per person per city, 300 in all |
| Cities | 20 per person, 4 awake per person, 40 awake in all (adjust after measuring) |
| Land | chosen at start with `--land`: 1024x1024 by default, at most 8192x8192 (measured: docs/TERRA.md, sections 18 and 19) |
| Import | 20 MB compressed, 64 MB opened (96 and 500 where the land may be wider than 2048), 3 a minute, one at a time; at most 1 MB of accounts and 600 bytes per building (plus 1 MB), since the accounts go to every page |
| Wrong keys | 10 a minute per address |
| Container | 2 GB, `pids_limit` 128; higher CPU weight, no quota |

Awake cities are never put to sleep to make room; the next one is refused with an explanation.

## 2.14 Gulf

- Rules stay in `src/net/protocol.js`, now called inside the server. Photographs of cities are taken by the server, not sent.
- **Contracts:** each city books them in its own months, up to the agreed term, as today. A sleeping city earns and pays nothing until it wakes.
- **Gifts, penalties, shares of common works:** lines of a ledger in the gulf's file, written before the answer. Each city remembers the last line it has read and reads the rest when it wakes or takes its turn.
- The server knows the real funds: nobody can give what he does not have.
- **A city gives only what it has earned in the gulf**, and nothing in its first six months there: otherwise a copy of a city could give the same money again. See [The ledger](RETE.md#the-ledger).
- Only the mayor of a city acts for it, except contracts (by goods) and rescue crews (`servizi`).
- An imported city carries the mark «portata da fuori» in the standings.
- One enters by invitation only. Whoever has a city in a gulf is a visitor of all the others in it, even when they are «privata»: joining says so.

## 2.15 Client

- `RemoteGame` offers `world`, `state`, `on()`, `preview()`, `toolLock()` like `Game`, plus `do(name, input)` and `ask(q)`, which return promises.
- **Rule for interface code:** reading `game.world` and `game.state` is unchanged. Every change is `await game.do(...)`. `game.sim` does not exist: a field of `state`, or an `ask`.
- Previews run in the page with `planCommand`. After confirming, tiles show **in arrivo** until the frame comes. The change is never applied in advance.
- **Line down:** the map stays and can be explored, tools are off, the bar says «Linea caduta: il calendario aspetta. Riprovo.» Unanswered commands leave again on return, with the same number.
- The browser keeps only settings, the point of view per city, and old cities not yet brought over.

## 2.16 Interface

- **Title:** «Le tue città» (from the server), «Nuova città», «Scenari», «Inviti», «Il golfo».
- **Alone,** nothing about departments is visible except «Invita qualcuno» in the menu.
- **In company, always visible:** own department, money spent this month, number of proposals waiting, who is present, who paused.
- **Tool drawers:** own ones open, the others folded under «Degli altri». Using one of those tools files a proposal.
- **Council window:** «Chi si occupa di che cosa», «Proposte», «Registro» (actions and messages in one list, with a mark for programs).
- **Keys:** «Affida un settore a un programma», «La vedi solo adesso», «Fermala subito».
- **On the map:** a name for each person and a marker for each proposal, in the department's colour and with its icon (never colour alone).
- Everything works at 390 px wide, with texts at 200% and by keyboard.

## 2.17 Acceptance tests

**Stream**
1. After 360 days with commands, disasters and a great work, the digests of page and server are equal, at 64, 96, 128 and 256.
2. Two line drops, 150 ms, 60 commands of which at least 30 accepted: equal pictures, no command executed twice.
3. A visitor's stream contains none of the reserved fields. The test walks over all keys of `state` and fails on a new one that nobody has classified.

**Gate**
4. The table is complete.
5. For each department, every command of the others is refused, also inside `batch`, also with a forged `department`.
6. 16 zoned tiles in two bites of 8: the second becomes a proposal.
7. A command whose plan fails never executes and never returns "allowed".
8. A seat removed between proposal and yes stops the execution.
9. A ceiling survives sleep, restart and restoring an old version.
10. Restoring a version does not bring back a revoked key or a removed member.

**Hostile load**
11. The 400-point, radius 8 stroke is refused in under 5 ms.
12. One actor sending the heaviest allowed commands leaves a neighbouring city above 90% of its pace.
13. A compressed message that opens to 100 MB closes the line with stable memory.
14. An import that never ends is stopped after 20 s; the cities in play do not notice.

**Keys**
15. Identity headers, cookies and the proxy secret do nothing on the agents' port.
16. A hostile sentence in a city name, sign, note and `why` appears only inside `said`.

**Life**
17. `kill -9` during play loses at most 60 s, and the gulf's accounts still balance.
18. SIGTERM with 40 awake cities saves them all within 50 s on the real server.
19. With the line cut at speed 3, the calendar advances at most 70 days.
20. Every save in `tests/fixtures`, and a real old browser store, arrive with the same digest as a local loading.

**Capacity:** the load script, run on the real server, writes its figures into `docs/SERVER.md`.

---

# 3. What stays, what goes, how things move

## 3.1 What stays in the browser

Renderer, interface, sounds, local previews, settings, point of view, the shell of the installed page, and for at least a year the code that brings old cities over.

## 3.2 What can be deleted

| Where | What | Stage |
|---|---|---|
| `src/ui/store.js` | city saves, three-copy autosave (reading them stays for the import) | 2 |
| `src/ui/app.js` | `lookOnly`, own town waiting in memory, `putAway`, page autosave, "copia non riuscita" dialogs, `game.update` in the frame loop | 2 |
| `src/ui/demos.js` | towns built in the page | 2 |
| `public/sw.js` | offline play | 2 |
| `src/net/client.js` | whole file: `Wheel`, `pack`, operation queue | 3 |
| `src/net/protocol.js` | `snap`, `visit`, `ack`, cleaning of client photographs | 3 |
| `src/core/region.js` | `owedBy`, defence against saves of others. `takeEntries`, `snapshotOf` and the `gone` mark **stay, on the server only**: without it a town that left and comes back would be paid twice | 3 |
| `server/hub.mjs`, `server/store.mjs` | uploads and storage of visits; reading and writing of the data folder is now `server/disk.mjs` | 3 |
| `src/ui/region/model.js` | `visitCopy`, replaced by the allowed-fields stream | 3 |
| `tests/net-client.test.js` | with what it tests (`tests/handover.test.js` stays: it checks the game, not the passing of cities) | 3 |
| `src/ui/remote.js`, `remote.css`, `src/api/pair.js` | pairing with an open page | 5 |
| `bin/lib/server.mjs`, `bin/lib/headless.mjs`, HTTP MCP, commands `focus overlay screenshot` | local relay and file cities | 5 |

**Concepts that disappear:** the truth in the browser, one tab at the wheel, published copies, acknowledgements, "the server does not know the funds", permissions applied by the page, playing without a network.

## 3.3 Old cities

1. At the first visit the page finds the old store and offers «Porta le tue città sul server».
2. Saves are grouped by city: the newest becomes the city. The others are offered as separate cities, because `import` founds a city and has no door for the versions of one.
3. Each goes to `import`. The page compares the digest, then marks the save as brought over. **It is never deleted.**
4. Sending the same file again changes nothing. A city that went on in an old page afterwards arrives as a separate copy.
5. Exported files use the same door.
6. Imports drop gulf books and anything about seats or keys.

**Two traps to tell players about**
- A browser store belongs to one address. Cities played at another address or port, on a static copy, or in the Safari tab of an iPhone instead of the installed icon are not visible from the new page. Open the old place and export a file.
- Browsers may clear stores that are not used. Announce the change early.

## 3.4 Installed pages

- Old service workers ask the network first for the page, so the first visit online brings the new one.
- An old tab still open finds a new protocol version in `region/me` and shows its existing «ricarica la pagina». The server must also accept the old subprotocol and close with 4003, because a refused handshake gives no reason.
- The new service worker keeps only the shell. Without a server it says «Per giocare serve il server».

## 3.5 The present gulf

Nothing to convert: the server online is a development server and its data may be deleted (owner's decision). The new server uses a new layout and refuses an old data folder with a clear message. Cities in browsers and exported files are still brought over as in 3.3; the marks of an old gulf are dropped.

---

# 4. Plan

**Before starting:** the lead freezes `docs/COMUNE.md`, `src/net/city-protocol.js` (messages, limits, cleaning) and empty test files. Nobody else edits them during a stage.

## Stage 1: the engine room
**Usable result:** at home, a city lives on the server and is played by the existing command line. The page is unchanged.

| Package | Files |
|---|---|
| 1A Stream | `src/net/city-stream.js`, `bin/lib/ws.mjs`, `tests/city-stream.test.js`, `tests/ws-deflate.test.js` |
| 1B Workers | `server/{pool,worker,city,scheduler}.mjs`, `scripts/city_load.mjs`, `tests/city-host.test.js` |
| 1C House | `server/{vault,cities,import-worker,agents}.mjs`, `server/{app,index,store,auth}.mjs`, `Dockerfile`, `package.json`, `tests/city-vault.test.js` |

**Gate to go on:** `city_load.mjs` run on the home server, using real accepted commands.

## Stage 2: the page
**Usable result:** the whole game, scenarios included, played alone on the server at home or at a test address. The public address stays on the old version, because the gulf is not ready.

| Package | Files |
|---|---|
| 2A Mirror | `src/ui/remote-game.js`, `src/net/city-client.js`, `tests/remote-game.test.js` |
| 2B Interface | `src/ui/{app,bridge,why,hud,input,title,demos,tutorial,engine}.js`, `src/ui/panels/*`, `src/ui/modern/*` |
| 2C Bringing over | `src/ui/bring.js`, `src/ui/store.js`, `public/sw.js`, `README.md`, `tests/bring.test.js` |

## Stage 3: the gulf, then the public switch
**Usable result:** everything of today, on the server. Old cities and the gulf move here.

| Package | Files |
|---|---|
| 3A Rules | `server/gulf.mjs`, `src/net/protocol.js`, `src/core/region.js`, removal of `server/hub.mjs` |
| 3B Window | `src/ui/region/*`, removal of `src/net/client.js` |
| 3C Moving | `scripts/region_bots.mjs`, `deploy/compose.example.yml`, `docs/{RETE,SERVER}.md` |

**Gate:** none on old data (see 3.5).

## Stage 4: the shared city
**Usable result:** 2 to 6 people, each with a department.

| Package | Files |
|---|---|
| 4A Gate | `src/core/council/departments.js`, `server/{gate,proposals}.mjs`, `src/api/{guard,city-api,registry}.js`, `tests/council-*.test.js` |
| 4B People and clock | `server/{cities,clock,city}.mjs`, `tests/{people,clock}.test.js` |
| 4C Interface | `src/ui/council/*`, `src/ui/{palette,catalogue,hud,windows}.js` |

## Stage 5: programs and models
**Usable result:** a department entrusted to an LLM.

| Package | Files |
|---|---|
| 5A Keys | `server/{agents,keys}.mjs`, `tests/agents.test.js` |
| 5B Commands | `bin/*`, `src/api/{act,look,problems,sites,guide,today}.js`, removal of the old relay |
| 5C Panel and guides | `src/ui/council/keys.js`, `deploy/compose.example.yml`, `docs/{API,llm}.md` |

## Later
Purses, reserved areas, votes, budget session, standing orders for emergencies.

## Endless land

**Does not wait:** stages 1 to 3 at today's sizes. `land {x0,y0,w,h}` and `epoch` are in the protocol from the first day.

**Must wait for the other team:**
- the `land` message and growth in the page;
- negative or large coordinates in `src/api/{act,look}.js` (today 0-511 for reads, -512 to 1023 for works);
- undo steps across a growth: they store tile indexes, so that team remaps them, or the server empties the list at each growth;
- raising the 512x512 cap and the budgets for big towns (done: 1024x1024);
- scenarios on endless land: they grow too (owner's decision), see docs/TERRA.md.

**Files that team owns meanwhile:** `src/core/{world,terrain,save,game,constants}.js` and the renderer. No package above edits them.

**Two requests to that team:** remove whole-map work from `planCommand`, and make `save()` divisible. Done: saving, opening, changing frame and the first picture go in turns of 4 ms.

---

# 5. Settled

- LLM keys reach a public server only from the house, a VPN or a tunnel. The public path without login stays off until the owner of the server asks for it.
- The mayor sets the speed; anybody holding a seat may pause.
- One till, optional ceilings.
