// The people around the table: who holds which department now, and what each may still do this month. Seats, ceilings, members and keys come from the record of the city, which only the mayor changes;
// the counts live here and go back into that record. Nothing of this is in the save: the return to an old version brings back none of it.
import { DEPARTMENTS, DEPT_IDS } from './departments.js';
import { Ledger, monthOf } from './ledger.js';
import { officeOf } from '../life/politics.js';

/** Tiles of empty zoned land a department may take from Urbanistica in a month of the calendar without asking. */
export const FREE_ZONED = 8;
export const MODES = ['guarda', 'propone', 'agisce'];
const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined), SIGNS = 200;
export const purseOf = key => `#${key}`;
/** The account of what a member spends in his districts. */
export const plotOf = id => `@${id}`;

export class Council {
  constructor(meta = {}, books = {}) { this.ledger = new Ledger(books?.ledger); this.zoned = { month: 0, by: {}, ...books?.zoned }; this.steps = new Map(); this.signs = new Map(Array.isArray(books?.signs) ? books.signs : []); this.know(meta); }
  /** areas { member: { ids: [district], ceiling? } }: districts entrusted to a member (docs/VITA.md 1.6); a key may carry areas of its own. office: who governs after a vote, see sit().
   * owner, ownerName, members { id: { name } } (those who may come in now), seats { department: id }, ceilings { department: florins }, keys [{ id, name, by, depts, mode, ceiling, until }]. */
  know({ owner = 'sindaco', ownerName = 'Sindaco', members = {}, seats = {}, ceilings = {}, keys = [], areas = {}, office }) {
    this.owner = { id: owner, name: ownerName }; this.members = new Map(Object.entries(members).filter(([id]) => id !== owner).map(([id, m]) => [id, m.name])); this.seats = {}; for (const d of DEPT_IDS) { const id = own(seats, d); if (id && (this.members.has(id) || id === owner)) this.seats[d] = id; }
    this.areas = new Map(); for (const id of this.members.keys()) { const a = own(areas, id); if (Array.isArray(a?.ids) && a.ids.length) this.areas.set(id, { ids: a.ids.filter(Number.isInteger), ...(Number.isFinite(a.ceiling) && a.ceiling >= 0 ? { ceiling: a.ceiling } : {}) }); } if (office !== undefined) this.office = office;
    this.ceilings = {}; for (const d of DEPT_IDS) { const v = own(ceilings, d); if (Number.isFinite(v) && v >= 0) this.ceilings[d] = v; } this.keys = new Map(keys.map(k => [k.id, k])); for (const k of [...this.ledger.accounts.keys()]) if (k[0] === '#' && !this.keys.has(k.slice(1)) || k[0] === '@' && !this.members.has(k.slice(1))) this.ledger.forget(k);
  }
  /** Looks at who governs in the state of the game: call it before asking anything. */
  sit(state) { this.office = officeOf(state); return this; }
  /** Who has the powers of the mayor in the game now: whoever won the last vote and is still here, otherwise the owner. A program governs together with the person who made its key. Keys, invitations, versions and the end of the city are always of `owner`. */
  get mayor() { const id = this.office?.id; if (!id || id === this.owner.id) return this.owner; if (this.members.has(id)) return { id, name: this.members.get(id) }; const k = this.elected(id); return k ? { id: k.by, name: this.nameOf(k.by) } : this.owner; }
  elected(id) { return id[0] === 'k' ? this.key({ key: id.slice(1) }) : null; }
  /** Is this actor the one who governs? */
  governs(actor) { return actor.key ? !!this.office?.id && this.office.id === `k${actor.key}` && !!this.key(actor) : actor.id === this.mayor.id; }
  isIn(id) { return id === this.owner.id || this.members.has(id); }
  nameOf(id) { return id === this.owner.id ? this.owner.name : this.members.get(id); }
  /** A department nobody holds is the mayor's; accounts are always of whoever a vote has chosen. */
  seat(dept) { const m = this.mayor; return dept === 'sindaco' && m !== this.owner ? m.id : this.seats[dept] || m.id; }
  holder(dept) { const id = this.seat(dept); return { id, name: this.nameOf(id), ...(this.seats[dept] === id ? {} : { free: true }) }; }
  seatsOf(id) { return this.isIn(id) ? DEPT_IDS.filter(d => this.seat(d) === id) : []; }
  /**
   * The districts entrusted to an actor, among those that exist: Set, empty when none. To a member those the owner gave him; to a key those it carries, as long as its maker still has them. Whoever governs has them all; an owner who has lost the vote has none, nor have his keys.
   * It gives, inside those tiles only, building, zoning and the rules of the district for every department.
   */
  areasOf(actor, state) {
    const alive = new Set((state?.districts?.list || []).map(d => d.id)); if (!alive.size) return new Set(); const k = actor.key ? this.key(actor) : null; if (actor.key && !k) return new Set();
    const of = id => (id === this.mayor.id ? [...alive] : this.areas.get(id)?.ids || []), all = k ? (k.areas || []).filter(d => of(k.by).includes(d)) : this.areas.get(actor.id)?.ids || []; return new Set(all.filter(d => alive.has(d)));
  }
  /** Has this district been given to somebody, or to a key? Then making it larger gives him more land: whoever governs has to agree. */
  entrusted(id) { return [...this.areas.values()].some(a => a.ids.includes(id)) || [...this.keys.values()].some(k => k.areas?.includes(id)); }
  key(actor) { const k = actor?.key ? this.keys.get(actor.key) : null; return k && this.isIn(k.by) && (!k.until || k.until > Date.now()) ? k : null; }
  /** What an actor may decide at this very moment. A key: its departments, among those its maker still holds. */
  power(actor) { if (actor.key && this.governs(actor)) return new Set(this.seatsOf(this.key(actor).by)); if (actor.key) { const k = this.key(actor); return new Set(k ? this.seatsOf(k.by).filter(d => k.depts.includes(d)) : []); } return new Set(this.seatsOf(actor.id)); }
  /** Who can help with a department: for refusals. */
  help(depts) { return depts.map(d => { const h = this.holder(d); return { dept: d, name: DEPARTMENTS[d].name, id: h.id, person: h.name }; }); }

  // ---- land that others had zoned
  zoneLeft(dept, s) { const m = monthOf(s); return Math.max(0, FREE_ZONED - (this.zoned.month >= m ? this.zoned.by[dept] || 0 : 0)); }
  takeZone(dept, n, s, step) { const m = monthOf(s); if (this.zoned.month < m) { this.zoned = { month: m, by: {} }; this.steps.clear(); } this.zoned.by[dept] = (this.zoned.by[dept] || 0) + n; if (step !== undefined) this.steps.set(step, [dept, n]); }
  undone(step, back) { this.ledger.undo(step, back); const z = this.steps.get(step); if (z) { this.steps.delete(step); this.zoned.by[z[0]] = Math.max(0, (this.zoned.by[z[0]] || 0) - z[1]); } }

  // ---- signs: the world keeps only the words, here is who wrote them
  signed(x, y, text, actor) { if (!text) return; const k = `${x},${y}|${text}`; this.signs.delete(k); this.signs.set(k, { id: actor.id, name: actor.name }); if (this.signs.size > SIGNS) this.signs.delete(this.signs.keys().next().value); }
  authorOf(x, y, text) { return this.signs.get(`${x},${y}|${text}`) || null; }

  record(s) { return { ledger: this.ledger.save(monthOf(s)), zoned: this.zoned, signs: [...this.signs] }; }
  /** For the bar and the window: florins of the month and what was added to the yearly bill. */
  books(s) { const m = monthOf(s), out = {}; for (const d of DEPT_IDS) { const spent = Math.round(this.ledger.spent(d, m)), yearly = Math.round(this.ledger.yearly(d, m)), c = this.ceilings[d]; if (spent || yearly || c !== undefined) out[d] = { spent, yearly, ...(c !== undefined ? { ceiling: c, left: Math.max(0, Math.floor(c - this.ledger.used(d, m))) } : {}) }; } return out; }
  agents(s) { const m = monthOf(s), t = Date.now(); return [...this.keys.values()].filter(k => this.isIn(k.by) && (!k.until || k.until > t)).map(k => ({ id: k.id, name: k.name, by: { id: k.by, name: this.nameOf(k.by) }, depts: [...this.power({ key: k.id })], ...(k.areas?.length ? { areas: [...this.areasOf({ key: k.id }, s)] } : {}), mode: k.mode, spent: Math.round(this.ledger.spent(purseOf(k.id), m)), ...(k.ceiling !== undefined ? { ceiling: k.ceiling } : {}), until: k.until })); }
}
