#!/usr/bin/env node
// Poggiomare from the command line: the same city, the same commands, for people, scripts and language models.
import { readFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { CityApi, REGISTRY, GUIDE, openapi, slug } from '../src/api/index.js';
import { parse, inputFrom, words, Usage } from './lib/args.mjs';
import { headless, savesFolder } from './lib/headless.mjs';
import { remote, readNote, leaveNote, dropNote, Offline } from './lib/client.mjs';
import { startServer, newToken, newPair } from './lib/server.mjs';
import { serveStdio } from './lib/mcp.mjs';
import { show, showError, eventLine } from './lib/show.mjs';

const EXIT = { ok: 0, refused: 1, usage: 2, offline: 3, pending: 4, internal: 5 };
const HELP = `Poggiomare da riga di comando

Uso: node bin/poggiomare.mjs <verbo> [argomenti] [opzioni]

  serve                 avvia il server locale a cui si collega la pagina del gioco
  status                riassunto della città
  map [x0 y0 x1 y1]     mappa in testo; --layers base,power
  do <comando> [campi]  esegue un comando (do si può omettere): do build tool=road x0=3 y0=4 x1=9 y1=4
                        i campi si danno anche in JSON: do build '{"tool":"road",...}'
  batch <file|->        lista di lavori JSON; --on-error stop|continue|none, --dry-run
  advance [giorni]      fa passare il tempo; --until month|year|event
  watch                 il registro in diretta; --count N per fermarsi
  repl                  comandi uno dopo l'altro
  mcp                   server MCP su standard input e output, per i modelli linguistici;
                        --compact pochi strumenti, per modelli con poca memoria
  commands [nome]       elenco dei comandi, o la scheda di uno
  guide                 regole e strategia; openapi stampa la descrizione HTTP

Quale città
  --city FILE           una città in un file, senza interfaccia; ogni modifica viene salvata.
                        Per crearla: do new_game name=Prova size=small --city prova.json
  --url U --token T     un server già avviato. Meglio POGGIOMARE_URL e POGGIOMARE_TOKEN: un gettone
                        scritto qui si legge nell'elenco dei processi del computer
  altrimenti            il server avviato con serve su questo computer

Opzioni
  --json                risposta JSON completa, su una riga, anche per gli errori
  --as NOME             il nome con cui compari nel registro (cli)
  --why TESTO           città sul server: perché lo fai, si legge nel registro (serve alle chiavi in «agisce»)
  --propose             città sul server: chiedilo a chi decide, se riguarda un altro settore
  --port N              serve: porta (7341); 0 ne sceglie una libera
  --origin URL          serve: altra pagina ammessa, ripetibile
  --lan                 serve: ascolta anche dalla rete locale (leggi l'avviso)
  --city FILE           con serve o mcp: pubblica quella città, senza pagina

Codici d'uscita: 0 fatto, 1 rifiutato dal gioco, 2 comando scritto male, 3 nessun collegamento, 4 in attesa della persona, 5 errore interno
`;
const SPEC = { json: 'flag', help: 'flag', as: 'text', city: 'text', url: 'text', token: 'text', port: 'text', origin: 'many', lan: 'flag', layers: 'text', step: 'text', until: 'text', 'on-error': 'text', 'dry-run': 'flag', count: 'text', compact: 'flag', why: 'text', propose: 'flag' };
const out = t => process.stdout.write(t + '\n'), err = t => process.stderr.write(t + '\n'); process.stdout.on('error', e => { if (e.code === 'EPIPE') process.exit(0); throw e; });
const schemaOf = name => { const c = CityApi.describe([name])[0]; if (!c) { const near = new CityApi(null).call(name); return near.then(r => { throw new Usage(showError(r)); }); } return c.input; };
const partial = (name, r) => name === 'batch' && r.data?.errors?.length > 0 && r.data.complete !== true;
const codeFor = (r, name) => (r.pending ? EXIT.pending : r.ok ? (partial(name, r) ? EXIT.refused : EXIT.ok) : { invalid_input: EXIT.usage, unknown_command: EXIT.usage, offline: EXIT.offline, timeout: EXIT.offline, internal: EXIT.internal, not_saved: EXIT.internal }[r.error.code] ?? EXIT.refused);

function connect(o) {
  const actor = o.as || 'cli'; if (o.city && (o.url || o.token)) throw new Usage('Scegli: --city per un file, --url per un server.'); if (o.city) return headless({ file: o.city, actor, patience: o.model ? undefined : Infinity });
  const url = o.url || process.env.POGGIOMARE_URL, token = o.token || process.env.POGGIOMARE_TOKEN; if (url) { if (!token) throw new Usage('Con --url serve anche --token (o POGGIOMARE_TOKEN).'); if (!/^https?:\/\//.test(url)) throw new Usage('--url deve cominciare con http://'); return remote({ url, token, actor }); }
  const note = readNote(); if (note || o.model) return remote({ url: note?.url, token: note?.token, actor, find: readNote }); throw new Offline('Nessun server avviato su questo computer. Avvia «serve», oppure usa --city FILE per una città senza interfaccia.');
}
/** Catalogue, guide and help need no city: they answer even when nothing is running. */
const bookish = name => ['help', 'guide', 'catalog'].includes(name);
const print = (o, name, r) => { if (o.json) out(JSON.stringify(r)); else if (r.ok) out(show(name, r)); else err(showError(r)); return codeFor(r, name); };
const send = async (o, back, name, input) => print(o, name, await back.call(name, o.why || o.propose ? { ...input, ...(o.why ? { why: o.why } : {}), ...(o.propose ? { propose: true } : {}) } : input));
const number = (v, what) => { if (!/^-?\d+$/.test(v)) throw new Usage(`${what}: serve un numero intero, non «${v}»`); return +v; };
const readAll = f => { try { return readFileSync(f === '-' ? 0 : f, 'utf8'); } catch (e) { throw new Usage(`Non riesco a leggere ${f}: ${e.code || e.message}`); } };

async function serve(o) {
  if (o.port !== undefined && !(number(o.port, '--port') >= 0 && +o.port < 65536)) throw new Usage('--port va da 0 a 65535'); for (const u of o.origin || []) { let ok = false; try { ok = u === 'null' || new URL(u).origin === u; } catch { /* reported below */ } if (!ok) throw new Usage(`--origin vuole solo schema, nome e porta: https://gioco.esempio (ricevuto ${u})`); }
  if (o.city && !existsSync(o.city)) throw new Usage(`${o.city} non esiste. Per crearla: do new_game name=Prova --city ${o.city}`);
  const backend = o.city ? headless({ file: o.city, actor: 'http' }) : null, token = process.env.POGGIOMARE_TOKEN || newToken(), pair = newPair(); if (token.length < 16) throw new Usage('POGGIOMARE_TOKEN è troppo corto: almeno 16 caratteri.'); let s = null, port = o.port === undefined ? 7341 : +o.port;
  for (let k = 0; !s; k++) { try { s = await startServer({ port, lan: o.lan, origins: o.origin, token, pair, backend, log: t => err(t) }); } catch (e) { if (e.code !== 'EADDRINUSE' || o.port !== undefined || k > 20) throw e.code === 'EADDRINUSE' ? new Offline(`La porta ${port} è occupata: scegline un'altra con --port.`) : e; port++; } }
  if (o.lan) err(`\nATTENZIONE: con --lan chiunque sia nella tua rete e conosca il gettone può governare la città, e il traffico non è cifrato.\nUsalo solo in una rete di cui ti fidi. Indirizzi: ${s.lanHosts.map(h => `http://${h}:${s.port}`).join('  ')}\n`);
  leaveNote({ url: s.url, token: s.token, port: s.port, pid: process.pid });
  if (o.json) out(JSON.stringify({ url: s.url, token: s.token, code: backend ? null : `${s.port}-${s.pair}`, mcp: `${s.url}/mcp`, pid: process.pid })); else out(`Server pronto: ${s.url}\n${backend ? `Città senza interfaccia: ${o.city}\n` : `\nNel gioco: Registri > Comando esterno, poi inserisci questo codice\n\n    ${s.port}-${s.pair}\n`}\nPer i programmi\n  gettone   ${s.token}\n  HTTP      ${s.url}/api/openapi.json\n  MCP       ${s.url}/mcp   (oppure: node bin/poggiomare.mjs mcp)\n\nCtrl+C per chiudere.`);
  await new Promise(r => { process.once('SIGINT', r); process.once('SIGTERM', r); }); dropNote(process.pid); await s.close(); return EXIT.ok;
}
async function watch(o, back) {
  const max = o.count === undefined ? Infinity : number(o.count, '--count'); let k = 0; const stop = new AbortController(), show1 = e => { if (k >= max) return; out(o.json ? JSON.stringify(e) : eventLine(e)); if (++k >= max) stop.abort(); }; process.once('SIGINT', () => stop.abort());
  if (back.kind === 'file') throw new Usage('watch segue un server: una città in un file cambia solo quando le dai un comando.'); try { await back.watch(show1, stop.signal); } catch (e) { if (!stop.signal.aborted) throw e; } return EXIT.ok;
}
async function repl(o, back) {
  const tty = process.stdin.isTTY, rl = createInterface({ input: process.stdin, output: tty ? process.stdout : undefined, prompt: 'poggiomare> ', completer: tty ? l => { const c = Object.keys(REGISTRY).filter(k => k.startsWith(l)); return [c, l]; } : undefined }); let last = EXIT.ok; if (tty) { out('Scrivi un comando, per esempio: status, problems, map x0=10 y0=10 x1=40 y1=30. help li elenca, esci chiude.'); rl.prompt(); }
  for await (const line of rl) { const t = line.trim(); if (/^(esci|exit|quit)$/.test(t)) break; if (t && !t.startsWith('#')) { try { const [name, ...rest] = words(t); last = await send(o, back, name === 'do' ? rest.shift() : name, inputFrom(rest, await schemaOf(name === 'do' ? words(t)[1] : name))); } catch (e) { if (e instanceof Usage) { err(e.message); last = EXIT.usage; } else throw e; } } if (tty) rl.prompt(); } rl.close(); return last;
}

async function main(argv) {
  const { options: o, rest } = parse(argv, SPEC), [verb, ...args] = rest; if (o.help && !verb || !verb) { out(HELP); return o.help ? EXIT.ok : EXIT.usage; } if (verb === 'help' && !args.length) { out(HELP); return EXIT.ok; } if (o.help && verb !== 'do') { out(HELP); return EXIT.ok; }
  if (verb === 'guide') { out(GUIDE); return EXIT.ok; } if (verb === 'openapi') { out(JSON.stringify(openapi(), null, 2)); return EXIT.ok; } if (verb === 'saves') { const back = headless({}); return send(o, back, 'saves', {}); }
  if (verb === 'commands' || verb === 'help' || o.help) { const name = args[0]?.replace(/^command=/, ''); if (!name) return print(o, 'help', await new CityApi(null).call('help')); await schemaOf(name); const c = CityApi.describe([name])[0]; if (o.json) out(JSON.stringify(c)); else out(`${c.name} - ${c.title} (${c.kind === 'read' ? 'guarda' : 'agisce'}${c.danger ? ', chiede sempre conferma nella città di una persona' : ''})\n${c.description}\n${Object.entries(c.input.properties).map(([k, p]) => `  ${(k + (c.input.required?.includes(k) ? ' *' : '')).padEnd(14)}${p.description || ''}${p.enum ? (p.enum.length < 16 ? ` [${p.enum.join('|')}]` : ` [${p.enum.length} valori, vedi catalog]`) : ''}${p.default !== undefined ? ` (se manca: ${JSON.stringify(p.default)})` : ''}`).join('\n') || '  nessun campo'}${c.example ? `\nEsempio: do ${c.name} '${JSON.stringify(c.example)}'` : ''}`); return EXIT.ok; }
  if (verb === 'serve') return serve(o); if (Object.hasOwn(REGISTRY, verb) && !['status', 'map', 'advance', 'batch'].includes(verb)) { args.unshift(verb); return perform(o, args); } if (!['status', 'map', 'do', 'batch', 'advance', 'watch', 'repl', 'mcp'].includes(verb)) throw new Usage(`Verbo sconosciuto: ${verb}. Guarda --help, oppure commands per i comandi della città.`);
  if (verb === 'do') return perform(o, args); if (verb === 'mcp') o.model = true; const back = connect(o); if (verb === 'mcp') { await serveStdio(back, { compact: o.compact }); return EXIT.ok; } if (verb === 'watch') return watch(o, back); if (verb === 'repl') return repl(o, back); if (verb === 'status') return send(o, back, 'status', {});
  if (verb === 'map') { if (args.length && args.length !== 4) throw new Usage('map vuole quattro numeri: x0 y0 x1 y1, oppure niente.'); const [x0, y0, x1, y1] = args.map(v => number(v, 'map')), i = { ...(args.length ? { x0, y0, x1, y1 } : {}), ...(o.layers ? { layers: o.layers.split(',') } : {}), ...(o.step ? { step: number(o.step, '--step') } : {}) }; return send(o, back, 'map', i); }
  if (verb === 'advance') return send(o, back, 'advance', { ...(args[0] ? { days: number(args[0], 'giorni') } : {}), ...(o.until ? { until: o.until } : {}) });
  if (verb === 'batch') { if (!args[0]) throw new Usage('Indica un file con la lista dei lavori, o - per leggerla da standard input.'); let jobs; try { jobs = JSON.parse(readAll(args[0])); } catch (e) { if (e instanceof Usage) throw e; throw new Usage(`${args[0]}: JSON non valido: ${e.message}`); } const i = Array.isArray(jobs) ? { jobs } : jobs; if (o['on-error']) i.on_error = o['on-error']; if (o['dry-run']) i.dry_run = true; return send(o, back, 'batch', i); }
}
async function perform(o, [name, ...fields]) {
  if (!name) throw new Usage('Quale comando? L\'elenco è in: commands'); const input = inputFrom(fields.length === 1 && fields[0] === '-' ? [readAll('-')] : fields, await schemaOf(name)); let back; try { back = connect(o); } catch (e) { if (!(e instanceof Offline) || !bookish(name)) throw e; back = new CityApi(null); } return send(o, back, name, input);
}
const leave = c => { process.exitCode = c; if (process.stdout.writableLength) process.stdout.once('drain', () => process.exit(c)); else process.exit(c); };
/** Every ending has words on standard error; with --json also an answer on standard output, in the shape of all the others. */
function failed(e, argv) {
  const known = /^(Non riesco|.*non è una città)/.test(e.message), code = e instanceof Usage || known ? EXIT.usage : e instanceof Offline ? EXIT.offline : EXIT.internal; err(code === EXIT.internal ? `Errore interno: ${e.stack || e}` : e.message);
  if (argv.includes('--json') && !argv.includes('mcp')) out(JSON.stringify({ ok: false, error: { code: { [EXIT.usage]: 'invalid_input', [EXIT.offline]: 'offline' }[code] || 'internal', message: String(e.message) } })); leave(code);
}
main(process.argv.slice(2)).then(leave, e => failed(e, process.argv.slice(2)));
