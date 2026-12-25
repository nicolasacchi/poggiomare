// One uber material family. Lighting comes from MeshLambert; albedo, windows, roofs, snow, night light,
// construction, decay, data overlays are procedural and driven by the shared uniforms U.
import { ShaderChunk, MeshLambertMaterial, DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, RepeatWrapping, LinearMipmapLinearFilter, Vector3, Vector2, Color, FrontSide } from 'three';
import { rng } from './builder.js';

function noiseTexture(n = 256) {
  // tileable value noise: R coarse fbm, G mid, B fine grain, A white
  const r = rng(77), out = new Uint8Array(n * n * 4);
  const layer = cells => { const g = new Float32Array(cells * cells).map(() => r()); return (x, y) => { const u = x / n * cells, v = y / n * cells, i = u | 0, j = v | 0; let f = u - i, h = v - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const a = g[j % cells * cells + i % cells], b = g[j % cells * cells + (i + 1) % cells], c = g[(j + 1) % cells * cells + i % cells], d = g[(j + 1) % cells * cells + (i + 1) % cells]; return (a * (1 - f) + b * f) * (1 - h) + (c * (1 - f) + d * f) * h; }; };
  const L = [4, 8, 16, 32, 64, 128].map(layer);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, s = v => Math.max(0, Math.min(255, v * 255 | 0));
    out[i] = s((L[0](x, y) * 8 + L[1](x, y) * 4 + L[2](x, y) * 2 + L[3](x, y)) / 15);
    out[i + 1] = s((L[2](x, y) * 4 + L[3](x, y) * 2 + L[4](x, y)) / 7);
    out[i + 2] = s((L[4](x, y) + L[5](x, y)) / 2); out[i + 3] = r() * 255 | 0;
  }
  const t = new DataTexture(out, n, n, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
function blank() { const t = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType); t.needsUpdate = true; return t; }

export function createUniforms() {
  return {
    uTime: { value: 0 }, uNight: { value: 0 }, uLit: { value: 0.6 }, uSnow: { value: 0 }, uWind: { value: 0.3 }, uAutumn: { value: 0 }, uDry: { value: 0.3 }, uBare: { value: 0 }, uWet: { value: 0 },
    uOver: { value: 0 }, uUnder: { value: 0 }, uSize: { value: 64 }, uGrid: { value: 0 }, uFine: { value: 1 }, uHaz: { value: 1 }, uFest: { value: 0 }, uFlash: { value: 0 }, uEra: { value: 2000 }, uSea: { value: 1.6 },
    uSky: { value: new Color(0.6, 0.8, 0.95) }, uHorizon: { value: new Color(0.95, 0.9, 0.8) }, uSun: { value: new Vector3(0.5, 0.8, 0.3) }, uSunCol: { value: new Color(1, 0.95, 0.85) },
    tNoise: { value: noiseTexture() }, tTile: { value: blank() }, tSoft: { value: blank() }, tOver: { value: blank() }, tBake: { value: blank() }, uCloud: { value: new Vector2() }, uCloudAmt: { value: 0.35 },
  };
}
export const HEAD = /* glsl */`
uniform float uTime,uNight,uLit,uSnow,uWind,uAutumn,uDry,uBare,uWet,uOver,uUnder,uSize,uGrid,uFlash,uEra,uSea,uFine,uHaz,uFest;
varying float vCl;
uniform vec3 uSky,uHorizon,uSun,uSunCol;
uniform sampler2D tNoise,tTile,tSoft,tOver,tBake;
vec3 lin(vec3 c){return c*(c*(c*0.305306011+0.682171111)+0.012522878);}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 townLight(vec4 b){return uNight*(vec3(1.,.60,.27)*b.g*1.25+vec3(1.,.74,.44)*b.b*.55);}
`;
// Direct sunlight dimmed by drifting cloud shadows: patched right after lights are accumulated.
// They are many tiles wide, so they are read once per vertex instead of once per pixel.
export const CLOUDS = `reflectedLight.directDiffuse*=vCl;`;
const CLOUD_PARS = 'uniform sampler2D tNoise; uniform vec2 uCloud; uniform float uCloudAmt; varying float vCl;\n', CLOUD_VERT = 'vCl=1.-uCloudAmt*smoothstep(.5,.68,textureLod(tNoise,vW.xz*.011+uCloud,0.).r);';
// The stock soft shadow turns its samples by a random angle in every pixel: grain on a sharp screen, a crawling weave on a coarse one.
// A fixed square of filtered samples is smooth at any pixel ratio and costs less: four of them, two on the lightest quality.
const TAP = (x, y) => `texture(shadowMap,vec3(shadowCoord.xy+vec2(${x},${y})*texelSize,shadowCoord.z))`;
export const SHADOWS = ShaderChunk.shadowmap_pars_fragment.replace(/vec2 radius = shadowRadius \* texelSize;[\s\S]*?\) \* 0\.2;/, `if(uFine>.5) shadow=.25*(${TAP('-.75', '-.75')}+${TAP('.75', '-.75')}+${TAP('-.75', '.75')}+${TAP('.75', '.75')}); else shadow=.5*(${TAP('-.45', '-.45')}+${TAP('.45', '.45')});`);

const VERT_PARS = /* glsl */`
attribute vec4 aCol; attribute vec4 aAcc;
varying vec3 vC; varying vec3 vA; varying vec2 vUv2; varying vec3 vMS; varying vec4 vInst; varying vec3 vW; varying vec3 vWN; varying float vLY;
uniform float uTime,uWind,uOver,uSquash; uniform float uBare;
` + CLOUD_PARS;
const FRAG_PARS = /* glsl */`
varying vec3 vC; varying vec3 vA; varying vec2 vUv2; varying vec3 vMS; varying vec4 vInst; varying vec3 vW; varying vec3 vWN; varying float vLY;
${HEAD}
float bandAA(float v,float a,float b,float w){return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v));}
// returns: x window mask, y frame mask, z accent mask, w lamp-able mask
vec4 windowShape(int st,vec2 f,vec2 w,vec2 cell,float seed,out float dark){
  dark=0.; vec2 a=max(w,vec2(.004)); float win=0.,fr=0.,ac=0.;
  if(st==0){ // shuttered window
    win=bandAA(f.x,.32,.68,a.x)*bandAA(f.y,.22,.78,a.y);
    ac=bandAA(f.x,.14,.86,a.x)*bandAA(f.y,.21,.79,a.y)*(1.-win);
    if(h21(cell+seed)<.22){ac=max(ac,win);win=0.;}
    dark=ac*.35*step(.5,fract(f.y*14.))*(1.-smoothstep(.012,.032,w.y));
    fr=bandAA(f.x,.28,.72,a.x)*bandAA(f.y,.15,.21,a.y);
  } else if(st==1){ // arched window
    vec2 q=f-vec2(.5,.55); float r=length(q*vec2(1.,.8)); float m=f.y<.55?bandAA(f.x,.3,.7,a.x)*smoothstep(.16-a.y,.16+a.y,f.y):1.-smoothstep(.2-a.x,.2+a.x,r);
    float o=f.y<.55?bandAA(f.x,.24,.76,a.x)*smoothstep(.1-a.y,.1+a.y,f.y):1.-smoothstep(.26-a.x,.26+a.x,r); win=m; fr=o*(1.-m);
  } else if(st==2){ // ribbon glazing
    win=bandAA(f.y,.3,.8,a.y); fr=(1.-smoothstep(.02,.02+a.x,min(f.x,1.-f.x)))*win; win*=1.-fr; ac=bandAA(f.y,.8,.92,a.y);
  } else if(st==3){ // curtain wall
    float l=max(1.-smoothstep(.03,.03+a.x,min(f.x,1.-f.x)),1.-smoothstep(.05,.05+a.y,min(f.y,1.-f.y))); win=1.-l; fr=0.; ac=l; dark=0.;
  } else if(st==4){ // shop front
    win=bandAA(f.x,.1,.9,a.x)*bandAA(f.y,.08,.62,a.y); ac=bandAA(f.y,.66,.9,a.y)*step(.0,f.x); dark=ac*.45*step(.5,fract(f.x*5.))*(1.-smoothstep(.03,.10,w.x)); fr=bandAA(f.x,.47,.53,a.x)*win; win*=1.-fr;
  } else if(st==5){ // factory multi pane
    win=bandAA(f.x,.12,.88,a.x)*bandAA(f.y,.25,.85,a.y); vec2 g=abs(fract(f*vec2(4.,4.))-.5); float l=max(smoothstep(.4,.46,g.x),smoothstep(.4,.46,g.y))*(1.-smoothstep(.035,.09,max(w.x,w.y))); ac=win*l; win*=1.-l;
  } else if(st==6){ win=bandAA(f.x,.34,.66,a.x)*bandAA(f.y,.35,.7,a.y); fr=bandAA(f.x,.28,.72,a.x)*bandAA(f.y,.28,.77,a.y)*(1.-win);
  } else if(st==7){ // balcony with rail
    win=bandAA(f.x,.24,.76,a.x)*bandAA(f.y,.06,.8,a.y); fr=bandAA(f.x,.48,.52,a.x)*win; win*=1.-fr; ac=bandAA(f.x,.08,.92,a.x)*max(bandAA(f.y,.36,.42,a.y),bandAA(f.y,.02,.38,a.y)*mix(step(.6,fract(f.x*14.)),.4,smoothstep(.012,.032,w.x))); dark=0.; win*=1.-ac; fr*=1.-ac;
  } else if(st==8){ // organic glow cells
    vec2 q=f; q.x+=.5*mod(cell.y,2.); q=fract(q)-.5; float r=length(q*vec2(1.,1.15)); win=1.-smoothstep(.34-a.x,.34+a.x,r); fr=(1.-smoothstep(.42-a.x,.42+a.x,r))*(1.-win);
  } else if(st==9){ float r=length(f-.5); win=1.-smoothstep(.2-a.x,.2+a.x,r); fr=(1.-smoothstep(.28-a.x,.28+a.x,r))*(1.-win);
  } else if(st==10){ // deep arcade
    vec2 q=f-vec2(.5,.6); float m=f.y<.6?bandAA(f.x,.18,.82,a.x):1.-smoothstep(.32-a.x,.32+a.x,length(q)); win=0.; dark=m*.62; fr=0.;
    if(m>.5&&f.y<.5&&bandAA(f.x,.32,.68,a.x)>.5) win=.5;
  } else if(st==11){ float m=bandAA(f.x,.3,.7,a.x)*(1.-smoothstep(.72-a.y,.72+a.y,f.y)); ac=m; fr=bandAA(f.x,.25,.75,a.x)*(1.-smoothstep(.78-a.y,.78+a.y,f.y))*(1.-m);
  } else if(st==12){ // roller gate
    float m=bandAA(f.x,.1,.9,a.x)*(1.-smoothstep(.8-a.y,.8+a.y,f.y)); ac=m; dark=m*.25*step(.5,fract(f.y*9.))*(1.-smoothstep(.018,.05,w.y)); fr=0.;
  } else if(st==13){ win=bandAA(f.x,.3,.7,a.x)*bandAA(f.y,.35,.72,a.y); fr=win*step(.55,fract(f.x*10.))*(1.-smoothstep(.016,.045,w.x)); win*=1.-fr; }
  return vec4(win,fr,ac,win);
}
`;
// Computes albedo + emissive from material id. Shared by batched / instanced / plain meshes.
const FRAG_COLOR = /* glsl */`
  int mid=int(vMS.x*255.+.5); int sty=int(vMS.y*255.+.5);
  vec3 col=lin(vC), acc=lin(vA); vec3 emi=vec3(0.); vec3 N=normalize(vWN);
  float state=0.,powered=1.,abandoned=0.,burning=0.,seed=0.;
  #ifdef CITY_BLD
    seed=vInst.r; state=floor(vInst.b+.5); powered=mod(state,2.); abandoned=mod(floor(state/2.),2.); burning=mod(floor(state/4.),2.);
    float cut=vInst.g;
    if(cut<900.&&uOver<.5){ if(vLY>cut+.42) discard;
      if(vLY>cut){ vec2 s=abs(fract(vec2(vW.x+vW.z,vLY)*7.)-.5); if(max(s.x,s.y)<.4) discard; col=lin(vec3(.86,.66,.36)); mid=0; }
      else if(vLY>cut-.22) { col=mix(col,lin(vec3(.74,.70,.63)),.75); if(mid==1) mid=0; } }
  #endif
  #ifdef CITY_BLD
    // the same model never looks twice the same: every address has its own shade of plaster and shutters
    if(mid==1||mid==18){ float a=fract(seed*7.31), b=fract(seed*3.77); vec3 k=mix(vec3(1.05,.985,.90),vec3(.95,1.,1.045),a)*(.90+.14*b); if(fract(seed*11.9)<.22) k*=vec3(1.04,.90,.80); col*=k; acc=mix(acc,acc.brg,step(.80,fract(seed*5.13))*.55)*(.82+.36*fract(seed*9.7)); }
  #endif
  float grain=texture2D(tNoise,(vW.xz+vW.yy*vec2(.7,1.3))*.9).b;
  vec3 V=normalize(cameraPosition-vW);
  if(mid==1){
    vec2 cell=floor(vUv2), f=fract(vUv2); vec2 w=fwidth(vUv2); float dark=0.; vec4 s=vec4(0.); float far=smoothstep(.30,.75,max(w.x,w.y)); if(far<1.) s=windowShape(sty,f,w,cell,seed*91.,dark);
    float cov=sty==3?.86:sty==2?.45:sty==10?0.:.24; s=mix(s,vec4(cov,.04,sty==0?.16:.08,cov),far); dark*=1.-far*.6;
    col*=.93+.14*grain; vec3 R=reflect(-V,N); float up=clamp(R.y*.5+.5,0.,1.); vec3 sky=mix(uHorizon*.75,uSky,up);
    float rn=h21(cell+floor(seed*97.)+floor(N.xz*3.)*7.);
    vec3 glass=mix(lin(vec3(.16,.25,.30)),sky*.62,(sty==3||sty==2)?.35+.3*rn*.6:.16+.2*rn);
    if(sty==3) glass=mix(glass,acc*.8,.32);
    if(abandoned>.5){ glass=rn<.45?lin(vec3(.45,.35,.24)):vec3(.012); s.z*=.6; col=mix(col,vec3(dot(col,vec3(.33)))*vec3(.8,.76,.66),.55)*(.62+.35*texture2D(tNoise,vec2(vW.x+vW.z,vW.y*.3)*.6).g); }
    if(abandoned<.5&&powered<.5) glass*=.35;
    float on=step(sty==3?h21(vec2(floor(cell.x*.34),cell.y)+seed*53.)*.55+rn*.45:rn,sty==3?uLit*.56:uLit*.82)*powered*(1.-abandoned)*uNight;
    vec3 warm=mix(vec3(1.,.62,.26),vec3(.95,.86,.66),step(.75,fract(rn*17.))); if(sty==3||sty==2) warm=mix(vec3(1.,.80,.50),vec3(.70,.88,1.),step(.86,fract(rn*13.))); if(sty==8) warm=mix(vec3(.3,1.,.8),vec3(1.,.7,.4),fract(rn*7.));
    col=mix(col,sty==3?acc*.35:sty==2?col*.8:lin(vec3(.95,.91,.82)),s.y); col=mix(col,acc,s.z); col*=1.-dark; col=mix(col,glass,s.x);
    if(sty==4) on=powered*(1.-abandoned)*uNight;
    emi+=warm*s.w*on*(sty==4?.95:sty==3?.52:.80)*(.30+.70*fract(rn*31.))*(.72+.28*f.y);
    if(sty==4) emi+=acc*s.z*uNight*powered*(1.-abandoned)*.25;
  } else if(mid==2){ // terracotta courses
    vec2 q=vUv2*vec2(26.,17.); vec2 w=fwidth(q); float far=smoothstep(.13,.42,max(w.x,w.y)); float r=abs(fract(q.x)-.5)*2.; float c=fract(q.y); float t=h21(floor(q));
    float s=mix((.78+.3*(1.-r*r))*(.82+.24*c)*(.86+.28*t),.97,far); col*=s; col*=.9+.2*texture2D(tNoise,vW.xz*.35).g; if(abandoned>.5) col=mix(col,vec3(.16,.13,.09),.5);
  } else if(mid==3){ vec3 R=reflect(-V,N); col*=.9+.12*grain; col=mix(col,mix(uHorizon,uSky,clamp(R.y+.3,0.,1.)),.18); emi+=uSunCol*pow(max(dot(R,uSun),0.),24.)*.5*(1.-uNight);
  } else if(mid==4){ emi+=col*uNight*1.6*powered*(1.-abandoned); col=mix(col,vec3(.8),.3);
  } else if(mid==5||mid==6){
    float n=texture2D(tNoise,vW.xz*.6+vW.y*.4).g; col*=.72+.5*n;
    if(mid==5){ vec3 fall=mix(lin(vec3(.86,.55,.18)),lin(vec3(.74,.30,.16)),step(.5,h21(floor(vW.xz)))); col=mix(col,fall*(.7+.5*n),uAutumn*.85); col=mix(col,lin(vec3(.50,.42,.33)),uBare*.8); }
    else col=mix(col,col*vec3(1.12,1.02,.75),uDry*.4);
    float rim=pow(1.-max(dot(N,V),0.),2.); col+=col*rim*.35;
  } else if(mid==7){ float n=texture2D(tNoise,vW.xz*1.6+uTime*vec2(.03,.02)).g; col=mix(col,uSky,.25)*(.75+.6*n); emi+=col*uNight*powered*.35;
  } else if(mid==8){ emi+=col*(step(.5,fract(uTime*.6+seed*3.))*(.3+1.7*uNight))*powered*(1.-abandoned);
  } else if(mid==9){ vec2 q=vUv2*9.; vec2 w=fwidth(q); vec2 g=abs(fract(q)-.5); float l=max(smoothstep(.44-w.x,.44+w.x,g.x),smoothstep(.44-w.y,.44+w.y,g.y)); vec3 R=reflect(-V,N); vec3 p=mix(col,uSky,.22+.35*pow(1.-max(dot(N,V),0.),2.)); col=mix(p,vec3(.55,.62,.68),l*.55*(1.-smoothstep(.3,.8,max(w.x,w.y)))); emi+=uSunCol*pow(max(dot(R,uSun),0.),40.)*(1.-uNight);
  } else if(mid==10){ vec2 q=vUv2*vec2(9.,14.); q.x+=.5*mod(floor(q.y),2.); vec2 w=fwidth(q); vec2 g=abs(fract(q)-.5); float l=max(smoothstep(.44-w.x,.47+w.x,g.x),smoothstep(.40-w.y,.45+w.y,g.y))*(1.-smoothstep(.16,.45,max(w.x,w.y))); col*=(.84+.28*mix(h21(floor(q)),.5,smoothstep(.16,.45,max(w.x,w.y))))*(1.-.25*l);
  } else if(mid==11){ float n=texture2D(tNoise,vW.xz*.8+vec2(vW.y*.7-uTime*.12,uTime*.05)).g; emi+=col*(.7+1.3*n);
  } else if(mid==12){ float w=fwidth(vUv2.x*22.); col*=mix(.8+.3*abs(fract(vUv2.x*22.)-.5)*2.,.95,smoothstep(.15,.45,w)); col*=.93+.12*grain;
  } else if(mid==13){
    #ifdef CITY_MOV
      col*=lin(vInst.rgb);
    #endif
    col+=uSky*.05;
  } else if(mid==14){ emi+=col*(.15+1.25*uNight)*powered*(1.-abandoned);
  } else if(mid==15){ float n=texture2D(tNoise,vW.xz*.8).g, px=length(fwidth(vW.xz)), nk=1.-smoothstep(.010,.034,px); float bl=texture2D(tNoise,vec2(vW.x*1.6+vW.z*.4,vW.z*.42)).b; col*=(.75+.5*n)*(1.+(bl-.5)*.8*nk)*(1.+.045*sign(sin((vW.x+vW.z)*17.))*(1.-smoothstep(.02,.07,px))); col=mix(col,lin(vec3(.80,.69,.38)),uDry*.35); 
  } else if(mid==16){ vec2 q=vW.xz*7.; vec2 w=fwidth(q); vec2 g=abs(fract(q)-.5); float l=max(smoothstep(.45-w.x,.46+w.x,g.x),smoothstep(.45-w.y,.46+w.y,g.y))*(1.-smoothstep(.15,.45,max(w.x,w.y))); col*=(.9+.16*mix(h21(floor(q)),.5,smoothstep(.2,.6,max(w.x,w.y))))*(1.-.16*l);
  } else if(mid==17){ vec3 R=reflect(-V,N); float fr=pow(1.-max(dot(N,V),0.),3.); col=mix(col*.7,mix(uHorizon,uSky,clamp(R.y*.5+.6,0.,1.)),.3+.5*fr); emi+=uSunCol*pow(max(dot(R,uSun),0.),60.)*.8*(1.-uNight)+vC*vec3(1.,.74,.42)*uNight*powered*(1.-abandoned)*(.05+.34*smoothstep(.75,.0,N.y));
  } else { col*=.92+.14*grain; if(abandoned>.5) col=mix(col,vec3(.17,.15,.12),.35); }
  #ifdef CITY_INST
    col*=lin(vInst.rgb);
  #endif
  #ifdef CITY_BLD
    col*=mix(.74,1.,smoothstep(0.,.32,vLY)); // contact shading
    if(burning>.5){ float n=texture2D(tNoise,vec2(vW.x*.8+vW.y*.35,vW.z*.8+vW.y*.6-uTime*.4)).g; float ch=texture2D(tNoise,vec2(vW.x+vW.y*.5,vW.z+vW.y*.4)*.35).g; col*=mix(.22,.75,smoothstep(.35,.65,ch)); emi+=vec3(.95,.19,.012)*smoothstep(.56,.74,n)*smoothstep(.62,.38,ch)*(1.+.3*sin(uTime*11.+vW.x*5.)); }
    if(state>=16.){ emi+=vec3(.25,.18,.04)*(.6+.4*sin(uTime*4.)); }
  #endif
  // snow settles on whatever faces the sky
  float sn=uSnow*smoothstep(.35,.75,N.y+(grain-.5)*.35); if(mid!=4&&mid!=8&&mid!=11&&mid!=14) col=mix(col,vec3(.86,.90,.96),sn*.92);
  col*=1.-uWet*.22;
  // baked shade between buildings and the light of the street, both fading with height
  if(vLY<1.15){ vec4 bk=texture2D(tBake,vW.xz/uSize); col*=1.-bk.r*.62*(1.-smoothstep(.0,.9,vLY))*(1.-uOver); emi+=col*townLight(bk)*(1.-smoothstep(.15,1.15,vLY))*(N.y>.5?1.:.8); }
  emi+=col*uFlash;
  if(uOver>.01){ vec3 pale=mix(vec3(dot(col,vec3(.3,.5,.2))),vec3(.62,.60,.56),.65);
    #ifdef CITY_BLD
      vec4 o=texture2D(tOver,vW.xz/uSize); pale=mix(pale,lin(o.rgb),o.a*.55);
    #endif
    col=mix(col,pale,uOver); emi*=1.-uOver*.85; }
  diffuseColor.rgb=col; totalEmissiveRadiance+=emi;
`;

export function cityMaterial(U, mode, extra = {}) {
  const m = new MeshLambertMaterial({ side: FrontSide, ...extra });
  m.defines = { ...(m.defines || {}), ['CITY_' + mode]: 1 };
  const squash = { value: mode === 'BLD' ? 1 : 0 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uSquash: squash });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <color_vertex>', /* glsl */`
        vC=aCol.rgb; vA=aAcc.rgb; vMS=vec3(aCol.a,aAcc.a,0.); vUv2=uv; vInst=vec4(1.);
        #ifdef USE_BATCHING_COLOR
          vInst=getBatchingColor(getIndirectIndex(gl_DrawID));
        #elif defined(USE_INSTANCING_COLOR)
          vInst=vec4(instanceColor.rgb,1.);
        #endif`)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed=position; vLY=position.y;
        transformed.y*=1.-uOver*uSquash*.62;
        mat4 wm=modelMatrix;
        #ifdef USE_BATCHING
          wm=wm*batchingMatrix;
        #endif
        #ifdef USE_INSTANCING
          wm=wm*instanceMatrix;
        #endif
        { float id=aCol.a*255.; if(id>4.5&&id<6.5){ vec4 o=wm*vec4(position,1.); float a=max(position.y,0.); float g=sin(uTime*(1.2+uWind)+o.x*.9+o.z*.7)+.5*sin(uTime*2.7+o.x*2.1); transformed.x+=g*a*a*.05*uWind; transformed.z+=g*a*a*.03*uWind;
          #ifndef CITY_BLD
          if(id<5.5) transformed.xz*=1.-.25*uBare*step(.15,position.y);
          #endif
        } }
        vW=(wm*vec4(transformed,1.)).xyz; { mat3 q=mat3(wm); vWN=normalize(q*(objectNormal/vec3(dot(q[0],q[0]),dot(q[1],q[1]),dot(q[2],q[2])))); } ${CLOUD_VERT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <shadowmap_pars_fragment>', SHADOWS)
      .replace('#include <color_fragment>', FRAG_COLOR).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CLOUDS);
  };
  m.customProgramCacheKey = () => 'city' + mode;
  return m;
}
// Generic helper for the terrain / road / water patches.
export function patched(U, params, key, { vPars = '', vMain, fPars = '', fMain, fEnd = '', uniforms = {} }) {
  const m = new MeshLambertMaterial(params);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + CLOUD_PARS + vPars).replace('#include <begin_vertex>', 'vec3 transformed=position;\n' + vMain + '\nvW=(modelMatrix*vec4(transformed,1.)).xyz;' + CLOUD_VERT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + HEAD + fPars).replace('#include <shadowmap_pars_fragment>', SHADOWS).replace('#include <color_fragment>', fMain).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CLOUDS).replace('#include <opaque_fragment>', fEnd + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => key;
  return m;
}
