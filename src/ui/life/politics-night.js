// B - Elezioni: the evening of the vote. The areas close one after another over the map of the city by night, with the votes that were really cast (state.politics.night); then who has won speaks, and what changes is said.
import { share as partOf } from '../../core/sim/util.js';
import { h, btn, fmt } from '../dom.js';
import { icon } from '../icons.js';
import { paintMap, mapFrame } from '../mapdraw.js';
import { ISSUES } from '../../core/sim/approval.js';
import { choiceText } from '../../core/life/politics-choices.js';
import { promiseText } from '../../core/life/politics-measures.js';
import { LEAVING, triumph } from '../../core/life/politics-words.js';
import { officeOf } from '../../core/life/politics.js';
import { face } from './politics-faces.js';
import { INKS, initials } from './politics-parts.js';
import { called } from '../mayor.js';

const sum = l => l.reduce((a, b) => a + b, 0);
/** Pure: in which order the areas close. The numbers are the true ones; only the order is chosen, so that the result stays open as long as it can: each time the one that leaves the winner with the least advantage. */
export function script(night) {
  const left = night.areas.map((_, k) => k), run = night.runners.map(() => 0), out = [], W = night.won; while (left.length) { let best = 0, bv = Infinity; left.forEach((a, k) => { const v = night.areas[a].votes, t = run.map((x, i) => x + v[i]), lead = Math.abs(t[W] - Math.max(...t.filter((_, i) => i !== W), 0)); if (lead < bv - 1e-9) { bv = lead; best = k; } }); const a = left.splice(best, 1)[0]; night.areas[a].votes.forEach((v, i) => { run[i] += v; }); out.push({ area: a, run: [...run], total: sum(run) }); } return out;
}
/** Pure: the reasons heard most where the winner (or whoever governed, if he lost) went badly, by votes. */
export function reasons(night, k) { const w = {}; for (const a of night.areas) { const all = sum(a.votes); if (!all) continue; const against = 1 - a.votes[k] / all; (a.why || []).slice(0, 3).forEach((id, i) => { w[id] = (w[id] || 0) + all * against / (i + 1); }); } return Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => ISSUES[id] || id); }
/** Pure: how each area is told when it closes. */
export function areaLine(a, names) { const all = sum(a.votes), k = a.votes.indexOf(Math.max(...a.votes)), p = all ? Math.round(a.votes[k] / all * 100) : 0, second = Math.max(0, ...a.votes.filter((_, i) => i !== k)), near = all && (a.votes[k] - second) / all < 0.05; return { k, p, near, text: `${a.name}: ${near ? 'per un soffio ' : ''}${names[k]}, ${p}%` }; }

/** The town seen from above, cut around the homes. Gives { el, at(x, y) } with places in hundredths. */
function plan(app, night) {
  const w = app.game.world; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const see = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }; for (const b of w.buildings.values()) if (b.people > 0) see(b.x, b.y); for (const a of night.areas) if (a.at) see(a.at.x, a.at.y);
  const side = Math.max(24, x1 - x0, y1 - y0) + 8, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = cx - side / 2, Y = cy - side / 2, f = mapFrame(w), px = Math.min(2048, f.side * 4), all = h('canvas', { width: px, height: px }), el = h('canvas', { width: 640, height: 640, 'aria-hidden': 'true' }), z = px / f.side, c = el.getContext('2d');
  paintMap(all, w, { px }); c.fillStyle = '#7fa6b4'; c.fillRect(0, 0, 640, 640); c.imageSmoothingEnabled = z * side < 640; c.drawImage(all, (X - w.x0 + f.dx) * z, (Y - w.y0 + f.dy) * z, side * z, side * z, 0, 0, 640, 640);
  c.fillStyle = 'rgba(12,28,52,.62)'; c.globalCompositeOperation = 'multiply'; c.fillRect(0, 0, 640, 640); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(14,30,58,.42)'; c.fillRect(0, 0, 640, 640); c.fillStyle = '#ffd98a'; for (const b of w.buildings.values()) if (b.people > 0) { const k = 640 / side; c.globalAlpha = 0.35 + 0.5 * ((b.id * 37 % 100) / 100); c.fillRect((b.x + b.w / 2 - X) * k - 1.5, (b.y + b.h / 2 - Y) * k - 1.5, 3, 3); } c.globalAlpha = 1; // a window lit in every house
  return { el, at: (x, y) => [Math.max(5, Math.min(95, (x + 0.5 - X) / side * 100)), Math.max(5, Math.min(95, (y + 0.5 - Y) / side * 100))] };
}
export function evening(app, { replay = false } = {}) {
  const n = app.game?.state.politics?.night, W = app.windows; if (!n?.areas.length) return; const names = n.runners.map(r => r.name), marks = initials(names), steps = script(n), calm = app.settings.reducedMotion || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, now = Math.max(0, n.runners.findIndex(r => r.now)), held = n.won === now; let timer = null, k = calm ? steps.length : 0;
  /** Alone in the city, the days wait for the end of the evening. */
  const pace0 = !replay && !app.visiting && app.governs && app.speed && (app.game.people?.here?.length || 0) <= 1 ? app.speed : 0; if (pace0) app.setSpeed(0); const stop = () => { clearTimeout(timer); timer = null; }, leave = () => { stop(); if (pace0 && app.game && !app.speed) app.setSpeed(pace0); };
  W.show('election', null, {
    title: replay ? 'La sera del voto' : 'Sera del voto', icon: 'politics_vote', modal: true, sticky: true, width: 900, cls: 'pv-evening', onClose: leave,
    build(b, _, w) {
      const P = plan(app, n), lamps = n.areas.map((a, i) => { const [x, y] = a.at ? P.at(a.at.x, a.at.y) : [50, 50]; return h('span', { class: 'nv-lamp', style: { left: x + '%', top: y + '%' }, 'aria-hidden': 'true' }); }), told = h('p', { class: 'nv-now', role: 'status' }, 'Le urne sono chiuse. Si comincia a contare.');
      const rows = names.map((t, i) => { const bar = h('i', { style: { background: INKS[i % INKS.length], width: '0%' } }), pct = h('b', null, '0%'), votes = h('small', null, '0 voti'); return { el: h('li', null, face(n.runners[i], 0, 52), h('div', { class: 'grow' }, h('div', { class: 'nv-name' }, h('span', null, called(t, true), n.runners[i].now ? h('small', null, ' governa') : null), pct), h('div', { class: 'pv-bar' }, bar), votes)), bar, pct, votes }; });
      const list = h('ol', { class: 'nv-areas', 'aria-label': 'Zone scrutinate' }), end = h('div', { class: 'nv-end', hidden: true }), skip = btn('Vai al risultato', () => { stop(); k = steps.length; paint(true); }, '', { 'data-k': 'skip' }), foot = h('div', { class: 'actions sticky' }, skip);
      const paint = done => {
        const s = steps[Math.min(k, steps.length) - 1]; if (!s) return; for (let q = list.children.length; q < Math.min(k, steps.length); q++) { const a = steps[q].area, l = areaLine(n.areas[a], names.map(t => called(t))); lamps[a].style.setProperty('--ink-of', INKS[l.k % INKS.length]); lamps[a].textContent = marks[l.k]; lamps[a].classList.add('on'); list.append(h('li', null, h('span', { class: 'pv-seal', style: { '--ink-of': INKS[l.k % INKS.length] }, 'aria-hidden': 'true' }, marks[l.k]), h('span', null, l.text))); told.textContent = `${n.areas[a].name} ha finito${l.near ? ', per un soffio' : ''}: ${names[l.k]} ${l.p}%. ${q ? `${q + 1} zone` : 'Una zona'} su ${steps.length}.`; } list.scrollTop = list.scrollHeight;
        rows.forEach((r, i) => { const p = s.total ? s.run[i] / s.total * 100 : 0; r.bar.style.width = p + '%'; r.pct.textContent = `${p.toFixed(1).replace('.', ',')}%`; r.votes.textContent = s.run[i] === 1 ? '1 voto' : `${fmt(s.run[i])} voti`; r.el.classList.toggle('is-first', s.run[i] === Math.max(...s.run)); }); if (k >= steps.length) finish(done);
      };
      const finish = () => {
        if (!end.hidden) return; const s = steps.at(-1), win = n.runners[n.won], share = s.total ? s.run[n.won] / s.total * 100 : 100, st = app.game.state, last = st.politics.past?.at(-1), office = officeOf(st), me = office && !office.rival && office.id === app.game.you?.id, rival = last?.rival, why = reasons(n, held ? n.won : now), tied = !held ? (win.plan || []) : [], P2 = n.promises || [], p = Math.round(share); skip.remove(); told.textContent = `Scrutinio finito. Ha votato ${partOf(n.turnout ?? 0)} della città.`;
        const head = held ? `${called(win.name, true)} resta al governo` : `Vince ${called(win.name)}`, speech = held ? (share > 60 ? 'In piazza si balla fino a tardi. Domattina, alle otto, si riapre il municipio come sempre.' : share > 50 ? 'Più della metà vi ha detto di andare avanti. L’altra metà vi guarda.' : 'Avanti, ma con meno voti di quelli contrari: i rivali se li sono divisi. È un avviso.') : rival ? triumph(win, share) : win.program ? 'Conteggio verificato. Da questo momento amministro io, dentro il programma votato.' : 'Grazie. Da domani conti, tetti e proposte passano da qui.';
        end.append(...[h('div', { class: 'nv-win' }, face(win, 1, 96), h('div', { class: 'grow' }, h('h3', null, head), h('p', { class: 'nv-share' }, `${String(p)} voti su cento`), h('blockquote', { class: 'pv-quote' }, speech))),
          !held && rival && h('p', { class: 'note' }, LEAVING), !held && me && h('p', { class: 'note ok' }, 'Adesso governi tu: conti, tetti e proposte passano da te.'),
          tied.length > 0 && h('div', null, h('h4', null, 'Che cosa cambia da stasera'), h('ul', { class: 'nv-list' }, tied.map(c => h('li', null, icon('lock', 19), choiceText({ op: 'is', ...c }))))), why.length > 0 && h('div', null, h('h4', null, held ? 'Chi ha votato contro parlava di' : 'Perché è andata così'), h('p', null, why.map((t, i) => (i ? t.toLowerCase() : t)).join(', ') + '.')),
          P2.length > 0 && h('div', null, h('h4', null, 'Le promesse'), h('ul', { class: 'nv-list' }, P2.map(q => h('li', null, icon(q.state === 'kept' ? 'check' : 'close', 19), `${promiseText(q)}: ${{ kept: 'mantenuta', broken: 'non mantenuta', dropped: 'ritirata' }[q.state]}`))))].filter(Boolean));
        end.hidden = false; w.el.classList.add('is-over'); const ok = btn('Va bene', () => W.close('election'), 'btn-main', { 'data-k': 'ok' }); foot.append(btn('Apri vita politica', () => { W.close('election', false); W.show('politics', { tab: 'vote' }); }, '', { 'data-k': 'more' }), ok); if (w.el.contains(document.activeElement)) ok.focus({ preventScroll: true }); if (!calm || !replay) app.audio.ballot?.(held ? 'held' : 'won'); requestAnimationFrame(() => { if (!calm) end.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
      };
      b.append(h('div', { class: 'nv' }, h('div', { class: 'nv-map' }, P.el, lamps), h('div', { class: 'nv-side' }, told, h('ul', { class: 'nv-run' }, rows.map(r => r.el)), list)), end, foot);
      const pace = Math.max(260, Math.min(1500, 13000 / steps.length)), next = () => { k++; if (k <= steps.length) { app.audio.ballot?.('area'); paint(); } if (k < steps.length) timer = setTimeout(next, pace); }; if (k >= steps.length) paint(true); else timer = setTimeout(next, 1100);
    },
  });
}
