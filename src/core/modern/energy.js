// A day of electricity, hour by hour, worked out once a month for the season: who asks, who gives, what the batteries can move, what is thrown away.
// The daily power task of the simulation stays the only judge of blackouts. It compares one demand with one capacity, and that comparison is read here as
// the hour of the evening peak. This module finds the hour in which the margin is thinnest and hands back two sets of factors: how much of its usual
// demand each sector asks in that hour (`load`) and how much of its usual output each source gives (`out`). Nothing is counted twice, and a town with
// no panels, no batteries and no electric cars, fed by engines and boilers, gets factors of exactly one.
import { clamp, clamp01, curve } from '../sim/util.js';

const mean1 = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return a.map(v => v / m); };
const bell = (h, at, wide) => { const d = Math.min(Math.abs(h - at), 24 - Math.abs(h - at)); return Math.exp(-d * d / (2 * wide * wide)); };
const day = f => mean1(Array.from({ length: 24 }, (_, h) => f(h)));
/** How each use is spread over the day (mean one). */
export const SHAPE = {
  R: day(h => .45 + .35 * bell(h, 8, 1.6) + .3 * bell(h, 13, 2) + 1.05 * bell(h, 20, 2.4)),      // coffee, lunch, dinner and lamps
  C: day(h => .4 + 1.05 * bell(h, 11, 2.6) + 1.05 * bell(h, 17, 2.8)),                          // shops and offices with a pause at noon
  I: day(h => .75 + .5 * bell(h, 10, 3) + .45 * bell(h, 16, 3)),                                // two shifts and furnaces kept warm
  S: day(h => .95 + .12 * bell(h, 19, 4)),                                                      // hospitals, pumps, street lamps
  flat: new Array(24).fill(1),                                                                  // machines that never sleep
  evOpen: day(h => .22 + 2.4 * bell(h, 19, 2.1) + .25 * bell(h, 13, 2)),                        // plug in on coming home
  evNight: day(h => .15 + 2.2 * bell(h, 2.5, 2.2) + .35 * bell(h, 13, 2)),                      // wait for the small hours
  heat: day(h => .6 + .9 * bell(h, 7, 2) + .75 * bell(h, 20, 3)),
  roof: day(h => Math.max(0, Math.sin((h - 5.5) / 14 * Math.PI)) ** 1.4 * (h > 5.5 && h < 19.5 ? 1 : 0)),
  mirror: day(h => .56 + 1.15 * bell(h, 13, 3) + .3 * bell(h, 19.5, 2.2)),                      // mirrors with a tank of molten salt: less by night, never nothing
  wind: day(h => .97 + .12 * bell(h, 15, 4)),                                                   // the sea breeze of the afternoon
};
// One megawatt-hour a year of real consumption, in MW of the game at the average hour. A town of the game asks about 25 kW a head at the peak for the
// five MWh a year each resident really uses, homes, work and services together: every new use is scaled by that same measure.
export const MW_PER_MWH = .0036;
export const SEASON = { winter: { heat: 2.4, roof: .5, wind: .52, sun: .62 * .74, ac: 0 }, spring: { heat: .8, roof: 1.12, wind: .4, sun: .8, ac: .1 }, summer: { heat: .12, roof: 1.45, wind: .33, sun: 1.15 * .87, ac: 1 }, autumn: { heat: .68, roof: .93, wind: .42, sun: .8 * .77, ac: .15 } };
// tonnes of carbon dioxide for a MWh, and the order in which plants are called: what costs nothing to run first
export const PLANT = {
  pp_hydro: [0, 0], pp_tidal: [0, 0], pp_wave: [0, 0], pp_geo: [1, .05], pp_deep: [1, 0], pp_nuclear: [1, .01], pp_smr: [1, .01], pp_fusion: [1, 0], g_incin: [2, .5], import: [3, .22], pp_gas: [4, .4], pp_coal: [5, .92], pp_oil: [6, .72],
};
export const windOut = (type, wind) => type === 'pp_offshore' ? clamp(.36 + wind * .95, .12, 1.1) : clamp(.25 + wind * 1.1, 0, 1.25);
/** Imports lose carbon with the years like everybody's grid. */
const importCo2 = y => curve([[1950, .7], [1990, .55], [2020, .28], [2050, .05]], y);

/** How much more a town asks at the evening peak than the same town of 2010: cars and heat pumps come, roofs do not help after dusk. For whoever plans plants ahead. */
export const eveningPeak = y => curve([[2012, 1], [2030, 1.1], [2055, 1.28], [2075, 1.24], [2100, 1.2]], y);

/** What a plant gives on an ordinary day of the season. */
export function typicalOutput(b, d, S, wear) {
  if (b.type === 'pp_wind' || b.type === 'pp_offshore') return d.power * wear * windOut(b.type, S.wind);
  if (b.type === 'pp_solar') return d.power * wear * S.sun;
  if (b.type === 'pp_hydro') return d.power * wear;
  if (b.type === 'pp_wave') return d.power * wear * clamp(.35 + S.wind * 1.5, .2, 1.7);
  if (b.type === 'g_incin') return d.power * wear * clamp01(b.burn ?? 0);
  return d.power * wear;
}

/**
 * in: need {R,C,I,S,flat} (MW at the peak hour, as the power task counts them), extra {ev, heat, roof} (MW at the average hour), smart 0..1,
 * wind, sun (MW, average of the day), plants [[type, MW]], imports MW, bank {mw, mwh}, flex MW (electrolysers), season.
 */
export function dayBalance(q) {
  const { need, extra, smart = 0, wind, sun, plants, imports, bank, flex = 0 } = q, T = need.R + need.C + need.I + need.S + need.flat, H = 24;
  const base = h => need.R * SHAPE.R[h] + need.C * SHAPE.C[h] + need.I * SHAPE.I[h] + need.S * SHAPE.S[h] + need.flat;
  let top = 0; for (let h = 0; h < H; h++) top = Math.max(top, base(h));
  const k = top > 0 ? T / top : 1;                                                              // the usual peak is the demand the game already knows
  const evShape = h => SHAPE.evOpen[h] * (1 - smart) + SHAPE.evNight[h] * smart;
  const want = h => k * base(h) + extra.ev * evShape(h) + extra.heat * SHAPE.heat[h];
  const roof = h => extra.roof * SHAPE.roof[h];
  let steady = 0, firm = imports; const order = [];
  for (const [type, mw] of plants) { const [rank] = PLANT[type] || [4]; if (rank < 2) steady += mw; else { firm += mw; order.push([type, mw]); } }
  if (imports > 0) order.push(['import', imports]);
  order.sort((a, b) => PLANT[a[0]][0] - PLANT[b[0]][0]);

  const run = (kw, ks, kd) => {
    const L = [], W = [], S = [], R = [], bat = new Array(H).fill(0), used = new Array(H).fill(0), short = [];
    for (let h = 0; h < H; h++) { L.push(want(h) * kd); W.push(wind * SHAPE.wind[h] * kw); S.push(sun * SHAPE.mirror[h] * ks); R.push(roof(h) * ks); }
    const spare = h => W[h] + S[h] + R[h] + steady - L[h], gap = h => L[h] - W[h] - S[h] - R[h] - steady - firm;
    let peak = 0; for (let h = 1; h < H; h++) if (gap(h) > gap(peak) + 1e-9) peak = h;
    // batteries: a cycle a day. First what would be thrown away, then, if the evening falls short, some of the night's slack from any plant.
    let owed = 0, got = 0; const P = bank.mw, E = bank.mwh, EFF = .9; const charge = new Array(H).fill(0);
    for (let h = 0; h < H; h++) owed += Math.min(P, Math.max(0, gap(h)));
    if (P > 0) {
      for (let h = 0; h < H && got < E / EFF; h++) { const c = Math.min(P, Math.max(0, spare(h)), E / EFF - got); charge[h] = c; got += c; }
      const lack = Math.min(owed, E) / EFF - got; if (lack > 0) { let left = lack; for (const h of [...charge.keys()].sort((a, b) => gap(a) - gap(b))) { if (left <= 0) break; const c = Math.min(P - charge[h], Math.max(0, -gap(h) - charge[h]), left); if (c > 0) { charge[h] += c; got += c; left -= c; } } }
      let left = got * EFF;
      for (const h of [...charge.keys()].sort((a, b) => gap(b) - gap(a))) { if (left <= 0) break; const need = Math.max(0, gap(h)), room = Math.min(P, left, need > 0 ? need : Math.max(0, L[h] - W[h] - S[h] - R[h] - steady) * .8); if (room > 0 && !charge[h]) { bat[h] = room; left -= room; } }
    }
    let curtailed = 0, flexed = 0; const other = [], imp = [], by = {}; let co2 = 0, unserved = 0;
    for (let h = 0; h < H; h++) {
      let left = L[h] + charge[h] - bat[h] - W[h] - S[h] - R[h]; const st = clamp(left, 0, steady); left -= st; let o = st, i = 0;
      let waste = Math.max(0, -left);                                                           // steady plants throttle; wind and sun would be thrown away
      const el = Math.min(flex, waste); flexed += el; waste -= el; curtailed += waste; used[h] = el;
      left = Math.max(0, left);
      for (const [type, mw] of order) { const v = Math.min(left, mw); if (v <= 0) continue; left -= v; if (type === 'import') i += v; else o += v; by[type] = (by[type] || 0) + v; co2 += v * (type === 'import' ? importCo2(q.year) : PLANT[type][1]); }
      other.push(o); imp.push(i); short.push(left > .005 ? left : 0); unserved += short[h];
    }
    return { L, W, S, R, bat, charge, other, imp, short, peak, curtailed, flexed, co2, unserved, used, stored: got * EFF, total: L.reduce((a, v) => a + v, 0) };
  };
  const t = run(1, 1, 1), bad = run(.28, .3, 1.06), h = t.peak;
  // --- factors for the daily task, at the thinnest hour. At the usual peak the old demand counts exactly as before.
  const rest = T > 0 ? k * base(h) / T : 1, evening = extra.ev * evShape(h) + extra.heat * SHAPE.heat[h];
  const f = { R: need.R > .01 ? clamp(rest + (evening - roof(h) * (q.roofR ?? 1)) / need.R, .05, 6) : 1, C: need.C > .01 ? clamp(rest - roof(h) * (q.roofC ?? 0) / need.C, .05, 3) : 1, I: need.I > .01 ? clamp(rest - roof(h) * (q.roofI ?? 0) / need.I, .05, 3) : 1, S: rest };
  // what a battery can be trusted with at that hour: the evening's share, or four hours of whatever the slack of the day can fill
  const trustIn = r => {
    if (!(bank.mw > 0)) return 0; let slack = 0, hours = 0;
    for (let x = 0; x < H; x++) { const v = r.W[x] + r.S[x] + r.R[x] + steady + firm - r.L[x]; if (v > 0) slack += Math.min(bank.mw, v); else hours++; }
    return clamp01(Math.min(bank.mwh, slack * .9) / Math.max(1, Math.max(hours, bank.mwh / bank.mw) * bank.mw));
  };
  return { typical: t, bad, peakHour: h, load: f, out: { sun: SHAPE.mirror[h], wind: SHAPE.wind[h], battery: trustIn(t), calm: trustIn(bad) }, capacity: bank.mwh, steady, firm };
}
/** The twenty-four rows of the contract. `other` is what every other plant gives, `sun` includes the roofs; battery is negative while charging. */
/** The way back from saved rows: enough of a day to draw it again. */
export const dayOfRows = (rows, peak) => { const col = f => rows.map(f), none = rows.map(() => 0); return { peak, L: col(q => q.demand), W: col(q => q.wind), S: col(q => q.sun), R: none, other: col(q => q.other), bat: col(q => Math.max(0, q.battery)), charge: col(q => Math.max(0, -q.battery)), imp: col(q => q.import) }; };
export const hourRows = r => Array.from({ length: 24 }, (_, h) => { const n = v => Math.round(v * 10) / 10; return { demand: n(r.L[h]), wind: n(r.W[h]), sun: n(r.S[h] + r.R[h]), other: n(r.other[h]), battery: n(r.bat[h] - r.charge[h]), import: n(r.imp[h]) }; });
