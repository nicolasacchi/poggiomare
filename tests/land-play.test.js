// Playing on a land that grows: commands, undo, names, the day of arrival, water, contracts, the last border.
import { describe, it, expect, beforeAll } from 'vitest';
import { Game } from '../src/core/game.js';
import { TOOLS } from '../src/core/catalog.js';
import { NET, UNDER } from '../src/core/constants.js';
import { RNG } from '../src/core/rng.js';
import { attachRegion } from '../src/core/region.js';
import { viewFor } from '../src/net/protocol.js';
import { ANNA, BRUNO, TOWN, gulf, play, snapOf } from './region-fixture.js';
import { demo, text, copy, waysOut, links, find } from './land-town.js';

/** The same commands on the bare map and in a frame; half of them along the border. */
function fuzz(seed, count = 2500) {
  const a = demo('small', seed, { year: 2010 }), b = copy(a, 320); a.clearUndo(); const r = new RNG('f' + seed), n = a.world.size, ids = Object.keys(TOOLS).filter(k => k !== 'query' && !k.startsWith('dispatch')), { ox, oy } = b.world, out = { ran: 0, diff: [] };
  const tell = (p, dx, dy) => JSON.stringify([p.ok, p.cost, p.error, p.warning, p.ok ? p.tiles.map(t => [t.x - dx, t.y - dy, t.ok]) : 0]), clip = v => Math.max(0, Math.min(n - 1, v));
  for (let k = 0; k < count && !out.diff.length; k++) {
    const e = r.int(5), q = r.int(n), far = r.chance(0.5) ? e : n - 1 - e, [x, y] = k % 2 ? [r.int(n), r.int(n)] : r.chance(0.5) ? [far, q] : [q, far], tool = r.pick(ids), c = { tool, x0: x, y0: y, x1: clip(x + r.int(-12, 12)), y1: clip(y + r.int(-12, 12)), text: 'q' + k, radius: r.int(4) }, d = { ...c, x0: c.x0 + ox, y0: c.y0 + oy, x1: c.x1 + ox, y1: c.y1 + oy };
    const p = a.preview(c); if (tell(p, 0, 0) !== tell(b.preview(d), ox, oy)) out.diff.push([k, tool, x, y]);
    if (p.ok && r.chance(0.4)) { a.exec(c); b.exec(d); out.ran++; if (r.chance(0.15)) { a.undo(); b.undo(); } }
    if (k % 100 === 99) { a.runDays(3); b.runDays(3); if (text(a) !== text(b)) out.diff.push([k, 'save']); }
  }
  return out;
}
describe.each([4, 5, 6])('2500 commands on the bare map and in a frame, seed %i', seed => {
  let out; beforeAll(() => { out = fuzz(seed); }, 120000);
  it('say, cost and leave the same', () => { expect(out.diff).toEqual([]); expect(out.ran).toBeGreaterThan(120); });
});

describe('a way the province has carried on', () => {
  const s = {}; beforeAll(() => {
    let g = demo('medium', 11, { year: 2025 }); waysOut(g); g.runDays(3); g = Game.widen(g, 512); s.before = links(g); for (const q of [0, 1, 2, 3, 0, 1, 2, 3]) g.horizon.grow(q); s.after = links(g);
    const w = g.world, n = w.size, at = find(g, i => w.net[i] === NET.ROAD && w.own[i] & 1 && !w.water[i] && [i + 1, i - 1, i + n, i - n].filter(j => w.own[j] & 1).length === 2), c = { tool: 'bulldoze', x0: at.x, y0: at.y };
    s.mark = w.own[at.i]; g.exec(c); s.gone = [w.net[at.i], w.own[at.i] & 1]; g.undo(); s.back = [w.net[at.i], w.own[at.i]]; g.exec(c); g.exec({ ...c, tool: 'road' }); s.again = [w.net[at.i], w.own[at.i] & 1];
    const same = copy(g, 512), at40 = []; for (let y = w.y0; y < w.y1; y++) for (let x = w.x0; x < w.x1; x++) if (w.net[y * n + x] === NET.ROAD && w.own[y * n + x] & 1 && at40.length < 40) at40.push([x, y]);
    for (const tool of ['bulldoze', 'road']) for (const [x, y] of at40) g.exec({ tool, x0: x, y0: y }); s.kept = links(g); for (const o of [g, same]) o.runDays(40); s.paid = g.state.budget.current.expense.transport - same.state.budget.current.expense.transport;
  });
  it('keeps the town linked', () => { expect(s.after).toBe(s.before); });
  it('loses its mark when demolished, and undo gives it back', () => { expect(s.gone).toEqual([0, 0]); expect(s.back).toEqual([NET.ROAD, s.mark]); });
  it('is the town\'s to pay once the town has rebuilt it', () => { expect(s.again).toEqual([NET.ROAD, 0]); expect(s.paid).toBeGreaterThan(0); });
});

describe('undo', () => {
  const at = { x: 30, y: 30 }, STEPS = [['z_rl', 0, 0, 4, 4], ['road', 12, 14, 9, 0], ['raise', 24, 28, 0, 0], ['level', 21, 25, 6, 6], ['sign', 36, 0, 0, 0], ['b_s_police', 48, 14, 0, 0]], seen = {};
  beforeAll(() => {
    for (const how of ['before a strip', 'after a strip', 'across a wider frame']) {
      let g = Game.open(Game.create({ size: 'medium', seed: 3, year: 1990, terrain: { coast: 'none', hills: 0.3 } })), done = 0; const from = text(g), funds = g.state.funds;
      for (const [tool, u, v, a, b] of STEPS) { const p = g.world.toPlace(at.x + u, at.y + v); if (g.exec({ tool, x0: p.x, y0: p.y, x1: p.x + a, y1: p.y + b, text: 'Qui' }).ok) done++; }
      const stack = g.undoStack.length; let reach = 0; if (how === 'before a strip') while (g.undo()) reach++; g.horizon.grow(3); g.horizon.grow(0); if (how === 'across a wider frame') g = Game.widen(g, 512); if (how !== 'before a strip') while (g.undo()) reach++;
      const plain = Game.open(Game.load(JSON.parse(from))); plain.horizon.grow(3); plain.horizon.grow(0); const [p, q] = [g, plain].map(o => { const d = o.save(); return JSON.stringify([d.world, d.meta?.land]); }); seen[how] = { done, reach: reach === stack, same: p === q, funds: g.state.funds - funds };
    }
  });
  it.each(['before a strip', 'after a strip', 'across a wider frame'])('takes everything back %s', how => { expect(seen[how]).toEqual({ done: STEPS.length, reach: true, same: true, funds: 0 }); });
});

describe('the day of arrival', () => {
  const days = {}; beforeAll(() => {
    const make = () => { const g = Game.open(Game.create({ size: 'small', seed: 3, year: 1950, sandbox: true, disasters: false, terrain: { coast: 'none', hills: 0 } })), p = g.world.toPlace(2, 30); g.runDays(2); g.exec({ tool: 'z_rl', x0: p.x, y0: p.y, x1: p.x + 3, y1: p.y + 3 }); g.on('land', () => { g.when ??= g.state.totalDays; }); return g; };
    const drive = { step: g => { while (!g.sim.step(0.5)); }, reload: g => g.runDays(1) }; for (const speed of [1, 2, 3]) drive['speed ' + speed] = g => { g.setSpeed?.(speed); g.state.speed = speed; for (let k = 0; k < 40; k++) g.update(33); };
    for (const [k, f] of Object.entries(drive)) { let g = make(); days.asked = g.state.land?.due; for (let t = 0; t < 4000 && !g.when; t++) { f(g); if (k === 'reload' && t === 5) { g = Game.open(copy(g)); g.on('land', () => { g.when ??= g.state.totalDays; }); } } days[k] = [g.when, text(g).length > 0 && g.world.w]; }
  }, 60000);
  it('is written down when the land is asked for', () => { expect(days.asked).toBe(17); });
  it.each(['step', 'reload', 'speed 1', 'speed 2', 'speed 3'])('is the same: %s', k => { expect(days[k]).toEqual([17, 96]); });
});

describe('names', () => {
  const seen = []; let bounds; beforeAll(() => {
    let g = Game.open(Game.create({ size: 'small', seed: 8, year: 1990, sandbox: true, terrain: { coast: 'none', hills: 0.1 } })); const w = g.world, at = find(g, (i, x, y) => g.preview({ tool: 'b_s_police', x0: x, y0: y }).ok), name = w.toName(at.x, at.y); g.exec({ tool: 'b_s_police', x0: at.x, y0: at.y });
    const look = () => { const p = g.world.toPlace(name.x, name.y); seen.push(g.world.buildingAt(p.x, p.y)?.type); }; look(); g.horizon.grow(3); look(); g.horizon.grow(0); look(); g = Game.open(copy(g)); look(); g = Game.widen(g, 512); look(); bounds = g.world.namedBounds();
  });
  it('find a building after strips, a reload and a new frame', () => { expect(seen).toEqual(Array(5).fill('s_police')); expect(bounds).toEqual({ x0: -32, y0: -32, x1: 63, y1: 63 }); });
});

describe('water', () => {
  const area = {}; beforeAll(() => {
    const g = Game.open(demo('medium', 6)), w = g.world, n = w.size, old = w.x1, at = find(g, (i, x, y) => w.under[i] & UNDER.PIPE && w.watered[i] && x > old - 40 && g.preview({ tool: 'pipe', x0: x, y0: y, x1: old - 1, y1: y }).ok);
    const beyond = () => { let k = 0; for (let y = w.y0; y < w.y1; y++) for (let x = old; x < w.x1; x++) if (w.watered[y * n + x]) k++; return k; };
    g.exec({ tool: 'pipe', x0: at.x, y0: at.y, x1: old - 1, y1: at.y }); g.runDays(2); area.before = w.watered[at.y * n + old - 1]; g.horizon.grow(1); area.laid = w.under[at.y * n + w.x1 - 1] & UNDER.PIPE; g.runDays(2); area.beyond = beyond();
    const twin = copy(g); for (const o of [g, twin]) o.runDays(2); area.same = text(twin) === text(g);
  });
  it('reaches the new land without a new pipe', () => { expect(area.before).toBe(1); expect(area.laid).toBeTruthy(); expect(area.beyond).toBeGreaterThan(150); expect(area.same).toBe(true); });
});

describe('a contract with another mayor', () => {
  const seen = { cut: 0 }; beforeAll(() => {
    const all = { road: true, rail: true, wire: true, pipe: true }, region = play(gulf(), [[BRUNO, { city: TOWN.b, snap: snapOf({ links: { N: all, E: all, S: all, W: all }, power: { supply: 900, demand: 100 } }) }], [BRUNO, { t: 'offer', from: TOWN.b, to: TOWN.a, kind: 'power', dir: 'sell', amount: 60, price: 200, months: 120 }], [ANNA, r => ({ t: 'accept', from: TOWN.a, contract: r.contracts.at(-1).id })]]);
    let g = demo('medium', 11, { year: 2025 }); const n = g.world.size; for (let k = 5; k < n - 5; k++) if (g.exec({ tool: 'wire', x0: n - 14, y0: k, x1: n - 1, y1: k }).ok) break; g.runDays(3); g.state.sandbox = false; g = Game.widen(g, 512);
    seen.ok = attachRegion(g, viewFor(region, ANNA.id), TOWN.a).ok; const deals = () => g.state.neighbors[1].deals.filter(d => d.region); g.runDays(1); seen.deals = deals().length;
    for (let k = 0; k < 8; k++) { g.horizon.grow(k % 2 ? 1 : k % 4); for (let d = 0; d < 10; d++) { g.runDays(1); if (!deals().length || deals().some(q => q.cut || !q.ok)) seen.cut++; } }
  }, 60000);
  it('is never cut through eight strips', () => { expect(seen).toEqual({ ok: true, deals: 1, cut: 0 }); });
});

describe('the last border', () => {
  const seen = { limit: [], frame: [], news: 0 }; beforeAll(() => {
    let g = Game.create({ size: 'small', seed: 3, year: 1950, sandbox: true, terrain: { coast: 'none', hills: 0 } }); seen.closed = g.boundedWhy(); g = Game.open(g, { max: 96 }); seen.open = g.boundedWhy(); g.on('limit', e => seen.limit.push(e.side)); g.on('frame', e => seen.frame.push(e.size)); g.on('news', q => { if (/catasto/.test(q.headline)) seen.news++; });
    const zone = side => { const w = g.world, x = side === 1 ? w.x1 - 5 : w.x0 + 2; g.exec({ tool: 'z_rl', x0: x, y0: w.y0 + 30, x1: x + 2, y1: w.y0 + 32 }); }; zone(1); g.runDays(20); seen.w = g.world.w; zone(1); g.runDays(40); seen.last = g.world.w; seen.saved = Game.open(copy(g), { max: 96 }).sim.flags.limit;
    const e = Game.create({ size: 'small', seed: 3 }); e.setEditor(true); seen.editor = e.boundedWhy(); const v = Game.create({ size: 'small', seed: 3 }); v.visit = true; seen.visit = Game.open(v).boundedWhy();
  });
  it('is told once, with the reason', () => { expect(seen).toMatchObject({ closed: 'closed', open: null, editor: 'editor', visit: 'visit', w: 96, last: 96, limit: [1], news: 1, saved: 2 }); });
});
