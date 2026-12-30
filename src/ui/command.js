// Pure: what the hand does on the map, in the words the server knows. A gesture is a command of the core ({ tool, x0, y0, ... }); the server takes the commands of the API layer.
const LONGEST = 400, TOGETHER = 20, FIELDS = ['tool', 'x0', 'y0', 'x1', 'y1', 'radius', 'turn', 'layer', 'text', 'tender'];
/** world: only for the rubble, which has no place of its own. Returns [{ name, input }], more than one only for a very long stroke. */
export function toApi(cmd, world) {
  if (cmd.tool.startsWith('dispatch_')) return [{ name: 'dispatch', input: { unit: cmd.tool.slice(9), x: cmd.x0, y: cmd.y0 } }];
  if (cmd.tool === 'rubble') return [{ name: 'build', input: { tool: 'rubble', x0: world?.x0 ?? 0, y0: world?.y0 ?? 0 } }];
  const input = {}; for (const k of FIELDS) if (cmd[k] !== undefined && cmd[k] !== null) input[k] = cmd[k]; if (!cmd.points) return [{ name: 'build', input }];
  const all = cmd.points.map(p => (Array.isArray(p) ? p : [p.x, p.y])); if (all.length <= LONGEST) return [{ name: 'build', input: { ...input, points: all } }];
  const jobs = []; for (let k = 0; k < all.length; k += LONGEST) jobs.push({ ...input, points: all.slice(k, k + LONGEST) }); const out = []; for (let k = 0; k < jobs.length; k += TOGETHER) out.push({ name: 'batch', input: { jobs: jobs.slice(k, k + TOGETHER), on_error: 'stop' } }); return out;
}
