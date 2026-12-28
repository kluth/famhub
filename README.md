# FamHub 🏡

[![CI & Release](https://github.com/kluth/famhub/actions/workflows/ci.yml/badge.svg)](https://github.com/kluth/famhub/actions/workflows/ci.yml)

Familiendashboard für ein Tablet im Kioskmodus (Samsung Galaxy Tab A11+) und die Handys der Eltern.
Selbst gehostet, mehrere Familien pro Server, Zugang nur per Einladung.

Die Anforderungen stehen in [`docs/SPEC.md`](docs/SPEC.md).

![Tablet-Startbildschirm](docs/screenshots/kiosk-startbildschirm.png)

## Auf einen Blick

| Bereich      | Tablet (Kiosk)                                                   | Handy/PC (App)                                         |
| ------------ | ---------------------------------------------------------------- | ------------------------------------------------------ |
| Start        | Bunte Kacheln: Im Blick, Pinnwand, Termine, Aufgaben, Einkauf …  | Übersicht: Termine, offene Aufgaben, Einkauf, Pinnwand |
| Kalender     | Woche und Monat, Farbe pro Person                                | Terminliste, Google-Konten verbinden                   |
| Aufgaben     | Abhaken mit Bildern, Konfetti, Punkte                            | Aufgaben, Belohnungen und Punkte verwalten             |
| Einkauf      | Listen nach Gängen, „Wieder fällig“, Vorrat, Picnic-Lieferung    | Live beim Einkaufen, Picnic-Warenkorb, Vorrat scannen  |
| Essen        | Wochenplan mit großen Bildern, Eltern planen per Tipp            | Wochenplan, Lieblingsgerichte, Zutaten einkaufen       |
| Müllabfuhr   | „Morgen rausstellen: 🟡 Gelber Sack“, farbige Tonnen im Kalender | Abfuhrkalender der Stadt (iCal) oder fester Rhythmus   |
| Pinnwand     | Notizen mit Emojis, „Wer schreibt?“                              | Nachrichten schreiben, anheften                        |
| Morgen       | Fahrplan in Bildern, Zeit bis zum Losgehen, was mit muss         | Losgehzeiten, Fahrplan, Mitbring-Regeln                |
| Orga         | Ferien im Kalender, „Heute abholen: Papa“, Ferien-Countdown      | Elternbrief lesen, Fristen, Bringen & Abholen          |
| Unterwegs    | Stundenplan mit Ausfällen, „In 3 Min. losgehen“, Pakete          | WebUntis verbinden, Haltestellen, Pakete verfolgen     |
| Motivation   | Familien-Glas, Gewohnheits-Garten, „Wer ist dran?“ mit „Weiter“  | Glas aufstellen, Gewohnheiten markieren, Reihenfolgen  |
| Sprache      | „Hallo Tablet, ich habe Zähne geputzt!“ – „Und morgen?“          | Ein-/ausschalten, Aktivierungswort, wer was darf, KI   |
| Fotos        | Diashow als Bildschirmschoner, mit Uhr und Hinweisen             | Fotos hochladen, teilen oder aus Google Fotos wählen   |
| Mitteilungen | –                                                                | Erinnerungen, Belohnungen, neue Nachrichten (Push)     |
| Anmeldung    | Avatar antippen, bei Bedarf PIN                                  | E-Mail und Passwort                                    |

![Kalender am Tablet](docs/screenshots/kiosk-kalender.png)

| Aufgaben am Tablet                               | Einkauf am Tablet                              | App auf dem Handy                                     |
| ------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------- |
| ![Aufgaben](docs/screenshots/kiosk-aufgaben.png) | ![Einkauf](docs/screenshots/kiosk-einkauf.png) | ![Übersicht am Handy](docs/screenshots/app-handy.png) |

## Stand

### Meilenstein 33 – Neues Tablet-Design „Kacheln“ ✅

- **Die Familie hat gewählt**: Das Tablet zeigt jetzt große, bunte Kacheln auf dunklem Violett. Jede Kachel ist ein Bereich und öffnet ihn mit einem Tipp – Termine, Aufgaben, Einkauf, Essen, Belohnungen, Familie und mehr. Was nicht auf die erste Seite passt, kommt mit „Seite 1/2 ›“ unten rechts oder per Wischen.
- **Seite 1** zeigt, was gerade zählt: „Im Blick“ groß, daneben die Pinnwand, die Termine von heute und morgen und die offenen Aufgaben.
- **Unten** stehen alle aus der Familie mit ihren Sternen. Antippen meldet an, „Abmelden“ meldet ab. Daneben das Mikrofon und der Schnellzugriff.
- **Erkannt**: Wenn die Kamera jemanden begrüßt, erscheint dessen Karte – „Hi Ben!“, die Sterne, was noch fehlt bis zur nächsten Belohnung, die eigenen Aufgaben und das Wichtigste für heute. „Fertig!“ hakt die Aufgabe ab (nach dem Antippen des eigenen Bilds), „Noch nicht“ schließt, „Weiter“ zeigt die nächste.
- **Antworten** der Sprachsteuerung kommen als große farbige Karte, die Frage steht als Sprechblase darüber.
- Abends werden die Farben wärmer, nachts bleibt das Tablet wie bisher abgedunkelt.

### Meilenstein 32 – Essensvorschläge für die Woche ✅

- **Woche vorschlagen** unter _Mehr → Essensplan_ (Eltern): Ein Tipp füllt die freien Tage der Woche – abends, mittags oder beides – mit Gerichten aus eurem Rezeptbuch. Jedes bekommt eine kurze Begründung:
  - **Vorrat aufbrauchen**: Läuft etwas im Vorrat in den nächsten Tagen ab, kommt ein Gericht damit vor dem Ablaufdatum dran („Verbraucht Sahne (bis 25.12.)“). Jeder Vorrat wird nur einmal eingeplant.
  - **Angebote nutzen**: Mit Postleitzahl unter _Einkauf → Angebote_ zählt, was gerade im Prospekt ist („Im Angebot: Hackfleisch (REWE 3,99 €)“), samt der ungefähren Ersparnis für die Woche.
  - **Abwechslung**: Kein Gericht zweimal in der Woche, nicht zweimal hintereinander Nudeln, nichts, was es erst vor ein paar Tagen gab. Was lange nicht dran war oder oft gegessen wird, kommt eher; unter der Woche lieber Schnelles, am Wochenende darf es länger dauern.
- **Tauschen und übernehmen**: „Anderes“ wechselt das Gericht eines Tages. Sind alle schon verplant, tauschen zwei Tage. Abhaken, was übernommen werden soll; schon belegte Tage bleiben, wie sie sind. Danach setzt „Zutaten auf die Liste“ alles auf die Einkaufsliste.
- **Am Tablet fragen**: „Was sollen wir diese Woche kochen?“ oder „Hast du eine Idee fürs Abendessen am Freitag?“ – das Tablet liest Vorschläge für die nächsten fünf Abende (oder den einen Tag) vor, mit kurzem Grund („Heute Kartoffelsuppe, das verbraucht Sahne aus dem Vorrat. Morgen Milchreis, Milch ist gerade im Angebot.“). Fragt ein Elternteil, das am Tablet angemeldet, an der Stimme erkannt oder für „mit Namen sprechen“ freigeschaltet ist, kommt danach „Soll ich die in den Essensplan eintragen?“ – auf „Ja“ stehen sie im Plan, und auf ein zweites „Ja“ die Zutaten auf der Einkaufsliste. Kinder und Unbekannte hören nur die Vorschläge. Was eingetragen wird, merkt sich der Server (drei Minuten lang); ein anderer Satz dazwischen bricht die Rückfrage ab.
- **Mit KI** (Anthropic-Schlüssel oder KI-Abo): Wünsche wie „zweimal vegetarisch, Freitag Fisch, Mittwoch muss es schnell gehen“ zählen mit. Passt nichts aus dem Rezeptbuch, schlägt die KI auch ein einfaches neues Gericht vor („neue Idee“). Ihre Antwort wird geprüft; antwortet sie nicht, gibt es die Vorschläge nach Regeln.

### Meilenstein 31 – Familie & Kinder ✅

- **Abstimmungen** (_Mehr → Abstimmen & Ausflüge_, am Tablet unter _Familie_): Frage und Antworten eintippen, optional ein Ende. Alle bekommen eine Mitteilung, die Kinder stimmen am Tablet ab („Wer stimmt ab?“ – unten aufs eigene Bild tippen). Haben alle abgestimmt oder ist das Ende erreicht, kommt das Ergebnis als Mitteilung: „Pizza gewinnt (2 von 3 Stimmen)“. Wer noch fehlt, steht auf der Startseite. Jede Stimme am Tablet zählt nur für die Person, die sich gerade dafür gemeldet hat: Ist noch jemand von vorhin angemeldet, fragt das Tablet neu „Wer stimmt ab?“ – so überschreibt niemand aus Versehen die Stimme eines anderen. Dasselbe gilt für „Will ich mit“ bei Ausflügen.
- **Ausflugsideen mit Veranstaltungen**: Ideen für jederzeit („Zoo“) oder mit Zeitraum („Weihnachtsmarkt, 23.–27.12.“), dazu drinnen/draußen, Link und Hinweis. Jeder tippt ❤️ „will ich“. Am Wochenende schlägt FamHub eine Idee vor – bei Regen eine für drinnen, Veranstaltungen, die bald enden, zuerst – und freitags ab 17 Uhr kommt der Tipp als Mitteilung. „Planen“ trägt den Ausflug als ganztägigen Termin für alle ein, die mitwollen.
- **Wunschzettel und geheime Geschenkideen** (_Mehr → Wunschzettel_, am Tablet unter _Familie → Wünsche_): Jeder schreibt auf, was er sich wünscht, Kinder auch am Tablet. Wer etwas besorgt, tippt „Ich besorge das“ – sehen kann das nur der Rest der Familie, nie der, der es sich wünscht. Dazu geheime Ideen je Person, die die Person selbst nie sieht. Vor dem Geburtstag steht „in 12 Tagen Geburtstag“ dabei.
- **Heute vor einem Jahr**: Fotos des Bildschirmschoners und Termine vom selben Tag vor einem oder mehr Jahren erscheinen auf der Startseite („Heute vor 2 Jahren“, mit Bild) und als Erstes in der Diashow.
- **Sprachnachrichten in beide Richtungen** (_Mehr → Sprachnachrichten_, am Tablet unter _Familie → Nachrichten_): Am Handy antippen, sprechen, nochmal antippen – an alle am Tablet oder an eine Person. Am Tablet tippt das Kind „Wer spricht?“, dann sein Bild, und schickt die Nachricht an alle Eltern oder an Mama/Papa; die bekommen eine Mitteilung. Neue Nachrichten stehen ganz vorn auf der Startseite. Höchstens 2 Minuten, nach 7 Tagen werden sie gelöscht. Das Tablet braucht dafür das Mikrofon (siehe [Tablet einrichten](#tablet-einrichten-fully-kiosk-browser)).
- **Abendroutine mit Aufsteh-Ampel** (_Mehr → Abendroutine & Ampel_, einstellen nur Eltern): je Kind Schlafenszeit, wann die Routine beginnt (Standard 45 Minuten vorher) und die Schritte („🪥 Zähne putzen“). In dieser Zeit zeigt die Startseite am Tablet die Schritte zum Abhaken und „noch 20 Minuten“; ist alles erledigt, gibt es eine kleine Feier und Punkte (Standard 10, je Kind einstellbar, einmal je Abend – zurücknehmen und wieder abhaken zählt nicht doppelt). Für die Ampel je Wochentag eine Aufstehzeit eintragen: Nachts zeigt das abgedunkelte Tablet ein rotes Licht, kurz vorher gelb, ab der Zeit eine Stunde lang grün – „Du darfst aufstehen“. Für ein zweites Gerät im Kinderzimmer (altes Handy oder Tablet) als Startadresse `/kiosk/ampel` nehmen, nach dem Koppeln; `/kiosk/ampel?kind=Lina` zeigt nur ein Kind.
- Neuer Schalter unter _Mitteilungen_: „Familie“. In der Startseiten-Auswahl je Person gibt es „Sprachnachrichten, Abstimmungen & Ausflüge“ und „Heute vor einem Jahr“ – auch für kleine Kinder. Wer seine Startseite schon selbst zusammengestellt hat, muss die beiden neuen Bereiche dort einmal ankreuzen.
- Grenzen: Veranstaltungen tragt ihr selbst ein, FamHub sucht keine. Welches Tonformat eine Aufnahme hat, entscheidet der Browser (WebM, MP4 oder Ogg); ein sehr altes Handy kann eine Aufnahme vom Tablet unter Umständen nicht abspielen. Ein Abend-Zeitraum endet um Mitternacht.

### Meilenstein 30 – Gesundheit ✅

- **Medikamente mit Erinnerung** (_Mehr → Gesundheit_, eintragen nur Eltern): für wen, Menge, Uhrzeiten („8, 13 und 20 Uhr“ geht auch), Zeitraum („7 Tage“) oder dauerhaft, oder „bei Bedarf“. Wer gibt, hakt ab – in der App, am Tablet unter _Gesundheit_ (dort ohne Anmeldung, damit auch Oma oder der Babysitter abhaken können) oder direkt in der Mitteilung. Ist eine Dosis 15 Minuten nach der Uhrzeit nicht abgehakt, kommt „💊 Lina: Amoxicillin (20:00)“ mit dem Knopf „Gegeben“ – auch nachts, denn die Uhrzeit habt ihr selbst eingetragen. Auf der Startseite steht „Gleich Medizin“ und, wenn sie vergessen wurde, ganz vorn.
- **Pollenflug und UV**: Gebiet wählen (Vorschläge aus eurem Bundesland) und je Person ankreuzen, auf welche Pollen sie reagiert. FamHub holt den [Pollenflug-Gefahrenindex des Deutschen Wetterdienstes](https://www.dwd.de/pollenflug) (täglich gegen 11 Uhr neu, für heute und morgen) und zeigt auf der Startseite „Birke stark – betrifft Lina“, abends für morgen. Den UV-Index liefert Open-Meteo für euren Ort; ab 6 erinnert die Startseite tagsüber an Sonnenschutz und die Mitbringliste an Sonnencreme – auch an kühleren Tagen.
- **Vorsorge und Impfungen** je Person: U1 bis U9 nach der [Kinder-Richtlinie des G-BA](https://www.g-ba.de/downloads/62-492-4251/Kinder-RL_2026-06-18_iK-2026-08-20.pdf) (Zeitraum und Toleranz aus dem gelben Heft) und die J1 mit 12 bis 15 Jahren, berechnet aus dem Geburtstag. FamHub meldet sich, wenn eine Untersuchung dran ist, und zwei Wochen bevor sie zu spät wäre; „Erledigt“ mit Datum hakt ab. Impfungen mit Datum und nächster Fälligkeit – zwei Wochen vorher und am Tag kommt eine Erinnerung. Welche Impfung wann ansteht, sagt der [STIKO-Impfkalender](https://www.rki.de/impfkalender).
- **Babysitter-Modus am Tablet**: Unter _Gesundheit → Babysitter_ tragt ihr eure Nummern ein, je Kind Schlafenszeit und Wichtiges („Erdnussallergie“) und allgemeine Hinweise. „Babysitter-Modus starten – bis 23:00“ macht die Startseite zur Übersicht mit 112, 116117, 110, dem zuständigen Giftnotruf ([Liste des BfR](https://www.bfr.bund.de/deutsches-produktregister-de-pro/giftinformationszentren-in-deutschland/), änderbar), euren Nummern, den Kindern und der Medizin von heute zum Abhaken. Danach endet er von selbst.
- Neuer Schalter unter _Mitteilungen_: „Gesundheit“. Der Bereich _Gesundheit_ erscheint am Tablet, sobald ein Medikament läuft oder Pollenflug eingerichtet ist. In der Startseiten-Auswahl je Person gibt es „Medizin, Pollen & UV“ (auch für kleine Kinder – sie sehen nur ihre eigene) und „Vorsorge & Impfungen“.
- Die U10 (9–10 Jahre) hat der G-BA im August 2026 beschlossen; sie steht noch nicht in der Tabelle der Richtlinie und fehlt deshalb hier.

### Meilenstein 29 – Startseite je Person ✅

- **Jede Person hat ihre eigene Startseite am Tablet.** Wer unten auf sein Bild tippt, sieht nur, was ihn betrifft und was er versteht. Ein Kindergartenkind sieht zum Beispiel seine Aufgaben, wer es abholt („Mama holt dich ab“), was es zu essen gibt und wann Oma Geburtstag hat – aber keine Mülltonne, kein Picnic, keine Pakete und keinen Elternabend. Nach dem automatischen Abmelden zeigt das Tablet wieder alles für die Familie.
- **Einstellen** unter _Mehr → Mitglieder → Person → Startseite am Tablet_ (nur Eltern): Vorlagen „Kleines Kind“, „Schulkind“ und „Alles“ oder einzeln auswählen. Ohne Einstellung richtet sich FamHub nach dem Geburtstag: bis 5 Jahre „Kleines Kind“, ältere Kinder „Schulkind“, Erwachsene „Alles“. Mit „Uhrzeiten und Erklärungen“ aus bleiben nur Bild und Stichwort – für Kinder, die noch nicht lesen.

### Meilenstein 28 – Schule & Unterwegs ✅

- **Stundenplan aus WebUntis** (_Mehr → Stundenplan_, einrichten nur Eltern): Schule suchen (oder die WebUntis-Adresse aus dem Browser einfügen), mit dem Zugang aus der Untis-App anmelden und unter „Wessen Stundenplan?“ jedem Kind seinen Plan zuordnen. Mit Elternzugang erscheinen die eigenen Kinder zur Auswahl, sonst die Klassen. Ausfälle sind durchgestrichen, Vertretungen und Raumwechsel markiert („Aula statt R3“), darüber steht kurz „Erst zur 2. Stunde (08:45)“ oder „Schule aus um 11:30 statt 13:10“. Am Tablet unter _Schule_ als großes Wochenraster. FamHub gleicht tagsüber alle 30 Minuten ab (abends und nachts alle 3 Stunden) und schickt den Eltern eine Mitteilung „🎒 Lina morgen“, sobald sich für heute oder morgen etwas ändert – je Stand nur einmal und nie in der Nachtruhe. Das Passwort liegt verschlüsselt in FamHub, jede Sitzung wird sofort wieder beendet.
- **Abfahrten** (_Mehr → Abfahrten_): Haltestelle suchen, Fußweg in Minuten, auf Wunsch nur bestimmte Linien oder eine Richtung, für wen, und ein Zeitfenster für die Startseite (z. B. 06:30–08:30). Am Tablet zeigt _Unterwegs_ die nächsten Abfahrten mit Verspätung und Ausfällen; im Zeitfenster steht auf der Startseite „In 3 Min. losgehen – Bus 42 → Schulzentrum“, knapp davor ganz vorn als „Jetzt los!“. Daten von [Transitous](https://transitous.org) (offene, gemeinnützige Fahrplanauskunft, [Datenquellen](https://transitous.org/sources/), © OpenStreetMap-Mitwirkende). FamHub fragt nur, wenn jemand hinschaut, und merkt sich Abfahrten eine Minute.
- **Pakete** (_Mehr → Pakete_, alle in der Familie): Sendungsnummer eintragen, FamHub erkennt DHL, Hermes, DPD, GLS, UPS und Amazon am Format und verlinkt die Sendungsverfolgung. **DHL** verfolgt FamHub selbst, wenn die Eltern einmal einen kostenlosen Schlüssel von [developer.dhl.com](https://developer.dhl.com/) hinterlegen (Anleitung steht auf der Seite): Mitteilung „📦 Kommt heute: Winterschuhe“ bei Zustellung und „Angekommen“, auf der Startseite „Kommt heute – jemand zu Hause?“. Andere Dienste haben keine frei nutzbare Schnittstelle; dort hakt „Ist da“ ab. Zugestellte Pakete verschwinden nach 3 Tagen.
- Neuer Schalter unter _Mitteilungen_: „Schule & Pakete“. Die Bereiche _Schule_ und _Unterwegs_ erscheinen am Tablet erst, wenn etwas eingerichtet ist; mit allen Bereichen wird die Leiste links etwas schmaler.
- WebUntis hat keine offizielle Schnittstelle für Familien. FamHub nutzt dieselbe wie die WebUntis-Webseite; ändert Untis sie, kann der Abgleich ausfallen – der Hinweis steht dann beim Schulkonto.

### Meilenstein 27 – Einkauf-Paket ✅

- **Bei Picnic bestellen** (_Einkauf → Picnic verbinden_, nur Eltern): einmal mit E-Mail und Passwort des Picnic-Kontos anmelden und den Code aus der SMS eingeben. FamHub speichert nur den verschlüsselten Sitzungsschlüssel, **nie das Passwort**. Danach schlägt FamHub zu jedem offenen Artikel ein Picnic-Produkt vor (Auswahl aus bis zu fünf, „– nicht bei Picnic –“ lässt ihn weg), die Stückzahl kommt aus der Menge („2 Bananen“ → 2). „In den Picnic-Warenkorb“ legt alles hinein und hakt es auf Wunsch auf der Liste ab. **Bestellen und bezahlen** ihr wie gewohnt in der Picnic-App. Eure Wahl merkt sich FamHub fürs nächste Mal.
- **Preise von Picnic**: Ist Picnic verbunden, kommen die Preise auf der Einkaufsliste von dort – das beim Übertragen gemerkte Produkt sofort, sonst der beste Suchtreffer (im Hintergrund gesucht, danach lädt die Liste von selbst neu). Gerechnet wird in ganzen Packungen (500 g Hack bei 400-g-Packungen = 2). Angebote aus der Nähe ändern den Preis nicht, sondern stehen als eigener Eintrag unter dem Artikel, mit „… günstiger als Picnic“; die Summe zeigt, wie viel die Angebote sparen würden. Ein selbst übernommenes Angebot gilt weiterhin als Preis. Ohne Picnic bleibt es bei Angebot → eigener Preis → geschätzt.
- **Andere Namen für Picnic und die Angebote**: Zu jedem Artikel merkt sich FamHub andere Namen, unter denen Shops und Prospekte das Produkt führen. Ohne KI greifen feste Regeln (Umgangs- und Markennamen wie „Tempos“ → Taschentücher, „O-Saft“ → Orangensaft, „Semmeln“ → Brötchen, Name ohne Klammern und Prozent, Einzahl). Ist eine KI eingerichtet (Abo oder Anthropic-Schlüssel) und Picnic verbunden oder eine Postleitzahl für Angebote eingetragen, ergänzt sie im Hintergrund bessere Namen, sobald neue Artikel auf der Liste stehen („Schwammerl“ → Champignons, Pilze); die Picnic-Seite wartet darauf höchstens 20 Sekunden. Picnic sucht dann der Reihe nach mit diesen Namen, dem Artikelnamen und den Regeln, bis fünf Treffer da sind; unter dem Artikel steht „Gesucht auch als: …“. **Die Angebotssuche** fragt marktguru zusätzlich mit bis zu zwei anderen Namen je Artikel (gespeicherte zuerst, dann Umgangs- und Markennamen) und ordnet ein Angebot zu, wenn es zum Namen oder einem der anderen Namen passt – in der Preisliste, auf der Angebotsseite, beim Übernehmen eines Angebots und bei den Essensvorschlägen. Unter _Artikel bearbeiten → Auch suchen als_ seht und ändert ihr die Namen (mit Komma getrennt); von Hand Eingetragenes überschreibt die KI nie, leeren heißt wieder automatisch.
- **Flaschenpost-Zettel** (_Einkauf → Flaschenpost_, nur Eltern, ohne Konto): einmal die Postleitzahl eintragen, dann zeigt FamHub Lieferbedingungen (Mindestbestellwert, Liefergebühr) und schlägt zu jedem offenen Artikel passende Kisten und Packungen aus dem Flaschenpost-Katalog vor – mit Gebinde, Preis, Pfand und Bild. Unten steht der Bestellzettel mit Summe inklusive Pfand und Lieferung und dem Hinweis, wie viel bis zum Mindestbestellwert fehlt. **Bestellt wird im Shop oder in der Flaschenpost-App** („im Shop“ je Artikel oder „Zettel kopieren“): Den Warenkorb schützt Flaschenpost mit Login-Schutz und eigenem Schlüssel, den FamHub nicht umgeht. „Wahl merken“ wählt die Kiste beim nächsten Mal vor und hakt auf Wunsch ab.
- **Lieferfenster**: „Picnic kommt heute 17:20–17:40“ steht über der Einkaufsliste in der App und am Tablet; am Liefertag erscheint es auf der Startseite, eine Stunde vorher groß.
- **Vielleicht wieder fällig**: FamHub lernt aus dem Abhaken, wie oft ihr etwas kauft (ab drei Käufen an verschiedenen Tagen), und schlägt es über „Oft gekauft“ vor, sobald es wieder so weit ist – „Milch · alle 4 Tage · zuletzt vor 4 Tagen“. Ein Tipp setzt es auf die Liste, „×“ pausiert den Vorschlag eine Weile. Versehentlich abgehakt und zurückgenommen zählt nicht.
- **Vorrat & Haltbarkeit** (_Einkauf → Vorrat_, am Tablet unten links): beim Einräumen Strichcode scannen (Kamera, Chrome/Fully) oder eintippen – FamHub schlägt den Namen bei [Open Food Facts](https://world.openfoodfacts.org) nach und merkt sich Codes, die ihr selbst benennt. Mindesthaltbarkeit per Tipp („1 Woche“, „1 Monat“ …) oder Datum. „Bald aufbrauchen“ steht oben, dazu passende Lieblingsgerichte („Lasagne – braucht Hackfleisch“). Am Vortag kommt abends eine Mitteilung „🥛 Läuft morgen ab“, auf der Startseite steht „Heute aufbrauchen“. „Aufgebraucht“ nimmt es heraus.
- Flaschenpost hat keine offizielle Schnittstelle; FamHub liest nur den öffentlichen Katalog (eine Anfrage zur Zeit, sechs Stunden zwischengespeichert). Ändert der Shop ihn, findet die Suche zeitweise nichts.
- Picnic nutzt die inoffizielle Schnittstelle der Picnic-App (Paket `picnic-api`); ändert Picnic etwas, kann es ausfallen, bis das Paket nachzieht. Die Einkaufsliste funktioniert davon unabhängig. REWE kann später dazukommen.

### Meilenstein 26 – Foto-Nachrichten auf der Pinnwand ✅

- **Am Tablet**: „+ Notiz“ → eigenes Bild antippen → „Foto“. Die Kamera des Tablets öffnet sich groß, „Foto machen“ zählt 3 – 2 – 1, danach „Nochmal“ oder „Nehmen“. Mit „Andere Kamera“ geht auch die Rückkamera – etwa für ein gemaltes Bild. Text dazu ist freiwillig, Emojis reichen, ein Foto allein auch.
- **Am Handy**: _Pinnwand_ → „Foto“ öffnet Kamera oder Galerie des Handys.
- Auf der Pinnwand am Tablet erscheint ein kleines Vorschaubild, Antippen zeigt das Foto groß. Die Handys bekommen eine Mitteilung („📷 Schaut mal …“).
- Fotos werden im Browser verkleinert (höchstens 1280 px) und bleiben auf eurem Server. Sehen kann sie nur die eigene Familie; mit der Nachricht (Löschen oder Ablauf) verschwindet auch das Foto. Fully Kiosk braucht wie beim Gesicht „Enable Webcam Access“ und die https-Adresse.

### Meilenstein 25 – Anmelden mit Gesicht oder Stimme ✅

Für Kinder, die eine PIN noch nicht sicher tippen. Beides ist freiwillig und lässt sich unter _Einstellungen → Anmeldung am Tablet_ einzeln ein- und ausschalten oder strenger bzw. lockerer stellen.

- **Gesicht**: Am Tablet auf „Gesicht“ oder das eigene Bild tippen und kurz in die Kamera schauen – „Hallo Lina! 👋“. Das Tablet sagt dabei, was fehlt („Komm etwas näher“, „Schau in die Mitte“). Die Erkennung läuft im Browser des Tablets (Human/TensorFlow.js), zum Server gehen nur Zahlenwerte, **keine Fotos**.
- **Begrüßung**: Wer am Gesicht erkannt wird, bekommt mit der eingestellten Stimme (z. B. ElevenLabs) ein persönliches Hallo – passend zu Tageszeit und Person: Geburtstag (auch der von Geschwistern), nächster Termin, offene Aufgaben, gesammelte Sterne oder Wetter. Mit Anthropic-Schlüssel oder KI-Abo schreibt die KI jede Begrüßung neu und anders als die letzten, sonst wechseln sich viele Vorlagen ab. Jede Person höchstens alle 3 Stunden, nie in der Nachtruhe; abschaltbar unter Einstellungen → Anmeldung am Tablet (braucht die Sprachsteuerung).
- **Kamera bleibt an** (optional): Statt „Gesicht“ anzutippen, schaut das Tablet selbst, wer vorbeikommt, und sagt Hallo – angemeldet wird dabei niemand. Am Tablet zeigt „Kamera an“, dass sie läuft; in der Nachtruhe und während die Anmelde-Kamera offen ist, ist sie aus. Das Kamerabild verlässt das Tablet nie, nur die Merkmale zum Vergleichen. Einschalten unter _Einstellungen → Anmeldung am Tablet_.
- **Veräppeln**: Die Begrüßung kann auch liebevoll frech sein („Moin Lina! Ich dachte schon, das Bett hält dich fest.“) – immer oder gemischt, für jede Person einzeln abschaltbar. Nie über Aussehen, Schule oder Gefühle, und am Geburtstag gibt es Glückwünsche.
- **Stimme**: Auf „Stimme“ oder das eigene Bild tippen und etwas sagen. Die Stimme wird auf eurem Server erkannt (WeSpeaker-Modell, ~26 MB, steckt im Docker-Image). Gespeichert werden nur Zahlenwerte, **keine Aufnahmen**. Außerdem wissen Sprachbefehle dann ohne Namen, wer spricht: „Hallo Tablet, ich habe Zähne geputzt“ hakt bei dem Kind ab, dessen Stimme es ist – auch bei Kindern mit PIN. Sagt Mama „Lina hat Zähne geputzt“, zählt weiter Lina.
- **Einlernen** unter _Mitglieder → Name_: „Kamera/Mikrofon am Tablet öffnen“ – am Tablet erscheint sofort die Aufnahme, das Kind schaut fünfmal kurz in die Kamera (geradeaus, Kopf leicht drehen, lächeln) bzw. spricht fünf kurze Sätze nach. Geht auch mit Kamera/Mikrofon des Handys, am Tablet erkennt es aber besser. „Löschen“ entfernt alles wieder.
- Wer nicht erkannt wird, kommt mit „Mit PIN“ weiter. Tippt ein Kind auf das Bild eines Geschwisters, prüft das Tablet nur diese Person und lehnt ab („Ich bin mir nicht sicher, ob du Ben bist.“). Passen zwei Personen fast gleich gut, wird lieber nicht angemeldet.
- **Grenzen**: Ein gutes Foto bzw. eine Aufnahme kann das Tablet täuschen, Geschwister mit ähnlicher Stimme können verwechselt werden. Für Eltern-Profile (die am Tablet mehr dürfen) deshalb nur mit Bedacht. Fully Kiosk braucht dafür unter _Web Content_ „Enable Webcam Access“ bzw. „Enable Microphone Access“ und die https-Adresse.

### Meilenstein 24 – Ruhige Startseite ✅

- **Das Wichtigste steht in der Mitte**: Die Startseite am Tablet sucht laufend aus, was gerade zählt, und zeigt es groß – den Termin, der gleich anfängt, wer heute noch abholen muss, die Tonne am Abend vorher, das Geburtstagskind. Daneben stehen höchstens drei weitere Hinweise, alles andere bleibt weg. Ist nichts los, steht dort „Nichts Besonderes – genießt den Tag“.
- **Was wann vorne steht** (grob von wichtig nach weniger wichtig): Abholen ist noch offen → Termin in der nächsten Stunde → heute Geburtstag → Tonne am Vorabend (ab 16 Uhr) → Termin läuft gerade → Tonne steht heute früh noch drin → Abholen in den nächsten zwei Stunden → Termin in den nächsten drei Stunden → Familien-Glas voll → Termin morgen früh (am Abend) → Essen um die Essenszeit → offene Aufgaben am Nachmittag → spätere Termine. Jeder Hinweis lässt sich antippen und führt zur passenden Seite.
- **Weniger auf einmal**: Links stehen nur noch Wetter, die Termine von heute und morgen und „Wer ist dran?“. Müll, Essen, Countdowns, Abholen, Aufgaben und das Familien-Glas erscheinen nicht mehr als eigene Kästen, sondern nur dann, wenn sie gerade wichtig sind. Die Pinnwand ist kleiner; lange Notizen zeigen drei Zeilen, Antippen zeigt alles.
- Die Startseite rechnet mit der Uhr des Tablets und wechselt von selbst, ohne Neuladen.

### Meilenstein 23 – Motivation ✅

- **Familien-Glas** (unter _Aufgaben → Belohnungen_): ein gemeinsames Ziel für alle Kinder, zusätzlich zu den eigenen Punkten – etwa 300 Punkte für den Pizzaabend. Jede erledigte Aufgabe wirft ihre Punkte zusätzlich ins Glas, niemandem wird etwas abgezogen. Eltern können Teamarbeit mit einem Bonus (+5, +10, +25) belohnen. Am Tablet füllt sich ein Glas mit bunten Murmeln (Belohnungsseite, Kurzzeile auf der Startseite). Ist es voll, gibt es eine Feier am Tablet und eine Mitteilung an die Eltern; „Eingelöst – neues Glas beginnen“ stellt das nächste auf, frühere Gläser bleiben in der Liste.
- **Gewohnheits-Garten**: Beim Anlegen einer Aufgabe „🌱 Gewohnheit“ ankreuzen (geht bei wiederkehrenden Aufgaben, die jeder für sich erledigt). Für jedes Kind wächst dann eine Pflanze – 🌰 → 🌱 → 🌿 → 🪴 → Blüte. Jeder geschaffte Tag lässt sie wachsen, ein verpasster kostet einen Schritt. Klappt die Routine etwa sechs Wochen (85 % der Termine, z. B. 36 von 42 Tagen bei täglich), blüht sie: Feier am Tablet, Mitteilung an die Eltern, und ab dann gibt die Aufgabe für dieses Kind **keine Punkte mehr** – sie ist Gewohnheit. Am Tablet unter _Garten_, in der App unter _Aufgaben_. „Neu pflanzen“ setzt eine Pflanze für ein Kind zurück, falls die Gewohnheit wieder einschläft.
- **Wer ist dran?** (unter _Mehr → Wer ist dran?_): merkt sich die Reihenfolge bei Streitpunkten – vorne sitzen, Geschichte aussuchen, zuerst baden. Vorlagen per Tipp, Reihenfolge der Kinder frei sortierbar. Entweder „Weiter per Tipp“ (am Tablet auf der Startseite, ohne Anmeldung) oder „Jeden Tag der/die Nächste“. Versehentlich getippt? Fünf Minuten lang lässt es sich zurücknehmen; zwei schnelle Tipps zählen nur einmal. In der App steht auf der _Übersicht_, wer gerade dran ist – mit „Weiter →“ zum direkten Weiterreichen.
- **Sprache**: „Hallo Tablet, wer ist dran mit vorne sitzen?“ – „Bei „Vorne sitzen“ ist Tom dran, danach Lina.“ · „Wie voll ist das Glas?“ · „Zeig den Garten“. Beim Abhaken per Sprache erzählt das Tablet, wenn eine Pflanze aufblüht oder das Glas voll ist.

### Meilenstein 22 – Orga ✅

- **Elternbrief lesen**: Foto vom Elternbrief, Aushang oder Zettel machen (bis zu 4 Seiten oder ein PDF) – Claude liest ihn und schlägt **Termine**, **Mitbringsel** („5 € Ausflugsgeld am Freitag“) und **Fristen** („Abschnitt unterschreiben bis Donnerstag“) vor, mit dem passenden Kind. Ihr prüft, ändert bei Bedarf und übernehmt nur, was passt: Termine landen im Kalender, Mitbringsel am richtigen Morgen auf der Mitnehmen-Liste, Fristen im Fristenwächter. Die Fotos werden im Browser verkleinert, gehen an Anthropic und werden in FamHub nicht gespeichert. Braucht denselben Anthropic-Schlüssel wie das Sprachverständnis (_Einstellungen → Verstehen_). Unter _Mehr → Elternbrief lesen_, höchstens 20 Briefe pro Stunde.
- **Ferien & Feiertage je Bundesland**: In den Einstellungen das Bundesland wählen. FamHub lädt die Schulferien von [OpenHolidays](https://www.openholidaysapi.org) (wöchentlich aktualisiert) und kennt die Feiertage des Landes (Fronleichnam, Reformationstag, Allerheiligen, Buß- und Bettag …). Im Kalender stehen sie als Band über dem Tag, am Tablet zählt ein Countdown bis zu den nächsten Ferien, sechs Wochen vorher fragt eine Mitteilung „Betreuung und Urlaub schon geplant?“. Am Morgen sind Feiertage und – abschaltbar je Kind – Schulferien frei.
- **Fristenwächter** unter _Mehr → Fristen_: Ausweis, Reisepass, TÜV, Verträge, Impfungen. Erinnert am Abend nach Wahl einen Tag, eine Woche, einen Monat oder drei Monate vorher und am Tag selbst, mit „✓ Erledigt“ direkt in der Mitteilung. Wiederkehrende Fristen (TÜV alle 2 Jahre, Ausweis alle 10) rücken beim Erledigen weiter.
- **Bringen & Abholen** unter _Mehr → Bringen & Abholen_: fester Wochenplan je Kind („Mo: Papa bringt 7:30, Mama holt 16:00“), dazu die nächsten zwei Wochen mit Ausnahmen. „Ich kann nicht“ fragt die anderen Eltern per Mitteilung, „🙋 Ich mache das“ übernimmt direkt aus der Mitteilung. Ist am Abend vorher noch niemand eingetragen, kommt eine Warnung. Am Tablet steht „Heute abholen: Lina – Mama · 16:00“ und in der Morgenansicht „🚸 Papa bringt dich“. An Feiertagen und in den Ferien fällt es aus. **Punkte:** Wer bringt oder abholt, bekommt Punkte (Standard 5, unten auf der Seite einstellbar, 0 = aus), sobald die Uhrzeit vorbei ist – ohne Uhrzeit Bringen ab 12 und Abholen ab 18 Uhr. Wer übernommen hat, bekommt sie statt der geplanten Person; jede Fahrt zählt einmal. Die Punkte füllen auch das Familien-Glas. **Fällt aus:** Ist ein Kind krank, im Urlaub oder hat Kita/Schule zu, oben bei _Fällt aus_ Kind, Grund und Zeitraum eintragen (ein Tag oder bis zu 60 am Stück, ab gestern). Dann muss niemand bringen oder abholen, es gibt keine Warnung, keine Punkte, und die Morgenansicht zeigt „🤒 krank“ statt Losgehzeit. Wurden für gestern oder heute schon Punkte vergeben, werden sie zurückgebucht („↩️ … (fiel aus)“) – ebenso, wenn eine einzelne Fahrt auf „Fällt aus“ gesetzt wird oder jemand anderes sie übernommen hat. „Löschen“ stellt den Wochenplan wieder her. Auch am Tablet unter _Familie → 🤒 Fällt aus_: Kind und Grund antippen, Dauer wählen („Nur heute“, „Heute und morgen“, „Bis Freitag“), dann Mama oder Papa aufs eigene Bild. Per Sprache: „Hallo Tablet, Ben ist heute krank“, „Lina ist bis Freitag krank“, „Die Kita ist morgen zu“ – das Tablet fragt „Soll ich eintragen …?“, erst ein „Ja“ trägt ein. „Ben ist wieder gesund“ hebt es ab heute auf. Eintragen dürfen nur Eltern (angemeldet oder an der Stimme erkannt); sagt ein Kind „Ich bin krank“, wünscht das Tablet gute Besserung und verweist auf Mama oder Papa.
- **Mitnehmen an einem Tag**: Unter _Mehr → Morgen_ lässt sich neben festen Wochentagen und Stichworten auch ein einzelner Tag wählen („Laterne am 11.11.“).
- Mitteilungen zu Fristen, Ferien und Bringen & Abholen lassen sich unter _Mitteilungen_ abbestellen.

### Meilenstein 21 – Morgen ohne Stress ✅

- **Morgenansicht am Tablet**: Vor dem Losgehen (Standard 90 Minuten vorher) zeigt die Startseite für jedes Kind eine Spalte:
  - **Fahrplan in Bildern** zum Abhaken: Klo → Anziehen → Frühstück → Zähne → Ranzen → Schuhe. Große Bilder für Kinder, die noch nicht lesen, Text für die anderen. Ist alles abgehakt, gibt es Konfetti.
  - **Sichtbare Zeit**: Eine Scheibe schrumpft bis zum Losgehen, „noch 12 Minuten“. Grün, ab 15 Minuten gelb, ab 5 Minuten rot.
  - **Mitnehmen**: was heute mit muss – an festen Wochentagen („Mittwoch: Turnbeutel“), wenn ein Termin des Kindes ein Stichwort enthält („Schwimm…“ → Badesachen) und nach dem Wetter (Regenjacke, Mütze und Handschuhe, Sonnencreme).
  - „Übersicht“ führt zurück zur normalen Startseite. Solange die Morgenansicht offen ist, bleiben Bildschirmschoner und Abdunkeln aus.
- **Schnellzugriff unten rechts**: Ein runder Knopf mit Zahl sammelt, was gerade dran ist oder in der letzten Stunde dran war – ein verkleinerter Sprach-Timer (mit Restzeit), fällige Medizin (ab 30 Minuten vorher bis 2 Stunden danach, solange nicht abgehakt), Morgen-Fahrplan, Abendroutine (mit Stand je Kind, z. B. „Lina 2/3 · Ben ✓“), Babysitter-Modus und die grüne Aufsteh-Ampel. Den Timer verkleinert der Knopf oben links an der Uhr; ist die Zeit um, kommt er von selbst wieder groß. Ein Tipp öffnet die Liste, ein Eintrag holt die Ansicht zurück – auch nach „Übersicht“ und von jeder anderen Seite des Tablets. Was schon groß zu sehen ist, steht nicht doppelt drin; ist nichts dran, verschwindet der Knopf.
- **Losgehzeit**: fest je Kind und Wochentag. Steht ein Termin am Vormittag im Kalender, der früher losgehen verlangt („Zahnarzt 7:30“), gilt dessen Beginn minus Wegzeit. An bundesweiten Feiertagen und bei ganztägigen Terminen wie „Herbstferien“, „Kita Schließtag“ oder „Lina krank“ ist frei.
- **Morgen-Ansage**: Bei der ersten Bewegung vor dem Tablet (Bewegungserkennung von Fully, Plus) sagt es den Tag an: „Guten Morgen! Heute ist Mittwoch. Draußen sind es 4 Grad – Leichter Regen. Lina, los geht es um 7 Uhr 35. Denk an Turnbeutel und Regenjacke.“ Einmal am Tag; ohne Bewegungserkennung beim ersten Antippen. Braucht die Sprachsteuerung.
- **Sprach-Timer**: „Hallo Tablet, zwei Minuten Zähneputzen“ oder „Stell einen Timer auf fünf Minuten“. Eine große Scheibe zählt herunter, am Ende sagt das Tablet „Die Zeit ist um!“.
- Einstellen unter _Mehr → Morgen_: Losgehzeiten, Wegzeit, Fahrplan (mit Vorschlag zum Übernehmen), Mitbring-Regeln, Wetter-Tipps und Ansage.

### Meilenstein 20 – Sprache aus dem Zusammenhang ✅

- **Nachfragen**: Das Tablet merkt sich ein paar Minuten lang, worüber gerade gesprochen wird. Nach „Was gibt es heute zu essen?“ reicht „Und morgen?“ oder „Und abends?“, nach „Wie viele Punkte hat Lina?“ ein „Und Tom?“, nach „Schreib Milch auf“ ein „Und Brot“. „Wie bitte?“ wiederholt die letzte Antwort.
- **Weiter zuhören**: Nach einer Antwort hört das Tablet etwa 5 Sekunden ohne Aktivierungswort weiter. Kommt nichts oder nur Gemurmel, schließt es still. Abschaltbar unter _Einstellungen → Verstehen_.
- **Mehr Alltagssprache** auch ohne KI: „Wir haben keine Milch mehr“, „Der Kaffee ist alle“, „Kannst du Brot aufschreiben?“, „Ich geh gleich einkaufen“ (liest die Liste vor), „Was soll ich morgen anziehen?“, „… am Wochenende“.
- **Freie Sätze mit Claude** (optional): Mit einem eigenen Anthropic-API-Schlüssel versteht das Tablet auch Umschreibungen wie „Brauch ich morgen ’ne Jacke?“ oder „Bin fertig mit Zähneputzen, ich bin’s, Lina“. Claude bestimmt nur, _was_ gemeint ist. Ausgeführt und beantwortet wird wie bisher von FamHub aus den eigenen Daten, und jede Angabe wird gegen eure Familie geprüft (nur echte Aufgaben, Listen und Personen). Eindeutiges wie „Wie spät ist es?“ oder „Danke“ geht nicht an Claude. Antwortet Claude nicht innerhalb von 8 Sekunden oder gar nicht, verstehen die Regeln weiter. Einrichtung unter [Sprachsteuerung](#sprachsteuerung).
- **Fragen, Witze, Gute-Nacht-Geschichten** (mit KI): „Warum ist der Himmel blau?“ – das Tablet antwortet kurz und kindgerecht (Gefährliches nur mit Erwachsenen, schwere Themen ruhig und mit dem Hinweis, mit den Eltern zu sprechen, Aktuelles kennt es nicht). „Erzähl mir einen Witz“ geht auch ohne KI mit eingebauten Kinderwitzen. „Erzähl mir eine Gute-Nacht-Geschichte über einen Drachen“ erzählt eine ruhige Geschichte von etwa zwei Minuten mit dem Kind als Hauptfigur. Gilt mit Anthropic-Schlüssel wie mit KI-Abo.
- **Jedes Mal neu fragen**: Abhaken, Rückgängig, Belohnung einlösen, Abstimmen und „Will ich mit“ zählen am Tablet nur für jemanden, der sich gerade eben (vor höchstens 30 Sekunden) für genau diese Eingabe gemeldet hat. Wer danach tippt, wird wieder gefragt – auch wenn noch jemand angemeldet ist. So landen Punkte und Stimmen nie bei der Person davor.
- Abhaken per Sprache braucht weiterhin den Namen im Satz (oder eine Anmeldung am Tablet): Das Gedächtnis gibt Punkte nie dem Kind, das vorhin gesprochen hat.

### Meilenstein 19 – Bildschirmschoner mit Fotos ✅

- **Diashow am Tablet**: Tippt eine Weile niemand (Standard 5 Minuten), zeigt das Tablet eure Fotos – gemischt, sanft überblendet und langsam heranzoomend, mit großer Uhr, Datum, Wetter und bis zu drei Hinweisen („Morgen rausstellen: Papier“, „16:00 Klavier“). Hochkant-Fotos bekommen einen unscharfen Hintergrund statt schwarzer Ränder. Antippen, eine Taste oder das Aktivierungswort weckt es auf; das Antippen löst sonst nichts aus. Dahinter geht es zurück zum Startbildschirm.
- **Fotos** unter _Mehr → Fotos & Bildschirmschoner_:
  - **Hochladen** vom Handy oder PC. Der Browser verkleinert jedes Foto vorher auf höchstens 1920 Pixel (Handy-Fotos haben oft 5–10 MB).
  - **Teilen → FamHub** direkt aus der Galerie (FamHub als App installiert). Text und Links gehen wie bisher an Einkauf oder Pinnwand.
  - **Aus Google Fotos auswählen**: Google erlaubt Apps seit 2025 nicht mehr, Alben selbst zu lesen. Stattdessen wählt man in Googles eigener Auswahl Fotos aus (bis zu 200 auf einmal), FamHub lädt genau diese herunter. Neue Fotos im Album kommen nicht von selbst dazu – bei Bedarf einfach wieder auswählen; doppelte werden erkannt, Videos übersprungen. FamHub speichert dafür keinen dauerhaften Google-Zugang. Nötig: Google ist auf dem Server eingerichtet und die _Google Photos Picker API_ im Cloud-Projekt aktiviert (siehe Server-Administration).
  - Alle Fotos liegen verkleinert in der eigenen Datenbank (höchstens 1000 je Familie); das Tablet braucht keine Verbindung zu Google. Löschen dürfen Eltern und wer das Foto hinzugefügt hat.
- **Einstellbar** (Eltern): Wartezeit (aus, 1–30 Minuten), Anzeigedauer je Foto und die **Nachtruhe** (Standard 22 bis 6 Uhr). Nachts gibt es keine Fotos; der Bildschirm wird wie bisher abgedunkelt.
- Den Bildschirmschoner von Fully Kiosk dafür ausgeschaltet lassen.

### Meilenstein 18 – Angebote, Preise und Rezeptbuch ✅

- **Angebote aus der Nähe**: Unter _Einkauf → Angebote_ eure Postleitzahl eintragen und auf Wunsch die Märkte wählen (Lidl, Aldi, Rewe …). FamHub holt die aktuellen Prospekt-Angebote von marktguru.de.
  - An passenden Artikeln der Liste steht das günstigste gültige Angebot, z. B. „Angebot: Lidl 0,99 € · bis Sa“. „Milch“ passt zu „Vollmilch“, aber nicht zu „Milchschokolade“.
  - Freie Suche („Kaffee“) und eine Übersicht, was von euren oft gekauften Sachen gerade im Angebot ist.
  - **Angebot auf die Liste**: Der Artikel trägt dann den Markt mit Preis und letztem Angebotstag. Steht ein passender Artikel schon drauf, bekommt er den Markt dazu, statt doppelt dazustehen.
  - Die Angebote werden 6 Stunden zwischengespeichert und im Hintergrund nachgeladen, die Liste wartet nie darauf. Die Schlüssel für marktguru liest FamHub wie die Webseite selbst von deren Startseite.
- **Preisliste**: Über der Liste steht, was der Einkauf ungefähr kostet, und jeder Artikel hat einen Preis, umgerechnet auf die Menge auf der Liste (500 g Butter = 2 Packungen). Gerechnet wird mit Gewicht, Inhalt, Stück und Packungen – auch „500g“ ohne Leerzeichen, Mehrfachpackungen („3 x 200 g“, „6 × 1,5 l“), „2 Packungen“, „1 Bund“, „2 Flaschen“ und Kisten (6 × 1,5 l bzw. 12 bzw. 20 Flaschen). Eine bloße Zahl meint die übliche Menge („2“ Milch = 2 l). Übernommene Angebote merken sich ihre Packungsgröße und werden ebenfalls auf die Menge umgerechnet. Der Preis kommt aus dem Angebot, sonst aus eurem eigenen letzten Preis (_Artikel bearbeiten → Bezahlter Preis_; bei Angeboten automatisch beim Abhaken), sonst aus typischen Discounter-Preisen („ca.“).
- **Rezeptbuch** unter _Essensplan → Rezeptbuch_: Übernommene Rezepte werden ganz gespeichert, mit Zutaten, Zubereitung, Bild und Portionen. Im Essensplan öffnet ein Tipp auf das Gericht das Rezept. Dort lassen sich die Zutaten für andere Portionen umrechnen und auf die Einkaufsliste setzen.
- **Am Tablet** hat jedes geplante Gericht mit Rezept einen „Rezept“-Knopf: Zutaten und Schritte in großer Schrift. Portionen lassen sich umstellen, erledigte Schritte abhaken.
- Rezeptsuche: Deutsche Begriffe finden mehr („Kartoffelsuppe“ sucht nach Kartoffel und Suppe, auch nach Hauptzutat). Ist ein Dienst nicht erreichbar, nennt die Meldung den Grund (DNS, Zeitüberschreitung, Zertifikat …).

### Meilenstein 17 – Rezepte suchen und übernehmen ✅

- Unter _Essensplan → Rezepte_ (oder beim Eintragen über „Oder ein Rezept suchen“) Rezepte finden:
  - **TheMealDB**: ohne Anmeldung.
  - **Spoonacular**: optional, mit eigenem kostenlosem API-Schlüssel.
  - **per Link**: deutsche Rezepte von Chefkoch, Lecker und vielen anderen Seiten. Gelesen werden die Rezeptdaten, die diese Seiten selbst mitliefern (schema.org).
- **Mengen passend zur Familie**: Vorgeschlagen werden so viele Portionen, wie die Familie Mitglieder hat, und alle Mengen werden sofort umgerechnet. Englische Rezepte kommen auf Deutsch und metrisch an: Tassen und Unzen werden zu Gramm und Milliliter, tbsp zu EL, „Minced Beef“ zu Rinderhack.
- **Übernehmen**:
  - Ins Essensplan eintragen (Tag und Mahlzeit) und als Lieblingsgericht speichern.
  - Angehakte Zutaten auf eine Einkaufsliste setzen. Was man meist im Haus hat (Salz, Pfeffer, Öl), ist erst einmal nicht angehakt.
  - Steht etwas schon auf der Liste, werden die Mengen zusammengerechnet (250 g + 500 g Hackfleisch = 750 g). Stückzahlen werden aufgerundet (1,5 Zwiebeln → 2).
- Die Zubereitung steht dabei, dazu ein Link zum Original.

### Meilenstein 16 – Das Tablet antwortet mit Stimme ✅

- Antworten der Sprachsteuerung liest das Tablet jetzt laut vor. Das klappt auch ohne Fully PLUS, weil die Stimme vom Server kommt.
- **Stimme auf eurem Server** (Standard): Piper im vorhandenen Whisper-Dienst (deutsche Stimme „Thorsten“). Alles bleibt im Haus.
- **ElevenLabs** (optional): natürlichere Stimmen und eine Spracherkennung (Scribe), die ohne den 3-GB-Whisper-Dienst auskommt. API-Schlüssel und Stimme stellt ihr unter _Einstellungen → Erkennen und antworten_ ein. Der Schlüssel wird beim Speichern geprüft und verschlüsselt abgelegt. Fällt ElevenLabs aus, springt der eigene Server ein, falls eingerichtet.
- Eine **Hörprobe** gibt es direkt in den Einstellungen.
- Vorlesen lassen kann das Tablet nur die eigenen, frischen Antworten des Servers und ein paar feste Sätze. So lässt sich über FamHub kein ElevenLabs-Guthaben für beliebige Texte verbrauchen.

### Meilenstein 15 – Termine ausblenden ✅

- **Regeln „Titel enthält …“** unter _Kalender → Einstellungen → Termine ausblenden_, z. B. für Lernzeiten, die nur einen selbst betreffen. In Google bleibt alles, wie es ist.
- **Nur für mich**: Der Termin fehlt am Tablet und bei den anderen in der App, auch in der Sprachsteuerung. Erinnerungen bekommt nur man selbst. In der eigenen App trägt er ein Schloss. Die Regel gilt nur für die eigenen Kalender, also das selbst verbundene Google-Konto und zugeordnete Kalender. So kann niemand Termine anderer verstecken.
- **Nur nicht am Tablet**: Der Termin fehlt nur am Tablet. In der App sehen ihn alle.
- Groß- und Kleinschreibung ist egal. Eine Vorschau zeigt, wie viele Termine der nächsten 60 Tage eine Regel trifft, mit Beispielen.

### Meilenstein 14 – Sicherer Zugang von überall ✅

- **Tunnel-Assistent im Installationsskript**: Auswahl zwischen Heimnetz, Cloudflare Tunnel (eigene Domain) und Tailscale Funnel (ohne Domain). Ohne Portfreigabe am Router, auch mit DS-Lite.
- **Cloudflare automatisch**: Mit einem API-Token legt das Skript Tunnel, Weiterleitung und DNS-Eintrag selbst an. Im Dashboard muss niemand klicken.
- **Tailscale Funnel**: Das Skript meldet den Server an, gibt ihn frei und übernimmt die `…ts.net`-Adresse.
- **Nachrüsten** bei bestehenden Installationen: Das Skript erneut ausführen. Es prüft am Ende, ob FamHub über https wirklich erreichbar ist.

### Meilenstein 13 – Google-Abgleich komplett in der Oberfläche ✅

- **Einrichtung ohne Konfigurationsdatei**: Der Server-Admin richtet den Google-Zugang in der Server-Administration ein, mit verlinkter Schritt-für-Schritt-Anleitung für die Google Cloud Console.
- **JSON-Datei hochladen** statt abtippen. FamHub prüft die Zugangsdaten direkt bei Google und warnt, wenn die Weiterleitungs-URI fehlt oder Google die Adresse nicht annehmen würde (http, IP-Adresse).
- **Abgleich-Abstand** (1–60 Minuten) und **Testmodus/veröffentlicht** einstellbar. Der 7-Tage-Hinweis erscheint nur noch im Testmodus.
- **Neu verbinden** mit einem Tipp, wenn eine Freigabe abgelaufen ist. Google schlägt dabei gleich das richtige Konto vor.
- Eltern ohne Admin-Rechte sehen, an wen sie sich wenden; der Server-Admin kommt mit einem Tipp zur Einrichtung.
- Tokens sind jetzt mit einem eigenen Schlüssel des Servers verschlüsselt. Alte Tokens werden beim nächsten Abgleich umgestellt.

### Meilenstein 12 – Neues Design, dunkel und barrierefrei ✅

- **Dunkles, ruhiges Farbschema** („Abend“): warmes Anthrazit statt grellem Weiß, ein gedämpftes Salbeigrün als Akzent. Angenehm am Abend in der Küche und schont den Akku am Tablet.
- **Gut lesbare Schrift**: [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), entwickelt für Menschen mit eingeschränkter Sehkraft. Ziffern wie 0/O und 1/l sind klar zu unterscheiden. Die Schrift wird mitgeliefert, es gehen keine Anfragen an Google Fonts.
- **Einheitliche Symbole** ([Lucide](https://lucide.dev)) für Navigation und Knöpfe. Emojis bleiben dort, wo sie Inhalt sind: Bilder für Aufgaben, Essen und Avatare, damit Kinder sie ohne Lesen erkennen.
- **Barrierefrei nach WCAG 2.2 AA**:
  - Alle Texte haben mindestens 4,5:1 Kontrast, Rahmen von Eingabefeldern mindestens 3:1.
  - Gut sichtbarer Fokusrahmen bei Bedienung per Tastatur.
  - Alle Tippflächen sind mindestens 44 px groß.
  - „Zum Inhalt springen“-Link; die aktuelle Seite ist für Screenreader markiert.
  - Symbolknöpfe haben Beschriftungen, Farben haben Namen.
  - FamHub achtet auf „Bewegung reduzieren“ (kein Konfetti, keine Animationen) und auf den Kontrastmodus von Windows.
- **Automatisch geprüft**: Ein E2E-Test lässt [axe](https://github.com/dequelabs/axe-core) mit WCAG‑2.2‑AA-Regeln über alle Seiten der App und des Tablets laufen, mit echten Inhalten und offenen Dialogen.

### Meilenstein 11 – Echte App auf dem Handy (PWA) ✅

Was Browser-Apps heute können, nutzt FamHub jetzt auch:

- **Einkaufen ohne Netz**: Im Laden ohne Empfang abhaken, hinzufügen, bearbeiten. Die Änderungen erscheinen sofort, mit ⏳ markiert, und werden nachgereicht, sobald wieder Netz da ist. Unter Android passiert das auch, wenn die App geschlossen ist (Background Sync).
- **Offline den letzten Stand sehen**: Schon geöffnete Seiten (Übersicht, Kalender, Aufgaben …) gehen auch ohne Verbindung, mit dem Hinweis „Offline“. Startet der Heimserver gerade neu, zeigt das Tablet weiter den letzten Stand statt einer Fehlerseite. Gespeichert wird höchstens eine Woche lang. Beim Abmelden wird alles gelöscht.
- **Aus anderen Apps teilen**: _Teilen → FamHub_ schickt eine Einkaufsliste aus dem Messenger direkt auf die Einkaufsliste (eine Zeile je Artikel, zum Abwählen) oder einen Link bzw. Text an die Pinnwand.
- **Liste weiterschicken**: „Liste teilen“ schickt die offenen Artikel an jemanden ohne FamHub, sonst in die Zwischenablage.
- **Bildschirm anlassen** beim Einkaufen, damit das Handy nicht dauernd ausgeht.
- **Zahl am App-Symbol** für neue Mitteilungen, die verschwindet, sobald die App offen ist.
- **Knopf in der Mitteilung**: Löst ein Kind eine Belohnung ein, tippen Eltern direkt in der Mitteilung auf „✓ Erfüllt“.
- **App-Shortcuts**: Lange auf das Symbol drücken → Einkaufsliste, Neuer Termin, Aufgaben, Pinnwand.
- **Installieren mit einem Tipp**: Die Übersicht bietet „Installieren“ an. Auf dem iPhone erklärt sie den Weg über _Teilen → Zum Home-Bildschirm_. Der Installationsdialog zeigt Screenshots und eine Beschreibung.
- **Updates**: Gibt es eine neue Version, zeigt die App „Neu laden“. Das Tablet lädt sie von selbst, sobald niemand davor steht.
- **Schneller Start**: App-Dateien kommen nach dem ersten Laden aus dem Speicher. Das Sprach-Framework des Tablets (fast 6 MB) lädt nur das Tablet.
- Nebenbei: Was man tippt, bevor die Seite fertig geladen ist, geht nicht mehr verloren.

### Meilenstein 10 – Sprachsteuerung ✅

Die Kleinen müssen nichts antippen: Aktivierungswort sagen, dann den Wunsch.

- **„Hallo Tablet“** (oder „Hallo Computer“, „Hallo Kalender“, „Hallo Pinnwand“) erkennt das Tablet selbst, offline und ohne Daten zu verschicken. Erst der Satz danach geht an den eigenen Server und wird dort von Whisper erkannt. Es geht nichts an fremde Dienste, Aufnahmen werden nicht gespeichert.
- **Fragen**: „Was gibt es heute zu essen?“, „Wann kommt der Müll?“, „Was steht morgen im Kalender?“, „Wie wird das Wetter?“, „Wie oft muss ich noch schlafen bis Weihnachten / bis zu meinem Geburtstag?“, „Wie viele Punkte habe ich?“, „Wie spät ist es?“
- **Aufgaben abhaken**: „Ich bin Lina, ich habe Zähne geputzt.“ Ohne Namen fragt das Tablet „Wer bist du?“. Per Sprache abhaken dürfen Kinder ohne PIN, wer gerade am Tablet angemeldet ist, und wen die Eltern unter _Mitglieder_ freischalten.
- **Einkaufsliste**: „Schreib Milch und Bananen auf die Einkaufsliste“, „Was steht auf der Einkaufsliste?“
- **Seiten öffnen**: „Zeig mir den Kalender / das Essen / die Aufgaben.“
- Die Antwort steht groß auf dem Bildschirm und wird vorgelesen. Eltern schalten die Sprachsteuerung unter _Einstellungen_ ein. Einrichtung siehe [Sprachsteuerung](#sprachsteuerung).

### Meilenstein 9 – Müllabfuhrkalender ✅

- **Abfuhrkalender der Stadt** unter _Mehr → Müllabfuhr_: iCal/ICS-Link einfügen (auch `webcal://`). FamHub ordnet die Termine selbst zu (Restmüll ⚫, Bio 🟤, Papier 🔵, Gelber Sack 🟡, Glas 🟢, Sperrmüll 🛋️) und lädt den Kalender zweimal täglich neu. Wiederholungen, Ausnahmen und verschobene Termine (z. B. nach Feiertagen) werden berücksichtigt.
- **Ohne Link** geht es mit einem festen Rhythmus: „Biotonne ab dem 22.12. jede Woche“.
- **Auf den Startseiten** (Tablet und App) zeigt eine Müllabfuhr-Karte die nächsten Abholtage der kommenden zwei Wochen mit farbigen Tonnen (Restmüll grau, Bio braun, Papier blau, Gelber Sack gelb, Glas grün, Sperrmüll lila). Am Vortag und am Abholtag ist sie gelb hervorgehoben: „Morgen rausstellen: Biotonne, Gelber Sack“.
- **Im Kalender** stehen die Tonnen mit Farbe und Namen am Abholtag – am Tablet in Wochen- und Monatsansicht, in der App als eigene Zeile über den Terminen.
- **Mitteilung am Vorabend** (ab `DAILY_NOTICE_HOUR`, Standard 18 Uhr), abbestellbar unter _Mitteilungen_.
- **Sicherheit**: Der Server lädt nur öffentliche `https`-Adressen, keine Adressen im Heimnetz (auch nicht nach Weiterleitungen), höchstens 2 MB.

### Meilenstein 8 – Essensplan ✅

- **Wochenplan** mit Mittag- und Abendessen, am Tablet unter _🍽️ Essen_ mit großen Bildern für die nächsten sieben Tage, in der App unter _Mehr → Essensplan_ Woche für Woche.
- **Lieblingsgerichte** mit Zutaten (eine pro Zeile). Am Tablet tippt ein Elternteil nach der PIN einfach auf das Gericht. Frei eingetippte Gerichte bekommen automatisch ein passendes Bild (Spaghetti → 🍝, Fischstäbchen → 🐟).
- **Zutaten auf die Einkaufsliste**: Ein Knopf setzt die Zutaten aller geplanten Gerichte der Woche (ab heute) auf eine Liste. Was dort schon offen steht, kommt nicht doppelt.
- **Heute gibt's** auf der Startseite des Tablets (bis 14 Uhr das Mittagessen, danach das Abendessen) und in der App-Übersicht.
- Planen dürfen nur Eltern. Kinder bekommen am Tablet einen freundlichen Hinweis.

### Meilenstein 7 – Geburtstage & Countdowns ✅

- **Geburtstag im Profil** jedes Familienmitglieds. Am Geburtstag begrüßt das Tablet das Geburtstagskind mit „🎂 Alles Gute, Lina!“.
- **Besondere Tage** unter _Mehr → Besondere Tage_: einmalig (🏖️ Urlaub), jedes Jahr (💍 Hochzeitstag, mit Jahrestag) oder Geburtstage von Menschen außerhalb der Familie.
- **Am Tablet** stehen die nächsten zwei besonderen Tage auf der Startseite, kindgerecht als „Noch 5× schlafen“. In der App-Übersicht stehen die nächsten zwei Wochen.
- **Mitteilung am Vorabend** um 18 Uhr (`DAILY_NOTICE_HOUR`), z. B. „🎂 Morgen hat Lina Geburtstag“. Das Geburtstagskind selbst bekommt sie nicht.

### Meilenstein 6 – Betrieb ✅

- **Docker-Image** im echten Build geprüft: App, Datenbank und Backup starten per Compose, Migrationen laufen beim Start, der Healthcheck greift.
- **Backups**: Die Dumps lassen sich direkt in die laufende Datenbank zurückspielen (`--clean`). Der erste Dump entsteht erst, wenn die App gestartet ist.
- **Zugriff ohne Cloudflare** (direkt im Heimnetz) bricht Anmeldung und Einrichtung nicht mehr ab.
- **CI** (GitHub Actions): Lint, Typprüfung, Unit- und E2E-Tests gegen Postgres, dazu der Bau des Docker-Images
- **Fertiges Image** für amd64 und arm64 in der GitHub-Registry, Installation und Update mit einem Befehl (`install.sh`), vor jeder Veröffentlichung als echte Installation getestet

### Meilenstein 5 – Mitteilungen aufs Handy, App-Übersicht, Nachtmodus ✅

- **Als App installierbar** (PWA): Manifest, eigene Icons und ein Service Worker. Auf Android „Zum Startbildschirm hinzufügen“, auf dem iPhone _Teilen → Zum Home-Bildschirm_.
- **Push-Mitteilungen** (Web Push) unter _Mehr → Mitteilungen_: Pro Gerät aktivieren. Was gemeldet wird, stellt jede Person selbst ein:
  - 📅 **Termine** 30 Minuten vorher, ganztägige morgens um 7 Uhr. Benachrichtigt werden die eingetragenen Personen, sonst die Person, der der Kalender gehört, sonst alle.
  - ⭐ **Belohnungen**: Eltern erfahren, wenn ein Kind Punkte einlöst. Wer selbst einlöst, erfährt, wenn die Belohnung erfüllt oder zurückgenommen ist.
  - 📌 **Pinnwand**: neue Nachrichten, außer den eigenen.
  - Die Mitteilungen gehen an Erwachsene mit Konto. Kinder sehen alles am Tablet.
- **Eigene Web-Push-Umsetzung** ohne Zusatzbibliothek (zugestellt wird über die Push-Dienste der Browser): Verschlüsselung nach RFC 8291, Absenderkennung VAPID nach RFC 8292. Die VAPID-Schlüssel erzeugt der Server beim ersten Start und speichert sie in der Datenbank. Abgelaufene Abos räumt er selbst auf.
- **Übersicht in der App**: Termine heute und morgen, offene Aufgaben pro Person und offene Einkaufslisten auf einen Blick.
- **Nachtmodus am Tablet**: Von 22 bis 6 Uhr (einstellbar unter _Fotos & Bildschirmschoner_) wird der Bildschirm nach 30 Sekunden ohne Berührung abgedunkelt. Das erste Antippen hellt nur auf und löst nichts aus.

### Meilenstein 4 – Familienkalender mit Google-Abgleich ✅

- **Familienkalender** auch ohne Google: Termine mit Uhrzeit oder ganztägig (auch über mehrere Tage), Ort, Notiz und beteiligten Personen
- **Farben pro Person**: Ein Termin bekommt die Farbe der ersten beteiligten Person, sonst die Farbe der Person, der der Kalender gehört.
- **Tablet**: Wochen- und Monatsansicht. Jedes angemeldete Familienmitglied kann Termine eintragen, ändern und löschen dürfen nur Eltern. Die Startseite zeigt die Termine von heute und morgen.
- **Google Kalender in beide Richtungen**: Eltern verbinden ihr Google-Konto (OAuth mit PKCE). Danach legen sie fest, welche Kalender angezeigt werden, wem sie gehören und wohin neue Termine kommen.
  - Was in FamHub angelegt, geändert oder gelöscht wird, geht sofort zu Google. Ist Google nicht erreichbar, wird es später nachgeholt.
  - Änderungen aus Google kommen alle 5 Minuten (einstellbar in der Server-Administration) oder per „Jetzt abgleichen“. Abgeglichen wird das Fenster von 30 Tagen zurück bis ein Jahr voraus.
  - Terminserien erscheinen als Einzeltermine. Eine Änderung betrifft nur den jeweiligen Termin.
  - Refresh-Tokens werden mit AES-256-GCM verschlüsselt gespeichert. Ist der Zugriff widerrufen oder abgelaufen, sehen Eltern einen Hinweis.

### Meilenstein 3 – Aufgaben, Punkte, Belohnungen ✅

- **Aufgaben mit Bild** (24 Vorlagen wie 🪥 Zähne putzen oder 🗑️ Müll rausbringen), damit auch Kinder sie erkennen, die noch nicht lesen
- **Wiederholung**: täglich, an bestimmten Wochentagen, einmal pro Woche oder einmalig
- **Zuständigkeit**: _jeder für sich_, _reihum_ (wechselt automatisch pro Termin bzw. Woche) oder _wer zuerst kommt_
- **Tablet**: eine Spalte pro Kind mit großen Bildkacheln. Antippen, Avatar wählen, abhaken, und es gibt eine kleine Feier mit „+5 ⭐“. Kinder können nur ihre eigenen Aufgaben abhaken, Eltern auch für andere. Rückgängig geht am selben Tag.
- **Punktekonto als Journal**: Jede Gutschrift, jede Rücknahme und jede Einlösung ist ein eigener Eintrag. Eltern können Bonus oder Abzug mit Grund buchen.
- **Belohnungen**: Eltern legen fest, was es gibt und was es kostet. Kinder sehen am Tablet ihren Fortschritt und lösen selbst ein. Die Punkte werden sofort abgebucht. Eltern markieren die Belohnung danach als erfüllt oder nehmen sie zurück (die Punkte kommen dann zurück).
- Die Startseite zeigt, wer heute noch wie viele Aufgaben offen hat. In der Bereichsleiste steht ein Zähler.

### Meilenstein 2 – Einkaufslisten ✅

- **Mehrere Listen** (Start: Supermarkt und Drogerie); Eltern legen in der App weitere an, benennen sie um und wählen ein Symbol
- **Schnell eintippen**: „2 Liter Milch“ oder „Eier x6“. Menge und Artikel werden getrennt, doppelte Einträge zusammengeführt.
- **Automatische Kategorie** aus einem deutschen Grundwortschatz (rund 300 Begriffe, Teilwörter wie „Hafermilch“ werden erkannt). Wer eine Kategorie korrigiert, bringt sie FamHub für die ganze Familie bei.
- **Gang-Sortierung**: Die Kategorien folgen dem Weg durch den Laden. Die Reihenfolge lässt sich pro Liste anpassen.
- **Vorschläge** aus dem Verlauf („Oft gekauft“) mit einem Tipp hinzufügen, dazu Autovervollständigung beim Tippen
- **Tablet**: eigene Seite „🛒 Einkauf“ mit großen Bedienelementen. Abhaken und Hinzufügen gehen ohne Anmeldung, damit es schnell geht.
- **Live** zwischen Tablet und Handys: Wer im Laden abhakt, sieht seine Änderungen sofort auch auf den anderen Geräten.
- Das Tablet hat jetzt links eine **Bereichsleiste** (🏠 Start, 🛒 Einkauf, …). Nach 2 Minuten ohne Bedienung kehrt es zur Startseite zurück.

### Meilenstein 1 – Startbildschirm, Wetter, Pinnwand, Live-Updates ✅

- **Tablet-Startbildschirm**: Begrüßung und Uhr, „Heute“ mit Wetter und einem Tipp für den Tag (z. B. „Regenjacke mitnehmen ☔“), große Pinnwand, Avatar-Leiste
- **Wetter** von Open-Meteo (kein API-Schlüssel nötig): 15 Minuten Cache pro Standort, bei Ausfall bis zu 6 Stunden alte Daten, danach ein Hinweis
- **Ortssuche** in den Einstellungen statt Koordinaten; die Zeitzone wird dabei mit übernommen
- **Pinnwand**: Notizen in 4 Farben, Schnell-Emojis für Kinder, Ablauf (bleibt / nur heute / 3 Tage / 1 Woche), Anheften durch Eltern. Löschen dürfen Autor und Eltern.
- **Notizen am Tablet**: „+ Notiz“ fragt erst „Wer schreibt?“ und öffnet nach der Anmeldung den Editor
- **Live-Updates** per Server-Sent Events: Änderungen erscheinen sofort auf allen Geräten der Familie. Ein entkoppeltes Tablet springt direkt zur Kopplung zurück.
- Abgelaufene Notizen werden ausgeblendet und nach 7 Tagen automatisch gelöscht

### Meilenstein 0 – Fundament ✅

- **Ersteinrichtung** über ein Einmal-Token aus dem Server-Log → Server-Admin-Konto
- **Server-Admin**: lädt neue Familien per Einladungslink ein, kann Familien sperren
- **Familien als Mandanten**: alle Daten hängen an einer `family_id`, jede Abfrage ist darauf beschränkt
- **Eltern-Konten** (E-Mail + Passwort, Argon2id), Sitzungen in der Datenbank (30 Tage, gleitend)
- **Weitere Erwachsene** per Einladungslink, **Kinder** als Profile ohne Konto
- **Profile** mit Avatar, Farbe und optionaler **PIN** (4–6 Ziffern, Sperre nach Fehlversuchen)
- **Tablet-Kopplung**: Tablet zeigt einen Code, ein Elternteil bestätigt ihn am Handy → langlebiges Geräte-Token
- **Kiosk-Oberfläche**: Uhr, Begrüßung, Avatar-Leiste, PIN-Feld, automatische Abmeldung nach 60 s Inaktivität
- **Betrieb**: Docker Compose mit Postgres, Cloudflare Tunnel und täglichem Backup; Migrationen laufen beim Start

## Lokale Entwicklung

Voraussetzungen: Node.js 22+, PostgreSQL 16+

```sh
cp .env.example .env            # DATABASE_URL anpassen
npm install
npm run dev
```

Für die Anmeldung per Stimme einmal `sh scripts/fetch-speaker-model.sh` ausführen (Sprecher-Modell, ~26 MB nach `models/speaker/`); die Modelle für das Gesicht kopieren `npm run dev` und `npm run build` selbst nach `static/models/face/`. Für die Sprachsteuerung einmal `sh scripts/fetch-voice-model.sh` ausführen. Das lädt das Offline-Modell für das Aktivierungswort (~45 MB) nach `static/voice/`. Für die Erkennung der Sätze: `docker run -p 8000:8000 ghcr.io/speaches-ai/speaches:0.8.3-cpu` und `VOICE_STT_URL=http://localhost:8000` in `.env` setzen.

Beim ersten Start steht der Einrichtungslink in der Konsole (`/setup?token=…`).
Danach: Im Admin-Bereich einen Einladungslink erzeugen und öffnen, um die eigene Familie anzulegen.

| Befehl                              | Zweck                                                               |
| ----------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                       | Entwicklungsserver                                                  |
| `npm run check`                     | Typprüfung                                                          |
| `npm run lint`                      | Prettier + ESLint                                                   |
| `npm test`                          | Unit-Tests (Vitest)                                                 |
| `npm run build && npm run test:e2e` | End-to-End-Tests (Playwright) gegen die Datenbank `famhub_test`     |
| `npm run test:mutation`             | Mutationstests (Stryker), Bericht in `reports/mutation/`            |
| `npm run build && npm run shots`    | Screenshots aller Seiten mit Beispielfamilie (`test-results/shots`) |
| `npm run db:generate`               | Neue SQL-Migration nach einer Schemaänderung erzeugen               |

Die E2E-Tests setzen die Datenbank aus `TEST_DATABASE_URL` zurück
(Standard: `postgres://famhub:famhub@localhost:5432/famhub_test`). Das Skript bricht ab, wenn der Name nicht „test“ enthält.

## Betrieb auf dem Heimserver

### Installation mit einem Befehl

Läuft auf Linux, x86-64 oder ARM (z. B. Raspberry Pi 4/5).

**Frischer Server ohne Docker**: Das Skript installiert Docker Engine, CLI und Compose-Plugin nach einer Rückfrage und startet den Dienst. Auf Debian, Ubuntu, Raspberry Pi OS, Fedora, CentOS und RHEL nimmt es dafür das offizielle Skript von get.docker.com. Auf Arch Linux und Ablegern (Manjaro, EndeavourOS) nimmt es pacman, auf Alpine apk, auf openSUSE zypper. Unter Arch vorher am besten `sudo pacman -Syu`, damit die Paketdatenbank aktuell ist.

```sh
curl -fsSL https://raw.githubusercontent.com/kluth/famhub/main/scripts/install.sh | bash
```

Wer ein Skript nicht ungelesen ausführen will, lädt es erst herunter und sieht es sich an:

```sh
curl -fsSLO https://raw.githubusercontent.com/kluth/famhub/main/scripts/install.sh
less install.sh && bash install.sh
```

**Docker ist schon da**: Das Skript liegt auch im Image:

```sh
docker run --rm --pull always ghcr.io/kluth/famhub:latest cat /app/deploy/install.sh | bash
```

Ohne root-Rechte nutzt das Skript `sudo` und nimmt deinen Benutzer in die Gruppe `docker` auf. Nach dem nächsten Anmelden geht `docker` dann ohne `sudo`. Mit `FAMHUB_INSTALL_DOCKER=0` installiert es nie selbst, sondern bricht mit einem Hinweis ab. Auf macOS und Windows bitte Docker Desktop installieren.

Das Skript holt das fertige Image aus der GitHub-Registry, fragt, wie FamHub erreichbar sein soll (siehe [Zugang von überall](#zugang-von-überall-https-tunnel)), legt `~/famhub/.env` mit zufälligem Datenbank-Passwort an, startet App, Datenbank und Backup und zeigt den **Einrichtungslink für das erste Konto**.

- **Aktualisieren**: denselben Befehl erneut ausführen. Die `.env` bleibt, Migrationen laufen beim Start.
- **Feste Version** statt `latest`: z. B. `ghcr.io/kluth/famhub:1.0.0` im Befehl verwenden. Das Skript installiert dann genau diese Version.
- **Zugang von unterwegs nachrüsten**: Skript erneut ausführen. Läuft FamHub bisher nur im Heimnetz, bietet es den Tunnel-Assistenten an. Den Zugang wechseln: `FAMHUB_TUNNEL=cloudflare` (bzw. `tailscale`, `none`) vor `bash` setzen.
- **Ohne Rückfragen**: z. B. `FAMHUB_TUNNEL=cloudflare FAMHUB_ORIGIN=https://famhub.example.de CLOUDFLARE_API_TOKEN=… FAMHUB_YES=1` vor `bash` setzen (alle Optionen stehen oben im Skript, `scripts/install.sh`).
- **Eigenes, privates Image** (z. B. aus einem privaten Fork, per `FAMHUB_IMAGE=ghcr.io/<name>/famhub:latest`): Schlägt der Download fehl, fragt das Skript nach GitHub-Name und Token (Personal Access Token mit `read:packages`). Ohne Rückfragen geht das über `FAMHUB_REGISTRY_USER=… FAMHUB_REGISTRY_TOKEN=…`. Das offizielle Image `ghcr.io/kluth/famhub` ist öffentlich und braucht keine Anmeldung.

Ohne Tunnel läuft FamHub direkt im Heimnetz, z. B. unter `http://192.168.1.10:3000`. Push-Mitteilungen, „Als App installieren“ und Google Kalender brauchen allerdings https.

### Von Hand (aus dem Quellcode)

```sh
cp .env.example .env     # POSTGRES_PASSWORD, FAMHUB_ORIGIN, ggf. CLOUDFLARE_TUNNEL_TOKEN und COMPOSE_PROFILES=tunnel
docker compose up -d --build
docker compose logs app  # Einrichtungslink für das erste Konto
```

### Veröffentlichte Images

Der Workflow `.github/workflows/ci.yml` testet jeden Push vollständig und veröffentlicht erst danach:

1. **Tests**: Lint, ShellCheck, Typprüfung, Unit- und E2E-Tests gegen Postgres, darunter Angriffs-Tests (`tests/e2e/12-security.spec.ts`): Eine Familie versucht über jede Action, die Daten einer anderen zu lesen, zu ändern oder zu löschen. Dazu kommen PIN-Raten mit gleichzeitigen Anfragen, XSS, CSRF, offene Weiterleitungen und die Sicherheits-Header.
2. **Mutationstests** mit [Stryker](https://stryker-mutator.io): verändert die Logik gezielt (z. B. `<` statt `<=`) und prüft, ob die Unit-Tests das bemerken. Unter 70 % bricht der Lauf ab. Dank Cache wird nur geänderter Code neu mutiert. Den Bericht gibt es als Artefakt `mutation-report`.
3. **Image & Installation**: Image für amd64 und arm64 bauen, mit `install.sh` wie auf einem echten Server installieren, Rauchtest im Browser (Einrichtung, Anmeldung über http im Heimnetz, Tablet-Kopplung), Update-Lauf, Backup und Wiederherstellung, außerdem Installationen auf frischem Ubuntu und Arch Linux, bei denen das Skript Docker selbst installiert.
4. **Veröffentlichen** nach `ghcr.io/kluth/famhub` (nicht bei Pull Requests):
   - `main` → `latest` und `main`
   - andere Branches → Branch-Name, z. B. `claude-laughing-mayer-83e8p2`
   - Tag `v1.2.3` → `1.2.3`, `1.2`, `1`, dazu ein GitHub-Release mit `install.sh`, `docker-compose.yml` und `env.example`
   - jeder Commit zusätzlich als `sha-<kurz>`

Eine neue Version veröffentlichen: `git tag v1.0.0 && git push origin v1.0.0`.

### Zugang von überall (HTTPS-Tunnel)

Der Assistent im Installationsskript richtet auf Wunsch einen Tunnel ein. Der Server baut die Verbindung nach außen selbst auf. Am Router muss kein Port freigegeben werden, das klappt auch mit DS-Lite oder Mobilfunk. Die Verbindung ist durchgehend verschlüsselt, das Zertifikat kommt automatisch.

|                | Cloudflare Tunnel                             | Tailscale Funnel                          |
| -------------- | --------------------------------------------- | ----------------------------------------- |
| Adresse        | `https://famhub.eure-domain.de`               | `https://famhub.<name>.ts.net`            |
| Voraussetzung  | eigene Domain, deren DNS bei Cloudflare liegt | –                                         |
| Konto          | Cloudflare (kostenlos)                        | Tailscale (kostenlos für private Nutzung) |
| Compose-Profil | `tunnel` (Dienst `cloudflared`)               | `tailscale` (Dienst `tailscale`)          |

**Cloudflare, automatisch (empfohlen):** Das Skript fragt nach der Adresse und einem [API-Token](https://dash.cloudflare.com/profile/api-tokens) (benutzerdefiniert, Rechte _Konto → Cloudflare Tunnel → Bearbeiten_ und _Zone → DNS → Bearbeiten_ für die Domain). Damit legt es den Tunnel an, leitet die Adresse auf FamHub (`http://app:3000`) und setzt den DNS-Eintrag. Gespeichert wird nur das Tunnel-Token, der API-Token kann danach gelöscht werden. Ein vorhandener DNS-Eintrag für die Adresse wird nur nach Rückfrage ersetzt. Erneut ausführen ist unbedenklich, der Tunnel wird weiterverwendet.

**Cloudflare, von Hand:**

1. Im Cloudflare-Dashboard unter _Zero Trust → Networks → Tunnels_ einen Tunnel (Typ _cloudflared_) anlegen.
2. Einen _Public Hostname_ hinzufügen, z. B. `famhub.deinedomain.de` → Service `HTTP`, URL `app:3000`.
3. Das Token beim Skript eingeben. Ohne Skript in `.env` eintragen: `CLOUDFLARE_TUNNEL_TOKEN=…`, `COMPOSE_PROFILES=tunnel`, `FAMHUB_ORIGIN=https://famhub.deinedomain.de`.

**Tailscale Funnel:**

1. Konto anlegen und in der [DNS-Verwaltung](https://login.tailscale.com/admin/dns) _MagicDNS_ und _HTTPS Certificates_ aktivieren.
2. Unter [Keys](https://login.tailscale.com/admin/settings/keys) einen Auth-Key erzeugen (einmal nutzbar reicht) und beim Skript eingeben.
3. Das Skript meldet den Server als Gerät `famhub` an, gibt ihn per Funnel frei und übernimmt die Adresse (`…ts.net`) als `FAMHUB_ORIGIN`.

Funnel ist in neuen Tailnets erlaubt. In älteren muss die Zugriffsrichtlinie das Attribut `funnel` freigeben. Bis eine neue Funnel-Adresse überall bekannt ist, können ein paar Minuten vergehen.

Zum Schluss ruft das Skript die https-Adresse einmal ab und meldet, ob FamHub von außen erreichbar ist.

Mit Tunnel ist die App auf dem Server nur über `127.0.0.1:3000` erreichbar (`FAMHUB_BIND=127.0.0.1`). Tablet und Handys nutzen dann immer die HTTPS-Adresse, auch zu Hause. Beim Wechsel vom Heimnetz zum Tunnel ändert sich die Adresse. Das Tablet muss dann unter der neuen Adresse neu gekoppelt werden, und die App auf den Handys muss neu installiert werden.
Läuft FamHub unter `https://`, sind die Cookies `Secure`. Unter `http://` im Heimnetz sind sie es nicht, damit die Anmeldung dort funktioniert.

### Live-Updates hinter Cloudflare

Die Live-Updates laufen über `GET /events` (Server-Sent Events) und funktionieren durch den Cloudflare Tunnel ohne weitere Einstellungen.
Alle 25 Sekunden geht ein Keepalive über die Leitung, damit Cloudflare die Verbindung nicht wegen Inaktivität schließt (Grenze dort: 100 s).
Der Event-Bus läuft im Prozess, für den Heimserver mit einer Instanz genügt das.

### Google Kalender einrichten

Einmal pro Server, durch den Server-Admin – komplett in der Weboberfläche, ohne Konfigurationsdatei:

1. In FamHub die **Server-Administration** öffnen (`/admin`, Abschnitt _Google Kalender_).
2. Der Anleitung dort folgen. Sie verlinkt jeden Schritt in der Google Cloud Console: Projekt anlegen, Calendar API (und für Fotos die Photos Picker API) aktivieren, Zustimmungsbildschirm, Bereiche, Testnutzer, OAuth-Client vom Typ „Webanwendung“. Die Weiterleitungs-URI zeigt FamHub zum Kopieren an.
3. Die JSON-Datei, die Google beim Anlegen des Clients anbietet, in FamHub auswählen (oder Client-ID und Client-Secret einfügen) und **Prüfen und speichern**. FamHub fragt bei Google nach, ob die Daten stimmen, und warnt, wenn die Weiterleitungs-URI fehlt.
4. Fertig: Eltern verbinden ihr Google-Konto unter _Kalender → Einstellungen_.

Ebenfalls in der Server-Administration: wie oft Termine von Google geholt werden (1 bis 60 Minuten, Standard 5) und ob die Google-App veröffentlicht ist.

> **Testmodus:** Solange die Google-App im Status „Testen“ ist, können sich nur eingetragene Testnutzer verbinden, und die Freigaben laufen nach **7 Tagen** ab. FamHub zeigt dann einen Hinweis, und Eltern verbinden mit einem Tipp auf **Neu verbinden** erneut.
> Für den Dauerbetrieb die App auf „In Produktion“ stellen. Weil der Kalender-Zugriff als „sensibel“ gilt, verlangt Google dafür eine Überprüfung.
> Bei einer rein privaten Nutzung mit wenigen Konten kann man stattdessen damit leben, ab und zu neu zu verbinden.

> **Adresse:** Google akzeptiert die Weiterleitung nur über **https mit einer echten Domain** (z. B. über den Cloudflare Tunnel), nicht über eine IP-Adresse im Heimnetz. FamHub warnt, wenn `FAMHUB_ORIGIN` nicht passt.

Client-ID und Client-Secret liegen in der Datenbank (Tabelle `server_settings`) und werden nie an den Browser geschickt. Die Refresh-Tokens der Konten sind mit AES-256-GCM verschlüsselt, mit einem zufälligen Schlüssel des Servers. Ein neues Client-Secret kappt deshalb keine Verbindungen. Ein ganz anderer Client schon: Dann müssen Eltern einmal neu verbinden. Wer die Datenbank hat, hat damit auch den Google-Zugang – die Backups also gut aufbewahren.

Stand früher `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` in der `.env`, übernimmt FamHub die Werte beim ersten Start automatisch. Danach können sie aus der `.env` raus.

### Push-Mitteilungen

Funktionieren ohne weitere Einrichtung, sobald FamHub per HTTPS erreichbar ist.
Beim ersten Start erzeugt der Server ein VAPID-Schlüsselpaar und speichert es in der Datenbank. Es ist damit auch im Backup enthalten.
Wer die Schlüssel selbst verwalten will, setzt `VAPID_PUBLIC_KEY` und `VAPID_PRIVATE_KEY` (base64url, P-256).
Ändern sich die Schlüssel, müssen alle Geräte die Mitteilungen neu aktivieren.
`VAPID_SUBJECT` ist die Kontaktadresse für die Push-Dienste (Standard: `FAMHUB_ORIGIN`).

Zugestellt wird nur an die Push-Dienste der Browser-Hersteller (Google, Mozilla, Apple, Microsoft), und nur per HTTPS.
Auf iPhone und iPad gibt es Mitteilungen erst, wenn FamHub auf dem Home-Bildschirm liegt (ab iOS 16.4).

### Wetter

Die Wetterdaten kommen von [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, kostenlos für nicht-kommerzielle Nutzung).
Amtliche Unwetterwarnungen stammen vom [Deutschen Wetterdienst](https://www.dwd.de/) und kommen über [Bright Sky](https://brightsky.dev/) (frei, ohne Schlüssel); ein- und ausschalten lassen sie sich unter Einstellungen → Familie & Wetter, dort auch die Räumpflicht.
Über `WEATHER_API_URL` und `GEOCODING_API_URL` lässt sich ein eigener Open-Meteo-Server eintragen.

### Sprachsteuerung

Zwei Teile, beide laufen bei euch:

1. **Aktivierungswort** am Tablet: Ein kleines Offline-Modell (Vosk, ~45 MB) ist im Image enthalten und wird beim Start des Tablets geladen. Es hört nur auf das Aktivierungswort. Damit es nicht überhört wird, bekommt es eine feste Wortliste: das Aktivierungswort, rund 250 Alltagswörter und die Namen eurer Familie (damit „Hallo Lina“ nicht aufweckt). Es reagiert, sobald nach „Hallo Tablet“ ein weiteres Wort oder eine kurze Pause kommt. Normal deutlich sprechen genügt.
2. **Satz-Erkennung** auf dem Server: Der Dienst `whisper` ([speaches](https://github.com/speaches-ai/speaches), OpenAI-kompatibel) im Docker-Stack. Er braucht ~3 GB Platz für das Image, ~500 MB für das Modell und ~1,5 GB RAM. Ein Satz dauert auf einem Mini-PC mit 4 Kernen etwa 3 Sekunden.

Einschalten:

- Beim Installieren die Frage nach der Sprachsteuerung mit „j“ beantworten (oder `FAMHUB_VOICE=1`). Das Skript erneut ausführen geht auch: `FAMHUB_VOICE=1 bash install.sh`.
- Oder von Hand in `.env`: `COMPOSE_PROFILES=voice` (mit Tunnel z. B. `tunnel,voice`) und `VOICE_STT_URL=http://whisper:8000`, dann `docker compose up -d`.
- In FamHub unter _Einstellungen → Sprachsteuerung am Tablet_ einschalten und das Aktivierungswort wählen. Dort steht auch, ob der Whisper-Dienst erreichbar ist.

Beim ersten Satz lädt Whisper sein Modell herunter, die erste Antwort kann deshalb ein paar Minuten dauern.
Andere Modelle über `VOICE_STT_MODEL`: `Systran/faster-whisper-base` ist schneller (z. B. Raspberry Pi), `Systran/faster-whisper-medium` genauer, braucht aber mehr RAM und Zeit.

**Antworten vorlesen:** Die Stimme kommt standardmäßig ebenfalls aus dem Whisper-Dienst (Piper, `VOICE_TTS_MODEL`, Standard `speaches-ai/piper-de_DE-thorsten-medium`, ~60 MB, wird beim ersten Vorlesen geladen). Piper läuft nur auf x86-64-Rechnern; auf einem Raspberry Pi spricht das Tablet selbst oder ElevenLabs.

**ElevenLabs statt eigenem Server:** Unter _Einstellungen → Erkennen und antworten_ einen ElevenLabs-API-Schlüssel eintragen (elevenlabs.io → Developers → API Keys; Rechte: Text to Speech, Speech to Text, Voices lesen). Dann lassen sich Spracherkennung und Sprachausgabe getrennt auf ElevenLabs umstellen. Mit ElevenLabs für die Erkennung braucht es den Whisper-Dienst gar nicht. Ist er trotzdem da, übernimmt er, wenn ElevenLabs nicht antwortet oder das Kontingent aufgebraucht ist. Kosten: Jeder Satz und jede Antwort zählt bei ElevenLabs; feste Ansagen werden zwischengespeichert. Aufnahmen und Antworttexte gehen dabei an ElevenLabs.

**Freie Sätze verstehen mit Claude (optional):** Unter _Einstellungen → Verstehen_ einen Anthropic-API-Schlüssel eintragen (platform.claude.com → API Keys, mit Guthaben) und das Modell wählen. Der Schlüssel wird beim Speichern geprüft und verschlüsselt abgelegt.

- **Claude Opus 5.6** (Standard) versteht am besten, kostet etwa 1–2 Cent pro Satz und antwortet am langsamsten. Opus 5.6 setzt die üblichen 30 Tage Datenaufbewahrung bei Anthropic voraus. Mit Zero-Data-Retention-Vereinbarung lieber Sonnet oder Haiku wählen.
- **Claude Sonnet 5.6** ist etwas schneller und günstiger.
- **Claude Haiku 5.5** ist am schnellsten und kostet nur einen Bruchteil.

An Anthropic gehen dabei: der erkannte Satz, die letzten Wortwechsel der laufenden Unterhaltung, die Vornamen, die heutigen Aufgaben, die Namen der Einkaufslisten und eigenen Countdowns. Keine Aufnahmen, keine Termine, keine Einkaufsartikel.

**Abo statt API-Schlüssel (optional):** Wer schon ein Abo hat, kann das statt des Schlüssels nutzen: _Einstellungen → KI über ein Abo_. FamHub installiert dafür auf Knopfdruck das offizielle Programm des Anbieters auf dem Server (in den Docker-Speicher `ai-tools`, nicht ins Image) und ruft es für jede Frage auf, jedes Mal in einem leeren Ordner, ohne Werkzeuge (keine Befehle, keine Dateien, kein Web) und ohne die Zugangsdaten des Servers in der Umgebung.

| Abo              | Programm    | Anmelden                                                                                                                                  |
| ---------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Pro/Max   | Claude Code | Einmal am eigenen Computer `npx @anthropic-ai/claude-code setup-token` ausführen und das Token (gilt ein Jahr) einfügen                   |
| ChatGPT Plus/Pro | Codex       | „Mit ChatGPT anmelden“: Link öffnen, Code eingeben – auch vom Handy aus                                                                   |
| Google-Konto     | Gemini CLI  | Einmal am eigenen Computer `npx @google/gemini-cli` starten, mit Google anmelden und den Inhalt von `~/.gemini/oauth_creds.json` einfügen |

Die Anmeldungen liegen verschlüsselt in der Datenbank; erneuert ein Programm seine Anmeldung, speichert FamHub die neue. Ein Abo ist langsamer als der API-Schlüssel (meist 3–10 Sekunden, das Programm startet jedes Mal neu) und zählt auf dessen Kontingent; antwortet es nicht rechtzeitig, verstehen die Regeln weiter. Gilt fürs Verstehen und die Begrüßung, nicht fürs Elternbrief-Lesen. Ob ein Abo so genutzt werden darf, regeln die Bedingungen des jeweiligen Anbieters.

Voraussetzungen am Tablet: FamHub über **https** öffnen (sonst gibt der Browser das Mikrofon nicht frei) und in Fully das Mikrofon erlauben (siehe [Tablet einrichten](#tablet-einrichten-fully-kiosk-browser)).

### Backups

Der Dienst `backup` legt beim Start und danach täglich einen Dump unter `./backups/` ab und behält die Dumps `BACKUP_KEEP_DAYS` Tage (Standard: 14). Gestaffelt kommen dazu: sonntags eine Kopie nach `./backups/woche/` (`BACKUP_KEEP_WEEKS`, Standard 8 Wochen) und am Monatsersten nach `./backups/monat/` (`BACKUP_KEEP_MONTHS`, Standard 12 Monate) – so lässt sich auch ein Fehler beheben, der erst nach Wochen auffällt.
Ein zusätzliches Backup, z. B. vor einem Update: `docker compose restart backup`.

Der Ordner `./backups/` liegt auf demselben Rechner. Kopiere ihn regelmäßig woandershin, z. B. auf ein NAS oder in einen Cloud-Speicher.

Wiederherstellen (überschreibt den aktuellen Stand):

```sh
docker compose stop app
gunzip -c backups/famhub-<datum>.sql.gz | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U famhub famhub
docker compose start app
```

**Vor jedem Update** sichert FamHub die Datenbank selbst, sobald ein neues Image die Datenbank umbaut (Volume `update-backups`, die letzten fünf bleiben). Unter _Admin → Betrieb_ lassen sich diese Sicherungen herunterladen; dort steht auch der fertige Befehl zum Zurückrollen. Die Seite warnt, wenn die tägliche Sicherung fehlt oder älter als 36 Stunden ist, und schickt das als Mitteilung an alle Server-Admins.

Zurück auf die alte Version: In `.env` `FAMHUB_IMAGE=ghcr.io/kluth/famhub:<alte-version>` eintragen, die Sicherung wie oben einspielen und `docker compose up -d app`.

Unter _Admin → Notfall-Handbuch_ gibt es eine druckbare Seite mit allem, was jemand anderes im Notfall braucht. Lege außerdem unter _Admin → Server-Admins_ einen zweiten Admin fest.

Im Dump steckt alles, was zum Wiederherstellen nötig ist: auch die VAPID-Schlüssel, der Google-Zugang des Servers und die verschlüsselten Google-Tokens samt Schlüssel.
Behandle die Backups deshalb wie ein Passwort: Wer sie hat, kann auf die verbundenen Kalender zugreifen.

### Aktualisieren

```sh
docker run --rm --pull always ghcr.io/kluth/famhub:latest cat /app/deploy/install.sh | bash
```

Aus dem Quellcode: `git pull && docker compose up -d --build`.

Neue Datenbank-Migrationen laufen beim Start der App automatisch, vorher sichert FamHub die Datenbank. Am besten abends oder am Wochenende aktualisieren, nicht morgens vor der Schule.

**Automatisch aktualisieren:** Dieser Einzeiler richtet einen nächtlichen Job ein (4:17 Uhr). Er holt neue Images und startet nur die Dienste neu, die sich geändert haben:

```sh
(crontab -l 2>/dev/null; echo '17 4 * * * cd "$HOME/famhub" && docker compose pull -q && docker compose up -d --remove-orphans && docker image prune -f') | crontab -
```

Änderungen an der `docker-compose.yml` selbst bringt nur das Installationsskript mit; das ab und zu von Hand ausführen.
Das Tablet erkennt die neue Version selbst und lädt neu, sobald eine Minute lang niemand daran war. Die App lädt beim nächsten Seitenwechsel neu.

### Fehlersuche

- `docker compose ps`: Die App sollte `healthy` sein (`/healthz` prüft die Datenbank).
- `docker compose logs -f app` zeigt Fehler beim Kalender-Abgleich oder beim Push-Versand.
- **Anmeldung klappt nicht**: `FAMHUB_ORIGIN` muss genau der Adresse im Browser entsprechen (mit `https://` bzw. `http://` und Port, ohne `/` am Ende). Nach einer Änderung: `docker compose up -d`.
- **Einrichtungslink verloren**: Er steht nur im Log der laufenden App. `docker compose restart app`, danach `docker compose logs app | grep setup` (nur solange es noch kein Konto gibt).
- **Im Heimnetz nicht erreichbar** (auf dem Server selbst aber schon): Zuerst auf dem Handy oder Tablet `http://<server-ip>:3000/healthz` öffnen, dort sollte „ok“ stehen. Prüfen, ob `FAMHUB_BIND=0.0.0.0` in `.env` steht und das Gerät nicht im Gast-WLAN ist. Eine Firewall auf dem Server muss Port 3000 für das Heimnetz freigeben, bei `ufw` z. B.:
  ```bash
  sudo ufw allow from 192.168.178.0/24 to any port 3000 proto tcp
  sudo ufw route allow proto tcp from 192.168.178.0/24 to any port 3000
  ```
  Bei `nftables` mit der Beispielregel von Arch (`chain forward … policy drop`) kommt Docker-Verkehr ebenfalls nicht durch.
- **Von außen nicht erreichbar** (mit Tunnel): `docker compose logs cloudflared` bzw. `docker compose logs tailscale`. Bei Tailscale müssen MagicDNS und HTTPS Certificates im Tailnet aktiviert sein. Das Skript erneut ausführen, es prüft den Zugang am Ende.
- **Tablet zeigt „offline“**: Die Live-Verbindung wird automatisch wiederhergestellt. Bleibt der Hinweis, die Internetverbindung des Tablets prüfen.

## Tablet einrichten (Fully Kiosk Browser)

1. Fully Kiosk Browser aus dem Play Store installieren. Für die Bewegungserkennung ist eine Plus-Lizenz nötig.
2. **Start URL**: `https://famhub.deinedomain.de/kiosk`
3. Am Tablet erscheint ein 6-stelliger Code. Am Handy unter _Tablets_ eingeben und „Koppeln“ tippen.
   Für eine Aufsteh-Ampel auf einem zweiten Gerät ebenso koppeln und danach als Start URL `https://famhub.deinedomain.de/kiosk/ampel` eintragen.
4. Empfohlene Einstellungen in Fully:
   - _Kiosk Mode_ aktivieren (PIN für das Verlassen setzen)
   - _Keep Screen On_, _Launch on Boot_
   - _Motion Detection_ (Plus): Bewegungserkennung über die Frontkamera einschalten und das Display bei Bewegung einschalten lassen. Die erste Bewegung am Morgen löst außerdem die Morgen-Ansage aus; dafür unter _Advanced Web Settings_ **Enable JavaScript Interface** einschalten. Dazu einen Bildschirm-Aus-Timer von z. B. 5 Minuten setzen, dann geht das Display aus, wenn niemand in der Nähe ist.
   - _Pull to Refresh_ ausschalten, damit beim Wischen nichts aus Versehen neu lädt.
   - Benachrichtigungen braucht das Tablet nicht, die gehen an die Handys.
5. In den Android-Einstellungen die Akku-Optimierung für Fully deaktivieren.
6. Für die [Sprachsteuerung](#sprachsteuerung):
   - Fully unter _Android-Einstellungen → Apps → Fully Kiosk Browser → Berechtigungen_ das **Mikrofon** erlauben und in Fully unter _Web Content Settings_ **Enable Microphone Access** einschalten.
   - Die **Sprachausgabe** kommt vom Server (Piper oder ElevenLabs) und braucht keine Einstellung in Fully. Nur wenn unter _Einstellungen → Erkennen und antworten_ „Das Tablet spricht selbst“ gewählt ist: unter _Advanced Web Settings_ **Enable JavaScript Interface** einschalten (Plus).
   - Zeigt das Mikrofon oben rechts „Antippen“, einmal auf den Bildschirm tippen. Danach hört das Tablet zu, bis die Seite neu lädt. Falls das nach jedem Neuladen nötig ist, kann in Fully _Web Content Settings → Autoplay Videos_ helfen.
   - Das Tablet hört zu, solange FamHub in Fully offen ist. Bei ausgeschaltetem Bildschirm hört es je nach Android-Version nicht. Mit der Bewegungserkennung geht das Display an, sobald jemand davorsteht.

Unabhängig von Fully dunkelt FamHub den Bildschirm nachts selbst ab (Standard 22 bis 6 Uhr, nach 30 Sekunden ohne Berührung) und zeigt tagsüber nach einer Weile eure Fotos als Diashow. Den _Screensaver_ von Fully deshalb ausgeschaltet lassen.
Wer das Display nachts ganz ausschalten will, nutzt zusätzlich die Zeitsteuerung von Fully (Plus) zum Aus- und Einschalten des Bildschirms.

## Sicherheit (Überblick)

- Passwörter und PINs: Argon2id. Sitzungs-, Geräte- und Einladungs-Tokens werden nur als SHA-256 gespeichert.
- Rate-Limits für Login, Registrierung (es zählen nur Fehlversuche), Kopplung und PIN-Eingabe. PIN-Sperre pro Profil, die sich mit jedem weiteren Fehlversuch verlängert.
- Jede `load`-Funktion und jede Form-Action prüft Berechtigung und Familienzugehörigkeit selbst. Layouts schützen Actions nicht.
- CSRF-Schutz durch SvelteKits Origin-Prüfung, `SameSite=Lax`-Cookies, `X-Frame-Options: DENY`.
- Content-Security-Policy mit Nonces: nur eigene Skripte, keine fremden Frames, keine Plugins. Nur die Tablet-Seiten erlauben zusätzlich `unsafe-eval`, weil das Offline-Sprachmodell (WebAssembly) es braucht. Dazu kommen `X-Content-Type-Options: nosniff` und eine `Permissions-Policy`, die nur das Mikrofon erlaubt.
- PIN-Fehlversuche werden atomar gezählt, bevor die PIN geprüft wird. Auch gleichzeitig abgeschickte Versuche umgehen die Sperre nicht.
- Abfuhrkalender (vom Server geladene Adressen): nur `https`, keine Adressen im Heimnetz. Das gilt auch für IPv4-in-IPv6-Schreibweisen, nach Weiterleitungen und bei DNS-Rebinding, denn geprüft wird genau die Adresse, zu der verbunden wird. Höchstens 2 MB, 5000 Termine und 15 Sekunden.
- Ein Tablet kann jederzeit unter _Tablets_ entkoppelt werden.
- Push-Abos werden nur für bekannte Push-Dienste per HTTPS angenommen. So kann niemand den Server Anfragen an beliebige Adressen im Heimnetz schicken lassen.
- Offline-Speicher: Damit die App ohne Netz funktioniert, speichert der Service Worker die zuletzt geöffneten Seiten. Er zeigt sie höchstens eine Woche lang an und löscht sie beim Abmelden. Bei einem verlorenen Handy das Passwort ändern: Das beendet alle anderen Sitzungen, und sobald das Handy online ist, löscht es den Speicher. Gepuffert werden nur Änderungen an der Einkaufsliste. Sie gehen mit der normalen Anmeldung und Origin-Prüfung an den Server.
- Ergebnisse des letzten Sicherheits-Checks: [`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md).
- Sprachsteuerung: Das Aktivierungswort wird im Browser erkannt. Nur der Satz danach geht an den eigenen Whisper-Dienst (oder, falls so eingestellt, an ElevenLabs) und wird nicht gespeichert. Der ElevenLabs- und der Anthropic-Schlüssel sowie die Anmeldungen der KI-Abos liegen verschlüsselt in der Datenbank und werden nie wieder angezeigt. Die Programme der KI-Abos laufen ohne Werkzeuge in einem leeren Ordner und bekommen keine Zugangsdaten des Servers. Das Gesprächsgedächtnis für Nachfragen liegt nur im Arbeitsspeicher und verfällt nach 3 Minuten. Was Claude zurückgibt, wird gegen die Daten der Familie geprüft, bevor etwas passiert. Vorlesen lassen kann ein Tablet nur die Antworten, die es selbst gerade bekommen hat. Abhaken per Sprache ist auf Kinder ohne PIN, die angemeldete Person und ausdrücklich freigeschaltete Mitglieder beschränkt. Höchstens 40 Sprachbefehle je Tablet in 5 Minuten.

## Projektstruktur

```
src/lib/server/      Datenbank, Auth, Kopplung, PIN, Pinnwand, Einkauf, Aufgaben, Kalender, Wetter, Live-Events (nur Server)
src/lib/shopping/    Kategorien, Mengen-Erkennung, Grundwortschatz (auch im Browser nutzbar)
src/lib/pwa/         Offline-Regeln, Warteschlange, Teilen, Installieren (Service Worker und Seite)
src/lib/chores/      Wiederholung und Reihum-Logik der Aufgaben, Bildsymbole
src/lib/calendar/    Kalender-Ansichten, Formular-Werte, Erinnerungsregeln
src/lib/voice/       Sprachsteuerung im Browser: Aktivierungswort, Aufnahme, Satz-Erkennung (Intents)
src/lib/server/voice/   Whisper-Anbindung und Ausführung der Sprachbefehle
src/lib/server/google/  Google-OAuth, Calendar-API, Abbildung der Termine
src/lib/server/push/    Web Push (Verschlüsselung, VAPID, Abos)
src/service-worker/  Service Worker (Offline, Warteschlange, Push mit Badge und Aktions-Knöpfen)
src/lib/components/  UI-Bausteine (Avatar, PinPad, Clock, …)
src/routes/admin     Server-Administration
src/routes/app       Eltern-App (Handy/PC)
src/routes/events    Live-Updates (Server-Sent Events)
src/routes/kiosk     Tablet-Oberfläche + Kopplung
drizzle/             SQL-Migrationen
tests/e2e/           Playwright-Tests (inkl. Nachbildungen von Open-Meteo, Google, Whisper und einem Push-Dienst)
```

## Lizenz

[MIT](LICENSE). FamHub darf frei genutzt, verändert und weitergegeben werden, solange der Lizenzhinweis erhalten bleibt.
