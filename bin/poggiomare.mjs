#!/usr/bin/env node
// Poggiomare from the command line: a city on a server, reached with a key, for people, scripts and language models. It knows no commands of its own: the server tells which there are.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { CityApi, GUIDE, closest } from '../src/api/index.js';
import { parse, inputFrom, words, Usage } from './lib/args.mjs';
import { remote, whereTo, ask, Offline } from './lib/client.mjs';
import { serveStdio } from './lib/mcp.mjs';
import { show, showError, eventLine, cardText, there } from './lib/show.mjs';
import { challengeText } from './lib/challenge.mjs';

const EXIT = { ok: 0, refused: 1, usage: 2, offline: 3, pending: 4, internal: 5, busy: 6, not_yours: 7, not_allowed: 8, changed: 9, too_big: 10 };
const HELP = `Poggiomare da riga di comando: governa una città che vive su un server, con una chiave

Uso: node bin/poggiomare.mjs <verbo> [argomenti] [opzioni]

  status                da qui si comincia: la città, i tuoi settori, i problemi, chi aspetta una risposta
  map [x0 y0 x1 y1]     mappa in testo; --layers base,power
  do <comando> [campi]  esegue un comando (do si può omettere): do build tool=road x0=3 y0=4 x1=9 y1=4
                        i campi si danno anche in JSON: do build '{"tool":"road",...}'
  batch <file|-|'[…]'>  lista di lavori JSON, in un file, da standard input o scritta qui;
                        --on-error stop|continue|none, --dry-run
  advance [giorni]      fa passare il tempo, se la chiave è del sindaco e in città non c'è nessuno;
                        --until month|year|event
  challenge [mese]      la sfida del mese: la tua, se questa città lo è, e i risultati del server;
                        il mese si scrive 2027-01. --json per i dati
  watch                 il registro in diretta; --count N per fermarsi
  repl                  comandi uno dopo l'altro
  mcp                   server MCP su standard input e output, per i modelli linguistici;
                        --compact pochi strumenti, per modelli con poca memoria
  commands [nome]       elenco dei comandi, o la scheda di uno
  guide                 regole e strategia

Dove
  --server URL          la porta dei programmi, per esempio http://127.0.0.1:8081 (o POGGIOMARE_SERVER)
  --key-file FILE       il file con la chiave. Oppure POGGIOMARE_KEY: mai la chiave qui, la leggerebbero tutti

Opzioni
  --why TESTO           perché lo fai: si legge nel registro. Serve sempre alle chiavi in «agisce»
  --propose             chiedilo a chi decide, se riguarda anche un altro settore
  --json                risposta JSON completa, su una riga, anche per gli errori

Codici d'uscita
  0 fatto               1 rifiutato dal gioco     2 comando scritto male     3 nessun collegamento, o chiave non valida
  4 aspetta il sì di qualcuno                     5 errore interno           6 server occupato: riprova
  7 decide un altro settore: usa --propose        8 non permesso a questa chiave
  9 è cambiato nel frattempo: guarda di nuovo    10 lavoro troppo grande: dividilo
`;
const SPEC = { json: 'flag', help: 'flag', server: 'text', url: 'text', 'key-file': 'text', key: 'text', token: 'text', layers: 'text', step: 'text', until: 'text', 'on-error': 'text', 'dry-run': 'flag', count: 'text', compact: 'flag', why: 'text', propose: 'flag' };
const out = t => process.stdout.write(t + '\n'), err = t => process.stderr.write(t + '\n'); process.stdout.on('error', e => { if (e.code === 'EPIPE') process.exit(0); throw e; });
const partial = (name, r) => name === 'batch' && r.data?.complete !== true && (r.data?.stopped_at !== undefined || r.data?.errors?.some(e => !there(e)));
const codeFor = (r, name) => (r.pending ? EXIT.pending : r.ok ? (partial(name, r) ? EXIT.refused : EXIT.ok) : { invalid_input: EXIT.usage, unknown_command: EXIT.usage, offline: EXIT.offline, unauthorized: EXIT.offline, internal: EXIT.internal, busy: EXIT.busy, not_yours: EXIT.not_yours, not_allowed: EXIT.not_allowed, changed: EXIT.changed, too_big: EXIT.too_big }[r.error.code] ?? EXIT.refused);

const connect = o => remote(whereTo(o, process.env, err));
/** Asked when words have to become numbers, lists and so on. */
async function cardOf(back, name) {
  const list = await back.commands(), c = list.find(q => q.name === name); if (c) return c; const near = closest(name, list.map(q => q.name)); throw new Usage(`Il comando «${name}» non esiste. ${near.length ? `Forse intendevi ${near.join(', ')}?` : 'L\'elenco è in: commands'}`);
}
const fieldsOf = async (back, name, words) => inputFrom(words, words.length && !/^\s*\{/.test(words[0]) ? (await cardOf(back, name)).input : {});
const print = (o, name, r) => { if (o.json) out(JSON.stringify(r)); else if (r.ok) out(show(name, r)); else err(showError(r)); return codeFor(r, name); };
/** why and propose travel beside the fields of whatever acts; what looks needs neither. */
async function send(o, back, name, input) {
  const beside = o.why !== undefined || o.propose ? Object.keys((await cardOf(back, name)).input.properties || {}) : []; return print(o, name, await ask(back, name, { ...input, ...(beside.includes('why') && o.why !== undefined ? { why: o.why } : {}), ...(beside.includes('propose') && o.propose ? { propose: true } : {}) }));
}
const number = (v, what) => { if (!/^-?\d+$/.test(v)) throw new Usage(`${what}: serve un numero intero, non «${v}»`); return +v; };
const readAll = f => { try { return readFileSync(f === '-' ? 0 : f, 'utf8'); } catch (e) { throw new Usage(`Non riesco a leggere ${f}: ${e.code || e.message}`); } };

/** Options that are fields of some commands. One that this command does not have stops it: a --dry-run that nobody hears would do the work for real. */
const FIELDS = { 'dry-run': 'dry_run', 'on-error': 'on_error', until: 'until', layers: 'layers', step: 'step', count: 'count' };
async function given(o, back, name, input) {
  const used = Object.keys(FIELDS).filter(k => o[k] !== undefined); if (!used.length) return input; const card = (await cardOf(back, name)).input, P = card.properties || {}, more = {};
  for (const k of used) { const f = FIELDS[k]; if (!P[f]) throw new Usage(`${name} non ha --${k}: non ho fatto nulla. I suoi campi: ${Object.keys(P).join(', ') || 'nessuno'}.`); Object.assign(more, o[k] === true ? { [f]: true } : inputFrom([`${f}=${o[k]}`], card)); } return { ...more, ...input };
}

async function watch(o, back) {
  const max = o.count === undefined ? Infinity : number(o.count, '--count'); let k = 0; const stop = new AbortController(), one = e => { if (k >= max) return; out(o.json ? JSON.stringify(e) : eventLine(e)); if (++k >= max) stop.abort(); }; process.once('SIGINT', () => stop.abort());
  try { await back.watch(one, stop.signal, () => { if (!o.json) err('In ascolto. Ctrl+C per smettere.'); }); } catch (e) { if (!stop.signal.aborted) throw e; } if (!stop.signal.aborted) throw new Offline('Il server ha chiuso il collegamento.'); return EXIT.ok;
}
async function repl(o, back) {
  const tty = process.stdin.isTTY, names = tty ? (await back.commands()).map(c => c.name) : [], rl = createInterface({ input: process.stdin, output: tty ? process.stdout : undefined, prompt: 'poggiomare> ', completer: tty ? l => [names.filter(k => k.startsWith(l)), l] : undefined }); let last = EXIT.ok; if (tty) { out('Scrivi un comando, per esempio: status, problems, map x0=10 y0=10 x1=40 y1=30. help li elenca, esci chiude.'); rl.prompt(); }
  for await (const line of rl) { const t = line.trim(); if (/^(esci|exit|quit)$/.test(t)) break; if (t && !t.startsWith('#')) { try { const { options, rest } = parse(words(t), SPEC), [name, ...fields] = rest[0] === 'do' ? rest.slice(1) : rest; if (name) last = await send({ ...o, ...options }, back, name, await given(options, back, name, await fieldsOf(back, name, fields))); } catch (e) { if (e instanceof Usage) { err(e.message); last = EXIT.usage; } else throw e; } } if (tty) rl.prompt(); } rl.close(); return last;
}
/** The list and its cards come from the server; far from it, from this copy of the game. */
async function commands(o, name) {
  let list; try { list = await connect(o).commands(); } catch (e) { if (!(e instanceof Offline) && (!(e instanceof Usage) || o.server || o.url || o['key-file'])) throw e; list = CityApi.describe(); err('Senza un server mostro l\'elenco di questa copia del gioco.'); }
  if (!name) { out(o.json ? JSON.stringify(list) : list.map(c => `  ${c.name.padEnd(18)}${c.kind === 'write' ? 'agisce ' : 'guarda '} ${c.title}`).join('\n')); return EXIT.ok; } const c = await cardOf({ commands: () => list }, name); out(o.json ? JSON.stringify(c) : cardText(c)); return EXIT.ok;
}

/** The challenge of a month: how this city is doing, and the results of the server. */
async function challenge(o, back, month) {
  if (month !== undefined && !/^\d{4}-\d{2}$/.test(month)) throw new Usage('Il mese si scrive così: challenge 2027-01'); const mine = await ask(back, 'challenge', {}), r = await back.challenge(month); if (o.json) { out(JSON.stringify({ ...r, ...(mine.ok ? { city: mine.data } : {}) })); return r.ok ? EXIT.ok : codeFor(r, 'challenge'); } if (!r.ok) { err(showError(r)); return codeFor(r, 'challenge'); } out(challengeText(r, mine.ok ? mine.data : null)); return EXIT.ok;
}

async function main(argv) {
  const { options: o, rest } = parse(argv, SPEC), [verb, ...args] = rest; if (!verb) { out(HELP); return o.help ? EXIT.ok : EXIT.usage; } if (verb === 'help' && !args.length || o.help && verb !== 'do') { out(HELP); return EXIT.ok; }
  if (verb === 'guide') { out(GUIDE); return EXIT.ok; } if (verb === 'commands' || verb === 'help' || o.help) return commands(o, args[0]?.replace(/^command=/, ''));
  if (verb === 'serve') throw new Usage('Le città vivono sul server del gioco: npm start -- --agents 8081 --key-file chiave.txt'); const back = connect(o);
  if (verb === 'mcp') { await serveStdio(back, { compact: o.compact }); return EXIT.ok; } if (verb === 'watch') return watch(o, back); if (verb === 'repl') return repl(o, back); if (verb === 'challenge') { if (args.length > 1) throw new Usage('challenge vuole un mese solo, o niente.'); return challenge(o, back, args[0]); }
  if (verb === 'map' && !args.some(a => /[={]/.test(a))) { if (args.length && args.length !== 4) throw new Usage('map vuole quattro numeri: x0 y0 x1 y1, oppure niente.'); const [x0, y0, x1, y1] = args.map(v => number(v, 'map')); return send(o, back, 'map', { ...(args.length ? { x0, y0, x1, y1 } : {}), ...(o.layers ? { layers: o.layers.split(',') } : {}), ...(o.step ? { step: number(o.step, '--step') } : {}) }); }
  if (verb === 'advance' && !args.some(a => /[={]/.test(a))) return send(o, back, 'advance', await given(o, back, 'advance', args[0] ? { days: number(args[0], 'giorni') } : {}));
  if (verb === 'batch' && (/^\s*\[/.test(args[0] || '') || !args.some(a => /[={]/.test(a)))) { if (!args[0]) throw new Usage('Indica un file con la lista dei lavori, - per leggerla da standard input, o la lista stessa: batch \'[{"tool":"road","x0":3,"y0":4,"x1":9,"y1":4}]\''); let jobs; const here = /^\s*\[/.test(args[0]); try { jobs = JSON.parse(here ? args[0] : readAll(args[0])); } catch (e) { if (e instanceof Usage) throw e; throw new Usage(`${here ? 'La lista' : args[0]}: JSON non valido: ${e.message}`); } const i = Array.isArray(jobs) ? { jobs } : jobs; if (o['on-error']) i.on_error = o['on-error']; if (o['dry-run']) i.dry_run = true; return send(o, back, 'batch', i); }
  const [name, ...fields] = verb === 'do' ? args : rest; if (!name) throw new Usage('Quale comando? L\'elenco è in: commands'); if (/\s/.test(name)) throw new Usage(`«${name}» è una parola sola: il comando e i suoi campi si scrivono separati, senza virgolette intorno a tutti.`); return send(o, back, name, await given(o, back, name, await fieldsOf(back, name, fields.length === 1 && fields[0] === '-' ? [readAll('-').trim()] : fields)));
}
const leave = c => { process.exitCode = c; if (process.stdout.writableLength) process.stdout.once('drain', () => process.exit(c)); else process.exit(c); };
/** Every ending has words on standard error; with --json also an answer on standard output, in the shape of all the others. */
function failed(e, argv) {
  const code = e instanceof Usage ? EXIT.usage : e instanceof Offline ? EXIT.offline : EXIT.internal; err(code === EXIT.internal ? `Errore interno: ${e.stack || e}` : e.message);
  if (argv.includes('--json') && !argv.includes('mcp')) out(JSON.stringify({ ok: false, error: { code: code === EXIT.usage ? 'invalid_input' : code === EXIT.offline ? e.code : 'internal', message: String(e.message) } })); leave(code);
}
main(process.argv.slice(2)).then(leave, e => failed(e, process.argv.slice(2)));
