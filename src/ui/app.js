// Application shell: owns the running game, the view, settings and all interface parts.
import { Game } from '../core/game.js';
import { View } from '../render/index.js';
import { TOOLS, OVERLAYS } from '../core/catalog.js';
import { h, cleanText, isPhone, slider } from './dom.js';
import { loadSettings, saveSettings, sanitizeSettings, putSave, download, fileSlug, listSaves } from './store.js';
import { AudioEngine, soundForTool } from '../audio/audio.js';
import { Windows } from './windows.js';
import { Hud } from './hud.js';
import { Palette } from './palette.js';
import { Input } from './input.js';
import { Title, randomSeed } from './title.js';
import { Tutorial } from './tutorial.js';
import { GROUPS, lockReason } from './catalogue.js';
import { setColourSafe } from './mapdraw.js';
import { registerPanels } from './panels/index.js';
const HOURS = { auto: null, day: 13, sunset: 18.6, night: 22.5 };
export class App {
  constructor() {
    this.canvas = document.getElementById('gl'); this.ui = document.getElementById('ui'); this.subs = new Map(); this.settings = loadSettings(); this.game = this.view = this.tool = null; this.playing = this.editing = this.panMode = this.underground = this.photo = false; this.overlay = 'none';
    this.audio = new AudioEngine(this.settings); this.windows = new Windows(this.ui, this); this.hud = new Hud(this); this.palette = new Palette(this); this.input = new Input(this, this.canvas); this.tutorial = new Tutorial(this); this.title = new Title(this); registerPanels(this); this.applySettings(false);
    this.last = performance.now(); this.t = { hud: 0, map: 0, slow: 0 }; addEventListener('resize', () => this.view?.resize()); addEventListener('orientationchange', () => setTimeout(() => this.view?.resize(), 250));
    const first = () => this.audio.start(); addEventListener('pointerdown', first, { capture: true }); addEventListener('keydown', first, { capture: true });
    addEventListener('keydown', e => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) document.body.classList.add('kbd'); }); addEventListener('pointerdown', () => document.body.classList.remove('kbd'), { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.playing && !this.editing) this.autosave(true); } else this.last = performance.now(); });
    this.setPlaying(false); requestAnimationFrame(t => this.frame(t));
  }
  on(ev, fn) { if (!this.subs.has(ev)) this.subs.set(ev, new Set()); this.subs.get(ev).add(fn); return () => this.subs.get(ev).delete(fn); }
  emit(ev, p) { for (const f of [...(this.subs.get(ev) || [])]) f(p); }
  setPlaying(v) { this.playing = v; this.hud.visible(v); this.palette.visible(v); if (!v) this.tutorial.stop(false); }

  // ---- life cycle
  attach(game, { editing = false, tutorial = false } = {}) {
    this.off?.forEach(f => f()); this.off = []; this.windows.closeAll(); this.game = window.__game = game; this.editing = editing; document.body.classList.toggle('editing', editing); this.input.reset(); this.tool = null; this.overlay = 'none'; this.hud.wxType = null;
    if (!this.view) { this.view = new View(this.canvas, game, { quality: this.settings.quality, reducedMotion: this.settings.reducedMotion }); window.__view = this.view; this.view.resize(); } else this.view.setGame(game);
    this.view.setOverlay('none'); this.setUnderground(false); this.applySettings(false); this.title.hide(); this.setPlaying(true); this.listen(game); this.palette.close(); this.hud.update(); this.last = performance.now(); this.canvas.focus({ preventScroll: true });
    if (editing) this.startEditor(); else { this.editorBar?.remove(); if (tutorial && !this.settings.tutorialDone) this.tutorial.start(); } this.emit('game', game);
  }
  start(opts, { editor = false, tutorial = true } = {}) { const g = Game.create(opts); g.state.settings.disasters = this.settings.disasters; this.attach(g, { editing: editor, tutorial }); if (!editor && opts.scenario) this.windows.show('scenario'); return g; }
  load(data) { const g = Game.load(data); g.state.settings ||= {}; g.setSpeed(0); this.attach(g); this.toast({ text: `Bentornato a ${g.state.name}. Il gioco è in pausa.`, tone: 'good' }); return g; }
  startEditor() {
    const g = this.game, w = g.world, land = () => { let n = 0; for (const v of w.water) if (!v) n++; note.textContent = `Terraferma ${Math.round(n / w.water.length * 100)}%. Tutto è gratuito finché non fondi la città.`; }, note = h('small'), sea = slider({ label: 'Livello del mare', min: 0, max: 12, value: w.seaLevel, onChange: v => { g.setSeaLevel(v); land(); this.hud.paint(); } }); g.setEditor(true); this.editorBar?.remove();
    this.editorBar = h('div', { id: 'editorbar', class: 'paper' }, h('div', { class: 'ed-txt' }, h('b', null, 'Modella il terreno'), note), sea, h('button', { type: 'button', class: 'btn', onclick: () => { g.regenerate({}, randomSeed()); sea.set(w.seaLevel); land(); this.hud.paint(); } }, 'Rigenera'), h('button', { type: 'button', class: 'btn', onclick: () => this.toTitle(true) }, 'Esci'), h('button', { type: 'button', class: 'btn btn-main', onclick: () => this.found() }, 'Fonda la città')); land(); this.ui.append(this.editorBar); this.palette.visible(true); this.setTool('raise'); if (!isPhone()) this.palette.show('terrain');
  }
  found() { const g = this.game; g.setEditor(false); this.editorBar.remove(); this.editing = false; document.body.classList.remove('editing'); this.setTool(null); this.palette.close(); this.palette.visible(true); g.setSpeed(1); this.hud.update(); this.audio.play('fanfare'); this.toast({ text: `${g.state.name} è fondata. Buon lavoro!`, tone: 'good' }); if (!this.settings.tutorialDone) this.tutorial.start(); this.windows.refresh('live'); }
  async toTitle(force) {
    if (!force && this.playing && !this.editing) { const ok = await this.windows.confirm({ title: 'Tornare al titolo?', text: 'Salvo prima una copia automatica della città.', ok: 'Salva ed esci', cancel: 'Resta qui' }); if (!ok) return; await this.autosave(); }
    this.game?.setSpeed(0); this.off?.forEach(f => f()); this.windows.closeAll(); this.editorBar?.remove(); this.editing = false; document.body.classList.remove('editing'); this.setPhoto(false); this.input.reset(); this.setPlaying(false); this.title.show();
  }
  listen(g) {
    const on = (e, f) => this.off.push(g.on(e, f)), T = t => this.toast(t), calm = f => setTimeout(() => { if (performance.now() - (this.alarmAt || -9999) > 900) f(); }, 0); // the alarm toast already says it
    on('toast', p => calm(() => { T(p); if (p.tone === 'bad') this.audio.play('error'); })); on('news', n => { if (!this.settings.news || g.state.speed > 2 || this.windows.modal || isPhone() && this.windows.open.size) return; calm(() => T({ text: n.headline, tone: n.tone, x: n.x, y: n.y })); });
    on('disaster', ({ phase, d }) => { if (phase === 'start') { this.alarmAt = performance.now(); this.audio.play('alarm'); this.audio.play('boom'); if (g.state.speed > 1) g.setSpeed(1); T({ text: `${this.disasterName(d)}! Apri Allerta per inviare i soccorsi.`, tone: 'bad', x: d.x, y: d.y, ms: 12000 }); } if (phase === 'end') T({ text: `Emergenza finita: ${this.disasterName(d).toLowerCase()}.`, tone: 'good', x: d.x, y: d.y }); });
    on('offer', o => { this.audio.play('bell'); T({ text: o.title, action: 'Leggi', onAction: () => this.windows.show('offers'), ms: 12000 }); this.windows.refresh('offer'); }); on('unlock', u => { this.audio.play('good'); const t = this.unlockName(u); if (t) T({ text: `Novità: ${t}`, tone: 'good' }); this.palette.open && this.palette.render(); });
    on('achievement', a => { this.audio.play('fanfare'); T({ text: `Traguardo raggiunto: ${a.name}`, tone: 'good', action: 'Vedi', onAction: () => this.windows.show('achievements') }); });
    on('scenario', ({ status }) => { if (status === 'won' || status === 'lost') { g.setSpeed(0); this.audio.play(status === 'won' ? 'fanfare' : 'bad'); this.windows.show('scenario'); } }); on('gameover', p => { g.setSpeed(0); this.audio.play('bad'); this.windows.show('gameover', p || {}); });
    on('speed', () => this.hud.update()); on('month', () => { this.windows.refresh('month'); if (this.palette.open) this.palette.render(); this.months = (this.months || 0) + 1; if (this.settings.autosave && this.months % this.settings.autosave === 0) this.autosave(); }); on('year', () => { this.audio.play('bell'); this.windows.refresh('year'); if (!g.state.settings.autoBudget) { g.setSpeed(0); this.windows.show('budget'); } });
    on('building', ({ op }) => { if (op === 'add' && this.playing) this.emit('built'); }); on('edition', () => this.windows.refresh('edition'));
  }
  disasterName(d) { return this.names?.disasters?.[d?.type]?.name || 'Emergenza'; }
  unlockName(u) { return u?.name || TOOLS['b_' + u?.what]?.name || TOOLS[u?.what]?.name || ''; }

  // ---- commands
  setTool(id) {
    const t = id ? TOOLS[id] : null; if (t && !this.editing) { const lock = lockReason(t, this.game); if (lock) { this.toast({ text: `${t.name}: ${lock}.`, tone: 'warn' }); return; } }
    this.input.setPending(null); this.input.kc = null; this.tool = t; this.audio.play('tap'); this.setPanMode(false); if (t) { this.setUnderground(t.layer === 'under' || t.building === 't_metro' || t.building === 't_junction' && this.underground); } if (this.palette.open) this.palette.render(); else this.palette.mark(); this.palette.chip(); this.input.dirtyHover = true; if (!t) this.view?.setCursor(null); this.emit('tool', id);
  }
  async commit(cmd) {
    const t = TOOLS[cmd.tool]; if (t.id === 'sign') { const old = this.game.world.signs.find(q => q.x === cmd.x0 && q.y === cmd.y0), text = await this.windows.confirm({ title: old ? 'Modifica il cartello' : 'Nuovo cartello', icon: 'sign', ok: 'Pianta', input: { label: 'Testo del cartello', value: old?.text, max: 40, placeholder: 'Per esempio: Belvedere' }, text: 'Lascia vuoto per rimuoverlo.' }); if (text == null) return false; cmd.text = cleanText(text, 40); }
    return this.run(cmd);
  }
  run(cmd) {
    const t = TOOLS[cmd.tool], r = this.game.exec(cmd); if (!r.ok) { this.audio.play('error'); this.toast({ text: r.error || 'Qui non si può costruire.', tone: 'warn' }); return false; }
    this.audio.play(soundForTool(t)); this.emit('exec', { tool: t, cmd, result: r }); this.hud.update(); if (t.group === 'reward' || t.building && this.palette.open) this.palette.render(); if (t.building && t.group === 'reward') this.setTool(null); return true;
  }
  undo() { const ok = this.game.undo(); this.audio.play(ok ? 'undo' : 'error'); this.toast({ text: ok ? 'Ultima costruzione annullata e rimborsata.' : 'Niente da annullare: si può solo nello stesso giorno.', tone: ok ? 'info' : 'warn' }); this.hud.update(); return ok; }
  query(x, y) { this.windows.show('query', { x, y }); this.view.setCursor({ tiles: [{ x, y, ok: true }], ok: true, tool: 'query' }); this.emit('query'); }
  jump(x, y) { if (isPhone()) this.windows.closeAll(); this.view.focus(x + 0.5, y + 0.5, { animate: !this.settings.reducedMotion }); }
  setSpeed(n) { if (this.editing) return; if (n) this.lastSpeed = n; this.game.setSpeed(n); this.audio.play('tap'); this.hud.update(); this.emit('speed', n); }
  setOverlay(id) { this.overlay = OVERLAYS[id] ? id : 'none'; this.view.setOverlay(this.overlay); this.hud.showLegend(this.overlay); this.hud.paint(); this.windows.refresh('overlay'); this.emit('overlay', id); }
  setUnderground(v) { this.underground = v; this.view?.setUnderground(v); this.hud.bUnder.setAttribute('aria-pressed', v); }
  setPanMode(v) { this.panMode = v; this.hud.bPan.setAttribute('aria-pressed', v); }
  escape() {
    if (this.photo) { this.setPhoto(false); return true; } if (this.input.pending) { this.input.setPending(null); return true; } if (this.input.kc?.a) { this.input.kc.a = null; return true; } if (this.tool) { this.setTool(null); return true; } if (this.palette.open) { this.palette.close(); return true; } if (this.windows.closeTop()) return true; if (this.overlay !== 'none') { this.setOverlay('none'); return true; } if (this.underground) { this.setUnderground(false); return true; } return false;
  }
  shortcut(e) {
    if (/^Digit\d$/.test(e.code) && !this.editing) { const g = GROUPS[(+e.code[5] + 9) % 10]; if (g) this.palette.toggle(g.id); return true; } if (this.editing && !['BracketLeft', 'BracketRight'].includes(e.code)) return false;
    const st = this.game.state, W = w => () => this.windows.toggle(w), K = {
      Space: () => this.setSpeed(st.speed ? 0 : this.lastSpeed || 1), Comma: () => this.setSpeed(Math.max(0, st.speed - 1)), Period: () => this.setSpeed(Math.min(3, st.speed + 1)), KeyU: () => this.setUnderground(!this.underground), KeyZ: () => this.undo(), KeyX: () => this.setTool('bulldoze'), KeyI: () => this.setTool('query'), KeyP: () => this.setPhoto(true),
      KeyB: W('budget'), KeyM: W('datamap'), KeyG: W('graphs'), KeyN: W('news'), KeyC: W('advisors'), KeyO: W('offers'), KeyH: W('shortcuts'), KeyL: W('saves'), KeyT: W('taxes'),
      BracketLeft: () => { this.input.radius = Math.max(0, this.input.radius - 1); this.palette.open && this.palette.render(); this.input.dirtyHover = true; }, BracketRight: () => { this.input.radius = Math.min(3, this.input.radius + 1); this.palette.open && this.palette.render(); this.input.dirtyHover = true; },
    }; const f = e.key === '?' ? W('shortcuts') : K[e.code]; if (!f) return false; f(); return true;
  }

  // ---- persistence
  thumb() { try { const src = this.view?.screenshot(); if (!src) return Promise.resolve(''); return new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 312; c.height = 198; const r = Math.max(312 / i.width, 198 / i.height); c.getContext('2d').drawImage(i, (312 - i.width * r) / 2, (198 - i.height * r) / 2, i.width * r, i.height * r); res(c.toDataURL('image/jpeg', 0.75)); }; i.onerror = () => res(''); i.src = src; }); } catch { return Promise.resolve(''); } }
  async save(id = `c-${Date.now().toString(36)}`, auto = false) { try { const data = this.game.save(), rec = await putSave(id, data, await this.thumb(), auto); this.emit('saved', rec); return rec; } catch (e) { console.warn('salvataggio non riuscito', e); this.toast({ text: 'Salvataggio non riuscito: libera spazio o esporta la città in un file.', tone: 'bad' }); return null; } }
  async quickSave() { if (this.editing) return; const r = await this.save(`q-${this.game.state.seed}-${fileSlug(this.game.state.name)}`); if (r) { this.audio.play('coin'); this.toast({ text: 'Città salvata.', tone: 'good' }); this.windows.refresh('saves'); } }
  async autosave(quick) { if (this.saving || !this.game || this.game.state.over) return; this.saving = true; try { const n = (this.autoSlot = ((this.autoSlot ?? (await this.freeSlot())) + 1) % 3); if (quick) await putSave(`auto-${n}`, this.game.save(), '', true); else await this.save(`auto-${n}`, true); } catch (e) { console.warn('autosalvataggio non riuscito', e); } finally { this.saving = false; } }
  async freeSlot() { const a = (await listSaves()).filter(q => q.auto)[0]; return a ? +a.id.slice(5) || 0 : 2; }
  setPhoto(v) {
    if (v === this.photo) return; this.photo = v; document.body.classList.toggle('photo', v); this.photoEl?.remove(); if (!v) { this.applySettings(false); return; } this.windows.closeAll(); this.setTool(null); const b = (t, f, c = '') => h('button', { type: 'button', class: 'btn ' + c, onclick: f }, t), sp = this.game.state.speed; this.game.setSpeed(0);
    this.photoEl = h('div', { id: 'photo' }, h('div', { class: 'paper', role: 'toolbar', 'aria-label': 'Fotografia' }, b('Giorno', () => this.view.setTimeOfDay(13)), b('Tramonto', () => this.view.setTimeOfDay(18.6)), b('Notte', () => this.view.setTimeOfDay(22.5)), b('Scatta', () => { this.audio.play('shutter'); download(`${fileSlug(this.game.state.name)}-${this.game.state.year}.png`, this.view.screenshot()); this.toast({ text: 'Fotografia salvata tra i download.', tone: 'good' }); }, 'btn-main'), b('Fine', () => { this.setPhoto(false); this.game.setSpeed(sp); }))); this.ui.append(this.photoEl); this.photoEl.querySelector('.btn-main').focus();
  }

  // ---- settings
  applySettings(save = true) {
    this.settings = sanitizeSettings(this.settings); const s = this.settings; if (save) saveSettings(s); this.audio.set = s; this.audio.apply(); this.ui.style.setProperty('--ui', s.uiScale); document.documentElement.classList.toggle('calm', s.reducedMotion); setColourSafe(s.cvd);
    if (this.view) { this.view.setQuality(s.quality); this.view.setTimeOfDay(HOURS[s.dayNight]); this.view.setReducedMotion?.(s.reducedMotion); this.view.setSignsVisible?.(s.labels); if (this.overlay !== 'none') { this.view.setOverlay(this.overlay); this.hud.showLegend(this.overlay); } }
  }
  set(k, v) { this.settings[k] = v; this.applySettings(); if (k === 'disasters' && this.game) this.game.state.settings.disasters = v; }
  toast(t) { this.hud.toast(t); } say(t) { this.hud.live.textContent = t; }

  hour() { const v = this.view; return HOURS[this.settings.dayNight] ?? v?.hour ?? v?.timeOfDay ?? 12; }
  frame(now) {
    requestAnimationFrame(t => this.frame(t)); const dt = Math.min(100, Math.max(0, now - this.last)); this.last = now; if (!this.playing) return;
    this.input.frame(dt); if (!this.windows.modal || this.game.state.speed === 0) this.game.update(dt); this.view.update(dt); this.palette.frame(); const t = this.t;
    if ((t.hud += dt) > 200) { t.hud = 0; this.hud.update(); } if ((t.map += dt) > 600) { t.map = 0; this.hud.paint(); } if ((t.slow += dt) > 1000) { t.slow = 0; this.audio.follow(this.game.state, this.hour()); this.windows.refresh('live'); this.tutorial.tick(); }
  }
}
