// B - Sfida del mese, seen from outside: the entry of the title page, the reminder in the city, what is said when it ends. The two sheets are in challenge.js, fetched when one is opened.
import { fmt, isPhone } from '../dom.js';
import { part } from '../late.js';
import { told, view } from '../../core/life/challenge-view.js';

const OLDEST = '2026-12';
export const cap = t => t[0].toUpperCase() + t.slice(1), points = n => `${fmt(n)} ${n === 1 ? 'punto' : 'punti'}`;
/** Pure: the challenge in a pin. «0%, obiettivo 11%» read like a road just begun, when it was crime, at most, and not yet measured. measured: a month has been counted. */
export function pinWords(v, measured, phone) {
  if (v.done) return `Sfida finita: ${points(v.score)}`; const g = v.goal, aim = `${g.op === '<=' ? 'al massimo' : 'almeno'} ${g.target}`, short = !measured ? aim : g.reached && v.too_few ? `${g.shown}, ma servono ${fmt(g.need)} abitanti` : `oggi ${g.shown}, ${aim}`;
  return phone ? short[0].toUpperCase() + short.slice(1) : `Sfida: ${short}. ${points(v.score)}, ${v.left}`;
}
/** The month on the calendar of the world, as the server counts it. */
export const monthNow = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
/** Pure: whole days left in a month, 0 once it is over. */
export const daysLeft = (month, now = Date.now()) => Math.max(0, Math.ceil((Date.UTC(+month.slice(0, 4), +month.slice(5), 1) - now) / 864e5));
/** Pure: the months that can still be played, this one first. */
export function monthsBack(now, most = 24) { const l = []; let y = +now.slice(0, 4), m = +now.slice(5); while (l.length < most) { const t = `${y}-${String(m).padStart(2, '0')}`; if (l.length && t < OLDEST) break; l.push(t); if (!--m) { m = 12; y--; } } return l; }

export function install(app) {
  const W = app.windows, S = () => app.game?.state, srv = app.server; let ended = null;
  const desk = { now: monthNow(), boards: new Map(), async board(month, again) { const l = desk.boards; if (l.has(month) && !again) return l.get(month); const r = await srv.board(month); if (!r.ok) return null; desk.boards.set(month, r.data); return r.data; } };
  const from = part(() => import('./challenge.js').then(m => m.sheets(app, desk)));
  W?.define('challenge_month', { title: 'Sfida del mese', icon: 'challenge_month', modal: true, sticky: true, width: 760, help: 'challenge', from });
  W?.define('challenge', { title: 'Sfida', icon: 'challenge_month', width: 540, live: 'month', help: 'challenge', from });
  const watch = () => { const d = S()?.challenge?.done; if (!d || ended === d.day) return; ended = d.day; app.audio.play(d.won ? 'fanfare' : 'bell'); const show = () => W.show('challenge'); if (app.visiting || W.modal || app.stage || app.tool && app.tool.id !== 'query') app.toast({ slot: 'challenge', text: `${d.won ? 'Sfida vinta' : 'Il tempo della sfida è finito'}: ${points(d.score)}.`, tone: d.won ? 'good' : 'info', action: 'Guarda', onAction: show, ms: 20000 }); else show(); };

  return {
    menu: [{ group: 'La partita', id: 'challenge', title: 'Sfida del mese', icon: 'challenge_month', when: () => !!S()?.challenge }], guests: ['challenge'],
    title() {
      const { now, boards } = desk, d = told(now); if (!boards.has(now)) { boards.set(now, { list: [] }); srv.board().then(r => { if (!r.ok) return; desk.now = r.data.month; desk.boards.set(desk.now, r.data); if (!app.playing) app.title.menu(); }); }
      const l = boards.get(now)?.list.filter(r => !r.late) || [], mine = l.find(r => r.mine), n = daysLeft(now); return [{ id: 'challenge', title: `Sfida del mese: ${d.title}`, small: [n === 1 ? 'Ultimo giorno' : `Ancora ${n} giorni`, l[0] && `il migliore ${fmt(l[0].score)}`, mine && `tu ${fmt(mine.score)}`].filter(Boolean).join(', '), run: () => W.show('challenge_month', { month: now }) }];
    },
    city(g) {
      if (!g) { app.hud.addPin('challenge', null); desk.boards = new Map(); ended = null; return; } const c = g.state.challenge; if (!c) return void app.hud.addPin('challenge', null); ended = c.done?.day ?? null; app.off?.push(g.on('month', () => setTimeout(watch, 0)), g.on('news', () => setTimeout(watch, 0)));
      let key = null, v = null; app.hud.addPin('challenge', () => { const s = g.state; if (!s.challenge) return null; const k = `${s.year}/${s.month}/${s.challenge.score}/${!!s.challenge.done}`; if (k !== key) { key = k; v = view(g); } return { icon: 'challenge_month', text: pinWords(v, s.challenge.marks?.n > 0, isPhone()), title: `${v.goal.text}. ${points(v.score)}, ${v.left || 'finita'}`, act: () => W.show('challenge') }; });
    },
  };
}
