// Application shell: owns the city in play (which lives on the server), the view, settings and all interface parts.
// Whatever changes the city goes through act() or run(), which wait for the server; the page never changes it by itself.
import { TOOLS, BUILDINGS, OVERLAYS, DISASTERS } from '../core/catalog.js';
import { DATA_LAYERS } from '../net/city-protocol.js';
import { LIFE_NEEDS } from '../core/life/overlays.js';
import { key as tenderKey } from './life/tender.js';
import { shifted, placeIn, ON_TILES } from '../api/names.js';
import { h, cleanText, isPhone, fmt, money } from './dom.js';
import { loadSettings, saveSettings, sanitizeSettings, download, fileSlug, loadView, saveView } from './store.js';
import { Server } from './server.js';
import { toApi } from './command.js';
import { OnMap } from './onmap.js';
import { Status } from './status.js';
import { pickNotices, slows, slowed, overFilm } from './notices.js';
import { waiting as onDesk } from '../core/life/desk.js';
import { AudioEngine, soundForTool } from '../audio/audio.js';
import { Windows } from './windows.js';
import { Hud } from './hud.js';
import { Palette } from './palette.js';
import { Input } from './input.js';
import { Title } from './title.js';
import { landEditor } from './editor.js';
import { Tutorial } from './tutorial.js';
import { Loader, painted, waitingFor } from './loader.js';
import { paceOf } from './clock.js';
import { part, reason, missing } from './late.js';
import { GROUPS, lockReason } from './catalogue.js';
import { HAZ, MONTH_NAMES } from '../core/constants.js';
import { GREAT } from '../core/great.js';
import { QUALITY, LEVEL_NAMES } from '../core/honours.js';
import { setColourSafe, tintLayer, ZONE_COL } from './mapdraw.js';
const idle = go => { window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 500); };
const titleFile = part(() => import('./panels/title.js')), cityFile = part(() => import('./panels/index.js'));
/** Who goes first to each kind of trouble. The drawer still offers the others. */
export const RESPONDER = { fire: 'fire', volcano: 'fire', sirocco: 'fire', bloom: 'fire', adrift: 'fire', riot: 'police' };
const HOURS = { auto: null, day: 13, sunset: 18.6, night: 22.5 };
/** Data maps a goal is measured on: the page asks for them while the scenario is open. */
const GOAL_MAPS = { crime: ['crime'], sheltered: ['fire', 'health'] };
export class App {
  constructor() {
    this.canvas = document.getElementById('gl'); this.ui = document.getElementById('ui'); this.subs = new Map(); this.settings = loadSettings(); this.game = this.view = this.tool = this.visiting = this.city = null; this.playing = this.editing = this.panMode = this.underground = this.photo = false; this.overlay = 'none';
    this.audio = new AudioEngine(this.settings); this.windows = new Windows(this.ui, this); this.server = new Server(); this.onmap = new OnMap(this); this.hud = new Hud(this); this.status = new Status(this); this.palette = new Palette(this); this.input = new Input(this, this.canvas); this.tutorial = new Tutorial(this); this.title = new Title(this); this.loader = new Loader(this); this.windows.loader = () => titleFile().then(m => m.registerTitle(this)); this.windows.city = () => cityFile().then(m => m.registerPanels(this)); this.applySettings(false);
    this.last = performance.now(); this.t = { hud: 0, map: 0, slow: 0 }; addEventListener('resize', () => this.view?.resize()); addEventListener('orientationchange', () => setTimeout(() => this.view?.resize(), 250));
    const first = () => this.audio.start(); addEventListener('pointerdown', first, { capture: true }); addEventListener('keydown', first, { capture: true });
    addEventListener('keydown', e => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) document.body.classList.add('kbd'); }); addEventListener('pointerdown', () => document.body.classList.remove('kbd'), { capture: true });
    document.addEventListener('visibilitychange', () => { this.last = performance.now(); if (document.hidden) this.leave(); else this.back(); }); addEventListener('pagehide', () => this.leave()); addEventListener('online', () => this.back());
    this.setPlaying(false); this.preload(); requestAnimationFrame(t => this.frame(t));
  }
  /** Rules and renderer, fetched once. Rejects with a visible message when the files cannot be reached. */
  engine() { return this.loading ||= import('./engine.js').then(m => { this.E = m; return m; }).catch(async e => { this.loading = null; console.warn('motore non caricato', e); const q = missing(await reason(), this.stalls = (this.stalls || 0) + 1); this.toast({ slot: 'late', text: q.reload ? q.text : 'Il gioco non si è caricato: controlla la connessione e riprova.', tone: 'bad', ...(q.reload ? { action: q.action, onAction: () => location.reload() } : {}) }); throw e; }); }
  /** The page shows its title at once and fetches what the title opens; the city, which is most of it, when it is clear that one is coming (ahead). */
  preload() { idle(() => this.windows.load().catch(() => {})); }
  /** Somebody has a city to go on with, or is choosing one: what opens it is fetched while he looks. */
  ahead() { if (this.early) return; this.early = true; idle(() => { this.engine().catch(() => { this.early = false; }); this.windows.rest().catch(() => {}); }); }
  /** Nobody is looking: the server is told, and the point of view is kept. */
  leave() { if (!this.game) return; this.notch(); this.game.visible(false); }
  back() { if (this.game) { this.game.visible(!document.hidden); if (this.game.link === 'expired') this.game.reconnect(); else this.game.wake(); } else if (!document.hidden && ['away', 'expired', 'enter'].includes(this.server.state)) this.title.ask(); this.gulf?.wake?.(); }
  on(ev, fn) { if (!this.subs.has(ev)) this.subs.set(ev, new Set()); this.subs.get(ev).add(fn); return () => this.subs.get(ev).delete(fn); }
  emit(ev, p) { for (const f of [...(this.subs.get(ev) || [])]) f(p); }
  setPlaying(v) { this.playing = v; this.hud.visible(v); this.palette.visible(v); if (!v) this.tutorial.stop(false); }

  // ---- life cycle
  /** The first question to the server, with what was written in the address: a code to come in, or an invitation, which waits until we know who is asking. */
  async begin(hash) {
    this.server.invited = !!(hash?.invite || hash?.gulf); await this.title.ask(hash?.once); const go = hash?.invite ? () => this.accept?.(hash.invite) : hash?.gulf ? () => this.gulf?.accept?.(hash.gulf) : null; if (!go) return;
    this.ahead(); const now = async () => { await (hash.gulf ? this.windows.rest() : this.windows.load()); await go(); }; if (this.server.state === 'ready') await now(); else { const off = this.on('entered', () => { off(); now().catch(() => {}); }); }
  }
  /** Opens a city of the server behind the progress page. One at a time; what fails leaves the previous screen as it was. opts: { visit: { name, mayor }, tutorial, wait }. Resolves with the game, or null. */
  async open(id, { visit = null, tutorial = false, fresh = false, name, wait = 'Chiamo il municipio', after } = {}) {
    if (this.opening) return null; if (this.city === id && this.playing && !visit === !this.visiting) return this.game; this.opening = true; this.held = false; const L = this.loader, was = this.playing, card = this.server.card(id), title = name || visit?.name || card?.name || 'La città', hold = v => { this.playing = v; }; let game = null, given = false; L.open(title, () => { given = true; game?.close(); });
    try {
      await L.step(0.04, 'Srotolo le mappe'); this.windows.rest().catch(() => {}); const E = await this.engine(); if (given) return null; await L.step(0.12, wait); game = new E.RemoteGame({ url: this.server.line, city: id, check: () => this.server.check(id) }); const off = game.on('link', l => { if (l === 'offline') L.set(0, waitingFor(game.client.why)); });
      const ok = await game.ready; off?.(); if (!ok) { const why = given ? null : game.tight ? 'tight' : game.link; const tight = game.tight; game.close(); if (why) this.refused(why, tight); return null; }
      if (fresh && game.you?.mayor && !game.state.editor) game.setSpeed(0); /* a new city waits for its mayor: the days of the drawing were lost, and a challenge counts them */
      hold(false); L.fixed(); await L.step(0.4, 'Disegno la città'); if (this.game) this.leaveCity(); const seat = visit || game.visitor ? { id, name: game.state.name, mayor: visit?.mayor || card?.owner || game.state.mayor, own: this.own && this.own !== id ? this.own : null } : null; if (!seat) this.own = id; this.city = id; this.attach(game, { tutorial, visit: seat, eye: loadView(id) }); hold(false);
      await this.draw(0.4); hold(true); this.hud.paint(); this.last = performance.now(); L.close(); game.visible(!document.hidden); this.lookAgain(loadView(id)); if (seat) this.emit('visit', seat); after?.(game); this.greet(game, tutorial, fresh); return game;
    } catch (e) { game?.close(); if (this.game && this.game !== game && was) hold(true); else { this.game = null; this.city = null; this.setPlaying(false); this.title.show(); } console.warn('la città non si è aperta', e); this.toast({ text: 'La città non si è aperta. Riprova.', tone: 'bad' }); return null; } finally { this.opening = false; L.close(); if (was && this.game && this.game !== game) hold(true); }
  }
  /** Lets the renderer prepare its pieces while the bar moves. */
  async draw(from = 0) { const v = this.view, L = this.loader; v.onProgress = (p, t) => L.set(from + (1 - from) * p, t); while (v.job && !v.lost) { v.update(16); await painted(); } v.onProgress = null; await L.step(1); }
  refused(why, text) { this.toast({ text: text || { gone: 'Questa città non c’è più, o non è aperta per te.', outdated: 'Il gioco è stato aggiornato: ricarica la pagina.', expired: 'L’accesso è scaduto: rientra e riprova.', crowded: 'Hai questa città aperta in troppe schede: chiudine una.' }[why] || 'La città non si è aperta. Riprova.', tone: 'warn', ...(why === 'outdated' ? { action: 'Ricarica', onAction: () => location.reload() } : {}), ms: 12000 }); if (why === 'expired' || why === 'gone') this.title.ask(); }
  greet(g, tutorial, fresh) {
    if (g.state.over) return this.overNote(); if (this.editing || tutorial && this.tutorial?.el || this.visiting) return; const c = g.people.clock; if (g.state.scenario?.status === 'active' && (fresh || !g.state.totalDays)) this.windows.show('scenario');
    else if (this.mayor && !this.settings.tutorialDone && this.settings.guide === this.city) this.toast({ slot: 'clock', text: `Di nuovo a ${g.state.name}. La guida era rimasta a metà.`, tone: 'good', action: 'Riprendi', onAction: () => this.guide(true), ms: 14000 });
    else if (!c.speed && !g.people.back) this.toast({ slot: 'clock', text: `${fresh || !loadView(this.city) ? 'Benvenuto' : 'Bentornato'} a ${g.state.name}. Il calendario è fermo.`, tone: 'good', ...(this.mayor ? { action: 'Avvia', onAction: () => this.setSpeed(1) } : {}), ms: 9000 });
  }
  get mayor() { return !!this.game?.you?.mayor; }
  /** What the server says of me as a member: { office, areas }, or an empty object. The mayor of the city is who founded it; who has won the vote governs, for a term. */
  get me() { const g = this.game; return g?.you && g.people?.members?.find(m => m.id === g.you.id) || {}; }
  /** Do I decide the pace, the taxes and the ceilings? The founder, or who holds the office. */
  get governs() { return this.mayor || !!this.me.office; }
  /** Do all these tiles lie in the districts entrusted to me? */
  granted(tiles) { const ids = this.me.areas?.ids, w = this.game?.world, d = w?.district; return !!ids?.length && !!d && !!tiles?.length && tiles.every(t => w.inb(t.x, t.y) && ids.includes(d[w.idx(t.x, t.y)])); }
  /** The city has passed to somebody else, or to me. */
  async crowned() { this.reigns = this.mayor; await this.server.list(); if (!this.game) return; this.toast({ slot: 'mayor', text: this.reigns ? `Ora il sindaco di ${this.game.state.name} sei tu.` : `${this.game.state.name} ha un nuovo sindaco. Tu resti fra i membri.`, tone: 'info', ms: 9000 }); for (const id of ['invite', 'clock', 'versions', 'cities']) { const o = this.windows.open.get(id); if (o) this.windows.render(o); } }
  /** Somebody has come in or gone: the mayor's list of people is read again. */
  async joined(p) { const all = (p.members || []).map(m => m.id).join(), was = this.company; this.company = all; if (!this.mayor || was === undefined || was === all) return; await this.server.list(); const o = this.windows.open.get('invite'); if (o) this.windows.render(o); }
  /** Who has a department may stop the calendar. */
  get holds() { const g = this.game; return this.governs || !!g?.you && Object.values(g.people.seats).some(s => (s?.id ?? s) === g.you.id); }
  /** The role of whoever is looking: 'mayor', 'member' or 'visitor'. */
  get role() { return this.visiting ? 'visitor' : this.mayor ? 'mayor' : 'member'; }
  attach(game, { tutorial = false, visit = null, eye = null } = {}) {
    const at = eye && [eye.x, eye.y].every(Number.isFinite) ? { x: eye.x + game.world.ox, z: eye.y + game.world.oy } : null;
    const editing = !visit && !!game.state.editor; this.leaveStage(); this.drop(null); this.visiting = visit; document.body.classList.toggle('visiting', !!visit); this.off?.forEach(f => f()); this.off = []; this.windows.closeAll(); this.game = window.__game = game; this.editing = editing; document.body.classList.toggle('editing', editing); this.input.reset(); this.setPhoto(false); this.wait = null; this.tool = null; this.overlay = 'none'; this.hud.fresh(); this.onmap.clear(); this.notes = null; this.lastNews = -Infinity; this.grew = !!game.world.grown; this.reigns = this.mayor; this.company = undefined; this.at = { ox: game.world.ox, oy: game.world.oy };
    if (!this.view) { this.view = new this.E.View(this.canvas, game, { quality: this.settings.quality, reducedMotion: this.settings.reducedMotion, at }); window.__view = this.view; this.view.onFar = () => { if (this.game && !this.wait) this.redraw({ why: 'window' }); }; this.view.resize(); } else this.view.setGame(game, at); tintLayer(this.view.maps);
    this.view.setOverlay('none'); this.setUnderground(false); this.applySettings(false); this.title.hide(); this.setPlaying(true); if (this.view.world.whole && !this.told) { this.told = true; this.toast({ slot: 'window', text: 'La terra è molto larga: qui si vede la parte intorno al punto che guardi. Il resto si disegna quando ci arrivi.', tone: 'info', ms: 9000 }); } if (visit) this.palette.visible(false); this.follow(game); if (!visit) this.listen(game); this.palette.close(); this.status.game(game); this.hud.update(); this.last = performance.now(); this.canvas.focus({ preventScroll: true }); this.layers();
    if (editing) this.startEditor(); else { this.editor?.close(); if (tutorial && !this.settings.tutorialDone) this.guide(); } this.emit('game', game); this.gulf?.city?.(this.city, this.role);
  }
  /** What is true of the line and of the land, whoever is looking. */
  follow(g) {
    const on = (e, f) => this.off.push(g.on(e, f)), late = new Set(); // the date turns first and the work of the month follows, sometimes in the next message: the sheets of the month are drawn again until the first day is over
    on('state', () => { if (!late.size) return; for (const when of late) this.windows.refresh(when); if (g.state.day > 1) late.clear(); }); on('arriving', l => this.onmap.arriving(l)); on('answer', ({ key }) => this.windows.answered(key)); on('replaced', e => this.redraw(e)); on('undo', () => { this.hud.tools(); }); on('speed', () => { this.hud.running(g.state.speed); this.hud.update(); }); on('funds', () => { this.t.hud = 1e3; }); for (const when of ['month', 'year']) on(when, () => { this.windows.refresh(when); late.add(when); });
    on('land', () => { this.hud.paint(true); if (this.grew || this.visiting || g.state.totalDays < 30) return; this.grew = true; this.toast({ slot: 'land', text: 'La città cresce e i geometri hanno disegnato altra campagna intorno.', tone: 'info', ms: 9000 }); }); on('editor', () => this.edited()); on('state', () => this.edited()); on('link', () => this.status.paint()); on('people', p => { this.status.paint(); this.hud.update(); if (this.reigns !== this.mayor) this.crowned(); else this.joined(p); if (p.back && !this.visiting && (p.back.days >= 30 || p.back.stopped || p.back.events?.length || p.back.by?.length)) this.windows.show('back', p.back); });
  }
  /** The city that is on screen goes away: its line is closed, where the eye was is kept. */
  leaveCity() { this.leaveStage(); this.notch(); this.hud.toasts.replaceChildren(); this.hud.waiting = []; this.after = null; this.setPhoto(false); this.off?.forEach(f => f()); this.off = []; this.game?.close(); }
  /** `world` is another object: the picture is made again, and what was in hand stays in hand. Places have other numbers, names are the same. */
  async redraw({ why }) {
    this.leaveStage(); const g = this.game, w = g.world, dx = w.ox - this.at.ox, dy = w.oy - this.at.oy, was = this.wait || { q: { ...this.view.rig.goal }, pend: this.input.pending?.cmd, kc: this.input.kc }, n = this.redraws = (this.redraws || 0) + 1, L = this.loader; this.at = { ox: w.ox, oy: w.oy };
    const now = this.wait = { q: { ...was.q, x: was.q.x + dx, z: was.q.z + dy }, pend: was.pend && shifted(was.pend, dx, dy), kc: was.kc && { ...was.kc, x: was.kc.x + dx, y: was.kc.y + dy, a: was.kc.a && { x: was.kc.a.x + dx, y: was.kc.a.y + dy } } }, last = () => this.redraws === n && this.game === g; // another one may come before this has finished
    this.input.reset(); for (const o of this.windows.open.values()) if (o.arg) o.arg = shifted(o.arg, dx, dy); L.open(why === 'frame' ? 'I geometri ridisegnano la carta' : why === 'window' ? 'Apro un’altra parte della carta' : 'Riapro la mappa'); this.playing = false;
    try { this.view.setGame(g, now.q); tintLayer(this.view.maps); this.view.setOverlay(this.overlay); this.view.setUnderground(this.underground); this.applySettings(false); this.put(now.q); await this.draw(); } finally { if (last()) { this.wait = null; this.playing = true; L.close(); } }
    if (!last()) return; this.put(now.q); this.last = performance.now(); this.layers(); if (now.kc) this.input.kc = now.kc; if (now.pend && this.tool) this.input.setPending(now.pend); this.hud.paint(true); for (const o of [...this.windows.open.values()]) if (o.id !== 'confirm') this.windows.render(o); this.emit('replaced', { dx, dy }); const l = this.after; this.after = null; for (const t of l || []) this.toast(t);
  }
  /** The clock waits while a newcomer learns to build. */
  guide(again = false) { if (this.mayor) this.game.setSpeed(0); this.tutorial.start(again); this.hud.update(); }
  /** The city of another mayor: to look at. meta: { name, mayor }. */
  async visit(id, meta) { return !!(await this.open(id, { visit: meta, wait: 'Apro le porte della città' })); }
  /** Back to the own town, or to the title when there was none. */
  async endVisit() { const own = this.visiting?.own; if (!this.visiting) return null; if (own && await this.open(own, { wait: 'Torno in municipio' })) return this.game; await this.toTitle(true); return null; }
  /** True, and says so, when what is asked cannot be done in the town of somebody else. */
  guest() { if (!this.visiting) return false; this.toast({ slot: 'guest', text: 'Sei in visita: qui puoi guardare, non cambiare.', tone: 'info', action: this.visiting.own ? 'Torna alla tua città' : 'Titolo', onAction: () => this.endVisit() }); return true; }
  /** Founds a city on the server and opens it. options: those of POST region/city; `after(id)` once it is a city, land shaped and all. False when the server says no. */
  async found(options, { tutorial = true, after } = {}) {
    if (this.founding) return false; this.founding = true; const L = this.loader; L.open(options.name || 'Nuova città'); await L.step(0.05, options.demo ? 'La gente si sistema' : 'Preparo il territorio'); let r; try { r = await this.server.found(options); } finally { this.founding = false; L.close(); }
    if (!r.ok) { this.audio.play('error'); this.toast({ text: r.error.text, tone: 'bad', ms: 9000 }); if (['away', 'expired'].includes(r.error.code)) this.title.ask(); return false; }
    this.server.cities.push(r.data); this.founded = options.editor ? after : null; if (!options.editor) after?.(r.data.id); return !!(await this.open(r.data.id, { tutorial, fresh: true }));
  }
  /** The point of view of each city stays in this browser, in names. */
  notch() { const q = this.view?.rig?.goal, w = this.game?.world, r = v => Math.round(v * 100) / 100; if (q && w && this.city && [q.x, q.z, q.d, q.yaw, q.pitch].every(Number.isFinite)) saveView(this.city, { x: r(q.x - w.ox), y: r(q.z - w.oy), d: r(q.d), yaw: r(q.yaw), pitch: r(q.pitch) }); }
  lookAgain(c) { const w = this.game?.world; if (c && w && [c.x, c.y, c.d, c.yaw, c.pitch].every(Number.isFinite)) this.put({ x: c.x + w.ox, z: c.y + w.oy, d: c.d, yaw: c.yaw, pitch: c.pitch }); }
  /** Puts the eye somewhere at once; places. */
  put(q) { const v = this.view, now = v?.rig?.goal, w = this.game.world, on = (t, a, b) => Math.max(a, Math.min(b, t)); if (!now) return; v.rotateBy(q.yaw - now.yaw); v.tiltBy(q.pitch - now.pitch); v.focus(on(q.x, w.x0, w.x1), on(q.z, w.y0, w.y1), { animate: false, dist: Math.max(7, q.d) }); }
  startEditor() { this.editor?.close(); this.editor = landEditor(this); }
  /** The land has been founded: from an editor it becomes a city. */
  edited() { const g = this.game; if (!this.editing || !g || g.state.editor) return; this.editor?.close(); this.editor = null; this.editing = false; document.body.classList.remove('editing'); this.setTool(null); this.palette.close(); this.palette.visible(true); this.view.frameTown(); this.hud.update(); this.audio.play('fanfare'); this.toast({ text: `${g.state.name} è fondata. Buon lavoro!`, tone: 'good' }); if (!this.settings.tutorialDone) this.guide(); this.windows.refresh('live'); const done = this.founded; this.founded = null; done?.(this.city); this.gulf?.city?.(this.city, this.role); }
  /** Nothing to save: the server does it. */
  async toTitle(force) {
    if (!force && this.playing && !this.editing && !this.visiting) { const a = this.game.people.clock.alone, runs = a && a.mode !== 'pausa'; if (!(await this.windows.confirm({ title: 'Tornare al titolo?', text: !this.mayor ? 'La città resta sul server.' : runs ? 'La città resta sul server e va avanti da sola, come hai deciso nel Calendario.' : 'La città resta sul server, in pausa finché non torni. Dal registro Calendario puoi farla andare avanti da sola.', ok: 'Vai al titolo', cancel: 'Resta qui' }))) return; }
    this.leaveCity(); this.windows.closeAll(); this.editor?.close(); this.editor = null; this.editing = false; this.visiting = this.own = this.city = null; document.body.classList.remove('editing', 'visiting'); this.input.reset(); this.setPlaying(false); this.game = null; this.onmap.clear(); this.status.game(null); this.title.show(); this.emit('title'); this.gulf?.city?.(null);
  }
  listen(g) {
    const on = (e, f) => this.off.push(g.on(e, f)), T = (kind, t) => this.notice(kind, t);
    on('toast', p => { T('toast', p); if (p.tone === 'bad') this.audio.play('error'); }); on('news', n => T('news', { text: n.headline, tone: n.tone, x: n.x, y: n.y }));
    on('disaster', ({ phase, d }) => { if (phase === 'start') { this.audio.play('alarm'); this.audio.play({ sirocco: 'gust', bloom: 'water', adrift: 'horn' }[d.type] || 'boom'); T('disaster', { slot: 'dis-' + d.type, text: `${this.disasterName(d)}!${slows(this.calmPace, g.state.disasters.length) ? ' Il calendario rallenta.' : ''}`, tone: 'bad', x: d.x, y: d.y, ms: 12000, action: 'Soccorsi', onAction: () => this.rescue() }); } if (phase === 'end') T('calm', { slot: 'dis-' + d.type, text: `Emergenza finita: ${this.disasterName(d).toLowerCase()}.`, tone: 'good', ...(this.heaps() > 2 ? { action: 'Sgombera le macerie', onAction: () => this.clearRubble(), ms: 12000 } : { x: d.x, y: d.y }) }); if (phase === 'end' && this.governs) { const q = slowed(this.lastSpeed, g.state.speed, g.state.disasters.length); if (q) this.toast({ slot: 'clock', tone: 'info', ms: 14000, text: q.text, action: q.action, onAction: () => this.setSpeed(this.lastSpeed) }); } if (phase !== 'move') this.hud.pins(); });
    on('offer', o => { this.windows.refresh('offer'); if (this.windows.open.has('offers')) return; this.audio.play('bell'); T('offer', { slot: 'offer', text: o.title, action: 'Leggi', onAction: () => this.windows.show('offers'), ms: 12000 }); }); on('unlock', u => { this.audio.play('good'); const t = this.unlockName(u); if (t) T('unlock', { text: `Novità: ${t}`, name: t, tone: 'good' }); this.palette.open && this.palette.render(); });
    on('achievement', a => { this.audio.play('fanfare'); T('achievement', { text: `Traguardo raggiunto: ${a.name}`, name: a.name, tone: 'good', action: 'Vedi', onAction: () => this.windows.show('achievements') }); });
    on('honour', p => { const q = QUALITY[p.quality]; this.audio.play('lode'); this.windows.refresh('works'); T('honour', { slot: 'honour', text: `${q.name}: ${p.level > 1 ? `è la ${LEVEL_NAMES[p.level].toLowerCase()}` : 'il paese ha meritato una lode'}. Scegli un’opera fra tre.`, name: q.name, tone: 'good', action: 'Scegli', onAction: () => this.windows.show('honours'), ms: 14000 }); });
    on('work', e => { this.windows.refresh('works'); const go = { action: 'Apri', onAction: () => this.windows.show('works') }; if (e.kind === 'choice') { this.audio.play('bell'); T('work', { slot: 'work', text: `${GREAT[e.id].name}: ${GREAT[e.id].question}`, tone: 'warn', ...go, ms: 14000 }); } else { this.audio.play(e.kind === 'done' ? 'opera' : 'hammer'); T('work', { slot: 'work', text: e.kind === 'done' ? `${e.name}: opera compiuta.` : `${e.name}: finita la fase «${e.title}».`, tone: 'good', x: e.b.x, y: e.b.y, ms: 12000 }); } });
    on('scenario', ({ status }) => { if (status === 'won' || status === 'lost') { this.audio.play(status === 'won' ? 'fanfare' : 'bad'); this.windows.show('scenario'); } }); on('gameover', p => { this.audio.play('bad'); this.windows.show('gameover', p || {}); });
    on('month', () => { if (this.palette.open) this.palette.months(); }); on('year', () => { this.audio.play('bell'); if (!g.state.settings.autoBudget && this.mayor) this.windows.show('budget'); }); on('proposals', () => this.emit('proposals')); on('log', () => this.windows.refresh('log')); on('unsure', () => this.input.setPending(null));
    on('building', ({ op }) => { if (op === 'add' && this.playing) this.emit('built'); }); on('edition', () => this.windows.refresh('edition'));
  }
  /** Things that happen in the same instant are weighed together, so that one event leaves one slip. */
  notice(kind, t) {
    (this.notes ||= []).push({ ...t, kind }); if (this.notes.length > 1) return;
    setTimeout(() => { const l = this.notes; this.notes = null; if (!l) return; if (!this.playing) { if (this.wait) (this.after ||= []).push(...l.filter(n => n.kind === 'toast')); return; } /* said while the map is made again: after */ const now = performance.now(); for (const n of pickNotices(l, { now, lastNews: this.lastNews, desk: onDesk(this.game.state), muted: !this.settings.news || this.game.state.speed > 2, busy: this.windows.modal || isPhone() && (this.windows.covering > 0 || !!this.input.pending || this.hud.toasts.childElementCount > 0) }).reverse()) { if (n.kind === 'news') this.lastNews = now; this.toast(n); } }, 0);
  }
  /** One tap from the alarm to the crew: the right team is in hand and the map is on the spot. The drawer opens only if that team does not exist. */
  rescue() {
    const d = this.game.state.disasters.find(q => Number.isFinite(q.x)), kind = RESPONDER[d?.type] || 'medic'; if (isPhone()) this.windows.closeAll(); if (!d || lockReason(TOOLS['dispatch_' + kind], this.game)) { this.palette.show('emergency'); return; }
    this.setTool('dispatch_' + kind); if (this.game.people.clock.running) { this.held = this.holds; if (this.held) this.game.pause(true); this.toast({ slot: 'held', text: 'Il calendario aspetta: tocca dove mandare la squadra.', ms: 6000 }); } this.view.focus(d.x + 0.5, d.y + 0.5, { animate: !this.settings.reducedMotion });
  }
  /** The clock stopped for the crew starts again once it is sent, or when the player gives up. */
  release() { if (!this.held) return; this.held = false; this.game?.pause(false); }
  overNote() { this.toast({ text: 'Il mandato è finito: puoi guardare la città, non più amministrarla.', tone: 'warn', action: 'Titolo', onAction: () => this.toTitle(true) }); }
  disasterName(d) { return DISASTERS[d?.type]?.name || 'Emergenza'; }
  unlockName(u) { return u?.name || TOOLS['b_' + u?.what]?.name || TOOLS[u?.what]?.name || ''; }

  // ---- commands
  setTool(id) {
    if (id && id !== 'query' && this.guest()) return; if (this.held && !/^dispatch_/.test(id || '')) this.release();
    const t = id ? TOOLS[id] : null; if (t) this.windows.dropTucked(); if (t && t.id !== 'query' && this.game.state.over) return this.overNote(); if (t && !this.editing) { const lock = lockReason(t, this.game); if (lock) { this.toast({ text: `${t.name}: ${lock}.`, tone: 'warn' }); return; } }
    if (t?.id === 'rubble') { this.clearRubble(); return; }
    this.input.setPending(null); this.input.kc = null; if (this.tool && t && this.tool !== t && this.tool.id !== 'query' && !this.tool.life) this.prevTool = this.tool; this.drop(t); this.tool = t; this.audio.play('tap'); this.setPanMode(false); const up = !this.underground; if (t) { this.setUnderground(t.layer === 'under' || t.building === 't_metro' || t.building === 't_junction' && this.underground); this.dug = this.underground && (up || !!this.dug); } else if (this.dug) this.setUnderground(this.dug = false); /* whoever went down with a tool comes back up without it */ this.input.turn = this.input.tender = null; if (t && this.palette.open && isPhone()) this.palette.close(); if (this.palette.open) this.palette.render(); else this.palette.mark(); this.palette.chip(); this.hud.tools(); this.input.dirtyHover = true; if (!t) this.view?.setCursor(null); this.emit('tool', id);
  }
  /**
   * A gesture of «vita» in hand, as if it were a tool: { life: true, id, name, icon, mode: 'point' | 'line' | 'rect' | 'brush', tip?, price?, plan(cmd) -> { ok, cost, tiles, error? }, run(cmd) -> Promise<bool>,
   * open?() from its name, drop?() when it is put down }. cmd is the one of input.js: places x0, y0, x1, y1, and points and radius for a brush. The confirmation of who asks for it works as for a building.
   */
  hold(t) {
    if (this.guest() || this.game.state.over) return; if (this.held) this.release(); this.windows.dropTucked(); this.input.setPending(null); this.input.kc = null; if (this.tool && this.tool.id !== 'query' && !this.tool.life) this.prevTool = this.tool; this.drop(t); this.tool = t; this.audio.play('tap'); this.setPanMode(false);
    this.input.turn = this.input.tender = null; this.palette.close(); this.palette.chip(); this.hud.tools(); this.input.dirtyHover = true; this.emit('tool', t.id);
  }
  /** Is there something in hand to build with? Not while a photo is composed, nor on a stage. */
  get building() { return !!this.tool && this.tool.id !== 'query' && !this.photo && !this.stage; }
  /** The gesture in hand, if it is one, hears that something else takes its place. */
  drop(next) { const t = this.tool; if (t?.life && t !== next) { this.tool = null; t.drop?.(); } }
  /**
   * The whole screen for something that is not building: the walk, the film. { id, frame(dt), key?(e) -> bool, leave?(), draws? }. The bars go away, the gestures of the map are still, Escape leaves.
   * draws: true: it draws by itself and the town is not drawn meanwhile. What it adds to the page goes in an element with class `stage`.
   */
  enter(stage) { this.leaveStage(); this.setPhoto(false); this.windows.closeAll(); this.palette.close(); this.setTool(null); this.input.reset(); this.stage = stage; if (stage.id === 'film') this.hud.putAside().forEach(t => this.toast(t)); document.body.classList.add('staged'); this.emit('stage', stage.id); }
  leaveStage() { const s = this.stage; if (!s) return false; this.stage = null; document.body.classList.remove('staged'); s.leave?.(); const l = this.heldSlips || []; this.heldSlips = null; if (this.playing) l.forEach(t => this.toast(t)); this.last = performance.now(); this.view?.wake(1); this.canvas.focus({ preventScroll: true }); this.emit('stage', null); return true; }
  heaps() { let n = 0; for (const v of this.game.world.hazard) if (v === HAZ.RUBBLE) n++; return n; }
  /** Every heap in town at once: there is nothing to aim at, so it asks and does. */
  async clearRubble() {
    if (this.guest()) return false;
    const n = this.heaps(), { x0, y0 } = this.game.world, cmd = { tool: 'rubble', x0, y0 }; /* a place of this land: 0, 0 is outside of one that can grow */ if (!n) { this.toast({ text: 'In città non ci sono macerie.', tone: 'info' }); return false; }
    const p = this.game.preview(cmd); if (p.ok && !(await this.windows.confirm({ title: 'Sgomberare tutte le macerie?', icon: 'pick', text: `${fmt(n)} caselle, ${money(p.cost)} in tutto. Le zone restano: chi abitava lì può ricostruire.`, ok: 'Sgombera', cancel: 'Non ora' }))) return false;
    this.palette.close(); return this.run(cmd);
  }
  async commit(cmd) {
    if (this.guest()) return false;
    if (this.tool?.life && this.tool.id === cmd.tool) return this.ready() ? this.tool.run(cmd) : false; const t = TOOLS[cmd.tool]; if (t.id === 'sign') { const old = this.game.world.signs.find(q => q.x === cmd.x0 && q.y === cmd.y0), text = await this.windows.confirm({ title: old ? 'Modifica il cartello' : 'Nuovo cartello', icon: 'sign', ok: 'Pianta', input: { label: 'Testo del cartello', value: old?.text, max: 40, placeholder: 'Per esempio: Belvedere' }, text: 'Lascia vuoto per rimuoverlo.' }); if (text == null) return false; cmd.text = cleanText(text, 40); }
    return this.run(cmd);
  }
  /** It belongs to another department: the question of the server comes with its button. orders: [{ name, input }], sent again to ask those who decide. */
  theirs(error, orders) {
    const g = this.game, w = g.world, named = orders.map(q => ({ name: q.name, input: ON_TILES.has(q.name) ? shifted(q.input, -w.ox, -w.oy) : q.input })); // in names: the land may have been drawn wider before the button is pressed
    this.audio.play('error'); this.toast({ slot: 'asked', text: error.message, tone: 'warn', ms: 12000, action: 'Proponi', onAction: async () => {
      if (this.game !== g || !this.ready()) return; const why = await this.council?.reason(error.who?.[0]?.dept); if (why === null || this.game !== g || !this.ready()) return; const all = await Promise.all(named.map(q => g.do(q.name, placeIn(g.world, q.name, q.input), why || undefined, { propose: true }))), bad = all.find(r => !r.ok); if (this.game === g) this.toast(bad ? { text: bad.error.message, tone: 'warn' } : { slot: 'asked', text: 'La proposta è partita.', tone: 'info' });
    } }); return false;
  }
  /** One change of the city, by name: a command of the API layer. Says no aloud when it is refused, and gives back the answer. cue: the sound of a yes. */
  async act(name, input, { cue, quiet = false } = {}) {
    if (this.guest()) return { ok: false }; if (!this.ready()) return { ok: false }; const g = this.game, r = await g.do(name, input); if (this.game !== g) return r;
    if (!r.ok) { if (!quiet && r.error.may_propose) this.theirs(r.error, [{ name, input }]); else if (!quiet) { this.audio.play('error'); this.toast({ text: r.error.message, tone: 'warn' }); } } else if (r.pending) this.toast({ slot: 'asked', text: 'È di un altro settore: la proposta è partita.', tone: 'info' }); else if (cue) this.audio.play(cue); this.hud.update(); this.windows.touched(); return r;
  }
  /** Can something be done now? When the line is down the map can be looked at and nothing else. */
  ready() { if (this.game?.online) return true; this.audio.play('error'); this.toast({ slot: 'line', text: this.status.line() || 'La linea è caduta: riprova fra un momento.', tone: 'warn' }); return false; }
  /** One work on the map. Told at once when it cannot be; otherwise its tiles show as arriving until the server has done it. Resolves with true when it is done. */
  async run(cmd) {
    if (this.guest() || !this.ready()) return false; const t = TOOLS[cmd.tool], g = this.game, no = text => { this.audio.play('error'); this.toast({ text: text || 'Qui non si può costruire.', tone: 'warn' }); return false; }, p = g.preview(cmd); if (!p.ok) return no(p.error);
    const dept = this.palette.foreign(t, p); let why; if (dept) { why = await this.council.reason(dept, { tool: t, cost: p.cost }); if (why === null || this.game !== g || !this.ready()) return false; }
    this.audio.play(soundForTool(t)); const orders = toApi(cmd, g.world), all = await Promise.all(orders.map(q => g.do(q.name, q.input, why || undefined, dept ? { propose: true } : undefined))), bad = all.find(r => !r.ok), errors = all.flatMap(r => r.data?.errors || []); if (this.game !== g) return false; this.windows.touched(); if (bad) return bad.error.may_propose ? this.theirs(bad.error, orders.filter((_, k) => all[k].error?.may_propose)) : no(bad.error.message); if (errors.length) no(errors[0].error);
    if (all.some(r => r.pending)) this.toast({ slot: 'asked', text: 'È di un altro settore: la proposta è partita.', tone: 'info' }); else this.emit('exec', { tool: t, cmd, result: { ok: true, cost: all.reduce((a, r) => a + (r.data?.cost ?? r.data?.total_cost ?? 0), 0) } });
    if (t.group === 'emergency') this.release(); this.hud.update(); if (t.building && this.palette.open) this.palette.render(); if (t.building && BUILDINGS[t.building].unique && this.tool === t) { this.setTool(null); this.windows.refresh('works'); } this.hud.tools(); return true;
  }
  async undo() {
    if (this.guest() || !this.ready()) return false; const g = this.game, had = g.canUndo(), r = had ? await g.do('undo', { count: 1 }) : { ok: false }; if (this.game !== g) return false; const ok = r.ok && r.data?.undone !== 0; this.audio.play(ok ? 'undo' : 'error'); this.toast({ text: ok ? 'Ultima costruzione annullata e rimborsata.' : had && r.error ? r.error.message : 'Niente da annullare: si può tornare indietro solo sulle costruzioni dell’ultimo mese.', tone: ok ? 'info' : 'warn' }); this.hud.update(); this.hud.tools(); this.windows.touched(); return ok;
  }
  query(x, y) { this.windows.rest().then(() => { if (!this.windows.open.has('query')) { const p = this.view.worldToScreen(x + 0.5, y + 0.5); if (!isPhone() && p.x < 460) this.windows.pos.set('query', { x: innerWidth - (this.palette.open ? 850 : 500), y: 104 }); else this.windows.pos.delete('query'); } this.windows.show('query', { x, y }); this.reveal(x, y); }); this.view.setCursor({ tiles: [{ x, y, ok: true }], ok: true, tool: 'query' }); this.emit('query'); }
  /** Slides the map just enough to keep a tile clear of the open sheet and of the top bars. Zoom does not change. */
  reveal(x, y, id = 'query') {
    const v = this.view, w = this.windows.open.get(id); if (!v || !w) return; const p = v.worldToScreen(x + 0.5, y + 0.5), r = w.el.getBoundingClientRect(), top = (this.hud.vitals.getBoundingClientRect().bottom || 60) + 24, side = r.width < innerWidth * 0.9, m = 28;
    const hid = p.x > r.left - m && p.x < r.right + m && p.y > r.top - m && p.y < r.bottom + m; if (!hid && p.y > top && p.x > m && p.x < innerWidth - m && p.y < innerHeight - m) return;
    const to = side ? { x: r.left > innerWidth - r.right ? r.left / 2 : (r.right + innerWidth) / 2, y: hid ? innerHeight * 0.55 : p.y } : { x: Math.max(60, Math.min(innerWidth - 60, p.x)), y: (top + Math.max(top + 40, r.top)) / 2 };
    const g = v.pick(to.x, to.y), c = v.pick(innerWidth / 2, innerHeight / 2); if (g && c) v.focus(c.x + 0.5 + x - g.x, c.y + 0.5 + y - g.y, { animate: !this.settings.reducedMotion, dist: v.rig?.goal.d });
  }
  /** Follows a link of the handbook or of a diagnosis: {tool|group|panel|overlay}. On a phone the sheet makes room. */
  go(l) { if (!l) return; if (!l.panel && !l.overlay && isPhone()) this.windows.closeAll(); if (l.tool) this.setTool(l.tool); else if (l.group) this.palette.show(l.group); else if (l.panel) this.windows.show(l.panel, l.arg); else if (l.overlay) this.map(l.overlay); }
  /** A data map asked for by a register: on a phone the register makes room. */
  map(id) { this.windows.tuck(); this.setOverlay(id); }
  jump(x, y) { this.windows.tuck(); this.view.focus(x + 0.5, y + 0.5, { animate: !this.settings.reducedMotion }); }
  /** The mayor decides the speed; anybody may stop the clock, and take back a pause of his own. */
  setSpeed(n) {
    if (this.editing || this.guest() || !this.ready()) return; const g = this.game; this.held = false; if (n && g.state.over) return this.overNote(); if (n) this.lastSpeed = n; this.audio.play('tap');
    if (this.governs) { g.setSpeed(n); this.hud.asked = { v: n, until: performance.now() + 1500 }; } else if (!this.holds) return this.toast({ slot: 'clock', text: 'Il calendario lo tocca chi ha un settore. Chiedine uno al sindaco.', tone: 'info' }); else if (!n) g.pause(true); else if (g.people.clock.pauses?.some(p => p.id === g.you?.id)) g.pause(false); else return this.toast({ slot: 'clock', text: 'La velocità la decide il sindaco. Tu puoi mettere in pausa.', tone: 'info' }); this.hud.update(); this.emit('speed', n);
  }
  /** How fast the calendar really goes now: 0 while somebody has stopped it. */
  get speed() { const c = this.game?.people.clock; if (this.game && !this.game.online) return 0; return paceOf(c, this.game?.state?.speed); }
  /** Data maps the server has to send: the one on screen, and those the goals are measured on. */
  layers() { const g = this.game; if (!g) return; const sc = g.state.scenario?.status === 'active' ? g.state.scenario.goals.flatMap(q => GOAL_MAPS[q.metric] || []) : []; g.watch([...new Set([this.overlay, ...sc, ...(LIFE_NEEDS[this.overlay] || [])])].filter(k => DATA_LAYERS.includes(k))); }
  setOverlay(id) { this.overlay = OVERLAYS[id] ? id : 'none'; this.layers(); this.view.setOverlay(this.overlay); this.hud.showLegend(this.overlay); this.hud.paint(); this.windows.refresh('overlay'); this.emit('overlay', id); }
  setUnderground(v) { this.underground = v; this.view?.setUnderground(v); this.hud.bUnder.setAttribute('aria-pressed', v); }
  setPanMode(v) { this.panMode = v; this.hud.bPan.setAttribute('aria-pressed', v); }
  escape() {
    if (this.photo) { this.setPhoto(false); return true; } if (this.leaveStage()) return true; if (this.input.pending) { this.input.setPending(null); return true; } if (this.input.kc?.a) { this.input.kc.a = null; return true; } if (this.tool) { this.setTool(null); return true; } if (this.palette.open) { this.palette.close(); return true; } if (this.life?.escape()) return true; if (this.windows.closeTop()) return true; if (this.overlay !== 'none') { this.setOverlay('none'); return true; } if (this.underground) { this.setUnderground(false); return true; } return false;
  }
  shortcut(e) {
    if (e.shiftKey && e.code === 'KeyG' && !this.editing) { this.windows.toggle('gulf'); return true; } if (e.shiftKey && !this.editing && (/^Key/.test(e.code) && this.windows.later(() => this.shortcut(e)) || this.life?.shortcut(e))) return true; if (this.visiting && !['KeyU', 'KeyI', 'KeyP', 'KeyM', 'KeyH', 'KeyG'].includes(e.code) && e.key !== '?') return false;
    if (tenderKey(this, e)) return true;
    if (/^Digit\d$/.test(e.code) && !this.editing) { const g = GROUPS[(+e.code[5] + 9) % 10]; if (g) this.palette.toggle(g.id); return true; } if (this.editing && !['BracketLeft', 'BracketRight'].includes(e.code)) return false;
    const W = w => () => this.windows.toggle(w), K = {
      Space: () => this.setSpeed(this.speed ? 0 : this.lastSpeed || 1), Comma: () => this.setSpeed(Math.max(0, this.speed - 1)), Period: () => this.setSpeed(Math.min(3, this.speed + 1)), KeyU: () => { this.dug = false; this.setUnderground(!this.underground); }, KeyZ: () => this.undo(), KeyX: () => this.setTool('bulldoze'), KeyI: () => this.setTool('query'), KeyP: () => this.setPhoto(true),
      KeyY: W('today'), KeyB: W('budget'), KeyM: W('datamap'), KeyG: W('graphs'), KeyN: W('news'), KeyC: W('advisors'), KeyO: W('offers'), KeyH: W('help'), KeyL: W('versions'), KeyT: W('taxes'), KeyV: () => { if (this.input.rotate()) this.audio.play('tap'); }, KeyJ: W('works'), KeyK: W('honours'),
      BracketLeft: () => { this.palette.radius(this.input.radius - 1); }, BracketRight: () => { this.palette.radius(this.input.radius + 1); },
    }; const f = e.key === '?' ? W('help') : K[e.code]; if (!f) return this.life?.shortcut(e) || false; f(); return true;
  }

  // ---- copies
  /** The city as a file, the way the server keeps it. */
  async exportCity(id = this.city) { const r = await this.server.export(id), c = this.server.card(id) || {}, s = id === this.city && this.game?.state || c; if (!r.ok) return this.toast({ text: r.error.text, tone: 'bad' }); download(`${fileSlug(s.name)}-${s.year}.json`, r.data); this.toast({ text: 'La città è tra i download: il file si riapre da «Le tue città».', tone: 'good' }); }
  async copy(text) { try { await navigator.clipboard.writeText(text); this.toast({ slot: 'copy', text: 'Copiato.', tone: 'good' }); } catch { this.toast({ slot: 'copy', text: 'Non riesco a copiare: tieni premuto sul testo e copialo.', tone: 'warn' }); } }
  /** Text size asked by the player, held back over the map, where the bars would hide the town: sheets take the whole of it (--uiw). */
  fit() { const ph = isPhone(), k = this.scale = Math.min(this.settings.uiScale, ph ? 1.3 : Math.min(1.3, Math.max(1, innerWidth / 860))); document.body.classList.toggle('huge', this.settings.uiScale >= 1.5); this.ui.style.setProperty('--ui', this.scale); this.ui.style.setProperty('--uiw', this.settings.uiScale / this.scale); document.body.classList.toggle('tight', !ph && innerWidth / k <= 1120); }
  /** The server saves by itself; this puts today aside, to come back to. */
  async quickSave() { if (this.editing || this.guest() || !this.ready()) return; if (!this.mayor) return this.toast({ text: 'La città si salva da sola. Le versioni le mette da parte il sindaco.', tone: 'info' }); const s = this.game.state, r = await this.server.act(this.city, 'versions', { name: `${s.day} ${MONTH_NAMES[s.month].toLowerCase()} ${s.year}` }); if (!r.ok) return this.toast({ text: r.error.text, tone: 'warn', action: 'Versioni', onAction: () => this.windows.show('versions') }); this.audio.play('coin'); this.toast({ text: 'Versione messa da parte. La città si salva comunque da sola.', tone: 'good', action: 'Versioni', onAction: () => this.windows.show('versions') }); this.windows.refresh('versions'); }
  setPhoto(v) {
    if (v === this.photo) return; this.photo = v; document.body.classList.toggle('photo', v); this.photoEl?.remove(); if (!v) { this.applySettings(false); if (this.photoHeld) this.game?.pause(false); this.photoHeld = false; return; } this.windows.closeAll(); this.palette.close(); this.setTool(null); const b = (t, f, c = '') => h('button', { type: 'button', class: 'btn ' + c, onclick: f }, t); this.photoHeld = this.holds && !this.visiting && !!this.game.people.clock.running; if (this.photoHeld) this.game.pause(true);
    this.photoEl = h('div', { id: 'photo' }, h('div', { class: 'paper', role: 'toolbar', 'aria-label': 'Fotografia' }, b('Giorno', () => this.view.setTimeOfDay(13)), b('Tramonto', () => this.view.setTimeOfDay(18.6)), b('Notte', () => this.view.setTimeOfDay(22.5)), b('Scatta', () => { this.audio.play('shutter'); download(`${fileSlug(this.game.state.name)}-${this.game.state.year}.png`, this.view.screenshot()); this.toast({ text: 'Fotografia salvata tra i download.', tone: 'good' }); }, 'btn-main'), b('Fine', () => this.setPhoto(false)))); this.ui.append(this.photoEl); this.photoEl.querySelector('.btn-main').focus();
  }

  // ---- settings
  applySettings(save = true) {
    this.settings = sanitizeSettings(this.settings); const s = this.settings; if (save) saveSettings(s); this.audio.set = s; this.audio.apply(); this.fit(); document.documentElement.classList.toggle('calm', s.reducedMotion); setColourSafe(s.cvd); ZONE_COL.forEach((c, i) => document.documentElement.style.setProperty(`--z${i}`, c));
    if (this.view) { this.view.setQuality(s.quality); this.view.setTimeOfDay(HOURS[s.dayNight]); this.view.setReducedMotion?.(s.reducedMotion); this.view.setSignsVisible?.(s.labels); if (this.overlay !== 'none') { this.view.setOverlay(this.overlay); this.hud.showLegend(this.overlay); } }
  }
  set(k, v) { this.settings[k] = v; this.applySettings(); }
  /** Something folded has been opened, or folded again: remembered in this browser. */
  unfold(key, on = true) { if (this.settings.folds[key] === on) return; this.settings.folds = { ...this.settings.folds, [key]: on }; saveSettings(this.settings); }
  toast(t) { if (this.stage?.id === 'film') { const q = overFilm(this.heldSlips ||= [], t); this.heldSlips = q.later; if (!q.now) return; } this.hud.toast(t); } say(t) { this.hud.live.textContent = t; }

  hour() { const v = this.view; return HOURS[this.settings.dayNight] ?? v?.hour ?? v?.timeOfDay ?? 12; }
  frame(now) {
    requestAnimationFrame(t => this.frame(t)); const dt = Math.min(100, Math.max(0, now - this.last)); this.last = now; if (!this.playing) return;
    const st = this.stage; if (st) { st.frame?.(dt); if (this.stage && !st.draws) this.view.update(dt); if ((this.t.slow += dt) > 1000) { this.t.slow = 0; this.audio.follow(this.game.state, this.hour()); } return; }
    if (!this.game.state.disasters.length) this.calmPace = this.speed; this.input.frame(dt); this.view.setWork(this.building); this.view.setCables(this.palette.open === 'power' || this.tool?.group === 'power'); this.view.update(dt); this.onmap.frame(); this.palette.frame(); const t = this.t;
    if ((t.hud += dt) > 200) { t.hud = 0; this.hud.update(); } if ((t.map += dt) > 600) { t.map = 0; this.hud.paint(); } if ((t.slow += dt) > 1000) { t.slow = 0; this.audio.follow(this.game.state, this.hour()); this.windows.refresh('live'); this.tutorial.tick(); this.eye(); }
  }
  /** Once a second, in company: where I am looking, for the others. */
  eye() { const q = this.view?.rig?.goal, g = this.game; if (q && !this.visiting && g.people.here.length > 1) g.look(Math.round(q.x), Math.round(q.z)); }
}
