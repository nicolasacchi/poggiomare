// The council: who takes care of what, the proposals, the register.
import { h, btn, money, fmt, roving } from '../dom.js';
import { icon } from '../icons.js';
import { DEPARTMENTS, DEPT_IDS } from '../../core/council/departments.js';
import { LINES, faces, florins, lines, priceText, ageText, deciders, spotOf, seatsOf } from './logic.js';
import { badge, program, quote } from './parts.js';
import { officeOf, whenText } from '../../core/life/politics.js';
const TABS = [['chi', 'Chi fa che cosa'], ['proposte', 'Proposte'], ['registro', 'Registro']], PAGE = 40;

export function councilWindow(app) {
  const W = app.windows, C = app.council, srv = app.server, fail = r => { app.audio.play('error'); app.toast({ text: r.error.text, tone: 'bad', ms: 8000 }); return false; };
  const act = async (name, json) => { const r = await srv.act(app.city, name, json); if (!r.ok) return fail(r); srv.list(); return r.data; };

  /** Everybody by number of people, shown before it is done. */
  const split = async () => {
    const r = await act('seats', {}); if (!r) return; const names = new Map(C.g.people.members.map(m => [m.id, m.id === C.you ? 'Tu' : m.name])), by = new Map(); for (const d of DEPT_IDS) { const id = r.suggestion[d]; by.set(id, [...(by.get(id) || []), DEPARTMENTS[d].name]); }
    if (!(await W.confirm({ title: `Dividere fra ${names.size}?`, icon: 'people', text: [...by].map(([id, l]) => `${names.get(id) || '?'}: ${l.join(', ')}`).join('. ') + '.', ok: 'Dividi così' }))) return; if (await act('seats', { seats: r.suggestion })) { app.audio.play('paper'); app.toast({ slot: 'seat', text: 'Settori divisi. Puoi cambiarli quando vuoi.', tone: 'good' }); }
  };
  const seat = async (d, id) => { if (await act('seats', { seats: { [d]: id } })) app.audio.play('paper'); };

  const people = (b, w) => {
    const g = C.g, P = g.people, mayor = app.mayor, all = P.members || [], here = new Set(P.here.map(p => p.id)), books = P.books || {}, agents = P.agents || [], idle = all.filter(m => !m.mayor && !seatsOf(P, m.id).length);
    b.append(inOffice(), h('p', null, mayor ? 'Affida ogni settore a una persona. Quelli che non affidi restano a te.' : 'Usi gli strumenti dei tuoi settori. Per gli altri mandi una proposta.'), mayor && all.length > 1 && h('div', { class: 'actions left' }, btn(`Dividi fra ${all.length} persone`, split, 'btn-sea', { 'data-k': 'split' })));
    b.append(h('ul', { class: 'depts' }, DEPT_IDS.map(d => {
      const D = DEPARTMENTS[d], s = P.seats[d], q = books[d] || {}, me = s.id === C.you, bots = agents.filter(a => a.depts.includes(d)), used = q.ceiling === undefined ? 0 : q.ceiling - q.left, share = q.ceiling ? Math.min(1, used / q.ceiling) : q.ceiling === 0 ? 1 : 0, draft = w.caps ||= {};
      const cap = app.governs && h('input', { class: 'field', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'nessuno', value: draft[d] ?? (q.ceiling === undefined ? '' : fmt(q.ceiling)), 'aria-label': `Tetto al mese di ${D.name}, in fiorini`, 'data-k': `cap-${d}`, maxlength: 14, oninput: e => { draft[d] = e.target.value; }, onchange: async e => {
        const v = florins(e.target.value); delete draft[d]; if (v === undefined) { app.toast({ text: 'Il tetto è un numero di fiorini. Vuoto vuol dire nessun tetto.', tone: 'warn' }); return W.render(w); } if (v === (q.ceiling ?? null)) return; w.force = true; if (await act('ceiling', { ceilings: { [d]: v } })) { app.audio.play('coin'); app.toast({ slot: 'cap', text: v === null ? `${D.name}: nessun tetto.` : `${D.name}: al massimo ${money(v)} al mese.`, tone: 'good' }); }
      } });
      return h('li', { class: me ? 'is-mine' : '' }, badge(d, 24), h('div', { class: 'grow' }, h('b', null, D.name), h('small', null, D.motto)),
        mayor ? h('label', { class: 'dept-who' }, h('small', null, 'Se ne occupa'), h('select', { class: 'field', 'aria-label': `Chi si occupa di ${D.name}`, 'data-k': `seat-${d}`, onchange: e => { w.force = true; seat(d, e.target.value || null); } }, h('option', { value: '', selected: me }, 'Tu'), all.filter(m => !m.mayor).map(m => h('option', { value: m.id, selected: s.id === m.id }, m.name)))) : h('div', { class: 'dept-who is-text' }, h('b', null, me ? 'Tu' : s.name), h('small', null, me ? 'sei qui' : here.has(s.id) ? 'è qui' : 'non c’è')),
        app.governs && h('label', { class: 'dept-cap' }, h('small', null, 'Tetto al mese'), cap),
        h('div', { class: 'dept-sum' }, h('small', null, `Questo mese ${money(q.spent || 0)}`, q.yearly ? `, ${q.yearly > 0 ? 'e in più' : 'e in meno'} ${money(Math.abs(q.yearly))} l’anno` : '', q.ceiling !== undefined ? `. Restano ${money(q.left)} di ${money(q.ceiling)}` : ''), q.ceiling !== undefined && h('div', { class: 'meter ' + (share >= 0.85 ? 't-bad' : 't-ok'), role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(share * 100), 'aria-label': `Tetto usato, ${D.name}` }, h('i', { style: { width: share * 100 + '%' } })), bots.map(a => h('small', { class: 'dept-bot' }, icon('program', 15), `${a.name} ${{ guarda: 'guarda', propone: 'propone', agisce: 'agisce' }[a.mode]}`))));
    })), h('p', { class: 'q-note' }, 'Il tetto conta il prezzo dei lavori e un dodicesimo di quello che costano ogni anno.')); plots(b, w); // vita A
    b.append(h('h3', { class: 'sec' }, 'Chi c’è'), h('ul', { class: 'rows co-people' }, [{ id: C.you, name: `${g.you.name} (tu)`, here: true, mayor }, ...faces(P, C.you)].map(f => { const l = seatsOf(P, f.id); return h('li', null, badge(l[0] || null, 20), h('div', { class: 'grow' }, h('b', null, f.name), h('small', null, [f.mayor && 'Sindaco', l.length ? l.map(d => DEPARTMENTS[d].name).join(', ') : 'ancora nessun settore'].filter(Boolean).join('. '))), h('span', { class: 'tone-pill ' + (f.paused ? 'warn' : f.here ? 'good' : '') }, f.paused ? 'ha messo in pausa' : f.here ? 'è qui' : 'non c’è')); })),
      idle.length > 0 && mayor && h('p', { class: 'note warn' }, `${idle.map(m => m.name).join(', ')}: senza un settore si può solo guardare.`), h('div', { class: 'actions left' }, mayor && btn('Invita qualcuno', () => W.show('invite'), '', { 'data-k': 'invite' }), C.seats.length > 0 && btn('Affida un settore a un programma', () => W.show('keys'), '', { 'data-k': 'keys' })));
  };

  // vita A: districts entrusted to a person (app.server.act(app.city, 'areas', { areas }), only app.mayor), beside his departments
  const plots = (b, w) => {
    const L = app.game?.state.districts?.list || [], who = (C.g.people.members || []).filter(m => !m.mayor); if (!app.mayor || !L.length || !who.length) return; const edit = w.plots ||= {};
    b.append(h('h3', { class: 'sec' }, 'Quartieri affidati'), h('p', { class: 'q-note' }, 'Dentro i suoi quartieri una persona usa tutti gli strumenti, anche quelli degli altri settori. Fuori valgono i settori.'), h('ul', { class: 'co-plots' }, who.map(m => {
      const now = m.areas?.ids || [], e = edit[m.id], ids = e?.ids || now, cap = e ? e.cap : m.areas?.ceiling === undefined ? '' : fmt(m.areas.ceiling), change = o => { edit[m.id] = { ids, cap, ...o }; W.render(w); };
      const save = async () => { const c = florins(cap); if (c === undefined) return app.toast({ text: 'Il tetto è un numero di fiorini. Vuoto vuol dire nessun tetto.', tone: 'warn' }); w.force = true; if (!(await act('areas', { areas: { [m.id]: ids.length ? { ids, ...(c === null ? {} : { ceiling: c }) } : null } }))) return; delete edit[m.id]; app.audio.play('paper'); app.toast({ slot: 'seat', text: ids.length ? `${m.name} si occupa di ${L.filter(d => ids.includes(d.id)).map(d => d.name).join(', ')}.` : `${m.name} non ha più quartieri.`, tone: 'good' }); W.render(w); };
      return h('li', null, h('details', { open: !!e, ontoggle: v => { if (v.target.open && !edit[m.id]) edit[m.id] = { ids, cap }; else if (!v.target.open) delete edit[m.id]; } }, h('summary', { 'data-k': `plot-${m.id}` }, h('b', null, m.name), h('small', null, now.length ? L.filter(d => now.includes(d.id)).map(d => d.name).join(', ') : 'nessun quartiere')),
        h('fieldset', { class: 'pick' }, h('legend', { class: 'sr' }, `Quartieri di ${m.name}`), L.map(d => h('label', null, h('input', { type: 'checkbox', checked: ids.includes(d.id), 'data-k': `plot-${m.id}-${d.id}`, onchange: v => change({ ids: v.target.checked ? [...ids, d.id] : ids.filter(q => q !== d.id) }) }), h('span', null, d.name)))),
        ids.length > 0 && h('label', { class: 'form-row' }, h('span', null, 'Tetto al mese (se vuoi)'), h('input', { class: 'field', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 14, value: cap, placeholder: 'nessuno', 'data-k': `plotcap-${m.id}`, 'aria-label': `Tetto al mese nei quartieri di ${m.name}, in fiorini`, oninput: v => { edit[m.id] = { ids, cap: v.target.value }; } })), h('div', { class: 'actions left' }, btn('Salva', save, 'btn-sea', { 'data-k': `plotsave-${m.id}` }))));
    })));
  };

  // vita B: who governs after a vote (app.governs may change the ceilings; seats, invitations and keys stay with app.mayor)
  const inOffice = () => { const s = app.game?.state, o = s && officeOf(s); return o && h('p', { class: 'note' }, h('b', null, o.rival ? `Vincola il programma di ${o.name}. ` : `Governa ${o.name}, fino al voto di ${whenText(s, o.until)}. `), o.rival ? 'Chi ha fondato la città resta alla scrivania.' : app.governs && !app.mayor ? 'Conti, tetti e risposte alle proposte sono tuoi. Settori e inviti restano a chi ha fondato la città.' : app.mayor ? 'Conti, tetti e risposte passano da lì. Settori, inviti e chiavi restano a te.' : 'Conti, tetti e risposte alle proposte passano da lì.'); };

  const row = (p, kind) => {
    const at = spotOf(p), busy = f => async e => { e.currentTarget.disabled = true; await f(); }; return h('li', { style: { '--dc': DEPARTMENTS[p.to].col } }, h('div', { class: 'prop-what' }, badge(p.to, 22), h('div', null, h('b', null, p.text), h('small', null, kind === 'own' ? '' : `${p.by.name} (${DEPARTMENTS[p.from]?.name || 'consiglio'}) `, p.by.agent && program(), ` ${priceText(p)}. ${ageText(p, C.g.state.totalDays)}.`))), quote(p.why), p.note && h('p', { class: 'note warn' }, p.note), kind !== 'ask' && h('small', null, `Decide ${deciders(p, C.g.people)}.`),
      h('div', { class: 'actions' }, at && btn('Guarda', () => C.open(p), kind === 'ask' ? 'btn-sea' : '', { 'data-k': `see-${p.id}`, 'aria-label': `Guarda sulla mappa: ${p.text}` }), kind === 'own' && btn('Ritira', busy(() => C.withdraw(p)), '', { 'data-k': `take-${p.id}` }), kind === 'ask' && [btn('Rifiuta', async () => { const why = await W.confirm({ title: `Dire di no a ${p.by.name}?`, text: p.text, ok: 'Manda il no', cancel: 'Indietro', input: { label: 'Perché no (se vuoi)', placeholder: 'Perché no (se vuoi)', max: 200 } }); if (why !== null) C.answer(p, false, why); }, '', { 'data-k': `no-${p.id}` }), btn('Va bene', () => C.answer(p, true), 'btn-main', { 'data-k': `yes-${p.id}` })]));
  };
  const proposals = b => {
    const { ask, own, other } = C.sorted(), sec = (t, l, kind) => l.length > 0 && [h('h3', { class: 'sec' }, t), h('ul', { class: 'cards props' }, l.map(p => row(p, kind)))]; b.append(!ask.length && h('p', { class: 'empty' }, 'Nessuna proposta aspetta la tua risposta.'), sec('Aspettano te', ask, 'ask'), sec('Aspetti tu', own, 'own'), sec('Fra gli altri', other, 'other'));
    const over = C.ended.filter(o => o.says); if (over.length) b.append(h('h3', { class: 'sec' }, 'Com’è andata'), h('ul', { class: 'rows' }, over.map(o => h('li', null, icon(o.state === 'done' ? 'check' : 'close', 21), h('div', { class: 'grow' }, o.says))))); if (!ask.length && !own.length && !other.length) b.append(h('p', { class: 'q-note' }, 'Per proporre un lavoro apri «Degli altri» fra gli strumenti e disegnalo: chi decide lo vede sulla mappa.'));
  };

  const register = (b, w) => {
    const what = w.what ||= 'work', l = lines(C.g.log, what), most = w.most ||= PAGE, f = h('input', { class: 'field', type: 'text', maxlength: 240, value: w.text || '', 'aria-label': 'Messaggio per il consiglio', placeholder: 'Scrivi al consiglio', 'data-k': 'note', autocomplete: 'off', oninput: e => { w.text = e.target.value; } });
    b.append(C.seats.length > 0 && h('form', { class: 'co-say', onsubmit: async e => { e.preventDefault(); const text = f.value.trim(); if (!text) return; const r = await app.act('note', { text }); if (!r.ok) return; w.text = ''; f.value = ''; w.what = what === 'work' ? 'work' : what; f.blur(); W.render(w); w.body.querySelector('[data-k=note]')?.focus({ preventScroll: true }); } }, f, h('button', { type: 'submit', class: 'btn btn-sea', 'data-k': 'send' }, 'Manda')),
      h('div', { class: 'checks', role: 'group', 'aria-label': 'Che cosa mostrare' }, LINES.map(([id, t]) => h('button', { type: 'button', 'data-k': `w-${id}`, 'aria-pressed': String(what === id), onclick: () => { w.what = id; w.most = PAGE; W.render(w); } }, t))));
    b.append(l.length ? h('ol', { class: 'log' }, l.slice(0, most).map(e => h('li', { class: `log-${e.kind}` }, e.dept ? badge(e.dept, 18) : h('span', { class: 'dept-badge is-plain' }, icon(e.kind === 'note' ? 'bubble' : e.agent ? 'program' : e.by ? 'person' : 'news', 18)), h('div', { class: 'grow' }, h('p', null, e.by && h('b', null, e.who === C.you ? 'Tu' : e.by), e.agent && program(), e.by ? ' ' : '', e.kind === 'note' ? `«${e.text}»` : e.text), e.why && quote(e.why), h('small', null, [e.date, e.cost ? (e.cost > 0 ? money(e.cost) : `rimborso ${money(-e.cost)}`) : null, e.yes && `con il sì di ${e.yes}`].filter(Boolean).join(' · '))),
      Number.isFinite(e.x) && h('button', { type: 'button', class: 'ib', 'data-k': `go-${e.seq}`, 'aria-label': `Vai: ${e.text}`, title: 'Vai', onclick: () => { const o = C.g.world; app.jump(e.x + o.ox, e.y + o.oy); } }, icon('eye', 21))))) : h('p', { class: 'empty' }, 'Ancora nulla.'), l.length > most && btn('Più indietro', () => { w.most = most + PAGE; W.render(w); }, '', { 'data-k': 'more' }));
  };

  W.define('council', {
    title: 'Il consiglio', icon: 'people', width: 660, help: 'council',
    build(b, a, w) {
      if (!C.on) return void b.append(h('p', null, 'Governi da solo: tutti gli strumenti sono tuoi. Se inviti qualcuno potrete dividervi i settori.'), h('div', { class: 'actions left' }, app.mayor && btn('Invita qualcuno', () => W.show('invite'), 'btn-main', { 'data-k': 'invite' }), btn('Affida un settore a un programma', () => W.show('keys'), '', { 'data-k': 'keys' }))); const tab = a?.tab || 'chi', n = C.sorted().ask.length; w.title.textContent = { chi: 'Chi si occupa di che cosa', proposte: 'Proposte', registro: 'Registro' }[tab];
      const bar = h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([id, t]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === id), 'data-k': `t-${id}`, onclick: () => { w.arg = { tab: id }; W.render(w); w.body.scrollTop = 0; } }, t, id === 'proposte' && n ? h('span', { class: 'tab-n' }, String(n)) : ''))); roving(bar); b.append(bar);
      if (tab === 'proposte') proposals(b); else if (tab === 'registro') register(b, w); else people(b, w);
    },
  });
}
