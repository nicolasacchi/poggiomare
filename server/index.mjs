#!/usr/bin/env node
// The region server. In a container it is set up by the environment; at home by a few options. See docs/SERVER.md.
import { parseArgs } from 'node:util';
import { homedir, networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { startRegionServer } from './app.mjs';

const HELP = `La regione di Poggiomare: il gioco e le città collegate, in un solo processo

Uso: node server/index.mjs [opzioni]        (prima: npm run build)

  --lan             ascolta anche dalla rete di casa; senza, solo questo computer
  --port N          porta (PORT, altrimenti 8080)
  --data CARTELLA   dove stanno i dati (REGION_DATA, altrimenti la cartella dati dell'utente)
  --help

Ambiente: REGION_AUTH=local|proxy, REGION_PROXY_SECRET o REGION_PROXY_SECRET_FILE, REGION_ORIGIN (più d'uno, con la virgola), HOST, PORT, REGION_DATA, REGION_DIST
`;
const log = t => console.log(`${new Date().toISOString()} ${String(t).replace(/[\r\n]+/g, ' | ')}`), stop = (t, code = 1) => { console.error(t); process.exit(code); };
let o; try { o = parseArgs({ options: { lan: { type: 'boolean' }, port: { type: 'string' }, data: { type: 'string' }, help: { type: 'boolean' } } }).values; } catch (e) { stop(`${e.message}\n\n${HELP}`, 2); }
if (o.help) { process.stdout.write(HELP); process.exit(0); }
const E = process.env, mode = E.REGION_AUTH || 'local', port = Number(o.port ?? (E.PORT || 8080)); if (!Number.isInteger(port) || port < 0 || port > 65535) stop('La porta deve essere un numero fra 0 e 65535', 2);
let secret = E.REGION_PROXY_SECRET; if (E.REGION_PROXY_SECRET_FILE) try { secret = readFileSync(E.REGION_PROXY_SECRET_FILE, 'utf8').trim(); } catch (e) { stop(`REGION_PROXY_SECRET_FILE non si legge: ${e.code}`, 2); }
delete process.env.REGION_PROXY_SECRET;
const host = mode === 'proxy' ? E.HOST || '0.0.0.0' : o.lan ? '0.0.0.0' : '127.0.0.1', dir = resolve(o.data || E.REGION_DATA || join(E.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'poggiomare', 'regione'));
let s; const end = async (why, code) => { log(why); const t = setTimeout(() => process.exit(1), 5000); t.unref(); try { await s?.close(); } catch (e) { console.error(e.message); code = 1; } process.exit(code); };
for (const g of ['SIGTERM', 'SIGINT']) process.on(g, () => end('chiusura: salvo ed esco', 0));
process.on('uncaughtException', e => { console.error(e.stack || e); end('errore imprevisto: salvo ed esco', 1); }); process.on('unhandledRejection', e => { console.error(e?.stack || e); });
try { s = await startRegionServer({ mode, secret, origins: (E.REGION_ORIGIN || '').split(',').map(t => t.trim()).filter(Boolean), host, port, dir, dist: resolve(E.REGION_DIST || fileURLToPath(new URL('../dist', import.meta.url))), log }); } catch (e) { stop(e.code === 'EADDRINUSE' ? `La porta ${port} è già occupata: scegline un'altra con --port` : `Il server non parte: ${e.message}`); }
log(`regione pronta sulla porta ${s.port} (${mode})`);
if (mode === 'local') { // the invitation is for the person at the keyboard: it goes to standard output, not to the log lines
  const all = o.lan ? Object.values(networkInterfaces()).flat().filter(a => a && !a.internal && a.family === 'IPv4').map(a => a.address) : [];
  console.log(`\n  Apri      http://localhost:${s.port}\n${all.map(a => `  In casa   http://${a}:${s.port}\n`).join('')}  Invito    ${s.invite}\n`);
}
