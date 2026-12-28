// What every department, and every program with a key, has spent and has added to the yearly bill (docs/COMUNE.md, 2.8). One till: this only counts. Entries are plain numbers, so they can be saved with the city and
// live through a sleep, a restart, a wider frame and the return to an old version.
//   entry { step?, cost, yearly, month, until?, key? }   step: number of the work in the logbook, as long as it can be undone; month: when it was paid; until: the month in which a loan or a contract ends; key: one entry that is brought up to date
export const monthOf = s => s.year * 12 + s.month;
const LONG = 400, round = v => Math.round(v * 100) / 100, num = v => (Number.isFinite(v) ? v : 0);

export class Ledger {
  constructor(saved) {
    this.accounts = new Map(); if (saved && typeof saved === 'object') for (const [k, l] of Object.entries(saved)) if (Array.isArray(l)) this.accounts.set(k, l.map(e => ({ cost: num(e.cost), yearly: num(e.yearly), month: num(e.month), ...(e.until ? { until: num(e.until) } : {}), ...(e.key ? { key: String(e.key) } : {}) })));
  }
  of(name) { let l = this.accounts.get(name); if (!l) this.accounts.set(name, l = []); return l; }
  add(name, { step, cost = 0, yearly = 0, month, until, key }) {
    if (!cost && !yearly) return; const l = this.of(name), old = step !== undefined ? l.find(e => e.step === step) : key ? l.find(e => e.key === key && e.month === month) : null;
    if (old) { old.cost += cost; old.yearly += yearly; if (key) old.key ??= key; return; } l.push({ ...(step !== undefined ? { step } : {}), cost, yearly, month, ...(until ? { until } : {}), ...(key ? { key } : {}) });
  }
  /** A month that has not come yet counts as this one: after a return to an old version what was spent stays spent. */
  spent(name, month) { let t = 0; for (const e of this.accounts.get(name) || []) if (e.month >= month) t += e.cost; return round(t); }
  yearly(name, month) { let t = 0; for (const e of this.accounts.get(name) || []) if (!(e.until <= month)) t += e.yearly; return round(t); }
  /** Against a monthly ceiling: what was paid in the month and a twelfth of what lasts. A saving makes room again, but never more than there was. */
  used(name, month) { return this.spent(name, month) + Math.max(0, this.yearly(name, month)) / 12; }
  /** The step has been taken back, all of it or, for painted land, as much as could be. */
  undo(step, back) { for (const l of this.accounts.values()) { const k = l.findIndex(e => e.step === step); if (k < 0) continue; const e = l[k]; if (back === undefined || back >= e.cost - 0.5 || !e.cost) l.splice(k, 1); else e.cost -= back; } }
  /** Joins what can no longer be told apart. steps: the works that can still be undone. */
  tidy(month, steps) {
    for (const [name, l] of this.accounts) {
      const keep = [], sums = new Map(); for (const e of l) { if (e.until <= month) { if (e.month < month || !e.cost) continue; } if (e.step !== undefined && steps?.has(e.step)) { keep.push(e); continue; } const paid = e.month >= month, k = `${paid ? e.month : 0}|${e.until || 0}`, t = sums.get(k) || { cost: 0, yearly: 0, month: paid ? e.month : 0, ...(e.until ? { until: e.until } : {}) }; if (paid) t.cost += e.cost; t.yearly += e.yearly; sums.set(k, t); }
      const all = [...sums.values()].filter(e => Math.abs(e.cost) > 0.005 || Math.abs(e.yearly) > 0.005).map(e => ({ ...e, cost: round(e.cost), yearly: round(e.yearly) })); if (all.length + keep.length) this.accounts.set(name, [...all, ...keep]); else this.accounts.delete(name);
    }
  }
  get long() { for (const l of this.accounts.values()) if (l.length > LONG) return true; return false; }
  /** For the record of the city. The list of undo is not saved, and neither are the steps. */
  save(month) { const c = new Ledger(); for (const [k, l] of this.accounts) c.accounts.set(k, l.map(e => ({ ...e }))); c.tidy(month); return Object.fromEntries(c.accounts); }
  forget(name) { this.accounts.delete(name); }
}
