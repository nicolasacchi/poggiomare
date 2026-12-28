// Ways out of town. A street or a line at the border opens trade only if it leads somewhere: a street to buildings, a line to a station.
import { NET, UNDER } from '../constants.js';
import { edgeConnections } from '../networks.js';
import { meetLinks } from '../region.js';

const WAYS = { road: NET.ROAD | NET.HIGHWAY | NET.RAMP, rail: NET.RAIL }, REACH = 3;

/** Follows the way from its border tiles until it meets what it must serve. Returns the first border tile that does, or -1. */
function serves(sim, kind, from) {
  const { world, n } = sim, { net, bld, buildings } = world, bits = WAYS[kind], seen = sim.wayMark ??= new Uint8Array(n * n), q = sim.wayQueue ??= new Int32Array(n * n);
  const wanted = i => { const b = bld[i] && buildings.get(bld[i]); return !!b && !b.abandoned && (kind === 'rail' ? b.type === 't_rail' : !/^(t_|g_|pp_|w_)/.test(b.type)); };
  const r = kind === 'rail' ? 1 : REACH; let used = 0; const end = v => { for (let k = 0; k < used; k++) seen[q[k]] = 0; return v; }; // the marks are taken back one by one: a way is short, the frame is wide
  for (const start of from) {
    if (seen[start]) continue; let head = used, tail = used; q[tail++] = start; used = tail; seen[start] = 1;
    while (head < tail) {
      const i = q[head++], x = i % n, y = (i / n) | 0;
      for (let yy = Math.max(0, y - r); yy <= Math.min(n - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(n - 1, x + r); xx++) if (wanted(yy * n + xx)) { used = tail; return end(start); }
      if (x > 0 && net[i - 1] & bits && !seen[i - 1]) { seen[i - 1] = 1; q[tail++] = i - 1; }
      if (x < n - 1 && net[i + 1] & bits && !seen[i + 1]) { seen[i + 1] = 1; q[tail++] = i + 1; }
      if (y > 0 && net[i - n] & bits && !seen[i - n]) { seen[i - n] = 1; q[tail++] = i - n; }
      if (y < n - 1 && net[i + n] & bits && !seen[i + n]) { seen[i + n] = 1; q[tail++] = i + n; }
    }
    used = tail;
  }
  return end(-1);
}
/** Where a way really leaves the town: the first border it reached, however far the land has carried it on since. Trade and commuters are counted from there, so growing never makes a neighbour farther. */
function gate(world, side, at, bit, ways) {
  const { own, net, under, size: n } = world, step = [n, -1, -n, 1][side]; if (!own) return at;
  const has = i => (bit === 2 ? under[i] & UNDER.PIPE : net[i] & ways);
  while (own[at] & bit && has(at + step)) at += step; return at; // a stretch cut off from the town starts where the cut is
}
/** Refreshes neighbours' links (`road`, `rail`: something reaches the border; `trade`: it also leads somewhere) and the border tiles the networks use. Returns how many neighbours trade by land. */
export function findLinks(sim) {
  edgeConnections(sim.world).forEach((e, s) => {
    const L = sim.state.neighbors[s].links;
    for (const k of ['road', 'rail', 'wire', 'pipe']) { const at = !e[k] ? -1 : WAYS[k] ? serves(sim, k, e.tiles[k]) : e.tiles[k][0]; L[k] = e[k]; sim.linkTile[k][s] = at < 0 ? at : gate(sim.world, s, at, k === 'pipe' ? 2 : 1, WAYS[k] ?? NET.WIRE); }
    L.trade = { road: sim.linkTile.road[s] >= 0, rail: sim.linkTile.rail[s] >= 0 };
  });
  meetLinks(sim); // a real city must have come to the border too
  return sim.state.neighbors.filter(({ links: { trade } }) => trade.road || trade.rail).length;
}
