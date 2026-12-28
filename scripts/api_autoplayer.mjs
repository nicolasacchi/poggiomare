// A small player that governs by itself, with a place for your model. As it comes it calls no model, no key and no network: simple rules decide.
//   node scripts/api_autoplayer.mjs                                a new town in memory, two years
//   node scripts/api_autoplayer.mjs --server http://127.0.0.1:8081   a city on a server, with a key in POGGIOMARE_KEY or --key-file: only its departments, the rest is proposed
//   node scripts/api_autoplayer.mjs --model ./mio-modello.mjs      your own mind: a module whose default export is decide(turn)
// Other options: --new '{"size":"small","year":2005}' for the town to found, --days 30 for each turn, --quiet.
//
// decide({ system, prompt, tools, observation, results, turn }) -> { actions: [{ name, input }], say?, stop? }, or the text of a model that contains that JSON.
//   system: the rules of the game; prompt: what the city looks like now, in words and JSON; tools: the short list of commands, in the shape MCP uses;
//   results: how the last actions went, with the answers of what was only looked at, and the reason and the hint of every refusal. Which model answers, and how it is reached, is yours to write.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CityApi, GUIDE, REGISTRY, toolsOf } from '../src/api/index.js';
import { remote, whereTo, ask } from '../bin/lib/client.mjs';

const MAX_ACTIONS = 8, LOOKS = 3, ANSWER = 4000; // actions in a turn, times it may only look before time passes, characters of each answer
export const SYSTEM = `${GUIDE}
# Come rispondi
Rispondi solo con un oggetto JSON: {"say":"una frase su che cosa fai e perché","actions":[{"name":"build","input":{...}}]}.
Al massimo ${MAX_ACTIONS} azioni per turno, nell'ordine in cui vanno fatte. Puoi anche solo guardare (sites, map, modern, who, catalog): se il turno contiene soltanto letture ricevi le risposte e decidi di nuovo prima che passi il tempo, al massimo ${LOOKS} volte. Non serve advance: il tempo passa da solo dopo ogni turno. Se non serve nulla lascia actions vuoto. Con "stop":true la partita finisce.`;

/** The answer of a model, even wrapped in words or in a code block. Throws when there is nothing to use. */
export function actionsFrom(answer) {
  let a = answer; if (typeof a === 'string') { const i = a.indexOf('{'), j = a.lastIndexOf('}'); if (i < 0 || j < i) throw new Error('nella risposta non c\'è un oggetto JSON'); try { a = JSON.parse(a.slice(i, j + 1)); } catch (e) { throw new Error(`JSON non valido: ${e.message}`); } }
  if (!a || typeof a !== 'object') throw new Error('la risposta non è un oggetto'); const list = a.actions ?? []; if (!Array.isArray(list)) throw new Error('actions deve essere una lista');
  return { say: typeof a.say === 'string' ? a.say.slice(0, 240) : '', stop: a.stop === true, actions: list.slice(0, MAX_ACTIONS).map(q => ({ name: String(q?.name ?? ''), input: q?.input && typeof q.input === 'object' ? q.input : {} })) };
}

/** The mind it comes with: does what problems suggests, worst first, and keeps some money aside. */
export async function rules({ observation: { status: s, problems }, results, memory }) {
  const wait = (memory.wait ||= new Map()), t = (memory.turn = (memory.turn || 0) + 1); for (const r of results) if (r.key) wait.set(r.key, t + (r.ok ? 1 : 6));
  const spare = s.funds - (s.population < 300 ? 2500 : 900), net = s.yearly_income - s.yearly_expense, actions = []; let left = spare;
  for (const p of problems) {
    if ((wait.get(p.id) || 0) > t || actions.length >= 4) continue; const service = /^(poll|council|cap|modern|data_heat)_/.test(p.id); if (service && (s.population < 700 || net < 300)) continue;
    const f = p.fixes.find(q => !['sites', 'map', 'modern', 'people', 'guide', 'neighbours', 'scenario', 'buildings', 'new_game', 'take_loan'].includes(q.command) && (q.cost || 0) <= (p.severity >= 80 ? s.funds : left) && !(q.command === 'set_ordinance' && q.input.active && net < 1200)); if (!f) continue;
    left -= f.cost || 0; actions.push({ name: f.command, input: f.input, key: p.id });
  }
  return { say: actions.length ? `Mi occupo di: ${actions.map(a => problems.find(p => p.id === a.key).title.toLowerCase()).join('; ')}` : '', actions };
}

/** call(name, input) -> { ok, data, error }, as in src/api. commands: the list of the server, when the city lives there. Returns the story of the game. */
export async function autoplay(call, { decide = rules, commands = CityApi.describe(), turns = 24, days = 30, patience = 40, log = () => {} } = {}) {
  const tools = toolsOf({ compact: true, commands }), kind = Object.fromEntries(commands.map(c => [c.name, c.kind])), memory = {}, story = { turns: 0, actions: 0, refused: 0, waiting: 0, why: 'turni finiti' }; let results = [], cursor = null, deaf = 0, blind = 0, looks = 0;
  const get = async (n, i) => { const r = await call(n, i); if (!r.ok) throw new Error(`${n}: ${r.error.message} ${r.error.hint || ''}`.trim()); return r.data; };
  for (let turn = 1; turn <= turns; turn++) {
    const status = await get('status'), { problems } = await get('problems', { limit: 8 }); if (status.over) { story.why = 'il mandato è finito'; break; } if (status.scenario && status.scenario.status !== 'active') { story.why = `scenario: ${status.scenario.status}`; break; }
    const news = cursor ? await get('changes', { cursor, limit: 12 }) : null, observation = { status, problems, news }; cursor = news?.cursor || status.cursor;
    const prompt = `Turno ${turn} di ${turns}. Dopo la tua risposta passano ${days} giorni.\nSTATO ${JSON.stringify(status)}\nPROBLEMI ${JSON.stringify(problems)}\n${news ? `NOVITÀ ${JSON.stringify({ figures: news.figures, events: news.events })}\n` : ''}ESITO DELLE TUE ULTIME AZIONI ${JSON.stringify(results)}`;
    story.turns = turn; let plan; try { plan = decide === rules ? await rules({ observation, results, memory }) : actionsFrom(await decide({ system: SYSTEM, prompt, tools, observation, results, turn, memory })); deaf = 0; } catch (e) { log(`turno ${turn}: risposta inutilizzabile, ${e.message}`); results = [{ ok: false, error: `La tua risposta non si può usare: ${e.message}` }]; if (++deaf >= 3) { story.why = 'tre risposte inutilizzabili di fila'; break; } plan = { actions: [], retry: true }; }
    if (!plan.retry) results = []; if (plan.say) log(`${status.date.month}/${status.date.year}  ${status.population} abitanti, ${status.funds} in cassa. ${plan.say}`);
    for (const a of plan.actions) { const r = await call(a.name, a.input); story.actions++; if (!r.ok) story.refused++; if (r.pending) story.waiting++; results.push({ name: a.name, input: a.input, ok: r.ok, ...(a.key ? { key: a.key } : {}), ...(r.pending ? { waiting_for_a_yes: r.data.proposal } : r.ok ? (kind[a.name] === 'read' ? { answer: (REGISTRY[a.name]?.text ? REGISTRY[a.name].text(r.data) : JSON.stringify(r.data)).slice(0, ANSWER) } : r.data.needs || r.data.note ? { warning: r.data.needs || r.data.note } : {}) : { error: r.error.message, hint: r.error.hint }) }); if (!r.ok) log(`  rifiutato ${a.name}: ${r.error.message}`); }
    if (plan.stop) { story.why = 'l\'ha deciso il giocatore'; break; }
    if (plan.actions.length && plan.actions.every(a => kind[a.name] === 'read') && ++looks < LOOKS) { turn--; continue; } looks = 0; // it has only looked: now it can decide
    // time: may be the person's own to give; then the player waits for it to pass, and gives up when it does not
    const go = await call('advance', { days, until: 'event' }); if (go.error?.code === 'not_allowed' && await passed(get, status.date.total_days, days, patience)) { blind = 0; continue; } if (go.pending && (await call('proposals', { id: go.data.proposal, wait: patience })).data?.status === 'done') blind = 0; else if (go.pending || !go.ok) { if (++blind >= 3) { story.why = go.pending ? 'il passare del tempo aspetta il sì di qualcuno' : go.error.message; break; } await new Promise(r => setTimeout(r, 1000)); } else blind = 0;
  }
  const end = await get('status'); return { ...story, population: end.population, funds: end.funds, approval: end.approval, date: end.date, problems: end.problems.map(p => p.title) };
}

/** Somebody is in the city, or the key may not touch the calendar: the days pass by themselves. True when at least one has. */
async function passed(get, from, days, patience) { const until = Date.now() + patience * 1000; let now = from; while (now < from + days && Date.now() < until) { await new Promise(r => setTimeout(r, 2000)); now = (await get('status')).date.total_days; } return now > from; }
/** A key on a server: it says why it acts, and what belongs to others becomes a proposal. */
export function seat(back, commands) {
  const acts = new Set(commands.filter(c => c.kind === 'write').map(c => c.name)); return async (name, input = {}) => { const i = acts.has(name) && !input.why ? { ...input, why: name === 'advance' ? 'Per oggi il lavoro è fatto' : 'Rimedio a un problema segnalato' } : input, r = await ask(back, name, i); return r.error?.code === 'not_yours' && acts.has(name) ? back.call(name, { ...i, propose: true }) : r; };
}

/** Not awaited at the top of the file: a model may import rules from here while this is running. */
async function main() {
  const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(`--${k}`); return i < 0 ? d : A[i + 1]; }, log = A.includes('--quiet') ? () => {} : t => console.log(t), actor = 'giocatore automatico'; let call, commands;
  try {
    if (opt('server')) { const back = remote(whereTo({ server: opt('server'), 'key-file': opt('key-file') }, process.env, console.error)); commands = await back.commands(); call = seat(back, commands); }
    else { const api = new CityApi(null, { actor }); call = (n, { why, propose, ...i } = {}) => api.call(n, i); const r = await call('new_game', JSON.parse(opt('new', '{"size":"small","seed":"prova","year":1950,"name":"Borgo Automatico"}'))); if (!r.ok) throw new Error(r.error.message); }
    const decide = opt('model') ? (await import(pathToFileURL(resolve(opt('model'))).href)).default : rules; if (typeof decide !== 'function') throw new Error('Il modulo indicato con --model deve esportare una funzione: export default async turn => ({ actions: [] })');
    console.log(JSON.stringify(await autoplay(call, { decide, commands, turns: +opt('turns', 24), days: +opt('days', 30), log }), null, 1)); process.exit(0);
  } catch (e) { console.error(e.message); process.exit(1); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
