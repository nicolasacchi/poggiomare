// D - Scendere in strada: the ground near the walker. The town draws its streets as a picture on flat land; under the feet that is not enough: here the pavement stands a hand above the road, on kerbstones, with
// slabs, gratings and patches, and reaches the walls of the houses. The shape of a street is the same as in networks.js, so the two always agree and one fades into the other.
import { BufferGeometry, BufferAttribute, Mesh, Group, DataTexture, RedFormat, Vector2 } from 'three';
import { NET } from '../../core/constants.js';
import { patched } from '../materials.js';
import { axisAt, HALF, ROADBED, PAVE } from './walk-solid.js';

export const SIDE = 3; // tiles of a piece, each way
const EDGE = .44, NO = NET.HIGHWAY | NET.RAMP | NET.TUNNEL;
/** Has this tile a street that is drawn here? */
export const paved = (w, x, y) => { if (!w.inb(x, y)) return false; const v = w.net[y * w.size + x]; return !!(v & NET.ROAD) && !(v & NO); };
/** Cuts a polygon [[x, z, d], ...] where d crosses `at`: [inside (d <= at), outside, the cut]. */
export function split(P, at) {
  const A = [], B = [], C = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = a[2] <= at, ib = b[2] <= at; (ia ? A : B).push(a); if (ia !== ib) { const t = (at - a[2]) / (b[2] - a[2]), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, at]; A.push(q); B.push(q); C.push(q); } } return [A, B, C];
}
/**
 * The street of one tile as triangles. m: arms N1 E2 S4 W8; close: [N, E, S, W], is there a wall or a street on that side, so that the pavement goes on to the edge?; Y(px, pz): height of the bare ground. add(p, n, d, k): one
 * point; p: place, n: normal, d: distance from the axis, k: 0 road, 1 pavement, 2 front of the kerb.
 */
export function* tileStreet(m, close, Y, add, bridge = false) {
  const straight = m === 5 || m === 10, n = straight ? 0 : 10, xs = straight ? (m === 5 ? [0, .06, .5 - HALF, .5, .5 + HALF, .94, 1] : [0, .25, .5, .75, 1]) : Array.from({ length: n + 1 }, (_, i) => i / n), zs = straight ? (m === 5 ? [0, .25, .5, .75, 1] : [0, .06, .5 - HALF, .5, .5 + HALF, .94, 1]) : xs;
  const D = (x, z) => axisAt(x, z, m), out = (P, lift, k) => { for (let i = 1; i + 1 < P.length; i++) for (const q of [P[0], P[i + 1], P[i]]) add([q[0], Y(q[0], q[1]) + lift, q[1]], [0, 1, 0], q[2], k); };
  for (let j = 0; j + 1 < zs.length; j++) { yield; for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, P = [[x0, z0, D(x0, z0)], [x1, z0, D(x1, z0)], [x1, z1, D(x1, z1)], [x0, z1, D(x0, z1)]]; const e = 1e-7; for (const p of P) if (Math.abs(p[2] - HALF) < 1e-5) p[2] = D(cx, cz) < HALF ? HALF - e : HALF + e;
    const [A, B, C] = split(P, HALF); if (A.length > 2) out(A, ROADBED, 0);
    if (C.length === 2 || straight && D(cx, cz) > HALF && P.some(p => Math.abs(p[2] - HALF) < 1e-5)) { const Q = C.length === 2 ? C : P.filter(p => Math.abs(p[2] - HALF) < 1e-5); if (Q.length === 2) kerb(Q[0], Q[1], cx, cz, D, Y, add); }
    if (B.length > 2) { const s = Math.abs(cx - .5) > Math.abs(cz - .5) ? (cx > .5 ? 1 : 3) : cz > .5 ? 2 : 0, corner = Math.abs(cx - .5) > .4 && Math.abs(cz - .5) > .4; if (!bridge && (close[s] || corner && (close[(s + 1) % 4] || close[(s + 3) % 4]))) out(B, PAVE, 1); else { const [I] = split(B, EDGE); if (I.length > 2) out(I, PAVE, 1); } }
  } }
}
function kerb(a, b, cx, cz, D, Y, add) {
  // the front looks at the road: the way the distance goes down
  const e = .01, gx = D(cx - e, cz) - D(cx + e, cz), gz = D(cx, cz - e) - D(cx, cz + e), l = Math.hypot(gx, gz) || 1, n = [gx / l, 0, gz / l], dx = b[0] - a[0], dz = b[1] - a[1]; if (dz * n[0] - dx * n[2] > 0) [a, b] = [b, a]; const q = (p, h) => [p[0], Y(p[0], p[1]) + h, p[1]], A = q(a, ROADBED - .004), B = q(b, ROADBED - .004), C = q(b, PAVE), E = q(a, PAVE);
  for (const p of [A, C, B, A, E, C]) add(p, n, HALF, 2);
}

/** A shape for this material: pos and nor by corner; S: distance from the axis, kind, along; M: arms, number, tram, bicycles (kind 3: the colour and the sort of floor); U: place in the tile. */
export function street(pos, nor, S, M, U) { const g = new BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['aS', S, 3], ['aM', M, 4], ['aT', U, 2]]) g.setAttribute(k, new BufferAttribute(new Float32Array(a), n)); g.computeBoundingSphere(); return g; }

const V = /* glsl */`attribute vec3 aS; attribute vec4 aM; attribute vec2 aT; varying vec3 vS; flat varying vec4 vM; varying vec2 vT; varying vec3 vNg;`;
const F = /* glsl */`
varying vec3 vS; flat varying vec4 vM; varying vec2 vT; varying vec3 vNg; uniform float uReach; uniform vec3 uEyeW;
float ln2(float x,float w,float a){ return 1.-smoothstep(w,w+a,abs(fract(x-.5)-.5)); }
float box2(vec2 p,vec2 c,vec2 h,float a){ vec2 q=abs(p-c)-h; return 1.-smoothstep(0.,a,max(q.x,q.y)); }
vec4 slab(vec2 p,vec2 n,float a){ p*=n; p.x+=.5*mod(floor(p.y),2.); vec2 c=floor(p),f=abs(fract(p)-.5); vec2 w=a*n*.6; float j=max(smoothstep(.482-w.x,.492,f.x),smoothstep(.482-w.y,.492,f.y)); return vec4(c,j,h21(c*1.7+3.)); }`;
const C = /* glsl */`
  float d=vS.x, kind=vS.y, tid=vM.y; vec2 g=wN.xz; vec3 to=vW-cameraPosition; float dist=length(to); float a=max(fwidth(g.x)+fwidth(g.y),.0004); int rm=int(vM.x+.5); float fine=1.-smoothstep(.004,.020,a), mid2=1.-smoothstep(.02,.07,a);
  vec4 n1=texture2D(tNoise,g*.7), n2=texture2D(tNoise,g*.13), n5=texture2D(tNoise,g*5.3), n9=texture2D(tNoise,g*17.); vec3 col, emi=vec3(0.); float wetK=1., grit=(n9.a-.5)*fine, lum=0.; bool old=uEra<1925., ns=rm==5, ew=rm==10; float along=ns?g.y:g.x, side=ns?vT.x-.5:vT.y-.5; vec2 tl=floor(g);
  if(kind>2.5){ // the floor of a lot: stones for houses, cast slabs for works, large smooth tiles for shops and offices
    vec3 b=lin(vM.xyz); float so=vM.w; vec4 s=so<.5?slab(g,vec2(30.,30.),a):so<1.5?slab(g,vec2(5.,5.),a):slab(g,vec2(18.,18.),a); if(old&&so<.5) s=slab(g,vec2(40.,52.),a);
    col=b*(.90+(so>.5&&so<1.5?.10:.20)*s.w*mid2)*(1.-(so<1.5&&so>.5?.55:.34)*s.z*mid2); col*=.90+.18*n1.b+.18*(n5.a-.5)*mid2+.24*grit; col*=1.-(so>.5&&so<1.5?.34:.16)*smoothstep(.58,.74,n2.r+.4*(n1.g-.5)); if(so>.5&&so<1.5){ float cr=abs(n1.g-.5)*2.; col*=1.-.35*(1.-smoothstep(.006,.020,cr))*step(.5,n2.b)*mid2; }
  } else if(kind<.5){
    if(old){ vec4 s=slab(g,vec2(34.,46.),a); col=lin(vec3(.60,.55,.48))*(.74+.42*s.w+.10*n5.b)*(1.-.42*s.z*mid2); col*=.9+.2*n1.g; wetK=1.1; }
    else {
      col=lin(vec3(.375,.375,.392))*(.90+.13*n1.b+.12*(n2.g-.5)); col*=1.+.55*grit+.16*(n5.a-.5)*mid2; // stones in the tar
      float track=exp(-pow((abs(side)-.105)*26.,2.))+exp(-pow((abs(side)-.185)*26.,2.)); if(ns||ew) col*=1.-.10*track; col*=1.-.16*smoothstep(.23,.29,d); // the wheels polish it, the gutter stays dirty
      float pr=h21(tl+7.); if(pr<.30&&(ns||ew)){ vec2 pc=vec2(.30+.4*h21(tl+3.),.25+.5*h21(tl+5.)); float b=box2(vT,pc,vec2(.05+.07*h21(tl+1.),.06+.10*h21(tl+2.)),a); float rim=b*(1.-box2(vT,pc,vec2(.042+.07*h21(tl+1.),.052+.10*h21(tl+2.)),a)); col=mix(col,lin(vec3(.30,.30,.315))*(.95+.4*grit),b*.8); col*=1.-.45*rim*mid2; }
      float cr=abs(texture2D(tNoise,g*.52+.3).g-.5)*2.+.35*abs(n1.b-.5); col*=1.-.42*(1.-smoothstep(.006,.022,cr))*step(.52,n2.b)*mid2; // cracks
    }
    float mh=h21(tl+11.); if(mh<.34){ vec2 mc=vT-vec2(.5+(mh<.17?-.11:.11),.36+.3*h21(tl+13.)); if(ew) mc=vT-vec2(.36+.3*h21(tl+13.),.5+(mh<.17?-.11:.11)); float r=length(mc), r0=.0155; float lid=1.-smoothstep(r0,r0+a,r); vec2 q=mc*150.; float stud=smoothstep(.2,.5,max(abs(fract(q.x)-.5),abs(fract(q.y)-.5))); vec3 iron=lin(vec3(.30,.29,.28))*(.8+.5*stud*fine); iron*=1.-.6*(1.-smoothstep(.0008,.0008+a,abs(r-r0*.86))); col=mix(col,iron,lid); col*=1.-.5*(1.-smoothstep(.0012,.0012+a,abs(r-r0-.0008))); }
    if((ns||ew)&&vM.z<.5){ float u=fract(along)-.5; if(abs(u)<.026&&d>.258&&d<.286){ float bar=smoothstep(.25,.5,abs(fract(u*170.)-.5)*1.6); col=mix(lin(vec3(.05,.05,.055)),lin(vec3(.32,.31,.30)),mix(.6,bar,fine)); } } // gratings along the kerb
    if(!old&&uEra>=1925.){ vec3 wh=vec3(.80,.79,.74)*(.80+.28*n5.b)*(1.-.30*step(.60,n5.g)*mid2); int n=(rm&1)+((rm>>1)&1)+((rm>>2)&1)+((rm>>3)&1);
      if(n<3&&vM.z<.5&&vM.w<.5) col=mix(col,wh,(1.-smoothstep(.0085,.0085+a,d))*step(.45,fract((ns?vT.y:ew?vT.x:vS.z)*4.+.2)));
      if(n>=3&&vM.z<.5){ vec2 c=abs(vT-.5); float k=max(c.x,c.y),o=min(c.x,c.y); vec2 s=vT-.5; bool on=abs(s.x)>abs(s.y)?(s.x>0.?(rm&2)!=0:(rm&8)!=0):(s.y<0.?(rm&1)!=0:(rm&4)!=0); if(on&&o<.27){ float zb=smoothstep(.375-a,.375+a,k)*(1.-smoothstep(.455-a,.455+a,k))*smoothstep(.42-a*11.,.42+a*11.,fract(o*11.+.25)); col=mix(col,wh,zb); } } }
    if(vM.w>.5){ float w=1.-smoothstep(.066,.066+a,abs(d-.250)); if(d<.29) col=mix(col,lin(vec3(.70,.50,.36))*(.88+.3*n1.b+.4*grit),smoothstep(.215-a,.215+a,d)*(1.-smoothstep(.285-a,.285+a,d))*.92); }
    if(vM.z>.5&&vM.z<1.5){ float bed=1.-smoothstep(.15-a,.15+a,d); vec4 s=slab(g,vec2(24.,24.),a); col=mix(col,lin(vec3(.60,.55,.48))*(.78+.3*s.w)*(1.-.35*s.z*mid2),bed*.7); float rl=1.-smoothstep(.0034,.0034+a,abs(d-.085)), gr=1.-smoothstep(.0040,.0040+a,abs(d-.0755)); col=mix(col,vec3(.012),gr*.85); col=mix(col,lin(vec3(.60,.61,.64))*(.75+.4*n5.b),rl); }
  } else {
    float in2=max(0.,d-.29); if(kind>1.5||in2<.013){ float s=ns||ew?along:vS.z*1.4; float jt=ln2(s*18.,.018,a*18.); col=lin(vec3(.70,.685,.64))*(.86+.16*h11(floor(s*18.+.5)+tid)+.16*(n5.a-.5)*mid2+.22*grit)*(1.-.50*jt*mid2); if(kind>1.5) col*=.80; }
    else {
      float ty=h21(floor(g/7.)+.5); vec2 q=ns?g.yx:g; vec4 s; vec3 b; if(old){ s=slab(q,vec2(14.,24.),a); b=lin(vec3(.74,.66,.52)); } else if(ty<.45){ s=slab(q,vec2(38.,38.),a); b=lin(vec3(.80,.745,.64)); } else if(ty<.75){ s=slab(q,vec2(20.,40.),a); b=lin(vec3(.775,.735,.66)); } else { s=slab(q,vec2(52.,104.),a); b=lin(vec3(.76,.66,.55)); }
      col=b*(.88+.20*s.w*mid2+.10*(1.-mid2))*(1.-.36*s.z*mid2); col*=.93+.13*n1.b+.16*(n5.a-.5)*mid2+.20*grit; col*=1.-.20*smoothstep(.60,.72,n2.r+.35*(n1.g-.5)); { vec2 gc=floor(g*60.); float gh=h21(gc+9.); if(gh>.93) col*=1.-.30*(1.-smoothstep(.07,.10,length(fract(g*60.)-vec2(.3+.4*h21(gc),.3+.4*h21(gc+4.)))))*fine; } // stains, gum
      float wall=.5-max(abs(vT.x-.5),abs(vT.y-.5)); if(d>.45) col*=.90+.10*smoothstep(.0,.03,wall);
      if(uEra>=1985.&&!(ns||ew)&&d<.325){ vec2 c=abs(vT-.5); float k=max(c.x,c.y); if(k>.37&&k<.46){ vec2 f=fract(g*62.)-.5; col=mix(lin(vec3(.84,.66,.22)),vec3(1.),.18*(1.-smoothstep(.18,.34,length(f)))*fine)*(.82+.2*n1.b); } }
      if(vNg.y<.5) col*=.8;
    }
  }
  if(vM.z>1.5&&kind<2.5){ float rd=abs((ns?vT.y:vT.x)-.5); vec2 bp=(ns?vT.yx:vT)*vec2(1.,22.); float bd=1.-smoothstep(.16-a,.16+a,rd); vec3 wood=lin(vec3(.40,.33,.28))*(.75+.4*h21(vec2(floor(bp.y),tid))+.3*grit)*(1.-.6*ln2(bp.y+.5,.06,a*22.)); col=mix(col,wood,bd*.9); float gr=1.-smoothstep(.011,.011+a,abs(rd-.094)); col=mix(col,vec3(.015),gr*.8*step(rd,.1)); col=mix(col,lin(vec3(.78,.76,.74))*(.8+.4*n5.b),1.-smoothstep(.0050,.0050+a,abs(rd-.10))); if(kind<.5&&abs(rd-.34)<.012) col=mix(col,vec3(.8,.79,.74),.8); }
  if(uHaz>.5){ float hz=floor(texture2D(tTile,(floor(vW.xz)+.5)/uSize).g*255.+.5); if(hz==2.) col=mix(col,lin(vec3(.5,.44,.36)),.7*step(.42,n1.g)); if(hz==4.) col*=.6; }
  col=mix(col,vec3(.84,.88,.94)*(.94+.1*n5.b),uSnow*smoothstep(kind<.5?.42:.22,kind<.5?.72:.46,n1.g+.15+.10*(n5.b-.5))); 
  // leaves in the gutter and along the walls when the season is theirs
  if(uAutumn>.2){ vec2 lp=g*150.; vec2 c=floor(lp); float h=h21(c); vec2 f=fract(lp)-.5-.22*(vec2(h21(c+5.),h21(c+8.))-.5); float an=h*6.28; f=vec2(f.x*cos(an)-f.y*sin(an),f.x*sin(an)+f.y*cos(an)); float where=kind>2.5?.25:smoothstep(.20,.29,d)*(1.-smoothstep(.30,.36,d))+.30*smoothstep(.40,.50,d); float lf=(1.-smoothstep(.0,.12+a*60.,length(f*vec2(1.,2.1))-.30))*(1.-.5*(1.-smoothstep(.02,.05,abs(f.y)))); if(h>1.-.30*uAutumn*where*(.4+n1.g)) col=mix(col,mix(lin(vec3(.80,.50,.16)),lin(vec3(.60,.27,.12)),fract(h*91.))*(.75+.5*h21(c+2.)),lf*fine); }
  col*=1.-uWet*.42; vec4 bk=texture2D(tBake,vW.xz/uSize); col*=1.-bk.r*.45; emi+=col*(townLight(bk)+vec3(.10,.085,.07)*uNight);
  if(uWet>.05&&uSnow<.5){ vec3 V=normalize(-to); float fr=pow(1.-max(V.y,0.),4.), pud=smoothstep(.52,.60,n2.r*.62+n1.r*.38+(kind<.5?.05*smoothstep(.2,.29,d):-.05)); vec2 rp=g*105.; vec2 rc=floor(rp); float rt=fract(uTime*1.3+h21(rc)), rr=length(fract(rp)-.5); float ring=(1.-smoothstep(.02,.07,abs(rr-rt*.5)))*(1.-rt)*fine*step(.72,h21(rc+floor(uTime*1.3+h21(rc)))); vec3 sky=mix(uHorizon,uSky,.35); float k=uWet*(.10+.75*fr)*(.35+.65*pud)*wetK; col=mix(col,sky*.9,min(.82,k)*(kind>1.5?.3:1.)); col+=ring*pud*uWet*.07; emi+=uWet*fr*pud*townLight(bk)*.35; }
  float al=1.-smoothstep(uReach*.80,uReach,dist); col=min(col,vec3(1.));
  col+=col*uFlash; diffuseColor=vec4(col,al); totalEmissiveRadiance+=emi;`;

/**
 * The town lays two flat triangles on a twisted tile, which can stand two metres over the true slope the cars follow: under the feet they are cut out wherever the street of this file has taken their place. The two materials
 * keep their own programs and get back exactly what they had. Meanwhile the ground has grain near the eye and shows no marks of the plan.
 */
const WIN = 32, HOLE = 'uniform sampler2D tWalk; uniform vec2 uWalk0; bool walked(vec2 p){ vec2 q=(floor(p)-uWalk0+.5)/32.; return q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.&&texture2D(tWalk,q).r>.5; }\n';
const HOLES = { tWalk: { value: null }, uWalk0: { value: new Vector2() } }; // the same for ever: three.js keeps a program with the values it was made with
class Hole {
  constructor(view) {
    this.v = view; this.data = new Uint8Array(WIN * WIN); this.tex = new DataTexture(this.data, WIN, WIN, RedFormat); this.tex.needsUpdate = true; this.u = HOLES; HOLES.tWalk.value = this.tex; this.old = []; this.key = '';
    const T = view.terrain, change = (m, f) => { if (!m) return; const was = { m, b: m.onBeforeCompile, k: m.customProgramCacheKey }; this.old.push(was); m.onBeforeCompile = (s, r) => { was.b.call(m, s, r); Object.assign(s.uniforms, this.u); s.fragmentShader = f(s.fragmentShader); }; const k = was.k.call(m); m.customProgramCacheKey = () => k + ' walk'; m.needsUpdate = true; };
    const cut = (s, more = '') => s.replace('void main() {', HOLE + 'void main() {\n if(' + more + 'walked(vW.xz)) discard;\n'); change(view.net.roadMat, s => cut(s)); for (const m of [T.mat, T.calmMat]) change(m, s => cut(s, 'vNw.y>.5&&').replace('zid>.5&&uOver<.5', 'false').replace('float ice=uSnow', '{ float wd=1.-smoothstep(1.2,5.,distance(vW,cameraPosition)); vec4 w1=texture2D(tNoise,wN.xz*3.1),w2=texture2D(tNoise,wN.xz*13.); col*=1.+wd*((w1.a-.5)*.34+(w2.a-.5)*.42+(w2.b-.5)*.25); }\n float ice=uSnow'));
  }
  /** has(x, y): is the street of this tile here and near enough. */
  update(X, Y, version, has) { const k = X + ',' + Y + ',' + version; if (k === this.key) return; this.key = k; const x0 = X - WIN / 2, y0 = Y - WIN / 2; this.u.uWalk0.value.set(x0, y0); for (let j = 0; j < WIN; j++) for (let i = 0; i < WIN; i++) this.data[j * WIN + i] = has(x0 + i, y0 + j) ? 255 : 0; this.tex.needsUpdate = true; }
  dispose() { for (const { m, b, k } of this.old) { m.onBeforeCompile = b; m.customProgramCacheKey = k; m.needsUpdate = true; } this.old = []; if (HOLES.tWalk.value === this.tex) HOLES.tWalk.value = null; this.tex.dispose(); }
}
export class Ground {
  constructor(view, reach) {
    this.v = view; this.w = view.world; this.own = { uReach: { value: reach } }; this.group = new Group(); this.group.name = 'walk_ground'; view.scene.add(this.group); this.pieces = new Map(); this.job = null; this.nc = Math.ceil(this.w.size / SIDE);
    this.hole = new Hole(view); this.made = 0; this.mat = patched(view.U, { transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 'walkGround', { vPars: V, vMain: 'vS=aS; vM=aM; vT=aT; vNg=normal;', fPars: F, fMain: C, uniforms: this.own });
  }
  get reach() { return this.own.uReach.value; } set reach(r) { this.own.uReach.value = r; }
  stamp(cx, cy) { const w = this.w; let h = 7; for (let y = cy * SIDE - 1; y <= (cy + 1) * SIDE; y++) for (let x = cx * SIDE - 1; x <= (cx + 1) * SIDE; x++) if (w.inb(x, y)) { const i = y * w.size + x; h = Math.imul(h ^ (w.net[i] << 1 | (w.bld[i] ? 1 : 0)), 16777619); h = Math.imul(h ^ w.corner(x, y), 16777619); h ^= h >>> 13; } return h; }
  *steps(cx, cy) {
    const w = this.w, net = this.v.net, pos = [], nor = [], S = [], M = [], U = []; for (let y = cy * SIDE; y < (cy + 1) * SIDE; y++) for (let x = cx * SIDE; x < (cx + 1) * SIDE; x++) {
      if (!paved(w, x, y)) continue; const i = y * w.size + x, m = net.masks(x, y), v = w.net[i], near = (a, b) => { if (!w.inb(a, b)) return false; const j = b * w.size + a; return !!w.bld[j] && !w.water[j] || !!(w.net[j] & NET.ROAD); }, lot = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([a, b]) => w.inb(x + a, y + b) && w.bld[(y + b) * w.size + x + a] > 0), close = [near(x, y - 1), near(x + 1, y), near(x, y + 1), near(x - 1, y)], id = (x - w.ox) * 31 + (y - w.oy) * 17;
      yield* tileStreet(m.road, close, (px, pz) => net.surfaceY(x + Math.min(px, .99999), y + Math.min(pz, .99999)), (p, n, d, k) => { const over = q => q < 1e-6 ? -.027 : q > 1 - 1e-6 ? .027 : 0, side = Math.abs(p[0] - .5) > Math.abs(p[2] - .5) ? (p[0] > .5 ? 1 : 3) : p[2] > .5 ? 2 : 0; pos.push(x + p[0] + (k === 1 && lot[side] && side % 2 ? over(p[0]) : 0), p[1], y + p[2] + (k === 1 && lot[side] && side % 2 === 0 ? over(p[2]) : 0)); nor.push(n[0], n[1], n[2]); S.push(d, k, Math.max(Math.abs(p[0] - .5), Math.abs(p[2] - .5))); M.push(m.road, ((id % 997) + 997) % 997, v & NET.RAIL ? 2 : m.tram ? 1 : 0, v & NET.BIKE ? 1 : 0); U.push(p[0], p[2]); }, !!(v & NET.BRIDGE)); yield;
    } if (!pos.length) return null; return street(pos, nor, S, M, U);
  }
  put(k, g, stamp) { const old = this.pieces.get(k); if (old?.mesh) { old.mesh.geometry.dispose(); old.mesh.removeFromParent(); } let mesh = null; if (g) { mesh = new Mesh(g, this.mat); mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = 2; this.group.add(mesh); } this.pieces.set(k, { mesh, stamp }); this.made++; }
  /** What of the town's own street is under this one. */
  cover(x, z) { const w = this.w, R = this.reach * .8 - .75; this.hole.update(Math.floor(x), Math.floor(z), this.made + '/' + R, (a, b) => Math.hypot(a + .5 - x, b + .5 - z) < R && paved(w, a, b) && !(w.net[b * w.size + a] & NET.BRIDGE) && !!this.pieces.get(Math.floor(b / SIDE) * this.nc + Math.floor(a / SIDE))?.mesh); }
  /** Nearest pieces first; true when nothing is missing. */
  pump(x, z, ms) { const r = this.work(x, z, ms); this.cover(x, z); return r; }
  work(x, z, ms) {
    const t0 = performance.now(), R = this.reach + SIDE * .8, X = Math.floor(x / SIDE), Y = Math.floor(z / SIDE), r = Math.ceil(R / SIDE); do {
      if (!this.job) { let best = null, bd = 1e9; this.turn = ((this.turn || 0) + 1) % 40; let n = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const cx = X + a, cy = Y + b; if (cx < 0 || cy < 0 || cx >= this.nc || cy >= this.nc) continue; const d = Math.hypot((cx + .5) * SIDE - x, (cy + .5) * SIDE - z); if (d > R) continue; const k = cy * this.nc + cx, p = this.pieces.get(k); if (p && !(n++ % 40 === this.turn && p.stamp !== this.stamp(cx, cy))) continue; if (d < bd) { bd = d; best = [k, cx, cy]; } }
        if (!best) { this.trim(x, z, R); return true; } this.job = { k: best[0], stamp: this.stamp(best[1], best[2]), it: this.steps(best[1], best[2]) }; }
      const s = this.job.it.next(); if (s.done) { this.put(this.job.k, s.value, this.job.stamp); this.job = null; } } while (performance.now() - t0 < ms); return false;
  }
  trim(x, z, R) { for (const [k, p] of this.pieces) { const cx = k % this.nc, cy = k / this.nc | 0; if (Math.hypot((cx + .5) * SIDE - x, (cy + .5) * SIDE - z) > R + SIDE) { if (p.mesh) { p.mesh.geometry.dispose(); p.mesh.removeFromParent(); } this.pieces.delete(k); this.made++; } } }
  dispose() { this.hole.dispose(); for (const p of this.pieces.values()) p.mesh?.geometry.dispose(); this.pieces.clear(); this.mat.dispose(); this.group.removeFromParent(); this.job = null; }
}
