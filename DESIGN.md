# Poggiomare: come nascono i numeri e la progressione

Questo documento spiega il perché dei numeri e delle regole che danno forma a una partita. I numeri del catalogo non si scrivono a mano: si calcolano in `src/core/model.js` da quantità fisiche. Per cambiarne uno si cambia la sua causa, poi si esegue `node scripts/model_table.mjs --write`, che riscrive la tabella in fondo. Una prova automatica controlla che tabella e gioco coincidano.

## 1. Premesse

1. Il protagonista è **un golfo**, non una città qualunque: colli che franano, un mare che dà lavoro e ogni tanto si riprende qualcosa, vicini con cui trattare.
2. Una città si giudica da **come si vive**, non da quanta gente ha. Per questo nessun premio dipende da una soglia di abitanti.
3. Le cose grandi si fanno **in molti anni e insieme**: costano denaro, braccia e materiali, e a metà strada bisogna scegliere.
4. Ogni epoca comincia da **un posto già abitato**, con un problema suo.

## 2. Il modello economico

### Unità
- **Un fiorino paga cento giornate di lavoro.** Un addetto stabile lavora 250 giornate, quindi costa ƒ 2,5 l'anno.
- **Una casella è un lotto di 40 metri per 40**, cioè 1.600 m².

### Costo di costruzione
`terreno + verde + pavimento × finitura + arredi e macchine + MW × prezzo della tecnica`

| Voce | Valore | Ragione |
| --- | --- | --- |
| Aprire una casella | ƒ 9 | 900 giornate: rilievo, scavo, scoli, muri a secco |
| Verde | ƒ 5 a casella | piante, sentieri, panchine |
| Finiture, ogni 100 m² | tettoia 0,9 · capannone 2 · corrente 3,2 · civica 4,6 · d'opera 8 | manodopera e materiali insieme |

La superficie costruita è lotto × quota coperta × piani. Una scuola occupa sei caselle perché ha un cortile, non perché vale di più. I lotti non sono quadrati quando la funzione non lo è: catena di boe 3×1, lido 3×1, biblioteca 2×1, sbarramento 4×2, scuola e caserma 3×2, depuratore 4×3. Si possono voltare.

### Gestione annua
`addetti × 2,5 + 1,2% del costo in riparazioni + MW × combustibile + provviste`

### Energia
Ogni tecnica ha macchine di taglia sua (numero × MW), un prezzo per MW, combustibile, fumo per MW, squadra e usura. Da qui i ruoli:

- **carbone**: corrente a poco prezzo e molto fumo, lotto grande;
- **diesel**: costa poco da comprare e molto da far girare, sta ovunque, dura poco. È la centrale del primo giorno;
- **metano**: la via di mezzo pulita;
- **soffioni**: molto capitale, nessun combustibile e poco spazio, ma i pozzi si stancano in 26 anni e vanno riscavati;
- **pozzi profondi**: gli stessi pregi con macchine che durano il doppio;
- **cascata, vento, sole, onde, marea**: niente fumo, ma dipendono dal luogo o dal tempo che fa;
- **nucleare e fusione**: convengono solo a chi consuma davvero tanto, perché la squadra si paga comunque.

Le **boe** costano meno dello sbarramento e occupano poca riva, ma durano un terzo.

Nessuna centrale è migliore di un'altra in tutto (prezzo, costo di un anno compresa l'usura, spazio, aria, taglia minima, anno): una prova lo verifica. La stessa prova riguarda cure, svago, acqua e lodi.

### Servizi
- **Capienza** = addetti × persone che un addetto può seguire: 125 per un maestro, 165 all'università, 190 per chi cura.
- **Raggio** = minuti accettabili × velocità del mezzo, diviso 40 metri e diviso 1,3, perché le strade fanno giri. Un'ambulanza ha 7,5 minuti, la ronda 8, a scuola si va a piedi in 11. Chi serve a piedi ha un raggio corto e per questo costa poco.
- **Ambulatorio o ospedale**: l'ambulatorio dà cure di base, il 72% di quelle dell'ospedale, e basta a un paese. Una città che vuole vivere a lungo ha bisogno di tutti e due.
- **Svago**: giardinetti e piazze costano poco ma occupano terreno; il parco grande pulisce l'aria intorno; arena, oasi e porticciolo portano visitatori; il lido è economico, il porticciolo sfrutta meglio la riva.
- **Acqua**: la pompa è la più economica, ma teme la siccità, la quota e lo sporco; il dissalatore rende sempre uguale e beve corrente; le reti da nebbia vanno in alto, dove le pompe non arrivano, e non consumano nulla.

### Case, botteghe, officine
Persone per casella = superficie costruita del livello ÷ spazio a testa: 54 m² nelle case basse e 62 in quelle alte, dove scale e cortili pesano; 53 e 49 nel commercio; 60 nelle officine con cortile e 33 nelle fabbriche, che lavorano su due turni.

### Linee e opere sul terreno
Giornate di lavoro e di materiali per una casella (40 metri): una strada 560 + 340, un binario 1.100 + 1.200, una galleria 9.800 + 3.700. **Ponte**: impalcato 1,6 + pile e cassoni 2,1 + barche al posto dei carri 0,8 = 4,5 volte la linea a terra.

### Anni
Ogni tecnica arriva nel golfo un certo numero di anni dopo il primo uso nel mondo. Il ritardo dipende da quanto è difficile portarla in un posto piccolo: 3 anni per il riciclo, 9 per il vento, 46 per la marea. Le tecniche dal 2031 al 2118 sono ipotesi nostre.

### Tasse
L'aliquota **neutra è il 10%** e la massima è il 24%. Tre fiorini su dieci si perdono in esenzioni e arretrati, quindi un'aliquota rende meno di quanto dica il foglio. Sopra il 16% la gente smette di arrivare molto più in fretta.

## 3. Le lodi

La città è osservata su dodici qualità: mare pulito, città che legge, notti tranquille, vita di piazza, porte aperte, di nuovo in piedi, conti in ordine, panchine al sole, mani occupate, passo leggero, luce pulita, buon vicinato.

- Una qualità va **mantenuta**: 24 mesi per la prima lode, 84 per la seconda, 180 per la terza. Un mese storto ne cancella due, non azzera tutto.
- Fra due lodi passano almeno 30 mesi: dodici opere riempiono una trentina d'anni, non dieci. Sotto i 900 abitanti nessuno scrive encomi: ci si conosce tutti.
- «Di nuovo in piedi» si ottiene in altro modo: dopo un disastro bisogna sgomberare e riportare la gente a casa entro due anni.
- Ogni lode fa scegliere **una di tre opere**: le prime sono legate alla qualità lodata, l'altra ad altri meriti già coltivati. La città le costruisce da sé: il comune paga solo la gestione.

Le dodici opere sono luoghi di un golfo e quasi tutte cambiano una regola (prestiti, mare, acqua, incendi, scuola), non solo il pregio della zona: scalinata dei limoni, vasche del mare, loggia del pesce, teatro di pietra, orto dei semplici, archivio delle voci, sala del mutuo soccorso, belvedere a sbalzo, cassa dei pescatori, vivaio di posidonia, ruota dell'acqua, officina dei mestieri. Nessuna celebra chi governa.

## 4. Le grandi opere

Quattro cantieri, uno per ogni luogo del golfo: il colle, la barena, la salina, il mare aperto.

| Opera | Luogo | Che cosa cambia | La scelta |
| --- | --- | --- | --- |
| Quartiere a gradoni | in alto, sul colle | case, e il pendio smette di franare | scale e botteghe, oppure orti pensili |
| Laguna delle maree | riva | depura l'acqua e ferma le mareggiate | vivai di mitili, oppure sentieri sull'acqua |
| Saline del sapere | riva | istruzione e lavoro qualificato | laboratori del mare, oppure botteghe-scuola |
| Quartiere galleggiante | mare, accostato alla riva | nuovo suolo dove non ce n'è | calata dei mestieri, oppure giardini d'alghe |

- Ogni opera ha **quattro fasi** e ogni fase finita serve già a qualcosa. Resta parte della città: ha strade, vicini e bisogni come il resto.
- Ogni fase chiede fiorini mese per mese, **braccia** tra chi cerca lavoro e **materiali** dall'industria locale. Se mancano, il cantiere rallenta o paga di più per farli arrivare da fuori.
- Il ritmo si regola: fermo, tranquillo (metà spesa e metà velocità), a pieno ritmo. Dopo la seconda fase la città **sceglie**; se nessuno risponde, decidono le maestranze.
- Per aprire un cantiere servono da due a quattro lodi: ci si fida di chi ha già governato bene.
- Costo: su una scarpata, una barena o in mare il terreno chiede venti volte il lavoro di un lotto piano, e tutto il resto il 60% in più, perché arriva in barca o a spalla.

## 5. Le epoche

| Anno | Epoca | Che cosa si trova |
| --- | --- | --- |
| 1908 | Il borgo delle lampare | una strada, un motore a nafta, un molo, gli autobus prima del tempo |
| 1949 | Dopo la grande mareggiata | case ferite da sgomberare, un ambulatorio, un aiuto della regione, il metano prima del tempo |
| 1974 | La strada litoranea | un paese operoso, villeggianti, fumo, un mulino a vento di prova |
| 2012 | Il golfo riscoperto | capannoni vuoti, un museo, il sole sui tetti, le boe prima del tempo |
| 2058 | Ritorno dal mare alto | un avamposto che va a specchi e maree, la fusione prima del tempo |
| 2103 | Il golfo quieto | un villaggio nel bosco, con tram e casa del riuso, i pozzi profondi prima del tempo |

In tutte le epoche le case abitate del primo giorno hanno la corrente: dopo le ferite si riparano le linee tagliate, e nel 1949 le centrali a olio sono due. Poi tocca al sindaco: chi parte dai pannelli può restare corto già al primo inverno.

Gli anni sono quelli delle premesse e non sono a intervalli regolari. Ogni epoca porta con sé una tecnica in anticipo. Chi preferisce può partire da una terra vuota o da un anno a scelta.

## 6. La difficoltà

Si chiama come il vento: **Bonaccia, Brezza, Maestrale**. Nessun livello comincia con un debito. Cambiano cassa iniziale, aiuto regionale (sei anni, quattro, nessuno), costo della vita nelle città grandi, umore dei vicini nei contratti, pazienza della prefettura, frequenza dei disastri e severità di chi assegna le lodi.

### Il debito e le vie d'uscita

La pazienza della prefettura si conta in mesi di cassa in rosso. Un avviso arriva subito, uno a metà strada, poi il commissario; da lì altri a 12, 6, 3 e 1 mese dalla fine, e uno quando il debito si avvicina al limite oltre il quale nessuno aspetta. Ogni avviso dice che cosa si può ancora fare: quanto presta la banca, quanto vale un punto di tassa, se sulla scrivania c'è il piano della regione. Il piano di rientro (una volta ogni quindici anni, non negli scenari) sostituisce rosso e vecchi prestiti con uno solo al 3% in trent'anni e costa consenso. Il consiglio non viene sciolto finché un mese normale chiude in attivo: chi sta risalendo ha il tempo di farlo.

### Partite lunghe

`scripts/long_games.mjs` gioca dal 1908 al 2150 con un sindaco automatico. Le città che fallivano avevano cause precise: rioni abitati demoliti per fare posto a servizi e officine, botteghe scomparse e mai riaperte, strade e fili interrotti da un'alluvione e mai rifatti, centrali comprate molto oltre il bisogno, nessun prestito nei mesi in rosso. Chi governa tiene ogni mestiere sopra un decimo della città, ricuce le reti dopo ogni guaio e mette da parte il denaro delle centrali vecchie. Dopo il 2040 arrivano proposte che prima non esistevano, ognuna con un prezzo da entrambi i lati. Una cassa molto piena diventa a sua volta una domanda: i cittadini chiedono indietro una parte, un vicino chiede una mano e poi cresce.

Un quartiere sull'acqua raggiunge la strada più vicina entro tre caselle con una passerella: chi ci abita va al lavoro come gli altri. Un ponte che passa accanto non conta. Se la strada manca, la mappa lo dice.

## 7. I colori delle zone

Terracotta per le case, verde acqua per le botteghe, grigio violetto per le officine, blu per il porto, ocra per l'aeroporto. Il tono scuro indica sempre la densità alta. Gli stessi colori valgono sul terreno, nella minimappa, nella legenda, nelle icone e negli indicatori. La variante per daltonici è una seconda tavolozza, scelta cercando la massima distanza tra le coppie nelle tre forme di daltonismo.

## 8. Mestieri, regole, guai

- **Nove mestieri** del golfo: conserve, telai, fornaci, fonderie, saponi, cantieri, officine, strumenti, alghe. Ognuno ha una curva di domanda negli anni, un'istruzione richiesta, un fumo e a volte un bisogno (il porto, il mare vivo).
- **Le ordinanze** sono provvedimenti di un comune mediterraneo: portinaie di via, libri in barca, tiranti ai muri, persiane e cappotti, fermo di pesca, notte stellata.
- **I disastri** sono quelli di un golfo: fra gli altri la nave alla deriva, che si può rimorchiare; la fioritura di meduse, che chiude i lidi; il vento di scirocco. Nessun mostro e niente che cada dal cielo.
- **La nube tossica** resta sui tetti circa un mese: si vede dove va e c'è il tempo di mandare i soccorsi, che la disperdono. In cambio ogni giorno sposta poca gente.
- **Le discariche** avvertono due volte: all'80% con una notizia, dal consigliere quando restano meno di cinque anni al passo attuale, e ancora quando sono quasi piene. Una città lasciata sola ha così diversi anni per rimediare.

## 9. Le città salvate prima

`src/core/migrate.js` apre i salvataggi della prima versione. Gli edifici restano dove sono, sul lotto che avevano, anche se oggi quel tipo ne occupa uno diverso. I vecchi premi e habitat diventano l'opera nostra più vicina per funzione; aliquote e prestiti si convertono in modo che i conti non cambino di colpo. Le prove usano quattro città vere della prima versione e confrontano la popolazione dopo un anno con quella che avrebbero avuto allora.

## 10. La tabella

<!-- tabella:inizio -->
| Edificio | Lotto | Costo ƒ | Gestione ƒ/anno | MW | Addetti | Capienza | Raggio | Svago | Vita | Dal |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Centrale a carbone | 5×4 | 2.550 | 320 | 135 | 44 |  |  |  | 42 | 1900 |
| Centralina diesel | 3×2 | 570 | 175 | 44 | 12 |  |  |  | 26 | 1908 |
| Centrale a metano | 3×3 | 1.900 | 300 | 114 | 20 |  |  |  | 34 | 1958 |
| Turbina di cascata | 1×1 | 400 | 10 | 14 | 2 |  |  |  |  | 1900 |
| Mulini a vento | 2×2 | 250 | 6 | 9 | 1 |  |  |  | 28 | 1984 |
| Campo di specchi | 4×3 | 1.050 | 23 | 33 | 4 |  |  |  | 32 | 1994 |
| Centrale nucleare | 5×5 | 19.500 | 960 | 620 | 180 |  |  |  | 60 | 1964 |
| Sbarramento di marea | 4×2 | 4.150 | 75 | 76 | 10 |  |  |  | 70 | 2012 |
| Soffioni | 3×3 | 3.850 | 85 | 84 | 16 |  |  |  | 26 | 1921 |
| Catena di boe | 3×1 | 840 | 20 | 24 | 4 |  |  |  | 24 | 2031 |
| Centrale a fusione | 5×4 | 33.000 | 840 | 1.800 | 150 |  |  |  | 46 | 2072 |
| Pozzi profondi | 2×2 | 7.950 | 140 | 230 | 18 |  |  |  | 55 | 2118 |
| Pompa idrica | 1×1 | 75 | 6 |  | 2 |  |  |  |  | 1900 |
| Serbatoio pensile | 1×1 | 130 | 4 |  | 1 |  |  |  |  | 1900 |
| Depuratore | 4×3 | 740 | 50 |  | 16 | 15.200 |  |  |  | 1928 |
| Dissalatore | 3×2 | 850 | 100 |  | 12 |  |  |  |  | 1982 |
| Reti da nebbia | 2×1 | 170 | 5 |  | 1 |  |  |  |  | 2007 |
| Discarica | 4×4 | 360 | 40 |  | 14 |  |  |  |  | 1900 |
| Centro di riciclo | 3×2 | 930 | 90 |  | 32 |  |  |  |  | 1973 |
| Forno a recupero | 4×3 | 3.250 | 135 | 34 | 38 |  |  |  | 38 | 1969 |
| Casa del riuso | 3×3 | 3.200 | 100 |  | 24 |  |  |  |  | 2096 |
| Posto di polizia | 2×2 | 280 | 85 |  | 32 |  | 12 |  |  | 1900 |
| Penitenziario | 5×4 | 1.200 | 155 |  | 56 |  |  |  |  | 1900 |
| Caserma dei pompieri | 3×2 | 400 | 90 |  | 34 |  | 13 |  |  | 1900 |
| Ospedale | 4×3 | 1.150 | 175 |  | 64 | 12.200 | 19 |  |  | 1900 |
| Ambulatorio di quartiere | 1×1 | 95 | 26 |  | 10 | 1.900 | 8 |  |  | 1900 |
| Scuola | 3×2 | 300 | 100 |  | 38 | 4.800 | 13 |  |  | 1900 |
| Università | 5×4 | 1.200 | 220 |  | 82 | 13.500 | 30 |  |  | 1900 |
| Biblioteca | 2×1 | 185 | 25 |  | 9 |  | 12 | 960 |  | 1900 |
| Museo | 3×2 | 780 | 60 |  | 20 |  | 18 | 3.720 |  | 1900 |
| Rimessa degli autobus | 3×2 | 270 | 50 |  | 18 |  | 14 |  |  | 1919 |
| Stazione ferroviaria | 3×2 | 390 | 40 |  | 14 |  | 10 |  |  | 1900 |
| Stazione della metropolitana | 1×1 | 240 | 23 |  | 8 |  | 8 |  |  | 1926 |
| Interscambio metro e treno | 2×2 | 440 | 30 |  | 10 |  | 10 |  |  | 1938 |
| Molo dei traghetti | 2×2 | 440 | 45 |  | 16 |  | 11 |  |  | 1900 |
| Giardinetto | 1×1 | 14 | 1 |  |  |  |  | 220 |  | 1900 |
| Piazza con fontana | 2×2 | 110 | 6 |  |  |  |  | 1.360 |  | 1900 |
| Parco urbano | 4×3 | 200 | 12 |  | 4 |  |  | 2.880 |  | 1900 |
| Oasi faunistica | 5×4 | 1.550 | 110 |  | 36 |  |  | 8.600 |  | 1900 |
| Arena sportiva | 5×4 | 2.550 | 140 |  | 44 |  |  | 15.200 |  | 1900 |
| Porticciolo | 4×2 | 630 | 45 |  | 14 |  |  | 7.200 |  | 1900 |
| Stabilimento balneare | 3×1 | 125 | 17 |  | 6 |  |  | 2.100 |  | 1900 |
| Scalinata dei limoni | 3×2 | dono | 6 |  | 2 |  |  | 2.580 |  | 1900 |
| Vasche del mare | 3×2 | dono | 21 |  | 8 |  |  | 3.840 |  | 1900 |
| Loggia del pesce | 3×2 | dono | 85 |  | 34 |  |  | 1.260 |  | 1900 |
| Teatro di pietra | 4×3 | dono | 30 |  | 12 |  | 24 | 5.400 |  | 1900 |
| Orto dei semplici | 3×3 | dono | 17 |  | 6 |  |  | 1.620 |  | 1900 |
| Archivio delle voci | 2×2 | dono | 25 |  | 9 |  | 16 | 1.320 |  | 1900 |
| Sala del mutuo soccorso | 2×2 | dono | 35 |  | 14 |  |  | 640 |  | 1900 |
| Belvedere a sbalzo | 2×2 | dono | 5 |  | 2 |  |  | 2.240 |  | 1900 |
| Cassa dei pescatori | 2×2 | dono | 30 |  | 12 |  |  |  |  | 1900 |
| Vivaio di posidonia | 2×2 | dono | 18 |  | 7 |  |  | 360 |  | 1900 |
| Ruota dell'acqua | 2×2 | dono | 8 |  | 3 |  |  | 880 |  | 1900 |
| Officina dei mestieri | 3×2 | dono | 90 |  | 34 |  |  |  |  | 1900 |
| Parco di accumulatori | 2×2 | 920 | 14 | 40 | 1 |  |  |  | 18 | 2023 |
| Vento al largo | 3×1 | 3.700 | 80 | 96 | 14 |  |  |  | 27 | 2028 |
| Reattore da cantiere | 3×3 | 7.300 | 310 | 220 | 46 |  |  |  | 60 | 2036 |
| Casa del calore | 2×2 | 700 | 40 |  | 12 |  |  |  |  | 2006 |
| Officina dell'idrogeno | 3×2 | 1.000 | 50 |  | 10 |  |  |  |  | 2032 |
| Setaccio dell'aria | 3×3 | 2.750 | 130 |  | 22 |  |  |  |  | 2034 |
| Piazzale di ricarica | 2×1 | 180 | 9 |  | 1 |  |  |  |  | 2017 |
| Rimessa dei bus elettrici | 3×2 | 580 | 55 |  | 20 |  | 14 |  |  | 2021 |
| Posteggio condiviso | 1×1 | 70 | 11 |  | 4 |  | 7 |  |  | 2011 |
| Presa di banchina | 2×1 | 270 | 11 |  | 3 |  |  |  |  | 2014 |
| Centro pacchi | 4×3 | 700 | 170 |  | 64 |  |  |  |  | 2010 |
| Armadio dei pacchi | 1×1 | 35 | 3 |  |  |  |  |  |  | 2014 |
| Pista dei droni | 2×2 | 430 | 40 |  | 14 |  |  |  |  | 2029 |
| Centrale della fibra | 1×1 | 180 | 19 |  | 5 |  |  |  |  | 1999 |
| Antenna di quartiere | 1×1 | 105 | 7 |  | 1 |  |  |  |  | 1990 |
| Sala dati | 4×3 | 2.450 | 155 |  | 34 |  |  |  |  | 2010 |
| Sala dati sommersa | 3×1 | 1.700 | 70 |  | 8 |  |  |  |  | 2031 |
| Sala di regia | 2×2 | 690 | 75 |  | 26 |  |  |  |  | 2019 |
| Fucina delle imprese | 2×2 | 520 | 60 |  | 22 |  |  |  |  | 2001 |
| Orto a piani | 2×2 | 940 | 85 |  | 26 |  |  |  |  | 2022 |
| Magazzino comunale | 2×2 | 150 | 30 |  | 12 |  |  |  |  | 1900 |
| Vasca di pioggia | 2×2 | 150 | 4 |  |  |  |  | 240 |  | 1900 |
| Autosilo | 2×2 | 790 | 19 |  | 4 |  |  |  |  | 1958 |
| Sala della protezione civile | 2×1 | 230 | 25 |  | 9 |  |  |  |  | 1960 |
| Casa di quartiere | 2×2 | 175 | 10 |  | 3 |  | 12 | 640 |  | 1900 |
| Corte comunale | 2×1 | 160 | 4 |  | 1 |  |  |  |  | 1900 |
| Palazzina comunale | 2×2 | 460 | 11 |  | 2 |  |  |  |  | 1900 |
| Caseggiato comunale | 3×3 | 1.600 | 35 |  | 6 |  |  |  |  | 1948 |
| Nido | 2×1 | 95 | 35 |  | 14 | 3.600 | 10 |  |  | 1900 |
| Residenza per anziani | 2×2 | 480 | 70 |  | 26 | 12.000 |  |  |  | 1900 |
| Centro diurno | 1×1 | 60 | 21 |  | 8 | 4.000 |  |  |  | 1900 |
| Locanda dei passi | 2×1 | 190 | 35 |  | 14 |  |  |  |  | 1900 |
| Sportello della casa | 1×1 | 80 | 21 |  | 8 |  |  |  |  | 1900 |
| Camposanto | 4×4 | 370 | 19 |  | 6 |  |  |  |  | 1900 |
| Palazzo del comune | 3×2 | 1.200 | 165 |  | 60 |  |  |  |  | 1900 |
| Mercato coperto | 3×2 | 400 | 30 |  | 10 |  |  | 960 |  | 1900 |
| Casa del raccoglimento | 2×1 | 230 | 8 |  | 2 |  |  | 640 |  | 1900 |
| Palazzo di giustizia | 3×2 | 730 | 120 |  | 44 |  |  |  |  | 1900 |
| Frantoio e cantina | 2×2 | 220 | 35 |  | 12 |  |  |  |  | 1900 |
| Approdo delle lampare | 2×1 | 130 | 14 |  | 5 |  |  |  |  | 1900 |
| Campo della domenica | 3×2 | 115 | 9 |  | 3 |  |  | 1.980 |  | 1900 |
| Prato delle feste | 3×3 | 185 | 10 |  | 3 |  |  | 2.340 |  | 1900 |
| Padiglione del golfo | 3×2 | 560 | 40 |  | 14 |  |  | 2.520 |  | 1900 |
| Istituto tecnico | 4×3 | 860 | 125 |  | 46 |  |  |  |  | 1900 |
| Fondo per le imprese | 2×1 | 185 | 120 |  | 12 |  |  |  |  | 1958 |
| Pista di prova | 5×4 | 1.000 | 100 |  | 24 |  |  |  |  | 1917 |
| Centro di calcolo | 2×2 | 1.300 | 95 |  | 24 |  |  |  |  | 1963 |
| Scalo dei maestri d’ascia | 4×2 | 980 | 100 |  | 30 |  |  |  |  | 1900 |
| Scuola di cucina | 3×2 | 650 | 95 |  | 26 |  |  |  |  | 1904 |
| Polo della ricerca | 4×3 | 2.150 | 230 |  | 58 |  |  |  |  | 1950 |
| Teatri di posa | 5×4 | 1.450 | 145 |  | 40 |  |  |  |  | 1916 |
| Palazzo dei convegni | 4×3 | 1.550 | 110 |  | 30 |  |  |  |  | 1954 |
| Campo prove del vento e del sole | 4×3 | 1.300 | 105 |  | 26 |  |  |  |  | 1910 |

| Strumento | ƒ per casella | Dal |
| --- | --- | --- |
| Alza terreno | 21 | 1900 |
| Abbassa terreno | 21 | 1900 |
| Livella | 21 | 1900 |
| Alberi | 2 | 1900 |
| Acqua dolce | 75 | 1900 |
| Demolisci | 1 | 1900 |
| Rimuovi zona | 1 | 1900 |
| Sgombera tutte le macerie | 1 | 1900 |
| Case basse | 4 | 1900 |
| Case alte | 9 | 1900 |
| Botteghe | 6 | 1900 |
| Uffici e negozi | 12 | 1900 |
| Officine | 5 | 1900 |
| Fabbriche | 10 | 1900 |
| Zona portuale | 125 | 1900 |
| Zona aeroportuale | 190 | 1900 |
| Strada | 9 | 1900 |
| Superstrada | 44 | 1934 |
| Svincolo | 31 | 1934 |
| Ferrovia | 23 | 1900 |
| Tram | 18 | 1900 |
| Pista ciclabile | 4 | 1978 |
| Galleria | 135 | 1900 |
| Metropolitana | 115 | 1926 |
| Linea elettrica | 2 | 1900 |
| Tubature | 3 | 1900 |

| Lotti privati | Persone per casella, livelli 1–5 |
| --- | --- |
| Case basse | 7 · 11 · 15 · 20 · 26 |
| Case alte | 33 · 54 · 87 · 130 · 195 |
| Botteghe | 6 · 9 · 14 · 20 · 28 |
| Uffici e negozi | 29 · 59 · 110 · 176 · 279 |
| Officine | 8 · 11 · 15 · 19 · 24 |
| Fabbriche | 24 · 44 · 70 · 102 · 141 |

| Grande opera | Fase | ƒ | Mesi | Braccia | Materiali |
| --- | --- | --- | --- | --- | --- |
| Quartiere a gradoni (5×4, dal 1928) | Muri a secco e cisterne | 5.050 | 20 | 260 | 220 |
|  | Le prime terrazze | 5.550 | 26 | 420 | 420 |
|  | I gradoni di mezzo | 6.550 | 26 | 420 | 460 |
|  | La cresta e la cremagliera | 10.000 | 32 | 560 | 620 |
| Laguna delle maree (5×3, dal 1965) | Argini e chiuse | 5.750 | 22 | 240 | 260 |
|  | Il canneto che filtra | 6.050 | 24 | 200 | 160 |
|  | La vita della laguna | 5.200 | 22 | 220 | 180 |
|  | La casa delle maree | 7.800 | 26 | 300 | 300 |
| Saline del sapere (4×4, dal 1985) | Le vasche tornano bianche | 5.300 | 18 | 180 | 140 |
|  | Aule nei magazzini | 5.450 | 26 | 300 | 300 |
|  | Un mestiere per la salina | 7.150 | 24 | 300 | 320 |
|  | La sala della luce | 9.250 | 28 | 380 | 380 |
| Quartiere galleggiante (5×4, dal 2005) | Le zattere madri | 7.750 | 22 | 320 | 420 |
|  | Le case ormeggiate | 7.300 | 26 | 420 | 480 |
|  | Accanto alle case | 8.100 | 24 | 400 | 460 |
|  | I viali d'acqua | 12.500 | 32 | 580 | 640 |
<!-- tabella:fine -->
