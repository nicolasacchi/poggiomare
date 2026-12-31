// The gulf in the page. It lives on the server: the page reads it over HTTP (server/gulf.mjs) and acts in two ways. What the city on the table does (contracts, gifts, crews, works, square) is a
// command of that city, through app.game.do(), and the server says no to who may not. Entering, leaving, inviting and closing go to the gulf itself.
//
// WHAT THE PAGE CALLS (src/ui/app.js)
//   installGulf(app)               from panels/index.js: makes app.gulf and the window 'gulf'. It uses app.server (server.js) when it is there
//   app.gulf.doors = { ... }       what the page lends. A door that is missing hides the button that needs it
//     open(id)                     opens one of my cities, to govern it                  -> Promise<boolean>
//     visit(id, { name, mayor })   opens the city of another mayor, only to look         -> Promise<boolean>   (the usual hello to that city: the server makes a visitor of us)
//     found(done)                  the window «Nuova città»; done(id) once the server has made it
//     enter()                      nobody has said who I am, or the login ran out: shows the entrance
//     look(x, y)                   moves the eye. x, y are PLACES of app.game.world: everything here speaks in names, and placeOf() below is the one edge where they become places
//   app.gulf.city(id, role)        the city on the table has changed: its id on the server and 'mayor' | 'member' | 'visitor'; city(null) at the title
//   app.gulf.wake()                the page is seen again, or the network is back
//   app.gulf.pin()                 the standing reminder for the bar, { text, bad?, act } or null
//   app.gulf.accept(code)          an invitation to a gulf, from the address #golfo=CODE    -> Promise<boolean>
import './region.css';
import { cleanText } from '../dom.js';
import { Server } from '../server.js';
import { cityOf, errorText, SIDES } from '../../net/protocol.js';
import { commandOf, eventNote, waitingFor } from './model.js';
import { part } from '../late.js';

const READ = 'poggiomare.golfo.letto', AGAIN = [1000, 2000, 5000, 10000, 20000];
const recall = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* only for this page */ } };
const some = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
/** A tile called by name, as a place of the world on the table; null when that land is not here. */
export function placeOf(world, X, Y) { const p = world?.toPlace?.(X, Y); return p && world.inb(p.x, p.y) ? p : null; }
/** The name of the tile in the middle of a border. */
export function borderOf(world, side) { const b = world.namedBounds(), x = (b.x0 + b.x1) >> 1, y = (b.y0 + b.y1) >> 1; return { N: [x, b.y0], E: [b.x1, y], S: [x, b.y1], W: [b.x0, y] }[side]; }

export class Gulf {
  constructor(app, { server = app.server || new Server(), pause = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    Object.assign(this, { app, server, pause, doors: {}, here: null, link: 'idle', list: null, limits: null, view: null, online: [], invites: 0, guests: [], want: null, pending: [], tab: 'map', pick: null, turn: 0, at: null });
    app.on?.('window', e => { if (e.id === 'gulf') this.wake(); });
  }
  // ---- what the rest of the interface asks
  /** The city on the table, as the gulf knows it, when it lives in the gulf that is shown and we govern it. */
  get me() { const h = this.here; return h && h.role !== 'visitor' ? cityOf(this.view, h.id) : null; }
  get id() { return this.me?.id || null; }
  get mayor() { return this.here?.role === 'mayor'; }
  /** Can the city on the table act now? */
  get acts() { return !!this.me && typeof this.app.game?.do === 'function'; }
  get visiting() { return this.here?.role === 'visitor'; }
  get waiting() { return waitingFor(this.view); }
  get unread() { const v = this.view; if (!v) return 0; const at = recall(READ, {})[v.id] || 0; return v.chat.filter(m => !m.mine && +m.id.slice(1) > at).length; }
  read() { const v = this.view, last = v?.chat.at(-1); if (!last) return; const o = recall(READ, {}), k = +last.id.slice(1); if (o[v.id] !== k) { keep(READ, { ...o, [v.id]: k }); this.pins(); } }
  pins() { if (this.app.playing) this.app.hud?.pins?.(); }
  get shown() { return !!this.app.windows?.open.has('gulf'); }
  pin() {
    if (!this.me || this.visiting) return null; const open = arg => () => this.app.windows.show('gulf', arg); if (this.link === 'expired') return { text: 'Accesso scaduto', bad: true, act: open({}) }; const n = this.waiting, m = this.unread;
    return n ? { text: n === 1 ? 'Una proposta dal golfo' : `${n} proposte dal golfo`, act: open({ tab: 'deals' }) } : m ? { text: m === 1 ? 'Un messaggio in piazza' : `${m} messaggi in piazza`, act: open({ tab: 'square' }) } : null;
  }

  // ---- reading
  city(id, role = 'mayor') { const h = id ? { id, role } : null; if (h?.id === this.here?.id && h?.role === this.here?.role) return; this.here = h; this.pick = null; if (h) this.want = role === 'visitor' && cityOf(this.view, id) ? this.view.id : null; // on a visit the gulf stays the one we came from
    this.load(); }
  wake() { if (!this.shown && !this.here) this.turn++; else if (this.loop !== this.turn || this.link !== 'online') this.load(); }
  /** The gulf of the city on the table, or the one that was chosen in the list. */
  get target() { const l = this.list || [], home = this.here && this.here.role !== 'visitor' && l.find(g => [...g.mine, ...g.seats].includes(this.here.id)); return home?.id || (l.some(g => g.id === this.want) ? this.want : null); }
  set(link) { if (this.link !== link) { this.link = link; this.pins(); this.repaint(); } }
  /** Which gulfs there are for me, then the one to follow. */
  async load() {
    const turn = ++this.turn; for (let k = 0; turn === this.turn; k++) {
      const r = await this.server.call('region/gulfs'); if (turn !== this.turn) return; if (r.ok) { this.list = r.data.gulfs; this.limits = r.data.limits; this.set('online'); break; } if (r.status === 401) return this.set('expired'); this.set('offline'); await this.pause(AGAIN[Math.min(k, 4)]);
    } const id = this.target; if (turn !== this.turn) return; if (!id) { this.drop(); return; } if (this.view?.id !== id) this.drop(); return this.follow(id, turn);
  }
  drop() { this.view = null; this.at = null; this.online = []; this.pins(); this.repaint(); }
  open(id) { this.want = id; this.pick = null; this.tab = 'map'; return this.load(); }
  /** Asks again and again: the server answers when something has changed, or after a while. A page nobody looks at does not ask. */
  async follow(id, turn) {
    this.loop = turn; try { for (let k = 0; turn === this.turn;) {
      if (globalThis.document?.hidden || !this.shown && !this.me && this.view) return; const r = await this.server.call(`region/gulf/${encodeURIComponent(id)}${this.at ? `?at=${encodeURIComponent(this.at)}` : ''}`); if (turn !== this.turn) return;
      if (r.ok) { k = 0; this.set('online'); if (!r.data.same) this.take(r.data); this.at = r.data.at; continue; } if (r.status === 401) return this.set('expired'); if (r.status === 404) { this.want = null; this.drop(); return this.load(); } this.set('offline'); await this.pause(AGAIN[Math.min(k++, 4)]);
    } } finally { if (this.loop === turn) this.loop = null; }
  }
  take({ gulf, online, events = [], invites = 0, guests = [] }) {
    const ours = this.here?.role === 'member' && cityOf(gulf, this.here.id); if (ours) ours.mine = true; // who holds a seat in a city speaks of it as his own
    Object.assign(this, { view: gulf, online, invites, guests }); this.news(events); this.pins(); this.repaint();
  }
  repaint() { const w = this.app.windows?.open.get('gulf'); if (w && !this.sheet?.soft(w)) this.app.windows.refresh('gulf'); }
  news(events) {
    const v = this.view; if (!this.app.playing || this.visiting || !this.me && !this.shown) return; for (const e of events) { const q = eventNote(v, e, this.id); if (!q) continue; if (q.bell) this.app.audio.play('bell'); this.app.toast({ slot: q.slot, tone: q.tone, text: q.text, ...(q.go ? { action: q.action || 'Guarda', onAction: () => this.app.windows.show('gulf', q.go), ms: 11000 } : {}) }); }
  }

  // ---- acting
  fail(text) { this.app.audio.play('error'); this.app.toast({ slot: 'gulf-op', text: cleanText(text || errorText(''), 200), tone: 'warn', ms: 7000 }); return { ok: false }; }
  busy(test) { return this.pending.some(test); }
  async during(op, ask, good) {
    this.pending.push(op); this.repaint(); let r; try { r = await ask(); } finally { this.pending.splice(this.pending.indexOf(op), 1); } if (!r.ok) { this.repaint(); return this.fail(r.error?.text || r.error?.message); }
    if (r.pending) this.app.toast({ slot: 'gulf-op', text: 'Decide un altro settore: la proposta è partita.', tone: 'info' }); else if (r.data?.waiting) this.app.toast({ slot: 'gulf-op', text: r.data.waiting, tone: 'warn' }); else if (good) { this.app.audio.play('coin'); this.app.toast({ slot: 'gulf-op', text: good, tone: 'good' }); } this.repaint(); return r;
  }
  /** One operation of the city on the table, in the words of src/net/protocol.js. */
  run(op, good) { const c = commandOf(op); if (!c || !this.acts) return Promise.resolve(this.fail('Per questo serve la tua città del golfo, aperta.')); return this.during(op, () => this.app.game.do(c.name, c.input), good); }
  /** One operation on the gulf itself. */
  act(id, action, body = {}, good) { return this.during({ t: action, ...body }, () => this.server.call(`region/gulf/${encodeURIComponent(id)}/${action}`, { method: 'POST', json: body }), good); }
  /** What the city can give now, without what is already on its way. */
  get purse() { return this.acts ? Math.max(0, Math.floor(this.app.game.state?.funds ?? 0) - this.pending.reduce((t, q) => t + (['gift', 'work_give'].includes(q.t) ? q.amount : 0), 0)) : 0; }

  // ---- entering and leaving
  async create({ name, w, h }) { const op = this.making ||= some(), r = await this.during({ t: 'create' }, () => this.server.call('region/gulf', { method: 'POST', json: { name, w, h, op } })); if (!r.ok) return r; this.making = null; await this.choose(r.data.id); return r; } // the same number until it has worked: asking twice makes one gulf
  /** Not awaited to the end: following a gulf lasts as long as it is looked at. */
  async choose(id) { this.open(id); for (let k = 0; k < 100 && this.view?.id !== id && this.link === 'online'; k++) await this.pause(30); }
  async accept(code) { const r = await this.during({ t: 'accept' }, () => this.server.call('region/gulf/accept', { method: 'POST', json: { code } })); if (!r.ok) return false; this.app.toast({ slot: 'gulf-op', text: `Benvenuto in «${cleanText(r.data.name, 40)}»: scegli un lotto per la tua città.`, tone: 'good' }); await this.choose(r.data.id); this.app.windows.show('gulf', { tab: 'map' }); return true; }
  /** A city of mine takes a lot. */
  async join(city, x, y, name = '') { const v = this.view, r = await this.act(v.id, 'join', { city, x, y }); if (!r.ok) return r; this.app.audio.play('fanfare'); this.app.toast({ slot: 'gulf-line', text: `${name || 'La città'} è nel golfo.`, tone: 'good' }); this.pick = { x, y }; this.want = v.id; this.load(); return r; }
  /** A city still to be founded: the lot waits for it. */
  joinNew(x, y) { const id = this.view.id; this.doors.found?.(async city => { this.want = id; if (this.view?.id !== id) await this.choose(id); if (this.view?.id === id) await this.join(city, x, y); }); }
  /** Cities of mine that could take a lot: { ok, list }. */
  async mine() { const r = await this.server.call('region/cities'); return r.ok ? { ok: true, list: r.data.cities.filter(c => c.role === 'mayor' && !c.scenario && !c.sandbox && !c.over && !c.gulf && !c.quarantine) } : { ok: false, list: [] }; }
  async leave(city, name) { const id = this.view.id, r = await this.act(id, 'leave', { city }); if (r.ok) { this.app.toast({ slot: 'gulf-line', text: `${name} ha lasciato il golfo. I vicini tornano quelli di prima.`, tone: 'info' }); this.want = id; this.load(); } return r; }
  async close() { const r = await this.act(this.view.id, 'close', { sure: true }, 'Il golfo è chiuso.'); if (r.ok) { this.want = null; this.load(); } return r; }
  /** The address to send to somebody. */
  async invite() { const r = await this.act(this.view.id, 'invite'); return r.ok ? `${new URL('./', this.server.url('./')).href}#golfo=${r.data.code}` : null; }
  /** The eye goes to our end of the ways with that neighbour. */
  border(side) { const w = this.app.game?.world; if (!w || !SIDES.includes(side) || !this.doors.look) return false; const p = placeOf(w, ...borderOf(w, side)); if (p) this.doors.look(p.x, p.y); return !!p; }
}
export function installGulf(app) {
  const { gulf } = Object.assign(app, { gulf: new Gulf(app) }); app.windows.define('gulf', { title: 'Il golfo', icon: 'gulf', width: 850, live: 'gulf', cls: 'gf', from: part(() => import('./sheet.js').then(m => m.defineGulf(app, gulf))) }); // the sheet is fetched when it is opened
}
