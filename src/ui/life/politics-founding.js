// B - Elezioni: the choice in «Nuova città», which the title page needs at once. The window «Vita politica» and the rest are in politics.js.
import { h, toggle } from '../dom.js';
export const founding = o => { const L = o.life ||= {}; return h('div', { class: 'pv-found' }, toggle({ label: 'Vita politica', desc: 'Ogni quattro anni la città vota se tenerti. Perdere non ferma la partita: chi vince vincola due o tre scelte. Nella partita libera non si vota.', value: L.politics !== false, onChange: v => { L.politics = v; } })); };
export const options = o => (o.sandbox ? { politics: false } : { politics: o.life?.politics !== false });
export const install = () => ({ founding, options });
