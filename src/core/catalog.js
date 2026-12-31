// Every placeable building + every tool. Pure data shared by sim, renderer and UI.
// Prices, upkeep (florins a year), outputs, radii, capacities, footprints, lifespans and years come from the economic model (model.js, explained in DESIGN.md);
// here live names, words and the character of each place. power: MW produced (>0) or used (<0). water likewise. w = front, h = depth, in tiles.
import { INPUTS, LOTS, TOOL_PRICE, TOOL_YEAR, BRIDGE, derive, lodged } from './model.js';
import { LIFE_OVERLAYS } from './life/overlays.js';
import { modernBuildings, MODERN_ORDINANCES, MODERN_OVERLAYS } from './modern/definitions.js';
import { GREAT, greatOf, greatTotal } from './great.js';
const base = { w: 1, h: 1, cost: 0, upkeep: 0, power: 0, water: 0, pollution: 0, landValue: 0, year: 1900, jobs: 0, desc: '' };
const B = (id, name, cat, extra = {}) => [id, { ...base, id, name, cat, ...derive(INPUTS[id]), ...extra }];
// quays, runways and hangars rise by themselves in their zones
const G = (id, name, cat, size, extra = {}) => [id, { ...base, id, name, cat, w: size, h: size, grown: true, ...extra }];

export const BUILDINGS = Object.fromEntries([
  // --- energy
  B('pp_coal','Centrale a carbone','power',{landValue:-24,desc:'Tre caldaie, un molo per le chiatte e molta fuliggine. Il carbone costa poco.'}),
  B('pp_oil','Centralina diesel','power',{landValue:-9,desc:'Quattro motori in un capannone: si accende subito, ma beve nafta tutto l\'anno.'}),
  B('pp_gas','Centrale a metano','power',{landValue:-10,desc:'Tre turbine e poco fumo. Il metano va pagato ogni mese.'}),
  B('pp_hydro','Turbina di cascata','power',{terrain:'waterfall',desc:'Va posta su un pendio con acqua dolce. Non invecchia.'}),
  B('pp_wind','Mulini a vento','power',{landValue:-2,desc:'Tre rotori su un poggio: rendono di più in quota e con il vento.'}),
  B('pp_solar','Campo di specchi','power',{landValue:-3,desc:'Pulito e silenzioso: la resa dipende dal cielo.'}),
  B('pp_nuclear','Centrale nucleare','power',{landValue:-32,desc:'Due reattori per un\'intera costa. Un incidente è un disastro.'}),
  B('pp_tidal','Sbarramento di marea','power',{landValue:-4,terrain:'coast',desc:'Otto chiuse che girano con la marea: va sulla costa.'}),
  B('pp_geo','Soffioni','power',{landValue:-6,desc:'Vapore dal sottosuolo, giorno e notte. I pozzi si stancano presto e vanno riscavati.'}),
  B('pp_wave','Catena di boe','power',{terrain:'coast',desc:'Boe che salgono e scendono con l\'onda: con il mare grosso rendono il doppio.'}),
  B('pp_fusion','Centrale a fusione','power',{desc:'Una stella piccola in una sala grande.'}),
  B('pp_deep','Pozzi profondi','power',{desc:'Calore preso a quindici chilometri: poco posto, nessun fumo.'}),
  // --- water & waste
  B('w_pump','Pompa idrica','water',{power:-2,water:26,desc:'Rende molto di più accanto all\'acqua dolce.'}),
  B('w_tower','Serbatoio pensile','water',{storage:240,desc:'Accumula acqua per i periodi secchi.'}),
  B('w_treat','Depuratore','water',{power:-7,desc:'Lava gli scarichi di un\'intera cittadina.'}),
  B('w_desal','Dissalatore','water',{power:-16,water:240,terrain:'coast',desc:'Acqua potabile dal mare, anche quando non piove.'}),
  B('w_fog','Reti da nebbia','water',{water:34,terrain:'hill',desc:'Teli tesi in alto che bevono le nuvole basse. Niente corrente.'}),
  B('g_landfill','Discarica','waste',{waste:135,pollution:32,landValue:-28,desc:'Raccoglie rifiuti finché non si riempie.'}),
  B('g_recycle','Centro di riciclo','waste',{power:-6,waste:95,desc:'Separa, pressa e rivende. Non si riempie.'}),
  B('g_incin','Forno a recupero','waste',{waste:185,landValue:-14,desc:'Brucia rifiuti e produce corrente.'}),
  B('g_reuse','Casa del riuso','waste',{power:-9,waste:240,landValue:6,desc:'Smonta tutto fino all\'ultima vite e lo rimette in giro.'}),
  // --- services
  B('s_police','Posto di polizia','service',{power:-3,water:-2,service:'police',desc:'Riduce la criminalità nei dintorni.'}),
  B('s_prison','Penitenziario','service',{power:-9,water:-9,landValue:-24,service:'prison',desc:'Rende più efficaci i posti di polizia.'}),
  B('s_fire','Caserma dei pompieri','service',{power:-3,water:-4,service:'fire',desc:'Previene e spegne gli incendi.'}),
  B('s_hospital','Ospedale','service',{power:-8,water:-8,service:'health',desc:'Sale operatorie e ambulanze: cura tutto e arriva lontano.'}),
  B('s_clinic','Ambulatorio di quartiere','service',{power:-1,water:-1,service:'health',care:.72,desc:'Cure di base a due passi da casa. Per il resto serve un ospedale.'}),
  B('s_school','Scuola','service',{power:-3,water:-3,service:'school',desc:'Istruisce i ragazzi.'}),
  B('s_college','Università','service',{power:-9,water:-7,service:'college',desc:'Studi superiori e mestieri difficili.'}),
  B('s_library','Biblioteca','service',{power:-1,service:'culture',landValue:11,desc:'Mantiene istruiti gli adulti.'}),
  B('s_museum','Museo','service',{power:-4,service:'culture',landValue:17,tourism:34,desc:'Anfore, reti e quadri: cultura e turismo.'}),
  // --- transport
  B('t_bus','Rimessa degli autobus','transport',{power:-1,desc:'Toglie auto dalle strade vicine.'}),
  B('t_rail','Stazione ferroviaria','transport',{power:-3,adj:'rail',desc:'Da collocare accanto ai binari.'}),
  B('t_metro','Stazione della metropolitana','transport',{power:-2,needsUnder:'metro',desc:'Accesso alla rete sotterranea.'}),
  B('t_junction','Interscambio metro e treno','transport',{power:-2,desc:'Un\'unica galleria di scale fra metropolitana e binari.'}),
  B('t_ferry','Molo dei traghetti','transport',{power:-2,tourism:12,terrain:'coast',desc:'Collega le rive senza ponti.'}),
  // --- leisure
  B('p_garden','Giardinetto','leisure',{landValue:13,desc:'Un po\' di verde.'}),
  B('p_plaza','Piazza con fontana','leisure',{water:-1,landValue:22,desc:'Quattro panchine, una fontana e tutto il quartiere.'}),
  B('p_big','Parco urbano','leisure',{landValue:30,desc:'Alberi veri: ripuliscono l\'aria dei quartieri intorno.'}),
  B('p_zoo','Oasi faunistica','leisure',{power:-4,water:-9,landValue:22,tourism:60,desc:'Animali e famiglie felici.'}),
  B('p_arena','Arena sportiva','leisure',{power:-11,water:-6,landValue:12,tourism:56,desc:'La casa della squadra cittadina.'}),
  B('p_marina','Porticciolo','leisure',{power:-2,landValue:26,tourism:85,terrain:'coast',desc:'Barche a vela e passeggiate.'}),
  B('p_beach','Stabilimento balneare','leisure',{landValue:20,tourism:16,terrain:'coast',desc:'Ombrelloni e granite.'}),
  ...modernBuildings(B),
  // --- honours: one each, chosen among three when the town earns a merit; the labour is a gift
  B('hw_scalinata','Scalinata dei limoni','honour',{cost:0,honour:true,unique:true,landValue:27,tourism:14,fx:{approval:.01},desc:'Cento gradini, novanta vasi e un soffiatore di fischietti.'}),
  B('hw_vasche','Vasche del mare','honour',{cost:0,honour:true,unique:true,terrain:'coast',landValue:24,tourism:26,fx:{health:.03},desc:'Piscine scavate nello scoglio, riempite dalla marea.'}),
  B('hw_loggia','Loggia del pesce','honour',{cost:0,honour:true,unique:true,power:-1,landValue:17,tourism:12,fx:{demandC:.02},desc:'Aste all\'alba, ghiaccio e ombra fino a mezzogiorno.'}),
  B('hw_teatro','Teatro di pietra','honour',{cost:0,honour:true,unique:true,power:-2,service:'culture',landValue:24,tourism:28,desc:'Gradinate sul pendio: d\'estate recita anche il vento.'}),
  B('hw_orto','Orto dei semplici','honour',{cost:0,honour:true,unique:true,water:-3,landValue:24,tourism:8,fx:{health:.05},desc:'Salvia, malva e finocchio per ogni malanno.'}),
  B('hw_voci','Archivio delle voci','honour',{cost:0,honour:true,unique:true,power:-1,service:'culture',landValue:16,tourism:10,fx:{education:.04},desc:'Canti, ricette e bugie dei pescatori, da ascoltare in cuffia.'}),
  B('hw_soccorso','Sala del mutuo soccorso','honour',{cost:0,honour:true,unique:true,power:-1,landValue:12,crews:1,fx:{fire:-.1,quake:-.1},desc:'Brande, coperte e vicini che sanno già che cosa fare.'}),
  B('hw_belvedere','Belvedere a sbalzo','honour',{cost:0,honour:true,unique:true,landValue:32,tourism:40,desc:'Un balcone nel vuoto, con il golfo sotto le scarpe.'}),
  B('hw_cassa','Cassa dei pescatori','honour',{cost:0,honour:true,unique:true,power:-1,landValue:14,fx:{loans:-1.2,demandC:.025},desc:'Presta a chi conosce per nome: i prestiti costano meno.'}),
  B('hw_vivaio','Vivaio di posidonia','honour',{cost:0,honour:true,unique:true,terrain:'coast',water:-1,landValue:12,tourism:10,fx:{sea:.25,pollution:-.03},desc:'Prati marini in vasca, da ripiantare sul fondo.'}),
  B('hw_ruota','Ruota dell\'acqua','honour',{cost:0,honour:true,unique:true,water:38,landValue:18,tourism:12,fx:{water:-.04},desc:'Una noria che solleva acqua senza corrente.'}),
  B('hw_officina','Officina dei mestieri','honour',{cost:0,honour:true,unique:true,power:-3,landValue:10,fx:{education:.03,demandI:.06},desc:'Maestri d\'ascia e di circuiti con la porta aperta.'}),
  // --- great works: one building type for every phase of the site (see great.js)
  ...Object.entries(GREAT).flatMap(([id, g]) => {
    const all = { ...base, cat: 'great', w: g.size[0], h: g.size[1], year: g.year, terrain: g.terrain, landValue: 0, great: id, unique: true, merits: g.merits, desc: g.premise };
    const row = (done, choice, stage) => { const t = `${id}_${done}${choice}`; return [t, { ...all, ...stage, id: t, name: g.name, landValue: Math.round(g.landValue * (.4 + .15 * done)), upkeep: Math.round(greatTotal(g) * .0035 * done / 5) * 5, grown: true, phase: done, choice }]; };
    return [[id, { ...all, id, name: g.name, cost: Math.round(g.phases[0].cost * .15 / 50) * 50, landValue: -4 }],
      row(1, '', g.phases[0].stage), row(2, '', g.phases[1].stage), ...['a', 'b'].flatMap(c => [row(3, c, g.phases[2][c]), row(4, c, g.phases[3][c])])];
  }),
  // --- grown in special zones (not directly placeable)
  G('z_runway','Pista','airport',1,{power:-1}),
  G('z_terminal','Terminal','airport',2,{power:-4,jobs:55}),
  G('z_tower','Torre di controllo','airport',1,{power:-2,jobs:8}),
  G('z_hangar','Hangar','airport',2,{power:-2,jobs:22}),
  G('z_pier','Banchina','port',1,{jobs:6}),
  G('z_crane','Gru portuale','port',1,{power:-2,jobs:12}),
  G('z_cargo','Deposito container','port',2,{power:-1,jobs:26}),
  // vita E: wear
  B('e_yard','Magazzino comunale','transport',{system:'wear',power:-1,landValue:-3,desc:'Ghiaia, tubi e un rullo a vapore: tre cantieri in più per volta, e ogni lavoro costa un po\' meno. Ne basta uno; un secondo serve dai 25.000 abitanti.'}),
  B('e_basin','Vasca di pioggia','water',{system:'wear',landValue:5,desc:'Un prato più basso della strada: quando piove forte tiene l\'acqua, poi la lascia andare. Serve la sua zona e un poco quelle accanto.'}),
  B('e_silo','Autosilo','transport',{system:'wear',power:-1,landValue:-2,desc:'Quattrocento macchine su cinque piani, una rampa a chiocciola e i marciapiedi di nuovo liberi.'}),

  // vita F: times
  B('f_hall','Sala della protezione civile','service',{system:'times',power:-1,dept:'fire',desc:'Mappe, radio e un furgone sempre col pieno. Prepara la città a neve, siccità, malattie e terremoti.'}),
  B('f_shelter','Casa di quartiere','service',{system:'times',power:-1,landValue:7,dept:'parks',desc:'Tavoli, giochi di carte e una campanella. Se serve, duecentocinquanta letti in un pomeriggio.'}),

  // vita G: margins
  ...[['h_court','Corte comunale',-1,-1,3,'Tre piani intorno a un cortile, un fico e i fili del bucato. L\'affitto lo decide il Comune.'],
    ['h_block','Palazzina comunale',-2,-3,0,'Due corpi lunghi con le logge colorate. Bene se è mescolata alle altre case.'],
    ['h_tower','Caseggiato comunale',-6,-9,0,'Nove piani e un portico lungo quanto la via: tante case in poco posto, tutte insieme.']].map(([id,name,power,water,landValue,desc]) => B(id,name,'service',{power,water,landValue,housing:lodged(id),social:true,dept:'admin',system:'margins',desc})),
  B('s_nursery','Nido','service',{power:-1,water:-1,landValue:5,dept:'school',system:'margins',desc:'Finestre tonde ad altezza di bambino. Chi ha figli piccoli può tornare al lavoro.'}),
  B('s_elders','Residenza per anziani','service',{power:-2,water:-3,landValue:4,dept:'health',system:'margins',desc:'Balconi a mezzogiorno e un giardino con il corrimano.'}),
  B('s_daycentre','Centro diurno','service',{power:-1,water:-1,landValue:5,dept:'health',system:'margins',desc:'Una veranda, il campo da bocce e qualcuno con cui pranzare.'}),
  B('s_hostel','Locanda dei passi','service',{power:-1,water:-2,dept:'health',system:'margins',desc:'Ottanta letti, una tavola lunga e la porta sempre illuminata per chi ha perso la casa.'}),
  B('s_desk','Sportello della casa','service',{power:-1,dept:'admin',system:'margins',desc:'Cerca una casa a chi l\'ha persa e segue le pratiche fino alle chiavi.'}),
  B('s_cemetery','Camposanto','service',{water:-1,landValue:-3,dept:'health',system:'margins',desc:'Muri bianchi, cipressi e lumini la sera. I posti tornano liberi dopo trent\'anni.'}),
  B('c_hall','Palazzo del comune','service',{power:-3,water:-2,landValue:16,unique:true,dept:'admin',system:['margins','legality'],desc:'Portico, orologio e balcone. Con gli uffici sotto un tetto solo si spende meno e si controlla meglio.'}),
  B('c_market','Mercato coperto','service',{power:-2,water:-2,landValue:12,dept:'parks',system:'margins',desc:'Una volta di ferro e vetro sopra i banchi: chi ha poco compra meglio, e le botteghe si fanno compagnia.'}),
  B('c_meeting','Casa del raccoglimento','service',{power:-1,landValue:8,dept:'parks',system:'margins',desc:'Una sala tonda con la luce dall\'alto, senza segni di nessuno: ci si trova in silenzio, ognuno a modo suo.'}),
  // vita H: legality
  B('c_law','Palazzo di giustizia','service',{power:-2,water:-1,landValue:9,dept:'admin',system:['legality','margins'],desc:'Gradini larghi e finestre alte. I controlli pesano di più e molte liti finiscono prima dello sfratto.'}),
  // vita I: country
  B('k_press','Frantoio e cantina','leisure',{system:'country',power:-1,water:-1,landValue:2,desc:'Una ruota di pietra, le botti in fila e le olive di tutti. Vino e olio rendono un quinto in più.'}),
  B('k_landing','Approdo delle lampare','leisure',{system:'country',terrain:'coast',landValue:6,tourism:4,desc:'Un pontile di legno per dodici barche, con le reti stese ad asciugare.'}),
  B('k_pitch','Campo della domenica','leisure',{system:'country',landValue:10,desc:'Erba, righe di gesso e una tribuna di legno: la squadra gioca in casa.'}),
  B('k_fair','Prato delle feste','leisure',{system:'country',landValue:14,desc:'Una pedana, i pali per le luci e molto spazio: qui si tengono mercati, concerti e grandi eventi.'}),
  B('k_pavilion','Padiglione del golfo','leisure',{system:'country',power:-2,landValue:18,tourism:22,desc:'Una sala di vetro con il tetto a vela. Mostre tutto l\'anno; dopo un grande evento può essere gratis.'}),

  // vita J: vocation
  B('v_istituto','Istituto tecnico','service',{system:'vocation',dept:'college',power:-4,water:-3,desc:'Banchi la mattina, torni il pomeriggio. Serve a ogni mestiere della città.'}),
  B('v_fondo','Fondo per le imprese','service',{system:'vocation',dept:'college',power:-1,desc:'Una scrivania, una cassaforte piccola e una panca sempre occupata. Aiuta chi apre, in ogni mestiere.'}),
  B('v_pista','Pista di prova','service',{system:'vocation',dept:'college',power:-2,landValue:-14,tourism:10,desc:'Un anello di cemento dove i motori imparano a non rompersi. Si sente da lontano.'}),
  B('v_calcolo','Centro di calcolo','service',{system:'vocation',dept:'college',power:-9,desc:'Una sala senza finestre e una scala di vetro: dentro si contano cose che a mano non finirebbero mai.'}),
  B('v_scalo','Scalo dei maestri d’ascia','service',{system:'vocation',dept:'college',power:-4,landValue:-4,terrain:'coast',desc:'Uno scafo in costruzione, sempre. Quando scende in acqua se ne comincia un altro.'}),
  B('v_cucina','Scuola di cucina','service',{system:'vocation',dept:'college',power:-3,water:-3,landValue:5,tourism:8,desc:'Tavoli lunghi, due camini e l’esame che si mangia.'}),
  B('v_polo','Polo della ricerca','service',{system:'vocation',dept:'college',power:-12,water:-7,desc:'Tre ali basse tra gli alberi, con la luce accesa fino a tardi.'}),
  B('v_teatri','Teatri di posa','service',{system:'vocation',dept:'college',power:-8,tourism:16,desc:'Due capannoni ciechi e una via dipinta, aperta sul retro.'}),
  B('v_palazzo','Palazzo dei convegni','service',{system:'vocation',dept:'college',power:-6,water:-3,landValue:10,tourism:40,desc:'Gradini larghi e bandiere senza stemma. Chi viene per lavoro si ferma a cena.'}),
  B('v_prove','Campo prove del vento e del sole','service',{system:'vocation',dept:'college',power:-2,landValue:-4,desc:'Pali, una piccola elica e tutto quello che ancora non si sa se funziona.'}),

]);
/** Footprints of the first edition of the game: towns saved then keep the lots they were built on. */
export const OLD_SIZE = { pp_coal:4, pp_oil:4, pp_gas:4, pp_wind:1, pp_solar:4, pp_nuclear:4, pp_tidal:2, pp_fusion:4, w_tower:2, w_treat:2, w_desal:3, g_landfill:3, g_recycle:2, g_incin:3, s_police:3, s_prison:4, s_fire:3, s_hospital:3, s_school:3, s_college:4, s_library:2, s_museum:3, t_bus:2, t_rail:2, t_junction:1, p_plaza:1, p_big:3, p_zoo:4, p_arena:4, p_marina:3, p_beach:2, hw_belvedere:2, hw_loggia:3, hw_voci:3, hw_vasche:2, hw_officina:4 };
for (const id in GREAT) for (const p of ['4a', '4b']) OLD_SIZE[`${id}_${p}`] = 4;
/** True when a building of this kind may stand on w x h tiles, in either direction. */
export const fitsLot = (def, w, h) => (w === def.w && h === def.h) || (w === def.h && h === def.w) || (w === h && OLD_SIZE[def.id] === w);
/** The kind a building belongs to for uniqueness, locks and names: every phase of a great work is the same work. */
export const kindOf = type => greatOf(type)?.id ?? type;

// RCI growables: type string `${sector}${density}_${size}` e.g. 'RL_1','RH_3'. level 1..5 is wealth/height,
// variant 0..7 picks the look. Low density is always 1x1 or 2x2; high density 1x1, 2x2, 3x3.
export const GROW = {
  RL: { sector:'R', sizes:[1,2], ...LOTS.RL, power:1, water:1, pollution:0, waste:1 },
  RH: { sector:'R', sizes:[1,2,3], ...LOTS.RH, power:3, water:3, pollution:1, waste:3 },
  CL: { sector:'C', sizes:[1,2], ...LOTS.CL, power:1, water:1, pollution:1, waste:1 },
  CH: { sector:'C', sizes:[1,2,3], ...LOTS.CH, power:4, water:3, pollution:2, waste:3 },
  IL: { sector:'I', sizes:[1,2], ...LOTS.IL, power:2, water:2, pollution:12, waste:2 },
  IH: { sector:'I', sizes:[1,2,3], ...LOTS.IH, power:5, water:5, pollution:24, waste:4 },
}; // people/power/water/pollution/waste are PER TILE of footprint

const grown = new Map(); // definitions of grown types are built once and shared, so they are read only
export function buildingDef(type) {
  if (Object.hasOwn(BUILDINGS, type)) return BUILDINGS[type];
  const known = grown.get(type); if (known) return known;
  const m = /^([RCI][LH])_(\d)$/.exec(type);
  if (!m) return null;
  const g = GROW[m[1]], s = +m[2];
  const names = { RL:'Case basse', RH:'Palazzina', CL:'Botteghe', CH:'Uffici', IL:'Officine', IH:'Fabbrica' };
  if (!g.sizes.includes(s)) return null;
  const def = Object.freeze({ id:type, name:names[m[1]], cat:'grow', grow:m[1], w:s, h:s, cost:0, upkeep:0, power:-g.power*s*s, water:-g.water*s*s, pollution:g.pollution, landValue:0, year:1900, jobs:0, desc:'' });
  grown.set(type, def); return def;
}

// Tools. mode: 'brush' (paint), 'line' (L-shaped drag), 'rect' (drag area), 'place' (footprint), 'point'.
const T = (id, name, group, mode, cost = TOOL_PRICE[id] ?? 0, extra = {}) => [id, { id, name, group, mode, cost, year: TOOL_YEAR[id] ?? 1900, ...extra }];
const earth = TOOL_PRICE.raise;
export const TOOLS = Object.fromEntries([
  T('query','Ispeziona','inspect','point'), T('sign','Cartello','inspect','point'),
  T('raise','Alza terreno','terrain','brush'), T('lower','Abbassa terreno','terrain','brush',earth), T('level','Livella','terrain','rect',earth),
  T('tree','Alberi','terrain','brush'), T('water','Acqua dolce','terrain','brush'),
  T('bulldoze','Demolisci','bulldoze','rect',1), T('dezone','Rimuovi zona','bulldoze','rect',1), T('rubble','Sgombera tutte le macerie','bulldoze','point',1),
  T('z_rl','Case basse','zone','rect',undefined,{zone:1}), T('z_rh','Case alte','zone','rect',undefined,{zone:2}),
  T('z_cl','Botteghe','zone','rect',undefined,{zone:3}), T('z_ch','Uffici e negozi','zone','rect',undefined,{zone:4}),
  T('z_il','Officine','zone','rect',undefined,{zone:5}), T('z_ih','Fabbriche','zone','rect',undefined,{zone:6}),
  T('z_port','Zona portuale','zone','rect',undefined,{zone:7}), T('z_air','Zona aeroportuale','zone','rect',undefined,{zone:8}),
  T('road','Strada','transport','line'), T('highway','Superstrada','transport','line'), T('ramp','Svincolo','transport','point'),
  T('rail','Ferrovia','transport','line'), T('tram','Tram','transport','line'), T('bike','Pista ciclabile','transport','line'),
  T('tunnel','Galleria','transport','line'), T('metro','Metropolitana','transport','line',undefined,{layer:'under'}),
  T('wire','Linea elettrica','power','line'), T('pipe','Tubature','water','line',undefined,{layer:'under'}),
  T('dispatch_police','Invia polizia','emergency','point'), T('dispatch_fire','Invia pompieri','emergency','point'), T('dispatch_medic','Invia protezione civile','emergency','point'),
  ...Object.values(BUILDINGS).filter(b => !b.grown).map(b => T('b_' + b.id, b.name, b.cat, 'place', b.cost, { building:b.id, year:b.year })),
]);
// bridges: road/rail/tram/highway/wire lines may cross water; cost multiplier per water tile
export const BRIDGE_MULT = BRIDGE;
/** Price of moving `steps` corner steps of earth: four corners make a tile. */
export const earthwork = steps => Math.ceil(steps / 4) * earth;

export const ORDINANCES = [
  // cost/income are per 1000 residents per year; effects are read by the simulation (sim/shared.js lists the keys)
  { id:'passo_uomo', group:'Strade', name:'Centro a passo d\'uomo', cost:9, fx:{ traffic:-0.05, health:0.02, demandC:0.01 }, desc:'Carri e auto rallentano dove si passeggia.' },
  { id:'orari_sfalsati', group:'Strade', name:'Orari sfalsati', cost:6, year:1952, fx:{ traffic:-0.07, demandI:-0.01 }, desc:'Scuole, uffici e fabbriche non aprono tutti alle otto.' },
  { id:'biglietto_unico', group:'Strade', name:'Un biglietto per tutto', cost:12, fareShare:.45, fx:{ transit:0.2 }, desc:'Una tariffa sola per ogni mezzo: più viaggiatori, metà incasso.' },
  { id:'merci_alba', group:'Strade', name:'Merci all\'alba', cost:5, fx:{ traffic:-0.04, approval:-0.008 }, desc:'I carri scaricano prima delle sette. Qualcuno si sveglia.' },
  { id:'canone_banchi', group:'Cassa', name:'Canone dei banchi', income:18, fx:{ demandC:-0.03 }, desc:'Chi vende per strada paga il posto.' },
  { id:'case_vuote', group:'Cassa', name:'Contributo sulle case vuote', income:26, fx:{ demandR:-0.035, approval:-0.012 }, desc:'Chi tiene chiuso paga per chi cerca casa.' },
  { id:'diritto_approdo', group:'Cassa', name:'Diritto d\'approdo', income:7, perVisitor:.055, fx:{ tourism:-0.08 }, desc:'Una moneta per ogni visitatore che sbarca.' },
  { id:'affissioni', group:'Cassa', name:'Affissioni a pagamento', income:12, year:1916, fx:{ approval:-0.01, tourism:-0.02 }, desc:'Manifesti su ogni muro cieco.' },
  { id:'portinaie', group:'Vicinato', name:'Portinaie di via', cost:12, fx:{ crime:-0.08 }, desc:'Chi vede tutto viene finalmente pagato.' },
  { id:'bottega_scuola', group:'Vicinato', name:'Bottega scuola', cost:16, fx:{ crime:-0.05, education:0.025 }, desc:'Un mestiere per chi sta troppo in strada.' },
  { id:'cisterne', group:'Vicinato', name:'Una cisterna ogni cortile', cost:10, year:1922, fx:{ fire:-0.22, water:-0.02 }, desc:'Acqua vicina quando serve in fretta.' },
  { id:'secchi_campane', group:'Vicinato', name:'Secchi e campane', cost:6, muster:true, fx:{ fire:-0.12 }, desc:'Suona la campana e la via intera fa la catena.' },
  { id:'tiranti', group:'Vicinato', name:'Tiranti ai muri', cost:20, year:1912, fx:{ quake:-0.42, demandI:-0.015 }, desc:'Catene di ferro da facciata a facciata, contro i terremoti.' },
  { id:'mense', group:'Salute', name:'Mense di quartiere', cost:20, fx:{ health:0.05, approval:0.012 }, desc:'Un piatto caldo e nessuna domanda.' },
  { id:'infermiere', group:'Salute', name:'Infermiere in bicicletta', cost:18, fx:{ health:0.075 }, desc:'Cure a domicilio per chi non fa le scale.' },
  { id:'libri_barca', group:'Scuola', name:'Libri in barca', cost:9, fx:{ education:0.05 }, desc:'La biblioteca attracca in ogni rione.' },
  { id:'banchi_sera', group:'Scuola', name:'Banchi la sera', cost:16, fx:{ education:0.07 }, desc:'Dopo il lavoro, due ore di lezione.' },
  { id:'camini', group:'Acqua e aria', name:'Camini in ordine', cost:14, year:1949, curbs:true, fx:{ pollution:-0.17, demandI:-0.045 }, desc:'Filtri e spazzacamini per le fabbriche.' },
  { id:'vuoto_rendere', group:'Acqua e aria', name:'Vuoto a rendere', cost:10, year:1924, fx:{ waste:-0.26 }, desc:'Bottiglie, casse e latte tornano indietro.' },
  { id:'acqua_piovana', group:'Acqua e aria', name:'Acqua di pioggia', cost:6, fx:{ water:-0.14 }, desc:'Una botte sotto ogni grondaia.' },
  { id:'persiane', group:'Acqua e aria', name:'Persiane e cappotti', cost:14, year:1968, fx:{ power:-0.12 }, desc:'Case fresche d\'estate e tiepide d\'inverno.' },
  { id:'tetti_vivi', group:'Acqua e aria', name:'Tetti di muschio', cost:18, year:2051, fx:{ power:-0.05, pollution:-0.05 }, desc:'Capperi e muschio sulle terrazze: assorbono polvere e fanno ombra.' },
  { id:'notte_stellata', group:'Acqua e aria', name:'Notte stellata', cost:2, year:1938, fx:{ power:-0.03, tourism:0.05, crime:0.03 }, desc:'Lampioni bassi: si vedono le stelle, meno i ladri.' },
  { id:'fermo_pesca', group:'Festa e mare', name:'Fermo di pesca', cost:7, fx:{ sea:0.12, demandI:-0.012, tourism:0.02 }, desc:'Due mesi di reti asciutte e il mare si ripopola.' },
  { id:'cartoline', group:'Festa e mare', name:'Cartoline dal golfo', cost:15, fx:{ tourism:0.18, demandC:0.025 }, desc:'Un acquerello in ogni stazione del paese.' },
  { id:'sportello', group:'Festa e mare', name:'Sportello delle botteghe', cost:15, fx:{ demandI:0.045, demandC:0.02 }, desc:'Una scrivania sola per aprire bottega.' },
  { id:'festa_lampare', group:'Festa e mare', name:'Festa delle lampare', cost:12, fx:{ approval:0.038, tourism:0.08 }, desc:'Una notte di barche accese e fritto misto.' },
  ...MODERN_ORDINANCES,
];
export const DISASTERS = {
  fire:{name:'Incendio'}, flood:{name:'Alluvione'}, storm:{name:'Mareggiata'}, tornado:{name:'Tromba marina'}, quake:{name:'Terremoto'}, landslide:{name:'Frana'}, volcano:{name:'Eruzione'},
  sirocco:{name:'Settimana di scirocco'}, bloom:{name:'Banco di meduse'}, adrift:{name:'Nave alla deriva'},
  riot:{name:'Sommossa'}, toxic:{name:'Nube tossica'}, meltdown:{name:'Incidente nucleare'}, blackout:{name:'Grande blackout'},
};
export const OVERLAYS = {
  none:'Città', zones:'Zone', power:'Elettricità', water:'Acqua', traffic:'Traffico', pollution:'Inquinamento', value:'Valore dei terreni', crime:'Criminalità',
  police:'Copertura polizia', fire:'Copertura pompieri', fireRisk:'Rischio incendi', health:'Sanità', education:'Istruzione', density:'Densità', growth:'Crescita', transit:'Trasporto pubblico', waste:'Rifiuti',
  ...MODERN_OVERLAYS, ...LIFE_OVERLAYS,
};
