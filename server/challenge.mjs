// The board of the challenge of the month on this server (docs/VITA.md, 6): sfide.json, beside server.json. Nothing of it leaves the server.
// A row { month, version, city, owner, score, won, days, who: 'people' | 'programs' | 'mixed', name, models?, attempt, late?, at }. The owner is known here only to count his attempts: it is never told.
import { cleanLine } from '../src/net/city-protocol.js';

const ROWS = 4000, OWNERS = 4000, MONTH = /^\d{4}-(0[1-9]|1[0-2])$/, WHO = ['people', 'programs', 'mixed'], obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
/** A row that can be believed, or null. */
export function cleanRow(q) {
  const { month, version, city, owner, score, won, days, who, name, models, attempt, late, at } = obj(q); if (!MONTH.test(month) || !Number.isInteger(version) || typeof city !== 'string' || typeof owner !== 'string' || !Number.isFinite(score) || !Number.isInteger(days) || !WHO.includes(who)) return null;
  return { month, version, city: city.slice(0, 64), owner: owner.slice(0, 80), score, won: !!won, days, who, name: cleanLine(name, 40) || 'Sindaco', ...(Array.isArray(models) && models.length ? { models: models.slice(0, 5).map(m => cleanLine(m, 40)).filter(Boolean) } : {}), attempt: Number.isInteger(attempt) && attempt > 0 ? attempt : 1, ...(late ? { late: true } : {}), at: Number.isFinite(at) ? at : 0 };
}
export class Board {
  constructor({ disk, log = () => {}, now = Date.now }) { Object.assign(this, { disk, log, now }); this.rows = []; this.tries = {}; this.tail = Promise.resolve(); }
  get file() { return this.disk.path('sfide.json'); }
  open() { const d = obj(this.disk.read(this.file, 'sfide')); this.rows = (Array.isArray(d.rows) ? d.rows : []).map(cleanRow).filter(Boolean).slice(-ROWS); this.tries = Object.assign(Object.create(null), Object.fromEntries(Object.entries(obj(d.tries)).filter(([, n]) => Number.isInteger(n) && n > 0).slice(-OWNERS))); return this; }
  save() { const p = this.tail.then(() => this.disk.write(this.file, 'sfide', { rows: this.rows, tries: this.tries })); this.tail = p.catch(e => this.log(`sfide.json non scritto: ${e.code || e.message}`)); return p; }
  /** Counts one more attempt of this owner at this month: the number of the attempt that begins now. */
  attempt(owner, month, version) { const k = `${month}/${version}/${owner}`, n = (this.tries[k] || 0) + 1; delete this.tries[k]; this.tries[k] = n; const all = Object.keys(this.tries); if (all.length > OWNERS) delete this.tries[all[0]]; this.save().catch(() => {}); return n; }
  /** A finished challenge; a city has one row only, and it does not change. */
  add(row) { const q = cleanRow({ ...row, at: this.now() }); if (!q || this.rows.some(r => r.city === q.city && r.month === q.month)) return null; this.rows.push(q); if (this.rows.length > ROWS) this.rows.shift(); this.save().catch(() => {}); return q; }
  /** Best first, without who owns what. me: marks one's own rows. */
  list({ month, version, me }) { return this.rows.filter(r => r.month === month && (version === undefined || r.version === version)).sort((a, b) => b.score - a.score || a.days - b.days || a.at - b.at).slice(0, 200).map(({ owner, city, ...r }) => ({ ...r, ...(owner === me ? { mine: true, city } : {}) })); }
}
