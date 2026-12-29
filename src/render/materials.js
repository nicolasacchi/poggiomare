// One uber material family. Lighting comes from MeshLambert; albedo, windows, roofs, snow, night light,
// construction, decay, data overlays are procedural and driven by the shared uniforms U.
import { ShaderChunk, MeshLambertMaterial, DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, RepeatWrapping, LinearMipmapLinearFilter, Vector4, Vector3, Vector2, Color, FrontSide } from 'three';
import { rng } from './builder.js';
import { patternTexture } from './patterns.js';

let noise = null;
function noiseTexture(n = 256) {
  if (!noise) noise = noisePixels(n); const t = new DataTexture(noise, n, n, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
function noisePixels(n) {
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
  return out;
}
function blank() { const t = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType); t.needsUpdate = true; return t; }

/** lazy: the drawings of walls and roofs are left to the loading steps (patternSteps). */
export function createUniforms(lazy = false) {
  return {
    uTime: { value: 0 }, uNight: { value: 0 }, uLit: { value: 0.6 }, uSnow: { value: 0 }, uWind: { value: 0.3 }, uAutumn: { value: 0 }, uDry: { value: 0.3 }, uBare: { value: 0 }, uWet: { value: 0 },
    uOver: { value: 0 }, uUnder: { value: 0 }, uSize: { value: 64 }, uGrid: { value: 0 }, uFine: { value: 1 }, uHaz: { value: 1 }, uFest: { value: 0 }, uFlash: { value: 0 }, uEra: { value: 2000 }, uSea: { value: 1.6 }, uOrg: { value: new Vector2() }, uRise: { value: new Vector4() },
    uSky: { value: new Color(0.6, 0.8, 0.95) }, uHorizon: { value: new Color(0.95, 0.9, 0.8) }, uSun: { value: new Vector3(0.5, 0.8, 0.3) }, uSunCol: { value: new Color(1, 0.95, 0.85) },
    tNoise: { value: noiseTexture() }, tTile: { value: blank() }, tSoft: { value: blank() }, tOver: { value: blank() }, tBake: { value: blank() }, uCloud: { value: new Vector2() }, uCloudAmt: { value: 0.35 }, tPat: { value: patternTexture(4, lazy) },
  };
}
export const HEAD = /* glsl */`
uniform float uTime,uNight,uLit,uSnow,uWind,uAutumn,uDry,uBare,uWet,uOver,uUnder,uSize,uGrid,uFlash,uEra,uSea,uFine,uHaz,uFest;
varying float vCl;
uniform vec2 uOrg;
// where a point is called, whatever the place of the land in its frame: everything drawn by lot or from the noise goes by it
#define wN vec3(vW.x-uOrg.x,vW.y,vW.z-uOrg.y)
uniform vec3 uSky,uHorizon,uSun,uSunCol;
uniform sampler2D tNoise,tTile,tSoft,tOver,tBake;
vec3 lin(vec3 c){return c*(c*(c*0.305306011+0.682171111)+0.012522878);}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 townLight(vec4 b){return uNight*(vec3(1.,.60,.27)*b.g*1.25+vec3(1.,.74,.44)*b.b*.55);}
`;
// One sun and one sky light the town: written out here, instead of the general loops of three.js, they cost a pixel much less. What faces away from the
// sun never asks the shadow map. Cloud shadows drift over the direct light: they are many tiles wide, so they are read once per vertex instead of once per pixel.
export const light = n => /* glsl */`{ vec3 nW=${n}; float sd=dot(nW,(vec4(directionalLights[0].direction,0.)*viewMatrix).xyz);
  if(sd>0.){
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if(receiveShadow){ DirectionalLightShadow q=directionalLightShadows[0]; sd*=getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowIntensity,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]); }
    #endif
    reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*(sd*RECIPROCAL_PI*vCl); }
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,nW.y*.5+.5)*RECIPROCAL_PI; }`;
const LIGHTS = /#include <lights_lambert_fragment>[\s\S]*?#include <lights_fragment_end>/;
const CLOUD_PARS = 'uniform sampler2D tNoise; uniform vec2 uCloud; uniform float uCloudAmt; uniform vec2 uOrg; uniform vec4 uRise; varying float vCl;\n', CLOUD_VERT = 'vCl=1.-uCloudAmt*smoothstep(.5,.68,textureLod(tNoise,(vW.xz-uOrg)*.011+uCloud,0.).r);';
// New land unrolls from the old border: only the place on the screen changes, colours and light are those of the finished ground. uRise: direction out of the border, border, how much is missing.
const RISE = '#include <project_vertex>\nif(uRise.w>0.){ float rD=clamp((dot(uRise.xy,vW.xz)-uRise.z)/32.,0.,1.); gl_Position=projectionMatrix*viewMatrix*vec4(vW.x,vW.y-(vW.y+1.72)*uRise.w*rD*rD*(3.-2.*rD),vW.z,1.); }';
// The stock soft shadow turns its samples by a random angle in every pixel: grain on a sharp screen, a crawling weave on a coarse one.
// A fixed square of filtered samples is smooth at any pixel ratio and costs less: four of them, two on the lightest quality.
const TAP = (x, y) => `texture(shadowMap,vec3(shadowCoord.xy+vec2(${x},${y})*texelSize,shadowCoord.z))`;
export const SHADOWS = ShaderChunk.shadowmap_pars_fragment.replace(/vec2 radius = shadowRadius \* texelSize;[\s\S]*?\) \* 0\.2;/, `if(uFine>.5) shadow=.25*(${TAP('-.75', '-.75')}+${TAP('.75', '-.75')}+${TAP('-.75', '.75')}+${TAP('.75', '.75')}); else shadow=.5*(${TAP('-.45', '-.45')}+${TAP('.45', '.45')});`);

const VERT_PARS = /* glsl */`
attribute vec4 aCol; attribute vec4 aAcc;
#ifdef CITY_LAND
attribute float aG;
#endif
varying vec3 vC; varying vec3 vA; varying vec2 vUv2; flat varying vec3 vMS; flat varying vec4 vInst; flat varying vec3 vSt; varying vec3 vW; varying vec3 vWN; varying float vLY;
uniform float uTime,uWind,uOver,uSquash; uniform float uBare;
vec3 lin(vec3 c){return c*(c*(c*0.305306011+0.682171111)+0.012522878);}
` + CLOUD_PARS;
const FRAG_PARS = /* glsl */`
varying vec3 vC; varying vec3 vA; varying vec2 vUv2; flat varying vec3 vMS; flat varying vec4 vInst; flat varying vec3 vSt; varying vec3 vW; varying vec3 vWN; varying float vLY;
uniform highp sampler2DArray tPat;
${HEAD}`;
// Computes albedo + emissive from material id. Shared by batched / instanced / plain meshes.
// The drawings (windows, courses, joints) come from the pattern texture: one look-up, thinned out by its own mip maps.
const FRAG_COLOR = /* glsl */`
  int mid=int(vMS.x+.5), sty=int(vMS.y+.5); vec3 col=vC, acc=vA, emi=vec3(0.), N=normalize(vWN); float powered=vSt.x, abandoned=vSt.y, live=powered*(1.-abandoned), seed=vInst.r;
  #ifdef CITY_BLD
    float cut=vInst.g;
    if(cut<900.&&uOver<.5){ // a building site: scaffolding above the walls, never a hole, because a shader that may drop pixels makes the card draw hidden ones too
      if(vLY>cut){ vec2 s=abs(fract((vLY>cut+.41?vec2(wN.x+wN.z,wN.x-wN.z)/* the lid: a pattern by height would make all of it flash while it rises */:vec2(wN.x+wN.z,vLY))*7.)-.5); col=max(s.x,s.y)<.4?mix(vec3(.10,.085,.065),col*.45,.5):vec3(.71,.39,.12); mid=0; }
      else if(vLY>cut-.22) { col=mix(col,vec3(.51,.45,.35),.75); if(mid==1) mid=0; } }
  #endif
  vec4 gn=texture2D(tNoise,(wN.xz+wN.yy*vec2(.7,1.3))*.75); float grain=gn.b, lay=vMS.z, rn=0., rk=0.;
  if(mid==1){ vec2 cell=floor(vUv2); rn=h21(cell+floor(seed*97.)+floor(N.xz*3.)*7.); rk=h21(cell+seed*91.); if(sty==0&&rk<.22) lay=15.; }
  vec4 pt=texture(tPat,vec3(vUv2,lay));
  if(mid==1){
    float up=N.y*.5+.5; vec3 V=normalize(cameraPosition-vW); up=clamp(reflect(-V,N).y*.5+.5,0.,1.); vec3 sky=mix(uHorizon*.75,uSky,up); bool big=sty==3||sty==2;
    vec2 w=fwidth(vUv2); float far=smoothstep(.45,1.1,max(w.x,w.y)); rn=mix(rn,.5,far*.6);
    vec3 glass=mix(vec3(.022,.051,.073),sky*.62,big?.35+.18*rn:.16+.2*rn); if(sty==3) glass=mix(glass,acc*.8,.32);
    col*=.93+.14*grain;
    if(abandoned>.5){ glass=rn<.45?vec3(.17,.10,.047):vec3(.012); pt.b*=.6; col=mix(col,vec3(dot(col,vec3(.33)))*vec3(.8,.76,.66),.55)*(.62+.35*texture2D(tNoise,vec2(wN.x+wN.z,wN.y*.3)*.6).g); } else if(powered<.5) glass*=.35;
    col=(col*max(0.,1.-pt.r-pt.g-pt.b)+(sty==2?col*.8:vec3(.89,.81,.64))*pt.g+acc*pt.b)*(1.-pt.a)+glass*pt.r; // shares of one cell: they still add up to one when the mip maps blur them
    if(uNight>.01){ float lt=sty==3?uLit*.56:uLit*.82, on=sty==4?1.:mix(step(sty==3?h21(vec2(floor(vUv2.x*.34),floor(vUv2.y))+seed*53.)*.55+rn*.45:rn,lt),lt,far); float hu=fract(rn*17.);
      vec3 warm=big?mix(vec3(1.,.80,.50),vec3(.70,.88,1.),step(.86,hu)):sty==8?mix(vec3(.3,1.,.8),vec3(1.,.7,.4),hu):mix(vec3(1.,.62,.26),vec3(.95,.86,.66),step(.75,hu));
      emi+=(warm*pt.r*on*(sty==4?.95:sty==3?.52:.80)*(.30+.70*fract(rn*31.))*(.72+.28*fract(vUv2.y))+(sty==4?acc*pt.b*.25:vec3(0.)))*uNight*live; }
  } else if(mid==2||mid==10||mid==12||mid==16){ col*=pt.r*1.5*(mid==16?1.:.9+.2*gn.g); if(abandoned>.5&&mid==2) col=mix(col,vec3(.022,.015,.008),.5);
  } else if(mid==5||mid==6){
    col*=.72+.5*gn.g;
    if(mid==5){ vec3 fall=mix(vec3(.71,.26,.027),vec3(.51,.073,.022),step(.5,h21(floor(wN.xz)))); col=mix(col,fall*(.7+.5*gn.g),uAutumn*.85); col=mix(col,vec3(.21,.15,.089),uBare*.8); }
    else col=mix(col,col*vec3(1.12,1.02,.75),uDry*.4);
    float rim=1.-max(dot(N,normalize(cameraPosition-vW)),0.); col+=col*rim*rim*.35*(1.-uNight);
  } else if(mid==0||mid==18||mid==13){ col*=.92+.14*grain; if(abandoned>.5) col=mix(col,vec3(.17,.15,.12),.35);
  } else if(mid==15){ float px=length(fwidth(wN.xz)), nk=1.-smoothstep(.010,.034,px), bl=texture2D(tNoise,vec2(wN.x*1.6+wN.z*.4,wN.z*.42)).b; col*=(.75+.5*gn.g)*(1.+(bl-.5)*.8*nk)*(1.+.045*sign(sin((wN.x+wN.z)*17.))*(1.-smoothstep(.02,.07,px))); col=mix(col,vec3(.60,.43,.12),uDry*.35);
  } else if(mid==4){ emi+=col*uNight*1.6*live; col=mix(col,vec3(.8),.3);
  } else if(mid==14){ emi+=col*(.15+1.25*uNight)*live;
  } else if(mid==8){ emi+=col*(step(.5,fract(uTime*.6+seed*3.))*(.3+1.7*uNight))*live;
  } else if(mid==11){ float n=texture2D(tNoise,wN.xz*.8+vec2(wN.y*.7-uTime*.12,uTime*.05)).g; emi+=col*(.7+1.3*n);
  } else if(mid==7){ float n=texture2D(tNoise,wN.xz*1.6+uTime*vec2(.03,.02)).g; col=mix(col,uSky,.25)*(.75+.6*n); emi+=col*uNight*powered*.35;
  } else { vec3 V=normalize(cameraPosition-vW), R=reflect(-V,N); float sp=max(dot(R,uSun),0.), nv=1.-max(dot(N,V),0.); vec3 sky=mix(uHorizon,uSky,clamp(R.y*.5+.6,0.,1.));
    if(mid==3){ col=mix(col*(.9+.12*grain),sky,.18); emi+=uSunCol*pow(sp,24.)*.5*(1.-uNight); }
    else if(mid==9){ col=mix(mix(col,uSky,.22+.35*nv*nv),vec3(.55,.62,.68),pt.r*.75); emi+=uSunCol*pow(sp,40.)*(1.-uNight); }
    else { col=mix(col*.7,sky,.3+.5*nv*nv*nv); emi+=uSunCol*pow(sp,60.)*.8*(1.-uNight)+vC*vec3(1.2,.86,.45)*uNight*live*(.05+.34*smoothstep(.75,.0,N.y)); } }
  #ifdef CITY_BLD
    col*=mix(.74,1.,smoothstep(0.,.32,vLY)); // contact shading
    if(vSt.z>.5){ float n=texture2D(tNoise,vec2(wN.x*.8+wN.y*.35,wN.z*.8+wN.y*.6-uTime*.4)).g; float ch=texture2D(tNoise,vec2(wN.x+wN.y*.5,wN.z+wN.y*.4)*.35).g; col*=mix(.22,.75,smoothstep(.35,.65,ch)); emi+=vec3(.95,.19,.012)*smoothstep(.56,.74,n)*smoothstep(.62,.38,ch)*(1.+.3*sin(uTime*11.+wN.x*5.)); }
    if(mod(floor(vInst.b*.0625),2.)>.5) emi+=vec3(.25,.18,.04)*(.6+.4*sin(uTime*4.));
    if(vInst.b>31.5&&mid!=5&&mid!=6&&mid!=15&&mid!=7&&mid!=11){ // age, care and style of a building: src/render/life/heritage.js writes the bits
      float lk=floor(vInst.b/32.), old=mod(lk,4.), bad=mod(floor(lk*.25),2.), neat=mod(floor(lk*.125),2.), kept=mod(floor(lk*.0625),2.), fam=mod(floor(lk/32.),8.), wallish=1.-smoothstep(.25,.5,abs(N.y)), px=length(fwidth(wN)), run=abs(N.x)>abs(N.z)?wN.z:wN.x; bool wall=mid==1||mid==0||mid==18;
      if(fam>.5&&mid==1&&sty!=3&&sty!=2){ float g=dot(col,vec3(.3,.55,.15)); vec3 t=fam<1.5?vec3(.93,.90,.80):fam<2.5?vec3(.42,.145,.075)*(.85+.3*step(.5,fract(floor(vLY*26.)*.5+run*9.))*(1.-smoothstep(.01,.04,px))):fam<3.5?mix(mix(vec3(.80,.50,.40),vec3(.78,.68,.38),step(.33,fract(seed*7.7))),vec3(.47,.66,.62),step(.66,fract(seed*7.7))):vec3(.55,.45,.30)*(.8+.4*h21(floor(vec2(run*9.+floor(vLY*11.)*.5,vLY*11.)))*(1.-smoothstep(.02,.07,px))+.1); col=mix(col,t*(.45+g*.95),(1.-pt.r)*(1.-pt.a)*(fam<1.5?.82:.74)); if(fam<1.5) col=mix(col,vec3(.05,.21,.36),pt.b*.9); if(fam>3.5) col=mix(col,vec3(.05,.11,.075),pt.b*.85); }
      if(fam>.5&&mid==2){ float g=dot(col,vec3(.4,.45,.15))*3.2; vec3 t=fam<1.5?vec3(.62,.27,.15):fam<2.5?vec3(.25,.065,.04):fam<3.5?vec3(.60,.20,.06):vec3(.20,.225,.235); col=mix(col,t*(.35+clamp(g,0.,1.6)*.65),.86); }
      float st=texture2D(tNoise,vec2(run*1.15+seed*3.,vLY*.16+seed)).g, bl=texture2D(tNoise,vec2(run*.42+seed*5.,vLY*.46+seed*2.)).b, tp=texture2D(tNoise,wN.xz*.9+seed).g;
      if(old>.5){ float k=old/3.; if(wall) col*=mix(vec3(1.),mix(vec3(.66,.56,.42),vec3(1.),smoothstep(.36,.62,st)),(.35+.5*k)*wallish); if(N.y>.25) col=mix(col,vec3(.20,.21,.11),smoothstep(.50,.72,tp)*(.30+.45*k)); col=mix(col,vec3(dot(col,vec3(.33)))*vec3(1.06,1.,.88),.12+.16*k); }
      if(bad>.5){ float hole=smoothstep(.50,.56,bl)*wallish, damp=1.-smoothstep(.05,.75,vLY+(st-.5)*.7); col=mix(col,vec3(dot(col,vec3(.33)))*vec3(.98,.90,.74),.55)*.80; if(wall){ col=mix(col,vec3(.34,.13,.075)*(.75+.5*step(.12,fract(vLY*17.))),hole*.92*(1.-pt.r*.6)); col=mix(col,vec3(.085,.12,.04),damp*.62*wallish); } if(N.y>.25) col=mix(col,vec3(.10,.125,.045),smoothstep(.46,.54,tp)*.80); emi*=.35; }
      if(neat>.5){ { float g=dot(col,vec3(.3,.55,.15)); col=max(vec3(0.),mix(vec3(g),pow(max(col,0.),vec3(.80)),1.12))*vec3(1.14,1.11,1.04); } if(wall) col=mix(col,vec3(.98,.95,.86),wallish*(smoothstep(.10,.085,vLY)+smoothstep(.02,.0,abs(vLY-.36))*(1.-pt.r)*.9)); }
      if(kept>.5&&wall){ float in1=smoothstep(.175,.18,vLY)*(1.-smoothstep(.275,.28,vLY)), ck=step(.5,fract(floor(run*10.)*.5+floor((vLY-.18)*20.)*.5)); col=mix(col,mix(mix(vec3(.94,.91,.80),vec3(.03,.17,.38),ck),vec3(.42,.49,.56),smoothstep(.03,.09,px)),in1*wallish*.96); }
    }
  #endif
  // snow settles on whatever faces the sky
  if(uSnow>0.&&mid!=4&&mid!=8&&mid!=11&&mid!=14) col=mix(col,vec3(.86,.90,.96),uSnow*smoothstep(.35,.75,N.y+(grain-.5)*.35)*.92);
  col*=1.-uWet*.22;
  if(uNight>.01) col=mix(col,vec3(dot(col,vec3(.16,.62,.22)))*vec3(.86,.93,1.12),uNight*(mid==5||mid==6||mid==15?.62:.22)); // in the dark the eye loses colour, reds and petals first
  // baked shade between buildings and the light of the street, both fading with height above the ground
  if(vLY<1.15){ 
    #ifdef CITY_LAND
      vec4 bk=texture2D(tBake,(vW.xz+N.xz*.3)/uSize); // a wall takes the light of the street before it, not of the garden behind
    #else
      vec4 bk=texture2D(tBake,vW.xz/uSize);
    #endif
     col*=1.-bk.r*.62*(1.-smoothstep(.0,.9,vLY))*(1.-uOver); emi+=col*townLight(bk)*(1.-smoothstep(.15,1.15,vLY))*(N.y>.5?1.:.8); }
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
        int id=int(aCol.a*255.+.5), st=int(aAcc.a*255.+.5); vC=lin(aCol.rgb); vA=lin(aAcc.rgb); vMS=vec3(id,st,id==1?1+st:id==2?16:id==10?17:id==12?18:id==9?19:id==16?20:0); vInst=vec4(0.,1000.,1.,1.); vSt=vec3(1.,0.,0.);
        vUv2=id==1?uv:id==2?uv*vec2(3.25,2.125):id==10?uv*vec2(1.125,1.75):id==12?vec2(uv.x*2.75,.5):id==9?uv*1.125:vec2(.5);
        #ifdef USE_BATCHING_COLOR
          vInst=getBatchingColor(getIndirectIndex(gl_DrawID));
        #elif defined(USE_INSTANCING_COLOR)
          vC*=lin(instanceColor.rgb);
        #endif
        #ifdef CITY_MOV
          if(id==13) vC*=lin(vInst.rgb); vInst=vec4(0.,1000.,1.,1.);
        #endif
        #ifdef CITY_BLD
          vSt=vec3(mod(vInst.b,2.),mod(floor(vInst.b*.5),2.),mod(floor(vInst.b*.25),2.));
          // the same model never looks twice the same: every address has its own shade of plaster and shutters
          if(id==1||id==18){ float sd=vInst.r, a=fract(sd*7.31), b=fract(sd*3.77); vec3 k=mix(vec3(1.05,.985,.90),vec3(.95,1.,1.045),a)*(.90+.14*b); if(fract(sd*11.9)<.22) k*=vec3(1.04,.90,.80); vC*=k; vA=mix(vA,vA.brg,step(.80,fract(sd*5.13))*.55)*(.82+.36*fract(sd*9.7)); }
        #endif`)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed=position;
        #ifdef CITY_LAND
          vLY=aG; // drawn in map coordinates: the height that counts is the one above the ground
        #else
          vLY=position.y;
          #ifdef CITY_BLD
            if(vInst.g<900.&&uOver<.5) vLY=transformed.y=min(vLY,vInst.g+.42);
          #endif
          transformed.y*=1.-uOver*uSquash*.62;
        #endif
        mat4 wm=modelMatrix;
        #ifdef USE_BATCHING
          wm=wm*batchingMatrix;
        #endif
        #ifdef USE_INSTANCING
          wm=wm*instanceMatrix;
        #endif
        { if(id==5||id==6){ vec4 o=wm*vec4(position,1.); o.xz-=uOrg; float a=clamp(vLY,0.,1.4); float g=sin(uTime*(1.2+uWind)+o.x*.9+o.z*.7)+.5*sin(uTime*2.7+o.x*2.1); transformed.x+=g*a*a*.05*uWind; transformed.z+=g*a*a*.03*uWind;
          #if !defined(CITY_BLD) && !defined(CITY_LAND)
          if(id==5) transformed.xz*=1.-.25*uBare*step(.15,position.y);
          #endif
        } }
        vW=(wm*vec4(transformed,1.)).xyz; { mat3 q=mat3(wm); vWN=normalize(q*(objectNormal/vec3(dot(q[0],q[0]),dot(q[1],q[1]),dot(q[2],q[2])))); } if(id==16) vUv2=vW.xz*.875; ${CLOUD_VERT}`).replace('#include <project_vertex>', RISE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <shadowmap_pars_fragment>', SHADOWS)
      .replace('#include <color_fragment>', FRAG_COLOR).replace(LIGHTS, light('N'));
  };
  m.customProgramCacheKey = () => 'city' + mode;
  return m;
}
// Generic helper for the terrain / road / water patches.
export function patched(U, params, key, { vPars = '', vMain, fPars = '', fMain, fEnd = '', uniforms = {}, normal = '(vec4(normal,0.)*viewMatrix).xyz' }) {
  const m = new MeshLambertMaterial(params);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + CLOUD_PARS + vPars).replace('#include <begin_vertex>', 'vec3 transformed=position;\n' + vMain + '\nvW=(modelMatrix*vec4(transformed,1.)).xyz;' + CLOUD_VERT).replace('#include <project_vertex>', RISE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + HEAD + fPars).replace('#include <shadowmap_pars_fragment>', SHADOWS).replace('#include <color_fragment>', fMain).replace(LIGHTS, light(normal)).replace('#include <opaque_fragment>', fEnd + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => key;
  return m;
}
