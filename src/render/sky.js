// Sun, sky, day cycle, backdrop, clouds, rain and snow.
import { live } from './panes.js';
import { DirectionalLight, HemisphereLight, Color, Vector3, Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, Fog, InstancedBufferGeometry, InstancedBufferAttribute, PlaneGeometry, DoubleSide } from 'three';

const K = (h, sun, si, sky, gr, hi, top, hor, low, night) => ({ h, sun: new Color(sun), si, sky: new Color(sky), gr: new Color(gr), hi, top: new Color(top), hor: new Color(hor), low: new Color(low), night });
const KEYS = [
  K(0, 0x9db4ea, .55, 0x5064a6, 0x1e2238, .62, 0x0b1430, 0x22305a, 0x141d3a, 1), K(4.8, 0x9db4ea, .52, 0x5064a6, 0x1e2238, .62, 0x101a3c, 0x33406c, 0x1a2546, 1), K(6.0, 0xffa070, 1.5, 0x9aa0cc, 0x6a5b58, 1.2, 0x5a7ab2, 0xf3b99a, 0xb0a0a8, .55),
  K(7.4, 0xffd09a, 2.6, 0xb9d2ea, 0x9a8468, 1.35, 0x7fb4dc, 0xf6e2c4, 0xd8d3c6, .04), K(10, 0xfff0d2, 3.25, 0xc4dcf0, 0xa88f6c, 1.40, 0x6fb3e2, 0xf0f1e2, 0xd5e4e0, 0), K(15, 0xffeccb, 3.25, 0xc4dcf0, 0xa88f6c, 1.40, 0x6fb3e2, 0xf4efdb, 0xdae3d9, 0),
  K(17.8, 0xffc27c, 2.8, 0xc9c8dc, 0xa07c60, 1.30, 0x7da3cf, 0xfbd6a4, 0xdccbb4, .05), K(19.3, 0xffb07c, 2.7, 0xcfc4e0, 0xa08a86, 1.95, 0x4f5f9f, 0xf6a07c, 0xb49aa0, .48), K(20.6, 0x9db4ea, .58, 0x5a68a4, 0x28263e, .72, 0x172350, 0x4a4a7a, 0x222b4e, 1), K(24, 0x9db4ea, .55, 0x5064a6, 0x1e2238, .62, 0x0b1430, 0x22305a, 0x141d3a, 1),
];
/** How much of the daylight comes back for who works at night: windows and lamps are still lit, and streets, borders and slopes can be told apart. */
const LAMP = .84, DAY = KEYS[4];
/** Pure: the share of day to mix in, given how dark it is and whether someone is building. In full day nothing changes. */
export const lamplight = (night, work) => Math.min(1, night * 1.6) * work * LAMP;
const STEP = 1.12, SPAN = 192; // SPAN: the land that thirteen clouds are enough for
export class Sky {
  constructor(scene, U, land) {
    const b = typeof land === 'number' ? { x0: 0, y0: 0, x1: land, y1: land } : land, size = Math.max(b.x1 - b.x0, b.y1 - b.y0);
    this.scene = scene; this.U = U; this.size = size; this.hour = 10; this.wx = { cloud: .2, rain: 0, snow: 0, fog: 0, wind: .3 }; this.flash = 0; this.nextBolt = 4; this.out = { sun: new Color(), sky: new Color(), gr: new Color(), top: new Color(), hor: new Color(), low: new Color() };
    this.sun = new DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .035; this.sun.shadow.radius = 2.2; this.sun.layers.enableAll(); this.sun.shadow.camera.layers.enableAll(); /* whatever part of the town a pass draws, all of it casts shadows */ scene.add(this.sun, this.sun.target);
    this.hemi = new HemisphereLight(0xffffff, 0x888888, 1.3); this.hemi.layers.enableAll(); scene.add(this.hemi); scene.fog = new Fog(0xffffff, 1000, 2000); this.dir = new Vector3(.5, .8, .3); this.stormDark = 0;
    // backdrop: view-ray gradient with haze banks and stars
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.back = new Mesh(g, new ShaderMaterial({ depthWrite: false, uniforms: { ...U, uTop: { value: this.out.top }, uHor: { value: this.out.hor }, uLow: { value: this.out.low }, uIP: { value: null }, uCW: { value: null }, uUnd: U.uUnder },
      vertexShader: 'varying vec3 vR; uniform mat4 uIP,uCW; void main(){ vec4 p=uIP*vec4(position.xy,1.,1.); vR=mat3(uCW)*(p.xyz/p.w); gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec3 vR; uniform vec3 uTop,uHor,uLow; uniform float uNight,uTime,uFlash,uUnd; uniform sampler2D tNoise;
        void main(){ vec3 r=normalize(vR); float y=r.y; vec3 c=mix(uHor,uTop,smoothstep(0.,.55,y)); vec2 q=r.xz/(.35+abs(y)); float n=texture2D(tNoise,q*.10+uTime*.0012).r, m=texture2D(tNoise,q*.27-uTime*.0016).g;
        if(y<.0){ vec3 l=mix(uHor,uLow,smoothstep(0.,-.45,y)); l*=.93+.15*smoothstep(.35,.7,n*.7+m*.3); c=l; }
        if(y>0.&&uNight>.2){ vec2 s=r.xz/(1.+y)*90.; vec2 i=floor(s); float h=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5); float d=length(fract(s)-.5); c+=vec3(.9,.92,1.)*step(.975,h)*(1.-smoothstep(.05,.18,d))*uNight*(.6+.4*sin(uTime*2.+h*90.)); }
        c=mix(c,vec3(.055,.042,.038),uUnd); gl_FragColor=vec4(c*(1.+uFlash*.6),1.); #include <colorspace_fragment>
        }`.replace('; #include', ';\n#include') })); this.back.frustumCulled = false; this.back.renderOrder = 90; /* last of the solid things, at the far plane: only where nothing else is */ this.back.name = 'sky_back'; scene.add(this.back);
    // the model rests on a chart table: contact shadow, faint soundings around the coast, a graticule that melts into the haze
    const s = size * 6; this.base = new Mesh(new PlaneGeometry(s, s), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uN: U.uNight, uK: { value: [size / 2, size / 2] }, uH: { value: s / 2 }, uLow: { value: this.out.low }, tNoise: U.tNoise, uUnd: U.uUnder }, vertexShader: 'varying vec2 v; uniform float uH; void main(){ v=(uv*2.-1.)*uH; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 v; uniform float uN,uH,uUnd; uniform vec2 uK; uniform vec3 uLow; uniform sampler2D tNoise; float ln(float x,float w){ float a=fwidth(x); return (1.-smoothstep(w,w+a*1.5,abs(fract(x-.5)-.5)))*(1.-smoothstep(.12,.45,a)); }
        void main(){ vec2 q=max(abs(v)-uK,0.); float d=length(q)/max(uK.x,uK.y); vec2 e=v/uK; float n=texture2D(tNoise,v*.006).r; float fade=1.-smoothstep(.35,1.7,d); float rings=ln((d+(n-.5)*.16)*9.,.006)*(1.-smoothstep(.1,.75,d)); float grid=max(ln(e.x*2.,.003),ln(e.y*2.,.003)); vec3 ink=mix(vec3(.30,.40,.45),vec3(.35,.45,.70),uN); float line=max(rings*.15,grid*.10)*fade*(1.-uUnd);
        float sh=.40*pow(max(1.-d*2.1,0.),2.4); vec3 c=mix(ink*(1.-uN*.55),vec3(.09,.08,.11)*(1.-uN*.6),sh/(sh+line+.001)); gl_FragColor=vec4(c,1.-(1.-sh)*(1.-line)); }` }));
    this.base.rotation.x = -Math.PI / 2; this.base.position.set(size / 2, -1.72, size / 2); this.side0 = s; this.base.renderOrder = -50; this.base.name = 'sky_base'; scene.add(this.base);
    this.buildClouds(); this.buildRain(); this.setBounds(b);
  }
  // clouds: clusters of soft noisy sprites, lit from above and thinned out over whatever the player is looking at
  buildClouds() {
    const N = this.nCloud = 13, F = this.puffs = []; let q = 11; const r = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < N; i++) { const k = 9 + (i % 4) * 2, L = 1.5 + r() * 1.3; for (let j = 0; j < k; j++) { const t = (j + .5) / k * 2 - 1, e = 1 - t * t; F.push({ c: i, x: t * L + (r() - .5) * .5, y: e * .55 * r(), z: (r() - .5) * (1.1 * e + .3), s: .55 + .75 * e * (.6 + .4 * r()), seed: r() }); } }
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.pA = new InstancedBufferAttribute(new Float32Array(F.length * 4), 4); this.pB = new InstancedBufferAttribute(new Float32Array(F.length * 2), 2); g.setAttribute('iA', this.pA); g.setAttribute('iB', this.pB); g.instanceCount = F.length;
    this.cloudU = { uA: { value: 0 }, uLight: { value: new Color() }, uShade: { value: new Color() } };
    this.clouds = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tNoise: this.U.tNoise, uTime: this.U.uTime, ...this.cloudU }, vertexShader: 'attribute vec4 iA; attribute vec2 iB; varying vec2 v; varying vec2 vB; varying float vK; void main(){ v=position.xy; vB=iB; vec4 mv=viewMatrix*vec4(iA.xyz,1.); vec4 c=projectionMatrix*mv; vec2 n=c.xy/c.w; vK=smoothstep(.25,.95,length(n*vec2(1.,.9))); mv.xy+=position.xy*vec2(1.25,.92)*iA.w; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec2 v; varying vec2 vB; varying float vK; uniform sampler2D tNoise; uniform float uA,uTime; uniform vec3 uLight,uShade; void main(){ float r=length(v); if(r>1.) discard; vec2 q=v*.13+vB.x*7.; float n=texture2D(tNoise,q+uTime*.0009).r*.6+texture2D(tNoise,q*2.3-uTime*.0012).g*.4; float a=smoothstep(1.,.12,r+(n-.5)*1.15); a*=a; float up=clamp(v.y*.42+.5+(n-.5)*.7+vB.y*.35,0.,1.); gl_FragColor=vec4(mix(uShade,uLight,up),a*uA*mix(.30,1.,vK));\n#include <colorspace_fragment>\n}' }));
    this.clouds.frustumCulled = false; this.clouds.renderOrder = 9; this.clouds.name = 'sky_clouds'; this.scene.add(live(this.clouds));
    this.cl = Array.from({ length: N }, (_, i) => ({ x: (i * .7549 % 1) * 1.7 - .35, z: (i * .5698 % 1) * 1.6 - .3, s: 1.5 + (i * 7 % 5) * .45, y: 13 + (i * 3 % 4) * 1.6, r: i * 1.9 }));
  }
  buildRain() {
    const N = 2600, g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(N * 4); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < a.length; i++) a[i] = r(); g.setAttribute('aS', new InstancedBufferAttribute(a, 4)); g.instanceCount = 0; this.rainMax = N;
    this.rainU = { uC: { value: new Vector3() }, uBox: { value: 30 }, uSnowy: { value: 0 }, uA: { value: 0 } };
    this.rain = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: this.U.uTime, uWind: this.U.uWind, uNight: this.U.uNight, ...this.rainU }, vertexShader: `attribute vec4 aS; uniform vec3 uC; uniform float uBox,uTime,uSnowy,uWind; varying float vA; varying vec2 vP;
      void main(){ float sp=mix(1.5+aS.w*.5,.10+aS.w*.06,uSnowy); vec3 p; float f=fract(aS.y-uTime*sp*.62); vec2 dr=vec2(uWind*.5+.05,uWind*.2)*(1.-f)*mix(.35,.8,uSnowy); vec2 sw=vec2(sin(uTime*1.3+aS.w*40.),cos(uTime*1.1+aS.x*40.))*.02*uSnowy; vec2 b=fract(aS.xz+dr+sw-uC.xz/uBox); p.xz=uC.xz+(b-.5)*uBox; p.y=uC.y+(f-.12)*uBox*.62; float w=uBox*mix(.00055,.00125,uSnowy)*(.7+.6*aS.w), l=uBox*mix(.026,.0025,uSnowy); vec4 mv=viewMatrix*vec4(p,1.); float zk=clamp(-mv.z/(uBox*.62),.12,1.6); w*=zk; l*=zk; vec3 up=mat3(viewMatrix)*normalize(vec3(-uWind*.35,1.,-uWind*.14)); vec3 rt=normalize(cross(up,vec3(0.,0.,1.))); if(uSnowy>.5){ up=vec3(0.,1.,0.); rt=vec3(1.,0.,0.); } mv.xyz+=rt*position.x*w+up*(position.y-.5)*l; vA=smoothstep(0.,.08,f)*(1.-smoothstep(.8,1.,f)); vP=vec2(position.x,position.y*2.-1.); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'uniform float uSnowy,uA,uNight; varying float vA; varying vec2 vP; void main(){ float a=uSnowy>.5?.85*(1.-smoothstep(.25,1.,length(vP))):.62*(1.-abs(vP.y)); gl_FragColor=vec4(mix(vec3(.80,.88,.96),vec3(1.),uSnowy)*(1.-uNight*.45),a*vA*uA); }' })); this.rain.frustumCulled = false; this.rain.renderOrder = 12; this.rain.visible = false; this.scene.add(live(this.rain));
  }
  /** The table and its shadow follow the land. */
  setBounds(b) { const w = b.x1 - b.x0, h = b.y1 - b.y0, n = this.size = Math.max(w, h), u = this.base.material.uniforms; this.mid = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; this.from = [b.x0, b.y0]; u.uK.value = [w / 2, h / 2]; u.uH.value = n * 3; this.base.scale.setScalar(n * 6 / this.side0); this.base.position.set(this.mid[0], -1.72, this.mid[1]); this.base.updateMatrix(); this.base.updateMatrixWorld(true); }
  update(dt, cam, rig, weather, calm) {
    const U = this.U, o = this.out, h = (this.hour % 24 + 24) % 24; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++; const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h), lamp = lamplight(a.night + (b.night - a.night) * t, this.work || 0), L = k => (a[k] + (b[k] - a[k]) * t) * (1 - lamp) + DAY[k] * lamp;
    for (const k of ['sun', 'sky', 'gr', 'top', 'hor', 'low']) o[k].copy(a[k]).lerp(b[k], t).lerp(DAY[k], lamp);
    const w = this.wx, ty = weather?.type || 'clear', e = 1 - Math.exp(-dt * .9), tgt = { cloud: { clear: .12, cloudy: .75, rain: .9, storm: 1, snow: .85, fog: .55, wind: .4, heat: .02 }[ty] ?? .2, rain: ty === 'rain' ? .65 : ty === 'storm' ? 1 : 0, snow: ty === 'snow' ? 1 : 0, fog: ty === 'fog' ? 1 : ty === 'storm' ? .35 : ty === 'rain' || ty === 'snow' ? .25 : 0, wind: weather?.wind ?? .3 }; for (const k in w) w[k] += (tgt[k] - w[k]) * e;
    const night = L('night'), ov = w.cloud; this.night = night; U.uNight.value = night; const grey = _c.setRGB(.55, .60, .66).multiplyScalar(1 - night * .82);
    o.top.lerp(grey, ov * .55); o.hor.lerp(grey, ov * .42); o.low.lerp(grey, ov * .35); o.sky.lerp(_d.setRGB(.70, .75, .82), ov * .3);
    // sun path; at night the same light plays the moon. Never too low so shadows stay readable.
    const day = h > 5.6 && h < 19.9, f = day ? (h - 5.6) / 14.3 : ((h - 19.9 + 24) % 24) / 9.7, az = -1.15 + f * 2.5, el = .40 + Math.sin(Math.PI * f) * (day ? .54 + .13 * (this.warmth || 0) : .5); const ce = Math.cos(el); this.dir.set(-Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce * .75 + .18).normalize();
    // the year has its own light: white and strong in July, low and honey-coloured in autumn, pale in January. `warmth` runs from -1 (mid winter) to 1 (mid summer).
    const W = this.warmth || 0, lum = 1 - night, au = (this.autumn || 0) * lum; this.sun.color.copy(o.sun); this.sun.color.r *= 1 + .03 * W * lum + .04 * au; this.sun.color.g *= 1 - .03 * au; this.sun.color.b *= 1 - .07 * W * lum - .16 * au; this.sun.intensity = L('si') * (1 - ov * .52) * (1 + .08 * W * lum); this.hemi.color.copy(o.sky); this.hemi.groundColor.copy(o.gr); this.hemi.intensity = L('hi') * (1 + ov * .14);
    U.uSun.value.copy(this.dir); U.uSunCol.value.copy(o.sun).multiplyScalar(this.sun.intensity * .33); U.uSky.value.copy(o.top).lerp(o.sky, .3).multiplyScalar(1 - night * .2); U.uHorizon.value.copy(o.hor); U.uWind.value = calm ? .15 : .2 + w.wind * .9; U.uCloudAmt.value = (.10 + .32 * Math.min(1, ov * 1.6)) * (1 - night * .6) * (1 - .4 * w.rain); U.uCloud.value.x += dt * .0011 * (.5 + w.wind * 2); U.uCloud.value.y += dt * .0004; U.uWet.value += ((w.rain > .3 ? 1 : 0) - U.uWet.value) * (1 - Math.exp(-dt * .25)); const lit = h > 17 && h < 22.5 ? .74 : h >= 22.5 || h < 1 ? .46 : h < 5 ? .20 : .5; U.uLit.value += (lit - U.uLit.value) * Math.min(1, dt * .4);
    // lightning
    this.bolt = false; if (w.rain > .85) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = 3 + Math.random() * 7; this.flash = calm ? .25 : 1; this.bolt = true; } } this.flash *= Math.exp(-dt * 5); U.uFlash.value = this.flash * (.55 + .45 * Math.sin(U.uTime.value * 60)) * .8;
    const D = rig.dist; this.scene.fog.color.copy(o.hor).lerp(grey, .25); this.scene.fog.near = D * (1.35 - w.fog * 1.05); this.scene.fog.far = D * (6.5 - w.fog * 3.9) + 40 * (1 - w.fog);
    this.back.material.uniforms.uIP.value = cam.projectionMatrixInverse; this.back.material.uniforms.uCW.value = cam.matrixWorld;
    // clouds only from afar, always translucent so they never hide the town
    const vis = Math.max(0, Math.min(1, (D - 52) / 40)) * (.40 + .34 * ov), C = this.cloudU; C.uA.value = vis; this.clouds.visible = vis > .02 && U.uUnder.value < .5 && U.uOver.value < .5;
    if (this.clouds.visible) {
      C.uLight.value.copy(o.sun).lerp(_d.setRGB(1, 1, 1), .72).multiplyScalar((1 - night * .90) * (1 - ov * .18)); C.uShade.value.copy(o.sky).lerp(o.hor, .5).lerp(grey, ov * .5).multiplyScalar(.92 - night * .66); const n = Math.min(this.size, SPAN), wide = this.size > SPAN, k = .6 + n / 150, A = this.pA.array, B = this.pB.array;
      for (const q of this.cl) { q.x += dt * .0016 * (.6 + w.wind * 2); if (q.x > 1.4) q.x = -.4; q.ed = Math.min(1, Math.min(q.x + .4, 1.4 - q.x) * 6) * (.55 + .6 * ov) * q.s * k; q.c = Math.cos(q.r); q.n = Math.sin(q.r); }
      for (const q of this.cl) { q.X = this.from[0] + q.x * n; q.Z = this.from[1] + q.z * n; if (wide) { const L = 1.8 * n, u = q.X - rig.tx, v = q.Z - rig.tz; q.X -= Math.round(u / L) * L; q.Z -= Math.round(v / L) * L; q.ed *= Math.max(0, Math.min(1, (L / 2 - Math.max(Math.abs(q.X - rig.tx), Math.abs(q.Z - rig.tz))) / n * 6)); } } /* over a wide land the same few clouds follow the look, each fading before it changes side */
      this.puffs.forEach((p, i) => { const q = this.cl[p.c], e = q.ed; A[i * 4] = q.X + (p.x * q.c + p.z * q.n) * e; A[i * 4 + 1] = q.y + n * .02 + p.y * e; A[i * 4 + 2] = q.Z + (p.z * q.c - p.x * q.n) * e; A[i * 4 + 3] = p.s * e; B[i * 2] = p.seed; B[i * 2 + 1] = p.y; }); this.pA.needsUpdate = this.pB.needsUpdate = true;
    }
    const pr = Math.max(w.rain, w.snow); this.rain.visible = pr > .04 && U.uUnder.value < .5 && U.uOver.value < .5; if (this.rain.visible) { const R = this.rainU; R.uC.value.set(rig.tx, rig.ty, rig.tz); R.uBox.value = Math.min(110, D * 1.5 + 6); R.uSnowy.value = w.snow > w.rain ? 1 : 0; R.uA.value = pr; this.rain.geometry.instanceCount = this.rainMax * pr * (this.density ?? 1) | 0; }
  }
  // keeps the shadow box tight around what is visible, snapped to texels to avoid shimmer. It moves and grows in steps, with a margin that covers them:
  // a camera on its way then draws the shadows of the town now and then, not in every frame
  fitShadow(rig, res) {
    const R = Math.min(this.size * .74, Math.pow(STEP, Math.ceil(Math.log((rig.dist * .72 + 5) * 1.07) / Math.log(STEP)))), c = this.sun.shadow.camera; if (c.right !== R) { c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; this.away = Math.max(110, R * 1.16); c.far = this.away * 2 + 20; this.sun.shadow.bias = -.0006 * 240 / c.far; c.updateProjectionMatrix(); }
    const k = Math.min(1, R / (this.size * .74)), cx = rig.tx * (1 - 0) + 0, q = 2 * R / res * (res >> 4); /* a sixteenth of the box, whole texels */ _v.set(cx, rig.ty * .5, rig.tz); if (k >= 1) _v.set(this.mid[0], 1, this.mid[1]); _v.x = Math.round(_v.x / q) * q; _v.z = Math.round(_v.z / q) * q; _v.y = Math.round(_v.y / q) * q; this.sun.target.position.copy(_v); this.sun.position.copy(_v).addScaledVector(this.dir, this.away); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld(); return `${_v.x.toFixed(2)},${_v.z.toFixed(2)},${R.toFixed(2)},${this.dir.x.toFixed(2)},${this.dir.z.toFixed(2)}`;
  }
  /** Remembers the box of the shadows drawn now. */
  drawn(rig) { this.box = [rig.tx, rig.tz, this.sun.shadow.camera.right]; }
  /** After a leap the kept shadows lie somewhere else, or are far too coarse: they cannot wait for the next round. */
  lost(rig) { const b = this.box; return !b || Math.hypot(rig.tx - b[0], rig.tz - b[1]) + rig.dist * .5 > b[2] || b[2] > (rig.dist * .72 + 5) * 2.2; }
  dispose() { for (const m of [this.back, this.base, this.clouds, this.rain]) { m.geometry.dispose(); m.material.dispose(); m.removeFromParent(); } this.sun.shadow.map?.dispose(); this.sun.removeFromParent(); this.sun.target.removeFromParent(); this.hemi.removeFromParent(); }
}
const _c = new Color(), _d = new Color(), _v = new Vector3();
