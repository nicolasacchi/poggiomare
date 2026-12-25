import { WebGLRenderer, Scene, PCFShadowMap, NeutralToneMapping, SRGBColorSpace, Vector3 } from 'three';
import { HEIGHT_SCALE as HS, HAZ } from '../core/constants.js';
import { OVERLAYS } from '../core/catalog.js';
import { createUniforms } from './materials.js';
import { TileMaps } from './tilemaps.js';
import { Terrain } from './terrain.js';
import { Networks } from './networks.js';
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
import { TIERS, Governor } from './quality.js';

const DAY_LENGTH = 260; // seconds for a visual day
export class View {
  constructor(canvas, game, opts = {}) {
    this.canvas = canvas; this.opts = opts; this.calm = !!opts.reducedMotion; this.lost = false; this.disposed = false;
    this.renderer = new WebGLRenderer({ canvas, antialias: opts.antialias ?? true, powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: false }); const r = this.renderer; r.outputColorSpace = SRGBColorSpace; r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.setClearColor(0xd9dfd6, 1);
    this.onLost = e => { e.preventDefault(); this.lost = true; }; this.onBack = () => { this.lost = false; this.shadowDirty = true; for (const t of [this.maps?.tile, this.maps?.soft, this.maps?.over, this.baked?.tex]) if (t) t.needsUpdate = true; }; canvas.addEventListener('webglcontextlost', this.onLost); canvas.addEventListener('webglcontextrestored', this.onBack);
    this.thumbs = new Thumbs(r); this.fps = 60; this.ms = 16; this.time = 0; this.hour = null; this.clock = 10; this.quality = opts.quality || 'auto'; this.tier = 'high'; this.scalePr = 1; this.gov = new Governor(); this.calls = this.tris = 0; this.signsOn = true;
    this.setGame(game); this.setQuality(this.quality); this.resize();
  }
  setGame(game) {
    const keepHour = this.clock; this.clearGame(); this.game = game; const w = this.world = game.world, st = game.state || {}; this.scene = new Scene(); this.U = createUniforms(); this.overlay = 'none'; this.underground = false; this.overK = this.underK = 0; this.clock = keepHour;
    this.maps = new TileMaps(w, this.U); this.terrain = new Terrain(w, this.U, this.scene); this.U.uEra.value = this.year; this.net = new Networks(w, this.U, this.scene, this.terrain); this.buildings = new Buildings(w, this.U, this.scene, st.startYear ?? st.year ?? 2000); this.baked = new Baked(w, this.U, this.buildings); this.halos = new Halos(this.U, this.scene); this.blobs = new Blobs(this.U, this.scene); this.flora = new Flora(w, this.U, this.scene); this.movers = new Movers(this.U, this.scene); this.particles = new Particles(this.U, this.scene); this.sky = new Sky(this.scene, this.U, w.size);
    if (this.rig) { this.rig.heightAt = (x, z) => this.groundY(x, z); this.rig.reset(w.size); } else this.rig = new Rig(w.size, (x, z) => this.groundY(x, z)); this.rig.calm = this.calm;
    this.traffic = new Traffic(w, this.net, this.movers, this.buildings); this.events = new Events(this); this.cursor = new Cursor(this); this.signs = new Signs(this); this.icons = new Icons(this); this.signs.on = this.signsOn;
    this.buildings.onDust = (it, k) => { if (!this.inSetup) this.events.dust(it, k); }; this.traffic.onWake = (x, y, z, k) => this.particles.spawn(x, y + .01, z, 0, .02, 0, 1.6, .06, k === 'cargo' ? .5 : .26, .92, .97, .97, .4, 0, 0, 0);
    this.frameTown(); this.season(1); this.applyTier(); this.shadowDirty = true; this.pend = { tiles: null, net: false, scan: false, haz: false }; this.shore = Uint8Array.from({ length: w.size * w.size }, (_, i) => this.shoreKey(i)); this.off = []; const on = (e, f) => { const u = game.on?.(e, f); if (u) this.off.push(u); };
    const all = { x0: 0, y0: 0, x1: w.size - 1, y1: w.size - 1 }, grow = (a, b) => a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : { ...b };
    on('tiles', r => { this.pend.tiles = grow(this.pend.tiles, r?.x0 === undefined ? all : r); }); on('terrain', r => { r = r?.x0 === undefined ? all : r; this.pend.terrain = grow(this.pend.terrain, r); this.pend.tiles = grow(this.pend.tiles, r); });
    on('building', ({ op, b }) => { if (!b) return; if (op === 'add') this.buildings.add(b, !game.state?.editor && !(game.state?.speed === 3 && this.buildings.growing.size > 80)); else if (op === 'remove') this.buildings.remove(b.id, true); else this.buildings.change(b); this.pend.tiles = grow(this.pend.tiles, { x0: b.x, y0: b.y, x1: b.x + (b.w || 1) - 1, y1: b.y + (b.h || 1) - 1 }); if (op !== 'change') { this.pend.scan = true; this.net.underDirty = true; } this.shadowDirty = true; });
    on('fields', () => { this.pend.fields = true; }); on('day', () => { if (this.overlay !== 'none') this.pend.fields = true; }); on('signs', () => { this.signs.sync(); }); on('disaster', ({ phase, d }) => { if (!d) return; phase === 'start' ? this.events.start(d) : phase === 'end' ? this.events.end(d) : this.events.move(d); }); on('dispatch', () => this.events.syncUnits()); on('month', () => { this.eraCheck(); if (this.overlay !== 'none') this.pend.fields = true; }); on('weather', () => {});
  }
  shoreKey(i) { const w = this.world; return w.water[i] * 2 + (w.net[i] || w.bld[i] ? 1 : 0); }
  get year() { return this.game?.state?.year ?? 2000; }
  // start on the built area when there is one, otherwise on dry land near the middle
  frameTown() { const w = this.world, n = w.size; let x = 0, y = 0, c = 0; if (w.buildings.size > 5) for (const b of w.buildings.values()) { x += b.x; y += b.y; c++; } else for (let j = n >> 3; j < n - (n >> 3); j += 2) for (let i = n >> 3; i < n - (n >> 3); i += 2) if (!w.water[j * n + i]) { x += i; y += j; c++; } if (c) this.rig.focus(x / c + .5, y / c + .5, { animate: false, dist: Math.max(30, n * .48) }); }
  eraCheck() { const e = this.year < 1925 ? 0 : this.year < 1935 ? 1 : this.year < 1945 ? 2 : 3; this.U.uEra.value = this.year; if (this.eraKey !== undefined && e !== this.eraKey) this.net.rebuildAll(); this.eraKey = e; }
  groundY(x, z) { const w = this.world; return Math.max(w.elevation(x, z), w.seaLevel * HS - .09); }
  season(dt) { const s = this.game.state || {}, m = (s.month ?? 5) + (s.day ?? 1) / 30, U = this.U, k = 1 - Math.exp(-dt * .8), wx = s.weather || {}, hump = (c, w) => { let d = Math.abs(m - c); d = Math.min(d, 12 - d); return Math.max(0, 1 - d / w); }, to = (u, v) => { U[u].value += (v - U[u].value) * k; }; to('uAutumn', Math.min(1, hump(10.4, 1.9) * 1.6)); to('uBare', Math.min(1, hump(.9, 2.0) * 1.5)); to('uDry', .12 + .62 * Math.min(1, hump(7.2, 2.8) * 1.4) + (wx.wetness !== undefined ? (.5 - wx.wetness) * .4 : 0)); const cold = wx.type === 'snow'; U.uSnow.value += ((cold ? 1 : 0) - U.uSnow.value) * (1 - Math.exp(-dt * (cold ? .16 : .09))); if (U.uSnow.value < .004) U.uSnow.value = 0; }
  // ---------------------------------------------------------------- frame
  applyPending() {
    const P = this.pend, w = this.world; if (P.terrain) { const r = P.terrain; P.terrain = null; this.U.uSea.value = w.seaLevel * HS - .09; this.terrain.mark(r.x0, r.y0, r.x1, r.y1); this.net.update(r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1, true); this.flora.update(r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1, true); this.buildings.reseat(r.x0, r.y0, r.x1, r.y1); this.cursor.stale = true; this.sceneMoved = true; for (const [i, id] of this.events.rub) { this.movers.put(id); this.events.rub.delete(i); } }
    if (P.tiles) { const r = P.tiles; P.tiles = null; this.maps.refresh(r.x0, r.y0, r.x1, r.y1); this.baked.refresh(r.x0, r.y0, r.x1, r.y1); if (this.net.update(r.x0, r.y0, r.x1, r.y1)) { P.scan = true; this.buildings.reseat(r.x0, r.y0, r.x1, r.y1); this.shadowDirty = true; } this.flora.update(r.x0, r.y0, r.x1, r.y1); const h = this.events.haz, f0 = h[HAZ.FLOOD].length ? h[HAZ.FLOOD].join() : ''; this.events.scan(); const f1 = h[HAZ.FLOOD].length ? h[HAZ.FLOOD].join() : ''; if (f0 !== f1) this.terrain.waterDirty = true; const near = (x, y) => { for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (w.inb(x + a, y + b) && w.water[(y + b) * w.size + x + a]) return true; return this.shoreWas; }; this.shoreWas = false; this.buildings.refresh(r.x0, r.y0, r.x1, r.y1); for (let y = Math.max(0, r.y0); y <= Math.min(w.size - 1, r.y1); y++) for (let x = Math.max(0, r.x0); x <= Math.min(w.size - 1, r.x1); x++) { const i = y * w.size + x, k = this.shoreKey(i); if (this.shore[i] !== k) { this.shoreWas = (this.shore[i] ^ k) > 1; this.shore[i] = k; if (near(x, y)) this.terrain.mark(x, y, x, y); } } if (this.overlay !== 'none') P.fields = true; }
    if (P.fields) { P.fields = false; this.baked.dark = this.baked.blackout(); this.maps.refresh(); this.baked.refresh(); this.maps.paint(); if (this.underground) this.net.underDirty = true; } if (P.scan) { P.scan = false; this.traffic.scan(); } if (this.terrain.flush(4)) { this.shadowDirty = true; } if (this.net.flush(3)) this.shadowDirty = true; this.baked.flush(4); this.halos.sync(this.net);
  }
  update(dtMs) {
    if (this.lost || this.disposed) return; dtMs = Math.max(0, Math.min(250, dtMs || 16)); const dt = Math.min(.1, dtMs / 1000), U = this.U, s = this.game.state || {}; this.time += dt; U.uTime.value = this.time % 3600; this.measure(dtMs); this.applyPending();
    if (this.hour === null) this.clock = (this.clock + dt * 24 / DAY_LENGTH * (this.clock > 20.5 || this.clock < 5 ? 1.9 : .85)) % 24; else { let d = ((this.hour - this.clock + 36) % 24) - 12; this.clock = (this.clock + d * (1 - Math.exp(-dt * 3)) + 24) % 24; }
    const inData = this.overlay !== 'none', e = 1 - Math.exp(-dt * 9); this.overK += ((inData ? 1 : 0) - this.overK) * e; this.underK += ((this.underground ? 1 : 0) - this.underK) * e; if (Math.abs(this.overK - (inData ? 1 : 0)) < .003) this.overK = inData ? 1 : 0; if (Math.abs(this.underK - (this.underground ? 1 : 0)) < .003) this.underK = this.underground ? 1 : 0; U.uOver.value = this.overK; U.uUnder.value = this.underK;
    const moved = this.rig.update(dt); this.sky.hour = inData || this.underground ? 12 : this.clock; this.season(dt); this.sky.update(dt, this.rig.cam, this.rig, inData || this.underground ? { type: 'clear', wind: .2 } : s.weather, this.calm);
    U.uGrid.value += ((this.cursor.mesh.visible || this.underground ? 1 : 0) - U.uGrid.value) * e; const under = this.underK > .5, T = TIERS[this.tier], hideCity = under || inData; const act = this.buildings.update(dt, s.speed || 0); this.buildings.mesh.visible = !under; this.net.cull(this.rig.cam); const fl = this.flora.frame(this.rig.cam); if (under || inData && this.overK > .9) this.flora.setVisible(false); else if (this.floraOff) this.flora.setVisible(true); this.floraOff = under || inData && this.overK > .9;
    const st = { speed: s.speed ?? 1, year: this.year, wind: s.weather?.wind ?? .3, rain: this.sky.wx.rain, night: this.sky.night || 0, hide: under || inData }; this.traffic.update(dt, this.rig, st); this.events.update(dt, st); this.particles.k = T.parts; const wd = this.calm ? .05 : .06 + .5 * st.wind; this.particles.update(dt, wd, wd * .35); this.signs.update(under); this.icons.update(dt, under || inData); this.blobs.update(this.movers, hideCity); this.halos.update(hideCity, Math.min(1, this.sky.wx.fog + this.sky.wx.rain * .6), 2 * Math.tan(this.rig.cam.fov * Math.PI / 360) / this.h); this.net.roadMat.visible = this.underK < .97;
    // the shadow map is a cache: redrawn when the town, the sun or the framed area change. Vehicles stand on soft patches and only cast real shadows close up at high quality.
    const sh = !hideCity; this.sky.sun.castShadow = sh; if (sh) {
      const live = this.rig.dist < T.live, k = this.sky.fitShadow(this.rig, T.shadow); this.movers.mesh.castShadow = live || this.events.actors.size > 0; this.shT = (this.shT || 0) + dt; if (act || fl) this.shadowDirty = true;
      const wait = k !== this.shKey ? 0 : this.shadowDirty ? (this.tier === 'low' ? .5 : .12) : live || this.events.actors.size ? .06 : Infinity; if (this.shT >= wait) { this.shKey = k; this.shT = 0; this.shadowDirty = false; this.renderer.shadowMap.needsUpdate = true; } }
    this.moved = moved; this.render();
  }
  render() { const r = this.renderer; r.info.reset(); r.render(this.scene, this.rig.cam); this.calls = r.info.render.calls; this.tris = r.info.render.triangles; }
  // ---------------------------------------------------------------- quality
  measure(ms) { if (ms <= 0) return; this.ms += (ms - this.ms) * .06; this.fps = 1000 / this.ms; if (this.quality !== 'auto' || document.hidden || !this.gov.sample(ms)) return; const [t, k] = this.gov.level; this.scalePr = k; if (t !== this.tier) this.setTier(t); this.resize(); }
  setQuality(q) { this.quality = TIERS[q] ? q : 'auto'; this.scalePr = 1; if (this.quality === 'auto') { const m = Math.min(screen.width, screen.height) < 820 && matchMedia('(pointer: coarse)').matches; this.gov.reset(m ? 1 : 0); this.setTier(this.gov.level[0]); } else this.setTier(this.quality); this.resize(); }
  setTier(t) { this.tier = t; this.applyTier(); }
  applyTier() { const T = TIERS[this.tier]; if (!this.sky) return; const s = this.sky.sun.shadow; if (T.shadow && s.mapSize.x !== T.shadow) { s.mapSize.set(T.shadow, T.shadow); s.map?.dispose(); s.map = null; } this.sky.density = T.rain; this.flora.setDensity(T.trees); this.flora.setLod(...T.flora); this.buildings.setLod(...T.lod); this.net.fineAt = T.fine; this.traffic.cap = T.cars; this.traffic.peopleCap = T.people; this.shadowDirty = true; }
  resize() { const c = this.canvas, w = Math.max(1, c.clientWidth || c.parentElement?.clientWidth || innerWidth), h = Math.max(1, c.clientHeight || c.parentElement?.clientHeight || innerHeight), pr = Math.min(TIERS[this.tier].pr, window.devicePixelRatio || 1) * this.scalePr; if (w !== this.w || h !== this.h || pr !== this.pr) { this.w = w; this.h = h; this.pr = pr; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.rig.resize(w, h); } }
  setReducedMotion(v) { this.calm = !!v; this.rig.calm = this.calm; }
  setSignsVisible(v) { this.signsOn = this.signs.on = v !== false; }
  setTimeOfDay(h) { this.hour = h === null || h === undefined || !Number.isFinite(+h) ? null : (+h % 24 + 24) % 24; }
  // ---------------------------------------------------------------- picking and camera
  ray(cx, cy) { const r = this.canvas.getBoundingClientRect(), c = this.rig.cam; _o.setFromMatrixPosition(c.matrixWorld); _d.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2, .5).unproject(c).sub(_o).normalize(); return [_o, _d]; }
  cast(o, d, solid) {
    const w = this.world, n = w.size, sea = w.seaLevel * HS - .09, top = 11.5; let t = 0; const lim = solid ? 24 * HS + 7.5 : 24 * HS + 1; if (o.y > lim && d.y < 0) t = (lim - o.y) / d.y; const H = (x, z) => { const ix = x | 0, iz = z | 0, i = iz * n + ix; let h = w.elevation(x, z); if (w.water[i] === 1 && h < sea) h = sea; if (this.net.axis[i]) h = Math.max(h, this.net.surfaceY(x, z)); if (solid) h = Math.max(h, this.buildings.heightAt(ix, iz)); return h; }; let hit = null, prev = t; for (let k = 0; k < 4000; k++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < -1.8) break; if (x >= 0 && z >= 0 && x < n && z < n) { const h = H(x, z); if (y <= h) { let a = prev, b = t; for (let q = 0; q < 14; q++) { const m = (a + b) / 2, X = o.x + d.x * m, Z = o.z + d.z * m, inside = X >= 0 && Z >= 0 && X < n && Z < n; if (inside && o.y + d.y * m <= H(X, Z)) b = m; else a = m; } hit = { x: o.x + d.x * b, z: o.z + d.z * b, y: o.y + d.y * b }; break; } prev = t; t += Math.max(.045, Math.min(.45, (y - h) * .35)); } else { prev = t; t += .25; if (d.y >= 0 && t > 600) break; } } return hit;
  }
  pick(cx, cy) { const [o, d] = this.ray(cx, cy), solid = !this.underground && this.overlay === 'none' && (!this.cursor.data || this.cursor.data.tool === 'query' || !this.cursor.data.tool), h = this.cast(o, d, solid), n = this.world.size; return h ? { x: Math.max(0, Math.min(n - 1, h.x | 0)), y: Math.max(0, Math.min(n - 1, h.z | 0)) } : null; }
  // ground quad seen by the four screen corners (clamped to the map), clockwise from top-left
  getViewQuad() { const n = this.world.size, r = this.canvas.getBoundingClientRect(), out = []; for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const [o, d] = this.ray(r.left + x * r.width, r.top + y * r.height), t = d.y < -.02 ? (this.rig.ty - o.y) / d.y : 400; out.push({ x: Math.max(0, Math.min(n, o.x + d.x * t)), y: Math.max(0, Math.min(n, o.z + d.z * t)) }); } return out; }
  worldToScreen(x, y, h = 0) { const r = this.canvas.getBoundingClientRect(); _d.set(x, this.groundY(x, y) + h, y).project(this.rig.cam); return { x: r.left + (_d.x + 1) / 2 * r.width, y: r.top + (1 - _d.y) / 2 * r.height, visible: _d.z < 1 }; }
  setCursor(c) { this.cursor.set(c || null); const b = c && c.tool === 'query' && c.tiles?.[0] ? this.world.buildingAt(c.tiles[0].x, c.tiles[0].y) : null; this.buildings.select(b ? b.id : null); }
  setOverlay(id) { this.overlay = OVERLAYS[id] ? id : 'none'; if (this.overlay !== 'none') this.maps.setOverlay(this.overlay); else this.maps.overlay = 'none'; this.shadowDirty = true; }
  setUnderground(v) { v = !!v; if (v === this.underground) return; this.underground = v; this.net.setUnder(v); this.cursor.stale = true; this.shadowDirty = true; }
  focus(x, y, o = {}) { this.rig.focus(x, y, { ...o, animate: o.animate !== false && !this.calm }); }
  pan(dx, dy) { this.rig.pan(dx, dy); }
  zoomBy(f, cx, cy) { const r = this.canvas.getBoundingClientRect(); this.rig.zoomBy(f, cx === undefined ? undefined : cx - r.left, cy === undefined ? undefined : cy - r.top); }
  rotateBy(a) { this.rig.rotateBy(a); } tiltBy(a) { this.rig.tiltBy(a); } rotateStep(s) { this.rig.rotateStep(s); }
  screenshot() { const c = this.cursor.mesh.visible, g = this.cursor.ghost.visible, q = this.cursor.ring.visible; this.cursor.mesh.visible = this.cursor.ghost.visible = this.cursor.ring.visible = false; const gr = this.U.uGrid.value; this.U.uGrid.value = 0; this.render(); const u = this.canvas.toDataURL('image/png'); this.U.uGrid.value = gr; this.cursor.mesh.visible = c; this.cursor.ghost.visible = g; this.cursor.ring.visible = q; this.render(); return u; }
  stats() { return { fps: Math.round(this.fps), drawCalls: this.calls, triangles: this.tris, quality: this.tier, pixelRatio: +(this.pr || 1).toFixed(2), buildings: this.buildings.items.size, geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures, cars: this.traffic.cars.length, people: this.traffic.peds.length, particles: this.particles.n }; }
  thumbnail(type, o) { if (this.lost) return null; const e = this.year; return this.thumbs.get(type, { era: e < 1935 ? 0 : e < 1982 ? 1 : e < 2035 ? 2 : 3, ...o }); }
  clearGame() { this.off?.forEach(f => f()); this.off = []; if (!this.scene) return; for (const k of ['icons', 'signs', 'cursor', 'events', 'particles', 'movers', 'flora', 'blobs', 'halos', 'baked', 'buildings', 'net', 'terrain', 'sky', 'maps']) this[k]?.dispose(); this.U.tNoise.value.dispose(); this.eraKey = undefined; this.shKey = null; this.scene.clear(); this.scene = null; this.renderer.renderLists.dispose(); }
  dispose() { if (this.disposed) return; this.disposed = true; this.canvas.removeEventListener('webglcontextlost', this.onLost); this.canvas.removeEventListener('webglcontextrestored', this.onBack); this.thumbs.dispose(); this.clearGame(); this.renderer.dispose(); }
}
const _o = new Vector3(), _d = new Vector3();
