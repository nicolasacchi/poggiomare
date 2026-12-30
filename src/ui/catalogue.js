// Pure helpers about tools: grouping, availability, facts. No DOM.
import { TOOLS, BUILDINGS, BRIDGE_MULT } from '../core/catalog.js';
import { toolLock, switchedOff } from '../core/commands.js';
import { TRAITS } from '../core/modern/definitions.js';
// Most used first: on a phone the strip shows about six of them before it scrolls.
export const GROUPS = [
  { id: 'zone', name: 'Zone', icon: 'house', col: '#9c4327', groups: ['zone'] }, { id: 'transport', name: 'Trasporti', icon: 'road', col: '#5a4a6e', groups: ['transport'] },
  { id: 'power', name: 'Energia', icon: 'bolt', col: '#946200', groups: ['power'] }, { id: 'water', name: 'Acqua', icon: 'drop', col: '#1d5f8f', groups: ['water', 'waste'] },
  { id: 'bulldoze', name: 'Demolisci', icon: 'pick', col: '#54382c', groups: ['bulldoze'] }, { id: 'service', name: 'Servizi', icon: 'columns', col: '#8a3560', groups: ['service'] },
  { id: 'leisure', name: 'Svago', icon: 'leaf', col: '#4b6e1c', groups: ['leisure'] }, { id: 'emergency', name: 'Allerta', icon: 'siren', col: '#a92f1f', groups: ['emergency'] },
  { id: 'terrain', name: 'Terreno', icon: 'raise', col: '#8a6a2f', groups: ['terrain'] }, { id: 'opere', name: 'Opere', icon: 'laurel', col: '#a2561a', groups: ['great', 'honour'] },
  { id: 'inspect', name: 'Osserva', icon: 'lens', col: '#4a5f6f', groups: ['inspect'] },
];
export const FAR = 10; // tools further away than this many years wait folded at the end of their drawer
export const SUBHEAD = { modern: 'Di oggi e di domani', waste: 'Rifiuti', great: 'Grandi opere', honour: 'Opere d’onore', vocation: 'Mestieri della città', country: 'Campagna e feste', lodge: 'Case comunali', care: 'Cura delle persone', hall: 'Il Comune' };
/** The heading a tool goes under inside its drawer. */
export const headOf = t => { const b = t.building && BUILDINGS[t.building]; return b?.system === 'vocation' || b?.system === 'country' ? b.system : b?.modern ? 'modern' : b?.social ? 'lodge' : b?.system && b.system !== 'times' && t.group === 'service' ? (Array.isArray(b.system) ? 'hall' : 'care') : t.group; };
/** Headings a small town has no use for yet: it reads their name and how many there are (docs/vita/INSIEME.md, 6). */
export const LATE = Object.freeze(['care', 'lodge', 'hall', 'vocation', 'country']);
/** Pure: too far in the future to be worth a line now. */
export const isFar = (t, st) => !st.sandbox && t.year > st.year + FAR;
/** The tools of a drawer; with a city, without those of a part of the game that is off in it. */
export const toolsOf = (g, state) => g.groups.flatMap(k => {
  const l = Object.values(TOOLS).filter(t => t.group === k && !(state && switchedOff(state, BUILDINGS[t.building]))), heads = [...new Set(l.map(headOf))], at = t => (headOf(t) === 'modern' ? 1e3 : heads.indexOf(headOf(t))); // under one heading what was added at different times, the modern ones last
  return l.sort((a, b) => at(a) - at(b));
});
/** What is in hand may be a gesture of «vita» instead of a tool of the catalogue (App.hold): it has no drawer. */
const GESTURE = { id: 'life', name: '', groups: [] };
export const groupOfTool = t => (t.life ? GESTURE : GROUPS.find(g => g.groups.includes(t.group)));
const it = v => new Intl.NumberFormat('it-IT', { useGrouping: 'always' }).format(v);
/** null when available, otherwise the reason in Italian. Grown unlocks and laws are decided by the core. */
export const lockReason = (tool, game) => toolLock(game, tool.id) || (tool.id.startsWith('dispatch_') && game.disasters?.capacity(tool.id.slice(9)) === 0 ? NO_CREW[tool.id.slice(9)] : null);
export const NO_CREW = { police: 'Serve un posto di polizia attivo', fire: 'Serve una caserma dei pompieri attiva', medic: 'Serve un ospedale attivo' };
/** A figure with its sign, minus written as a minus. */
const plus = v => (v > 0 ? '+' : '−') + it(Math.abs(v)), some = (v, a, b) => (v > b ? 'molto' : v > a ? 'abbastanza' : 'poco');
/** How far a health centre can cure: a clinic does the first cures, a hospital all of them. */
export const careOf = b => (b?.service !== 'health' ? null : b.care < 1 ? `di base, ${Math.round(b.care * 100)}%` : 'complete');
/** What the contemporary buildings do, in the unit people would use. */
const DOES = { hours: v => ['Riserva', `${v} ore`], people: v => ['Serve', `${it(v)} persone`], cars: v => ['Serve', `${it(v)} auto`], buses: v => ['Bus', it(v)], compute: v => ['Macchine da affittare', `${it(v)} MW`], parcels: v => ['Pacchi al giorno', it(v)], meals: v => ['Pasti al giorno', it(v)], docks: v => ['Navi attaccate', it(v)], firms: v => ['Imprese', it(v)], co2: v => ['Carbonio tolto', `${it(v)} t l’anno`], flexMW: v => ['Usa avanzi fino a', `${it(v)} MW`] };
/** What a building offers and asks, ready to read. */
export function toolFacts(tool) {
  const b = tool.building && BUILDINGS[tool.building], f = []; if (!b) {
    if (['road', 'highway', 'rail', 'tram', 'wire'].includes(tool.id)) f.push(['Sull’acqua', `costo ×${it(BRIDGE_MULT)}`]); return f;
  }
  f.push(['Area', `${b.w}×${b.h}`]); if (b.upkeep) f.push(['Gestione', `ƒ ${it(b.upkeep)}/anno`]); if (b.power) f.push([b.power > 0 ? (TRAITS[b.id]?.hours ? 'Restituisce' : 'Produce') : 'Consuma', `${it(Math.abs(b.power))} MW`]);
  if (b.water) f.push([b.water > 0 ? 'Fornisce acqua' : 'Usa acqua', it(Math.abs(b.water))]); if (b.radius) f.push(['Raggio', `${b.radius} caselle`]); if (b.reach) f.push(['Arriva a', `${b.reach} caselle`]); if (b.capacity) f.push(['Capienza', it(b.capacity)]); if (b.storage) f.push(['Riserva', it(b.storage)]); if (b.waste) f.push(['Rifiuti', it(b.waste)]);
  const care = careOf(b); if (care) f.push(['Cure', care]); for (const [k, v] of Object.entries(TRAITS[b.id] || {})) if (DOES[k]) f.push(DOES[k](v));
  if (b.jobs) f.push(['Impieghi', it(b.jobs)]); if (b.housing) f.push(['Abitanti', it(b.housing)]); if (b.tourism) f.push(['Turismo', '+' + b.tourism]); if (b.pollution > 0) f.push(['Inquina', some(b.pollution, 12, 30)]); if (b.pollution < 0) f.push(['Pulisce l’aria', some(-b.pollution, 5, 15)]); if (b.landValue) f.push(['Pregio della zona', plus(b.landValue)]); if (b.life) f.push(['Durata', `${b.life} anni`]);
  if (b.terrain) f.push(['Posizione', { coast: 'in riva al mare', sea: 'sul mare, accanto alla riva', hill: 'in alto, tre livelli sopra il mare', ridge: 'in quota' }[b.terrain] || 'pendio con acqua dolce']); return f;
}
const TIP = {
  query: 'Tocca una casella per sapere tutto quello che la riguarda.', sign: 'Scrivi un nome o un appunto sulla mappa. Un testo vuoto lo rimuove.', raise: 'Trascina per sollevare il suolo di un gradino.', lower: 'Trascina per scavare di un gradino.', level: 'Porta tutta l’area alla quota da cui parti.', tree: 'Il bosco depura l’aria e alza il pregio.', water: 'Crea laghetti e ruscelli, utili alle pompe.',
  bulldoze: 'Abbatte edifici, reti e macerie nell’area scelta.', rubble: 'Porta via in un colpo solo tutte le macerie della città.', dezone: 'Toglie la destinazione d’uso senza abbattere le strade.', z_rl: 'Case basse. Rendono meglio in quartieri tranquilli.', z_rh: 'Palazzi. Vogliono acqua, servizi e pregio.', z_cl: 'Botteghe di vicinato.', z_ch: 'Uffici e grandi negozi: cercano traffico e pregio.', z_il: 'Officine con poco fumo.', z_ih: 'Fabbriche: molto lavoro, molto inquinamento.', z_port: 'Lungo la costa: sostiene l’industria.', z_air: 'Area ampia e piana: sostiene commercio e turismo.',
  road: 'Le zone crescono entro tre caselle da una strada.', highway: 'Molto capiente, ma si entra solo dagli svincoli.', ramp: 'Unisce strada e superstrada dove si toccano.', rail: 'Serve stazioni per i passeggeri; scarica le strade.', tram: 'Mezzo pubblico su rotaia, anche in centro.', bike: 'Economica, silenziosa, pulita.', tunnel: 'Attraversa un rilievo da un versante all’altro.', metro: 'Sotterranea: va collegata alle stazioni.', wire: 'Porta corrente dove gli edifici non si toccano.', pipe: 'Sotterranea: porta acqua alle caselle vicine.',
  dispatch_police: 'Tocca il punto da presidiare durante una sommossa.', dispatch_fire: 'Tocca il punto da difendere dalle fiamme.', dispatch_medic: 'Manda i soccorsi su alluvioni, nubi e crolli.',
};
export const toolDesc = t => t.life ? t.tip || '' : (t.building ? BUILDINGS[t.building].desc : TIP[t.id]) || '';
export const costLabel = t => t.life ? t.price || 'Gratis' : t.cost ? `ƒ ${it(t.cost)}` + ({ line: ' a casella', rect: ' a casella', brush: ' a casella' }[t.mode] || (t.id === 'rubble' ? ' a casella' : '')) : t.group === 'honour' ? 'Già pagata' : 'Gratis';
