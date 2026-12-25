// Pure helpers for money tables.
export const sum = o => Object.values(o || {}).reduce((a, b) => a + (+b || 0), 0);
export const netYear = b => (b ? sum(b.income) - sum(b.expense) : 0);
/** What a normal year leaves: one-off building work is paid at once and would hide it. */
export const running = b => netYear(b) + (+b?.expense?.construction || 0);
/** Annual payment of an amortised loan. */
export const annuity = (amount, ratePct, years) => { const r = ratePct / 100; return r ? amount * r / (1 - (1 + r) ** -years) : amount / years; };
