// The five members of the council. Pure functions of the current state: they never invent a number.
// portrait index follows src/ui/portraits.js: 0 accounts, 1 public works, 2 health and school, 3 land and environment, 4 safety.
import { judge } from './life/lines-judge.js';
import { wayOf } from './life/lines-ways.js';
import { SECTOR_INFO } from './sim/industry.js';
import { SECTOR_NAMES, DEPT_NAMES, DEPTS } from './sim/state.js';
import { LINE_NAMES, mandateLeft, waysOut } from './sim/economy.js';
import { roomMonths } from './sim/waste.js';
import { BUILDINGS } from './catalog.js';
import { WHY_TEXT } from './sim/growth.js';
import { ZONE_SECTOR, NEUTRAL_TAX, DIFFICULTY } from './constants.js';
import { fmt, florins, elide, at, dec } from './sim/util.js';
import { politicsTips } from './life/politics-advice.js';
import { report as wearOf, spanName } from './life/wear.js';
import { report as timesOf } from './life/times.js';
import { vocationTips } from './life/vocation-advice.js';
import { perThousand, mourned } from './life/margins.js';
import { doubt, opening } from './life/legality.js';
import { defOf } from './sim/shared.js';
import { countryTips } from './life/country-view.js';

export const ADVISORS = [
  { id: 'conti', portrait: 0, name: 'Ottavia Quattrini', role: 'Conti e tributi' },
  { id: 'opere', portrait: 1, name: 'Zeno Carrubba', role: 'Opere, reti e trasporti' },
  { id: 'cura', portrait: 2, name: 'Dott.ssa Mirella Fontanile', role: 'Salute e istruzione' },
  { id: 'territorio', portrait: 3, name: 'Livia Ginestra', role: 'Quartieri e ambiente' },
  { id: 'sicurezza', portrait: 4, name: 'Comandante Elmo Scoglietti', role: 'Sicurezza e soccorso' },
];
const cap = t => t[0].toUpperCase() + t.slice(1);
const pct = v => `${Math.round(v * 100)}%`;
const worst = (o, n = 1) => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);

/** @returns [{id,portrait,name,role,mood:-1|0|1,headline,tips:[{text,tone,priority,tool?,panel?,overlay?}]}] */
export function councilReport(game) {
  const sim = game.sim, s = game.state, P = s.power, W = s.water, G = s.waste, A = s.averages, T = s.transport, pop = s.population, S = sim.services;
  const out = ADVISORS.map(a => ({ ...a, tips: [], headline: '', mood: 0 })), [conti, opere, cura, terra, sicur] = out;
  const say = (who, priority, tone, text, extra = {}) => who.tips.push({ priority, tone, text, ...extra });
  const spare = P.capacity - P.demand, income = sim.lastIncome || 0, expense = sim.lastExpense || 0, net = income - expense, debt = s.loans.reduce((a, l) => a + l.remaining, 0);

  // --- accounts
  const left = mandateLeft(sim), ways = s.funds < 0 ? waysOut(sim) : [], out1 = ways.length ? ` ${cap(ways.join('; '))}.` : '';
  if (s.commissioner) say(conti, 10, 'bad', `Il commissario resta finché il saldo non torna positivo: oggi siamo a ${florins(s.funds)}.${left === null || net > 0 ? '' : ` ${left <= 1 ? 'Il mandato finisce fra un mese' : `Il mandato finisce fra ${left} mesi`} se si continua a perdere.`}${out1}`, { panel: s.offers.some(o => o.kind === 'rescue') ? 'offers' : 'budget' });
  else if (s.monthsInRed > 0 && s.funds < 0) say(conti, 9, 'bad', `Siamo in rosso da ${s.monthsInRed === 1 ? 'un mese' : `${s.monthsInRed} mesi`}. A ${DIFFICULTY[s.difficulty].patience[0]} arriva il commissario.${out1}`, { panel: 'budget' });
  if (net < 0 && pop > 100) { const [k, v] = worst(sim.proj.expense)[0] || []; const months = s.funds > 0 ? Math.floor(s.funds / (-net / 12)) : 0; say(conti, net < -income * 0.2 ? 8 : 6, 'bad', `Perdiamo ${florins(-net)} l'anno${s.funds > 0 ? ` ${months > 48 ? 'ma la cassa regge ancora per anni' : months < 2 ? 'e la cassa è quasi vuota' : `e la cassa dura circa ${months} mesi`}` : ''}.${k ? ` Voce più pesante: ${LINE_NAMES.expense[k].toLowerCase()}, ${florins(v)}.` : ''}`, { panel: 'budget' }); }
  const lean = DEPTS.filter(d => s.funding[d] < 90 && (sim.proj.expense[d] || 0) > 0); if (lean.length && !s.commissioner && s.funds > 0 && net > 0) say(conti, 4, 'neutral', `${lean.length === 1 ? 'Un settore lavora' : `${lean.length} settori lavorano`} ancora con i fondi ridotti: i conti di oggi permettono di rimetterli, un poco alla volta.`, { panel: 'budget' });
  if (s.taxes.R > 13) say(conti, 5, 'bad', `Le tasse sulle case ${at(s.taxes.R)}% frenano gli arrivi: sotto il 13% la domanda respira.`, { panel: 'budget' });
  else if (net < 0 && s.taxes.R <= NEUTRAL_TAX) say(conti, 4, 'neutral', `Un punto di tassa sulle case vale circa ${florins((sim.proj.income.taxR || 0) / Math.max(1, s.taxes.R))} l'anno.`, { panel: 'budget' });
  if (debt > 0) { const dear = s.loans.reduce((a, l) => l.rate > a.rate ? l : a, s.loans[0]); say(conti, s.funds > dear.remaining * 1.6 ? 5 : 1, 'neutral', s.funds > dear.remaining * 1.6 ? `Possiamo estinguere il prestito ${at(dear.rate)}%: mancano ${florins(dear.remaining)}.` : `Debito residuo ${florins(debt)}, credito ${s.creditRating}.`, { panel: 'loans' }); }
  if (net > 0 && s.funds > income * 1.5 && pop > 1000) say(conti, 3, 'good', `Avanzo di ${florins(net)} l'anno e ${florins(s.funds)} in cassa: è il momento di investire.`);
  for (const [k, v] of Object.entries(s.industries)) if (v.size > 60 && v.demand < 0.6 && (s.taxes.industries[k] ?? NEUTRAL_TAX) > 7) { say(conti, 3, 'neutral', `Il settore ${SECTOR_NAMES[k].toLowerCase()} soffre: una tassa più bassa salverebbe una parte dei suoi posti, oggi ${fmt(v.size)}.`, { panel: 'industry' }); break; }

  // --- works, power, water, roads
  if (s.totalDays < (s.blackoutUntil || 0)) say(opere, 9, 'bad', 'Le centrali sono ferme per il guasto: la corrente torna appena i tecnici finiscono.', { overlay: 'power' });
  else if (P.capacity <= 0 && sim.hasZones) say(opere, 10, 'bad', 'Senza una centrale collegata alle zone non cresce nulla.', { overlay: 'power' });
  else if (P.unserved > 0.5) say(opere, 9, 'bad', spare < 0 ? `${Math.round(-spare) <= 1 ? 'Manca 1' : `Mancano ${fmt(-spare)}`} MW: la richiesta è di ${fmt(P.demand)}.` : `Ci sono ${fmt(spare)} MW liberi, ma ${fmt(P.unserved)} MW di utenze non sono collegate alla rete.`, { overlay: 'power' });
  else if (P.demand > P.capacity * 0.88 && pop > 200) say(opere, 7, 'neutral', `Le centrali lavorano ${at(Math.round(100 * P.demand / P.capacity))}%: serve potenza prima della prossima espansione.`, { overlay: 'power' });
  if (sim.oldPlants > 0) say(opere, s.settings.autoReplace === false ? 8 : 4, 'bad', `${sim.oldPlants === 1 ? 'Una centrale è' : `${sim.oldPlants} centrali sono`} a fine vita.${s.settings.autoReplace === false ? ' La sostituzione automatica è spenta.' : ' Tieni da parte i fondi per la sostituzione.'}`);
  if (W.demand > 0 && W.shortage > 0.04) say(opere, W.shortage > 0.3 ? 7 : 5, 'bad', W.supply + W.stored / 6 < W.demand ? `L'acquedotto dà ${fmt(W.supply)} unità su ${fmt(W.demand)} richieste. Le pompe rendono molto di più accanto all'acqua dolce.` : `${cap(at(Math.round(100 * W.shortage)))}% dell'utenza non arrivano i tubi: servono entro tre caselle.`, { overlay: 'water' });
  if (T.failed > 0.12 && pop > 100) say(opere, 8, 'bad', `${cap(elide(Math.round(T.failed * 100)))}% di chi lavora non trova un percorso fino a un impiego. Collega case e lavoro.`, { overlay: 'traffic' });
  if (T.congestion > 0.3) say(opere, 6, 'bad', `Strade cariche in media ${at(Math.round(100 * T.congestion))}%. ${s.year < 1930 ? 'Un tram o una seconda via aiuterebbero.' : 'Autobus, tram o metropolitana toglierebbero auto dagli incroci.'}`, { overlay: 'traffic' });
  else if (T.avgCommute > 38) say(opere, 5, 'neutral', `Si impiegano ${Math.round(T.avgCommute)} minuti per andare al lavoro: avvicina le zone o migliora i mezzi.`, { overlay: 'traffic' });
  if (G.uncollected > 5) say(opere, 7, 'bad', `${fmt(G.uncollected)} t di rifiuti restano in strada: ${G.storage > 0 && G.stored > G.storage * .97 ? 'le discariche sono piene, serve un altro posto dove portarli' : G.capacity > 0 ? `se ne raccolgono al massimo ${fmt(G.capacity)} t al mese` : 'non c\'è un posto dove portarli'}.`, { overlay: 'waste' });
  else { const left = roomMonths(game.world, G), years = Math.round(left / 12); if (left !== null && left < 60) say(opere, left < 24 ? 8 : 6, left < 24 ? 'bad' : 'neutral', `Le discariche saranno piene tra circa ${left < 24 ? `${Math.max(2, Math.round(left))} mesi` : `${years} anni`}: serve un altro posto${s.year >= BUILDINGS.g_recycle.year ? ', o un centro di riciclo,' : ''} prima di allora. Quando sono piene i sacchi restano in strada e la gente se ne va.`, { overlay: 'waste' }); }
  for (const q of sim.works.list()) {
    if (q.key === 'scelta') say(opere, 8, 'neutral', `${q.name}: il cantiere aspetta una decisione.`, { panel: 'works' });
    else if (q.key === 'cassa' || q.key === 'strada') say(opere, 7, 'bad', `${q.name}: ${q.status.toLowerCase()}.`, { panel: 'works' });
    else if (q.key === 'braccia') say(opere, 3, 'neutral', `${q.name}: servono più braccia, i lavori vanno a rilento.`, { panel: 'works' });
  }
  if (!sim.linkCount && pop > 1500) say(opere, 4, 'neutral', 'Una strada fino al bordo della mappa aprirebbe commerci e contratti coi vicini.');

  if (s.strikes.transport) say(opere, 9, 'bad', `Sciopero: ${DEPT_NAMES.transport.toLowerCase()}. I fondi sono ${at(s.funding.transport)}%.`, { panel: 'budget' });

  // --- health and school. Schools are sized on the whole town (catalog.js), but it is pupils who sit in them
  const pupils = Math.max(1, s.ages.slice(1, 4).reduce((a, v) => a + v, 0));
  if (pop > 700) {
    if (A.health < 60) say(cura, 7, 'bad', S.healthCap <= 0 ? 'La città non ha un posto dove farsi curare.' : S.healthRatio < 0.95 ? `Le strutture curano ${fmt(S.healthCap)} persone su ${fmt(pop)}.` : 'I posti letto bastano, ma alcuni quartieri sono troppo lontani.', { overlay: 'health' });
    if (S.schoolRatio < 0.9) say(cura, 6, 'bad', S.schoolCap <= 0 ? 'Senza una scuola l\'istruzione calerà a ogni generazione.' : `Nelle scuole c'è posto per ${fmt(S.schoolRatio * pupils)} ragazzi su ${fmt(pupils)}: servono altre aule${s.funding.school < 100 ? ', o fondi pieni a quelle aperte' : ''}.`, { overlay: 'education' });
    if (pop > 8000 && S.collegeRatio < 0.5) say(cura, 4, 'neutral', `Con istruzione media ${Math.round(s.eq)} i settori avanzati esitano: un'università cambierebbe le cose.`, { overlay: 'education' });
    if (pop > 5000 && sim.cultureReach < 0.4) say(cura, 3, 'neutral', 'Senza biblioteche e musei gli adulti dimenticano in fretta.', { overlay: 'education' });
    if (s.lifeExpectancy > 0) say(cura, 1, 'neutral', `Aspettativa di vita: ${Math.round(s.lifeExpectancy)} anni. Istruzione media: ${Math.round(s.eq)}.`, { panel: 'population' });
  } else if (pop > 0) say(cura, 2, 'neutral', 'Verso i settecento abitanti serviranno il primo ambulatorio e la prima scuola.');
  for (const d of ['health', 'school', 'college', 'culture']) if (s.strikes[d]) say(cura, 9, 'bad', `Sciopero: ${DEPT_NAMES[d].toLowerCase()}. I fondi sono ${at(s.funding[d])}%.`, { panel: 'budget' });

  // --- land, demand, environment
  const D = s.demand, C = s.caps, name = { R: 'case', C: 'negozi e uffici', I: 'industrie' };
  for (const k of ['R', 'C', 'I']) if (C[k].limit && C[k].used > C[k].limit * 0.94) say(terra, 6, 'neutral', { R: 'Gli abitanti cercano svago: parchi, arena e cultura alzano il tetto della crescita.', C: 'I commerci hanno raggiunto il limite: servono collegamenti esterni o un aeroporto.', I: 'L\'industria non sa più dove spedire: servono confini collegati o un porto.' }[k]);
  const want = Object.entries(D).sort((a, b) => b[1] - a[1])[0];
  if (want[1] > 0.35) say(terra, pop < 200 ? 9 : 5, 'good', `C'è forte richiesta di ${name[want[0]]}. ${sim.freeLots[want[0]] < 6 ? 'I lotti liberi sono quasi finiti: apri nuove zone.' : `Restano ${sim.freeLots[want[0]]} caselle libere: controlla strada e corrente.`}`, { overlay: 'zones' });
  for (const k of ['I', 'C']) if (D[k] > 0.3 && sim.freeLots[k] >= 30) {                                   // room and orders, but nobody lives nearby
    const { zone, bld, size: n } = game.world, A = sim.area; let free = 0, idle = 0; for (let y = A.y0; y < A.y1; y++) for (let i = y * n + A.x0, to = y * n + A.x1; i < to; i++) if (!bld[i] && ZONE_SECTOR[zone[i]] === k) { free++; if (sim.traffic.labour(i) < 0.35) idle++; }
    if (idle > free * 0.4) { say(terra, 7, 'neutral', `${fmt(idle)} ${k === 'I' ? 'lotti per officine restano vuoti' : 'lotti per botteghe restano vuoti'}: nei dintorni manca chi ci lavori. Avvicina le case o migliora i mezzi.`, { overlay: 'zones' }); break; }
  }
  if (s.honours.proposals.length) say(terra, 8, 'good', 'La città ha meritato una lode: c\'è un\'opera da scegliere fra tre.', { panel: 'honours' });
  else if (pop > 3000 && s.averages.sea > 0 && s.averages.sea < 0.55) say(terra, 5, 'bad', s.year < 1928 ? 'Il mare davanti alla città è torbido: allontana le fabbriche dalla riva.' : 'Il mare davanti alla città è torbido: un depuratore e meno fabbriche sulla riva lo salverebbero.', { overlay: 'pollution' });
  const b = worst(sim.blame)[0];
  if (sim.abandonRate > 0.03 && b) say(terra, 7, 'bad', `${cap(elide(Math.round(sim.abandonRate * 100)))}% degli edifici è vuoto. Motivo principale: ${WHY_TEXT[b[0]] || b[0]}.`, { overlay: 'growth' });
  if (A.pollution > 45) say(terra, 6, 'bad', `L'aria nei quartieri è pesante (indice ${Math.round(A.pollution)} su 255). Alberi, depuratori e industrie più lontane aiutano.`, { overlay: 'pollution' });
  if (A.value > 0 && pop > 300) say(terra, 1, 'neutral', `Valore medio dei terreni: ${Math.round(A.value)} su 255.`, { overlay: 'value' });
  if (s.eq > 85 && s.year > 1975 && s.industries.fonderie.size + s.industries.saponi.size > 200 && !s.ordinances.camini) say(terra, 3, 'neutral', 'L\'ordinanza «Camini in ordine» ridurrebbe lo smog e spingerebbe l\'industria pulita.', { panel: 'ordinances' });

  if (s.strikes.parks) say(terra, 9, 'bad', `Sciopero: ${DEPT_NAMES.parks.toLowerCase()}. I fondi sono ${at(s.funding.parks)}%.`, { panel: 'budget' });

  // --- safety
  if (pop > 900 && A.police < 30) say(sicur, A.crime > 40 ? 7 : 4, A.crime > 40 ? 'bad' : 'neutral', `Poche pattuglie: la copertura media è ${at(Math.round(A.police / 2.55))}%.`, { overlay: 'police' });
  if (A.crime > 60) say(sicur, 7, 'bad', `I reati sono troppi (indice ${Math.round(A.crime)} su 255)${s.unemployment > 10 ? ' e la disoccupazione non aiuta' : ''}.`, { overlay: 'crime' });
  if (pop > 400 && A.fire < 35) say(sicur, 6, 'bad', 'Molti isolati sono lontani da una caserma dei pompieri.', { overlay: 'fire' });
  if (A.fireRisk > 80) say(sicur, 5, 'bad', s.weather.season === 'summer' && s.weather.wetness < 0.4 ? 'Estate secca: il rischio d\'incendio è alto.' : 'Il rischio d\'incendio è alto nelle aree industriali.', { overlay: 'fireRisk' });
  for (const d of ['police', 'fire']) if (s.strikes[d]) say(sicur, 9, 'bad', `Sciopero: ${DEPT_NAMES[d].toLowerCase()}. In caso di emergenza saremo soli.`, { panel: 'budget' });
  if (s.disasters.length) say(sicur, 10, 'bad', 'Emergenza in corso: invia le squadre dove serve.');
  if (pop > 15000 && !sim.services.prison && A.crime > 35) say(sicur, 4, 'neutral', 'Un penitenziario renderebbe più efficaci i posti di polizia.');

  const calm = ['I conti sono in ordine.', 'Reti e strade reggono bene.', 'La città sta bene e studia.', 'I quartieri crescono con garbo.', 'Notte tranquilla, squadre pronte.'];
  // vita A: districts, old town
  if (s.heritage?.f) { const f = s.heritage.f, cost = sim.proj?.expense?.heritage || 0;
    if (f.neglected) say(terra, Math.min(8, 3 + Math.ceil(f.neglected / Math.max(4, f.old * 0.1))), 'bad', `${f.neglected === 1 ? 'Un edificio antico è trascurato' : `${fmt(f.neglected)} edifici antichi sono trascurati`}: ${s.heritage.fund < 95 ? 'il fondo per i restauri non basta' : 'serve un restauro'}, o prima o poi cadranno.`, { panel: 'heritage' });
    else if (cost > 0 && net < 0 && cost > income * 0.03) say(terra, 4, 'neutral', `La cura delle case antiche costa ${florins(cost)} l'anno, e siamo in perdita.`, { panel: 'heritage' }); }
  if (s.districts?.list.length > 1) { const L = s.districts.list.filter(d => d.f?.people > 200 && d.f.mood !== undefined), low = L.reduce((a, d) => (!a || d.f.mood < a.f.mood ? d : a), null); if (low && low.f.mood < 45 && low.f.mood < s.approval - 8) say(terra, 4, 'bad', `Nel quartiere «${low.name}» solo il ${low.f.mood}% è contento, meno che nel resto della città.`, { panel: 'districts' }); }

  // vita B: vote, challenge
  politicsTips(game, say, { conti, terra });

  // vita C: lines
  if (s.lines?.list.length) {
    const w = game.world, L = s.lines.list.map(l => [l, judge(s, w, l, wayOf(w, l))]), one = code => L.filter(q => q[1].code === code).map(q => q[0]), [cut, full, few] = [one('broken'), one('full'), L.filter(([l, J]) => l.f?.n > 1 && (J.code === 'empty' || J.code === 'thin'))], many = l => l.map(q => `«${q.name}»`).slice(0, 3).join(', ');
    if (cut.length) say(opere, 8, 'bad', `${cut.length === 1 ? 'Una linea è ferma' : `${cut.length} linee sono ferme`} perché manca un pezzo del percorso: ${many(cut)}.`, { panel: 'lines' });
    if (full.length) say(opere, 6, 'bad', `Mezzi pieni su ${many(full)}: qualcuno resta alla fermata. Servono altri mezzi nelle ore di punta.`, { panel: 'lines' });
    if (few.length) { const [l, J] = few[0]; say(opere, 3, 'neutral', `«${l.name}» viaggia ${J.code === 'empty' ? 'quasi' : 'mezza'} vuota. ${J.reason}. ${J.cure}`, { panel: 'lines' }); }
  }

  // vita E: wear
  if (s.wear?.cells) {
    const R = wearOf(game), c = R.condition.strade, put = R.policy.strade === 'rimanda', bridge = R.shut[0] || R.limited[0];
    if (bridge) say(opere, R.shut.length ? 8 : 6, 'bad', `${spanName(game.world, bridge)}: ${R.shut.length ? 'non passa più nessuno' : bridge.state === 'risk' ? 'è aperto contro il parere dei tecnici' : 'si passa uno alla volta'}. Ripararlo adesso costa meno di quanto costerà fra un anno.`, { panel: 'care' });
    if (c !== undefined && c < 45) say(opere, c < 30 ? 8 : 6, 'bad', `Le strade stanno a ${c} su 100 e peggiorano: chi guida rallenta e le case valgono meno.${put ? ' La manutenzione è su «Rimanda».' : ''}`, { panel: 'care' });
    else if (c > 82 && pop > 1500 && R.policy.strade !== 'rimanda') say(opere, 2, 'good', `Le strade stanno a ${c} su 100: si vede, e lungo la via le case valgono di più.`, { panel: 'care' });
    if (R.leak > .18) say(opere, 5, 'bad', `I tubi vecchi perdono il ${Math.round(100 * R.leak)}% dell'acqua pompata.`, { panel: 'care' });
    if (R.tight > .25) say(opere, 4, 'neutral', 'Nei quartieri di palazzi la sosta è un tormento: autosili, tram o sosta ai residenti aiutano.', { panel: 'care' });
    if (R.backlog > income * .5 && !R.lean) say(conti, 6, 'bad', `Manca da riparare per ${florins(R.backlog)}: rimandare ancora costa più che fare adesso.`, { panel: 'care' });
  }

  // vita F: times
  if (s.times) {
    const R = timesOf(game), b = R.blow; if (b && b.kind !== 'bridge') say(sicur, b.announced ? 7 : 9, 'bad', b.kind === 'epidemic' ? (b.announced ? `${b.name}: per ora è altrove, ma si avvicina.` : `${b.name}: ${fmt(b.ill)} malati${b.beds === undefined ? '' : `, ${fmt(b.beds)} letti`}.`) : b.kind === 'snow' ? (b.announced ? `Fra ${b.days === 1 ? 'un giorno' : `${b.days} giorni`} arriva una grande nevicata.` : 'Strade sotto la neve: tutto va piano.') : b.kind === 'drought' ? (b.announced ? 'Non piove da settimane: i pozzi cominciano a scendere.' : 'Siccità: ogni goccia conta.') : 'I boschi vicino alle case sono secchi: basta una scintilla.', { panel: 'care' });
    if (pop > 2500 && R.prep < 25 && !R.lean) say(sicur, 4, 'neutral', `La città è preparata per ${R.prep} su 100: una nevicata o un'epidemia ci troverebbero impreparati.`, { panel: 'care' }); else if (R.prep >= 70) say(sicur, 2, 'good', `Protezione civile a ${R.prep} su 100: la gente dorme più tranquilla.`, { panel: 'care' });
    if (R.felt && R.phase === 'down') say(conti, R.level < -.6 ? 7 : 5, 'bad', `Gli affari vanno male${R.months > 1 ? ` da ${R.months} mesi` : ''}: le entrate scendono. Di solito passa in un anno o due.`, { panel: 'budget' }); else if (R.felt && R.phase === 'boom' && R.level > .5 && net > 0) say(conti, 2, 'good', 'Gli affari corrono. È il momento di mettere qualcosa da parte: gli anni buoni finiscono.', { panel: 'budget' });
    if (R.prices > 4) say(conti, 4, 'neutral', `Tutto costa il ${dec(R.prices)}% in più: servizi e reti pesano di più sul bilancio.`, { panel: 'budget' });
    if (R.closing && R.closing.choice !== 'aiuta') say(conti, 5, 'bad', 'Una grande fabbrica parla di chiudere. Se la domanda del suo settore torna alta, resta.', { panel: 'industry' });
  }

  // vita G: margins
  if (s.margins?.sum && pop > 1000) {
    const m = s.margins, q = m.sum, out = perThousand(s); if (out > 1) say(terra, Math.min(8, 4 + Math.round(out)), 'bad', `${fmt(m.street)} persone sono senza casa e ${fmt(q.out)} dormono fuori: la locanda dà un letto, le case comunali una porta.`, { tool: m.beds ? 'b_h_court' : 'b_s_hostel' });
    if (q.strain > .1) say(terra, 5, 'bad', `Per ${Math.round(q.strain * 100)} persone su cento l'affitto è più della metà di quello che hanno.`, { overlay: 'incomes' }); else if (q.falling) say(terra, 4, 'neutral', 'Un quartiere si svuota: più case chiuse che finestre accese.', { overlay: 'incomes' });
    if (mourned(s)) say(cura, 6, 'bad', 'Il camposanto non ha più posto: chi muore riposa nei paesi vicini.', { tool: 'b_s_cemetery' }); else if (pop > 3000 && q.nursery < .35) say(cura, 4, 'neutral', `C'è posto al nido per ${Math.round(q.nursery * 100)} bambini su cento: chi ha figli piccoli resta a casa dal lavoro.`, { tool: 'b_s_nursery' }); else if (q.nursery >= .8 && q.elders >= .6) say(cura, 2, 'good', 'Nidi e case per anziani bastano quasi per tutti: si vede da come la gente saluta.');
  }

  // vita H: legality
  if (s.legality?.sum && pop > 1000) {
    const L = s.legality, q = L.sum, late = L.open?.find(o => o.late), b = late && game.world.buildings.get(late.id); if (b) say(opere, 4, 'bad', `Un cantiere è in ritardo: ${defOf(b.type).name}. Si apre ${opening(s, late.until)}.`, { panel: 'care' });
    if (q.houses >= 5) say(sicur, Math.min(8, 4 + Math.round(q.slopes / 4)), 'bad', `${fmt(q.houses)} case senza licenza${q.slopes ? `, ${fmt(q.slopes)} su un pendio che può franare` : ''}. Nascono dove le case mancano.`, { overlay: 'legality' });
    if (q.grip > .15) say(conti, Math.min(8, 4 + Math.round(q.grip * 6)), 'bad', `Troppe botteghe pagano chi le ricatta: ${florins(q.leak)} di tasse perse in un anno.`, { panel: 'care' }); if (L.trust && doubt(s) > .2) say(conti, 5, 'neutral', 'Dopo quel favore la gente ci guarda le mani: la fiducia torna piano, in tre anni.', { panel: 'approval' });
  }

  // vita I: country
  if (s.country) countryTips(game, say, { conti, terra });

  // vita J: vocation
  vocationTips(game, say, { conti, terra });

  out.forEach((a, i) => { a.tips.sort((x, y) => y.priority - x.priority); a.tips = a.tips.slice(0, 5); const t = a.tips[0]; a.mood = !t || t.priority < 4 || t.tone === 'good' ? 1 : t.tone === 'bad' && t.priority >= 6 ? -1 : 0; a.headline = t && t.priority >= 3 ? t.text : calm[i]; });
  return out;
}
