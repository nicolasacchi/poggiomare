// J - Vocazioni (docs/vita/J-vocazioni.md): the eight vocations, their trades, prices and words. Data and pure functions of the state, with no import but util.js: the simulation, the commands, the page and the
// renderer read this one file, so that what is said is what happens. Nothing here names a firm, a product, a person or a place that exists.
import { curve, clamp, clamp01 } from '../sim/util.js';

/** The constants of the mechanism. Shares are of the workers of shops, offices and workshops (W). */
export const P = Object.freeze({
  LEAST_W: 1200, HELD: .99,                                          // the work of the city never counts less than this, and shrinks slowly: a town that has just lost people is not suddenly famous
  CAP: .44, MOVE: .004, FIRMS: 8,                                    // all the trades together; what one may gain in a month; firms needed for level 3
  E0: .11, UP: 250, DOWN: 340, NUP: 150, NDOWN: 200,                 // months: craft up and down, name up and down
  ROOTS: .25, PUSH: [0, .3, .5, .7], HEED: 720, SEED: .3, LEAD: .1, ZONE: .09, RELIEF: .002, // what makes a trade draw firms: roots, direction (heard over two years), seeds, lead company, trade district and its relief
  COST: [0, 5, 9, 14], TRAIN: 5, RENEW: .25, SHIELD: .25, SHIELD_DAYS: 2880, SHIELD_GAIN: .12, // florins a year: for a thousand people; for each worker
  TURN: { rinnova: 1.5, difendi: .1, lascia: .22 }, EASE: .22, TURN_MONTHS: 150,
  GAIN: 10, BASE: .5, TOOL: .8, GUEST: 9, PULL: .1, GRIEF: .24, FORGET: .985, NOTICED: .08,
  LEVEL: [.25, .42, .57, .82], TITLE_MONTHS: 24, TITLE_PEOPLE: 1500, LOST_UNDER: .47, LOST_MONTHS: 60, THANKS: 4,
  GOAL_PEOPLE: 900, GOAL_MARKET: .38, GOAL_PLACE: .2, CHANGE_DAYS: 720,
  JOB: 3.2, AID: .55, TERMS: 3600, BID_DAYS: 30, LEAD_REST: 3600, LEAD_BOOST: .3, BOOST_DAYS: 1080, NOTICE: 180,
  YOUNG: 8, YOUNG_PEOPLE: 1200, GROWN: 3600,
});
export const LEVEL_NAMES = ['Nessun mestiere in vista', 'Qualche bottega', 'Un mestiere di casa', 'Conosciuta nel golfo', 'Una capitale'];
export const EFFORTS = ['', 'Leggera', 'Decisa', 'A testa bassa'];

/**
 * old, neu: market of the first and of the second chapter, by year. shock: how nervous it is. gain: value added by a worker. pace: how fast it is learnt. skill: schooling asked at full strength.
 * seed: its own building. aid: a building of the game that helps. Then the words: city «una città ...», who (who lives on it), both sides of the coin, what is said when it goes badly, titles [text, condition]. */
export const VOCATIONS = Object.freeze({
  motori: {
    name: 'Motori', city: 'di motori', color: '#b5482f', old: [[1900, .1], [1912, .6], [1930, 1], [1965, 1.35], [1990, 1.1], [2010, .9], [2035, .35], [2150, .15]], neu: [[2005, .1], [2020, .7], [2035, 1.25], [2070, 1.1], [2150, .85]],
    shock: 1.1, gain: .95, pace: 1, skill: 66, seed: 'v_pista', aid: null,
    good: 'Più lavoro in officina e tasse più ricche.', bad: 'Rumore, fumo e camion; i visitatori girano al largo.', crisis: 'I banchi prova tacciono tre giorni su cinque.', first: 'i motori a scoppio', second: 'i motori elettrici',
    titles: [['Valle dei Motori', 'hill'], ['Città dei Pistoni'], ['Riva dei Motori']],
  },
  digitale: {
    name: 'Digitale', city: 'di programmi', color: '#2c6fa6', old: [[1958, 0], [1970, .35], [1985, .95], [2000, 1.3], [2020, 1.25], [2035, .7], [2060, .45], [2150, .35]], neu: [[2018, .1], [2030, 1], [2050, 1.35], [2090, 1.1], [2150, .95]],
    shock: 1.4, gain: 1.1, pace: 1.15, skill: 96, seed: 'v_calcolo', aid: 'm_startup',
    good: 'Il mestiere che rende di più, e più gente che studia.', bad: 'Affitti molto più cari, per tutti; tanta corrente.', crisis: 'Uffici pieni di sedie e nessuno seduto.', first: 'i programmi di una volta', second: 'le macchine ragionanti',
    titles: [['Costa del Silicio', 'coast'], ['Colle dei Programmi'], ['Città delle Macchine Pensanti', 'late']],
  },
  mare: {
    name: 'Mare', city: 'di barche', color: '#17707a', old: [[1900, 1.2], [1945, 1.15], [1975, .85], [2000, .7], [2040, .5], [2150, .45]], neu: [[2010, .1], [2028, .9], [2050, 1.25], [2100, 1.15], [2150, 1.1]],
    shock: 1, gain: 1.05, pace: .9, skill: 58, seed: 'v_scalo', aid: 'p_marina',
    good: 'Lavoro fin dal primo giorno, visitatori sul molo, gente contenta.', bad: 'Il mare davanti alla città si sporca, e l’aria un poco.', crisis: 'Sullo scalo c’è un solo scafo, ed è in riparazione.', first: 'gli scafi di legno e di ferro', second: 'le piattaforme al largo',
    titles: [['Riva delle Vele', 'coast'], ['Porto dei Maestri d’Ascia'], ['Città degli Scafi']],
  },
  sapori: {
    name: 'Sapori', city: 'di buona cucina', color: '#8a6a12', old: [[1900, .8], [1935, .9], [1970, .58], [1995, .95], [2015, 1.1], [2045, .75], [2150, .55]], neu: [[2015, .2], [2040, 1], [2080, 1.25], [2150, 1.2]],
    shock: .8, gain: .8, pace: .85, skill: 44, seed: 'v_cucina', aid: 'm_vertical',
    good: 'Visitatori a tavola, gente contenta e un po’ più sana.', bad: 'Molta acqua e più rifiuti; rende poco per ogni persona.', crisis: 'Si cucina ancora bene, ma per pochi.', first: 'conserve e cantine', second: 'i fermenti e gli orti di mare',
    titles: [['Tavola del Golfo'], ['Terra delle Dispense'], ['Città dei Forni']],
  },
  salute: {
    name: 'Salute e ricerca', city: 'di cura e ricerca', color: '#3d7a4a', old: [[1900, .3], [1930, .7], [1955, 1.1], [1985, 1.15], [2010, 1], [2040, .6], [2150, .4]], neu: [[2012, .1], [2032, .9], [2060, 1.3], [2110, 1.25], [2150, 1.2]],
    shock: .5, gain: .95, pace: .65, skill: 92, seed: 'v_polo', aid: 's_hospital',
    good: 'Una città più sana e più istruita, e un mercato calmo.', bad: 'È il più lento da imparare, con la semina più cara; rifiuti e acqua in più.', crisis: 'I fondi finiscono prima delle ricerche.', first: 'i preparati in serie', second: 'le terapie su misura',
    titles: [['Città dei Laboratori'], ['Colle della Cura', 'hill'], ['Porto dei Rimedi', 'coast']],
  },
  arte: {
    name: 'Arte e cinema', city: 'di scena', color: '#7b4a94', old: [[1905, .3], [1925, .9], [1955, 1.35], [1975, 1.1], [1995, .8], [2020, .65], [2150, .4]], neu: [[1998, .1], [2015, .8], [2035, 1.2], [2080, 1.1], [2150, 1.1]],
    shock: 1.7, gain: .75, pace: 1.1, skill: 72, seed: 'v_teatri', aid: 's_museum',
    good: 'Visitatori, notti piene e gente fiera, finché va di moda.', bad: 'Il mercato più nervoso di tutti; più furti e affitti più cari.', crisis: 'Quest’anno il gusto è altrove.', first: 'le pellicole', second: 'i mondi da giocare',
    titles: [['Città delle Lanterne'], ['Costa dei Teatri', 'coast'], ['Borgo delle Pellicole']],
  },
  turismo: {
    name: 'Turismo', city: 'di ospiti', color: '#c26a12', old: [[1900, .45], [1925, .75], [1950, 1], [1970, 1.35], [1995, 1.15], [2020, .95], [2045, .55], [2150, .5]], neu: [[2005, .15], [2025, .8], [2050, 1.1], [2150, 1.15]],
    shock: 1.1, gain: .65, pace: 1.35, skill: 40, seed: 'v_palazzo', aid: 'p_beach',
    good: 'Si impara in fretta, e d’estate la città è piena.', bad: 'Affitti cari, acqua e rifiuti; d’inverno le botteghe chiudono. Rende meno di tutti.', crisis: 'Le persiane degli alberghi restano chiuse anche d’estate.', first: 'le vacanze di massa', second: 'i soggiorni lunghi e i cammini',
    titles: [['Riviera delle Sette Boe', 'coast'], ['Balcone del Golfo', 'hill'], ['Città degli Ospiti']],
  },
  energia: {
    name: 'Energia pulita', city: 'di vento e di luce', color: '#5a6f1c', old: [[1900, .45], [1915, .7], [1950, .6], [1975, .65], [1990, .85], [2010, 1.2], [2035, 1.35], [2065, .75], [2150, .5]], neu: [[2040, .2], [2065, 1], [2095, 1.3], [2150, 1.25]],
    shock: .7, gain: .9, pace: .8, skill: 74, seed: 'v_prove', aid: 'pp_wind',
    good: 'Aria più pulita e meno corrente consumata.', bad: 'Per un secolo il mercato è tiepido; il paesaggio attira meno visitatori.', crisis: 'Le pale girano, gli ordini no.', first: 'pale e accumulatori', second: 'il calore profondo',
    titles: [['Costa dei Venti', 'coast'], ['Crinale del Vento', 'hill'], ['Città della Luce Quieta']],
  },
});
export const VOC = Object.freeze(Object.keys(VOCATIONS));

/** Number of a trade (field `trade` of a building; never reused) -> { n, id, k, host 'C'|'I', sector, from, chapter: 1 fades with the turn, 2 grows with it, 0 always, w: weight, words: what is written on the door }. */
export const TRADES = {}; for (const [k, rows] of Object.entries({
  motori: [[1, 'meccanica', 'officine', 1905, 1, 3, 'Motori', 'Officina di precisione', 'Cambi e ingranaggi'], [2, 'carrozze', 'fonderie', 1908, 1, 2, 'Carrozzeria', 'Telai e lamiere'], [3, 'progetto', null, 1948, 0, 1, 'Studio di progetto', 'Prove e collaudi'], [4, 'trazione', 'strumenti', 2008, 2, 4, 'Motori elettrici', 'Assetti e batterie']],
  digitale: [[5, 'calcolatori', 'strumenti', 1962, 1, 2, 'Calcolatori', 'Schede e circuiti'], [6, 'programmi', null, 1975, 1, 4, 'Programmi', 'Archivi e reti'], [7, 'pagamenti', null, 1984, 0, 2, 'Conti in rete', 'Pagamenti'], [8, 'ragionanti', null, 2022, 2, 4, 'Macchine ragionanti', 'Modelli e dati']],
  mare: [[9, 'maestri', 'cantieri', 1900, 1, 3, 'Maestri d’ascia', 'Scafi'], [10, 'vele', 'telai', 1900, 1, 2, 'Veleria', 'Corderia'], [11, 'armatori', null, 1900, 0, 2, 'Armatori', 'Noli e spedizioni'], [12, 'piattaforme', 'cantieri', 2014, 2, 4, 'Piattaforme al largo', 'Scafi silenziosi']],
  sapori: [[13, 'dispense', 'conserve', 1900, 0, 3, 'Conserve fini', 'Pastificio'], [14, 'cucine', null, 1900, 0, 3, 'Trattoria', 'Forno'], [15, 'cantine', null, 1900, 1, 1, 'Cantina', 'Frantoio'], [16, 'fermenti', 'alghe', 2018, 2, 2, 'Fermenti', 'Orti di mare']],
  salute: [[17, 'farmaci', 'saponi', 1912, 1, 3, 'Preparati medicinali', 'Rimedi e bende'], [18, 'laboratori', null, 1946, 0, 2, 'Laboratorio d’analisi', 'Istituto di ricerca'], [19, 'apparecchi', 'strumenti', 1955, 0, 2, 'Apparecchi per ospedali', 'Lenti e sonde'], [20, 'terapie', null, 2018, 2, 3, 'Terapie su misura', 'Tessuti e cellule']],
  arte: [[21, 'riprese', null, 1912, 1, 3, 'Casa di pellicole', 'Montaggio e suono'], [22, 'sartorie', 'telai', 1900, 0, 2, 'Sartoria', 'Costumi di scena'], [23, 'gallerie', null, 1900, 0, 2, 'Galleria', 'Bottega di stampe'], [24, 'mondi', null, 2004, 2, 3, 'Mondi da giocare', 'Scenografie digitali']],
  turismo: [[25, 'alberghi', null, 1900, 0, 3, 'Albergo', 'Pensione'], [26, 'barche', null, 1900, 1, 2, 'Bagni', 'Gite in barca'], [27, 'convegni', null, 1954, 0, 1, 'Convegni e viaggi', 'Sale e congressi'], [28, 'soggiorni', null, 2008, 2, 3, 'Cammini e soggiorni', 'Ospiti di stagione']],
  energia: [[29, 'dinamo', 'officine', 1905, 1, 3, 'Dinamo e turbine', 'Contatori e quadri'], [30, 'pale', 'fonderie', 1980, 1, 2, 'Pale e torri', 'Mozzi e ingranaggi'], [31, 'reti', null, 1990, 0, 2, 'Reti e risparmio', 'Studio del sole'], [32, 'accumuli', 'strumenti', 2016, 0, 2, 'Accumulatori', 'Celle e quadri'], [33, 'profondo', 'officine', 2045, 2, 3, 'Calore profondo', 'Trivelle e scambiatori']],
})) for (const [n, id, sector, from, chapter, w, ...words] of rows) TRADES[n] = Object.freeze({ n, id, k, host: sector ? 'I' : 'C', sector, from, chapter, w, words });
Object.freeze(TRADES);
export const TRADES_OF = Object.freeze(Object.fromEntries(VOC.map(k => [k, Object.values(TRADES).filter(t => t.k === k)])));
/** Does the vocation live mostly in workshops? Then its good and bad years are felt there first. */
export const inWorks = k => TRADES_OF[k][0].host === 'I';
/** The buildings of the game that J adds, and those of them that serve every trade. */
export const SEEDS = ['v_istituto', 'v_fondo', 'v_pista', 'v_calcolo', 'v_scalo', 'v_cucina', 'v_polo', 'v_teatri', 'v_palazzo', 'v_prove'], FOR_ALL = ['v_istituto', 'v_fondo'];

// ------------------------------------------------------------------------------------------------ what a vocation gives and takes
/** Per month, with x = how much of the city lives on it (0..1) and m its market with the season. All keys are those of fx; `rent` goes on the rents themselves, with the consequences the simulation already gives them. */
export const PRICE = Object.freeze({
  motori: () => ({ pollution: .24, traffic: .07, approval: -.012, tourism: -.05 }),
  digitale: () => ({ rent: .34, education: .03, power: .06, approval: -.01, traffic: .02 }),
  mare: () => ({ sea: -.1, tourism: .12, pollution: .07, approval: .008 }),
  sapori: () => ({ water: .16, approval: .018, tourism: .14, health: .03, waste: .04 }),
  salute: () => ({ health: .1, education: .03, waste: .1, water: .07, rent: .06 }),
  arte: m => ({ tourism: .24, approval: m > .7 ? .026 : -.026, crime: .08, rent: .14 }),
  turismo: m => ({ tourism: .5 * Math.min(1.2, m), rent: .2, approval: -.022, waste: .1, water: .1, demandC: m > .75 ? .03 : -.036 }),
  energia: () => ({ pollution: -.12, power: -.1, tourism: -.1, approval: -.006 }),
});
export const RENT_MOST = .4;
/** How much of the city lives on it: whole from a fifth of the work at full strength. */
export const weightOf = q => Math.min(1, (q.share || 0) / .2) * (.4 + .6 * (q.power || 0));
/** The market as it is felt this month: only guests know the seasons. */
export const feltMarket = (V, k, q = V.v?.[k]) => (q?.market || 0) * (k === 'turismo' ? V.sum?.season ?? 1 : 1);
/** The year's good will of the market on demand and effects of one vocation: { key: value }, `rent` included. Pure: slot and constants. */
export function flowOf(V, k) {
  const q = V.v?.[k], out = {}; if (!q) return out; const x = weightOf(q), m = feltMarket(V, k, q), I = inWorks(k), add = (key, v) => { if (v) out[key] = (out[key] || 0) + v; };
  if (x > 0) { const lift = x * (Math.min(1.3, m) - .72); add('demandC', P.PULL * .8 * lift); add('demandI', P.PULL * lift * (I ? 1 : .4)); const price = PRICE[k](m); for (const key in price) add(key, price[key] * x); }
  const f = q.grief || 0; if (f > .001) { add('demandI', -P.GRIEF * f * (I ? 1 : .4)); add('demandC', -P.GRIEF * f * (I ? .5 : 1)); add('approval', -.14 * f); }
  return out;
}
/** How much more the rents are for the trades of the city, 0..RENT_MOST. Read by modern/society.js. */
export function rentPush(state) { const V = state.vocation; if (!V?.v) return 0; let r = 0; for (const k of ['digitale', 'salute', 'arte', 'turismo']) if (V.v[k]) r += PRICE[k](1).rent * weightOf(V.v[k]); return clamp(r, 0, RENT_MOST); }
/** Hands without orders: machines stand still. Times sim.automation. */
export function idleOf(V) { let k = 1; for (const id in V.v || {}) { const f = V.v[id].grief || 0; if (f > .001) k *= 1 - (inWorks(id) ? .5 : .2) * f; } return k; }

// ------------------------------------------------------------------------------------------------ money, by the year
export const eraPrice = year => curve([[1900, .86], [1950, 1], [2000, 1.08], [2150, 1.2]], year);
const BITE = .7, rateOf = (state, t) => (t.host === 'C' ? state.taxes.C : state.taxes.industries[t.sector] ?? state.taxes.I) / 100;
/** Workers of a vocation, counted last month, and what they pay for each florin they are taxed on. */
export const workersOf = (V, k) => { let n = 0; for (const t of TRADES_OF[k]) n += V.sum?.trades?.[t.n] || 0; return n; };
export const paidOf = (state, k) => { const V = state.vocation; let n = 0; for (const t of TRADES_OF[k]) n += (V.sum?.trades?.[t.n] || 0) * rateOf(state, t); return n; };
/** What a florin of wages in this trade is worth more than an ordinary one. seed: 0..1. */
export const worthOf = (V, k, seed = V.v[k].seed || 0) => VOCATIONS[k].gain * V.v[k].power * Math.min(1.4, feltMarket(V, k)) * (P.BASE + P.TOOL * seed);
/** Florins a year: { trades: { k }, lead, grief }, before anything is spent. */
export function valueOf(state) {
  const V = state.vocation, out = { trades: {}, lead: 0, grief: 0 }; if (!V?.v) return out; const era = eraPrice(state.year), W = V.sum?.work || 0, mean = (state.taxes.C + state.taxes.I) / 200;
  for (const k in V.v) { const q = V.v[k], paid = paidOf(state, k); if (paid) out.trades[k] = paid * BITE * P.GAIN * worthOf(V, k) * era; if (q.grief > .001) out.grief += W * q.grief * P.GAIN * .5 * mean * BITE * era; }
  const L = V.lead, w = L && workersOf(V, L.k); if (w) out.lead = Math.min(L.jobs, w) * paidOf(state, L.k) / w * BITE * P.GUEST * Math.min(1.2, feltMarket(V, L.k)) * era; return out;
}
/** Is the direction at work now? It waits, and costs nothing, while there is no market or no place for it. */
export const active = (state, k = state.vocation?.goal) => { const q = k && state.vocation.v?.[k]; return !!q && state.population > P.GOAL_PEOPLE && q.market > P.GOAL_MARKET && q.place > P.GOAL_PLACE; };
/** Florins a year for a direction with this effort and training. */
export const pushCost = (state, effort, train) => state.population / 1000 * (P.COST[effort] + P.TRAIN * train / 100);
/** Florins a year that J spends: { push, turn: { k }, lead }. lean: the city is saving. */
export function costOf(state, lean = false) {
  const V = state.vocation, out = { push: 0, turn: {}, lead: 0 }; if (!V) return out; if (active(state)) out.push = pushCost(state, lean ? 1 : V.effort, lean ? 0 : V.train);
  for (const k in V.v || {}) { const q = V.v[k], on = q.stance === 'rinnova' ? !lean && (q.turn || 0) < 1 : q.stance === 'difendi' && q.shield > state.totalDays; if (on) out.turn[k] = workersOf(V, k) * (q.stance === 'rinnova' ? P.RENEW : P.SHIELD); }
  if (V.lead?.aid && V.lead.until > state.totalDays) out.lead = V.lead.aid; return out;
}

// ------------------------------------------------------------------------------------------------ years, roots, titles
export const chapter = (k, which, year) => curve(VOCATIONS[k][which], year);
/** The market of a vocation in a year, with nothing of chance in it. */
export const marketAt = (k, year, turn = 0) => chapter(k, 'old', year) * (1 - turn) + chapter(k, 'neu', year) * turn;
/** The years to come in words, for twenty years and no more: { now, then, text }. */
export function outlook(k, year, turn = 0) {
  const v = VOCATIONS[k], a = marketAt(k, year, turn), b = marketAt(k, year + 10, turn), c = marketAt(k, year + 20, turn), mid = turn > .5 ? v.second : v.first; let text;
  if (a < .35 && c < .45) text = 'Per vent’anni non ci sarà quasi mercato: è troppo presto.'; else if (c - a > .2) text = a < .5 ? 'Oggi si vende poco, ma tra dieci o vent’anni sarà un’altra cosa.' : 'Per vent’anni tira sempre di più.';
  else if (a - c > .2) text = turn > .5 || chapter(k, 'neu', year + 20) < .3 ? `Tra vent’anni ${mid} si venderanno molto meno di oggi.` : `Tra vent’anni ${v.first} non basteranno più: si passerà ad altro, ${v.second}.`; else text = a > .95 ? 'Per vent’anni il mercato resta buono.' : a > .7 ? 'Per vent’anni si vende, senza miracoli.' : 'Per vent’anni il mercato resta magro.';
  return { now: a, soon: b, then: c, text };
}
export const LAND = { hill: .12, coast: .05 };
/** Does the condition of a title hold? f: { hill, coast, year }. */
const fits = (c, f) => !c || (c === 'late' ? f.year >= 2030 : f[c] > LAND[c]);
/** Which of the three names this city would take: the first if its condition holds, or one of the others by the seed. */
export function titleFor(k, f, dice) { const l = VOCATIONS[k].titles.map((t, i) => i).filter(i => fits(VOCATIONS[k].titles[i][1], f)); if (VOCATIONS[k].titles[0][1] && l[0] === 0) return 0; return l[dice % l.length]; }
export const titleText = (k, n) => VOCATIONS[k].titles[n]?.[0] ?? VOCATIONS[k].titles[0][0];

/** One sentence on what the city is becoming. */
export function becoming(state) {
  const V = state.vocation, l = V?.v ? VOC.filter(k => V.v[k]?.level) : []; if (!V?.v) return 'I mestieri della città si contano dal mese prossimo.'; const best = l.sort((a, b) => V.v[b].level - V.v[a].level || V.v[b].power * V.v[b].share - V.v[a].power * V.v[a].share)[0], top = Math.max(0, ...VOC.map(k => V.v[k]?.share || 0));
  if (!best) return `Un po’ di tutto: nessun mestiere supera ${Math.round(top * 100) < 1 ? 'un posto' : `${Math.max(2, Math.ceil(top * 100))} posti`} su cento. È una scelta anche questa: una crisi qui non fa cadere tutto.`; const q = V.v[best], c = VOCATIONS[best].city;
  return q.title !== undefined ? `${state.name}, «${titleText(best, q.called)}»: una città ${c}.` : q.level >= 3 ? `${state.name} è ormai una città ${c}, e nel golfo si sa.` : q.level === 2 ? `${state.name} sta diventando una città ${c}.` : `${state.name} ha qualche bottega in più ${c === 'di scena' ? 'di gente di scena' : c}: può diventare un mestiere, o restare un’abitudine.`;
}

// ------------------------------------------------------------------------------------------------ names that nobody has
const A = ['Bre', 'Cal', 'Dor', 'Fal', 'Gar', 'Lam', 'Mor', 'Ner', 'Or', 'Pel', 'Ros', 'Sar', 'Tor', 'Ul', 'Zen'], Z = ['bandra', 'cellea', 'demmo', 'finza', 'gorna', 'lustra', 'marnea', 'nedda', 'pandrea', 'querza', 'rinduno', 'sbella', 'tilvo', 'vescola', 'zurlo'];
const KIND = { motori: 'Officine', digitale: 'Calcolo', mare: 'Cantieri', sapori: 'Dispense', salute: 'Laboratori', arte: 'Teatri', turismo: 'Alberghi', energia: 'Turbine' };
export const COMPANIES = A.length * Z.length;
/** The name of a large company: a made up word. */
export const companyName = (k, n) => `${KIND[k]} ${A[n % A.length]}${Z[((n / A.length) | 0) % Z.length]}`;
/** The other towns that would like to have it. Invented: never the real cities of the gulf. */
export const RIVALS = ['Portalto', 'Castel Brina', 'Montefalda', 'Acquarsa', 'Torrevella', 'Lidoscuro', 'Pietrasetta', 'Valdorsa'];
