import { Modern } from './modern/index.js';
import { Life } from './life/index.js';
import { Cables } from './cables.js';
import { WebGLRenderer, WebGLRenderTarget, MeshDepthMaterial, BackSide, Scene, Mesh, PCFShadowMap, NeutralToneMapping, SRGBColorSpace, Vector3 } from 'three';
import { HEIGHT_SCALE as HS, HAZ, NET } from '../core/constants.js';
import { OVERLAYS } from '../core/catalog.js';
import { createUniforms } from './materials.js';
import { blankGeometry } from './builder.js';
import { Grounds } from './grounds.js';
import { TileMaps } from './tilemaps.js';
import { Terrain } from './terrain.js';
import { Networks } from './networks.js';
import { lowered } from './basins.js';
import { Buildings } from './buildings.js';
import { Flora } from './flora.js';
import { Movers } from './movers.js';
import { Traffic } from './traffic.js';
import { Particles } from './particles.js';
import { Events } from './events.js';
import { Sky } from './sky.js';
import { Rig } from './camera.js';
import { Cursor, Signs, Icons } from './markers.js';
import { Thumbs } from './thumbs.js';
import { Baked } from './baked.js';
import { Halos, Blobs } from './sprites.js';
import { TIERS, Governor, ladder, firstRung, smoothEdges, cardName } from './quality.js';
import { Loader, WAIT, drain } from './loading.js';
import { Panes, LIVE } from './panes.js';
import { Glide } from './glide.js';
import { patternSteps } from './patterns.js';
import { addRect } from './rects.js';
import { Upload } from './upload.js';
import { HAND, LAND, NOW } from './chunks.js';
import { windowOn, around, beyond, slackOf } from './window.js';

/** Tiles around the eye that are drawn before a town is shown; the rest of a wide land follows. On a small device what is empty and farther than WINDOW is not kept at all, and the light map of a frame above 512 has half the detail. */
export const NEAR = 272, WINDOW = 176;
const DAY_LENGTH = 260; // seconds for a visual day
export class View {
  constructor(canvas, game, opts = {}) {
    this.canvas = canvas; this.opts = opts; this.calm = !!opts.reducedMotion; this.small = opts.small ?? !!globalThis.matchMedia?.('(pointer: coarse)').matches; this.lost = false; this.disposed = false;
    this.renderer = new WebGLRenderer({ canvas, antialias: opts.antialias ?? ((opts.quality || 'auto') !== 'auto' || smoothEdges(cardName(), globalThis.devicePixelRatio || 1)), powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: false }); const r = this.renderer; this.smooth = r.getContext().getContextAttributes()?.antialias !== false; r.outputColorSpace = SRGBColorSpace; r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.debug.checkShaderErrors = !!import.meta.env?.DEV; /* asking for the logs waits for the driver */ for (const e of ['KHR_parallel_shader_compile', 'WEBGL_multi_draw', 'EXT_texture_filter_anisotropic', 'WEBGL_clip_cull_distance']) r.extensions.has(e); /* each first question stops the page until the card has emptied its queue: now the queue is empty */ r.setClearColor(0xd9dfd6, 1);
    this.onLost = e => { e.preventDefault(); this.lost = true; }; this.onBack = () => { this.lost = false; this.panes?.drop(); this.glide?.drop(); this.shadowDirty = true; for (const t of [this.maps?.tile, this.maps?.soft, this.maps?.over, this.baked?.tex]) if (t) t.needsUpdate = true; this.renew(); }; canvas.addEventListener('webglcontextlost', this.onLost); canvas.addEventListener('webglcontextrestored', this.onBack);
    this.thumbs = new Thumbs(r); this.upload = new Upload(r); this.eye = { x: 0, z: 0 }; /* where the camera looks: what is near it is drawn first */ this.fps = 60; this.ms = 16; this.time = 0; this.hour = null; this.clock = 10; this.work = false; this.workK = 0; this.quality = opts.quality || 'auto'; this.tier = 'high'; this.gov = new Governor(); this.calls = this.tris = 0; this.signsOn = true; this.debt = 0; this.awake = 1; this.onProgress = opts.onProgress || null; this.loading = null;
    this.hot = 0; this.setQuality(this.quality); this.setGame(game, opts.at); this.resize();
  }
  /** at: { x, z }, a place: where the eye is going to be. On a very wide land only a window around it is drawn. */
  setGame(game, at = null) {
    const keepHour = this.clock; this.clearGame(); this.game = game; this.slide = null; this.astray = 0; this.mid = at ? { x: at.x, z: at.z } : middle(game.world); const w = this.world = windowOn(game.world, this.small, this.mid), st = game.state || {}; this.scene = new Scene(); this.U = createUniforms(true); this.overlay = 'none'; this.underground = false; this.overK = this.underK = 0; this.clock = keepHour;
    this.U.uOrg.value.set(w.ox ?? 0, w.oy ?? 0); this.land = bounds(w); this.lands = []; this.landJob = this.fieldsJob = null; this.rise = 1; this.handAt = undefined; this.moves = null; this.maps = new TileMaps(w, this.U); this.terrain = new Terrain(w, this.U, this.scene, true); this.U.uEra.value = this.year; this.net = new Networks(w, this.U, this.scene, this.terrain, true); this.buildings = new Buildings(w, this.U, this.scene, st.startYear ?? st.year ?? 2000, undefined, true); this.baked = new Baked(w, this.U, this.buildings, true, this.small && w.size > 512 ? 2 : 4); this.halos = new Halos(this.U, this.scene); this.blobs = new Blobs(this.U, this.scene); this.flora = new Flora(w, this.U, this.scene); this.grounds = new Grounds(w, this.U, this.scene, this.terrain); this.grounds.year = this.year; const keep = g => { this.upload.add(g); }; this.terrain.land.made = this.terrain.sea.made = keep; this.net.q.made = o => { if (o) { keep(o.road); keep(o.props); keep(o.fine); } }; this.grounds.upload = this.upload; for (const o of [this.terrain, this.net, this.flora, this.grounds]) o.eye = this.eye; this.queues = [this.terrain.land, this.terrain.sea, this.net.q, this.flora.q]; this.movers = new Movers(this.U, this.scene); this.particles = new Particles(this.U, this.scene); this.sky = new Sky(this.scene, this.U, w); this.panes = new Panes(this.renderer, this.scene, this.U); this.glide = new Glide(this.renderer, this.scene, this.U, this.sky); this.part = (k, eye, i) => { const d = this.modern.details; d.part = k; d.eye(eye || this.rig.cam); this.buildings.part = k; this.buildings.share = i === 0 ? [0, .4] : i === 1 ? [.4, 1] : null; };
    if (this.rig) { this.rig.heightAt = (x, z) => this.groundY(x, z); this.rig.reset(w); } else this.rig = new Rig(w, (x, z) => this.groundY(x, z)); this.rig.calm = this.calm; this.rig.cam.layers.enable(LIVE);
    if (w.whole) this.rig.setBounds(w.whole); this.traffic = new Traffic(w, this.net, this.movers, this.buildings); this.modern = this.traffic.modern = new Modern(this); this.life = new Life(this); this.cables = new Cables(this); this.events = new Events(this); this.cursor = new Cursor(this); this.signs = new Signs(this); this.icons = new Icons(this); this.signs.on = this.signsOn;
    this.buildings.onDust = (it, k) => { if (!this.inSetup) this.events.dust(it, k); }; this.traffic.onWake = (x, y, z, k) => this.particles.spawn(x, y + .01, z, 0, .02, 0, 1.6, .06, k === 'cargo' ? .5 : .26, .92, .97, .97, .4, 0, 0, 0);
    this.scene.traverse(o => { if (o !== this.cursor.ghost && o !== this.events.funnel && o !== this.sky.sun.target && !o.isLight && o !== this.scene) { o.updateMatrix(); o.matrixAutoUpdate = false; } }); this.scene.matrixWorldAutoUpdate = false; /* step() does it once, however many passes a picture takes */ this.scene.updateMatrixWorld(); this.frameTown(); if (w.whole && at) this.rig.focus(at.x, at.z, { animate: false }); this.framing(); this.season(1); this.applyTier(); this.shadowDirty = true; this.pend = { tiles: null, net: false, scan: false, haz: false }; this.shore = new Uint8Array(w.size * w.size); for (let y = w.y0; y < w.y1; y++) for (let i = y * w.size + w.x0, to = y * w.size + w.x1; i < to; i++) this.shore[i] = this.shoreKey(i); this.off = []; const on = (e, f) => { const u = game.on?.(e, f); if (u) this.off.push(u); };
    this.job = new Loader(this.loadSteps(), (p, label) => { this.loading = p < 1 ? { progress: p, label } : null; this.onProgress?.(p, label); }); this.loading = { progress: 0, label: this.job.label }; this.ready = new Promise(ok => { this._ready = ok; }); this.renderer.setRenderTarget(null); this.renderer.setClearColor(0xe9dfc6, 1); this.renderer.clear(); this.renderer.setClearColor(0xd9dfd6, 1);
    const all = () => ({ x0: w.x0, y0: w.y0, x1: w.x1 - 1, y1: w.y1 - 1 }), grow = (a, b) => a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : { ...b };
    on('tiles', r => { this.pend.tiles = addRect(this.pend.tiles, r?.x0 === undefined ? all() : r); }); on('terrain', r => { r = r?.x0 === undefined ? all() : r; this.pend.terrain = grow(this.pend.terrain, r); this.pend.tiles = addRect(this.pend.tiles, r); });
    const low = new Map(); for (const b of w.buildings.values()) low.set(b.id, lowered(w, b)); // lots cut down to the sea: the ground changes with them
    on('building', ({ op, b }) => { if (!b || w.holds && op !== 'remove' && !w.holds(b)) return; if (op === 'add') this.buildings.add(b, !game.state?.editor && !(game.state?.speed === 3 && this.buildings.growing.size > 80)); else if (op === 'remove') { this.buildings.remove(b.id, true); this.gone = true; /* its dust flies already */ } else this.buildings.change(b); const cut = op === 'remove' ? 0 : lowered(w, b); if (cut !== (low.get(b.id) || 0)) { low.set(b.id, cut); this.terrain.mark(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1); } this.pend.tiles = addRect(this.pend.tiles, { x0: b.x, y0: b.y, x1: b.x + (b.w || 1) - 1, y1: b.y + (b.h || 1) - 1 }); if (op !== 'change') { this.pend.scan = true; this.net.underDirty = true; } this.shadowDirty = true; });
    on('command', () => { this.acted = true; }); on('land', b => { if (w.whole) { this.grown = true; return; } this.lands.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }); }); on('fields', () => { this.pend.fields = true; }); on('day', () => { if (this.overlay !== 'none') this.pend.fields = true; }); on('signs', () => { this.signs.sync(); }); on('disaster', ({ phase, d }) => { if (!d) return; phase === 'start' ? this.events.start(d) : phase === 'end' ? this.events.end(d) : this.events.move(d); }); on('dispatch', () => this.events.syncUnits()); on('month', () => { this.eraCheck(); if (this.overlay !== 'none') this.pend.fields = true; }); on('weather', () => {}); on('life', e => { this.life.changed(e.of); this.wake(1.2); });
  }
  // ---------------------------------------------------------------- loading: small pieces, one handful per frame
  loadSteps() {
    const w = this.world, b = this.buildings; let ready = () => true;
    return [
      { label: 'Impasto i colori', weight: 90, run: function* (whole) { this.sky.update(.016, this.rig.cam, this.rig, null, this.calm); for (const _ of patternSteps()) yield .3; this.U.tPat.value.needsUpdate = true; yield* this.idleGpu(whole); ready = yield* this.compileSteps(); this.thumbs.warm().catch(() => {}); yield 1; }.bind(this) },
      { label: 'Modello colline e coste', weight: 330, run: function* () { for (const p of this.terrain.land.steps(this.eye, NEAR)) { this.upload.run(); yield p * .5; } for (const p of this.terrain.sea.steps(this.eye, NEAR)) { this.upload.run(); yield .5 + p * .5; } }.bind(this) },
      { label: 'Traccio le strade', weight: 190, run: function* () { for (const p of this.net.q.steps()) { this.upload.run(); yield p; } this.halos.sync(this.net); }.bind(this) },
      { label: 'Alzo gli edifici', weight: 280, run: function* () { const L = [...w.buildings.values()]; for (let i = 0; i < L.length; i++) { if (!b.items.has(L[i].id) && w.buildings.get(L[i].id) === L[i]) b.add(L[i], false); yield i / L.length; } } },
      { label: 'Pianto gli alberi', weight: 130, run: function* () { yield* this.flora.q.steps(this.eye, NEAR); while (this.grounds.busy) { this.grounds.flush(6); this.upload.run(); yield .5; } const k = this.baked; yield .8; k.dark = k.blackout(); for (const _ of k.refreshSteps()) yield .8; yield* drain(k.near(this.eye, NEAR), c => { k.dirty.delete(c); k.bake(c); }); k.tex.needsUpdate = true; }.bind(this) },
      { label: 'Arredo le strade', weight: 90, run: function* () { this.modern.look(); yield* this.modern.steps(); }.bind(this) },
      { label: 'Accendo le luci', weight: 200, run: function* (whole) { const t = performance.now(); while (!whole && !ready() && performance.now() - t < 9000) yield WAIT; yield* this.unveil(whole); }.bind(this) },
    ];
  }
  /** Waits, without holding the page, until the graphics card has done what it was given: the first question put to it would otherwise stand in the queue. */
  *idleGpu(whole) { const gl = this.renderer.getContext(), f = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f || whole) return; gl.flush(); const t = performance.now(); yield WAIT; while (performance.now() - t < 6000 && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) yield WAIT; gl.deleteSync(f); }
  /** The card has lost everything it had. What the page did not keep a second time is made again from the world, before the next picture. */
  renew() {
    if (!this.scene) return; this.upload.lost(); this.terrain.renew(); this.net.renew(); this.grounds.renew(); this.shKey = null; const all = this.loadSteps(); if (this.job) { this.job = new Loader(all, this.job.onProgress); return; }
    this.job = new Loader([all[1], all[2], { label: '', weight: 60, run: function* () { while (this.grounds.busy) { this.grounds.flush(6); this.upload.run(); yield .5; } }.bind(this) }], null);
  }
  /** Hands every program over to the driver, one per piece, those of the shadow map too: three.js would ask for these in the middle of the first picture. Returns a test for "all ready". */
  *compileSteps() {
    const r = this.renderer, cam = this.rig.cam, seen = new Set(), made = [], one = o => { try { r.compile(o, cam, this.scene); } catch { return; } const q = r.properties.get(o.material); if (q.currentProgram) made.push(q.currentProgram); }, L = []; this.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isSprite) && !Array.isArray(o.material) && !seen.has(o.material)) { seen.add(o.material); L.push(o); } }); const probe = m => { const o = new Mesh(blankGeometry(), m); o.receiveShadow = true; return o; }, ground = probe(this.terrain.calmMat); /* ground, water and streets have no mesh yet */ for (const m of [this.terrain.waterMat, this.net.roadMat, this.net.propMat, this.grounds.mat]) L.unshift(probe(m)); L.unshift(ground);
    for (const o of L) { one(o); yield .5; }
    const rt = new WebGLRenderTarget(4, 4), old = r.getRenderTarget(), fog = this.scene.fog; this.depthMats = [];
    for (const o of [ground, this.buildings.mesh, this.flora.meshes.flat()[0]]) { const m = o.material, d = new MeshDepthMaterial({ side: BackSide }); this.depthMats.push(d); o.material = d; this.scene.fog = null; r.setRenderTarget(rt); try { one(o); } finally { o.material = m; this.scene.fog = fog; r.setRenderTarget(old); } yield .8; }
    rt.dispose(); return () => made.every(p => p.isReady());
  }
  // first pictures: one family of things at a time, so that no single frame has to hand everything to the graphics card
  *unveil(whole) {
    const F = [this.terrain.group.children, this.net.group.children, [this.buildings.mesh], [...this.flora.draws, this.movers.mesh, this.modern.details.mesh, ...this.grounds.group.children]], was = new Map(F.flat().map(m => [m, m.layers.mask])), show = (l, on) => l.forEach(m => { if (on) m.layers.mask = was.get(m) ?? 1; else m.layers.set(1); }); F.slice(1).forEach(l => show(l, false));
    for (const l of F) { show(l, true); this.shadowDirty = true; this.shKey = null; this.step(16); yield* this.idleGpu(whole); yield WAIT; }
    if (this.quality === 'auto' && !whole) { yield* this.calibrate(); yield WAIT; }
    for (let k = 0; k < 3 && this.buildings.missing.size; k++) { while (this.buildings.missing.size) { this.buildings.build(12); yield .5; } this.step(16); yield WAIT; }
  }
  // how long the graphics card really takes for this town: decides where the automatic quality starts
  *calibrate() {
    const gl = this.renderer.getContext(), px = new Uint8Array(4), one = () => { const t = performance.now(); this.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    yield* this.idleGpu(); one(); let ms = Infinity; for (let k = 0; k < 3; k++) { yield WAIT; ms = Math.min(ms, one()); }
    const r = firstRung(this.gov.steps, this.gov.rung, ms); this.firstMs = ms; if (r !== this.gov.rung) { this.gov.reset(r); this.setTier(this.gov.level[0]); this.resize(); }
  }
  finish(whole) { if (!this.job || !this.job.pump(whole ? Infinity : 26, whole)) return false; this.job = null; this.loading = null; this.wake(2); this._ready(this); this.warmRest(); return true; }
  // the program for data maps, fires and the underground is prepared while the town is already on show
  warmRest() { const s = new Scene(), m = new Mesh(blankGeometry(), this.terrain.mat); m.receiveShadow = true; s.add(m); this.renderer.compileAsync(s, this.rig.cam, this.scene).catch(() => {}); }
  /** The picture has jumped: for a moment it is drawn directly instead of being put together from what was kept. */
  touch(s = .15) { this.hot = Math.max(this.hot || 0, s); }
  // draws at the full pace for the next `s` seconds
  wake(s = .6) { this.awake = Math.max(this.awake, s); }
  shoreKey(i) { const w = this.world; return w.water[i] * 2 + (w.net[i] & ~NET.WIRE || w.bld[i] ? 1 : 0); }
  get year() { return this.game?.state?.year ?? 2000; }
  // start on the built area when there is one, otherwise on dry land near the middle
  frameTown() { const w = this.game.world, c = middle(w); if (c.found) this.rig.focus(c.x, c.z, { animate: false, dist: Math.max(30, Math.min(128, Math.max(w.w, w.h)) * .48) }); }
  eraCheck() { const e = this.year < 1925 ? 0 : this.year < 1935 ? 1 : this.year < 1945 ? 2 : 3; this.U.uEra.value = this.year; if (this.eraKey !== undefined && e !== this.eraKey) this.net.rebuildAll(); this.eraKey = e; if (this.grounds && this.grounds.year !== this.year) { const o = this.grounds.year; this.grounds.year = this.year; if ((o < 2035) !== (this.year < 2035) || (o <= 1880) !== (this.year <= 1880)) this.grounds.mark(this.world.x0, this.world.y0, this.world.x1, this.world.y1, true); } }
  /** The window of a small device on a wide land, set where the eye is. Pieces with streets or buildings always stay: only the empty country comes and goes. */
  framing() {
    const w = this.world, { tx: x, tz: z } = this.rig; this.eye.x = x; this.eye.z = z; this.centre = { x, z }; if (!this.small || w.size <= 512 || w.whole) return; const n = w.size, keep = r => { for (let y = r.y0; y < r.y1; y++) for (let i = y * n + r.x0, to = y * n + r.x1; i < to; i++) if (w.bld[i] || w.net[i]) return true; return false; };
    for (const q of [this.terrain.land, this.terrain.sea, this.flora.q]) { q.reach = WINDOW; q.keep = keep; q.look(this.eye); } this.shadowDirty = true;
  }
  groundY(x, z) { const w = this.world; return Math.max(w.elevation(x, z), w.seaLevel * HS - .09); }
  season(dt) { const s = this.game.state || {}, m = (s.month ?? 5) + (s.day ?? 1) / 30, U = this.U, k = 1 - Math.exp(-dt * .8), wx = s.weather || {}, hump = (c, w) => { let d = Math.abs(m - c); d = Math.min(d, 12 - d); return Math.max(0, 1 - d / w); }, to = (u, v) => { U[u].value += (v - U[u].value) * k; }; to('uAutumn', Math.min(1, hump(10.4, 1.9) * 1.6)); to('uBare', Math.min(1, hump(.9, 2.0) * 1.5)); to('uDry', .12 + .62 * Math.min(1, hump(7.2, 2.8) * 1.4) + (wx.wetness !== undefined ? (.5 - wx.wetness) * .4 : 0)); const w0 = Math.cos((m - 6.7) / 6 * Math.PI); this.sky.warmth = dt >= 1 ? w0 : (this.sky.warmth || 0) + (w0 - (this.sky.warmth || 0)) * k; this.sky.autumn = U.uAutumn.value; const cold = wx.type === 'snow'; U.uSnow.value += ((cold ? 1 : 0) - U.uSnow.value) * (1 - Math.exp(-dt * (cold ? .16 : .09))); if (U.uSnow.value < .004) U.uSnow.value = 0; }
  // ---------------------------------------------------------------- frame
  /**
   * New land. First its tables, a few rows in every frame, then ground, water, streets and woods piece by piece, the nearest to the eye first, all of it out of sight.
   * When the last piece is ready the whole strip takes its place at once and rises from the table, starting at the old border.
   */
  *landSteps(r) {
    const w = this.world, n = w.size; this.U.uSea.value = w.seaLevel * HS - .09;
    for (let y = r.y0; y <= r.y1; y += 8) { const b = Math.min(r.y1, y + 7); for (let x = r.x0; x <= r.x1; x += 64) { this.maps.refresh(x, y, Math.min(r.x1, x + 63), b); yield; } for (let j = y; j <= b; j++) for (let i = r.x0; i <= r.x1; i++) this.shore[j * n + i] = this.shoreKey(j * n + i); this.baked.refresh(r.x0, y, r.x1, b); yield; }
    this.terrain.mark(r.x0, r.y0, r.x1, r.y1, LAND); yield; this.net.update(r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1, true, LAND); yield; this.flora.update(r.x0, r.y0, r.x1, r.y1, true, LAND); if (this.overlay !== 'none') this.pend.fields = true;
    while (!this.queues.every(q => q.ready(LAND)) || this.rise < 1) yield WAIT;
    for (const q of this.queues) q.release(LAND); const o = this.land, R = this.U.uRise.value; this.from = o; this.table = { x0: Math.min(o.x0, r.x0), y0: Math.min(o.y0, r.y0), x1: Math.max(o.x1, r.x1 + 1), y1: Math.max(o.y1, r.y1 + 1) }; if (r.x1 < o.x0) R.set(-1, 0, -o.x0, 1); else if (r.x0 >= o.x1) R.set(1, 0, o.x1, 1); else if (r.y1 < o.y0) R.set(0, -1, -o.y0, 1); else R.set(0, 1, o.y1, 1);
    this.rise = this.calm ? .999 : 0; this.rig.setBounds(this.table); this.land = this.table; this.traffic.scan(); this.grounds.mark(r.x0, r.y0, r.x1, r.y1, true); this.modern.all(); this.cursor.stale = true; this.shadowDirty = true; this.shKey = null; this.lift(0);
  }
  /** The window of a very wide land follows the eye: what goes out is let go at once, what comes in is made piece by piece, the nearest first. A jump farther than the window is a new picture, made by whoever listens (onFar). */
  follow(dt) {
    const w = this.world; if (this.slide) { const t0 = performance.now(); do { if (this.slide.next().done) { this.slide = null; break; } } while (performance.now() - t0 < 3); return; }
    const { x, z } = this.eye, gone = x < w.x0 && w.x0 > w.whole.x0 || z < w.y0 && w.y0 > w.whole.y0 || x > w.x1 && w.x1 < w.whole.x1 || z > w.y1 && w.y1 < w.whole.y1; if (gone && this.onFar) { this.astray += dt; if (this.astray > .3) { this.astray = -1e9; this.onFar(); } return; } this.astray = 0;
    const far = Math.max(Math.abs(x - this.mid.x), Math.abs(z - this.mid.z)); if (far <= slackOf(w) && !this.grown) return; this.grown = false; this.mid = { x, z }; const to = around(w, this.mid); if (['x0', 'y0', 'x1', 'y1'].some(k => to[k] !== w[k])) { this.slide = this.slideSteps(to); this.slide.next(); }
  }
  *slideSteps(to) {
    const w = this.world, n = w.size, was = bounds(w), b = this.buildings; Object.assign(w, to); this.U.uSea.value = w.seaLevel * HS - .09; for (const q of this.queues) q.trim(was); this.grounds.trim(); this.modern.trim(); this.life.trim(); this.baked.trim(); for (const it of [...b.items.values()]) if (!w.holds(it.b)) b.remove(it.b.id, false); this.land = to; this.sky.setBounds(to); this.traffic.scan(); this.modern.all(); this.shadowDirty = true; this.touch(); yield;
    for (const r of beyond(was, to)) {
      for (let y = r.y0; y < r.y1; y += 8) { const e = Math.min(r.y1, y + 8); for (let x = r.x0; x < r.x1; x += 64) { this.maps.refresh(x, y, Math.min(r.x1, x + 64) - 1, e - 1); yield; } for (let j = y; j < e; j++) for (let i = r.x0; i < r.x1; i++) this.shore[j * n + i] = this.shoreKey(j * n + i); this.baked.forget({ ...r, y0: y, y1: e }); this.baked.refresh(r.x0, y, r.x1 - 1, e - 1); yield; }
      for (let y = r.y0; y < r.y1; y += 32) for (let x = r.x0; x < r.x1; x += 32) { const X = Math.min(r.x1, x + 32) - 1, Y = Math.min(r.y1, y + 32) - 1; this.terrain.mark(x, y, X, Y, NOW); this.net.update(x - 1, y - 1, X + 1, Y + 1, true, NOW); this.flora.update(x, y, X, Y, true, NOW); this.grounds.mark(x, y, X, Y, true); yield; }
      const L = []; for (const q of w.buildings.values()) if (q.x >= r.x0 && q.x < r.x1 && q.y >= r.y0 && q.y < r.y1) L.push(q); for (let k = 0; k < L.length; k++) { if (!b.items.has(L[k].id) && w.buildings.get(L[k].id) === L[k]) b.add(L[k], false); if (k % 8 === 7) yield; }
    }
    this.traffic.scan(); this.events.scan(); this.modern.all(); this.cursor.stale = true; this.shadowDirty = true; if (this.overlay !== 'none') this.pend.fields = true;
  }
  /** The new strip comes up in about 0.6 s; without movement it is simply there. */
  lift(dt) {
    if (this.rise >= 1) return; this.rise = Math.min(1, this.rise + dt / .6); if (this.calm) this.rise = 1; const k = this.rise, m = (1 - k) ** 3, A = this.from, B = this.table, at = (a, b) => b + (a - b) * m; this.U.uRise.value.w = m; this.sky.setBounds({ x0: at(A.x0, B.x0), y0: at(A.y0, B.y0), x1: at(A.x1, B.x1), y1: at(A.y1, B.y1) }); this.touch(); if (k >= 1) { this.shadowDirty = true; this.sceneMoved = true; }
  }
  /** Draws for about `ms`: first what a hand has just done, then the new land, then the rest. */
  works(ms) {
    const t0 = performance.now(), Q = this.queues; let was = 0, now = 0; for (const q of Q) was += q.shown; do { const q = Q.find(q => q.wants(HAND)) || Q.find(q => q.at >= 0 && q.held.get(q.at) === HAND) || Q.find(q => q.busy); if (!q) break; q.step(this.eye); } while (performance.now() - t0 < ms);
    // ground, water and streets of one work appear together: half of a slope would show holes
    if (this.handAt !== undefined && (Q.every(q => q.ready(HAND)) || this.time > this.handAt + .5)) { for (const q of Q) q.release(HAND); this.handAt = undefined; const M = this.moves; this.moves = null; for (const r of M || []) this.buildings.reseat(r.x0, r.y0, r.x1, r.y1); this.cursor.stale = true; this.sceneMoved = true; if (this.byHand) this.touch(.2); this.byHand = false; }
    for (const q of Q) now += q.shown; if (now !== was) this.shadowDirty = true;
  }
  applyPending() {
    const P = this.pend, w = this.world, steps = this.game.undoStack?.length ?? 0, mine = this.acted || steps < this.steps || this.cursor.data?.tool && this.cursor.data.tool !== 'query', hand = r => { this.handAt ??= this.time; if (mine) this.byHand = true; if (r) this.moves = addRect(this.moves, r); }; this.steps = steps; this.acted = false; if (P.terrain || P.tiles && mine) this.touch(.3); /* what a hand has done or undone shows at once */
    if (P.terrain) { const r = P.terrain; P.terrain = null; hand(r); this.U.uSea.value = w.seaLevel * HS - .09; this.terrain.mark(r.x0, r.y0, r.x1, r.y1, HAND); this.net.update(r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1, true, HAND); this.flora.update(r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1, true, HAND); this.grounds.mark(r.x0, r.y0, r.x1, r.y1, true); for (const [i, id] of this.events.rub) { this.movers.put(id); this.events.rub.delete(i); } }
    if (P.tiles) {
      const T = P.tiles; P.tiles = null; for (const r of T) { this.maps.refresh(r.x0, r.y0, r.x1, r.y1); this.baked.refresh(r.x0, r.y0, r.x1, r.y1); if (this.net.update(r.x0, r.y0, r.x1, r.y1, false, HAND)) { P.scan = true; hand(r); } this.flora.update(r.x0, r.y0, r.x1, r.y1); this.grounds.mark(r.x0, r.y0, r.x1, r.y1); }
      const old = this.events.haz[HAZ.FLOOD].slice(); this.events.scan(); const wet = this.events.haz[HAZ.FLOOD]; if (old.length || wet.length) { const a = new Set(old), b = new Set(wet), at = i => this.terrain.soak(i % w.size, i / w.size | 0, i % w.size, i / w.size | 0); for (const i of a) if (!b.has(i)) at(i); for (const i of b) if (!a.has(i)) at(i); }
      const near = (x, y) => { for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (w.inb(x + a, y + b) && w.water[(y + b) * w.size + x + a]) return true; return this.shoreWas; }; this.shoreWas = false;
      for (const r of T) { this.buildings.refresh(r.x0, r.y0, r.x1, r.y1); for (let y = Math.max(w.y0, r.y0); y <= Math.min(w.y1 - 1, r.y1); y++) for (let x = Math.max(w.x0, r.x0); x <= Math.min(w.x1 - 1, r.x1); x++) { const i = y * w.size + x, k = this.shoreKey(i); if (this.shore[i] !== k) { this.shoreWas = (this.shore[i] ^ k) > 1; this.shore[i] = k; if (near(x, y)) { hand(); this.terrain.mark(x, y, x, y, HAND); } } } } this.life.tiles(T); if (this.overlay !== 'none') P.fields = true;
    }
    if (this.lands.length) { const t0 = performance.now(); do { this.landJob ??= this.landSteps(this.lands[0]); const q = this.landJob.next(); if (q.done) { this.landJob = null; this.lands.shift(); break; } if (q.value === WAIT) break; } while (performance.now() - t0 < 3); }
    const now = this.hot > 0 || !!this.job, busy = !now && this.glide.on && this.time < (this.calmBy ??= this.time + 2.5) /* on the way these things can wait a little */; if (!busy && !(this.glide.on && this.time < this.calmBy + .5)) this.calmBy = undefined; const beat = this.beat = ((this.beat || 0) + 1) % 6; // what nobody is waiting for takes turns: a growing town must not make every frame long
    if (P.fields && !this.fieldsJob && (now || this.overlay !== 'none' || this.time >= (this.fieldsAt || 0))) { P.fields = false; this.fieldsAt = this.time + 1.2; this.fieldsJob = this.fieldSteps(); } if (this.fieldsJob) { const t0 = performance.now(); do { if (this.fieldsJob.next().done) { this.fieldsJob = null; break; } } while (performance.now() - t0 < 2); }
    if (P.scan) { P.scan = false; this.traffic.scan(); } this.works(this.handAt !== undefined ? 5.5 : this.rise < 1 ? 2.5 : 4); this.net.refreshUnder(); if (!this.job && !busy && (now || beat % 3 === 0 && this.time >= (this.groundsAt || 0))) { if (this.grounds.flush(this.tier === 'low' ? 1.5 : 3)) this.shadowDirty = true; if (!this.grounds.busy) this.groundsAt = this.time + 4; /* a patch changed ten times meanwhile is drawn once */ } if (!busy && (now || beat % 3 === 1)) { this.baked.sweep(now ? 4 : 12); this.baked.flush(now ? 4 : this.baked.dirty.size > 400 ? 8 : 1, now ? 0 : 700); } this.halos.sync(this.net);
  }
  /** The fields of the simulation have moved: light of the houses, tables of the ground, the open data map. */
  *fieldSteps() { const d = this.baked.blackout(); if (d !== this.baked.dark) { this.baked.dark = d; yield* this.baked.refreshSteps(); } else this.baked.look(); yield; yield* this.maps.renewSteps(); if (this.underground) this.net.underDirty = true; }
  update(dtMs) {
    if (this.lost || this.disposed) return; dtMs = Math.max(0, Math.min(250, dtMs || 16)); if (this.job) { this.rig.update(dtMs / 1000); this.finish(); return; }
    // with the calendar stopped and the camera at rest only water and leaves move: half the frames are enough, a few per second in calm mode
    const P = this.pend, live = (this.game.state?.speed ?? 1) > 0 || this.rig.busy || this.guide || this.life.busy || P.tiles || P.terrain || P.fields || this.buildings.growing.size || this.queues.some(q => q.busy) || this.lands.length || this.rise < 1 || this.baked.dirty.size || this.grounds.busy; if (live) this.wake(.6); else this.awake -= dtMs / 1000;
    this.debt += dtMs; if (this.awake <= 0 && this.debt < (this.calm ? 240 : 30)) return; const late = this.debt > dtMs; dtMs = Math.min(250, this.debt); this.debt = 0; this.step(dtMs, late);
  }
  step(dtMs, late = false) {
    const dt = Math.min(.1, dtMs / 1000), U = this.U, s = this.game.state || {}, hour0 = this.clock; this.time += dt; U.uTime.value = this.time % 3600; if (!late && !this.job && this.rise >= 1) this.measure(dtMs); this.eye.x = this.rig.tx; this.eye.z = this.rig.tz; if (!this.job) { if (this.small && Math.max(Math.abs(this.eye.x - this.centre.x), Math.abs(this.eye.z - this.centre.z)) > 24) this.framing(); this.applyPending(); if (this.world.whole) this.follow(dt); this.lift(dt); }
    if (this.hour === null) this.clock = (this.clock + dt * 24 / DAY_LENGTH * (this.clock > 20.5 || this.clock < 5 ? 1.9 : .85)) % 24; else { let d = ((this.hour - this.clock + 36) % 24) - 12; this.clock = (this.clock + d * (1 - Math.exp(-dt * 3)) + 24) % 24; }
    const inData = this.overlay !== 'none', e = 1 - Math.exp(-dt * 9), was = this.overK + this.underK * 2 + U.uGrid.value * 4 + this.workK * 8; this.overK += ((inData ? 1 : 0) - this.overK) * e; this.underK += ((this.underground ? 1 : 0) - this.underK) * e; if (Math.abs(this.overK - (inData ? 1 : 0)) < .003) this.overK = inData ? 1 : 0; if (Math.abs(this.underK - (this.underground ? 1 : 0)) < .003) this.underK = this.underground ? 1 : 0; U.uOver.value = this.overK; U.uUnder.value = this.underK; this.terrain.syncZones(); this.terrain.setCalm(this.overK < .01 && this.underK < .01 && U.uHaz.value < .5);
    this.workK += ((this.work && !this.guide ? 1 : 0) - this.workK) * (this.calm ? 1 : e * .7); if (Math.abs(this.workK - Math.round(this.workK)) < .004) this.workK = Math.round(this.workK); this.sky.work = this.workK;
    const moved = this.guide ? this.guide.look(dt, this.rig) : this.rig.update(dt); this.sky.hour = inData || this.underground ? 12 : this.clock; this.season(dt); this.sky.update(dt, this.rig.cam, this.rig, inData || this.underground ? { type: 'clear', wind: .2 } : s.weather, this.calm);
    U.uGrid.value += ((this.cursor.mesh.visible || this.underground ? 1 : 0) - U.uGrid.value) * e; if (Math.abs(U.uGrid.value - Math.round(U.uGrid.value)) < .004) U.uGrid.value = Math.round(U.uGrid.value); const under = this.underK > .5, T = TIERS[this.tier], hideCity = under || inData; this.buildings.pictures = this.panes.made + this.glide.made; const act = this.buildings.update(dt, s.speed || 0); this.buildings.mesh.visible = !under; 
    // what jumps cannot be put together from kept pictures, and real shadows of moving things cannot wait for a round
    const turn = Math.abs(((this.clock - hour0 + 36) % 24) - 12), jump = was !== this.overK + this.underK * 2 + U.uGrid.value * 4 + this.workK * 8 || turn > .25 * dt || U.uFlash.value > .02, near = this.rig.dist < T.live && (s.speed ?? 1) > 0 || this.events.casts, steady = !this.job && !this.guide && this.hot <= 0 && !jump && !near;
    const travels = this.panes.moved(this.rig.cam); this.glide.ground = this.rig.ty; this.glide.begin(this.rig, { go: steady && T.glide && !this.rig.shake, moving: travels, ms: this.ms }); const way = this.glide.state;
    // a town drawn part by part is laid out once, for the eye of the whole picture
    let gr = false, fl = false; if (way !== 'go') { const eye = way === 'seed' || way === 'start' ? this.glide.eye : this.rig.cam; this.net.cull(eye); gr = this.grounds.frame(eye, s.month ?? 5, !!s.ordinances?.festival || !!this.life.part('country')?.feast, hideCity); fl = this.flora.frame(eye) || gr; } if (under || inData && this.overK > .9) this.flora.setVisible(false); else if (this.floraOff) this.flora.setVisible(true); this.floraOff = under || inData && this.overK > .9;
    const st = { speed: s.speed ?? 1, year: this.year, wind: s.weather?.wind ?? .3, rain: this.sky.wx.rain, night: this.sky.night || 0, residents: s.population || 0, hide: under || inData }; this.traffic.update(dt, this.rig, st); this.modern.update(dt, this.rig, st); this.life.update(dt, this.rig, st); this.cables.update(dt, this.rig, st.hide || !!this.guide); this.events.update(dt, st); this.particles.k = T.parts; const wd = this.calm ? .05 : .06 + .5 * st.wind; this.particles.update(dt, wd, wd * .35); this.signs.update(under); this.icons.update(dt, under || inData || !!this.guide); /* who walks does not see the marks of who governs */ this.blobs.update(this.movers, hideCity); this.halos.update(hideCity, Math.min(1, this.sky.wx.fog + this.sky.wx.rain * .6), 2 * Math.tan(this.rig.cam.fov * Math.PI / 360) / this.h); this.net.roadMat.visible = this.underK < .97;
    // the shadow map is a cache: redrawn when the town, the sun or the framed area change. Vehicles stand on soft patches and only cast real shadows close up at high quality.
    const sh = !hideCity; this.sky.sun.castShadow = sh; if (sh) {
      const live = this.rig.dist < T.live, k = this.sky.fitShadow(this.rig, T.shadow); this.movers.mesh.castShadow = live || this.events.actors.size > 0; this.shT = (this.shT || 0) + dt; if (act || fl) this.shadowDirty = true;
      const wait = this.panes.busy || way === 'go' || way === 'seed' && this.shKey && !this.sky.lost(this.rig) ? Infinity /* one picture, one light */ : k !== this.shKey ? 0 : this.shadowDirty ? (this.hot > 0 ? .12 : this.tier === 'low' ? .9 : .3) : live || this.events.actors.size ? .06 : Infinity; if (this.shT >= wait) { this.shKey = k; this.shT = 0; this.shadowDirty = false; this.renderer.shadowMap.needsUpdate = true; this.sky.drawn(this.rig); if (way === 'start') this.glide.wait(); } }
    this.moved = moved; this.hot -= dt; this.scene.updateMatrixWorld();
    this.upload.run(); this.render({ way: this.glide.state, eye: travels, steady, eager: fl || this.gone || this.buildings.fresh || this.renderer.shadowMap.needsUpdate || U.uHaz.value > .5, gap: this.rig.dist > 30 ? 700 : 110 + this.rig.dist * 5 /* close up the leaves must seem to sway, not to step */, part: this.part });
  }
  /** Without `o` the whole picture is drawn directly, whatever is kept. */
  render(o = null) { const r = this.renderer; r.info.reset(); const cam = this.rig.cam, P = this.panes; if (!o) r.render(this.scene, cam); else { P.round(cam, o); if (P.busy) this.gone = this.buildings.fresh = false; if (!P.on && o.way) this.glide.frame(cam, o.part); else { P.show(cam, o.part, this.glide.on ? this.glide : null); if (P.on && !P.fading) this.glide.drop(); } } this.calls = r.info.render.calls; this.tris = r.info.render.triangles; }
  // ---------------------------------------------------------------- quality
  measure(ms) { if (ms <= 0) return; this.ms += (ms - this.ms) * .06; this.fps = 1000 / this.ms; if (this.quality !== 'auto' || document.hidden || !this.gov.sample(ms, this.panes.on, this.glide.on)) return; const [t] = this.gov.level; if (t !== this.tier) this.setTier(t); this.resize(); }
  setQuality(q) { q = TIERS[q] ? q : 'auto'; this.wake(); if (q === this.quality && this.dpr === (window.devicePixelRatio || 1) && this.w) return; this.quality = q; this.dpr = window.devicePixelRatio || 1; if (q === 'auto') { const m = Math.min(screen.width, screen.height) < 820 && matchMedia('(pointer: coarse)').matches; this.gov.reset(m ? 1 : 0, ladder(this.dpr, this.smooth)); this.setTier(this.gov.level[0]); } else this.setTier(this.quality); this.resize(); }
  setTier(t) { this.tier = t; this.applyTier(); }
  applyTier() { const T = TIERS[this.tier]; if (!this.sky) return; const s = this.sky.sun.shadow; if (T.shadow && s.mapSize.x !== T.shadow) { s.mapSize.set(T.shadow, T.shadow); s.map?.dispose(); s.map = null; } this.sky.density = T.rain; this.U.uFine.value = this.tier === 'low' ? 0 : 1; this.flora.setDensity(T.trees); this.flora.setLod(...T.flora); this.buildings.setLod(...T.lod); this.net.fineAt = T.fine; this.grounds.far = T.fine; this.traffic.cap = T.cars; this.traffic.peopleCap = T.people; this.shadowDirty = true; this.panes?.setup(T.strips, 4); this.touch(); }
  resize() { if (!this.rig) return; const c = this.canvas, w = Math.max(1, c.clientWidth || c.parentElement?.clientWidth || innerWidth), h = Math.max(1, c.clientHeight || c.parentElement?.clientHeight || innerHeight), d = window.devicePixelRatio || 1; if (this.quality === 'auto' && d !== this.dpr) { this.dpr = d; this.gov.reset(this.gov.rung, ladder(d, this.smooth)); } const pr = this.quality === 'auto' ? this.gov.level[1] : Math.min(TIERS[this.tier].pr, d); this.wake(); if (w !== this.w || h !== this.h || pr !== this.pr) { this.w = w; this.h = h; this.pr = pr; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.rig.resize(w, h); } }
  setReducedMotion(v) { this.calm = !!v; this.rig.calm = this.calm; }
  setSignsVisible(v) { this.wake(); this.signsOn = this.signs.on = v !== false; }
  /** Somebody has a tool in hand: at night the picture is light enough to build, and goes dark again when the tool is put down. */
  setWork(v) { if (this.work === !!v) return; this.work = !!v; this.wake(3); }
  /** The power lines over the town, for who is working on them. */
  setCables(v) { this.cables?.show(v); }
  setTimeOfDay(h) { this.wake(3); this.hour = h === null || h === undefined || !Number.isFinite(+h) ? null : (+h % 24 + 24) % 24; }
  // ---------------------------------------------------------------- picking and camera
  ray(cx, cy) { const r = this.canvas.getBoundingClientRect(), c = this.rig.cam; _o.setFromMatrixPosition(c.matrixWorld); _d.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2, .5).unproject(c).sub(_o).normalize(); return [_o, _d]; }
  cast(o, d, solid) {
    const w = this.world, n = w.size, low = this.overlay === 'none' ? 1 : .38 /* data maps flatten the houses */, sea = w.seaLevel * HS - .09, top = 11.5; let t = 0; const lim = solid ? 24 * HS + 7.5 : 24 * HS + 1; if (o.y > lim && d.y < 0) t = (lim - o.y) / d.y; const H = (x, z) => { const ix = x | 0, iz = z | 0, i = iz * n + ix; let h = w.elevation(x, z); if (w.water[i] === 1 && h < sea) h = sea; if (this.net.axis[i]) h = Math.max(h, this.net.surfaceY(x, z)); if (solid) { const q = this.buildings.heightAt(ix, iz); if (q > h) h += (q - h) * low; } return h; }; let hit = null, prev = t; for (let k = 0; k < 4000; k++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < -1.8) break; if (x >= w.x0 && z >= w.y0 && x < w.x1 && z < w.y1) { const h = H(x, z); if (y <= h) { let a = prev, b = t; for (let q = 0; q < 14; q++) { const m = (a + b) / 2, X = o.x + d.x * m, Z = o.z + d.z * m, inside = X >= w.x0 && Z >= w.y0 && X < w.x1 && Z < w.y1; if (inside && o.y + d.y * m <= H(X, Z)) b = m; else a = m; } hit = { x: o.x + d.x * b, z: o.z + d.z * b, y: o.y + d.y * b }; break; } prev = t; t += Math.max(.045, Math.min(.45, (y - h) * .35)); } else { prev = t; t += .25; if (d.y >= 0 && t > 900) break; } } return hit;
  }
  // solid: true = houses stop the look (to inspect), false = only the ground counts (to build). Left out, it follows the tool of the last cursor.
  pick(cx, cy, { solid } = {}) { solid = !this.underground && (solid ?? (this.overlay === 'none' && (!this.cursor.data || this.cursor.data.tool === 'query' || !this.cursor.data.tool))); const [o, d] = this.ray(cx, cy), h = this.cast(o, d, solid), w = this.world; return h ? { x: Math.max(w.x0, Math.min(w.x1 - 1, h.x | 0)), y: Math.max(w.y0, Math.min(w.y1 - 1, h.z | 0)) } : null; }
  // ground quad seen by the four screen corners (clamped to the map), clockwise from top-left
  getViewQuad() { const w = this.world, r = this.canvas.getBoundingClientRect(), out = []; for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const [o, d] = this.ray(r.left + x * r.width, r.top + y * r.height), t = d.y < -.02 ? (this.rig.ty - o.y) / d.y : 400; out.push({ x: Math.max(w.x0, Math.min(w.x1, o.x + d.x * t)), y: Math.max(w.y0, Math.min(w.y1, o.z + d.z * t)) }); } return out; }
  worldToScreen(x, y, h = 0) { const r = this.canvas.getBoundingClientRect(); _d.set(x, this.groundY(x, y) + h, y).project(this.rig.cam); return { x: r.left + (_d.x + 1) / 2 * r.width, y: r.top + (1 - _d.y) / 2 * r.height, visible: _d.z < 1 }; }
  setCursor(c) { this.wake(); this.cursor.set(c || null); const b = c && c.tool === 'query' && c.tiles?.[0] ? this.world.buildingAt(c.tiles[0].x, c.tiles[0].y) : null; const id = b ? b.id : undefined; if (id !== this.buildings.selected) this.touch(); this.buildings.select(id); }
  setOverlay(id) { this.wake(1.2); this.touch(); this.overlay = OVERLAYS[id] ? id : 'none'; if (this.overlay !== 'none') this.maps.setOverlay(this.overlay); else this.maps.overlay = 'none'; this.shadowDirty = true; }
  /**
   * Somebody else holds the camera (walking in the street, the film): guide.look(dt, rig) puts rig.cam where it wants, and rig.cur too, which decides what is near. null gives it back: the eye
   * is again where it was, because rig.goal has not been touched. While it is held nothing is put together from kept pictures.
   */
  setGuide(g) { const was = this.guide; this.guide = g || null; if (was && !g && this.rig) { Object.assign(this.rig.cur, this.rig.goal); this.rig.ty = this.rig.heightAt(this.rig.cur.x, this.rig.cur.z); this.rig.resize(this.rig.w, this.rig.h); this.framing(); } this.panes?.drop(); this.glide?.drop(); this.touch(.6); this.wake(2); this.shadowDirty = true; }
  setUnderground(v) { v = !!v; if (v === this.underground) return; this.wake(1.2); this.underground = v; this.net.setUnder(v); this.cursor.stale = true; this.shadowDirty = true; }
  focus(x, y, o = {}) { this.rig.focus(x, y, { ...o, animate: o.animate !== false && !this.calm }); }
  pan(dx, dy) { this.rig.pan(dx, dy); }
  zoomBy(f, cx, cy) { const r = this.canvas.getBoundingClientRect(); this.rig.zoomBy(f, cx === undefined ? undefined : cx - r.left, cy === undefined ? undefined : cy - r.top); }
  rotateBy(a) { this.rig.rotateBy(a); } tiltBy(a) { this.rig.tiltBy(a); } rotateStep(s) { this.rig.rotateStep(s); }
  screenshot() { while (this.job && !this.lost) this.finish(true); const c = this.cursor.mesh.visible, g = this.cursor.ghost.visible, q = this.cursor.ring.visible; this.cursor.mesh.visible = this.cursor.ghost.visible = this.cursor.ring.visible = false; const gr = this.U.uGrid.value; this.U.uGrid.value = 0; this.render(); const u = this.canvas.toDataURL('image/png'); this.U.uGrid.value = gr; this.cursor.mesh.visible = c; this.cursor.ghost.visible = g; this.cursor.ring.visible = q; this.render(); return u; }
  stats() { return { fps: Math.round(this.fps), drawCalls: this.calls, triangles: this.tris, quality: this.tier, pixelRatio: +(this.pr || 1).toFixed(2), buildings: this.buildings.items.size, geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures, cars: this.traffic.cars.length, people: this.traffic.peds.length, particles: this.particles.n }; }
  thumbnail(type, o) { if (this.lost) return null; const e = this.year; return this.thumbs.get(type, { era: e < 1935 ? 0 : e < 1982 ? 1 : e < 2035 ? 2 : 3, ...o }); }
  clearGame() { this.guide = null; if (this.job) { this.job = null; this.loading = null; this._ready?.(null); } this.off?.forEach(f => f()); this.off = []; if (!this.scene) return; this.upload.drop(); for (const k of ['panes', 'glide', 'life', 'modern', 'icons', 'signs', 'cursor', 'events', 'particles', 'movers', 'flora', 'grounds', 'blobs', 'halos', 'baked', 'buildings', 'net', 'terrain', 'sky', 'maps']) this[k]?.dispose(); this.U.tNoise.value.dispose(); this.U.tPat.value.dispose(); this.depthMats?.forEach(m => m.dispose()); this.depthMats = null; this.eraKey = undefined; this.shKey = null; this.scene.clear(); this.scene = null; this.renderer.renderLists.dispose(); }
  dispose() { if (this.disposed) return; this.disposed = true; this.canvas.removeEventListener('webglcontextlost', this.onLost); this.canvas.removeEventListener('webglcontextrestored', this.onBack); this.thumbs.dispose(); this.clearGame(); this.upload.dispose(); this.renderer.dispose(); }
}
/** Where a town is, or else dry land near the middle: { x, z, found }. */
function middle(w) { const n = w.size, s = Math.max(2, w.w >> 9); let x = 0, y = 0, c = 0; if (w.buildings.size > 5) { for (const b of w.buildings.values()) { x += b.x; y += b.y; c++; } if (n > 1024) { /* towns far apart: one of them, not the fields between */ let q, d = Infinity; for (const b of w.buildings.values()) { const e = (b.x - x / c) ** 2 + (b.y - y / c) ** 2; if (e < d) { d = e; q = b; } } return { x: q.x + .5, z: q.y + .5, found: true }; } } else for (let j = w.y0 + (w.h >> 3); j < w.y1 - (w.h >> 3); j += s) for (let i = w.x0 + (w.w >> 3); i < w.x1 - (w.w >> 3); i += s) if (!w.water[j * n + i]) { x += i; y += j; c++; } return c ? { x: x / c + .5, z: y / c + .5, found: true } : { x: (w.x0 + w.x1) / 2, z: (w.y0 + w.y1) / 2, found: false }; }
const bounds = w => ({ x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 });
const _o = new Vector3(), _d = new Vector3();
