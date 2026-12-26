// What an outside player may do in a city that belongs to a person. The person sets it, in the page; nobody else can.
import { florins } from '../core/sim/util.js';
export const LEVELS = { look: 'Solo guardare', suggest: 'Chiedere prima a chi gioca', act: 'Agire da solo' };
export class ApiError extends Error { constructor(code, message, hint, extra) { super(message); this.code = code; this.hint = hint; this.extra = extra; } }

export class Guard {
  /** limit: florins a month, null = no ceiling; time: may it make the days go by. */
  constructor({ enabled = true, level = 'act', limit = null, time = true } = {}) { this.enabled = enabled; this.level = Object.hasOwn(LEVELS, level) ? level : 'look'; this.limit = limit; this.time = time; this.paused = false; this.spent = 0; this.month = null; this.ledger = []; }
  roll(s) { const m = `${s.seed}:${s.year}:${s.month}`; if (m !== this.month) { this.month = m; this.spent = 0; } }
  /**
   * What outsiders have added, on their own, to the yearly bill of this city: upkeep, funds, ordinances, instalments. Every entry of the ledger tells its
   * amount at the moment it is asked, so that what was undone, paid off or finished weighs no more. A saving makes room again; higher taxes do not.
   */
  yearly(s) { let run = 0, cuts = 0; for (const e of this.ledger) if (e.s === s) { run += e.yearly(); cuts += e.cuts || 0; } return s.sandbox ? 0 : Math.max(0, run) + Math.max(0, cuts); }
  commit(s, yearly, { cuts = 0, key } = {}) {
    const f = typeof yearly === 'function' ? yearly : () => yearly; if (typeof yearly !== 'function' && !yearly && !cuts) return; if (key && this.ledger.some(e => e.key === key && e.s === s)) return;
    if (this.ledger.length > 600) { const mine = this.ledger.filter(e => e.s === s), old = mine.splice(0, mine.length >> 1).filter(e => !e.key), run = old.reduce((a, e) => a + e.yearly(), 0), less = old.reduce((a, e) => a + (e.cuts || 0), 0); this.ledger = [{ s, yearly: () => run, cuts: less }, ...this.ledger.filter(e => e.s === s && !old.includes(e))]; }
    this.ledger.push({ s, yearly: f, cuts, key });
  }
  left(s) { this.roll(s); return this.limit === null ? null : Math.max(0, this.limit - this.spent - this.yearly(s) / 12); }
  /** Throws when the money would go over the monthly ceiling: the price now, plus a twelfth of what the choice costs every year. */
  afford(s, cost, yearly = 0) {
    const need = Math.max(0, cost || 0) + yearly / 12; if (s.sandbox || !(need > 0)) return; const left = this.left(s); if (left === null || need <= left + 1e-6) return;
    const run = yearly >= 1 ? ` e poi ${florins(yearly)} l'anno, cioè ${florins(yearly / 12)} al mese` : '', used = this.yearly(s);
    throw new ApiError('limit', `La scelta costa ${florins(cost || 0)}${run}, ma il limite di spesa del mese lascia ${florins(Math.floor(left))}.`, `${used >= 1 ? `Nel limite pesano anche ${florins(used / 12)} al mese di spese fisse già decise da te: per liberarle annulla o demolisci qualcosa. ` : ''}Aspetta il mese prossimo con advance, scegli qualcosa di più piccolo o chiedi alla persona, con note, di alzare il limite nel pannello.`, { cost, ...(yearly ? { yearly_cost: Math.round(yearly) } : {}), left: Math.floor(left), limit: this.limit });
  }
  spend(s, cost) { this.roll(s); if (!s.sandbox) this.spent = Math.max(0, this.spent + (cost || 0)); }
  /** Can the command be executed now, must it be proposed, or is it refused? */
  verdict(cmd, live, input) {
    if (!this.enabled) { if (cmd.kind === 'read') return 'go'; throw new ApiError('not_allowed', 'Il comando esterno è spento.', 'La persona può accenderlo nel gioco, nel pannello «Comando esterno».'); }
    if (cmd.kind === 'read') return 'go';
    if (this.paused) throw new ApiError('not_allowed', 'La persona ha messo in pausa il comando esterno.', 'Puoi continuare a guardare: riprova quando la pausa finisce.');
    if (this.level === 'look') throw new ApiError('not_allowed', 'Hai il permesso di guardare, non di agire.', 'La persona può cambiare il permesso nel pannello «Comando esterno».');
    if (cmd.tempo && !this.time) throw new ApiError('not_allowed', 'La persona tiene per sé il passare del tempo.', 'Costruisci e proponi pure: i giorni li fa scorrere lei.');
    if (cmd.harmless) return 'go';
    return this.level === 'suggest' || (live && (cmd.danger || cmd.risky?.(input))) ? 'ask' : 'go';
  }
  report(s) { this.roll(s); const left = this.left(s); return { level: this.level, meaning: LEVELS[this.level], enabled: this.enabled, paused: this.paused, monthly_limit: this.limit, spent_this_month: Math.round(this.spent), running_costs_added_per_year: Math.round(this.yearly(s)), left_this_month: left === null ? null : Math.floor(left), may_advance_time: this.time }; }
}
