// The gulf in the page: one controller holds the line, the town on the table and what is waiting. The window is in sheet.js, the words in model.js.
// A town that is not in a gulf never comes through here: nothing is asked to the network until the window is opened.
import './region.css';
import { h, btn, clear, cleanText } from '../dom.js';
import { icon } from '../icons.js';
import { RegionClient, Wheel, pack } from '../../net/client.js';
import { attachRegion, applyRegionView, takeEntries, detachRegion, snapshotOf, joinError } from '../../core/region.js';
import { cityOf, errorText, LIMITS } from '../../net/protocol.js';
import { cityKey, listSaves, getSave } from '../store.js';
import { regionCityId, isLive, eventNote, waitingFor, visitCopy, ago } from './model.js';
import { defineGulf } from './sheet.js';

const TICK = 6000, READ = 'poggiomare.golfo.letto', SHOW = 'poggiomare.golfo.visite';
const recall = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* only for this page */ } };

export class Gulf {
  constructor(app, { client = new RegionClient(), wheel } = {}) {
    Object.assign(this, { app, client, game: null, parked: false, drives: false, plan: null, joining: null, lastSnap: '', lastCopy: 0, copyOf: '', tab: 'map', pick: null });
    this.wheel = wheel || new Wheel({ onLost: () => this.lost() }); client.subscribe((what, p) => this.hear(what, p));
    app.on('game', g => this.onGame(g)); app.on('founded', () => this.settle()); app.on('title', () => { this.game = null; this.plan = null; this.parked = this.drives = false; this.wheel.drop(); this.bar(); });
    app.on('window', e => { if (e.id === 'new' && !e.open && this.plan) setTimeout(() => { if (!app.opening && !app.editing) this.plan = null; }, 60); }); app.on('visit', () => this.bar());
    addEventListener('online', () => this.wake()); addEventListener('offline', () => this.repaint()); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
    this.clock = setInterval(() => this.tick(), TICK); if (app.game && app.playing) this.onGame(app.game);
  }
  // ---- what the rest of the interface asks
  get view() { return this.client.region; }
  /** The town on the table, as the gulf knows it. */
  get me() { const s = this.game?.state; return isLive(s) && this.view?.id === s.region.id ? cityOf(this.view, s.region.city) : null; }
  get id() { return this.me?.id || null; }
  get live() { return isLive(this.game?.state); }
  /** Proposals that wait for an answer. */
  get waiting() { return waitingFor(this.view); }
  get unread() { const v = this.view; if (!v) return 0; const at = recall(READ, {})[v.id] || 0; return v.chat.filter(m => !m.mine && +m.id.slice(1) > at).length; }
  read() { const v = this.view, last = v?.chat.at(-1); if (!last) return; const o = recall(READ, {}), k = +last.id.slice(1); if (o[v.id] !== k) { keep(READ, { ...o, [v.id]: k }); this.app.hud.pins(); } }
  get shows() { return recall(SHOW, true) !== false; }
  /** Lets others visit, or takes the copy back at once. */
  show(v) { keep(SHOW, !!v); this.lastCopy = 0; this.copyOf = ''; if (!v && this.me && this.drives) this.client.publish(this.id, null); else this.tick(); }
  /** The standing reminder of the gulf on the map, or null. */
  pin() {
    if (this.app.visiting) return null; const open = arg => () => this.app.windows.show('gulf', arg);
    if (this.parked) return { text: 'Aperta in un’altra scheda', bad: true, act: () => this.takeWheel() }; if (!this.live) return null;
    if (this.client.link === 'expired') return { text: 'Accesso al golfo scaduto', bad: true, act: open({}) }; const n = this.waiting, m = this.unread;
    return n ? { text: n === 1 ? 'Una proposta dal golfo' : `${n} proposte dal golfo`, act: open({ tab: 'deals' }) } : m ? { text: m === 1 ? 'Un messaggio in piazza' : `${m} messaggi in piazza`, act: open({ tab: 'square' }) } : null;
  }

  // ---- the town on the table
  async onGame(g) {
    this.bar(); if (this.app.visiting) return; this.game = g; this.parked = false; this.drives = false; this.lastSnap = ''; this.since = Date.now();
    if (this.plan && !this.app.editing) return this.settle(); if (!this.live) { this.wheel.drop(); return this.app.hud.pins(); }
    const ok = await this.wheel.claim(g.state.region.city); if (this.game !== g) return; this.drives = ok; this.parked = !ok; if (!ok) { g.setSpeed(0); this.parkedNote(); this.app.hud.pins(); this.repaint(); return; }
    this.connect(g.state.region.id); if (this.view) this.follow(this.view);
  }
  /** Another page has taken this town: a last copy, then hands off. */
  async lost() { const g = this.game; if (!g || !this.drives) return; g.setSpeed(0); await this.app.autosave(true); this.drives = false; this.parked = true; this.parkedNote(); this.app.hud.pins(); this.app.hud.update(); this.repaint(); }
  /** True, and says so, when this page may only look because another one governs. */
  parkedNote() { if (!this.parked) return false; this.app.toast({ slot: 'gulf-park', text: 'Questa città è aperta in un’altra scheda: si governa da una sola alla volta.', tone: 'warn', action: 'Governa da qui', onAction: () => this.takeWheel(), ms: 12000 }); return true; }
  async takeWheel() {
    const g = this.game; if (!g || !this.parked || this.taking) return; this.taking = true; try { while (this.app.opening) await new Promise(r => setTimeout(r, 100)); await this.grab(g); } finally { this.taking = false; }
  }
  async grab(g) {
    if (!(await this.wheel.take(g.state.region.city))) return this.app.toast({ slot: 'gulf-park', text: 'L’altra scheda non risponde: chiudila e riprova.', tone: 'bad' });
    const rec = await this.newest(cityKey(g.state)); this.parked = false; if (rec && rec.saved > this.since) return this.app.load(rec.data); await this.onGame(g); this.app.toast({ slot: 'gulf-park', text: 'Adesso governi da questa scheda.', tone: 'good' });
  }
  /** The last copy of a town kept by this browser under its own key, or null. */
  async newest(key) { const r = (await listSaves()).find(q => q.id.startsWith(`auto-${key}-`) || q.id === `q-${key}`); return r ? getSave(r.id) : null; }

  // ---- the line
  async connect(region = null) { const l = await this.client.probe({ again: this.client.link === 'absent' }); if (l === 'connecting' || l === 'online' || l === 'offline') this.client.open(region || this.client.want || this.client.last); return this.client.link; }
  wake() { if (!this.live && !this.app.windows.open.has('gulf')) return; if (['absent', 'idle'].includes(this.client.link)) this.connect(this.game?.state.region?.id); else this.client.wake(); }
  hear(what, p) {
    if (what === 'region' && p) this.follow(p); else if (what === 'events') this.news(p); else if (what === 'entries') this.books(p); else if (what === 'link') { if (p === 'online') { this.lastSnap = ''; setTimeout(() => this.tick(), 300); } if (p === 'expired' && this.live) this.app.toast({ slot: 'gulf-line', text: 'L’accesso al golfo è scaduto. La città continua, ma da sola.', tone: 'warn', action: 'Accedi', onAction: () => this.signIn(), ms: 12000 }); }
    else if (what === 'problem' && p.about !== 'visit' && p.about !== 'snap' && p.text) this.app.toast({ slot: 'gulf-line', text: cleanText(p.text, 200), tone: 'warn' });
    if (this.app.playing) this.app.hud.pins(); this.repaint();
  }
  repaint() { const w = this.app.windows.open.get('gulf'); if (w && !this.sheet?.soft(w)) this.app.windows.refresh('gulf'); }
  /** Brings the news of the gulf into the simulation. Only in the page that drives, never while visiting. */
  follow(view) {
    const g = this.game, s = g?.state; if (!g || this.app.visiting || !this.drives && !this.joining) return;
    if (this.joining && this.joining.game === g && view.id === this.joining.region) { if (!cityOf(view, this.joining.city)?.mine) return; const r = attachRegion(g, view, this.joining.city); this.joining = null; if (!r.ok) return this.fail(r.error); this.settled(g, r.ids); return; }
    if (!isLive(s) || view.id !== s.region.id) return; const r = applyRegionView(g, view); if (!r.ok) { if (r.error === 'no_city') { this.drives = false; this.wheel.drop(); this.app.toast({ slot: 'gulf-line', text: 'La città non è più nel golfo: tornano i vicini di prima.', tone: 'warn', ms: 9000 }); this.app.autosave(true); } else if (r.error === 'not_yours') this.disown(g); return; } this.sign(r.ids);
  }
  /** The town of somebody else, opened from a file: it goes on as a copy under a name of its own, so that it can take a lot too. The saves of the original are not touched. */
  disown(g) {
    detachRegion(g); delete g.state.region; g.state.cityId = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); this.drives = false; this.wheel.drop(); this.app.autosave(true);
    this.app.toast({ slot: 'gulf-line', text: 'Nel golfo questa città è di un altro sindaco. Qui continua come copia, con i vicini di prima.', tone: 'warn', ms: 12000 });
  }
  async settled(g, ids) { this.drives = await this.wheel.claim(g.state.region.city); this.sign(ids); this.app.autosave(true); this.tick(); this.app.audio.play('fanfare'); this.app.toast({ slot: 'gulf-line', text: `${g.state.name} è nel golfo.`, tone: 'good', action: 'Guarda', onAction: () => this.app.windows.show('gulf', { tab: 'map', lot: g.state.region.city }) }); this.repaint(); }
  books({ city, entries }) { const g = this.game; if (g && this.drives && !this.app.visiting && isLive(g.state) && g.state.region.city === city) this.sign(takeEntries(g, entries)); }
  /** The server is told that a line is in the books only after the town that holds it has been put away. */
  sign(ids) {
    const top = this.me?.book?.acked ?? 0, fresh = (ids || []).filter(id => +id.split('#')[1] > top); if (!fresh.length || this.signing === fresh.at(-1)) return; this.signing = fresh.at(-1); const city = this.id;
    setTimeout(async () => { if (await this.app.autosave(true)) this.client.ack(city, fresh); else this.signing = null; }, 400);
  }
  tick() {
    if (this.client.link === 'online' && !this.view && this.app.windows.open.has('gulf')) this.client.list(); // somebody may be opening a gulf right now
    if (this.client.link === 'absent' && this.client.why === 'silent' && !this.live && navigator.onLine !== false && this.app.windows.open.has('gulf')) this.connect(); // the server may be starting again
    const g = this.game, s = g?.state; if (!g || !this.drives || this.app.visiting || !isLive(s)) return; const L = this.client.link; if (L === 'absent' && navigator.onLine !== false && Date.now() - (this.asked || 0) > 60000) { this.asked = Date.now(); this.connect(s.region.id); return; }
    if (L !== 'online' || !this.me || g.utilitiesPending) return; const now = Date.now(), snap = snapshotOf(g), key = JSON.stringify([snap.year, snap.month, snap.links, snap.emergency, snap.failing, snap.over]);
    if (key !== this.lastSnap && this.client.snap(this.id, snap)) this.lastSnap = key; if (s.name !== this.me.name && !this.client.pending.some(q => q.op.t === 'rename')) this.client.op({ t: 'rename', city: this.id, name: s.name });
    const what = `${snap.year}/${snap.month}`; if (this.shows && this.copyOf !== what && now - this.lastCopy > LIMITS.visitEvery + 5000 && !s.over) { this.lastCopy = now; this.copyOf = what; const id = this.id; this.app.notch?.(); pack(visitCopy(g.save())).then(d => { if (d && d.length < LIMITS.visitBytes * 1.33 && this.id === id && this.shows) this.client.publish(id, d); }, e => console.warn('copia da visitare non pronta', e)); }
  }
  news(events) {
    const v = this.view; if (!v || this.app.visiting) return; for (const e of events) { const q = eventNote(v, e, this.id); if (!q || !this.app.playing || !this.live && !this.app.windows.open.has('gulf')) continue; if (q.bell) this.app.audio.play('bell'); this.app.toast({ slot: q.slot, tone: q.tone, text: q.text, ...(q.go ? { action: q.action || 'Guarda', onAction: () => this.app.windows.show('gulf', q.go), ms: 11000 } : {}) }); }
  }

  // ---- what the mayor does
  fail(code, text) { this.app.audio.play('error'); this.app.toast({ slot: 'gulf-op', text: cleanText(text, 200) || errorText(code), tone: 'warn', ms: 7000 }); return { ok: false, error: { code, text } }; }
  /** One operation, with its word when it goes wrong or has to wait. */
  async run(op, good) {
    if (this.parked) { this.parkedNote(); return { ok: false }; } if (this.client.link !== 'online') this.app.toast({ slot: 'gulf-op', text: 'La linea è giù: la richiesta parte appena torna.', tone: 'info' });
    const p = this.client.op(op); this.repaint(); const r = await p; if (!r.ok) return this.fail(r.error?.code, r.error?.text); if (good) { this.app.audio.play('coin'); this.app.toast({ slot: 'gulf-op', text: good, tone: 'good' }); } this.repaint(); return r;
  }
  busy(test) { return this.client.pending.some(q => test(q.op)); }
  /** What the town on the table can give now, without what is already on its way. */
  get purse() { return this.me && this.drives ? Math.max(0, Math.floor(this.game.state.funds) - this.client.pending.reduce((t, q) => t + (['gift', 'work_give'].includes(q.op.t) && q.op.from === this.id ? q.op.amount : 0), 0)) : 0; }
  /** Puts the town on the table on a lot. */
  async settle(plan = this.plan) {
    this.plan = null; const g = this.game || this.app.game; if (!plan || !g || this.app.editing || this.app.visiting) return { ok: false }; const no = joinError(g); if (no) return this.fail(no); if (isLive(g.state) && g.state.region.id !== plan.region) return this.fail('', 'Questa città vive già in un altro golfo: prima deve lasciarlo.');
    this.game = g; const city = regionCityId(g.state); if (cityOf(this.view, city)?.mine) { this.joining = { game: g, region: plan.region, city }; this.follow(this.view); return { ok: true }; }
    this.joining = { game: g, region: plan.region, city }; const r = await this.run({ t: 'join', x: plan.x, y: plan.y, city: { id: city, name: cleanText(g.state.name, 40) || 'Città' } }); if (!r.ok) this.joining = null; else if (this.view) this.follow(this.view); return r;
  }
  /** A town still to be founded, or taken from the shelf: the lot waits for it. */
  async withNew(x, y) { if (this.app.playing && !this.app.editing && !this.app.visiting && !(await this.app.putAway())) return; this.plan = { region: this.view.id, x, y }; this.app.windows.show('new'); }
  async withSaved(x, y, id) { const rec = await getSave(id); if (!rec) return; if (this.app.playing && !this.app.editing && !(await this.app.putAway())) return; this.plan = { region: this.view.id, x, y }; try { await this.app.load(rec.data); } catch (e) { console.warn(e); this.plan = null; this.app.toast({ text: 'Questo salvataggio è rovinato e non si apre.', tone: 'bad' }); } }
  async leaveGulf() { const g = this.game, r = await this.run({ t: 'leave', city: this.id }); if (!r.ok) return r; if (isLive(g.state)) detachRegion(g); this.drives = false; this.wheel.drop(); await this.app.autosave(true); this.app.toast({ slot: 'gulf-line', text: `${g.state.name} ha lasciato il golfo. I vicini tornano quelli di prima.`, tone: 'info' }); this.repaint(); return r; }
  /** The gulf of this town is not on this server any more: back to the invented neighbours. */
  async forget() { if (!this.live || this.view) return; detachRegion(this.game); this.drives = false; this.wheel.drop(); await this.app.autosave(true); this.app.hud.pins(); this.repaint(); }
  async visit(id) {
    if (this.fetching) return; const c = cityOf(this.view, id); if (!c) return; this.fetching = id; this.repaint(); try { const r = await this.client.visit(this.view.id, id); if (!r.ok) return this.fail(r.error?.code, r.error?.text);
      await this.app.visit(r.data, { region: this.view.id, city: id, name: c.name, mayor: c.mayor, at: this.view.visits?.[id] || 0 }); } catch (e) { console.warn(e); this.fail('', 'Questa copia non si apre.'); } finally { this.fetching = null; this.repaint(); }
  }
  /** Opens the login in a page of its own, so that the town on the table is not lost; if the browser refuses, saves and goes there. */
  async signIn() { const at = this.client.url('region/entra'), w = window.open(at, '_blank'); await this.app.autosave(true); if (!w) location.assign(at); }
  async reload() { if (!this.app.playing || this.app.visiting || await this.app.putAway()) location.reload(); }
  /** The bar that says whose town this is, while visiting. */
  bar() {
    const v = this.app.visiting; if (!v) { this.barEl?.remove(); this.barEl = null; return; } this.barEl ||= h('div', { id: 'visitbar', class: 'paper', role: 'region', 'aria-label': 'Visita' }); if (!this.barEl.isConnected) this.app.ui.append(this.barEl);
    clear(this.barEl).append(icon('gulf', 26), h('p', null, h('b', null, `In visita a ${v.name}`), h('small', null, `Governa ${v.mayor}. Copia ${ago(v.at) === 'adesso' ? 'appena pubblicata' : `di ${ago(v.at)}`}: si guarda, non si tocca.`)), h('div', null, btn('Il golfo', () => this.app.windows.toggle('gulf')), btn(v.own ? `Torna a ${v.own.state.name}` : 'Torna al titolo', () => this.app.endVisit(), 'btn-main')));
  }
}
export function installGulf(app) { app.gulf = new Gulf(app); defineGulf(app, app.gulf); }
