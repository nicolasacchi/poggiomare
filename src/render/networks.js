// Roads, highways, rail, tram, bike lanes: one draped quad per tile, the whole drawing (kerbs, markings, crossings,
// junction fillets) is a signed-distance shader. Bridges, pylons, cables, lamps, portals are real geometry.
import { BufferGeometry, BufferAttribute, Mesh, Group, Sphere, MeshBasicMaterial } from 'three';
import { HEIGHT_SCALE as HS, NET, UNDER, DIRS, WATER } from '../core/constants.js';
import { patched, cityMaterial } from './materials.js';
import { Builder, M, W, blankGeometry, groundAt } from './builder.js';
import { P } from './palette.js';
import { CHUNK } from './terrain.js';
import { neighborMask, spanAt, isTunnelMouth } from '../core/networks.js';
import { live } from './panes.js';
import { Grid, Queue, NOW } from './chunks.js';
import { lampSpots, inTown } from './lamps.js';

const ROADISH = NET.ROAD | NET.RAMP, br_ = v => v & NET.BRIDGE;
const LONG = 26, STAY = 16; // longest crossing with two pylons, and the length of one bridge of a row
export const cnt = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1);

const ROAD_FRAG = /* glsl */`
  int rm=int(vN0.x+.5),hm=int(vN0.y+.5),lm=int(vN0.z+.5),tm=int(vN0.w+.5),bm=int(vN1.x+.5),fl=int(vN1.y+.5); float urban=vN1.z;
  vec2 p=vUvT; vec2 aw=fwidth(p)*1.1; float a=max(max(aw.x,aw.y),.004); float far=smoothstep(.05,.20,a);
  vec3 col=vec3(0.); float al=0.; vec3 emi=vec3(0.); vec4 n1=texture2D(tNoise,wN.xz*.7), n2=texture2D(tNoise,wN.xz*.13);
  float grain=.9+.2*n1.b;
  bool ramp=(fl&4)!=0, bridge=(fl&1)!=0;
  if(rm+hm+lm+tm+bm>0){
  if(hm>0){ // motorway
    vec3 q=arms(p,hm); float d=q.x; int n=pc(hm); float m=1.-smoothstep(.475-a,.475+a,d); vec3 c=lin(vec3(.335,.335,.355))*grain;
    float line=(1.-smoothstep(.008,.008+a,abs(d-.425))); if(n<3){ line=max(line,(1.-smoothstep(.007,.007+a,abs(d-.24)))*step(.5,fract(q.y*3.))); c=mix(c,lin(vec3(.72,.70,.62)),1.-smoothstep(.028,.028+a,d)); }
    c=mix(c,vec3(.80),line*(1.-far*.7)); col=mix(col,c,m); al=max(al,m); }
  if(rm>0){
    vec3 q=arms(p,rm); float d=q.x, s=q.y; int n=pc(rm); float hw=.29, sw=.44; if(ramp) hw=.36;
    vec3 pave=lin(vec3(.83,.76,.64))*(.92+.12*n1.b); vec2 g=abs(fract(p*10.)-.5); pave*=1.-.14*(1.-far)*smoothstep(.42,.48,max(g.x,g.y)); if(uEra<1925.) pave=mix(pave,lin(vec3(.72,.62,.46)),.5);
    float m=1.-smoothstep(sw-a,sw+a,d); if(hm==0){ col=mix(col,pave,m); al=max(al,m); }
    vec3 as; if(uEra<1925.){ vec2 cb=p*vec2(17.,17.); cb.x+=.5*mod(floor(cb.y),2.); vec2 cg=abs(fract(cb)-.5); as=lin(vec3(.60,.55,.48))*(.8+.35*mix(h21(floor(cb)+floor(wN.xz)*17.),.5,far))*(1.-.35*(1.-far)*smoothstep(.36,.48,max(cg.x,cg.y))); } else { as=lin(vec3(.40,.40,.42))*grain*(.93+.14*n2.g); }
    float r=1.-smoothstep(hw-a,hw+a,d); float kerb=(1.-smoothstep(.014,.014+a,abs(d-hw-.012)))*(1.-far);
    if(hm>0&&!ramp){ r*=smoothstep(.470,.476,arms(p,hm).x); kerb=0.; }
    col=mix(col,vec3(.62,.60,.54),kerb*(hm>0?0.:1.)); col=mix(col,as,r); al=max(al,r);
    if(uEra>=1925.&&!ramp&&hm==0&&far<1.){ float fade=1.-far; vec3 wh=vec3(.82,.81,.76);
      if(n<3&&tm==0&&lm==0) col=mix(col,wh,(1.-smoothstep(.009,.009+a,d))*step(.45,fract(s*4.+.2))*fade);
      if(n>=3&&tm==0){ vec2 c=abs(p-.5); float k=max(c.x,c.y), o=min(c.x,c.y); bool on=armOn(p,rm); if(on&&o<hw-.02){ float zb=bandAA2(k,.375,.455,a)*mix(step(.42,fract(o*2.*5.5+.25)),.58,smoothstep(.018,.040,a)); col=mix(col,wh,zb*fade); } } }
    if(ramp){ float ch=step(.5,fract((p.x+p.y)*5.)); col=mix(col,vec3(.85,.72,.25),ch*(1.-smoothstep(.02,.02+a,abs(d-hw+.03)))*(1.-far)); }
  }
  if(bm>0){ vec3 q=arms(p,bm); float d=q.x; vec3 bk=lin(vec3(.70,.50,.36))*grain; /* rolled ochre earth: red with white dashes looked like a barrier across the park */ if(rm>0){ float m=bandAA2(d,.215,.285,a); col=mix(col,bk,m*.9); } else { float m=1.-smoothstep(.17-a,.17+a,d); col=mix(col,lin(vec3(.66,.66,.46)),m); al=max(al,m); m=1.-smoothstep(.13-a,.13+a,d); col=mix(col,bk,m); col=mix(col,lin(vec3(.86,.78,.64)),(1.-smoothstep(.005,.005+a,d))*step(.7,fract(q.y*3.))*.7*(1.-far)); } }
  if(tm>0){ vec3 q=arms(p,tm); float d=q.x; if(rm==0){ float m=1.-smoothstep(.26-a,.26+a,d); vec3 gr=mix(lin(vec3(.50,.62,.28)),lin(vec3(.62,.66,.34)),n1.g)*(.8+.3*n1.b); col=mix(col,gr,m); al=max(al,m); }
    float bed=1.-smoothstep(.15-a,.15+a,d); if(rm>0) col=mix(col,lin(vec3(.60,.55,.48))*grain,bed*.65); float rl=1.-smoothstep(.013,.013+a,abs(d-.085)); col=mix(col,lin(vec3(.80,.80,.82)),rl*mix(1.,.45,far)); }
  if(lm>0){ vec3 q=arms(p,lm); float d=q.x; bool x=rm>0||hm>0; if(!x){ float m=1.-smoothstep(.27+n1.b*.05-a,.27+n1.b*.05+a,d); vec3 bl=lin(vec3(.58,.51,.44))*(.62+.7*n1.b); col=mix(col,bl,m); al=max(al,m);
      float tie=step(.45,fract(q.y*9.))*(1.-smoothstep(.17-a*.5,.17+a*.5,d)); col=mix(col,lin(vec3(.40,.28,.20)),tie*(1.-far*.6)); }
    else { float m=1.-smoothstep(.16-a,.16+a,d); col=mix(col,lin(vec3(.36,.30,.26)),m*.8); float st=bandAA2(d,.33,.355,a); col=mix(col,vec3(.85),st*(1.-far)); }
    float rl=1.-smoothstep(.014,.014+a,abs(d-.10)); col=mix(col,lin(vec3(.74,.72,.70)),rl*mix(1.,.5,far)); }
  }
  if(al<.01) discard;
  if(uHaz>.5){ float hz=floor(texture2D(tTile,(floor(vW.xz)+.5)/uSize).g*255.+.5); if(hz==2.) col=mix(col,lin(vec3(.5,.44,.36))*grain,.7*step(.42,n1.g)); if(hz==7.) al*=.15; if(hz==4.) col*=.6; }
  col=mix(col,vec3(.84,.88,.94),uSnow*.55*smoothstep(.25,.7,n1.g+.15)); col*=1.-uWet*.32;
  vec4 bk=texture2D(tBake,vW.xz/uSize); col*=1.-bk.r*.55*(1.-uOver); emi+=col*(townLight(bk)+vec3(.10,.085,.07)*uNight); // shade of the houses, pools under the lamps
  if(uWet>.05){ vec3 V=normalize(cameraPosition-vW); col=mix(col,uSky*.6,uWet*.22*smoothstep(.45,.6,n2.r)); }
  if(uOver>.01){ vec4 o=texture2D(tOver,(floor(vW.xz)+.5)/uSize); vec3 pale=lin(vec3(.60,.57,.52)); col=mix(col,mix(pale,lin(o.rgb),o.a*.92),uOver*.92); emi*=1.-uOver; }
  al*=1.-uUnder*.85; emi+=col*uFlash;
  diffuseColor=vec4(col,al); totalEmissiveRadiance+=emi;
`;
const ROAD_PARS = /* glsl */`
varying vec2 vUvT; varying vec4 vN0; varying vec3 vN1;
int pc(int m){return (m&1)+((m>>1)&1)+((m>>2)&1)+((m>>3)&1);}
float bandAA2(float v,float a,float b,float w){return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v));}
float smin2(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
bool armOn(vec2 p,int m){vec2 c=p-.5; if(abs(c.x)>abs(c.y)) return c.x>0.?(m&2)!=0:(m&8)!=0; return c.y<0.?(m&1)!=0:(m&4)!=0;}
// distance to the network axis (x), running coordinate (y)
vec3 arms(vec2 p,int m){
  vec2 c=p-.5; int n=pc(m);
  if(n==2){ if(m==5) return vec3(abs(c.x),p.y,0.); if(m==10) return vec3(abs(c.y),p.x,0.);
    vec2 k=vec2((m&2)!=0?1.:0.,(m&4)!=0?1.:0.); vec2 q=p-k; return vec3(abs(length(q)-.5),atan(abs(q.y),abs(q.x))*.6366*.785,0.); }
  float r=length(c); if(n==0) return vec3(r*.8,p.x,0.);
  float d=9.; float s=max(abs(c.x),abs(c.y)); float ks=n>2?.10:.02;
  if((m&1)!=0) d=c.y<0.?abs(c.x):r; if((m&2)!=0){float e=c.x>0.?abs(c.y):r; d=smin2(d,e,ks);} if((m&4)!=0){float e=c.y>0.?abs(c.x):r; d=smin2(d,e,ks);} if((m&8)!=0){float e=c.x<0.?abs(c.y):r; d=smin2(d,e,ks);}
  return vec3(max(d,0.),s,0.);
}`;

export class Networks {
  constructor(world, U, scene, terrain, lazy = false) {
    this.world = world; this.U = U; this.terrain = terrain; this.group = new Group(); this.group.name = 'networks'; scene.add(this.group);
    this.roadMat = patched(U, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'road', {
      vPars: 'attribute vec4 aN0; attribute vec4 aN1; varying vec2 vUvT; varying vec4 vN0; varying vec3 vN1;', vMain: 'vUvT=uv; vN0=aN0; vN1=aN1.xyz;', fPars: ROAD_PARS, fMain: ROAD_FRAG });
    this.propMat = cityMaterial(U, 'LAND');
    this.grid = new Grid(world, CHUNK); this.nc = this.grid.nc; this.roads = []; this.props = []; this.fine = []; this.lamps = []; this.fineAt = 80; this.eye = null; // meshes are made where something stands
    this.q = new Queue(this.grid, c => this.chunkSteps(c), (c, o) => this.place(c, o)); this.q.drop = c => this.drop(c);
    this.under = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true })); this.under.renderOrder = 8; this.under.visible = false; this.group.add(live(this.under)); this.underDirty = true;
    const n = world.size; this.netCopy = new Uint16Array(n * n); this.deck = new Float32Array(n * n * 2); this.axis = new Uint8Array(n * n); this.townCopy = new Uint8Array(n * n); // axis: 0 none, 1 E-W, 2 N-S
    this.netCopy.set(world.net); for (let y = world.y0; y < world.y1; y++) for (let x = world.x0, i = y * n + x; x < world.x1; x++, i++) if (world.net[i] & NET.WIRE) this.townCopy[i] = inTown(world, x, y) ? 1 : 0; for (const c of this.known()) this.q.add(c); this.computeDecks(); if (!lazy) this.flush(Infinity);
  }
  get dirty() { return this.q.dirty; }
  known(b) { return this.grid.known(b); }
  chunkAt(i) { const n = this.world.size; return (i / n / CHUNK | 0) * this.nc + (i % n / CHUNK | 0); }
  // connection mask N1 E2 S4 W8
  mask(x, y, bit) {
    const w = this.world, v = w.net[y * w.size + x]; if (!(v & bit)) return 0; let m = neighborMask(w, x, y, bit);
    if (cnt(m) === 1) for (let d = 0; d < 4; d++) if (!w.inb(x + DIRS[d][0], y + DIRS[d][1]) && m & 1 << (d + 2) % 4) m |= 1 << d; // leaves the map
    return m;
  }
  masks(x, y) {
    const v = this.world.net[y * this.world.size + x], ramp = v & NET.RAMP;
    let road = this.mask(x, y, NET.ROAD), hw = this.mask(x, y, NET.HIGHWAY); if (ramp) road |= this.mask(x, y, NET.RAMP);
    return { road, hw, rail: this.mask(x, y, NET.RAIL), tram: this.mask(x, y, NET.TRAM), bike: this.mask(x, y, NET.BIKE), wire: this.mask(x, y, NET.WIRE), v };
  }
  // open side of a tunnel mouth
  mouthDir(x, y) { const w = this.world, s = spanAt(w, x, y), i = y * w.size + x; return s.tiles[0] === i && (s.tiles.length > 1 || w.minH(x, y) >= 0) ? (s.axis ? 0 : 3) : (s.axis ? 2 : 1); }
  /** Heights of the bridge decks that touch a piece of the map; returns the pieces of the picture where one has changed. A long crossing is one bridge, however many strips of land it runs over. */
  computeDecks(b = this.world) {
    const w = this.world, n = w.size, D = this.deck, A = this.axis, seen = new Set(), ch = new Set(), x0 = Math.max(w.x0, b.x0), y0 = Math.max(w.y0, b.y0), x1 = Math.min(w.x1, b.x1), y1 = Math.min(w.y1, b.y1);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * n + x; if (seen.has(i)) continue; const sp = w.net[i] & NET.BRIDGE ? spanAt(w, x, y) : null; if (!sp) { if (A[i]) { A[i] = 0; ch.add(this.chunkAt(i)); } continue; }
      const T = sp.tiles, ax = sp.axis ? 2 : 1, len = T.length, f0 = T[0], f1 = T[len - 1], X = f0 % n, Y = f0 / n | 0, X1 = f1 % n, Y1 = f1 / n | 0; let wl = -9;
      for (const j of T) { seen.add(j); wl = Math.max(wl, w.water[j] === WATER.FRESH ? w.elevation(j % n + .5, (j / n | 0) + .5) : w.water[j] ? w.seaLevel * HS : -9); }
      let h0 = ax === 1 ? w.elevation(X, Y + .5) : w.elevation(X + .5, Y), h1 = ax === 1 ? w.elevation(X1 + 1, Y1 + .5) : w.elevation(X1 + .5, Y1 + 1);
      if (sp.ends[0] < 0) h0 = Math.max(h0, wl + .35); if (sp.ends[1] < 0) h1 = Math.max(h1, wl + .35);
      const hump = len < 2 ? 0 : Math.min(.80, .16 + .03 * len * len / 3), f = t => Math.fround(h0 + (h1 - h0) * t + hump * Math.pow(Math.sin(Math.PI * t), .8));
      for (let k = 0; k < len; k++) { const j = T[k], p = f(k / len), q = f((k + 1) / len); if (A[j] !== ax || D[j * 2] !== p || D[j * 2 + 1] !== q) { A[j] = ax; D[j * 2] = p; D[j * 2 + 1] = q; ch.add(this.chunkAt(j)); } }
    } return ch;
  }
  // height of the travelled surface at any point
  surfaceY(px, py) { const w = this.world, x = Math.max(w.x0, Math.min(w.x1 - 1, px | 0)), y = Math.max(w.y0, Math.min(w.y1 - 1, py | 0)), i = y * w.size + x; if (this.axis[i]) { const t = this.axis[i] === 1 ? px - x : py - y; return this.deck[i * 2] * (1 - t) + this.deck[i * 2 + 1] * t; } return w.elevation(px, py); }
  buildChunk(ci) { this.q.build(ci); }
  *chunkSteps(ci) {
    const w = this.world, n = w.size, C = this.grid.rect(ci), pos = [], nor = [], uv = [], N0 = [], N1 = [], idx = [], b = new Builder(0), s = new Builder(0), glow = []; // b = small street furniture, s = large structures seen from afar
    let q = 0; const era = this.U.uEra.value;
    for (let y = C.y0; y < C.y1; y++) { yield; for (let x = C.x0; x < C.x1; x++) {
      const i = y * n + x, v = w.net[i]; if (!v) continue; const m = this.masks(x, y);
      const mouth = v & NET.TUNNEL && isTunnelMouth(w, x, y);
      if (mouth) { const o = this.mouthDir(x, y); for (const k of ['road', 'hw', 'rail', 'tram', 'bike']) if (m[k]) m[k] = 1 << o; }
      if (v & ~NET.WIRE && (!(v & NET.TUNNEL) || mouth)) {
        const br = this.axis[i], c = w.corners(x, y); let h, normal;
        if (br) { const a = this.deck[i * 2], e = this.deck[i * 2 + 1]; h = br === 1 ? [a, a, e, e] : [a, e, e, a]; const k = -(e - a), l = Math.hypot(k, 1); normal = br === 1 ? [k / l, 1 / l, 0] : [0, 1 / l, k / l]; }
        else { h = [c[0] * HS, c[3] * HS, c[2] * HS, c[1] * HS]; const nx = -((c[1] + c[2]) - (c[0] + c[3])) * HS / 2, nz = -((c[3] + c[2]) - (c[0] + c[1])) * HS / 2, l = Math.hypot(nx, 1, nz); normal = [nx / l, 1 / l, nz / l]; }
        const o = .012; pos.push(x, h[0] + o, y, x, h[1] + o, y + 1, x + 1, h[2] + o, y + 1, x + 1, h[3] + o, y); uv.push(0, 0, 0, 1, 1, 1, 1, 0);
        const lone = (bit, k) => v & bit && !k && !mouth ? (br === 1 ? 10 : 5) : k; // isolated tile still shows a stub
        const f = (br ? 1 : 0) | (v & NET.RAMP ? 4 : 0); for (let k = 0; k < 4; k++) { nor.push(...normal); N0.push(lone(ROADISH, m.road), lone(NET.HIGHWAY, m.hw), lone(NET.RAIL, m.rail), lone(NET.TRAM, m.tram)); N1.push(lone(NET.BIKE, m.bike), f, 0, 0); }
        if (!br && Math.abs(c[0] - c[2]) > Math.abs(c[1] - c[3])) idx.push(q, q + 1, q + 3, q + 1, q + 2, q + 3); else idx.push(q, q + 1, q + 2, q, q + 2, q + 3); q += 4;
      }
      this.tileProps(b, s, x, y, i, v, m, era, glow); if (br_(v)) yield;
    } }
    yield; if (!q && !s.i.length && !b.i.length) return null;
    const above = (X, Y, Z) => { const d = this.surfaceY(X, Z); return Y > d - .05 ? Y - d : Y - groundAt(w, X, Z); }, props = yield* s.geometrySteps(above); yield; const fine = yield* b.geometrySteps(above); yield;
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('aN0', new BufferAttribute(new Uint8Array(N0), 4)); g.setAttribute('aN1', new BufferAttribute(new Uint8Array(N1), 4)); g.setIndex(new BufferAttribute(new Uint32Array(idx), 1)); if (q) g.computeBoundingSphere(); else g.boundingSphere = new Sphere();
    return { road: g, props, fine, glow, drop() { g.dispose(); props.dispose(); fine.dispose(); } };
  }
  /** Shows a finished piece; null: nothing stands there. */
  place(c, o) {
    if (!this.roads[c]) { if (!o) return; const make = (mat, order, cast) => { const m = new Mesh(blankGeometry(), mat); m.renderOrder = order; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = m.visible = false; this.group.add(m); return m; }; this.roads[c] = make(this.roadMat, 1, false); this.props[c] = make(this.propMat, -1, true); this.fine[c] = make(this.propMat, -1, true); }
    for (const [L, k] of [[this.roads, 'road'], [this.props, 'props'], [this.fine, 'fine']]) { L[c].geometry.dispose(); L[c].geometry = o ? o[k] : blankGeometry(); L[c].userData.full = !!o && o[k].index.count > 0; } this.lamps[c] = o ? o.glow : []; this.glowDirty = true; this.show(c);
  }
  drop(c) { if (!this.roads[c]) return; for (const L of [this.roads, this.props, this.fine]) { L[c].geometry.dispose(); this.group.remove(L[c]); delete L[c]; } delete this.lamps[c]; this.glowDirty = true; }
  /** The card has lost everything: see terrain.js. */
  renew() { for (const L of [this.roads, this.props, this.fine]) L.forEach(m => { m.geometry = blankGeometry(); m.visible = false; m.userData.full = false; }); this.rebuildAll(); this.underDirty = true; }
  tileProps(b, S, x, y, i, v, m, era, glow) {
    const w = this.world, n = w.size, br = this.axis[i], cx = x + .5, cy = y + .5, gy = (a, c) => this.surfaceY(Math.min(x + .9999, x + a), Math.min(y + .9999, y + c)), old = era < 1935;
    if (br) this.bridge(S, x, y, i, br, v, era);
    const tun = v & NET.TUNNEL;
    if (tun && isTunnelMouth(w, x, y)) { // portal set into the hillside, facing the open road
      const s = spanAt(w, x, y), sides = s.tiles.length === 1 ? (s.axis ? [0, 2] : [3, 1]) : [this.mouthDir(x, y)];
      for (const d of sides) {
        const ex = cx + DIRS[d][0] * .12, ey = cy + DIRS[d][1] * .12, h = w.elevation(ex, ey), rot = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][d], hw = v & NET.HIGHWAY ? .47 : .34, dp = .66, st = P.stone;
        S.push(ex, h, ey, rot); S.box(-hw - .06, -.4, -dp / 2, .12, .92, dp, st, { mat: M.STONE }).box(hw + .06, -.4, -dp / 2, .12, .92, dp, st, { mat: M.STONE }).box(0, .44, -dp / 2, hw * 2, .10, dp, st, { mat: M.STONE }).box(0, .52, -dp / 2, hw * 2 + .32, .045, dp + .06, P.trim);
        S.quad([-hw, -.3, -.05], [hw, -.3, -.05], [hw, .45, -.05], [-hw, .45, -.05], 0x120f0c); S.box(0, .565, -.03, .26, .10, .05, P.trim).box(0, .59, -.003, .16, .05, .01, P.gold);
        for (const q of [-1, 1]) S.box(q * (hw + .06), .36, .02, .06, .07, .04, 0xffdf9a, { mat: M.LAMP }).beam([q * (hw + .05), .5, 0], [q * (hw + .22), .0, .0], .04, st, { mat: M.STONE });
        S.pop(); } }
    // power line: lattice towers in the open country, slim street poles where people live
    if (v & NET.WIRE) {
      const N = this.wireNode(x, y, m.wire), steel = old ? P.woodD : P.steel; if (N.pole) N.town ? this.streetPole(b, N, old) : this.pylon(b, N, old, steel, w.water[i]);
      for (let d = 0; d < 4; d++) if (m.wire & 1 << d) { const a = x + DIRS[d][0], c = y + DIRS[d][1]; if (!w.inb(a, c)) continue; const Q = this.wireNode(a, c, this.mask(a, c, NET.WIRE)), sag = N.pole && Q.pole ? .05 : .012, r = N.town ? .0042 : .0058; // half of each cable, meeting its twin at the shared edge
        for (let k = 0; k < 3; k++) { const A = N.pts[k], C = Q.pts[k], my = (A[1] + C[1]) / 2 - sag, E = [(A[0] + C[0]) / 2, my, (A[2] + C[2]) / 2], T = [(A[0] * 3 + C[0]) / 4, (A[1] + my) / 2 - sag * .35, (A[2] * 3 + C[2]) / 4]; b.beam(A, T, r, 0x2c2c30).beam(T, E, r, 0x2c2c30); } }
    }
    if (tun) return;
    for (const [k, l] of lampSpots(w, x, y).entries()) { const X = x + l.x, Z = y + l.y, g = gy(l.x, l.y), hx = x + l.hx, hz = y + l.hy;
      if (l.hw) { if (!k) b.box(X, g, Z, .025, .62, .025, 0x7d878c); b.beam([X, g + .62, Z], [hx, g + .62, hz], .010, 0x7d878c).box(hx, g + .60, hz, .07, .018, .07, 0xffe6b8, { mat: M.LAMP }); glow.push(hx, g + .59, hz); }
      else if (old) { b.box(X, g, Z, .042, .05, .042, 0x34463f).box(X, g + .05, Z, .022, .27, .022, 0x34463f).box(X, g + .32, Z, .052, .07, .052, 0xffe2a0, { mat: M.LAMP }).box(X, g + .39, Z, .07, .018, .07, 0x34463f); glow.push(X, g + .355, Z); }
      else { const ex = X + l.sx * .085, ez = Z + l.sy * .085; b.box(X, g, Z, .018, .42, .018, 0x4b5358).beam([X, g + .42, Z], [ex, g + .455, ez], .008, 0x4b5358).box(ex, g + .442, ez, .055, .015, .055, 0xffe0a0, { mat: M.LAMP }); glow.push(ex, g + .435, ez); } }
    if (v & NET.HIGHWAY && !br && (m.hw === 5 || m.hw === 10)) { const ns = m.hw === 5; for (const s of [.015, .985]) { const A = ns ? [s, 0] : [0, s], B = ns ? [s, 1] : [1, s]; b.beam([x + A[0], gy(A[0], A[1]) + .09, y + A[1]], [x + B[0], gy(B[0], B[1]) + .09, y + B[1]], .013, 0xb9c0c2); for (const t of [.25, .75]) { const u = ns ? s : t, z = ns ? t : s; b.box(x + u, gy(u, z), y + z, .02, .09, .02, 0x8b9396); } } }
    // level crossing barriers
    if (v & NET.RAIL && v & (NET.ROAD | NET.HIGHWAY)) { const railNS = m.rail & 5 && !(m.rail & 10); for (const s of [-1, 1]) { const u = railNS ? .5 + s * .30 : .5 - s * .36, z = railNS ? .5 + s * .36 : .5 + s * .30, g = gy(u, z), X = x + u, Z = y + z; b.box(X, g, Z, .03, .24, .03, P.white).box(X, g + .2, Z, .06, .06, .06, 0xe23b2a, { mat: M.BEACON }).beam([X, g + .13, Z], railNS ? [X, g + .24, Z - s * .34] : [X + s * .34, g + .24, Z], .010, 0xd8432f); } }
    // tram poles and contact wire
    if (v & NET.TRAM) { const ns = !!(m.tram & 5), g = gy(.5, .5); if (!((x + y) % 2)) { const e = ns ? [.30, 0] : [0, .30]; b.box(cx + e[0], g, cy + e[1], .02, .56, .02, 0x3f544c).beam([cx + e[0], g + .55, cy + e[1]], [cx, g + .55, cy], .007, 0x3f544c); } for (let d = 0; d < 4; d++) if (m.tram & 1 << d) { const X = cx + DIRS[d][0] * .499, Z = cy + DIRS[d][1] * .499; b.beam([cx, g + .53, cy], [X, this.surfaceY(X, Z) + .53, Z], .005, 0x33302c); } }
    if (v & NET.RAIL && cnt(m.rail) === 1 && !br) { const d = [1, 2, 4, 8].indexOf(m.rail), e = DIRS[(d + 2) % 4], g = gy(.5, .5); b.box(cx + e[0] * .34, g, cy + e[1] * .34, e[0] ? .06 : .3, .12, e[0] ? .3 : .06, 0xc8452f); }
  }
  // where the cables of a wire tile hang: shared by both halves of every span
  wireNode(x, y, wm) {
    const w = this.world, i = y * w.size + x, over = w.net[i] & 0x3b, straight = wm === 5 || wm === 10, ns = !!(wm & 5) && !(wm & 10), town = inTown(w, x, y), off = over ? .42 : 0, X = x + .5 + (ns || !wm ? off : 0), Z = y + .5 + (ns || !wm ? (wm ? 0 : -off) : off), g = Math.max(w.elevation(X, Z), over ? this.surfaceY(X, Z) : -9, w.water[i] ? this.terrain.waterY(x, y) : -9), H = town ? .66 : 1.08, pole = !(straight && (x + y) & 1), ax = ns || !wm ? 1 : 0, r = town ? .062 : .18, top = g + H - (pole ? 0 : town ? .06 : .15);
    return { X, Z, g, H, ax, town, pole, pts: [-1, 0, 1].map(k => [X + (ax ? k * r : 0), top + (k ? (town ? 0 : -.13) : town ? .05 : .04), Z + (ax ? 0 : k * r)]) };
  }
  streetPole(b, { X, Z, g, H, ax, pts }, old) { const c = old ? P.woodD : 0x8d8a80; b.cyl(X, g - .04, Z, .014, .010, H + .07, 5, c, { noTop: true }); b.box(X, g + H - .02, Z, ax ? .16 : .016, .016, ax ? .016 : .16, c); for (const p of pts) b.box(p[0], p[1] - .022, p[2], .012, .02, .012, 0x6f9a92); }
  pylon(b, { X: px, Z: pz, g, H, ax, pts }, old, steel, wet) {
    const base = wet ? g - .3 : g - .05, arm = k => ax ? [k, 0] : [0, k], a = arm(.22);
    if (old) { b.box(px, base, pz, .04, g + H - base, .04, steel); b.beam([px - a[0], g + H - .1, pz - a[1]], [px + a[0], g + H - .1, pz + a[1]], .016, steel, { caps: true }).beam([px - a[0] * .5, g + H - .1, pz - a[1] * .5], [px, g + H - .3, pz], .009, steel); }
    else { const s = .085, t = .018; for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.beam([px + sx * s, base, pz + sz * s], [px + sx * t, g + H, pz + sz * t], .009, steel);
      for (let k = 0; k < 3; k++) { const f = k / 3, r0 = s + (t - s) * f, r1 = s + (t - s) * (f + .333), y0 = g + H * f, y1 = g + H * (f + .333), z = k % 2 ? 1 : -1; b.beam([px - r0 * z, y0, pz + r0], [px + r1 * z, y1, pz + r1], .005, steel).beam([px + r0 * z, y0, pz - r0], [px - r1 * z, y1, pz - r1], .005, steel).beam([px + r0, y0, pz + r0 * z], [px + r1, y1, pz - r1 * z], .005, steel).beam([px - r0, y0, pz - r0 * z], [px - r1, y1, pz + r1 * z], .005, steel); }
      b.beam([px - a[0], g + H - .10, pz - a[1]], [px + a[0], g + H - .10, pz + a[1]], .011, steel, { caps: true }); }
    for (const p of pts) b.box(p[0], p[1] - .01, p[2], .02, .045, .02, 0x4d7f78);
  }
  bridge(b, x, y, i, ax, v, era) {
    const w = this.world, D = this.deck, h0 = D[i * 2], h1 = D[i * 2 + 1], n = w.size, st = ax === 1 ? 1 : n, pos = ax === 1 ? x : y; let a = 0, e = 0; while (pos - a - 1 >= 0 && this.axis[i - st * (a + 1)] === ax) a++; while (pos + e + 1 < n && this.axis[i + st * (e + 1)] === ax) e++;
    const end = e === 0; if (a + e + 1 > LONG) { const o = pos - (ax === 1 ? w.ox : w.oy), from = Math.floor(o / STAY) * STAY; a = Math.min(a, o - from); e = Math.min(e, from + STAY - 1 - o); } // a very long crossing is a row of equal bridges, laid out by name: new land adds others and moves none
    const len = a + e + 1, hw = v & NET.HIGHWAY ? .5 : v & NET.RAIL && !(v & NET.ROAD) ? .3 : .46, wireOnly = !(v & 0x3b); if (wireOnly) return;
    // local frame: s along the bridge, t across
    const Pt = (s, h, t) => ax === 1 ? [x + s, h, y + .5 + t] : [x + .5 + t, h, y + s], q = (A, B, C, E, c, o) => ax === 1 ? b.quad(A, B, C, E, c, o) : b.quad(B, A, E, C, c, o), T = .09, stone = era < 1945, col = stone ? P.stone : 0xc9c2b4, mt = stone ? { mat: M.STONE } : {};
    q(Pt(0, h0 - T, hw), Pt(1, h1 - T, hw), Pt(1, h1, hw), Pt(0, h0, hw), col, mt); q(Pt(1, h1 - T, -hw), Pt(0, h0 - T, -hw), Pt(0, h0, -hw), Pt(1, h1, -hw), col, mt);
    q(Pt(0, h0, hw), Pt(1, h1, hw), Pt(1, h1, -hw), Pt(0, h0, -hw), 0xb5ac9b); q(Pt(0, h0 - T, -hw), Pt(1, h1 - T, -hw), Pt(1, h1 - T, hw), Pt(0, h0 - T, hw), 0x8d8577);
    const bed = (s) => { const p = Pt(s, 0, 0); return this.terrain.ground(p[0], p[2]) - .1; }, wl = this.terrain.waterY(x, y);
    const longB = len >= 6 && !stone;
    if (stone) { // stone arches with a solid parapet
      for (const s of [-1, 1]) { const t = s * (hw - .02); for (const [s0, s1] of [[0, 1]]) { const A = Pt(s0, h0, t), B = Pt(s1, h1, t); b.beam([A[0], h0 + .05, A[2]], [B[0], h1 + .05, B[2]], .035, P.stone, mt); } }
      const lo = bed(.0), K = 5; for (const s of [-1, 1]) { const t = s * hw * .98; for (let k = 0; k < K; k++) { const u0 = k / K, u1 = (k + 1) / K, f = u => { const c = (u - .5) / .42; const top = h0 + (h1 - h0) * u - T; const low = wl - .02; return Math.abs(c) >= 1 ? low - .3 : low + (top - .05 - low) * Math.sqrt(1 - c * c); }; const A = Pt(u0, f(u0), t), B = Pt(u1, f(u1), t), C = Pt(u1, h1 * u1 + h0 * (1 - u1) - T, t), E = Pt(u0, h1 * u0 + h0 * (1 - u0) - T, t); s > 0 ? q(A, B, C, E, P.stone, mt) : q(B, A, E, C, P.stone, mt); } }
      const p = Pt(0, 0, 0); b.box(p[0], lo, p[2], ax === 1 ? .16 : hw * 2 + .08, wl + .14 - lo, ax === 1 ? hw * 2 + .08 : .16, P.stoneD, mt);
      if (end) { const z = Pt(1, 0, 0), l2 = bed(.999); b.box(z[0], l2, z[2], ax === 1 ? .16 : hw * 2 + .08, wl + .14 - l2, ax === 1 ? hw * 2 + .08 : .16, P.stoneD, mt); }
    } else {
      for (const s of [-1, 1]) { const t = s * (hw - .015), A = Pt(0, h0 + .14, t), B = Pt(1, h1 + .14, t), A2 = Pt(0, h0 + .07, t), B2 = Pt(1, h1 + .07, t); b.beam(A, B, .011, P.white).beam(A2, B2, .008, P.white); for (const u of [.02, .35, .68]) { const h = h0 + (h1 - h0) * u, p = Pt(u, h, t); b.box(p[0], h, p[2], .018, .14, .018, P.white); } }
      const pyl = longB && (a === Math.floor(len * .25) || a === len - 1 - Math.floor(len * .25));
      if (!longB && a % 2 === 0 || longB && (pyl || a === 0)) { const p = Pt(longB && pyl ? .5 : .5, 0, 0), h = (h0 + h1) / 2 - T, lo = bed(.5); for (const s of hw > .4 ? [-1, 1] : [0]) { const c = Pt(.5, 0, s * hw * .55); b.cyl(c[0], lo, c[2], .075, .065, h - lo, 8, 0xc4bbaa, { noTop: true }); } b.box(p[0], h - .07, p[2], ax === 1 ? .14 : hw * 2 - .06, .07, ax === 1 ? hw * 2 - .06 : .14, 0xc4bbaa); }
      if (longB) { // cable-stayed with sail-white pylons
        const k0 = Math.floor(len * .25), k1 = len - 1 - k0, H = Math.min(2.2, .5 + len * .13);
        if (pyl) { const hm = (h0 + h1) / 2; for (const s of [-1, 1]) { const A = Pt(.5, 0, s * (hw + .03)), B = Pt(.5, 0, s * .06); b.beam([A[0], hm - .3, A[2]], [B[0], hm + H, B[2]], .04, 0xf4ede0, { caps: true }); } const c = Pt(.5, 0, 0); b.box(c[0], hm + H - .02, c[2], .1, .12, .1, P.orange).box(c[0], hm + H + .1, c[2], .04, .04, .04, 0xff4030, { mat: M.BEACON }); }
        for (const kp of [k0, k1]) { const dist = a - kp; if (dist === 0 || Math.abs(dist) > k0 + (kp === k0 ? (k1 - k0) / 2 : (k1 - k0) / 2)) continue; if (kp === k0 && a > (k0 + k1) / 2 || kp === k1 && a < (k0 + k1) / 2) continue; const j = i - st * dist, hm = (D[j * 2] + D[j * 2 + 1]) / 2 + H * (1 - .07 * (3 - Math.min(3, Math.abs(dist) / 2))); for (const s of [-1, 1]) { const A = Pt(.5, (h0 + h1) / 2 + .02, s * (hw - .01)), B = Pt(.5 - dist, hm - .05, s * .06); b.beam(A, B, .008, 0xf4ede0); } }
      }
    }
  }
  buildUnder() {
    const w = this.world, n = w.size, pos = [], col = [], idx = [], add = (x0, y0, x1, y1, r, c, h) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * r, ny = dx / l * r, k = pos.length / 3; for (const [a, b] of [[x0 + nx, y0 + ny], [x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny]]) { pos.push(a, w.elevation(a, b) + h, b); col.push(...c); } idx.push(k, k + 2, k + 1, k, k + 3, k + 2, k, k + 1, k + 2, k, k + 2, k + 3); };
    const ring = (x, y, r, c, h) => { const k = pos.length / 3, e = w.elevation(x, y) + h, s = 14; pos.push(x, e, y); col.push(...c); for (let j = 0; j <= s; j++) { const t = j / s * Math.PI * 2; pos.push(x + Math.cos(t) * r, e, y + Math.sin(t) * r); col.push(...c); if (j) idx.push(k, k + j + 1, k + j); } };
    const L = []; for (let y = w.y0; y < w.y1; y++) for (let i = y * n + w.x0, to = y * n + w.x1; i < to; i++) if (w.under[i]) L.push(i); const layer = (bit, r, c, h) => { for (const i of L) { if (!(w.under[i] & bit)) continue; const x = i % n, y = i / n | 0; const f = bit === UNDER.PIPE && !w.watered[i] ? c.map(v => v * .45 + .1) : c; let k = 0; for (let d = 0; d < 4; d++) { const a = x + DIRS[d][0], b = y + DIRS[d][1]; if (w.inb(a, b) && w.under[b * n + a] & bit) { add(x + .5, y + .5, x + .5 + DIRS[d][0] * .5, y + .5 + DIRS[d][1] * .5, r, f, h); k++; } } if (k !== 2 || !(w.under[i - 1] & w.under[i + 1] & bit || w.under[i - n] & w.under[i + n] & bit)) ring(x + .5, y + .5, r * 1.35, f, h); } };
    layer(UNDER.PIPE, .15, [.05, .10, .16], .04); layer(UNDER.PIPE, .10, [.16, .55, .82], .05); layer(UNDER.METRO, .24, [.10, .06, .05], .06); layer(UNDER.METRO, .17, [.93, .52, .16], .07); layer(UNDER.METRO, .035, [1, .92, .75], .08);
    for (const b of w.buildings.values()) if (b.type === 't_metro' || b.type === 't_junction') { const x = b.x + b.w / 2, y = b.y + b.h / 2; ring(x, y, .46, [.1, .06, .05], .09); ring(x, y, .40, [1, .95, .85], .1); ring(x, y, .26, b.type === 't_metro' ? [.85, .25, .15] : [.2, .5, .75], .11); } else if (/^w_/.test(b.type)) { const x = b.x + b.w / 2, y = b.y + b.h / 2; ring(x, y, .42 * b.w, [.05, .10, .16], .05); ring(x, y, .34 * b.w, [.30, .75, .95], .06); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.setIndex(new BufferAttribute(new Uint32Array(idx), 1)); this.under.geometry.dispose(); this.under.geometry = g; this.under.frustumCulled = false; this.underDirty = false; this.underEmpty = !idx.length;
  }
  setUnder(on) { this.isUnder = on; if (on) this.buildUnder(); this.under.visible = on && !this.underEmpty; this.roads.forEach((_, k) => this.show(k)); }
  show(k) { const r = this.roads[k], p = this.props[k], f = this.fine[k], on = !this.isUnder; r.visible = r.userData.full; p.visible = on && p.userData.full; f.visible = on && f.userData.full && !f.far; }
  // street furniture disappears chunk by chunk once it is thinner than a pixel
  cull(cam) { const e = cam.matrixWorld.elements; this.fine.forEach((f, k) => { if (!f.userData.full) return; const s = f.geometry.boundingSphere, c = s.center, far = -((c.x - e[12]) * e[8] + (c.y - e[13]) * e[9] + (c.z - e[14]) * e[10]) - s.radius > this.fineAt; if (far !== !!f.far) { f.far = far; this.show(k); } }); }
  // called for any tile change: rebuilds only when the network really changed there
  update(x0, y0, x1, y1, force, why = NOW) {
    const w = this.world, n = w.size; let ch = force, bridge = force; x0 = Math.max(w.x0, x0); y0 = Math.max(w.y0, y0); x1 = Math.min(w.x1 - 1, x1); y1 = Math.min(w.y1 - 1, y1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * n + x; if (this.netCopy[i] !== w.net[i]) { if ((this.netCopy[i] | w.net[i]) & NET.BRIDGE) bridge = true; this.netCopy[i] = w.net[i]; ch = true; } }
    // houses arriving or leaving turn steel towers into street poles and back
    let town = false; for (let y = Math.max(w.y0, y0 - 2); y <= Math.min(w.y1 - 1, y1 + 2); y++) for (let x = Math.max(w.x0, x0 - 2); x <= Math.min(w.x1 - 1, x1 + 2); x++) { const i = y * n + x; if (!(w.net[i] & NET.WIRE)) continue; const t = inTown(w, x, y) ? 1 : 0; if (t !== this.townCopy[i]) { this.townCopy[i] = t; for (const c of this.known({ x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 })) this.q.add(c, why); town = true; } }
    this.underDirty = true; if (!ch) return town;
    if (bridge) for (const c of this.computeDecks({ x0: x0 - 1, y0: y0 - 1, x1: x1 + 2, y1: y1 + 2 })) this.q.add(c, why);
    for (const c of this.known({ x0: x0 - 2, y0: y0 - 2, x1: x1 + 3, y1: y1 + 3 })) this.q.add(c, why); return true;
  }
  rebuildAll() { for (const k of this.known()) this.q.add(k); }
  get busy() { return this.q.busy; }
  /** Like flush, but a chunk may take several frames. */
  pump(ms) { const t0 = performance.now(); if (!this.q.busy) return false; do { if (!this.q.step(this.eye)) break; } while (performance.now() - t0 < ms); return true; }
  flush(max = 2) { let k = 0; this.q.finish(); while (this.dirty.size && k++ < max) { this.q.step(null); this.q.finish(); } this.refreshUnder(); return k > 0; }
  refreshUnder() { if (this.underDirty && this.isUnder) { this.buildUnder(); this.under.visible = !this.underEmpty; } }
  dispose() { for (const L of [this.roads, this.props, this.fine, [this.under]]) L.forEach(m => m.geometry.dispose()); this.q.wait.forEach(o => o?.drop()); this.roadMat.dispose(); this.propMat.dispose(); this.under.material.dispose(); this.group.removeFromParent(); }
}
