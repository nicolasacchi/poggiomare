// Pure: why does this place, or the whole town, not grow? A checklist in the order in which things must be put right, each with the tool or the register that helps.
import { troubles } from '../core/life/country-view.js';
import { NET, ZONE, ZONE_SECTOR, HAZ, NEUTRAL_TAX, DIFFICULTY } from '../core/constants.js';
import { GROW, buildingDef } from '../core/catalog.js';
import { eachSet } from '../core/scan.js';
import { mandateLeft } from '../core/sim/economy.js';
import { report as wearOf, spanName, worst } from '../core/life/wear.js';
import { report as timesOf, freeHomes } from '../core/life/times.js';
import { fmt } from '../core/sim/util.js';
import { vocationReasons, firmReason } from '../core/life/vocation-advice.js';
import { keyOf } from '../core/life/squares.js';
import { rubbish } from './rubbish.js';
import { streetCut } from './power.js';
const NAME = { R: 'di case', C: 'di botteghe', I: 'di officine' }, FEW = { R: 'poche famiglie', C: 'pochi negozianti', I: 'poche imprese' };
const DENSE = new Set([ZONE.R_HIGH, ZONE.C_HIGH, ZONE.I_HIGH]);
const tool = (id, label) => ({ tool: id, label }), panel = (id, label) => ({ panel: id, label }), map = (id, label) => ({ overlay: id, label });
/** Is there a street within three steps? Measured on the map as it is now, so that it is right even while the clock is stopped. */
export function streetNear(w, x, y, reach = 3) {
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) if (w.inb(x + i, y + j)) { const v = w.net[w.idx(x + i, y + j)]; if (v & (NET.ROAD | NET.RAMP) && !(v & (NET.BRIDGE | NET.TUNNEL))) return true; }
  return false;
}
const plants = w => { let k = 0; for (const b of w.buildings.values()) if ((buildingDef(b.type)?.power || 0) > 0 && !b.abandoned) k++; return k; };
/** The reasons behind a weak demand, strongest first. */
export function demandReasons(g, s) {
  const st = g.state, out = [], tax = s === 'I' ? st.taxes.I : st.taxes[s], c = st.caps?.[s], W = st.population * (g.sim?.workShare ?? 0.5), jobs = (st.jobs.C || 0) + (st.jobs.I || 0) + (st.jobs.S || 0);
  if (c?.limit && c.used > c.limit * 0.92) out.push([{ R: 'La città ha raggiunto il tetto di abitanti: parchi, piazze, stadi e musei lo alzano.', C: 'Il commercio ha riempito il suo mercato: servono strade verso i vicini o un aeroporto.', I: 'L’industria ha riempito il suo mercato: servono collegamenti con i vicini o un porto.' }[s], s === 'R' ? tool('b_p_big', 'Parco urbano') : panel('neighbors', 'Vicini')]);
  if (tax > NEUTRAL_TAX) out.push([`La tassa ${NAME[s]} è al ${String(tax).replace('.', ',')}%: sopra il ${NEUTRAL_TAX}% scoraggia chi vorrebbe venire.`, panel('taxes', 'Tasse')]);
  if (s === 'R' && st.population > 100 && (st.unemployment > 9 || jobs < W * 0.92)) out.push(['Manca il lavoro: chi arriverebbe non saprebbe dove impiegarsi. Aggiungi botteghe e officine.', tool('z_il', 'Officine')]);
  if (s !== 'R' && jobs > W * 1.1) out.push(['Ci sono già più posti che lavoratori: prima servono case.', tool('z_rl', 'Case basse')]);
  if (s === 'R' && (st.averages?.crime || 0) > 95) out.push(['La criminalità media è alta e tiene lontane le famiglie.', map('crime', 'Mappa criminalità')]);
  if (s === 'R' && (st.averages?.pollution || 0) > 85) out.push(['L’aria della città è cattiva e tiene lontane le famiglie.', map('pollution', 'Mappa inquinamento')]);
  if (s === 'R' && (st.transport?.failed || 0) > 0.2) out.push(['Molti non riescono a raggiungere il lavoro: controlla che i quartieri siano uniti dalle strade.', map('traffic', 'Mappa traffico')]);
  if (st.commissioner) out.push(['La città è commissariata e nessuno si fida a investire.', panel('budget', 'Bilancio')]);
  if (!out.length) out.push([`Per ora ${FEW[s]} cercano posto. La domanda si muove ogni mese: aggiungi gli altri tipi di zona e abbi pazienza.`, panel('industry', 'Domanda')]);
  return out;
}
/** {title, verdict, tone, items:[{id, state:'ok'|'warn'|'bad', title, text?, act?}]}, or null where nothing is supposed to grow. */
export function whyHere(g, x, y) {
  const w = g.world, st = g.state, i = w.idx(x, y), b = w.buildingAt(x, y), z = w.zone[i], def = b && buildingDef(b.type), gr = def && GROW[def.grow], s = gr ? gr.sector : !b && z && z < ZONE.PORT ? ZONE_SECTOR[z] : null; if (!s) return null;
  const items = [], add = (id, state, title, text, act) => items.push({ id, state, title, text, act }), dense = gr ? def.grow[1] === 'H' : DENSE.has(z), P = st.power, wet = b ? !!b.watered : w.watered[i] === 1;
  const far = g.sim.remote ? g.sim.place(x, y)?.why : null, known = !g.sim.remote || !!far, at = k => (far ? far[k] ?? 0 : known ? w[k][i] : 0), trip = far ? far.commute : b?.commute, goods = far ? far.freight : b?.freight; // a city on the server sends the figures of one place when they are asked
  if (!b && w.net[i] & ~NET.WIRE) return null;
  const hz = w.hazard[i]; if (hz === HAZ.RUBBLE) add('rubble', 'warn', 'Ci sono macerie', 'Se la zona è richiesta le sgombera chi arriva. Per fare prima, sgomberale tu.', tool('rubble', 'Sgombera')); else if (hz) add('hazard', 'bad', 'Emergenza in corso', 'Si costruisce solo quando il pericolo è passato.', panel('disasters', 'Emergenze'));
  if (!b && w.maxH(x, y) - w.minH(x, y) > 1) add('slope', 'bad', 'Terreno troppo ripido', 'Porta l’area alla stessa quota.', tool('level', 'Livella'));
  const near = b ? (() => { for (let j = 0; j < b.h; j++) for (let k = 0; k < b.w; k++) if (streetNear(w, b.x + k, b.y + j)) return true; return false; })() : streetNear(w, x, y);
  near ? add('road', 'ok', 'Una strada è vicina') : add('road', 'bad', 'Nessuna strada vicina', 'Serve una strada entro tre caselle. La superstrada non basta: ci si entra solo dagli svincoli.', tool('road', 'Strada'));
  const lit = b ? !!b.powered : w.powered[i] === 1;
  if (lit) add('power', 'ok', 'La corrente arriva'); else if (!plants(w)) add('power', 'bad', 'In città non c’è una centrale', 'Costruiscine una e portala fin qui con la linea elettrica.', { group: 'power', label: 'Energia' }); else if (P.unserved > 0 && P.demand > P.supply * 0.98) add('power', 'bad', 'La potenza non basta per tutti', 'Le centrali sono al limite e chi è lontano resta al buio. Costruiscine un’altra.', { group: 'power', label: 'Energia' }); else add('power', 'bad', 'La corrente non arriva fin qui', 'La centrale c’è, ma manca il collegamento: tira una linea fino a questa zona. Tra lotti vicini passa da sola.', tool('wire', 'Linea elettrica'));
  if (wet) add('water', 'ok', 'L’acqua arriva'); else add('water', dense || b && b.level >= 2 ? 'bad' : 'warn', 'Manca l’acqua corrente', dense ? 'Senza acqua i palazzi non salgono oltre il primo livello.' : 'Senza acqua le case si fermano al secondo livello.', tool('pipe', 'Tubature'));
  const dem = st.demand[s]; if (dem > 0.02) add('demand', 'ok', `La domanda ${NAME[s]} c’è`); else { const [t, a] = demandReasons(g, s)[0]; add('demand', !b || dem < -0.35 ? 'bad' : 'warn', `Domanda ${NAME[s]} ${dem < -0.12 ? 'in calo' : 'ferma'}`, t, a); }
  if (s !== 'R' && st.population > 0) { const hands = far ? far.labour ?? 1 : g.sim.traffic?.labour?.(i) ?? 1; if (b ? (b.fill ?? 1) < 0.4 : hands < 0.5) add('workers', 'bad', 'Non si trovano lavoratori', 'Servono case da cui si arrivi qui in un tempo ragionevole.', tool('z_rl', 'Case basse')); }
  if (s === 'R' && b && trip !== undefined && trip !== null && trip < 0.25) add('commute', trip < 0.14 ? 'bad' : 'warn', 'Il lavoro è troppo lontano', 'Avvicina negozi e fabbriche, oppure offri autobus, tram o treni.', map('transit', 'Mappa trasporti'));
  if (s === 'I' && b && goods !== undefined && goods !== null && Math.max(goods, (far ? far.localTrade : g.sim.localTrade) || 0) < 0.25) add('freight', 'warn', 'Le merci non trovano sbocco', 'Collega la zona a un vicino, a una ferrovia con stazione o a un porto.', panel('neighbors', 'Vicini'));
  const firm = b && firmReason(st, b); if (firm) add('trade', 'warn', firm.title, firm.text, panel('vocation', 'Vocazione'));
  const F = [['pollution', s !== 'I' && w.pollution[i] > 60, w.pollution[i] > 120, w.pollution[i] > 120 ? 'Aria inquinata' : 'L’aria potrebbe essere più pulita', 'Allontana le fabbriche, pianta alberi, limita le emissioni.', map('pollution', 'Mappa inquinamento')], ['crime', at('crime') > 70, at('crime') > 130, at('crime') > 130 ? 'Zona poco sicura' : 'Potrebbe essere più sicura', 'Un posto di polizia vicino cambia le cose.', tool('b_s_police', 'Posto di polizia')], ['waste', at('waste') > 80, at('waste') > 120, 'Rifiuti in strada', 'Aumenta la capacità di smaltimento.', { group: 'water', label: 'Acqua e rifiuti' }], ['value', known && s !== 'I' && at('value') < 75, false, 'Luogo di poco pregio', 'Giardini, piazze e servizi lo rendono più ambito.', tool('b_p_garden', 'Giardinetto')]];
  for (const [id, on, hard, t, txt, act] of F) if (on) add(id, hard ? 'bad' : 'warn', t, txt, act);
  if (s === 'R' && b?.level >= 3 && known && at('education') < 40) add('school', 'warn', 'La scuola è lontana', 'Senza scuola le case si fermano al terzo livello.', tool('b_s_school', 'Scuola'));
  if (s === 'R' && b?.level >= 4 && known && at('health') < 30) add('health', 'warn', 'Le cure sono lontane', 'Senza un medico vicino le case si fermano al quarto livello.', tool('b_s_clinic', 'Ambulatorio'));
  if (dense && st.year < 1950 && b?.level >= (st.year < 1925 ? 3 : 4)) add('era', 'warn', 'La tecnica dell’epoca non permette palazzi più alti', `Si potrà salire dal ${st.year < 1925 ? 1925 : 1950}.`);
  // vita G and H: what the common window and the maps know of this square; the sentence is about rents and doors, never about who lives here
  if (b?.illegal) add('nolicence', 'warn', b.slope ? 'Senza licenza e su un pendio' : 'Costruita senza licenza', 'Resta com’è finché non è in regola: non cresce, non paga tasse. Se sono tante arriva una domanda sulla scrivania.', panel('care', 'Regole e controlli'));
  const care = st.margins?.sum, sq = care && keyOf(w, x, y); if (care) { if (care.falling === sq) add('emptying', 'warn', 'Il quartiere si svuota', 'Troppe porte chiuse intorno: chi cerca casa guarda altrove. Servono lavoro vicino, servizi, o qualcuno che riapra.', map('incomes', 'Mappa dei redditi')); if (s === 'R' && care.rising === sq) add('dear', 'warn', 'Qui gli affitti corrono', 'Il terreno vale sempre di più e chi ha una paga normale non ce la fa. Una casa comunale in zona aiuta.', tool('b_h_court', 'Corte comunale')); if (s === 'R' && st.population > 3000 && care.nursery < .3) add('nocare', 'warn', 'Pochi posti al nido in città', 'Chi ha figli piccoli sceglie paesi dove può lavorare.', tool('b_s_nursery', 'Nido')); }
  if (s === 'C' && st.legality?.sum?.grip > .2) add('blackmail', 'warn', 'In città c’è chi ricatta le botteghe', 'Chi vorrebbe aprire ci pensa due volte. Aiutano i controlli e la polizia vicina.', panel('care', 'Regole e controlli'));
  const rank = { bad: 0, warn: 1, ok: 2 }; items.sort((p, q) => rank[p.state] - rank[q.state]);
  const bad = items.filter(q => q.state === 'bad').length, warn = items.filter(q => q.state === 'warn').length, stop = !st.speed && !bad; let verdict;
  if (b?.abandoned) verdict = bad ? 'Edificio abbandonato: tornerà in uso quando i problemi in rosso saranno risolti.' : 'Edificio abbandonato, ma i problemi sono risolti: presto qualcuno lo riaprirà.';
  else if (b && b.level >= 5 && !bad) verdict = 'Ha raggiunto il livello più alto: meglio di così non può andare.';
  else if (bad) verdict = b ? 'Finché resta un problema in rosso questo edificio non migliora e, col tempo, può svuotarsi.' : 'Qui non costruirà nessuno finché resta un problema in rosso.';
  else if (stop) verdict = 'È tutto pronto, ma il calendario è fermo: fai scorrere il tempo.';
  else if (warn) verdict = b ? 'Può crescere, ma questi difetti lo trattengono.' : 'Si può costruire, ma la zona attira poco.';
  else verdict = b ? 'Nulla lo trattiene. I cantieri sono pochi alla volta: crescerà nei prossimi mesi.' : 'Tutto a posto. I cantieri aprono pochi alla volta: aspetta qualche settimana.';
  return { title: b ? def.name : `Zona ${NAME[s]}`, verdict, tone: bad ? 'bad' : warn ? 'warn' : 'ok', items, stop };
}
/** The same for the town as a whole. */
const REMEDY = { taxes: panel('taxes', 'Tasse'), jobs: tool('z_il', 'Officine'), power: { group: 'power', label: 'Energia' }, water: map('water', 'Mappa acqua'), crime: map('crime', 'Mappa criminalità'), pollution: map('pollution', 'Mappa inquinamento'), traffic: map('traffic', 'Mappa traffico'), health: map('health', 'Mappa salute'), school: map('education', 'Mappa istruzione'), strikes: panel('budget', 'Bilancio'), waste: { group: 'water', label: 'Acqua e rifiuti' } };
/** A town that is losing its people's favour, and over what: null while the mood holds. A year of polls, so that one bad month says nothing. */
export function unrest(g) {
  const st = g.state, now = st.approval, past = st.history?.approval || [], before = past.length > 3 ? Math.max(...past.slice(-12)) : now, top = st.poll?.issues?.[0]; if (!(st.population > 300) || !top || !(now < 40 || (now < 55 && before - now >= 8))) return null;
  const what = top.label.toLowerCase(), id = top.id, falling = before - now >= 3 && (st.poll.trend || 0) <= 0; return { id, title: `${falling ? 'Consenso in calo' : 'Città scontenta'}: ${what}`, text: `${falling ? `Era al ${Math.round(before)}%, ora è al ${Math.round(now)}%.` : `Il consenso è al ${Math.round(now)}%.`} Il malumore frena gli arrivi.${st.poll.issues[1] ? ` Dopo viene: ${st.poll.issues[1].label.toLowerCase()}.` : ''}`, act: REMEDY[top.id] || panel('approval', 'Consenso') };
}
export function whyCity(g) {
  const w = g.world, st = g.state, items = [], add = (id, state, title, text, act, at, n) => items.push({ id, state, title, text, act, at, ...(n === undefined ? {} : { n }) }); let zoned = 0, free = 0, dark = 0, cut = 0, darkAt = null, cutAt = null, lots = 0, dry = 0, left = 0; const has = { R: 0, C: 0, I: 0 }; let off = 0, offAt = null, heaps = 0; eachSet(w, w.hazard, (i, v) => { if (v === HAZ.RUBBLE) heaps++; });
  eachSet(w, w.zone, (i, z) => { if (z >= ZONE.PORT) return; zoned++; has[ZONE_SECTOR[z]]++; if (w.bld[i] || w.net[i] & ~NET.WIRE || w.water[i]) return; const x = i % w.size, y = (i / w.size) | 0; if (!w.powered[i]) { dark++; darkAt ||= { x, y }; } if (streetNear(w, x, y)) free++; else { cut++; cutAt ||= { x, y }; } }); // a plot nobody can reach is not room to grow
  for (const b of w.buildings.values()) { const def = buildingDef(b.type); if (def?.housing && b.people > 60 && g.sim.traffic.accessOf(b) < 0) add('apart', 'bad', `${def.name}: nessuna strada`, `${Math.round(b.people)} persone non possono raggiungere un lavoro. Porta una strada entro tre caselle, sulla terraferma.`, tool('road', 'Strada'), { x: b.x, y: b.y }); if (!def?.grow) continue; lots++; if (b.abandoned) left++; else if (b.powered === false) { off++; offAt ||= { x: b.x, y: b.y }; } if (!b.watered) dry++; }
  if (!zoned) add('zones', 'bad', 'Non ci sono zone', 'Case, negozi e fabbriche li costruiscono i cittadini, ma solo dove lo permetti tu: disegna le zone.', tool('z_rl', 'Case basse'));
  else { const miss = ['R', 'C', 'I'].filter(k => !has[k]); if (miss.length) add('mix', 'bad', `Manca la zona ${miss.map(k => NAME[k]).join(' e ')}`, 'Chi abita cerca lavoro, chi lavora cerca casa: servono tutti e tre i tipi.', tool({ R: 'z_rl', C: 'z_cl', I: 'z_il' }[miss[0]], { R: 'Case basse', C: 'Botteghe', I: 'Officine' }[miss[0]])); if (free < 4 && zoned > 8) add('room', 'warn', 'Le zone sono quasi piene', 'Aggiungi altre zone, oppure trasforma quelle basse in alte.', { group: 'zone', label: 'Zone' }); }
  if (zoned && !plants(w)) add('plant', 'bad', 'Non c’è una centrale', 'Senza corrente nessuno costruisce.', { group: 'power', label: 'Energia' }); else if (st.power.unserved > 0 && st.power.demand <= st.power.supply * 0.98) add('loose', off > Math.max(2, lots * 0.02) ? 'bad' : 'warn', off > 2 ? `${off} edifici sono senza corrente` : 'Qualcuno è senza corrente', streetCut(w) ? 'La potenza c’è, ma una strada la ferma: tira un tratto di linea da una parte all’altra.' : 'La potenza c’è, ma non sono allacciati: manca un tratto di linea.', tool('wire', 'Linea elettrica'), offAt, off); else if (st.power.unserved > 0) add('power', 'bad', 'La potenza non basta', `Mancano circa ${Math.ceil(st.power.unserved)} MW: gli edifici più lontani dalla centrale restano al buio.`, { group: 'power', label: 'Energia' });
  if (cut > 2) add('cut', cut > zoned * 0.04 ? 'bad' : 'warn', 'Zone lontane dalle strade', `${cut} caselle non hanno una strada entro tre passi.`, tool('road', 'Strada'), cutAt); if (dark > 2 && plants(w)) add('dark', dark > zoned * 0.04 ? 'bad' : 'warn', 'Zone senza corrente', `${dark} caselle libere non sono allacciate.`, map('power', 'Mappa elettricità'), darkAt);
  if (heaps > 3) add('rubble', 'warn', `${heaps} caselle di macerie`, 'Chi ha casa accanto si scoraggia. Si sgomberano tutte in un colpo solo.', tool('rubble', 'Sgombera')); if (lots > 10 && dry > lots * 0.3) add('dry', 'warn', 'Molti edifici senza acqua', 'Case e palazzi si fermano ai primi livelli.', map('water', 'Mappa acqua')); if (left > 3) add('left', 'warn', `${left} edifici abbandonati`, 'Tocca uno di loro e apri «Perché non cresce?» per sapere che cosa è andato storto.', map('growth', 'Mappa crescita'));
  for (const s of ['R', 'C', 'I']) if (st.demand[s] <= 0.05 && has[s]) { const [t, a] = demandReasons(g, s)[0]; add('demand' + s, 'warn', `Domanda ${NAME[s]} debole`, t, a); }
  const bags = rubbish(g); if (bags) add('waste', 'warn', bags.title, bags.text, tool('b_g_landfill', 'Discarica'));
  const mood = unrest(g); if (mood && !(bags && mood.id === 'waste')) add('mood', 'warn', mood.title, mood.text, mood.act);
  // vita E: wear
  if (st.wear?.cells) { const R = wearOf(g), b = R.shut[0], c = R.condition.strade; if (b) add('bridge', 'warn', `${spanName(w, b)}: chiuso al traffico`, 'Chi passava di lì gira intorno, o non arriva. Si ripara dalla scheda del ponte.', panel('care', 'Manutenzione'), { x: b.at.x, y: b.at.y }); if (c !== undefined && c < 40) { const [q] = worst(g, 0, 1); add('streets', 'warn', 'Strade malandate', `Stanno a ${c} su 100: si viaggia piano e le case valgono meno.`, panel('care', 'Manutenzione'), q && { x: q.x, y: q.y }); } }

  // vita F: times
  if (st.times) { const R = timesOf(g), b = R.blow; if (R.felt && R.phase === 'down' && R.level < -.25) add('slump', 'warn', 'Tempi magri', 'Gli affari vanno male in tutta la regione: poche ditte aprono, poca gente arriva. Di solito passa in un anno o due.', panel('budget', 'Bilancio')); if (b?.kind === 'epidemic' && !b.announced && b.ill > st.population * .01) add('ill', 'warn', b.name, `${fmt(b.ill)} persone sono malate: si lavora meno e i visitatori non vengono.`, panel('care', 'Protezione civile')); if (R.guests) { const free = freeHomes(g.world).n; if (free < R.guests.left * .5) add('nobeds', 'warn', 'Chi è arrivato non trova casa', `${fmt(R.guests.left)} persone aspettano, i posti liberi sono ${fmt(free)}. Servono case nuove.`, tool('z_rl', 'Case basse')); } }

  // vita G: margins

  // vita H: legality

  // vita I: country
  if (st.country) for (const t of troubles(g)) if (t.id === 'dry_fields' || t.id === 'no_feasts') add(t.id, 'warn', t.title, t.cause, panel('country', 'Campagna e feste'));

  // vita J: vocation
  for (const [id, title, text] of vocationReasons(st)) add(id, 'warn', title, text, id === 'rents' ? tool('z_rh', 'Palazzi') : panel('vocation', 'Vocazione'));

  if (st.funds < 0) { const left = mandateLeft(g.sim); add('red', 'warn', st.commissioner ? 'La città è commissariata' : 'Cassa in rosso', st.commissioner ? `Fra ${left <= 1 ? 'un mese' : `${left} mesi`} il mandato finisce, se la gestione è ancora in perdita.` : `Dopo ${DIFFICULTY[st.difficulty].patience[0]} mesi arriva il commissario.`, panel('budget', 'Bilancio')); }
  const rank = { bad: 0, warn: 1, ok: 2 }; items.sort((p, q) => rank[p.state] - rank[q.state]); const bad = items.some(q => q.state === 'bad'), stop = !st.speed && !bad;
  return { title: st.name, tone: bad ? 'bad' : items.length ? 'warn' : 'ok', items, stop, verdict: bad ? 'Comincia dai problemi in rosso: bloccano tutto il resto.' : stop ? 'Il calendario è fermo: la città cresce solo quando il tempo scorre.' : items.length ? 'La città può crescere, ma qualcosa la rallenta.' : 'Nulla la trattiene. I cantieri aprono pochi alla volta: dai tempo al tempo.' };
}
