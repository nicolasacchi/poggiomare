// Chunked ground, sculpted river beds, strata skirts, animated water.
import { BufferGeometry, BufferAttribute, Mesh, Group, Sphere, Color } from 'three';
import { Grid, Queue, NOW } from './chunks.js';
import { HEIGHT_SCALE as HS, WATER, HAZ, NET } from '../core/constants.js';
import { patched } from './materials.js';
import { ZONE_COLORS } from './overlay.js';
import { blankGeometry } from './builder.js';
import { lowered } from './basins.js';
import { live } from './panes.js';
import { FIELD_GLSL, FIELD_CALL, FIELD_UNIFORMS } from './life/country-ground.js';

export const CHUNK = 32;
const BASE = -1.7, DROP = 0.09, UNIT = 32767, WIDE = 65535, TOP = 16, LOW = 2; // LOW, TOP: heights of the cut are packed as (y + LOW) / TOP
const Half = globalThis.Float16Array || Float32Array; // older browsers have no half floats: twice the size, the same picture
/** Shape of a chunk, written straight into packed arrays that go from one chunk to the next: 28 bytes a point, and points are shared. */
const spare = [];
class Shape {
  static take(kind) { const i = spare.findIndex(s => s.kind === kind), s = i < 0 ? new Shape(kind) : spare.splice(i, 1)[0]; s.n = s.m = 0; return s; }
  constructor(kind) { this.kind = kind; this.cap = this.room = 0; this.n = this.m = 0; this.grow(4096); this.more(8192); }
  grow(cap) { const wet = this.kind === 'water', old = this.a, A = this.a = wet ? { position: new Float32Array(cap * 3), normal: new Int8Array(cap * 4), aF: new Half(cap * 4), aK: new Half(cap * 2) } : { position: new Float32Array(cap * 3), normal: new Int16Array(cap * 4), aX: new Uint16Array(cap * 4) }; if (old) for (const k in A) A[k].set(old[k]); this.cap = cap; }
  more(room) { const o = this.i; this.i = new Uint32Array(room); if (o) this.i.set(o); this.room = room; }
  /** A point of the ground. */
  land(x, y, z, nx, ny, nz, side, bed, coast, top = 0) { const n = this.n; if (n === this.cap) this.grow(n * 2); const { position: P, normal: N, aX: X } = this.a, o = n * 4; P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z; N[o] = nx * UNIT; N[o + 1] = ny * UNIT; N[o + 2] = nz * UNIT; X[o] = side * WIDE; X[o + 1] = bed * WIDE; X[o + 2] = coast * WIDE; X[o + 3] = side ? (top + LOW) / TOP * WIDE : 0; return this.n++; }
  /** A point of the water: depth here, kind, flow, depth of the open sea around. */
  wave(x, y, z, d, k, fx, fz, s) { const n = this.n; if (n === this.cap) this.grow(n * 2); const { position: P, normal: N, aF: F, aK: K } = this.a, o = n * 4; P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z; N[o + 1] = 127; F[o] = fx; F[o + 1] = fz; F[o + 2] = d; F[o + 3] = s; K[n * 2] = k; return this.n++; }
  tri(a, b, c) { const m = this.m; if (m + 3 > this.room) this.more(this.room * 2); const I = this.i; I[m] = a; I[m + 1] = b; I[m + 2] = c; this.m = m + 3; }
  /** Four points, counterclockwise from above. */
  quad(a, b, c, d, flip) { if (flip) { this.tri(a, b, d); this.tri(b, c, d); } else { this.tri(a, b, c); this.tri(a, c, d); } }
  /** The finished geometry; the arrays are free for the next chunk. */
  close(extraY = 0) {
    const g = new BufferGeometry(), n = this.n, wet = this.kind === 'water', set = (k, size, unit = false) => g.setAttribute(k, new BufferAttribute(this.a[k].slice(0, n * size), size, unit)); set('position', 3); set('normal', 4, true); if (wet) { set('aF', 4); set('aK', 2); } else set('aX', 4, true);
    g.setIndex(new BufferAttribute(n < 65536 ? Uint16Array.from(this.i.subarray(0, this.m)) : this.i.slice(0, this.m), 1)); g.computeBoundingBox(); if (n) g.boundingBox.max.y += extraY; g.boundingSphere = n ? g.boundingBox.getBoundingSphere(new Sphere()) : new Sphere(); if (spare.length < 6) spare.push(this); return g;
  }
}
const _n = [0, 0, 0];

const TERRAIN_FRAG = /* glsl */`
  vec3 N=normalize(vNw); vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(fn.y<0.) fn=-fn; 
  vec4 n1, n2=texture2D(tNoise,wN.xz*.09+.37), n3=texture2D(tNoise,wN.xz*.55);
  vec2 tuv=vW.xz/uSize; vec3 col, emi=vec3(0.); bool deep=vSide<.5&&uOver<.01&&uUnder<.01&&(vCoast>.99?wN.y<uSea-.62:vBed>.262);
  if(vSide>.5){ // cut-model strata
    float s=wN.x+wN.z; float wob=(texture2D(tNoise,vec2(s*.03,.2)).r-.5)*.7+(texture2D(tNoise,vec2(s*.2,.7)).g-.5)*.12; float d=vTop-wN.y+wob*.35*smoothstep(.1,.6,vTop-wN.y); float yy=wN.y+wob*.6;
    vec3 c1=lin(vec3(.50,.36,.24)),c2=lin(vec3(.76,.56,.37)),c3=lin(vec3(.88,.76,.56)),c4=lin(vec3(.70,.44,.31)),c5=lin(vec3(.60,.52,.46));
    col=d<.10?lin(vec3(.47,.52,.26)):d<.24?c1:mix(c2,c3,step(.5,fract(yy*1.15))); if(d>.24) { float b=fract(yy*1.15); col=mix(col,c4,step(.80,b)); col=mix(col,c5,step(yy,-.95)); }
    float gr=texture2D(tNoise,vec2(s*.8,wN.y*2.4)).g; col*=.82+.36*gr; 
    float peb=step(.80,texture2D(tNoise,vec2(s*.55,wN.y*.9)).b)*step(.24,d); col=mix(col,c3*1.05,peb*.5);
  } else if(deep){ // under opaque water: the bed only shows as a tint
    col=vCoast>.5?lin(vec3(.80,.74,.56))*(.9+.2*n3.b):lin(vec3(.50,.47,.36))*(.8+.4*n3.b);
  } else {
    n1=texture2D(tNoise,wN.xz*.017); float px=length(fwidth(wN.xz)), farK=smoothstep(.05,.22,px); float g=n1.r*.55+mix(n2.g,n2.r*.4+.3,farK*.75)*.45; vec3 lush=lin(vec3(.47,.60,.27)), mid=lin(vec3(.62,.69,.33)), dry=lin(vec3(.80,.74,.42)), straw=lin(vec3(.86,.74,.45));
    vec3 grass=mix(lush,mid,smoothstep(.35,.58,g)); grass=mix(grass,dry,smoothstep(.54-.10*uDry,.72-.12*uDry,g)); grass=mix(grass,straw,uDry*.45*smoothstep(.3,.7,n2.r)); grass=mix(grass,lin(vec3(.70,.60,.34)),uAutumn*.35);
    // up close: clumps, then single blades combed in two directions; both fade before they can shimmer
    float nearK=1.-smoothstep(.010,.034,px); float blade=.5; if(nearK>0.){ vec2 w1=vec2(wN.x*.83+wN.z*.56,wN.z*.83-wN.x*.56); blade=texture2D(tNoise,vec2(w1.x*1.45,w1.y*.38)).b*.55+texture2D(tNoise,vec2(w1.y*1.7+.3,w1.x*.45)).b*.45; }
    grass*=(.86+.28*n3.g)*(.92+.16*n3.r); grass*=1.+(blade-.5)*1.05*nearK; grass=mix(grass,grass*vec3(1.16,1.10,.78),smoothstep(.56,.70,blade)*nearK*.8);
    float sl=1.-N.y; vec3 ochre=mix(lin(vec3(.74,.57,.37)),lin(vec3(.84,.74,.56)),n2.g); 
    float rock=smoothstep(.045,.135,sl+(n2.b-.5)*.05+(n2.g-.5)*.05);
    float stripe=.86+.22*smoothstep(.35,.65,fract(wN.y*4.7+n2.g*.8)); col=mix(grass,ochre*stripe*(.85+.3*n3.b),rock*.80);
    float hi=smoothstep(4.6,7.5,wN.y+(n2.r-.5)*1.6); col=mix(col,lin(vec3(.80,.76,.67))*(.8+.35*n3.g),hi*.7);
    float shore=wN.y-uSea; float sand=1.-smoothstep(.04,.34,shore+(n2.g-.5)*.22); vec3 sa=lin(vec3(.93,.83,.62))*(.9+.16*n3.b); col=mix(col,sa,sand*vCoast); 
    float bed=smoothstep(.02,.12,vBed); col=mix(col,mix(lin(vec3(.72,.62,.44)),lin(vec3(.50,.47,.36)),smoothstep(.1,.24,vBed))*(.8+.4*n3.b),bed*(1.-.85*vCoast));
    if(shore<-.02&&vCoast>.5) col=mix(col,lin(vec3(.80,.74,.56)),.6)*(.9+.2*n3.b);
    // tiny flowers and stones near the camera
    float nearD=1.-smoothstep(.006,.02,px);
    if(nearD>0.&&sand*vCoast<.5&&rock<.5&&bed<.2){ vec2 q=wN.xz*9.; vec2 c=floor(q); float r=h21(c); vec2 o=vec2(h21(c+3.1),h21(c+7.7))*.6+.2; float d=length(fract(q)-o); if(r>.93-.12*step(.55,n1.g)) col=mix(col,r>.97?lin(vec3(.95,.93,.85)):r>.95?lin(vec3(.85,.28,.20)):lin(vec3(.93,.77,.24)),(1.-smoothstep(.10,.16,d))*nearD*(1.-uSnow)); }
    vec4 soft=texture2D(tSoft,tuv); col=mix(col,lin(vec3(.50,.44,.33)),soft.b*.55); vec4 bk=texture2D(tBake,tuv); col*=1.-bk.r*.62*(1.-uOver);
    float ice=uSnow*smoothstep(.0,.35,N.y-.45+(n2.g-.5)*.5)*step(.0,shore+.02); col=mix(col,vec3(.84,.89,.96)*(.94+.1*n3.g),ice*.95); col*=1.-uWet*.2;
    // tile information
    vec2 tl=vW.xz; vec4 T=texture2D(tTile,tuv); float zid=floor(T.r*255.+.5), hz=floor(T.g*255.+.5);
    vec2 f=fract(tl); vec2 aa=fwidth(tl)*1.2; 
    ${FIELD_CALL}if(zid>.5&&uOver<.5){ vec3 zc=zoneCol(zid); vec2 px1=vec2(1./uSize,0.); 
      float bl=step(.5,abs(texture2D(tTile,tuv-px1.xy).r*255.-zid)), br=step(.5,abs(texture2D(tTile,tuv+px1.xy).r*255.-zid)), bt=step(.5,abs(texture2D(tTile,tuv-px1.yx).r*255.-zid)), bb=step(.5,abs(texture2D(tTile,tuv+px1.yx).r*255.-zid));
      float w=.055; float e=max(max(bl*(1.-smoothstep(w,w+aa.x,f.x)),br*(1.-smoothstep(w,w+aa.x,1.-f.x))),max(bt*(1.-smoothstep(w,w+aa.y,f.y)),bb*(1.-smoothstep(w,w+aa.y,1.-f.y))));
      float furrow=.5+.5*smoothstep(.3,.5,abs(fract((tl.x+tl.y*(mod(zid,2.)<.5?1.:0.))*4.)-.5)*2.)*(1.-smoothstep(.05,.2,aa.x)); float corner=step(max(abs(f.x-.5),abs(f.y-.5)),.40)*step(.36-aa.x*.5,max(abs(f.x-.5),abs(f.y-.5)));
      col=mix(col,zc*(.75+.25*furrow),.40); col=mix(col,mix(zc,vec3(1.),.3),corner*.18*(1.-smoothstep(.02,.09,aa.x))); col=mix(col,zc*1.15+.03,e*.95); emi+=zc*e*uNight*.35; }
    if(uGrid>.01){ vec2 q=min(f,1.-f); float l=1.-smoothstep(0.,aa.x*.9+.008,min(q.x,q.y)); col=mix(col,vec3(.12,.10,.07),l*.24*uGrid*(1.-smoothstep(.12,.35,aa.x))); }
    #ifndef CALM
    if(uHaz>.5){ float hj=floor(texture2D(tTile,tuv+(n3.rg-.5)*.9/uSize).g*255.+.5);
    if(hj==1.||hz==1.){ col*=.22; emi+=vec3(.9,.17,.01)*smoothstep(.52,.75,texture2D(tNoise,wN.xz*.7+uTime*.03).g)*.9; }
    else if(hj==2.) col=mix(col,lin(vec3(.52,.46,.39))*(.6+.7*n3.b),.8);
    else if(hj==3.){ float p=smoothstep(.36,.80,texture2D(tNoise,wN.xz*.5+uTime*.012).g); col=mix(col*.5,lin(vec3(.42,.50,.12)),.45); emi+=vec3(.26,.62,.08)*p*(.35-.05*uNight); }
    else if(hj==6.){ col=mix(col,lin(vec3(.46,.50,.20)),.6); }
    else if(hj==7.){ float t=texture2D(tNoise,wN.xz*.28+vec2(uTime*.010,uTime*.006)).g, t2=texture2D(tNoise,wN.xz*.9-uTime*.01).b; float crust=smoothstep(.47,.60,t+(t2-.5)*.18); col=mix(vec3(.03,.02,.02),vec3(.09,.05,.04),t2); emi+=mix(vec3(1.15,.20,.008),vec3(.07,.006,0.),crust); } }
    if(uOver>.01){ vec4 o=texture2D(tOver,tuv); vec3 pale=mix(vec3(dot(col,vec3(.3,.55,.15))),vec3(.70,.66,.56),.45); col=mix(col,mix(pale,lin(o.rgb)*(.86+.18*n3.g),o.a),uOver); vec2 q=min(f,1.-f); float l=1.-smoothstep(0.,aa.x+.01,min(q.x,q.y)); col*=1.-l*.10*uOver*(1.-smoothstep(.1,.3,aa.x)); emi*=1.-uOver; }
    #endif
  }
  #ifndef CALM
  if(uUnder>.01){ vec2 q=abs(fract(wN.xz)-.5); vec2 aw=fwidth(wN.xz); float l=smoothstep(.5-aw.x*1.3-.01,.5,max(q.x,q.y)); float t=texture2D(tTile,tuv).a*255.; float b=step(1.5,mod(t,4.)); vec3 e=mix(lin(vec3(.27,.20,.17)),lin(vec3(.36,.27,.21)),n2.g)*(.8+.4*n3.g); float cont=smoothstep(.90,1.,fract(wN.y*2.381+.02)); e+=cont*.03; e=mix(e,lin(vec3(.55,.45,.36)),b*.35); e=mix(e,lin(vec3(.62,.52,.42)),l*.30); if(vSide>.5) e=col*.6; col=mix(col,e,uUnder); emi*=1.-uUnder; }
  #endif
  { float g=dot(col,vec3(.30,.59,.11)); vec3 own=col; col=mix(col,g*vec3(.88,1.,1.12),.38*uNight*(1.-uOver)*(1.-uUnder)); if(uNight>.01&&vSide<.5&&!deep) emi+=mix(own,g*vec3(1.12,.98,.86),.5)*townLight(texture2D(tBake,tuv))*(1.-uUnder)*(1.-uOver); } /* by night the eye sees little colour: grass turns grey-blue, and under a lamp warm instead of acid */ emi+=col*uFlash;
  if(vSide<.5) N=normalize(mix(N,fn,.28));
  diffuseColor.rgb=col; totalEmissiveRadiance+=emi;
`;
// The tints on the ground are the same table that maps, legends and icons use, and follow it when safe colours are chosen.
const ZONE_GLSL = 'uniform vec3 uZoneC[9]; vec3 zoneCol(float z){ return lin(uZoneC[int(clamp(z,0.,8.)+.5)]); }';
const zoneTints = { value: ZONE_COLORS.map(() => new Color()) };
function syncZones() { zoneTints.value.forEach((c, i) => { const v = ZONE_COLORS[i]; c.r = (v >> 16) / 255; c.g = (v >> 8 & 255) / 255; c.b = (v & 255) / 255; }); }

const WATER_FRAG = /* glsl */`
  vec3 V=normalize(cameraPosition-vW); vec3 col; float al; vec3 emi=vec3(0.);
  float px=length(fwidth(wN.xz)); float dd=max(vD,0.);
  if(vK>2.5){ // side cut of the sea block
    float t=clamp(dd,0.,1.); col=mix(lin(vec3(.45,.80,.80)),lin(vec3(.09,.38,.50)),t); al=.86; float l=1.-smoothstep(.0,.045,abs(dd-.02)); col=mix(col,vec3(.9,.98,.95),l*.8); col+=.05*texture2D(tNoise,vec2((wN.x+wN.z)*.3,wN.y*.6+uTime*.02)).g;
  } else {
    vec2 fl=vF; float sp=length(fl); vec2 dr=sp>.001?fl/sp:vec2(.35,.2); float sc=vK<1.5?.10:.22;
    vec2 a=wN.xz*sc+uTime*vec2(.006,.004)*(1.+uWind), b=wN.zx*sc*1.9-uTime*vec2(.005,.007);
    vec2 g=(texture2D(tNoise,a).rg-.5)+(texture2D(tNoise,b).gb-.5)*.7; if(px<.08) g+=(texture2D(tNoise,wN.xz*.7+uTime*.02).gb-.5)*.35*(1.-smoothstep(.02,.08,px));
    vec3 N=normalize(vec3(g.x*(.30+.3*uWind),1.,g.y*(.30+.3*uWind)));
    float fk=min(vK,1.), depth=mix(mix(min(dd,vS),vS,smoothstep(.15,.55,dd)),dd*3.,fk); if(vK>1.5) depth=dd*.6; depth+=(texture2D(tNoise,wN.xz*.05).r-.5)*.30*smoothstep(.1,.7,depth);
    // a river turns into sea little by little: fk is the share of fresh water
    vec3 shallow=mix(vec3(.214,.708,.604),vec3(.178,.539,.420),fk), mid=mix(vec3(.015,.342,.420),vec3(.015,.233,.318),fk), deep=mix(vec3(.004,.089,.214),vec3(.010,.162,.273),fk);
    if(vK>1.5){ shallow=lin(vec3(.74,.70,.55)); mid=lin(vec3(.55,.54,.39)); deep=mid; }
    col=mix(shallow,mid,smoothstep(.02,.55,depth)); col=mix(col,deep,smoothstep(.35,1.9,depth));
    al=mix(.50,.95,smoothstep(.0,.55,depth)); if(vK>1.5){ float e=vD+(texture2D(tNoise,wN.xz*.33+uTime*.004).g-.5)*.34; al=(.42+.34*smoothstep(.45,.95,e))*smoothstep(.40,.50,e)*smoothstep(.04,.5,vS); if(al<.01) discard; }
    float fr=pow(1.-max(dot(V,N),0.),4.); vec3 R=reflect(-V,N); col=mix(col,mix(uHorizon,uSky,clamp(R.y*1.4,0.,1.)),(vK>1.5?.30:.10)+.55*fr); if(vK>1.5){ float w=texture2D(tNoise,wN.xz*vec2(.22,.30)+g*.35+uTime*vec2(.012,.007)).g; col=mix(col,lin(vec3(.80,.80,.68)),.42*smoothstep(.55,.68,w)); }
    float cs=vCl; vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.), sheen=pow(nh,42.)*.11; if(sheen>.02&&px<.09) sheen+=smoothstep(.70,.80,texture2D(tNoise,wN.xz*1.9+g*.6+uTime*vec2(.05,-.04)).b)*sheen*4.*(1.-smoothstep(.03,.09,px)); emi+=uSunCol*sheen*cs*(1.-uNight*.8); // a soft path of light, with glints only close by
    if(vK<1.5&&depth<.55){ float cau=smoothstep(.56,.64,texture2D(tNoise,wN.xz*.32+g*.15+uTime*.01).g)*(1.-smoothstep(.1,.55,depth)); col+=cau*.07*(1.-uNight); }
    // foam: lapping line at the shore plus a moving ring
    float nn=dd<.32?texture2D(tNoise,wN.xz*.42+uTime*.012).g:.5; float sh=1.-smoothstep(.015,.055+.03*nn,dd); float ring=dd*7.+uTime*.32+nn*1.3; float rr=smoothstep(.80,.93,fract(ring))*(1.-smoothstep(.04,.30,dd))*step(.42,nn);
    float foam=vK<1.5?mix(max(sh,rr*.75),sh*.45,smoothstep(.0,.2,vK))*(1.-.8*smoothstep(.02,.2,vK)*(1.-smoothstep(.85,1.,vK))):0.; if(sp>.05){ // running water stays clear: streaks of white where the bed drops, a full veil only on a real fall
      vec4 wt=vec4(abs(dr.x),abs(dr.y),abs(dr.x+dr.y)*.7071,abs(dr.x-dr.y)*.7071); wt*=wt; wt*=wt; wt*=wt; wt/=dot(wt,vec4(1.)); vec2 p=wN.xz; vec4 sg=vec4(sign(dr.x),sign(dr.y),sign(dr.x+dr.y),sign(dr.x-dr.y))*uTime*.28; float d1=(p.x+p.y)*.7071, d2=(p.x-p.y)*.7071;
      vec2 u1=vec2(p.y,p.x)*vec2(1.3,.15)-vec2(0.,sg.x), u2=vec2(p.x,p.y)*vec2(1.3,.15)-vec2(0.,sg.y), u3=vec2(d2,d1)*vec2(1.3,.15)-vec2(0.,sg.z), u4=vec2(d1,d2)*vec2(1.3,.15)-vec2(0.,sg.w); float st=wt.x*texture2D(tNoise,u1).g+wt.y*texture2D(tNoise,u2).g+wt.z*texture2D(tNoise,u3).g+wt.w*texture2D(tNoise,u4).g;
      st=st*.72+.28*texture2D(tNoise,wN.xz*.8-dr*uTime*.10).b; float drop=smoothstep(.62,1.25,sp), k=smoothstep(.05,.42,sp), edge=mix(.68,.54,k)-.30*drop+(texture2D(tNoise,wN.xz*.045).g-.5)*.16; col=mix(col,lin(vec3(.36,.72,.74)),k*.45); foam=max(foam,(smoothstep(edge,edge+.13,st)*(.30+.45*k)+drop*.35)*(1.-uOver*.75)*(1.-uUnder*.8)); }
    
    if(vK<.5&&uWind>.45&&px<.3){ vec2 wq=vec2(dot(wN.xz,vec2(.86,.5)),dot(wN.xz,vec2(-.5,.86))); float wc=smoothstep(.63,.80,texture2D(tNoise,wq*vec2(.16,.30)+uTime*vec2(.004,.02)).g*.75+.25*texture2D(tNoise,wq*vec2(.6,.9)-uTime*.01).b)*smoothstep(.45,1.1,uWind)*step(vK,.5)*(1.-smoothstep(.05,.30,px)); foam=max(foam,wc*.55); }
    col=mix(col,vec3(.93,.97,.95),foam*.92); al=max(al,foam*.95);
    col*=1.-uNight*.25; if(uNight>.01) emi+=townLight(texture2D(tBake,(vW.xz+g*1.4)/uSize))*(.10+.5*fr);
  }
  if(uOver>.01){ col=mix(col,lin(vec3(.60,.74,.76)),uOver*.8); }
  if(uUnder>.01){ col=mix(col,lin(vec3(.18,.30,.38)),uUnder*.8); al=mix(al,.55,uUnder); }
  emi+=col*uFlash; diffuseColor=vec4(col,al); totalEmissiveRadiance+=emi;
`;

const FAN = 8, _ring = new Int32Array(FAN * 4), FINE = [.0001, .2, .4, .6, .8, .9999], smooth = v => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
/** A job in steps done in one go: its result. */
const all = job => { for (;;) { const r = job.next(); if (r.done) return r.value; } };
export class Terrain {
  constructor(world, U, scene, lazy = false) {
    this.world = world; this.U = U; this.group = new Group(); this.group.name = 'terrain'; scene.add(this.group);
    const vp = 'attribute vec4 aX; varying vec3 vNw; varying float vSide,vBed,vCoast,vTop;';
    const ground = calm => { const m = patched(U, {}, 'terrain' + calm, { vPars: vp, vMain: 'vNw=normal; vSide=aX.x; vBed=aX.y; vCoast=aX.z; vTop=aX.w*16.-2.;', fPars: 'varying vec3 vNw; varying float vSide,vBed,vCoast,vTop;' + ZONE_GLSL + FIELD_GLSL, fMain: '', normal: 'N', uniforms: { uZoneC: zoneTints, ...FIELD_UNIFORMS } }); if (calm) m.defines = { CALM: 1 };
      // terrain colour needs `normal`, so it is injected after the normal is known
      const base = m.onBeforeCompile; m.onBeforeCompile = s => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', TERRAIN_FRAG); }; return m; };
    // the everyday ground leaves out data maps, the underground and burnt or flooded tiles: a shorter program for a graphics card that has to run it on half the screen
    this.mat = ground(''); this.calmMat = ground('Calm'); this.syncZones = syncZones; syncZones();
    this.waterMat = patched(U, { transparent: true, depthWrite: false }, 'water', { vPars: 'attribute vec4 aF; attribute vec2 aK; varying float vD,vK,vS; varying vec2 vF;', vMain: 'vD=aF.z; vS=aF.w; vK=aK.x; vF=aF.xy; if(aK.x<1.){ float q=sin(uTime*.8+(position.x-uOrg.x)*.35+(position.z-uOrg.y)*.22)*.018*(1.-aK.x); transformed.y+=q; vD+=q; }', fPars: 'varying float vD,vK,vS; varying vec2 vF;', fMain: '', normal: 'vec3(0.,1.,0.)' });
    const wb = this.waterMat.onBeforeCompile; this.waterMat.onBeforeCompile = s => { wb(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', WATER_FRAG); };
    U.uSea.value = world.seaLevel * HS - DROP;
    const N = world.size * world.size; this.grid = new Grid(world, CHUNK); this.nc = this.grid.nc; this.hard = new Uint8Array(N); /* 0: not worked out yet, else the answer + 1 */ this.wet = new Uint8Array(N); /* the water of the last drawing */ this.soft = new Float32Array(N); this.softOk = new Uint8Array(this.nc * this.nc); this.beds = new Map(); this.eye = null;
    this.chunks = []; this.waters = []; this.calm = true; // one mesh per chunk of known land, made when it is first drawn
    this.land = new Queue(this.grid, c => this.chunkSteps(c), (c, g) => this.showGround(c, g)); this.sea = new Queue(this.grid, c => this.poolSteps(c), (c, g) => this.showWater(c, g));
    const let_go = L => c => { const m = L[c]; if (!m) return; delete L[c]; m.geometry.dispose(); this.group.remove(m); }; this.land.drop = let_go(this.chunks); this.sea.drop = let_go(this.waters);
    for (const c of this.known()) { this.land.add(c); this.sea.add(c); } if (!lazy) this.flush(Infinity);
  }
  get dirty() { return this.land.dirty; } get pools() { return this.sea.dirty; }
  known(b) { return this.grid.known(b); }
  whole() { const w = this.world; return { x0: w.x0, y0: w.y0, w: w.w, h: w.h }; }
  showGround(c, g) { let m = this.chunks[c]; if (!m) { m = this.chunks[c] = new Mesh(g, this.calm ? this.calmMat : this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); } else { m.geometry.dispose(); m.geometry = g; } }
  showWater(c, g) { let m = this.waters[c]; if (!m) { if (!g) return; m = this.waters[c] = new Mesh(g, this.waterMat); m.receiveShadow = true; m.renderOrder = 3; m.matrixAutoUpdate = false; m.updateMatrixWorld(true); this.group.add(live(m)); } else { m.geometry.dispose(); m.geometry = g || blankGeometry(); } m.visible = !!g; }
  /** The card has lost everything: the shapes are made again from the world, those let go cannot be sent. */
  renew() { for (const m of [...this.chunks, ...this.waters]) if (m) { m.geometry = blankGeometry(); if (m.renderOrder === 3) m.visible = false; } for (const c of this.known()) { this.land.add(c); this.sea.add(c); } }
  /** All the water again: a flood, a new level of the sea. */
  get waterDirty() { return this.pools.size > 0; } set waterDirty(v) { if (v) for (const c of this.known()) this.sea.add(c); else this.pools.clear(); }
  get water() { return this.waters.find(Boolean); }
  /** 1 for a beach cut down to sea level, 2 for a harbour or a tide pool: its ground is dug to the sea bed and the sea runs in. */
  loweredAt(x, y) { const w = this.world, id = w.bld[y * w.size + x]; return id > 0 ? lowered(w, w.buildings.get(id)) : 0; }
  /** Picks the program: the long one only while something needs it. */
  setCalm(on) { if (this.calm === on) return; this.calm = on; const m = on ? this.calmMat : this.mat; this.chunks.forEach(c => { c.material = m; }); }
  isWater(x, y) { const w = this.world, n = w.size; x = x < w.x0 ? w.x0 : x >= w.x1 ? w.x1 - 1 : x; y = y < w.y0 ? w.y0 : y >= w.y1 ? w.y1 - 1 : y; return w.water[y * n + x] > 0; }
  // tiles whose ground must stay put: built-up land and ground away from any shore
  hardAt(x, y) {
    const w = this.world, n = w.size; x = x < w.x0 ? w.x0 : x >= w.x1 ? w.x1 - 1 : x; y = y < w.y0 ? w.y0 : y >= w.y1 ? w.y1 - 1 : y; const i = y * n + x; let h = this.hard[i]; if (h) return h - 1;
    if (w.water[i]) h = 0; else if (w.net[i] & ~NET.WIRE || w.bld[i]) h = 1; /* a cable passes over a bank without shaping it */ else { let sea = 0, fresh = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (w.inb(x + a, y + b)) { const t = w.water[(y + b) * n + x + a]; if (t === WATER.SEA) sea = 1; else if (t) fresh = 1; } h = sea || fresh ? 0 : 1; } this.hard[i] = h + 1; return h;
  }
  shoreKind(x, y) { const w = this.world; let f = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (w.inb(x + a, y + b)) { const t = w.water[(y + b) * w.size + x + a]; if (t === WATER.SEA) return t; if (t) f = t; } return f; }
  /** Share of water around a tile, from about 0 to 1: the mask of the map smoothed twice and sharpened once, so that a slanting river has the banks
   * of a river and not the steps of its tiles, and yet a stream one tile wide does not dry up. */
  wetness(x, y) {
    const w = this.world, n = w.size; x = x < w.x0 ? w.x0 : x >= w.x1 ? w.x1 - 1 : x; y = y < w.y0 ? w.y0 : y >= w.y1 ? w.y1 - 1 : y; const c = (y / CHUNK | 0) * this.nc + (x / CHUNK | 0); if (!this.softOk[c]) this.soften(c); return this.soft[y * n + x];
  }
  soften(c) {
    const w = this.world, n = w.size, wat = w.water, { x0, y0, x1, y1 } = this.grid.rect(c); this.softOk[c] = 1;
    // worked out on a window two tiles wider than what it must give; at the border of the land the last tile counts for those beyond
    const X = Math.max(w.x0, x0 - 2), Y = Math.max(w.y0, y0 - 2), W = Math.min(w.x1, x1 + 2) - X, H = Math.min(w.y1, y1 + 2) - Y, N = W * H, a = new Float32Array(N), b = new Float32Array(N), t = new Float32Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = wat[(Y + y) * n + X + x] ? 1 : 0;
    const blur = (p, q) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; t[i] = (p[x ? i - 1 : i] + p[x < W - 1 ? i + 1 : i] + 2 * p[i]) / 4; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; q[i] = (t[y ? i - W : i] + t[y < H - 1 ? i + W : i] + 2 * t[i]) / 4; } };
    blur(a, b); blur(b, a); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y - Y) * W + x - X; this.soft[y * n + x] = 2 * b[i] - a[i]; }
  }
  // depth of the sculpted bed: a blurred water mask shared by sea and beach tiles, so the coast loses the grid staircase
  carve(px, py) {
    const ix = Math.floor(px), iy = Math.floor(py); if (this.hardAt(ix, iy)) return 0; let d = .42, f = 0;
    for (let y = iy - 1; y <= iy + 1; y++) for (let x = ix - 1; x <= ix + 1; x++) if (this.hardAt(x, y)) { const q = Math.hypot(Math.max(x - px, 0, px - x - 1), Math.max(y - py, 0, py - y - 1)); if (q < d) d = q; }
    if (d <= 0) return 0; for (let y = iy - 2; y <= iy + 2; y++) { const a = Math.abs(py - y - .5), ky = a < .5 ? .75 - a * a : a < 1.5 ? .5 * (1.5 - a) * (1.5 - a) : 0; if (ky) for (let x = ix - 2; x <= ix + 2; x++) { const c = Math.abs(px - x - .5), kx = c < .5 ? .75 - c * c : c < 1.5 ? .5 * (1.5 - c) * (1.5 - c) : 0; if (kx) f += kx * ky * this.wetness(x, y); } }
    return .27 * Math.min(smooth(d / .42), smooth((f - .38) / .32));
  }
  /** The bed of a finely drawn tile at its 6 x 6 points, by rows: ground and water ask for the same ones. */
  bed(x, y) {
    const i = y * this.world.size + x; let b = this.beds.get(i); if (b) return b; if (this.beds.size > 3000) this.beds.clear(); this.beds.set(i, b = new Float32Array(36)); if (this.hardAt(x, y)) return b;
    for (let q = 0; q < 6; q++) for (let p = 0; p < 6; p++) b[q * 6 + p] = this.carve(x + FINE[p], y + FINE[q]); return b;
  }
  /** Is all this and what lies within 4 tiles open sea? Its bed is dug to the full there, and nothing about it needs working out. */
  open(x0, y0, x1, y1) { const w = this.world, n = w.size, T = w.water, a = Math.max(w.x0, x0 - 4), b = Math.min(w.x1, x1 + 4), c = Math.max(w.y0, y0 - 4), d = Math.min(w.y1, y1 + 4), sea = w.seaLevel; for (let y = c; y < d; y++) for (let i = y * n + a, to = y * n + b; i < to; i++) if (T[i] !== WATER.SEA || w.bld[i]) return false; const m = n + 1, H = w.height; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (H[y * m + x] >= sea) return false; return true; }
  /** Have all corners of these tiles, and those around them, one height? */
  level(x0, y0, x1, y1) { const w = this.world, m = w.size + 1, H = w.height, h = H[y0 * m + x0]; for (let y = Math.max(w.y0, y0 - 1); y <= Math.min(w.y1, y1 + 1); y++) for (let x = Math.max(w.x0, x0 - 1); x <= Math.min(w.x1, x1 + 1); x++) if (H[y * m + x] !== h) return false; return true; }
  /** The open sea is drawn in squares of 8 tiles: a fan from the middle to every point of the border, so that nothing beside it shows a crack. fn: point of a corner -> its number. */
  fan(S, x, y, at) { const c = at(x + FAN / 2, y + FAN / 2), L = _ring; for (let k = 0; k < FAN; k++) { L[k] = at(x, y + k); L[FAN + k] = at(x + k, y + FAN); L[FAN * 2 + k] = at(x + FAN, y + FAN - k); L[FAN * 3 + k] = at(x + FAN - k, y); } for (let k = 0; k < FAN * 4; k++) S.tri(L[k], L[(k + 1) % (FAN * 4)], c); }
  // coast and river tiles get a finer mesh; the open sea and dry land stay a single quad
  subOf(x, y) { const w = this.world, n = w.size, t = w.water[y * n + x]; if (t === WATER.FRESH) return 5; if (!t) return this.hardAt(x, y) ? 1 : 5; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (w.inb(x + i, y + j) && w.water[(y + j) * n + x + i] !== WATER.SEA) return 5; return 1; }
  ground(px, py) { const w = this.world, e = w.elevation(px, py), x = Math.min(w.x1 - 1, px | 0), y = Math.min(w.y1 - 1, py | 0); return x >= w.x0 && y >= w.y0 ? e - this.carve(px, py) : e; }
  normalAt(x, y, o = [0, 0, 0]) { const w = this.world, H = w.height, m = w.size + 1, a = x < w.x1 ? x + 1 : x, b = x > w.x0 ? x - 1 : x, c = y < w.y1 ? y + 1 : y, d = y > w.y0 ? y - 1 : y, dx = (H[y * m + a] - H[y * m + b]) * HS / 2, dz = (H[c * m + x] - H[d * m + x]) * HS / 2, l = Math.sqrt(dx * dx + 1 + dz * dz); o[0] = -dx / l; o[1] = 1 / l; o[2] = -dz / l; return o; }
  buildChunk(ci) { this.land.build(ci); }
  *chunkSteps(ci) {
    const w = this.world, n = w.size, C = this.grid.rect(ci), S = Shape.take('ground'), sea = w.seaLevel, H = w.height, hm = n + 1, m = CHUNK + 1, at = new Int32Array(m * m).fill(-1), sand = new Uint8Array(m * m).fill(255), N = new Float32Array(m * m * 3), done = new Uint8Array(CHUNK * CHUNK);
    for (let y = C.y0; y <= C.y1; y++) for (let x = C.x0; x <= C.x1; x++) { this.normalAt(x, y, _n); const o = ((y - C.y0) * m + x - C.x0) * 3; N[o] = _n[0]; N[o + 1] = _n[1]; N[o + 2] = _n[2]; } yield;
    const coast = (x, y) => { const k = (y - C.y0) * m + x - C.x0; if (sand[k] !== 255) return sand[k]; let v = 0; for (let j = Math.max(w.y0, y - 2); j <= Math.min(w.y1 - 1, y + 1) && !v; j++) for (let i = Math.max(w.x0, x - 2); i <= Math.min(w.x1 - 1, x + 1); i++) if (w.water[j * n + i] === WATER.SEA) { v = 1; break; } return sand[k] = v; };
    // a corner of the plain ground: one point for all the tiles that meet in it, unless their beds are dug to different depths
    const corner = (x, y, dug) => { const k = (y - C.y0) * m + x - C.x0, h = Math.fround(H[y * hm + x] * HS - dug); let i = at[k]; if (i >= 0 && S.a.position[i * 3 + 1] === h) return i; i = S.land(x, h, y, N[k * 3], N[k * 3 + 1], N[k * 3 + 2], 0, 0, coast(x, y)); if (at[k] < 0) at[k] = i; return i; };
    const deep = (x, y) => corner(x, y, .27);
    for (let y = Math.ceil(C.y0 / FAN) * FAN; y + FAN <= C.y1; y += FAN) { for (let x = Math.ceil(C.x0 / FAN) * FAN; x + FAN <= C.x1; x += FAN) { if (w.water[y * n + x] !== WATER.SEA || !this.open(x, y, x + FAN, y + FAN)) continue; const flat = this.level(x, y, x + FAN, y + FAN); if (flat) this.fan(S, x, y, deep); for (let b = y; b < y + FAN; b++) for (let a = x; a < x + FAN; a++) done[(b - C.y0) * CHUNK + a - C.x0] = flat ? 1 : 2; } yield; }
    for (let y = C.y0; y < C.y1; y++) for (let x = C.x0; x < C.x1; x++) {
      if ((x & 7) === 0) yield; const known = done[(y - C.y0) * CHUNK + x - C.x0]; if (known === 1) continue;
      const c0 = y * hm + x, a = H[c0], b = H[c0 + 1], c = H[c0 + hm + 1], d = H[c0 + hm], flip = Math.abs(a - c) > Math.abs(b - d), wt = w.water[y * n + x]; // split along the flatter diagonal
      if (known) { S.quad(deep(x, y), deep(x, y + 1), deep(x + 1, y + 1), deep(x + 1, y), flip); continue; }
      const low = w.bld[y * n + x] ? this.loweredAt(x, y) : 0; if (low) { const h = sea * HS - (low > 1 ? .42 : .002); S.quad(S.land(x, h, y, 0, 1, 0, 0, .4, 1), S.land(x, h, y + 1, 0, 1, 0, 0, .4, 1), S.land(x + 1, h, y + 1, 0, 1, 0, 0, .4, 1), S.land(x + 1, h, y, 0, 1, 0, 0, .4, 1)); continue; }
      if (this.subOf(x, y) === 1) {
        if (!wt) S.quad(corner(x, y, 0), corner(x, y + 1, 0), corner(x + 1, y + 1, 0), corner(x + 1, y, 0), flip);
        else { const e = 1e-6; S.quad(corner(x, y, this.carve(x + e, y + e)), corner(x, y + 1, this.carve(x + e, y + 1 - e)), corner(x + 1, y + 1, this.carve(x + 1 - e, y + 1 - e)), corner(x + 1, y, this.carve(x + 1 - e, y + e)), flip); } continue;
      }
      const B = this.bed(x, y), k0 = (y - C.y0) * m + x - C.x0, A = k0 * 3, Q = A + 3, D = (k0 + m) * 3, E = D + 3, s0 = coast(x, y), s1 = coast(x + 1, y), s2 = coast(x + 1, y + 1), s3 = coast(x, y + 1), first = S.n;
      for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const u = i / 5, v = j / 5, p = (1 - u) * (1 - v), q = u * (1 - v), r = u * v, s = (1 - u) * v, dug = B[j * 6 + i]; S.land(x + u, (a * p + b * q + c * r + d * s) * HS - dug, y + v, N[A] * p + N[Q] * q + N[E] * r + N[D] * s, N[A + 1] * p + N[Q + 1] * q + N[E + 1] * r + N[D + 1] * s, N[A + 2] * p + N[Q + 2] * q + N[E + 2] * r + N[D + 2] * s, 0, dug, s0 * p + s1 * q + s2 * r + s3 * s); }
      for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const o = first + j * 6 + i; S.quad(o, o + 6, o + 7, o + 1); }
    }
    // the cut at the border of the model
    const skirt = (x, y, ax, ay, bx, by, nx, nz) => { const wt = w.water[y * n + x], sub = this.subOf(x, y); let l0 = -1, l1 = -1; for (let q = 0; q <= 5; q++) { const t = q / 5, px = ax + (bx - ax) * t, py = ay + (by - ay) * t, h = this.edgeY(x, y, px, py, wt, sub, t), i = S.land(px, BASE, py, nx, 0, nz, 1, 0, 0, h), j = S.land(px, h, py, nx, 0, nz, 1, 0, 0, h); if (q) S.quad(l0, i, j, l1); l0 = i; l1 = j; } };
    if (C.y0 === w.y0) for (let x = C.x0; x < C.x1; x++) skirt(x, w.y0, x + 1, w.y0, x, w.y0, 0, -1); yield; if (C.y1 === w.y1) for (let x = C.x0; x < C.x1; x++) skirt(x, w.y1 - 1, x, w.y1, x + 1, w.y1, 0, 1); yield;
    if (C.x0 === w.x0) for (let y = C.y0; y < C.y1; y++) skirt(w.x0, y, w.x0, y, w.x0, y + 1, -1, 0); yield; if (C.x1 === w.x1) for (let y = C.y0; y < C.y1; y++) skirt(w.x1 - 1, y, w.x1, y + 1, w.x1, y, 1, 0); yield;
    return S.close();
  }
  edgeY(x, y, px, py, wt, sub, t) {
    const w = this.world, e = w.elevation(px, py); const u = Math.max(0, Math.min(1, px - x)), v = Math.max(0, Math.min(1, py - y)), [a, b, c, d] = w.corners(x, y); const h = ((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v) * HS;
    if (!wt && this.hardAt(x, y)) return h; const k = (X, Y) => this.carve(x + Math.min(.9999, Math.max(.0001, X - x)), y + Math.min(.9999, Math.max(.0001, Y - y)));
    if (sub > 1) return h - k(px, py);
    const horiz = v < 1e-6 || v > 1 - 1e-6; return h - (horiz ? k(x, py) * (1 - u) + k(x + 1, py) * u : k(px, y) * (1 - v) + k(px, y + 1) * v);
  }
  // surface of the nearest river tile, so a softened bank carries the level of its own stream
  freshAt(px, py) { const w = this.world, X = Math.floor(px), Y = Math.floor(py); let bd = 9, bx = 0, by = 0, bi = -1; for (let y = Y - 1; y <= Y + 1; y++) for (let x = X - 1; x <= X + 1; x++) if (w.inb(x, y) && w.water[y * w.size + x] === WATER.FRESH) { const cx = Math.max(x, Math.min(x + 1, px)), cy = Math.max(y, Math.min(y + 1, py)), d = Math.hypot(px - cx, py - cy); if (d < bd - 1e-5 /* between two as near, the first: not whichever the rounding of a wide frame prefers */) { bd = d; bx = cx; by = cy; bi = y * w.size + x; } } return bi < 0 ? null : [w.elevation(bx, by) - DROP, bi]; }
  flowField(V) { return all(this.flowSteps(V)); }
  *flowSteps(V = this.whole()) {
    const w = this.world, n = w.size, m = V.w + 1, M = V.h + 1; let a = new Float32Array(m * M * 2), b = new Float32Array(m * M * 2); const on = new Uint8Array(m * M), L = []; let any = false;
    for (let y = 0; y < M; y++) { if (y % 12 === 11) yield; for (let x = 0; x < m; x++) { let fx = 0, fz = 0, k = 0; for (let j = Math.max(0, y - 1); j <= Math.min(V.h - 1, y); j++) for (let i = Math.max(0, x - 1); i <= Math.min(V.w - 1, x); i++) if (w.water[(V.y0 + j) * n + V.x0 + i] === WATER.FRESH) { const c = w.corners(V.x0 + i, V.y0 + j); fx -= ((c[1] + c[2]) - (c[0] + c[3])) * HS / 2; fz -= ((c[3] + c[2]) - (c[0] + c[1])) * HS / 2; k++; } if (!k) continue; const o = y * m + x; on[o] = 1; L.push(o); a[o * 2] = fx / k; a[o * 2 + 1] = fz / k; any ||= fx !== 0 || fz !== 0; } }
    if (any) for (let p = 0; p < 3; p++) { yield; for (const o of L) { let X = a[o * 2] * 2, Z = a[o * 2 + 1] * 2, k = 2; const x = o % m, y = o / m | 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j || x + i < 0 || x + i >= m || y + j < 0 || y + j >= M) continue; const q = o + j * m + i; if (!on[q]) continue; const g = i && j ? .5 : 1; X += a[q * 2] * g; Z += a[q * 2 + 1] * g; k += g; } b[o * 2] = X / k; b[o * 2 + 1] = Z / k; } [a, b] = [b, a]; }
    // the foam runs out into the sea for a tile or two instead of stopping on the line of the mouth
    if (any) for (let p = 0; p < 2; p++) { yield; const add = []; for (let y = 0; y < M; y++) for (let x = 0; x < m; x++) { const o = y * m + x; if (on[o]) continue; let X = 0, Z = 0, k = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (x + i < 0 || x + i >= m || y + j < 0 || y + j >= M) continue; const q = o + j * m + i; if (on[q]) { X += a[q * 2]; Z += a[q * 2 + 1]; k++; } } if (k) add.push(o, X / k * .45, Z / k * .45); } for (let i = 0; i < add.length; i += 3) { on[add[i]] = 1; a[add[i] * 2] = add[i + 1]; a[add[i] * 2 + 1] = add[i + 2]; } }
    return a;
  }
  // sea depth at the tile corners, blurred: the terraces of the sea floor must not show through the colour
  seaDepth(V) { return all(this.depthSteps(V)); }
  *depthSteps(V = this.whole()) { const w = this.world, m = V.w + 1, M = V.h + 1, y0 = w.seaLevel * HS - DROP; let a = new Float32Array(m * M), b = new Float32Array(m * M); for (let y = 0; y < M; y++) for (let x = 0; x < m; x++) a[y * m + x] = Math.max(0, y0 - w.corner(V.x0 + x, V.y0 + y) * HS); const c = v => v < 0 ? 0 : v >= m ? m - 1 : v, e = v => v < 0 ? 0 : v >= M ? M - 1 : v; for (let p = 0; p < 8; p++) { yield; const ax = p & 1; for (let y = 0; y < M; y++) for (let x = 0; x < m; x++) { const s = d => ax ? a[e(y + d) * m + x] : a[y * m + c(x + d)]; b[y * m + x] = (s(-2) + s(2) + 4 * (s(-1) + s(1)) + 6 * s(0)) / 16; } [a, b] = [b, a]; } return a; }
  /** Share of fresh water of every wet tile, blurred along the water only (-1 on dry land): rivers meet the sea without a seam. Null when there is no river mouth. */
  mouths(V) { return all(this.mouthSteps(V)); }
  *mouthSteps(V = this.whole()) {
    const w = this.world, n = V.w, h = V.h, N = n * h, wat = new Uint8Array(N); let any = false; for (let y = 0; y < h; y++) wat.set(w.water.subarray((V.y0 + y) * w.size + V.x0, (V.y0 + y) * w.size + V.x0 + n), y * n);
    for (let i = 0; i < N && !any; i++) if (wat[i] === WATER.FRESH) any = i % n > 0 && wat[i - 1] === WATER.SEA || i % n < n - 1 && wat[i + 1] === WATER.SEA || wat[i - n] === WATER.SEA || wat[i + n] === WATER.SEA; if (!any) return null;
    let a = new Float32Array(N), b = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = wat[i] === WATER.FRESH ? 1 : wat[i] === WATER.SEA ? 0 : -1;
    for (let p = 0; p < 10; p++) { if (p % 3 === 0) yield; for (let y = 0; y < h; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (a[i] < 0) { b[i] = -1; continue; } let s = a[i], k = 1; if (x && a[i - 1] >= 0) { s += a[i - 1]; k++; } if (x < n - 1 && a[i + 1] >= 0) { s += a[i + 1]; k++; } if (y && a[i - n] >= 0) { s += a[i - n]; k++; } if (y < h - 1 && a[i + n] >= 0) { s += a[i + n]; k++; } b[i] = s / k; } [a, b] = [b, a]; } return a;
  }
  waterY(x, y) { const w = this.world, k = w.water[w.idx(x, y)]; return k === WATER.FRESH ? w.elevation(x + .5, y + .5) - DROP : w.seaLevel * HS - DROP; }
  buildWater() { this.sea.finish(); while (this.sea.step(null)); }
  /** The water of one chunk. Its blurred fields are worked out on a window 12 tiles wider, more than any of them reaches: neighbours meet without a seam. */
  *poolSteps(ci) {
    const w = this.world, n = w.size, C = this.grid.rect(ci), hm = n + 1, H = w.height; if (C.x0 >= C.x1 || C.y0 >= C.y1) return null;
    const near = this.nearWater(C.x0, C.y0, C.x1 - 1, C.y1 - 1); for (let y = C.y0; y < C.y1; y++) this.wet.set(w.water.subarray(y * n + C.x0, y * n + C.x1), y * n + C.x0); if (!near) return null;
    const V = { x0: Math.max(w.x0, C.x0 - 12), y0: Math.max(w.y0, C.y0 - 12) }; V.w = Math.min(w.x1, C.x1 + 12) - V.x0; V.h = Math.min(w.y1, C.y1 + 12) - V.y0; const vm = V.w + 1;
    yield; const SD = yield* this.depthSteps(V); yield; const FL = yield* this.flowSteps(V); yield; const MO = yield* this.mouthSteps(V); yield; let FM = false; for (let y = Math.max(w.y0, C.y0 - 2); y < Math.min(w.y1, C.y1 + 2) && !FM; y++) for (let i = y * n + Math.max(w.x0, C.x0 - 2), to = y * n + Math.min(w.x1, C.x1 + 2); i < to; i++) if (w.hazard[i] === HAZ.FLOOD) { FM = true; break; }
    const S = Shape.take('water'), seaY = w.seaLevel * HS - DROP, m = CHUNK + 1, at = new Int32Array(m * m).fill(-1), dep = new Float64Array(m * m), done = new Uint8Array(CHUNK * CHUNK), sd = (x, z) => { const X = Math.max(C.x0, Math.min(C.x1 - 1, x | 0)), Z = Math.max(C.y0, Math.min(C.y1 - 1, z | 0)), u = Math.max(0, Math.min(1, x - X)), v = Math.max(0, Math.min(1, z - Z)), k = (Z - V.y0) * vm + X - V.x0; return (SD[k] * (1 - u) + SD[k + 1] * u) * (1 - v) + (SD[k + vm] * (1 - u) + SD[k + vm + 1] * u) * v; };
    const put = (x, y, z, d, k, fx, fz, over = d) => S.wave(x, y, z, d, k, fx, fz, k > 1 ? over : sd(x, z));
    const share = (px, py) => { if (!MO) return -1; const ix = Math.floor(px), iy = Math.floor(py); let a = 0, b = 0; for (let y = iy - 1; y <= iy + 1; y++) { const e = Math.abs(py - y - .5), ky = e < .5 ? .75 - e * e : e < 1.5 ? .5 * (1.5 - e) * (1.5 - e) : 0; if (ky) for (let x = ix - 1; x <= ix + 1; x++) { const c = Math.abs(px - x - .5), kx = c < .5 ? .75 - c * c : c < 1.5 ? .5 * (1.5 - c) * (1.5 - c) : 0; if (!kx || !w.inb(x, y)) continue; const v = MO[(y - V.y0) * V.w + x - V.x0]; if (v >= 0) { a += v * kx * ky; b += kx * ky; } } } return b ? Math.min(.999, a / b) : -1; }, kind = (px, py, d) => { const v = share(px, py); return v < 0 ? d : v; };
    // the open sea: one point where tiles meet; where nothing can be seen through it, squares of 8 tiles
    const corner = (x, y, dug) => { const k = (y - C.y0) * m + x - C.x0, d = seaY - H[y * hm + x] * HS + dug; let i = at[k]; if (i >= 0 && dep[k] === d) return i; const f = ((y - V.y0) * vm + x - V.x0) * 2; i = put(x, seaY, y, d, kind(x, y, 0), FL[f], FL[f + 1]); if (at[k] < 0) { at[k] = i; dep[k] = d; } return i; }, deep = (x, y) => corner(x, y, .27);
    const salt = (x, y) => { if (MO) for (let b = Math.max(0, y - V.y0 - 1); b <= Math.min(V.h - 1, y - V.y0 + FAN); b++) for (let a = Math.max(0, x - V.x0 - 1); a <= Math.min(V.w - 1, x - V.x0 + FAN); a++) if (MO[b * V.w + a] > .0005) return false; return true; };
    for (let y = Math.ceil(C.y0 / FAN) * FAN; y + FAN <= C.y1; y += FAN) { for (let x = Math.ceil(C.x0 / FAN) * FAN; x + FAN <= C.x1; x += FAN) { if (w.water[y * n + x] !== WATER.SEA || !this.open(x, y, x + FAN, y + FAN) || FM && this.floodIn(x, y, x + FAN, y + FAN)) continue; const plain = salt(x, y); if (plain) this.fan(S, x, y, deep); for (let b = y; b < y + FAN; b++) for (let a = x; a < x + FAN; a++) done[(b - C.y0) * CHUNK + a - C.x0] = plain ? 1 : 2; } yield; }
    // the slope of running water at the tile corners, spread along the stream: a one-level drop on a slanting river is a staircase of tiles, the foam must cross it as one band
    for (let y = C.y0; y < C.y1; y++) for (let x = C.x0; x < C.x1; x++) {
      if ((x & 7) === 0) yield; const i = y * n + x, t = w.water[i], known = done[(y - C.y0) * CHUNK + x - C.x0]; if (known === 1) continue; if (known) { S.quad(deep(x, y), deep(x, y + 1), deep(x + 1, y + 1), deep(x + 1, y)); continue; }
      if (w.bld[i] && this.loweredAt(x, y) > 1) { S.quad(put(x, seaY, y, .33, 0, 0, 0), put(x, seaY, y + 1, .33, 0, 0, 0), put(x + 1, seaY, y + 1, .33, 0, 0, 0), put(x + 1, seaY, y, .33, 0, 0, 0)); continue; }
      const beach = !t && !this.hardAt(x, y) ? this.shoreKind(x, y) : 0, muddy = FM ? this.floodNear(x, y) : 0; if (!t && !muddy && !beach) continue; const h0 = y * hm + x, ca = H[h0], cb = H[h0 + 1], cc = H[h0 + hm + 1], cd = H[h0 + hm];
      if (t === WATER.SEA && this.subOf(x, y) === 1) { const e = 1e-4; S.quad(corner(x, y, this.carve(x + e, y + e)), corner(x, y + 1, this.carve(x + e, y + 1 - e)), corner(x + 1, y + 1, this.carve(x + 1 - e, y + 1 - e)), corner(x + 1, y, this.carve(x + 1 - e, y + e))); }
      else if (t || beach) {
        const B = this.bed(x, y), f0 = ((y - V.y0) * vm + x - V.x0) * 2, f1 = f0 + 2, f3 = f0 + vm * 2, f2 = f3 + 2, first = S.n, salty = t === WATER.SEA || beach === WATER.SEA; for (let q = 0; q < 6; q++) for (let p = 0; p < 6; p++) {
          const U = p / 5, W = q / 5, k0 = (1 - U) * (1 - W), k1 = U * (1 - W), k2 = U * W, k3 = (1 - U) * W, h = (ca * k0 + cb * k1 + cc * k2 + cd * k3) * HS, cv = B[q * 6 + p], fx = FL[f0] * k0 + FL[f1] * k1 + FL[f2] * k2 + FL[f3] * k3, fz = FL[f0 + 1] * k0 + FL[f1 + 1] * k1 + FL[f2 + 1] * k2 + FL[f3 + 1] * k3;
          if (salty) put(x + U, seaY, y + W, seaY - h + cv, kind(x + U, y + W, 0), fx, fz); else if (t) put(x + U, h - DROP, y + W, cv - DROP, kind(x + U, y + W, 1), fx, fz); else { const F = this.freshAt(x + FINE[p], y + FINE[q]), wy = Math.min(F[0], h - DROP); /* below a stream the ground falls away: its water must not hang in the air */ put(x + U, wy, y + W, wy - h + cv, kind(x + U, y + W, 1), fx, fz); } }
        for (let q = 0; q < 5; q++) for (let p = 0; p < 5; p++) { const o = first + q * 6 + p; S.quad(o, o + 6, o + 7, o + 1); }
      }
      if (muddy) { // muddy water over the land: it swells towards the middle, thins out along a rounded edge and stains the stream it came from
        const s = muddy > 1 ? 1 : 4, first = S.n; for (let q = 0; q <= s; q++) for (let p = 0; p <= s; p++) {
          const U = p / s, W = q / s, [all, own] = this.floodAt(x + U, y + W), h = Math.max(U > W ? ca + (cb - ca) * U + (cc - cb) * W : ca + (cd - ca) * W + (cc - cd) * U, U + W < 1 ? ca + (cb - ca) * U + (cd - ca) * W : cc + (cd - cc) * (1 - U) + (cb - cc) * (1 - W)) * HS /* above the fold of the tile, whichever way it runs */, k = Math.max(0, Math.min(1, (all - .3) / .6)); put(x + U, (t === WATER.SEA ? Math.max(seaY, h) : h) + .02 + .14 * k, y + W, all, 2, 0, 0, own); }
        for (let q = 0; q < s; q++) for (let p = 0; p < s; p++) { const o = first + q * (s + 1) + p; S.quad(o, o + s + 1, o + s + 2, o + 1); }
      }
    }
    // glassy side cut where the water reaches the model edge
    const cut = (x, y, ax, ay, bx, by) => {
      const t = w.water[y * n + x], beach = !t && !this.hardAt(x, y) ? this.shoreKind(x, y) : 0; if (!t && !beach || w.bld[y * n + x] && this.loweredAt(x, y) > 1) return; const sub = this.subOf(x, y); let i0 = -1, j0 = -1, d0 = 0;
      for (let q = 0; q <= 5; q++) { const X0 = ax + (bx - ax) * q / 5, Y0 = ay + (by - ay) * q / 5, bed = this.edgeY(x, y, X0, Y0, t, sub, q / 5), top = t === WATER.FRESH || beach === WATER.FRESH ? (t ? w.elevation(X0, Y0) - DROP : this.freshAt(X0, Y0)?.[0] ?? -9) : seaY, b = Math.min(bed, top), d = top - b, i = put(X0, b, Y0, d, 3, 0, 0), j = put(X0, top, Y0, 0, 3, 0, 0); if (q && (d >= .002 || d0 >= .002)) S.quad(i0, i, j, j0); i0 = i; j0 = j; d0 = d; }
    }, o = .004;
    if (C.y0 === w.y0) for (let x = C.x0, y = w.y0; x < C.x1; x++) cut(x, y, x + 1, y - o, x, y - o); yield; if (C.y1 === w.y1) for (let x = C.x0, y = w.y1 - 1; x < C.x1; x++) cut(x, y, x, y + 1 + o, x + 1, y + 1 + o); yield;
    if (C.x0 === w.x0) for (let y = C.y0, x = w.x0; y < C.y1; y++) cut(x, y, x - o, y, x - o, y + 1); yield; if (C.x1 === w.x1) for (let y = C.y0, x = w.x1 - 1; y < C.y1; y++) cut(x, y, x + 1 + o, y + 1, x + 1 + o, y); yield;
    if (!S.m) { S.close(); return null; } return S.close(.1);
  }
  floodIn(x0, y0, x1, y1) { const w = this.world, n = w.size; for (let y = Math.max(w.y0, y0 - 2); y < Math.min(w.y1, y1 + 2); y++) for (let x = Math.max(w.x0, x0 - 2); x < Math.min(w.x1, x1 + 2); x++) if (w.hazard[y * n + x] === HAZ.FLOOD) return true; return false; }
  /** 0: no flood within a tile of here; 1: near its edge; 2: flooded all around, so that one flat piece is enough. */
  floodNear(x, y) { const w = this.world, n = w.size; let k = 0, all = 0; for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) { if (!w.inb(a, b)) { all++; continue; } if (w.hazard[b * n + a] === HAZ.FLOOD) { k++; all++; } } return !k ? 0 : all === 9 ? 2 : 1; }
  /** Share of water, and of flood alone, around a point: the mask of the tiles through a soft window, so that no edge follows the grid. */
  floodAt(px, py) {
    const w = this.world, n = w.size, ix = Math.floor(px), iy = Math.floor(py); let all = 0, own = 0, sum = 0; const win = e => { e = Math.abs(e); return e < .5 ? .75 - e * e : e < 1.5 ? .5 * (1.5 - e) * (1.5 - e) : 0; };
    for (let y = iy - 2; y <= iy + 1; y++) { const ky = win(py - y - .5); if (ky && y >= w.y0 && y < w.y1) for (let x = ix - 2; x <= ix + 1; x++) { const k = ky * win(px - x - .5); if (!k || x < w.x0 || x >= w.x1) continue; const i = y * n + x; sum += k; if (w.hazard[i] === HAZ.FLOOD) { own += k; all += k; } else if (w.water[i]) all += k; } } return [all / sum, own / sum];
  }
  // the water surface depends on the ground only where some water is, or was, close by
  nearWater(x0, y0, x1, y1) { const w = this.world, n = w.size, m = 4; for (let y = Math.max(w.y0, y0 - m); y <= Math.min(w.y1 - 1, y1 + m); y++) for (let x = Math.max(w.x0, x0 - m); x <= Math.min(w.x1 - 1, x1 + m); x++) { const i = y * n + x; if (w.water[i] || this.wet[i] || w.hazard[i] === HAZ.FLOOD) return true; } return false; }
  /** Something changed here. why: see chunks.js. */
  mark(x0, y0, x1, y1, why = NOW) {
    const w = this.world, n = w.size, m = 3, B = m => ({ x0: x0 - m, y0: y0 - m, x1: x1 + m + 1, y1: y1 + m + 1 }); for (let y = Math.max(w.y0, y0 - m); y <= Math.min(w.y1 - 1, y1 + m); y++) this.hard.fill(0, y * n + Math.max(w.x0, x0 - m), y * n + Math.min(w.x1, x1 + m + 1));
    this.beds.clear(); for (const c of this.known(B(2))) this.softOk[c] = 0;
    for (const c of this.known(B(3))) this.land.add(c, why); if (this.nearWater(x0, y0, x1, y1)) for (const c of this.known(B(12))) this.sea.add(c, why);
  }
  /** Only the surface of the water: a flood that comes or goes. */
  soak(x0, y0, x1, y1, why = NOW) { for (const c of this.known({ x0: x0 - 3, y0: y0 - 3, x1: x1 + 4, y1: y1 + 4 })) this.sea.add(c, why); }
  get busy() { return this.land.busy || this.sea.busy; }
  /** Works for about `ms`: a piece of ground or of water that is not finished goes on in the next frame. True while there is something to do. */
  pump(ms) { const t0 = performance.now(); if (!this.busy) return false; do { const L = this.land, S = this.sea; if (!(S.work || !L.work && !L.dirty.size ? S.step(this.eye) : L.step(this.eye))) break; } while (performance.now() - t0 < ms); return true; }
  /** Finishes up to `max` pieces of ground, and all the water. */
  flush(max = 3) { let k = 0; this.finish(); while (this.dirty.size) { if (k++ >= max) return true; this.land.step(null); this.land.finish(); } if (this.pools.size) { this.buildWater(); return true; } return k > 0; }
  finish() { this.land.finish(); this.sea.finish(); }
  dispose() { for (const L of [this.chunks, this.waters, this.land.wait, this.sea.wait]) L.forEach(m => (m?.geometry || m)?.dispose()); this.mat.dispose(); this.calmMat.dispose(); this.waterMat.dispose(); this.group.removeFromParent(); }
}
