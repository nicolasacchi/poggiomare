/** What a list of cities shows of one, kept beside the save so that nobody has to open it. */
export function cardOf(game) {
  const s = game.state, w = game.world;
  return { name: s.name, mayor: s.mayor, year: s.year, month: s.month + 1, day: s.day, days: s.totalDays, population: s.population, funds: Math.round(s.funds), land: [w.w, w.h], scenario: s.scenario?.id ?? null, status: s.scenario?.status ?? null, sandbox: !!s.sandbox, over: !!s.over, ...(s.challenge ? { challenge: { month: s.challenge.month, ...(s.challenge.score !== undefined ? { score: s.challenge.score } : {}), ...(s.challenge.done ? { done: true } : {}) } } : {}) };
}
