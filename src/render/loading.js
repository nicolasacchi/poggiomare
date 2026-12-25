// Everything a new map needs before it can be shown, cut into short pieces: ground, streets, houses, light map, shaders.
// The View runs a few milliseconds of it per frame, so the page keeps answering and the interface can show how far it is.
export class Loader {
  /** steps: [{label, weight, run: generator function}], run in order. Each yield is a point where the page may breathe; yielding a number 0..1 tells how much of the step is done. */
  constructor(steps, onProgress) { this.steps = steps; this.total = steps.reduce((t, s) => t + s.weight, 0) || 1; this.i = 0; this.before = 0; this.part = 0; this.it = null; this.onProgress = onProgress; this.done = !steps.length; }
  get progress() { return this.done ? 1 : Math.min(.999, (this.before + this.part * this.steps[this.i].weight) / this.total); }
  get label() { return this.steps[Math.min(this.i, this.steps.length - 1)]?.label || ''; }
  /** Works for about `ms`; `whole` skips every wait (a picture is needed right now). Returns true when all is ready. */
  pump(ms, whole = false) {
    const t = performance.now(); while (!this.done) {
      const s = this.steps[this.i]; this.it ||= s.run(whole); const q = this.it.next(whole);
      if (q.done) { this.before += s.weight; this.part = 0; this.it = null; if (++this.i >= this.steps.length) this.done = true; } else if (typeof q.value === 'number') this.part = Math.max(this.part, Math.min(1, q.value)); else if (q.value === WAIT && !whole) break;
      if (!whole && performance.now() - t >= ms) break;
    } this.onProgress?.(this.progress, this.label); return this.done;
  }
}
/** Yielded by a step that has nothing to do until the next frame. */
export const WAIT = Symbol('wait');
/** Like drain, for work that comes in pieces itself. */
export function* drainSteps(set, fn) { let n = 0; while (set.size) { const k = set.values().next().value; set.delete(k); for (const _ of fn(k)) yield n / (n + set.size + 1); n++; yield n / (n + set.size); } }
/** Empties a set of dirty things one at a time. */
export function* drain(set, fn) { let n = 0; while (set.size) { const k = set.values().next().value; set.delete(k); fn(k); n++; yield n / (n + set.size); } }
