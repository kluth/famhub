# FamHub – UX-Richtlinien

Stand: Dezember 2026. Gilt für alle Ansichten des Wandtablets (Kiosk) und der Eltern-PWA.

## 0. Lesart, Geräte und Umrechnung

**Kennzeichnung der Regeln**

- **[Quelle]**: Die Regel steht so oder fast so in der verlinkten Quelle.
- **[Ableitung]**: Die Regel ist aus der Quelle hergeleitet, zum Beispiel umgerechnet oder auf FamHub übertragen. Der Rechenweg steht dabei.
- **[nicht belegt]**: Plausibel und in der Praxis verbreitet, aber ohne belastbare Quelle. Nur als Startwert verwenden und vor Ort prüfen.

Regel-IDs (z. B. `L3`) werden in der Checkliste in Abschnitt 9 wieder aufgegriffen.

**Geräte**

| Gerät                                                 | Viewport                                       | Physik                                                                                                                                                                                     |
| ----------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wandtablet Samsung Galaxy Tab A11+, quer, Fully Kiosk | 1280 × 800 CSS-px (Panel 1920 × 1200, DPR 1,5) | 278,2 mm (11,0″) Diagonale, TFT-Panel, 90 Hz, mit Lichtsensor ([Samsung](https://www.samsung.com/uk/business/tablets/galaxy-tab-a/galaxy-tab-a11-plus-silver-256gb-wi-fi-sm-x230nzspeub/)) |
| Eltern-Handy (PWA)                                    | 390 × 844 CSS-px                               | je nach Gerät                                                                                                                                                                              |

**Umrechnung am Tablet** [Ableitung]

- Breite bei 16:10 und 278,2 mm Diagonale: 278,2 × 16 / √(16² + 10²) ≈ **235,9 mm**.
- Daraus folgt: 1 CSS-px ≈ **0,184 mm**, und 1 mm ≈ **5,4 CSS-px**.
- Die App-Schrift _Atkinson Hyperlegible Next_ hat eine x-Höhe von 0,496 em (OS/2-Tabelle der ausgelieferten Schriftdatei, `sxHeight` = 496 bei 1000 UPM). Faustregel: **font-size ≈ 2 × x-Höhe**.
- Sehwinkel → x-Höhe: `x = Abstand × tan(Winkel)`.

**Lesbarkeit nach Sehwinkel**

Grundlage ist der Normentwurf [BSR/HFES 100-2026 (Draft), Abschnitt 4.9.1](https://www.hfes.org/Portals/0/Uploads/BSR%20HFES%20100-2026%20Draft%20%28003%29.pdf):

- Die x-Höhe von Fließtext soll mindestens **16 Bogenminuten** betragen.
- Komfortables, effizientes Lesen braucht mindestens **22 Bogenminuten**.
- Text mit einem Kontrast unter 3:1 braucht mindestens **30 Bogenminuten**.
- Unwichtiges wie Fußnoten darf auf bis zu **12 Bogenminuten** heruntergehen.
- Warnungen und andere wesentliche Informationen brauchen größere Zeichen.

Hinweis: Der Text ist ein Entwurf. Die Werte decken sich aber mit der Vorgängerfassung, die die Fachliteratur zitiert.

Daraus ergeben sich am Tablet diese Mindestgrößen für die FamHub-Schrift [Ableitung]:

| Abstand | Situation              | 16′ → font-size | 22′ → font-size |
| ------- | ---------------------- | --------------- | --------------- |
| 0,5 m   | Finger am Display      | ≈ 26 px         | ≈ 35 px         |
| 0,6 m   | Armlänge, Bedienung    | ≈ 31 px         | ≈ 42 px         |
| 1,0 m   | kurz davor stehen      | ≈ 51 px         | ≈ 70 px         |
| 2,0 m   | Vorbeigehen            | ≈ 102 px        | ≈ 140 px        |
| 2,5 m   | Flurmitte              | ≈ 127 px        | ≈ 175 px        |
| 3,0 m   | gegenüberliegende Wand | ≈ 153 px        | ≈ 210 px        |

---

## 1. Glanceable-Displays und Wand-Dashboard

**Prinzipien aus der Forschung**

- **G1** Das Tablet ist ein **Ambient-Display**. Es bleibt unaufdringlich, bis es Aufmerksamkeit braucht, und lässt sich nebenbei überblicken („Peripherality“). [Quelle: [Mankoff et al. 2003, Heuristic Evaluation of Ambient Displays, CHI](https://cs4760.csl.mtu.edu/resources/HE2.pdf)]
- **G2** Es zeigt **„just enough“**: Zu viel Information überfüllt die Anzeige, zu wenig macht sie nutzlos („Sufficient information design“). [Quelle: [Mankoff et al. 2003](https://cs4760.csl.mtu.edu/resources/HE2.pdf)]
- **G3** Bedeutungen von Farbe, Position und Symbol bleiben überall gleich, damit sich niemand Zustände merken muss („Consistent and intuitive mapping“). Zustandswechsel sind leicht zu bemerken („Visibility of state“). [Quelle: [Mankoff et al. 2003](https://cs4760.csl.mtu.edu/resources/HE2.pdf)]
- **G4** Von der Übersicht kommt man mit **einem Tipp** zum Detail („Easy transition to more in-depth information“). [Quelle: [Mankoff et al. 2003](https://cs4760.csl.mtu.edu/resources/HE2.pdf)]
- **G5** Der Familienkalender muss **öffentlich sichtbar und immer an** sein. Er soll ohne Startvorgang oder Aufgabenwechsel auf einen Blick erfassbar sein, und jede Person hat eine eigene Farbe. [Quelle: [Neustaedter, Brush & Greenberg 2007, LINC-Feldstudie, Guidelines 2 und 3](https://grouplab.cpsc.ucalgary.ca/grouplab/uploads/Publications/Publications/2007-LinkFieldTrial.GI.pdf)]
  - Die Feldstudie fand: In der Küche platziert, ergänzten Kinder selbst Einträge, unter anderem als Zeichnungen.
- **G6** Pro Ansicht gibt es **eine primäre Information oder Aufgabe**. Das senkt die kognitive Last und hält den Inhalt aus der Ferne lesbar. [Quelle: [Google, Interactive Canvas Design Guidelines (Smart Displays)](https://developers.google.com/assistant/interactivecanvas/design)]
  - Für FamHub heißt das: Die Fokus-Karte ist das einzige dominante Element. Alles andere ist sichtbar kleiner. [Ableitung]
  - Im Design „Kacheln“ ist „Im Blick“ deshalb die einzige breite Kachel und steht immer oben links auf Seite 1. Höchstens sechs Felder je Seite halten die Dichte niedrig (G7). [Ableitung]
- **G7** Smart Displays sind Oberflächen mit **geringer Informationsdichte**: weniger Metadatenfelder pro Karte, Klarheit vor Reichtum. [Quelle: [Amazon, Alexa+ Design Guide: Visual Foundations](https://developer.amazon.com/docs/alexaplus/add-ons/mcp-addon-visual-foundations.html)]

**Schriftgrößen am Tablet**

- **G8** Prüfmaßstab für Abstände:
  - Aller Text ist auf Armlänge lesbar (~3 ft ≈ 0,9 m).
  - Das Wesentliche ist aus etwa 10 ft (≈ 3 m) lesbar.
  - Typische Sichtabstände bei Smart Displays liegen bei 3–10 ft (≈ 0,9–3 m).

  [Quelle: [Amazon Visual Foundations](https://developer.amazon.com/docs/alexaplus/add-ons/mcp-addon-visual-foundations.html), [Google Interactive Canvas](https://developers.google.com/assistant/interactivecanvas/design)]

- **G9** **Uhrzeit** ≥ **152 px** font-size, entsprechend 16′ aus 3 m. Ziel sind 176 px (22′ aus 2,5 m). Ziffern tabellarisch (`tabular-nums`). [Ableitung aus HFES-Tabelle oben]
- **G10** **Fokus-Karte, Kernaussage** (1–4 Wörter oder Symbol plus Wort) ≥ **104 px**, entsprechend 16′ aus 2 m. [Ableitung]
  - Icons in der Fokus-Karte bekommen mindestens dieselbe Höhe wie die Kernaussage. Das ist analog zur Zeichenhöhe gedacht, eine eigene Norm für Icon-Sehwinkel wurde nicht gefunden. [Ableitung / nicht belegt]
- **G11** **Abschnittsüberschriften und Kartentitel**, die aus ~1 m erkannt werden sollen: ≥ **52 px**. [Ableitung, 16′ aus 1 m]
- **G12** **Primärtext** (Termine, Aufgaben, Einkaufsposten): ≥ **32 px**, entsprechend 16′ aus 0,6 m. Komfortziel sind 42 px. [Ableitung]
  - Google nennt für Smart Displays mindestens 32 pt für Primärtext und 24 pt für Sekundärtext. Die Einheit bezieht sich dort auf deren Geräte und ist nicht 1:1 auf CSS-px übertragbar. [Quelle: [Google Interactive Canvas](https://developers.google.com/assistant/interactivecanvas/design)]
- **G13** **Sekundärtext** (Ort, Uhrzeit-Zusatz, Metadaten): ≥ **26 px**, entsprechend 16′ aus 0,5 m. [Ableitung]
- **G14** **Absolutes Minimum** am Tablet: **20 px**, nur für Unwichtiges wie Zeitstempel oder Quellenangaben (12′ aus 0,5 m ≈ 19 px). Warnungen nie in dieser Größe. [Ableitung aus HFES 4.9.1]
- **G15** Fließtext gehört nicht auf das Wandtablet. Amazon: Fließtext ist aus der Distanz schwer lesbar, große Display-Größen sind für schnelle Blicke (Uhrzeit, Wochentag) gedacht. [Quelle: [Amazon APL Iconography & Typography](https://developer.amazon.com/en-US/alexa/alexa-haus/visual-design/apl-style-guide/iconography-typography)]
- **G16** Hierarchie in genau drei Stufen: **Fern** (Uhr und Fokus), **Mittel** (Titel) und **Nah** (Listen). Jede Stufe ist mindestens etwa um den Faktor 1,5 größer als die nächste. [Ableitung aus G9–G13; der Faktor selbst ist nicht belegt]

---

## 2. Touch-Ziele, Gesten und Kinder, die nicht lesen

**Mindestgrößen**

- **T1** Rechtliche Untergrenze (WCAG 2.2 AA, SC 2.5.8): **24 × 24 CSS-px**. Kleinere Ziele sind nur erlaubt, wenn ein Kreis von 24 px Durchmesser um jedes Ziel kein anderes Ziel schneidet. [Quelle: [W3C, Understanding SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)]
- **T2** Erweitert (AAA, SC 2.5.5): **44 × 44 CSS-px**. Das ist die Mindestvorgabe für die Handy-PWA. [Quelle: [W3C, Understanding SC 2.5.5](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html)]
- **T3** Apple (iOS und iPadOS): Standardgröße **44 × 44 pt**, Minimum 28 × 28 pt. Abstand etwa **12 pt** um Elemente mit Rahmen und etwa **24 pt** um Elemente ohne Rahmen. [Quelle: [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)]
- **T4** Android: mindestens **48 × 48 dp** (≈ 9 mm), mit **8 dp** Abstand. Für Touchscreen-Ziele gelten 7–10 mm. [Quelle: [Google, Android Accessibility Help: Touch target size](https://support.google.com/accessibility/android/answer/7101858)]
- **T5** **Erwachsene am Tablet**: ≥ **54 × 54 CSS-px**. Das entspricht 1 cm × 1 cm, der Größe, die NN/g für Erwachsene nennt (1 cm ≈ 54 px). Abstand ≥ 8 px. [Ableitung aus [NN/g](https://www.nngroup.com/articles/children-ux-physical-development/) und T4]
- **T6** **Kinder am Tablet** (alle Ziele, die Kinder bedienen: Aufgabe abhaken, Sprachnachricht abspielen, Ampel antippen, Kinder-Profil): ≥ **108 × 108 CSS-px**. Grundlage: NN/g empfiehlt „at least 2 cm × 2 cm touch targets for young children“, 2 cm ≈ 108 px. [Quelle + Umrechnung: [NN/g, Design for Kids Based on Their Stage of Physical Development](https://www.nngroup.com/articles/children-ux-physical-development/)]
  - Abstand zwischen Kinder-Zielen ≥ 16 px. Die Zahl ist nicht belegt; NN/g nennt keinen Abstand. [nicht belegt]
- **T7** Die **Trefferfläche** zählt, nicht die sichtbare Grafik. Ein 64-px-Icon in einer 108-px-Kachel erfüllt T6. [Ableitung aus SC 2.5.8, das die Zielgröße misst]

**Gesten**

- **T8** Kinder unter 9 Jahren: **Tippen, Wischen, Ziehen**. Keine Zwei-Hand-Bedienung und keine schnellen Reaktionen auf visuelle Reize (unter 5 Jahren). Dieselbe Aktion soll über mehrere Gesten möglich sein, etwa Ziehen _und_ Tippen. [Quelle: [NN/g, Physical Development](https://www.nngroup.com/articles/children-ux-physical-development/)]
- **T9** Keine Mehrfinger-Gesten, kein Doppeltippen, kein Pinch. [Quelle: [Google for Developers, Designing engaging apps (Building for kids)](https://developers.google.com/building-for-kids/designing-engaging-apps)]
- **T10** Jede Wisch- oder Ziehbewegung braucht eine Alternative mit einfachem Tippen, etwa Pfeil-Buttons in der Diashow oder einen Button statt Drag & Drop. [Quelle: [WCAG SC 2.5.1 Pointer Gestures](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html), [WCAG SC 2.5.7 Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)]

**Kinder, die nicht lesen**

- **T11** **Keine reinen Text-Buttons**, denn die meisten Kinder unter 5 können nicht lesen. [Quelle: [Google, Building for kids](https://developers.google.com/building-for-kids/designing-engaging-apps)]
  - Jede kindrelevante Aktion hat ein Icon. Text steht zusätzlich darunter. [Ableitung]
- **T12** **Icons wörtlich und vertraut**, zum Beispiel Haus, Pfeil, Play oder Pause. Abstrakte Symbole wie „Undo/Redo“ verstanden junge Kinder im NN/g-Test nicht. [Quelle: [Google, Building for kids](https://developers.google.com/building-for-kids/designing-engaging-apps), [NN/g, Designing for Kids: Cognitive Considerations](https://www.nngroup.com/articles/kids-cognition/)]
- **T13** **Ton nie als einziger Kanal.** Kinder unter 5 können den Ton oft nicht einschalten. Rückmeldungen kombinieren deshalb Ton, Bild und Text. [Quelle: [Google, Building for kids](https://developers.google.com/building-for-kids/designing-engaging-apps)]
  - Audiosignale werden zusätzlich visuell gezeigt. [Quelle: [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)]
- **T14** **Audio nur nach einer Nutzergeste.** Chrome blockiert `play()` ohne vorherige Geste (`NotAllowedError`), und ein Web-Audio-`AudioContext` startet „suspended“. [Quelle: [Chrome for Developers, Autoplay policy in Chrome](https://developer.chrome.com/blog/autoplay)]
  - Sprachnachrichten bekommen deshalb einen großen Play-Button. Sie spielen nicht automatisch ab, außer die Kiosk-Konfiguration erlaubt das nachweislich. [Ableitung]
- **T15** **Fehler- und Hilfehinweise für Kinder visuell**: Pfeil, Hervorhebung oder Puls statt Text. [Quelle: [Google, Building for kids](https://developers.google.com/building-for-kids/designing-engaging-apps)]
- **T16** **Personen über Farbe _und_ Avatar oder Foto** kennzeichnen. LINC nutzte eine Farbe pro Familienmitglied für die Übersicht auf einen Blick. [Quelle: [LINC-Feldstudie](https://grouplab.cpsc.ucalgary.ca/grouplab/uploads/Publications/Publications/2007-LinkFieldTrial.GI.pdf)]
  - Farbe darf nicht das einzige Merkmal sein. [Quelle: [WCAG SC 1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)]
- **T17** Rot-Grün-Unterscheidung nie allein tragend: Etwa 1 von 12 Jungen bzw. Männern und 1 von 200 Mädchen bzw. Frauen (nordeuropäische Abstammung) haben eine Farbsehschwäche. [Quelle: [MedlinePlus Genetics, Color vision deficiency](https://medlineplus.gov/genetics/condition/color-vision-deficiency)]
- **T18** **Arbeitsgedächtnis schonen**: Kinder sollen sich nichts zwischen Bildschirmen merken müssen. Kein Ablauf hat mehr als einen Schritt, ohne dass sichtbar ist, wo man gerade ist. [Quelle: [NN/g, Kids Cognition](https://www.nngroup.com/articles/kids-cognition/); der Schritt-Grenzwert ist eine Ableitung]
- **T19** Bedienelemente für Kinder liegen in der **unteren Bildschirmhälfte**. [Ableitung, abhängig von der Montagehöhe; vor Ort mit dem kleinsten Kind prüfen. Eine Quelle zur Greifhöhe an Wandtablets wurde nicht gefunden.]

---

## 3. Nacht- und Dunkelmodus

### 3.1 Licht, Melatonin und Kinder

- **N1** **Abends** gilt ab mindestens 3 Stunden vor dem Schlafengehen: ≤ **10 lx melanopische EDI** am Auge. Im **Schlafumfeld** gilt ≤ **1 lx**. Nachts, wenn man sehen muss, ≤ **10 lx**. [Quelle: [Brown et al. 2022, PLOS Biology, Recommendations for daytime, evening, and nighttime indoor light exposure](https://pmc.ncbi.nlm.nih.gov/articles/PMC8929548)]
- **N2** **Kinder reagieren stärker.** Laut Brown et al. sind die circadianen Reaktionen junger Kinder größer als die junger Erwachsener; Kinder profitieren womöglich von niedrigeren Abendwerten. [Quelle: [Brown et al. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC8929548)]
  - Bei 3- bis 4-Jährigen unterdrückte eine Stunde Licht vor der Schlafenszeit das Melatonin um 69–99 %, über den ganzen Bereich von 5 bis 5000 lx. Schon das unterste Quartil mit 5–40 lx brachte im Mittel **77,5 %** Unterdrückung. Bei 62 % der Kinder blieb das Melatonin noch 50 Minuten nach Lichtende unter 50 %. [Quelle: [Hartstein et al. 2022, J Pineal Res, PDF der Autoren](https://www.colorado.edu/lab/sleepdev/sites/default/files/attached-files/journal_of_pineal_research_-_2022_-_hartstein_-_high_sensitivity_of_melatonin_suppression_response_to_evening_light_in.pdf)]
  - Bei 580 lx lag die Unterdrückung bei Kindern (~88 %) deutlich über der von Erwachsenen (~46 %). Normales Raumlicht zu Hause unterdrückte das Melatonin nur bei den Kindern signifikant. [Quelle: [Higuchi et al. 2014, JCEM (PubMed)](https://pubmed.ncbi.nlm.nih.gov/24840814/)]
- **N3** **Blau- und Cyananteile sind am wirksamsten.** Melanopsin ist um ~480 nm am empfindlichsten, das melanopische Wirkspektrum nach der Filterung durch die Augenmedien um 490 nm. Abends soll das Spektrum an kurzen Wellenlängen nahe diesem Maximum abgereichert sein. [Quelle: [Brown et al. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC8929548)]
- **N4** **Ein Bildschirm kann abends über 60 lx melanopische EDI** liefern. Eine reine Farbverschiebung senkt die melanopische Strahlung nur um etwa 50 %. Wirksam ist erst **Farbverschiebung plus Dimmen**. [Quelle: [Brown et al. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC8929548)]
  - Der Nachtmodus muss deshalb die Hintergrundbeleuchtung absenken, nicht nur die Farben ändern. [Ableitung]
- **N5** **Nachtlichter dimmen und rot halten.** Rotes Licht verschiebt den circadianen Rhythmus am wenigsten und unterdrückt Melatonin am wenigsten. [Quelle: [Harvard Health, Blue light has a dark side](https://www.health.harvard.edu/staying-healthy/blue-light-has-a-dark-side)]
- **N6** **TFT-Panel**: Das Tab A11+ hat ein TFT-LCD ([Samsung](https://www.samsung.com/uk/business/tablets/galaxy-tab-a/galaxy-tab-a11-plus-silver-256gb-wi-fi-sm-x230nzspeub/)), dessen Hintergrundbeleuchtung auch hinter schwarzen Pixeln leuchtet. [Ableitung]
  - Nachts muss die **Gerätehelligkeit** über Fully Kiosk minimiert werden. Ein schwarzer CSS-Hintergrund allein reicht nicht.
  - Fully Kiosk lässt sich in Helligkeit, Bildschirmschoner und Bildschirmschoner-Helligkeit fernsteuern. [Quelle: [Home Assistant, Fully Kiosk Browser Integration](https://www.home-assistant.io/integrations/fully_kiosk)]

### 3.2 Nachtfarben und Aufsteh-Ampel

- **N7** **Nachts keine Blau-, Cyan- oder Weißtöne** und keine grünen Flächen, solange Schlafenszeit ist. Erlaubt sind **Rot und Amber auf Schwarz** (`#000`). [Ableitung aus N3 und N5]
- **N8** **Messbare Helligkeitsgrenze** [Ableitung]:
  - Die melanopische EDI ist die photopische Beleuchtungsstärke × melanopisches DER. Das DER ist das Verhältnis zur Tageslichtquelle D65 bei gleicher photopischer Beleuchtungsstärke ([Brown et al. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC8929548)).
  - Für Rot und Amber ist das DER deutlich kleiner als 1. Ein **photopischer Messwert ≤ 1 lx** liegt dann sicher unter 1 lx melanopischer EDI.
  - Prüfung: Nachtansicht einschalten, Raum dunkel, Luxmeter oder Smartphone-Lichtsensor in 1 m Abstand auf Augenhöhe Richtung Tablet. Ziel ≤ 1 lx, wenn das Tablet vom Kinderbett aus sichtbar ist, sonst ≤ 10 lx (N1).
  - Smartphone-Sensoren sind ungenau, deshalb Reserve lassen.
- **N9** **Leuchtende Fläche minimal**: nachts nur Ampel und Uhrzeit, keine Karten, Fotos oder Flächenfüllungen. Ein konkreter Flächenanteil ist nicht belegt; maßgeblich ist die Messung in N8. [Ableitung / Prozentwert nicht belegt]
- **N10** **Grün erst zur Aufstehzeit.** Grün liegt spektral näher am melanopischen Maximum (N3) als Rot. Die grüne Phase beginnt deshalb erst, wenn Aufstehen erlaubt ist; dann ist Licht ohnehin erwünscht. Rot und Gelb (Amber) bleiben gedimmt. [Ableitung]
- **N11** **Ampel nie nur über Farbe** [Ableitung aus WCAG 1.4.1 und T17]:
  - Position wie bei einer echten Ampel (Rot oben, Gelb Mitte, Grün unten).
  - Dazu ein eindeutiges Symbol: Mond = liegen bleiben, Mond mit Sonne = gleich, Sonne = aufstehen.
  - Die nicht aktiven Lampen sind dunkel umrissen, nicht leuchtend.
- **N12** Ob Aufsteh-Uhren („OK-to-wake“) bei Kindern wirken, ist **nicht durch kontrollierte Studien belegt**; gefunden wurden nur Ratgeber- und Herstellerangaben. Kinderärztliche Ratgeber nennen Schlaf-Wach-Uhren als mögliche Hilfe. [Quelle: [Cleveland Clinic, Is your child waking up too early?](https://health.clevelandclinic.org/is-your-child-waking-up-too-early)] Die Ampel ist ein Hilfsmittel, keine belegte Intervention.
- **N13** **Berührung nachts weckt das Display nicht grell.** Jede Interaktion bleibt in der Nachtpalette und der Nachthelligkeit. Smart Displays zeigen bei Dunkelheit nur die Uhrzeit oder schalten den Bildschirm ganz aus (Google „Low-light mode“). [Quelle: [Google Nest Help, Ambient EQ](https://support.google.com/googlehome/answer/9137130); die Übertragung auf FamHub ist eine Ableitung]

### 3.3 Dunkelmodus allgemein (Tag und Abend)

- **D1** **Fläche dunkelgrau statt reinem Schwarz.** Material empfiehlt `#121212` als Grundfläche eines Dark Themes. [Quelle: [Google Codelab, Design a dark theme with Material](https://codelabs.developers.google.com/codelabs/design-material-darktheme), [Material 2, Dark theme](https://m2.material.io/design/color/dark-theme)]
  - Die FamHub-Canvas `#121312` entspricht dem.
  - Ausnahme: Nachtansicht auf `#000` (N7).
- **D2** **Kein reines Weiß `#FFFFFF` für Text auf dunklem Grund.** Laut Material kann es die Lesbarkeit beeinträchtigen. [Quelle: [Google Codelab](https://codelabs.developers.google.com/codelabs/design-material-darktheme)]
  - Weißer Text auf reinem Schwarz verursacht bei Astigmatismus **Halation**, ein „Verschwimmen“ der Zeichen. Etwa die Hälfte der Bevölkerung hat mindestens 0,5 dpt Astigmatismus, und Kontrastprüfer schlagen hier nicht an. [Quelle: [Level Access, Accessibility for People with Astigmatism](https://www.levelaccess.com/blog/accessibility-for-people-with-astigmatism/)]
  - Regel: Haupttext ist gebrochenes Weiß (FamHub `--color-fg: #e8e7e0`, 15,0:1 auf `#121312`).
  - Hinweis: Die Evidenz zu Halation stammt überwiegend aus Praxisquellen, kontrollierte Studien fehlen.
- **D3** **Gesättigte Farben auf dunklem Grund meiden**, weil sie „vibrieren“. Hellere, entsättigte Tonwerte verwenden. [Quelle: [Google Codelab](https://codelabs.developers.google.com/codelabs/design-material-darktheme)]
  - Keine kräftigen Markenfarben oder Verläufe als große Flächen. [Quelle: [Amazon Visual Foundations](https://developer.amazon.com/docs/alexaplus/add-ons/mcp-addon-visual-foundations.html)]
- **D4** **Textabstufung** über Helligkeit, nicht über zu geringe Deckkraft. Material arbeitet mit 87 % (hoch), 60 % (mittel) und 38 % (deaktiviert). [Quelle: [Google Codelab](https://codelabs.developers.google.com/codelabs/design-material-darktheme)]
  - 38 % reicht nur für deaktivierte Elemente, die WCAG ausdrücklich vom Kontrast ausnimmt ([SC 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)). Alles andere erfüllt K1 bis K3. [Ableitung]
- **D5** **Abendpalette**: Ab 3 Stunden vor der Kinder-Schlafenszeit (N1) sinkt die Gerätehelligkeit stufenweise. Akzente wechseln von Blau und Cyan (`--color-info`) zu Amber und Warm. [Ableitung aus N1–N4]

**Geprüfte Kontrastwerte für Nachtfarben** (WCAG-Formel, eigene Berechnung)

| Farbe                     | auf `#000` | auf `#121312` | Eignung                         |
| ------------------------- | ---------- | ------------- | ------------------------------- |
| `#FF453A` Rot             | 6,16:1     | 5,47:1        | Ampel Rot, Text ok              |
| `#FF0000` Rot             | 5,25:1     | 4,66:1        | knapp; nur auf `#000`           |
| `#B07A1E` gedimmtes Amber | 5,65:1     | 5,01:1        | Nacht-Uhr, Text ok              |
| `#8A5A10` dunkles Amber   | 3,55:1     | 3,15:1        | nur ≥ 24 px oder Grafik (K2/K3) |
| `#FFB000` Amber           | 11,46:1    | 10,17:1       | zu hell für nachts (N8 messen)  |
| `#C0392B` dunkles Rot     | 3,86:1     | 3,42:1        | nur ≥ 24 px oder Grafik         |

---

## 4. Zustände: leer, laden, Fehler, offline, Erfolg

**Leerzustand**

- **Z1** **Leerzustand = Statusaussage + Erklärung + eine direkte Aktion.** Nie einen leeren Container zeigen. [Quelle: [NN/g, Designing Empty States in Complex Applications: 3 Guidelines](https://www.nngroup.com/articles/empty-state-interface-design/)]
  - Beispiel: „Heute keine Termine. Neuer Termin“.
- **Z2** Während des Ladens erscheint **nie** „Keine Einträge“. Laut NN/g untergräbt eine solche irreführende Meldung das Vertrauen. [Quelle: [NN/g, Empty States](https://www.nngroup.com/articles/empty-state-interface-design/)]
- **Z3** **Am Tablet ist der Leerzustand positiv und ruhig.** Beispiel: „Alles erledigt“ mit Icon. Er belegt nicht mehr Platz als die gefüllte Karte. Die Aktion („hinzufügen“) gibt es am Tablet nur, wenn sie dort sinnvoll ist, sonst als Hinweis aufs Handy. [Ableitung aus Z1 und G2]

**Laden**

- **Z4** **Zeitschwellen**: bis 0,1 s wirkt eine Reaktion sofort, bis 1 s bleibt der Gedankenfluss erhalten, ab 10 s schwindet die Aufmerksamkeit. [Quelle: [NN/g, Response Times: The 3 Important Limits](https://www.nngroup.com/articles/response-times-3-important-limits/)]
- **Z5** **Anzeige nach Dauer** [Quelle: [NN/g, Skeleton Screens 101](https://www.nngroup.com/articles/skeleton-screens/)]:
  - unter 1 s keine Ladeanzeige;
  - Spinner für einzelne Module bei 2–10 s;
  - Skeleton für ganze Seiten unter 10 s;
  - über 10 s Fortschrittsbalken mit Zeitschätzung.
- **Z6** **Kein blockierender Vollbild-Lader.** Netzwerkanfragen dürfen Inhalte nicht blockieren. [Quelle: [web.dev, Offline UX design guidelines](https://web.dev/articles/offline-ux-design-guidelines)]
  - Das Tablet zeigt beim Nachladen den letzten Stand weiter. [Ableitung]

**Fehler**

- **Z7** **Fehlermeldungen**: nah an der Ursache, gut sichtbar, nicht nur über Farbe, in verständlicher Sprache, mit Lösungsvorschlag. Die Eingabe bleibt erhalten, niemand wird beschuldigt. [Quelle: [NN/g, Error-Message Guidelines](https://www.nngroup.com/articles/error-message-guidelines/)]
- **Z8** Fehler in Formularen werden als Text benannt und dem Feld zugeordnet. [Quelle: [WCAG SC 3.3.1 Error Identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html)]
- **Z9** **Am Tablet** zeigt ein Kartenfehler den letzten bekannten Stand mit „Stand: HH:MM“ und einem dezenten Warnsymbol. Die Karte verschwindet nicht und zeigt keinen Stacktrace. [Ableitung aus Z6 und O3]

**Offline**

- **O1** **Verbindungsstatus sofort melden** [Quelle: [web.dev, Offline UX](https://web.dev/articles/offline-ux-design-guidelines)]:
  - Sagen, was weiterhin geht.
  - Sagen, dass Aktionen nachgeholt werden, etwa „wird gesendet, sobald das Netz zurück ist“.
  - Unterscheiden, ob das Problem bei uns oder beim Nutzer liegt.
- **O2** **Handlungsorientierte Sprache statt „offline“**, das viele Nutzer missverstehen. [Quelle: [web.dev, Offline UX](https://web.dev/articles/offline-ux-design-guidelines)]
- **O3** **„Zuletzt aktualisiert“** bei zeitkritischen Daten anzeigen, also Kalender, Wetter und Einkauf. [Quelle: [web.dev, Offline UX](https://web.dev/articles/offline-ux-design-guidelines)]
- **O4** **Offline weiterarbeiten**: Aktionen in eine Warteschlange stellen und bestätigen, dass sie gespeichert sind und später synchronisiert werden. [Quelle: [web.dev, Offline UX](https://web.dev/articles/offline-ux-design-guidelines)]
- **O5** **Ausgrauen vermeiden**, wenn die Funktion offline weiter funktioniert. Status nie nur über Farbe zeigen. [Quelle: [web.dev, Offline UX](https://web.dev/articles/offline-ux-design-guidelines)]

**Erfolg und Feedback**

- **F1** **Jede Interaktion bekommt eine Rückmeldung**, ob sie erfolgreich war, auch eine kleine wie einen Farbwechsel. Das verhindert Mehrfachtippen. [Quelle: [NN/g, Visibility of System Status](https://www.nngroup.com/articles/visibility-system-status/)]
- **F2** Sichtbare Reaktion auf einen Tipp innerhalb von **0,1 s** (Pressed-State), auch wenn die Serverantwort länger dauert (optimistisch). [Ableitung aus Z4]
- **F3** **Kinder-Erfolg = Bild + Ton + Text.** Beispiel: Haken mit Animation, kurzer Ton und Punkte-Zahl. [Quelle: [Google, Building for kids](https://developers.google.com/building-for-kids/designing-engaging-apps)]
  - Kinder unter 6 verstanden im NN/g-Test subtile Rückmeldungen nicht. Übertriebene Gesichtsausdrücke und gesprochene Hinweise helfen. [Quelle: [NN/g, Kids Cognition](https://www.nngroup.com/articles/kids-cognition/)]
- **F4** Statusmeldungen (Toast, „gespeichert“, „offline“) sind per `role="status"` bzw. `aria-live` für Screenreader zugänglich, ohne den Fokus zu verschieben. [Quelle: [WCAG SC 4.1.3 Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)]
- **F5** **Zerstörerische Aktionen** wie Löschen bekommen eine Bestätigung oder ein „Rückgängig“. Apple empfiehlt eine Bestätigung bei schwer umkehrbaren Aktionen. [Quelle: [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)]
  - Am Tablet können Kinder nichts endgültig löschen. [Ableitung]

---

## 5. Mobile Formulare (Eltern-PWA, 390 × 844)

- **M1** **Sichtbares `<label>` über dem Feld.** Platzhalter ersetzen nie das Label. [Quelle: [web.dev, Sign-in form best practices](https://web.dev/articles/sign-in-form-best-practices), [NN/g, Placeholders in Form Fields Are Harmful](https://www.nngroup.com/videos/placeholders-form-fields/), [WCAG SC 3.3.2 Labels or Instructions](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html)]
- **M2** **Passender `type`** (`email`, `tel`, `date`, `time`, `url`), damit die richtige Tastatur erscheint. `inputmode="numeric"` für reine Ziffern wie PINs oder Mengen. Kein `type="number"` für IDs. [Quelle: [web.dev, Sign-in form best practices](https://web.dev/articles/sign-in-form-best-practices)]
- **M3** **`autocomplete`** überall setzen, wo es passt (`email`, `username`, `current-password`, `new-password`, `tel`, `name`). [Quelle: [web.dev, Sign-up form best practices](https://web.dev/articles/sign-up-form-best-practices), [WCAG SC 1.3.5 Identify Input Purpose](https://www.w3.org/WAI/WCAG22/Understanding/identify-input-purpose.html)]
- **M4** **`enterkeyhint`** setzen: `next` zwischen Feldern, `done` oder `send` beim letzten Feld, `search` in Suchfeldern. [Quelle: [MDN, enterkeyhint](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/enterkeyhint)]
- **M5** **Inline-Validierung nach der Eingabe** eines Werts, nicht erst beim Absenden. Dabei erklären, wie man den Fehler behebt. [Quelle: [web.dev, Sign-up form best practices](https://web.dev/articles/sign-up-form-best-practices)]
- **M6** **Schrift in Eingabefeldern ≥ 16 px.** web.dev hält 16 px auf Chrome für Android für schwer lesbar und nennt etwa **20 px** auf Mobilgeräten als passend. [Quelle: [web.dev, Sign-in form best practices](https://web.dev/articles/sign-in-form-best-practices)]
  - Dass iOS Safari bei Eingabeschrift unter 16 px automatisch zoomt, ist verbreitetes Praxiswissen, aber in keiner Primärquelle gefunden. [nicht belegt]
- **M7** **Zoom nicht sperren**, also kein `user-scalable=no` und kein kleines `maximum-scale`. [Quelle: [MDN, Viewport meta](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport)]
- **M8** **Safe Areas**: Mit `viewport-fit=cover` müssen die Variablen `env(safe-area-inset-*)` verwendet werden, sonst landen Inhalte unter Notch oder Rundungen. Fixe Leisten am unteren Rand bekommen `padding-bottom: calc(… + env(safe-area-inset-bottom, 0px))`. [Quelle: [MDN, Viewport meta](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport), [MDN, env()](https://developer.mozilla.org/en-US/docs/Web/CSS/env)]
- **M9** **Daumen**: 49 % der Smartphone-Nutzer bedienen einhändig, 36 % halten das Gerät in einer Hand und tippen mit der anderen, 15 % nutzen beide Hände (1.333 Beobachtungen). [Quelle: [Hoober 2013, How Do Users Really Hold Mobile Devices?](https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)]
  - Laut Nachtrag des Autors (2017) tippen Menschen in der **Bildschirmmitte** häufiger, schneller und genauer als an Ecken und Rändern.
  - Regel: Primäraktionen gehören in die untere Bildschirmhälfte, mittig oder in voller Breite, nicht in die oberen Ecken. [Ableitung]
- **M10** **Fokussierte Felder nicht verdecken**, weder durch Tastatur noch durch Sticky-Footer oder Toast. [Quelle: [WCAG SC 2.4.11 Focus Not Obscured (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)]
- **M11** **Touch-Ziele am Handy ≥ 44 × 44 CSS-px**, Abstand ≥ 8 px. [Quelle: T2–T4]
  - Die FamHub-Buttons mit `min-h-11` (44 px) erfüllen das in der Höhe. Die Breite muss mit `px-4` ebenfalls ≥ 44 px ergeben.

---

## 6. Kontrast und Bewegung

**Kontrast**

- **K1** **Text ≥ 4,5:1.** Großer Text (≥ 24 px oder ≥ 18,5 px fett) ≥ 3:1. Nicht runden: 4,499:1 ist nicht bestanden. [Quelle: [WCAG SC 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)]
- **K2** **UI-Komponenten und Grafiken ≥ 3:1** gegen angrenzende Farben. Das gilt für Feldränder, Icons, Fokusrahmen, Checkbox-Zustände und Diagrammteile. Deaktivierte Elemente sind ausgenommen. [Quelle: [WCAG SC 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)]
- **K3** **Am Wandtablet auch großen Text mit ≥ 4,5:1.** Formal würde 3:1 genügen, weil fast alles ≥ 24 px ist. Wegen der Distanz und gedimmter Abendhelligkeit wird hier trotzdem 4,5:1 verlangt. [Ableitung]
  - HFES verlangt bei einem Kontrast unter 3:1 eine Zeichenhöhe ≥ 30′. [Quelle: [HFES 100-2026 Draft, 4.9.1](https://www.hfes.org/Portals/0/Uploads/BSR%20HFES%20100-2026%20Draft%20%28003%29.pdf)]
- **K4** Kontrast **in jeder Palette** (Tag, Abend, Nacht) und auf **jeder Flächenstufe** (canvas, surface, raised, overlay) prüfen. Apple verlangt die Prüfung in hellem und dunklem Erscheinungsbild. [Quelle: [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility); die Übertragung auf FamHub-Paletten ist eine Ableitung]

**Bewegung**

- **B1** **`prefers-reduced-motion: reduce` respektieren.** Nicht notwendige Bewegung wird entfernt, reduziert oder ersetzt. Skalieren und Schwenken großer Objekte sind typische vestibuläre Auslöser. [Quelle: [MDN, prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)]
  - Ersatz: Überblenden statt Gleiten, keine Zooms, keine Unschärfe-Animationen. [Quelle: [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)]
- **B2** **Diashow**: Bei `reduce` gibt es keinen Ken-Burns-Effekt (Zoom oder Schwenk), nur harte Schnitte oder Überblenden. [Ableitung aus B1]
- **B3** **Automatisch bewegte Inhalte über 5 s** neben anderen Inhalten (Diashow, Laufschrift, rotierende Karten) brauchen Pause, Stopp oder Ausblenden. Das gilt auch für sich selbst aktualisierende Inhalte. [Quelle: [WCAG SC 2.2.2 Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)]
  - Am Tablet reicht ein Tipp, der die Diashow beendet. [Ableitung]
- **B4** **Nichts blinkt öfter als dreimal pro Sekunde**, auch keine Erfolgsanimation und kein Alarm. [Quelle: [WCAG SC 2.3.1 Three Flashes or Below Threshold](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)]
- **B5** Durch Interaktion ausgelöste Bewegungsanimationen lassen sich abschalten (B1 erfüllt das). [Quelle: [WCAG SC 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)]
- **B6** **Nachts keine Animation**, weder Sekunden-Puls noch Übergänge. [Ableitung aus N9 und G1]

---

## 7. Tageszeitabhängige Oberfläche

### 7.1 Was Forschung und Produkte sagen

- **LINC** (Familienkalender-Feldstudie): Die Familien platzierten den digitalen Kalender in der **Küche**, an einem öffentlichen Ort mit viel Durchgang. Gerade dieser Ort war ein Hauptnutzen, Kinder wurden stärker einbezogen. Leitlinien: einfache, flexible Eingabe, öffentlich und immer an, Übersicht auf einen Blick, Änderungen sichtbar machen. [Quelle: [Neustaedter, Brush & Greenberg 2007](https://grouplab.cpsc.ucalgary.ca/grouplab/uploads/Publications/Publications/2007-LinkFieldTrial.GI.pdf)]
- **„The Calendar is Crucial“**: Koordiniert wird meist nicht _im_ Kalender. Der Familienkalender ist vor allem ein **Werkzeug für Bewusstsein** darüber, was ansteht. [Quelle: [Neustaedter, Brush & Greenberg 2009, TOCHI](https://grouplab.cpsc.ucalgary.ca/grouplab/uploads/Publications/Publications/2009-CalendarCrucial.TOCHI.pdf)]
- **Smart Displays (Google)**: eine primäre Information pro Ansicht, sprach- bzw. distanztauglich, nichts Kritisches am unteren Rand. [Quelle: [Google Interactive Canvas](https://developers.google.com/assistant/interactivecanvas/design)]
  - Nest Hub passt Helligkeit und Farbtemperatur an den Raum an (Ambient EQ). Bei Dunkelheit zeigt er nur die Uhrzeit oder schaltet ab. [Quelle: [Google Nest Help](https://support.google.com/googlehome/answer/9137130)]
- **Echo Show (Amazon)**: geringe Informationsdichte, „clarity at a glance“, große Display-Schriftgrade für Uhrzeit und Wochentag. [Quelle: [Amazon Visual Foundations](https://developer.amazon.com/docs/alexaplus/add-ons/mcp-addon-visual-foundations.html), [APL Typography](https://developer.amazon.com/en-US/alexa/alexa-haus/visual-design/apl-style-guide/iconography-typography)]
- **Skylight und Hearth** (nur Herstellerangaben, keine Studien):
  - Aufgaben sind getrennt in „Chores“ (Pflichten) und „Routines“ (Routinen).
  - Spielerische Bestätigung, etwa Emoji-Feiern, und optional Sterne bzw. Belohnungen.
  - Platzierung in gemeinsamen Räumen wie Küche oder Flur, visuelle Struktur für Kinder, Farbe pro Person.

  [Quellen: [Skylight, How to manage chores and family tasks](https://myskylight.com/how-to-manage-chores-and-family-tasks-with-skylight-calendar), [Hearth Display, Produktseite](https://www.hearthdisplay.com/products/hearth-display)] Gestalterische Details werden **nicht** übernommen.

- **Studien zu tageszeitabhängigen Familien-Dashboards** wurden nicht gefunden. Die Modi in 7.2 sind deshalb Ableitungen aus den Quellen oben und aus Abschnitt 3. [nicht belegt als Gesamtkonzept]

### 7.2 Modi und Regeln

Zeitgrenzen sind pro Familie einstellbar. Startwerte sind nicht belegt.

**Morgen** (Aufbruch, Hektik)

- **TZ1** Die Fokus-Karte zeigt **den nächsten Aufbruch** mit Countdown, zum Beispiel „Los in 12 min“. Eine primäre Information pro Ansicht. [Ableitung aus G6]
- **TZ2** Für jedes Kind gibt es eine **Spalte oder Zeile mit Avatar**. Sie enthält die heutigen Termine und Stundenplan-Besonderheiten sowie die Morgenroutine als Icon-Checkliste (Kinder-Touch-Ziele, T6). [Ableitung aus G5, T6, T11 und T16]
- **TZ3** **Wetter als Kleidungs-Hinweis mit Icon** (Jacke, Regenschirm), nicht als Zahlenwerk. [Ableitung aus T11 und G2]
- **TZ4** **Keine Diashow und kein Bildschirmschoner** im Morgenfenster. Das Display bleibt an. [Ableitung aus G5]
- **TZ5** **Helligkeit normal bis hoch.** Morgens und tagsüber ist Licht circadian erwünscht. [Quelle zur Lichtwirkung: [Brown et al. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC8929548); die Übertragung auf das Display ist eine Ableitung]

**Tag** (meist niemand davor)

- **TZ6** **Ambient-Modus**: Diashow oder ruhige Übersicht mit Uhr (G9) und nächstem Termin. Der Modus bleibt unaufdringlich (G1). [Ableitung]
- **TZ7** **Bewegung weckt.** Fully Kiosk kann den Bildschirmschoner bei erkannter Bewegung beenden. [Quelle: [Fully Kiosk, Motion Detection](https://www.fully-kiosk.com/docs/en/features/motion-detection)]
  - Ein Tipp führt direkt zur Startansicht, nicht zur zuletzt offenen Detailansicht. [Ableitung]
- **TZ8** Die Diashow erfüllt B2 und B3. Neue Pinnwand-Einträge und Sprachnachrichten erscheinen als dezentes, aber aus 2 m erkennbares Badge. [Ableitung aus G3 und G9]

**Abend** (Abendroutine)

- **TZ9** Die Fokus-Karte zeigt die **Abendroutine** pro Kind (Zähne, Schlafanzug, Tasche packen) als Icon-Checkliste mit Erfolgsfeedback (F3). [Ableitung]
- **TZ10** Es gibt eine **Vorschau auf morgen**: erster Termin und was mitmuss. [Ableitung aus der LINC-Leitlinie „Übersicht auf einen Blick“]
- **TZ11** **Ab 3 Stunden vor der Kinder-Schlafenszeit** wird gedimmt und auf eine warme Palette umgestellt (D5). In der letzten Stunde vor dem Zubettgehen ist das Display maximal gedimmt (Hartstein: hohe Empfindlichkeit genau in dieser Stunde). [Ableitung aus N1, N2 und N4]
- **TZ12** Keine Fotos mit großen hellen oder blauen Flächen. Die Diashow ist abends aus oder gedimmt. [Ableitung aus N3 und N4]

**Nacht**

- **TZ13** **Nur Ampel + Uhr** auf `#000`, in Rot oder Amber, Gerätehelligkeit minimal (N6–N11). Sonst nichts. [Ableitung]
- **TZ14** Eine Berührung zeigt höchstens eine reduzierte Nachtübersicht (Uhrzeit, nächster Wecker) in Nachtfarben. Danach geht es automatisch zurück zur Nachtansicht (N13). [Ableitung]
- **TZ15** **Keine Töne und keine Benachrichtigungen** nachts, Notfälle ausgenommen. [nicht belegt; Produktentscheidung]

**Datenschutz an der Wand**

- **TZ16** **Gesundheitsdaten** zeigt das Wandtablet nur als neutrale Erinnerung, etwa „Medikament Lena 19:00“ als Icon. Diagnosen oder Werte erscheinen dort nie, Details nur am Handy. LINC zeigt: Ein öffentlich platzierter Kalender wird von allen Anwesenden gesehen, auch von Gästen. [Ableitung aus G5]

---

## 8. Offene Punkte und nicht Belegtes

- Es wurde keine Primärquelle für einen Mindestabstand zwischen Kinder-Touch-Zielen gefunden (T6) und keine für die Greifhöhe an Wandtablets (T19).
- Für die Wirksamkeit von Aufsteh-Ampeln wurden keine kontrollierten Studien gefunden (N12).
- Der iOS-Zoom bei Eingabeschrift unter 16 px ist Praxiswissen, aber in keiner Primärquelle nachgewiesen (M6).
- Halation ist vor allem in Praxisquellen beschrieben, Laborstudien fehlen (D2).
- Es gibt keinen belegten Grenzwert für den Anteil leuchtender Fläche nachts (N9). Maßgeblich ist die Luxmessung (N8).
- HFES 100-2026 ist ein Entwurf. Die Endfassung muss geprüft werden, sobald sie erscheint.
- Die Sehwinkel-Tabelle gilt für die 11″-Abmessungen und einen CSS-Viewport von 1280 px. Bei anderem Zoom oder anderer DPR in Fully Kiosk muss neu gerechnet werden.

---

## 9. Prüf-Checkliste (je Ansicht abhaken)

**Tablet – Tag**

1. [ ] Genau ein dominantes Element (Fokus-Karte), höchstens drei Größenstufen (G6, G16).
2. [ ] Uhrzeit ≥ 152 px, Fokus-Kernaussage ≥ 104 px (G9, G10).
3. [ ] Primärtext ≥ 32 px, Sekundärtext ≥ 26 px, nichts unter 20 px (G12–G14).
4. [ ] Kein Fließtext am Tablet, nur kurze Zeilen und Listen (G15).
5. [ ] Erwachsenen-Ziele ≥ 54 px, Kinder-Ziele ≥ 108 px, Abstand ≥ 8 px (T5, T6).
6. [ ] Jede kindrelevante Aktion hat ein wörtliches Icon, keine reinen Text-Buttons (T11, T12).
7. [ ] Personen werden über Farbe und Avatar unterschieden, nie nur über Farbe (T16, T17).
8. [ ] Jede Wisch- oder Ziehaktion hat eine Tipp-Alternative (T10).
9. [ ] Diashow: Tipp beendet sie; bei `reduce` kein Zoom oder Schwenk (B2, B3).
10. [ ] Ein Tipp aus dem Bildschirmschoner führt zur Startansicht (TZ7).

**Tablet – Morgen**

11. [ ] Die Fokus-Karte zeigt den nächsten Aufbruch mit Countdown (TZ1).
12. [ ] Jedes Kind hat Termine und Routine mit Avatar und Icons (TZ2).
13. [ ] Wetter erscheint als Kleidungs-Icon (TZ3).
14. [ ] Im Morgenfenster gibt es keinen Bildschirmschoner (TZ4).

**Tablet – Abend**

15. [ ] Die Abendroutine je Kind ist als Icon-Checkliste mit Bild-, Ton- und Text-Feedback umgesetzt (TZ9, F3).
16. [ ] Eine Vorschau auf morgen ist sichtbar (TZ10).
17. [ ] Ab 3 Stunden vor der Schlafenszeit sind Helligkeit und Blauanteile reduziert; keine blau oder cyan gefärbten Akzente (TZ11, D5).
18. [ ] Kontrast ist auch in der Abendpalette ≥ 4,5:1 (K3, K4).

**Tablet – Nacht**

19. [ ] Nur Ampel und Uhr auf `#000`, keine weiteren Flächen (TZ13, N9).
20. [ ] Nur Rot und Amber, kein Blau, Cyan oder Weiß; Grün erst zur Aufstehzeit (N7, N10).
21. [ ] Ampel mit Position und Symbol (Mond/Sonne), nicht nur Farbe (N11).
22. [ ] Gerätehelligkeit minimal; gemessen ≤ 1 lx (vom Kinderbett aus sichtbar) bzw. ≤ 10 lx in 1 m Abstand (N6, N8).
23. [ ] Berührung bleibt in Nachtfarbe und Nachthelligkeit und kehrt automatisch zurück (N13, TZ14).
24. [ ] Keine Animation und kein Ton (B6, TZ15).
25. [ ] Nachtfarben erfüllen die Kontrastwerte der Tabelle in 3.3 (K1, K2).

**Handy (PWA)**

26. [ ] Jedes Feld hat ein sichtbares Label darüber; Platzhalter dienen nur als Beispiel (M1).
27. [ ] `type`, `inputmode`, `autocomplete` und `enterkeyhint` sind passend gesetzt (M2–M4).
28. [ ] Eingabeschrift ≥ 16 px (Ziel 20 px); Zoom nicht gesperrt (M6, M7).
29. [ ] Validierung inline nach der Eingabe, Fehlertext am Feld mit Lösung (M5, Z7, Z8).
30. [ ] Untere Leisten berücksichtigen `env(safe-area-inset-bottom)`; der Fokus wird nicht verdeckt (M8, M10).
31. [ ] Primäraktion in der unteren Hälfte, mittig oder in voller Breite; Ziele ≥ 44 × 44 px (M9, M11).

**Allgemeine Zustände (beide Geräte)**

32. [ ] Leerzustand = Statusaussage + Erklärung + eine Aktion; am Tablet ruhig und positiv (Z1, Z3).
33. [ ] Während des Ladens nie „Keine Einträge“ (Z2).
34. [ ] Ladeanzeige nach Dauer gewählt; unter 1 s keine; kein blockierender Vollbild-Lader (Z5, Z6).
35. [ ] Fehler am Tablet zeigt den letzten Stand mit „Stand: HH:MM“; keine technischen Meldungen (Z9, O3).
36. [ ] Offline-Status in handlungsorientierter Sprache; Aktionen werden vorgemerkt und bestätigt (O1, O2, O4).
37. [ ] Jeder Tipp zeigt innerhalb von 0,1 s eine sichtbare Reaktion; Erfolg wird bestätigt (F1, F2).
38. [ ] Statusmeldungen per `role="status"` bzw. `aria-live` (F4).
39. [ ] Text ≥ 4,5:1, UI-Ränder, Icons und Fokus ≥ 3:1, ohne Rundung (K1, K2).
40. [ ] Kein Blinken über 3 Hz; `prefers-reduced-motion` greift überall (B1, B4).
