// Turns among the cities of one worker. A city works for a few milliseconds and hands over; whoever needs more than there is gets a slower calendar, never a
// queue that grows. Cities somebody is looking at come first; the others get what is left, and at least one turn in eight.
export const SLICE = 4, BREATH = 8, CROWD = 8;

export class Scheduler {
  /** A unit has: front (somebody is there), turn(ms, now) -> true when it did some work. mark(unit|null) is told who is running. */
  constructor({ slice = SLICE, breath = BREATH, clock = () => performance.now(), mark = () => {} } = {}) { Object.assign(this, { slice, breath, clock, mark, units: [], at: { front: 0, back: 0 }, turns: 0 }); }
  add(u) { this.units.push(u); }
  remove(u) { const k = this.units.indexOf(u); if (k >= 0) this.units.splice(k, 1); }
  /** The next unit of a group that has something to do, tried at most once each. */
  async one(group) {
    const { units } = this; for (let n = units.length; n > 0 && units.length; n--) {
      const u = units[this.at[group]++ % units.length]; if (!!u.front !== (group === 'front')) continue;
      this.mark(u); try { if (await u.turn(this.slice, this.clock())) return true; } catch (e) { if (!u.ill) throw e; u.ill(e); } finally { this.mark(null); }
    } return false;
  }
  /** Works until it is time to listen again. True when somebody still had work to do. */
  async pass() {
    const t0 = this.clock(); let any = false;
    do { const lucky = ++this.turns % CROWD === 0, did = lucky ? await this.one('back') || await this.one('front') : await this.one('front') || await this.one('back'); if (!did) return any; any = true; } while (this.clock() - t0 < this.breath);
    return any;
  }
}

/** Milliseconds of work an actor may take from a worker: they fill up again as time goes by. Below zero he waits. */
export class Allowance {
  constructor({ rate = 100, most = 1000, clock = () => performance.now() } = {}) { Object.assign(this, { rate, most, clock, left: most, at: clock() }); }
  fill() { const t = this.clock(); this.left = Math.min(this.most, this.left + (t - this.at) / 1000 * this.rate); this.at = t; return this.left; }
  /** Milliseconds to wait, 0 when he may go on. */
  get wait() { const l = this.fill(); return l >= 0 ? 0 : Math.ceil(-l / this.rate * 1000); }
  spend(ms) { this.fill(); this.left -= ms; }
}
