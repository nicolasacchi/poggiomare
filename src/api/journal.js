// The logbook of a running city: who did what, and what happened, with cursors to read it in pieces.
// It listens to the public events of the game and stands beside exec, undo and the policy calls of that one game, so that the person's actions and
// the remote ones enter the same book. Nothing in the simulation depends on it.
import { TOOLS, ORDINANCES } from '../core/catalog.js';
import { DEPT_NAMES, SECTOR_NAMES } from '../core/sim/state.js';
import { cleanText } from '../core/commands.js';
import { called } from './names.js';

const LIMIT = 1500, SNAPS = 200;
const books = new WeakMap();
/** Bad news that asks for a decision; the others can wait for the end of the month. */
const ALARMS = new Set(['blackout', 'thirst', 'inTheRed', 'lastCall', 'commissionerIn', 'plantOld', 'plantExplodes', 'landfillSoon', 'landfillFull', 'roadCollapse', 'promiseBroken']), daysOf = d => d.year * 360 + d.month * 30 + d.day;
/** Things a mayor would stop the clock for. */
export const TURNING = new Set(['disaster', 'offer', 'honour', 'decision', 'question', 'scenario', 'gameover', 'strike']);
export const KINDS = { command: 'lavori', undo: 'lavori annullati', policy: 'tasse, fondi e ordinanze', money: 'prestiti e contratti', game: 'comandi sulla partita', note: 'messaggi dell\'aiutante', news: 'notizie', disaster: 'disastri', offer: 'proposte sul tavolo', honour: 'lodi', decision: 'scelte nei cantieri, e domande urgenti sulla scrivania', question: 'domande senza fretta sulla scrivania', work: 'fasi delle grandi opere', achievement: 'traguardi', unlock: 'novità costruibili', scenario: 'esito dello scenario', link: 'collegamenti coi vicini', land: 'terra nuova', modern: 'novità della città contemporanea', strike: 'scioperi', toast: 'avvisi', gameover: 'fine del mandato', council: 'settori e proposte', life: 'quartieri, linee, città vecchia, vita politica e risposte dalla scrivania' };
export const PERSON = 'persona';
const TAX = { R: 'case', C: 'botteghe', I: 'officine' };

export function journalOf(game) { let b = books.get(game); if (!b) books.set(game, b = new Journal(game)); return b; }
/** The same city goes on in another object (Game.widen): so does its book, with its cursors and whoever listens. */
export function carryBook(from, to) { const b = books.get(from); if (!b || from === to) return; books.delete(from); books.set(to, b); b.game = to; b.tap(); b.listen(); }

export class Journal {
  constructor(game) {
    this.game = game; this.epoch = Math.random().toString(36).slice(2, 7).padEnd(5, '0'); this.seq = 0; this.list = []; this.subs = new Set(); this.actor = null; this.snaps = new Map(); this.snapSeq = 0;
    this.added = {}; this.removed = {}; // buildings by type, since the book was opened
    this.tap(); this.listen();
  }
  get who() { return this.actor || PERSON; }
  get cursor() { return `${this.epoch}-${this.seq}`; }
  /** Runs fn on behalf of an actor: whatever it changes is signed with that name. */
  as(actor, fn) { const was = this.actor; this.actor = actor; try { return fn(); } finally { this.actor = was; } }
  write(kind, text, extra = {}) {
    const s = this.game.state, e = { seq: ++this.seq, kind, date: `${s.day}/${s.month + 1}/${s.year}`, text: cleanText(text, 240) };
    for (const k in extra) if (extra[k] !== undefined && extra[k] !== null) e[k] = extra[k];
    this.list.push(e); if (this.list.length > LIMIT) this.list.splice(0, this.list.length - LIMIT);
    for (const f of [...this.subs]) { try { f(e); } catch (err) { console.warn('ascoltatore del registro', err); } }
    return e;
  }
  told(text) { const s = this.game.state, day = `${s.day}/${s.month + 1}/${s.year}`; return this.list.slice(-6).some(e => e.date === day && !e.actor && (e.text === text || e.text.startsWith(`${text}. `) || text.endsWith(`: ${e.text}`))); }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  /** Entries after a cursor. reset = the cursor belongs to another city, or is too old to be continuous. */
  since(cursor, { kinds, limit = 60 } = {}) {
    let from = 0, reset = false, snap = null;
    if (cursor !== undefined && cursor !== null && cursor !== '') { const m = /^([a-z0-9]{5})-(\d{1,9})(?:\.(\d{1,9}))?$/.exec(cursor); if (!m || m[1] !== this.epoch || +m[2] > this.seq) reset = true; else { from = +m[2]; snap = this.snaps.get(+m[3]) || null; } }
    if (!reset && from && this.list.length && this.list[0].seq > from + 1) reset = true;
    const all = this.list.filter(e => e.seq > from && (!kinds || kinds.includes(e.kind))), out = all.slice(0, limit);
    return { from, snap, reset, entries: out, more: all.length - out.length, cursor: out.length < all.length ? `${this.epoch}-${out.at(-1).seq}` : this.cursor };
  }
  /** Photographs the figures at this point, so that a later reader can be told the differences. */
  mark(figures) {
    // several readers may stop at the same entry on different days: each cursor names its own photograph
    const last = this.snaps.get(this.snapSeq), text = JSON.stringify([figures, this.added, this.removed]); if (last?.seq !== this.seq || last.text !== text) { this.snaps.set(++this.snapSeq, { seq: this.seq, text, figures, added: { ...this.added }, removed: { ...this.removed } }); if (this.snaps.size > SNAPS) this.snaps.delete(this.snaps.keys().next().value); }
    return `${this.cursor}.${this.snapSeq}`;
  }

  tap() {
    const g = this.game, J = this, wrap = (name, after) => { const orig = g[name]; if (typeof orig !== 'function') return; g[name] = function (...a) { const token = after.before?.(a), r = orig.apply(this, a); after(r, a, token); return r; }; };
    wrap('exec', (r, [cmd]) => {
      const w = g.world, t = TOOLS[cmd?.tool]; if (!r?.ok || !t || t.id === 'query') return;
      const pts = Array.isArray(cmd.points) && cmd.points[0], x = cmd.x0 ?? pts?.x ?? pts?.[0], y = cmd.y0 ?? pts?.y ?? pts?.[1], flat = cmd.x1 === undefined || (cmd.x1 === x && (cmd.y1 ?? y) === y);
      const e = J.write('command', `${t.name}${t.id === 'rubble' ? '' : ` a ${called(w, x, y)}${flat ? '' : ` fino a ${called(w, cmd.x1, cmd.y1 ?? y)}`}`}`, { actor: J.who, tool: t.id, x: x - w.ox, y: y - w.oy, cost: r.cost || undefined });
      const top = g.undoStack?.at(-1); if (top && !top.actor && !t.id.startsWith('dispatch_')) { top.actor = J.who; top.seq = e.seq; }
    });
    wrap('undo', Object.assign((ok, _, { top, funds }) => { const back = Math.round(g.state.funds - funds); if (ok && top) top.undone = true; if (ok && top) J.write('undo', `Annullato: ${J.list.find(e => e.seq === top.seq)?.text || 'ultimo lavoro'}`, { actor: J.who, of: top.seq, by: top.actor, cost: back ? -back : undefined }); }, { before: () => ({ top: g.undoStack?.at(-1), funds: g.state.funds }) }));
    // changes of src/core/life: how.text says in Italian what was done, how.x and how.y (places) where
    wrap('live', (r, [id, , how = {}]) => {
      if (!r?.ok) return; const w = g.world, e = J.write('life', how.text || 'Cambiata una scelta della città', { actor: J.who, of: undefined, slot: id, cost: r.cost || undefined, ...(Number.isFinite(how.x) && Number.isFinite(how.y) ? { x: how.x - w.ox, y: how.y - w.oy } : {}) });
      const top = how.undo === false ? null : g.undoStack?.at(-1); if (top?.life && !top.actor) { top.actor = J.who; top.seq = e.seq; }
    });
  }
  /** The desk of docs/VITA2.md: a question laid, answered, or closed by its term. Of what is for one office only, that something came and was answered. */
  matter({ op, id, kind, title, label, then, urgency }, at) {
    const name = kind === 'private' ? 'Una lettera riservata per il sindaco' : title; if (!name || op === 'gone') return; const about = kind === 'private' ? undefined : kind;
    if (op === 'open') this.write(urgency > 1 ? 'decision' : 'question', `Sulla scrivania: ${name}`, { id, what: about, ...at }); else this.write('life', op === 'answered' ? `${name}: ${label ?? 'ha avuto risposta'}` : `${name}: nessuno ha risposto.${then ? ` ${then}` : ''}`, { id, what: about, ...(op === 'answered' && this.who ? { actor: this.who, ...(kind === 'private' ? { why: '' } : {}) } : {}), ...at }); // who answers has played, person or program; the reason of a program about a private letter is private too
  }
  listen() {
    const g = this.game, on = (e, f) => g.on(e, f), at = o => (Number.isFinite(o?.x) ? { x: Math.round(o.x) - g.world.ox, y: Math.round(o.y) - g.world.oy } : {}); // the book speaks in names: it outlives the frame
    on('building', ({ op, b }) => { if (op === 'add') this.added[b.type] = (this.added[b.type] || 0) + 1; else if (op === 'remove') this.removed[b.type] = (this.removed[b.type] || 0) + 1; });
    on('policy', ({ kind, key, value }) => this.write('policy', kind === 'tax' ? `Tassa ${TAX[key] || SECTOR_NAMES[key] || key} al ${value}%` : kind === 'funding' ? `Fondi ${DEPT_NAMES[key] || key} al ${value}%` : `${ORDINANCES.find(o => o.id === key)?.name || key}: ${value === true ? 'in vigore' : value === false ? 'ritirata' : value}`, { actor: g.decreed ? undefined : this.who }));
    on('news', n => {
      if (this.told(n.headline)) return; // the paper repeats what a goal or the modern city has just announced
      // the same trouble told again month after month is an alarm only the first time; the outcome of a vote always is
      const alarm = n.type === 'vote' || ALARMS.has(n.type) && !this.game.state.news.some(q => q !== n && q.type === n.type && q.x === n.x && daysOf(n.date) - daysOf(q.date) < 180); this.write('news', alarm && n.body ? `${n.headline}. ${n.body}` : n.headline, { tone: n.tone, ...(alarm ? { alarm: true } : {}), ...at(n) });
    });
    on('disaster', ({ phase, d }) => { if (phase !== 'move') this.write('disaster', `${d.name || d.type}: ${phase === 'start' ? 'in corso' : 'cessato allarme'}`, { phase, ...at(d) }); });
    on('offer', o => this.write('offer', o.title, { id: o.id, ...at(o) }));
    on('matter', e => this.matter(e, at(e)));
    on('honour', p => this.write('honour', 'La città ha meritato una lode: scegli una di tre opere', { id: p.id }));
    on('work', e => this.write(e.kind === 'choice' ? 'decision' : 'work', e.kind === 'choice' ? 'Un cantiere aspetta una decisione' : `${e.name}: ${e.title}`, { id: e.b?.id, ...at(e.b) }));
    on('achievement', a => this.write('achievement', a.name)); on('unlock', u => this.write('unlock', `Ora si può costruire: ${u.name || u.what}`, { what: u.what }));
    on('scenario', e => { if (e.status === 'won' || e.status === 'lost') this.write('scenario', e.status === 'won' ? 'Scenario vinto' : 'Scenario perso', { status: e.status }); });
    on('land', p => { const { x0, y0, x1, y1 } = g.world.namedBounds(); this.write('land', `La terra si allarga verso ${['nord', 'est', 'sud', 'ovest'][p.side]}: ora va da x=${x0} a x=${x1} e da y=${y0} a y=${y1}`, { side: 'NESW'[p.side] }); });
    on('link', l => this.write('link', `Collegamento con ${l.name}`, { link: l.kind })); on('gameover', p => this.write('gameover', p?.text || 'Il mandato è finito'));
    on('toast', t => this.write(/^Sciopero/.test(t.text) ? 'strike' : 'toast', t.text, { tone: t.tone, ...at(t) }));
    on('modern', e => this.write('modern', [e?.title, e?.text].filter(Boolean).join('. ') || e?.name || String(e?.kind || 'novità'), { what: e?.kind, tone: e?.tone, ...(e?.tone === 'bad' ? { alarm: true } : {}), ...at(e) }));
  }
}
