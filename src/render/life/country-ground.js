// I - The fields on the ground: a colour for each crop in each part of the year, and the piece of the program of the ground that draws rows, crowns and tunnels with them. The tables of the tiles say what grows where
// (tilemaps.js: 16 + crop, 16 more when it is old), so that nothing is built again when the month changes: only these few numbers move. No three.js: the window shows the same colours in its strip of the year.
/** Years: [month from 0 to 12, plants, ground between them, part of the ground that they cover, bright specks (fruit, flowers) 0..1]. */
const YEAR = [null,
  [[.5, 0x86ae52, 0x8f7048, .42, 0], [2.4, 0x6cae3a, 0x86683f, .78, 0], [4, 0x93bd48, 0x86683f, .96, .25], [5, 0xe2bd45, 0xb98f45, 1, .08], [5.8, 0xe8b93c, 0xc79a45, 1, 0], [6.3, 0xdcc684, 0xc2a062, .46, 0], [8.6, 0xcdb57c, 0xb39560, .34, 0], [9.6, 0x7a5a3a, 0x9a7850, .5, 0], [10.8, 0x8f8a4e, 0x8a6a45, .24, 0]],
  [[1, 0x7f9f55, 0x7e6040, .40, 0], [2.6, 0x8db552, 0x7e6040, .38, 0], [5, 0x5f9f38, 0x86683f, .74, .15], [7.6, 0x57942f, 0x86683f, .86, .55], [9.2, 0x8c9c46, 0x7e6040, .62, .35], [10.8, 0x7f9f55, 0x7e6040, .44, 0]],
  [[1, 0x6b5138, 0x9eab62, .24, 0], [3, 0x84764a, 0x9fb35a, .26, 0], [4.4, 0x86b440, 0xa8a765, .50, 0], [7, 0x5c9434, 0xb79f68, .66, .12], [8.6, 0x779334, 0xb79f68, .68, .55], [9.5, 0xcf6128, 0xa99a5f, .66, .15], [10.4, 0x9f3524, 0xa39a5e, .52, 0], [11.2, 0x6b5138, 0x9eab62, .26, 0]],
  [[1, 0x87996e, 0x9fae66, .5, 0], [3.6, 0x93a878, 0xa3b45c, .5, 0], [7, 0x8d9d74, 0xc7ad74, .5, 0], [10, 0x84966c, 0xb0a065, .5, .3], [11, 0x87996e, 0xa3a764, .5, 0]],
  [[.6, 0x4a8232, 0xa39a5c, .5, .7], [2, 0x4f8a34, 0x9fa85a, .5, .15], [4.4, 0x5a9a3a, 0xa8a25e, .5, .4], [7, 0x4f8a34, 0xbfa069, .5, 0], [10.4, 0x4a8232, 0xa99a5e, .5, .55]],
  [[1, 0xdcebee, 0x9a8a68, .8, 0], [7, 0xeaf0ea, 0xb09a70, .8, 0]],
  [[1, 0x86a951, 0x93904f, .8, 0], [3.4, 0x82bd44, 0x9aa552, .95, .35], [4.8, 0xb9c258, 0xb3a75c, .9, .2], [6.8, 0xcdbd74, 0xbfa768, .8, 0], [9.4, 0x9dbb58, 0xa7a05a, .85, 0]],
  [[1, 0x9a9459, 0x8d8250, .6, 0], [3.8, 0x9fb359, 0xa39a58, .8, .7], [5.6, 0xc0ae62, 0xb39f62, .7, .2], [8, 0xc6b173, 0xb59c66, .6, 0], [10.4, 0xa79c5c, 0x9a8a55, .6, 0]],
];
const SPECK = [0, 0xc8402c, 0xd84a30, 0x5a2f55, 0x4a4430, 0xef8f22, 0xffffff, 0xf4efdc, 0xd6452f]; // poppies, tomatoes, grapes, olives, oranges, nothing, daisies, poppies
const ch = (c, k) => (c >> 16 - k * 8 & 255) / 255, mix = (a, b, t) => a + (b - a) * t;
/** How a crop looks at this point of the year (0..12): { plant, soil: [r, g, b] 0..1, cover, speck }. Colours pass one into the other, December into January too. */
export function lookOf(crop, month) {
  const L = YEAR[crop]; if (!L) return null; const m = ((month % 12) + 12) % 12, n = L.length; let k = L.findIndex(q => q[0] > m); if (k < 0) k = 0; const b = L[k], a = L[(k + n - 1) % n], span = (b[0] - a[0] + 12) % 12 || 12, t = ((m - a[0] + 12) % 12) / span, u = t * t * (3 - 2 * t);
  return { plant: [0, 1, 2].map(i => mix(ch(a[1], i), ch(b[1], i), u)), soil: [0, 1, 2].map(i => mix(ch(a[2], i), ch(b[2], i), u)), cover: mix(a[3], b[3], u), speck: mix(a[4], b[4], u) };
}
/** The field as one colour, seen from afar: for the strip of the window. */
export function shadeOf(crop, month) { const q = lookOf(crop, month), k = crop === 4 || crop === 5 ? .45 : q.cover; return `rgb(${[0, 1, 2].map(i => Math.round(255 * mix(q.soil[i], q.plant[i], k))).join(' ')})`; }

/** Do the rows of this square of four by four tiles (numbered from the origin of the names) run along x instead of along z? Whole numbers only, so that the card and this page always agree. */
export const turned = (X, Y) => (((X * 3 + Y * 5 + Math.floor(Y / 4) * 3 + Math.floor(X / 2) * 2) % 8) + 8) % 8 < 4;
/** What the program of the ground asks: written by `setMonth`. Flat lists, as the card wants them. */
export const FIELD_UNIFORMS = { uCropP: { value: new Float32Array(27) }, uCropS: { value: new Float32Array(27) }, uCropK: { value: new Float32Array(27) }, uCropV: { value: new Float32Array(18) } };
let last = -9;
/** month 0..12. True when the colours have moved. */
export function setMonth(month) {
  if (Math.abs(month - last) < .02) return false; last = month; const { uCropP: P, uCropS: S, uCropK: K, uCropV: V } = FIELD_UNIFORMS; for (let c = 1; c < 9; c++) { const q = lookOf(c, month); for (let i = 0; i < 3; i++) { P.value[c * 3 + i] = q.plant[i]; S.value[c * 3 + i] = q.soil[i]; K.value[c * 3 + i] = ch(SPECK[c], i); } V.value[c * 2] = q.cover; V.value[c * 2 + 1] = q.speck; } return true;
}
setMonth(5.5);

/** vec3 fieldCol(number of the tile, place by name, size of a pixel in tiles, two readings of the noise). Rows, crowns and paths fade into their mean before they can shimmer. */
export const FIELD_GLSL = /* glsl */`
uniform vec3 uCropP[9],uCropS[9],uCropK[9]; uniform vec2 uCropV[9];
float speckle(vec2 p,float part){ vec2 c=floor(p); float h=h21(c+3.); return step(1.-part,h)*(1.-smoothstep(.26,.44,length(p-c-.5-(vec2(fract(h*91.),fract(h*57.))-.5)*.3))); }
vec3 fieldCol(float z,vec2 p,float px,vec4 a,vec4 b){
  int c=int(mod(z,16.)+.5); float old=step(31.5,z); vec2 cell=floor(p*.25); float h=h21(cell+.5); bool turn=mod(cell.x*3.+cell.y*5.+floor(cell.y*.25)*3.+floor(cell.x*.5)*2.,8.)<3.5; /* turned() below says the same */ vec2 q=turn?p.yx:p; float wide=fract(h*5.31)<.6?2.:4., s=h21(vec2(floor(q.x/wide)+(turn?37.:0.),floor(q.y*.25)));
  vec3 P=lin(uCropP[c]),S=lin(uCropS[c]),K=lin(uCropK[c]),col; float cover=uCropV[c].x,speck=uCropV[c].y,near=1.-smoothstep(.05,.16,px); S*=.84+.32*a.g; P*=.80+.40*b.g;
  if(c==4||c==5){ // crowns on a grid, with the shade they make: close by, real trees stand on them
    vec2 g=p*2.; vec2 id=floor(g); vec2 o=fract(g)-.5-(vec2(h21(id),h21(id+9.7))-.5)*.08; float r=c==4?mix(.26,.36,old):mix(.24,.31,old), d=length(o), sh=1.-smoothstep(r,r+.14+px,length(o-vec2(.10,.07))), cr=1.-smoothstep(r-.05,r+.04+px*1.6,d); float f=smoothstep(.22,.6,px); cr=mix(cr,r*r*3.1,f)*mix(.18,1.,smoothstep(.06,.15,px)); sh=mix(sh,r*r*3.6,f);
    col=mix(S*(1.-.42*sh),P*(.78+.5*smoothstep(r,-.1,d)*near+.12*near),cr); 
  } else if(c==6){ // tunnels of glass with a path every four tiles
    float u=fract(q.x), r=abs(u-.5)*2., g=1.-smoothstep(.72,.72+.06+px*2.,r), rib=smoothstep(.40,.5,abs(fract(q.y*3.)-.5))*(1.-smoothstep(.05,.2,px)), end=step(.10,min(fract(q.y*.25),1.-fract(q.y*.25))*4.); g=mix(g,.8,smoothstep(.2,.5,px))*end; col=mix(S,mix(P*(.62+.42*(1.-r*r)),lin(vec3(.42,.58,.40)),.22+.16*a.g)*(1.-.18*rib),g);
  } else if(c>=7){ // grass: lighter where it has been mown, rough and spotted where nobody does
    float m=c==7?.5+.5*sign(sin(q.x*3.14159)):a.r; col=mix(S,P,clamp(cover*(.65+.7*a.g)+.10*(m-.5)*(c==7?1.:3.),0.,1.)); if(c==8) col=mix(col,S*.8,smoothstep(.52,.66,b.g)*.5); float k=speckle(p*19.,speck*(c==8?.10:.06)*smoothstep(.25,.7,b.b+.25*a.r))*(1.-smoothstep(.02,.07,px)); col=mix(col,K,k*.9);
  } else { // rows: grain fine, vegetables in beds, vines far apart
    float f=c==1?7.:c==2?4.:3., r=abs(fract(q.x*f)-.5)*2., w=.10+px*f*1.4; if(c==2){ float t=h21(vec2(floor(q.x*2.),s*61.)); P=mix(P,P*(t<.33?vec3(1.45,1.22,.72):t<.62?vec3(.70,.86,.92):t<.78?vec3(1.35,.62,1.25):vec3(1.)),.8*(1.-smoothstep(.2,.5,px))); }
    if(c==3) cover*=.86+.28*a.g; float g=1.-smoothstep(cover-w,cover+w,r); g=mix(g,cover,smoothstep(.10,.30,px*f*.5)); if(c==1) g=max(g,step(.93,cover)); if(c==3) S*=1.-.34*(1.-smoothstep(cover,cover+.34,r))*near; col=mix(S,P*(c==1?.90+.20*b.b:c==3?.74+.5*g:.86+.24*g),g);
    if(speck>.01){ float k=speckle(p*21.,speck*(c==1?.05:.18))*g*(1.-smoothstep(.025,.08,px)); col=mix(col,K,k*.85); }
  }
  col*=.90+.20*s; // no two strips are the same green
  { vec2 e2=min(fract(p*.25),1.-fract(p*.25))*4.; float e=min(e2.x,e2.y), t=min(fract(q.x/wide),1.-fract(q.x/wide))*wide, k=h21(cell+(e2.x<e2.y?vec2(floor(fract(p.x*.25)+.5),.3):vec2(.7,floor(fract(p.y*.25)+.5)))*1.); vec3 way=lin(vec3(.78,.68,.47))*(.8+.4*a.g), hedge=lin(vec3(.36,.47,.22))*(.7+.6*b.g); float x=1.-smoothstep(.05,.09+px*1.3,e), y=(1.-smoothstep(.015,.04+px,t))*.55; col=mix(col,mix(S,hedge,.6),y); col=mix(col,k<.5?way:hedge,x*(.85-.35*smoothstep(.15,.5,px))); }
  return col;
}`;
/** Where the ground calls it: snow, wet earth and the shade of the houses lie on the fields as on the grass. */
export const FIELD_CALL = /* glsl */`if(zid>15.5&&uOver<.5){ vec3 fc=fieldCol(zid,wN.xz,px,n2,n3)*(1.-uWet*.2)*(1.-bk.r*.62); fc=mix(fc,lin(vec3(.50,.44,.33)),soft.b*.45); col=mix(col,fc,(1.-ice*.93)*(1.-bed)*(1.-sand*vCoast)*(1.-rock*.35)); if(uNight>.01&&mod(zid,16.)>5.5&&mod(zid,16.)<6.5) emi+=vec3(.55,.50,.30)*uNight*.10*step(.45,h21(floor(wN.xz*.25)+7.)); }
    else `;
