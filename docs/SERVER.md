# The server

A single Node process, without packages: it serves the built game (`dist`), keeps the cities alive and holds the gulfs. It is the only way to play, also when you play alone. What the page and the server say to each other is written in [COMUNE.md](COMUNE.md) for the cities and in [RETE.md](RETE.md) for the gulf. The messages of the server are in Italian: here they are quoted as you will read them.

## At home
```
npm start                      # builds if needed, starts and opens the page
npm run build && npm run region -- --lan   # also phones and computers of the home network
```
It writes the addresses to open and the **invitation code** (Invito). Every mayor enters with the invitation and a name, and receives a **return code** (Codice di ritorno): it is needed to come back from another browser, so keep it. The server cannot give it again: it only keeps its hash.

Options: `--port N` (8080), `--data FOLDER` (by default `~/.local/share/poggiomare/regione`), `--agents N` to open the door for programs; `--help` tells them all. If the port is taken the server says so and does not start.
With `--lan` the traffic is not encrypted: fine among people of the house, not on a public network.

## Behind a proxy with a login
The server trusts the name that comes from the proxy only if the request also carries a secret known to the proxy and to nobody else.

| Variable | |
|---|---|
| `REGION_AUTH=proxy` | identity from `Remote-User` and `Remote-Name` |
| `REGION_PROXY_SECRET` | at least 24 characters, the same as the header `X-Region-Proxy` set by the proxy. Without it the server does not start. `REGION_PROXY_SECRET_FILE` can be used instead |
| `REGION_ORIGIN` | the public address, for example `https://gioco.example.org`; more than one with a comma. Only the pages of this address can open the WebSocket and write. If it is missing, it must be the same as `Host` |
| `REGION_DATA` | the data folder (`/data` in the image) |
| `HOST`, `PORT` | `0.0.0.0` and `8080` |
| `CITY_LAND` (or `--land N`) | how many tiles wide the land of a city may become: from 256 to 8192, otherwise 1024. See [How much land](#how-much-land) |
| `CITY_WORKERS` | how many engines run the cities: 2, from 1 to 16. The cities of a gulf all stay in the same one |
| `CITY_ALONE_SPEED` | the top speed of a city that goes on by itself: 1, from 1 to 3 |
| `AGENT_PORT`, `AGENT_HOST` | the door for programs; closed if missing. **It must not be put behind the proxy, nor published**: one enters with a key, not with the login. How to reach it from another computer: [llm.md](llm.md#reaching-the-server) |

### Installing
The complete example is [`deploy/compose.example.yml`](../deploy/compose.example.yml), for Traefik and Authelia. It needs the Docker network `proxy`, the same one as Traefik.
```
git clone <address of the repository> poggiomare && cd poggiomare
cp deploy/compose.example.yml deploy/compose.yml          # change the host name in here, in two places
(umask 077; echo "REGION_PROXY_SECRET=$(openssl rand -hex 32)" > deploy/.env)
cd deploy && docker compose up -d --build
docker compose logs poggiomare                            # it must say «server pronto sulla porta 8080 (proxy)»
```
("Server ready on port 8080.") Then three trials from outside: without a login the address leads to the login page; with the login the title page opens and **Nuova città** (New city) suggests your own name; inside a city the calendar goes on, so the WebSocket gets through too.

The other commands of this page are given from the same `deploy` folder.

### Updating
```
git pull
docker compose build                # meanwhile the old version goes on
docker compose up -d                # saves the cities, stops and starts again: a few seconds
```
The open pages wait and connect again by themselves. If the language between page and server has changed, they ask to be reloaded. A backup is wise before an update: data written by a new version does not open with an older one.

### Backup
With the server stopped: it takes only a few seconds, and all the files are certainly of the same moment.
```
docker compose stop
docker run --rm --volumes-from "$(docker compose ps -aq poggiomare):ro" -v "$PWD":/fuori alpine tar czf "/fuori/poggiomare-$(date +%F).tgz" -C /data .
docker compose start
```
To go back to a copy, fill a **new, empty** volume, so that the present one stays where it is, then name it in the compose file:
```
docker volume create poggiomare-ripreso
docker run --rm -v poggiomare-ripreso:/data -v "$PWD":/fuori:ro alpine tar xzpf /fuori/poggiomare-YYYY-MM-DD.tgz -C /data
#   volumes: { poggiomare: { external: true, name: poggiomare-ripreso } }
```
The copy holds the key of the server and the names of the mayors: keep it as something private.

### Measuring how much it can take
On the real machine, with the same limits as the container and without touching the cities that are there:
```
docker run --rm --memory 2g --memory-swap 2g --pids-limit 128 --user node --read-only --tmpfs /tmp -v "$PWD/..":/app:ro -w /app \
  node:24-alpine node scripts/city_load.mjs --cities 40 --speed 1 --seconds 30 --stop
```
At home, from the folder of the game: `npm run load -- --cities 12`. Look at `pace_percent` (below 95 the calendar slows down), `answer_ms` (above 200 you feel it), `rss_mb` and `stop_s` (it must stay well below 60 seconds). `--mix wide1024:1 --cities 2` tries wide lands.

| Open cities (laptop with 6 cores, 2 engines, 2 GB) | Pace | Answer, 95% | Processors | Memory | Closing |
|---|---|---|---|---|---|
| 12, normal speed | 100% | 38 ms | 1.0 | 0.5 GB | |
| 24, slow speed | 100% | 37 ms | 1.0 | 0.6 GB | 1.0 s |
| 40, slow speed (the most) | 100% | 42 ms | 1.6 | 0.9 GB | 1.7 s |

### Things to check
- No published port: only the proxy reaches the container.
- First the check of the login, then the header with the secret: in this order the secret does not reach the login service.
- `authResponseHeaders` of Authelia must include `Remote-User` and `Remote-Name`.
- The whole address is behind the login, `/region/ws` too. Whoever gets past the login can play: whom to let in is decided in Authelia. A gulf is still entered only by invitation.
- The proxy must not close a request that has had no answer yet before 30 seconds: the window of the gulf waits up to 25 for news.
- Whoever can read the labels or the environment of the container can read the secret: they are people who already command that machine.
- **`stop_grace_period: 60s`**: when it closes, all the open cities are saved. With less time the last minute may be lost, never the money between cities.

The image runs without privileges (user `node`, uid 1000) and with a read-only disk, except `/data`. If you use a folder instead of the volume, it must belong to uid 1000.
`/healthz` answers 200 as long as the game can be served; if the disk does not accept writing it says so in the text, but stays 200, because a proxy that sees a sick container would hide the game too.
A login that has been revoked closes the lines already open within 12 hours; restarting the container closes them at once.

## How much land
`node server/index.mjs --land 4096`, or `CITY_LAND=4096`. At the start the server says how much memory would be needed. The number is only a limit: memory follows the land that has been opened and the city that has been built, and a small city costs the same with any limit.

| Side (`--land`) | Server: small city / towns out to the corners | Page | For whom |
|---|---|---|---|
| 1024 (normal) | 0.3 / 0.5 GB; 1.4 GB if almost all built | 0.25 GB | any computer |
| 2048 | 0.4 / 1.1 GB | 0.3 GB | a computer with 8 GB. With towns out to the corners the slow speed works, the others fall behind |
| 4096 | 0.8 / 2.8 GB | 0.5 GB | a computer with 16 GB. Pleasant as long as the city stays compact; spread out to the corners it runs at half the slow speed |
| 8192 | 1.6 / 7 GB, up to 13 while it redraws the map | 0.9 GB | at least 32 GB and a compact city: it opens in half a minute and then runs well. Spread out to the corners it works, but a month lasts a minute and a half |

Measured on whole processes with one city open, on a laptop with 6 cores. The column of the server is for one city only: several cities add up.

- Before it widens the map the server looks at the free memory, the limit of a container included. If there is not enough, the land stops there, the newspaper says so and a line stays in the log. It tries again when the city is opened again.
- A city already wider than the limit opens and can be played: it only stops growing. If there is no memory to open it, the server says so and does not crash.
- Beyond 1,024 the page draws the land around the point you are looking at; if you jump far away from the minimap a few seconds go by. A phone with 4 GB reaches about 6,000 tiles a side, one with 2 GB about 3,000; beyond that the page says so and does not open.
- Beyond 2,048 a city of up to 96 MB can be brought here; up to 2,048 the limit is 20 MB.

## The data
```
server.json                    the key of the internal ids, the invitation, the mayors of a home server
cities/<id>/meta.json          mayor, places, keys, versions of a city
cities/<id>/v-<n>.json.gz      its saves
gulfs/<id>.json                a gulf: plots, contracts, works, messages, invitations and ledgers
```
- Every file is written beside the old one and then takes its place. What concerns a gulf is answered only when it is on the disk. For a city, if the server stops suddenly (`kill -9`, `docker rm -f`, a power cut), about the last minute of building at most is lost; a city in which time runs and nobody builds is saved every five minutes, and may go back that far. Stopped properly (`docker stop`, `docker restart`, `docker compose up -d`) nothing is lost.
- The `.bak` of `server.json` and of the gulfs are copies made at the start and every six hours: they are needed only if the disk ruins a file. The ruined one stays beside it, with the name `.rovinato-…`. If a gulf starts again from its backup copy, the accounts of the cities agree again by themselves.
- **Backup**: copying the whole folder is enough, with the server stopped (the commands are above). `server.json` is indispensable: without its key the mayors would no longer be recognised, and the server refuses to start. Do not put back only `cities` or only `gulfs`: they go together.
- One server for each folder. The files carry a version: a server older than the data does not start and does not touch them.
- **The folder of an old version** (with `regions/` or `visits/` inside) is refused with a message, without touching it: name a new folder. In those days the cities were in the browsers: they are brought back from the title page, with **Porta le tue città sul server** (Bring your cities to the server), or from an exported file. Old gulfs are not converted.
- Ceilings: 60 gulfs, 3 for each mayor; 20 cities for each mayor, 4 awake, 40 awake in all; 300 lines, 4 for each mayor on the same city. Gulfs without cities are removed after 30 days; mayors of a home server without cities or gulfs after 180.
- The logs hold internal ids, never names, tokens, secrets or messages.

## Trying it out
```
npx vitest run tests/region-server.test.js tests/gulf-server.test.js
node scripts/region_bots.mjs --mayors 8 --seconds 60 --kills 4   # automatic mayors with real cities; the server is killed several times, at the end the accounts are checked
```
