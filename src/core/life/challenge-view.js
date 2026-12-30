// B - Sfida del mese: the challenge of a city as it is told, once for the window and for the API.
import { METRICS } from '../scenarios.js';
import { florins, fmt } from '../sim/util.js';
import { RULES, RULES_TEXT, VERSION, challengeOf, goalText, left, monthName, parts, valueOf } from './challenge.js';

/** A figure of a goal as it is written. */
export const figure = (metric, v) => { const u = METRICS[metric]?.unit; return u === 'ƒ' ? florins(v) : `${fmt(v)}${u === '%' ? '%' : u ? `\u00a0${u}` : ''}`; };
/** The challenge of a month before anybody plays it. */
export function told(month) {
  const d = challengeOf(month); if (!d) return null; return { month, name: monthName(month), version: d.version, title: d.title, problem: d.text, town: d.options.name, year: d.options.year, land: d.options.size === 'small' ? 'piccola' : 'media', hard: d.options.difficulty === 'hard', goal: goalText(d), from: figure(d.goal.metric, d.from), years: d.term / 360 };
}
/** The state of a challenge city, or null. */
export function view(game) {
  const s = game.state, c = s.challenge; if (!c) return null; const d = c.version === VERSION ? challengeOf(c.month) : null, m = c.marks || {}, now = m.now ?? valueOf(game, c), p = parts(c, { won: !!c.done?.won, day: c.done?.day }), after = Math.max(0, c.term - s.totalDays), few = m.need > 0 && s.population < m.need;
  return { month: c.month, version: c.version, title: d?.title || 'Sfida del mese', ...(d ? { problem: d.text } : {}), goal: { metric: c.goal.metric, text: goalText(c), op: c.goal.op, value: c.goal.value, now: Math.round(now * 10) / 10, shown: figure(c.goal.metric, now), target: figure(c.goal.metric, c.goal.value), ...(m.need ? { need: m.need } : {}), reached: c.goal.op === '>=' ? now >= c.goal.value : now <= c.goal.value }, months_held: Math.min(RULES.hold, m.held || 0), months_to_hold: RULES.hold, term_days: c.term, days_left: c.done ? 0 : after, ...(c.done ? {} : { left: left(after) }), score: c.done?.score ?? p.score, points: { way: p.way, time: p.time, approval: p.approval, solvency: p.solvency, services: p.services }, ...(few ? { too_few: `Con ${fmt(s.population)} abitanti su ${fmt(m.need)} l'obiettivo vale solo in parte.` } : {}), attempt: c.attempt, ...(c.late ? { late: true } : {}), ...(c.done ? { done: { ...c.done } } : {}), rules: RULES_TEXT };
}
