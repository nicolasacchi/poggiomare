// One meaningful call for every command of districts: { command: [input or () => input, check(data), prepare()?] }, as CASES in tests/api-commands.test.js. t.ok(name, input) calls a command, t.game() is the city.
import { expect } from 'vitest';
export default t => {
  const S = () => t.game().state.districts, make = (name, x0 = 10) => t.ok('create_district', { name, x0, y0: 50, x1: x0 + 9, y1: 59 }), two = async () => { await make('La Marina'); await make('Porta Nuova', 20); };
  // four streets with houses along them: enough to be divided
  const quarter = async () => { await t.ok('batch', { jobs: [44, 48, 52, 56].map(y => ({ tool: 'road', x0: 8, y0: y, x1: 40, y1: y })) }); for (const y of [45, 49, 53]) for (let x = 8; x < 40; x += 2) t.game().addBuilding('RL_1', x, y, { level: 1, free: true }); };
  return {
    districts: [{ district: 1 }, d => { expect(d).toMatchObject({ id: 1, name: 'La Marina', tiles: 100, rules: {} }); expect(d.note).toMatch(/mese prossimo/); }, two], create_district: [{ name: 'Le Logge', x0: 10, y0: 50, x1: 14, y1: 54 }, d => { expect(d).toMatchObject({ district: 1, tiles: 25 }); expect(S().list).toHaveLength(1); }],
    edit_district: [{ district: 1, name: 'Il Molo', color: 5 }, () => expect(S().list[0]).toMatchObject({ name: 'Il Molo', color: 5 }), two], paint_district: [{ district: 1, points: [[25, 55], [27, 55]], radius: 0 }, d => expect(d).toMatchObject({ tiles: 3, taken_from: [{ id: 2, tiles: 3 }] }), two],
    merge_districts: [{ from: 2, into: 1 }, d => { expect(d).toMatchObject({ district: 1, tiles: 100 }); expect(S().list).toHaveLength(1); }, two], delete_district: [{ district: 2 }, () => expect(S().list.map(d => d.id)).toEqual([1]), two],
    suggest_districts: [{ count: 2, dry_run: true }, d => { expect(d.dry_run).toBe(true); expect(d.districts.length).toBeGreaterThan(0); expect(S()).toBeUndefined(); }, quarter],
    set_district_rule: [{ district: 1, rule: 'height', value: 2 }, d => { expect(d.gives.length).toBeGreaterThan(20); expect(S().list[0].rules).toEqual({ height: 2 }); }, two],
  };
};
