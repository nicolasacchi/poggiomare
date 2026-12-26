// Small allowances that fill up again with time.
export class Bucket {
  constructor(rate, burst, now = Date.now()) { this.rate = rate; this.burst = burst; this.left = burst; this.at = now; }
  take(n = 1, now = Date.now()) { this.left = Math.min(this.burst, this.left + Math.max(0, now - this.at) / 1000 * this.rate); this.at = now; if (this.left < n) return false; this.left -= n; return true; }
  get full() { return this.left + (Date.now() - this.at) / 1000 * this.rate >= this.burst; }
}
/** One allowance per key. Full ones are forgotten; when there are too many, the oldest go. */
export class Buckets {
  constructor(rate, burst, most = 5000) { this.rate = rate; this.burst = burst; this.most = most; this.all = new Map(); }
  take(key, n = 1) {
    let b = this.all.get(key); if (!b) { if (this.all.size >= this.most) this.tidy(); this.all.set(key, b = new Bucket(this.rate, this.burst)); } return b.take(n);
  }
  tidy() { for (const [k, b] of this.all) if (b.full) this.all.delete(k); for (const k of this.all.keys()) { if (this.all.size < this.most) break; this.all.delete(k); } }
}
