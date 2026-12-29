// The film as a file (docs/VITA.md, 7): what is written over the pictures, the recording with MediaRecorder and the poster. Everything happens in the page; nothing goes to the server.
import { MONTH_NAMES } from '../../core/constants.js';
import { fmt } from '../dom.js';

export const FORMATS = { wide: { name: 'Orizzontale', ratio: '16:9', w: 16, h: 9 }, square: { name: 'Quadrato', ratio: '1:1', w: 1, h: 1 }, tall: { name: 'Verticale', ratio: '9:16', w: 9, h: 16 } };
/** Pixels of a format: the short side is `side`, always even numbers, as encoders want. */
export const sizeOf = (f, side) => { const q = FORMATS[f] || FORMATS.wide, k = side / Math.min(q.w, q.h); return { w: Math.round(q.w * k / 2) * 2, h: Math.round(q.h * k / 2) * 2 }; };
export const DISPLAY = '"Palatino Linotype",Palatino,"URW Palladio L","Book Antiqua",Georgia,serif', BODY = '"Gill Sans","Gill Sans MT",Optima,Candara,"Trebuchet MS","Noto Sans",sans-serif';
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
/** The kind of video this browser can write, or null. */
export function videoKind(R = globalThis.MediaRecorder, C = globalThis.HTMLCanvasElement) { if (typeof R !== 'function' || !C?.prototype?.captureStream) return null; try { return KINDS.find(k => R.isTypeSupported(k)) || null; } catch { return null; } }
export const dateOf = a => `${MONTH_NAMES[a.month] || ''} ${a.year}`.trim();

/** Cuts a text to a width, with the three dots. */
function fit(c, t, w) { if (c.measureText(t).width <= w) return t; while (t.length > 1 && c.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trimEnd() + '…'; }
function lines(c, t, w, most = 2) { const out = []; let l = ''; for (const q of t.split(' ')) { const n = l ? l + ' ' + q : q; if (l && c.measureText(n).width > w) { out.push(l); l = q; } else l = n; } out.push(l); if (out.length > most) { out.length = most; out[most - 1] = fit(c, out[most - 1] + '…', w); } return out.map(q => fit(c, q, w)); }
/** The writing of the film. o: { name, year, month, people, news, newsA 0..1, title 0..1, end 0..1, from, to, share 0..1, curve [0..1] }. */
export function write(c, w, h, o) {
  const u = Math.min(w, h * .8) / 720, m = 34 * u, tall = h > w; c.save(); c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  const plain = 1 - Math.max(o.title || 0, o.end || 0); if (plain > 0) {
    c.globalAlpha = plain; let g = c.createLinearGradient(0, h - 250 * u, 0, h); g.addColorStop(0, 'rgba(12,24,38,0)'); g.addColorStop(1, 'rgba(12,24,38,.74)'); c.fillStyle = g; c.fillRect(0, h - 250 * u, w, 250 * u);
    const low = h - m - (tall ? 70 * u : 0), cw = tall ? w - 2 * m : Math.min(w * .34, 430 * u), cx = tall ? m : w - m - cw, cy = tall ? h - m : low, ch = tall ? 44 * u : 78 * u;
    c.fillStyle = '#fff'; c.font = `700 ${86 * u}px ${DISPLAY}`; c.fillText(String(o.year), m - 3 * u, low - 30 * u); const yw = c.measureText(String(o.year)).width; c.font = `600 ${27 * u}px ${BODY}`; c.fillStyle = '#ffffffdd'; c.fillText(MONTH_NAMES[o.month] || '', m + yw + 14 * u, low - 30 * u); c.fillStyle = '#fff'; c.fillText(`${fmt(o.people)} ${Math.round(o.people) === 1 ? 'abitante' : 'abitanti'}`, m, low + 6 * u);
    if (o.curve?.length > 1) { const l = o.curve, n = l.length - 1, at = i => [cx + i / n * cw, cy - 6 * u - l[i] * ch], s = o.share * n; c.beginPath(); c.moveTo(...at(0)); for (let i = 1; i <= n; i++) c.lineTo(...at(i)); c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineWidth = 2 * u; c.stroke(); c.beginPath(); c.moveTo(cx, cy); for (let i = 0; i <= Math.floor(s); i++) c.lineTo(...at(i)); const a = at(Math.floor(s)), b = at(Math.min(n, Math.floor(s) + 1)), f = s - Math.floor(s), p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; c.lineTo(...p); c.lineTo(p[0], cy); c.closePath(); c.fillStyle = 'rgba(240,186,110,.62)'; c.fill(); c.beginPath(); c.arc(...p, 6 * u, 0, 7); c.fillStyle = '#fff'; c.fill(); }
    if (o.news && o.newsA > 0) { c.globalAlpha = plain * o.newsA; c.font = `italic 600 ${27 * u}px ${DISPLAY}`; const l = lines(c, o.news, (tall ? w - 2 * m : w * .56) - 40 * u), nw = Math.max(...l.map(t => c.measureText(t).width)) + 40 * u, nh = (l.length * 34 + 22) * u, y = m; c.shadowColor = 'rgba(8,20,34,.45)'; c.shadowBlur = 16 * u; c.shadowOffsetY = 4 * u; c.fillStyle = '#fbf5e6'; c.fillRect(m, y, nw, nh); c.shadowColor = 'transparent'; c.fillStyle = '#b4472a'; c.fillRect(m, y, 7 * u, nh); c.fillStyle = '#17324a'; l.forEach((t, i) => c.fillText(t, m + 22 * u, y + (36 + i * 34) * u)); }
  }
  const card = (a, big, small, more) => { c.globalAlpha = a; c.fillStyle = more ? 'rgba(12,26,42,.3)' : 'rgba(12,26,42,.44)'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; let s = 104 * u; c.font = `700 ${s}px ${DISPLAY}`; const l = lines(c, big, w - 2 * m, 2); while (s > 40 * u && l.some(t => c.measureText(t).width > w - 2 * m)) c.font = `700 ${s *= .9}px ${DISPLAY}`; const top = h / 2 - (l.length - 1) * s * .52; c.shadowColor = 'rgba(8,18,30,.6)'; c.shadowBlur = 22 * u; c.fillStyle = '#fff'; l.forEach((t, i) => c.fillText(t, w / 2, top + i * s * 1.04)); const y = top + (l.length - 1) * s * 1.04; c.fillStyle = '#f0ba6e'; c.fillRect(w / 2 - 44 * u, y + 28 * u, 88 * u, 4 * u); c.fillStyle = '#fff'; c.font = `600 ${36 * u}px ${BODY}`; c.fillText(small, w / 2, y + 80 * u); if (more) { c.font = `500 ${27 * u}px ${BODY}`; c.fillStyle = '#ffffffd8'; c.fillText(more, w / 2, y + 122 * u); } c.textAlign = 'left'; };
  const years = o.from === o.to ? String(o.from) : `${o.from} – ${o.to}`; if (o.title > 0) card(o.title, o.name, years); if (o.end > 0) card(o.end, o.name, `${fmt(o.people)} abitanti`, `${years}  ·  Poggiomare`); c.restore();
}

/** Tells a player how long a webm is: MediaRecorder writes it while it does not know yet. Bytes that are not what they should be come back as they were. */
export function withDuration(b, ms) {
  const vint = (at, id) => { const f = b[at]; let n = 1; while (n < 9 && !(f & 0x80 >> n - 1)) n++; if (n > 8) return null; let v = id ? f : f & 0xff >> n, all = (f & 0xff >> n) === 0xff >> n; for (let i = 1; i < n; i++) { v = v * 256 + b[at + i]; all &&= b[at + i] === 255; } return { n, v, all }; }; if (b[0] !== 0x1a || b[1] !== 0x45 || b[2] !== 0xdf || b[3] !== 0xa3 || !(ms > 0)) return b;
  let at = 0; for (let k = 0; k < 12 && at < Math.min(b.length, 4096) - 12; k++) {
    const id = vint(at, true); if (!id) return b; const s = vint(at + id.n); if (!s) return b; const body = at + id.n + s.n; if (id.v === 0x18538067) { if (!s.all) return b; at = body; continue; } /* the segment: inside; one with a size of its own is left alone */ if (id.v !== 0x1549a966) { if (s.all) return b; at = body + s.v; continue; }
    if (s.all || body + s.v > b.length) return b; let scale = 1e6; for (let p = body; p < body + s.v;) { const i = vint(p, true), z = i && vint(p + i.n); if (!z || z.all || p + i.n + z.n + z.v > body + s.v) return b; if (i.v === 0x4489) return b; if (i.v === 0x2ad7b1) { scale = 0; for (let j = 0; j < z.v; j++) scale = scale * 256 + b[p + i.n + z.n + j]; } p += i.n + z.n + z.v; }
    const add = new Uint8Array(11), out = new Uint8Array(b.length + 11 + 8 - s.n), size = s.v + 11; add.set([0x44, 0x89, 0x88]); new DataView(add.buffer).setFloat64(3, ms * 1e6 / (scale || 1e6)); out.set(b.subarray(0, at + id.n)); let o = at + id.n; out[o] = 1; for (let i = 1; i < 8; i++) out[o + i] = Math.floor(size / 256 ** (7 - i)) % 256; o += 8; out.set(b.subarray(body, body + s.v), o); o += s.v; out.set(add, o); out.set(b.subarray(body + s.v), o + 11); return out;
  } return b;
}

/** Records a canvas, with the sound of an audio node when there is one. stop() gives the file; cancel() throws it away. */
export class Recorder {
  constructor(canvas, { kind, sound, ctx, rate = 30, bits = 8e6 }) {
    this.stream = canvas.captureStream(rate); if (sound && ctx) { this.out = ctx.createMediaStreamDestination(); this.sound = sound; sound.connect(this.out); for (const t of this.out.stream.getAudioTracks()) this.stream.addTrack(t); }
    this.kind = kind; this.parts = []; this.ms = 0; this.rec = new MediaRecorder(this.stream, { mimeType: kind, videoBitsPerSecond: bits, audioBitsPerSecond: 128000 }); this.rec.ondataavailable = e => { if (e.data?.size) this.parts.push(e.data); }; this.rec.onerror = e => { this.failed = e.error || new Error('registrazione'); }; this.rec.start(1000); this.from = performance.now();
  }
  hold(on) { if (on && this.rec.state === 'recording') { this.rec.pause(); this.ms += performance.now() - this.from; } else if (!on && this.rec.state === 'paused') { this.rec.resume(); this.from = performance.now(); } }
  close() { try { if (this.sound) this.sound.disconnect(this.out); } catch { /* already gone */ } for (const t of this.stream.getTracks()) t.stop(); }
  async stop() { const live = this.rec.state === 'recording'; if (live) this.ms += performance.now() - this.from; if (this.rec.state !== 'inactive') await new Promise(r => { this.rec.onstop = r; this.rec.stop(); }); this.close(); if (this.failed || !this.parts.length) throw this.failed || new Error('vuoto'); let blob = new Blob(this.parts, { type: this.kind.split(';')[0] }); if (blob.type === 'video/webm') { const head = new Uint8Array(await blob.slice(0, 4096).arrayBuffer()), h = withDuration(head, this.ms); if (h !== head) blob = new Blob([h, blob.slice(4096)], { type: blob.type }); } return blob; }
  cancel() { this.parts.length = 0; this.rec.ondataavailable = null; try { if (this.rec.state !== 'inactive') this.rec.stop(); } catch { /* it had stopped */ } this.close(); }
}
