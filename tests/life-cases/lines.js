// One meaningful call for every command of lines: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { buildDemoCity } from '../../src/core/demo.js';
/** A check whose answer counts. */
const sure = f => d => { if (!f(d)) throw new Error(`risposta inattesa: ${JSON.stringify(d).slice(0, 500)}`); };
export default t => {
  const stops = [{ x: 10, y: 56 }, { x: 18, y: 56 }, { x: 28, y: 56 }]; let id;
  const street = () => t.ok('build', { tool: 'road', x0: 10, y0: 56, x1: 28, y1: 56 }), line = async () => { await street(); id = (await t.ok('create_line', { mode: 'bus', stops, name: 'Lungomare' })).id; };
  return {
    lines: [{}, sure(d => { const [l] = d.lines; return d.count === 1 && l.name === 'Lungomare' && l.stops.length === 3 && l.stops[1].x === 18 && d.modes.bus.lines === 1; }), line],
    preview_line: [{ mode: 'bus', stops }, sure(d => d.ok && d.length === 18 && d.turn_minutes > 0 && d.points.length === 2 && d.riders_expected === 0 && !t.game().state.lines), street],
    create_line: [{ mode: 'bus', stops, name: 'Seconda' }, sure(d => d.id === 1 && d.cost > 0 && t.game().state.lines.list[0].route.length === 19), street],
    edit_line: [() => ({ id, fleet: { peak: 7 }, name: 'Linea del porto' }), sure(d => d.fleet.peak === 7 && d.name === 'Linea del porto'), line],
    delete_line: [() => ({ id }), sure(d => d.id === id && t.game().state.lines.list.length === 0), line],
    suggest_lines: [{ mode: 'bus', count: 2, dry_run: true }, sure(d => d.created === false && d.lines.length >= 1 && d.lines[0].stops.length >= 2 && !t.game().state.lines), () => { buildDemoCity(t.game()); t.game().runDays(120); }], // just built, nobody has settled yet and no line would be worth its money
  };
};
