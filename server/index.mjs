#!/usr/bin/env node
// The region server. In a container it is set up by the environment; at home by a few options. See docs/SERVER.md.
import { parseArgs } from 'node:util';
import { homedir, networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { writeWhole } from './disk.mjs';
import { startRegionServer } from './app.mjs';
import { WIDEST, NARROWEST, UTMOST, landLimit } from '../src/core/frame.js';
import { forecast, free, size as gb } from './memory.mjs';

const HELP = `Poggiomare: il gioco, le città che vivono qui e il golfo, in un solo processo

Uso: node server/index.mjs [opzioni]        (prima: npm run build)

  --lan             ascolta anche dalla rete di casa; senza, solo questo computer
  --port N          porta (PORT, altrimenti 8080)
  --data CARTELLA   dove stanno i dati (REGION_DATA, altrimenti la cartella dati dell'utente)
  --build           prima costruisce il gioco, se manca o se i sorgenti sono più nuovi
  --open            apre la pagina nel browser (npm start fa le due cose insieme)
  --agents N        apre ai programmi la porta N, solo da questo computer (AGENT_PORT)
  --key-file FILE   con --agents: scrive in FILE una chiave per la tua città più recente, o per una nuova;
                    il file lo legge solo il tuo utente
  --land N          quanto può diventare larga la terra di una città, in caselle per lato: da ${NARROWEST} a ${UTMOST}
                    (CITY_LAND, altrimenti ${WIDEST}). La memoria segue la terra aperta e la città costruita, non questo numero
  --help

Ambiente: REGION_AUTH=local|proxy, REGION_PROXY_SECRET o REGION_PROXY_SECRET_FILE, REGION_ORIGIN (più d'uno, con la virgola), HOST, PORT, REGION_DATA, REGION_DIST,
AGENT_PORT, AGENT_HOST, CITY_LAND, CITY_WORKERS (2), CITY_ALONE_SPEED (la velocità massima di una città senza nessuno, da 1 a 3)
`;
const log = t => console.log(`${new Date().toISOString()} ${String(t).replace(/[\r\n]+/g, ' | ')}`), stop = (t, code = 1) => { console.error(t); process.exit(code); };
let o; try { o = parseArgs({ options: { lan: { type: 'boolean' }, port: { type: 'string' }, data: { type: 'string' }, build: { type: 'boolean' }, open: { type: 'boolean' }, agents: { type: 'string' }, land: { type: 'string' }, 'key-file': { type: 'string' }, help: { type: 'boolean' } } }).values; } catch (e) { stop(`${e.message}\n\n${HELP}`, 2); }
if (o.help) { process.stdout.write(HELP); process.exit(0); }
const E = process.env, mode = E.REGION_AUTH || 'local', port = Number(o.port ?? (E.PORT || 8080)); if (!Number.isInteger(port) || port < 0 || port > 65535) stop('La porta deve essere un numero fra 0 e 65535', 2);
let secret = E.REGION_PROXY_SECRET; if (E.REGION_PROXY_SECRET_FILE) try { secret = readFileSync(E.REGION_PROXY_SECRET_FILE, 'utf8').trim(); } catch (e) { stop(`REGION_PROXY_SECRET_FILE non si legge: ${e.code}`, 2); }
delete process.env.REGION_PROXY_SECRET;
const whole = (v, a, b, what) => { const n = Number(v); if (!Number.isInteger(n) || n < a || n > b) stop(`${what} deve essere un numero fra ${a} e ${b}`, 2); return n; }, agentsAt = o.agents ?? E.AGENT_PORT, agentPort = agentsAt === undefined || agentsAt === '' ? undefined : whole(agentsAt, 0, 65535, 'La porta dei programmi'), workers = whole(E.CITY_WORKERS || 2, 1, 16, 'CITY_WORKERS'), ceiling = whole(E.CITY_ALONE_SPEED || 1, 1, 3, 'CITY_ALONE_SPEED');
const asked = o.land ?? (E.CITY_LAND || WIDEST), land = landLimit(asked); if (land === null) stop(`${o.land !== undefined ? '--land' : 'CITY_LAND'} deve essere un numero intero fra ${NARROWEST} e ${UTMOST}: quante caselle può diventare larga la terra di una città`, 2);
if (o['key-file'] && (agentPort === undefined || mode !== 'local')) stop('--key-file serve solo in casa, insieme a --agents', 2);
const root = fileURLToPath(new URL('..', import.meta.url)), dist = resolve(E.REGION_DIST || join(root, 'dist'));
if (o.build) { // the newest source against the built page
  const newest = d => readdirSync(d, { withFileTypes: true }).reduce((t, f) => Math.max(t, f.isDirectory() ? newest(join(d, f.name)) : statSync(join(d, f.name)).mtimeMs), 0), page = join(dist, 'index.html');
  if (!existsSync(page) || statSync(page).mtimeMs < Math.max(newest(join(root, 'src')), newest(join(root, 'public')), statSync(join(root, 'index.html')).mtimeMs)) { console.log('Costruisco il gioco…'); if (spawnSync(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit' }).status !== 0) stop('Il gioco non si costruisce. Hai fatto npm install?'); }
}
const host = mode === 'proxy' ? E.HOST || '0.0.0.0' : o.lan ? '0.0.0.0' : '127.0.0.1', dir = resolve(o.data || E.REGION_DATA || join(E.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'poggiomare', 'regione'));
let s; const end = async (why, code) => { log(why); const t = setTimeout(() => process.exit(1), 50000); t.unref(); try { await s?.close(); } catch (e) { console.error(e.message); code = 1; } process.exit(code); };
for (const g of ['SIGTERM', 'SIGINT']) process.on(g, () => end('chiusura: salvo ed esco', 0));
process.on('uncaughtException', e => { console.error(e.stack || e); end('errore imprevisto: salvo ed esco', 1); }); process.on('unhandledRejection', e => { console.error(e?.stack || e); });
try { s = await startRegionServer({ mode, secret, origins: (E.REGION_ORIGIN || '').split(',').map(t => t.trim()).filter(Boolean), host, port, dir, dist, log, workers, ceiling, land, agentPort, agentHost: E.AGENT_HOST || (mode === 'proxy' ? '0.0.0.0' : '127.0.0.1') }); } catch (e) { stop(e.code === 'EADDRINUSE' ? `La porta ${port} è già occupata: scegline un'altra con --port` : `Il server non parte: ${e.message}`); }
log(`server pronto sulla porta ${s.port} (${mode})${s.agents ? `, programmi sulla porta ${s.agents.port}` : ''}`);
const [least, most] = forecast(land), room = free(); log(`terra: fino a ${land} caselle per lato (${o.land !== undefined ? '--land' : E.CITY_LAND ? 'CITY_LAND' : 'valore normale'}); aperta tutta, una città occupa circa ${gb(least)} se piccola, ${gb(most)} se costruita dappertutto; liberi ora ${gb(room)}${most > room ? ': se non bastano, la terra smette di allargarsi e il gioco va avanti' : ''}`);
if (mode === 'local') { // the invitation is for the person at the keyboard: it goes to standard output, not to the log lines
  const all = o.lan ? Object.values(networkInterfaces()).flat().filter(a => a && !a.internal && a.family === 'IPv4').map(a => a.address) : [];
  const door = `http://localhost:${s.port}/${o.lan ? '' : `#entra=${s.auth.once()}`}`;
  console.log(`\n  Apri      ${door}\n${all.map(a => `  In casa   http://${a}:${s.port}\n`).join('')}  Invito    ${s.invite}\n`);
  if (o['key-file']) try {
    const who = await s.auth.homeUser(), mine = s.cities.list(who).cities.filter(c => c.role === 'mayor'), city = mine[0] ?? await s.cities.found(who, { size: 'medium', era: 'mareggiata' }), old = (await s.cities.act(city.id, 'keys', who)).keys.filter(k => k.name === 'riga di comando'); for (const k of old) await s.cities.act(city.id, 'keys', who, { revoke: k.id });
    const { key } = await s.cities.act(city.id, 'keys', who, { create: { name: 'riga di comando', mode: 'agisce', ceiling: 5000 } }), file = resolve(o['key-file']); await writeWhole(file, key + '\n');
    console.log(`  Programmi: ${city.name}\n    export POGGIOMARE_SERVER=http://127.0.0.1:${s.agents.port} POGGIOMARE_KEY="$(cat '${file}')"\n    node bin/poggiomare.mjs status\n`);
  } catch (e) { console.error(`La chiave non è stata scritta: ${e.message}`); }
  if (o.open) { const [cmd, ...args] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['cmd', '/c', 'start', ''] : ['xdg-open']; const p = spawn(cmd, [...args, door], { stdio: 'ignore', detached: true }); p.on('error', () => console.log('Apri tu l’indirizzo qui sopra.')); p.unref(); }
}
