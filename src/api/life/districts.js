// A - Quartieri (docs/VITA.md, 2).
import { obj, int, pick, flag } from '../schema.js';
import { look, act, ground, DISTRICT, NAME } from './common.js';
import { RULE_DEPT, byId } from '../../core/life/districts.js';
import { tilesOf, takeNumber, colourFor, nameKey, FULL } from '../../core/life/districts-draw.js';
import { suggest } from '../../core/life/districts-suggest.js';
import { COLOURS } from '../../core/life/districts-palette.js';
import { RULES, RULE_NAMES, RANGE, factsOf, noteOf, valueOf, sayValue } from '../../core/life/districts-rules.js';
import { guarded, careOf, lift, isOld } from '../../core/life/heritage.js';
import { cleanLabel } from '../../core/life/words.js';
import { MOST_DISTRICTS } from '../../core/life/shapes.js';
import { ISSUES } from '../../core/sim/approval.js';
import { fmt } from '../../core/sim/util.js';

/** Tiles one stroke or rectangle may take: as many as a zone of the server (LIMITS of the protocol), so that a hand on the page and a program have the same. */
const MOST = 65536;
const COLOR = () => int('Colore, dalla tavolozza dei quartieri', 0, 31), blank = () => ({ next: 1, list: [] });
const quoted = d => `«${d.name}»`, named = (ctx, id) => byId(ctx.s, id) || ctx.fail('not_found', `Il quartiere ${id} non c'è.`, 'I quartieri, con i loro numeri, sono in districts.'), of = (ctx, id) => { const d = byId(ctx.s, id); return d ? quoted(d) : `numero ${id}`; };
const span = (a, b) => Math.abs((b ?? a) - a) + 1;
/** The tiles asked for, already limited: a refusal comes before any work. need: a command without a place makes no sense. */
function drawn(ctx, i, need) {
  const pairs = (i.x0 === undefined) === (i.y0 === undefined) && (i.x1 === undefined) === (i.y1 === undefined); if (!pairs || i.x1 !== undefined && i.x0 === undefined) ctx.fail('invalid_input', 'Le coordinate vanno a coppie: x0 con y0, x1 con y1.');
  if (i.x0 === undefined && !i.points) { if (need) ctx.fail('invalid_input', 'Manca il posto.', 'Indica x0, y0, x1 e y1 per un rettangolo, oppure points e radius per una pennellata.'); return []; }
  let n = 0; if (i.points) { let len = 1; for (let k = 1; k < i.points.length; k++) len += Math.max(Math.abs(i.points[k][0] - i.points[k - 1][0]), Math.abs(i.points[k][1] - i.points[k - 1][1])); n = len * (2 * (i.radius || 0) + 1) ** 2; } else { const w = ctx.w, x = [i.x0, i.x1 ?? i.x0].map(v => Math.max(w.x0, Math.min(w.x1 - 1, v))), y = [i.y0, i.y1 ?? i.y0].map(v => Math.max(w.y0, Math.min(w.y1 - 1, v))); n = span(...x) * span(...y); }
  if (n > MOST) ctx.fail('too_big', `Il disegno è troppo grande: ${fmt(n)} caselle, al massimo ${fmt(MOST)}.`, 'Dividilo in rettangoli più piccoli.');
  const tiles = tilesOf(ctx.w, i); if (!tiles.length) ctx.refuse('Fuori dalla mappa'); return tiles;
}
/** A name nobody else has. id: whose it is already. */
function free(ctx, name, id) {
  const t = cleanLabel(name, 40); if (!t) ctx.fail('invalid_input', 'Il nome è vuoto.', 'Scrivi un nome di almeno una lettera.'); const twin = ctx.s.districts?.list.find(d => d.id !== id && nameKey(d.name) === nameKey(t)); if (twin) ctx.refuse(`C'è già un quartiere ${quoted(twin)}: scegli un altro nome`); return t;
}
/** How many buildings are no longer protected by an old town when `is` (tile -> does the rule hold there now) becomes what `will` says. */
function losing(ctx, will) { const { w, game } = ctx, n = w.size; let k = 0; for (const b of w.buildings.values()) { const i = b.y * n + b.x, d = w.district?.[i]; if (d && !b.guard && byId(ctx.s, d)?.rules?.historic && !will(i, d) && guarded(game, b)) k++; } return k; }
const memory = (ctx, slot, n) => { const l = lift(ctx.s, slot.lifted, n); if (l) slot.lifted = l; };
const holds = rules => !!rules?.historic;
/** Who else had these tiles: { id, name, tiles }. */
const taken = (ctx, tiles, but) => { const c = {}; for (const i of tiles) { const d = ctx.w.district?.[i]; if (d && d !== but) c[d] = (c[d] || 0) + 1; } return Object.entries(c).map(([id, n]) => ({ id: +id, name: byId(ctx.s, +id)?.name, tiles: n })); };
const middle = (w, tiles) => { let x = 0, y = 0; for (const i of tiles) { x += i % w.size; y += (i / w.size) | 0; } return tiles.length ? { x: Math.round(x / tiles.length), y: Math.round(y / tiles.length) } : {}; };

/** A district as it is told: with `whole` also the reasons, what each rule does here and what its window needs to weigh another. */
function told(ctx, d, whole, tiles) {
  const { f } = d, out = { id: d.id, name: d.name, color: d.color, color_name: COLOURS[d.color].name, tiles: (tiles ?? count(ctx.w))[d.id], rules: { ...d.rules } }, by = ctx.host.holders?.(d.id); if (by?.length) out.held_by = by;
  if (f) out.figures = { people: f.people, jobs: f.jobs, ...(f.value === undefined ? {} : { value: f.value, mood: f.mood, traffic: f.traffic }), income: f.income ?? 0, expense: f.expense ?? 0 }; else out.note = 'I conti di questo quartiere arrivano il mese prossimo.';
  if (!whole) return out; const facts = theFacts(ctx, d); out.problems = (f?.why || []).slice(0, 5).map(k => ISSUES[k] || k); out.effects = RULES.filter(k => d.rules?.[k] !== undefined).map(k => { const q = noteOf(k, d.rules[k], facts); return { rule: k, title: RULE_NAMES[k], value: d.rules[k], gives: q.good, costs: q.bad, ...(q.yearly ? { yearly_cost: Math.round(q.yearly) } : {}) }; }); out.facts = facts; return out;
}
const count = w => { const k = new Array(256).fill(0); if (w.district) for (let y = w.y0; y < w.y1; y++) for (let i = y * w.size + w.x0, to = y * w.size + w.x1; i < to; i++) k[w.district[i]]++; return k; };
/** factsOf, with the old buildings of the district and what their care asks. */
function theFacts(ctx, d) { const { w, s, game } = ctx, f = factsOf(game, d); f.old = 0; f.care = 0; const fund = (s.heritage?.fund ?? 100) / 100; for (const b of w.buildings.values()) if (w.district?.[b.y * w.size + b.x] === d.id && (b.decay !== undefined || isOld(s, b))) { f.old++; const whole = guarded(game, b) ? careOf(game, b) : careOf(game, b) / 0.3; f.care += whole * fund; } f.care = Math.round(f.care); return f; }

const place = i => (i.points ? `, lungo ${i.points.length} punti da ${i.points[0].join(',')}` : i.x0 === undefined ? '' : `, da ${i.x0},${i.y0} a ${i.x1 ?? i.x0},${i.y1 ?? i.y0}`);
export const DISTRICTS = [
  look('districts', 'I quartieri', 'I quartieri della città: numero, nome, regole in vigore e conti (abitanti, lavoro, valore, umore, traffico, entrate e spese). Con district uno solo, con i motivi del suo umore.', () => obj({ district: DISTRICT('Numero del quartiere') }),
    (ctx, i) => { if (i.district !== undefined) return told(ctx, named(ctx, i.district), true); const l = ctx.s.districts?.list ?? [], tiles = count(ctx.w); return { count: l.length, most: MOST_DISTRICTS, districts: l.map(d => told(ctx, d, false, tiles)) }; }),
  act('create_district', 'Nuovo quartiere', 'Crea un quartiere, vuoto o già disegnato sulle caselle indicate. Le caselle di un altro quartiere passano a questo.', () => obj({ name: NAME('Nome'), color: COLOR(), ...ground() }, ['name']),
    (ctx, i) => {
      const name = free(ctx, i.name), tiles = drawn(ctx, i), from = taken(ctx, tiles), text = `Nuovo quartiere «${name}»`; if ((ctx.s.districts?.list.length || 0) >= MOST_DISTRICTS) ctx.refuse(FULL); const set = new Set(tiles), lost = losing(ctx, t => !set.has(t)); let made;
      ctx.live('districts', (s, edit) => { const id = takeNumber(s); made = { id, name, color: i.color ?? colourFor(ctx.w, s, tiles) }; s.list.push(made); s.list.sort((a, b) => a.id - b.id); for (const t of tiles) edit.district(t, id); memory(ctx, s, lost); }, { blank, text, ...middle(ctx.w, tiles) });
      return { district: made.id, name, color: made.color, tiles: tiles.length, ...(from.length ? { taken_from: from } : {}) };
    }, { say: i => `Nuovo quartiere «${i.name}»${place(i)}`, example: { name: 'Porto Vecchio', x0: 10, y0: 10, x1: 30, y1: 24 } }),
  act('edit_district', 'Nome e colore di un quartiere', 'Cambia nome o colore di un quartiere.', () => obj({ district: DISTRICT('Numero del quartiere'), name: NAME('Nome nuovo'), color: COLOR() }, ['district']),
    (ctx, i) => {
      const d = named(ctx, i.district); if (i.name === undefined && i.color === undefined) ctx.fail('invalid_input', 'Non hai detto che cosa cambiare.', 'Indica name, color o tutti e due.'); const name = i.name === undefined ? d.name : free(ctx, i.name, d.id), color = i.color ?? d.color;
      if (name !== d.name || color !== d.color) ctx.live('districts', s => { Object.assign(s.list.find(q => q.id === d.id), { name, color }); }, { text: name === d.name ? `Quartiere ${quoted(d)}: colore ${COLOURS[color].name}` : `Il quartiere ${quoted(d)} ora si chiama «${name}»` }); return { district: d.id, name, color };
    }, { say: (i, ctx) => `Quartiere ${of(ctx, i.district)}: ${[i.name !== undefined && `nome «${i.name}»`, i.color !== undefined && `colore ${COLOURS[i.color].name}`].filter(Boolean).join(', ')}`, example: { district: 1, name: 'La Marina' } }),
  act('paint_district', 'Disegna un quartiere', 'Aggiunge caselle a un quartiere, con un rettangolo o a mano libera. erase le toglie: restano senza quartiere.', () => obj({ district: DISTRICT('Numero del quartiere'), ...ground(), erase: flag('true per togliere le caselle', false) }, ['district']),
    (ctx, i) => {
      const d = named(ctx, i.district), all = drawn(ctx, i, true), D = ctx.w.district, tiles = all.filter(t => ((D?.[t] ?? 0) === d.id) === i.erase); if (!tiles.length) ctx.refuse(i.erase ? `Qui non c'è niente del quartiere ${quoted(d)}` : `Qui è già tutto del quartiere ${quoted(d)}`);
      const from = i.erase ? [] : taken(ctx, tiles, d.id), set = new Set(tiles), lost = losing(ctx, t => !set.has(t) || !i.erase && holds(d.rules)); ctx.live('districts', (s, edit) => { for (const t of tiles) edit.district(t, i.erase ? 0 : d.id); memory(ctx, s, lost); }, { text: i.erase ? `Quartiere ${quoted(d)}: ${fmt(tiles.length)} caselle in meno` : `Quartiere ${quoted(d)}: ${fmt(tiles.length)} caselle in più`, ...middle(ctx.w, tiles) });
      return { district: d.id, tiles: tiles.length, erased: i.erase, ...(from.length ? { taken_from: from } : {}) };
    }, { say: (i, ctx) => `${i.erase ? 'Toglie caselle al' : 'Allarga il'} quartiere ${of(ctx, i.district)}${place(i)}`, example: { district: 1, x0: 10, y0: 10, x1: 20, y1: 14 } }),
  act('merge_districts', 'Unisci due quartieri', 'Le caselle di from passano a into, che tiene nome e regole; from sparisce.', () => obj({ from: DISTRICT('Quartiere che sparisce'), into: DISTRICT('Quartiere che resta') }, ['from', 'into']),
    (ctx, i) => {
      const a = named(ctx, i.from), b = named(ctx, i.into); if (a === b) ctx.refuse('Un quartiere non si unisce con se stesso'); const lost = holds(b.rules) ? 0 : losing(ctx, (t, d) => d !== a.id), tiles = mine(ctx.w, a.id);
      ctx.live('districts', (s, edit) => { s.list = s.list.filter(q => q.id !== a.id); for (const t of tiles) edit.district(t, b.id); memory(ctx, s, lost); }, { text: `Il quartiere ${quoted(a)} entra in ${quoted(b)}`, ...middle(ctx.w, tiles) }); return { district: b.id, name: b.name, tiles: tiles.length };
    }, { say: (i, ctx) => `Il quartiere ${of(ctx, i.from)} entra in ${of(ctx, i.into)} e ne prende le regole`, example: { from: 2, into: 1 } }),
  act('delete_district', 'Togli un quartiere', 'Toglie un quartiere e le sue regole. Non demolisce nulla.', () => obj({ district: DISTRICT('Numero del quartiere') }, ['district']),
    (ctx, i) => {
      const d = named(ctx, i.district), tiles = mine(ctx.w, d.id), lost = losing(ctx, (t, q) => q !== d.id); ctx.live('districts', (s, edit) => { s.list = s.list.filter(q => q.id !== d.id); for (const t of tiles) edit.district(t, 0); memory(ctx, s, lost); }, { text: `Tolto il quartiere ${quoted(d)}`, ...middle(ctx.w, tiles) }); return { district: d.id, name: d.name, tiles: tiles.length, ...(lost ? { no_longer_protected: lost } : {}) };
    }, { say: (i, ctx) => `Toglie il quartiere ${of(ctx, i.district)} e le sue regole`, example: { district: 2 } }),
  act('suggest_districts', 'Proponi i quartieri', 'Divide la città in quartieri secondo strade, acque e centri. dry_run li descrive soltanto; quelli che ci sono già non si toccano.', () => obj({ count: int('Quanti, circa', 2, 32, 6), dry_run: flag('Solo descriverli', false) }),
    (ctx, i) => {
      const has = ctx.s.districts?.list || [], room = MOST_DISTRICTS - has.length; if (!room) ctx.refuse(FULL); const plan = suggest(ctx.game, Math.min(room, i.count), has.map(d => d.name)); if (!plan.length) ctx.refuse(has.length ? 'Fuori dai quartieri che ci sono già non resta abbastanza città da dividere' : 'La città è ancora troppo piccola per dividerla: servono strade e case'); const list = (ids = []) => plan.map((p, k) => ({ ...(ids[k] ? { district: ids[k] } : {}), name: p.name, tiles: p.tiles.length, box: p.box })); if (i.dry_run) return { dry_run: true, districts: list() };
      const ids = []; ctx.live('districts', (s, edit) => { for (const p of plan) { const id = takeNumber(s); ids.push(id); s.list.push({ id, name: p.name, color: 0 }); for (const t of p.tiles) edit.district(t, id); } colours(ctx.w, s, plan, ids); s.list.sort((a, b) => a.id - b.id); }, { blank, text: `${plan.length === 1 ? 'Un quartiere nuovo' : `${plan.length} quartieri nuovi`}: ${plan.map(p => p.name).join(', ')}` }); return { districts: list(ids) };
    }, { say: i => `Divide la città in circa ${i.count} quartieri`, peek: i => i.dry_run, example: { count: 6 } }),
  act('set_district_rule', 'Una regola per un quartiere', 'Cambia una regola in un quartiere. value null la toglie: vale di nuovo quella della città. tax_r, tax_c e tax_i sono punti in più o in meno; height è l\'altezza massima (1-5); calm limita il traffico di passaggio; rentals è la quota massima di case ai turisti; historic protegge gli edifici; trade è il mestiere del quartiere e relief lo sconto sulle tasse di chi lo fa, se la città ha la vocazione.', () => obj({ district: DISTRICT('Numero del quartiere'), rule: pick('Regola', Object.keys(RULE_DEPT)), value: { type: ['integer', 'boolean', 'string', 'null'], description: `Valore, o null per togliere la regola. ${Object.entries(RANGE).map(([k, v]) => `${k}: ${v}`).join('; ')}`, maxLength: 24 } }, ['district', 'rule', 'value']),
    (ctx, i) => {
      const d = named(ctx, i.district), v = valueOf(i.rule, i.value), was = d.rules?.[i.rule] ?? null; if (v === undefined) ctx.fail('invalid_input', `value non va bene per ${i.rule}: serve ${RANGE[i.rule]}.`, 'Con null la regola si toglie.'); if ((i.rule === 'trade' || i.rule === 'relief') && !ctx.s.vocation) ctx.refuse('Questa regola fa parte di «Vocazione», spenta in questa città'); if (i.rule === 'relief' && v && !d.rules?.trade) ctx.refuse('Prima scegli il mestiere del quartiere'); const facts = theFacts(ctx, d), note = noteOf(i.rule, v, facts), before = noteOf(i.rule, was, facts), yearly = i.rule.startsWith('tax_') || i.rule === 'quiet' || i.rule === 'rentals' || i.rule === 'relief' ? 0 : Math.round(note.yearly - before.yearly);
      if (v === was) return { district: d.id, rule: i.rule, value: v, unchanged: true }; const lost = i.rule === 'historic' && !v ? losing(ctx, (t, q) => q !== d.id) : 0;
      ctx.live('districts', s => { const q = s.list.find(p => p.id === d.id), rules = { ...q.rules }; if (v === null) delete rules[i.rule]; else rules[i.rule] = v; if (!rules.trade) delete rules.relief; if (Object.keys(rules).length) q.rules = rules; else delete q.rules; memory(ctx, s, lost); }, { yearly: Math.max(0, yearly), text: `Quartiere ${quoted(d)}, ${RULE_NAMES[i.rule].toLowerCase()}: ${sayValue(i.rule, v)}` });
      return { district: d.id, rule: i.rule, value: v, gives: note.good, ...(note.bad ? { costs: note.bad } : {}), ...(note.yearly ? { yearly_cost: Math.round(note.yearly) } : {}), ...(lost ? { no_longer_protected: lost } : {}) };
    }, { say: (i, ctx) => `Quartiere ${of(ctx, i.district)}, ${RULE_NAMES[i.rule].toLowerCase()}: ${sayValue(i.rule, valueOf(i.rule, i.value) ?? null)}`, price: (ctx, i) => { const d = byId(ctx.s, i.district), v = valueOf(i.rule, i.value); return !d || v === undefined || !['calm', 'green', 'historic'].includes(i.rule) ? 0 : { yearly: Math.max(0, noteOf(i.rule, v, theFacts(ctx, d)).yearly) }; }, example: { district: 1, rule: 'height', value: 3 } }),
];
const mine = (w, id) => { const l = []; if (w.district) for (let y = w.y0; y < w.y1; y++) for (let i = y * w.size + w.x0, to = y * w.size + w.x1; i < to; i++) if (w.district[i] === id) l.push(i); return l; };
/** Colours for several new districts at once: each looks at the new ones beside it too. */
function colours(w, slot, plan, ids) {
  const at = new Map(); plan.forEach((p, k) => { for (const t of p.tiles) at.set(t, ids[k]); }); const done = new Set(); const seen = { size: w.size, inb: (x, y) => w.inb(x, y), district: new Proxy({}, { get: (_, t) => { const id = at.get(+t) ?? w.district?.[t] ?? 0; return ids.includes(id) && !done.has(id) ? 0 : id; } }) };
  plan.forEach((p, k) => { const others = { list: slot.list.filter(d => !ids.includes(d.id) || done.has(d.id)) }; slot.list.find(d => d.id === ids[k]).color = colourFor(seen, others, p.tiles); done.add(ids[k]); });
}
