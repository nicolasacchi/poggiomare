// The land that grows and the city on the server, joined: commands in names, strips on all four sides, wider frames, undo, a disaster, a dropped line, a sleep; and a page that at every
// step holds the same picture as the server.
import { describe, it, expect, beforeAll } from 'vitest';
import { City } from '../server/city.mjs';
import { cleanAlone } from '../server/clock.mjs';
import { Game } from '../src/core/game.js';
import { Mirror, digestOfGame } from '../src/net/city-stream.js';

const MAYOR = { id: 'anna', name: 'Anna', role: 'mayor' }, KEY = { id: 'k1', name: 'programma', role: 'mayor', key: true };
/** A city in a worker and a page, without the worker and without the line. */
class Table {
  constructor(save, meta = {}) { this.now = 0; this.line = 0; this.n = 0; this.tally = { land: 0, frames: 0, city: 0, same: 0, wrong: [] }; this.open(save, meta); }
  open(save, meta = {}) { this.city = new City({ id: 'c1', game: Game.load(JSON.parse(save)), meta: { owner: 'anna', ownerName: 'Anna', alone: cleanAlone(null), ceiling: 3, ...meta }, out: m => this.take(m), clock: () => this.now }); this.frame = this.city.game.world.size; }
  take(m) {
    if (!m.text || this.down || (m.t === 'to' && m.line !== this.line)) return; const q = JSON.parse(m.text); if (q.t === 'city') { this.tally.city++; if (this.page) this.page.adopt(q); else this.page = new Mirror(q); this.rev = q.rev; } else if (q.t === 'same') { this.tally.same++; if (q.epoch !== this.page.epoch) this.tally.wrong.push('epoch'); }
    else if (q.t === 'f' || q.t === 'land') { if (q.rev <= this.rev) return; if (q.rev !== this.rev + 1) this.tally.wrong.push(`rev ${this.rev} ${q.rev}`); this.page.apply(q); this.rev = q.rev; if (q.t === 'land') this.tally.land++; } else if (q.t === 'done') this.answers?.set(q.n, q);
  }
  join() { this.down = false; this.line++; this.city.join({ line: this.line, who: { id: 'anna', name: 'Anna' }, role: 'mayor', tab: 'pagina-di-prova', ...(this.page ? { epoch: this.page.epoch, since: this.rev } : {}) }); this.city.hear({ t: 'seen', line: this.line }); }
  drop() { this.down = true; this.city.leave(this.line); }
  async run(ms) { for (const end = this.now + ms; this.now < end; this.now += 10) { if (!this.down && this.now % 1000 === 0) this.city.hear({ t: 'seen', line: this.line }); await this.city.turn(1e9, this.now); if (this.city.game.world.size !== this.frame) { this.tally.frames++; this.frame = this.city.game.world.size; } } }
  async order(name, input, actor = MAYOR) { let r; this.city.order({ actor, name, input, reply: q => { r = q; } }); for (let k = 0; k < 500 && !r; k++) await this.run(10); return r; }
  same() { this.city.show('members', true); return this.page.digest() === digestOfGame(this.city.game); }
  async save() { const p = this.city.save(); let r; p.then(q => { r = q; }); while (!r) await this.run(10); return r; }
}
/** A house lot as close as possible to a side of the known land, in names. */
async function settle(t, side) {
  const b = (await t.order('status', {})).data.land;
  for (let far = 3; far < 18; far += 3) for (let u = 6; u < 60; u += 5) { const [x, y] = [[u, b.y0 + far], [b.x1 - far, u], [u, b.y1 - far], [b.x0 + far, u]][side], r = await t.order('build', { tool: 'z_rl', x0: x, y0: y, x1: x + 1, y1: y + 1 }); if (r.ok) return { x, y }; } return null;
}

describe('a city on the server whose land grows during play', () => {
  const s = { same: [], at: [] }; let t; beforeAll(async () => {
    const g = Game.create({ size: 'small', seed: 21, year: 1990, sandbox: true, terrain: { coast: 'none', hills: 0.3, water: 0.2 } }); g.state.settings.disasters = false; g.state.settings.autoBudget = true;
    t = new Table(JSON.stringify(g.save())); t.join(); t.city.setSpeed(3); const lot = async k => { const p = await settle(t, k); s.at.push(p); return p; }, look = tag => s.same.push([tag, t.same()]);
    for (const k of [0, 1, 2, 3]) await lot(k); look('laid'); await t.run(4000); look('four sides'); s.four = (await t.order('status', {})).data.land; s.tiles = []; for (const p of s.at) s.tiles.push((await t.order('tile', p)).data);
    const last = await t.order('build', { tool: 'raise', x0: s.four.x0 + 6, y0: s.four.y0 + 6 }); s.last = last.ok; const before = t.city.game.world.height.slice(); s.undone = (await t.order('undo', {})).ok; s.moved = t.city.game.world.height.some((v, i) => v !== before[i]); look('undo');
    await lot(3); await lot(0); t.city.game.triggerDisaster('fire', ...Object.values(t.city.game.world.toPlace(s.at[0].x, s.at[0].y))); t.city.setSpeed(3); await t.run(1500); look('disaster');
    t.drop(); const was = t.tally.city, land = t.city.game.world.w; await lot(1); t.city.game.setSpeed(3); await t.run(500); t.city.game.horizon.grow(2); await t.run(200); s.away = t.city.game.world.w * t.city.game.world.h > land; t.join(); s.resumed = t.tally.city === was; await t.run(300); look('dropped line');
    const w = await t.save(); s.before = JSON.parse(w.text); t.city.dispose(); s.named = t.page.epoch; t.open(w.text, { clock: w.clock, absence: w.absence }); t.join(); await t.run(200); look('awake'); s.epoch = t.page.epoch !== s.named; s.whole = t.tally.city;
    t.city.setSpeed(3); for (let k = 0; k < 8; k++) { t.city.hear({ t: 'seen', line: t.line }); await lot(k % 2 ? 0 : 3); t.city.game.setSpeed(3); await t.run(3000); look('long ' + k); } s.end = (await t.order('status', {})).data; s.later = []; for (const p of s.at.slice(0, 4)) s.later.push((await t.order('tile', p)).data);
  }, 240000);
  it('grows on every side while people build near it', () => { const b = s.four; expect(s.at.every(Boolean)).toBe(true); expect(b.x0).toBeLessThan(0); expect(b.y0).toBeLessThan(0); expect(b.x1).toBeGreaterThan(63); expect(b.y1).toBeGreaterThan(63); });
  it('the page has the same picture at every step', () => { expect(s.same.filter(q => !q[1])).toEqual([]); expect(s.same.length).toBeGreaterThan(10); expect(t.tally.wrong).toEqual([]); });
  it('was told of the land strip by strip, and the server changed frame at least once', () => { expect(t.tally.land).toBeGreaterThan(6); expect(t.tally.frames).toBeGreaterThan(0); expect(s.end.land.x0).toBeLessThan(-96); });
  it('undo works on land that has just come', () => { expect([s.last, s.undone, s.moved]).toEqual([true, true, true]); });
  it('a line that dropped while the land grew gets only what it missed', () => { expect([s.away, s.resumed]).toEqual([true, true]); });
  it('after a sleep the page starts from a new picture', () => { expect(s.epoch).toBe(true); });
  it('what stood at a name is still there', () => { expect(s.later.map(q => [q.x, q.y])).toEqual(s.at.slice(0, 4).map(p => [p.x, p.y])); expect(s.tiles.every(q => q)).toBe(true); });
});

describe('a paused city', () => {
  const s = {}; beforeAll(async () => {
    const g = Game.create({ size: 'small', seed: 21, year: 1990, sandbox: true, terrain: { coast: 'none', hills: 0.3, water: 0.2 } }), t = new Table(JSON.stringify(g.save())); t.join(); t.city.setSpeed(0); await settle(t, 3); const day = t.city.game.state.totalDays; await t.run(2000); s.days = t.city.game.state.totalDays - day; s.w = t.city.game.world.w; s.same = t.same();
    const q = new Table(JSON.stringify(g.save())); s.empty = (await q.order('build', { tool: 'z_rl', x0: 5, y0: 5, x1: 6, y1: 6 }, KEY)).ok; await q.run(2000); s.alone = q.city.game.world.w; s.held = q.city.game.state.totalDays;
  }, 60000);
  it('gets its land at once, without a day going by', () => { expect(s).toMatchObject({ days: 0, w: 96, same: true }); });
  it('so does one built by a program with nobody there', () => { expect(s.held).toBe(0); if (s.empty) expect(s.alone).toBe(96); });
});
