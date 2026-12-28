// When the calendar of a city goes on. Only whole rules here, no timers: the worker asks at every turn.
import { DAY_MS, SPEEDS } from '../src/core/constants.js';

export const PRESENT = 3000, GRACE = 10000, MODES = ['pausa', 'termine', 'sempre'], MAX_DAYS = 360 * 200;
/** What the mayor has chosen for when nobody is there: { mode, days, speed, brake }. Anything unclear becomes the default, which is to stand still. */
export function cleanAlone(a) {
  const mode = MODES.includes(a?.mode) ? a.mode : 'pausa', days = Number.isInteger(a?.days) && a.days > 0 && a.days <= MAX_DAYS ? a.days : 0;
  return { mode: mode === 'termine' && !days ? 'pausa' : mode, days, speed: [1, 2, 3].includes(a?.speed) ? a.speed : 1, brake: a?.brake !== false };
}
export const dayMs = speed => DAY_MS / SPEEDS[speed];

export class Clock {
  /** left: days still to run of an absence that began before (after a restart). */
  constructor({ alone, left, stopped = null, ceiling = 1, now = 0 } = {}) { this.lines = new Map(); this.pauses = new Map(); this.held = null; this.ceiling = ceiling; this.last = -1e9; this.gone = new Map(); this.away = true; this.setAlone(alone); if (Number.isInteger(left)) this.left = left; this.stopped = stopped; this.now = now; }
  setAlone(a) { this.alone = cleanAlone(a); this.left = this.alone.mode === 'termine' ? this.alone.days : this.alone.mode === 'sempre' ? Infinity : 0; this.stopped = null; }

  join(line, who, name) { this.lines.set(line, { who, name, at: -1e9 }); this.gone.delete(who); }
  /** A visible page is there: it counts for three seconds. */
  seen(line, now) { const l = this.lines.get(line); if (l) { l.at = now; this.last = Math.max(this.last, now); } }
  hide(line) { const l = this.lines.get(line); if (l) l.at = -1e9; this.recount(); }
  leave(line, now) { const l = this.lines.get(line); if (!l) return; this.lines.delete(line); this.recount(); if (![...this.lines.values()].some(q => q.who === l.who)) this.gone.set(l.who, now); }
  recount() { this.last = -1e9; for (const l of this.lines.values()) this.last = Math.max(this.last, l.at); }
  here(now) { return now < this.last + PRESENT; }
  people(now) { const m = new Map(); for (const l of this.lines.values()) m.set(l.who, { id: l.who, name: l.name, here: !!m.get(l.who)?.here || now < l.at + PRESENT }); return [...m.values()]; }

  /** Who asked for a pause, or the mayor, lifts it. False when there was nothing of his to lift. */
  halt(who, name, on, mayor) { if (on) { this.pauses.set(who, name); return true; } if (mayor) { const any = this.pauses.size > 0; this.pauses.clear(); return any; } return this.pauses.delete(who); }

  /** 'left' and 'back' once each, when the last one goes and when the first one comes. */
  turn(now) {
    for (const [w, t] of this.gone) if (now - t > GRACE) { this.gone.delete(w); this.pauses.delete(w); } // a line that drops for a moment does not lift the pause of who asked for it
    const h = this.here(now); if (h === !this.away) return null; this.away = !h; if (h) return 'back'; this.setAlone(this.alone); return 'left';
  }
  /** { speed, why }: the speed now, and the reason when it is not the one the mayor has set. */
  rate(speed, now) {
    if (this.held) return { speed: 0, why: this.held }; if (this.pauses.size) return { speed: 0, why: 'pausa' }; if (this.here(now)) return { speed, why: null };
    if (this.alone.mode === 'pausa') return { speed: 0, why: 'nessuno' }; if (this.stopped) return { speed: 0, why: this.stopped }; if (this.left <= 0) return { speed: 0, why: 'termine' };
    return { speed: Math.min(this.alone.speed, this.ceiling), why: 'da sola' };
  }
  get runsAlone() { return this.alone.mode !== 'pausa' && !this.stopped && this.left > 0; }
  day(now) { if (!this.here(now)) this.left = Math.max(0, this.left - 1); }
  /** The emergency brake, or the end of a mandate, which always stops. */
  brake(why, always = false, now = 0) { if (this.here(now) || this.stopped || (!always && !this.alone.brake)) return false; this.stopped = why; return true; }
  report(speed, now) { const r = this.rate(speed, now), { mode, days, brake } = this.alone; return { speed, running: r.speed, why: r.why, pauses: [...this.pauses].map(([id, name]) => ({ id, name })), alone: { mode, days, speed: this.alone.speed, brake, ceiling: this.ceiling, left: Number.isFinite(this.left) ? this.left : null, stopped: this.stopped } }; }
}
