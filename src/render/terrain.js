// Chunked ground, sculpted river beds, strata skirts, animated water.
import { BufferGeometry, BufferAttribute, Mesh, Group, Sphere, DoubleSide } from 'three';
import { HEIGHT_SCALE as HS, WATER, HAZ } from '../core/constants.js';
import { patched } from './materials.js';

export const CHUNK = 32;
const BASE = -1.7, DROP = 0.09;
class Buf {
  constructor(attrs) { this.attrs = attrs; this.a = {}; for (const k in attrs) this.a[k] = []; this.i = []; this.n = 0; }
  quad(flip) { const n = this.n; if (flip) this.i.push(n, n + 1, n + 3, n + 1, n + 2, n + 3); else this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); this.n += 4; }
  geometry(extraY = 0) {
    const g = new BufferGeometry(); for (const k in this.attrs) g.setAttribute(k, new BufferAttribute(new Float32Array(this.a[k]), this.attrs[k]));
    g.setIndex(new BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingBox(); if (this.n) g.boundingBox.max.y += extraY; g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere()); return g;
  }
}

const TERRAIN_FRAG = /* glsl */`
  vec3 N=normalize(vNw); vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(fn.y<0.) fn=-fn; 
  vec4 n1=texture2D(tNoise,vW.xz*.017), n2=texture2D(tNoise,vW.xz*.09+.37), n3=texture2D(tNoise,vW.xz*.55);
  vec2 tuv=vW.xz/uSize; vec3 col, emi=vec3(0.); float rough=0.;
  if(vSide>.5){ // cut-model strata
    float s=vW.x+vW.z; float wob=(texture2D(tNoise,vec2(s*.03,.2)).r-.5)*.7+(texture2D(tNoise,vec2(s*.2,.7)).g-.5)*.12; float d=vTop-vW.y+wob*.35*smoothstep(.1,.6,vTop-vW.y); float yy=vW.y+wob*.6;
    vec3 c1=lin(vec3(.50,.36,.24)),c2=lin(vec3(.76,.56,.37)),c3=lin(vec3(.88,.76,.56)),c4=lin(vec3(.70,.44,.31)),c5=lin(vec3(.60,.52,.46));
    col=d<.10?lin(vec3(.47,.52,.26)):d<.24?c1:mix(c2,c3,step(.5,fract(yy*1.15))); if(d>.24) { float b=fract(yy*1.15); col=mix(col,c4,step(.80,b)); col=mix(col,c5,step(yy,-.95)); }
    float gr=texture2D(tNoise,vec2(s*.8,vW.y*2.4)).g; col*=.82+.36*gr; 
    float peb=step(.80,texture2D(tNoise,vec2(s*.55,vW.y*.9)).b)*step(.24,d); col=mix(col,c3*1.05,peb*.5);
  } else {
    float px=length(fwidth(vW.xz)), farK=smoothstep(.05,.22,px); float g=n1.r*.55+mix(n2.g,n2.r*.4+.3,farK*.75)*.45; vec3 lush=lin(vec3(.47,.60,.27)), mid=lin(vec3(.62,.69,.33)), dry=lin(vec3(.80,.74,.42)), straw=lin(vec3(.86,.74,.45));
    vec3 grass=mix(lush,mid,smoothstep(.35,.58,g)); grass=mix(grass,dry,smoothstep(.54-.10*uDry,.72-.12*uDry,g)); grass=mix(grass,straw,uDry*.45*smoothstep(.3,.7,n2.r)); grass=mix(grass,lin(vec3(.70,.60,.34)),uAutumn*.35);
    // up close: clumps, then single blades combed in two directions; both fade before they can shimmer
    float nearK=1.-smoothstep(.010,.034,px); vec2 w1=vec2(vW.x*.83+vW.z*.56,vW.z*.83-vW.x*.56); float blade=texture2D(tNoise,vec2(w1.x*1.45,w1.y*.38)).b*.55+texture2D(tNoise,vec2(w1.y*1.7+.3,w1.x*.45)).b*.45;
    grass*=(.86+.28*n3.g)*(.92+.16*n3.r); grass*=1.+(blade-.5)*1.05*nearK; grass=mix(grass,grass*vec3(1.16,1.10,.78),smoothstep(.56,.70,blade)*nearK*.8);
    float sl=1.-N.y; vec3 ochre=mix(lin(vec3(.74,.57,.37)),lin(vec3(.84,.74,.56)),n2.g); 
    float rock=smoothstep(.045,.135,sl+(n2.b-.5)*.05+(n2.g-.5)*.05);
    float stripe=.86+.22*smoothstep(.35,.65,fract(vW.y*4.7+n2.g*.8)); col=mix(grass,ochre*stripe*(.85+.3*n3.b),rock*.80);
    float hi=smoothstep(4.6,7.5,vW.y+(n2.r-.5)*1.6); col=mix(col,lin(vec3(.80,.76,.67))*(.8+.35*n3.g),hi*.7);
    float shore=vW.y-uSea; float sand=1.-smoothstep(.04,.34,shore+(n2.g-.5)*.22); vec3 sa=lin(vec3(.93,.83,.62))*(.9+.16*n3.b); col=mix(col,sa,sand*vCoast); 
    float bed=smoothstep(.02,.12,vBed); col=mix(col,mix(lin(vec3(.72,.62,.44)),lin(vec3(.50,.47,.36)),smoothstep(.1,.24,vBed))*(.8+.4*n3.b),bed*(1.-.85*vCoast));
    if(shore<-.02&&vCoast>.5) col=mix(col,lin(vec3(.80,.74,.56)),.6)*(.9+.2*n3.b);
    // tiny flowers and stones near the camera
    float nearD=1.-smoothstep(.006,.02,px);
    if(nearD>0.&&sand*vCoast<.5&&rock<.5&&bed<.2){ vec2 q=vW.xz*9.; vec2 c=floor(q); float r=h21(c); vec2 o=vec2(h21(c+3.1),h21(c+7.7))*.6+.2; float d=length(fract(q)-o); if(r>.93-.12*step(.55,n1.g)) col=mix(col,r>.97?lin(vec3(.95,.93,.85)):r>.95?lin(vec3(.85,.28,.20)):lin(vec3(.93,.77,.24)),(1.-smoothstep(.10,.16,d))*nearD*(1.-uSnow)); }
    vec4 soft=texture2D(tSoft,tuv); col=mix(col,lin(vec3(.50,.44,.33)),soft.b*.55); vec4 bk=texture2D(tBake,tuv); col*=1.-bk.r*.62*(1.-uOver);
    float ice=uSnow*smoothstep(.0,.35,N.y-.45+(n2.g-.5)*.5)*step(.0,shore+.02); col=mix(col,vec3(.84,.89,.96)*(.94+.1*n3.g),ice*.95); col*=1.-uWet*.2;
    // tile information
    vec2 tl=vW.xz; vec4 T=texture2D(tTile,tuv); float zid=floor(T.r*255.+.5), hz=floor(T.g*255.+.5);
    vec2 f=fract(tl); vec2 aa=fwidth(tl)*1.2; 
    if(zid>.5&&uOver<.5){ vec3 zc=zoneCol(zid); vec2 px1=vec2(1./uSize,0.); 
      float bl=step(.5,abs(texture2D(tTile,tuv-px1.xy).r*255.-zid)), br=step(.5,abs(texture2D(tTile,tuv+px1.xy).r*255.-zid)), bt=step(.5,abs(texture2D(tTile,tuv-px1.yx).r*255.-zid)), bb=step(.5,abs(texture2D(tTile,tuv+px1.yx).r*255.-zid));
      float w=.055; float e=max(max(bl*(1.-smoothstep(w,w+aa.x,f.x)),br*(1.-smoothstep(w,w+aa.x,1.-f.x))),max(bt*(1.-smoothstep(w,w+aa.y,f.y)),bb*(1.-smoothstep(w,w+aa.y,1.-f.y))));
      float furrow=.5+.5*smoothstep(.3,.5,abs(fract((tl.x+tl.y*(mod(zid,2.)<.5?1.:0.))*4.)-.5)*2.)*(1.-smoothstep(.05,.2,aa.x)); float corner=step(max(abs(f.x-.5),abs(f.y-.5)),.40)*step(.36-aa.x*.5,max(abs(f.x-.5),abs(f.y-.5)));
      col=mix(col,zc*(.75+.25*furrow),.40); col=mix(col,mix(zc,vec3(1.),.3),corner*.18*(1.-smoothstep(.02,.09,aa.x))); col=mix(col,zc*1.15+.03,e*.95); emi+=zc*e*uNight*.35; }
    if(uGrid>.01){ vec2 q=min(f,1.-f); float l=1.-smoothstep(0.,aa.x*.9+.008,min(q.x,q.y)); col=mix(col,vec3(.12,.10,.07),l*.24*uGrid*(1.-smoothstep(.12,.35,aa.x))); }
    vec2 jt=tuv+(n3.rg-.5)*.9/uSize; float hj=floor(texture2D(tTile,jt).g*255.+.5);
    if(hj==1.||hz==1.){ col*=.22; emi+=vec3(.9,.17,.01)*smoothstep(.52,.75,texture2D(tNoise,vW.xz*.7+uTime*.03).g)*.9; }
    else if(hj==2.) col=mix(col,lin(vec3(.52,.46,.39))*(.6+.7*n3.b),.8);
    else if(hj==3.){ float p=smoothstep(.36,.80,texture2D(tNoise,vW.xz*.5+uTime*.012).g); col=mix(col*.5,lin(vec3(.42,.50,.12)),.45); emi+=vec3(.26,.62,.08)*p*(.35-.05*uNight); }
    else if(hj==6.){ col=mix(col,lin(vec3(.46,.50,.20)),.6); }
    else if(hj==7.){ float t=texture2D(tNoise,vW.xz*.28+vec2(uTime*.010,uTime*.006)).g, t2=texture2D(tNoise,vW.xz*.9-uTime*.01).b; float crust=smoothstep(.47,.60,t+(t2-.5)*.18); col=mix(vec3(.03,.02,.02),vec3(.09,.05,.04),t2); emi+=mix(vec3(1.15,.20,.008),vec3(.07,.006,0.),crust); }
    if(uOver>.01){ vec4 o=texture2D(tOver,tuv); vec3 pale=mix(vec3(dot(col,vec3(.3,.55,.15))),vec3(.70,.66,.56),.45); col=mix(col,mix(pale,lin(o.rgb)*(.86+.18*n3.g),o.a),uOver); vec2 q=min(f,1.-f); float l=1.-smoothstep(0.,aa.x+.01,min(q.x,q.y)); col*=1.-l*.10*uOver*(1.-smoothstep(.1,.3,aa.x)); emi*=1.-uOver; }
  }
  if(uUnder>.01){ vec2 q=abs(fract(vW.xz)-.5); vec2 aw=fwidth(vW.xz); float l=smoothstep(.5-aw.x*1.3-.01,.5,max(q.x,q.y)); float t=texture2D(tTile,tuv).a*255.; float b=step(1.5,mod(t,4.)); vec3 e=mix(lin(vec3(.27,.20,.17)),lin(vec3(.36,.27,.21)),n2.g)*(.8+.4*n3.g); float cont=smoothstep(.90,1.,fract(vW.y*2.381+.02)); e+=cont*.03; e=mix(e,lin(vec3(.55,.45,.36)),b*.35); e=mix(e,lin(vec3(.62,.52,.42)),l*.30); if(vSide>.5) e=col*.6; col=mix(col,e,uUnder); emi*=1.-uUnder; }
  if(vSide<.5) emi+=col*townLight(texture2D(tBake,tuv))*(1.-uUnder)*(1.-uOver); emi+=col*uFlash;
  if(vSide<.5) normal=normalize(mix(normal,normalize((viewMatrix*vec4(fn,0.)).xyz),.28));
  diffuseColor.rgb=col; totalEmissiveRadiance+=emi;
`;
export const ZONE_GLSL = `vec3 zoneCol(float z){ if(z<1.5) return lin(vec3(.56,.80,.42)); if(z<2.5) return lin(vec3(.22,.60,.32)); if(z<3.5) return lin(vec3(.48,.72,.90)); if(z<4.5) return lin(vec3(.20,.42,.76)); if(z<5.5) return lin(vec3(.96,.81,.34)); if(z<6.5) return lin(vec3(.88,.53,.18)); if(z<7.5) return lin(vec3(.25,.70,.68)); return lin(vec3(.65,.54,.82)); }`;

const WATER_FRAG = /* glsl */`
  vec3 V=normalize(cameraPosition-vW); vec3 col; float al; vec3 emi=vec3(0.);
  float px=length(fwidth(vW.xz)); float dd=max(vD,0.);
  if(vK>2.5){ // side cut of the sea block
    float t=clamp(dd,0.,1.); col=mix(lin(vec3(.45,.80,.80)),lin(vec3(.09,.38,.50)),t); al=.86; float l=1.-smoothstep(.0,.045,abs(dd-.02)); col=mix(col,vec3(.9,.98,.95),l*.8); col+=.05*texture2D(tNoise,vec2((vW.x+vW.z)*.3,vW.y*.6+uTime*.02)).g;
  } else {
    vec2 fl=vF; float sp=length(fl); vec2 dr=sp>.001?fl/sp:vec2(.35,.2); float sc=vK<.5?.075:.22;
    vec2 a=vW.xz*sc+uTime*vec2(.006,.004)*(1.+uWind)-dr*uTime*sp*.35, b=vW.zx*sc*1.9-uTime*vec2(.005,.007)-dr.yx*uTime*sp*.5;
    vec2 g=(texture2D(tNoise,a).rg-.5)+(texture2D(tNoise,b).gb-.5)*.7; g+= (texture2D(tNoise,vW.xz*.7+uTime*.02).gb-.5)*.35*(1.-smoothstep(.02,.08,px));
    vec3 N=normalize(vec3(g.x*(.30+.3*uWind),1.,g.y*(.30+.3*uWind)));
    float depth=vK<.5?mix(min(dd,vS),vS,smoothstep(.15,.55,dd)):dd; depth+=(texture2D(tNoise,vW.xz*.05).r-.5)*.30*smoothstep(.1,.7,depth);
    vec3 shallow=lin(vec3(.50,.86,.80)), mid=lin(vec3(.13,.62,.68)), deep=lin(vec3(.05,.33,.50));
    if(vK>.5&&vK<1.5){ shallow=lin(vec3(.46,.76,.68)); mid=lin(vec3(.13,.52,.60)); deep=lin(vec3(.10,.44,.56)); depth*=3.; }
    if(vK>1.5){ shallow=lin(vec3(.52,.55,.47)); mid=lin(vec3(.39,.49,.47)); deep=mid; }
    col=mix(shallow,mid,smoothstep(.02,.55,depth)); col=mix(col,deep,smoothstep(.35,1.9,depth));
    al=mix(.50,.95,smoothstep(.0,.55,depth)); if(vK>1.5) al=.90;
    float fr=pow(1.-max(dot(V,N),0.),4.); vec3 R=reflect(-V,N); col=mix(col,mix(uHorizon,uSky,clamp(R.y*1.4,0.,1.)),.10+.55*fr);
    float cs=cloudShade(vW.xz); vec3 H=normalize(V+uSun); float spec=pow(max(dot(N,H),0.),190.); emi+=uSunCol*spec*1.3*cs*(1.-uNight*.8);
    float cau=smoothstep(.56,.64,texture2D(tNoise,vW.xz*.32+g*.15+uTime*.01).g)*(1.-smoothstep(.1,.55,depth)); col+=cau*.07*(1.-uNight);
    // foam: lapping line at the shore plus a moving ring
    float nn=texture2D(tNoise,vW.xz*.42+uTime*.012).g; float sh=1.-smoothstep(.015,.055+.03*nn,dd); float ring=dd*7.+uTime*.32+nn*1.3; float rr=smoothstep(.80,.93,fract(ring))*(1.-smoothstep(.04,.30,dd))*step(.42,nn);
    float foam=vK<.5?max(sh,rr*.75):vK<1.5?sh*.45:0.; float ste=smoothstep(.10,.40,sp); float st=0.; if(ste>.01){ vec4 wt=vec4(abs(dr.x),abs(dr.y),abs(dr.x+dr.y)*.7071,abs(dr.x-dr.y)*.7071); wt*=wt; wt*=wt; wt*=wt; wt/=dot(wt,vec4(1.)); vec2 p=vW.xz; vec4 sg=vec4(sign(dr.x),sign(dr.y),sign(dr.x+dr.y),sign(dr.x-dr.y))*uTime*.28; float d1=(p.x+p.y)*.7071, d2=(p.x-p.y)*.7071; st=wt.x*texture2D(tNoise,vec2(p.y*1.1,p.x*.18-sg.x)).g+wt.y*texture2D(tNoise,vec2(p.x*1.1,p.y*.18-sg.y)).g+wt.z*texture2D(tNoise,vec2(d2*1.1,d1*.18-sg.z)).g+wt.w*texture2D(tNoise,vec2(d1*1.1,d2*.18-sg.w)).g; } float fall=ste*(.25+.75*smoothstep(.34,.66,st+.06*ste))*.85*(1.-uOver*.75)*(1.-uUnder*.8); foam=max(foam,fall);
    vec2 wq=vec2(dot(vW.xz,vec2(.86,.5)),dot(vW.xz,vec2(-.5,.86))); float wc=smoothstep(.63,.80,texture2D(tNoise,wq*vec2(.16,.30)+uTime*vec2(.004,.02)).g*.75+.25*texture2D(tNoise,wq*vec2(.6,.9)-uTime*.01).b)*smoothstep(.45,1.1,uWind)*step(vK,.5)*(1.-smoothstep(.05,.30,px)); foam=max(foam,wc*.55);
    col=mix(col,vec3(.93,.97,.95),foam*.92); al=max(al,foam*.95);
    col*=1.-uNight*.25; emi+=townLight(texture2D(tBake,(vW.xz+g*1.4)/uSize))*(.10+.5*fr);
  }
  if(uOver>.01){ col=mix(col,lin(vec3(.60,.74,.76)),uOver*.8); }
  if(uUnder>.01){ col=mix(col,lin(vec3(.18,.30,.38)),uUnder*.8); al=mix(al,.55,uUnder); }
  emi+=col*uFlash; normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); diffuseColor=vec4(col,al); totalEmissiveRadiance+=emi;
`;

export class Terrain {
  constructor(world, U, scene) {
    this.world = world; this.U = U; this.group = new Group(); this.group.name = 'terrain'; scene.add(this.group);
    const vp = 'attribute vec4 aX; attribute float aTop; varying vec3 vNw; varying float vSide,vBed,vCoast,vTop;';
    this.mat = patched(U, {}, 'terrain', { vPars: vp, vMain: 'vNw=normal; vSide=aX.x; vBed=aX.y; vCoast=aX.z; vTop=aTop;', fPars: 'varying vec3 vNw; varying float vSide,vBed,vCoast,vTop;' + ZONE_GLSL, fMain: '', });
    // terrain colour needs `normal`, so it is injected after the normal is known
    const base = this.mat.onBeforeCompile; this.mat.onBeforeCompile = s => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', TERRAIN_FRAG); };
    this.waterMat = patched(U, { transparent: true, side: DoubleSide, depthWrite: false }, 'water', { vPars: 'attribute float aD,aK,aS; attribute vec2 aF; varying float vD,vK,vS; varying vec2 vF;', vMain: 'vD=aD; vS=aS; vK=aK; vF=aF; if(aK<.5){ float q=sin(uTime*.8+position.x*.35+position.z*.22)*.018; transformed.y+=q; vD+=q; }', fPars: 'varying float vD,vK,vS; varying vec2 vF;', fMain: '' });
    const wb = this.waterMat.onBeforeCompile; this.waterMat.onBeforeCompile = s => { wb(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', WATER_FRAG); };
    U.uSea.value = world.seaLevel * HS - DROP;
    this.nc = Math.ceil(world.size / CHUNK); this.chunks = []; this.hard = new Uint8Array(world.size * world.size).fill(255);
    for (let cy = 0; cy < this.nc; cy++) for (let cx = 0; cx < this.nc; cx++) { const m = new Mesh(new BufferGeometry(), this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); this.chunks.push(m); }
    this.water = new Mesh(new BufferGeometry(), this.waterMat); this.water.receiveShadow = true; this.water.renderOrder = 3; this.water.matrixAutoUpdate = false; this.group.add(this.water);
    this.dirty = new Set(this.chunks.keys()); this.waterDirty = true; this.flush(Infinity);
  }
  isWater(x, y) { const w = this.world, n = w.size; x = x < 0 ? 0 : x >= n ? n - 1 : x; y = y < 0 ? 0 : y >= n ? n - 1 : y; return w.water[y * n + x] > 0; }
  // tiles whose ground must stay put: built-up land and ground away from any shore
  hardAt(x, y) {
    const w = this.world, n = w.size; x = x < 0 ? 0 : x >= n ? n - 1 : x; y = y < 0 ? 0 : y >= n ? n - 1 : y; const i = y * n + x; let h = this.hard[i]; if (h !== 255) return h;
    if (w.water[i]) h = 0; else if (w.net[i] || w.bld[i]) h = 1; else { let sea = 0, fresh = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (w.inb(x + a, y + b)) { const t = w.water[(y + b) * n + x + a]; if (t === WATER.SEA) sea = 1; else if (t) fresh = 1; } h = sea || fresh ? 0 : 1; } return this.hard[i] = h;
  }
  shoreKind(x, y) { const w = this.world; let f = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (w.inb(x + a, y + b)) { const t = w.water[(y + b) * w.size + x + a]; if (t === WATER.SEA) return t; if (t) f = t; } return f; }
  // depth of the sculpted bed: a blurred water mask shared by sea and beach tiles, so the coast loses the grid staircase
  carve(px, py) {
    const ix = Math.floor(px), iy = Math.floor(py); if (this.hardAt(ix, iy)) return 0; let d = .42, f = 0; const s = v => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
    for (let y = iy - 1; y <= iy + 1; y++) for (let x = ix - 1; x <= ix + 1; x++) if (this.hardAt(x, y)) { const q = Math.hypot(Math.max(x - px, 0, px - x - 1), Math.max(y - py, 0, py - y - 1)); if (q < d) d = q; }
    for (let y = iy - 2; y <= iy + 2; y++) { const a = Math.abs(py - y - .5), ky = a < .5 ? .75 - a * a : a < 1.5 ? .5 * (1.5 - a) * (1.5 - a) : 0; if (ky) for (let x = ix - 2; x <= ix + 2; x++) { const c = Math.abs(px - x - .5), kx = c < .5 ? .75 - c * c : c < 1.5 ? .5 * (1.5 - c) * (1.5 - c) : 0; if (kx && this.isWater(x, y)) f += kx * ky; } }
    return .27 * Math.min(s(d / .42), s((f - .42) / .32));
  }
  // coast and river tiles get a finer mesh; the open sea and dry land stay a single quad
  subOf(x, y) { const w = this.world, n = w.size, t = w.water[y * n + x]; if (t === WATER.FRESH) return 5; if (!t) return this.hardAt(x, y) ? 1 : 5; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (w.inb(x + i, y + j) && w.water[(y + j) * n + x + i] !== WATER.SEA) return 5; return 1; }
  ground(px, py) { const w = this.world, e = w.elevation(px, py), x = Math.min(w.size - 1, px | 0), y = Math.min(w.size - 1, py | 0); return x >= 0 && y >= 0 ? e - this.carve(px, py) : e; }
  normalAt(x, y) { const w = this.world, n = w.size, h = (a, b) => w.corner(Math.max(0, Math.min(n, a)), Math.max(0, Math.min(n, b))); const dx = (h(x + 1, y) - h(x - 1, y)) * HS / 2, dz = (h(x, y + 1) - h(x, y - 1)) * HS / 2, l = Math.hypot(dx, 1, dz); return [-dx / l, 1 / l, -dz / l]; }
  buildChunk(ci) {
    const w = this.world, n = w.size, cx = ci % this.nc, cy = ci / this.nc | 0, B = new Buf({ position: 3, normal: 3, aX: 4, aTop: 1 }), P = B.a.position, N = B.a.normal, X = B.a.aX, T = B.a.aTop;
    const sea = w.seaLevel, x1 = Math.min(n, (cx + 1) * CHUNK), y1 = Math.min(n, (cy + 1) * CHUNK);
    const coastC = new Map(); const coast = (x, y) => { const k = y * (n + 1) + x; let v = coastC.get(k); if (v === undefined) { v = 0; for (let j = y - 2; j <= y + 1 && !v; j++) for (let i = x - 2; i <= x + 1; i++) if (w.inb(i, j) && w.water[j * n + i] === WATER.SEA) { v = 1; break; } coastC.set(k, v); } return v; };
    const put = (x, z, y, nn, bed, co) => { P.push(x, y, z); N.push(nn[0], nn[1], nn[2]); X.push(0, bed, co, 0); T.push(0); };
    for (let y = cy * CHUNK; y < y1; y++) for (let x = cx * CHUNK; x < x1; x++) {
      const [a, b, c, d] = w.corners(x, y), wt = w.water[y * n + x];
      const sub = this.subOf(x, y);
      const n00 = this.normalAt(x, y), n10 = this.normalAt(x + 1, y), n11 = this.normalAt(x + 1, y + 1), n01 = this.normalAt(x, y + 1), c00 = coast(x, y), c10 = coast(x + 1, y), c11 = coast(x + 1, y + 1), c01 = coast(x, y + 1);
      if (sub === 1) {
        const k = (px, py) => wt ? this.carve(px === x ? x + 1e-6 : px - 1e-6, py === y ? y + 1e-6 : py - 1e-6) : 0;
        const k0 = k(x, y), k1 = k(x + 1, y), k2 = k(x + 1, y + 1), k3 = k(x, y + 1);
        put(x, y, a * HS - k0, n00, 0, c00); put(x, y + 1, d * HS - k3, n01, 0, c01); put(x + 1, y + 1, c * HS - k2, n11, 0, c11); put(x + 1, y, b * HS - k1, n10, 0, c10);
        B.quad(Math.abs(a - c) > Math.abs(b - d)); // split along the flatter diagonal
      } else {
        const L = (p, q, r, s, u, v) => (p * (1 - u) + q * u) * (1 - v) + (s * (1 - u) + r * u) * v, s = 1 / sub, g = [];
        for (let j = 0; j <= sub; j++) for (let i = 0; i <= sub; i++) { const u = i * s, v = j * s, cv = this.carve(x + Math.min(.9999, Math.max(.0001, u)), y + Math.min(.9999, Math.max(.0001, v))); g.push([x + u, y + v, L(a, b, c, d, u, v) * HS - cv, cv, L(c00, c10, c11, c01, u, v), [0, 1, 2].map(m => L(n00[m], n10[m], n11[m], n01[m], u, v))]); }
        for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) { const o = j * (sub + 1) + i; for (const q of [g[o], g[o + sub + 1], g[o + sub + 2], g[o + 1]]) put(q[0], q[1], q[2], q[5], q[3], q[4]); B.quad(false); }
      }
      // skirts at the map border
      const skirt = (ax, ay, bx, by, nx, nz) => { const m = 5; for (let q = 0; q < m; q++) { const t0 = q / m, t1 = (q + 1) / m, e = 1e-4, gx = t => ax + (bx - ax) * t, gy = t => ay + (by - ay) * t; const p = t => { const X0 = gx(t), Y0 = gy(t); return this.edgeY(x, y, X0, Y0, wt, sub, t); }; const h0 = p(t0), h1 = p(t1); P.push(gx(t0), BASE, gy(t0), gx(t1), BASE, gy(t1), gx(t1), h1, gy(t1), gx(t0), h0, gy(t0)); for (let r = 0; r < 4; r++) { N.push(nx, 0, nz); X.push(1, 0, 0, 0); } T.push(h0, h1, h1, h0); B.quad(false); } };
      if (y === 0) skirt(x + 1, y, x, y, 0, -1); if (y === n - 1) skirt(x, y + 1, x + 1, y + 1, 0, 1); if (x === 0) skirt(x, y, x, y + 1, -1, 0); if (x === n - 1) skirt(x + 1, y + 1, x + 1, y, 1, 0);
    }
    const m = this.chunks[ci]; m.geometry.dispose(); m.geometry = B.geometry();
  }
  edgeY(x, y, px, py, wt, sub, t) {
    const w = this.world, e = w.elevation(Math.min(px, w.size), Math.min(py, w.size)); const u = Math.max(0, Math.min(1, px - x)), v = Math.max(0, Math.min(1, py - y)), [a, b, c, d] = w.corners(x, y); const h = ((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v) * HS;
    if (!wt && this.hardAt(x, y)) return h; const k = (X, Y) => this.carve(x + Math.min(.9999, Math.max(.0001, X - x)), y + Math.min(.9999, Math.max(.0001, Y - y)));
    if (sub > 1) return h - k(px, py);
    const horiz = v < 1e-6 || v > 1 - 1e-6; return h - (horiz ? k(x, py) * (1 - u) + k(x + 1, py) * u : k(px, y) * (1 - v) + k(px, y + 1) * v);
  }
  // surface of the nearest river tile, so a softened bank carries the level of its own stream
  freshAt(px, py) { const w = this.world, X = Math.floor(px), Y = Math.floor(py); let bd = 9, bx = 0, by = 0, bi = -1; for (let y = Y - 1; y <= Y + 1; y++) for (let x = X - 1; x <= X + 1; x++) if (w.inb(x, y) && w.water[y * w.size + x] === WATER.FRESH) { const cx = Math.max(x, Math.min(x + 1, px)), cy = Math.max(y, Math.min(y + 1, py)), d = Math.hypot(px - cx, py - cy); if (d < bd) { bd = d; bx = cx; by = cy; bi = y * w.size + x; } } return bi < 0 ? null : [w.elevation(bx, by) - DROP, bi]; }
  // sea depth at the tile corners, blurred: the terraces of the sea floor must not show through the colour
  seaDepth() { const w = this.world, m = w.size + 1, y0 = w.seaLevel * HS - DROP; let a = new Float32Array(m * m), b = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) a[y * m + x] = Math.max(0, y0 - w.corner(x, y) * HS); const c = v => v < 0 ? 0 : v >= m ? m - 1 : v; for (let p = 0; p < 8; p++) { const ax = p & 1; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const s = d => ax ? a[c(y + d) * m + x] : a[y * m + c(x + d)]; b[y * m + x] = (s(-2) + s(2) + 4 * (s(-1) + s(1)) + 6 * s(0)) / 16; } [a, b] = [b, a]; } return a; }
  waterY(x, y) { const w = this.world, k = w.water[w.idx(x, y)]; return k === WATER.FRESH ? w.elevation(x + .5, y + .5) - DROP : w.seaLevel * HS - DROP; }
  buildWater() {
    const w = this.world, n = w.size, B = new Buf({ position: 3, normal: 3, aD: 1, aK: 1, aF: 2, aS: 1 }), A = B.a, seaY = w.seaLevel * HS - DROP, SD = this.seaDepth(), sd = (x, z) => { const X = Math.max(0, Math.min(n - 1, x | 0)), Z = Math.max(0, Math.min(n - 1, z | 0)), u = Math.max(0, Math.min(1, x - X)), v = Math.max(0, Math.min(1, z - Z)), k = Z * (n + 1) + X; return (SD[k] * (1 - u) + SD[k + 1] * u) * (1 - v) + (SD[k + n + 1] * (1 - u) + SD[k + n + 2] * u) * v; };
    // the slope of running water, averaged where tiles meet: falls and rapids stretch smoothly from one to the next
    const slope = (x, y) => { const c = w.corners(x, y); return [-((c[1] + c[2]) - (c[0] + c[3])) * HS / 2, -((c[3] + c[2]) - (c[0] + c[1])) * HS / 2]; }, FL = new Map();
    const flowAt = (x, y) => { const k = y * (n + 1) + x; let v = FL.get(k); if (v) return v; let fx = 0, fz = 0, m = 0; for (let j = y - 1; j <= y; j++) for (let i = x - 1; i <= x; i++) if (w.inb(i, j) && w.water[j * n + i] === WATER.FRESH) { const s = slope(i, j); fx += s[0]; fz += s[1]; m++; } v = m ? [fx / m, fz / m] : [0, 0]; FL.set(k, v); return v; };
    const put = (x, y, z, d, k, fx, fz) => { A.position.push(x, y, z); A.normal.push(0, 1, 0); A.aD.push(d); A.aK.push(k); A.aF.push(fx, fz); A.aS.push(k ? d : sd(x, z)); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, t = w.water[i], c = w.corners(x, y), fl = w.hazard[i] === HAZ.FLOOD;
      const beach = !t && !this.hardAt(x, y) ? this.shoreKind(x, y) : 0; if (!t && !fl && !beach) continue;
      const cs = [[x, y], [x, y + 1], [x + 1, y + 1], [x + 1, y]], hs = [c[0], c[3], c[2], c[1]], eps = (p, o) => p === o ? p + 1e-4 : p - 1e-4;
      if (beach === WATER.SEA || t === WATER.SEA && this.subOf(x, y) > 1) { const s = 5; for (let q = 0; q < s; q++) for (let p = 0; p < s; p++) { for (const [u, v] of [[p, q], [p, q + 1], [p + 1, q + 1], [p + 1, q]]) { const U = u / s, V = v / s, h = ((c[0] * (1 - U) + c[1] * U) * (1 - V) + (c[3] * (1 - U) + c[2] * U) * V) * HS; put(x + U, seaY, y + V, seaY - h + this.carve(x + Math.min(.9999, Math.max(.0001, U)), y + Math.min(.9999, Math.max(.0001, V))), 0, 0, 0); } B.quad(false); } }
      else if (t === WATER.SEA) { cs.forEach(([px, py], k) => put(px, seaY, py, seaY - (hs[k] * HS - this.carve(eps(px, x), eps(py, y))), 0, 0, 0)); B.quad(false); }
      else if (t === WATER.FRESH || beach) {
        const s = 5, f0 = flowAt(x, y), f1 = flowAt(x + 1, y), f2 = flowAt(x + 1, y + 1), f3 = flowAt(x, y + 1), flow = (U, V, a) => (f0[a] * (1 - U) + f1[a] * U) * (1 - V) + (f3[a] * (1 - U) + f2[a] * U) * V;
        for (let q = 0; q < s; q++) for (let p = 0; p < s; p++) { for (const [u, v] of [[p, q], [p, q + 1], [p + 1, q + 1], [p + 1, q]]) { const U = u / s, V = v / s, h = ((c[0] * (1 - U) + c[1] * U) * (1 - V) + (c[3] * (1 - U) + c[2] * U) * V) * HS; const cv = this.carve(x + Math.min(.9999, Math.max(.0001, U)), y + Math.min(.9999, Math.max(.0001, V))); if (t) put(x + U, h - DROP, y + V, cv - DROP, 1, flow(U, V, 0), flow(U, V, 1)); else { const F = this.freshAt(x + Math.min(.9999, Math.max(.0001, U)), y + Math.min(.9999, Math.max(.0001, V))); put(x + U, F[0], y + V, F[0] - h + cv, 1, 0, 0); } } B.quad(false); }
      }
      if (fl && !t) { cs.forEach(([px, py], k) => put(px, hs[k] * HS + .16, py, .25, 2, 0, 0)); B.quad(false); }
      if (t || beach) { // glassy side cut where the water reaches the model edge
        const cut = (ax, ay, bx, by) => { const m = 5; const f = q => { const X0 = ax + (bx - ax) * q, Y0 = ay + (by - ay) * q, bed = this.edgeY(x, y, X0, Y0, t, this.subOf(x, y), q), top = t === WATER.FRESH || beach === WATER.FRESH ? (t ? w.elevation(X0, Y0) - DROP : this.freshAt(X0, Y0)?.[0] ?? -9) : seaY; return [X0, Y0, Math.min(bed, top), top]; }; for (let q = 0; q < m; q++) { const s = f(q / m), e = f((q + 1) / m); if (s[3] - s[2] < .002 && e[3] - e[2] < .002) continue; put(s[0], s[2], s[1], s[3] - s[2], 3, 0, 0); put(e[0], e[2], e[1], e[3] - e[2], 3, 0, 0); put(e[0], e[3], e[1], 0, 3, 0, 0); put(s[0], s[3], s[1], 0, 3, 0, 0); B.quad(false); } };
        const o = .004; if (y === 0) cut(x + 1, -o, x, -o); if (y === n - 1) cut(x, n + o, x + 1, n + o); if (x === 0) cut(-o, y, -o, y + 1); if (x === n - 1) cut(n + o, y + 1, n + o, y);
      }
    }
    this.water.geometry.dispose(); this.water.geometry = B.geometry(.1); this.water.visible = B.n > 0; this.waterDirty = false;
  }
  mark(x0, y0, x1, y1) { this.hard.fill(255); const m = 3, f = v => Math.max(0, Math.min(this.nc - 1, Math.floor(v / CHUNK))); for (let cy = f(y0 - m); cy <= f(y1 + m); cy++) for (let cx = f(x0 - m); cx <= f(x1 + m); cx++) this.dirty.add(cy * this.nc + cx); this.waterDirty = true; }
  flush(max = 3) { let k = 0; for (const c of this.dirty) { if (k++ >= max) return true; this.buildChunk(c); this.dirty.delete(c); } if (this.waterDirty) { this.buildWater(); return true; } return k > 0; }
  dispose() { for (const c of this.chunks) c.geometry.dispose(); this.water.geometry.dispose(); this.mat.dispose(); this.waterMat.dispose(); this.group.removeFromParent(); }
}
