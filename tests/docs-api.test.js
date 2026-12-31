// The list of commands in docs/API.md is the English of what the server says in Italian (scripts/lib/api_english.mjs): a command without a translation, one that is gone,
// an Italian text changed since it was translated, or a document nobody has written again would tell programs something that is not so.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { listed } from '../server/commands.mjs';
import { ENGLISH, fieldsOf, markOf, staleMarks, troubles } from '../scripts/lib/api_english.mjs';
import { commandList, rewritten, START, END } from '../scripts/api_docs.mjs';

describe('the English of the commands', () => {
  let commands; beforeAll(() => { commands = listed(); });
  it('has every command of the server, only those, translated from what they say today', () => { expect(troubles(commands)).toEqual([]); expect(staleMarks(commands)).toEqual({}); });
  it('has a text for every field that is printed, also for those the server does not describe', () => { for (const c of commands) expect(Object.keys(ENGLISH[c.name].fields).sort(), c.name).toEqual(fieldsOf(c).map(([k]) => k).sort()); });
  it('leaves out why and propose, which are explained once for all', () => { for (const c of commands) expect(Object.keys(ENGLISH[c.name].fields).filter(k => k === 'why' || k === 'propose'), c.name).toEqual([]); });
});

describe('what stops the generator', () => {
  let commands, english, tax;
  beforeEach(() => { commands = structuredClone(listed()); english = structuredClone(ENGLISH); tax = commands.find(c => c.name === 'set_tax'); });
  it.each([
    ['a command without English', q => { delete q.english.set_tax; }, 'set_tax: it has no English text'],
    ['a command the server no longer has', q => { q.commands.splice(q.commands.indexOf(q.tax), 1); }, 'set_tax: the server no longer has this command'],
    ['a title left out', q => { q.english.set_tax.title = ''; }, 'set_tax: the English title is missing'],
    ['a field without English', q => { delete q.english.set_tax.fields.percent; }, 'set_tax: the English of the field percent is missing'],
    ['a field that is gone', q => { q.english.set_tax.fields.colour = 'Colour'; }, 'set_tax: the field colour no longer exists'],
    ['a new description', q => { q.tax.description += ' Una frase nuova.'; }, 'set_tax: its Italian text has changed since it was translated'],
    ['a new title', q => { q.tax.title = 'Un altro titolo'; }, 'set_tax: its Italian text has changed since it was translated'],
    ['a new description of a field', q => { q.tax.input.properties.percent.description = 'Un altro testo'; }, 'set_tax: its Italian text has changed since it was translated'],
    ['a new value among those that are printed', q => { q.tax.input.properties.percent.enum = ['alta', 'bassa']; }, 'set_tax: its Italian text has changed since it was translated'],
  ])('%s', (_, change, sentence) => { change({ commands, english, tax }); expect(troubles(commands, english)).toEqual([sentence]); });
  it('a text deep inside a field counts too', () => { commands.find(c => c.name === 'create_line').input.properties.fleet.properties.peak.description = 'Un altro testo'; expect(troubles(commands, english)).toEqual(['create_line: its Italian text has changed since it was translated']); });
  it('the new fingerprint puts it right', () => { tax.description = 'Un altro testo.'; const marks = staleMarks(commands, english); expect(marks).toEqual({ set_tax: markOf(tax) }); english.set_tax.mark = marks.set_tax; expect(troubles(commands, english)).toEqual([]); });
  it('a limit or a default that changes needs no translation: it is printed from the server', () => { tax.input.properties.percent.maximum = 30; expect(troubles(commands, english)).toEqual([]); expect(commandList(commands, english)).toContain('from 0 to 30'); });
});

describe('docs/API.md', () => {
  let page, list; beforeAll(() => { page = readFileSync('docs/API.md', 'utf8'); list = commandList(); });
  it('is what the generator would write', () => { expect(page === rewritten(page), 'node scripts/api_docs.mjs').toBe(true); });
  it('keeps what is written by hand around the list', () => { expect(rewritten(`before ${START} old ${END} after`, 'new')).toBe(`before ${START}\n\nnew\n${END} after`); });
  it('is not touched when a marker is lost', () => { for (const text of ['nothing', START, END, `${END} ${START}`]) expect(() => rewritten(text, 'new')).toThrow('marker'); });
  it('marks what always waits for a person, and what each command cannot do without', () => { expect(list.split('#### ').find(t => t.startsWith('`trigger_disaster`'))).toContain('Always waits for the yes of a person'); expect(list.split('#### ').find(t => t.startsWith('`set_tax`'))).toContain('`key` (needed)'); });
});
