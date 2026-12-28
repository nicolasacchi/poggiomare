// Words and choices of the contemporary city, without DOM: what is coming, what can be done about each figure, handbook pages, first-time notes, news.
import { MODERN_ORDINANCES, MODERN_INPUTS, TRAITS } from '../../core/modern/definitions.js';
import { BUILDINGS, TOOLS, ORDINANCES } from '../../core/catalog.js';
import { toolLock } from '../../core/commands.js';

/** The simulation writes straight apostrophes, the interface curly ones. */
export const nice = t => String(t ?? '').replaceAll("'", '’');

export const TABS = [
  { id: 'corrente', name: 'Corrente', group: 'Energia', topic: 'm_grid', intro: 'Una giornata di corrente, ora per ora: chi la chiede, chi la dà e quando non basta.' },
  { id: 'strade', name: 'Strade', group: 'Strade', topic: 'm_cars', intro: 'Auto con la spina, pacchi, bus e chi rinuncia alla macchina.' },
  { id: 'rete', name: 'Rete', group: 'Rete', topic: 'm_net', intro: 'Cavi, antenne e sale dati: chi lavora da casa, chi compra dallo schermo, che cosa succede se tutto si ferma.' },
  { id: 'casa', name: 'Casa', group: 'Casa', topic: 'm_rent', intro: 'Quanto pesa l’affitto e chi abita la città.' },
  { id: 'clima', name: 'Clima', group: 'Clima', topic: 'm_carbon', intro: 'Quanto carbonio esce dalla città e come ci si ripara dal caldo.' },
  { id: 'gente', name: 'Gente', topic: 'm_people', intro: 'Persone vere di questa città: casa, lavoro, opinioni. Scegline una e seguila per un giorno.' },
];
const PLACE = {
  corrente: ['m_battery', 'pp_offshore', 'pp_smr', 'm_hydrogen', 'm_shore', 'tetti_lucenti'], strade: ['m_charge', 'm_ebus', 'm_mobility', 'm_logistics', 'm_locker', 'm_droneport', 'aria_quieta', 'bonus_spina', 'ricarica_notte', 'consegne_piedi', 'navette_sole'],
  rete: ['m_exchange', 'm_mast', 'm_datacenter', 'm_datasea', 'm_control', 'm_startup', 'casa_ufficio', 'scudo_rete', 'calore_reso'], casa: ['m_vertical', 'affitto_calmo', 'chiavi_residenti', 'case_comune', 'nonni_vicini'], clima: ['m_heat', 'm_capture', 'addio_caldaie', 'conto_carbonio', 'viali_ombra'],
};
/** Turning points that are neither a building nor a law: [year, section, title, why it matters]. The years are those of src/core/modern. */
const TURNS = [
  [1990, 'rete', 'I primi telefoni in tasca', 'Le antenne di quartiere copriranno case e uffici.'], [1996, 'strade', 'I primi pacchi ordinati da casa', 'Arrivano i furgoni in doppia fila.'], [1998, 'clima', 'La regione conta il carbonio', 'Si comincia a misurare. Il denaro entra in gioco dal 2025.'], [1999, 'rete', 'La fibra si fa desiderare', 'Imprese e famiglie guarderanno a chi ha i cavi.'],
  [2005, 'corrente', 'Pannelli sui tetti', 'Corrente di giorno, niente all’ora di cena.'], [2008, 'strade', 'Le prime auto elettriche', 'Chi non ha un cortile cercherà una colonnina.'], [2009, 'casa', 'Alloggi per turisti a notte', 'Dove i visitatori sono molti, le case per chi resta diminuiscono.'], [2025, 'clima', 'Premi e quote di carbonio', 'Chi sta sotto il tetto incassa, chi lo supera paga.'], [2031, 'strade', 'Auto senza guidatore', 'Rare all’inizio, comuni dopo il 2050.'],
];
/** What the coming years bring to a section, nearest first: {year, title, text, kind:'edificio'|'ordinanza'|'svolta', id?}. */
export function coming(tab, year, count = 4) {
  const out = TURNS.filter(t => t[1] === tab && t[0] > year).map(([y, , title, text]) => ({ year: y, title, text, kind: 'svolta' }));
  for (const id of PLACE[tab] || []) { const b = BUILDINGS[id], o = !b && MODERN_ORDINANCES.find(q => q.id === id), q = b || o; if (q && q.year > year) out.push({ year: q.year, title: nice(q.name), text: nice(q.desc), kind: b ? 'edificio' : 'ordinanza', id }); }
  return out.sort((a, b) => a.year - b.year).slice(0, count);
}
const B = id => ({ building: id }), O = id => ({ ordinance: id }), T = id => ({ tool: id });
/** Carbon, by what weighs most in a town: nobody cleans the air of the cars with a wind farm. */
const CARBON = { power: [B('pp_offshore'), B('pp_smr'), O('tetti_lucenti')], cars: [O('bonus_spina'), B('m_charge'), O('aria_quieta'), B('m_ebus')], heating: [O('addio_caldaie'), B('m_heat')], works: [O('conto_carbonio'), B('m_capture')], waste: [B('g_recycle'), B('g_reuse')] };
/** What helps each figure of report(), best first. The advice of the simulation always comes before these. */
export const CURES = {
  ev: [B('m_charge'), O('bonus_spina'), O('ricarica_notte'), O('aria_quieta')], parcels: [B('m_locker'), O('consegne_piedi'), B('m_logistics')], buses: [B('m_ebus'), O('navette_sole')], grid: [B('m_battery'), B('pp_smr'), B('pp_geo'), B('pp_gas'), B('pp_coal')], bank: [O('ricarica_notte'), B('m_battery')], curtailed: [B('m_battery'), B('m_hydrogen')], roofs: [O('tetti_lucenti'), O('addio_caldaie')],
  fibre: [B('m_exchange'), O('casa_ufficio')], mobile: [B('m_mast')], data: [O('scudo_rete'), B('m_control'), B('m_datacenter')], rent: [O('case_comune'), O('affitto_calmo'), O('chiavi_residenti'), T('z_rl')], old: [O('nonni_vicini'), B('s_clinic')], carbon: Object.values(CARBON).flat(), heat: [O('viali_ombra'), T('tree'), B('m_heat')],
};
const curesOf = (g, id) => { if (id !== 'carbon') return CURES[id] || []; const parts = g.state.modern?.carbon?.parts || {}; return [...Object.keys(CARBON).sort((a, b) => (parts[b] || 0) - (parts[a] || 0)).filter(k => parts[k] > 0).flatMap(k => CARBON[k])]; };
export const MAP_OF = { ev: 'charge', buses: 'transit', parcels: 'traffic', grid: 'power', fibre: 'fibre', mobile: 'mobile', rent: 'rent', heat: 'heat', carbon: 'pollution' };
/** One thing to do, ready for a button: {key, kind:'build'|'law', tool?|law?, name, cost, yearly?, lock} or null when it makes no sense now. */
export function deed(g, a) {
  const s = g.state;
  if (a.ordinance) { const o = ORDINANCES.find(q => q.id === a.ordinance); if (!o || s.ordinances[o.id] || (o.year || 0) > s.year) return null; return { key: 'o-' + o.id, kind: 'law', law: o.id, name: nice(o.name), yearly: Math.round(((o.income || 0) - (o.cost || 0)) * s.population / 1000), hint: nice(o.then || o.desc), lock: null }; }
  const id = a.tool || 'b_' + a.building, t = TOOLS[id]; if (!t) return null; const lock = toolLock(g, id); if (lock) return null;
  return { key: 't-' + id, kind: 'build', tool: id, name: nice(t.name), cost: t.cost, each: t.mode !== 'place', hint: t.building ? BUILDINGS[t.building].desc : '', lock };
}
/** At most `count` things to do for a row of report(): first what the simulation advises. */
export function deeds(g, row, count = 2) {
  const out = [], list = [row.act, ...(row.tone === 'good' ? [] : curesOf(g, row.id))];
  for (const a of list) { const d = a && deed(g, a); if (d && !out.some(q => q.key === d.key)) out.push(d); if (out.length >= count) break; } return out;
}
/** Laws already in force that work on this figure. */
export const inForce = (g, id) => [...new Set(curesOf(g, id).map(a => a.ordinance))].map(O).filter(a => a.ordinance && g.state.ordinances[a.ordinance]).map(a => ORDINANCES.find(o => o.id === a.ordinance)?.name).filter(Boolean);

export const EFFECT = { traffic: ['strade', 'Traffico', -1], transit: ['strade', 'Uso dei mezzi pubblici', 1], demandC: ['rete', 'Domanda di botteghe', 1], demandI: ['rete', 'Domanda di officine', 1], education: ['rete', 'Istruzione', 1], water: ['rete', 'Consumo d’acqua', -1], demandR: ['casa', 'Domanda di case', 1], crime: ['casa', 'Criminalità', -1], approval: ['casa', 'Consenso', 1], health: ['clima', 'Salute', 1], tourism: ['casa', 'Turismo', 1], fire: ['clima', 'Rischio d’incendio', -1] };
const MONEY_TAB = [[/dati|altrove/i, 'rete'], [/carbonio|emissioni/i, 'clima'], [/orto|volo/i, 'casa'], [/ricariche|pacchi/i, 'strade'], [/idrogeno|navi/i, 'corrente']];
/** Effects of the month that belong to a section, strongest first: {label, why, value, good}. value in percent; money rows carry `florins`. */
export function effectsOf(m, tab) {
  const e = m.effects(), out = []; if (!e) return out; for (const r of e.reasons) { const q = EFFECT[r.key]; if (!q || q[0] !== tab || Math.abs(r.value) < .0005) continue; out.push({ label: q[1], why: nice(r.why), value: Math.round(r.value * 1000) / 10, good: r.value * q[2] > 0 }); }
  out.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)); for (const [side, sign] of [['income', 1], ['expense', -1]]) for (const r of e.economy[side]) if ((MONEY_TAB.find(([re]) => re.test(r.why)) || [])[1] === tab && Math.round(r.value)) out.push({ label: sign > 0 ? 'Entrate' : 'Uscite', why: nice(r.why), florins: sign * r.value, good: sign > 0 }); return out;
}

/** The first time something happens, one sentence says what it is and where to look. By kind of the 'modern' event. */
export const FIRST = {
  ev: ['strade', 'Le auto elettriche tolgono fumo e rumore, ma la sera chiedono corrente.'], remote: ['rete', 'Chi ha la fibra può lavorare da casa: meno code, meno clienti in centro.'], carbon: ['clima', 'La regione premia chi emette meno del tetto.'], carbonHigh: ['clima', 'Oltre il tetto si comprano quote ogni anno.'], datacenter: ['rete', 'Le sale dati pagano affitto, bevono acqua e non dormono mai.'],
  gridPeak: ['corrente', 'Conta l’ora più tirata, non la media: di solito è la sera.'], curtailed: ['corrente', 'La corrente che nessuno usa si perde, se non c’è dove metterla.'], rent: ['casa', 'Oltre un terzo del reddito l’affitto allontana chi arriva.'], noFibre: ['rete', 'Una centrale della fibra collega le case intorno.'], computeShort: ['rete', 'Il calcolo che manca si affitta lontano, e il denaro esce dal golfo.'],
  heatwave: ['clima', 'Più giorni torridi di fila pesano sugli anziani. L’ombra aiuta.'], attack: ['rete', 'Un’intrusione ferma uffici e negozi per giorni.'], outage: ['rete', 'Un guasto ferma lavoro da casa e pagamenti.'],
};
/** News for the first building of each kind: the simulation tells what happens in the streets, not who cut the ribbon. */
export const RIBBON = {
  m_battery: ['La corrente si mette da parte', 'Otto container ronzano dietro la rete. Di giorno si riempiono, a cena si svuotano.'], pp_offshore: ['Rotori oltre l’orizzonte', 'Dal molo si vedono solo nelle mattine limpide. I pescatori li usano già come punto di riferimento.'], pp_smr: ['Il reattore è arrivato in barca', 'Due cilindri scesi da una chiatta all’alba, davanti a mezza città con il caffè in mano.'],
  m_heat: ['Un solo calore per tutto il rione', 'I tubi passano sotto le strade. Qualcuno ha già venduto la vecchia caldaia.'], m_hydrogen: ['Bollicine dal vento', 'L’officina lavora quando avanza corrente e tace all’ora di cena.'], m_capture: ['Un ventilatore per il cielo', 'Tira dentro aria e la restituisce più leggera. Il contatore della luce corre.'],
  m_charge: ['Dodici posti con la spina', 'Il primo giorno la fila era per il caffè, non per la corrente.'], m_ebus: ['L’autobus non si sente più', 'I passeggeri si voltano due volte prima di salire. Gli autisti hanno riscoperto la radio.'], m_mobility: ['La macchina è di tutti', 'Bici, monopattini e tre auto rosse. Si litiga solo per quella con il portabagagli.'],
  m_shore: ['Navi con la presa', 'I traghetti spengono i motori al molo. Il bar della banchina ha riaperto i tavolini.'], m_logistics: ['Diecimila pacchi al giorno', 'Nastri accesi già alle quattro. I bottegai del centro guardano i furgoni passare.'], m_locker: ['Il pacco aspetta te', 'Trenta sportelli e nessun campanello. Il postino ringrazia.'],
  m_droneport: ['Medicine dal cielo', 'Il primo volo ha portato un antibiotico sull’altro versante in quattro minuti. I gabbiani protestano.'], m_exchange: ['Luce nei cavi', 'La centrale della fibra collega i primi portoni. In terza elementare hanno salutato una classe islandese.'], m_mast: ['Una tacca in più', 'L’antenna è accesa. Adesso anche dal lavatoio si può dire «sto arrivando».'],
  m_datacenter: ['La stanza che non dorme', 'File di macchine, porte blindate e un grande bisogno di acqua fresca.'], m_datasea: ['I dati in fondo al mare', 'Cilindri calati a trenta metri. I polpi hanno già preso le misure.'], m_control: ['Il golfo su una parete', 'Semafori, tombini e quadri elettrici in una sola stanza. La sedia migliore è già assegnata.'],
  m_startup: ['Ventiquattro banchi, un’idea ciascuno', 'La prima ditta ripara boe. La seconda ripara la prima.'], m_vertical: ['Insalata al quinto piano', 'Luci rosa fino a tardi. Il mercato ha messo un cartello: colta stamattina, qui dietro.'],
};

const t = (tool, label) => ({ tool, label }), p = (panel, label, arg) => ({ panel, label, arg }), m = (overlay, label) => ({ overlay, label });
const it = v => new Intl.NumberFormat('it-IT', { useGrouping: 'always' }).format(v), mw = id => Math.abs(BUILDINGS[id]?.power || 0) || '';
/** Handbook pages, in the shape of TOPICS in guide.js. */
export const MODERN_TOPICS = [
  { id: 'm_grid', part: 'La città di oggi', title: 'Ventiquattro ore di corrente', icon: 'cells', words: 'batteria batterie accumulatori ora di punta picco sera sprecata rinnovabile idrogeno giornata', links: [p('today', 'La corrente di oggi', { tab: 'corrente' }), t('b_m_battery', 'Accumulatori')], text: [
    'Di notte la città chiede poco, all’ora di cena chiede tutto insieme. I distacchi si decidono nell’ora più tirata: quella in cui resta meno margine.', 'Specchi e pannelli danno il meglio a mezzogiorno, il vento va e viene. Le centrali a fiamma, il calore della terra e i reattori danno lo stesso a ogni ora.',
    `Un parco di accumulatori sposta corrente dal giorno alla sera per ${TRAITS.m_battery.hours} ore. Prima mette via ciò che andrebbe perso, poi un po’ del margine della notte. Se di giorno non avanza nulla, resta vuoto.`, 'Guarda anche il giorno cattivo, senza vento e con le nuvole: se lì manca corrente, serve una centrale che non dipenda dal cielo.', 'Quello che avanza e non si può mettere via si perde. L’officina dell’idrogeno lo compra.'] },
  { id: 'm_cars', part: 'La città di oggi', title: 'Auto elettriche, pacchi e posteggi', icon: 'plugpost', words: 'macchina elettrica colonnina ricarica spina furgone consegne armadio drone monopattino condiviso guidatore', links: [p('today', 'Le strade di oggi', { tab: 'strade' }), m('charge', 'Mappa della ricarica'), t('b_m_charge', 'Piazzale di ricarica')], text: [
    'Un’auto dura una dozzina d’anni, quindi il parco cambia piano. Una scelta di oggi si vede fra otto o dieci anni.', `Chi ha un cortile ricarica a casa. Chi abita nei palazzi cerca un piazzale: ognuno basta a circa ${it(TRAITS.m_charge.cars)} auto.`, 'Più spine vogliono dire meno fumo e meno rumore, ma anche più corrente alle sette di sera. L’ordinanza «Ricarica a notte fonda» la sposta.',
    'Ogni furgone fermo in doppia fila rallenta la via. Gli armadi riuniscono trenta fermate in una e lasciano qualche cliente alle botteghe.', 'Un posteggio condiviso a sei minuti da casa fa rinunciare molti alla seconda macchina.'] },
  { id: 'm_net', part: 'La città di oggi', title: 'Fibra, antenne e sale dati', icon: 'strands', words: 'internet rete telefono cellulare lavoro da casa ufficio server calcolo guasto intrusione hacker', links: [p('today', 'La rete di oggi', { tab: 'rete' }), m('fibre', 'Mappa della fibra'), t('b_m_exchange', 'Centrale della fibra')], text: [
    'La centrale della fibra collega le case intorno. Dove arriva si può lavorare e curarsi da casa, dove manca le imprese guardano altrove.', 'Il lavoro da casa toglie code al mattino e clienti ai bar del centro.', `Una sala dati chiede ${mw('m_datacenter')} MW e moltissima acqua, assume poca gente e paga un buon affitto. Senza fibra vicina rende quasi nulla. Una casa del calore accanto usa quello che butta.`,
    'Più la città è collegata, più un guasto o un’intrusione fanno male. La guardia della rete ferma due intrusioni su tre, la sala di regia accorcia le riparazioni.'] },
  { id: 'm_rent', part: 'La città di oggi', title: 'Affitti e alloggi per turisti', icon: 'rentcoin', words: 'casa affitto caro inquilini turisti vacanze popolari comunali reddito stipendio', links: [p('today', 'Le case di oggi', { tab: 'casa' }), m('rent', 'Mappa degli affitti'), p('ordinances', 'Ordinanze')], text: [
    'L’affitto segue il pregio del luogo e quanto si cercano case. Sopra il 36% del reddito frena gli arrivi e porta malcontento.', 'La cura più semplice è costruire: altre zone per case abbassano la tensione. «Affitto calmo» agisce subito ma scoraggia chi costruisce.', 'Dove i turisti sono molti, una parte degli alloggi ospita valigie. «Chiavi ai residenti» ne restituisce due su tre.', '«Case del comune» costa più di ogni altra ordinanza di questo gruppo, ma aiuta proprio chi ha meno.'] },
  { id: 'm_carbon', part: 'La città di oggi', title: 'Carbonio e ondate di caldo', icon: 'thermo', words: 'emissioni clima anidride co2 caldaia pompa di calore ombra alberi afa riscaldamento quote', links: [p('today', 'Il clima di oggi', { tab: 'clima' }), m('heat', 'Mappa del caldo'), t('b_m_heat', 'Casa del calore')], text: [
    'Si contano le tonnellate di centrali, traffico, caldaie, officine e rifiuti, meno quelle che gli alberi si riprendono. La regione ne ammette sempre meno.', 'Dal 2025 chi sta sotto il tetto riceve un premio, chi lo supera compra quote. I paesi piccoli non sono toccati.', 'Comincia dalla voce più pesante: la finestra dice qual è. Il setaccio dell’aria viene per ultimo, perché consuma molto per poche tonnellate.', 'Più giorni torridi di fila fanno un’ondata di caldo. Alberi, parchi, viali ombreggiati e la casa del calore proteggono le strade e gli anziani.'] },
  { id: 'm_people', part: 'La città di oggi', title: 'Chi abita in quella casa', icon: 'person', words: 'famiglia persone nomi abitante cittadino seguire giornata impresa ditta inquilino', links: [p('today', 'Scegli una persona', { tab: 'gente' })], text: [
    'Tocca una casa e scegli «Chi ci abita»: ci sono le famiglie, la loro età, il lavoro e l’affitto. In una bottega o in un’officina trovi le ditte.', 'Scegli una persona e premi «Segui la giornata»: la mappa la accompagna al lavoro, a scuola, a fare la spesa.', 'Le opinioni dipendono da ciò che succede davvero in quel punto: traffico, aria, affitto, rete.', 'Le famiglie invecchiano e traslocano. Se qualcuno non c’è più, la sua casa ha già un altro nome sul campanello.', 'Tocca una strada per sapere quanti mezzi passano, di che tipo e a che ora.'] },
];
export const MODERN_TOPIC_OF = { today: 'm_grid', citizen: 'm_people' };
export const isModern = type => type in MODERN_INPUTS;
