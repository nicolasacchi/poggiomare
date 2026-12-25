// Saves of the first edition (version 1) become saves of the second: same town, same map, new names. Runs on parsed, still untrusted data, before validation.
import { BUILDINGS } from './catalog.js';
import { INDUSTRY_SECTORS, TAX_BITE, MAX_TAX } from './constants.js';

const SECTOR = { agroalimentare: 'conserve', tessile: 'telai', siderurgia: 'fonderie', chimica: 'saponi', meccanica: 'officine', elettronica: 'strumenti', cantieristica: 'cantieri', media: 'strumenti', biotecnologie: 'alghe', turismo: 'conserve', logistica: 'officine' };
const ORDINANCE = {
  speed_limit: 'passo_uomo', carpool: 'orari_sfalsati', free_transit: 'biglietto_unico', parking: 'merci_alba', sales_tax: 'canone_banchi', income_tax: 'case_vuote', lottery: 'affissioni', tourist_tax: 'diritto_approdo',
  night_watch: 'portinaie', youth: 'bottega_scuola', smoke_det: 'cisterne', volunteer_fire: 'secchi_campane', seismic: 'tiranti', no_smoking: 'mense', free_clinics: 'infermiere', reading: 'libri_barca', evening_school: 'banchi_sera',
  clean_air: 'camini', recycling: 'vuoto_rendere', water_meter: 'acqua_piovana', insulation: 'persiane', tourism_ad: 'cartoline', business_ad: 'sportello', festival: 'festa_lampare',
};
// type now, footprint kept as it was; `homes` keeps every resident of the old habitats
const BUILDING = {
  r_villa: ['hw_belvedere'], r_town: ['hw_loggia'], r_statue: ['p_plaza'], r_obs: ['hw_voci'], r_light: ['hw_vasche'], r_research: ['hw_officina'],
  h_terrace: ['gw_gradoni_4b', 15000], h_coral: ['gw_gradoni_4a', 25000], h_sail: ['gw_saline_4a', 40000], h_seed: ['gw_laguna_4b', 65000],
};
// Plants and waterworks of the first edition were bigger or stronger: a town built on them must not go dark, so they keep their old yield (old / new).
const YIELD = { pp_coal: 200 / 135, pp_oil: 5, pp_hydro: 20 / 14, pp_solar: 50 / 33, pp_tidal: 90 / 76, pp_geo: 160 / 84, pp_fusion: 2500 / 1800, g_incin: 40 / 34, w_pump: 30 / 26, w_desal: 180 / 125 };
const DISASTER = { crab: null, plane: null, meteor: null };
const STORY = { chele: 'meduse' };
const METRIC = { habitats: 'greatWorks' };
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const rate = v => (Number.isFinite(v) ? Math.min(MAX_TAX, Math.round(v / TAX_BITE * 10) / 10) : undefined);

export function migrate(save) {
  if (save.version !== 1) return save;
  const out = { ...save, version: 2, migrated: 1 }, world = obj(save.world), s = obj(save.state); let works = 0; const unlocked = new Set();
  if (world && Array.isArray(world.buildings)) out.world = { ...world, buildings: world.buildings.map(b => {
    if (!obj(b)) return b; const m = Object.hasOwn(BUILDING, b.type) ? BUILDING[b.type] : null, r = m ? { ...b, type: m[0] } : { ...b };
    if (m?.[1]) { r.homes = m[1]; r.pace = 2; works++; }
    if (Object.hasOwn(YIELD, b.type)) r.legacy = Math.round(YIELD[b.type] * 1000) / 1000;
    if (typeof r.sector === 'string' && Object.hasOwn(SECTOR, r.sector)) r.sector = SECTOR[r.sector];
    return r;
  }) };
  if (!s) return out;
  if (obj(save.meta)) out.meta = { ...save.meta, scenario: STORY[save.meta.scenario] || save.meta.scenario };
  const n = out.state = { ...s };
  const t = obj(s.taxes);
  if (t) n.taxes = { ...t, R: rate(t.R), C: rate(t.C), I: rate(t.I), industries: merge(obj(t.industries), (a, b) => (a + b) / 2, rate) };
  const ind = obj(s.industries);
  if (ind) { n.industries = {}; for (const [k, v] of Object.entries(ind)) { const q = SECTOR[k], o = obj(v); if (!Object.hasOwn(SECTOR, k) || !o) continue; const r = n.industries[q]; if (r) r.size = (r.size || 0) + (o.size || 0); else n.industries[q] = { ...o, tax: rate(o.tax) }; } for (const k in n.industries) if (n.taxes?.industries?.[k] !== undefined) n.industries[k].tax = n.taxes.industries[k]; }
  const ord = obj(s.ordinances); if (ord) { n.ordinances = {}; for (const k in ord) if (Object.hasOwn(ORDINANCE, k)) n.ordinances[ORDINANCE[k]] = n.ordinances[ORDINANCE[k]] || !!ord[k]; }
  if (Array.isArray(s.unlocked)) for (const u of s.unlocked) { const id = typeof u === 'string' ? u : u?.id, m = Object.hasOwn(BUILDING, id) ? BUILDING[id] : null; if (m && !m[1] && BUILDINGS[m[0]]?.honour) unlocked.add(m[0]); if (m?.[1]) works = Math.max(works, 1); }
  n.unlocked = [...unlocked];
  n.honours = { held: {}, level: {}, merits: Math.max(unlocked.size, works ? 4 : 0), proposals: [], chosen: [...unlocked].map(work => ({ work, quality: null, level: 1, day: 0 })), seq: 0, scar: null, lastScar: null, lastPraise: null };
  if (Array.isArray(s.disasters)) n.disasters = s.disasters.filter(d => !obj(d) || !Object.hasOwn(DISASTER, d.type));
  if (Array.isArray(s.offers)) n.offers = s.offers.filter(o => o?.kind !== 'research');
  const sc = obj(s.scenario); if (sc && Array.isArray(sc.goals)) n.scenario = { ...sc, id: STORY[sc.id] || sc.id, goals: sc.goals.map(g => (obj(g) && Object.hasOwn(METRIC, g.metric) ? { ...g, metric: METRIC[g.metric], label: 'Grandi opere compiute: almeno 1', value: 1, target: 1 } : g)) };
  const sim = obj(save.sim), keep = obj(sim?.keep);
  if (keep) out.sim = { ...sim, keep: { ...keep, quota: remap(keep.quota), cycles: remap(keep.cycles), marketRef: remap(keep.marketRef), boosts: Array.isArray(keep.boosts) ? keep.boosts.map(b => (obj(b) ? { ...b, sector: SECTOR[b.sector] || 'conserve' } : b)) : keep.boosts } };
  return out;
}
function merge(o, join, map) { const r = {}; for (const k in o || {}) if (Object.hasOwn(SECTOR, k)) { const q = SECTOR[k], v = map(o[k]); if (v !== undefined) r[q] = q in r ? Math.round(join(r[q], v) * 10) / 10 : v; } return r; }
/** Figures per sector; the template of the new game fills what is missing. */
function remap(o) { if (!obj(o)) return o; const r = {}; for (const k in o) { if (Object.hasOwn(SECTOR, k)) r[SECTOR[k]] ??= o[k]; else if (INDUSTRY_SECTORS.includes(k)) r[k] = o[k]; } return r; }
