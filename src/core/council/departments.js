// Who takes care of what in a shared city (docs/COMUNE.md, 2.5). Only data and pure functions: the gate of the server, the page and the programs read this one table.
// tests/council-table.test.js compares it with the real catalogue: a new tool, ordinance, fund, budget line, offer or command that belongs to nobody makes it fail.
import { NET, UNDER } from '../constants.js';
import { planCommand } from '../commands.js';
import { ruleOf } from '../life/index.js';

const words = t => t.trim().split(/\s+/);
/** tools: buildings carry b_, as in the catalogue. laws: ordinances. funds: keys of set_funding. deals: goods of contracts. lines: rows of the budget it answers for. first: data maps to open with. says: told to who asks for something of theirs. */
export const DEPARTMENTS = {
  piano: { name: 'Urbanistica', icon: 'house', col: '#9c4327', motto: 'Dove si abita, dove si lavora, che cosa resta libero.', says: 'Zone e terreno li decide Urbanistica.',
    tools: words(`z_rl z_rh z_cl z_ch z_il z_ih z_port z_air dezone raise lower level b_m_startup b_m_vertical b_v_istituto b_v_fondo b_v_pista b_v_calcolo b_v_scalo b_v_cucina b_v_polo b_v_teatri b_v_palazzo b_v_prove`)b_h_court b_h_block b_h_tower b_c_market`)b_k_press`),
    laws: words(`sportello affitto_calmo chiavi_residenti case_comune casa_ufficio`), funds: [], offers: words(`employer nightshift`), deals: [], lines: ['districts', 'heritage', 'country'], first: ['zones', 'growth', 'value', 'rent'] },
  strade: { name: 'Trasporti', icon: 'road', col: '#5a4a6e', motto: 'Tutti arrivano al lavoro, e i pacchi a casa.', says: 'Le strade le traccia Trasporti.',
    tools: words(`road highway ramp rail tram bike tunnel metro b_t_bus b_t_rail b_t_metro b_t_junction b_t_ferry b_m_charge b_m_ebus b_m_mobility b_m_shore b_m_logistics b_m_locker b_m_droneport b_e_yard b_e_silo`),
    laws: words(`passo_uomo orari_sfalsati biglietto_unico merci_alba aria_quieta bonus_spina ricarica_notte consegne_piedi navette_sole`), funds: ['transport'], offers: [], deals: [], lines: ['transport', 'lines', 'wear'], first: ['traffic', 'transit', 'charge'] },
  energia: { name: 'Energia e reti', icon: 'bolt', col: '#946200', motto: 'Luce la sera, fibra la mattina.', says: 'Corrente e fibra le porta Energia e reti.',
    tools: words(`wire b_pp_coal b_pp_oil b_pp_gas b_pp_hydro b_pp_wind b_pp_solar b_pp_nuclear b_pp_tidal b_pp_geo b_pp_wave b_pp_fusion b_pp_deep b_pp_offshore b_pp_smr b_m_battery b_m_heat b_m_hydrogen b_m_capture b_m_exchange b_m_mast b_m_datacenter b_m_datasea b_m_control`),
    laws: words(`persiane tetti_vivi tetti_lucenti addio_caldaie conto_carbonio calore_reso scudo_rete`), funds: [], offers: [], deals: ['power'], lines: ['energy', 'rebuild', 'modern'], first: ['power', 'fibre', 'mobile'] },
  acqua: { name: 'Acqua e rifiuti', icon: 'drop', col: '#1d5f8f', motto: 'Quello che entra dai tubi e quello che esce dai portoni.', says: 'Tubi e rifiuti li segue Acqua e rifiuti.',
    tools: words(`pipe b_w_pump b_w_tower b_w_treat b_w_desal b_w_fog b_g_landfill b_g_recycle b_g_incin b_g_reuse b_e_basin`),
    laws: words(`vuoto_rendere acqua_piovana`), funds: [], offers: [], deals: ['water', 'waste'], lines: ['water', 'waste'], first: ['water', 'waste'] },
  servizi: { name: 'Servizi e soccorso', icon: 'columns', col: '#8a3560', motto: 'Un banco, un medico e qualcuno che arriva quando suona la campana.', says: 'Scuole, cure e soccorsi li decide Servizi e soccorso.',
    tools: words(`b_s_hospital b_s_clinic b_s_school b_s_college b_s_library b_s_museum b_s_police b_s_prison b_s_fire b_f_hall b_f_shelter b_s_nursery b_s_elders b_s_daycentre b_s_hostel b_s_desk b_s_cemetery b_c_meeting dispatch_police dispatch_fire dispatch_medic rubble`),
    laws: words(`mense infermiere libri_barca banchi_sera bottega_scuola nonni_vicini portinaie cisterne secchi_campane tiranti`), funds: ['health', 'school', 'college', 'culture', 'police', 'fire'], offers: words(`elders memory warehouse eyes`), deals: [],
    lines: ['health', 'school', 'college', 'culture', 'police', 'fire', 'times', 'margins'], first: ['health', 'education', 'crime', 'fire'] },
  verde: { name: 'Verde, mare e svago', icon: 'leaf', col: '#4b6e1c', motto: 'Aria da respirare e un posto dove andare la domenica.', says: 'Alberi, spiagge e svago li cura Verde, mare e svago.',
    tools: words(`tree water b_p_garden b_p_plaza b_p_big b_p_zoo b_p_arena b_p_marina b_p_beach b_k_landing b_k_pitch b_k_fair b_k_pavilion`),
    laws: words(`camini notte_stellata viali_ombra fermo_pesca cartoline festa_lampare`), funds: ['parks'], offers: words(`park film regatta shore forest`), deals: [], lines: ['parks', 'civic'], first: ['pollution', 'heat', 'value'] },
  sindaco: { name: 'Sindaco e conti', icon: 'laurel', col: '#a2561a', motto: 'Ascolta tutti, poi firma.', says: 'I conti e le grandi scelte spettano al sindaco.',
    tools: words(`b_hw_scalinata b_hw_vasche b_hw_loggia b_hw_teatro b_hw_orto b_hw_voci b_hw_soccorso b_hw_belvedere b_hw_cassa b_hw_vivaio b_hw_ruota b_hw_officina b_gw_gradoni b_gw_laguna b_gw_saline b_gw_deriva b_c_hall b_c_law`),
    laws: words(`canone_banchi case_vuote diritto_approdo affissioni`), funds: [], offers: words(`gulf rescue rebate`), deals: [], lines: ['works', 'admin', 'living', 'loans', 'penalties', 'deals', 'ordinances', 'legality', 'vocation'], first: ['value'] },
};
export const DEPT_IDS = Object.keys(DEPARTMENTS);
/** Everybody's: a look, a sign with an author, and the pickaxe, which answers to the owner of what it hits. */
export const COMMON_TOOLS = ['query', 'sign', 'bulldoze'];
/** Rows of the budget that belong to whoever ordered the work. */
export const AUTHOR_LINES = ['construction'];

/**
 * Every command of the registry. A department: only that one. 'tool', 'jobs', 'fund', 'law', 'offer', 'goods', 'deal', 'contract': it depends on what is asked. 'all': whoever has a seat.
 * The commands of districts, old town, lines and politics carry their rule beside them (src/core/life, docs/VITA.md 1.6), and three rules more: 'office', whoever governs now; 'owner'; 'person', any member.
 * 'own': works on the steps of the caller. 'clock': the rule of time. 'mayor': the mayor, whatever the seats. 'gone': not a command of a city that lives on the server.
 */
export const COMMANDS = {
  ...Object.fromEntries(words(`help guide status problems map sites tile building buildings finances demand people council neighbours offers honours works scenario modern who news history events changes catalog proposals region note preview`).map(k => [k, 'all'])),
  build: 'tool', batch: 'jobs', undo: 'own', dispatch: 'servizi', advance: 'clock', speed: 'mayor', land: 'mayor', set_tax: 'sindaco', set_funding: 'fund', set_ordinance: 'law', take_loan: 'sindaco', repay_loan: 'sindaco',
  answer_offer: 'offer', sign_deal: 'goods', cancel_deal: 'deal', choose_honour: 'sindaco', choose_work: 'sindaco', set_work_pace: 'sindaco', trigger_disaster: 'sindaco', set_option: 'sindaco',
  region_offer: 'goods', region_answer: 'contract', region_give: 'sindaco', region_aid: 'servizi', region_work: 'sindaco', region_say: 'sindaco',
  ...Object.fromEntries(words(`new_game start_scenario save load saves`).map(k => [k, 'gone'])),
};

const index = key => { const m = new Map(); for (const id of DEPT_IDS) for (const v of DEPARTMENTS[id][key]) m.set(v, id); return m; };
const BY = Object.fromEntries(['tools', 'laws', 'funds', 'offers', 'deals', 'lines'].map(k => [k, index(k)])), from = k => v => BY[k].get(v) || null;
export const deptOfTool = from('tools'), deptOfLaw = from('laws'), deptOfFund = from('funds'), deptOfGoods = from('deals'), deptOfLine = from('lines');
/** A petition for a building goes to who builds it, a contract to who handles the goods. */
export const deptOfOffer = o => (o.kind === 'deal' ? deptOfGoods(o.data?.kind) : o.kind === 'service' ? deptOfTool('b_' + o.data?.type) : BY.offers.get(o.kind) || null);
/** What has grown by itself on zoned land belongs to who zones; a building nobody knows, to the mayor. */
export const deptOfBuilding = type => (/^[RCI][LH]_\d$/.test(type) || type.startsWith('z_') ? 'piano' : deptOfTool('b_' + type) || deptOfTool('b_' + type.replace(/_[1-4][ab]?$/, '')) || 'sindaco');

const WAYS = NET.ROAD | NET.RAIL | NET.HIGHWAY | NET.TRAM | NET.BIKE | NET.RAMP;
/** What a plan takes away, whatever the tool: { depts: { department: tiles }, zoned: tiles of empty zoned land }. Woods and rubble are nobody's; a wire under a new building is not lost, the building carries the current. */
export function taken(game, plan) {
  const w = game.world, out = { depts: {}, zoned: 0 }, d = plan.draft, add = (k, n = 1) => { out.depts[k] = (out.depts[k] || 0) + n; }; if (!d) return out; const { net, under, zone, bld } = d.cells;
  for (const b of d.removed.values()) add(deptOfBuilding(b.type), b.w * b.h);
  if (net) for (const [i, v] of net) { const lost = w.net[i] & ~v; if (lost & WAYS) add('strade'); if (lost & NET.WIRE && !bld?.get(i)) add('energia'); }
  if (under) for (const [i, v] of under) { const lost = w.under[i] & ~v; if (lost & UNDER.PIPE) add('acqua'); if (lost & UNDER.METRO) add('strade'); }
  if (zone) for (const [i, v] of zone) if (w.zone[i] && v !== w.zone[i] && !w.bld[i]) out.zoned++;
  return out;
}

/** Every tile a plan changes or stands on, whatever the tool: what is drawn, what is moved, what goes and what comes. A corner that moves shapes the four tiles around it. */
export function touched(game, plan) {
  const w = game.world, n = w.size, out = new Set(), d = plan.draft, foot = b => { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) out.add(y * n + x); };
  if (d) { for (const k in d.cells) for (const i of d.cells[k].keys()) out.add(i); if (d.ground) for (const c of d.ground.keys()) { const x = c % (n + 1), y = (c / (n + 1)) | 0; for (const [a, b] of [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]]) if (w.inb(a, b)) out.add(b * n + a); } for (const b of d.removed.values()) foot(b); for (const b of d.added) foot(b); }
  for (const t of plan.tiles) if (w.inb(t.x, t.y)) out.add(t.y * n + t.x); const a = plan.action; if (a && w.inb(a.x, a.y)) out.add(a.y * n + a.x); return out;
}

/**
 * Which departments a command is about: { own, depts, zoned, error }. own: the department of the command itself, null for the tools of everybody; depts: whose things it takes away; error: the reason of the game when it cannot be done.
 * For the commands of src/core/life also: tiles, the places it touches (null: not known, or not tied to the ground), areas, the districts it is about; wider, the districts it may enlarge.
 * place: input in the places of the frame (names.js). region: { goods } read in the contract of the gulf, never in the message. Returns null when nobody is competent: that is always a refusal.
 */
export function concerns(game, name, place, region) {
  const rule = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null, s = game.state, one = own => (own ? { own, depts: {}, zoned: 0 } : null), life = rule ? null : ruleOf(name);
  if (life) { const d = typeof life.dept === 'function' ? life.dept(game, place) : life.dept; if (!d || Array.isArray(d) && !d.length) return null; if (Array.isArray(d)) return { own: d[0], all: new Set(d), depts: {}, zoned: 0, tiles: null, areas: null, wider: null }; /* several fields of several departments in one command: all of them, as for the jobs of a batch */ return { own: Object.hasOwn(DEPARTMENTS, d) ? d : null, who: Object.hasOwn(DEPARTMENTS, d) ? undefined : d, depts: {}, zoned: 0, tiles: life.tiles?.(game, place) ?? null, areas: life.areas?.(game, place) ?? null, wider: life.wider?.(game, place) ?? null }; }
  if (!rule || rule === 'gone') return null; if (Object.hasOwn(DEPARTMENTS, rule)) return one(rule);
  switch (rule) {
    case 'tool': { const own = deptOfTool(place.tool); if (!own && !COMMON_TOOLS.includes(place.tool)) return null; const p = planCommand(game, place); return p.ok ? { own, ...taken(game, p), plan: p } : { own, depts: {}, zoned: 0, plan: p, error: p.error }; }
    case 'jobs': { const out = { own: null, all: new Set(), depts: {}, zoned: 0 }; for (const j of place.jobs) { const c = concerns(game, 'build', j); if (!c) return null; if (c.own) { out.own ??= c.own; out.all.add(c.own); } for (const d in c.depts) out.depts[d] = (out.depts[d] || 0) + c.depts[d]; out.zoned += c.zoned; } return out; }
    case 'fund': return one(deptOfFund(place.department)); case 'law': return one(deptOfLaw(place.id)); case 'goods': return one(deptOfGoods(place.kind || place.goods));
    case 'offer': { const o = s.offers.find(q => q.id === place.id); return o ? one(deptOfOffer(o)) : { own: null, depts: {}, zoned: 0, error: 'La proposta non è più valida.' }; }
    case 'deal': { const d = s.neighbors[place.side]?.deals[place.index]; return d ? one(deptOfGoods(d.kind)) : { own: null, depts: {}, zoned: 0, error: 'Questo contratto non c’è più.' }; }
    case 'contract': return region?.goods ? one(deptOfGoods(region.goods)) : { own: null, depts: {}, zoned: 0, error: 'Questo contratto non c’è più.' };
    default: return { own: null, depts: {}, zoned: 0 };
  }
}

/** Who holds what when there are fewer people than departments. The mayor always keeps something that builds. */
export const TABLES = {
  1: [DEPT_IDS],
  2: [['sindaco', 'piano', 'servizi', 'verde'], ['strade', 'energia', 'acqua']],
  3: [['sindaco', 'servizi'], ['piano', 'verde'], ['strade', 'energia', 'acqua']],
  4: [['sindaco', 'servizi'], ['piano', 'verde'], ['strade'], ['energia', 'acqua']],
  5: [['sindaco', 'servizi'], ['piano'], ['strade'], ['energia', 'acqua'], ['verde']],
  6: [['sindaco', 'servizi'], ['piano'], ['strade'], ['energia'], ['acqua'], ['verde']],
};
/** people: ids, the mayor first. { department: id } */
export function suggest(people) { const t = TABLES[Math.min(6, Math.max(1, people.length))], out = {}; t.forEach((seats, k) => { for (const d of seats) out[d] = people[k]; }); return Object.fromEntries(DEPT_IDS.map(d => [d, out[d]])); }
