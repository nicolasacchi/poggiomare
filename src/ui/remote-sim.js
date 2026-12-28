// What only the simulation knows, for a city that lives on the server. The registers read it at once, as if it were here: the last answer comes back immediately, null while there is
// none yet, and a question leaves when it may have changed. `answer { key }` on the game says that something new has arrived; `track` tells which questions a register depends on.
import { findRoadAccess } from '../core/networks.js';
import { NET } from '../core/constants.js';
const FRESH = 900, PERSON = 60000, KEPT = 60, STREET = NET.ROAD | NET.TRAM | NET.BIKE;

export class RemoteSim {
  constructor(game) {
    this.g = game; this.kept = new Map(); this.reading = null; const self = this; this.remote = true;
    this.honours = { report: () => this.get('honours', 'honours') }; this.works = { list: () => this.worksNow() }; this.traffic = { accessOf: b => (this.road(b) ? 0 : -1) }; this.hasRoad = b => this.road(b);
    this.modern = {
      get fields() { return game.mirror?.fields; }, get day() { return { bad: self.today()?.bad ?? null }; }, report: () => this.today()?.report ?? null, effects: () => this.today()?.effects ?? null,
      describe: b => this.whoIn(b), roadDetail: (x, y) => this.place(x, y)?.who ?? null, citizen: id => this.get('person:' + id, 'person', { id }, PERSON),
      detail: { sample: () => this.today()?.sample ?? null, where: (p, hour) => (p?.gone ? p : p?.way?.[Math.max(0, Math.min(95, Math.floor(hour * 4)))] ?? null) },
    };
  }
  get state() { return this.g.state; }
  get proj() { return { income: this.g.state.budget.current.income }; }
  get workShare() { const s = this.g.state; return s.population ? (s.workforce || 0) / s.population : 0.5; }
  road(b) { return !!findRoadAccess(this.g.world, b.x, b.y, b.w, b.h, 3, STREET); }
  council() { return this.get('council', 'council'); }
  today() { return this.get('today', 'today'); }
  /** { query, describe, who, why } of a tile; a visitor gets only the first. */
  place(x, y) { return this.g.visitor ? this.get(`tile:${x},${y}`, 'tile', { x, y }, FRESH, d => ({ query: d })) : this.get(`place:${x},${y}`, 'place', { x, y }); }
  describe(x, y) { return this.place(x, y)?.describe ?? { rows: [], notes: [] }; }
  /** The people of a building come with the tile that was touched, whichever it was. */
  whoIn(b) { let e = null; for (const [k, q] of this.kept) if (k.startsWith('place:') && q.data?.query.building?.id === b.id) e = q; return e?.data.who ?? null; }
  dealQuote(side, kind, dir) { const l = this.get('quotes', 'quotes'); return l && (l.find(q => q.side === side && q.kind === kind && q.dir === dir) || { ok: false }); }
  worksNow() { const l = this.get('works', 'works'), w = this.g.world; return l && l.map(q => ({ ...q, b: w.buildings.get(q.building) })).filter(q => q.b); }

  /** The last answer, or null; asks again when time has passed in the city or something has been done to it. */
  get(key, q, more, fresh = FRESH, shape) {
    this.reading?.add(key); let e = this.kept.get(key); if (e) this.kept.delete(key); else e = { data: null, text: '', at: -Infinity, day: -1, stale: true, busy: false }; this.kept.set(key, e); if (this.kept.size > KEPT) this.kept.delete(this.kept.keys().next().value);
    const now = performance.now(), day = this.g.state?.totalDays; if (!e.busy && this.g.online && now - e.at > (e.failed || !e.stale ? fresh : 0) && (e.stale || day !== e.day)) this.ask(e, key, q, more, shape); return e.data;
  }
  async ask(e, key, q, more, shape) {
    e.busy = true; e.stale = false; e.day = this.g.state.totalDays; const r = await this.g.ask(q, more); e.busy = false; e.at = performance.now(); if (this.kept.get(key) !== e) return; e.failed = !r.ok; if (!r.ok) { e.stale = true; return; }
    const text = JSON.stringify(r.data ?? null); e.known = true; if (text === e.text) return; e.text = text; e.data = r.data && shape ? shape(r.data) : r.data ?? null; this.g.emit('answer', { key });
  }
  /** Has this question been answered, even with nothing? */
  knows(key) { return !!this.kept.get(key)?.known; }
  /** Something was done to the city: whatever is known may be old. */
  expire() { for (const e of this.kept.values()) { e.stale = true; e.failed = false; } }
  /** Another world: the tiles have other places. */
  forget() { this.kept.clear(); }
  /** Runs f and gives back the questions it has read. */
  track(f) { const was = this.reading, mine = this.reading = new Set(); try { f(); } finally { this.reading = was; } return mine; }
}
