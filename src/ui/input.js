// Pointer, wheel and keyboard input translated into View and Game calls.
import { TOOLS, BUILDINGS } from '../core/catalog.js';
import { clamp } from './dom.js';
const LONG = 480, SLOP = 9;
/** Pure: turn a gesture into a command. */
export function buildCmd(tool, a, b, { points, radius = 0, text, turn = null, tender = null } = {}) {
  const cmd = { tool: tool.id, x0: a.x, y0: a.y, x1: b.x, y1: b.y }; if (tender) cmd.tender = tender;
  if (tool.mode === 'place') { const d = BUILDINGS[tool.building], [w, h] = turn ? [d.h, d.w] : [d.w, d.h]; cmd.x0 = cmd.x1 = b.x - ((w - 1) >> 1); cmd.y0 = cmd.y1 = b.y - ((h - 1) >> 1); if (d.w !== d.h) cmd.turn = turn; }
  if (tool.mode === 'point') { cmd.x0 = b.x; cmd.y0 = b.y; }
  if (tool.mode === 'brush') { cmd.points = points?.length ? points.map(p => ({ x: p.x, y: p.y })) : [{ x: b.x, y: b.y }]; cmd.radius = radius; }
  if (text != null) cmd.text = text; return cmd;
}
/** Pure: does a tap fall on the area waiting for a yes? Its tiles count, and also its corners and the part already built, which the preview leaves out. */
export function onChosen(cmd, tiles, mode, t) {
  if (mode === 'brush') return false; if (tiles.some(q => q.x === t.x && q.y === t.y) || t.x === cmd.x0 && t.y === cmd.y0 || t.x === cmd.x1 && t.y === cmd.y1) return true;
  return mode === 'rect' && t.x >= Math.min(cmd.x0, cmd.x1) && t.x <= Math.max(cmd.x0, cmd.x1) && t.y >= Math.min(cmd.y0, cmd.y1) && t.y <= Math.max(cmd.y0, cmd.y1);
}
const ON_LAND = new Set(['road', 'highway', 'rail', 'tram', 'bike', 'wire']);
/** Pure: a line drawn from the power plant to the houses starts beside the plant, not under it. Ends that lie on a building walk along the line to its first free tile. */
export function dockEnds(cmd, built) {
  if (!ON_LAND.has(cmd.tool)) return cmd; const a = { x: cmd.x0, y: cmd.y0 }, b = { x: cmd.x1, y: cmd.y1 };
  const walk = (p, q) => { const k = Math.abs(q.x - p.x) >= Math.abs(q.y - p.y) ? ['x', 'y'] : ['y', 'x'], c = { ...p }; while (built(c.x, c.y)) { const ax = c[k[0]] !== q[k[0]] ? k[0] : k[1]; if (c[ax] === q[ax]) return p; c[ax] += Math.sign(q[ax] - c[ax]); } return c; };
  const s = walk(a, b), e = walk(b, s); return { ...cmd, x0: s.x, y0: s.y, x1: e.x, y1: e.y };
}
/** Pure: fill gaps between two brush samples so fast strokes stay continuous. */
export function interpolate(a, b) {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)), out = [];
  for (let i = 1; i <= n; i++) out.push({ x: Math.round(a.x + (b.x - a.x) * i / n), y: Math.round(a.y + (b.y - a.y) * i / n) }); return out;
}
/** Pure: two-finger gesture delta. */
export function pinchDelta(p, q) {
  const mid = a => ({ x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }), ang = a => Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x), dist = a => Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y) || 1;
  let rot = ang(q) - ang(p); if (rot > Math.PI) rot -= 2 * Math.PI; if (rot < -Math.PI) rot += 2 * Math.PI; const m = mid(p), k = mid(q);
  return { dx: k.x - m.x, dy: k.y - m.y, cx: k.x, cy: k.y, zoom: dist(q) / dist(p), rot };
}
/** Pure: how fast the map runs when a stroke reaches the border of the free area. 0..1 per axis, sign = pan direction. */
export function edgePush(x, y, box, m = 34) { const k = (v, a, b) => (v < a + m ? Math.min(1, (a + m - v) / m) : v > b - m ? -Math.min(1, (v - b + m) / m) : 0); return { x: k(x, box.l, box.r), y: k(y, box.t, box.b) }; }
const NAVIGATE = new Set(['query']);
export class Input {
  constructor(app, canvas) {
    this.app = app; this.el = canvas; this.pts = new Map(); this.keys = new Set(); this.g = null; this.pending = null; this.kc = null; this.radius = 0; this.turn = this.tender = null; this.twist = 0; this.mouse = null; this.cleanup = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); this.cleanup.push(() => t.removeEventListener(e, f, o)); };
    on(canvas, 'pointerdown', e => this.down(e)); on(canvas, 'pointermove', e => this.move(e)); on(canvas, 'pointerup', e => this.up(e)); on(canvas, 'pointercancel', e => this.cancel(e)); on(canvas, 'lostpointercapture', e => { if (this.pts.has(e.pointerId)) this.cancel(e); });
    on(canvas, 'pointerleave', e => { if (e.pointerType === 'mouse') { this.mouse = null; if (!this.g && !this.pending) this.show(null); } });
    on(canvas, 'wheel', e => { e.preventDefault(); if (!this.view || app.stage) return; const d = clamp(e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1), -240, 240) * (app.settings.invertZoom ? -1 : 1); if (e.shiftKey) this.view.rotateBy(d * 0.0025); else this.view.zoomBy(Math.exp(-d * 0.0014), e.clientX, e.clientY); this.app.emit('camera', 'zoom'); }, { passive: false });
    on(window, 'contextmenu', e => { if (!e.target.closest?.('input,.gazette')) e.preventDefault(); }); on(window, 'keydown', e => this.key(e)); on(window, 'keyup', e => this.keys.delete(e.code)); on(window, 'blur', () => { this.keys.clear(); this.reset(); });
    on(window, 'pointermove', e => { this.edge = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null; }, { passive: true }); on(document, 'mouseleave', () => { this.edge = null; });
    for (const n of ['gesturestart', 'gesturechange', 'gestureend']) on(document, n, e => e.preventDefault(), { passive: false });
    // A press that starts on the map must never click what opens under the finger: only a new press clears the guard.
    on(window, 'pointerdown', e => { this.eatClick = e.pointerType !== 'mouse' && e.target === canvas; }, { capture: true }); on(window, 'click', e => { if (this.eatClick && e.detail && e.target !== canvas) { this.eatClick = false; e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true });
    on(document, 'touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false }); on(document, 'dblclick', e => e.preventDefault());
    on(document, 'wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  }
  /** What a gesture would do. */
  plan(cmd) { const t = this.tool; return t.life ? t.plan(cmd) : this.app.game.preview(cmd); }
  get view() { return this.app.view; } get tool() { return this.app.tool; }
  dispose() { this.cleanup.forEach(f => f()); this.cleanup = []; }
  drawing(e) { return this.tool && !NAVIGATE.has(this.tool.id) && !(e.pointerType !== 'mouse' && this.app.panMode); }
  needConfirm(type, r) { const c = this.app.settings.confirmBuild; if (this.tool.mode === 'point' || this.tool.light && c !== 'always') return false; /* light: free, and undone with one touch, like a stroke of districts */ return c === 'always' || type !== 'mouse' && (c === 'touch' || c === 'dear' && this.dear(r)); }
  /** Worth a second thought: what cannot be done, what knocks things down, what takes a real bite out of the till. */
  dear(r) { return !r?.ok || this.tool.group === 'bulldoze' || r.cost > Math.max(300, this.app.game.state.funds * 0.03); }
  down(e) {
    if (!this.app.playing || this.app.stage) return; this.app.audio.start(); this.el.focus({ preventScroll: true }); try { this.el.setPointerCapture(e.pointerId); } catch { /* already released */ }
    if (e.isPrimary && this.pts.size) { this.pts.clear(); this.g = null; clearTimeout(this.lt); } // the system can swallow the end of a gesture: a new first finger starts clean
    const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, type: e.pointerType, id: e.pointerId, moved: false }; this.pts.set(e.pointerId, p); this.kc = null;
    if (e.pointerType !== 'mouse' && this.pts.size === 2) { clearTimeout(this.lt); if (this.g?.kind === 'tool') this.show(this.pending?.cmd || null); this.g = { kind: 'pinch', prev: this.pair() }; this.twist = 0; return; }
    if (this.pts.size > 1) return;
    const tile = this.aim(e.clientX, e.clientY);
    if (e.pointerType === 'mouse' && e.button !== 0 || !this.drawing(e) || !tile) { this.g = { kind: e.pointerType === 'mouse' && e.button !== 0 && (e.shiftKey || e.altKey) || e.button === 0 && e.altKey ? 'orbit' : 'pan', button: e.button, tile }; }
    else { this.g = { kind: 'tool', a: tile, b: tile, points: [tile], type: e.pointerType }; this.preview(); }
    if (e.pointerType !== 'mouse' && this.g.kind !== 'tool') this.lt = setTimeout( // with a tool in hand a still finger is aiming, not asking
      () => requestAnimationFrame(() => setTimeout(() => { if (p.moved || !this.pts.has(p.id) || this.pts.size > 1) return; // after a slow frame the finger's moves are still queued: let them in first
        this.g = { kind: 'done' }; this.show(this.pending?.cmd || null); if (tile) { if (this.app.settings.haptics) navigator.vibrate?.(18); this.app.query(tile.x, tile.y); } })), LONG);
  }
  pair() { return [...this.pts.values()].slice(0, 2).map(p => ({ x: p.x, y: p.y })); }
  move(e) {
    if (!this.app.playing || this.app.stage) return; const p = this.pts.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') { this.mouse = { x: e.clientX, y: e.clientY }; this.dirtyHover = true; } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!p.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > (p.type === 'mouse' ? 4 : SLOP)) { p.moved = true; clearTimeout(this.lt); if (this.g?.kind === 'pan') { this.view.pan(p.x - p.sx - dx, p.y - p.sy - dy); } }
    const g = this.g; if (!g) return;
    if (g.kind === 'pinch') {
      if (this.pts.size < 2) return; const now = this.pair(), d = pinchDelta(g.prev, now); g.prev = now; this.view.pan(d.dx, d.dy); if (Math.abs(d.zoom - 1) > 1e-4) this.view.zoomBy(d.zoom, d.cx, d.cy);
      this.twist += d.rot; if (g.rot || Math.abs(this.twist) > 0.14) { this.view.rotateBy(g.rot ? d.rot : 0); g.rot = true; } this.app.emit('camera', 'pinch');
    } else if (g.kind === 'pan') { if (p.moved) { this.view.pan(dx, dy); this.app.emit('camera', 'pan'); } }
    else if (g.kind === 'orbit') { this.view.rotateBy(dx * 0.006); this.view.tiltBy(dy * 0.004); this.app.emit('camera', 'rotate'); }
    else if (g.kind === 'tool' && (p.moved || p.type === 'mouse')) { if (p.moved) g.moved = true; this.extend(p); }
  }
  /** Brings the running stroke to the tile under the finger. */
  extend(p) {
    const g = this.g, t = this.aim(p.x, p.y); if (!t || t.x === g.b.x && t.y === g.b.y) return; if (this.tool.mode === 'brush') { g.seen ||= new Set(g.points.map(q => q.x + ',' + q.y)); for (const q of interpolate(g.b, t)) { const k = q.x + ',' + q.y; if (!g.seen.has(k)) { g.seen.add(k); g.points.push(q); } } } g.b = t; this.preview();
  }
  runEdge(dt) {
    const p = [...this.pts.values()][0], hud = this.app.hud, H = innerHeight; if (!p) return; const top = Math.max(0, hud.vitals.getBoundingClientRect().bottom, hud.city.getBoundingClientRect().bottom), low = hud.ph && innerHeight > innerWidth ? 58 : 0, e = edgePush(p.x, p.y, { l: 0, r: innerWidth, t: top, b: H - low });
    if (e.x || e.y) { this.view.pan(e.x * dt * 0.42, e.y * dt * 0.42); this.extend(p); }
  }
  up(e) {
    const p = this.pts.get(e.pointerId); if (!p) return; this.pts.delete(e.pointerId); clearTimeout(this.lt); const g = this.g;
    if (g?.kind === 'pinch') { if (!this.pts.size) this.g = null; else this.g = { kind: 'done' }; return; }
    if (this.pts.size) return; this.g = null; if (!g) return;
    if (g.kind === 'pan') { if (!p.moved && g.tile) { if (p.type === 'mouse' && g.button === 2) this.app.escape(); else if (g.button !== 1) this.app.query(g.tile.x, g.tile.y); } return; }
    if (g.kind !== 'tool') return; const held = this.pending; if (held?.result?.ok && !p.moved && onChosen(held.cmd, held.result.tiles, this.tool.mode, g.a)) { this.confirmPending(); return; } // a tap on the chosen area says yes
    const cmd = this.cmd(g); if (this.needConfirm(p.type, this.app.settings.confirmBuild === 'dear' ? this.plan(cmd) : null)) this.setPending(cmd); else { this.app.commit(cmd); this.show(null); this.done = p.type === 'mouse' ? g.b : null; }
  }
  cancel(e) { this.pts.delete(e.pointerId); clearTimeout(this.lt); if (this.pts.size) this.g = { kind: 'done' }; else { this.g = null; this.show(this.pending?.cmd || null); } }
  reset() { this.pts.clear(); clearTimeout(this.lt); this.g = null; this.kc = null; this.setPending(null); }
  cmd(g) { const w = this.app.game.world; return dockEnds(buildCmd(this.tool, g.a, g.b, { points: g.points, radius: this.radius, turn: this.turn, tender: this.tender }), (x, y) => w.bld[w.idx(x, y)] > 0); }
  /** The tile under a point. The view aims at walls and roofs when nobody holds a tool, at the ground while one is in use: a finger has no hover to tell it. */
  aim(x, y) { const t = this.tool; return this.view.pick(x, y, { solid: !t || NAVIGATE.has(t.id) }); }
  preview() { this.want = this.cmd(this.g); }
  /** Turns a lot that is longer than wide. The first press answers what is on screen: a lot the ground has already turned goes back. */
  rotate() {
    const d = this.tool?.building && BUILDINGS[this.tool.building]; if (!d || d.w === d.h) return false; const T = this.last?.tiles || [], shown = T.length ? Math.max(...T.map(t => t.x)) - Math.min(...T.map(t => t.x)) + 1 === d.h : false;
    const was = this.turn ?? shown; this.turn = !was; const c = this.pending?.cmd; if (c) { const [w, h] = c.turn ? [d.h, d.w] : [d.w, d.h], x = c.x0 + ((w - 1) >> 1), y = c.y0 + ((h - 1) >> 1); this.setPending(buildCmd(this.tool, { x, y }, { x, y }, { turn: this.turn, tender: this.tender })); } this.done = null; this.dirtyHover = true; if (this.kc) this.show(buildCmd(this.tool, this.kc, this.kc, { turn: this.turn, tender: this.tender })); return true;
  }
  setPending(cmd) { this.pending = cmd ? { cmd } : null; this.want = undefined; this.show(cmd); this.app.palette?.confirm(this.pending); }
  /** The yes is said once: the ghost gives way to the tiles that are arriving, and comes back when the server says no and nothing else is in hand. */
  async confirmPending() { const c = this.pending?.cmd, t = this.tool, g = this.app.game; if (!c) return; if (this.pending.result && !this.pending.result.ok) return void await this.app.commit(c); this.setPending(null); if (!(await this.app.commit(c)) && !this.pending && !this.g && this.tool === t && t && this.app.game === g && g.link === 'online') this.setPending(c); }
  /** Evaluate a command and draw its footprint. */
  show(cmd) {
    if (!this.view) return; if (!cmd || !this.tool) { this.view.setCursor(null); this.app.palette?.tag(null); this.last = null; return; }
    const r = this.plan(cmd); this.last = r; const ok = r.ok; this.view.setCursor({ tiles: r.tiles?.length ? r.tiles : [{ x: cmd.x0, y: cmd.y0, ok }], ok, tool: cmd.tool });
    if (this.pending?.cmd === cmd) this.pending.result = r; // not the trace of a finger that is tapping meanwhile
    const pos = this.g ? [...this.pts.values()][0] : this.kc ? this.kc.screen : this.mouse;
    this.app.palette?.tag(this.pending || !pos ? null : { r, cmd, x: pos.x, y: pos.y });
  }
  hover() { this.dirtyHover = false; const t = this.aim(this.mouse.x, this.mouse.y); if (this.done && t && t.x === this.done.x && t.y === this.done.y) return; this.done = null; if (!t) this.show(null); else if (this.tool && !NAVIGATE.has(this.tool.id)) this.show(buildCmd(this.tool, t, t, { radius: this.radius, turn: this.turn, tender: this.tender })); else this.view.setCursor({ tiles: [{ ...t, ok: true }], ok: true, tool: 'query' }); }
  /** Once per frame. */
  frame(dt) {
    if (!this.app.playing) return;
    if (this.g?.kind === 'tool' && this.g.moved) this.runEdge(dt);
    if (this.want) { const c = this.want; this.want = undefined; if (this.g?.kind === 'tool') this.show(c); }
    if (this.dirtyHover && this.mouse && !this.g && !this.pending) this.hover();
    if (this.app.windows.modal) return; const k = this.keys, sp = dt * 0.85 * (k.has('ShiftLeft') || k.has('ShiftRight') ? 2.2 : 1); let dx = 0, dy = 0;
    if (k.has('KeyA')) dx += sp; if (k.has('KeyD')) dx -= sp; if (k.has('KeyW')) dy += sp; if (k.has('KeyS')) dy -= sp;
    if (this.app.settings.edgePan && this.edge && !this.g) { const m = 14, { x, y } = this.edge; if (x < m) dx += sp; if (x > innerWidth - m) dx -= sp; if (y < m) dy += sp; if (y > innerHeight - m) dy -= sp; }
    if (dx || dy) { this.view.pan(dx, dy); this.app.emit('camera', 'pan'); if (this.mouse) this.dirtyHover = true; }
    if (k.has('KeyQ')) this.view.rotateBy(-dt * 0.0017); if (k.has('KeyE')) this.view.rotateBy(dt * 0.0017); if (k.has('KeyR')) this.view.tiltBy(-dt * 0.0009); if (k.has('KeyF')) this.view.tiltBy(dt * 0.0009);
  }
  key(e) {
    const app = this.app; if (!app.playing || e.defaultPrevented) return; const t = e.target, typing = t.matches?.('input:not([type=range]):not([type=checkbox]):not([type=radio]),select,textarea');
    if (app.stage && !app.windows.modal) { if (e.key === 'Escape') { e.preventDefault(); app.leaveStage(); } else if (!typing && app.stage.key?.(e)) e.preventDefault(); return; }
    if (e.key === 'Escape') { if (app.escape()) e.preventDefault(); return; } if (typing || app.windows.modal) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); app.undo(); return; } if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); app.quickSave(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'ShiftLeft', 'ShiftRight'].includes(e.code)) { this.keys.add(e.code); return; }
    if (e.key.startsWith('Arrow') && (t === this.el || t === document.body)) { e.preventDefault(); this.moveKeyCursor(e); return; }
    // A button of the bars pressed with the mouse keeps the focus: the space bar must stop the clock all the same, not press «Veloce» again.
    if (e.key === ' ' && !document.body.classList.contains('kbd') && t.closest?.('#city,#desk,#tabs,.drawer,.minimap,#side,.pins,#toasts') && t.closest('button')) { t.blur(); if (app.shortcut(e)) e.preventDefault(); return; }
    const onControl = t.closest?.('button,a,input'); if ((e.key === 'Enter' || e.key === ' ') && onControl) return;
    if (e.key === 'Enter') { e.preventDefault(); this.enter(); return; }
    if (app.shortcut(e)) e.preventDefault();
  }
  moveKeyCursor(e) {
    const w = this.app.game.world, c = this.kc || { ...(this.view.pick(innerWidth / 2, innerHeight / 2) || { x: w.x0 + (w.w >> 1), y: w.y0 + (w.h >> 1) }), a: null }; const st = e.shiftKey ? 5 : 1;
    if (this.kc) { c.x = clamp(c.x + ({ ArrowLeft: -st, ArrowRight: st }[e.key] || 0), w.x0, w.x1 - 1); c.y = clamp(c.y + ({ ArrowUp: -st, ArrowDown: st }[e.key] || 0), w.y0, w.y1 - 1); }
    c.screen = { x: innerWidth / 2, y: innerHeight / 2 }; this.kc = c; this.view.focus(c.x + 0.5, c.y + 0.5, { animate: !this.app.settings.reducedMotion });
    if (this.tool && !NAVIGATE.has(this.tool.id)) this.show(buildCmd(this.tool, c.a || c, c, { radius: this.radius, turn: this.turn, tender: this.tender })); else this.view.setCursor({ tiles: [{ x: c.x, y: c.y, ok: true }], ok: true, tool: 'query' });
    const nm = w.toName(c.x, c.y); this.app.say(`Colonna ${nm.x}, riga ${nm.y}${this.last?.cost ? ', ' + this.last.cost + ' fiorini' : ''}${this.last?.error ? ', ' + this.last.error : ''}`);
  }
  enter() {
    if (this.pending) return this.confirmPending(); const c = this.kc; if (!c) return; if (!this.tool || NAVIGATE.has(this.tool.id)) return this.app.query(c.x, c.y);
    if (['line', 'rect'].includes(this.tool.mode) && !c.a) { c.a = { x: c.x, y: c.y }; this.app.say('Primo angolo fissato. Muovi con le frecce e premi Invio.'); return; }
    this.app.commit(buildCmd(this.tool, c.a || c, c, { radius: this.radius, turn: this.turn, tender: this.tender })); c.a = null;
  }
}
