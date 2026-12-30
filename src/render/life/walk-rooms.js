// D - Scendere in strada: what is behind the glass and what is written over the door. The town paints its windows as dark panes on a flat wall; near the walker each pane becomes a small box seen through its hole: floor,
// ceiling, walls, shelves, curtains, desks, worked out in the shader from the direction of the eye, so a window costs four corners and no picture. Porches get the same depth. The signs take their letters from the sheet of
// walk-names.js. All of it is one material, that of the town with two more kinds of surface (ROOM, SIGN), used only for what walk-dress.js makes: the shader of the town itself is not touched.
import { DataTexture, RedFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { cityMaterial } from '../materials.js';
import { W } from '../builder.js';
import { sheet } from './walk-names.js';

export const ROOM = 20, SIGN = 21;
export const KIND = { HOME: 0, SHOP: 1, OFFICE: 2, WORKS: 3, PORCH: 4 };
/** The hole of each painted window: [x0, x1, y0, y1] in its cell, as walk-paint.js draws it, and the curve on top: [radius across, radius up] or nothing. */
export const HOLE = { [W.SHUTTER]: [.32, .68, .22, .78], [W.ARCH]: [.30, .70, .16, .55, .20, .25], [W.STRIP]: [.0005, .9995, .30, .80], [W.CURTAIN]: [.0005, .9995, .0005, .9995], [W.SHOP]: [.10, .90, .08, .62], [W.FACTORY]: [.12, .88, .25, .85], [W.SMALL]: [.34, .66, .35, .70], [W.BALCONY]: [.24, .76, .06, .80], [W.ARCADE]: [.18, .82, .0005, .60, .32, .32] };
/** Which room is behind a window. */
export const kindOf = (style, type, year) => style === W.ARCADE ? KIND.PORCH : style === W.SHOP ? KIND.SHOP : style === W.FACTORY || /^I/.test(type) ? KIND.WORKS : style === W.CURTAIN || style === W.STRIP && !/^R/.test(type) || /^(CH|t_|s_|g_|m_)/.test(type) && year > 1935 && style !== W.SHUTTER ? KIND.OFFICE : KIND.HOME;
/** Draws the pane of a cell of w x h, a hair in front of the wall. The numbers of the single window come later (Press.glass). */
export function pane(b, style, w, h, acc) {
  const H = HOLE[style]; if (!H) return; const [x0, x1, y0, y1, rx, ry] = H, byte = v => Math.max(1, Math.min(255, Math.round(v / .6 * 255))), col = byte(w) << 16 | byte(h) << 8, z = .0009, q = (u, v) => [(u - .5) * w, v * h, z], put = (u, v) => b.vert(...q(u, v), 0, 0, 1, u, v, col, ROOM, acc, style); let i = put(x0, y0); put(x1, y0); put(x1, y1); put(x0, y1); b.i.push(i, i + 1, i + 2, i, i + 2, i + 3); if (!rx) return;
  const c = (x0 + x1) / 2, n = 9; i = put(c, y1); for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; put(c + Math.cos(a) * rx, y1 + Math.sin(a) * ry); if (k) b.i.push(i, i + k, i + k + 1); }
}
/** What the shader has to know of one window, hidden in the whole part of its place in the drawing. light 0..1: at what hour it goes dark; tone 0..7; cell and of: which of how many windows of the same room; goods: what a shop shows. */
export const tell = (light, tone, kind, cell = 0, of = 1, goods = 0) => [Math.round(Math.max(0, Math.min(1, light)) * 255) + 256 * (tone & 7), kind | (cell & 3) << 3 | (of - 1 & 3) << 5 | (goods & 3) << 7];

const GLSL = /* glsl */`} else if(mid==20){
    vec2 ip=vInst.xy, f=vUv2; int k=int(ip.y+.5), kind=k&7, ci=(k>>3)&3, of=((k>>5)&3)+1, goods=(k>>7)&3; float rv=mod(ip.x,256.)/255., hu=floor(ip.x/256.)/7., w=vC.x*.6, h=vC.y*.6, sd=vC.z;
    if(sty==7){ pt.r=max(pt.r,pt.b); pt.b=0.; } if(kind==4) pt=vec4(1.,0.,0.,0.);
    vec3 V=vW-cameraPosition, d=vec3(dot(V,vec3(N.z,0.,-N.x)),V.y,max(-dot(V,N),1e-4)); d.xy+=(1.-step(1e-5,abs(d.xy)))*1e-5; float crisp=1.-smoothstep(.010,.045,fwidth(vUv2.x)*(sty==3?.6:1.));
    float deep=kind==0?.15+.08*sd:kind==1?.17:kind==4?.13:kind==3?.34:.30, side=kind==0?.07:0.; vec3 b=vec3(w*float(of)+side*2.,h*(kind==4?1.:.98),deep), o=vec3((f.x+float(ci))*w+side,f.y*h,0.), t3=(step(vec3(0.),d)*b-o)/d; float t=min(t3.x,min(t3.y,t3.z)); vec3 q=o+d*t, rc, glow=vec3(0.);
    float s1=fract(sd*7.31), s2=fract(sd*13.7), s3=fract(sd*29.3); vec3 paper=mix(mix(vec3(.60,.47,.30),vec3(.40,.47,.44),s1),vec3(.62,.58,.48),step(.6,s2));
    bool back=t==t3.z, lid=t==t3.y;
    if(kind==4){ // a porch: paving, a vault in shade, the doors of the houses at the back
      rc=vC.z<.5?vec3(.60,.47,.32):vec3(.58,.52,.42); if(lid) rc=d.y>0.?rc*.9:vec3(.42,.36,.28)*(.8+.35*h21(floor(q.xz/.035)))*(1.-.35*crisp*step(.93,max(fract(q.x/.035),fract(q.z/.035))));
      if(back){ vec2 p=vec2(q.x-w*.5,q.y); bool dr=ci==0&&s1<.5; float hw=dr?.031:.026; if(dr?(abs(p.x)<hw+.005&&p.y<.128):(abs(p.x)<hw+.005&&p.y>.040&&p.y<.118)) rc=vec3(.70,.62,.47); if(dr&&abs(p.x)<hw&&p.y<.122){ vec2 g=fract(vec2(p.x/hw+1.,p.y/.040)); rc=mix(vec3(.17,.075,.030),vec3(.045,.11,.085),step(.5,s2))*(.7+.5*step(.14,min(min(g.x,1.-g.x),min(g.y,1.-g.y)))); if(p.y>.104) glow=vec3(1.,.72,.36)*.5; } if(!dr&&abs(p.x)<hw&&p.y>.045&&p.y<.113) rc=abs(p.x)<.0018?vec3(.6,.5,.36):vec3(.03,.045,.055); }
      float lamp=1.-smoothstep(.0,.16,length(q-vec3(w*.5,h*.80,deep*.5))); vec3 lt=mix(uHorizon*.55,uSky*.35,.3)*(.75*exp(-q.z*7.)+.28)*(1.-uNight*.96)+vec3(1.,.66,.32)*(.10+.75*lamp)*uNight*step(rv,.8)*powered; emi+=rc*lt*(.45+.55*smoothstep(0.,.03,q.y))+glow*uNight*step(rv,uLit*.8)*powered*rc; col=vec3(0.);
    } else {
      if(kind==1){ rc=paper; if(back){ vec2 g=vec2(q.x/.017,q.y/.036); float row=floor(g.y), id=h21(vec2(floor(g.x+row*.37),row)+sd*77.), up=fract(g.y); rc=vec3(.16,.09,.045); if(row<4.){ float on=step(up,.30+.55*id)*step(.12,up)*step(.10,fract(g.x+row*.37)); rc=mix(rc,mix(mix(vec3(.62,.12,.06),vec3(.70,.50,.13),step(.35,id)),mix(vec3(.10,.30,.27),vec3(.70,.64,.50),step(.8,id)),step(.6,id)),on*mix(.55,1.,crisp)); if(up<.10) rc=vec3(.30,.18,.09); } else rc=paper; } else if(lid&&d.y<0.) rc=mix(vec3(.46,.38,.27),vec3(.20,.13,.09),step(.5,fract(floor(q.x/.028)*.5+floor(q.z/.028)*.5))*crisp); else if(lid) rc=vec3(.55); }
      else if(kind==2){ rc=vec3(.50,.51,.48); if(lid){ if(d.y>0.){ vec2 g=fract(vec2(q.x/.085,q.z/.075)); float on=step(.18,g.x)*step(g.x,.82)*step(.32,g.y)*step(g.y,.62); rc=vec3(.42); glow=vec3(.92,.97,1.)*on*1.3; } else rc=vec3(.17,.18,.20); } else if(back){ rc=mix(rc,vec3(.30,.22,.14),step(.72,fract(q.x/.16+s1))); rc*=1.-.5*step(.97,fract(q.x/.08)); } }
      else if(kind==3){ rc=vec3(.20,.19,.17); if(back){ vec2 g=vec2(q.x/.13,q.y/h); float on=step(.12,fract(g.x))*step(fract(g.x),.88)*step(.45,g.y)*step(g.y,.85); on*=step(.12,fract(fract(g.x)*4.))*step(.14,fract(g.y*9.)); rc=mix(vec3(.22,.13,.09),vec3(.60,.75,.80),on); glow=vec3(.0); rc+=on*(1.-uNight)*.5; } else if(lid&&d.y>0.) rc*=.4+.6*step(.12,fract(q.z/.09)); else if(lid) rc=vec3(.25,.23,.20); }
      else { rc=paper; if(back){ vec2 p=vec2(q.x-side-w*(.32+.36*s1),q.y-h*.55); if(abs(p.x)<.021&&abs(p.y)<.016) rc=abs(p.x)<.018&&abs(p.y)<.013?mix(vec3(.18,.36,.42),vec3(.62,.35,.16),smoothstep(-.012,.012,p.y+.004*sin(p.x*300.+sd*20.))):vec3(.20,.11,.05); float dx=abs(q.x-side-w*(.95-.75*step(.5,s1))); if(dx<.024&&q.y<.118) rc=dx<.021?vec3(.33,.20,.10):vec3(.55,.45,.30); if(q.y<.040&&abs(p.x)<.046) rc=mix(vec3(.36,.12,.08),vec3(.13,.25,.24),step(.5,s3))*(.8+.3*step(.5,fract(q.x/.023))); } else if(lid&&d.y<0.) rc=vec3(.35,.17,.08)*(.8+.4*h11(floor(q.x/.010)+3.)); else if(lid) rc=vec3(.62,.58,.50); }
      float z=q.z; vec3 c2=vec3(0.); // what stands between the glass and the back wall
      if(kind==1) for(int j=1;j>=0;j--){ float zz=.018+.032*float(j), tm=zz/d.z, y0=h*.085+.004+.030*float(j); if(tm>t) continue; vec3 p=o+d*tm; if(p.y<y0){ rc=vec3(.42,.30,.18)*(p.y>y0-.004?1.2:.55); z=zz; continue; }
        float cw=goods==0?.0135:goods==1?.024:goods==2?.044:.020, gi=floor(p.x/cw), id=h21(vec2(gi,float(j)+float(goods)*7.+sd*91.)), fx=abs(fract(p.x/cw)-.5), y=p.y-y0; bool on=false; vec3 c=mix(mix(vec3(.10,.24,.13),vec3(.60,.20,.08),step(.3,id)),mix(vec3(.72,.56,.20),vec3(.66,.62,.52),step(.8,id)),step(.55,id));
        if(goods==0){ float hh=.022+.014*id; on=y<hh&&(y<hh*.62?fx<.36:fx<.13); if(on&&y>hh*.22&&y<hh*.46) c=mix(c,vec3(.80,.74,.60),.8); } else if(goods==1){ float r=.010+.006*id; on=y<r&&fx*cw*fx*cw/(cw*cw*.18)+y*y/(r*r)<1.; c=mix(vec3(.55,.29,.10),mix(vec3(.68,.12,.08),vec3(.38,.46,.10),step(.7,id)),step(.45,id)); } else if(goods==2){ float yt=h*.56-p.y; on=j==1&&yt>0.&&yt<.052+.018*id&&fx<.20+.9*yt*(1.-smoothstep(.0,.014,yt)*.0)*.30+.10; c*=.7+.4*fract(p.x/cw*5.); } else { float hh=.020+.010*fract(id*9.); on=y<hh&&fx<.43; if(on&&fx<.30&&y>hh*.3&&y<hh*.75) c=c.bgr*.8+.12; }
        if(on){ rc=c*mix(.8,1.,crisp); z=zz; } }
      else if(kind==2){ float tm=.055/d.z; if(tm<t){ vec3 p=o+d*tm; float gi=floor(p.x/.075), id=h21(vec2(gi,sd*57.)), x=fract(p.x/.075)-.5, y=p.y-h*step(.5,-1.); if(y<.036&&y>.032&&abs(x)<.44){ rc=vec3(.45,.36,.24); z=.05; } else if(y<.032&&abs(abs(x)-.40)<.02){ rc=vec3(.10); z=.05; } else if(id<.75&&abs(x+.12)<.16&&y>.040&&y<.058){ rc=vec3(.03); z=.05; if(abs(x+.12)<.14&&y>.042&&y<.056) glow=vec3(.25,.45,.60)*.7; } else if(id>.35){ vec2 g=vec2((x-.18)*.075,y); if(length(g-vec2(0.,.062))<.0075){ rc=vec3(.34,.19,.11); z=.06; } else if(abs(g.x)<.013-.10*max(0.,g.y-.045)&&y<.054&&y>.018){ rc=mix(vec3(.12,.20,.30),vec3(.50,.45,.36),step(.7,id)); z=.06; } } } }
      else if(kind==3){ float tm=.13/d.z; if(tm<t){ vec3 p=o+d*tm; float gi=floor(p.x/.11), id=h21(vec2(gi,sd*41.)), x=fract(p.x/.11), hh=h*(.22+.34*id); if(p.y<hh&&x>.08&&x<.86){ rc=mix(vec3(.10,.19,.16),vec3(.33,.20,.07),step(.6,id)); z=.12; if(p.y>hh-.010) rc=vec3(.55,.40,.08)*(.4+.6*step(.5,fract((p.x+p.y)/.016))); if(length(vec2((x-.45)*.11,p.y-hh*.55))<.013) rc=vec3(.05); } } }
      else if(kind==0){ float tm=.007/d.z; if(tm<t){ vec3 p=o+d*tm; float x=(p.x-side)/w-.5, hf=sty==0?.18:sty==1?.20:sty==6?.16:sty==7?.26:.5, a=.12+.42*s2, y=p.y/h; if(abs(x)>hf*(1.-a)&&s3>.12){ rc=mix(vec3(.78,.72,.60),mix(vec3(.60,.24,.13),vec3(.30,.42,.40),step(.5,s1)),step(.62,s3))*(.72+.28*sin((abs(x)-hf*(1.-a))*w*1700.)*crisp); z=0.; } else if(s3<.30&&y<.46){ rc=mix(rc,vec3(.80,.77,.68)*(.85+.15*sin(x*w*2400.)*crisp),.72); z=.01; } } }
      // daylight goes out towards the back; the lamps are those of the painted windows
      float on=kind==1?step(rv,.99):step(rv,uLit*(sty==3?.56:.82)); on*=live; vec3 warm=kind==2?mix(vec3(1.,.86,.62),vec3(.80,.92,1.),step(.6,hu)):kind==1?vec3(1.,.82,.54):mix(vec3(1.,.64,.29),vec3(1.,.84,.58),step(.7,hu)); float work=kind==1?.30:kind==2?.20:.05;
      vec3 lt=mix(uHorizon,uSky,.35)*(.80*exp(-z*13.)+.07)*(1.-uNight*.97)+warm*on*mix(work,kind==0?.62:.80,uNight)*(.72+.28*(1.-smoothstep(0.,deep,z))); vec3 seen=rc*lt+glow*on*mix(.55,.75,uNight);
      vec3 e=normalize(V), R=reflect(e,N); float ci2=clamp(-dot(e,N),0.,1.), fr=(.045+.70*pow(1.-ci2,4.))*(1.-.75*uNight), hz=R.y+.16*texture2D(tNoise,R.xz*.35+sd*.1).g; vec3 sky=mix(uHorizon*.75,uSky,clamp(R.y*.5+.5,0.,1.))*mix(.30,1.,smoothstep(.10,.30,hz))*(1.-uNight*.7); seen=mix(seen,sky,fr)+uSunCol*pow(max(dot(R,uSun),0.),180.)*.8*(1.-uNight);
      emi+=seen*pt.r; col=vec3(.89,.81,.64)*pt.g+acc*pt.b; if(sty==4) emi+=acc*pt.b*.25*uNight*live; }
  } else if(mid==21){ float k=texture2D(tSign,vUv2).r; k=smoothstep(.30,.68,k); col=mix(vC,vA,k); float lit=sty>0?.55:.16; emi+=(vC*.20+vA*k)*lit*uNight*live+vC*.04*uNight;
  } else if(mid==2||mid==10||mid==12||mid==16){`;
const HOOKS = [['vC=lin(aCol.rgb);', 'vC=id==20?aCol.rgb:lin(aCol.rgb);'], ['id==1?1+st:', '(id==1||id==20)?1+st:'], ['vUv2=id==1?uv:', 'if(id==20) vInst.xy=floor(uv); vUv2=id==20?fract(uv):(id==1||id==21)?uv:']], CUT = '} else if(mid==2||mid==10||mid==12||mid==16){';
/** Puts the rooms and the signs in the shader of the town. Throws when that shader is no longer the one this was written for (tests/walk-look.test.js). */
export function graft(s) {
  for (const [a, b] of HOOKS) { if (!s.vertexShader.includes(a)) throw new Error('walk-rooms: ' + a); s.vertexShader = s.vertexShader.replace(a, b); } if (!s.fragmentShader.includes(CUT)) throw new Error('walk-rooms: ' + CUT);
  s.fragmentShader = s.fragmentShader.replace(CUT, () => GLSL).replace('uniform highp sampler2DArray tPat;', 'uniform highp sampler2DArray tPat; uniform sampler2D tSign;'); return s;
}
/** The material of what stands near the walker. free(): gives back what it holds. */
export function roomMaterial(U, size = 1024) {
  const m = cityMaterial(U, 'LAND'), was = m.onBeforeCompile, S = sheet(size), t = new DataTexture(S ? S.data : new Uint8Array(1), S ? S.width : 1, S ? S.height : 1, RedFormat, UnsignedByteType); t.magFilter = LinearFilter; t.minFilter = S ? LinearMipmapLinearFilter : LinearFilter; t.generateMipmaps = !!S; t.anisotropy = 4; t.unpackAlignment = 1; t.needsUpdate = true;
  m.onBeforeCompile = s => { was(s); s.uniforms.tSign = { value: t }; graft(s); }; m.customProgramCacheKey = () => 'cityROOM'; m.free = () => { t.dispose(); m.dispose(); }; return m;
}
