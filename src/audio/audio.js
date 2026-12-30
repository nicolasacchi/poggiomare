// All sound is synthesised with WebAudio. Music is an original generative piece: slow modal harmony,
// plucked strings and a soft reed, composed bar by bar from the city's mood, season of the day and tension.
const mtof = m => 440 * 2 ** ((m - 69) / 12);
export const MODES = {
  bright: [0, 2, 4, 6, 7, 9, 11], warm: [0, 2, 4, 5, 7, 9, 10], calm: [0, 2, 3, 5, 7, 9, 10], tense: [0, 1, 3, 5, 7, 8, 10],
};
/** Pure: maps the city state to musical parameters (tested in Node). */
export function moodOf({ approval = 60, funds = 0, disasters = 0, hour = 12, population = 0 } = {}) {
  const night = hour < 6 || hour >= 20, tension = Math.min(1, (disasters ? 0.75 : 0) + (funds < 0 ? 0.3 : 0) + Math.max(0, 40 - approval) / 80);
  const mode = tension > 0.55 ? 'tense' : night ? 'calm' : approval > 68 ? 'bright' : 'warm';
  return { mode, tension, night, bpm: Math.round((night ? 62 : 76) + Math.min(14, Math.log10(population + 1) * 2.4) + tension * 16), density: Math.min(0.85, (night ? 0.32 : 0.5) + Math.log10(population + 1) * 0.045), root: night ? 50 : 52 };
}
// Eight bars make a phrase: two bars state an idea, two answer it on other chords, two wander off, two bring it home.
const RECALL = [null, null, 0, 1, null, null, 0, 1];
/** Keys visited one after the other, in semitones from home: near ones, so that each move sounds like a change of light. */
const KEYS = [0, 5, 0, -2, 3, 0, 7, -4];
export const SECTION = 24;
/** Pure: what the ensemble does in a given bar: key, accompaniment, lead voice, breathing space. */
export function arrange(bar) { const sec = Math.floor(bar / SECTION), phrase = Math.floor(bar / 8), at = bar % SECTION; return { key: KEYS[sec % KEYS.length], figure: phrase % 4, lead: ['string', 'reed', 'string', 'both', 'reed'][phrase % 5], rest: at > 19 }; }
const FIGURES = [[[1, 0], [3, 1], [5, 2], [7, 1]], [[0, 1], [2, 2], [3, 0], [6, 2]], [[2, 0], [2, 1], [2, 2], [6, 1], [6, 2]], [[1, 2], [2, 1], [5, 1], [6, 0]]];
/** Pure: compose one 8-step bar. rnd() in [0,1). Returns {bass, fifth, chord[], notes[{step,midi,len,vel}], next, last, ideas}; feed next, last and ideas back in. */
export function composeBar(mood, st, rnd) {
  const sc = MODES[mood.mode], deg = d => mood.root + 12 * Math.floor(d / 7) + sc[((d % 7) + 7) % 7];
  const paths = { 0: [3, 5, 1, 4], 1: [4, 6, 3], 3: [0, 4, 1], 4: [0, 5, 3], 5: [3, 1, 4], 6: [0, 5], 2: [5, 3] };
  const chord = st.bar % 8 === 0 ? 0 : st.bar % 8 === 7 ? 4 : st.next ?? 0, opts = paths[chord];
  const tones = [0, 2, 4, 6].map(k => chord + k), notes = [], pos = st.bar % 8, ideas = st.ideas || [], near = c => tones.map(t => t + 7).reduce((a, b) => (Math.abs(b - c) < Math.abs(a - c) ? b : a)); let cur = st.last ?? chord + 9;
  const out = () => ({ bass: deg(chord) - 12, fifth: deg(chord + 4) - 12, chord: tones.map(deg), notes, next: opts[Math.floor(rnd() * opts.length)], last: cur, ideas });
  const old = ideas[RECALL[pos]]; if (old?.length) { // same rhythm and curve, seated on the chord of the moment
    const base = near(cur); for (const q of old) { let d = q.strong ? near(base + q.rise) : base + q.rise; if (d > 17) d -= 7; if (d < 6) d += 7; notes.push({ step: q.step, midi: deg(d), len: q.len, vel: q.strong ? 0.9 : 0.55 + rnd() * 0.25 }); cur = d; }
    if (pos === 7) { cur = near(cur); notes.at(-1).midi = deg(cur); notes.at(-1).len = 2; } return out();
  }
  const idea = [], from = cur; for (let i = 0; i < 8; i++) {
    const strong = i % 4 === 0, p = strong ? mood.density + 0.25 : i % 2 ? mood.density * 0.55 : mood.density; if (rnd() > p) continue;
    if (strong) { cur = near(cur); }
    else cur += [-2, -1, -1, 1, 1, 2][Math.floor(rnd() * 6)];
    if (cur > 17) cur -= 3; if (cur < 6) cur += 3;
    idea.push({ step: i, rise: cur - from, len: strong ? 2 : 1, strong }); notes.push({ step: i, midi: deg(cur), len: strong ? 2 : 1, vel: strong ? 0.9 : 0.55 + rnd() * 0.25 });
  }
  if (pos < 2) ideas[pos] = idea; return out();
}
export class AudioEngine {
  constructor(settings) { this.set = settings; this.ctx = null; this.mood = moodOf(); this.comp = { bar: 0 }; this.lastPlay = {}; this.hour = 12; this.env = { city: 0, sea: 0.4, rain: 0, wind: 0.2, alarm: 0 }; }
  /** Must be called from a user gesture. */
  start() {
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !document.hidden) this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'balanced' }); const g = v => { const n = c.createGain(); n.gain.value = v; return n; };
    this.master = g(0); const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; this.master.connect(comp).connect(c.destination);
    this.bus = { music: g(0), sfx: g(0), amb: g(0) }; for (const k in this.bus) this.bus[k].connect(this.master);
    // procedural room: decaying noise impulse
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const wet = g(0.35); this.verb.connect(wet).connect(this.bus.music);
    const nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), nd = nb.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); nd[i] = b * 6; } this.noise = nb;
    this.layers = { sea: this.noiseLayer(420, 'lowpass', 0.11, 0.5), city: this.noiseLayer(190, 'lowpass', 0.05, 0.15), rain: this.noiseLayer(3200, 'highpass', 0.4, 0.05), wind: this.noiseLayer(620, 'bandpass', 0.07, 0.7) };
    this.apply(); this.nextBar = c.currentTime + 0.4; this.timer = setInterval(() => this.tick(), 250);
    document.addEventListener('visibilitychange', () => (document.hidden ? c.suspend() : c.resume()).catch(() => {}));
  }
  noiseLayer(freq, type, lfoHz, depth) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), swell = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    src.buffer = this.noise; src.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = 0; swell.gain.value = 1 - depth / 2; lfo.frequency.value = lfoHz; lg.gain.value = depth / 2;
    lfo.connect(lg).connect(swell.gain); src.connect(f).connect(swell).connect(g).connect(this.bus.amb); src.start(); lfo.start(); return g;
  }
  apply() {
    if (!this.ctx) return; const t = this.ctx.currentTime, s = this.set, r = (p, v) => p.gain.setTargetAtTime(v, t, 0.15);
    r(this.master, s.muted ? 0 : s.master); r(this.bus.music, s.music * 0.75); r(this.bus.sfx, s.sfx); r(this.bus.amb, s.ambience * 0.8);
  }
  /** Follow the city: called about once a second. */
  follow(state, hour) {
    this.hour = hour ?? this.hour; if (!state) return;
    this.mood = moodOf({ approval: state.approval, funds: state.funds, disasters: state.disasters?.length, population: state.population, hour: this.hour });
    const w = state.weather || {}, e = this.env; e.city = Math.min(1, Math.log10((state.population || 0) + 1) / 5.2) * (this.mood.night ? 0.45 : 1);
    e.rain = w.type === 'storm' ? 0.9 : w.type === 'rain' ? 0.55 : 0; e.wind = Math.min(1, w.wind || 0.2);
    if (!this.ctx) return; const t = this.ctx.currentTime; for (const [k, v] of [['sea', 0.16], ['city', e.city * 0.3], ['rain', e.rain * 0.05], ['wind', e.wind * 0.12]]) this.layers[k].gain.setTargetAtTime(v, t, 1.5);
    if (Math.random() < 0.16 && !this.mood.tension) this.mood.night ? this.cricket() : hotNoon(w, this.hour) ? this.cicada() : this.bird();
    if (w.type === 'storm' && Math.random() < 0.08) this.play('thunder');
  }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return; if (this.nextBar < c.currentTime) this.nextBar = c.currentTime + 0.1;
    if (this.nextBar - c.currentTime > 0.8 || this.set.muted || !this.set.music) return;
    const m = this.mood, step = 60 / m.bpm / 2, t = this.nextBar, { key, figure, lead, rest } = arrange(this.comp.bar), b = composeBar({ ...m, root: m.root + key }, this.comp, Math.random); this.comp = { bar: this.comp.bar + 1, next: b.next, last: b.last, ideas: b.ideas };
    this.pad(b.chord, t, step * 8.4, rest ? 0.02 : 0.034);
    if (!rest) {
      this.pluck(b.bass, t, 0.3, 1.8); this.pluck(b.fifth, t + step * 4, 0.16, 1.3); if (m.tension > 0.5) for (let i = 0; i < 8; i += 2) this.pluck(b.bass, t + i * step, 0.14, 0.3);
      if (!m.night) for (const [at, k] of FIGURES[figure]) this.pluck(b.chord[k] + 12, t + at * step, 0.075, 0.8);
      for (const n of b.notes) { const at = t + n.step * step + Math.random() * 0.012; if (lead !== 'string') this.reed(n.midi, at, n.len * step * 1.1, n.vel * (lead === 'both' ? 0.03 : 0.05)); if (lead !== 'reed') this.pluck(n.midi, at, n.vel * 0.17, 1.5); }
    }
    this.nextBar += step * 8;
  }
  env1(t, peak, dur, atk = 0.005) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); return g; }
  osc(type, f, t, dur, dest, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o; }
  pluck(midi, t, vel, dur) { const f = mtof(midi), g = this.env1(t, vel, dur), lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 7), t); lp.frequency.exponentialRampToValueAtTime(f * 1.4, t + dur * 0.5); lp.connect(g); g.connect(this.bus.music); g.connect(this.verb); this.osc('triangle', f, t, dur, lp); this.osc('sawtooth', f, t, dur * 0.5, lp, 4); }
  pad(ns, t, dur, vel) { const lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 900 - this.mood.tension * 300; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur); lp.connect(g); g.connect(this.verb); g.connect(this.bus.music); for (const n of ns) { this.osc('sawtooth', mtof(n), t, dur, lp, -6); this.osc('triangle', mtof(n), t, dur, lp, 6); } }
  reed(midi, t, dur, vel) { const f = mtof(midi), g = this.ctx.createGain(), bp = this.ctx.createBiquadFilter(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.06); g.gain.setValueAtTime(vel, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur + 0.08); bp.type = 'lowpass'; bp.frequency.value = f * 3.5; bp.connect(g); g.connect(this.bus.music); g.connect(this.verb); const o = this.osc('square', f, t, dur + 0.1, bp), v = this.ctx.createOscillator(), vg = this.ctx.createGain(); v.frequency.value = 5; vg.gain.value = 7; v.connect(vg).connect(o.detune); v.start(t); v.stop(t + dur + 0.2); }
  bird() { const t = this.ctx.currentTime + Math.random(), base = 2300 + Math.random() * 1500; for (let i = 0; i < 2 + Math.random() * 4; i++) { const g = this.env1(t + i * 0.13, 0.018, 0.1); g.connect(this.bus.amb); const o = this.osc('sine', base, t + i * 0.13, 0.1, g); o.frequency.exponentialRampToValueAtTime(base * (0.75 + Math.random() * 0.6), t + i * 0.13 + 0.09); } }
  cricket() { const t = this.ctx.currentTime + Math.random(); for (let i = 0; i < 6; i++) { const g = this.env1(t + i * 0.055, 0.008, 0.04); g.connect(this.bus.amb); this.osc('sine', 4300, t + i * 0.055, 0.04, g); } }
  /** Summer noon: a dry rattle that swells and stops. */
  cicada(vel = 0.012, bus = 'amb') { const t = this.ctx.currentTime + 0.02, n = 34; for (let i = 0; i < n; i++) { const at = t + i * 0.045, g = this.env1(at, vel * Math.sin((i + 1) / (n + 1) * Math.PI), 0.038); g.connect(this.bus[bus]); this.osc('triangle', 4700 + (i % 3) * 160, at, 0.036, g); } }
  burst(t, dur, freq, vel, type = 'lowpass', q = 0.8) { const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.env1(t, vel, dur); src.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; src.connect(f).connect(g).connect(this.bus.sfx); src.start(t, Math.random() * 2, dur + 0.05); return f; }
  tone(f, t, dur, vel, type = 'sine', to) { const g = this.env1(t, vel, dur); g.connect(this.bus.sfx); const o = this.osc(type, f, t, dur, g); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); }
  play(name) {
    const c = this.ctx; if (!c || c.state !== 'running' || this.set.muted || !this.set.sfx) return;
    const t = c.currentTime; if (t - (this.lastPlay[name] ?? -1) < 0.05) return; this.lastPlay[name] = t;
    const T = (...a) => this.tone(...a), N = (...a) => this.burst(...a);
    switch (name) {
      case 'tap': T(620, t, 0.05, 0.1, 'triangle', 480); break;
      case 'paper': N(t, 0.16, 2600, 0.14, 'bandpass', 0.7); N(t + 0.07, 0.1, 4200, 0.07, 'bandpass'); break;
      case 'build': N(t, 0.09, 700, 0.5); T(150, t, 0.13, 0.35, 'sine', 70); T(780, t + 0.05, 0.12, 0.07, 'triangle'); break;
      case 'road': N(t, 0.22, 520, 0.4); T(105, t, 0.2, 0.25, 'sine', 60); break;
      case 'zone': T(392, t, 0.12, 0.1, 'triangle'); T(523, t + 0.06, 0.14, 0.1, 'triangle'); break;
      case 'wire': T(1200, t, 0.09, 0.06, 'square', 640); T(1500, t + 0.05, 0.07, 0.04, 'square', 900); break;
      case 'water': for (let i = 0; i < 4; i++) T(420 + Math.random() * 500, t + i * 0.05, 0.08, 0.1, 'sine', 900 + Math.random() * 300); break;
      case 'tree': N(t, 0.2, 3400, 0.16, 'bandpass'); N(t + 0.08, 0.2, 2400, 0.12, 'bandpass'); break;
      case 'terrain': N(t, 0.35, 260, 0.55); break;
      case 'demolish': N(t, 0.5, 900, 0.65).frequency.exponentialRampToValueAtTime(110, t + 0.45); T(82, t, 0.35, 0.4, 'sine', 38); break;
      case 'error': T(196, t, 0.13, 0.16, 'triangle'); T(165, t + 0.1, 0.18, 0.16, 'triangle'); break;
      case 'undo': T(520, t, 0.08, 0.1, 'triangle', 380); T(390, t + 0.07, 0.1, 0.1, 'triangle', 290); break;
      case 'coin': T(1180, t, 0.1, 0.09); T(1570, t + 0.07, 0.25, 0.09); break;
      case 'good': [523, 659, 784].forEach((f, i) => T(f, t + i * 0.09, 0.35, 0.11, 'triangle')); break;
      case 'bad': [330, 311, 247].forEach((f, i) => T(f, t + i * 0.12, 0.35, 0.12, 'triangle')); break;
      case 'fanfare': [392, 523, 587, 784, 1047].forEach((f, i) => { T(f, t + i * 0.12, 0.6, 0.12, 'triangle'); T(f / 2, t + i * 0.12, 0.6, 0.07, 'sawtooth'); }); break;
      case 'lode': [587, 740, 880, 1175].forEach((f, i) => { T(f, t + i * 0.16, 0.9, 0.1); T(f * 2.01, t + i * 0.16, 0.5, 0.03); }); break; // small hand bells
      case 'hammer': for (let i = 0; i < 3; i++) { T(1250 - i * 90, t + i * 0.2, 0.09, 0.12, 'triangle', 700); N(t + i * 0.2, 0.05, 3000, 0.2, 'bandpass'); } T(523, t + 0.65, 0.4, 0.1, 'triangle'); T(784, t + 0.75, 0.5, 0.1, 'triangle'); break;
      case 'opera': [294, 440, 587, 740, 880].forEach((f, i) => { T(f, t + i * 0.18, 1.6 - i * 0.15, 0.1, 'triangle'); T(f * 1.5, t + i * 0.18 + 0.05, 1.1, 0.04); }); N(t + 0.9, 1.2, 1800, 0.12, 'bandpass'); break;
      case 'horn': T(116, t, 1.5, 0.3, 'sawtooth', 112); T(147, t + 0.03, 1.4, 0.2, 'sawtooth', 143); break;
      case 'gust': N(t, 2.4, 620, 0.5, 'bandpass', 1.4).frequency.linearRampToValueAtTime(1300, t + 1.2); break;
      case 'bell': [880, 1320, 1864, 2637].forEach((f, i) => T(f, t, 1.6 - i * 0.3, 0.08 / (i + 1))); break;
      case 'alarm': for (let i = 0; i < 3; i++) { T(440, t + i * 0.5, 0.26, 0.26, 'sawtooth', 660); T(660, t + i * 0.5 + 0.25, 0.25, 0.26, 'sawtooth', 440); } break;
      case 'boom': N(t, 1.6, 420, 1).frequency.exponentialRampToValueAtTime(50, t + 1.4); T(58, t, 1.2, 0.6, 'sine', 26); break;
      case 'thunder': N(t, 2.2, 260, 0.5).frequency.exponentialRampToValueAtTime(60, t + 2); break;
      // the contemporary city
      case 'spark': T(330, t, 0.5, 0.08, 'triangle', 990); T(1320, t + 0.42, 0.3, 0.07); T(1980, t + 0.5, 0.35, 0.04); break; // a plug goes in and the current climbs
      case 'hum': for (const [f, v] of [[98, 0.12], [147.5, 0.07], [295, 0.03]]) T(f, t, 1.3, v, 'sawtooth', f * 1.015); N(t, 1.3, 1500, 0.1, 'bandpass', 2); break; // fans behind a thick door
      case 'link': [784, 1175, 988, 1568].forEach((f, i) => T(f, t + i * 0.075, 0.13, 0.07, i % 2 ? 'sine' : 'triangle')); break; // two ends that find each other
      case 'down': [988, 740, 494].forEach((f, i) => T(f, t + i * 0.16, 0.2, 0.09, 'triangle', f * 0.7)); N(t + 0.5, 0.5, 900, 0.16, 'bandpass', 3); break; // the line drops
      case 'rotor': for (let i = 0; i < 9; i++) T(215 + i * 9, t + i * 0.07, 0.09, 0.07 - Math.abs(i - 4) * 0.011, 'sawtooth', 240 + i * 9); break; // four small rotors pass by
      case 'cicada': this.cicada(0.05, 'sfx'); break;
      case 'shutter': N(t, 0.04, 5000, 0.25, 'highpass'); N(t + 0.09, 0.05, 3800, 0.2, 'highpass'); break;
    }
  }
}
/** Pure: hot enough, and light enough, for cicadas instead of birds. */
export const hotNoon = (w, hour) => (w?.temp ?? 0) >= 29 && hour >= 9 && hour < 20 && !['rain', 'storm'].includes(w.type);
/** What the building of today sounds like when it is placed, and what the events of today sound like. */
const PLACED = { m_battery: 'spark', m_charge: 'spark', m_ebus: 'spark', m_shore: 'spark', pp_offshore: 'gust', m_exchange: 'link', m_mast: 'link', m_control: 'link', m_datacenter: 'hum', m_datasea: 'hum', m_droneport: 'rotor' };
export const MODERN_CUE = { heatwave: 'cicada', attack: 'down', outage: 'down', gridPeak: 'down', computeShort: 'down', noFibre: 'down', ev: 'spark', remote: 'link', datacenter: 'hum', carbon: 'coin' };
// vita B: sound of an evening of vote
/** what: 'area' a polling station that closes, a knock and a low bell; 'held' who governs stays; 'won' somebody else has won: neither is a defeat to the ear. */
AudioEngine.prototype.ballot = function (what) {
  const c = this.ctx; if (!c || c.state !== 'running' || this.set.muted || !this.set.sfx) return; const t = c.currentTime, T = (...a) => this.tone(...a);
  if (what === 'area') { this.burst(t, 0.05, 900, 0.3, 'bandpass', 1.2); T(440, t + 0.05, 0.9, 0.06); T(1108, t + 0.05, 0.5, 0.025); return; } for (const [f, at] of what === 'held' ? [[392, 0], [494, 0.18], [587, 0.36], [784, 0.62], [988, 0.62]] : [[440, 0], [523, 0.2], [659, 0.4], [587, 0.7], [880, 1]]) { T(f, t + at, 1.5, 0.09, 'triangle'); T(f * 2.01, t + at, 0.8, 0.025); }
};

// vita D: sounds of the street and music of the film: src/audio/street.js and what it needs from here

export function soundForTool(t) {
  if (!t) return 'tap'; if (PLACED[t.building]) return PLACED[t.building]; if (t.group === 'zone') return 'zone'; if (t.group === 'bulldoze') return 'demolish'; if (t.id === 'tree') return 'tree'; if (t.id === 'water' || t.id === 'pipe') return 'water';
  if (t.group === 'terrain') return 'terrain'; if (t.id === 'wire') return 'wire'; return t.mode === 'line' ? 'road' : 'build';
}
