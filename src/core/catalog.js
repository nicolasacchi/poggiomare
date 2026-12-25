// Every placeable building + every tool. Pure data shared by sim, renderer and UI.
// cost/upkeep in florins (ƒ), upkeep per year. power: MW produced (>0) or used (<0). water likewise.
// radius = coverage radius in tiles. year = unlock year. life = lifespan in years.
const B = (id, name, cat, size, cost, upkeep, extra = {}) =>
  [id, { id, name, cat, w: size, h: size, cost, upkeep, power: 0, water: 0, pollution: 0, landValue: 0, year: 1900, jobs: 0, desc: '', ...extra }];

export const BUILDINGS = Object.fromEntries([
  // --- energy
  B('pp_coal','Centrale a carbone','power',4,4000,300,{power:200,pollution:60,landValue:-25,jobs:80,life:50,desc:'Economica e potente, ma sporca.'}),
  B('pp_oil','Centrale a gasolio','power',4,6600,420,{power:220,pollution:40,landValue:-20,jobs:70,life:50,desc:'Meno fumo del carbone, costi più alti.'}),
  B('pp_gas','Centrale a gas','power',4,2400,260,{power:60,pollution:18,landValue:-12,jobs:40,life:50,year:1950,desc:'Compatta e relativamente pulita.'}),
  B('pp_hydro','Turbina idroelettrica','power',1,400,20,{power:20,life:0,terrain:'waterfall',desc:'Va posta su un pendio con acqua dolce. Non invecchia.'}),
  B('pp_wind','Mulino eolico','power',1,150,8,{power:4,life:0,year:1980,desc:'Rende di più in quota e con il vento.'}),
  B('pp_solar','Campo solare','power',4,1300,90,{power:50,life:50,year:1990,desc:'Pulita: la resa dipende dal meteo.'}),
  B('pp_nuclear','Centrale nucleare','power',4,15000,900,{power:500,landValue:-30,jobs:120,life:50,year:1955,desc:'Enorme potenza. Un incidente è un disastro.'}),
  B('pp_tidal','Centrale mareomotrice','power',2,5200,160,{power:90,life:50,year:2010,terrain:'coast',desc:'Sfrutta le maree: va sulla costa.'}),
  B('pp_geo','Centrale geotermica','power',3,9000,240,{power:160,pollution:4,life:50,year:2020,desc:'Calore dal sottosuolo, sempre disponibile.'}),
  B('pp_fusion','Centrale a fusione','power',4,40000,1400,{power:2500,jobs:100,life:50,year:2050,desc:'Energia quasi illimitata.'}),
  // --- water & waste
  B('w_pump','Pompa idrica','water',1,100,10,{power:-2,water:30,desc:'Rende molto di più accanto all\'acqua dolce.'}),
  B('w_tower','Torre piezometrica','water',2,250,15,{storage:400,desc:'Accumula acqua per i periodi secchi.'}),
  B('w_treat','Depuratore','water',2,500,60,{power:-6,year:1935,desc:'Riduce l\'inquinamento cittadino.'}),
  B('w_desal','Dissalatore','water',3,1000,140,{power:-20,water:180,year:1990,terrain:'coast',desc:'Acqua potabile dal mare.'}),
  B('g_landfill','Discarica','waste',3,600,70,{waste:120,pollution:35,landValue:-30,desc:'Raccoglie rifiuti finché non si riempie.'}),
  B('g_recycle','Centro di riciclo','waste',2,1500,120,{power:-6,waste:80,jobs:30,year:1970,desc:'Ricicla senza riempirsi.'}),
  B('g_incin','Termovalorizzatore','waste',3,5000,260,{power:40,waste:200,pollution:22,landValue:-15,jobs:45,life:50,year:1975,desc:'Brucia rifiuti e produce energia.'}),
  // --- services
  B('s_police','Stazione di polizia','service',3,500,100,{power:-3,water:-2,radius:14,service:'police',jobs:30,desc:'Riduce la criminalità nei dintorni.'}),
  B('s_prison','Penitenziario','service',4,3000,240,{power:-8,water:-8,landValue:-25,service:'prison',jobs:80,desc:'Rende più efficaci le stazioni di polizia.'}),
  B('s_fire','Caserma dei pompieri','service',3,500,100,{power:-3,water:-4,radius:14,service:'fire',jobs:30,desc:'Previene e spegne gli incendi.'}),
  B('s_hospital','Ospedale','service',3,500,120,{power:-6,water:-6,radius:18,service:'health',capacity:9000,jobs:70,desc:'Allunga la vita media.'}),
  B('s_clinic','Ambulatorio di quartiere','service',1,160,35,{power:-1,water:-1,radius:9,service:'health',capacity:2000,jobs:10,desc:'Cure di base, poco spazio.'}),
  B('s_school','Scuola','service',3,250,80,{power:-3,water:-3,radius:14,service:'school',capacity:4500,jobs:40,desc:'Istruisce i ragazzi.'}),
  B('s_college','Università','service',4,1000,180,{power:-8,water:-6,radius:28,service:'college',capacity:12000,jobs:120,desc:'Istruzione superiore e industria avanzata.'}),
  B('s_library','Biblioteca','service',2,300,50,{power:-2,radius:12,service:'culture',landValue:12,jobs:12,desc:'Mantiene istruiti gli adulti.'}),
  B('s_museum','Museo','service',3,1000,90,{power:-4,service:'culture',radius:20,landValue:18,tourism:30,jobs:25,desc:'Cultura e turismo.'}),
  // --- transport
  B('t_bus','Deposito autobus','transport',2,250,60,{power:-1,radius:14,jobs:20,year:1920,desc:'Toglie auto dalle strade vicine.'}),
  B('t_rail','Stazione ferroviaria','transport',2,500,50,{power:-3,radius:9,jobs:20,adj:'rail',desc:'Da collocare accanto ai binari.'}),
  B('t_metro','Stazione della metropolitana','transport',1,250,40,{power:-2,radius:8,jobs:8,year:1910,needsUnder:'metro',desc:'Accesso alla rete sotterranea.'}),
  B('t_junction','Interscambio metro-treno','transport',1,250,20,{power:-1,year:1910,desc:'Collega metropolitana e ferrovia.'}),
  B('t_ferry','Molo dei traghetti','transport',2,700,70,{power:-2,radius:12,jobs:15,tourism:10,terrain:'coast',desc:'Collega le rive senza ponti.'}),
  // --- leisure
  B('p_garden','Giardinetto','leisure',1,20,2,{landValue:14,desc:'Un po\' di verde.'}),
  B('p_plaza','Piazza con fontana','leisure',1,60,3,{water:-1,landValue:18,desc:'Ritrovo per il quartiere.'}),
  B('p_big','Parco urbano','leisure',3,150,14,{landValue:32,desc:'Polmone verde della città.'}),
  B('p_zoo','Oasi faunistica','leisure',4,3000,140,{power:-4,water:-8,landValue:24,tourism:40,jobs:40,desc:'Animali e famiglie felici.'}),
  B('p_arena','Arena sportiva','leisure',4,5000,220,{power:-10,water:-6,landValue:14,tourism:60,jobs:60,desc:'La casa della squadra cittadina.'}),
  B('p_marina','Porticciolo','leisure',3,1000,60,{power:-2,landValue:28,tourism:35,terrain:'coast',jobs:15,desc:'Barche a vela e passeggiate.'}),
  B('p_beach','Stabilimento balneare','leisure',2,400,25,{landValue:22,tourism:25,terrain:'coast',desc:'Ombrelloni e granite.'}),
  // --- rewards (one each, unlocked by population/achievement; cost 0)
  B('r_villa','Villa del sindaco','reward',2,0,0,{landValue:30,unlockPop:2000,unique:true,desc:'Un ringraziamento dei cittadini.'}),
  B('r_town','Palazzo comunale','reward',3,0,0,{power:-3,landValue:35,unlockPop:10000,unique:true,desc:'Il cuore amministrativo.'}),
  B('r_statue','Monumento al fondatore','reward',1,0,0,{landValue:40,tourism:15,unlockPop:30000,unique:true,desc:'Con un piccione incluso.'}),
  B('r_obs','Osservatorio','reward',3,0,0,{power:-4,landValue:20,tourism:30,unlockPop:60000,unique:true,desc:'Occhi puntati alle stelle.'}),
  B('r_light','Grande faro','reward',2,0,0,{landValue:35,tourism:50,unlockPop:90000,unique:true,terrain:'coast',desc:'Visibile da tutto il golfo.'}),
  B('r_research','Polo di ricerca avanzata','reward',4,0,0,{power:-20,jobs:300,unlockPop:80000,unique:true,offer:true,desc:'Lavoro e prestigio, con qualche rischio.'}),
  // --- habitats: self-contained mega structures
  B('h_terrace','Habitat Terrazze','habitat',4,100000,0,{power:-60,water:-60,pollution:10,housing:15000,jobs:4000,year:2000,unlockPop:120000,desc:'Una collina abitata di giardini pensili.'}),
  B('h_coral','Habitat Corallo','habitat',4,120000,0,{power:-80,water:-40,housing:25000,jobs:8000,year:2050,unlockPop:120000,desc:'Rami abitati ispirati alla barriera.'}),
  B('h_sail','Habitat Vela','habitat',4,150000,0,{power:-90,water:-80,pollution:4,housing:40000,jobs:14000,year:2100,unlockPop:120000,desc:'Una vela alta mezzo chilometro.'}),
  B('h_seed','Habitat Seme','habitat',4,200000,0,{power:-120,water:-100,housing:65000,jobs:20000,year:2150,unlockPop:120000,desc:'Orti a spirale sotto una cupola chiara.'}),
  // --- grown in special zones (not directly placeable)
  B('z_runway','Pista','airport',1,0,0,{power:-1,grown:true}),
  B('z_terminal','Terminal','airport',2,0,0,{power:-4,jobs:60,grown:true}),
  B('z_tower','Torre di controllo','airport',1,0,0,{power:-2,jobs:10,grown:true}),
  B('z_hangar','Hangar','airport',2,0,0,{power:-2,jobs:20,grown:true}),
  B('z_pier','Banchina','port',1,0,0,{jobs:5,grown:true}),
  B('z_crane','Gru portuale','port',1,0,0,{power:-2,jobs:15,grown:true}),
  B('z_cargo','Deposito container','port',2,0,0,{power:-1,jobs:25,grown:true}),
]);

// RCI growables: type string `${sector}${density}_${size}` e.g. 'RL_1','RH_3'. level 1..5 is wealth/height,
// variant 0..7 picks the look. Low density is always 1x1 or 2x2; high density 1x1, 2x2, 3x3.
export const GROW = {
  RL: { sector:'R', sizes:[1,2], people:[8,12,16,20,26], power:1, water:1, pollution:0, waste:1 },
  RH: { sector:'R', sizes:[1,2,3], people:[30,55,90,140,210], power:3, water:3, pollution:1, waste:3 },
  CL: { sector:'C', sizes:[1,2], people:[6,10,14,20,28], power:1, water:1, pollution:1, waste:1 },
  CH: { sector:'C', sizes:[1,2,3], people:[30,60,110,180,280], power:4, water:3, pollution:2, waste:3 },
  IL: { sector:'I', sizes:[1,2], people:[8,12,18,24,30], power:2, water:2, pollution:12, waste:2 },
  IH: { sector:'I', sizes:[1,2,3], people:[25,45,70,100,140], power:5, water:5, pollution:24, waste:4 },
}; // people/power/water/pollution/waste are PER TILE of footprint

const grown = new Map(); // definitions of grown types are built once and shared, so they are read only
export function buildingDef(type) {
  if (Object.hasOwn(BUILDINGS, type)) return BUILDINGS[type];
  const known = grown.get(type); if (known) return known;
  const m = /^([RCI][LH])_(\d)$/.exec(type);
  if (!m) return null;
  const g = GROW[m[1]], s = +m[2];
  const names = { RL:'Case basse', RH:'Condominio', CL:'Botteghe', CH:'Uffici', IL:'Officine', IH:'Stabilimento' };
  if (!g.sizes.includes(s)) return null;
  const def = Object.freeze({ id:type, name:names[m[1]], cat:'grow', grow:m[1], w:s, h:s, cost:0, upkeep:0, power:-g.power*s*s, water:-g.water*s*s, pollution:g.pollution, landValue:0, year:1900, jobs:0, desc:'' });
  grown.set(type, def); return def;
}

// Tools. mode: 'brush' (paint), 'line' (L-shaped drag), 'rect' (drag area), 'place' (footprint), 'point'.
const T = (id, name, group, mode, cost, extra = {}) => [id, { id, name, group, mode, cost, year:1900, ...extra }];
export const TOOLS = Object.fromEntries([
  T('query','Ispeziona','inspect','point',0), T('sign','Cartello','inspect','point',0),
  T('raise','Alza terreno','terrain','brush',25), T('lower','Abbassa terreno','terrain','brush',25), T('level','Livella','terrain','rect',25),
  T('tree','Alberi','terrain','brush',3), T('water','Acqua dolce','terrain','brush',100),
  T('bulldoze','Demolisci','bulldoze','rect',1), T('dezone','Rimuovi zona','bulldoze','rect',1),
  T('z_rl','Residenziale bassa','zone','rect',5,{zone:1}), T('z_rh','Residenziale alta','zone','rect',10,{zone:2}),
  T('z_cl','Commerciale bassa','zone','rect',5,{zone:3}), T('z_ch','Commerciale alta','zone','rect',10,{zone:4}),
  T('z_il','Industriale leggera','zone','rect',5,{zone:5}), T('z_ih','Industriale pesante','zone','rect',10,{zone:6}),
  T('z_port','Zona portuale','zone','rect',150,{zone:7}), T('z_air','Zona aeroportuale','zone','rect',250,{zone:8}),
  T('road','Strada','transport','line',10), T('highway','Superstrada','transport','line',50,{year:1930}), T('ramp','Svincolo','transport','point',25,{year:1930}),
  T('rail','Ferrovia','transport','line',25), T('tram','Tram','transport','line',20), T('bike','Pista ciclabile','transport','line',5,{year:1970}),
  T('tunnel','Galleria','transport','line',150), T('metro','Metropolitana','transport','line',100,{year:1910,layer:'under'}),
  T('wire','Linea elettrica','power','line',2), T('pipe','Tubature','water','line',3,{layer:'under'}),
  T('dispatch_police','Invia polizia','emergency','point',0), T('dispatch_fire','Invia pompieri','emergency','point',0), T('dispatch_medic','Invia protezione civile','emergency','point',0),
  ...Object.values(BUILDINGS).filter(b => !b.grown).map(b => T('b_' + b.id, b.name, b.cat, 'place', b.cost, { building:b.id, year:b.year })),
]);
// bridges: road/rail/tram/highway/wire lines may cross water; cost multiplier per water tile
export const BRIDGE_MULT = 5;

export const ORDINANCES = [
  // cost/income are per 1000 residents per year; effects are read by the simulation
  { id:'speed_limit', group:'Mobilità', name:'Zone 30', cost:8, fx:{ traffic:-0.06, health:0.02, demandC:-0.01 }, desc:'Meno incidenti e traffico più calmo.' },
  { id:'carpool', group:'Mobilità', name:'Auto condivise', cost:10, year:1950, fx:{ traffic:-0.08 }, desc:'Incentivi a viaggiare insieme.' },
  { id:'free_transit', group:'Mobilità', name:'Mezzi gratuiti', cost:35, fx:{ transit:0.25 }, desc:'Più persone su bus, tram, treni e metro.' },
  { id:'parking', group:'Entrate', name:'Sosta a pagamento', income:14, year:1935, fx:{ demandC:-0.02, traffic:-0.02 }, desc:'Entrate dalle strisce blu.' },
  { id:'sales_tax', group:'Entrate', name:'Imposta sui consumi', income:30, fx:{ demandC:-0.05 }, desc:'Rende, ma frena i negozi.' },
  { id:'income_tax', group:'Entrate', name:'Addizionale sui redditi', income:34, fx:{ demandR:-0.05 }, desc:'Rende, ma scoraggia i residenti.' },
  { id:'lottery', group:'Entrate', name:'Lotteria cittadina', income:20, fx:{ crime:0.05, approval:-0.01 }, desc:'Incassi facili, qualche problema in più.' },
  { id:'tourist_tax', group:'Entrate', name:'Tassa di soggiorno', income:10, fx:{ tourism:-0.08 }, desc:'Un contributo dai visitatori.' },
  { id:'night_watch', group:'Sicurezza', name:'Ronde di quartiere', cost:12, fx:{ crime:-0.08 }, desc:'Volontari attenti alla sera.' },
  { id:'youth', group:'Sicurezza', name:'Centri giovanili', cost:15, fx:{ crime:-0.06, education:0.02 }, desc:'Alternative alla strada.' },
  { id:'smoke_det', group:'Sicurezza', name:'Rilevatori di fumo', cost:10, year:1960, fx:{ fire:-0.25 }, desc:'Meno incendi domestici.' },
  { id:'volunteer_fire', group:'Sicurezza', name:'Pompieri volontari', cost:6, fx:{ fire:-0.12 }, desc:'Copertura minima ovunque.' },
  { id:'seismic', group:'Sicurezza', name:'Norme antisismiche', cost:22, year:1930, fx:{ quake:-0.45, demandI:-0.02 }, desc:'Edifici più resistenti ai terremoti.' },
  { id:'no_smoking', group:'Salute', name:'Locali senza fumo', cost:6, year:1970, fx:{ health:0.05 }, desc:'Aria migliore nei locali.' },
  { id:'free_clinics', group:'Salute', name:'Cure gratuite', cost:22, fx:{ health:0.08, demandR:0.02 }, desc:'Prevenzione per tutti.' },
  { id:'reading', group:'Istruzione', name:'Campagna di lettura', cost:10, fx:{ education:0.05 }, desc:'Libri in ogni quartiere.' },
  { id:'evening_school', group:'Istruzione', name:'Scuole serali', cost:16, fx:{ education:0.07 }, desc:'Gli adulti tornano sui banchi.' },
  { id:'clean_air', group:'Ambiente', name:'Limiti alle emissioni', cost:14, year:1955, fx:{ pollution:-0.18, demandI:-0.05 }, desc:'Filtri obbligatori alle ciminiere.' },
  { id:'recycling', group:'Ambiente', name:'Raccolta differenziata', cost:12, year:1970, fx:{ waste:-0.3 }, desc:'Meno rifiuti in discarica.' },
  { id:'water_meter', group:'Ambiente', name:'Contatori idrici', cost:5, fx:{ water:-0.15 }, desc:'Meno sprechi d\'acqua.' },
  { id:'insulation', group:'Ambiente', name:'Bonus isolamento', cost:14, year:1970, fx:{ power:-0.12 }, desc:'Case più efficienti.' },
  { id:'nuclear_free', group:'Ambiente', name:'Comune denuclearizzato', cost:0, year:1955, fx:{ approval:0.03, noNuclear:1 }, desc:'Vieta nuove centrali nucleari.' },
  { id:'tourism_ad', group:'Promozione', name:'Pubblicità turistica', cost:16, fx:{ tourism:0.2, demandC:0.03 }, desc:'Manifesti in tutta la nazione.' },
  { id:'business_ad', group:'Promozione', name:'Attrazione imprese', cost:16, fx:{ demandI:0.05, demandC:0.02 }, desc:'Incentivi alle nuove aziende.' },
  { id:'festival', group:'Promozione', name:'Festa del patrono', cost:12, fx:{ approval:0.04, tourism:0.08 }, desc:'Luminarie, banda e frittelle.' },
];
export const DISASTERS = {
  fire:{name:'Incendio'}, flood:{name:'Alluvione'}, tornado:{name:'Tromba d\'aria'}, quake:{name:'Terremoto'}, storm:{name:'Mareggiata'},
  riot:{name:'Sommossa'}, plane:{name:'Incidente aereo'}, toxic:{name:'Nube tossica'}, meltdown:{name:'Incidente nucleare'},
  volcano:{name:'Eruzione'}, landslide:{name:'Frana'}, blackout:{name:'Grande blackout'}, meteor:{name:'Meteorite'}, crab:{name:'Granchio colossale'},
};
export const OVERLAYS = {
  none:'Città', zones:'Zone', power:'Elettricità', water:'Acqua', traffic:'Traffico', pollution:'Inquinamento', value:'Valore dei terreni', crime:'Criminalità',
  police:'Copertura polizia', fire:'Copertura pompieri', fireRisk:'Rischio incendi', health:'Sanità', education:'Istruzione', density:'Densità', growth:'Crescita', transit:'Trasporto pubblico', waste:'Rifiuti',
};
