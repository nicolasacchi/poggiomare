# Collegare la città contemporanea al gioco

I moduli in `src/core/modern/` funzionano da soli (`attach.js` li appende a una partita per le prove). Per farli entrare nel gioco servono piccole modifiche a file esistenti, tutte raccolte in uno script.

## In breve

1. Aspettare che gli altri abbiano finito con `src/core`, `scripts` e `DESIGN.md`.
2. `node scripts/modern_wire.mjs .` controlla soltanto. Deve dire `impossibili: 0`. Se un punto è cambiato lo nomina e non scrive nulla: applicare quella modifica a mano dall'elenco qui sotto.
3. `node scripts/modern_wire.mjs . --write` applica le modifiche. Ripeterlo non fa danni.
4. `node scripts/model_table.mjs --write` aggiorna la tabella dei costi in DESIGN.md, che una prova confronta.
5. Collegare anche le mappe del rendering (vedi sotto), altrimenti fallisce la prova «colours every overlay» di `tests/render_scene.test.js`.
6. `npx vitest run --maxWorkers=2`.

## Mappe

Il catalogo riceve cinque mappe nuove: `charge, fibre, mobile, heat, rent`. I valori sono in `game.sim.modern.fields[id]` (0..255), **non** in `world`. `src/render/modern/overlay.js`, di chi cura il rendering, offre già `MODERN_LEGENDS`, `bindFields(world, game)` e `modernField(world, id)`: vanno uniti a `LEGENDS` e a `overlayColor` in `src/render/overlay.js` secondo le sue istruzioni. In `overlayColor` il valore va letto con `l.modern ? modernField(w, id)?.[i] ?? 0 : w[l.field][i]`. Le voci di legenda dell'interfaccia (`MAP_META`) si possono prendere da `name, low, high`.

## Interfaccia e API

Tutto è già pronto in italiano; basta mostrarlo.

* **Pannello**: `game.sim.modern.report()` dà le righe raggruppate; `act.tool` è lo strumento da selezionare, `act.ordinance` l'ordinanza da aprire.
* **Perché**: `game.sim.modern.effects().reasons` elenca `{key, value, why}`.
* **Grafico delle 24 ore**: `game.state.modern.grid.hours`. Serie per anno: `game.state.modern.history`.
* **Ispettore**: `game.sim.modern.describe(edificio)`; per una strada `roadDetail(x, y)`; per una persona `citizen(id)`, e `detail.where(id, ora)` per seguirla.
* **Ordinanze**: ogni voce nuova ha anche `then`, la frase sugli effetti nel tempo.
* **Edifici**: `reach` è il raggio in caselle di segnale o ricarica, `modern: true` li distingue.
* **Notizie**: escono già con `game.news()`; l'evento `'modern'` serve a chi vuole animazioni o suoni.
* **API per LLM**: `describe`, `citizen`, `roadDetail`, `report` ed `effects` restituiscono solo dati semplici, adatti a JSON.

## Cose da sapere

* `game.sim.modern` si crea in `alloc()`: esiste dal primo istante di ogni partita, anche caricata.
* Lo stato sta in `state.modern` e `save.js` lo conserva senza modifiche.
* `scripts/sim_policy.mjs` prova le ordinanze in una città del 2000, dove quasi tutte le nuove non sono ancora in vigore: per misurarle usare `scripts/modern_policies.mjs`.
* `m_heat`, `m_hydrogen` e `m_capture` consumano corrente: stanno tra i servizi e non tra le centrali, con spesa nel reparto energia.

## Le modifiche, una per una

<!-- modifiche:inizio -->

### `src/core/model.js`

Cercare:

~~~js
export const FLORIN_DAYS = 100,
~~~

Sostituire con:

~~~js
import { MODERN_INPUTS } from './modern/definitions.js';
export const FLORIN_DAYS = 100,
~~~

Cercare:

~~~js
};

// --- lots built by private citizens
~~~

Sostituire con:

~~~js
  ...MODERN_INPUTS, // the contemporary city, see modern/definitions.js
};

// --- lots built by private citizens
~~~

### `src/core/catalog.js`

Cercare:

~~~js
import { GREAT,
~~~

Sostituire con:

~~~js
import { modernBuildings, MODERN_ORDINANCES, MODERN_OVERLAYS } from './modern/definitions.js';
import { GREAT,
~~~

Cercare:

~~~js
  // --- honours: one each
~~~

Sostituire con:

~~~js
  ...modernBuildings(B),
  // --- honours: one each
~~~

Cercare:

~~~js
];
export const DISASTERS
~~~

Sostituire con:

~~~js
  ...MODERN_ORDINANCES,
];
export const DISASTERS
~~~

Cercare:

~~~js
waste:'Rifiuti',
};
~~~

Sostituire con:

~~~js
waste:'Rifiuti',
  ...MODERN_OVERLAYS,
};
~~~

### `src/core/sim/shared.js`

Cercare:

~~~js
  for (const o of ORDINANCES) if (state.ordinances[o.id]
~~~

Sostituire con:

~~~js
  for (const k in state.modern?.fx) out[k] = (out[k] || 0) + state.modern.fx[k];
  for (const o of ORDINANCES) if (state.ordinances[o.id]
~~~

### `src/core/sim/power.js`

Cercare:

~~~js
  return d.power * (b.legacy || 1) * Math.max(0, k);
~~~

Sostituire con:

~~~js
  return d.power * (b.legacy || 1) * Math.max(0, k) * (sim.modern?.output(b, w.wind) ?? 1);
~~~

Cercare:

~~~js
* climate * Math.max(0.3, 1 + sim.fx.power);
~~~

Sostituire con:

~~~js
* climate * Math.max(0.3, 1 + sim.fx.power) * (sim.modern?.load(b, d) ?? 1);
~~~

Cercare:

~~~js
/^pp_(solar|wind|wave|tidal)$/
~~~

Sostituire con:

~~~js
/^pp_(solar|wind|wave|tidal|offshore)$/
~~~

### `src/core/demo.js`

Cercare:

~~~js
let need = town.length * 16.5;
~~~

Sostituire con:

~~~js
let need = town.length * 16.5 * eveningPeak(year);
~~~

Cercare:

~~~js
import 
~~~

Sostituire con:

~~~js
import { eveningPeak } from './modern/energy.js';
import 
~~~

### `src/core/sim/index.js`

Cercare:

~~~js
import { weatherDay } from './weather.js';
~~~

Sostituire con:

~~~js
import { weatherDay } from './weather.js';
import { Modern } from '../modern/index.js';
~~~

Cercare:

~~~js
    this.tasks = []; this.current = null;
~~~

Sostituire con:

~~~js
    this.modern = new Modern(this.game);
    this.tasks = []; this.current = null;
~~~

Cercare:

~~~js
run(() => { weatherDay(this);
~~~

Sostituire con:

~~~js
run(() => { weatherDay(this); this.modern.daily();
~~~

Cercare:

~~~js
run(() => this.census());
~~~

Sostituire con:

~~~js
run(() => this.census()); run(() => this.modern.month());
~~~

Cercare:

~~~js
this.drain(eco.projectTask(this)); eco.publishBudget(this); eco.rateCredit(this); this.census();
~~~

Sostituire con:

~~~js
this.modern.settle(); this.drain(eco.projectTask(this)); eco.publishBudget(this); eco.rateCredit(this); this.census();
~~~

Cercare:

~~~js
this.growth.refill(); this.refreshBudget();
~~~

Sostituire con:

~~~js
this.growth.refill(); this.modern.settle(); this.monthlyFactors(true); this.refreshBudget();
~~~

Cercare:

~~~js
    this.dirtyUtilities = false;
  }
}
~~~

Sostituire con:

~~~js
    this.dirtyUtilities = false; this.modern.restore();
  }
}
~~~

### `src/core/sim/economy.js`

Cercare:

~~~js
import { defOf } from './shared.js';
~~~

Sostituire con:

~~~js
import { defOf } from './shared.js';
import { MODERN_LINES } from '../modern/definitions.js';
~~~

Cercare:

~~~js
grants: 'Contributi' }
~~~

Sostituire con:

~~~js
grants: 'Contributi', ...MODERN_LINES.income }
~~~

Cercare:

~~~js
construction: 'Costruzioni' }
~~~

Sostituire con:

~~~js
...MODERN_LINES.expense, construction: 'Costruzioni' }
~~~

Cercare:

~~~js
const deptOf = d => d.service
~~~

Sostituire con:

~~~js
const deptOf = d => d.dept || (d.service
~~~

Cercare:

~~~js
waste: 'waste' }[d.cat];
~~~

Sostituire con:

~~~js
waste: 'waste' }[d.cat]);
~~~

Cercare:

~~~js
  inc.grants = regionalAid(state);
~~~

Sostituire con:

~~~js
  inc.grants = regionalAid(state); sim.modern?.bookYear(inc, exp);
~~~

### `src/core/sim/approval.js`

Cercare:

~~~js
export const ISSUES = {
~~~

Sostituire con:

~~~js
import { MODERN_ISSUES } from '../modern/definitions.js';
export const ISSUES = {
  ...MODERN_ISSUES,
~~~

Cercare:

~~~js
  let total = 0; for (const k in w) total += w[k];
~~~

Sostituire con:

~~~js
  Object.assign(w, sim.modern?.worries());
  let total = 0; for (const k in w) total += w[k];
~~~

### `src/core/sim/fields.js`

Cercare:

~~~js
[2100, 0.12]], year);
~~~

Sostituire con:

~~~js
[2100, 0.12]], year) * (state.modern?.fumes ?? 1);
~~~

Cercare:

~~~js
if (t) v -= t * 0.06;
~~~

Sostituire con:

~~~js
if (t) v -= t * 0.06 * (state.modern?.noise ?? 1);
~~~

### `src/core/sim/traffic.js`

Cercare:

~~~js
t_bus: BUS }
~~~

Sostituire con:

~~~js
t_bus: BUS, m_ebus: BUS }
~~~

### `src/core/sim/honours.js`

Cercare:

~~~js
'pp_deep', 'pp_fusion'
~~~

Sostituire con:

~~~js
'pp_deep', 'pp_fusion', 'pp_offshore', 'm_battery'
~~~

### `scripts/sim_policy.mjs`

Cercare:

~~~js
import { demandTask }
~~~

Sostituire con:

~~~js
import { MODERN_LEVERS } from '../src/core/modern/levers.js';
import { demandTask }
~~~

Cercare:

~~~js
festa_lampare: [['approval', 1], ['tourism', 1]],
~~~

Sostituire con:

~~~js
festa_lampare: [['approval', 1], ['tourism', 1]], ...MODERN_LEVERS,
~~~

<!-- modifiche:fine -->
