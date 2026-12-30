// B - Elezioni: the committees. They are born from what has really been done (a landfill near homes, houses pulled down, a school closed) or left undone (nobody near who heals, teaches, watches), and ask for one thing the game can check.
import { TOOLS } from '../catalog.js';
import { NET, ZONE, HAZ } from '../constants.js';
import { clamp, fmt } from '../sim/util.js';
import { defOf } from '../sim/shared.js';
import { choiceText, holds, unfit } from './politics-choices.js';
import { GROUPS, CAUSE } from './politics-words.js';
import { SIDE } from './politics-areas.js';

export const ACTIVE = 3, ANSWER = 120, WORK = 360, CALL = 0.08, QUIET = 90; // open at a time; days to answer; days to do it; share of residents that calls a vote; days between two about the same thing
const LACK = 0.035, REACH = 15; // chance a month that people who lack a service organise themselves; tiles within which someone is touched
const BY_TYPE = { g_incin: 'incinerator', g_landfill: 'landfill', pp_coal: 'plant', pp_oil: 'plant', pp_nuclear: 'plant', pp_smr: 'plant', s_prison: 'prison' }, CURE = { incinerator: ['vuoto_rendere', 'camini'], landfill: ['vuoto_rendere'], plant: ['camini', 'persiane'], airport: ['aria_quieta'], highway: ['merci_alba', 'orari_sfalsati'] };
/** A service that is far: the field of the map that tells, the building that puts it right, the reason of the poll. */
const FAR = { health: ['health', 's_clinic', 8], school: ['education', 's_school', 13], fire: ['fire', 's_fire', 13], crime: ['police', 's_police', 12] };
const isHome = (b, d) => d && (d.g ? d.sector === 'R' : d.housing > 0);

/** One look at the city: homes by square of names, schools, new works, tiles of highway and airport. Slices of 500 buildings and 4000 tiles. */
export function* look(sim, from) {
  const { world: w } = sim, n = w.size, homes = {}, left = {}, schools = [], fresh = []; let k = 0, high = 0, air = 0;
  for (const b of w.buildings.values()) { if ((++k % 500) === 0) yield; const d = defOf(b.type); if (isHome(b, d)) { const key = `${Math.floor((b.x - w.ox) / SIDE)}_${Math.floor((b.y - w.oy) / SIDE)}`; const to = b.abandoned ? left : homes; to[key] = (to[key] || 0) + b.w * b.h; } else if (b.type === 's_school' && schools.length < 60) schools.push({ id: b.id, x: b.x, y: b.y }); if (b.id >= from && BY_TYPE[b.type]) fresh.push(b); }
  const A = sim.area; let far = null, slab = null; k = 0; for (let y = A.y0; y < A.y1; y++) { for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) { if (w.net[i] & NET.HIGHWAY) { high++; if (!(high & 7) || !far) far = i; } if (w.zone[i] === ZONE.AIRPORT) { air++; slab ??= i; } } if ((k += A.x1 - A.x0) >= 4000) { k = 0; yield; } }
  if (Object.keys(homes).length > 64) { const top = Object.entries(homes).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 64); for (const key in homes) delete homes[key]; Object.assign(homes, Object.fromEntries(top)); }
  return { next: w.nextId, homes, left, schools, fresh, high, air, far, slab };
}
/** What is kept for the next month. */
export const memory = q => ({ next: q.next, high: q.high, air: q.air, homes: q.homes, schools: q.schools });
export function around(sim, x, y, r = REACH) { let p = 0; for (const b of sim.world.buildings.values()) if (b.people > 0 && Math.abs(b.x - x) <= r && Math.abs(b.y - y) <= r && isHome(b, defOf(b.type)) && (b.x - x) ** 2 + (b.y - y) ** 2 <= r * r) p += b.people; return Math.round(p); }
const count = (sim, type, x, y, r) => { let k = 0; for (const b of sim.world.buildings.values()) if (b.type === type && (b.x - x) ** 2 + (b.y - y) ** 2 <= r * r) k++; return k; };
/** The street of highway nearest to somebody's home, for a committee that has to live somewhere. */
function nearest(sim, test) { const { world: w } = sim, n = w.size; let best = null, bp = 0; for (const b of w.buildings.values()) { if (!(b.people > bp) || !isHome(b, defOf(b.type))) continue; for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 2) { const x = b.x + dx, y = b.y + dy; if (w.inb(x, y) && test(y * n + x)) { best = { x: b.x, y: b.y }; bp = b.people; dy = 9; break; } } } return best; }

/** Things that have happened since the last look: [{ cause, at, touched, ask }], the heaviest first. */
export function* causes(sim, was, now) {
  const { world: w, state } = sim, n = w.size, out = [], can = id => !unfit(state, { kind: 'law', key: id, op: 'is', value: 1 }) && !state.ordinances[id], law = l => { const id = (l || []).find(can); return id ? { kind: 'law', key: id, value: 1 } : null; }, add = (cause, at, ask, r) => { if (!at) return; const touched = around(sim, at.x, at.y, r); if (touched >= 60 && touched >= Math.min(400, state.population * 0.02)) out.push({ cause, at: { x: at.x, y: at.y }, touched, ask }); };
  for (const b of now.fresh.slice(-6)) { const cause = BY_TYPE[b.type]; add(cause, b, law(CURE[cause]) && b.id % 3 ? law(CURE[cause]) : { building: b.id }); yield; }
  if (now.high >= was.high + 8) add('highway', nearest(sim, i => w.net[i] & NET.HIGHWAY), { tool: 'highway' }, 10);
  if (now.air >= was.air + 12 && now.slab !== null) add('airport', { x: now.slab % n, y: (now.slab / n) | 0 }, law(CURE.airport) || { tool: 'z_air' }, 24);
  if (!state.disasters.length) for (const key in was.homes) { // houses that are no longer there and left no rubble: somebody has pulled them down
    const less = was.homes[key] - (now.homes[key] || 0) - (now.left[key] || 0); /* left by themselves is another matter */ if (less < 8 || Object.keys(now.homes).length >= 64 && !now.homes[key]) continue; const [qx, qy] = key.split('_').map(Number), x0 = qx * SIDE + w.ox, y0 = qy * SIDE + w.oy; let rubble = false; for (let y = Math.max(w.y0, y0); y < Math.min(w.y1, y0 + SIDE) && !rubble; y++) for (let x = Math.max(w.x0, x0); x < Math.min(w.x1, x0 + SIDE); x++) { const h = w.hazard[y * n + x]; if (h === HAZ.RUBBLE || h === HAZ.FIRE) { rubble = true; break; } }
    if (!rubble) add('demolition', { x: clamp(x0 + SIDE / 2, w.x0, w.x1 - 1), y: clamp(y0 + SIDE / 2, w.y0, w.y1 - 1) }, { tool: 'bulldoze' });
  }
  const alive = new Set(now.schools.map(q => q.id)); for (const q of was.schools) if (!alive.has(q.id) && now.schools.length < 60 && !now.schools.some(p => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < 36)) add('closed', q, { build: 's_school' });
  return out.sort((a, b) => b.touched - a.touched);
}
/** A rule of a district that weighs on those who live there: only for the strict ones. */
export function rules(sim) { const d = sim.state.districts?.list || []; for (const q of d) { const r = q.rules || {}, hard = ['tax_r', 'rentals', 'height', 'historic'].find(k => (k === 'tax_r' ? r[k] >= 3 : k === 'rentals' ? r[k] === 0 : k === 'height' ? r[k] <= 1 : r[k])); if (hard) return { district: q.id, rule: hard, name: q.name }; } return null; }
/** People who miss something and have waited long enough. Draws once a month, and only if nobody else is in the square. */
export function lacking(sim) {
  const { state, rng, world: w } = sim, n = w.size; if (state.population < 800 || !rng.chance(LACK)) return null;
  if (state.taxes.R >= 12 && rng.chance(0.5)) { const at = crowd(sim, () => 1); return at && { cause: 'taxes', at, touched: around(sim, at.x, at.y, 20), ask: { kind: 'tax', key: 'R', value: Math.max(8, Math.floor(state.taxes.R) - 2) } }; }
  const poll = state.poll?.issues || [], l = Object.keys(FAR).filter(k => poll.some(q => q.id === k && q.weight > 0.12)); if (poll.some(q => q.id === 'leisure' && q.weight > 0.1)) l.push('leisure'); if (!l.length) return null; const cause = rng.pick(l);
  if (cause === 'leisure') { const at = crowd(sim, () => 1); return at && { cause, at, touched: around(sim, at.x, at.y, 12), ask: { build: 'p_big' } }; }
  const [field, build] = FAR[cause], at = crowd(sim, i => Math.max(0, 90 - w[field][i])); return at && { cause, at, touched: around(sim, at.x, at.y, 12), ask: { build } };
}
function crowd(sim, need) { const { world: w } = sim, by = new Map(); for (const b of w.buildings.values()) { if (!(b.people > 0) || !isHome(b, defOf(b.type))) continue; const v = b.people * need(b.y * w.size + b.x), key = (b.x >> 3) + (b.y >> 3) * 65536; if (!(v > 0)) continue; const q = by.get(key); if (!q) by.set(key, { v, x: b.x, y: b.y, p: b.people }); else { q.v += v; if (b.people > q.p) { q.p = b.people; q.x = b.x; q.y = b.y; } } } let best = null; for (const q of by.values()) if (!best || q.v > best.v) best = q; return best && { x: best.x, y: best.y }; }

/** What they ask, in words that say when it is done. */
export function askText(ask, { world } = {}) {
  if (ask.kind) return choiceText({ op: ask.kind === 'law' ? 'is' : ask.kind === 'tax' ? 'max' : 'min', ...ask }); if (ask.building) { const b = world?.buildings.get(ask.building); return b ? `Togliere «${defOf(b.type)?.name}» da qui` : 'Togliere quell\'edificio da qui'; }
  if (ask.build) return `Costruire «${defOf(ask.build)?.name}» entro ${REACH_OF(ask.build)} caselle da qui`; if (ask.rule) return 'Togliere quella regola dal quartiere'; if (ask.tool === 'bulldoze') return 'Per un anno non abbattere altre case'; if (ask.tool) return `Per un anno non costruire altro con «${TOOLS[ask.tool]?.name || ask.tool}»`; return 'Essere ascoltati';
}
const REACH_OF = type => Math.max(6, Math.min(13, defOf(type)?.radius || 10));
export const asChoice = ask => (ask?.kind ? { kind: ask.kind, key: ask.key, op: ask.kind === 'law' ? 'is' : ask.kind === 'tax' ? 'max' : 'min', value: ask.value } : null);
/** Has it been done? For a thing not to do, only when the time is over. */
export function done(sim, g, { over = false, broken = false } = {}) {
  const { state } = sim, a = g.ask || {}; if (a.kind) return holds(state, asChoice(a)); if (a.building) return !sim.world.buildings.has(a.building); if (a.build) return !!g.at && count(sim, a.build, g.at.x, g.at.y, REACH_OF(a.build)) > (g.had || 0); if (a.rule) { const d = (state.districts?.list || []).find(q => q.id === a.district); return !d || d.rules?.[a.rule] === undefined; } return over && !broken;
}
/** A new committee, or null when there are enough, or when they have just spoken of the same thing. */
export function found(sim, p, c) {
  const { state, rng } = sim, today = state.totalDays, l = p.groups || []; if (l.filter(g => g.state === 'open').length >= ACTIVE || l.some(g => g.cause === c.cause && (g.state === 'open' || today - (g.born ?? 0) < QUIET))) return null; if (c.ask.build && l.some(g => g.state === 'open' && g.ask?.build === c.ask.build)) return null; /* two tables for the same school */ if (c.ask.kind && holds(state, asChoice(c.ask))) return null; if (c.ask.kind && (p.binds || []).some(b => b.kind === c.ask.kind && b.key === c.ask.key)) return null; const names = GROUPS[c.cause], used = new Set(l.map(g => g.name)), name = names.find(q => !used.has(q)) || rng.pick(names);
  const g = { id: p.seq++, name, cause: c.cause, signs: Math.max(12, Math.round(c.touched * 0.08)), born: today, until: today + ANSWER, at: { ...c.at }, ask: c.ask, state: 'open' }; if (c.ask.build) g.had = count(sim, c.ask.build, c.at.x, c.at.y, REACH_OF(c.ask.build)); p.groups = [...l, g]; while (p.groups.length > 12) { const k = p.groups.findIndex(q => q.state !== 'open'); if (k < 0) break; p.groups.splice(k, 1); } return g;
}
export const birth = (g, sim) => ({ headline: `Nasce il ${g.name.replace(/^Comitato/, 'comitato')}`, body: `Il motivo: ${CAUSE[g.cause] || 'una scelta del municipio'}. Chiede una cosa sola: ${askText(g.ask, sim).replace(/^./, c => c.toLowerCase())}. Hanno già firmato in ${fmt(g.signs)}.`, x: g.at.x, y: g.at.y });
