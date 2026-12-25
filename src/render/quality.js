// Quality tiers and the automatic governor that walks between them. No three.js here, so it can be tested in Node.
export const TIERS = {
  low: { pr: 1, shadow: 1024, live: 0, lod: [9, 44], fine: 34, flora: [0, 40], trees: .7, cars: 150, people: 60, parts: .45, rain: .45 },
  medium: { pr: 1.5, shadow: 1536, live: 0, lod: [24, 62], fine: 62, flora: [22, 70], trees: .9, cars: 300, people: 150, parts: .8, rain: .75 },
  high: { pr: 2, shadow: 2048, live: 26, lod: [36, 80], fine: 90, flora: [32, 95], trees: 1, cars: 560, people: 260, parts: 1, rain: 1 },
};
// effects go first, sharpness last and never below .85
export const LADDER = [['high', 1], ['medium', 1], ['medium', .88], ['low', 1], ['low', .85]];
const SLOW = 27, FAST = 20, WINDOW = 1400;
export class Governor {
  constructor(start = 0) { this.reset(start); }
  reset(start = 0) { this.rung = this.home = start; this.sum = this.n = this.t = 0; this.good = this.vain = this.lock = 0; this.skip = 2500; this.hold = new Array(LADDER.length).fill(0); this.back = new Array(LADDER.length).fill(8000); this.climbed = -1e9; this.drop = null; }
  get level() { return LADDER[this.rung]; }
  // feed one frame interval; true when the rung changed
  sample(ms) {
    if (!(ms > 0) || ms > 400) return false; this.t += ms; if (this.skip > 0) { this.skip -= ms; return false; } this.sum += ms; this.n++; if (this.sum < WINDOW || this.n < 4) return false; const avg = this.sum / this.n; this.sum = this.n = 0;
    // giving something up brought nothing: the graphics card is not what holds the frame back, so take it back and wait
    if (this.drop) { const d = this.drop; this.drop = null; if (avg > SLOW && avg > d.ms * .93 && avg < 90) { if (++this.vain >= 2) { this.vain = 0; const to = Math.min(this.rung, Math.max(1, d.from - 1)); this.lock = this.t + 25000; if (to !== this.rung) return this.go(to); return false; } } else this.vain = 0; }
    if (avg > SLOW) {
      this.good = 0; if (this.rung >= LADDER.length - 1 || this.t < this.lock) return false; if (this.t - this.climbed < 9000) this.back[this.rung] = Math.min(120000, this.back[this.rung] * 2);
      this.hold[this.rung] = this.t + this.back[this.rung]; const from = this.rung; this.go(Math.min(LADDER.length - 1, this.rung + (avg > 70 ? 2 : 1))); this.drop = { from, ms: avg }; return true;
    }
    if (avg < FAST) { if (this.t - this.climbed > 60000) this.back[this.rung] = 8000; if (++this.good >= 2 && this.rung > 0 && this.t > this.hold[this.rung - 1]) { this.good = 0; this.climbed = this.t; return this.go(this.rung - 1); } } else this.good = 0;
    return false;
  }
  go(r) { this.rung = r; this.skip = 500; this.sum = this.n = 0; return true; }
}
