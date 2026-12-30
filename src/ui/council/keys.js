// Departments entrusted to a program: a key is made here, seen once, and stopped at any moment (docs/COMUNE.md, 2.11).
import { h, btn, money, segmented, waiting } from '../dom.js';
import { DEPARTMENTS } from '../../core/council/departments.js';
import { MODES, DAYS, florins, keyProblem, commandLines, doorOf, untilText, lastOf } from './logic.js';
import { badge, quote } from './parts.js';
const MOST = 3;

export function keysWindow(app) {
  const W = app.windows, C = app.council, srv = app.server, fail = r => { app.audio.play('error'); app.toast({ text: r.error.text, tone: 'bad', ms: 9000 }); }, again = w => { if (W.open.get('keys') === w) W.render(w); };
  const load = async w => { const id = app.city, r = await srv.act(id, 'keys', {}); w.asked = false; if (W.open.get('keys') !== w || app.city !== id) return; w.list = r.ok ? r.data.keys : []; if (!r.ok) fail(r); again(w); };
  const code = (text, label, k) => h('div', { class: 'code' }, h('code', { tabindex: 0, 'aria-label': label }, text), btn('Copia', () => app.copy(text), 'btn-sea', { 'data-k': `copy-${k}`, 'aria-label': `Copia: ${label}` }));

  /** Shown once: the key, and what to type. */
  const born = (b, w) => {
    const k = w.born, proxy = srv.auth === 'proxy', url = doorOf(srv.door, proxy), L = commandLines(url || 'http://127.0.0.1:8081');
    b.append(h('p', { class: 'note warn' }, h('b', null, 'La vedi solo adesso.'), ' Copiala: quando chiudi questo foglio non si può più leggere.'), h('h3', { class: 'sec' }, `La chiave di ${k.name}`), code(k.key, 'la chiave', 'key'));
    if (!url) b.append(h('p', { class: 'note bad' }, 'La porta per i programmi è chiusa. Chi tiene il server la apre avviandolo con ', h('code', null, '--agents 8081'), '. La chiave vale già.')); else if (proxy) b.append(h('p', { class: 'q-note' }, 'Al posto di INDIRIZZO-IN-CASA metti quello con cui raggiungi il server da casa o dalla VPN: dall’indirizzo pubblico un programma non entra.')); else b.append(h('p', { class: 'q-note' }, 'Il programma deve girare su questo stesso computer, quello del server.'));
    b.append(h('h3', { class: 'sec' }, 'Come si usa'), h('ol', { class: 'steps' }, h('li', null, 'Nella cartella del gioco scrivi questo, poi incolla la chiave e premi Invio. Non si vede mentre la incolli.', code(L.key, 'riga che aspetta la chiave', 'read')), h('li', null, 'Prova che risponda.', code(L.status, 'comando di prova', 'status')), h('li', null, 'A un modello linguistico dai questo come server MCP.', code(L.mcp, 'comando per un modello linguistico', 'mcp'))), h('div', { class: 'actions sticky' }, btn('L’ho copiata', () => { w.born = null; W.render(w); }, 'btn-main', { 'data-k': 'seen' })));
  };

  const form = (b, w) => {
    const held = C.seats, o = w.o ||= { name: '', depts: held.length === 1 ? [...held] : [], mode: 'propone', cap: '', days: 30 }; o.depts = o.depts.filter(d => held.includes(d)); const say = h('p', { class: 'note bad', role: 'alert', hidden: true });
    const make = async e => { e.preventDefault(); const ceiling = florins(o.cap), bad = keyProblem({ depts: o.depts, mode: o.mode, ceiling }); if (bad) { say.textContent = bad; say.hidden = false; return; } if (w.busy) return; w.busy = true; const r = await srv.act(app.city, 'keys', { create: { name: o.name.trim() || 'Consigliere', depts: o.depts, mode: o.mode, days: o.days, ...(o.areas?.length ? { areas: o.areas } : {}), ...(o.model?.trim() ? { model: o.model.trim() } : {}), ...(ceiling === null || o.mode === 'guarda' ? {} : { ceiling }) } }); w.busy = false; if (!r.ok) return fail(r); app.audio.play('coin'); w.o = null; w.born = r.data; w.open = false; load(w); again(w); w.body.scrollTop = 0; W.open.get('keys')?.body.querySelector('[data-k=copy-key]')?.focus(); };
    b.append(h('form', { onsubmit: make }, h('div', { class: 'form-row' }, h('label', { for: 'key-name' }, 'Come si chiama'), h('input', { class: 'field', id: 'key-name', type: 'text', maxlength: 24, value: o.name, placeholder: 'Consigliere', autocomplete: 'off', 'data-k': 'name', oninput: e => { o.name = e.target.value; } })),
      modelField(o), h('fieldset', { class: 'pick' }, h('legend', null, 'Di che cosa si occupa'), held.map(d => h('label', { style: { '--dc': DEPARTMENTS[d].col } }, h('input', { type: 'checkbox', checked: o.depts.includes(d), 'data-k': `d-${d}`, onchange: e => { o.depts = e.target.checked ? [...o.depts, d] : o.depts.filter(q => q !== d); say.hidden = true; } }), badge(d, 19), h('span', null, DEPARTMENTS[d].name)))), plots(o),
      segmented({ label: 'Che cosa può fare', value: o.mode, options: MODES.map(([v, t]) => [v, t]), onChange: v => { o.mode = v; W.render(w); w.body.querySelector(`input[value=${v}]`)?.focus(); } }), h('p', { class: 'q-note' }, MODES.find(m => m[0] === o.mode)[2]),
      h('div', { class: 'pair' }, o.mode !== 'guarda' && h('div', { class: 'form-row' }, h('label', { for: 'key-cap' }, o.mode === 'agisce' ? 'Tetto al mese' : 'Tetto al mese (se vuoi)'), h('input', { class: 'field', id: 'key-cap', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 14, value: o.cap, placeholder: o.mode === 'agisce' ? '500' : 'nessuno', 'data-k': 'cap', oninput: e => { o.cap = e.target.value; say.hidden = true; } })), h('div', { class: 'form-row' }, h('label', { for: 'key-days' }, 'Vale per'), h('select', { class: 'field', id: 'key-days', 'data-k': 'days', onchange: e => { o.days = +e.target.value; } }, DAYS.map(([v, t]) => h('option', { value: v, selected: v === o.days }, t))))),
      say, h('div', { class: 'actions' }, w.list?.length > 0 && btn('Annulla', () => { w.open = false; W.render(w); }, '', { 'data-k': 'undo' }), h('button', { type: 'submit', class: 'btn btn-main', 'data-k': 'make' }, 'Prepara la chiave'))));
  };

  // vita A: districts of a key (create.areas)
  const plots = o => { const L = app.game?.state.districts?.list || [], mine = app.mayor ? L : L.filter(d => app.me.areas?.ids?.includes(d.id)); o.areas = (o.areas || []).filter(id => mine.some(d => d.id === id)); return mine.length > 0 && h('fieldset', { class: 'pick' }, h('legend', null, 'Quartieri in cui può fare tutto (se vuoi)'), mine.map(d => h('label', null, h('input', { type: 'checkbox', checked: o.areas.includes(d.id), 'data-k': `a-${d.id}`, onchange: e => { o.areas = e.target.checked ? [...o.areas, d.id] : o.areas.filter(q => q !== d.id); } }), h('span', null, d.name)))); };

  // vita B: name of the model of a key (create.model)
  const modelField = o => app.game?.state.challenge && h('div', { class: 'form-row' }, h('label', { for: 'key-model' }, 'Che modello è (se vuoi)'), h('input', { class: 'field', id: 'key-model', type: 'text', maxlength: 40, value: o.model || '', placeholder: 'Si legge accanto al risultato', autocomplete: 'off', 'data-k': 'model', oninput: e => { o.model = e.target.value; } }));

  const card = (k, w) => {
    const a = C.g.people.agents?.find(q => q.id === k.id), last = lastOf(C.g.log, k.id), wait = [...C.g.proposals.values()].filter(p => p.by.id === `k${k.id}`).length, live = a ? a.depts : k.depts, mode = MODES.find(m => m[0] === k.mode)[1].toLowerCase();
    return h('li', null, h('div', { class: 'grow' }, h('b', null, k.name), h('div', { class: 'key-depts' }, live.length ? live.map(d => h('span', null, badge(d, 16), DEPARTMENTS[d].name)) : 'Nessun settore: chi l’ha fatta non ne ha più.'), h('small', null, [`${mode[0].toUpperCase()}${mode.slice(1)}`, k.mode !== 'guarda' && `questo mese ${money(a?.spent || 0)}${k.ceiling !== undefined ? ` di ${money(k.ceiling)}` : ''}`, untilText(k.until), k.by !== C.you && `di ${k.byName}`].filter(Boolean).join(' · ')), h('div', { class: 'key-last' }, last ? h('small', null, `Ultimo lavoro, ${last.date}: ${last.text}`) : h('small', null, 'Nessun lavoro nelle ultime righe del registro.'), last && quote(last.why), wait > 0 && h('small', null, `${wait === 1 ? 'Una sua proposta aspetta' : `${wait} sue proposte aspettano`} una risposta.`))),
      h('div', { class: 'actions' }, btn('Fermala subito', async e => { e.currentTarget.disabled = true; const r = await srv.act(app.city, 'keys', { revoke: k.id }); if (!r.ok) { fail(r); return again(w); } w.list = r.data.keys; app.audio.play('paper'); app.toast({ slot: 'key', text: `${k.name} è ferma. I lavori che ha fatto restano.`, tone: 'good' }); again(w); }, 'btn-danger', { 'data-k': `stop-${k.id}`, 'aria-label': `Ferma subito ${k.name}` })));
  };

  W.define('keys', {
    title: 'Affida un settore a un programma', icon: 'program', width: 560, help: 'council',
    build(b, _, w) {
      if (!C.g) return; if (!C.seats.length) return void b.append(h('p', { class: 'empty' }, 'Si può affidare solo un settore che si tiene. Chiedine uno al sindaco.')); if (w.of !== app.city) { w.of = app.city; w.list = w.born = w.o = null; w.open = false; } if (w.born) return born(b, w);
      b.append(h('p', null, 'Un programma, anche un modello linguistico, può occuparsi di un settore al posto tuo. Entra con una chiave che apre solo quello.')); if (!w.list) { b.append(waiting()); if (!w.asked) { w.asked = true; load(w); } return; }
      const mine = w.list.filter(k => k.by === C.you).length; if (w.list.length) b.append(h('ul', { class: 'cards keys' }, w.list.map(k => card(k, w)))); if (w.open || !w.list.length) { b.append(h('h3', { class: 'sec' }, 'Una chiave nuova')); form(b, w); } else b.append(mine < MOST ? h('div', { class: 'actions left' }, btn('Un’altra chiave', () => { w.open = true; W.render(w); }, 'btn-main', { 'data-k': 'new' })) : h('p', { class: 'q-note' }, `Hai già ${MOST} chiavi in questa città: per farne un’altra ferma una di queste.`));
    },
  });
}
