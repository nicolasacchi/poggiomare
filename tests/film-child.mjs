// Writes a film a record at a time until somebody kills it: tests/film-server.test.js.
import { Films } from '../server/film.mjs';
import { Vault } from '../server/vault.mjs';
const v = new Vault({ dir: process.argv[2] }); v.open(); const f = new Films({ vault: v }); for (let day = 30; ; day += 30) { await f.append('uno', { day, whole: day === 30, bytes: Buffer.alloc(day === 30 ? 60000 : 40000, day & 255) }); process.stdout.write(`${day}\n`); }
