// A - Quartieri (docs/VITA.md, 2). The numbers of the tiles are in world.district, the records in state.districts.
// Every function below is called by src/core/life/index.js, and only while the slot exists. The numbers of the rules, and the words that explain them, are in districts-rules.js.
import { NET, ZONE_SECTOR } from '../constants.js';
import { defOf } from '../sim/shared.js';
import { clamp, clamp01 } from '../sim/util.js';
import { figures } from './areas.js';
import { K, STYLES, styled, familyOf, STYLE_IDS, taxOf, costOf } from './districts-rules.js';
import { nameKey } from './districts-draw.js';
import { TRADES } from './vocation-table.js';
import { guarded, upkeepOf, liftedWeight, month as oldTown } from './heritage.js';

/** true once the feature is finished: until then nothing of it is offered to people or programs. */
export const ready = true;
/**
 * Whose business each command is and which ground it touches: see 1.6. dept: a department or f(game, input); areas: districts it is about; tiles: places it touches (null: not tied to the ground);
 * wider: districts that may get larger: when one of them is entrusted to somebody, whoever governs has to agree. */
export const commands = {
  districts: { dept: 'all' },
  create_district: { dept: 'piano' }, edit_district: { dept: 'piano' }, paint_district: { dept: 'piano', wider: (game, i) => (i.erase ? [] : [i.district]) }, merge_districts: { dept: 'piano', wider: (game, i) => [i.into] }, delete_district: { dept: 'piano' }, suggest_districts: { dept: 'piano' },
  set_district_rule: { dept: (game, i) => RULE_DEPT[i.rule] ?? null, areas: (game, i) => [i.district] },
};
/** Who decides a rule where nobody has been entrusted with the district. */
export const RULE_DEPT = { tax_r: 'sindaco', tax_c: 'sindaco', tax_i: 'sindaco', height: 'piano', style: 'piano', historic: 'piano', rentals: 'piano', calm: 'strade', quiet: 'servizi', green: 'verde', trade: 'piano', relief: 'sindaco' };

/** The record of a district, or of the one a tile belongs to. */
export const byId = (state, id) => state.districts?.list.find(d => d.id === id) ?? null;
export const districtAt = (game, i) => (game.world.district?.[i] ? byId(game.state, game.world.district[i]) : null);

/** The number of the district of a building: that of its first tile. */
const of = (game, b) => game.world.district?.[b.y * game.world.size + b.x] ?? 0;
const ruleAt = (game, i) => { const k = game.world.district?.[i]; return k ? byId(game.state, k)?.rules : undefined; };
const anyRule = (state, has) => { let l = null; for (const d of state.districts.list) if (d.rules && has(d.rules)) (l ??= []).push(d); return l; };

// ---- hooks (1.7)
/** Last look at a slot that has just been read from a save. */
export function check(slot, { world, state }) {
  const names = new Set(); for (const d of slot.list) {
    if (names.has(nameKey(d.name))) { const base = d.name.slice(0, 34); let q = 2; while (names.has(nameKey(`${base} ${q}`))) q++; d.name = `${base} ${q}`; } names.add(nameKey(d.name));
    if (d.rules && !state.vocation) delete d.rules.trade; if (d.rules && !d.rules.trade) delete d.rules.relief; // the two rules of the vocations go with them
    if (d.rules) { for (const k in d.rules) if (!d.rules[k] && k !== 'rentals' || k === 'style' && !Object.hasOwn(STYLES, d.rules[k])) delete d.rules[k]; if (!Object.keys(d.rules).length) delete d.rules; }
  }
  return slot;
}
/** Points added to the rate of the city for a building. key: 'R', 'C' or the industry. Quiet nights close the shops earlier: 3% less from them. In a trade district the firms of that trade pay less. */
export function taxPoints(game, b, key) {
  const r = byId(game.state, of(game, b))?.rules; if (!r) return 0; if (key === 'R') return r.tax_r || 0; const T = game.state.taxes; let p = key === 'C' ? r.tax_c || 0 : r.tax_i || 0;
  if (key === 'C' && r.quiet) p -= Math.max(0, T.C + p) * K.quietShops; return r.relief && b.trade && TRADES[b.trade]?.k === r.trade ? p - Math.max(0, (key === 'C' ? T.C : T.industries[key] ?? T.I) + p) * r.relief / 100 : p;
}
/** Highest level a building may reach here, 1..5. What is already higher stays. */
export function maxLevel(game, b, i) { const h = ruleAt(game, i)?.height; return h ? Math.max(b.level || 1, h) : 5; }
/** Two lots joined are a new building: it does not go up higher than the rule, even where the old ones were. */
export const tooHigh = (game, level, i) => { const h = game.state.districts && ruleAt(game, i)?.height; return !!h && level > h; };
/** Times the chance that something new sprouts on a free lot. */
export function sproutRate(game, sector, i) {
  const r = ruleAt(game, i); if (!r) return 1; let k = 1 - K.taxSprout * (r[{ R: 'tax_r', C: 'tax_c', I: 'tax_i' }[sector]] || 0);
  if (r.height <= 2) k *= K.lowSprout; if (r.style) k *= K.styleSprout; if (r.green && sector !== 'R') k *= 1 - K.greenSprout * r.green; return k;
}
/** The look of what is built on a tile, given the draw of the simulation (growth.js). */
export const dressed = (game, i, draw) => { const s = game.state.districts && ruleAt(game, i)?.style; return s ? styled(s, draw) : draw; };

const expected = new WeakMap(); // one array for each simulation: it is written again from the beginning each time
/** The traffic a driver expects on each street, in place of world.traffic, or null. Only for the searches: what is measured stays what it is. It may depend on world.traffic, world.district and the
 * rules, and on nothing else: it is worked out again when a city is opened, in the middle of a month too, and must come out the same. */
export function felt(sim) {
  const { world: w, state, n, area: A } = sim, l = w.district && anyRule(state, r => r.calm); if (!l) return null; const is = new Uint8Array(256); for (const d of l) is[d.id] = 1;
  let out = expected.get(sim); if (!out || out.length !== n * n) expected.set(sim, out = new Uint8Array(n * n));
  for (let y = A.y0; y < A.y1; y++) { const a = y * n + A.x0, b = y * n + A.x1; out.set(w.traffic.subarray(a, b), a); for (let i = a; i < b; i++) if (is[w.district[i]] && w.net[i] & NET.ROAD && out[i] < K.calmTraffic) out[i] = K.calmTraffic; } return out;
}
const homesOf = (state, d) => clamp01((d.f?.people || 0) / Math.max(1, state.population));
/** Changes the pull { R, C, I } before the ceilings: houses kept for who lives here. */
export function pull(sim, q) { for (const d of anyRule(sim.state, r => r.rentals < 100) || []) q.R += K.rentPull * (1 - d.rules.rentals / 100) * homesOf(sim.state, d); }
/** Visitors of the month, after the rules. */
export function visitors(sim, v) {
  let less = 0, quiet = 0; for (const d of sim.state.districts.list) { const r = d.rules; if (!r) continue; if (r.rentals < 100) less += K.rentTourism * (1 - r.rentals / 100) * homesOf(sim.state, d); if (r.quiet && d.f?.jobs > 0) quiet += K.quietTourism; }
  return v * (1 - Math.min(0.5, less)) * (1 - Math.min(K.quietMost, quiet));
}
/** A fraction that goes with the name of a tile, so that a small change of a whole number is right on average and does not move when the land grows. */
export const grain = (w, x, y) => (((x - w.ox) * 7 + (y - w.oy) * 11) & 15) / 16 + 1 / 32;
/** The data maps keep a part of what they were (store in sim/fields.js): a change that has to weigh e in the end is a smaller one each time. */
const lasting = (e, keep) => (1 - e) / (1 - keep * e); // of a factor 1 - e
/** After a data map has been worked out: 'coverage', 'pollution', 'density', 'value', 'crime', 'waste'. */
export function field(sim, name) {
  if (name !== 'pollution' && name !== 'value' && name !== 'crime') return; const { world: w, state, n, area: A } = sim, D = w.district; if (!D) return;
  const l = anyRule(state, name === 'pollution' ? r => r.calm || r.green : name === 'crime' ? r => r.quiet : r => r.quiet || r.green || r.style); if (!l) return; const all = new Float32Array(256), more = new Float32Array(256); let any = false; // more: only on some tiles, see below
  for (const { id, rules: r, f } of l) { if (name === 'pollution') { all[id] = K.greenAir * (r.green || 0); more[id] = r.calm ? K.calmAir : 0; } else if (name === 'crime') all[id] = K.quietCrime; else { all[id] = K.greenValue * (r.green || 0) + (r.style && f?.styled >= K.styleShare ? K.styleValue : 0); more[id] = r.quiet ? K.quietValue : 0; } any ||= all[id] > 0 || more[id] > 0; } if (!any) return;
  const layer = w[name], value = name === 'value', keep = name === 'crime' ? 0.6 : 0.45, plain = all.map(e => (value ? e * 0.4 : lasting(e, keep))), other = all.map((e, d) => (value ? (e + more[d]) * 0.4 : lasting(1 - (1 - e) * (1 - more[d]), keep))), rest = new Float32Array(16);
  for (let y = A.y0; y < A.y1; y++) { for (let k = 0; k < 16; k++) rest[k] = grain(w, k, y); for (let x = A.x0, i = y * n + x; x < A.x1; x++, i++) {
    const d = D[i], v = layer[i]; if (!d || !v || all[d] === 0 && more[d] === 0) continue; const q = (more[d] > 0 && (value ? ZONE_SECTOR[w.zone[i]] === 'R' : w.net[i] & NET.ROAD) ? other : plain)[d];
    if (value) { if (q) { const t = v + q + rest[x & 15]; layer[i] = t > 255 ? 255 : t; } } else if (q !== 1) layer[i] = v * q + rest[x & 15];
  } }
}
/** Yearly amounts of the budget. Only the lines of LIFE_LINES, and those already there. */
export function book(sim, income, expense) { let t = 0; for (const d of sim.state.districts.list) if (d.rules) t += costOf(d.rules, d.f?.streets || 0); expense.districts = t; }

/** An old town that has lost its rule is remembered for six months, as a building without its protection. */
export function worries(sim, w) { const k = liftedWeight(sim.state, sim.state.districts.lifted); if (k) w.heritage = (w.heritage || 0) + k; }

/** Before the poll of the month: figures of each district. A generator, in slices of a few hundred buildings. */
export function* month(sim) {
  const { world: w, state, game, n } = sim, D = w.district, list = state.districts.list; if (!state.heritage && list.some(d => d.rules?.historic)) { state.heritage = { fund: 100 }; yield* oldTown(sim); } /* its first month: the list of who works today was made before it was there */ if (!list.length) return;
  const tiles = new Int32Array(256), ways = new Int32Array(256), slice = Math.max(1, (4096 / (w.x1 - w.x0)) | 0), sums = new Map(list.map(d => [d.id, { d, income: 0, care: 0, homes: 0, styled: 0, style: STYLE_IDS.indexOf(d.rules?.style) + 1 }]));
  if (D) for (let y = w.y0; y < w.y1; y++) { for (let i = y * n + w.x0, to = y * n + w.x1; i < to; i++) { const k = D[i]; if (k) { tiles[k]++; if (w.net[i] & NET.ROAD) ways[k]++; } } if (y % slice === 0) yield; }
  const by = yield* figures(sim, b => D?.[b.y * n + b.x] || -1); let k = 0;
  for (const b of w.buildings.values()) {
    if ((++k % 500) === 0) yield; const q = sums.get(D?.[b.y * n + b.x]); if (!q) continue; const d = defOf(b.type); if (!d) continue; const key = d.sector === 'R' ? 'R' : d.sector === 'C' ? 'C' : b.sector ?? 'I'; q.income += taxOf(state, b, d, w.value[b.y * n + b.x], d.g ? taxPoints(game, b, key) : 0);
    if (state.heritage && guarded(game, b)) q.care += upkeepOf(game, b); if (d.sector === 'R') { q.homes++; if (q.style && familyOf(b) === q.style) q.styled++; }
  }
  const money = v => clamp(Math.round(v), -1e12, 1e12); for (const [id, { income, care, homes, styled: s }] of sums) {
    const d = byId(state, id); if (!d) continue; /* a command may have changed the records, or taken this one away, while this was counting */ const f = by.get(id);
    d.f = { tiles: tiles[d.id], people: f?.people ?? 0, jobs: f?.jobs ?? 0, ...(f && (f.people || f.jobs) ? { value: clamp(f.value, 0, 100), mood: clamp(f.mood, 0, 100), traffic: clamp(f.traffic, 0, 100) } : {}), streets: ways[d.id], styled: homes ? Math.round(s / homes * 100) : 0, income: money(income), expense: money(costOf(d.rules, ways[d.id]) + care), why: f?.why ?? [] };
  }
}
