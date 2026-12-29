// B - Sfida del mese (docs/VITA.md, 6). Starting one belongs to the page and to the server, like any new city; the board is on the server and is read over HTTP.
import { obj } from '../schema.js';
import { look } from './common.js';
import { view } from '../../core/life/challenge-view.js';

export const CHALLENGE = [
  look('challenge', 'La sfida del mese', 'Se questa città è una sfida: il problema, l\'obiettivo, quanto tempo resta, il punteggio di adesso e come si calcola. playing dice se lo è.', () => obj(), ctx => { const v = view(ctx.game); return v ? { playing: true, ...v } : { playing: false }; }),
];
