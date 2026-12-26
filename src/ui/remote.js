// «Comando esterno»: a script or a language model plays in this same city, beside the person, with what the person allows.
// Off until somebody switches it on, and off again at every reload. Everything runs through the command layer in src/api; here are the consent, the
// connection to the local server, the readable log and window.poggiomare. Texts coming from outside only ever become text nodes.
import './remote.css';
import { h, btn, toggle, segmented, money, fmt, cleanText } from './dom.js';
import { listSaves, getSave, putSave } from './store.js';
import { parseCode } from '../api/pair.js';

const PREFS = 'poggiomare.comando', LIMITS = [500, 1000, 2500, 5000, 10000, 25000], USUAL = 1000, SAFE = 'aiuto-'; // USUAL: a month of careful building in a small town, never the whole till
/** «No ceiling» is remembered only when the person chose it: until then there is one. */
const readPrefs = () => { let p = {}; try { p = JSON.parse(localStorage.getItem(PREFS)) || {}; } catch { /* first time, or storage denied */ } return { level: ['look', 'suggest', 'act'].includes(p.level) ? p.level : 'suggest', limit: p.limit === 'none' ? null : LIMITS.includes(p.limit) ? p.limit : USUAL, time: p.time !== false }; };
/** Puts the panel, the pill and window.poggiomare in a running App. Returns the controller. */
export function installRemote(app) { return (app.remote ||= new Remote(app)); }

class Remote {
  constructor(app) {
    this.app = app; this.prefs = readPrefs(); this.on = false; this.text = ''; this.link = 'off'; this.why = ''; this.showMine = false; this.pill = null; this.api = null; this.subs = new Set(); const self = this;
    app.windows.define('remote', { title: 'Comando esterno', icon: 'bubble', width: 520, live: 'remote', build: b => this.build(b) });
    app.on('game', () => { if (this.api) this.follow(); }); addEventListener('pagehide', () => this.close(1001));
    window.poggiomare = Object.freeze({
      /** poggiomare.call('status') -> Promise<{ok, command, data | error}>. Acting needs the permission given in the panel. */
      call: async (name, input) => (await this.ready()).as('console', { local: true }).call(name, input), commands: async () => (await this.ready()).describe(), guide: async () => (await this.ready(), self.M.GUIDE), on(fn) { self.subs.add(fn); self.ready(); return () => self.subs.delete(fn); }, open: () => app.windows.show('remote'),
    });
  }
  get game() { return this.app.playing && !this.app.visiting && !this.app.gulf?.parked ? this.app.game : null; }
  /** The command layer, fetched the first time it is needed. */
  ready() {
    return this.loading ||= import('../api/index.js').then(M => { this.M = M; this.guard = new M.Guard({ enabled: this.on, ...this.prefs }); this.api = new M.CityApi(null, { actor: 'console', local: true, getGame: () => this.game, host: this.host(), guard: this.guard, live: true }); this.room = this.api.room; this.room.onChange(w => { if (w === 'proposal') this.asked(); this.refresh(); }); this.follow(); return this.api; }).catch(e => { this.loading = null; throw e; });
  }
  /** Starts the logbook of the city now open, and passes its lines on. */
  follow() { this.unfollow?.(); this.unfollow = null; const g = this.game; if (!g) return; this.book = this.M.journalOf(g); this.unfollow = this.book.subscribe(e => { this.send({ t: 'event', event: e }); for (const f of [...this.subs]) { try { f(e); } catch (x) { console.warn(x); } } if (e.kind === 'note' && e.actor && Date.now() - (this.said || 0) > 6000 && !this.app.windows.open.has('remote')) { this.said = Date.now(); this.app.toast({ slot: 'remote', text: `${e.actor}: ${e.text}`, tone: 'info', ...(Number.isFinite(e.x) ? { x: e.x, y: e.y } : {}) }); } if (e.actor) this.refresh(); }); this.room.expire(); this.tellCity(); this.refresh(); }
  tellCity() { this.send({ t: 'city', city: this.game ? { name: this.game.state.name } : null }); }

  /** What this page can do for the commands: its own saves, its own way to open a city, its camera. */
  host() {
    const app = this.app, keep = async () => { if (app.playing && !app.editing && app.game?.state.population > 0 && !(await app.autosave(true))) throw new this.M.ApiError('refused', 'La copia della città aperta non è riuscita: non la chiudo.', 'La persona liberi spazio nel browser o esporti la città in un file, poi riprova.'); }, open = async f => { await keep(); const g = await f(); if (!g) throw new this.M.ApiError('busy', 'Il gioco sta già aprendo una città.', 'Riprova tra qualche secondo.'); return g; };
    return {
      kind: 'pagina', region: () => { const g = app.gulf; return g && !app.visiting ? { view: g.view, me: g.me, online: g.client.online, link: g.client.link, drives: g.drives, run: op => g.client.op(op) } : null; }, newGame: ({ editor, ...o }) => open(() => app.start(o, { tutorial: false, editor })), load: async id => { const r = await getSave(id); return r ? open(() => app.load(r.data)) : null; }, found: () => app.found(),
      // names given from outside live apart from the person's own copies, and can never replace them
      save: async (id = this.M.slug(app.game.state.name)) => { id = id.startsWith(SAFE) ? id : (SAFE + id).slice(0, 60); const old = (await listSaves()).filter(r => r.id.startsWith(SAFE)); if (old.length >= 10 && !old.some(r => r.id === id)) throw new this.M.ApiError('busy', 'Ci sono già dieci salvataggi fatti da fuori.', 'Riusa uno dei nomi in saves, oppure chiedi alla persona di toglierne qualcuno.'); app.notch(); const r = await putSave(id, app.game.save(), await app.thumb()); app.windows.refresh('saves'); return { id: r.id }; },
      saves: async () => (await listSaves()).map(r => ({ id: r.id, saved_at: new Date(r.saved).toISOString(), automatic: !!r.auto, ...r.meta, month: r.meta.month + 1 })),
      focus: (x, y, zoom) => { if (zoom) app.view.focus(x + 0.5, y + 0.5, { animate: !app.settings.reducedMotion, dist: zoom }); else app.jump(x, y); }, overlay: id => app.setOverlay(id),
      setOption: (k, v) => { if (k === 'disasters') app.set(k, v); },
      screenshot: async width => { if (document.hidden) return null; const src = app.view?.screenshot(); if (!src) return null; const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'), k = Math.min(1, width / i.width); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return { image: c.toDataURL('image/jpeg', 0.8).split(',')[1], mime: 'image/jpeg', width: c.width, height: c.height }; },
    };
  }

  // ---- consent
  async enable(v) { if (v) { try { await this.ready(); } catch { this.app.toast({ text: 'Il comando esterno non si è caricato: controlla la connessione e riprova.', tone: 'bad' }); this.show(); return; } } this.on = v; if (this.guard) { this.guard.enabled = v; this.guard.paused = false; } if (!v) { this.room?.halt('la persona ha spento il comando esterno'); this.close(); } this.show(); }
  pause(v) { this.guard.paused = v; if (v) this.room.halt('la persona ha messo in pausa il comando esterno'); this.app.say(v ? 'Comando esterno in pausa' : 'Comando esterno ripreso'); this.show(); }
  prefer(k, v) { this.prefs[k] = v; if (this.guard) this.guard[k] = v; try { localStorage.setItem(PREFS, JSON.stringify({ ...this.prefs, limit: this.prefs.limit ?? 'none' })); } catch { /* only for this session */ } this.show(); }

  // ---- connection
  connect(text) {
    const c = parseCode(text); if (!c) { this.why = 'Il codice non è completo. È fatto così: 7341-ABCD-EFGH-JKLM-NPQR.'; this.show(); return; }
    this.close(); this.want = c; this.tries = 0; this.dial();
  }
  dial() {
    clearTimeout(this.again); const c = this.want; if (!c || !this.on) return; this.link = 'opening'; this.why = ''; this.show(); let ws; try { ws = new WebSocket(`ws://${c.host}:${c.port}/link`, ['poggiomare.v1', `pair.${c.code}`]); } catch { this.link = 'off'; this.want = null; this.why = 'Da questa pagina il browser non permette il collegamento.'; this.show(); return; } this.ws = ws; let opened = false; const calls = new Map();
    ws.onopen = () => { opened = true; this.tries = 0; this.link = 'on'; this.tellCity(); this.app.say('Collegato al server locale'); this.show(); };
    ws.onmessage = async e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (this.ws !== ws || !this.on) return; if (m?.t === 'cancel') { calls.get(m.id)?.abort(); return; } if (m?.t !== 'call') return;
      const stop = new AbortController(); calls.set(m.id, stop); const r = await this.api.as(cleanText(m.actor, 40) || 'aiutante').call(m.name, m.input, { signal: stop.signal }); calls.delete(m.id); let t; try { t = JSON.stringify({ t: 'result', id: m.id, result: r }); } catch { t = JSON.stringify({ t: 'result', id: m.id, result: { ok: false, command: m.name, error: { code: 'internal', message: 'Risposta non trasmissibile' } } }); } if (ws.readyState === 1) ws.send(t); };
    ws.onclose = e => {
      for (const c of calls.values()) c.abort(); calls.clear(); // nobody is there to read the answers
      if (this.ws !== ws) return; this.ws = null; this.link = 'off';
      if (e.code === 4001) { this.want = null; this.why = 'Un\'altra pagina ha preso questo collegamento.'; } else if (!opened && !this.tries) { this.want = null; this.why = 'Non riesco a collegarmi: controlla che «serve» sia avviato e che il codice sia quello stampato adesso.'; }
      else if (this.want && this.tries < 6) { this.link = 'opening'; this.why = 'Collegamento caduto: riprovo.'; this.again = setTimeout(() => this.dial(), 1000 * 2 ** this.tries++); } else { this.want = null; this.why = 'Il server si è chiuso.'; } this.show();
    };
  }
  close(code = 1000) { clearTimeout(this.again); this.want = null; const ws = this.ws; this.ws = null; this.link = 'off'; this.why = ''; ws?.close(code === 1001 ? undefined : code); }
  send(m) { if (this.ws?.readyState === 1 && this.on) this.ws.send(JSON.stringify(m)); }

  // ---- what the person sees
  refresh() { if (this.soon) return; this.soon = setTimeout(() => { this.soon = null; this.app.windows.refresh('remote'); this.paint(); }, 200); }
  show() { const w = this.app.windows.open.get('remote'); if (w) this.app.windows.render(w, true); this.paint(); }
  get waiting() { return this.room ? this.room.proposals.filter(p => p.status === 'waiting') : []; }
  asked() { const p = this.waiting.at(-1); if (!p || p.id === this.told) return; this.told = p.id; if (this.app.windows.open.has('remote')) return; this.app.toast({ slot: 'remote', text: `${p.actor} propone: ${this.words(p)}`, tone: 'info', action: 'Decidi', onAction: () => this.app.windows.show('remote'), ms: 14000 }); }
  paint() {
    const helpers = this.helpers(), show = this.on && this.app.playing && (this.link !== 'off' || helpers.length > 0); if (!show) { this.pill?.remove(); this.pill = null; return; }
    if (!this.pill) { this.pill = h('button', { type: 'button', id: 'remotePill', class: 'paper', onclick: () => this.app.windows.toggle('remote') }, h('i', { 'aria-hidden': 'true' }), h('span')); this.app.ui.append(this.pill); }
    const n = this.waiting.length, s = n ? 'wait' : this.guard.paused ? 'pause' : this.room.running ? 'busy' : 'on', t = n ? `${n === 1 ? 'Una proposta' : `${n} proposte`} da decidere` : s === 'pause' ? 'Aiutante in pausa' : helpers.length ? `Al lavoro con te: ${helpers.map(q => q[0]).join(', ')}` : 'Server collegato'; this.pill.dataset.s = s; if (this.pill.lastChild.textContent !== t) this.pill.lastChild.textContent = t; this.pill.setAttribute('aria-label', `Comando esterno. ${t}`);
  }
  helpers() { const now = Date.now(); return this.room ? [...this.room.actors].filter(([k, a]) => now - a.last < 300000 && (k !== 'console' || a.writes)).sort((a, b) => b[1].last - a[1].last).slice(0, 8) : []; }
  /** A proposal in plain words, as the command layer tells it. */
  words(p) { return p.text || p.command; }
  /** What saying yes costs, now and every year after. */
  price(p) { const now = p.cost ? `Costo ${money(p.cost)}` : 'Senza costo immediato', every = p.yearly > 0 ? (p.command === 'set_tax' ? `, poi circa ${money(p.yearly)} di entrate in meno l'anno` : `, poi ${money(p.yearly)} l'anno`) : p.yearly < 0 ? `, poi ${money(-p.yearly)} in meno l'anno` : ''; return `${now}${every}${p.why ? `. La richiesta ${p.why}` : ''}`; }
  look(p) { const j = p.command === 'batch' ? p.input.jobs[0] : p.input, x = j.x0 ?? j.x ?? j.points?.[0]?.[0], y = j.y0 ?? j.y ?? j.points?.[0]?.[1]; if (x === undefined) return null; return btn('Vedi', () => { this.app.jump(x, y); if (j.tool) { const q = this.app.game.preview(j); this.app.view.setCursor({ tiles: q.tiles, ok: q.ok, tool: j.tool }); } }); }
  async decide(p, yes) { const r = await this.room.decide(p.id, yes); const d = r?.result?.data; if (r?.status === 'failed') this.app.toast({ text: `Non si è potuto fare: ${r.result.error.message}`, tone: 'warn' }); else if (yes && r?.status === 'waiting') this.app.toast({ text: 'La proposta è cambiata nel frattempo: rileggila e conferma di nuovo.', tone: 'warn' }); else if (d?.complete === false) this.app.toast({ text: `Fatti ${d.done} lavori su ${d.of}: ${d.errors?.[0]?.error || 'gli altri non erano più possibili'}`, tone: 'warn' }); this.show(); }

  build(b) {
    const g = this.guard; b.append(toggle({ label: 'Permetti il comando esterno', desc: 'Un programma o un modello linguistico gioca in questa città insieme a te. Si spegne da solo quando chiudi o ricarichi la pagina.', value: this.on, onChange: v => this.enable(v) }));
    if (!this.on) { b.append(h('p', { class: 'note' }, 'Adesso è spento: nessuno può collegarsi. Il programma gira sul tuo computer e vede solo questa città.')); return; }
    const wait = this.waiting; if (wait.length) b.append(h('h3', null, 'Proposte da decidere'), wait.map(p => h('div', { class: 'rm-ask' }, h('p', null, h('b', null, p.actor), ' propone'), h('p', null, this.words(p)), h('p', null, h('small', null, this.price(p))), h('div', { class: 'rm-do' }, btn('Approva', () => this.decide(p, true), 'btn-main', { 'data-k': `si-${p.id}` }), btn('Rifiuta', () => this.decide(p, false), '', { 'data-k': `no-${p.id}` }), this.look(p)))));
    b.append(segmented({ label: 'Che cosa può fare', value: this.prefs.level, options: [['look', 'Solo guardare'], ['suggest', 'Chiedere a me'], ['act', 'Agire da solo']], onChange: v => this.prefer('level', v) }), h('p', null, h('small', null, { look: 'Legge mappa e conti e ti dà consigli. Non tocca nulla.', suggest: 'Prima di ogni lavoro o decisione ti chiede il permesso: vedi che cosa vuole fare e quanto costa, poi scegli Approva o Rifiuta. Senza il tuo sì non succede nulla.', act: 'Costruisce, demolisce e cambia tasse senza chiedere, fino al limite di spesa qui sotto. Per disastri, nuove città e salvataggi da aprire chiede comunque a te.' }[this.prefs.level])));
    if (this.prefs.level === 'act') { const s = this.game?.state, sel = h('select', { 'data-k': 'limite', onchange: e => this.prefer('limit', e.target.value ? +e.target.value : null) }, LIMITS.map(v => h('option', { value: v }, `${money(v)} al mese`)), h('option', { value: '' }, 'Nessun limite')); sel.value = this.prefs.limit ?? ''; b.append(h('div', { class: 'rm-money' }, h('label', null, 'Quanto può spendere', sel), s && h('small', null, `${this.prefs.limit === null ? `Può usare tutta la cassa. Spesi questo mese: ${money(g.report(s).spent_this_month)}` : `Restano ${money(g.left(s))} per questo mese`}${g.yearly(s) >= 1 ? `. Spese fisse che ha aggiunto: ${money(g.yearly(s))} l'anno, contate nel limite` : ''}`))); }
    if (this.prefs.level !== 'look') { b.append(toggle({ label: 'Può far passare il tempo', value: this.prefs.time, onChange: v => this.prefer('time', v) })); }

    b.append(h('h3', null, 'Collegamento'));
    if (this.link === 'on') b.append(h('div', { class: 'rm-state' }, h('p', null, h('b', null, 'Collegato'), ` al server ${this.want.host}:${this.want.port}`), btn('Scollega', () => { this.close(); this.show(); }, '', { 'data-k': 'scollega' })));
    else if (this.link === 'opening') b.append(h('div', { class: 'rm-state' }, h('p', { role: 'status' }, this.why || 'Mi collego…'), btn('Annulla', () => { this.close(); this.show(); }, '', { 'data-k': 'ferma' })));
    else b.append(h('ol', { class: 'rm-steps' }, h('li', null, 'Nella cartella del gioco avvia ', h('code', null, 'node bin/poggiomare.mjs serve')), h('li', null, 'Scrivi qui il codice che compare.')), h('form', { class: 'rm-link', onsubmit: e => { e.preventDefault(); this.connect(this.text); } }, h('label', null, 'Codice di collegamento', h('input', { type: 'text', 'data-k': 'codice', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 80, placeholder: '7341-ABCD-EFGH-JKLM-NPQR', value: this.text, 'aria-describedby': this.why ? 'rmWhy' : null, oninput: e => { this.text = e.target.value; } })), h('button', { type: 'submit', class: 'btn btn-main', 'data-k': 'collega' }, 'Collega')), this.why && h('p', { class: 'note bad', id: 'rmWhy', role: 'alert' }, this.why));
    const who = this.helpers(); b.append(who.length ? h('ul', { class: 'rows' }, who.map(([name, a]) => h('li', null, h('div', { class: 'grow' }, h('b', null, name), h('small', null, `${fmt(a.calls)} richieste, ${a.writes === 1 ? 'una azione' : `${fmt(a.writes)} azioni`}`))))) : h('p', null, h('small', null, this.link === 'on' ? 'Il server è pronto: nessun programma si è ancora fatto vivo.' : 'Nessun programma collegato.')));
    b.append(h('div', { class: 'actions' }, g.paused ? btn('Riprendi', () => this.pause(false), 'btn-main', { 'data-k': 'pausa' }) : btn('Metti in pausa', () => this.pause(true), '', { 'data-k': 'pausa' }), btn('Spegni e scollega', () => this.enable(false), 'btn-danger', { 'data-k': 'spegni' }))); if (g.paused) b.append(h('p', { class: 'note' }, 'In pausa: può guardare, non agire.'));

    const list = (this.book?.list || []).filter(e => e.actor && (this.showMine || e.actor !== this.M.PERSON)).slice(-40).reverse(); b.append(h('h3', null, 'Che cosa ha fatto'), toggle({ label: 'Mostra anche le mie azioni', value: this.showMine, onChange: v => { this.showMine = v; this.show(); } }));
    b.append(list.length ? h('ol', { class: 'rm-log' }, list.map(e => h('li', { class: e.actor === this.M.PERSON ? 'is-mine' : null }, h('div', { class: 'grow' }, h('b', null, e.text), h('small', null, `${e.actor === this.M.PERSON ? 'Tu' : e.actor}, ${e.date}${e.cost > 0 ? `, ${money(e.cost)}` : e.cost < 0 ? `, resi ${money(-e.cost)}` : ''}`)), Number.isFinite(e.x) && btn('Vai', () => this.app.jump(e.x, e.y), '', { 'aria-label': `Vai a ${e.text}`, 'data-k': `vai-${e.seq}` })))) : h('p', { class: 'empty' }, 'Ancora nulla.'));
    b.append(h('p', null, h('small', null, 'Annulla (Z) toglie l\'ultimo lavoro fatto in città, tuo o dell\'aiutante. L\'aiutante può annullare solo i suoi.')));
  }
}
