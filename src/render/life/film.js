// D - Film della città: the picture of the replay (docs/VITA.md, 7). It has a scene of its own and borrows the canvas and the renderer of the view, which does not draw meanwhile (app.enter, draws: true).
// The town is a model on a table: the ground is one sheet that reads a small texture with the code of each tile, every building one piece that rises and sinks in 0.4 s, all of it in a dozen calls.
import { Scene, PerspectiveCamera, Mesh, MeshLambertMaterial, MeshDepthMaterial, ShaderMaterial, DirectionalLight, HemisphereLight, DataTexture, InstancedBufferGeometry, InstancedBufferAttribute, BufferGeometry, BufferAttribute, Sphere, Vector2, Vector3, Vector4, Color, RedFormat, RedIntegerFormat, UnsignedByteType, UnsignedShortType, NearestFilter, DynamicDrawUsage, DoubleSide } from 'three';
import { HEIGHT_SCALE as HS } from '../../core/constants.js';
import { KIND, TALL, RESTORED, FORLORN, WEST, NORTH, isBuilding, isWay } from '../../core/life/film-codec.js';
import { SHAPES, TREE } from './film-shapes.js';

const DROP = .09, PATCH = 32, RISE = .4, cl = (v, a, b) => (v < a ? a : v > b ? b : v), hash = i => { let t = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
const C3 = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
/** How each kind of building is made: shape, walls and roofs by age, the third colour, how many windows are lit. Kinds differ in shape before they differ in colour. */
const WARM = [0xf0dcb4, 0xeac79a, 0xe4b08a, 0xf4e8d0, 0xdfa288, 0xe6cd90], ROOF = [0xc4613d, 0xb45535, 0xcc7049, 0xa64f38], PALE = [0xe9dfca, 0xd9d2c2, 0xcfd3cd, 0xe6d3ba], GLASS = [0xa9c4c8, 0x86aeb8, 0x9db8ae, 0x7f9fb6], METAL = [0xb9b3a6, 0xa8a69c, 0xc0ae92, 0x9fa9ad];
const LOOK = {
  [KIND.RL]: ['house', WARM, ROOF, 0x7d8a93, .5], [KIND.RH]: ['block', [...WARM, ...PALE], [0xb9785a, 0xa98a72, 0x9b9a90], 0x8a8d8c, .62], [KIND.CL]: ['shop', [0xf2e3c6, 0xe8cfa8, 0xdfe0d0], [0xa88a70, 0x97928a], [0x2f7f86, 0xc4553a, 0x3f6f9f, 0xd59a35], .5],
  [KIND.CH]: ['tower', [...GLASS, ...PALE], [0x8d9a9c, 0xa7a59b], 0x5f7480, .5], [KIND.IL]: ['works', [0xd8b896, 0xc9a07e, 0xd2c4a4], [0x9c8a78, 0xa87c62], 0x9a6d55, .2], [KIND.IH]: ['works', METAL, [0x6f7678, 0x7d6f63], 0x7a5a4c, .25],
  [KIND.PORT]: ['shop', [0xc59a63, 0x8fa6ad, 0xb8654a], [0x77706a], 0xd28b2f, .15], [KIND.AIRPORT]: ['shop', [0xe6e6df], [0xa9b2b5], 0x4d8197, .4], [KIND.POWER]: ['plant', [0xb8a894, 0xa9a39a], [0x8c857c], 0xc9b9a6, .2], [KIND.WATER]: ['tank', [0xbfd3d6, 0xa9c6cc], [0x7fa9b3], 0x4f8b9c, .2], [KIND.WASTE]: ['works', [0xa79f84], [0x7b7a5f], 0x6f6a4e, .1],
  [KIND.SERVICE]: ['civic', [0xf3ead6, 0xead9bd], [0x8a5145, 0x6d6f6c, 0x9a6a50], 0xb8503c, .55], [KIND.TRANSPORT]: ['civic', [0xe2ddcf], [0x5f7f8c], 0x2f6e8f, .5], [KIND.LEISURE]: ['park', [0xd9cba6], [0x8fae55, 0x9ab35c], 0xe0d4b2, 0], [KIND.HONOUR]: ['great', [0xf6eedb], [0xe0c98f], 0xe0a93c, .5], [KIND.GREAT]: ['great', [0xf1e7d2, 0xe9dcc6], [0x9dbf9f], 0xd9a43b, .6], [KIND.WIND]: ['mill', [0xf4f3ee], [0xe6e6e0], 0xffffff, 0], [KIND.SOLAR]: ['solar', [0xb9b7a4], [0x8f9b72], 0x2c4a75, 0],
};
const BRIDGE = ['slab', [0xd8c7a3], [0x6b686a], 0xffffff, 0], pick = (l, k) => (Array.isArray(l) ? l[Math.floor(k * l.length) % l.length] : l), LINE = [0xc8432b, 0x2a6fa8, 0x3f8f5b, 0xd98f22, 0x7b5aa6, 0x1f8f99, 0xb5537f, 0x6f7f2f];

// ------------------------------------------------------------------------------------------------ shaders
const COMMON = /* glsl */`
uniform float uT, uNight, uSeaY, uLive; uniform vec3 uGlow;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;
const GROUND_V = /* glsl */`
attribute vec3 iPatch; uniform highp sampler2D tSoil; uniform vec4 uLand; varying vec2 vP; varying float vSoil;
float soil(vec2 p) { return texelFetch(tSoil, ivec2(clamp(p, uLand.xy, uLand.zw)), 0).r * 255. * ${HS}; }
${COMMON}`;
const GROUND_F = /* glsl */`
uniform highp usampler2D tTile, tZone; uniform vec4 uLand; uniform float uYear, uParts; uniform vec2 uGridSize; varying vec2 vP; varying float vSoil; ${COMMON}
uint tile(ivec2 t) { return t.x < int(uLand.x) || t.y < int(uLand.y) || t.x >= int(uLand.z) || t.y >= int(uLand.w) ? 0u : texelFetch(tTile, t, 0).r; }
vec3 hue(float k) { return clamp(abs(fract(vec3(k, k + .667, k + .333)) * 6. - 3.) - 1., 0., 1.); }
`;
/** The colour of a point of the ground, and what shines there. */
const GROUND_C = /* glsl */`
if (vP.x < uLand.x || vP.y < uLand.y || vP.x > uLand.z || vP.y > uLand.w) discard;
ivec2 T = ivec2(min(vP, uLand.zw - .001)); uint c = tile(T); int k = int(c & 63u); vec2 q = fract(vP), e = q - .5; float lev = float((c >> 6) & 15u), px = fwidth(vP.x) + fwidth(vP.y), n = vn(vP * 1.7) * .6 + vn(vP * 7.) * .4; vec3 col, shine = vec3(0.);
float steep = 1. - vN.y; col = mix(vec3(.29, .35, .15), vec3(.46, .44, .23), smoothstep(.25, .8, vn(vP * .16) * .7 + n * .3)); col = mix(col, vec3(.45, .38, .26), smoothstep(.12, .4, steep)); col *= .88 + .24 * n;
float contour = vSoil / ${HS}; contour = abs(fract(contour - .02) - .5) * 2.; col *= 1. - .16 * smoothstep(.86, 1., contour) * step(.02, steep) * smoothstep(.35, .1, px);
if (vSoil < uSeaY + .16) col = mix(vec3(.72, .60, .38), col, smoothstep(uSeaY - .02, uSeaY + .16, vSoil));
if (k == ${KIND.TREES}) col *= vec3(.62, .74, .60);
else if (k == ${KIND.LAND} && lev > .5 && lev < 8.5) { // fields: a colour for each crop, and rows; one season for the whole film
  vec3 f = lev < 1.5 ? vec3(.66, .54, .20) : lev < 2.5 ? vec3(.24, .42, .13) : lev < 3.5 ? vec3(.38, .42, .14) : lev < 4.5 ? vec3(.38, .42, .29) : lev < 5.5 ? vec3(.27, .42, .16) : lev < 6.5 ? vec3(.66, .73, .72) : lev < 7.5 ? vec3(.47, .53, .24) : vec3(.50, .47, .26); vec2 g = floor(vP * .25); bool w = mod(g.x * 3. + g.y * 5., 8.) < 3.5; float r = abs(fract((w ? vP.y : vP.x) * (lev < 1.5 ? 5. : 3.)) - .5) * 2.;
  f *= .88 + .18 * h21(g); if (lev > 3.5 && lev < 5.5) f *= 1. - .38 * smoothstep(.30, .20, length(fract(vP * 2.) - .5)) * (1. - smoothstep(.15, .4, px)); else if (lev < 6.5) f *= 1. - .22 * smoothstep(.5, .8, r) * (1. - smoothstep(.12, .35, px)); vec2 b = min(fract(vP * .25), 1. - fract(vP * .25)) * 4.; f = mix(f, vec3(.33, .37, .17), smoothstep(.12 + px, .06, min(b.x, b.y)) * .6); col = mix(col, f * (.92 + .16 * n), lev > 7.5 ? .55 : .9);
}
else if (k == ${KIND.SEA}) col = mix(vec3(.62, .55, .38), vec3(.10, .24, .25), smoothstep(.0, .9, uSeaY - vSoil));
else if (k == ${KIND.FRESH}) { float w = vn(vP * 3. + uT * .12) * .5 + vn(vP * 5. - uT * .09) * .5; col = mix(vec3(.05, .19, .23), vec3(.12, .33, .36), w); shine = vec3(.03, .05, .055) * w * (1. - uNight); }
else if (k > ${KIND.ZONE} && k <= ${KIND.ZONE + 8}) { int z = k - ${KIND.ZONE}; vec3 tint = z < 3 ? vec3(.42, .52, .20) : z < 5 ? vec3(.22, .46, .56) : z < 7 ? vec3(.66, .48, .16) : vec3(.45, .43, .42); col = mix(col, vec3(.60, .52, .33), .55); float edge = max(abs(e.x), abs(e.y)), l = z == 2 || z == 4 || z == 6 ? abs(fract((vP.x + vP.y) * 2.) - .5) : .5; col = mix(col, tint, .75 * smoothstep(.40, .42, edge) * smoothstep(.49, .47, edge) + .35 * smoothstep(.12, .08, l)); }
else if (k == ${KIND.WIRE}) col = mix(col, vec3(.10), smoothstep(.05 + px, .05, length(e)));
else if (k >= 21 && k <= 39) { vec3 yard = k == ${KIND.IL} || k == ${KIND.IH} || k == ${KIND.POWER} || k == ${KIND.WASTE} || k == ${KIND.PORT} ? vec3(.40, .37, .32) : k == ${KIND.RL} ? vec3(.40, .43, .20) : k == ${KIND.LEISURE} ? vec3(.33, .43, .14) : vec3(.58, .52, .41); col = mix(col, yard * (.9 + .2 * n), .92); if (k == ${KIND.RUNWAY}) { col = vec3(.12, .125, .13); col = mix(col, vec3(.8), step(abs(e.y), .03) * step(.5, fract(vP.x * 1.5))); shine = vec3(.9, .75, .4) * uNight * smoothstep(.07, .02, length(vec2(abs(e.x) - .0, abs(e.y) - .44))); } }
else if (k == ${KIND.FIRE}) { float f = vn(vP * 5. + vec2(0., -uT * 2.) * uLive); col = vec3(.10, .07, .06); shine = vec3(1.7, .50, .08) * smoothstep(.35, .9, f); }
else if (k == ${KIND.RUBBLE}) col = mix(vec3(.30, .26, .22), vec3(.52, .45, .37), step(.5, h21(floor(vP * 7.))));
else if (k == ${KIND.FLOOD}) col = mix(vec3(.12, .24, .24), col, .25);
else if (k == ${KIND.LAVA}) { float f = vn(vP * 3. + uT * .1); col = vec3(.09, .06, .06); shine = vec3(1.9, .42, .05) * smoothstep(.45, .75, f); }
else if (k == ${KIND.TOXIC}) col = mix(col, vec3(.42, .46, .10), .7);
float street = 0.;
if (k >= ${KIND.STREET} && k <= ${KIND.TRAM}) {
  int m = int(lev); vec2 a = abs(e); float along = 9., s = 9.; bool N = (m & 1) != 0, E = (m & 2) != 0, S = (m & 4) != 0, W = (m & 8) != 0; if (m == 0) { E = W = true; }
  s = length(e); if (N && e.y < 0. || S && e.y > 0.) s = min(s, a.x); if (E && e.x > 0. || W && e.x < 0.) s = min(s, a.y);
  bool ns = (N || S) && !(E || W), ew = (E || W) && !(N || S); float half_ = k == ${KIND.HIGHWAY} ? .40 : k == ${KIND.RAIL} ? .20 : .27, far = smoothstep(.02, .16, px); street = smoothstep(half_ + px, half_ - px * .3, s);
  if (k == ${KIND.RAIL}) { col = mix(col, vec3(.34, .29, .23), street); float t = ns ? q.y : q.x; col = mix(col, vec3(.16, .11, .08), street * step(.55, fract(t * 6.)) * (1. - far)); col = mix(col, vec3(.56, .56, .57), smoothstep(.018 + px, .018, abs(s - .1))); }
  else {
    vec3 dirt = vec3(.62, .50, .33), tar = k == ${KIND.HIGHWAY} ? vec3(.125, .127, .135) : vec3(.165, .165, .175); vec3 road = mix(dirt, tar, smoothstep(1905., 1938., uYear + h21(vec2(T)) * 14.)); col = mix(col, vec3(.60, .54, .43), smoothstep(half_ + .10 + px, half_ + .08, s) * (k == ${KIND.HIGHWAY} ? .3 : 1.)); col = mix(col, road, street);
    if (k == ${KIND.TRAM}) col = mix(col, vec3(.62, .60, .56), smoothstep(.016 + px, .014, abs(s - .1)) * (1. - far)); else if (uYear > 1930. && (ns || ew)) col = mix(col, vec3(.80), smoothstep(.014 + px, .012, s) * step(.5, fract((ns ? q.y : q.x) * 3.)) * (1. - far));
    if (ns || ew) { // who goes along: a spark with its tail, more of them where the way is wide
      float t = ns ? vP.y : vP.x, side = ns ? e.x : e.y, lane = side > 0. ? 1. : -1., line_ = ns ? float(T.x) : float(T.y); lane *= ns ? -1. : 1.; float f = t * .5 - lane * uT * (k == ${KIND.HIGHWAY} ? 1.1 : .5) * uLive + h21(vec2(line_, lane)) * 7., cell = floor(f), u = fract(f), on = step(1. - clamp((uYear - 1895.) / 130., .04, k == ${KIND.HIGHWAY} ? .8 : .46), h21(vec2(cell, line_ + lane * 31.)));
      float body = on * smoothstep(.055 + px * .5, .045, abs(abs(side) - .13)) * smoothstep(.0, .02, u - .42) * smoothstep(.56, .54, u); col = mix(col, uNight > .5 ? vec3(.10) : mix(vec3(.75, .72, .68), vec3(.55, .16, .10), step(.6, h21(vec2(cell, 3.)))), body); shine += (lane > 0. ? vec3(1.5, 1.25, .85) : vec3(1.3, .16, .10)) * uNight * on * smoothstep(.09, .0, abs(abs(side) - .13)) * smoothstep(.12, .0, abs(u - .5));
    }
  }
  if (k != ${KIND.RAIL} && uYear > 1900.) shine += vec3(1.05, .66, .28) * uNight * .55 * exp(-dot(e, e) * 13.) * step(.35, h21(vec2(T) * 1.7));
}
// what stands beside darkens the ground: cheap, and it holds the pieces down
if (k != ${KIND.SEA}) { float d = 0.; for (int j = 0; j < 4; j++) { ivec2 o = j == 0 ? ivec2(1, 0) : j == 1 ? ivec2(-1, 0) : j == 2 ? ivec2(0, 1) : ivec2(0, -1); uint b = tile(T + o); int bk = int(b & 63u); if (bk >= 21 && bk <= 36 && bk != ${KIND.LEISURE} || bk == ${KIND.TREES}) d += smoothstep(.5, .0, .5 - dot(e, vec2(o))) * (bk == ${KIND.TREES} ? .12 : .16 + .02 * float((b >> 6) & 15u)); } col *= 1. - min(.5, d); }
if (uParts > .0) { ivec2 z = ivec2(T); uint d = texelFetch(tZone, z, 0).r; if (d > 0u) { float edge = 0.; for (int j = 0; j < 4; j++) { ivec2 o = j == 0 ? ivec2(1, 0) : j == 1 ? ivec2(-1, 0) : j == 2 ? ivec2(0, 1) : ivec2(0, -1); if (texelFetch(tZone, clamp(z + o, ivec2(uLand.xy), ivec2(uLand.zw) - 1), 0).r != d) edge = max(edge, smoothstep(.36, .40, dot(e, vec2(o)))); } vec3 h = mix(vec3(.9), hue(fract(float(d) * .381966)), .7); float dash = step(.35, fract((vP.x + vP.y) * 1.5)); col = mix(col, h, uParts * edge * dash * .85); shine += h * edge * dash * uParts * uNight * .3; } }
`;
const PIECE_V = /* glsl */`
attribute float aUp, aTone; attribute vec4 iPos, iDim, iWall, iRoof, iTrim; attribute float iBorn;
varying vec3 vWall, vTop, vTrim, vAt; varying vec4 vInfo; varying float vTone, vTall; ${COMMON}`;
/** Height of a piece now: from what it was to what it becomes, a little over and back. */
const PIECE_H = /* glsl */`float age = clamp((uT - iBorn) / ${RISE.toFixed(2)}, 0., 1.), k1 = age - 1., ease_ = iDim.w > iDim.z ? 1. + 2.2 * k1 * k1 * k1 + 1.2 * k1 * k1 : age * age, high = mix(iDim.z, iDim.w, ease_), wide = high < .0005 ? 0. : 1.; `;
const PIECE_P = /* glsl */`{ vec3 q = position; float w = min(iDim.x, iDim.y); if (aTone > 4.5 && aTone < 5.5) { float a = uT * 2.6 * uLive + iPos.w * 6.28; q.xy -= vec2(0., 1.); q.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xy; vec3 c = iPos.xyz + vec3(0., high, 0.); transformed = c + vec3(q.x * w, q.y * w, q.z * w) * wide; } else transformed = vec3(iPos.x + q.x * iDim.x * wide, iPos.y + (q.y * high + aUp * w * min(1., high / max(iDim.w, .001))) * wide, iPos.z + q.z * iDim.y * wide); }`;
const PIECE_C = /* glsl */`
vec3 col = vTone > 5.5 ? vec3(.12, .20, .06) + .06 * vAt.y : vTone < .5 || vTone > 3.5 ? vWall : vTone < 1.5 ? vTop : vTone < 2.5 ? vTrim : vWall, shine = vec3(0.); float lit = vInfo.x, dice = vInfo.y, forlorn = vInfo.z, fresh = vInfo.w; vec3 N_ = normalize(vN);
if (vTone < .5 && abs(N_.y) < .4 && vTall > .22) {
  float x = abs(N_.x) > abs(N_.z) ? vAt.z : vAt.x; vec2 g = vec2(x * 6.2, vAt.y * 5.4), c = floor(g), f = fract(g); float pxw = max(fwidth(g.x), fwidth(g.y)), far = smoothstep(.35, 1.1, pxw), w = smoothstep(.22, .26, f.x) * smoothstep(.78, .74, f.x) * smoothstep(.24, .29, f.y) * smoothstep(.80, .75, f.y) * step(.04, vAt.y); w = mix(w, .21, far);
  float d = h21(c + dice * 91.), on = mix(step(1. - lit, d), lit, far); col = mix(col, vec3(.09, .14, .17) + .14 * (1. - uNight), w * .78 * (1. - forlorn * .4)); shine = uGlow * mix(vec3(1.), vec3(.75, .95, 1.15), step(.8, h21(c.yx + dice * 7.))) * w * on * uNight * (1. - forlorn);
}
if (vTone > 2.5 && vTone < 3.5) { col = vec3(.35, .45, .47); shine = uGlow * uNight * .6 * (1. - forlorn); }
col = mix(col, vec3(dot(col, vec3(.3, .55, .15))) * vec3(.72, .70, .64), forlorn * .75); shine += vec3(1., .62, .22) * fresh * .34; col *= mix(.72, 1., smoothstep(0., .35, vAt.y));
`;
let made = 0;
const hook = (m, vert, frag) => { const key = `film-${made++}`; m.customProgramCacheKey = () => key; /* three.js would take them for the same */ m.onBeforeCompile = s => { Object.assign(s.uniforms, m.userData.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vert.head).replace('#include <beginnormal_vertex>', vert.normal || '#include <beginnormal_vertex>').replace('#include <begin_vertex>', vert.at); if (frag) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN;\n' + frag.head).replace('#include <color_fragment>', `${frag.colour}\ndiffuseColor.rgb = col; totalEmissiveRadiance += shine;`); }; return m; };

/** Colours of an hour of the model: sky, table, sun, light from above and from below, how much it is night. */
const HOURS = [[0, 0x141f33, 0x26304a, 0x8fa6d6, 1.0, 0x52689a, 0x2a2c3a, 1.0, 1], [5, 0x2b3650, 0x413f55, 0x9aa5c8, .9, 0x5d6c94, 0x30303f, .95, 1], [6.6, 0xe5b793, 0xcaa48c, 0xffb07a, 1.9, 0xb9a9b4, 0x6b5a4f, .85, .55], [8.5, 0xe9e0cb, 0xd9cdb0, 0xffe6bd, 2.9, 0xcfdde2, 0x8a7a5c, 1.15, 0], [13, 0xe3e6dc, 0xddd3b9, 0xfff2da, 3.2, 0xd3e2ea, 0x8f8062, 1.2, 0], [17, 0xecdcbb, 0xd9c4a0, 0xffdca4, 2.9, 0xd8d6cf, 0x8a7356, 1.1, 0], [19, 0xe0987a, 0xb98872, 0xff9a5e, 1.9, 0xb49fb0, 0x5f4c4a, .85, .5], [20.4, 0x4a4768, 0x4c4560, 0xa79cc8, 1.0, 0x6c6ea0, 0x3a3448, 1.0, 1], [24, 0x141f33, 0x26304a, 0x8fa6d6, 1.0, 0x52689a, 0x2a2c3a, 1.0, 1]];

export class FilmPicture {
  /** renderer: the one of the page. small: a telephone; calm: reduced motion. reel gives the size of everything (box). */
  constructor(renderer, reel, { small = false, calm = false, shadow = small ? 1024 : 2048 } = {}) {
    Object.assign(this, { r: renderer, reel, small, calm }); const B = this.box = reel.box, n = B.w * B.h; this.scene = new Scene(); this.cam = new PerspectiveCamera(34, 1, .5, 2000); this.now = 1; this.hour = calm ? 15.5 : 8.2; this.w = this.h = 0; this.first = true; this.parts = 1;
    this.tiles = new Uint16Array(n); this.tTile = this.data(this.tiles, B.w, B.h, RedIntegerFormat, UnsignedShortType); this.soil = new Uint8Array((B.w + 1) * (B.h + 1)); this.tSoil = this.data(this.soil, B.w + 1, B.h + 1, RedFormat, UnsignedByteType); this.zones = null; this.tZone = this.data(new Uint8Array(1), 1, 1, RedIntegerFormat, UnsignedByteType);
    this.u = { uT: { value: 0 }, uNight: { value: 0 }, uSeaY: { value: 0 }, uLive: { value: calm ? 0 : 1 }, uGlow: { value: new Color().setRGB(1.5, 1.02, .5) }, tTile: { value: this.tTile }, tSoil: { value: this.tSoil }, tZone: { value: this.tZone }, uLand: { value: new Vector4() }, uYear: { value: 1900 }, uParts: { value: 0 }, uGridSize: { value: new Vector2(B.w, B.h) } };
    this.at = new Int32Array(n); /* kind of piece << 24 | place + 1 */ this.sum = { n: 0, x: 0, z: 0, xx: 0, zz: 0 }; this.eye = { x: B.w / 2, z: B.h / 2, d: 30, yaw: .7, pitch: .72, y: 0 }; this.hand = null; this.fall = [];
    this.lights(shadow); this.ground(); this.water(); this.kinds = []; this.byName = {}; for (const name in SHAPES) this.piece(name, SHAPES[name]()); this.piece('tree', TREE());
  }
  data(a, w, h, format, type) { const t = new DataTexture(a, w, h, format, type); t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
  lights(size) { this.sun = new DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(size, size); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .05; this.sky = new HemisphereLight(0xffffff, 0x888888, 1); this.scene.add(this.sun, this.sun.target, this.sky); }
  material(vert, frag, more = {}) { const m = new MeshLambertMaterial(more); m.userData.u = this.u; return hook(m, vert, frag); }
  ground() {
    const g = new InstancedBufferGeometry(), S = PATCH, p = new Float32Array((S + 1) * (S + 1) * 3), ix = []; for (let y = 0; y <= S; y++) for (let x = 0; x <= S; x++) { const k = y * (S + 1) + x; p[k * 3] = x; p[k * 3 + 2] = y; if (x < S && y < S) ix.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); }
    g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(p.length).fill(1), 3)); g.setIndex(ix); this.patches = Math.ceil(this.box.w / S + 1) * Math.ceil(this.box.h / S + 1); this.iPatch = new InstancedBufferAttribute(new Float32Array(this.patches * 3), 3); g.setAttribute('iPatch', this.iPatch); g.boundingSphere = new Sphere(new Vector3(), 1e6); g.instanceCount = 0;
    const at = 'vP = clamp(iPatch.xy + position.xz, uLand.xy, uLand.zw); vSoil = soil(vP); vec3 transformed = vec3(vP.x, vSoil - 1.6 * pow(1. - clamp((uT - iPatch.z) / .7, 0., 1.), 3.), vP.y);', normal = 'vec2 gp = clamp(iPatch.xy + position.xz, uLand.xy, uLand.zw); vec3 objectNormal = normalize(vec3(soil(gp - vec2(1., 0.)) - soil(gp + vec2(1., 0.)), 2., soil(gp - vec2(0., 1.)) - soil(gp + vec2(0., 1.)))); vN = objectNormal;';
    this.land = new Mesh(g, this.material({ head: 'varying vec3 vN;' + GROUND_V, at, normal }, { head: GROUND_F, colour: GROUND_C })); this.land.receiveShadow = true; this.scene.add(this.land); this.births = new Map();
    this.skirt = new Mesh(new BufferGeometry(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })); this.scene.add(this.skirt);
  }
  water() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(12), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new Sphere(new Vector3(), 1e6);
    this.sea = new Mesh(g, new ShaderMaterial({ uniforms: { ...this.u, uSun: { value: new Vector3() }, uSunC: { value: new Color() }, uSkyC: { value: new Color() }, uLum: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform highp sampler2D tSoil; uniform vec4 uLand; uniform vec3 uSun, uSunC, uSkyC; uniform float uLum; varying vec3 vW; ${COMMON}
        float s(ivec2 p) { return texelFetch(tSoil, clamp(p, ivec2(uLand.xy), ivec2(uLand.zw)), 0).r * 255. * ${HS}; }
        void main() { vec2 p = vW.xz; ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float g = mix(mix(s(i), s(i + ivec2(1, 0)), f.x), mix(s(i + ivec2(0, 1)), s(i + ivec2(1, 1)), f.x), f.y), d = uSeaY - g; if (d < .0) discard; float deep = (d * 2. + uSeaY * 4. - s(i + ivec2(-2, 0)) - s(i + ivec2(3, 1)) - s(i + ivec2(1, -2)) - s(i + ivec2(0, 3))) / 6.;
          float t = uT * uLive, a = vn(p * .9 + t * vec2(.10, .06)), b = vn(p * 2.6 - t * vec2(.12, .09)), px = fwidth(p.x) + fwidth(p.y); vec3 n = normalize(vec3((a - .5) * .22 + (b - .5) * .16, 1., (b - .5) * .2 - (a - .5) * .12)); vec3 v = normalize(cameraPosition - vW); float fr = pow(1. - max(0., dot(n, v)), 4.);
          vec3 c = mix(vec3(.13, .42, .42), vec3(.028, .145, .22), smoothstep(.05, 1.1, deep)); c *= uLum; c = mix(c, uSkyC, .12 + .5 * fr); float sp = pow(max(0., dot(reflect(-uSun, n), v)), 90.); c += uSunC * sp * .5;
          float w = sin(d * 34. - t * 1.3 + b * 5.) * .5 + .5, foam = smoothstep(.14, .0, d) * smoothstep(.35, .8, w) + smoothstep(.035, .0, d); c = mix(c, vec3(.92, .95, .92) * uLum, foam * .75);
          gl_FragColor = vec4(c, mix(.62, .97, smoothstep(.0, .5, d)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.sea.renderOrder = 2; this.scene.add(this.sea);
  }
  piece(name, geo) {
    const tree = name === 'tree', K = { name, geo, id: this.kinds.length, n: 0, cap: 0, free: [], touched: [], a: {} }; for (const [k, s] of [['iPos', 4], ['iDim', 4], ['iBorn', 1], ...(tree ? [] : [['iWall', 4], ['iRoof', 4], ['iTrim', 4]])]) K.a[k] = { s, arr: null }; this.kinds.push(K); this.byName[name] = K;
    const v = { head: 'varying vec3 vN;' + PIECE_V, normal: `${PIECE_H} vec3 objectNormal = normal; vN = normal;`, at: `vec3 transformed; ${PIECE_P} vWall = iWall.rgb; vTop = iRoof.rgb; vTrim = iTrim.rgb; vTone = aTone; vTall = high; vAt = transformed - vec3(0., iPos.y, 0.); vInfo = vec4(iWall.a, iPos.w, iRoof.a, iTrim.a * exp(-max(0., uT - iBorn) * 2.2));` };
    const tv = { head: 'varying vec3 vN; varying float vK; attribute float aUp, aTone; attribute vec4 iPos, iDim; attribute float iBorn;' + COMMON, normal: `${PIECE_H} vec3 objectNormal = normal; vN = normal;`, at: 'float sw = sin(uT * 1.1 * uLive + iPos.x * 2.1 + iPos.z) * .02 * position.y; vec3 transformed = vec3(iPos.x + (position.x * iDim.x + sw) * wide, iPos.y + position.y * high, iPos.z + position.z * iDim.x * wide); vK = iPos.w + position.y * .5;' };
    const m = tree ? this.material(tv, { head: 'varying float vK;' + COMMON, colour: 'vec3 shine = vec3(0.), col = mix(vec3(.085, .155, .055), vec3(.24, .31, .085), clamp(vK, 0., 1.)); if (vK < .12) col = vec3(.09, .14, .06);' }) : this.material(v, { head: 'varying vec3 vWall, vTop, vTrim, vAt; varying vec4 vInfo; varying float vTone, vTall;' + COMMON, colour: PIECE_C }, name === 'mill' || name === 'solar' ? { side: DoubleSide } : {});
    K.mesh = new Mesh(geo, m); K.mesh.visible = false; K.mesh.receiveShadow = !tree; K.mesh.castShadow = !tree || !this.small; if (K.mesh.castShadow) { const d = new MeshDepthMaterial(); d.userData.u = this.u; hook(d, { head: (tree ? 'attribute float aUp, aTone; attribute vec4 iPos, iDim; attribute float iBorn;' : 'attribute float aUp, aTone; attribute vec4 iPos, iDim; attribute float iBorn;') + COMMON, at: `${PIECE_H} vec3 transformed; ${tree ? 'transformed = vec3(iPos.x + position.x * iDim.x * wide, iPos.y + position.y * high, iPos.z + position.z * iDim.x * wide);' : PIECE_P}` }); K.mesh.customDepthMaterial = d; } this.scene.add(K.mesh);
  }
  room(K, n) { if (n <= K.cap) return; const cap = Math.max(64, Math.ceil(n * 1.6)); for (const k in K.a) { const q = K.a[k], arr = new Float32Array(cap * q.s); if (q.arr) arr.set(q.arr); q.arr = arr; q.attr = new InstancedBufferAttribute(arr, q.s); q.attr.setUsage(DynamicDrawUsage); K.geo.setAttribute(k, q.attr); } if (K.cap) K.geo.dispose(); K.cap = cap; K.whole = true; }

  // ------------------------------------------------------------------------------------------------ what stands where
  /** What a tile wants to stand on it, or null: { K, x, z, w, d, h, look, code }. Only the first tile of a building has the building. */
  want(i) {
    const c = this.tiles[i], k = c & 63, B = this.box, x = i % B.w, z = (i / B.w) | 0; if (k === KIND.TREES) { if (this.sparse && hash(i) > this.sparse) return null; return { K: this.byName.tree, x: x + .5 + (hash(i * 7) - .5) * .3, z: z + .5 + (hash(i * 13) - .5) * .3, w: 1.05 + hash(i * 3) * .35, d: 1, h: .3 + .09 * (c >> 6 & 15) + hash(i * 5) * .16, tree: true }; }
    if (isWay(k)) return c & RESTORED ? { K: this.byName.slab, x: x + .5, z: z + .5, w: k === KIND.HIGHWAY ? .98 : 1, d: k === KIND.HIGHWAY ? .98 : 1, h: .02, look: BRIDGE, code: c, bridge: true } : null; if (!isBuilding(k) || c & (WEST | NORTH)) return null; const look = LOOK[k]; if (!look) return null;
    let w = 1, d = 1; while (w < 6 && x + w < B.w && (this.tiles[i + w] & 63) === k && (this.tiles[i + w] & (WEST | NORTH)) === WEST) w++; while (d < 6 && z + d < B.h && (this.tiles[i + d * B.w] & 63) === k && (this.tiles[i + d * B.w] & (WEST | NORTH)) === NORTH) d++; return { K: this.byName[look[0]], x: x + w / 2, z: z + d / 2, w, d, h: TALL[c >> 6 & 15], look, code: c };
  }
  y(x, z) { const n = this.box.w + 1, a = cl(Math.floor(x), 0, this.box.w), b = cl(Math.floor(z), 0, this.box.h); return this.soil[b * n + a] * HS; }
  set(i, jump) {
    const was = this.at[i], q = this.want(i); let K = was ? this.kinds[was >>> 24] : null, s = (was & 0xffffff) - 1; const dig = c => { const D = K.a.iDim.arr; const b = cl((this.now - K.a.iBorn.arr[s]) / RISE, 0, 1); return D[s * 4 + 2] + (D[s * 4 + 3] - D[s * 4 + 2]) * b; };
    if (K && q?.K !== K) { this.count(K, s, -1); const h = dig(); K.a.iDim.arr[s * 4 + 2] = jump ? 0 : h; K.a.iDim.arr[s * 4 + 3] = 0; K.a.iBorn.arr[s] = this.now; K.touched.push(s); if (jump) K.free.push(s); else this.fall.push([this.now + RISE + .05, K, s]); this.at[i] = 0; K = null; }
    if (!q) return; let from = 0; if (!K) { K = q.K; s = K.free.length ? K.free.pop() : K.n++; this.room(K, K.n); this.at[i] = K.id << 24 | s + 1; } else { from = dig(); this.count(K, s, -1); }
    const P = K.a.iPos.arr, D = K.a.iDim.arr, o = s * 4, dice = hash(i + 1); let y = this.y(q.x, q.z); if (q.bridge) y = Math.max(y, this.u.uSeaY.value + .16); else if (!q.tree) { const n = this.box.w + 1; for (let b = 0; b <= q.d; b++) for (let a = 0; a <= q.w; a++) y = Math.max(y, this.soil[(Math.round(q.z - q.d / 2) + b) * n + Math.round(q.x - q.w / 2) + a] * HS); if (y < this.u.uSeaY.value) y = this.u.uSeaY.value + .06; }
    const same = from > 0 && D[o] === q.w && D[o + 1] === q.d && Math.abs(D[o + 3] - q.h) < 1e-3; P[o] = q.x; P[o + 1] = y; P[o + 2] = q.z; P[o + 3] = dice; D[o] = q.w; D[o + 1] = q.d; if (!same || jump) { D[o + 2] = jump ? q.h : from; K.a.iBorn.arr[s] = jump ? -9 : this.now + (this.calm ? -9 : hash(i * 17) * .12); } D[o + 3] = q.h; if (this.calm) D[o + 2] = q.h;
    if (!q.tree) { const c = q.code, age = c >>> 14, R = K.a.iWall.arr, T = K.a.iRoof.arr, M = K.a.iTrim.arr, set = (A, l, k, a) => { const v = C3(pick(l, k)); A[o] = v[0]; A[o + 1] = v[1]; A[o + 2] = v[2]; A[o + 3] = a; }; set(R, q.look[1], hash(i * 31 + age), q.look[4]); set(T, q.look[2], hash(i * 37), q.bridge ? 0 : c & FORLORN ? 1 : 0); set(M, q.look[3], hash(i * 41), !same && !jump && !this.calm && !q.bridge ? 1 : c & RESTORED && !q.bridge ? .0 : 0); if (q.bridge && this.u.uYear.value < 1925) { const v = C3(0xb79b6d); T[o] = v[0]; T[o + 1] = v[1]; T[o + 2] = v[2]; } }
    K.touched.push(s); this.count(K, s, 1);
  }
  /** Where the town is and how wide: the camera goes by it. */
  count(K, s, k) { if (K.name === 'tree' || K.name === 'slab') return; const P = K.a.iPos.arr, x = P[s * 4], z = P[s * 4 + 2], S = this.sum; S.n += k; S.x += k * x; S.z += k * z; S.xx += k * x * x; S.zz += k * z * z; }

  /** Shows a day: what reel.seek() gives. jump: without the pieces rising, for who drags the bar. */
  show(a, jump = false) {
    const B = this.box, all = this.first || !a.changed, still = jump || this.first || this.calm; this.u.uSeaY.value = a.sea * HS - DROP; this.u.uYear.value = a.year + a.month / 12; this.day = a;
    if (this.first || a.soil) { const old = this.soil.slice(); this.soil.set(a.ground); this.tSoil.needsUpdate = true; if (!all) { const n = B.w + 1; for (let i = 0; i < this.at.length; i++) if (this.at[i] && old[((i / B.w) | 0) * n + i % B.w] !== this.soil[((i / B.w) | 0) * n + i % B.w]) this.tiles[i] = a.tiles[i], this.set(i, still); } }
    const box = [a.x0 - B.x0, a.y0 - B.y0, a.x0 - B.x0 + a.w, a.y0 - B.y0 + a.h].join(); if (box !== this.edge || a.soil || this.first) this.border(a, still, box);
    if (all) { let n = 0; if (this.sparse === undefined) { for (let i = 0; i < a.tiles.length; i++) if ((a.tiles[i] & 63) === KIND.TREES) n++; const most = this.small ? 14000 : 90000; this.sparse = Math.min(1, most / Math.max(1, n * 1.2)); } this.tiles.set(a.tiles); for (let i = 0; i < this.tiles.length; i++) { const k = this.tiles[i] & 63; if (this.at[i] || k === KIND.TREES || k >= 21 || k >= 5 && k <= 8 && this.tiles[i] & RESTORED) this.set(i, still); } this.tTile.needsUpdate = true; }
    else if (a.changed.length) { const l = new Set(), W = B.w; for (const i of a.changed) this.tiles[i] = a.tiles[i]; const origin = i => { let g = 0; while (this.tiles[i] & WEST && i % W && g++ < 6) i--; while (this.tiles[i] & NORTH && i >= W && g++ < 12) i -= W; return i; }; for (const i of a.changed) { l.add(i); l.add(origin(i)); if (i % W) l.add(origin(i - 1)); if (i >= W) l.add(origin(i - W)); if (i % W && i >= W) l.add(origin(i - W - 1)); } for (const i of l) this.set(i, still); this.tTile.needsUpdate = true; }
    if (this.first || a.parts) this.ways(a); this.first = false; return this;
  }
  /** The table the land lies on: its edges, and the new strips that come up. */
  border(a, still, box) {
    this.edge = box; const B = this.box, X0 = a.x0 - B.x0, Y0 = a.y0 - B.y0, X1 = X0 + a.w, Y1 = Y0 + a.h, n = B.w + 1; this.u.uLand.value.set(X0, Y0, X1, Y1); let k = 0; const P = this.iPatch.array, born = new Map(), S = PATCH, sx = X0 - ((X0 + B.x0) % S + S) % S, sy = Y0 - ((Y0 + B.y0) % S + S) % S;
    for (let y = sy; y < Y1; y += S) for (let x = sx; x < X1; x += S) { if (k >= this.patches) break; const id = `${x},${y}`, t = still ? -9 : this.births.get(id) ?? this.now; born.set(id, t); P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = t; k++; } this.births = born; this.iPatch.needsUpdate = true; this.land.geometry.instanceCount = k;
    const p = [], c = [], ix = [], sea = this.u.uSeaY.value, low = Math.min(sea - 1.7, -.4), earth = [C3(0x9a7a55), C3(0x6d5038)], blue = [C3(0x5fa3ab), C3(0x1f5a74)], line = (list) => { for (let j = 0; j < list.length; j++) { const [x, z] = list[j], y = this.soil[z * n + x] * HS, k0 = p.length / 3; p.push(x, low, z, x, y, z, x, Math.min(y, sea), z, x, sea, z); c.push(...earth[1], ...earth[0], ...blue[1], ...blue[0]); if (j) { const o = k0 - 4; ix.push(o, k0, k0 + 1, o, k0 + 1, o + 1); if (y < sea || p[o * 3 + 4] < sea) ix.push(o + 2, k0 + 2, k0 + 3, o + 2, k0 + 3, o + 3); } } }, run = (len, f) => line(Array.from({ length: len + 1 }, (_, j) => f(j)));
    run(a.w, j => [X0 + j, Y0]); run(a.w, j => [X0 + j, Y1]); run(a.h, j => [X0, Y0 + j]); run(a.h, j => [X1, Y0 + j]); const g = this.skirt.geometry; g.dispose(); const G = this.skirt.geometry = new BufferGeometry(); G.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); G.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); G.setIndex(ix); G.computeVertexNormals(); G.boundingSphere = new Sphere(new Vector3(), 1e6);
    this.sea.geometry.attributes.position.array.set([X0, sea, Y0, X0, sea, Y1, X1, sea, Y1, X1, sea, Y0]); this.sea.geometry.attributes.position.needsUpdate = true;
  }
  /** Districts and lines, for the films that have them. */
  ways(a) {
    if (a.district) { if (!this.zones) { this.zones = new Uint8Array(this.box.w * this.box.h); this.tZone.dispose(); this.u.tZone.value = this.tZone = this.data(this.zones, this.box.w, this.box.h, RedIntegerFormat, UnsignedByteType); } this.zones.set(a.district); this.tZone.needsUpdate = true; } this.u.uParts.value = a.district ? this.parts : 0; if (!a.district && this.zones) this.u.uParts.value = 0;
    this.line?.geometry.dispose(); if (this.line) this.scene.remove(this.line); this.line = null; const p = [], c = [], ix = [], B = this.box; a.lines.forEach((l, m) => { if (l.mode === 'metro' && !l.route.length) return; const v = C3(LINE[l.color % LINE.length]), off = ((m % 3) - 1) * .09; l.route.forEach(([X, Y], j) => { const x = X - B.x0 + .5, z = Y - B.y0 + .5, [ax, ay] = l.route[Math.max(0, j - 1)], [bx, by] = l.route[Math.min(l.route.length - 1, j + 1)], dx = bx - ax, dz = by - ay, s = Math.hypot(dx, dz) || 1, nx = -dz / s, nz = dx / s, y = Math.max(this.y(x, z), this.u.uSeaY.value + .1) + .09, k = p.length / 3; p.push(x + nx * (off - .045), y, z + nz * (off - .045), x + nx * (off + .045), y, z + nz * (off + .045)); c.push(...v, ...v); if (j) ix.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }); });
    if (ix.length && this.parts) { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); g.setIndex(ix); g.boundingSphere = new Sphere(new Vector3(), 1e6); this.line = new Mesh(g, this.lineMat ??= new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: 0x202020 })); this.scene.add(this.line); }
  }
  showParts(on) { this.parts = on ? 1 : 0; if (this.day) this.ways(this.day); }

  // ------------------------------------------------------------------------------------------------ light, camera, picture
  light(dt) {
    const h = this.hour, k = HOURS.findIndex(q => q[0] > h), a = HOURS[Math.max(0, k - 1)], b = HOURS[k < 0 ? HOURS.length - 1 : k], f = b[0] === a[0] ? 0 : (h - a[0]) / (b[0] - a[0]), mix = (j, to) => to.setHex(a[j]).lerp(_c.setHex(b[j]), f), num = j => a[j] + (b[j] - a[j]) * f; mix(1, this.back ??= new Color()); mix(3, this.sun.color); this.sun.intensity = num(4); mix(5, this.sky.color); mix(6, this.sky.groundColor); this.sky.intensity = num(7) * 1.5; this.u.uNight.value = num(8);
    const day = (h - 6) / 13.5, up = day > 0 && day < 1 ? Math.sin(day * Math.PI) : 0, az = -1.9 + cl(day, 0, 1) * 2.6, el = up > .12 ? .28 + up * .72 : .85, U = this.sea.material.uniforms, e = this.eye, R = Math.max(12, e.d * .9); this.dir ??= new Vector3(); this.dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); if (up <= .12) this.dir.set(-.45, .8, .4).normalize();
    this.sun.position.set(e.x, e.y, e.z).addScaledVector(this.dir, R * 2.2); this.sun.target.position.set(e.x, e.y, e.z); const s = this.sun.shadow.camera; if (Math.abs(s.right - R) > .5) { s.left = s.bottom = -R; s.right = s.top = R; s.near = .5; s.far = R * 4.6; s.updateProjectionMatrix(); } this.sun.shadow.normalBias = R * .0011; U.uSun.value.copy(this.dir); U.uSunC.value.copy(this.sun.color).multiplyScalar(this.sun.intensity * .4); U.uSkyC.value.copy(this.back).multiplyScalar(.8); U.uLum.value = Math.max(.14, 1 - this.u.uNight.value * .84);
  }
  /** Where the camera would like to be: over the town, as far as it takes to see it. */
  goal() { const S = this.sum, B = this.box, L = this.u.uLand.value, tall = this.cam.aspect < 1 ? 1 / Math.max(.45, this.cam.aspect) * .86 : 1; if (S.n < 3) return { x: (L.x + L.z) / 2, z: (L.y + L.w) / 2, d: Math.min(90, (L.z - L.x) * .9) * tall }; const x = S.x / S.n, z = S.z / S.n, r = Math.sqrt(Math.max(0, S.xx / S.n - x * x + S.zz / S.n - z * z)); return { x: cl(x, 0, B.w), z: cl(z, 0, B.h), d: cl(9 + r * 2.35, 15, 420) * tall }; }
  /** The hand turns and leans the model; it stays so until free() is called. */
  turn(dx, dy) { this.hold(); this.hand.yaw += dx; this.hand.pitch = cl(this.hand.pitch + dy, .16, 1.45); }
  zoom(f) { this.hold(); this.hand.k = cl(this.hand.k * f, .18, 2.6); }
  slide(dx, dy) { this.hold(); const s = Math.sin(this.eye.yaw), c = Math.cos(this.eye.yaw), k = this.eye.d; this.hand.x += (-dx * c - dy * s) * k; this.hand.z += (dx * s - dy * c) * k; }
  /** Where to draw on the canvas, in units of the page from the bottom left; null: everywhere. */
  into(part, w, h) { this.part = part; const r = this.r; if (!part) r.setViewport(0, 0, w, h); this.resize(part ? part.w : w, part ? part.h : h); }
  /** The camera goes there at once, for a still picture. */
  jump() { this.seen = false; this.beat = 0; }
  hold() { this.hand ??= { yaw: this.eye.yaw, pitch: this.eye.pitch, k: 1, x: 0, z: 0 }; }
  free() { this.hand = null; }
  resize(w, h) { if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); } }
  /** One picture. dt in seconds; turning: the hours go by and the camera walks around. */
  frame(dt, turning = true) {
    this.now += dt; this.u.uT.value = this.now; if (this.clock !== undefined) this.hour = this.clock; else if (!this.calm && turning) { const night = this.hour > 19.6 || this.hour < 5.6; this.hour = (this.hour + dt * (night ? .62 : .42)) % 24; } while (this.fall.length && this.fall[0][0] < this.now) { const [, K, s] = this.fall.shift(); K.a.iDim.arr[s * 4 + 2] = 0; K.touched.push(s); K.free.push(s); }
    for (const K of this.kinds) { if (K.touched.length) { const whole = K.whole || K.touched.length > 400; for (const k in K.a) { const { attr, s } = K.a[k]; attr.clearUpdateRanges(); if (whole) attr.addUpdateRange(0, K.n * s); else for (const q of K.touched) attr.addUpdateRange(q * s, s); attr.needsUpdate = true; } K.touched.length = 0; K.whole = false; } K.geo.instanceCount = K.n; K.mesh.visible = K.n > 0; }
    const wood = this.byName.tree.geo, far = this.eye.d > (this.small ? 26 : 52); wood.setDrawRange(far ? wood.userData.near : 0, far ? wood.userData.all - wood.userData.near : wood.userData.near);
    const e = this.eye, g = this.aim || this.goal(), H = this.hand, k = this.seen ? 1 - Math.exp(-dt * (H ? 9 : .9)) : 1; this.seen = true; const tx = g.x + (H?.x || 0), tz = g.z + (H?.z || 0), L = this.u.uLand.value; e.x += (cl(tx, L.x, L.z) - e.x) * k; e.z += (cl(tz, L.y, L.w) - e.z) * k; e.d += (g.d * (H?.k ?? 1) - e.d) * k; e.y += (Math.max(this.y(e.x, e.z), this.u.uSeaY.value) - e.y) * k;
    if (H) { e.yaw += (H.yaw - e.yaw) * k; e.pitch += (H.pitch - e.pitch) * k; } else if (!this.calm && turning) { e.yaw += dt * .045; e.pitch += (.62 + .1 * Math.sin(this.now * .05) - e.pitch) * Math.min(1, dt * .8); }
    const cp = Math.cos(e.pitch); this.cam.position.set(e.x + Math.sin(e.yaw) * cp * e.d, e.y + Math.sin(e.pitch) * e.d, e.z + Math.cos(e.yaw) * cp * e.d); const low = Math.max(this.y(this.cam.position.x, this.cam.position.z), this.u.uSeaY.value) + .8; if (this.cam.position.y < low) this.cam.position.y = low; this.cam.near = Math.max(.3, e.d * .04); this.cam.far = e.d * 3 + this.box.w + this.box.h; this.cam.updateProjectionMatrix(); this.cam.lookAt(e.x, e.y, e.z); this.light(dt);
    const r = this.r; r.setRenderTarget(null); r.setClearColor(this.back, 1); this.beat = (this.beat || 0) + 1; r.shadowMap.needsUpdate = this.beat % 3 === 1 || !dt || dt > .4 || this.beat < 4; /* the sun is slow: one shadow in three pictures is enough */ r.info.reset(); const V = this.part; if (V) { r.setViewport(V.x, V.y, V.w, V.h); r.setScissor(V.x, V.y, V.w, V.h); r.setScissorTest(true); } r.render(this.scene, this.cam); if (V) r.setScissorTest(false); this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
  }
  dispose() { for (const K of this.kinds) { K.geo.dispose(); K.mesh.material.dispose(); K.mesh.customDepthMaterial?.dispose(); } for (const m of [this.land, this.skirt, this.sea]) { m.geometry.dispose(); m.material.dispose(); } this.line?.geometry.dispose(); this.lineMat?.dispose(); for (const t of [this.tTile, this.tSoil, this.tZone]) t.dispose(); this.sun.shadow.map?.dispose(); this.sun.dispose(); this.sky.dispose(); this.scene.clear(); this.r.renderLists.dispose(); this.r.setClearColor(0xd9dfd6, 1); }
}
const _c = new Color();
export function picture(view, reel) { return new FilmPicture(view.renderer, reel, { small: view.small, calm: view.calm }); }
