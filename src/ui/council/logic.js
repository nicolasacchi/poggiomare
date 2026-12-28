// Pure: what the council means for a page. Who holds what, which tools are of others, what waits for an answer, what is said to whom. The table is src/core/council/departments.js; the last word is the server's.
import { DEPARTMENTS, DEPT_IDS, deptOfTool } from '../../core/council/departments.js';
import { toolsOf } from '../catalogue.js';
import { money, fmt } from '../dom.js';

/** Is there anybody else at the table, a person or a program? Alone, nothing about departments is shown. */
export const inCompany = people => (people?.members?.length || 0) > 1 || (people?.agents?.length || 0) > 0;
/** Departments of a person now: those nobody was given are the mayor's, and the server has already written it. */
export const seatsOf = (people, id) => DEPT_IDS.filter(d => people?.seats?.[d]?.id === id);
export const firstDept = (people, id) => seatsOf(people, id)[0] || null;
/** The department a tool belongs to when it is not one of ours; null for ours and for those of everybody. mine: a list of departments, or null when there is nobody else. */
export function deptIfForeign(toolId, mine) { const d = mine && deptOfTool(toolId); return d && !mine.includes(d) ? d : null; }
/** Drawers with at least one tool of ours or of everybody, and those where every tool is of others. */
export function foldGroups(groups, mine) {
  if (!mine) return { own: [...groups], rest: [] }; const own = groups.filter(g => toolsOf(g).some(t => !deptIfForeign(t.id, mine))); return { own, rest: groups.filter(g => !own.includes(g)) };
}
/** The tools of a drawer: ours first, those of the others by department. */
export function splitTools(tools, mine) {
  const own = [], rest = new Map(); for (const t of tools) { const d = deptIfForeign(t.id, mine); if (!d) own.push(t); else rest.set(d, [...(rest.get(d) || []), t]); } return { own, rest: [...rest].map(([dept, list]) => ({ dept, tools: list })) };
}

/** What a department has used of its ceiling: the price paid and a twelfth of what lasts, as the gate counts it. */
const used = b => (b.ceiling === undefined ? b.spent || 0 : Math.max(0, b.ceiling - (b.left ?? b.ceiling)));
/** The line of the bar: { text, share, tight }. With more departments, the one nearest to its ceiling is named. share: 0..1 or null without ceilings. */
export function purse(mine, books = {}) {
  const spent = mine.reduce((a, d) => a + (books?.[d]?.spent || 0), 0), caps = mine.filter(d => books?.[d]?.ceiling !== undefined).map(d => ({ d, b: books[d], share: books[d].ceiling > 0 ? Math.min(1, used(books[d]) / books[d].ceiling) : 1 })).sort((p, q) => q.share - p.share), top = caps[0];
  if (!mine.length) return { text: 'Aspetti un settore', share: null, tight: false }; if (!top) return { text: `${money(spent)} questo mese`, share: null, tight: false };
  const line = `${money(used(top.b))} di ${money(top.b.ceiling)}`; return { text: mine.length === 1 ? line : `${DEPARTMENTS[top.d].name}: ${line}`, share: top.share, tight: top.share >= 0.85 };
}
/** What we take care of, in a few words. */
export const titleOf = mine => (!mine.length ? 'Nessun settore' : mine.length === 1 ? DEPARTMENTS[mine[0]].name : mine.length === DEPT_IDS.length ? 'Tutti i settori' : `${mine.length} settori`);

/** Proposals: those that wait for our answer, our own, and the ones between others. Oldest first. */
export function sortProposals(list, you, mine) {
  const out = { ask: [], own: [], other: [] }; for (const p of [...list].sort((a, b) => a.id - b.id)) out[p.needs.some(d => mine.includes(d) && !p.given.includes(d)) ? 'ask' : p.by.id === you ? 'own' : 'other'].push(p); return out;
}
/** What it costs, now and then. */
export function priceText({ cost, yearly }) { const y = Math.round(yearly || 0), run = y > 0 ? `${money(y)} l’anno` : y < 0 ? `${money(-y)} l’anno risparmiati` : ''; return cost > 0 ? money(cost) + (run && `, poi ${run}`) : run || 'Gratis'; }
/** The tile a marker stands on, in names, or null for what has no place. */
export function spotOf({ command, input }) {
  const j = command === 'batch' ? input.jobs?.[0] : input; if (!j) return null; if (j.points?.length) { const p = j.points[j.points.length >> 1]; return Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }; }
  if (j.tool === 'rubble') return null; if (Number.isFinite(j.x0) && Number.isFinite(j.y0)) return { x: Math.floor((j.x0 + (j.x1 ?? j.x0)) / 2), y: Math.floor((j.y0 + (j.y1 ?? j.y0)) / 2) }; return Number.isFinite(j.x) && Number.isFinite(j.y) ? { x: j.x, y: j.y } : null;
}
/** How long it has been waiting, and how long it still may. */
export function ageText(p, today, most = 60) { const n = Math.max(0, today - p.day), left = Math.max(0, most - n); return `${n === 0 ? 'Di oggi' : n === 1 ? 'Di ieri' : `Da ${n} giorni`}${left <= 15 ? `, scade ${left <= 1 ? 'domani' : `fra ${left} giorni`}` : ''}`; }
/** Who has to say yes, with names. */
export function deciders(p, people) { return p.needs.filter(d => !p.given.includes(d)).map(d => `${DEPARTMENTS[d].name}${people.seats?.[d]?.name ? ` (${people.seats[d].name})` : ''}`).join(' e '); }

/** How a proposal of ours ended, for the slip and for the list: { text, tone } or null when it is not for us. log: lines of the register, where the reason of a no is written. */
export function outcome(o, you, log = []) {
  if (o.by?.id !== you) return null; const who = o.who?.name || 'Chi decide', what = `«${o.text}»`;
  if (o.state === 'done') return o.who?.id === you ? null : { text: `${who} ha detto sì. Fatto: ${o.text}`, tone: 'good' };
  if (o.state === 'rejected') { const why = log.findLast?.(e => e.kind === 'council' && e.why && e.by === o.who?.name && o.text.startsWith(e.text.slice(e.text.indexOf(': ') + 2)))?.why; return { text: `${who} ha detto no a ${what}${why ? `: ${why}` : '.'}`, tone: 'warn' }; }
  if (o.state === 'failed') return { text: `${what} non si può più fare: ${o.error || 'le cose sono cambiate.'}`, tone: 'warn' }; if (o.state === 'expired') return { text: `Nessuno ha risposto a ${what}: la proposta è scaduta.`, tone: 'info' }; return null;
}
/** What the page says when something new waits for us. fresh: proposals not seen before. */
export function newsText(fresh) { return !fresh.length ? null : fresh.length === 1 ? `${fresh[0].by.name} propone: ${fresh[0].text}` : `${fresh.length} proposte aspettano te.`; }

/** The others around the table: { id, name, dept, here, x, y, paused }, those present first. */
export function faces(people, you) {
  const here = new Map((people.here || []).map(p => [p.id, p])), stop = new Set((people.clock?.pauses || []).map(p => p.id)); const all = new Map((people.members || []).map(m => [m.id, m])); for (const p of here.values()) if (!all.has(p.id)) all.set(p.id, p);
  return [...all.values()].filter(m => m.id !== you).map(m => { const h = here.get(m.id); return { id: m.id, name: m.name, mayor: !!m.mayor, dept: firstDept(people, m.id), here: !!h, ...(Number.isFinite(h?.x) ? { x: h.x, y: h.y } : {}), paused: stop.has(m.id) }; }).sort((a, b) => b.here - a.here);
}
export const initial = name => ([...String(name || '?').trim()][0] || '?').toLocaleUpperCase('it');

export const LINES = [['work', 'Lavori'], ['say', 'Messaggi'], ['all', 'Tutto']];
/** Lines of the register, newest first. what: 'work' (whoever did something), 'say' (messages, seats and proposals), 'all' (the news of the city too). */
export function lines(log, what = 'work') { return log.filter(e => what === 'all' || (what === 'say' ? e.kind === 'note' || e.kind === 'council' : !!e.by)).reverse(); }
/** The last thing a program did, of what the page knows. */
export const lastOf = (log, key) => log.findLast?.(e => e.who === `k${key}`) || null;

/** A ceiling as written in a field: a number, null for none, undefined when it makes no sense. */
export function florins(text) { const t = String(text ?? '').replace(/[\sƒ.]/g, '').trim(); if (!t) return null; const v = Number(t.replace(',', '.')); return Number.isFinite(v) && v >= 0 && v <= 1e9 ? Math.round(v) : undefined; }

export const MODES = [['guarda', 'Guarda', 'Legge tutto e non cambia nulla.'], ['propone', 'Propone', 'Prepara i lavori. Partono quando una persona dice di sì.'], ['agisce', 'Agisce', 'Fa da sola entro il tetto. Scrive sempre il perché nel registro.']];
export const DAYS = [[7, 'Una settimana'], [30, '30 giorni'], [90, '90 giorni'], [180, '180 giorni']];
/** What is missing before a key can be asked for, or null. */
export function keyProblem({ depts, mode, ceiling }) { return !depts.length ? 'Scegli almeno un settore.' : ceiling === undefined ? 'Il tetto è un numero di fiorini.' : mode === 'agisce' && ceiling === null ? 'Per agire da sola serve un tetto di spesa al mese.' : null; }
/** The address of the door for programs, or null when it is closed. door: what region/me says; proxy: the server stands behind a login, and only who runs it knows its address in the house. */
export const doorOf = (door, proxy) => (door?.port ? `http://${proxy ? 'INDIRIZZO-IN-CASA' : '127.0.0.1'}:${door.port}` : null);
/** What to type. The key never goes on the command line: the first line waits for it to be pasted and does not show it. */
export const commandLines = url => ({ key: 'read -rs POGGIOMARE_KEY && export POGGIOMARE_KEY', status: `node bin/poggiomare.mjs status --server ${url}`, mcp: `node bin/poggiomare.mjs mcp --server ${url}` });
export const untilText = (t, now = Date.now()) => { const d = Math.ceil((t - now) / 864e5); return d <= 0 ? 'scaduta' : d === 1 ? 'scade entro domani' : `scade fra ${fmt(d)} giorni`; };
