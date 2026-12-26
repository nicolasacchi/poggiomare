# La città contemporanea

Come funzionano auto elettriche, rete di 24 ore, sale dati, affitti, carbonio e caldo in Poggiomare. I moduli stanno in `src/core/modern/`, le prove in `tests/modern-*.test.js`.
Vale la regola di DESIGN.md: i numeri partono da grandezze fisiche (metri, addetti, MWh, chilometri) e non sono ripresi da altri giochi. Dove una grandezza è una stima di gioco, qui è detto.

## Come gira

`sim.modern` (classe `Modern`) lavora una volta al mese a piccole fette e una volta al giorno per caldo e guasti. Scrive tutto in `game.state.modern`, quindi nel salvataggio; le cinque mappe (`fields.charge, fibre, mobile, heat, rent`) si ridisegnano al caricamento. Ha una sua sequenza casuale (`mem.rng`): guasti e intrusioni non spostano il caso del resto della simulazione.

| Metodo | A cosa serve |
|---|---|
| `month()`, `daily()`, `settle()` | lavoro del mese, del giorno, assestamento di una città nuova |
| `load(b, d)`, `output(b, vento)` | fattori per domanda e produzione di corrente |
| `bookYear(inc, exp)`, `worries()` | voci di bilancio e motivi del sondaggio |
| `effects()` | tutti gli effetti del mese, ognuno con la sua causa scritta |
| `report()` | righe in italiano per il pannello: `{id, group, title, value, tone, text, act}`; `act` è un consiglio già possibile quest'anno, o `null` |
| `describe(edificio)`, `citizen(id)`, `roadDetail(x, y)` | il dettaglio su richiesta |
| `detail.where(id, ora)`, `detail.sample(n)` | dov'è una persona a un'ora; alcuni residenti da cui cominciare |

Eventi: `'modern' {kind, title, text, tone, x?, y?}` con `kind` tra `ev, remote, carbon, datacenter, gridPeak, curtailed, rent, noFibre, computeShort, carbonHigh, heatwave, attack, outage, outageEnd`.

## Edifici

I prezzi escono da `derive()` come per tutti gli altri; gli ingressi sono in `definitions.js`, la tabella completa è in DESIGN.md dopo il collegamento. L'anno è quello del primo uso reale più il tempo per arrivare in un piccolo golfo.

| Edificio | Che cosa fa | Il suo prezzo nascosto |
|---|---|---|
| Parco di accumulatori | 40 MW per quattro ore | dura 18 anni; dopo giorni fermi e coperti resta vuoto |
| Vento al largo | vento più regolare | solo sulla costa |
| Reattore da cantiere | 220 MW sempre uguali | costa quanto una grande centrale, a parità di MW |
| Casa del calore | scalda e rinfresca 9.000 persone entro 13 caselle | 14 MW, la metà se vicina a una sala dati |
| Officina dell'idrogeno | compra la corrente che nessuno vuole | senza avanzi lavora poco |
| Setaccio dell'aria | toglie 3.800 t l'anno | 34 MW per poche tonnellate: conviene dal 2050, a chi supera ancora il tetto |
| Piazzale di ricarica | ricarica per 1.400 auto di chi non ha cortile | serve quando le auto elettriche ci sono |
| Rimessa dei bus elettrici | trasporto pubblico senza fumo | costa più della rimessa a gasolio |
| Posteggio condiviso | meno auto di proprietà entro 7 caselle | – |
| Presa di banchina | navi spente al molo, corrente venduta | inutile senza porto |
| Centro pacchi | giri di consegna più pieni, 64 posti | toglie valore alle case vicine |
| Armadio dei pacchi | una fermata invece di trenta | serve chi abita entro 8 caselle |
| Pista dei droni | medicine e pacchi leggeri in volo | ronzio: consenso in calo |
| Centrale della fibra, Antenna | copertura di case e uffici | l'antenna toglie valore |
| Sala dati | 46 MW di macchine: 13 ƒ l'anno per MW affittato | 60 MW, molta acqua, 34 addetti; senza fibra vale il 15%, senza acqua il 45% |
| Sala dati sommersa | 24 MW, raffreddata dal mare | solo sulla costa |
| Sala di regia | fino al 5% di code in meno, guasti più corti | rende secondo gli abitanti serviti |
| Fucina delle imprese | domanda di botteghe e officine | poco utile dove si è studiato poco |
| Orto a piani | 4.200 pasti al giorno, più salute | 16 MW |

## Strade

* **Auto elettriche.** Un'auto dura 12 anni: ogni mese cambia 1/144 del parco. La quota di elettriche tra le nuove segue l'anno (3,5% nel 2018, 46% nel 2030, 92% nel 2045) e si sposta con copertura di ricarica, reddito, tasse, contributi e centro a motori spenti. Ogni auto fa 12.000 km a 0,17 kWh.
* **Ricarica.** Chi abita in case basse ha una presa in cortile; chi sta nei palazzi dipende dai piazzali.
* **Effetti.** Meno fumo (`fumes`), meno rumore sul valore delle case (`noise`), più corrente alle sette di sera, salvo ricarica di notte. I distributori calano con le auto a motore.
* **Pacchi.** 0,055 al giorno a testa nel 2020, 0,1 nel 2030. Un furgone ne consegna 95; con gli armadi molti di più. I furgoni in doppia fila aggiungono traffico.
* **Guida automatica** dal 2031, diffusa dopo il 2050.

## La giornata della rete

La simulazione aveva già **un solo** confronto al giorno tra domanda e potenza, e resta l'unico giudice dei distacchi. Quel confronto viene letto come l'ora di punta della sera. Una volta al mese `dayBalance` costruisce 24 ore per un giorno tipico e per uno cattivo (vento 28%, sole 30%, domanda +6%), trova l'ora con meno margine e restituisce due gruppi di fattori:

* `load`: quanto chiede ogni settore in quell'ora rispetto al solito, con auto e pompe di calore, meno i tetti;
* `out`: quanto rendono in quell'ora specchi, vento e accumulatori.

La domanda e la produzione di sempre sono moltiplicate per questi fattori: niente è contato due volte. Una città con sole centrali a fiamma e nessuna novità riceve fattori pari a 1. Le batterie caricano prima ciò che andrebbe sprecato, poi il margine della notte, con resa 90%; dopo giorni senza vento danno solo quanto il giorno cattivo permette di caricare.

Misura comune: 1 MWh l'anno reale vale 0,0036 MW di gioco, perché un abitante chiede circa 25 kW di gioco alla punta e consuma circa 5 MWh reali l'anno.

La giornata senza vento né sole è salvata in `grid.badHours` e `grid.badPeak`: il grafico resta uguale dopo un caricamento. I salvataggi più vecchi la ricalcolano a fine mese.

## Rete e sale dati

Copertura = quota dei residenti con valore di mappa almeno 60. Il lavoro da casa segue l'anno (24% nel 2023, 36% nel 2045) e si ferma dove la fibra non arriva: meno code, ma uffici e bar più vuoti. Il calcolo richiesto è 0,11 MW ogni mille abitanti nel 2025 e 0,7 nel 2050; ciò che manca si affitta lontano, ciò che avanza si vende alla regione. Guasti e intrusioni durano da 1 a 12 giorni, costano in proporzione agli addetti e tolgono consenso. La Guardia della rete ferma due intrusioni su tre; la Sala di regia accorcia le riparazioni.

## Casa, lavoro, società

* **Affitto**: `(0,36 + 0,85 × (valore/255)^1,25) × tensione`. La tensione sale con la domanda di case e con gli alloggi per turisti, scende con Affitto calmo e Case del comune. Oltre il 36% del reddito frena gli arrivi e porta un po' di criminalità e malcontento.
* **Case a notte**: crescono dove i turisti sono molti per residente, fino al 22% degli alloggi.
* **Botteghe e schermo**: gli acquisti in rete tolgono domanda alle botteghe; gli armadi ne restituiscono una parte.
* **Anziani**: la quota viene dalle età reali della popolazione. Soffrono le ondate di caldo; la cura a distanza richiede la fibra.

## Clima

Il carbonio si conta in tonnellate: centrali (con la loro emissione per MWh), traffico, caldaie, officine, rifiuti, meno alberi e setaccio. Il tetto della regione è 3,4 t a testa nel 2020, 2 nel 2030, 0,5 nel 2050; dal 2025 al 2033 premi e quote entrano gradualmente. Il premio resta fermo, la quota rincara (`quotaPrice`: 26 fiorini ogni mille tonnellate nel 2025, 56 nel 2050, 72 nel 2080), così pagare per sempre costa più che rimediare. Un'ondata di caldo nasce da più giorni torridi di fila (nelle prove circa 1,6 ogni dieci anni nel 1950, 4,5 nel 2075) e pesa secondo l'ombra (alberi, parchi, viali, casa del calore) sulle case.

## Ordinanze

| Ordinanza | Dal | Guadagno | Costo oltre ai fiorini |
|---|---|---|---|
| Centro a motori spenti | 2008 | un quinto di fumo stradale in meno, più elettriche | botteghe e consenso |
| Contributo alla spina | 2012 | elettriche prima | più carico la sera |
| Ricarica a notte fonda | 2019 | picco più basso | consenso |
| Ultimo tratto a piedi | 2016 | armadi usati a pieno | consenso |
| Navette senza autista | 2038 | più trasporto pubblico | consenso, costo alto |
| Un pannello per tetto | 2007 | corrente di giorno, bollette più leggere e quindi più arrivi | turisti, niente la sera |
| Addio alle caldaie | 2015 | meno carbonio | più corrente d'inverno |
| Conto del carbonio | 2026 | incasso ed emissioni giù | officine e consenso |
| Calore da restituire | 2022 | molta meno acqua alle sale dati | affitto delle sale −8% |
| Affitto calmo | 1951 | affitti −16% | si costruisce meno |
| Chiavi ai residenti | 2014 | due alloggi turistici su tre tornano | turisti |
| Case del comune | 1954 | affitti −7%, meno criminalità | la più cara |
| Il lavoro resta a casa | 2013 | meno code | botteghe e uffici |
| Guardia della rete | 2004 | intrusioni −66%, guasti dimezzati, più commercio dove c'è la fibra | solo spesa |
| Cura a distanza | 2017 | salute | vale poco senza fibra |
| Viali all'ombra | 1994 | ondate di caldo più lievi | acqua |

`node scripts/modern_policies.mjs` misura ciascuna contro la stessa città senza. Le adozioni (spina, tetti, caldaie, lavoro da casa) cambiano poco nel primo anno e si vedono in otto.

`node scripts/modern_worth.mjs 2040 0` toglie un edificio per volta (e mette un'ordinanza per volta) nella stessa città e nello stesso istante: mostra che cosa si perde. Con i mesi al posto dello zero gioca davvero, ma lì le differenze piccole si confondono con il caso.

## Il dettaglio

Non si salva nulla: famiglie, imprese e giornate si ricavano da seme della città, edificio e anno, sempre uguali per la stessa domanda. Una famiglia resta da 9 a 34 anni, invecchia e trasloca; l'identificativo è `casa.appartamento.famiglia.persona` e chi è partito risponde `{gone: true, text}`. Le persone sono tante quante ne conta la simulazione e lavorano in edifici veri. Il modo di viaggiare è estratto dalle quote misurate dal traffico. Le opinioni portano `cause` e `value`, il numero che le provoca.

Di una strada `roadDetail` ricava i mezzi al giorno dalla saturazione che il traffico ha già calcolato; ripartizione per tipo, profilo orario, velocità e rumore sono stime coerenti con l'anno, non veicoli simulati uno per uno.

## Città già salvate

Un salvataggio precedente riceve al caricamento le quote che il suo anno comporta. Carichi, costi ed effetti entrano in otto anni (`mem.ease` da 0 a 1), così nessuno si ritrova al buio il giorno dopo. Un record rovinato viene riportato nei limiti.
