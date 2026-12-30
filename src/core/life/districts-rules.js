// The rules of a district in numbers and in words (docs/VITA.md, 2.3): what each gives and what it costs, with the figures of this district. The simulation, the commands and the window all read this file, so that what is said is what happens.
import { NET, TAX_BITE, ZONE_SECTOR } from '../constants.js';
import { defOf } from '../sim/shared.js';
import { clamp, clamp01, curve, florins, fmt, dec } from '../sim/util.js';
import { VOCATIONS, TRADES, P } from './vocation-table.js';

/** The numbers of docs/VITA.md marked [c], measured there. */
export const K = Object.freeze({
  taxSprout: 0.06, lowSprout: 0.9, calmTraffic: 140, calmAir: 0.10, calmCost: 3, rentTourism: 0.5, rentPull: 0.03, styleValue: 2, styleShare: 60, styleSprout: 0.93, quietCrime: 0.06, quietValue: 3, quietShops: 0.03, quietTourism: 0.005, quietMost: 0.04, greenAir: 0.04, greenValue: 1, greenCost: 0.8, greenSprout: 0.04,
});
/**
 * Families of looks. variants: which of the eight looks of a lot the builders may choose; the family is written with the look itself (`variant` from 8 up), so what was built under a style keeps it and what was there before does not
 * change. tint, trim: the plaster and the shutters of its walls, for the renderer. */
export const STYLES = Object.freeze({
  calce: { name: 'Calce e azzurro', about: 'Muri imbiancati a calce e persiane azzurre.', variants: [1, 5], tint: '#fbf6ea', trim: '#2f7fae' },
  mattone: { name: 'Mattone a vista', about: 'Mattoni rossi, cornici chiare, infissi scuri.', variants: [0, 6], tint: '#b9654a', trim: '#e9dcc3' },
  pastello: { name: 'Facciate pastello', about: 'Una tinta diversa per ogni casa, tutte chiare.', variants: [2, 7], tint: null, trim: '#f7f2e6' },
  pietra: { name: 'Pietra di cava', about: 'Pietra grigia e dorata, persiane verde scuro.', variants: [3, 4], tint: '#c3b393', trim: '#3f5a45' },
});
export const STYLE_IDS = Object.keys(STYLES);
/** The look a lot takes after the usual draw. Without the rule it is the draw itself. */
export const styled = (style, draw) => { const k = STYLE_IDS.indexOf(style); return k < 0 ? draw : 8 * (k + 1) + STYLES[style].variants[draw % STYLES[style].variants.length]; };
/** Family of a look: 0 none, 1.. the place in STYLE_IDS. */
export const familyOf = b => { const k = (b.variant || 0) >> 3; return k <= STYLE_IDS.length ? k : 0; };

const street = v => (v & NET.ROAD ? 1 : 0), prices = new Map(), price = year => { let v = prices.get(year); if (v === undefined) prices.set(year, v = curve([[1900, 0.86], [1950, 1], [2000, 1.08], [2150, 1.2]], year)); return v; };
export { street };
/** What a grown building pays in a year, in the money of the day: the formula of the budget (projectTask in sim/economy.js). points: what its district adds. */
export function taxOf(state, b, d, value, points = 0) {
  if (b.abandoned) return 0; const v = value / 100, p = b.people || 0; let y;
  if (!d.g) y = d.housing ? p * 5.5 * state.taxes.R : 0;
  else if (d.sector === 'R') y = p * (3.4 + 2.5 * v) * Math.max(0, state.taxes.R + points); else if (d.sector === 'C') y = p * (4.9 + 3.3 * v) * Math.max(0, state.taxes.C + points);
  else y = p * (6.1 + 1.2 * v) * clamp(0.55 + 0.45 * (state.industries[b.sector]?.demand ?? 1), 0.3, 1.5) * Math.max(0, (state.taxes.industries[b.sector] ?? state.taxes.I) + points);
  return y / 100 * TAX_BITE * price(state.year);
}
/** What the rules of a district cost in a year, without the upkeep of protected buildings. streets: tiles of road in it. */
export const costOf = (rules, streets) => (rules?.calm ? K.calmCost * streets : 0) + (rules?.green ? K.greenCost * streets * rules.green : 0);

/** Everything the words below need to know of a district, counted now. For a window, not for every month. */
export function factsOf(game, d) {
  const { world: w, state: s } = game, n = w.size, f = { tiles: 0, streets: 0, homes: 0, people: 0, shops: 0, works: 0, jobs: 0, tall: [0, 0, 0, 0, 0], old: 0, share: 0, styled: {}, point: { tax_r: 0, tax_c: 0, tax_i: 0 }, shopTax: 0, tourism: s.tourism || 0, free: { R: 0, C: 0, I: 0 }, trade: d.rules?.trade ?? null, trades: {}, tradeTax: {}, tradeAll: {} }, layer = w.district; if (!layer) return f;
  for (let y = w.y0; y < w.y1; y++) for (let i = y * n + w.x0, to = y * n + w.x1; i < to; i++) if (layer[i] === d.id) { f.tiles++; f.streets += street(w.net[i]); const z = ZONE_SECTOR[w.zone[i]]; if (z && !w.bld[i] && f.free[z] !== undefined) f.free[z]++; }
  for (const b of w.buildings.values()) {
    if (b.trade && !b.abandoned) { const k = TRADES[b.trade]?.k; f.tradeAll[k] = (f.tradeAll[k] || 0) + (b.people || 0); }
    if (layer[b.y * n + b.x] !== d.id) continue; const q = defOf(b.type); if (!q || b.abandoned) continue; const v = w.value[b.y * n + b.x];
    if (q.sector === 'R' || q.housing) { f.homes++; f.people += b.people || 0; } else f.jobs += q.g ? b.people || 0 : q.jobs || 0; if (!q.g) continue; f.tall[clamp((b.level || 1) - 1, 0, 4)]++; if (q.sector === 'R') { const k = STYLE_IDS[familyOf(b) - 1]; if (k) f.styled[k] = (f.styled[k] || 0) + 1; }
    const key = { R: 'tax_r', C: 'tax_c', I: 'tax_i' }[q.sector], of = d.rules?.[key] || 0; f.point[key] += taxOf(s, b, q, v, of + 1) - taxOf(s, b, q, v, of); if (b.trade) { const k = TRADES[b.trade]?.k; f.trades[k] = (f.trades[k] || 0) + (b.people || 0); f.tradeTax[k] = (f.tradeTax[k] || 0) + taxOf(s, b, q, v, of); } if (q.sector === 'C') { f.shops++; f.shopTax += taxOf(s, b, q, v, of); } else if (q.sector === 'I') f.works++;
  }
  f.share = clamp01(f.people / Math.max(1, s.population)); return f;
}

export const RULES = ['tax_r', 'tax_c', 'tax_i', 'height', 'calm', 'rentals', 'style', 'quiet', 'green', 'historic', 'trade', 'relief'];
export const RULE_NAMES = { tax_r: 'Tasse sulle case', tax_c: 'Tasse sulle botteghe', tax_i: 'Tasse sulle officine', height: 'Altezza massima', calm: 'Zona 30', rentals: 'Case ai turisti', style: 'Stile delle case nuove', quiet: 'Quiete di notte', green: 'Più verde', historic: 'Centro storico', trade: 'Mestiere del quartiere', relief: 'Sconto al mestiere' };
const ofPct = v => { const t = pct(v), n = Math.floor(Math.round(v * 10) / 10); return `${n === 0 ? 'dello ' : n === 1 || n === 8 || n === 11 || n >= 80 && n < 90 ? 'dell’' : 'del '}${t}`; };
const pct = v => `${dec(Math.round(v * 10) / 10)}%`, points = p => `${p > 0 ? '+' : '−'}${Math.abs(p)} ${Math.abs(p) === 1 ? 'punto' : 'punti'}`, LEVEL = ['', 'case basse', 'due piani', 'palazzine', 'palazzi', 'torri'];
/** The value in a few words: «+2 punti», «palazzine (3)». */
export function sayValue(rule, v) {
  if (v === null || v === undefined || v === false) return 'come in città';
  switch (rule) { case 'tax_r': case 'tax_c': case 'tax_i': return points(v); case 'height': return `${v} su 5, ${LEVEL[v]}`; case 'rentals': return `al massimo ${v}%`; case 'style': return STYLES[v]?.name.toLowerCase() ?? v; case 'green': return ['', 'un po’', 'molto', 'dappertutto'][v]; case 'trade': return VOCATIONS[v]?.name.toLowerCase() ?? v; case 'relief': return `${v}% di tasse in meno`; default: return 'sì'; }
}
/**
 * What a rule does here and what it asks: { good, bad, yearly }. good, bad: sentences; yearly: florins a year spent (positive) or earned less, as an estimate; a tax gives a negative one when it brings money.
 * f: factsOf the district; the value may be one that is only being considered. */
export function noteOf(rule, v, f) {
  const who = { tax_r: 'case', tax_c: 'botteghe', tax_i: 'officine' }[rule], none = { good: 'Vale quello che vale in tutta la città.', bad: '', yearly: 0 }; if (v === null || v === undefined || v === false || v === '') return none;
  switch (rule) {
    case 'tax_r': case 'tax_c': case 'tax_i': {
      if (!v) return none; const y = Math.round(f.point[rule] * v), slow = Math.round(Math.abs(v) * K.taxSprout * 100);
      return v > 0 ? { good: `Rende circa ${florins(y)} l’anno in più.`, bad: `Le nuove ${who} nascono ${slow}% più di rado${rule === 'tax_r' ? ', e chi abita qui è meno contento' : ''}.`, yearly: -y } : { good: `Le nuove ${who} nascono ${slow}% più spesso${rule === 'tax_r' ? ', e chi abita qui è più contento' : ''}.`, bad: `Entrano circa ${florins(-y)} l’anno in meno.`, yearly: -y };
    }
    case 'height': { const over = f.tall.slice(v).reduce((a, k) => a + k, 0); return { good: `Niente di nuovo sopra il livello ${v}: la vista e il sole restano dove sono.`, bad: `${over ? `${fmt(over)} edifici sono già più alti e restano; gli altri` : 'Gli edifici'} si fermano lì: meno case e meno posti di lavoro sulla stessa terra.${v <= 2 ? ' Con un limite così basso anche i costruttori vengono un po’ meno.' : ''}`, yearly: 0 }; }
    case 'calm': return { good: `Chi attraversa il quartiere cerca un’altra strada; l’aria di ${f.streets === 1 ? 'una casella' : `${fmt(f.streets)} caselle`} di strada migliora ${ofPct(K.calmAir * 100)}.`, bad: `Il traffico va nelle vie intorno e i viaggi si allungano, anche per chi abita qui. Costa ${florins(K.calmCost * f.streets)} l’anno.`, yearly: K.calmCost * f.streets };
    case 'rentals': { const loss = K.rentTourism * (1 - v / 100) * f.share; return v >= 100 ? none : { good: `Più case per chi vuole vivere in città: la richiesta di case sale di ${dec(Math.round(K.rentPull * (1 - v / 100) * f.share * 1e3) / 10)} punti.`, bad: `I visitatori di tutta la città calano ${ofPct(loss * 100)}, circa ${fmt(f.tourism * loss)} l’anno. Qui sta il ${pct(f.share * 100)} di chi abita in città.`, yearly: Math.round(f.tourism * loss * 0.22) }; }
    case 'style': { const S = STYLES[v]; if (!S) return none; const has = f.homes ? Math.round((f.styled[v] || 0) / f.homes * 100) : 0; return { good: `${S.about} Vale per le case che nasceranno da oggi. Quando lo avranno ${K.styleShare} case su 100 (oggi ${has}) il quartiere varrà un po’ di più.`, bad: `Si costruisce ${Math.round((1 - K.styleSprout) * 100)}% più di rado: non tutti i costruttori ci stanno.`, yearly: 0 }; }
    case 'quiet': { const y = Math.round(f.shopTax * K.quietShops); return { good: `Reati −${pct(K.quietCrime * 100)} e case un po’ più richieste.`, bad: `Le botteghe chiudono prima: circa ${florins(y)} l’anno di tasse in meno${f.jobs ? `, e i visitatori della città calano ${ofPct(K.quietTourism * 100)}` : ''}.`, yearly: y }; }
    case 'green': return { good: `Aria migliore ${ofPct(K.greenAir * v * 100)} e luogo un po’ più pregiato.`, bad: `Costa ${florins(K.greenCost * f.streets * v)} l’anno. Botteghe e officine nuove ${pct(K.greenSprout * v * 100)} più di rado.`, yearly: K.greenCost * f.streets * v };
    case 'historic': return { good: f.old === 1 ? 'Un edificio antico è tutelato: non si demolisce e la crescita non lo sostituisce. Richiama visitatori e dà pregio.' : `${f.old ? `${fmt(f.old)} edifici antichi sono tutelati` : 'Gli edifici saranno tutelati quando avranno quarant’anni'}: non si demoliscono e la crescita non li sostituisce. Richiamano visitatori e danno pregio.`, bad: `Intorno ${f.old === 1 ? 'a lui' : 'a loro'} niente sale oltre il livello 3, e il quartiere cresce meno. ${f.old ? `La cura costa circa ${florins(f.care || 0)} l’anno, con il fondo di oggi.` : 'La cura si paga dal fondo per i restauri.'}`, yearly: f.care || 0 };
    case 'trade': { const here = f.trades[v] || 0, all = f.tradeAll[v] || 0, T = VOCATIONS[v]; if (!T) return none; return { good: `Le ditte che prendono questo mestiere vengono prima di tutto qui, si aiutano tra vicine e alle imprese giovani l’affitto pesa un quinto in meno. Oggi ${all ? `ci lavorano ${fmt(here)} persone del mestiere su ${fmt(all)}` : 'in città non lo fa ancora nessuno'}.`, bad: `Il mestiere si raccoglie tutto qui: se un giorno va male, va male per l’intero quartiere.${f.shops + f.works ? '' : ' E qui non ci sono ancora botteghe né officine: servono zone di lavoro.'}`, yearly: 0 }; }
    case 'relief': { const y = Math.round((f.tradeTax[f.trade] || 0) * v / 100); return { good: `Le ditte del mestiere del quartiere pagano ${v}% di tasse in meno: ne arrivano di più. Il richiamo del quartiere passa da ${pct(P.ZONE * 100)} a ${pct((P.ZONE + P.RELIEF * v) * 100)}.`, bad: `Entrano circa ${florins(y)} l’anno in meno, e di più quando il mestiere cresce.`, yearly: y }; }
  }
  return none;
}
/** The value as the rule keeps it, or undefined when it is not one: null means «as the city». */
export function valueOf(rule, v) {
  if (v === null) return null;
  switch (rule) {
    case 'tax_r': case 'tax_c': case 'tax_i': return Number.isInteger(v) && Math.abs(v) <= 5 ? v || null : undefined; case 'height': return Number.isInteger(v) && v >= 1 && v <= 5 ? (v === 5 ? null : v) : undefined;
    case 'rentals': return Number.isInteger(v) && v >= 0 && v <= 100 ? (v === 100 ? null : v) : undefined; case 'green': return Number.isInteger(v) && v >= 0 && v <= 3 ? v || null : undefined; case 'style': return Object.hasOwn(STYLES, v) ? v : undefined; case 'trade': return Object.hasOwn(VOCATIONS, v) ? v : undefined; case 'relief': return Number.isInteger(v) && v >= 0 && v <= 50 ? v || null : undefined; default: return typeof v === 'boolean' ? v || null : undefined;
  }
}
export const RANGE = { tax_r: 'un numero intero da −5 a 5', tax_c: 'un numero intero da −5 a 5', tax_i: 'un numero intero da −5 a 5', height: 'un livello da 1 a 5', calm: 'true o false', rentals: 'una percentuale da 0 a 100', style: `uno di questi stili: ${STYLE_IDS.join(', ')}`, quiet: 'true o false', green: 'un livello da 1 a 3', historic: 'true o false', trade: `uno di questi mestieri: ${Object.keys(VOCATIONS).join(', ')}`, relief: 'una percentuale da 0 a 50' };
