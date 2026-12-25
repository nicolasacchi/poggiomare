// Building sites of the great works: every month they ask for money, materials and hands, and give back a finished phase when they have had enough of each.
import { GREAT, PACES, CHOICE_MONTHS, greatOf, phaseType } from '../great.js';
import { clamp, clamp01, florins } from './util.js';

const STATUS = { ferma: 'Cantiere fermo per scelta', strada: 'Nessuna strada entro tre caselle', cassa: 'La cassa non copre la rata del mese', scelta: 'In attesa di una decisione', braccia: 'Si cercano braccia', materiali: 'I materiali arrivano a rilento', bene: 'I lavori procedono', finita: 'Opera compiuta' };
export class Works {
  constructor(sim) { this.sim = sim; }
  *sites() { for (const b of this.sim.world.buildings.values()) { const g = greatOf(b.type); if (g) yield [b, g]; } }
  find(id) { for (const [b, g] of this.sites()) if (b.id === id || g.id === id) return [b, g]; return null; }
  /** Hands free in town: people looking for work, plus those who change trade for a good site. */
  hands() { const s = this.sim.state; return s.workforce * (s.unemployment / 100 * .8 + .025); }
  /** Bricks, iron, timber and gear the local workshops can spare in a month. */
  materials() { const I = this.sim.state.industries, z = k => I[k]?.size || 0; return (z('fornaci') + z('fonderie') + z('cantieri') + z('officine') * .4) * .03; }

  month() {
    for (const [b, g] of [...this.sites()]) {
      if (g.done >= 4) { b.site = 'finita'; continue; }
      if (g.done === 2 && !b.pick) {
        b.site = 'scelta'; b.asked = (b.asked || 0) + 1;
        if (b.asked === 1) { this.sim.report('workChoice', { name: GREAT[g.id].name, what: GREAT[g.id].question, x: b.x, y: b.y }, 'neutral'); this.sim.game.emit('work', { kind: 'choice', id: g.id, b }); }
        if (b.asked <= CHOICE_MONTHS) continue; b.pick = 'a';
      }
      this.advance(b, g);
    }
  }
  /** What a month of work would do now: { speed 0..1, cost, status }. */
  forecast(b, g = greatOf(b.type)) {
    const { sim } = this, { state } = sim, p = GREAT[g.id].phases[g.done], pace = PACES[b.pace ?? 2].speed; if (!p) return { speed: 0, cost: 0, status: 'finita', share: 1 };
    if (g.done === 2 && !b.pick) return { speed: 0, cost: 0, status: 'scelta', share: 1 };
    if (!pace) return { speed: 0, cost: 0, status: 'ferma', share: 1 };
    if (!sim.hasRoad(b)) return { speed: 0, cost: 0, status: 'strada', share: 1 };
    const hands = clamp(this.hands() / (p.workers * pace), .3, 1), share = clamp01(this.materials() / (p.materials / p.months * pace)), far = sim.linkCount > 0 || sim.portPower > 0;
    const stuff = far ? .75 + .25 * share : Math.max(.25, share), speed = pace * Math.min(hands, stuff);
    const cost = p.cost / p.months * speed * (1 + .35 * (1 - share)); // what the town does not make arrives by sea and costs a third more
    const status = !state.sandbox && state.funds < cost ? 'cassa' : hands < stuff - .02 ? 'braccia' : stuff < .85 ? 'materiali' : 'bene';
    return { speed: status === 'cassa' ? 0 : speed, cost, status, share };
  }
  advance(b, g) {
    const { sim } = this, G = GREAT[g.id], p = G.phases[g.done], f = this.forecast(b, g); b.site = f.status; if (!f.speed) return;
    sim.charge('works', Math.round(f.cost)); b.spent = Math.round((b.spent || 0) + f.cost); b.progress = (b.progress || 0) + f.speed / p.months;
    if (b.progress < 1) return;
    b.progress = 0; const done = g.done + 1; sim.game.changeBuilding(b, { type: phaseType(g.id, done, b.pick) }); sim.dirtyUtilities = true; sim.game.touchUtilities?.(); sim.goodwill += done === 4 ? 9 : 3;
    const data = { name: G.name, phase: p.name, x: b.x, y: b.y };
    sim.report(done === 4 ? 'workDone' : 'workPhase', data, 'good'); if (done === 4) b.site = 'finita';
    sim.game.emit('work', { kind: done === 4 ? 'done' : 'phase', id: g.id, phase: done, name: G.name, title: p.name, b });
  }
  setPace(id, pace) {
    const f = this.find(id); if (!f || !PACES[pace] || !Number.isInteger(pace)) return { ok: false, error: 'Cantiere sconosciuto.' };
    f[0].pace = pace; f[0].site = this.forecast(...f).status; this.sim.game.changeBuilding(f[0], { pace }); return { ok: true };
  }
  choose(id, choice) {
    const f = this.find(id); if (!f || !GREAT[f[1].id].choices[choice]) return { ok: false, error: 'Scelta sconosciuta.' };
    if (f[1].done !== 2 || f[0].pick) return { ok: false, error: f[1].done < 2 ? 'Si decide a metà dei lavori, dopo la seconda fase.' : 'La decisione è già presa.' };
    this.sim.game.changeBuilding(f[0], { pick: choice }); f[0].site = 'bene'; return { ok: true };
  }
  /** For the works window: one row per site. */
  list() { return [...this.sites()].map(([b, g]) => { const G = GREAT[g.id], f = this.forecast(b, g), p = G.phases[g.done]; return { b, id: g.id, name: G.name, done: g.done, choice: g.choice || b.pick || null, phase: p, progress: b.progress || 0, pace: b.pace ?? 2, status: STATUS[f.status], key: f.status, cost: Math.round(f.cost), local: f.share, spent: b.spent || 0, months: f.speed ? Math.ceil((1 - (b.progress || 0)) * p.months / f.speed) : null }; }); }
  describe(b, row, notes) {
    const g = greatOf(b.type); if (!g) return; const G = GREAT[g.id], p = G.phases[g.done]; row('Fasi compiute', `${g.done} di 4`, g.done === 4 ? 'good' : 'neutral');
    if (!p) return; const f = this.forecast(b, g); row('Fase in corso', p.name); row('Avanzamento', Math.floor((b.progress || 0) * 100) + '%'); row('Cantiere', STATUS[f.status], ['cassa', 'strada', 'scelta'].includes(f.status) ? 'bad' : 'neutral'); if (f.cost) row('Rata del mese', florins(f.cost)); notes.push('Ritmo e decisioni si regolano nella finestra Grandi opere.');
  }
}
