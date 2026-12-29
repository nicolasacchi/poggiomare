// What a choice costs year after year: upkeep, funds, ordinances, instalments. The figures come from the projection of the game itself, run on a copy
// that differs only in what the command would change, so that they can never disagree with the books.
import { projectTask } from '../core/sim/economy.js';
import { planCommand, applyDraft } from '../core/commands.js';
import { TOOLS } from '../core/catalog.js';
import { GREAT, PACES, greatOf } from '../core/great.js';
import { called } from './names.js';

const sum = o => { let t = 0; for (const k in o) t += o[k]; return t; };
/** Yearly instalments a building site asks for at its pace, with everything it needs at hand. */
export function siteYearly(b) { const g = b && greatOf(b.type); if (!g || g.done >= 4 || (g.done === 2 && !b.pick)) return 0; const p = GREAT[g.id].phases[g.done]; return p.cost / p.months * PACES[b.pace ?? 2].speed * 12; }
/** Yearly income and expense of the city as it stands, or as it would be with another world or other parts of the state. Nothing real is touched. */
export function books(game, { world, state } = {}) {
  const fake = Object.create(game.sim, { proj: { value: { income: {}, expense: {} } }, state: { value: { ...game.state, ...state } }, world: { value: world || game.world } }); for (const _ of projectTask(fake)) { /* all at once */ }
  let sites = 0; for (const b of fake.world.buildings.values()) sites += siteYearly(b); return { income: sum(fake.proj.income), expense: sum(fake.proj.expense) + sites };
}
/** yearly: what is added to the bill; cuts: income given up, negative when more comes in. */
export const against = (game, over) => { const a = books(game), b = books(game, over); return { yearly: b.expense - a.expense, cuts: a.income - b.income }; };

const FREE = t => !t || t.zone || ['dezone', 'rubble', 'tree', 'sign', 'raise', 'lower', 'level', 'water'].includes(t.id) || t.id.startsWith('dispatch_');
/** The yearly weight of another map. A demolition also gives up the taxes of who lived and worked there. chain: in a series, the books after one job are those before the next. */
export function mapYearly(game, world, razed, chain) { if (game.state.sandbox) return 0; const a = chain?.now || books(game), b = books(game, { world }); if (chain) chain.next = b; return b.expense - a.expense + (razed ? Math.max(0, a.income - b.income) : 0); }
/** Yearly cost of one construction command, negative when something expensive goes away. */
export function jobYearly(game, cmd, chain) {
  if (chain) chain.next = null;
  if (FREE(TOOLS[cmd?.tool]) || game.state.sandbox || game.state.editor) return 0; const p = planCommand(game, cmd), d = p.ok && p.draft; if (!d || !(d.cells.net || d.cells.under || d.removed.size || d.added.length)) return 0;
  const w = game.world, world = Object.create(w); for (const l of ['net', 'under']) if (d.cells[l]) { world[l] = w[l].slice(); for (const [i, v] of d.cells[l]) world[l][i] = v; }
  if (d.removed.size || d.added.length) { world.buildings = new Map(w.buildings); for (const id of d.removed.keys()) world.buildings.delete(id); for (const b of d.added) world.buildings.set(b.id, b); } return mapYearly(game, world, cmd.tool === 'bulldoze', chain);
}
/** The same for a policy. change receives a stand-in for the game, with its own copy of what policies touch. */
export function policyYearly(game, change) {
  const s = game.state; if (s.sandbox) return { yearly: 0, cuts: 0 }; const state = { ...s, ...structuredClone({ taxes: s.taxes, funding: s.funding, ordinances: s.ordinances, industries: s.industries }) }; change({ state, sim: {}, emit() {} }); return against(game, { state });
}
/** For a site already open: what another pace, or the choice that starts it again, would add. */
export const sitePatch = (game, id, patch) => { const b = game.world.buildings.get(id); return b && greatOf(b.type) ? siteYearly({ ...b, ...patch }) - siteYearly(b) : 0; };
export const instalment = (amount, rate) => { const i = rate / 100; return Math.round(amount * i / (1 - (1 + i) ** -20)); };
export const greatTotal = tool => { const G = GREAT[TOOLS[tool]?.building]; return G ? G.phases.reduce((a, p) => a + p.cost, 0) : 0; };
/** « (a 53,56)»: where a long job stops, when only a part of it is in the way. */
export const blockedAt = (p, w) => { const t = p.tiles || [], i = t.findIndex(q => !q.ok); return t.length > 1 && i >= 0 && t.some(q => q.ok) ? ` (a ${called(w, t[i].x, t[i].y)})` : ''; };
/** Plays a list of jobs on a copy of the map, each on top of the previous ones. Nothing of the real city moves. */
export function rehearse(game, jobs, { stop = true } = {}) {
  const w = game.world, world = Object.create(Object.getPrototypeOf(w)); for (const k of Object.keys(w)) world[k] = ArrayBuffer.isView(w[k]) ? w[k].slice() : w[k];
  world.buildings = new Map([...w.buildings].map(([id, b]) => [id, { ...b }])); world.signs = w.signs.map(s => ({ ...s }));
  const copy = { world, state: { ...game.state }, disasters: game.disasters, sim: game.sim, emit() {} }, results = []; let cost = 0;
  for (const [index, j] of jobs.entries()) {
    const p = planCommand(copy, j); if (!p.ok) { results.push({ index, ok: false, error: p.error + blockedAt(p, w) }); if (stop) break; continue; }
    if (p.action && 'sign' in p.action) { const { sign, x, y } = p.action, k = world.signs.findIndex(s => s.x === x && s.y === y); if (k >= 0) world.signs.splice(k, 1); if (sign) world.signs.push({ x, y, text: sign }); } else applyDraft(copy, p.draft, { now: {} });
    copy.state.funds -= p.cost; cost += p.cost; results.push({ index, ok: true, cost: p.cost, ...(p.warning ? { warning: p.warning } : {}) });
  }
  return { cost, done: results.filter(r => r.ok).length, results, world };
}
