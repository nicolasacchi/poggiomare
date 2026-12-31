// J - Vocazioni (docs/vita/J-vocazioni.md). What the city becomes known for. State in state.vocation; `trade` on grown shops, offices and workshops.
// The eight vocations, the constants, what each gives and takes, money and names are in vocation-table.js; what the window and the commands say is in vocation-view.js.
// The month: look at the firms (3.1), forces and strength of each vocation (3.2-3.5), a few firms change trade (3.6), levels, titles, turns, young firms, the large company (3.7-3.10).
import { SimRng, hashSeed, clamp, clamp01, florins, fmt } from '../sim/util.js';
import { defOf } from '../sim/shared.js';
import { rentFor, tightness } from '../modern/society.js';
import { FAMILIES } from '../modern/names.js';
import { table } from './country.js';
import * as desk from './desk.js';
import { P, VOC, VOCATIONS, TRADES, TRADES_OF, COMPANIES, RIVALS, inWorks, chapter, marketAt, flowOf, idleOf, feltMarket, valueOf, costOf, workersOf, paidOf, pushCost, active, eraPrice, companyName, titleFor, titleText } from './vocation-table.js';

export const ready = true;
export const commands = {
  vocation: { dept: 'all' }, set_vocation: { dept: 'sindaco' },
};
/** The slot of a city in which the system is switched on: at the founding, when the town is already lived in, or later. Only what a person decides is needed, the rest comes with the first month. */
export function begin(game, { later = false } = {}) { return { effort: 2, train: 100, since: game.state.totalDays }; }
/** The two rules of the districts go with the system. */
export function end(game) { for (const d of game.state.districts?.list || []) if (d.rules) { delete d.rules.trade; delete d.rules.relief; if (!Object.keys(d.rules).length) delete d.rules; } }
/** What goes when it is switched off, in Italian, one sentence each: for who is about to do it. */
export function leaving(game) {
  const V = game.state.vocation, out = ['Ogni bottega e ogni officina torna una ditta qualunque: quello che la città ha imparato va perso.']; if (!V?.v) return out;
  for (const { k, title } of rank(game.sim)) if (title) out.push(`Il nome «${title}» sparisce dai cartelli.`); if (V.goal) out.push(`La direzione «${VOCATIONS[V.goal].name}» si annulla.`); if (V.lead) out.push(`${V.lead.name} se ne va.`); return out;
}

// ------------------------------------------------------------------------------------------------ what the others may ask, neutral without the slot
/** The vocation of a firm by its trade, or null. */
export const of = b => TRADES[b?.trade]?.k ?? null;
/** Strength of a vocation, 0..1. */
export const strength = (sim, k) => sim.state.vocation?.v?.[k]?.power ?? 0;
/** The vocations of the city with at least a level, the strongest first: [{ k, level, strength, share, title }]. */
export function rank(sim) { const v = sim.state.vocation?.v; if (!v) return []; return VOC.filter(k => v[k]?.level).map(k => ({ k, level: v[k].level, strength: v[k].power, share: v[k].share || 0, title: v[k].title === undefined ? null : titleText(k, v[k].called) })).sort((a, b) => b.level - a.level || b.strength * b.share - a.strength * a.share || VOC.indexOf(a.k) - VOC.indexOf(b.k)); }
/** How much the city lives on one trade, 0..1: the sum of the squares of the shares. */
export const dependence = sim => sim.state.vocation?.sum?.dep ?? 0;

// ------------------------------------------------------------------------------------------------ hooks (docs/VITA2.md, 3)
/** May this building carry this trade? */
const sound = (b, d = defOf(b.type)) => { const t = TRADES[b.trade]; return !!t && !!d?.g && d.sector === t.host && (t.host === 'C' || b.sector === t.sector); };
/** What every trade has once it has been measured. A file from outside may lack some: the accounts would no longer be numbers. */
const BARE = Object.freeze({ craft: .04, fame: 0, share: 0, place: 0, chain: 0, zoned: 0, near: 0, market: 1, seed: 0, power: 0, lived: 0, level: 0 });
export function check(slot, { world, state }) {
  for (const b of world.buildings.values()) if (b.trade !== undefined && !sound(b)) b.trade = undefined; const at = id => world.buildings.get(id);
  for (const k in slot.v || {}) if (!VOC.includes(k)) delete slot.v[k]; for (const k in slot.v || {}) if (Object.keys(BARE).some(q => slot.v[k][q] === undefined)) slot.v[k] = { ...BARE, ...slot.v[k] }; if (slot.from > state.totalDays) delete slot.from; if (slot.lead?.id !== undefined && !at(slot.lead.id)) delete slot.lead.id; if (slot.young) slot.young = slot.young.filter(f => at(f.id));
  if (slot.bid && slot.bid.until > state.totalDays + P.BID_DAYS) delete slot.bid; if (slot.sum?.trades) for (const n in slot.sum.trades) if (!TRADES[n]) delete slot.sum.trades[n]; return slot;
}
export function effects(sim, fx) {
  const V = sim.state.vocation; if (!V.v) return; for (const k of VOC) { const q = flowOf(V, k); for (const key in q) if (key !== 'rent') fx[key] += q[key]; }
  if (V.lead && !leadSector(V.lead, sim.state) && sim.state.totalDays < V.lead.day + P.BOOST_DAYS) fx.demandC += .01;
}
export function factors(sim) { sim.automation *= idleOf(sim.state.vocation); }
/** For three years the industry of the large company sells better: who works for it opens beside it. */
export function market(sim, sector, d) { const L = sim.state.vocation.lead; return L && sim.state.totalDays < L.day + P.BOOST_DAYS && leadSector(L, sim.state) === sector ? d + P.LEAD_BOOST : d; }
/** The first industry of the vocation that was there when the company came; null: it lives in offices. */
const leadSector = (L, s) => { const y = s.year - (s.totalDays - L.day) / 360; return TRADES_OF[L.k].find(t => t.sector && y >= t.from)?.sector ?? null; };
/** A building goes for good: the company moves to another one next month, a young firm closes. What is rebuilt goes through held and handed. */
export function gone(game, b) { const V = game.state.vocation; if (V.lead?.id === b.id) delete V.lead.id; if (V.young?.some(f => f.id === b.id)) { V.young = V.young.filter(f => f.id !== b.id); (V.sum ??= {}).shut = (V.sum.shut || 0) + 1; } }
/** For growth.js, before some lots are torn down for a larger building: what the people who work there know how to do. */
export function held(game, ids) {
  const V = game.state.vocation; if (!V) return null; const w = game.world, sum = {}; for (const id of ids) { const b = w.buildings.get(id); if (b) sum[b.trade || 0] = (sum[b.trade || 0] || 0) + (b.people || 0) + .001; }
  let trade = 0, most = 0; for (const n in sum) if (sum[n] > most) { most = sum[n]; trade = +n; } return { trade, lead: !!V.lead && ids.includes(V.lead.id), young: (V.young || []).filter(f => ids.includes(f.id)) };
}
/** And afterwards: the new building takes the trade most of them had, the large company and the first of the young firms. */
export function handed(game, h, b) {
  if (!h) return; const V = game.state.vocation, t = TRADES[h.trade]; if (t && defOf(b.type).sector === t.host) { if (t.sector) b.sector = t.sector; b.trade = h.trade; game.emit('building', { op: 'change', b, patch: { trade: b.trade } }); }
  if (h.lead && V.lead) V.lead.id = b.id; if (h.young.length) { (V.young ??= []).push({ ...h.young[0], id: b.id }); V.young.sort((p, q) => p.id - q.id); V.sum.shut = Math.max(0, (V.sum.shut || 0) - 1); }
}
export function book(sim, income, expense) {
  const { state } = sim, v = valueOf(state), c = costOf(state, desk.lean(sim)); let net = v.lead - v.grief, out = c.push + c.lead; for (const k in v.trades) net += v.trades[k]; for (const k in c.turn) out += c.turn[k];
  income.vocation = Math.max(0, net); expense.vocation = out + Math.max(0, -net);
}
export function worries(sim, w) { const v = sim.state.vocation.v; for (const k in v || {}) if (v[k].crisis && (v[k].lived || 0) > P.NOTICED) w.mestieri = (w.mestieri || 0) + .1 * Math.min(1, v[k].lived / .25); }

// ------------------------------------------------------------------------------------------------ one look at the town
const SIDE = 4096, cellOf = (w, b) => (((b.y - w.oy) >> 3) + SIDE / 2) * SIDE + ((b.x - w.ox) >> 3) + SIDE / 2;
const around = (cells, c) => { let t = 0; for (let y = -SIDE; y <= SIDE; y += SIDE) for (let x = -1; x <= 1; x++) t += cells.get(c + y + x) || 0; return t; };
const CLEAN = /^pp_(hydro|wind|solar|tidal|geo|wave|deep|offshore|fusion)$/, HEADS = ['C', 'conserve', 'telai', 'fornaci', 'fonderie', 'saponi', 'cantieri', 'officine', 'strumenti', 'alghe'];
/** Everything the month needs, counted once; nothing is written. bad: buildings whose trade makes no sense any more. */
export function* look(sim) {
  const { state: s, world: w } = sim, n = w.size, D = { W: 0, C: 0, n: {}, wv: {}, tr: {}, sec: {}, cells: {}, bld: {}, firms: [], clean: 0, all: 0, zones: new Map(), zoned: {}, room: {}, relief: {}, bad: [] }; let i = 0;
  for (const k of VOC) { D.wv[k] = D.n[k] = D.zoned[k] = D.room[k] = 0; D.cells[k] = new Map(); } for (const d of s.districts?.list || []) if (d.rules?.trade) { D.zones.set(d.id, d.rules.trade); D.relief[d.rules.trade] = Math.max(D.relief[d.rules.trade] || 0, d.rules.relief || 0); }
  for (const b of w.buildings.values()) {
    if ((++i % 500) === 0) yield; const d = defOf(b.type); if (!d || b.abandoned) continue;
    if (!d.g) { if (b.powered || d.power >= 0) D.bld[b.type] = (D.bld[b.type] || 0) + 1; if (d.power > 0) { const o = b.output ?? d.power; D.all += o; if (CLEAN.test(b.type)) D.clean += o; } continue; }
    if (d.sector === 'R') continue; const p = b.people || 0, zone = D.zones.size ? D.zones.get(w.district?.[b.y * n + b.x]) ?? null : null, c = cellOf(w, b); D.W += p; if (d.sector === 'I') D.sec[b.sector] = (D.sec[b.sector] || 0) + p; else D.C += p; if (zone) D.room[zone] += p;
    D.firms.push({ b, d, c, zone }); if (b.trade === undefined) continue; if (!sound(b, d)) { D.bad.push(b); continue; }
    const k = TRADES[b.trade].k; D.wv[k] += p; if (p) D.n[k]++; D.tr[b.trade] = (D.tr[b.trade] || 0) + p; D.cells[k].set(c, (D.cells[k].get(c) || 0) + p); if (zone === k) D.zoned[k] += p;
  }
  return D;
}
/** What the ground is like: a tile in nine, once a year. */
function* ground(sim) { const { world: w, area: A, n } = sim; let open = 0, hill = 0, all = 0; for (let y = A.y0; y < A.y1; y += 3) { for (let x = A.x0; x < A.x1; x += 3) { const i = y * n + x; if (w.water[i]) continue; all++; if (!w.bld[i] && !w.zone[i] && !w.net[i]) open++; if (w.minH(x, y) > w.seaLevel + 5) hill++; } if ((y - A.y0) % 48 === 0) yield; } return { open: all ? open / all : 0, hill: all ? hill / all : 0 }; }

/** Place, 0..1: what the land and the town offer. As parts, [part, value 0..1, weight, name], so that the window can say which one is missing. */
export function placeParts(sim, k, land = sim.state.vocation.sum) {
  const { state: s } = sim, A = s.averages, sea = A.sea || 0, coast = clamp01(sim.coastShare / .2), air = clamp01(1.25 - A.pollution / 60), safe = clamp01(1.4 - A.crime / 60), eq = clamp01(s.eq / Math.max(1, sim.eraEq) - .35), links = clamp01(sim.linkCount / 3), value = clamp01((A.value - 40) / 110), open = clamp01((land?.open || 0) / .5), hill = clamp01((land?.hill || 0) / .35);
  switch (k) {
    case 'motori': return [['links', links, .4], ['eq', eq, .3], ['open', open, .3]]; case 'digitale': return [['eq', eq, .45], ['value', value, .2], ['safe', safe, .15], ['links', links, .2]];
    case 'mare': return coast === 0 ? [['coast', 0, 1]] : [['coast', coast, .6], ['port', clamp01(.4 + sim.portPower / 30), .4]]; case 'sapori': return [['open', open, .35], ['air', air, .3], ['coast', coast, .15], ['thirst', 1 - clamp01((s.water.shortage || 0) * 3), .2]];
    case 'salute': return [['eq', eq, .45], ['air', air, .25], ['health', clamp01(A.health / 130), .3]]; case 'arte': return [['value', value, .3], ['culture', clamp01(sim.cultureReach), .3], ['safe', safe, .2], ['view', Math.max(coast, hill), .2]];
    case 'turismo': return [['coast', coast, .4], ['sea', sea * coast, .2], ['air', air, .15], ['safe', safe, .1], ['hill', hill, .15]]; default: return [['hill', hill, .3], ['coast', coast, .3], ['eq', eq, .2], ['open', open, .2]];
  }
}
/** Supply chain, 0..1: who works beside it. The same form. D: the look of the month. */
export function chainParts(sim, k, D) {
  const { state: s } = sim, B = D.bld, w = Math.max(60, D.wv[k]), sec = (q, per) => clamp01((D.sec[q] || 0) / (w * per)), has = (t, per) => (B[t] || 0) * per / w, S = sim.services, pop = s.population, teach = clamp01(Math.max(S.collegeRatio, (B.v_istituto || 0) * 2400 / Math.max(1200, pop)));
  const fun = clamp01(sim.leisure / Math.max(2000, pop * 1.4)), guests = clamp01(s.tourism / Math.max(300, pop * .05)), links = clamp01(sim.linkCount / 2);
  switch (k) {
    case 'motori': return [['fonderie', sec('fonderie', .35), .3], ['officine', sec('officine', .5), .2], ['teach', teach, .25], ['out', Math.max(links, clamp01(sim.portPower / 20)), .25]];
    case 'digitale': return [['fibre', s.year < 1999 ? links : s.modern?.fibreCover || 0, .3], ['teach', teach, .3], ['compute', clamp01(has('v_calcolo', 700) + has('m_datacenter', 2500) + has('m_datasea', 1500)), .2], ['strumenti', sec('strumenti', .25), .2]];
    case 'mare': return [['port', clamp01(sim.portPower / 16), .35], ['telai', sec('telai', .25), .2], ['fonderie', sec('fonderie', .2), .2], ['moor', clamp01(has('p_marina', 500) + has('t_ferry', 350)), .25]];
    case 'sapori': return [['conserve', sec('conserve', .3), .3], ['fields', clamp01(Math.max((s.vocation.sum?.open || 0) / .45, 3 * table(sim))), .3], ['fun', fun, .2], ['guests', guests, .2]];
    case 'salute': return [['care', clamp01(S.healthRatio), .3], ['teach', teach, .3], ['saponi', sec('saponi', .3), .2], ['strumenti', sec('strumenti', .2), .2]];
    case 'arte': return [['culture', clamp01(sim.cultureReach), .35], ['fun', fun, .2], ['telai', sec('telai', .25), .2], ['guests', guests, .25]];
    case 'turismo': return [['sights', clamp01(has('p_beach', 160) + has('p_marina', 500) + has('s_museum', 400) + has('p_zoo', 500) + has('hw_belvedere', 400)), .35], ['arrive', clamp01((sim.linkCount + sim.airPower / 10 + (B.t_ferry || 0)) / 4), .25], ['shops', clamp01(D.C / Math.max(200, w * 2.5)), .2], ['safe', clamp01(1.5 - s.averages.crime / 40), .2]];
    default: return [['cleanPower', D.all ? D.clean / D.all : 0, .4], ['officine', clamp01(((D.sec.officine || 0) + (D.sec.strumenti || 0)) / (w * .5)), .25], ['teach', teach, .2], ['spare', clamp01((s.power.capacity / Math.max(1, s.power.demand) - 1) / .25), .15]];
  }
}
const total = parts => clamp01(parts.reduce((a, [, v, w]) => a + v * w, 0));
/** Seeds, 0..1. The building of its own is the heart of it: helpers and the buildings that serve every trade give at most a third together. add: one more of these, for the window. */
export function seedOf(D, k, add = null) { const V = VOCATIONS[k], n = t => (D.bld[t] || 0) + (add === t ? 1 : 0), need = Math.max(500, D.W * .12); return clamp01(.7 * clamp01(n(V.seed) * 1500 / need) + .1 * clamp01((V.aid ? n(V.aid) : 0) * 660 / need) + .15 * clamp01(n('v_istituto') * 1300 / need) + .1 * clamp01(n('v_fondo') * 1500 / need)); }
/** What the families of this town knew how to do before the game began: two trades come easier, two harder. From the seed alone. */
export function rootsOf(state) { const row = VOC.map(k => [k, hashSeed(`${state.seed}:radici:${k}`)]).sort((a, b) => a[1] - b[1] || VOC.indexOf(a[0]) - VOC.indexOf(b[0])); return Object.fromEntries(row.map(([k], i) => [k, i < 2 ? 1 + P.ROOTS : i >= VOC.length - 2 ? 1 / (1 + P.ROOTS) : 1])); }
/** One month of craft and name with the forces as they are: { craft, fame, power }. Used by the month and by the window, which looks ahead with it. */
export function learnt(q, k, { goal, train, lead, grown, learn }) {
  const V = VOCATIONS[k], e2 = (q.share || 0) ** 2, mine = k === goal, craftTo = clamp01(e2 / (e2 + P.E0 ** 2) * (.7 + .3 * learn) + .1 * q.seed + (mine ? .06 * train : 0)), up = V.pace * (1 + .4 * q.seed + (mine ? .35 * train : 0)) / P.UP, craft = q.craft + (craftTo - q.craft) * (craftTo > q.craft ? up : 1 / P.DOWN);
  const fameTo = clamp01(craft * (.35 + .3 * q.near + .3 * q.chain) + (lead === k ? .12 : 0) + (q.title !== undefined ? .08 : 0) + .03 * Math.min(3, grown)) * clamp01(.15 + .75 * q.market), fame = q.fame + (fameTo - q.fame) / (fameTo > q.fame ? P.NUP : P.NDOWN);
  return { craft, fame, power: clamp01(.4 * craft + .25 * fame + .35 * Math.sqrt(craft) * (.4 * q.near + .6 * q.chain)) };
}
export const learnOf = (state, k) => clamp01(1 - (VOCATIONS[k].skill - state.eq) / 60);
/** How much a direction chosen some time ago is heard, 0..1. */
export const heedOf = state => clamp01((state.totalDays - (state.vocation.from ?? -1e6)) / P.HEED);

// ------------------------------------------------------------------------------------------------ the month
const SEASON = { summer: 1.2, spring: 1.02, autumn: .92, winter: .72 }, r6 = v => Math.round(v * 1e6) / 1e6, r4 = v => Math.round(v * 1e4) / 1e4, hold2 = v => clamp(v, 0, 2);
export function* month(sim, { newYear } = {}) {
  const { state: s } = sim; if (!s.vocation || s.over) return; const D = yield* look(sim); if (!s.vocation) return; let land = null; if (newYear || s.vocation.sum?.open === undefined) land = yield* ground(sim); if (!s.vocation) return;
  const V = s.vocation, sum = V.sum ??= {}, day = s.totalDays, rng = new SimRng(V.rng ?? hashSeed(`${s.seed}:mestieri`)), lean = desk.lean(sim); V.v ??= {}; for (const b of D.bad) if (b.trade !== undefined && !sound(b)) { b.trade = undefined; sim.game.emit('building', { op: 'change', b, patch: { trade: undefined } }); } if (land) { sum.open = r4(land.open); sum.hill = r4(land.hill); }
  sum.work = Math.round(Math.max(D.W, (sum.work || 0) * P.HELD)); sum.trades = Object.fromEntries(Object.entries(D.tr).filter(q => q[1] > 0)); sum.season = SEASON[s.weather.season] ?? 1; const W = Math.max(P.LEAST_W, sum.work), roots = rootsOf(s), goal = active(s) ? V.goal : null, train = goal && !lean ? V.train / 100 : 0, effort = goal ? (lean ? 1 : V.effort) : 0, heed = heedOf(s), A = {}; let sumA = 0;
  // --- the forces, one vocation after the other
  for (const k of VOC) {
    const T = VOCATIONS[k], q = V.v[k] ??= { craft: .04, fame: 0 }, w = D.wv[k]; q.share = r4(Math.min(2, w / W)); q.place = r4(total(placeParts(sim, k, sum))); q.chain = r4(total(chainParts(sim, k, D))); q.zoned = Math.round(D.zoned[k]);
    const H = clamp(w * .4, 120, 2500); let near = 0; for (const [c, x] of D.cells[k]) near += x * Math.min(1, around(D.cells[k], c) / H); q.near = w > 0 ? r4(clamp01(near / w * (1 + .25 * D.zoned[k] / w)) * clamp01(w / 120)) : 0;
    q.cyc = r6(clamp((q.cyc || 0) * .975 + (rng.next() - .5) * .07 * T.shock, -.4, .3)); const level = s.times?.level || 0; // with F the seasons of the economy do a part of what chance did alone
    q.market = r4(hold2(marketAt(k, s.year + s.month / 12, q.turn || 0) * (1 + q.cyc * (s.times ? .5 : 1)) * (1 + .18 * T.shock * level) + (q.shield > day ? P.SHIELD_GAIN : 0))); q.seed = r4(seedOf(D, k));
    const learn = learnOf(s, k), up = learnt(q, k, { goal, train, lead: V.lead?.k, grown: (V.young || []).filter(f => f.k === k && f.big).length, learn }); q.craft = r6(up.craft); q.fame = r6(up.fame); q.power = r4(up.power);
    const zone = D.room[k] ? (P.ZONE + P.RELIEF * (D.relief[k] || 0)) * clamp01(D.room[k] / 200) : 0, pull = roots[k] * q.market * (.12 + .88 * q.place) * (.3 + .9 * q.power) * (1 + (k === goal ? P.PUSH[effort] * heed : 0) + P.SEED * q.seed + zone + (V.lead?.k === k ? P.LEAD : 0)) * (.55 + .45 * learn); A[k] = s.population < 900 ? pull * .5 : pull; sumA += A[k] ** 2;
  }
  V.rng = rng.s; yield* move(sim, D, W, A, sumA); if (!s.vocation) return; outcomes(sim, D);
}
/** Workshops, offices and shops change trade a few at a time: towards the target share, where the like already are. Nobody is dismissed: a firm that leaves its trade is an ordinary one again. */
function* move(sim, D, W, A, sumA) {
  const { state: s, world: w, game } = sim, free = Object.fromEntries(HEADS.map(h => [h, []])), alive = b => w.buildings.get(b.id) === b, year = s.year; let retool = 1; for (const f of D.firms) if (!f.b.trade && f.b.people > 0) free[f.d.sector === 'C' ? 'C' : f.b.sector]?.push(f);
  const set = (b, patch) => { Object.assign(b, patch); if (patch.trade === undefined) b.trade = undefined; game.emit('building', { op: 'change', b, patch }); };
  for (const k of [...VOC].sort((a, b) => A[b] - A[a] || VOC.indexOf(a) - VOC.indexOf(b))) {
    yield; const V = s.vocation; if (!V) return; const q = V.v[k], turn = q.turn || 0, target = P.CAP * A[k] ** 2 / (1 + sumA), open = TRADES_OF[k].filter(t => year >= t.from && (t.chapter !== 2 || turn > .05)), weight = t => t.w * (t.chapter === 1 ? 1 - turn : t.chapter === 2 ? turn : 1), all = open.reduce((a, t) => a + weight(t), 0) || 1;
    const lack = open.map(t => [t, target * W * weight(t) / all - (D.tr[t.n] || 0)]).sort((a, b) => b[1] - a[1] || a[0].n - b[0].n), cells = D.cells[k], score = f => Math.min(1, around(cells, f.c) / 300) * 2 + (f.zone === k ? 2 : 0) + (f.d.grow[1] === 'H' ? .3 : 0) - (f.b.id % 97) * 1e-4; let room = W * clamp(target - q.share, -P.MOVE, P.MOVE);
    if (room > 0) for (const [t, miss] of lack) {
      if (room <= 0 || miss < 4) continue; const pick = list => { let best = null, top = -1; for (const f of list) { if (f.b.trade || f.b.people > Math.max(miss * 1.6, 30) || !alive(f.b) || t.host === 'I' && f.b.sector !== t.sector && (s.industries[f.b.sector]?.demand ?? 1) >= 1.05) continue; const v = score(f); if (v > top) { top = v; best = f; } } return best; };
      let f = pick(free[t.sector ?? 'C']); if (!f && t.sector && retool > 0) { f = pick(HEADS.slice(1).flatMap(h => free[h])); if (f) retool--; } if (!f) continue; // one workshop a month in the whole city changes its machines for another trade: those that sell badly
      set(f.b, { ...(t.sector && f.b.sector !== t.sector ? { sector: t.sector } : {}), trade: t.n }); D.tr[t.n] = (D.tr[t.n] || 0) + f.b.people; room -= f.b.people;
    }
    // what is too much goes back to ordinary, the loneliest first, as fast as it may come
    const over = lack.filter(([, m]) => -m > Math.max(20, .12 * target * W)); let back = q.share > target * 1.12 ? W * P.MOVE : over.length ? 1 : 0;
    if (back > 0) { const ids = new Set((over.length ? over : lack).map(o => o[0].n)), own = D.firms.filter(f => ids.has(f.b.trade) && alive(f.b)).map(f => [score(f), f.b]).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id); for (const [, b] of own) { if (back <= 0) break; back -= Math.max(1, b.people || 0); set(b, { trade: undefined }); } }
  }
}
/** What comes of it: memory, levels, titles, turns, crises; then the young firms and the large company. */
function outcomes(sim, D) {
  const { state: s } = sim, V = s.vocation, sum = V.sum, day = s.totalDays, lean = desk.lean(sim), rng = new SimRng(V.rng); let dep = 0, best = null;
  for (const k of VOC) {
    const q = V.v[k], w = D.wv[k]; dep += q.share ** 2; q.lived = r6(Math.max(q.share, (q.lived || 0) * P.FORGET)); const f = Math.max(0, q.lived - P.NOTICED) * clamp01((.75 - q.market) / .4); if (f > .001) q.grief = r4(f); else delete q.grief; // those hands do not turn to something else at once
    let level = q.share < .04 ? 0 : P.LEVEL.filter(t => q.power >= t).length; if (level > 2 && (q.share < .1 || w < 300 || D.n[k] < P.FIRMS || VOC.filter(o => V.v[o].share > q.share).length > 1)) level = 2; if (level > 3 && (q.title === undefined || q.share < .15 || q.market < .8)) level = 3; q.level = level;
    if (level >= 3) { q.held = Math.min(P.TITLE_MONTHS, (q.held || 0) + 1); q.low = 0; } else { q.held = Math.max(0, (q.held || 0) - 2); if (q.title !== undefined && q.power < P.LOST_UNDER) q.low = Math.min(P.LOST_MONTHS + 1, (q.low || 0) + 1); }
    if (q.title === undefined && q.held >= P.TITLE_MONTHS && s.population > P.TITLE_PEOPLE) { q.title = day; q.called = titleFor(k, { hill: sum.hill || 0, coast: sim.coastShare, year: s.year }, hashSeed(`${s.seed}:nome:${k}`)); mark(sim, 'title', k, q.called); desk.thank(sim, P.THANKS); tell(sim, 'vocTitle', { k, title: titleText(k, q.called) }, 'good', true); }
    else if (q.title !== undefined && q.low > P.LOST_MONTHS) { tell(sim, 'vocLost', { k, title: titleText(k, q.called) }, 'bad', true); mark(sim, 'lost', k, q.called); delete q.title; delete q.called; q.low = q.held = 0; desk.thank(sim, -2); }
    if (!best || q.power * q.share > V.v[best].power * V.v[best].share) best = k;
    // the second chapter
    const now = chapter(k, 'old', s.year), next = chapter(k, 'neu', s.year); if ((q.turn || 0) < 1 && next > .3 && (next > now || q.stance)) {
      if (!q.stance && q.power > .42 && q.share > .07 && desk.since(sim, 'vocation') >= 180) desk.put(sim, { kind: 'voc_turn', data: { v: VOC.indexOf(k), n: Math.round(w) } });
      const r = q.stance === 'rinnova' && lean ? P.EASE : q.stance === 'difendi' && !(q.shield > day) ? P.EASE : P.TURN[q.stance] ?? P.EASE; q.turn = r6(Math.min(1, (q.turn || 0) + r * (.45 + .55 * clamp01(q.craft / .4)) * (.7 + .5 * q.seed) / P.TURN_MONTHS)); q.craft = r6(q.craft * (1 - .0012 * r)); if (q.turn >= 1 && q.share > .04) { mark(sim, 'turned', k); tell(sim, 'vocTurned', { k }, 'good'); }
    }
    const m = q.market; if (!q.crisis && q.power > .42 && q.share > .08 && m < .62) { q.crisis = true; mark(sim, 'crisis', k); tell(sim, 'vocCrisis', { k, n: fmt(w) }, 'bad'); } else if (q.crisis && (m > .8 || q.lived < .06)) delete q.crisis;
  }
  sum.dep = r4(Math.min(1, dep)); sum.best = best; young(sim, D, rng); company(sim, D, rng); V.rng = rng.s;
  // nobody has chosen, and one trade is standing out: once in a very long while the city asks whether to help it
  if (!V.goal && s.population > 2500 && desk.since(sim, 'vocation') >= 180) { const k = leaning(V); if (k) desk.put(sim, { kind: 'voc_lean', data: { v: VOC.indexOf(k), n: Math.round(D.wv[k]) } }); }
  const v = valueOf(s), c = costOf(s, lean); sum.gain = Math.round(Object.values(v.trades).reduce((a, x) => a + x, 0) + v.lead - v.grief); sum.cost = Math.round(c.push + c.lead + Object.values(c.turn).reduce((a, x) => a + x, 0));
}
const leaning = V => VOC.filter(k => V.v?.[k]?.power >= .25 && V.v[k].share >= .07).sort((a, b) => V.v[b].power * V.v[b].share - V.v[a].power * V.v[a].share)[0] ?? null;

/** What people will remember: for the window, the film and the gulf. */
function mark(sim, kind, k, n, at) { const l = sim.state.vocation.past ??= []; l.push({ day: sim.state.totalDays, kind, k, ...(n === undefined ? {} : { n }), ...(at ? { at: { x: at.x, y: at.y } } : {}) }); while (l.length > 40) l.shift(); }
/** The paper speaks of trades once in three months; a name won or lost always finds its page. */
function tell(sim, type, { k, ...data }, tone, always = false) {
  const { state: s } = sim, sum = s.vocation.sum; if (!always && s.totalDays - (sum.told ?? -1e6) < 90) return; sum.told = s.totalDays; const T = VOCATIONS[k]; desk.news(sim, type, { trade: T.name.toLowerCase(), city2: T.city, line: T.crisis, second: T.second, first: T.first, ...data, name: data.name ?? k }, tone);
}
/** Garages: born where there is craft and school, alive while the rent is low. */
function young(sim, D, rng) {
  const { state: s, world: w, modern: M, n } = sim, V = s.vocation, sum = V.sum, day = s.totalDays, l = V.young ??= [], tight = tightness(M), keep = [];
  for (const f of l) {
    const b = w.buildings.get(f.id), q = V.v[f.k], shut = why => { sum.shut = (sum.shut || 0) + 1; if (why) sum.dear = (sum.dear || 0) + 1; }; if (!b || b.abandoned) { shut(); continue; } if (f.big) { if (!rng.chance(.0012 + .006 * clamp01(.7 - q.market))) keep.push(f); continue; }
    const mine = w.district && s.districts ? s.districts.list.find(d => d.id === w.district[b.y * n + b.x])?.rules?.trade === f.k : false; f.rent = Math.round(rentFor(w.value[b.y * n + b.x], tight) * (mine ? .8 : 1) * 100) / 100; const dear = .03 * clamp01((f.rent - .8) / .5), dull = .01 * clamp01(.7 - q.market);
    if (rng.chance(.003 + dear + dull)) shut(dear > dull + .003); else { if (day - f.day > P.GROWN + 90 * (f.id % 20)) { f.big = true; sum.grown = (sum.grown || 0) + 1; q.fame = r6(Math.min(1, q.fame + .04)); mark(sim, 'grown', f.k, undefined, b); tell(sim, 'vocGrown', { k: f.k, name: f.name }, 'good'); } keep.push(f); }
  }
  V.young = keep; if (keep.length >= P.YOUNG || s.population <= P.YOUNG_PEOPLE) return; const list = VOC.filter(k => V.v[k].craft > .22 && V.v[k].market > .6), p = list.reduce((a, k) => a + .012 * V.v[k].craft * (.5 + V.v[k].seed), 0) * clamp(s.eq / Math.max(1, sim.eraEq), .5, 1.4); if (!list.length || !rng.chance(Math.min(.03, p))) return;
  const k = list[rng.int(list.length)], own = D.firms.filter(({ b }) => TRADES[b.trade]?.k === k && b.people < 60 && w.buildings.get(b.id) === b && V.lead?.id !== b.id && !keep.some(f => f.id === b.id)); if (!own.length) return; const { b } = own[rng.int(own.length)], words = TRADES[b.trade].words;
  keep.push({ id: b.id, k, name: `${words[rng.int(words.length)]} ${FAMILIES[rng.int(FAMILIES.length)]}`.slice(0, 40), day }); keep.sort((a, c) => a.id - c.id); sum.born = (sum.born || 0) + 1;
}

// ------------------------------------------------------------------------------------------------ the large company
/** People of the trade who would work for it. */
const jobsFor = (V, k) => Math.round(Math.min(clamp((V.sum?.work || 0) * .06, 60, 1500), .8 * workersOf(V, k)));
/** The chance to win the contest, in hundreds. */
export const oddsOf = (V, k, full) => Math.round(100 * clamp(.03 + .55 * V.v[k].power + .3 * V.v[k].place + (full ? .12 : 0), .08, .85));
/** What makes this town lose: the weakest of the reasons a company looks at. */
const WEAK = { links: 'là il treno arriva fino al cancello', eq: 'là hanno trovato più gente che ha studiato', open: 'là c’era più terra libera', value: 'là le vie sono più curate', safe: 'là di notte si gira tranquilli', coast: 'là il mare è davanti alla porta', port: 'là il porto è più grande', air: 'là si respira meglio', thirst: 'là l’acqua non manca mai', health: 'là ci si cura meglio', culture: 'là la sera c’è più da fare', view: 'là la vista è un’altra', sea: 'là il mare è più pulito', hill: 'là sulle colline tira più vento' };
function company(sim, D, rng) {
  const { state: s, world: w } = sim, V = s.vocation, day = s.totalDays, L = V.lead, B = V.bid;
  if (B && day >= B.until) {
    delete V.bid; const q = V.v[B.k], poor = !s.sandbox && s.funds < (B.pay || 0); // the money is taken only if they come, and only then it must be there
    if (!L && !poor && rng.next() * 100 < B.odds) { V.lead = { k: B.k, name: B.name, jobs: B.jobs, first: B.jobs, aid: B.aid || 0, until: day + P.TERMS, day, mood: 60 }; seat(D, V, w); sim.charge('vocation', B.pay || 0); mark(sim, 'won', B.k, B.jobs, w.buildings.get(V.lead.id)); tell(sim, 'vocWon', { k: B.k, name: B.name, n: fmt(B.jobs) }, 'good', true); }
    else { const weak = placeParts(sim, B.k).filter(p => WEAK[p[0]]).sort((a, b) => a[1] - b[1])[0]; mark(sim, 'missed', B.k, B.odds); tell(sim, 'vocMissed', { k: B.k, name: B.name, to: B.to, why: poor ? 'in cassa non c’erano i soldi promessi' : WEAK[weak?.[0]] ?? 'là hanno offerto di più' }, 'neutral', true); }
    return;
  }
  if (L) {
    const q = V.v[L.k], work = workersOf(V, L.k), rate = work ? paidOf(s, L.k) / work : .1; if (L.id === undefined) seat(D, V, w); const good = q.market - .75 + .5 * (q.power - .4) - 2 * (rate - .1) - (L.until < day ? .12 : 0); L.mood = r4(clamp(L.mood + 1.6 * good, 0, 100));
    L.jobs = Math.round(clamp(L.jobs + clamp(good * .02, -.01, .01) * (L.first || L.jobs), 0, Math.min(3000, (L.first || L.jobs) * 1.6)));
    if (L.leaving !== undefined ? day >= L.leaving : false) { q.fame = r6(q.fame * .85); desk.thank(sim, -3); mark(sim, 'gone', L.k, L.jobs); tell(sim, 'vocGone', { k: L.k, name: L.name, n: fmt(L.jobs) }, 'bad', true); delete V.lead; }
    else if (L.leaving === undefined && (L.mood < 12 || day > L.until + P.TERMS && rng.chance(.004))) { L.leaving = day + P.NOTICE; tell(sim, 'vocNotice', { k: L.k, name: L.name, n: fmt(L.jobs) }, 'bad', true); } return;
  }
  const k = active(s) ? V.goal : null, last = (V.past || []).findLast(p => p.kind === 'gone'); if (!k || B || s.population < 3000 || last && day - last.day < P.LEAD_REST || (s.times?.phase === 'down')) return; const q = V.v[k]; if (q.market < .85 || q.power < .3 || !rng.chance(.03)) return;
  const jobs = jobsFor(V, k), a = rng.int(RIVALS.length), b = (a + 1 + rng.int(RIVALS.length - 1)) % RIVALS.length, name = rng.int(COMPANIES); if (jobs < 40 || !desk.free(sim) || desk.since(sim, 'vocation') < 180) return; desk.put(sim, { kind: 'voc_lead', data: { v: VOC.indexOf(k), jobs, a, b, name } });
}
/** It takes the largest building of its trade that is not too large for it. */
function seat(D, V, w) { const L = V.lead; let best = null; for (const { b } of D.firms) if (TRADES[b.trade]?.k === L.k && w.buildings.get(b.id) === b && !b.abandoned && b.people <= L.jobs * 1.5 && !(V.young || []).some(f => f.id === b.id) && (!best || b.people > best.people || b.people === best.people && b.id < best.id)) best = b; if (best) L.id = best.id; }

// ------------------------------------------------------------------------------------------------ the questions
const cap = t => t[0].toUpperCase() + t.slice(1), nb = m => VOC[m.data.v], known = m => !!VOC[m.data?.v];
const yearsOfTurn = (q, r) => Math.max(1, Math.round((1 - (q.turn || 0)) * P.TURN_MONTHS / (r * (.45 + .55 * clamp01(q.craft / .4)) * (.7 + .5 * (q.seed || 0))) / 12));
export const kinds = {
  voc_lean: {
    needs: ['v', 'n'], valid: (sim, m) => known(m) && !sim.state.vocation.goal && !!sim.state.vocation.v?.[nb(m)],
    card(game, m) {
      const s = game.state, k = nb(m), T = VOCATIONS[k], a = Math.round(pushCost(s, 1, s.vocation.train)); return {
        title: `Sta diventando una città ${T.city}`, text: `${fmt(m.data.n)} persone vivono già di questo mestiere, e nessuno glielo ha chiesto. Il comune può dare una mano: scuole serali, un banco alle fiere, qualcuno che risponda a chi vuole aprire. ${T.good} ${T.bad}`, def: 'no',
        choices: [{ id: 'yes', label: 'Punta su questo', yearly: a, then: `La città prende la direzione «${T.name}», per ora con mano leggera. Si cambia quando si vuole in «Vocazione».` }, { id: 'no', label: 'Lascia che cresca da sé', then: 'Andrà avanti più piano, per conto suo. Non costa niente.' }],
      };
    },
    answer(sim, m, choice) { if (choice !== 'yes') return; const V = sim.state.vocation; V.goal = nb(m); V.effort = 1; V.from = sim.state.totalDays; },
  },
  voc_turn: {
    needs: ['v', 'n'], valid: (sim, m) => { const q = known(m) && sim.state.vocation.v?.[nb(m)]; return !!q && !q.stance && (q.turn || 0) < 1; },
    card(game, m) {
      const V = game.state.vocation, k = nb(m), T = VOCATIONS[k], q = V.v[k], a = Math.round(workersOf(V, k) * P.RENEW), b = Math.round(workersOf(V, k) * P.SHIELD), y = yearsOfTurn(q, P.TURN.rinnova), z = yearsOfTurn(q, P.EASE); return {
        title: `${cap(T.first)} hanno i giorni contati`, text: `${fmt(m.data.n)} persone in città sanno fare solo questo mestiere come si faceva una volta. Fuori si comincia a chiedere altro: ${T.second}.`, def: 'lascia',
        choices: [{ id: 'rinnova', label: 'Rinnova', yearly: a, then: `Si impara da capo in circa ${y === 1 ? 'un anno' : `${y} anni`}, e il comune paga i corsi finché dura. Per qualche tempo si venderà poco lo stesso, poi la città riparte con gli altri.` },
          { id: 'difendi', label: 'Difendi quello che c’è', yearly: b, then: 'Per otto anni si vende un po’ meglio. Poi il calo arriva lo stesso, solo più tardi.' }, { id: 'lascia', label: 'Lascia fare', then: `Non costa niente. Il nuovo arriva da solo, ma ci mette circa ${z} anni, e in mezzo ci sono anni magri.` }],
      };
    },
    answer(sim, m, choice) { const q = sim.state.vocation.v[nb(m)]; q.stance = choice; if (choice === 'difendi') q.shield = sim.state.totalDays + P.SHIELD_DAYS; },
  },
  voc_lead: {
    needs: ['v', 'jobs', 'a', 'b', 'name'], valid: (sim, m) => { const V = sim.state.vocation; return known(m) && V.goal === nb(m) && !V.lead && !V.bid && !!V.v?.[V.goal]; },
    card(game, m) {
      const s = game.state, V = s.vocation, k = nb(m), T = VOCATIONS[k], { jobs, a, b } = m.data, w = workersOf(V, k), gain = Math.round(w ? jobs * paidOf(s, k) / w * .7 * P.GUEST * Math.min(1.2, feltMarket(V, k)) * eraPrice(s.year) : 0), offer = part => ({ pay: Math.round(jobs * P.JOB * part), aid: Math.round(jobs * P.AID * part) }), one = offer(1), half = offer(.5), short = o => (s.sandbox || s.funds >= o.pay ? {} : { allowed: false, why: `In cassa non ci sono ${florins(o.pay)}.` });
      const says = (o, full) => `Probabilità ${oddsOf(V, k, full)}%. Solo se scelgono noi: ${florins(o.pay)} subito e ${florins(o.aid)} l’anno per dieci anni.`; return {
        title: `${companyName(k, m.data.name)} cerca casa`, text: `È una grande azienda: ${T.name.toLowerCase()}, nomi che si leggono anche fuori dal golfo. Guarda anche ${RIVALS[a] ?? RIVALS[0]} e ${RIVALS[b] ?? RIVALS[1]}. Prenderebbe a lavorare ${fmt(jobs)} persone del mestiere, con paghe più alte: circa ${florins(gain)} l’anno di tasse in più, e altri verrebbero ad aprirle accanto. Se un giorno il mercato cala, se ne va.`, def: 'no',
        choices: [{ id: 'full', label: 'Offerta piena', later: one.pay, then: says(one, true), ...short(one) }, { id: 'half', label: 'Offerta sobria', later: half.pay, then: says(half, false), ...short(half) }, { id: 'no', label: 'No, grazie', then: 'Andranno altrove. Forse un’altra verrà tra qualche anno.' }],
      };
    },
    answer(sim, m, choice) {
      if (choice === 'no') return; const V = sim.state.vocation, k = nb(m), full = choice === 'full', part = full ? 1 : .5, { jobs, a, b } = m.data;
      V.bid = { k, jobs, odds: oddsOf(V, k, full), until: sim.state.totalDays + P.BID_DAYS, name: companyName(k, m.data.name), to: RIVALS[(jobs + a) % 2 ? a : b] ?? RIVALS[0], full, pay: Math.round(jobs * P.JOB * part), aid: Math.round(jobs * P.AID * part) };
    },
  },
};

// ------------------------------------------------------------------------------------------------ for who comes back
const TOLD = { title: (p, V) => `Nel golfo ora la chiamano «${titleText(p.k, p.n)}».`, lost: p => `Il nome «${titleText(p.k, p.n)}» fuori non lo usa più nessuno.`, won: p => `Una grande azienda ha scelto la città: ${VOCATIONS[p.k].name.toLowerCase()}, ${fmt(p.n)} persone lavorano per lei.`, gone: p => `La grande azienda se n’è andata: ${fmt(p.n)} persone tornano alle ditte di prima, con paghe più basse.`, crisis: p => VOCATIONS[p.k].crisis, turned: p => `Il mestiere si è rinnovato: prima ${VOCATIONS[p.k].first}, ora ${VOCATIONS[p.k].second}.`, grown: () => 'Un’impresa nata in un garage è diventata grande.', missed: () => 'Una grande azienda ha scelto un’altra città.' }, WEIGHT = Object.keys(TOLD);
/** The largest thing that has happened since that day, in one Italian sentence, for who comes back; or null. */
export function summary(game, since) { const l = (game.state.vocation?.past || []).filter(p => p.day >= since && TOLD[p.kind]); if (!l.length) return null; const p = l.reduce((a, q) => (WEIGHT.indexOf(q.kind) <= WEIGHT.indexOf(a.kind) ? q : a)); return TOLD[p.kind](p); }
/** One line of the past, for the window. */
export const pastText = p => TOLD[p.kind]?.(p) ?? '';
export { inWorks };
