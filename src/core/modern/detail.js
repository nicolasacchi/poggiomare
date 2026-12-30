// Who lives here, who works there, what goes down that street. Nothing of this is stored: every answer is worked out on the spot from the building, the year
// and the real figures of the simulation, always the same for the same question. A family stays in a home for years, ages, and one day moves out.
import { NET } from '../constants.js';
import { hash2 } from '../rng.js';
import { defOf, capacityOf } from '../sim/shared.js';
import { SECTOR_NAMES } from '../sim/state.js';
import { clamp, clamp01, curve, dec, florins, fmt, hashSeed } from '../sim/util.js';
import { TRAITS } from './definitions.js';
import { WOMEN, MEN, FAMILIES, JOBS, POSTS, SHOPS, OFFICES, WORKS } from './names.js';
import { homeIncome, burdenWords } from './society.js';
import { TRADES } from '../life/vocation-table.js'; // J

const CAP_ROAD = 950, CAP_HWY = 4200;                                            // the same street capacities as traffic.js
const HOURS = (() => { const a = Array.from({ length: 24 }, (_, h) => .12 + 1.5 * Math.exp(-((h - 8) ** 2) / 2.2) + 1.35 * Math.exp(-((h - 18) ** 2) / 4) + .55 * Math.exp(-((h - 13) ** 2) / 9)), t = a.reduce((x, y) => x + y, 0); return a.map(v => v / t); })();
const MODE_WORDS = { car: 'in auto', ev: 'in auto elettrica', auto: 'in auto senza guidatore', walk: 'a piedi', bike: 'in bici', bus: 'in autobus', ebus: 'in autobus elettrico', tram: 'in tram', rail: 'in treno', metro: 'in metropolitana', ferry: 'in traghetto', home: 'lavora da casa' };
const SPEED = { car: 480, ev: 480, auto: 460, walk: 75, bike: 210, bus: 270, ebus: 270, tram: 330, rail: 700, metro: 600, ferry: 300 };  // metres a minute, stops included
const CLASSES = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const clock = m => { m = Math.round(m); return `${String(((m / 60) | 0) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const list = (a, h) => a[Math.min(a.length - 1, (h * a.length) | 0)];
const of = (rows, y, h) => list(rows.filter(r => r[1] <= y && (r[2] ?? 9999) > y), h)[0];

const youth = s => { let k = 0, all = 0; for (let a = 0; a < s.ages.length; a++) { all += s.ages[a]; if (a < 4) k += s.ages[a]; } return all ? k / all : .3; };

export class Detail {
  constructor(modern) { this.M = modern; this.salt = hashSeed(modern.game.state.seed + ':gente') & 0xffff; }
  get g() { return this.M.game; }
  h(a, b, k) { return hash2(a, b, k * 131 + this.salt); }

  born(b) { return Math.floor(this.g.state.year - Math.max(0, (this.g.state.totalDays - (b.builtDay ?? 0)) / 360)); }

  // --- families ----------------------------------------------------------------------------------
  /** The k-th home of a building this year. Tenures differ from family to family; a new one takes over when the old one leaves. */
  family(b, k) {
    const s = this.g.state, id = b.id, stay = 9 + Math.floor(this.h(id, k, 1) * 26), shift = Math.floor(this.h(id, k, 2) * stay), e = Math.floor((s.year + shift) / stay), from = e * stay - shift, came = Math.max(this.born(b), from), key = k * 997 + e * 7919;
    const name = list(FAMILIES, this.h(id, key, 7)), out = [];
    const head = 21 + Math.floor(this.h(id, key, 8) ** 1.7 * 58), young = youth(s), birth = from - head, kids = (this.h(id, key, 4) < young * 2.6) + (this.h(id, key, 5) < young * 1.7) + (this.h(id, key, 6) < young * .7), size = 2 + kids, old = clamp01(this.M.st.elderly / .16);   // how old the first one was on moving in; children and elders as many as the town has
    for (let m = 0; m < size; m++) {
      const q = key * 7 + m, adult = m < 2; if (m === 1 && this.h(id, key, 3) < .3) continue; const born = m === 0 ? birth : m === 1 ? birth + Math.round((this.h(id, q, 9) - .5) * 9) : birth + 24 + Math.floor(this.h(id, q, 9) * 12) + (m - 2) * 2, age = s.year - born;
      if (age < 0 || (!adult && age > 27) || age > 62 + this.h(id, q, 10) * 42 || (age > 66 && this.h(id, q, 16) > old)) continue;     // not born yet, already gone, or no longer with us
      const woman = this.h(id, q, 11) < .5; out.push({ id: `${id}.${k}.${e}.${m}`, first: list(woman ? WOMEN : MEN, this.h(id, q, 12)), last: m === 1 && this.h(id, q, 13) < .8 ? list(FAMILIES, this.h(id, q, 14)) : name, woman, age, m, q, k, e });
    }
    if (!out.length) { const q = key * 7, woman = this.h(id, q, 11) < .5; out.push({ id: `${id}.${k}.${e}.0`, first: list(woman ? WOMEN : MEN, this.h(id, q, 12)), last: name, woman, age: 23 + (Math.floor(this.h(id, q, 15) * 40) + s.year - from) % 42, m: 0, q, k, e, heir: true }); }
    return { k, e, name, came, people: out };
  }
  /** Families until everybody the simulation counts is seated; the last one may be shorter. */
  *families(b) { let left = Math.round(b.people || 0); for (let k = 0; left > 0 && k < 4000; k++) { const f = this.family(b, k); if (f.people.length > left) f.people = f.people.slice(0, left); left -= f.people.length; yield f; } }
  /** One resident with job, school and way of travelling. */
  person(b, p) {
    const s = this.g.state, id = b.id, y = s.year, a = { id: p.id, name: `${p.first} ${p.last}`, age: p.age, woman: p.woman }; const learned = clamp(s.eq * (.55 + .9 * this.h(id, p.q, 20)), 5, 150);
    if (p.age < 3) a.role = 'infanzia'; else if (p.age < 6) a.role = 'asilo'; else if (p.age < (y < 1962 ? 12 : 19)) a.role = 'scuola'; else if (p.age < 25 && learned > 95) a.role = 'università'; else if (p.age >= (y < 1950 ? 70 : 67)) a.role = 'pensione'; else if (p.woman && this.h(id, p.q, 21) < curve([[1900, .7], [1950, .6], [1980, .38], [2010, .16], [2050, .06]], y)) a.role = 'casa'; else if (this.h(id, p.q, 22) * 100 < s.unemployment) a.role = 'cerca lavoro'; else a.role = 'lavora';
    a.job = { infanzia: 'in fasce', asilo: 'all\'asilo', scuola: p.woman ? 'studentessa' : 'studente', università: p.woman ? 'universitaria' : 'universitario', pensione: p.woman ? 'pensionata' : 'pensionato', casa: 'manda avanti la casa', 'cerca lavoro': 'cerca lavoro' }[a.role];
    if (a.role === 'lavora') {
      const J = s.jobs, tot = J.C + J.I + (J.S || 0), r = this.h(id, p.q, 23) * tot; a.sector = !tot || r < J.C ? 'C' : r < J.C + J.I ? 'I' : 'S';
      const posts = this.index().posts, open = JOBS[a.sector].filter(j => j[3] <= y && (j[4] ?? 9999) > y && (!POSTS[j[0]] || posts[POSTS[j[0]]]?.length)), fit = open.filter(j => j[1] <= learned + 8).sort((u, v) => v[1] - u[1]).slice(0, 6), j = list(fit.length ? fit : open.length ? open.slice(0, 1) : JOBS[a.sector].slice(-1), this.h(id, p.q, 24)); a.post = POSTS[j[0]] || null; a.job = p.woman || !j[5] ? j[0] : j[5]; a.desk = !!j[2];
    }
    return a;
  }
  /** Where that job is done: a nurse in a ward, a welder in a yard; any employer of the same kind when the trade has no place of its own. */
  workplace(b, p, a) { return (a.post && this.place(b, p, a.post)) || this.place(b, p, a.sector); }
  /** A real place for this person: among sixteen buildings drawn by lot, the nearest of the right kind. */
  place(b, p, kind) {
    const w = this.g.world, index = this.index(); let pool = index[kind] || index.posts[kind]; if (!pool?.length) return null; let best = null, bd = 1e9;
    for (let k = 0; k < 16; k++) { const c = pool[(this.h(b.id, p.q, 40 + k) * pool.length) | 0], q = w.buildings.get(c); if (!q || q.abandoned) continue; const d = Math.hypot(q.x - b.x, q.y - b.y) * (.6 + this.h(c, p.q, 60)); if (d < bd) { bd = d; best = q; } }
    return best;
  }
  /** Buildings by use, listed once a day and only when somebody asks. */
  index() {
    const day = this.g.state.totalDays, size = this.g.world.buildings.size; if (this.lists && this.stamp === day + ':' + size) return this.lists; const L = { C: [], I: [], S: [], scuola: [], università: [], svago: [], cura: [], R: [], posts: {} }, post = (k, b) => (L.posts[k] ||= []).push(b.id);
    for (const b of this.g.world.buildings.values()) { const d = defOf(b.type); if (!d || b.abandoned) continue; if (d.sector) { L[d.sector].push(b.id); if (d.sector === 'C') post(d.grow === 'CH' ? 'office' : 'shop', b); else if (d.sector === 'I') { if (/^(fonderie|cantieri|officine|strumenti)$/.test(b.sector)) post('metal', b); if (/^(saponi|alghe|conserve)$/.test(b.sector)) post('lab', b); } } else { if (d.jobs) { L.S.push(b.id); post({ health: 'ward', school: 'class', college: 'campus', fire: 'fire', police: 'watch' }[d.service] || (d.service === 'culture' ? /^(s_library|hw_voci)$/.test(b.type) ? 'books' : 'stage' : /^(p_(arena|marina)|hw_vasche)$/.test(b.type) ? 'stage' : /^z_(pier|crane|cargo)$/.test(b.type) ? 'quay' : /^m_(heat|hydrogen|capture)$/.test(b.type) ? 'plant' : b.type === 'm_vertical' ? 'green' : d.cat === 'transport' || b.type === 'm_ebus' ? 'wheel' : /^m_(exchange|mast|datacenter|datasea|control|startup)$/.test(b.type) ? 'net' : /^(p_(garden|big|zoo)|hw_(orto|vivaio))$/.test(b.type) ? 'green' : /^(power|water|waste|port)$/.test(d.cat) ? 'plant' : 'desk'), b); } if (d.service === 'school') L.scuola.push(b.id); if (d.service === 'college') L['università'].push(b.id); if (d.leisure) L.svago.push(b.id); if (d.service === 'health') L.cura.push(b.id); } }
    this.stamp = day + ':' + size; return (this.lists = L);
  }
  /** Mode for a trip of so many tiles, drawn from the shares measured by the traffic of this month and from what is really near the door. */
  mode(b, p, dist, a) {
    const { state: s, world: w } = this.g, st = this.M.st, i = b.y * w.size + b.x, T = s.transport.shares, r = this.h(b.id, p.q, 30); if (a.desk && this.h(b.id, p.q, 31) < st.remote / Math.max(.05, st.fibreCover || .05) && this.M.fields.fibre[i] >= 60 && !st.digital.outage) return 'home';
    if (dist < 9) return 'walk'; const bus = w.transit[i] / 255, W = { car: T.car || .1, walk: dist < 26 ? (T.walk || .02) : 0, bike: dist < 60 ? (T.bike || 0) + (s.year > 1950 ? .02 : .12) : 0, bus: (T.bus || 0) * bus * 2, tram: (T.tram || 0) * bus * 2, rail: (T.rail || 0) * bus * 2, metro: (T.metro || 0) * bus * 2, ferry: (T.ferry || 0) * bus };
    if (a.age < 18) W.car *= .15; let sum = 0; for (const k in W) sum += W[k]; let q = r * sum, m = 'walk'; for (const k in W) if ((q -= W[k]) <= 0) { m = k; break; }
    if (m === 'car') return this.h(b.id, p.q, 32) < st.autoShare ? 'auto' : this.h(b.id, p.q, 33) < st.evShare * (this.M.fields.charge[i] >= 60 ? 1.2 : .6) ? 'ev' : 'car'; if (m === 'bus') return this.h(b.id, p.q, 34) < st.ebusShare ? 'ebus' : 'bus'; return m;
  }
  minutes(mode, dist, at) { const jam = at >= 0 ? this.g.world.traffic[at] / 255 : 0, wait = { bus: 7, ebus: 7, tram: 5, rail: 9, metro: 5, ferry: 10, car: 4, ev: 4, auto: 3 }[mode] || 0; return Math.max(2, Math.round(wait + dist * 40 * 1.3 / SPEED[mode] * (/^(car|ev|auto|bus|ebus)$/.test(mode) ? 1 + 2.6 * jam * jam : 1))); }

  // --- what people say: always about something the simulation really measured ---------------------
  /** [{cause, value, tone, text}], strongest first. `value` is the figure behind the words. */
  opinions(b, seed = 0, who = null) {
    const { state: s, world: w } = this.g, M = this.M, st = M.st, i = b.y * w.size + b.x, d = defOf(b.type), home = d.sector === 'R', out = [], a = M.sim.traffic?.door?.(i) ?? -1, jam = a >= 0 ? w.traffic[a] : 0;
    const say = (cause, value, weight, tone, ...texts) => { if (weight > .12) out.push({ cause, value: Math.round(value * 100) / 100, weight, tone, text: texts[(this.h(b.id, seed + s.year, cause.length * 17 + texts.length) * texts.length) | 0] }); };
    if (d.power < 0 && !b.powered && !b.shut) say('power', 0, 3, 'bad', 'Siamo al buio: si cucina a lume di candela.', 'Manca la corrente e nessuno sa dire fino a quando.');
    if (!b.watered && d.water < 0) say('water', 0, 1.1, 'bad', 'Dal rubinetto esce solo aria.', 'L\'acqua la portiamo su con le taniche.');
    say('pollution', w.pollution[i], (w.pollution[i] - 55) / 70, 'bad', 'Stendo i panni bianchi e li ritiro grigi.', 'Con quest\'aria teniamo le finestre chiuse.');
    say('crime', w.crime[i], (w.crime[i] - 60) / 70, 'bad', 'Dopo cena non si scende volentieri.', 'Hanno forzato tre portoni in un mese.');
    say('traffic', jam, (jam - 95) / 90, 'bad', 'La strada è una coda con i marciapiedi.', st.evShare > .5 ? 'Le auto non fanno rumore, ma sono sempre ferme qui davanti.' : 'Clacson dalle sette del mattino.');
    say('waste', w.waste[i], (w.waste[i] - 60) / 80, 'bad', 'I sacchi restano all\'angolo per giorni.', 'Il camion dei rifiuti qui è una leggenda.');
    if (home) {
      const own = M.homeRent(b), burden = own / Math.max(.6, homeIncome(M)); say('rent', burden, (burden - .36) / .12, 'bad', `L'affitto si porta via ${Math.round(burden * 100)} fiorini su cento.`, 'Se aumentano ancora, torniamo da mia madre.');
      if (b.commute !== undefined) say('commute', b.commute, (.42 - b.commute) / .3, 'bad', 'Il lavoro è dall\'altra parte della città e il viaggio non finisce mai.', 'Tra andata e ritorno perdo due ore al giorno.');
      say('health', w.health[i], (45 - w.health[i]) / 60 * clamp01(s.population / 4000), 'bad', 'Per una visita bisogna attraversare mezza città.', 'Il medico più vicino non è vicino.');
      say('education', w.education[i], (42 - w.education[i]) / 60 * clamp01(s.population / 3000), 'bad', 'La scuola è lontana e i ragazzi escono di casa col buio.');
      if (s.year >= 2003) say('fibre', M.fields.fibre[i], (60 - M.fields.fibre[i]) / 110 * clamp01((s.year - 2000) / 15), 'bad', 'La rete va a singhiozzo: le riunioni le faccio dal balcone.', 'Aspettiamo la fibra da anni.');
      if (s.year >= 2018) say('charge', M.fields.charge[i], (60 - M.fields.charge[i]) / 140 * clamp01(st.evShare * 2.5), 'bad', 'Vorrei un\'auto elettrica, ma non saprei dove attaccarla.', 'La colonnina più vicina è sempre occupata, o sempre lontana.');
      say('heat', M.fields.heat[i], st.heatwave * M.fields.heat[i] / 110, 'bad', 'Di notte dormiamo in terrazza: dentro si soffoca.', 'Trentacinque gradi e nemmeno un albero.');
      say('taxes', s.taxes.R, (s.taxes.R - 12) / 6, 'bad', 'Le tasse sulla casa crescono più dei gerani.');
      const nice = w.value[i]; say('value', nice, (nice - 135) / 90, 'good', 'Qui si vive bene: verde, servizi e due chiacchiere sulle scale.', 'Dalla finestra si vede perché ho scelto questa via.'); say('transit', w.transit[i], (w.transit[i] - 120) / 160, 'good', st.evShare === undefined || s.year < 1950 ? 'La fermata è sotto casa: in centro si arriva in un attimo.' : 'La fermata è sotto casa: per il centro la macchina non serve.');
      if (st.remote > .1 && (!who || who.desk) && M.fields.fibre[i] >= 60) say('remote', st.remote, st.remote * 1.2, 'good', 'Due giorni la settimana lavoro in cucina, con il gatto sulla tastiera.');
    } else {
      if (b.fill !== undefined) say('workers', b.fill, (.55 - b.fill) / .3, 'bad', 'Cerchiamo personale da mesi e non risponde nessuno.', 'Con così poche braccia non si aprono tutti i banchi.');
      if (d.sector === 'I' && b.freight !== undefined) say('freight', b.freight, (.4 - Math.max(b.freight, M.sim.localTrade || 0)) / .3, 'bad', 'I camion impiegano più a uscire dal golfo che a caricare.');
      if (d.sector === 'I' && b.sector) { const k = s.industries[b.sector]?.demand ?? 1; say('market', k, (.75 - k) / .4, 'bad', 'Gli ordini calano e il magazzino è pieno.'); say('market', k, (k - 1.1) / .4, 'good', 'Il mercato tira: si lavora anche il sabato.'); say('taxes', s.industries[b.sector]?.tax ?? 10, ((s.industries[b.sector]?.tax ?? 10) - 12) / 6, 'bad', 'Tolte le tasse, resta l\'odore della merce.'); }
      if (d.sector === 'C') { say('online', st.online, (st.online - .1) / .25 * (d.grow === 'CL' ? 1 : .3), 'bad', 'Provano le scarpe qui e le comprano sul telefono.', 'Metà dei clienti entra solo per ritirare un pacco.'); const walk = M.sim.traffic?.footfall?.[a] || 0; say('footfall', walk, walk / 900, 'good', 'Davanti alla vetrina passa mezza città.'); say('tourism', s.tourism, s.tourism / Math.max(1, s.population) - .12, 'good', 'D\'estate i forestieri tengono in piedi la cassa.'); say('taxes', s.taxes.C, (s.taxes.C - 12) / 6, 'bad', 'Tra affitto e tasse, il banco rende poco.'); }
      if (st.digital.outage) say('network', st.digital.outage, 1.6, 'bad', 'Rete ferma: si fanno i conti a mano.');
    }
    return out.sort((p, q) => q.weight - p.weight).slice(0, 5).map(({ weight, ...o }) => o);
  }

  // --- buildings ---------------------------------------------------------------------------------
  /** Everything about a building. b: the record, its id, or {x,y}. limit: families or firms listed one by one. */
  describe(b, limit = 12) {
    const w = this.g.world; if (typeof b === 'number') b = w.buildings.get(b); else if (b && b.type === undefined && Number.isInteger(b.x)) b = w.buildingAt(b.x, b.y); if (!b || !w.buildings.has(b.id)) return null; const d = defOf(b.type); if (!d) return null;
    const base = { id: b.id, type: b.type, name: d.name, x: b.x, y: b.y, year: this.born(b), age: Math.floor(this.M.sim.ageYears(b)), abandoned: !!b.abandoned };
    if (b.abandoned) return { ...base, kind: 'vuoto', summary: 'Vetri impolverati e posta che nessuno ritira.', opinions: [] };
    const energy = this.energy(b, d); if (d.sector === 'R') return this.homes(b, base, energy, limit); if (d.sector) return this.firms(b, d, base, energy, limit); return this.civic(b, d, base, energy);
  }
  /** Class, yearly consumption and where it goes. A person really uses about a MWh a year at home, before cars and heat pumps. */
  energy(b, d) {
    const { state: s } = this.g, st = this.M.st, law = s.ordinances, y = this.born(b); if (!d.g) { const mw = d.power < 0 ? -d.power : 0; return { mw, kwh: Math.round(mw / .005 * 1000), produces: d.power > 0 ? Math.round(b.output ?? 0) : 0 }; }
    const grade = clamp(curve([[1900, 6.4], [1960, 6], [1985, 4.6], [2005, 3], [2020, 1.2], [2040, .2]], y) - ((b.level || 1) - 1) * .15 - (law.persiane ? 1 : 0) - (law.tetti_vivi ? .3 : 0) + (this.h(b.id, 1, 70) - .5) * 1.4, 0, 6);
    const panels = this.h(b.id, 2, 71) < st.roofSolar, pump = this.h(b.id, 3, 72) < st.heatPumps, warm = curve([[0, .35], [3, .8], [6, 1.5]], grade), ppl = b.people || 0, each = d.sector === 'R' ? curve([[1900, 60], [1950, 280], [1980, 850], [2010, 1150], [2060, 1050]], s.year) : d.sector === 'C' ? 2400 : 5200;
    const kwh = ppl * each * (.8 + .06 * grade), heat = d.sector === 'R' && pump ? ppl * 550 * warm : 0, sun = panels ? 1600 * (d.grow[1] === 'H' ? .43 : .26) * .35 * .2 * 1300 * d.w * d.h : 0;
    return { class: CLASSES[Math.round(grade)], kwh: Math.round((kwh + heat) / 10) * 10, solar: Math.round(sun / 10) * 10, panels, heating: pump ? 'pompa di calore' : st.warmed > .1 && this.h(b.id, 4, 73) < st.warmed ? 'tubi della casa del calore' : s.year < 1950 ? 'stufa' : 'caldaia' };
  }
  /** What one household pays: the rent of an average home in that building, for the rooms it really has. One sum for the house, the family and each of its people. */
  lease(b, f) { const size = Math.round((38 + 17 * f.people.length) * (.8 + .5 * this.h(b.id, f.k, 82))); return { size, due: Math.round(this.M.homeRent(b) * size / 90 * 100) / 100 }; }
  /** A home let by the night: whoever sleeps there is not a resident to follow. */
  tourists(b, f) { return this.h(b.id, f.k * 997 + f.e, 80) < this.M.st.housing.shortLets; }
  homes(b, base, energy, limit) {
    const { state: s } = this.g, M = this.M, st = M.st, d = defOf(b.type), income = homeIncome(M), rent = M.homeRent(b), rows = [], ages = [0, 0, 0, 0], ways = {}, roles = {}; let total = 0, count = 0, cars = 0, evs = 0;
    for (const f of this.families(b)) {
      const shown = count < limit, tourist = this.tourists(b, f), people = []; count++;
      for (const p of f.people) { total++; const a = this.person(b, p); ages[p.age < 19 ? 0 : p.age < 40 ? 1 : p.age < 67 ? 2 : 3]++; roles[a.role] = (roles[a.role] || 0) + 1;
        if (a.role === 'lavora' && (shown || total <= 60)) { const j = this.workplace(b, p, a), dist = j ? Math.hypot(j.x - b.x, j.y - b.y) : 30; a.mode = this.mode(b, p, dist, a); a.travel = MODE_WORDS[a.mode]; a.work = j ? { id: j.id, name: defOf(j.type).name, x: j.x, y: j.y } : null; ways[a.mode] = (ways[a.mode] || 0) + 1; if (/^(car|ev|auto)$/.test(a.mode)) { cars++; if (a.mode !== 'car') evs++; } } else if (a.role === 'lavora') a.travel = null; if (shown) people.push(a); }
      if (shown) { const workers = people.filter(p => p.role === 'lavora').length, old = people.filter(p => p.role === 'pensione').length, pay = Math.round((workers * 2.5 * (.75 + .5 * this.h(b.id, f.k, 81)) * (.55 + .45 * clamp(s.eq / Math.max(30, M.sim.eraEq || 60), .75, 1.35)) + old * 1.5) * 100) / 100, { size, due } = this.lease(b, f);
        rows.push(tourist ? { name: 'Alloggio per turisti', tourists: f.people.length, since: f.came, people: [], rent: Math.round(due * 1.8 * 100) / 100, note: 'Valigie che cambiano ogni tre giorni.' } : { name: `Famiglia ${f.name}`, since: f.came, people, area: size, rent: due, income: pay, burden: pay ? Math.round(due / pay * 100) / 100 : null, kwh: Math.round(energy.kwh / Math.max(1, b.people) * f.people.length) }); }
    }
    const burden = rent / Math.max(.6, income), parts = Object.entries(ways).sort((p, q) => q[1] - p[1]);
    return { ...base, kind: 'case', residents: total, capacity: capacityOf(b, d), households: count, families: rows, ages: { ragazzi: ages[0], giovani: ages[1], adulti: ages[2], anziani: ages[3] }, roles, travel: ways, cars: { counted: cars, electric: evs }, rent: Math.round(rent * 100) / 100, burden: Math.round(burden * 100) / 100, energy, opinions: this.opinions(b),
      summary: total ? `${fmt(total)} ${total === 1 ? 'persona' : 'persone'} in ${fmt(count)} ${count === 1 ? 'casa' : 'case'}. Un alloggio medio costa ${dec(rent.toFixed(2))} fiorini l'anno: peso ${burdenWords(burden)}. Classe energetica ${energy.class}, ${energy.heating}.${parts.length ? ` Al lavoro si va soprattutto ${parts[0][0] === 'home' ? 'restando a casa' : MODE_WORDS[parts[0][0]]}.` : ''}` : 'Case finite da poco: si aspettano i primi inquilini.' };
  }
  firms(b, d, base, energy, limit) {
    const { state: s } = this.g, st = this.M.st, y = s.year, out = []; let left = Math.round(b.people || 0), count = 0; const mean = d.sector === 'I' ? (d.grow === 'IH' ? 60 : 12) : d.grow === 'CH' ? 16 : 4;
    for (let k = 0; left > 0 && k < 3000; k++) {
      const stay = 5 + Math.floor(this.h(b.id, k, 90) * 30), shift = Math.floor(this.h(b.id, k, 91) * stay), e = Math.floor((y + shift) / stay), q = k * 991 + e * 7907, n = Math.min(left, Math.max(1, Math.round(mean * (.35 + 1.5 * this.h(b.id, q, 92) ** 2)))); left -= n; count++; if (out.length >= limit) continue;
      const fam = list(FAMILIES, this.h(b.id, q, 93)), trade = TRADES[b.trade] && this.h(b.id, q, 97) < .8 ? list(TRADES[b.trade].words, this.h(b.id, q, 98)) /* J */ : d.sector === 'I' ? list(WORKS[b.sector] || WORKS.officine, this.h(b.id, q, 94)) : of(d.grow === 'CH' && this.h(b.id, q, 95) < .7 ? OFFICES : SHOPS, y, this.h(b.id, q, 94)), desk = d.grow === 'CH' && OFFICES.some(o => o[0] === trade);
      const health = d.sector === 'I' ? (s.industries[b.sector]?.demand ?? 1) : clamp(1 + s.demand.C * .4 - (desk ? 0 : st.online * .8), .3, 1.6);
      out.push({ name: `${trade} ${fam}`, trade, employees: n, since: Math.max(base.year, e * stay - shift), fromHome: desk ? Math.round(n * st.remote) : 0, online: desk ? 0 : Math.round(st.online * (.5 + this.h(b.id, q, 96)) * 100) / 100, turnover: Math.round(n * (d.sector === 'I' ? 9 : 6.4) * health), mood: health > 1.1 ? 'in crescita' : health < .75 ? 'in difficoltà' : 'stabile' });
    }
    const people = Math.round(b.people || 0), cap = capacityOf(b, d), away = out.reduce((a, f) => a + f.fromHome, 0);
    return { ...base, kind: d.sector === 'I' ? 'officine' : 'botteghe', sector: b.sector || null, workers: people, capacity: cap, companies: count, firms: out, energy, opinions: this.opinions(b),
      summary: people ? `${fmt(people)} addetti su ${fmt(cap)} in ${fmt(count)} ${count === 1 ? 'impresa' : 'imprese'}${b.sector ? `, settore ${SECTOR_NAMES[b.sector].toLowerCase()}` : ''}.${away ? ` Oggi ${fmt(away)} scrivanie sono vuote: si lavora da casa.` : ''}${b.fill !== undefined && b.fill < .5 ? ' Mancano braccia.' : ''}` : 'Saracinesche abbassate: nessuno ha ancora aperto.' };
  }
  civic(b, d, base, energy) {
    const M = this.M, st = M.st, g = st.grid, s = this.g.state, rows = [], add = (label, value, tone = 'neutral') => rows.push({ label, value: String(value), tone }), T = TRAITS[b.type], F = M.fields, i = b.y * this.g.world.size + b.x; let text = d.desc || '';
    if (d.jobs) add('Addetti', d.jobs); if (d.upkeep) add('Gestione', `${florins(d.upkeep)} l'anno`);
    switch (b.type) {
      case 'm_battery': add('Potenza alla punta', `${Math.round(d.power * g.out.battery)} di ${d.power} MW`, g.out.battery > .6 ? 'good' : 'bad'); add('Energia in tutta la città', `${fmt(g.stored)} di ${fmt(g.capacity)} MWh`); text = g.out.battery < .4 ? 'Si riempiono a metà: in città non avanza abbastanza corrente da mettere via.' : g.short > 0 ? 'La sera danno tutto, e non basta.' : 'Caricano quando la corrente avanza e scaricano a cena.'; break;
      case 'm_charge': { const evs = st.cars.electric * (1 - M.S.yards), use = clamp01(evs / Math.max(1, M.S.plazas * T.cars)); add('Colonnine', 24); add('Uso', `${Math.round(use * 100)}%`, use > .95 ? 'bad' : 'neutral'); text = use > .95 ? 'Sempre pieno: servirebbe un altro piazzale.' : use < .1 ? 'Le auto elettriche sono ancora poche: i posti restano vuoti.' : 'Un\'ora di sosta, un caffè, duecento chilometri.'; break; }
      case 'm_datacenter': case 'm_datasea': { const D = st.digital, wet = d.water < 0 && !b.watered; add('Macchine', `${T.compute} MW`); add('Occupate', `${Math.round(100 * clamp01(D.used / Math.max(1, D.capacity)))}%`); add('Calore', d.water < 0 ? (M.mem.reuse.length ? 'ceduto alle case' : 'disperso in aria') : 'ceduto al mare'); add('Fibra', F.fibre[i] >= 60 ? 'collegata' : 'assente', F.fibre[i] >= 60 ? 'good' : 'bad'); text = D.outage ? `Ferma ancora per ${D.outage} giorni.` : F.fibre[i] < 60 ? 'Senza una centrale della fibra vicina le macchine parlano da sole.' : wet ? 'Manca l\'acqua per raffreddare: metà delle file è spenta.' : `Affitti alle imprese di qui e della regione. ${d.water < 0 && !M.mem.reuse.length ? 'Una casa del calore vicina userebbe quello che butta.' : ''}`.trim(); break; }
      case 'm_exchange': add('Case collegate in città', `${Math.round(st.fibreCover * 100)}%`); break; case 'm_mast': add('Copertura in città', `${Math.round(st.mobileCover * 100)}%`); break;
      case 'm_heat': add('Residenti serviti in città', `${Math.round(st.warmed * 100)}%`); add('Calore di recupero', M.mem.reuse.includes(b.id) ? 'da una sala dati' : 'nessuno', M.mem.reuse.includes(b.id) ? 'good' : 'neutral'); break;
      case 'm_hydrogen': add('Corrente usata', `${fmt(g.hydrogen || 0)} MWh al giorno`); text = g.flexed > 0 ? 'Oggi lavora con vento e sole che nessuno voleva.' : 'Non avanza corrente: lavora poche ore di notte.'; break;
      case 'm_ebus': add('Bus elettrici in città', `${Math.round(st.ebusShare * 100)}%`); break; case 'm_locker': add('Pacchi negli armadi', `${Math.round((st.parcels.lockers || 0) * 100)}%`); break; case 'm_logistics': add('Pacchi al giorno in città', fmt(st.parcels.perDay)); add('Furgoni', fmt(st.parcels.vans)); break;
      case 'm_startup': add('Imprese nate qui', fmt(st.firms / Math.max(1, M.S.startups))); text = s.eq < 80 ? 'Le idee ci sono, manca chi le sappia scrivere: più scuola, più imprese.' : 'Si litiga per la lavagna e per l\'ultima presa libera.'; break;
      case 'm_vertical': add('Pasti al giorno', fmt(T.meals)); break; case 'm_capture': add('Tolte dall\'aria', `${fmt(T.co2)} t l'anno`); break; case 'm_shore': add('Banchine servite', Math.min(T.docks, Math.round(M.S.dock)), M.S.dock ? 'good' : 'bad'); if (!M.S.dock) text = 'Non c\'è ancora un porto: la presa aspetta una nave.'; break;
      case 'm_control': add('Risparmio sulle code', `${dec(Math.round(M.S.control * 50) / 10)}%`); break; case 'm_droneport': add('Pacchi in volo', fmt(st.parcels.air)); break;
      default: if (d.power > 0) add('Produce', `${Math.round(b.output ?? 0)} di ${Math.round(d.power * (b.legacy || 1))} MW`);
    }
    return { ...base, kind: 'servizio', rows, energy, staff: d.jobs || 0, opinions: this.opinions(b).filter(o => !['footfall', 'online'].includes(o.cause)), summary: text };
  }

  // --- one citizen, a whole day ------------------------------------------------------------------
  /** Ids look like "home.flat.family.person". Someone who has moved out answers {gone:true}. */
  citizen(id) {
    const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(String(id)); if (!m) return null; const [bid, k, e, who] = m.slice(1).map(Number), b = this.g.world.buildings.get(bid);
    const away = { id: String(id), gone: true, text: 'Non abita più qui: ha traslocato, o il tempo ha fatto il suo corso.' }; if (!b || defOf(b.type)?.sector !== 'R' || b.abandoned) return away; let p = null, fam = null; for (const f of this.families(b)) if (f.k === k) { fam = f; p = f.e === e && f.people.find(q => q.m === who); break; } else if (f.k > k) break;
    if (!p) return away; if (this.tourists(b, fam)) return { ...away, text: 'Non abita più qui: l\'alloggio ospita turisti, una valigia alla volta.' }; const a = this.person(b, p), day = this.day(b, p, a), i = b.y * this.g.world.size + b.x, energy = this.energy(b, defOf(b.type));
    return { ...a, home: { id: b.id, x: b.x, y: b.y, name: defOf(b.type).name, since: fam.came }, family: fam.people.filter(q => q !== p).map(q => ({ id: q.id, name: `${q.first} ${q.last}`, age: q.age })), day: day.stops, commute: day.commute, rent: this.lease(b, fam).due, kwh: Math.round(energy.kwh / Math.max(1, b.people)), online: this.M.fields.fibre[i] >= 60, opinions: this.opinions(b, p.q, a).slice(0, 3), text: this.portrait(a, fam, day) };
  }
  portrait(a, fam, day) { const c = day.commute; return `${a.name}, ${a.age} anni, ${a.job}. Vive qui dal ${fam.came}.${c ? c.mode === 'home' ? ' Oggi lavora al tavolo di cucina.' : ` Va ${{ scuola: 'a scuola', università: 'all\'università' }[a.role] || 'al lavoro'} ${MODE_WORDS[c.mode]}: ${c.minutes} minuti.` : ''}`; }
  /** Stops in order of time: {from,to (minutes after midnight), time, label, x, y, mode}. */
  day(b, p, a) {
    const g = this.g, s = g.state, n = g.world.size, r = k => this.h(b.id, p.q * 31 + (s.totalDays % 7), k), stops = [], free = s.day % 7 === 6 || s.day % 7 === 0, at = q => ({ x: q.x, y: q.y, place: defOf(q.type).name, building: q.id }); const home = { ...at(b), place: 'casa' }; let t = 0, commute = null, here = b;
    const go = (from, label, q = here, mode) => { if (stops.length) { stops.at(-1).to = Math.round(from); } stops.push({ from: Math.round(from), to: 1440, time: clock(from), label, ...(q === b ? home : at(q)), ...(mode ? { mode, how: MODE_WORDS[mode] } : {}) }); here = q; t = from; };
    const travel = (from, q, label, a2) => { const dist = Math.hypot(q.x - here.x, q.y - here.y), mode = a2 || this.mode(b, p, dist, { ...a, desk: false }), min = this.minutes(mode, dist, this.M.sim.traffic?.access?.[here.y * n + here.x] ?? -1); go(from, `In viaggio ${MODE_WORDS[mode]}`, here, mode); go(from + min, label, q); return { mode, minutes: min, distance: Math.round(dist * 40) }; };
    const wake = (a.role === 'pensione' ? 360 : a.role === 'lavora' && a.sector === 'I' ? 345 : 405) + r(1) * 70; go(0, 'Dorme'); go(wake, a.age < 3 ? 'Si sveglia e sveglia tutti' : 'Colazione');
    // breakfast lasts half an hour: whoever does not leave the house at once has a morning, a lunch and an afternoon
    const morning = until => { if (until - wake > 55) go(wake + 35, a.age < 3 ? 'Gattona per casa' : a.role === 'asilo' ? 'Gioca in cortile' : a.role === 'pensione' ? 'Radio e giornale' : free ? 'Una mattina senza fretta' : a.role === 'casa' ? 'Letti da rifare e bucato' : a.role === 'cerca lavoro' ? 'Si prepara e pettina il curriculum' : 'Riordina e si prepara'); };
    const noon = after => { go(775, 'Pranzo'); go(825, after); };
    if (a.role === 'lavora' && !free) {
      const j = this.workplace(b, p, a), dist = j ? Math.hypot(j.x - b.x, j.y - b.y) : 0, mode = j && this.mode(b, p, dist, a), start = (a.sector === 'I' ? 480 : 525) + r(2) * 40;
      if (!j) go(wake + 45, 'Lavora fuori città'); else if (mode === 'home') { commute = { mode, minutes: 0, distance: 0 }; go(wake + 45, 'Lavora in cucina, in rete con l\'ufficio'); go(780, 'Pranzo'); go(830, 'Ancora al lavoro'); go(1060, 'Chiude il computer'); }
      else { const min = this.minutes(mode, dist, -1), leave = Math.max(wake + 20, start - min); morning(leave); commute = travel(leave, j, `Al lavoro: ${a.job}`, mode); go(780, 'Pausa pranzo', j); go(825, `Al lavoro: ${a.job}`, j); const end = (a.sector === 'C' ? 1090 : 1020) + r(3) * 35; const back = this.minutes(mode, dist, -1); go(end, `In viaggio ${MODE_WORDS[mode]}`, j, mode); go(end + back, 'A casa', b); if (mode === 'ev') stops.at(-1).label = this.M.st.smart > .5 ? 'A casa: l\'auto si caricherà di notte' : 'A casa: mette l\'auto in carica'; }
    } else if ((a.role === 'scuola' || a.role === 'università') && !free) { const q = this.place(b, p, a.role); if (q) { morning(Math.max(wake + 25, 460)); commute = travel(Math.max(wake + 25, 460), q, a.role === 'scuola' ? 'A lezione' : 'Lezioni e biblioteca'); travel(a.role === 'scuola' ? 810 : 960, b, 'A casa: compiti, o quasi'); } else go(490, 'La scuola è troppo lontana: resta a casa'); }
    else if (a.role === 'cerca lavoro' && !free) { morning(570); go(570, 'Lettere, telefonate, annunci'); noon('Un giro a chiedere in cantieri e botteghe'); } else if (a.role === 'casa' && !free) { morning(540); go(540, 'Spesa, conti e faccende'); noon('Rammendi, conti e una visita ai vicini'); } else if (a.role === 'pensione') { const q = this.place(b, p, this.h(b.id, p.q, 85) < .25 ? 'cura' : 'svago'); morning(570); if (q && p.age < 88) { travel(570, q, defOf(q.type).service === 'health' ? 'In sala d\'attesa' : 'Quattro passi e quattro chiacchiere'); travel(700, b, 'Pranzo'); go(t + 50, 'Un sonnellino e due faccende'); } else { go(600, this.M.st.care > .4 ? 'Visita in video con l\'infermiera' : 'Alla finestra'); noon('Un sonnellino, poi la radio'); } }
    else { morning(775); noon(a.age < 6 ? 'Un sonnellino, poi i giochi' : 'Un pomeriggio in casa'); }
    const calm = t + 30; if (a.age >= 6 && r(5) < (free ? .8 : .38)) { const online = this.M.st.online > .12 && r(6) < this.M.st.online, q = online ? null : this.place(b, p, r(7) < .5 ? 'svago' : 'C'), from = Math.max(calm, free ? 630 : 1090); if (online) go(from, 'Fa acquisti sullo schermo'); else if (q && from < 1220) { travel(from, q, defOf(q.type).leisure ? `Un'ora di svago: ${defOf(q.type).name.toLowerCase()}` : 'Compere e un caffè'); travel(Math.min(1290, t + 70), b, 'A casa'); } }
    if (t < 1200) go(1200, 'Cena'); go(Math.max(t + 25, a.age < 12 ? 1275 : 1360) + r(8) * 25, 'Dorme'); for (const q of stops) { q.from = Math.min(1439, q.from); q.time = clock(q.from); q.to = Math.min(1440, q.to); }
    return { stops: stops.filter((q, i) => q.to > q.from || i === stops.length - 1), commute };
  }
  /** Where that person is at an hour of the day (0..24), to follow them on the map. */
  where(id, hour) {
    const c = typeof id === 'object' ? id : this.citizen(id); if (!c || c.gone) return c || null; const m = clamp(hour * 60, 0, 1439), k = Math.max(0, c.day.findIndex(q => m >= q.from && m < q.to)), q = c.day[k], next = c.day[k + 1]; if (!q.mode || !next) return { ...q };
    const u = clamp01((m - q.from) / Math.max(1, q.to - q.from)); return { ...q, x: q.x + (next.x - q.x) * u, y: q.y + (next.y - q.y) * u, towards: next.place };
  }
  /** Some residents to start from, spread over the town: same day, same people. */
  sample(count = 6) { const L = this.index().R, out = []; for (let k = 0; out.length < count && k < count * 6 && L.length; k++) { const b = this.g.world.buildings.get(L[(this.h(this.g.state.totalDays, k, 99) * L.length) | 0]); if (!b?.people) continue; const f = this.families(b).next().value, p = f.people[0]; if (!this.tourists(b, f) && !out.some(q => q.id === p.id)) out.push({ ...this.person(b, p), x: b.x, y: b.y }); } return out; }

  // --- streets -----------------------------------------------------------------------------------
  /** Vehicles of a street tile: how many an hour, of what kind, how fast, how loud. null where nothing drives. */
  road(x, y) {
    const { world: w, state: s } = this.g, n = w.size; if (!Number.isInteger(x) || !Number.isInteger(y) || !w.inb(x, y)) return null; const i = y * n + x, v = w.net[i]; if (!(v & (NET.ROAD | NET.HIGHWAY | NET.RAMP | NET.TRAM | NET.BIKE))) return null;
    const M = this.M, st = M.st, sim = M.sim, wheels = !!(v & (NET.ROAD | NET.HIGHWAY | NET.RAMP)), jam = w.traffic[i] / 255, cap = (v & NET.HIGHWAY ? CAP_HWY : v & NET.RAMP ? CAP_ROAD * 2 : CAP_ROAD) * clamp(.55 + .45 * (sim.eff?.transport ?? 1), .5, 1.05);
    // the map keeps 1 - exp(-commuters / capacity): turned back into trips, there and back, plus shopping, school and errands
    const trips = wheels ? -Math.log(1 - Math.min(.985, jam)) * cap * 3.1 : 0; let I = 0, C = 0, R = 0; for (let yy = Math.max(0, y - 3); yy <= Math.min(n - 1, y + 3); yy++) for (let xx = Math.max(0, x - 3); xx <= Math.min(n - 1, x + 3); xx++) { const z = w.zone[yy * n + xx]; if (z > 4) I++; else if (z > 2) C++; else if (z) R++; }
    const all = Math.max(1, I + C + R), T = s.transport.shares, y0 = s.year, lorries = trips * (.03 + .17 * I / all + (v & NET.HIGHWAY ? .05 : 0)), vans = trips * (.02 + .05 * C / all) + Math.min(trips * .12, st.parcels.vans * .6 * (R + C) / all), bus = v & NET.ROAD && w.transit[i] > 40 && (T.bus || 0) > 0 ? Math.min(260, 40 + trips * .012) : 0;
    const motor = trips * curve([[1910, 0], [1950, .22], [1975, .12], [2020, .09], [2080, .05]], y0), carts = trips * curve([[1900, .72], [1925, .3], [1950, .06], [1965, 0]], y0), cars = Math.max(0, trips - lorries - vans - motor - carts), auto = cars * st.autoShare, ev = (cars - auto) * st.evShare; const bikes = (v & NET.BIKE ? 90 : 0) + (wheels ? 24 : 0) * (1 + 6 * (T.bike || 0)) * clamp01(s.population / 3000), scooters = y0 >= 2011 ? M.S.sharedCover * 110 * clamp01(s.population / 8000) : 0;
    const mix = { cars: cars - auto - ev, electric: ev, driverless: auto, motorbikes: motor, vans, lorries, buses: bus * (1 - st.ebusShare), electricBuses: bus * st.ebusShare, carts, trams: v & NET.TRAM ? 150 : 0, bikes, scooters }; let day = 0; for (const k in mix) { mix[k] = Math.round(mix[k]); day += mix[k]; }
    const hourly = HOURS.map((q, h) => Math.round((day - mix.lorries - mix.vans) * q + (mix.lorries + mix.vans) * (h > 5 && h < 20 ? 1 / 14 : 0))), peak = hourly.indexOf(Math.max(...hourly)), limit = v & NET.HIGHWAY ? 110 : s.ordinances.passo_uomo ? 30 : 50, speed = Math.round(limit / (1 + 2.6 * jam * jam) * (v & NET.HIGHWAY ? 1 : .8));
    const loud = Math.max(1, (mix.cars + mix.motorbikes * 3 + mix.vans * 2 + mix.lorries * 6 + mix.buses * 6 + (mix.electric + mix.driverless + mix.electricBuses * 2) * .45 + mix.trams * 3) / 16), noise = Math.round(clamp(38 + 9 * Math.log10(loud) + (v & NET.HIGHWAY ? 6 : 0), 30, 86));
    const clean = mix.electric + mix.driverless, four = Math.max(1, clean + mix.cars), text = !wheels ? v & NET.TRAM ? 'Solo tram e campanelli.' : 'Solo biciclette e chi le guarda passare.' : jam > .67 ? `Bloccata nelle ore di punta: si va a ${speed} all'ora.` : jam > .35 ? 'Molto usata, ma scorre.' : 'Tranquilla per gran parte del giorno.';
    return { x, y, kind: v & NET.HIGHWAY ? 'superstrada' : v & NET.RAMP ? 'svincolo' : v & NET.ROAD ? 'strada' : v & NET.TRAM ? 'tram' : 'ciclabile', perDay: day, mix, hours: hourly, peakHour: peak, peakFlow: hourly[peak], speed: wheels ? speed : null, jam: Math.round(jam * 100) / 100, noise, electricShare: Math.round(clean / four * 100) / 100,
      summary: `${fmt(day)} mezzi al giorno, ${fmt(hourly[peak])} nell'ora di punta (ore ${peak}). ${text}${y0 >= 2012 && wheels ? ` ${Math.round(clean / four * 100)} auto su cento sono elettriche.` : ''} Rumore ${noise} decibel.` };
  }
}
export { MODE_WORDS, HOURS };
