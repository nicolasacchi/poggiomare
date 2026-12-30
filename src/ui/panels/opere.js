// Two registers of the civic side: the praises a town earns by the way it is run, and the great works that take years to build.
import { h, btn, fmt, money as ƒ, segmented, waiting } from '../dom.js';
import { icon } from '../icons.js';
import { lockReason, toolFacts } from '../catalogue.js';
import { TOOLS, BUILDINGS } from '../../core/catalog.js';
import { GREAT, PACES, greatTotal, phaseType } from '../../core/great.js';
import { QUALITY, LEVEL_NAMES, HONOUR_POP } from '../../core/honours.js';

const TONE = { cassa: 'bad', strada: 'bad', scelta: 'warn', braccia: 'warn', materiali: 'warn', ferma: 'warn', bene: 'ok', finita: 'ok' };

const meter = (v, tone = '') => h('div', { class: 'meter ' + tone, role: 'img', 'aria-label': `${Math.round(v * 100)}%` }, h('i', { style: `width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%` }));
/** What a prize brings and costs, before the choice is made. */
const gives = id => toolFacts(TOOLS['b_' + id]).filter(([k]) => k !== 'Posizione').map(([k, v]) => `${k === 'Pregio della zona' ? 'Pregio' : k} ${v}`.replaceAll(' ', '\u00a0')).join(' · ');
/** Pure: for how long a quality has been kept. The praises come one at a time: one that has waited long enough waits for its turn. */
export const heldWords = (q, ok = q.grade >= 1) => (ok && q.months >= q.need ? 'Meritata: le lodi arrivano una alla volta' : `${ok ? 'Tiene da' : 'Vacilla:'} ${q.months === 1 ? 'un mese' : `${q.months} mesi`} su ${q.need}`);
/** What a stage gives, in a few words. */
export function gains(s) {
  const out = []; if (!s) return ''; if (s.housing) out.push(`${fmt(s.housing)} abitanti`); if (s.jobs) out.push(`${fmt(s.jobs)} posti di lavoro`); if (s.treat) out.push(`acque pulite per ${fmt(s.treat)} persone`); if (s.capacity) out.push(`${fmt(s.capacity)} studenti`);
  if (s.power > 0) out.push(`${s.power} MW`); if (s.water > 0) out.push('una riserva d’acqua'); if (s.docks) out.push(`${s.docks} banchine`); if (s.leisure) out.push('svago'); if (s.tourism >= 20) out.push('visitatori'); if (s.fx?.surge) out.push('riparo dalle mareggiate'); if (s.fx?.slide) out.push('pendii più saldi');
  return out.join(', ');
}
export function opere(app) {
  const W = app.windows, S = () => app.game.state, img = (t, alt) => { let u = null; try { u = app.view?.thumbnail?.(t) || null; } catch (e) { console.warn(e); } return u ? h('img', { src: u, alt, width: 96, height: 96 }) : icon('laurel', 40); };
  const place = id => { app.setTool('b_' + id); W.close('honours'); W.close('works'); };
  W.define('honours', {
    title: 'Lodi al paese', icon: 'laurel', width: 620, live: 'month',
    build(b) {
      const H = S().honours, Q = app.game.sim.honours.report(), put = H.chosen.filter(c => S().unlocked.includes(c.work) && ![...app.game.world.buildings.values()].some(q => q.type === c.work));
      for (const p of H.proposals) b.append(h('section', { class: 'praise' }, h('h3', null, icon('laurel', 24), `${QUALITY[p.quality].name}: ${LEVEL_NAMES[p.level].toLowerCase()}`), h('p', null, `${QUALITY[p.quality].desc} Il paese vuole un’opera che lo ricordi: scegline una.`),
        h('div', { class: 'trio' }, p.options.map(id => h('article', null, img(id, ''), h('b', null, BUILDINGS[id].name), h('small', null, `${BUILDINGS[id].desc} ${BUILDINGS[id].terrain === 'coast' ? 'Va sulla costa.' : ''}`), h('small', { class: 'gives' }, gives(id)), btn('Scegli', async () => { const r = await app.act('choose_honour', { proposal: p.id, work: id }, { cue: 'build' }); if (!r.ok || r.pending) return; app.say(`${BUILDINGS[id].name}: scelta. Ora mettila sulla mappa.`); place(id); }, 'btn-main', { 'data-k': `pick-${p.id}-${id}`, 'aria-label': `Scegli ${BUILDINGS[id].name}` }))))));
      if (put.length) b.append(h('h3', { class: 'sec' }, 'Da mettere sulla mappa'), h('ul', { class: 'rows' }, put.map(c => h('li', null, icon('laurel', 22), h('div', { class: 'grow' }, h('b', null, BUILDINGS[c.work].name), h('small', null, QUALITY[c.quality].name)), btn('Posa', () => place(c.work), '', { 'data-k': 'put-' + c.work, 'aria-label': `Posa ${BUILDINGS[c.work].name}` })))));
      if (S().population < HONOUR_POP) b.append(h('p', { class: 'note' }, `Il paese comincia a contare le sue qualità da ${fmt(HONOUR_POP)} abitanti in su.`));
      else if (!H.proposals.length) b.append(h('p', null, 'Una qualità tenuta abbastanza a lungo merita una lode, e ogni lode porta tre opere fra cui scegliere. Un mese storto ne cancella due buoni.'));
      b.append(h('p', { class: 'q-note' }, `Lodi raccolte: ${H.merits}. Aprono anche la strada alle grandi opere.`), !Q ? waiting() : h('ul', { class: 'rows quality' }, Q.map(q => { const held = q.need ? q.months / q.need : 1, ok = q.grade >= 1; return h('li', null, h('div', { class: 'grow' }, h('b', null, q.name, q.level > 0 && h('span', { class: 'tone-pill good' }, LEVEL_NAMES[q.level])), h('small', null, ok ? q.desc : q.hint)), h('div', { class: 'q-held' }, meter(held, ok ? '' : 't-mid'), h('small', null, q.id === 'rimessa' ? (q.grade ? 'Si sta ricostruendo' : 'Dopo un disastro') : !q.need ? 'Tutte le lodi' : ok || q.months ? heldWords(q, ok) : `Al ${Math.round(Math.min(.99, q.grade) * 100)}% di quanto serve`))); })));
    },
  });
  W.define('works', {
    title: 'Grandi opere', icon: 'terraces', width: 640, live: 'month',
    build(b) {
      const list = app.game.sim.works.list(), s = S(), act = (name, input, cue) => app.act(name, input, { cue }); if (!list) return void b.append(waiting());
      b.append(h('p', null, 'Quattro fasi, molti anni. Ogni mese un cantiere chiede denaro, materiali delle officine e gente senza lavoro. A metà strada decidi che cosa diventerà.'));
      for (const r of list) {
        const G = GREAT[r.id];
        b.append(h('section', { class: 'work' }, img(r.b.type, ''), h('div', { class: 'grow' }, h('h3', null, r.name), h('ol', { class: 'stages', 'aria-label': `${r.done} fasi compiute su 4` }, G.phases.map((p, i) => h('li', { class: i < r.done ? 'done' : i === r.done ? 'now' : '' }, p.name))),
          r.phase ? [h('div', { class: 'site-row' }, meter(r.progress), h('b', null, Math.floor(r.progress * 100) + '%')), h('p', { class: 'tone-' + (TONE[r.key] === 'ok' ? 'good' : TONE[r.key]) }, r.status, r.months ? `, ancora ${r.months} ${r.months === 1 ? 'mese' : 'mesi'} di questo passo` : ''), r.cost > 0 && h('p', { class: 'q-note' }, `Rata del mese ${ƒ(r.cost)}. Materiali fatti in città: ${Math.round(r.local * 100)}%${r.local < 1 ? ', il resto arriva da fuori e costa di più' : ''}.`)] : h('p', { class: 'tone-good' }, `Compiuta. Offre ${gains(BUILDINGS[r.b.type])}.`),
          r.key === 'scelta' && h('fieldset', { class: 'fork' }, h('legend', null, G.question), Object.entries(G.choices).map(([k, c]) => h('div', null, h('b', null, c.name), h('small', null, `${c.desc} Alla fine: ${gains(BUILDINGS[phaseType(r.id, 4, k)])}.`), btn('Decidi così', () => act('choose_work', { building: r.b.id, choice: k }, 'bell'), 'btn-main', { 'data-k': `fork-${r.id}-${k}`, 'aria-label': `Decidi: ${c.name}` })))),
          r.phase && segmented({ label: 'Ritmo del cantiere', value: r.pace, options: PACES.map((p, i) => [i, p.name]), onChange: v => act('set_work_pace', { building: r.b.id, pace: +v }, 'tap') }),
          h('div', { class: 'actions left' }, btn('Mostra', () => app.jump(r.b.x, r.b.y), '', { 'data-k': 'see-' + r.id }), r.spent > 0 && h('small', null, `Spesi finora ${ƒ(r.spent)}`)))));
      }
      const left = Object.entries(GREAT).filter(([id]) => !list.some(r => r.id === id));
      if (left.length) b.append(h('h3', { class: 'sec' }, 'Da aprire'), h('div', { class: 'scen' }, left.map(([id, G]) => {
        const t = TOOLS['b_' + id], shut = !lockReason(t, app.game) ? null : [s.year < G.year && `dal ${G.year}`, s.honours.merits < G.merits && `con ${G.merits} lodi (ne hai ${s.honours.merits})`].filter(Boolean).join(' e ') || 'più avanti';
        return h('article', { class: 'plan' }, img(phaseType(id, 4, 'b'), ''), h('div', { class: 'grow' }, h('h3', null, G.name), h('p', null, G.premise), h('p', { class: 'q-note' }, `${G.site} Occupa ${G.size[0]}×${G.size[1]} caselle. Primo scavo ${ƒ(t.cost)}, in tutto circa ${ƒ(greatTotal(G))} in ${Math.round(G.phases.reduce((a, p) => a + p.months, 0) / 12)} anni o più.`), shut ? h('p', { class: 'note' }, `Si apre ${shut}.`) : btn('Apri il cantiere', () => place(id), 'btn-main', { 'data-k': 'dig-' + id, 'aria-label': `Apri il cantiere: ${G.name}` })));
      })));
    },
  });
}
