// Application shell: owns the running game, the view, settings and all interface parts.
import { TOOLS, BUILDINGS, OVERLAYS, DISASTERS } from '../core/catalog.js';
import { h, cleanText, isPhone, slider, fmt, money } from './dom.js';
import { loadSettings, saveSettings, sanitizeSettings, putSave, download, fileSlug, listSaves, deleteSave, isPersistent, wrapExport, cityKey, stale } from './store.js';
import { pickNotices } from './notices.js';
import { AudioEngine, soundForTool } from '../audio/audio.js';
import { Windows } from './windows.js';
import { Hud } from './hud.js';
import { Palette } from './palette.js';
import { Input } from './input.js';
import { Title, randomSeed } from './title.js';
import { Tutorial } from './tutorial.js';
import { Loader, painted } from './loader.js';
import { GROUPS, lockReason } from './catalogue.js';
import { HAZ } from '../core/constants.js';
import { GREAT } from '../core/great.js';
import { setColourSafe, tintLayer, ZONE_COL } from './mapdraw.js';
/** Who goes first to each kind of trouble. The drawer still offers the others. */
export const RESPONDER = { fire: 'fire', volcano: 'fire', sirocco: 'fire', bloom: 'fire', adrift: 'fire', riot: 'police' };
const HOURS = { auto: null, day: 13, sunset: 18.6, night: 22.5 };
/** Nothing can change the town of another mayor, not even by mistake: every door of the engine that builds, pays or signs answers no. Its date stands still while its streets move. */
export function lookOnly(g) { const no = { ok: false, cost: 0, changed: 0, error: 'Sei in visita: qui puoi guardare, non cambiare.' }; g.refreshUtilities?.(); g.state.speed = 1; for (const k of ['exec', 'setTax', 'setFunding', 'setOrdinance', 'takeLoan', 'repayLoan', 'answerOffer', 'chooseHonour', 'chooseWork', 'setWorkPace', 'triggerDisaster', 'setSpeed', 'update', 'runDays', 'setSeaLevel', 'regenerate', 'found']) if (typeof g[k] === 'function') g[k] = () => no; g.undo = g.canUndo = () => false; return g; }
export class App {
  constructor() {
    this.canvas = document.getElementById('gl'); this.ui = document.getElementById('ui'); this.subs = new Map(); this.settings = loadSettings(); this.game = this.view = this.tool = this.visiting = null; this.playing = this.editing = this.panMode = this.underground = this.photo = false; this.overlay = 'none';
    this.audio = new AudioEngine(this.settings); this.windows = new Windows(this.ui, this); this.hud = new Hud(this); this.palette = new Palette(this); this.input = new Input(this, this.canvas); this.tutorial = new Tutorial(this); this.title = new Title(this); this.loader = new Loader(this); this.windows.loader = () => import('./panels/index.js').then(m => m.registerPanels(this)); this.applySettings(false);
    this.last = performance.now(); this.t = { hud: 0, map: 0, slow: 0 }; addEventListener('resize', () => this.view?.resize()); addEventListener('orientationchange', () => setTimeout(() => this.view?.resize(), 250));
    const first = () => this.audio.start(); addEventListener('pointerdown', first, { capture: true }); addEventListener('keydown', first, { capture: true });
    addEventListener('keydown', e => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) document.body.classList.add('kbd'); }); addEventListener('pointerdown', () => document.body.classList.remove('kbd'), { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.leave(); else this.last = performance.now(); }); addEventListener('pagehide', () => this.leave());
    this.setPlaying(false); this.preload(); requestAnimationFrame(t => this.frame(t));
  }
  /** Rules and renderer, fetched once. Rejects with a visible message when the files cannot be reached. */
  engine() { return this.loading ||= import('./engine.js').then(m => { this.E = m; return m; }).catch(e => { this.loading = null; console.warn('motore non caricato', e); this.toast({ text: 'Il gioco non si è caricato: controlla la connessione e riprova.', tone: 'bad' }); throw e; }); }
  preload() { const go = () => { this.windows.load().catch(() => {}); this.engine().catch(() => {}); }; window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 500); }
  leave() { if (this.playing && !this.editing && !this.visiting && this.game) this.autosave(true); }
  on(ev, fn) { if (!this.subs.has(ev)) this.subs.set(ev, new Set()); this.subs.get(ev).add(fn); return () => this.subs.get(ev).delete(fn); }
  emit(ev, p) { for (const f of [...(this.subs.get(ev) || [])]) f(p); }
  setPlaying(v) { this.playing = v; this.hud.visible(v); this.palette.visible(v); if (!v) this.tutorial.stop(false); }

  // ---- life cycle
  /** Opens a town behind the progress page: make(E) returns the Game. One at a time; what fails leaves the previous screen as it was. */
  async begin(name, make, opts = {}, after) {
    if (this.opening) return null; this.opening = true; this.held = 0; const L = this.loader, was = this.playing, hold = v => { this.playing = v; }; L.open(name);
    try {
      await L.step(0.04, 'Srotolo le mappe'); const E = await this.engine(); await L.step(0.12, opts.wait || 'Preparo il territorio'); hold(false); const g = await make(E); await L.step(0.4, 'Disegno la città'); this.attach(g, opts); hold(false);
      const v = this.view; v.onProgress = (p, t) => L.set(0.4 + 0.6 * p, t); while (v.job && !v.lost) { v.update(16); await painted(); } v.onProgress = null; await L.step(1); hold(true); this.hud.paint(); this.last = performance.now(); L.close(); after?.(g); return g;
    } catch (e) { if (this.game && was) hold(true); else { this.setPlaying(false); this.title.show(); } throw e; } finally { this.opening = false; L.close(); }
  }
  attach(game, { editing = false, tutorial = false, visit = null } = {}) {
    this.visiting = visit; document.body.classList.toggle('visiting', !!visit); this.off?.forEach(f => f()); this.off = []; this.windows.closeAll(); this.game = window.__game = game; this.editing = editing; document.body.classList.toggle('editing', editing); this.input.reset(); this.setPhoto(false); this.tool = null; this.overlay = 'none'; this.hud.fresh(); this.notes = null; this.lastNews = -Infinity; this.lastThumb = ''; this.autoSlot = undefined; this.saveFailed = false; if (!visit) game.state.cityId ||= Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    if (!this.view) { this.view = new this.E.View(this.canvas, game, { quality: this.settings.quality, reducedMotion: this.settings.reducedMotion }); window.__view = this.view; this.view.resize(); } else this.view.setGame(game); tintLayer(this.view.maps);
    this.view.setOverlay('none'); this.setUnderground(false); this.applySettings(false); this.title.hide(); this.setPlaying(true); if (visit) this.palette.visible(false); else this.listen(game); this.palette.close(); this.hud.update(); this.last = performance.now(); this.canvas.focus({ preventScroll: true });
    if (editing) this.startEditor(); else { this.editorBar?.remove(); if (tutorial && !this.settings.tutorialDone) this.guide(); } this.emit('game', game);
  }
  /** The clock waits while a newcomer learns to build. */
  guide() { this.game.setSpeed(0); this.tutorial.start(); this.hud.update(); }
  /** Another mayor's town, from a published copy: to look at, never to keep. The own town waits in memory, already put away, and comes back as it was. meta: {region, city, name, mayor}. */
  async visit(data, meta) {
    const own = this.playing && !this.editing && !this.visiting ? this.game : this.visiting?.own || null; if (own && !this.visiting) { this.held = 0; own.setSpeed(0); this.notch(); if (!(await this.putAway())) return null; }
    return this.begin(meta.name, E => { const g = E.Game.load(data); lookOnly(g); return g; }, { visit: { ...meta, own }, wait: 'Apro la copia pubblicata' }, g => { this.lookAgain(g.state.camera); this.emit('visit', this.visiting); });
  }
  /** Back to the own town, or to the title when there was none. */
  async endVisit() { const own = this.visiting?.own; if (!this.visiting) return null; if (!own) { await this.toTitle(true); return null; } return this.begin(own.state.name, () => own, { wait: 'Torno in municipio' }, g => { this.lookAgain(g.state.camera); this.toast({ slot: 'clock', text: `Di nuovo a ${g.state.name}. Il calendario è fermo.`, tone: 'good', action: 'Avvia', onAction: () => this.setSpeed(1), ms: 9000 }); }); }
  /** True, and says so, when what is asked cannot be done in the town of somebody else. */
  guest() { if (!this.visiting) return this.gulf?.parkedNote() || false; this.toast({ slot: 'guest', text: 'Sei in visita: qui puoi guardare, non cambiare.', tone: 'info', action: 'Torna alla tua città', onAction: () => this.endVisit() }); return true; }
  start(opts, { editor = false, tutorial = true, prepare } = {}) { return this.begin(opts.name || 'Nuova città', async E => { const g = E.Game.create(editor ? { ...opts, settle: false } : opts); g.pendingEra = editor && opts.settle !== false ? opts.era : null; g.state.settings.disasters = this.settings.disasters; await prepare?.(g); return g; }, { editing: editor, tutorial }, () => { if (!editor && opts.scenario) this.windows.show('scenario'); }); }
  load(data) {
    return this.begin(cleanText(data?.state?.name, 32) || 'Città salvata', E => { const g = E.Game.load(data); g.state.settings ||= {}; g.setSpeed(0); return g; }, { wait: 'Rileggo i registri' }, g => { this.lookAgain(g.state.camera); if (g.state.over) this.overNote(); else if (!this.gulf?.parked) this.toast({ slot: 'clock', text: `Bentornato a ${g.state.name}. Il calendario è fermo.`, tone: 'good', action: 'Avvia', onAction: () => this.setSpeed(1), ms: 9000 }); });
  }
  /** The point of view travels with the city. */
  notch() { const q = this.view?.rig?.goal, r = v => Math.round(v * 100) / 100; if (q && this.game && [q.x, q.z, q.d, q.yaw, q.pitch].every(Number.isFinite)) this.game.state.camera = { x: r(q.x), y: r(q.z), d: r(q.d), yaw: r(q.yaw), pitch: r(q.pitch) }; }
  lookAgain(c) { const v = this.view, q = v?.rig?.goal; if (!q || !c || ![c.x, c.y, c.d, c.yaw, c.pitch].every(Number.isFinite)) return; const n = this.game.world.size, in01 = t => Math.max(0, Math.min(n, t)); v.rotateBy(c.yaw - q.yaw); v.tiltBy(c.pitch - q.pitch); v.focus(in01(c.x), in01(c.y), { animate: false, dist: Math.max(7, c.d) }); }
  startEditor() {
    const g = this.game, w = g.world, land = () => { let n = 0; for (const v of w.water) if (!v) n++; note.textContent = `Terraferma ${Math.round(n / w.water.length * 100)}%. Tutto è gratuito finché non fondi la città.`; }, note = h('small'), sea = slider({ label: 'Livello del mare', min: 0, max: 12, value: w.seaLevel, onChange: v => { g.setSeaLevel(v); land(); this.hud.paint(); } }); g.setEditor(true); this.editorBar?.remove();
    this.editorBar = h('div', { id: 'editorbar', class: 'paper' }, h('div', { class: 'ed-txt' }, h('b', null, 'Modella il terreno'), note), sea, h('button', { type: 'button', class: 'btn', onclick: () => { g.regenerate({}, randomSeed()); sea.set(w.seaLevel); land(); this.hud.paint(); } }, 'Rigenera'), h('button', { type: 'button', class: 'btn', onclick: () => this.toTitle(true) }, 'Esci'), h('button', { type: 'button', class: 'btn btn-main', onclick: () => this.found() }, 'Fonda la città')); land(); this.ui.append(this.editorBar); this.palette.visible(true); this.setTool('raise'); if (!isPhone()) this.palette.show('terrain');
  }
  found() { const g = this.game; setTimeout(() => this.emit('founded', g), 0); g.found(); this.editorBar.remove(); this.editing = false; document.body.classList.remove('editing'); this.setTool(null); this.palette.close(); this.palette.visible(true); g.setSpeed(1); this.hud.update(); this.audio.play('fanfare'); this.toast({ text: `${g.state.name} è fondata. Buon lavoro!`, tone: 'good' }); if (!this.settings.tutorialDone) this.guide(); this.windows.refresh('live'); }
  /** A copy before this town leaves the screen. False when there is no copy and the player would rather stay. */
  async putAway() { return (await this.autosave()) || this.windows.confirm({ title: 'La copia non è riuscita', text: 'Il browser non ha potuto conservare questa città: se vai avanti, ciò che non hai già salvato va perso. Puoi restare ed esportarla in un file.', ok: 'Vai avanti lo stesso', cancel: 'Resta qui', danger: true }); }
  async toTitle(force) {
    if (!force && this.playing && !this.editing && !this.visiting) { const ok = await this.windows.confirm({ title: 'Tornare al titolo?', text: 'Salvo prima una copia automatica della città.', ok: 'Salva ed esci', cancel: 'Resta qui' }); if (!ok) return; if (!(await this.putAway())) return; }
    this.setPhoto(false); this.game?.setSpeed(0); this.off?.forEach(f => f()); this.off = []; this.windows.closeAll(); this.editorBar?.remove(); this.editing = false; this.visiting = null; document.body.classList.remove('editing', 'visiting'); this.input.reset(); this.setPlaying(false); this.title.show(); this.emit('title');
  }
  listen(g) {
    const on = (e, f) => this.off.push(g.on(e, f)), T = (kind, t) => this.notice(kind, t);
    on('toast', p => { T('toast', p); if (p.tone === 'bad') this.audio.play('error'); }); on('news', n => T('news', { text: n.headline, tone: n.tone, x: n.x, y: n.y }));
    on('disaster', ({ phase, d }) => { if (phase === 'start') { this.audio.play('alarm'); this.audio.play({ sirocco: 'gust', bloom: 'water', adrift: 'horn' }[d.type] || 'boom'); if (g.state.speed > 1) g.setSpeed(1); T('disaster', { slot: 'dis-' + d.type, text: `${this.disasterName(d)}!`, tone: 'bad', x: d.x, y: d.y, ms: 12000, action: 'Soccorsi', onAction: () => this.rescue() }); } if (phase === 'end') T('calm', { slot: 'dis-' + d.type, text: `Emergenza finita: ${this.disasterName(d).toLowerCase()}.`, tone: 'good', ...(this.heaps() > 2 ? { action: 'Sgombera le macerie', onAction: () => this.clearRubble(), ms: 12000 } : { x: d.x, y: d.y }) }); if (phase !== 'move') this.hud.pins(); });
    on('offer', o => { this.windows.refresh('offer'); if (this.windows.open.has('offers')) return; this.audio.play('bell'); T('offer', { slot: 'offer', text: o.title, action: 'Leggi', onAction: () => this.windows.show('offers'), ms: 12000 }); }); on('unlock', u => { this.audio.play('good'); const t = this.unlockName(u); if (t) T('unlock', { text: `Novità: ${t}`, name: t, tone: 'good' }); this.palette.open && this.palette.render(); });
    on('achievement', a => { this.audio.play('fanfare'); T('achievement', { text: `Traguardo raggiunto: ${a.name}`, name: a.name, tone: 'good', action: 'Vedi', onAction: () => this.windows.show('achievements') }); });
    on('honour', p => { const q = g.sim.honours.report().find(r => r.id === p.quality); this.audio.play('lode'); this.windows.refresh('works'); T('honour', { slot: 'honour', text: `${q.name}: il paese ha meritato una lode. Scegli un’opera fra tre.`, name: q.name, tone: 'good', action: 'Scegli', onAction: () => this.windows.show('honours'), ms: 14000 }); });
    on('work', e => { this.windows.refresh('works'); const go = { action: 'Apri', onAction: () => this.windows.show('works') }; if (e.kind === 'choice') { this.audio.play('bell'); T('work', { slot: 'work', text: `${GREAT[e.id].name}: ${GREAT[e.id].question}`, tone: 'warn', ...go, ms: 14000 }); } else { this.audio.play(e.kind === 'done' ? 'opera' : 'hammer'); T('work', { slot: 'work', text: e.kind === 'done' ? `${e.name}: opera compiuta.` : `${e.name}: finita la fase «${e.title}».`, tone: 'good', x: e.b.x, y: e.b.y, ms: 12000 }); } });
    on('scenario', ({ status }) => { if (status === 'won' || status === 'lost') { g.setSpeed(0); this.audio.play(status === 'won' ? 'fanfare' : 'bad'); this.windows.show('scenario'); } }); on('gameover', p => { g.setSpeed(0); this.audio.play('bad'); this.windows.show('gameover', p || {}); });
    on('speed', () => { this.hud.running(g.state.speed); this.hud.update(); }); on('funds', () => { this.t.hud = 1e3; }); on('month', () => { this.windows.refresh('month'); if (this.palette.open) this.palette.months(); this.months = (this.months || 0) + 1; if (this.settings.autosave && this.months % this.settings.autosave === 0) this.autosave(); }); on('year', () => { this.audio.play('bell'); this.windows.refresh('year'); if (!g.state.settings.autoBudget) { g.setSpeed(0); this.windows.show('budget'); } });
    on('building', ({ op }) => { if (op === 'add' && this.playing) this.emit('built'); }); on('edition', () => this.windows.refresh('edition'));
  }
  /** Things that happen in the same instant are weighed together, so that one event leaves one slip. */
  notice(kind, t) {
    (this.notes ||= []).push({ ...t, kind }); if (this.notes.length > 1) return;
    setTimeout(() => { const l = this.notes; this.notes = null; if (!l || !this.playing) return; const now = performance.now(); for (const n of pickNotices(l, { now, lastNews: this.lastNews, desk: this.game.state.offers?.length || 0, muted: !this.settings.news || this.game.state.speed > 2, busy: this.windows.modal || isPhone() && (this.windows.covering > 0 || !!this.input.pending || this.hud.toasts.childElementCount > 0) }).reverse()) { if (n.kind === 'news') this.lastNews = now; this.toast(n); } }, 0);
  }
  /** One tap from the alarm to the crew: the right team is in hand and the map is on the spot. The drawer opens only if that team does not exist. */
  rescue() {
    const d = this.game.state.disasters.find(q => Number.isFinite(q.x)), kind = RESPONDER[d?.type] || 'medic'; if (isPhone()) this.windows.closeAll(); if (!d || lockReason(TOOLS['dispatch_' + kind], this.game)) { this.palette.show('emergency'); return; }
    this.setTool('dispatch_' + kind); if (this.game.state.speed) { const v = this.game.state.speed; this.setSpeed(0); this.held = v; this.toast({ slot: 'held', text: 'Il calendario aspetta: tocca dove mandare la squadra.', ms: 6000 }); } this.view.focus(d.x + 0.5, d.y + 0.5, { animate: !this.settings.reducedMotion });
  }
  /** The clock stopped for the crew starts again once it is sent, or when the player gives up. */
  release() { const v = this.held; this.held = 0; if (v && this.playing && !this.game.state.speed && !this.game.state.over) this.setSpeed(v); }
  overNote() { this.toast({ text: 'Il mandato è finito: puoi guardare la città, non più amministrarla.', tone: 'warn', action: 'Titolo', onAction: () => this.toTitle(true) }); }
  disasterName(d) { return DISASTERS[d?.type]?.name || 'Emergenza'; }
  unlockName(u) { return u?.name || TOOLS['b_' + u?.what]?.name || TOOLS[u?.what]?.name || ''; }

  // ---- commands
  setTool(id) {
    if (id && id !== 'query' && this.guest()) return; if (this.held && !/^dispatch_/.test(id || '')) this.release();
    const t = id ? TOOLS[id] : null; if (t) this.windows.dropTucked(); if (t && t.id !== 'query' && this.game.state.over) return this.overNote(); if (t && !this.editing) { const lock = lockReason(t, this.game); if (lock) { this.toast({ text: `${t.name}: ${lock}.`, tone: 'warn' }); return; } }
    if (t?.id === 'rubble') { this.clearRubble(); return; }
    this.input.setPending(null); this.input.kc = null; if (this.tool && t && this.tool !== t && this.tool.id !== 'query') this.prevTool = this.tool; this.tool = t; this.audio.play('tap'); this.setPanMode(false); if (t) { this.setUnderground(t.layer === 'under' || t.building === 't_metro' || t.building === 't_junction' && this.underground); } this.input.turn = null; if (t && this.palette.open && isPhone()) this.palette.close(); if (this.palette.open) this.palette.render(); else this.palette.mark(); this.palette.chip(); this.hud.tools(); this.input.dirtyHover = true; if (!t) this.view?.setCursor(null); this.emit('tool', id);
  }
  heaps() { let n = 0; for (const v of this.game.world.hazard) if (v === HAZ.RUBBLE) n++; return n; }
  /** Every heap in town at once: there is nothing to aim at, so it asks and does. */
  async clearRubble() {
    if (this.guest()) return false;
    const n = this.heaps(), cmd = { tool: 'rubble', x0: 0, y0: 0 }; if (!n) { this.toast({ text: 'In città non ci sono macerie.', tone: 'info' }); return false; }
    const p = this.game.preview(cmd); if (p.ok && !(await this.windows.confirm({ title: 'Sgomberare tutte le macerie?', icon: 'pick', text: `${fmt(n)} caselle, ${money(p.cost)} in tutto. Le zone restano: chi abitava lì può ricostruire.`, ok: 'Sgombera', cancel: 'Non ora' }))) return false;
    this.palette.close(); return this.run(cmd);
  }
  async commit(cmd) {
    if (this.guest()) return false;
    const t = TOOLS[cmd.tool]; if (t.id === 'sign') { const old = this.game.world.signs.find(q => q.x === cmd.x0 && q.y === cmd.y0), text = await this.windows.confirm({ title: old ? 'Modifica il cartello' : 'Nuovo cartello', icon: 'sign', ok: 'Pianta', input: { label: 'Testo del cartello', value: old?.text, max: 40, placeholder: 'Per esempio: Belvedere' }, text: 'Lascia vuoto per rimuoverlo.' }); if (text == null) return false; cmd.text = cleanText(text, 40); }
    return this.run(cmd);
  }
  run(cmd) {
    if (this.guest()) return false;
    const t = TOOLS[cmd.tool], r = this.game.exec(cmd); if (!r.ok) { this.audio.play('error'); this.toast({ text: r.error || 'Qui non si può costruire.', tone: 'warn' }); return false; }
    this.audio.play(soundForTool(t)); this.emit('exec', { tool: t, cmd, result: r }); if (t.group === 'emergency') this.release(); this.hud.update(); if (t.building && this.palette.open) this.palette.render(); if (t.building && BUILDINGS[t.building].unique) { this.setTool(null); this.windows.refresh('works'); } this.hud.tools(); return true;
  }
  undo() { if (this.guest()) return false; const had = this.game.canUndo(), ok = this.game.undo(); this.audio.play(ok ? 'undo' : 'error'); if (ok || !had) this.toast({ text: ok ? 'Ultima costruzione annullata e rimborsata.' : 'Niente da annullare: si può tornare indietro solo sulle costruzioni dell’ultimo mese.', tone: ok ? 'info' : 'warn' }); this.hud.update(); this.hud.tools(); return ok; }
  query(x, y) { this.windows.load().then(() => { if (!this.windows.open.has('query')) { const p = this.view.worldToScreen(x + 0.5, y + 0.5); if (!isPhone() && p.x < 460) this.windows.pos.set('query', { x: innerWidth - (this.palette.open ? 850 : 500), y: 104 }); else this.windows.pos.delete('query'); } this.windows.show('query', { x, y }); this.reveal(x, y); }); this.view.setCursor({ tiles: [{ x, y, ok: true }], ok: true, tool: 'query' }); this.emit('query'); }
  /** Slides the map just enough to keep a tile clear of the open sheet and of the top bars. Zoom does not change. */
  reveal(x, y) {
    const v = this.view, w = this.windows.open.get('query'); if (!v || !w) return; const p = v.worldToScreen(x + 0.5, y + 0.5), r = w.el.getBoundingClientRect(), top = (this.hud.vitals.getBoundingClientRect().bottom || 60) + 24, side = r.width < innerWidth * 0.9, m = 28;
    const hid = p.x > r.left - m && p.x < r.right + m && p.y > r.top - m && p.y < r.bottom + m; if (!hid && p.y > top && p.x > m && p.x < innerWidth - m && p.y < innerHeight - m) return;
    const to = side ? { x: r.left > innerWidth - r.right ? r.left / 2 : (r.right + innerWidth) / 2, y: hid ? innerHeight * 0.55 : p.y } : { x: Math.max(60, Math.min(innerWidth - 60, p.x)), y: (top + Math.max(top + 40, r.top)) / 2 };
    const g = v.pick(to.x, to.y), c = v.pick(innerWidth / 2, innerHeight / 2); if (g && c) v.focus(c.x + 0.5 + x - g.x, c.y + 0.5 + y - g.y, { animate: !this.settings.reducedMotion, dist: v.rig?.goal.d });
  }
  /** Follows a link of the handbook or of a diagnosis: {tool|group|panel|overlay}. On a phone the sheet makes room. */
  go(l) { if (!l) return; if (!l.panel && !l.overlay && isPhone()) this.windows.closeAll(); if (l.tool) this.setTool(l.tool); else if (l.group) this.palette.show(l.group); else if (l.panel) this.windows.show(l.panel, l.arg); else if (l.overlay) this.map(l.overlay); }
  /** A data map asked for by a register: on a phone the register makes room. */
  map(id) { this.windows.tuck(); this.setOverlay(id); }
  jump(x, y) { this.windows.tuck(); this.view.focus(x + 0.5, y + 0.5, { animate: !this.settings.reducedMotion }); }
  setSpeed(n) { this.held = 0; if (this.editing || this.guest()) return; if (n && this.game.state.over) return this.overNote(); if (n) this.lastSpeed = n; this.game.setSpeed(n); this.audio.play('tap'); this.hud.update(); this.emit('speed', n); }
  setOverlay(id) { this.overlay = OVERLAYS[id] ? id : 'none'; this.view.setOverlay(this.overlay); this.hud.showLegend(this.overlay); this.hud.paint(); this.windows.refresh('overlay'); this.emit('overlay', id); }
  setUnderground(v) { this.underground = v; this.view?.setUnderground(v); this.hud.bUnder.setAttribute('aria-pressed', v); }
  setPanMode(v) { this.panMode = v; this.hud.bPan.setAttribute('aria-pressed', v); }
  escape() {
    if (this.photo) { this.setPhoto(false); return true; } if (this.input.pending) { this.input.setPending(null); return true; } if (this.input.kc?.a) { this.input.kc.a = null; return true; } if (this.tool) { this.setTool(null); return true; } if (this.palette.open) { this.palette.close(); return true; } if (this.windows.closeTop()) return true; if (this.overlay !== 'none') { this.setOverlay('none'); return true; } if (this.underground) { this.setUnderground(false); return true; } return false;
  }
  shortcut(e) {
    if (e.shiftKey && e.code === 'KeyG' && !this.editing) { this.windows.toggle('gulf'); return true; } if (this.visiting && !['KeyU', 'KeyI', 'KeyP', 'KeyM', 'KeyH', 'KeyG'].includes(e.code) && e.key !== '?') return false;
    if (/^Digit\d$/.test(e.code) && !this.editing) { const g = GROUPS[(+e.code[5] + 9) % 10]; if (g) this.palette.toggle(g.id); return true; } if (this.editing && !['BracketLeft', 'BracketRight'].includes(e.code)) return false;
    const st = this.game.state, W = w => () => this.windows.toggle(w), K = {
      Space: () => this.setSpeed(st.speed ? 0 : this.lastSpeed || 1), Comma: () => this.setSpeed(Math.max(0, st.speed - 1)), Period: () => this.setSpeed(Math.min(3, st.speed + 1)), KeyU: () => this.setUnderground(!this.underground), KeyZ: () => this.undo(), KeyX: () => this.setTool('bulldoze'), KeyI: () => this.setTool('query'), KeyP: () => this.setPhoto(true),
      KeyY: W('today'), KeyB: W('budget'), KeyM: W('datamap'), KeyG: W('graphs'), KeyN: W('news'), KeyC: W('advisors'), KeyO: W('offers'), KeyH: W('help'), KeyL: W('saves'), KeyT: W('taxes'), KeyV: () => { if (this.input.rotate()) this.audio.play('tap'); }, KeyJ: W('works'), KeyK: W('honours'),
      BracketLeft: () => { this.palette.radius(this.input.radius - 1); }, BracketRight: () => { this.palette.radius(this.input.radius + 1); },
    }; const f = e.key === '?' ? W('help') : K[e.code]; if (!f) return false; f(); return true;
  }

  // ---- persistence
  thumb() { try { const src = this.view?.screenshot(); if (!src) return Promise.resolve(''); return new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 312; c.height = 198; const r = Math.max(312 / i.width, 198 / i.height); c.getContext('2d').drawImage(i, (312 - i.width * r) / 2, (198 - i.height * r) / 2, i.width * r, i.height * r); res(c.toDataURL('image/jpeg', 0.75)); }; i.onerror = () => res(''); i.src = src; }); } catch { return Promise.resolve(''); } }
  async save(id = `c-${Date.now().toString(36)}`, auto = false) { if (this.guest()) return null; try { this.notch(); const data = this.game.save(), rec = await putSave(id, data, await this.thumb(), auto); this.emit('saved', rec); return rec; } catch (e) { console.warn('salvataggio non riuscito', e); this.toast({ text: 'Salvataggio non riuscito: libera spazio o esporta la città in un file.', tone: 'bad', action: 'Esporta', onAction: () => this.exportCity() }); return null; } }
  exportCity() { if (!this.guest()) download(`${fileSlug(this.game.state.name)}-${this.game.state.year}.json`, wrapExport(this.game.save())); }
  /** Text size asked by the player, held back over the map, where the bars would hide the town: sheets take the whole of it (--uiw). */
  fit() { const ph = isPhone(), k = this.scale = Math.min(this.settings.uiScale, ph ? 1.3 : Math.min(1.3, Math.max(1, innerWidth / 860))); document.body.classList.toggle('huge', this.settings.uiScale >= 1.5); this.ui.style.setProperty('--ui', this.scale); this.ui.style.setProperty('--uiw', this.settings.uiScale / this.scale); document.body.classList.toggle('tight', !ph && innerWidth / k <= 1120); }
  async quickSave() {
    if (this.editing || this.guest()) return; const r = await this.save(`q-${cityKey(this.game.state)}`); if (!r) return; this.audio.play('coin'); this.windows.refresh('saves');
    if (await isPersistent()) { this.toast({ text: 'Città salvata.', tone: 'good' }); navigator.storage?.persist?.().catch(() => {}); } else this.toast({ text: 'Copia tenuta solo finché la pagina resta aperta: il browser non conserva dati.', tone: 'warn', action: 'Esporta', onAction: () => this.exportCity() });
  }
  /** Each city keeps its own copies: two alternating ones plus the one made on leaving. Other cities are never overwritten. */
  autosave(quick) { if (this.saving) return this.saving; if (!this.game || this.game.state.over || this.visiting || this.gulf?.parked) return Promise.resolve(true); return this.saving = this.copy(quick).finally(() => { this.saving = null; }); }
  /** Tells whether the copy is safe: leaving a town asks first when it is not. */
  async copy(quick) {
    this.notch(); const g = this.game;
    try { const id = `auto-${cityKey(g.state)}-`; if (quick) await putSave(id + 'x', g.save(), this.lastThumb || '', true); else { this.lastThumb = await this.thumb(); await putSave(id + (this.autoSlot = (this.autoSlot ?? 1) ^ 1), g.save(), this.lastThumb, true); } for (const old of stale(await listSaves())) await deleteSave(old); this.saveFailed = false; return true; } catch (e) { console.warn('autosalvataggio non riuscito', e); if (!this.saveFailed) { this.saveFailed = true; this.toast({ text: 'Copia automatica non riuscita: memoria piena o negata.', tone: 'bad', action: 'Esporta', onAction: () => this.exportCity(), ms: 12000 }); } return false; }
  }
  setPhoto(v) {
    if (v === this.photo) return; this.photo = v; document.body.classList.toggle('photo', v); this.photoEl?.remove(); if (!v) { this.applySettings(false); if (this.playing && !this.visiting) this.game.setSpeed(this.photoSpeed); return; } this.photoSpeed = this.game.state.speed; this.windows.closeAll(); this.palette.close(); this.setTool(null); if (this.visiting) this.photoSpeed = 1; const b = (t, f, c = '') => h('button', { type: 'button', class: 'btn ' + c, onclick: f }, t); if (!this.visiting) this.game.setSpeed(0);
    this.photoEl = h('div', { id: 'photo' }, h('div', { class: 'paper', role: 'toolbar', 'aria-label': 'Fotografia' }, b('Giorno', () => this.view.setTimeOfDay(13)), b('Tramonto', () => this.view.setTimeOfDay(18.6)), b('Notte', () => this.view.setTimeOfDay(22.5)), b('Scatta', () => { this.audio.play('shutter'); download(`${fileSlug(this.game.state.name)}-${this.game.state.year}.png`, this.view.screenshot()); this.toast({ text: 'Fotografia salvata tra i download.', tone: 'good' }); }, 'btn-main'), b('Fine', () => this.setPhoto(false)))); this.ui.append(this.photoEl); this.photoEl.querySelector('.btn-main').focus();
  }

  // ---- settings
  applySettings(save = true) {
    this.settings = sanitizeSettings(this.settings); const s = this.settings; if (save) saveSettings(s); this.audio.set = s; this.audio.apply(); this.fit(); document.documentElement.classList.toggle('calm', s.reducedMotion); setColourSafe(s.cvd); ZONE_COL.forEach((c, i) => document.documentElement.style.setProperty(`--z${i}`, c));
    if (this.view) { this.view.setQuality(s.quality); this.view.setTimeOfDay(HOURS[s.dayNight]); this.view.setReducedMotion?.(s.reducedMotion); this.view.setSignsVisible?.(s.labels); if (this.overlay !== 'none') { this.view.setOverlay(this.overlay); this.hud.showLegend(this.overlay); } }
  }
  set(k, v) { this.settings[k] = v; this.applySettings(); if (k === 'disasters' && this.game) this.game.state.settings.disasters = v; }
  toast(t) { this.hud.toast(t); } say(t) { this.hud.live.textContent = t; }

  hour() { const v = this.view; return HOURS[this.settings.dayNight] ?? v?.hour ?? v?.timeOfDay ?? 12; }
  frame(now) {
    requestAnimationFrame(t => this.frame(t)); const dt = Math.min(100, Math.max(0, now - this.last)); this.last = now; if (!this.playing) return;
    this.input.frame(dt); if (!this.visiting && (!this.windows.modal || this.game.state.speed === 0)) this.game.update(dt); this.view.update(dt); this.palette.frame(); const t = this.t;
    if ((t.hud += dt) > 200) { t.hud = 0; this.hud.update(); } if ((t.map += dt) > 600) { t.map = 0; this.hud.paint(); } if ((t.slow += dt) > 1000) { t.slow = 0; this.audio.follow(this.game.state, this.hour()); this.windows.refresh('live'); this.tutorial.tick(); }
  }
}
