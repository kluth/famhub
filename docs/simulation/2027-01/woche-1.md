# FamHub-Simulation – Woche 1 (Fr 1. bis Do 7. Januar 2027)

Familie Berger, Bad Homburg (Hessen). Tablet hängt im Flur zur Küche (Sichtachse zum Esstisch, ca. 3–4 m). Bedienkonzept „ohne Anfassen“ (Abstand, Gesicht/Stimme, Zeigefinger, Daumen, offene Hand, Wischen) wird so gespielt, als wäre es gebaut; alles andere entspricht dem Stand in `docs/SPEC.md`.

**Rahmen der Woche**

- Weihnachtsferien Hessen 2026/27: 23.12.2026 – 12.01.2027 (laut OpenHolidays im Kalender als Ferienblock), erster Schultag Mi 13.01.
- Fr 1.1. Neujahr (bundesweiter Feiertag). Mi 6.1. Heilige Drei Könige ist in Hessen **kein** Feiertag (nur BW, BY, ST).
- Papa: erster Arbeitstag Mo 4.1. (pendelt mit S5 nach Frankfurt, bei Glätte Auto). Mama: Mo 4.1. Homeoffice, Di/Do Büro, Mi Homeoffice.
- Kinderbetreuung bis 12.1.: Oma Helga kann Di + Do, Jule (Babysitterin) Mi Nachmittag, Ferienspiele der Stadt sind ausgebucht.
- Müll (feste Rhythmen in FamHub, kein iCal): Bio freitags wöchentlich, Rest dienstags 14-tägig, Papier montags 4-wöchentlich. Die Stadt verschiebt nach Neujahr die Freitagsabfuhr auf Samstag. Weihnachtsbaum-Abholung laut Stadt-Flyer Sa 9.1. bzw. Sammelstellen.
- Wetter (gespielt): 1.1. grau 4 °C; 2.1. sonnig −2 °C; 3.1. Schnee im Taunus; 4.1. überfrierende Nässe −3 °C; 5.1. Schneefall; 6.1. Dauerfrost; 7.1. Tauwetter, Regen.
- Punkte zu Beginn: Lina 42 ⭐, Ben 27 ⭐. Ben hat PIN 1234, beide Kinder haben Gesicht eingelernt, Lina auch Stimme.

---

## Freitag, 1. Januar 2027 – Neujahr

### 06:48 – Ben und die grüne Ampel

Ben (6) ist um 0:40 ins Bett gegangen. Die Aufsteh-Ampel steht wie an jedem Freitag auf 6:45 und springt pünktlich auf Grün. Ben steht in Schlafanzug vor dem Tablet, 1,5 m. Das Tablet erkennt ihn und zeigt groß: „Guten Morgen, Ben! 🌟 Heute ist Neujahr.“ Dazu die Personen-Ansicht mit „Zähne putzen ⭐2“ und „Tisch decken – Ben ist dran“.
Ben hebt den Zeigefinger: „Darf ich Mama wecken?“ – Das Tablet (KI aus `ask`) antwortet allgemein: „Frag doch mal deine Eltern!“ Ben geht und weckt Mama.
**Schief:** Die Ampel kennt nur Wochentage. Es gibt keine Ausnahme „nach Silvester / Feiertag / Ferien später“. Mama hätte gestern Abend gern gesagt: „Hallo Tablet, morgen Ampel erst um acht.“
**Wunsch Mama:** Ferien-/Feiertagsprofil für Aufstehzeit und Schlafenszeit und eine einmalige Ausnahme per Sprache.

### 09:30 – Neujahrsfrühstück, Tablet in 3 m Entfernung

Alle sitzen am Esstisch, ca. 3 m vom Tablet. Laut Abstandslogik sind alle im Bereich „1–3 m, Person erkannt“. Weil Papa und Lina abwechselnd aufstehen (Kaffee, Saft), springt die Ansicht zwischen Familienansicht, „Papa“ und „Lina“ hin und her. Das Flackern nervt, Papa: „Kann das Ding mal stillhalten?“
Lina fragt laut: „Hallo Tablet, was gibt’s heute Mittag?“ – Antwort: „Heute Mittag steht nichts im Plan.“ (Stimmt, am Feiertag wurde nichts eingetragen.) Kein Vorschlag, obwohl im Kühlschrank Raclettekäse, Fondue-Fleisch und Baguette vom Silvesterabend liegen – die stehen aber nicht im Vorrat.
**Schief:** Kein „Am-Tisch-Modus“ (mehrere sitzen dauerhaft im Mittelbereich). Kein Wissen über Reste.
**Wunsch:** Ansicht stabil halten, solange mehrere Personen sitzen (Hysterese, Gruppenansicht); Reste erfassen.

### 10:15 – Reste aufnehmen

Mama will die Silvester-Reste erfassen: „Hallo Tablet, im Kühlschrank sind noch Raclettekäse, Fondue-Fleisch und eine halbe Flasche Sekt.“ – Das Tablet versteht das als `shopping.add` und fragt: „Soll ich Raclettekäse, Fondue-Fleisch und Sekt auf die Einkaufsliste setzen?“ Mama: offene Hand (Stopp). Danach öffnet sie per Touch die Vorratsseite – dort wird für jeden Artikel ein MHD verlangt. Bei „Fondue-Fleisch, roh, seit gestern offen“ weiß sie es nicht und tippt „morgen“.
**Schief:** Vorrat ist für verpackte Ware mit MHD gedacht; „angebrochen/Reste“ fehlt, ebenso Erfassung per Sprache oder per Foto ins Kühlschrankfach.
**Wunsch:** „Reste“ als eigene Art (angebrochen am, hält ~2–3 Tage, Vorschlag aus Lebensmittelart), Sprachintent „im Kühlschrank ist noch …“, Resteessen-Vorschlag.

### 12:00 – Wann ist wieder Schule?

Lina (9) steht vor dem Tablet: „Wie oft noch schlafen, bis die Schule wieder anfängt?“ – Das Tablet antwortet: „Noch 44 Mal schlafen bis zu den Osterferien.“ (Die Countdown-Logik kennt nur den nächsten Ferien**beginn**.) Lina: „Nee, bis die Schule ANFÄNGT!“ – Nachfrage im Gesprächsgedächtnis: „Wie bitte?“ wiederholt nur die alte Antwort.
**Schief:** Ferienende/erster Schultag ist kein Ziel; falsche Antwort mit voller Überzeugung.
**Wunsch:** „Ferien bis Di 12.1., Schule ab Mittwoch – noch 12 Mal schlafen.“ Und generell: wenn die App etwas nicht sicher weiß, lieber sagen „Das weiß ich nicht genau“.

### 15:00 – Neujahrsspaziergang & Müll

Papa beim Rausgehen, direkt am Tablet (Detailansicht): Auf der Müll-Karte steht „Heute: Biotonne“. Er schiebt die Tonne raus. Der Nachbar sagt: „Die kommen doch erst morgen, ist Feiertag.“
**Schief:** Feste Rhythmen verschieben sich nicht nach Feiertagen. Ein iCal der Stadt hätte das gehabt, die Bergers nutzen aber feste Regeln. Gestern Abend kam außerdem die Vorabend-Mitteilung „Morgen: Biotonne“ – am Silvesterabend um 18 Uhr, während Gäste da waren.
**Wunsch:** Automatische Feiertagsverschiebung (+1 Tag bis Samstag) bei festen Rhythmen, Hinweis „Abfuhr verschiebt sich wegen Neujahr“.

### 17:10 – Wochenend-Ausflug-Push

Pünktlich am Freitag ab 17 Uhr schickt FamHub den Ausflugs-Tipp: „Samstag sonnig, −2 °C: Wie wär’s mit dem Kurpark-Eisweiher?“ Gut. Aber am Neujahrsabend liegen alle auf dem Sofa; Mama findet es okay, Papa nervt die dritte Push des Tages (Neujahr-Countdown „heute“, Ausflug, Ganztags-Erinnerung „Neujahr“ um 7 Uhr).
**Schief:** Ganztägiger Kalendereintrag „Neujahr“ erzeugt die 7-Uhr-Erinnerung (an einem Feiertag!). Keine Bündelung.

### 21:30 – Abendroutine

Die Abendroutine beginnt 45 Minuten vor Bens Schlafenszeit (19:30 → 18:45). Nach Silvester ist das richtig, aber es gibt keine Ferien-Schlafenszeit; in den letzten Ferientagen soll es langsam wieder auf Schulrhythmus gehen. Ben macht die Routine um 21:30 („Zähne putzen“, „Schlafanzug“) – das Tablet sagt „Die Abendroutine ist vorbei“ und gibt keine 10 Punkte. Ben weint.
**Wunsch:** Routinen mit Ferienzeiten oder „heute später“ per Elternbestätigung (Daumen).

---

## Samstag, 2. Januar 2027

### 07:30 – Morgen ohne Ansage, aber mit Ampel

Ampel 7:30 (Samstag). Ben und Lina kommen zusammen. Zwei Gesichter erkannt: Die Personen-Ansicht zeigt erst Ben, dann Lina, dann Familienansicht. Lina sagt „Hallo Tablet, zeig meine Aufgaben“ – das Tablet erkennt ihre Stimme, zeigt Linas Aufgaben. Ben ruft dazwischen „Und meine!“ – Gesprächsgedächtnis versteht „Und Ben?“-Muster, zeigt Bens.
**Gut:** Das Gesprächsgedächtnis funktioniert.
**Schief:** Wenn zwei Kinder gleichzeitig davor stehen, sieht jedes die Sachen des anderen (harmlos bei Aufgaben, aber: auf Linas Ansicht steht der Countdown „Bens Geburtstag in 26 Tagen“ inklusive Geschenkidee? – Nein, Geschenkideen werden der Person nie gezeigt; aber Lina sieht als nicht Beschenkte die Ideen für Ben, während Ben danebensteht).
**Wunsch:** Mehrpersonen-Regel: Stehen mehrere vor dem Tablet, nur zeigen, was alle sehen dürfen.

### 09:00 – Wunschzettel-Nachlese

Mama sitzt mit dem Handy auf dem Sofa und räumt die Wunschzettel auf. Lina hatte 11 Wünsche, 7 hat sie bekommen (4 von den Eltern, 2 von Oma, 1 von Tante Kerstin). Die Reservierungen (wer besorgt) gibt es, aber Tante Kerstin ist kein Mitglied; ihr Geschenk ist nirgends vermerkt. Mama löscht die erfüllten Wünsche einzeln, damit nichts verloren geht, schreibt sie vorher aber auf einen Zettel: „Danke sagen: Oma (Lego, Buch), Kerstin (Bastelset), Opa Gerd (Geld).“
**Schief:** Kein Status „bekommen von …“, keine Danke-Liste, das Wissen wer was geschenkt hat geht verloren (wichtig für den nächsten Geburtstag: „Nicht schon wieder ein Bastelset“).
**Wunsch:** Wunsch → „Bekommen ✓ von Oma“; daraus Danke-Aufgaben je Kind (Karte malen, Foto/Sprachnachricht an Oma), Punkte; Geschenk-Historie für spätere Ideen; nicht erfüllte Wünsche automatisch auf „Geburtstag“ übertragen.

### 10:30 – Danke-Karten am Tablet

Lina will Oma Danke sagen: „Hallo Tablet, schick Oma ein Danke-Video.“ – Sprachnachrichten gehen vom Tablet nur an Eltern; Oma ist kein Mitglied. Das Tablet: „Das habe ich nicht verstanden.“ Lina malt eine Karte, hält sie vor die Kamera: „Mach ein Foto!“ – Foto-Nachricht auf der Pinnwand geht nur per Tipp (Kamera-Dialog). Per Sprache/Geste: nein.
**Wunsch:** „Foto davon“ per Sprache/Geste (Countdown 3-2-1 mit Daumen), Teilen an Kontakte außerhalb der Familie (Oma) über einen von den Eltern freigegebenen Link oder Weiterleitung über Mamas Handy.

### 11:00 – Großeinkauf nach den Feiertagen

Mama: „Hallo Tablet, was fehlt uns?“ – Das Tablet liest die Einkaufsliste vor (3 Artikel). Die Nachkauf-Vorschläge (auf der Einkaufsseite) zeigen: „Sahne“, „Sekt“, „Raclettekäse“ (weil über Weihnachten viermal gekauft) – aber nicht Milch, Brot, Haferflocken, die seit 10 Tagen „überfällig“ sind, weil sie in den Feiertagen anders eingekauft wurden (bei Oma gegessen, Bäcker statt Picnic).
Mama: „Füll den Picnic-Warenkorb.“ – Kein Sprachintent; sie muss am Handy auf „Picnic“ tippen. Nächstes Lieferfenster: Mo 4.1. 17–18 Uhr (Picnic liefert Sa 2.1. nicht im Gebiet) – das steht korrekt in der App, das Tablet sagt es auf Frage aber nicht („Wann kommt Picnic?“ → nicht verstanden).
**Schief:** Feiertagskäufe verzerren den Rhythmus; keine „Grundbestand nach Urlaub/Feiertagen“-Liste; kein Sprachzugriff auf Picnic.
**Wunsch:** Feiertage/Ferien als Ausreißer markieren; „Nach-den-Feiertagen-Auffüllen“ als Vorschlag mit Daumen; „Wann kommt Picnic?“ beantworten.

### 13:30 – Biotonne

Die Abfuhr kommt heute (Samstag). Das Tablet zeigt nichts davon – laut fester Regel war gestern. Papa hatte die Tonne stehen lassen, Glück gehabt.

### 16:00 – Weihnachtsbaum

Papa am Tablet: „Hallo Tablet, wann wird der Weihnachtsbaum abgeholt?“ – Antwort: „Als Nächstes kommt am Dienstag die Restmülltonne.“ (Müll-Intent ohne passenden Typ.) Die Bäume holt laut Flyer der Verein am Sa 9.1.; das steht nirgends in FamHub. Es gibt keinen Abfuhrtyp „Weihnachtsbaum“; Papa trägt es als Termin ein (per Handy, weil per Sprache kein Termin angelegt werden kann).
**Wunsch:** Abfuhrtyp „Weihnachtsbaum/Sondersammlung“, Erinnerung am Vorabend mit „Lametta ab, Baum bis 7 Uhr an die Straße“; dazu Familienaufgabe „Baum abschmücken“ mit Punkten.

### 19:00 – Ausflug planen per Abstimmung

Papa: „Hallo Tablet, morgen Ausflug: Feldberg rodeln oder Taunus-Therme?“ – Kein Intent für Abstimmungen per Sprache. Er legt die Umfrage per Handy an. Am Tablet stimmen alle per Anmeldung ab: Ben muss PIN eingeben oder Gesicht, Lina Gesicht. Mit Daumen hoch beim Vorlesen der Optionen wäre es schneller.
**Wunsch:** Schnellabstimmung per Geste: Tablet liest Option 1 vor, alle Anwesenden zeigen Daumen; Gesichter werden zugeordnet (jede Stimme einmal).

---

## Sonntag, 3. Januar 2027 – Familienausflug

### 08:00 – Morgen-Info

Papa vor dem Tablet, 2 m: Personen-Ansicht. Wetter: „Leichter Schneefall, −1 °C. Es schneit – Mütze und Handschuhe!“ Das Ausflugsziel Feldberg (880 m) hat −6 °C und 15 cm Schnee – das Tablet kennt nur das Wetter für Bad Homburg.
Papa: „Hallo Tablet, wie wird das Wetter auf dem Feldberg?“ – Antwort: Wetter für zu Hause.
**Wunsch:** Wetter für den Ausflugsort (Ort aus dem Ausflug), Schneehöhe, Straßenglätte.

### 08:30 – Packliste

Mama: „Was müssen wir für heute mitnehmen?“ – Die Mitbringliste ist schul-/wochentagsorientiert; sie zeigt „Mütze und Handschuhe“ (Wetter) für Lina und Ben. Schlitten, Thermoskanne, Wechselsocken, Brotdosen fehlen. Es gibt keine Packlisten (in der SPEC nur als Idee).
**Wunsch:** Packliste pro Ausflug/Anlass (Vorlage „Rodeln“, „Schwimmbad“, „Oma übernachten“), per Sprache „Pack für Rodeln“ und Abhaken per Daumen.

### 09:15 – Losfahren

Papa fragt „Hallo Tablet, ist die Saalburgstraße glatt?“ – kein Wissen. Abfahrt verzögert sich wegen Ben (Schneehose). Niemand weiß, wann der Parkplatz am Feldberg voll ist (passiert an Schneesonntagen ab 10 Uhr). Das ist außerhalb des Kosmos – okay, aber ein Hinweis „An Schneetagen ist der Feldberg früh voll“ aus früheren Ausflügen (letztes Jahr notiert?) wäre schön.
**Wunsch:** Ausflugs-Notizen/Erfahrungen am Ausflug speichern („Parkplatz früh voll“, „Hütte nur Barzahlung“) und beim nächsten Mal vorlesen.

### 16:30 – Zurück, Fotos

Mama teilt 12 Fotos vom Rodeln in die Diashow (Teilen aus der Galerie). Lina: „Zeig die Fotos von heute!“ – kein Intent; die Diashow zeigt nur im Bildschirmschoner, gemischt mit „Heute vor einem Jahr“.
**Wunsch:** „Zeig die Fotos von heute/vom Rodeln“ per Sprache, Wischen = nächstes Foto.

### 18:00 – Sonntagabend, Wochenvorschau

Mama: „Hallo Tablet, was ist diese Woche los?“ – Agenda-Intent nur für einen Tag („heute“, „morgen“). Sie bekommt: „Morgen: Nichts eingetragen.“ Tatsächlich fehlen Papas Termine, s. Montag.
**Wunsch:** Wochenbriefing am Sonntagabend (in der SPEC als Idee): Termine, wer betreut die Kinder, Müll, Picnic, Wetterextreme, Fristen. Proaktiv angeboten, mit Daumen „vorlesen“.

### 19:30 – Ben will Punkte für das Rodeln

Ben: „Ich hab den Schlitten getragen, krieg ich Punkte?“ – Kinder dürfen sich keine Punkte geben (richtig). Das Tablet sagt nur „Das habe ich nicht verstanden.“
**Wunsch:** Kind kann Punkte **beantragen**; Eltern bekommen Push/Rückfrage am Tablet („Ben hat den Schlitten getragen – 5 Punkte?“ 👍/👎). Kinder bestätigen nur Eigenes, Eltern bestätigen per Daumen.

---

## Montag, 4. Januar 2027 – Eltern wieder im Job, Kinder noch Ferien

### 05:55 – Papa und die Glätte

Papa steht in Jacke vor dem Tablet, 1 m. Detailansicht: Wetter „Frostig – warm anziehen 🧣“. Keine amtliche Glättewarnung (DWD hat für den Hochtaunuskreis „Glätte durch überfrierende Nässe“ ausgegeben). Die S5 fällt wegen Weichenstörung aus; der Abfahrtsmonitor zeigt die Abfahrt um 6:12 als „+18“, aber nur in seinem Zeitfenster und ohne Hinweis „Ausfall“.
Papa: „Hallo Tablet, fährt die S5?“ – kein Abfahrten-Intent. Er schaut aufs Handy.
**Wunsch:** amtliche Warnungen (Glätte, Sturm, Frost) als Fokus-Karte und proaktiv an den Pendler „Glätte: 10 Min. früher los, Scheiben kratzen“; Pendler-Verbindung pro Elternteil mit Ausfall-/Verspätungs-Push vor dem Losgehen.

### 06:00 – Morgenansage weckt die Kinder

Die Morgenansage bei erster Bewegung läuft heute nicht (Ferien = frei, korrekt). Aber das Tablet begrüßt Papa per Gesicht laut („Guten Morgen, Papa! Na, wieder Schreibtisch statt Sofa?“ – freche Begrüßung). Die Kinderzimmertür ist offen; Ben wacht auf.
**Wunsch:** Lautstärke nach Uhrzeit/Ferien, „Flüstermodus“ vor 7 Uhr; Begrüßung nur auf dem Display, wenn andere noch schlafen (Ampel rot = Hausruhe).

### 07:00 – Kalender fehlt

Mama (Homeoffice) fragt: „Hallo Tablet, wann ist Papa heute zurück?“ – Agenda heute: nichts. Papas Google-Kalender gleicht seit dem 28.12. nicht mehr ab (Testmodus, Refresh-Token nach 7 Tagen abgelaufen). Der Fehler steht nur in der App unter Kalender → Einstellungen, rot. Niemand hat es gesehen.
**Schief:** Stiller Ausfall; das Tablet antwortet selbstbewusst „nichts eingetragen“.
**Wunsch:** Systemzustand: Wenn eine Quelle (Kalender, Picnic, Untis, Abfuhr-iCal, Wetter) veraltet ist, sagt das Tablet das in der Antwort („Papas Kalender ist seit 7 Tagen nicht aktuell“), Push an den Besitzer mit Link „neu verbinden“, Statuspunkt am Tablet.

### 08:30 – Wer passt auf die Kinder auf?

Mama hat um 9:00 einen Teams-Call. Lina und Ben sind zu Hause. Das Tablet weiß nicht, dass heute „Mama HO, betreut nebenbei“ ist; Bringen & Abholen ist in den Ferien komplett aus. Mama: „Hallo Tablet, wer betreut die Kinder diese Woche?“ – nicht verstanden.
Sie schreibt auf die Pinnwand: „Mo Mama HO · Di Oma · Mi Mama HO + Jule ab 14 · Do Oma · Fr ???“ – der Freitag ist eine Lücke, die erst am Donnerstagabend auffällt.
**Wunsch:** Ferienbetreuungs-Plan je Kind und Tag (wie Bringen/Abholen, aber ganztägig/halbtags), Lücken-Warnung 1 Woche vorher, Anfrage an Oma/Jule (Gastzugang/Link), Oma/Jule sehen „ihren“ Tag.

### 09:05 – Videocall

Ben (6) läuft zum Tablet, hebt den Zeigefinger: „Hallo Tablet, erzähl mir eine Geschichte!“ – Das Tablet liest laut eine 200-Wort-Geschichte vor. Mama im Call im Nebenraum: Kollegen hören Tablet-Stimme. Sie ruft „Stopp!“ – das Tablet hört nur auf das Aktivierungswort bzw. erkennt im Nachhören vielleicht „Stopp“; offene Hand geht nur vor der Kamera.
**Wunsch:** Status „Mama im Call bis 10:00“ (per Sprache/Geste gesetzt oder aus dem Arbeitskalender), dann spricht das Tablet nur leise/zeigt Text, Kindern wird angezeigt „Mama im Call bis 10 – wichtig? Daumen hoch“, dann Push an Mama statt Rufen. Stopp-Wort auch aus der Ferne („Tablet, Ruhe!“).

### 12:30 – Mittagessen aus Resten

Mama: „Hallo Tablet, was kochen wir aus den Resten?“ – Essensvorschläge nutzen Vorrat mit MHD bis 6 Tage; Mama hatte gestern den Raclettekäse mit MHD 8.1. eingetragen → „Kartoffelgratin mit Käse“ wird vorgeschlagen. Sie zeigt Daumen hoch – das Eintragen klappt (Eltern, Rückfrage). Gut.
Ben will nachher auch „Daumen hoch“ zum Nachtisch-Vorschlag machen – wird ignoriert, weil Kinder keine Pläne ändern dürfen. Ben versteht nicht, warum. Tablet sagt nichts.
**Wunsch:** Kind-Daumen als „Stimme/Wunsch“ werten („Ben möchte Pudding“ → Eltern-Rückfrage) statt Ignorieren; kindgerechte Rückmeldung „Das entscheidet Mama, ich frag sie“.

### 15:00 – Rotation ohne Lina

Lina ist ab heute 15 Uhr bis Mittwoch bei Oma (Übernachtung). Mama trägt bei „Fällt aus“ für Lina „frei“ ein (geht nur über Bringen & Abholen). „Tisch decken“ (rotierend) zeigt morgen „Lina ist dran“; „Wer ist dran mit vorne sitzen?“ zählt Lina weiter. Ben macht es doppelt oder gar nicht.
**Wunsch:** Aufgaben-Rotation und „Wer ist dran?“ überspringen abwesende Personen; Aufgaben pausieren bei Abwesenheit, ohne dass der Garten verwelkt.

### 19:00 – Papa kommt heim, zu viele Hinweise

Papa vor dem Tablet: Fokus-Karte zeigt nacheinander Picnic-Lieferung (17–18 Uhr, war schon), „Restmüll morgen“, „Pollen: keine“, Familien-Glas „noch 23“, „Heute vor einem Jahr“. Er will nur wissen, ob die Kinder gegessen haben und ob morgen jemand Ben betreut. Antwort auf „Wie war der Tag?“ – keine Zusammenfassung möglich.
**Wunsch:** Tagesrückblick per Sprache für heimkommende Elternteile: „Ben hat 3 Aufgaben erledigt, Picnic ist gekommen, Oma hat Lina abgeholt, morgen kommt Oma um 8 für Ben.“

### 20:15 – Picnic-Kiste einräumen

Papa räumt die Picnic-Lieferung ein. Er möchte den Vorrat erfassen: „Hallo Tablet, Picnic ist da, alles einräumen.“ – Vorrat geht nur per Strichcode einzeln oder Handeingabe mit MHD. Er lässt es.
**Wunsch:** Picnic-Lieferung (Bestellung bekannt) automatisch in den Vorrat übernehmen, MHD typisch schätzen, nur Abweichungen per Sprache korrigieren.

---

## Dienstag, 5. Januar 2027

### 06:30 – Restmüll bei Schnee

Vorabend-Push kam gestern um 18 Uhr: „Morgen: Restmüll.“ Heute Schneefall. Papa fragt: „Holen die bei Schnee überhaupt ab?“ – Unbekannt (Stadt meldet Ausfälle auf der Webseite). Gehweg muss bis 7 Uhr geräumt sein (Satzung Bad Homburg, Räumpflicht 7–20 Uhr werktags).
**Wunsch:** „Winterdienst“-Hinweis: Schneefall in der Nacht → Morgen-Hinweis „Gehweg bis 7 Uhr räumen, wer ist dran?“ (mit „Wer ist dran?“-Rotation Papa/Mama, oder als Aufgabe für Lina mit Punkten).

### 08:00 – Oma kommt

Oma Helga steht im Flur vor dem Tablet. Gesicht unbekannt → Tablet bleibt 8 s still, dann Familienansicht. Oma: „Hallo Tablet, was essen die Kinder heute?“ – Das Tablet antwortet (Familienansicht ist lesbar). Oma: „Und wann muss Ben ins Bett?“ – Schlafenszeit steht nur im Babysitter-Modus; der ist nicht aktiv, Mama hat ihn vergessen.
Oma: „Gibt Ben noch irgendwelche Medizin?“ – „Das habe ich nicht verstanden.“
**Wunsch:** Gast-Profil „Oma“ (Gesicht freiwillig eingelernt, Rechte wie Babysitter: Notfallnummern, Schlafenszeiten, Medizin, Essen; keine Fristen/Finanzen/Kalender der Eltern). Babysitter-Modus schaltet sich automatisch ein, wenn ein eingetragener Betreuer erkannt wird oder laut Betreuungsplan.

### 10:00 – Ben, Oma und die Gesten

Ben zeigt Oma, was das Tablet kann. Er hebt beim Erzählen dauernd den Zeigefinger („Und dann, Oma …“) – das Tablet geht jedes Mal in den Zuhör-Modus (Zweiklang), dreimal hintereinander. Einmal zeigt Ben „Daumen hoch“ zu Oma, während auf dem Tablet gerade die Rückfrage „Soll ich ‚Lego‘ auf die Einkaufsliste setzen?“ stand (aus einem halb verstandenen Satz) → Eintrag erfolgt.
**Schief:** Gesten ohne Blickkontakt/ohne Absicht ausgelöst; Rückfrage aus Fehlverständnis bestätigt.
**Wunsch:** Geste zählt nur, wenn Gesicht zum Tablet zeigt und Hand ≥ 1 s ruhig; Bestätigung nur mit sichtbarem Ring-Countdown; Kinder-Einträge in die Einkaufsliste landen als „Vorschlag“ (Eltern bestätigen später).

### 12:00 – Lina will Ben grüßen

Lina ist bei Opa (Oma ist hier bei Ben). Sie hat kein Handy und möchte Ben eine Sprachnachricht aufs Tablet schicken. Sprachnachrichten ans Tablet kommen nur von Eltern-Handys; Opa hat keinen Zugang.
**Notiz:** Randfall, aber Teil des Gast-Themas: Großeltern als „Gäste mit Handy-Link“ (nur Sprachnachricht/Foto an das Tablet, nichts lesen).

### 17:30 – Frist & Elternbrief

Mama nach dem Büro, 1 m. Fokus-Karte: nichts Besonderes. Sie erinnert sich: Im Elternbrief vor den Ferien (gescannt am 4.12.) stand „Nach den Ferien: Einverständnis Schwimmunterricht unterschreiben und 12 € Kopiergeld mitbringen“. Sie hatte nur den Termin übernommen, nicht die Mitbringsel. Der Scan ist nach 30 Tagen gelöscht (seit 3.1.).
Mama: „Hallo Tablet, was stand im Elternbrief zum Schwimmen?“ – kein Zugriff, und die Daten sind weg.
**Wunsch:** Kurze Brief-Zusammenfassungen bis Schuljahresende behalten (ohne Bild), per Sprache durchsuchbar; beim Übernehmen-Dialog nicht übernommene Vorschläge später erneut vorlegen („Da war noch: 12 € Kopiergeld – übernehmen?“).

### 20:00 – Ben fragt nach Punkten von Weihnachten

Ben: „Wie viele Sterne hab ich?“ – „Ben, du hast 31 Sterne.“ Ben: „Kann ich Kino?“ – Belohnung „Kinoabend“ kostet 50. Das Tablet: nichts. Mit „Ich will Kinoabend einlösen“ geht’s (mit PIN/Gesicht), aber er hat zu wenig. Antwort: „Du brauchst noch 19 Sterne.“ Gut. Ben will dann den Kino-Gutschein von Oma (zu Weihnachten bekommen) einlösen – Gutscheine gibt es nicht.
**Wunsch:** Geschenk-Gutscheine (Kino, Zoo, „Ein Tag mit Papa“) mit Ablaufdatum und „einlösen planen“ → Termin.

---

## Mittwoch, 6. Januar 2027 – Heilige Drei Könige (in Hessen Arbeitstag)

### 07:30 – Feiertag oder nicht?

Mamas Kollegin in München hat frei. Mama: „Hallo Tablet, ist heute Feiertag?“ – kein Intent („Wann ist Neujahr?“ ginge). Das Tablet sagt das Datum.
**Wunsch:** „Ist heute/morgen Feiertag/Ferien?“ beantworten, inkl. Hinweis „In Bayern ja, in Hessen nein“.

### 10:30 – Sternsinger

Es klingelt, vier Sternsinger stehen im Flur, Mama sucht Kleingeld. Die Kamera erkennt vier fremde Gesichter, bleibt still – gut. Aber auf dem Display ist groß „Lina bei Oma bis heute 17 Uhr“ (Abwesenheit), „Ben: Fiebersaft bei Bedarf“ (seit gestern Abend, s. Do), und der Bildschirmschoner zeigt Familienfotos. Ein Sternsinger: „Oh, der Ben hat Fieber?“
**Schief:** Familienansicht zeigt private Infos auch für Fremde.
**Wunsch:** Gästemodus: Unbekannte Gesichter (ohne erkannte Familie daneben) → neutrale Ansicht (Uhr, Wetter, Schmuckfoto); Medizin, Abwesenheiten, Namen nur bei erkannten Familienmitgliedern; offene Hand 2 s = „Privat für 1 Stunde“.

### 11:00 – Kamera-Frage

Die Mutter eines Sternsingers fragt: „Filmt das Ding uns?“ Mama ist unsicher: Gesichtsmerkmale werden nur für eingelernte Personen gespeichert, aber die Kamera läuft. Das kleine Kamera-Symbol unten sieht niemand aus 2 m.
**Wunsch:** deutlich sichtbares Kamera-/Mikrofon-Symbol bei aktiver Erkennung, „Was speicherst du?“ beantwortet das Tablet selbst in zwei Sätzen; Besuchsmodus per Sprache („Wir haben Besuch“) schaltet Kamera und Mikro ab, bis wieder nur Familie da ist.

### 14:00 – Jule kommt

Jule (Babysitterin) übernimmt Ben ab 14 Uhr. Mama schaltet am Handy den Babysitter-Modus bis 18 Uhr ein. Das Tablet zeigt Notrufe, Bens Schlafenszeit, Medizin. Jule fragt: „Hallo Tablet, darf Ben fernsehen?“ – `ask` antwortet allgemein (KI ohne Familienwissen): „Das sollten die Eltern entscheiden.“ Mama hatte in den Babysitter-Hinweisen „max. 30 Min. Tablet/TV“ notiert.
**Wunsch:** Fragen werden zuerst aus den Familiendaten beantwortet (Babysitter-Hinweise, Regeln), nur sonst allgemein.

### 17:00 – Lina zurück

Lina kommt mit Oma zurück. Abwesenheit lief „bis heute“ – das Tablet zeigt sie weiter als abwesend bis Mitternacht, Aufgaben von heute sind für sie ausgeblendet. Lina will „Zimmer aufräumen“ für die Woche abhaken – geht.
Sie fragt: „Hallo Tablet, was hab ich verpasst?“ – keine Zusammenfassung.
**Wunsch:** „Was hab ich verpasst?“-Rückblick je Person (Pinnwand, neue Fotos, Punkte, Termine).

### 19:00 – Schulstart planen

Mama und Papa am Esstisch (3 m). Mama: „Hallo Tablet, was müssen wir für den Schulstart vorbereiten?“ – nicht verstanden. Was die App eigentlich weiß: Untis-Stundenplan ab 13.1. (Untis gleicht ab), Sportunterricht Mi → Turnbeutel, Schwimmkurs Lina (Do), Mitbringliste-Regeln, Elternabend 12.1. (aus Brief übernommen). Das alles ist da, aber verstreut.
**Wunsch:** Schulstart-Assistent 3 Tage vor Ferienende: Checkliste (Ranzen, Mäppchen auffüllen, Hausaufgaben aus den Ferien, Turnbeutel gewaschen, Busfahrkarte/Deutschlandticket-Schülerticket gültig, Abendroutine wieder auf Schulzeit) – Vorschlag per Daumen übernehmen, als Aufgaben an Kinder mit Punkten.

### 20:30 – Ausschlafen vs. Schulrhythmus

Papa: „Hallo Tablet, ab Sonntag Schlafenszeit wieder normal und Ampel 6:30.“ – kein Intent; Ampel ist per Wochentag ohnehin 6:30 (Schultage), aber in den Ferien hatte Mama per Hand alle Tage auf 7:30 umgestellt und muss sie jetzt einzeln zurückstellen.
**Wunsch:** Ferienprofil mit automatischem Umschalten, optional „Eingewöhnung“ (jeden Abend 15 Min. früher).

---

## Donnerstag, 7. Januar 2027

### 03:10 – Ben hat Fieber

Ben kommt nachts ins Elternschlafzimmer, Mama misst 39,1 °C. Sie geht in die Küche, Fiebersaft holen. Tablet im Nachtmodus (gedimmte Ampel). Mama flüstert: „Hallo Tablet, Ben hat 39,1 Fieber, Fiebersaft gegeben.“ – Nachtruhe: Sprache ist zwar an, aber die Intents kennen kein Fieber und keine Dosis per Sprache. Sie hakt die Dosis am Handy ab („bei Bedarf“, tatsächliche Uhrzeit).
**Schief:** Kein Fieberprotokoll; kein Mindestabstand (Ibuprofen 6–8 h, Paracetamol 6 h) und keine Tageshöchstmenge bei Bedarfsmedizin.

### 07:30 – Papa vs. Mama, wer gab wann?

Papa um 7:30: „Hallo Tablet, wann hat Ben zuletzt Fiebersaft bekommen?“ – kein Intent. Er schaut ins Handy: Dosis 3:12 von Mama. Er will um 8:00 wieder geben – nur 4 h 48 min Abstand. Niemand warnt.
**Wunsch:** „Wann zuletzt …?“ per Sprache; Warnung „Noch nicht – frühestens 9:12 (6 h Abstand). Bei Fieber über 3 Tagen oder unter 3 Monaten: Kinderarzt.“; Fieberverlauf als Mini-Kurve.

### 08:00 – Oma-Tag umplanen

Oma sollte heute kommen; Ben ist krank, Oma ist Risikopatientin. Mama: „Hallo Tablet, Ben ist krank.“ – Intent `absence` (krank) wird erkannt: „Ben ist heute krank. Soll ich das eintragen?“ Daumen hoch – eingetragen, „Gute Besserung!“. Aber: Oma kriegt keine Info, Betreuung heute ist offen (Mama muss ins Büro). Papa nimmt Kinderkrankentag – das muss er beim Arbeitgeber melden, ab Tag 1 ärztliche Bescheinigung für das Kinderkrankengeld.
**Wunsch:** Krank-Eintrag löst Kaskade aus (mit Rückfrage): Betreuungsplan-Lücke melden, Betreuer (Oma) benachrichtigen, Termine von Ben heute (Fußball-Hallentraining 17 Uhr) absagen vorschlagen, Erinnerung „Kinderkrankentag: Bescheinigung vom Kinderarzt“, ab Schulstart „Krankmeldung an Schule bis 8 Uhr“.

### 10:00 – Lina langweilt sich

Lina (9) vor dem Tablet: „Hallo Tablet, mir ist langweilig.“ – `ask` antwortet mit einer allgemeinen Idee („Male ein Bild!“). Sie hätte gerne etwas aus ihrem Kosmos: Wunschzettel-Bastelset von Kerstin ist da, Ausflugsideen drinnen, Aufgabe „Danke-Karte für Oma“ (gibt’s nicht), Familien-Glas braucht noch 23 Punkte.
**Wunsch:** „Mir ist langweilig“ → Vorschläge aus eigenen Daten (offene Aufgaben mit Punkten, neue Geschenke, Ideen-Liste, Lesezeit-Timer); Annahme per Daumen.

### 12:00 – Arzttermin

Mama ruft beim Kinderarzt an, Termin 15:20. Papa am Tablet: „Hallo Tablet, trag ein: heute 15:20 Kinderarzt mit Ben.“ – kein Intent zum Termin anlegen. Er tippt es am Handy. Danach fragt Lina: „Wann fahrt ihr zum Arzt?“ – Agenda: „Heute: Kinderarzt 15:20, Fußball 17 Uhr“ (Fußball ist nicht abgesagt).
**Wunsch:** Termin per Sprache anlegen mit Rückfrage (Daumen), Konflikterkennung („Ben ist krank – Fußball absagen?“).

### 16:30 – Nach dem Arzt: Rezept

Ben hat Antibiotikum bekommen, 2× täglich 5 ml für 7 Tage. Papa will es per Sprache eintragen: „Ben bekommt Amoxicillin zweimal am Tag 5 ml, sieben Tage.“ – kein Intent; per App eingetragen. Gut: die Erinnerungen kommen ab heute Abend an Eltern und Ben (Push 15–180 Min. danach).
**Wunsch:** Rezept/Beipackzettel vor die Kamera halten → Vorschlag (wie Elternbrief-Scanner) mit Dosis, Zeitraum, Abstand.

### 19:00 – Wochenrückblick der Woche

Lina fragt: „Wer hat diese Woche die meisten Punkte gesammelt?“ – kein Intent, nur „Wie viele Punkte habe ich?“. Familien-Glas: „Noch 18 bis voll.“
Am Abend sitzt Mama vor dem Tablet und denkt an Freitag: Die Lücke in der Ferienbetreuung (Fr 8.1.) fällt erst jetzt auf. Sie schreibt Jule per WhatsApp.
**Wunsch:** Lücken-Warnung für Betreuung früh, Wochenstatistik für Kinder („Lina 34 ⭐ diese Woche“).

---

## Querschnitt: Was die Familie über die Woche gelernt hat

- **Das Tablet weiß viel, sagt aber wenig davon.** Die meisten Fragen, die gestellt wurden („Haben wir noch …?“, „Wann zuletzt Fiebersaft?“, „Wann kommt Picnic?“, „Fährt die S5?“, „Wer betreut die Kinder?“, „Was stand im Brief?“), betreffen Daten, die FamHub hat oder haben könnte, aber es gibt keinen Intent dafür. `ask` geht an die KI ohne Familiendaten.
- **Feiertage und Ferien sind im System nur „frei“ oder „nicht frei“.** Ampel, Schlafenszeit, Abendroutine, Müllrhythmus, Aufgabenrotation, Kaufrhythmus und Erinnerungen kennen keine Ferien- oder Feiertagsvarianten.
- **Proaktive Meldungen:** einzeln sinnvoll, zusammen zu viele (7-Uhr-Ganztags-Push am Feiertag, Ausflug, Müll am Silvesterabend, Picnic).
- **Gesten:** Daumen/Zeigefinger werden im Alltag ständig ohne Absicht gemacht (Kinder melden sich, zeigen Oma etwas). Absichtserkennung ist Pflicht.
- **Privatsphäre:** Fremde (Sternsinger) sehen private Familieninfos, Kamera-Status ist kaum sichtbar.
- **Kinderschutz:** Kinder-Daumen ändern zu Recht nichts, bekommen aber keine Rückmeldung; Kinder können Punkte/Wünsche nicht beantragen.
