// Sun, sky, day cycle, backdrop, clouds, rain and snow.
import { DirectionalLight, HemisphereLight, Color, Vector3, Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, Fog, InstancedBufferGeometry, InstancedBufferAttribute, InstancedMesh, Object3D, PlaneGeometry, MeshLambertMaterial, DoubleSide } from 'three';
import { Builder } from './builder.js';

const K = (h, sun, si, sky, gr, hi, top, hor, low, night) => ({ h, sun: new Color(sun), si, sky: new Color(sky), gr: new Color(gr), hi, top: new Color(top), hor: new Color(hor), low: new Color(low), night });
const KEYS = [
  K(0, 0xa9bbe0, .62, 0x5c6c9c, 0x2c3044, .95, 0x0e1836, 0x24345f, 0x1b2748, 1), K(4.8, 0xa9bbe0, .6, 0x5c6c9c, 0x2c3044, .95, 0x121d40, 0x33406c, 0x202c50, 1), K(6.0, 0xffa070, 1.5, 0x9aa0cc, 0x6a5b58, 1.2, 0x5a7ab2, 0xf3b99a, 0xb0a0a8, .55),
  K(7.4, 0xffd09a, 2.6, 0xb9d2ea, 0x9a8468, 1.35, 0x7fb4dc, 0xf6e2c4, 0xd8d3c6, .04), K(10, 0xfff0d2, 3.25, 0xc4dcf0, 0xa88f6c, 1.40, 0x74b4e0, 0xe9efe6, 0xd9dfd6, 0), K(15, 0xffeccb, 3.25, 0xc4dcf0, 0xa88f6c, 1.40, 0x74b4e0, 0xeef0e2, 0xdcdfd2, 0),
  K(17.8, 0xffc27c, 2.8, 0xc9c8dc, 0xa07c60, 1.30, 0x7da3cf, 0xfbd6a4, 0xdccbb4, .05), K(19.3, 0xffa87c, 1.45, 0xa8a4cc, 0x6c6068, 1.3, 0x4f5f9f, 0xf49a78, 0xa08a98, .60), K(20.6, 0xa9bbe0, .66, 0x64709e, 0x322f46, 1.0, 0x182450, 0x4a4a7a, 0x2a3358, 1), K(24, 0xa9bbe0, .62, 0x5c6c9c, 0x2c3044, .95, 0x0e1836, 0x24345f, 0x1b2748, 1),
];
export class Sky {
  constructor(scene, U, size) {
    this.scene = scene; this.U = U; this.size = size; this.hour = 10; this.wx = { cloud: .2, rain: 0, snow: 0, fog: 0, wind: .3 }; this.flash = 0; this.nextBolt = 4; this.out = { sun: new Color(), sky: new Color(), gr: new Color(), top: new Color(), hor: new Color(), low: new Color() };
    this.sun = new DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .035; this.sun.shadow.radius = 2.2; scene.add(this.sun, this.sun.target);
    this.hemi = new HemisphereLight(0xffffff, 0x888888, 1.3); scene.add(this.hemi); scene.fog = new Fog(0xffffff, 1000, 2000); this.dir = new Vector3(.5, .8, .3); this.stormDark = 0;
    // backdrop: view-ray gradient with haze banks and stars
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.back = new Mesh(g, new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, uTop: { value: this.out.top }, uHor: { value: this.out.hor }, uLow: { value: this.out.low }, uIP: { value: null }, uCW: { value: null }, uUnd: U.uUnder },
      vertexShader: 'varying vec3 vR; uniform mat4 uIP,uCW; void main(){ vec4 p=uIP*vec4(position.xy,1.,1.); vR=mat3(uCW)*(p.xyz/p.w); gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec3 vR; uniform vec3 uTop,uHor,uLow; uniform float uNight,uTime,uFlash,uUnd; uniform sampler2D tNoise;
        void main(){ vec3 r=normalize(vR); float y=r.y; vec3 c=mix(uHor,uTop,smoothstep(0.,.55,y)); vec2 q=r.xz/(.35+abs(y)); float n=texture2D(tNoise,q*.10+uTime*.0012).r, m=texture2D(tNoise,q*.27-uTime*.0016).g;
        if(y<.0){ vec3 l=mix(uHor,uLow,smoothstep(0.,-.45,y)); l*=.93+.15*smoothstep(.35,.7,n*.7+m*.3); c=l; }
        if(y>0.&&uNight>.2){ vec2 s=r.xz/(1.+y)*90.; vec2 i=floor(s); float h=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5); float d=length(fract(s)-.5); c+=vec3(.9,.92,1.)*step(.975,h)*(1.-smoothstep(.05,.18,d))*uNight*(.6+.4*sin(uTime*2.+h*90.)); }
        c=mix(c,vec3(.055,.042,.038),uUnd); gl_FragColor=vec4(c*(1.+uFlash*.6),1.); #include <colorspace_fragment>
        }`.replace('; #include', ';\n#include') })); this.back.frustumCulled = false; this.back.renderOrder = -100; scene.add(this.back);
    // soft contact shadow under the model
    const s = size * 2.2; this.base = new Mesh(new PlaneGeometry(s, s), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uN: U.uNight, uK: { value: size / s } }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uN,uK; void main(){ vec2 q=max(abs(v)-uK,0.); float d=length(q)/(1.-uK); float a=.30*pow(max(1.-d*1.9,0.),2.2); gl_FragColor=vec4(vec3(.10,.09,.12)*(1.-uN*.6),a); }' }));
    this.base.rotation.x = -Math.PI / 2; this.base.position.set(size / 2 + 1, -1.72, size / 2 + 1); this.base.renderOrder = -50; scene.add(this.base);
    this.buildClouds(); this.buildRain();
  }
  buildClouds() {
    const b = new Builder(true); for (const [x, y, z, r, h] of [[0, 0, 0, 1.5, 1.1], [1.25, .05, .25, 1.05, .8], [-1.3, .02, .1, 1.0, .75], [.35, .35, -.5, 1.05, .95], [-.55, .28, .6, .95, .8], [2.05, 0, -.1, .6, .45], [-2.1, .0, -.2, .6, .42]]) b.blob(x, y, z, r, h, 10, 0xffffff, { rings: 5 });
    const g = b.geometry(); this.cloudMat = new MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false, emissive: 0x000000 }); this.cloudMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float cr=clamp(normal.z,0.,1.); diffuseColor.a*=cr*cr*cr;\n#include <opaque_fragment>'); }; this.nCloud = 14; this.clouds = new InstancedMesh(g, this.cloudMat, this.nCloud); this.clouds.frustumCulled = false; this.clouds.renderOrder = 9; this.scene.add(this.clouds);
    this.cl = Array.from({ length: this.nCloud }, (_, i) => ({ x: (i * .7549 % 1) * 1.6 - .3, z: (i * .5698 % 1) * 1.5 - .25, s: 1.3 + (i * 7 % 5) * .42, y: 12 + (i * 3 % 4) * 1.5, r: i * 1.9 })); this.o = new Object3D();
  }
  buildRain() {
    const N = 2600, g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(N * 4); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < a.length; i++) a[i] = r(); g.setAttribute('aS', new InstancedBufferAttribute(a, 4)); g.instanceCount = 0; this.rainMax = N;
    this.rainU = { uC: { value: new Vector3() }, uBox: { value: 30 }, uSnowy: { value: 0 }, uA: { value: 0 } };
    this.rain = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: this.U.uTime, uWind: this.U.uWind, uNight: this.U.uNight, ...this.rainU }, vertexShader: `attribute vec4 aS; uniform vec3 uC; uniform float uBox,uTime,uSnowy,uWind; varying float vA; varying vec2 vP;
      void main(){ float sp=mix(1.5+aS.w*.5,.10+aS.w*.06,uSnowy); vec3 p; float f=fract(aS.y-uTime*sp*.62); vec2 dr=vec2(uWind*.5+.05,uWind*.2)*(1.-f)*mix(.35,.8,uSnowy); vec2 sw=vec2(sin(uTime*1.3+aS.w*40.),cos(uTime*1.1+aS.x*40.))*.02*uSnowy; vec2 b=fract(aS.xz+dr+sw-uC.xz/uBox); p.xz=uC.xz+(b-.5)*uBox; p.y=uC.y+(f-.12)*uBox*.62; float w=uBox*mix(.00055,.0026,uSnowy)*(.7+.6*aS.w), l=uBox*mix(.026,.0052,uSnowy); vec4 mv=viewMatrix*vec4(p,1.); float zk=clamp(-mv.z/(uBox*.62),.12,1.6); w*=zk; l*=zk; vec3 up=mat3(viewMatrix)*normalize(vec3(-uWind*.35,1.,-uWind*.14)); vec3 rt=normalize(cross(up,vec3(0.,0.,1.))); if(uSnowy>.5){ up=vec3(0.,1.,0.); rt=vec3(1.,0.,0.); } mv.xyz+=rt*position.x*w+up*(position.y-.5)*l; vA=smoothstep(0.,.08,f)*(1.-smoothstep(.8,1.,f)); vP=vec2(position.x,position.y*2.-1.); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'uniform float uSnowy,uA,uNight; varying float vA; varying vec2 vP; void main(){ float a=uSnowy>.5?1.-smoothstep(.5,1.,length(vP)):.42*(1.-abs(vP.y)); gl_FragColor=vec4(mix(vec3(.80,.88,.96),vec3(1.),uSnowy)*(1.-uNight*.45),a*vA*uA); }' })); this.rain.frustumCulled = false; this.rain.renderOrder = 12; this.rain.visible = false; this.scene.add(this.rain);
  }
  setSize(size) { this.size = size; }
  update(dt, cam, rig, weather, calm) {
    const U = this.U, o = this.out, h = (this.hour % 24 + 24) % 24; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++; const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h), L = (x, y) => x + (y - x) * t;
    for (const k of ['sun', 'sky', 'gr', 'top', 'hor', 'low']) o[k].copy(a[k]).lerp(b[k], t);
    const w = this.wx, ty = weather?.type || 'clear', e = 1 - Math.exp(-dt * .9), tgt = { cloud: { clear: .12, cloudy: .75, rain: .9, storm: 1, snow: .85, fog: .55, wind: .4, heat: .02 }[ty] ?? .2, rain: ty === 'rain' ? .65 : ty === 'storm' ? 1 : 0, snow: ty === 'snow' ? 1 : 0, fog: ty === 'fog' ? 1 : ty === 'storm' ? .35 : ty === 'rain' || ty === 'snow' ? .25 : 0, wind: weather?.wind ?? .3 }; for (const k in w) w[k] += (tgt[k] - w[k]) * e;
    const night = L(a.night, b.night), ov = w.cloud; this.night = night; U.uNight.value = night; const grey = _c.setRGB(.55, .60, .66).multiplyScalar(1 - night * .82);
    o.top.lerp(grey, ov * .55); o.hor.lerp(grey, ov * .42); o.low.lerp(grey, ov * .35); o.sky.lerp(_d.setRGB(.70, .75, .82), ov * .3);
    // sun path; at night the same light plays the moon. Never too low so shadows stay readable.
    const day = h > 5.6 && h < 19.9, f = day ? (h - 5.6) / 14.3 : ((h - 19.9 + 24) % 24) / 9.7, az = -1.15 + f * 2.5, el = .40 + Math.sin(Math.PI * f) * (day ? .62 : .5); const ce = Math.cos(el); this.dir.set(-Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce * .75 + .18).normalize();
    this.sun.color.copy(o.sun); this.sun.intensity = L(a.si, b.si) * (1 - ov * .52); this.hemi.color.copy(o.sky); this.hemi.groundColor.copy(o.gr); this.hemi.intensity = L(a.hi, b.hi) * (1 + ov * .14);
    U.uSun.value.copy(this.dir); U.uSunCol.value.copy(o.sun).multiplyScalar(this.sun.intensity * .33); U.uSky.value.copy(o.top).lerp(o.sky, .3).multiplyScalar(1 - night * .2); U.uHorizon.value.copy(o.hor); U.uWind.value = calm ? .15 : .2 + w.wind * .9; U.uCloudAmt.value = (.10 + .32 * Math.min(1, ov * 1.6)) * (1 - night * .6) * (1 - .4 * w.rain); U.uCloud.value.x += dt * .0011 * (.5 + w.wind * 2); U.uCloud.value.y += dt * .0004; U.uWet.value += ((w.rain > .3 ? 1 : 0) - U.uWet.value) * (1 - Math.exp(-dt * .25)); const lit = h > 17 && h < 22.5 ? .74 : h >= 22.5 || h < 1 ? .46 : h < 5 ? .20 : .5; U.uLit.value += (lit - U.uLit.value) * Math.min(1, dt * .4);
    // lightning
    this.bolt = false; if (w.rain > .85) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = 3 + Math.random() * 7; this.flash = calm ? .25 : 1; this.bolt = true; } } this.flash *= Math.exp(-dt * 5); U.uFlash.value = this.flash * (.55 + .45 * Math.sin(U.uTime.value * 60)) * .8;
    const D = rig.dist; this.scene.fog.color.copy(o.hor).lerp(grey, .25); this.scene.fog.near = D * (1.35 - w.fog * 1.05); this.scene.fog.far = D * (6.5 - w.fog * 3.9) + 40 * (1 - w.fog);
    this.back.material.uniforms.uIP.value = cam.projectionMatrixInverse; this.back.material.uniforms.uCW.value = cam.matrixWorld;
    // clouds only from afar, always translucent so they never hide the town
    const vis = Math.max(0, Math.min(1, (D - 34) / 26)) * (.30 + .42 * ov); this.cloudMat.opacity = vis; this.clouds.visible = vis > .02 && U.uUnder.value < .5 && U.uOver.value < .5; this.cloudMat.emissive.setRGB(.30, .32, .36).multiplyScalar((1 - night) * (1 - ov * .3)); if (this.clouds.visible) { const c = this.o, n = this.size; this.cl.forEach((q, i) => { q.x += dt * .0016 * (.6 + w.wind * 2); if (q.x > 1.35) q.x = -.35; const ed = Math.min(1, Math.min(q.x + .35, 1.35 - q.x) * 6); c.position.set(q.x * n, q.y + n * .02, q.z * n); c.rotation.y = q.r; c.scale.setScalar(q.s * ed * (.5 + .7 * ov) * (.6 + n / 160)); c.updateMatrix(); this.clouds.setMatrixAt(i, c.matrix); }); this.clouds.instanceMatrix.needsUpdate = true; }
    const pr = Math.max(w.rain, w.snow); this.rain.visible = pr > .04 && U.uUnder.value < .5 && U.uOver.value < .5; if (this.rain.visible) { const R = this.rainU; R.uC.value.set(rig.tx, rig.ty, rig.tz); R.uBox.value = Math.min(110, D * 1.5 + 6); R.uSnowy.value = w.snow > w.rain ? 1 : 0; R.uA.value = pr; this.rain.geometry.instanceCount = this.rainMax * pr * (this.density ?? 1) | 0; }
  }
  // keeps the shadow box tight around what is visible, snapped to texels to avoid shimmer
  fitShadow(rig, res) {
    const R = Math.min(this.size * .74, rig.dist * .72 + 5), c = this.sun.shadow.camera; if (c.right !== R) { c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 240; c.updateProjectionMatrix(); }
    const k = Math.min(1, R / (this.size * .74)), cx = rig.tx * (1 - 0) + 0, q = 2 * R / res * 4; _v.set(cx, rig.ty * .5, rig.tz); if (k >= 1) _v.set(this.size / 2, 1, this.size / 2); _v.x = Math.round(_v.x / q) * q; _v.z = Math.round(_v.z / q) * q; _v.y = Math.round(_v.y / q) * q; this.sun.target.position.copy(_v); this.sun.position.copy(_v).addScaledVector(this.dir, 110); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld(); return `${_v.x.toFixed(2)},${_v.z.toFixed(2)},${R.toFixed(2)},${this.dir.x.toFixed(2)},${this.dir.z.toFixed(2)}`;
  }
  dispose() { for (const m of [this.back, this.base, this.clouds, this.rain]) { m.geometry.dispose(); m.material.dispose(); m.removeFromParent(); } this.sun.shadow.map?.dispose(); this.sun.removeFromParent(); this.sun.target.removeFromParent(); this.hemi.removeFromParent(); this.clouds.dispose(); }
}
const _c = new Color(), _d = new Color(), _v = new Vector3();
