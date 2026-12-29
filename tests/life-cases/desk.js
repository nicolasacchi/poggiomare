// The desk and the switches (docs/VITA2.md, 2 and 5). answer_matter needs a question, hence a system that asks: it is proven in tests/desk.test.js, with systems made for the test.
import { expect } from 'vitest';
export default t => ({
  matters: [{}, d => expect(d).toMatchObject({ open: null, waiting: 0, systems: [] })],
  set_life: [{ system: 'wear', on: true, preview: true }, d => { expect(d).toMatchObject({ preview: true, system: 'wear', name: 'Manutenzione' }); expect(t.game().state.wear).toBeUndefined(); }],
  answer_matter: null,
});
