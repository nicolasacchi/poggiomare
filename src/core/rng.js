// Seeded, serializable random generator (sfc32). Used everywhere in the core: never Math.random.
function hashSeed(seed) {
  const s = String(seed);
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

export class RNG {
  constructor(seed = 1) {
    const h = hashSeed(seed);
    this.s = [h(), h(), h(), h()];
    for (let i = 0; i < 12; i++) this.next();
  }
  /** float in [0,1) */
  next() {
    const s = this.s;
    const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
    s[3] = (s[3] + 1) >>> 0;
    s[0] = (s[1] ^ (s[1] >>> 9)) >>> 0;
    s[1] = (s[2] + (s[2] << 3)) >>> 0;
    s[2] = (((s[2] << 21) | (s[2] >>> 11)) + t) >>> 0;
    return (t >>> 0) / 4294967296;
  }
  random() { return this.next(); }
  float(a = 1, b) { return b === undefined ? this.next() * a : a + this.next() * (b - a); }
  /** float in [a,b) */
  range(a, b) { return a + this.next() * (b - a); }
  /** int(n): 0..n-1; int(a,b): a..b inclusive */
  int(a, b) { return b === undefined ? Math.floor(this.next() * a) : a + Math.floor(this.next() * (b - a + 1)); }
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  weighted(items, weightOf) {
    let sum = 0;
    for (const it of items) sum += Math.max(0, weightOf(it));
    if (sum <= 0) return items.length ? this.pick(items) : undefined;
    let r = this.next() * sum;
    for (const it of items) { r -= Math.max(0, weightOf(it)); if (r < 0) return it; }
    return items[items.length - 1];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = this.int(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next()); }
  /** independent stream; does not advance this generator */
  fork(label) { return new RNG(this.s.join('.') + ':' + label); }
  getState() { return this.s.slice(); }
  setState(s) {
    if (!Array.isArray(s) || s.length !== 4 || s.some(v => !Number.isFinite(v))) throw new Error('Stato casuale non valido');
    this.s = s.map(v => v >>> 0);
    return this;
  }
}

/** Stateless hash of integers to [0,1): for cosmetic choices that must not consume RNG. */
export function hash2(x, y, k = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
  h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
