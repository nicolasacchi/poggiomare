// A city that lives on the server, as the page sees it. The renderer and the windows read `world` and `state` and listen with `on()` exactly as they do with a Game;
// whatever changes the city goes through `do(name, input)`, which waits for the server, and what only the simulation knows is asked with `ask(q)`. Nothing is ever changed in advance.
// Coordinates here are places, as in `world`: this file is where they become names and back (docs/TERRA.md).
//
//   const game = new RemoteGame({ url, city }); await game.ready;      ready resolves with true at the first picture, false when there will not be one (see game.link)
//   game.on('replaced', ...)   `world` is another object, with other places: the renderer has to be made again
import { Emitter } from '../core/emitter.js';
import { planCommand, toolLock } from '../core/commands.js';
import { Disasters } from '../core/disasters.js';
import { WIDEST } from '../core/frame.js';
import { MONTH_NAMES } from '../core/constants.js';
import { at } from '../core/sim/util.js';
import { Mirror } from '../net/city-stream.js';
import { CityClient } from '../net/city-client.js';
import { LOCAL_ERRORS } from '../net/city-protocol.js';
import { shifted, ON_TILES } from '../api/names.js';
import { RemoteSim } from './remote-sim.js';

/** Memory of the page for a land: measured, docs/TERRA.md. Tables are as large as the frame, but only what is written in them weighs. */
const pageNeeds = ({ w, h }) => 250e6 + w * h * 14, TIGHT = 'La terra di questa città è troppo larga per la memoria di questo dispositivo. Aprila da un computer con più memoria.';
/** Is this land too wide for a page here? memory: what the browser says of the device, in GB (never more than 8; a phone that does not say is taken for 4). A fifth of it is what a page may hope for. */
export const tooWide = (land, memory = globalThis.navigator?.deviceMemory ?? (globalThis.matchMedia?.('(pointer: coarse)').matches ? 4 : 8)) => land.w * land.h > WIDEST ** 2 && memory < 8 && pageNeeds(land) > memory * 1e9 / 5;
/** Pure: what to say to who finds the city on an earlier day than the one on the page, because the server died before saving; null when nothing went back. */
export const wentBack = (was, s) => (was > s.totalDays ? `Di nuovo in linea, ma la città è tornata ${at(s.day + 1).replace("'", '’')} ${MONTH_NAMES[s.month].toLowerCase()} ${s.year}: quello che è stato fatto dopo è andato perso.` : null);
const PLACED = new Set(['tile', 'diagnosis', 'place', 'person', 'today', 'matters']), LOG = 300, SHOWN = 6000, JOBS = 40, STAYS = new Set(['gone', 'outdated', 'expired', 'crowded', 'closed']);

export class RemoteGame {
  /**
   * url, city and the rest: see CityClient; client: one already made, in tests. max: the widest frame the renderer can take.
   * Events: those of Game, and besides  replaced { why, size }  state { keys }  link (see LINES)  slow  people  proposals  log  load  undo  arriving (the list)  answer { key } (see remote-sim.js)  answered (proposals that are over, see `over` in city-protocol.js)
   */
  constructor({ client, max = WIDEST, ...line }) {
    this.events = new Emitter(); this.mirror = null; this.max = max; this.disasters = new Disasters(this); this.people = { seats: {}, here: [], clock: { speed: 0, running: false, pauses: [] } }; this.proposals = new Map(); this.log = []; this.pace = 1; this.undos = 0; this.arriving = [];
    this.sim = new RemoteSim(this); // what the renderer, the registers and the goals of a scenario read; the simulation itself is on the server
    this.ready = new Promise(ok => { this.settled = ok; }); this.client = client || new CityClient(line); this.client.onMessage = m => this.hear(m); this.client.probe = () => ({ x: this.mirror.land.x0, y: this.mirror.land.y0 });
    this.client.subscribe((what, p) => { if (what === 'unsure') { this.clearArriving(); this.toast(LOCAL_ERRORS.unsure.message, 'warn'); } else this.emit(what, p); if (what === 'link' && STAYS.has(p)) this.settled(false); }); this.client.open();
  }
  get world() { return this.mirror?.world ?? null; }
  get state() { return this.mirror?.state ?? null; }
  get you() { return this.client.you; }
  get link() { return this.client.link; }
  get online() { return this.client.online; }
  get slow() { return this.client.slow; }
  get visitor() { return !!this.you?.visitor; }
  on(event, fn) { return this.events.on(event, fn); }
  once(event, fn) { return this.events.once(event, fn); }
  emit(event, p) { this.events.emit(event, p); }
  toast(text, tone = 'neutral') { this.emit('toast', { text, tone }); }

  // ---- what the server says
  hear(m) {
    switch (m.t) {
      case 'city': { const first = !this.mirror, was = first || this.client.link === 'online' ? -1 : this.state.totalDays; if (tooWide(m.land)) return this.surrender(); if (first) { try { this.mirror = new Mirror(m, { emit: (e, p) => this.emit(e, p), max: this.max }); } catch (e) { if (e instanceof RangeError) return this.surrender(); throw e; } } else { const w = this.world; this.mirror.adopt(m); if (this.world !== w) this.moved(); else this.arrived(); const back = wentBack(was, this.state); if (back) this.toast(back, 'warn'); } this.greet(m); if (first) this.settled(true); return; }
      case 'same': return this.greet(m);
      case 'f': case 'land': { const w = this.world; if (m.t === 'land' && tooWide(m.land)) return this.surrender(); try { this.mirror.apply(m); } catch (e) { if (e instanceof RangeError && /alloc|length/i.test(e.message)) return this.surrender(); throw e; } if (this.world !== w) this.moved(); else this.arrived(); return; }
      case 'm': return void this.mirror.map(m);
      case 'done': { const a = this.arriving.find(q => q.n === m.n); if (a) { if (m.ok && m.rev !== undefined) a.rev = m.rev; else a.rev = 0; this.arrived(); } if (m.undo !== undefined) this.undoable(m.undo); return; }
      case 'people': { const { t: _, ...p } = m; this.people = { seats: p.seats || {}, here: p.here || [], clock: p.clock || {}, ...Object.fromEntries(['back', 'members', 'books', 'agents'].filter(k => p[k]).map(k => [k, p[k]])) }; return this.emit('people', this.people); }
      case 'props': if (m.whole) this.proposals.clear(); for (const id of m.gone || []) this.proposals.delete(id); for (const p of m.list) this.proposals.set(p.id, p); if (m.over?.length) this.emit('answered', m.over); return this.emit('proposals', [...this.proposals.values()]);
      case 'log': { const last = m.whole ? -1 : this.log.at(-1)?.seq ?? -1; this.log = (m.whole ? m.list : this.log.concat(m.list.filter(e => !(e.seq <= last)))).slice(-LOG); return this.emit('log', this.log); }
      case 'load': this.pace = m.pace; return this.emit('load', m.pace);
    }
  }
  /** There is no memory for this city here: the page says so and lets the line go, instead of falling. */
  surrender() { this.tight = TIGHT; this.emit('toast', { text: TIGHT, tone: 'warn' }); this.close(); }
  greet(m) { if (m.you?.undo !== undefined) this.undoable(m.you.undo); if (m.people) this.hear({ ...m.people, t: 'people' }); }
  undoable(n) { if (n === this.undos) return; this.undos = n; this.emit('undo', n); }

  // ---- what the page works out by itself
  /** As in Game: what a work would cost and touch, told at once. The last word is the server's. */
  preview(cmd) { const p = planCommand(this, cmd), r = { ok: p.ok, cost: p.cost, tiles: p.tiles, error: p.ok ? null : p.error }; if (p.warning) r.warning = p.warning; if (p.size) Object.assign(r, p.size); return r; }
  toolLock(id) { return toolLock(this, id); }
  /** Is there a work of ours to take back? Whether it still can be is told by the server. */
  canUndo() { return this.undos > 0 && !this.state.over; }

  // ---- what is asked of the server
  /** One command of the API layer. Resolves with { ok, data, pending? } or { ok: false, error: { code, message, hint? } }, never fails. When it resolves the change is already in `world`; what `data` says of tiles is in names. */
  async do(name, input = {}, why, { propose = false } = {}) {
    const w = this.world; if (!w) return { ok: false, error: { ...LOCAL_ERRORS.offline } }; const tiles = this.online && (name === 'build' || name === 'batch' && !input.dry_run) ? this.touched(name, input) : null;
    const { n, answer } = this.client.command(name, ON_TILES.has(name) ? shifted(input, -w.ox, -w.oy) : input, why, propose); if (n && tiles?.length && !propose) { this.arriving.push({ n, tiles, rev: null }); this.emit('arriving', this.arriving); }
    const r = await answer; this.sim.expire(); if (!r.ok) this.forget(n); else if (!r.pending && name === 'build') this.emit('command', { tool: input.tool, cost: r.data?.cost ?? 0 }); return r;
  }
  /** Asks what only the simulation knows: 'tile' and 'diagnosis' { x, y }, 'place' { x, y }, 'council', 'today', 'quotes', 'quote' { side, kind, dir }, 'person' { id }, 'honours', 'works', 'digest'. Tiles are places, in the question and in the answer. */
  async ask(q, more = {}) {
    const w = this.world; if (!w) return { ok: false, error: { ...LOCAL_ERRORS.offline } }; const r = await this.client.ask(q, shifted(more, -w.ox, -w.oy)), d = r.data, { ox, oy } = this.world; if (!r.ok || !d || (!ox && !oy)) return r;
    if (PLACED.has(q) && (q !== 'diagnosis' || Number.isFinite(d.x))) r.data = shifted(d, ox, oy); return r;
  }
  /** The description of a tile, as in Game: null until the server has answered. */
  query(x, y) { return this.world.inb(x, y) ? this.sim.place(x, y)?.query ?? null : null; }
  /** What a proposal would do, in places: to be drawn on the map like a work of our own. */
  wanted(p) { const w = this.world; return ON_TILES.has(p.command) ? shifted(p.input, w.ox, w.oy) : p.input; }
  /** Yes or no to a proposal, as it is on the screen. */
  answer(p, yes, why) { return this.do('answer_proposal', { id: p.id, yes, rev: p.rev }, why); }
  /** Departments that are ours now. */
  get seats() { const me = this.client.you?.id; return Object.keys(this.people.seats).filter(d => this.people.seats[d]?.id === me); }
  setSpeed(v) { return this.client.speedTo(v); }
  pause(on = true) { return this.client.pause(on); }
  watch(layers) { this.client.watch(layers); }
  look(x, y) { const w = this.world; return !!w && this.client.look(x - w.ox, y - w.oy); }
  visible(on) { this.client.visible(on); }
  wake() { this.client.wake(); }
  reconnect() { this.client.open(); }
  close() { this.client.close(); this.settled(false); }

  // ---- works confirmed and not yet on the map
  touched(name, input) {
    const out = new Map(); for (const c of name === 'batch' ? (input.jobs || []).slice(0, JOBS) : [input]) { let p; try { p = planCommand(this, c); } catch { continue; } if (p.ok) for (const t of p.tiles) { if (out.size >= SHOWN) break; out.set(t.y * 65536 + t.x, { x: t.x, y: t.y }); } } return [...out.values()];
  }
  arrived() { const l = this.arriving, left = l.filter(q => q.rev === null || q.rev > this.mirror.rev); if (left.length !== l.length) { this.arriving = left; this.emit('arriving', left); } }
  forget(n) { const left = this.arriving.filter(q => q.n !== n); if (left.length !== this.arriving.length) { this.arriving = left; this.emit('arriving', left); } }
  moved() { this.clearArriving(); this.sim.forget(); }
  clearArriving() { if (this.arriving.length) { this.arriving = []; this.emit('arriving', this.arriving); } }
}
