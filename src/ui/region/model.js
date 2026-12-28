// What the window of the gulf says, worked out from the view of the region: no DOM and no network, so that every sentence can be tried on its own.
import { SIDES, GOODS, TRADE, LIMITS, cityOf, neighboursOf, sideOf, lotAt, NEWCOMER, linkState, spareOf, needOf, monthsLeft, cancelFee, delivery, workPhase, WORKS, BREACH, BREACH_MONTHS } from '../../net/protocol.js';
const nf = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' }), n = v => nf.format(Math.round(v || 0)), ƒ = v => `ƒ\u00a0${n(v)}`;
export const SIDE_IN = { N: 'a nord', E: 'a est', S: 'a sud', W: 'a ovest' }, WAY_NAME = { road: 'Strada', rail: 'Ferrovia', wire: 'Linea elettrica', pipe: 'Acquedotto' };
export const GOOD = { power: { name: 'Energia', of: 'di energia', unit: 'MW' }, water: { name: 'Acqua', of: 'd’acqua', unit: 'unità' }, waste: { name: 'Rifiuti', of: 'di rifiuti', unit: 't al mese' } };
export const CREW = { fire: 'Pompieri', police: 'Agenti', medic: 'Medici' };
const DO = { road: 'Costruisci una strada', rail: 'Posa i binari', wire: 'Tira una linea elettrica', pipe: 'Posa una tubatura' }, THEIR = { road: 'la strada', rail: 'la ferrovia', wire: 'la linea elettrica', pipe: 'la tubatura' };

const sentence = l => { const t = l.join(' e '); return t[0].toUpperCase() + t.slice(1); };

/** An operation of the rules as a command of the city on the table (src/api/region.js), or null when it is not one. */
export function commandOf(op) {
  switch (op.t) {
    case 'offer': return { name: 'region_offer', input: { city: op.to, goods: op.kind, direction: op.dir, amount: op.amount, price: op.price, years: Math.round(op.months / 12) } };
    case 'accept': case 'decline': case 'withdraw': case 'cancel': return { name: 'region_answer', input: { contract: op.contract, action: op.t } };
    case 'gift': return { name: 'region_give', input: { city: op.to, amount: op.amount, ...(op.note ? { note: op.note } : {}) } }; case 'work_give': return { name: 'region_give', input: { work: op.work, amount: op.amount } };
    case 'aid': return { name: 'region_aid', input: { city: op.to, unit: op.kind } }; case 'work_start': return { name: 'region_work', input: { kind: op.kind } }; case 'say': return { name: 'region_say', input: { text: op.text } }; default: return null;
  }
}
export const amountOf = (kind, v) => `${n(v)} ${GOOD[kind].unit}`;
const years = m => (m < 12 ? (m === 1 ? 'un mese' : `${m} mesi`) : m % 12 ? `${Math.floor(m / 12)} ${m < 24 ? 'anno' : 'anni'} e ${m % 12} ${m % 12 === 1 ? 'mese' : 'mesi'}` : m === 12 ? 'un anno' : `${m / 12} anni`);
export const lasting = years;
/** Cities of mine in this view, the one on the table first. */
export const mineOf = (view, first) => Object.values(view?.cities || {}).filter(c => c.mine).sort((a, b) => (b.id === first) - (a.id === first) || (a.name < b.name ? -1 : 1));

/** Links between two towns seen from `me`: [{kind, name, state: 'both'|'here'|'there'|'none', text}]. */
export function linksBetween(view, me, other) {
  const side = sideOf(view, me, other), A = cityOf(view, me), B = cityOf(view, other); if (!side) return []; const back = SIDES[(SIDES.indexOf(side) + 2) % 4], here = A.snap?.links[side] || {}, there = B.snap?.links[back] || {};
  return Object.keys(WAY_NAME).map(kind => {
    const a = !!here[kind], b = !!there[kind], state = a && b ? 'both' : a ? 'here' : b ? 'there' : 'none';
    return { kind, name: WAY_NAME[kind], side, state, text: { both: 'Aperta: i due tratti si incontrano.', here: `Il tuo tratto è al confine. Manca quello di ${B.name}.`, there: `${B.name} è già al confine. ${DO[kind]} fino al bordo ${SIDE_IN[side]}.`, none: `${DO[kind]} fino al bordo ${SIDE_IN[side]}; ${B.name} deve fare lo stesso dalla sua parte.` }[state] };
  });
}
/** Ways to draw on the chart, one for each pair of neighbouring towns that has at least half a link. */
export function chartWays(view) {
  const out = [];
  for (const l of view.lots) for (const [side, dx, dy] of [['E', 1, 0], ['S', 0, 1]]) {
    const o = lotAt(view, l.x + dx, l.y + dy); if (!l.city || !o?.city) continue; const links = {}; let any = false;
    for (const q of linksBetween(view, l.city, o.city)) { links[q.kind] = q.state === 'none' ? null : q.state; any ||= !!links[q.kind]; } if (any) out.push({ x: l.x, y: l.y, side, links });
  } return out;
}
/** The words that describe a lot to who does not see the chart. */
export function lotLabel(view, x, y, online = [], me = null) {
  const c = cityOf(view, lotAt(view, x, y)?.city), at = `riga ${y + 1}, colonna ${x + 1}`; if (!c) return `Lotto libero, ${at}`;
  return `${c.name}${c.id === me ? ', la città aperta' : c.mine ? ', tua' : `, governata da ${c.mayor}`}, ${c.snap ? `${n(c.snap.population)} abitanti, anno ${c.snap.year}` : 'appena arrivata'}${online.includes(c.id) ? ', in linea adesso' : ''}, ${at}`;
}

/** Who sells, who buys and how it stands, told to the mayor of `me`. */
export function dealView(view, c, me) {
  const sell = c.seller === me, other = cityOf(view, sell ? c.buyer : c.seller), mine = c.by === me, q = amountOf(c.kind, c.amount), take = c.kind === 'waste';
  const title = take ? (sell ? `Accogli i rifiuti di ${other?.name}` : `Affidi i rifiuti a ${other?.name}`) : `${sell ? 'Vendi' : 'Compri'} ${GOOD[c.kind].name.toLowerCase()} ${sell ? 'a' : 'da'} ${other?.name}`;
  const gist = `${q}. ${sell ? 'Incassi' : 'Paghi'} ${ƒ(c.price)} l’anno.`; const left = monthsLeft(c, me), live = c.status === 'active' ? delivery(view, c) : null;
  return { id: c.id, sell, other, mine, title, gist, left, fee: c.status === 'active' ? cancelFee(c, me) : 0, ok: live ? live.ok : true, trouble: !live || live.ok ? null : live.fault === 'link' ? 'Il collegamento non arriva più al confine da tutte e due le parti: finché manca non si consegna e non si paga.' : live.fault === me ? `La tua città non riesce a rispettarlo. Dopo ${BREACH_MONTHS} mesi così il contratto cade e paghi la penale.` : `${cityOf(view, live.fault)?.name || 'L’altra città'} non riesce a rispettarlo: per ora non si paga.` };
}
/** What accepting means, in plain words: [sentence]. */
export function consequences(c, me) {
  const sell = c.seller === me, year = ƒ(c.price), pen = ƒ(c.price * (sell ? BREACH.seller : BREACH.buyer)), months = c.months;
  return [c.kind === 'waste' ? (sell ? `Ricevi ${amountOf(c.kind, c.amount)} di rifiuti e incassi ${year} l’anno, per ${years(months)}.` : `Porti via ${amountOf(c.kind, c.amount)} di rifiuti e paghi ${year} l’anno, per ${years(months)}.`)
    : sell ? `Cedi ${amountOf(c.kind, c.amount)} ${GOOD[c.kind].of} e incassi ${year} l’anno, per ${years(months)}.` : `Ricevi ${amountOf(c.kind, c.amount)} ${GOOD[c.kind].of} e paghi ${year} l’anno, per ${years(months)}.`,
  `Se per ${BREACH_MONTHS} mesi non riesci a rispettarlo, cade e paghi ${pen}. Disdirlo prima costa al massimo ${year}.`];
}
/** Why this contract could not start now, or null. */
export function obstacle(view, c, me) {
  const other = c.seller === me ? c.buyer : c.seller, name = cityOf(view, other)?.name || 'l’altra città', side = sideOf(view, me, other); if (!side) return 'Non siete più confinanti.'; if (!cityOf(view, me)?.snap || !cityOf(view, other)?.snap) return 'Mancano ancora i dati di una delle due città: arrivano da soli quando si apre.';
  const l = linkState(view, me, other, c.kind); if (!l.ok) { const way = THEIR[TRADE[c.kind].links[0]]; return !l.a && !l.b ? `Serve ${way} fino al confine ${SIDE_IN[side]}, da tutte e due le parti.` : !l.a ? `Manca il tuo tratto: porta ${way} fino al bordo ${SIDE_IN[side]}.` : !l.b ? `Manca il tratto di ${name}: ${way} deve arrivare al confine.` : 'I due tratti non sono dello stesso tipo: serve strada con strada o ferrovia con ferrovia.'; }
  if (c.amount > spareOf(view, c.seller, c.kind)) return c.seller === me ? `Non ne hai abbastanza da cedere: ora puoi darne ${amountOf(c.kind, spareOf(view, me, c.kind))}.` : `${name} ora può cederne solo ${amountOf(c.kind, spareOf(view, other, c.kind))}.`;
  if (c.amount > needOf(view, c.buyer, c.kind)) return c.buyer === me ? 'È più di quanto ti serve.' : `È più di quanto serve a ${name}.`; return null;
}
/** Terms that make sense between two towns, or {error}. */
export function quote(view, me, other, kind, dir) {
  const seller = dir === 'sell' ? me : other, buyer = dir === 'sell' ? other : me, T = TRADE[kind], max = Math.min(LIMITS.amount, spareOf(view, seller, kind), needOf(view, buyer, kind)), held = view.contracts.some(c => c.status === 'active' && c.kind === kind && [me, other].includes(c.seller) && [me, other].includes(c.buyer));
  const why = held ? 'Fra voi c’è già un contratto di questo tipo.' : obstacle(view, { seller, buyer, by: me, kind, amount: T.min }, me); if (why || max < T.min) return { ok: false, error: why || `Il minimo è ${amountOf(kind, T.min)}.` };
  const amount = Math.max(T.min, Math.min(max, Math.round(max * 0.6))); return { ok: true, min: T.min, max, amount, unit: Math.round(T.top * 0.7 * 100) / 100, top: T.top, months: 120 };
}

/** Why a city cannot give more than this, in the gulf: { max, text }. give: what the server says of a city of ours, missing for who only holds a seat in it; purse: what is in the till. */
export function giving(give, purse) {
  if (!give) return { max: purse, text: '' }; if (give.wait) return { max: 0, text: `Una città può mandare denaro dopo ${NEWCOMER.months} mesi nel golfo: a questa ${give.wait === 1 ? 'manca un mese' : `mancano ${give.wait} mesi`} del suo calendario.` };
  if (purse < 1) return { max: 0, text: 'In cassa non c’è niente da dare.' }; if (give.max < 1) return { max: 0, text: 'Una città può dare solo quello che ha guadagnato da quando è nel golfo, e finora i suoi conti non hanno lasciato niente. Riprova dopo qualche mese in attivo.' };
  return { max: Math.min(purse, Math.floor(give.max)), text: give.max < purse ? `Puoi dare fino a ${ƒ(give.max)}: quello che la città ha guadagnato da quando è nel golfo.` : '' };
}
/** Sums a slider stops at: round ones, plus the one it starts from and the most that can be given, so that what is read is what is sent. */
export function stops(max, start) { const step = max > 2000 ? 100 : max > 200 ? 10 : 1, s = new Set([Math.max(1, Math.min(start, max)), max]); for (let v = step; v < max; v += step) s.add(v); return [...s].sort((a, b) => a - b); }

/** An emergency somebody can still answer: the news of a mayor who has gone away with the town on fire grows old. */
export const needsHelp = (c, now = Date.now()) => !!c.snap?.emergency && now - c.snapAt < LIMITS.aidFresh;

const RANK = { answer: 0, aid: 1, fix: 2, link: 3, snap: 4, work: 5, wait: 6 };
/** What can be done now, most urgent first: [{kind, text, sub, go}]. */
export function todo(view, me, online = [], now = Date.now()) {
  const out = [], my = cityOf(view, me); if (!my) return out; const near = neighboursOf(view, me);
  for (const c of view.contracts) { const to = c.by === c.seller ? c.buyer : c.seller; if (c.status === 'offer' && cityOf(view, to)?.mine) { const d = dealView(view, c, to); out.push({ kind: 'answer', id: c.id, text: `${cityOf(view, c.by)?.name} aspetta una risposta`, sub: `${d.title}: ${d.gist}`, go: { tab: 'deals' } }); } else if (c.status === 'active' && [c.seller, c.buyer].includes(me)) { const d = dealView(view, c, me); if (!d.ok) out.push({ kind: 'fix', id: c.id, text: `Contratto fermo con ${d.other?.name}`, sub: d.trouble, go: { tab: 'deals' } }); } }
  for (const c of Object.values(view.cities)) if (!c.mine && needsHelp(c, now)) out.push({ kind: 'aid', city: c.id, text: `Emergenza a ${c.name}`, sub: 'Puoi mandare una squadra: resta via una ventina di giorni, poi torna.', go: { lot: c.id } });
  near.forEach((c, i) => {
    if (!c) return; const all = linksBetween(view, me, c.id), L = all.filter(l => l.kind !== 'rail' || l.state === 'both' || all[0].state !== 'both'), there = L.filter(l => l.state === 'there'), here = L.filter(l => l.state === 'here');
    if (there.length) out.push({ kind: 'link', city: c.id, text: `${c.name} ti aspetta al confine ${SIDE_IN[SIDES[i]]}`, sub: `${sentence(there.slice(0, 2).map(l => DO[l.kind].toLowerCase()))} fino al bordo ${SIDE_IN[SIDES[i]]}: il suo tratto c’è già.`, go: { lot: c.id } });
    else if (!L.some(l => l.state === 'both') && !here.length) out.push({ kind: 'link', city: c.id, text: `${c.name} è la tua vicina ${SIDE_IN[SIDES[i]]}`, sub: 'Nessun collegamento, per ora. Il più semplice è una strada fino al bordo della mappa, da tutte e due le parti.', go: { lot: c.id } });
    else if (here.length) out.push({ kind: 'wait', city: c.id, text: `Tocca a ${c.name}`, sub: `Il tuo tratto è al confine (${here.map(l => l.name.toLowerCase()).join(', ')}). ${online.includes(c.id) ? 'È in linea adesso: scrivi in piazza.' : 'Lascia un messaggio in piazza.'}`, go: { tab: 'square' } });
  });
  for (const w of view.works) if (!w.finished) { const p = workPhase(w); out.push({ kind: 'work', id: w.id, text: `${WORKS[w.kind].name}: fase ${p.done + 1} di ${p.of}`, sub: `Mancano ${ƒ(p.cost - p.paid)} per «${p.name}».`, go: { tab: 'works' } }); }
  return out.sort((a, b) => RANK[a.kind] - RANK[b.kind]);
}
export const waitingFor = view => (view ? view.contracts.filter(c => c.status === 'offer' && cityOf(view, c.by === c.seller ? c.buyer : c.seller)?.mine).length : 0);

/** A slip for something that happened in the gulf, or null when it is not news for this mayor. own: ids of the operations' cities that are mine. */
export function eventNote(view, e, me) {
  const c = id => cityOf(view, id), name = id => c(id)?.name || 'Una città', my = id => !!c(id)?.mine, good = GOOD[e.goods]?.name.toLowerCase();
  switch (e.kind) {
    case 'city_joined': return my(e.city) ? null : { slot: 'gulf-join', tone: 'good', text: `${e.name} è arrivata nel golfo, con ${e.mayor}.`, go: { lot: e.city } };
    case 'city_left': return e.city === me ? null : { slot: 'gulf-join', tone: 'info', text: `${e.name} ha lasciato il golfo.` };
    case 'offer_made': return my(e.to) && !my(e.from) ? { slot: 'gulf-offer', tone: 'info', text: `${name(e.from)} propone un contratto: ${good}.`, go: { tab: 'deals' }, action: 'Leggi', bell: true } : null;
    case 'offer_declined': return my(e.from) && !my(e.to) ? { slot: 'gulf-offer', tone: 'warn', text: `${name(e.to)} ha detto di no alla tua proposta: ${good}.` } : null;
    case 'contract_started': { const k = view.contracts.find(q => q.id === e.contract), other = my(e.seller) ? e.buyer : e.seller; return k && my(k.by) && !my(other) ? { slot: 'gulf-offer', tone: 'good', text: `${name(other)} ha accettato: contratto in vigore (${good}).`, go: { tab: 'deals' } } : null; }
    case 'contract_failing': return my(e.city) ? { slot: 'gulf-deal', tone: 'warn', text: `${name(e.city)} non rispetta il contratto con ${name(e.city === e.seller ? e.buyer : e.seller)}: ${good}.`, go: { tab: 'deals' } } : null;
    case 'contract_ended': { if (!my(e.seller) && !my(e.buyer)) return null; const other = my(e.seller) ? e.buyer : e.seller; return my(e.by) && e.reason === 'cancel' ? null : { slot: 'gulf-deal', tone: e.reason === 'term' ? 'info' : 'warn', text: { term: `Il contratto con ${name(other)} è arrivato alla fine (${good}).`, cancel: `${name(e.by)} ha disdetto il contratto (${good}) ${e.got ? `e paga ${ƒ(e.got)}` : 'e non può ancora pagare la penale: è appena arrivata'}.`, breach: `Il contratto con ${name(other)} è caduto (${good}): ${my(e.by) ? 'non lo abbiamo rispettato' : 'non lo hanno rispettato'}.`, left: `${name(e.by)} ha lasciato il golfo: il contratto finisce qui.`, closed: 'Il golfo si chiude: il contratto finisce qui.' }[e.reason] || 'Un contratto è finito.', go: { tab: 'deals' } }; }
    case 'gift': return my(e.to) && e.to !== me && !my(e.from) ? { slot: 'gulf-gift', tone: 'good', text: `${name(e.from)} manda ${ƒ(e.amount)} a ${name(e.to)}.` } : null;
    case 'emergency': return my(e.city) ? null : { slot: 'gulf-aid', tone: 'warn', text: `Emergenza a ${name(e.city)}. Puoi mandare una squadra.`, go: { lot: e.city }, action: 'Aiuta', bell: true };
    case 'work_started': return my(e.city) ? null : { slot: 'gulf-work', tone: 'info', text: `${name(e.city)} propone un’opera comune: ${WORKS[e.work_kind]?.name}.`, go: { tab: 'works' } };
    case 'work_phase': return { slot: 'gulf-work', tone: 'good', text: `${WORKS[e.work_kind]?.name}: finita la fase ${e.phase}.`, go: { tab: 'works' } };
    case 'work_done': return me ? null : { slot: 'gulf-work', tone: 'good', text: `${WORKS[e.work_kind]?.name}: opera finita.`, go: { tab: 'works' } };
    case 'region_renamed': return view.mine ? null : { slot: 'gulf-join', tone: 'info', text: `Il golfo adesso si chiama ${e.name}.` };
    default: return null; // messages have a sign of their own
  }
}

/** How long ago, in words. */
export function ago(t, now = Date.now()) { const m = Math.round((now - t) / 60000); if (!t) return 'mai'; if (m < 2) return 'adesso'; if (m < 60) return `${m} minuti fa`; const o = Math.round(m / 60); if (o < 24) return o === 1 ? 'un’ora fa' : `${o} ore fa`; const d = Math.round(o / 24); return d === 1 ? 'ieri' : `${d} giorni fa`; }
/** idle: not asked yet; offline: nobody answers, and we go on trying; expired: the login ran out. */
export const LINKS = ['idle', 'online', 'offline', 'expired'];
/** One line for each state of the line: {tone, text}. */
export function lineWords(link, { name = '', onLine = true } = {}) {
  return { idle: { tone: 'wait', text: 'Cerco il golfo…' }, online: { tone: 'ok', text: name ? `In linea come ${name}` : 'In linea' }, expired: { tone: 'bad', text: 'Il tuo accesso è scaduto. La città è al sicuro sul server.' },
    offline: { tone: 'warn', text: onLine ? 'Il server non risponde. Riprovo da solo ogni pochi secondi.' : 'Sei senza rete: il golfo si riapre quando torna.' } }[link] || { tone: 'off', text: '' };
}
export { GOODS };
