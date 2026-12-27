# Simulation Woche 3 – Haushalt, Geld und Linas 10. Geburtstag

Familie Berger, Bad Homburg (Hessen) · Freitag 15. bis Donnerstag 21. Januar 2027
Tablet: Samsung, 1280×800, Flur/Küche, Kamera + Mikrofon, neues berührungsloses Bedienkonzept (Abstandsstufen, „Hallo Tablet“ / Zeigefinger, Daumen hoch/runter, offene Hand = Stopp, Wischen = weiter).

Rahmen der Woche:

- Kindergeburtstag für Lina wird am **Samstag 16.1.** vorgefeiert (14–17 Uhr, 8 Gäste), weil Oma am Wochenende da ist. Der echte Geburtstag ist **Mittwoch 20.1.**
- Gäste mit Besonderheiten: Emil (Nussallergie, Notfallset), Mila (vegetarisch), Sophie (Laktoseintoleranz), Noah (wird von Papa nach Hause gefahren, wohnt in Oberursel).
- Oma kommt Freitagabend mit dem Zug, schläft im Arbeitszimmer, fährt Sonntagnachmittag.
- Montag: Waschmaschine zeigt Fehler E18, Kundendienst kommt Donnerstag 8–12 Uhr.
- Monatsziel Lebensmittel: Mama und Papa haben „ungefähr 750 € im Monat“ im Kopf – aufgeschrieben ist das nirgends.

Vorab geprüft im Repo (Stand SPEC.md, Meilensteine 1–44):

- Essensplan, Rezeptbuch mit Portionen-Umrechnung, Kochansicht (Schritte per Tipp abhaken), Wochenvorschläge aus Vorrat/Angeboten, `mealplan` per Sprache mit Ja/Nein.
- Ein einziger Sprach-Timer (`+layout.svelte`: `let timer = $state<…>`), höchstens 60 Minuten (`MAX_TIMER_SECONDS = 3600` in `src/lib/voice/intents.ts`).
- Vorrat (`pantry_items`): Name, Menge als Text, Strichcode, MHD – kein Ort (Kühlschrank/TK), kein „geöffnet am“, kein Bestand.
- Picnic: Warenkorb füllen (`fillPicnicCart`), Lieferfenster (`picnicDelivery`); kein Auslesen des Warenkorbs, kein Mindestbestellwert, keine Bestellschluss-Zeit, keine Info über fehlende/ersetzte Artikel nach der Lieferung.
- Nachkauf-Vorschläge aus dem Kaufrhythmus (`restockSuggestions`), „nicht jetzt“.
- Angebote (marktguru) je Artikel, Preise je Artikel/Summe; `shopping_purchases` speichert **keinen Preis** – also keine Ausgabenübersicht, kein Budget.
- Frage-Absicht `ask` (`src/lib/voice/fun.ts`): bekommt **keine Familiendaten**, nur die Frage. Sprach-Absichten: help, timer, time, date, weather, meal, mealplan, agenda, waste, countdown, points, turn, jar, chores, shopping.add/read, ask, joke, story, absence.
- Fristen (`deadlines`) mit Symbol 💶, Elternbrief-Scanner (nur Schule gedacht), Wunschzettel mit geheimer Reservierung, Geschenkideen, Abstimmungen, Babysitter-Modus.
- Keine Gast-Rolle (`member_role` nur parent/child), keine Party-/Gästeliste, keine Lebensmittel-Allergien je Person (nur `pollen_allergies`, Freitext `health_notes`).

---

## Freitag, 15. Januar 2027 – Vorbereitungstag

### 06:40 – Mama, allein in der Küche, Abstand 3 m

Das Tablet zeigt von weitem: Uhr, –2 °C, „Picnic heute 17:00–18:00“, „Morgen Linas Party 14 Uhr“. Mama kommt näher, Gesicht erkannt, Ansicht wechselt auf ihre Sachen.

> Mama (hebt Zeigefinger): „Was fehlt noch für morgen?“
> Tablet: „Für morgen steht im Kalender ‚Linas Party‘. Auf der Einkaufsliste Supermarkt stehen 14 Sachen, davon sind 11 im Picnic-Korb.“

**Ehrlich:** Die zweite Hälfte kann die App heute nicht sagen – sie weiß nicht, was im Picnic-Korb liegt, nur was sie selbst hineingelegt hat (und auch das nicht dauerhaft). Realistisch kommt: „Ich verstehe die Frage nicht ganz“ oder über `ask` eine allgemeine Antwort ohne Familiendaten („Für einen Kindergeburtstag braucht man meist Kuchen, Getränke …“). Mama ist genervt: Die App _hat_ den Termin, die Einkaufsliste und den Picnic-Stand, setzt es aber nicht zusammen.

**Wunsch Mama:** Eine Frage wie „Was fehlt noch für X?“ soll aus Termin + Liste + Picnic-Korb + Rezept (Kuchen) beantwortet werden.

### 07:15 – Ben (6) frühstückt, Lina packt Schwimmsachen

Ben steht 1 m vor dem Tablet, Gesicht erkannt. Er sieht seine Aufgaben und „Noch 1 Tag bis Linas Party 🎉“.

> Ben (Daumen hoch in die Kamera, ohne gefragt worden zu sein)
> Tablet: nichts – es gab keine offene Frage.

Ben probiert es fünfmal, dann wedelt er mit der offenen Hand. Das Tablet deutet „Stopp“ und schließt die gerade laufende Morgen-Ansage, die Lina hören wollte. Lina: „Ben, hör auf!“ – Konflikt zwischen zwei Personen vor dem Tablet: Wem gehört die Geste?

**Befund:** Gesten müssen der Person zugeordnet werden, mit der das Tablet gerade spricht. Eine offene Hand eines anderen Kindes darf die Ansage nicht abbrechen.

### 12:30 – Mama im Homeoffice, Mittagspause, Picnic-Bestellung

Picnic-Bestellschluss für die Lieferung heute war gestern 22 Uhr. Mama will für morgen noch Sahne, Erdbeeren (Deko) und laktosefreie Milch für Sophie nachbestellen.

> Mama: „Hallo Tablet, kommt die Sahne heute noch mit Picnic?“
> Tablet: „Picnic kommt heute zwischen 17 und 18 Uhr.“

Die App weiß weder, was bestellt ist, noch, bis wann man ändern kann. Mama öffnet die Picnic-App am Handy: Bestellung ist schon „in Vorbereitung“, nichts mehr änderbar. Sahne muss also zu Rewe.

**Befund:** Bestellschluss und „Kann ich noch etwas dazulegen?“ fehlen. Die App müsste rechtzeitig (z. B. 20 Uhr am Vortag) sagen: „Picnic für morgen schließt um 22 Uhr. Auf der Liste stehen 3 Sachen, die nicht im Korb sind – Sahne, Erdbeeren, laktosefreie Milch. Dazulegen?“ (Daumen hoch).

### 17:35 – Picnic-Lieferung, Papa und Lina

Der Fahrer bringt die Kisten. Papa packt aus. Auf dem Lieferschein: „Haselnuss-Waffeln (Ersatz für Butterwaffeln)“, „Joghurt Natur 500 g fehlt“.

> Papa: „Hallo Tablet, Joghurt kam nicht, setz Joghurt auf die Rewe-Liste.“
> Tablet: „Joghurt steht auf der Liste Supermarkt. Soll ich ihn auf die Liste Rewe setzen?“ – Papa: Daumen hoch – „Erledigt.“

(„Setz X auf Liste Y“ geht über `shopping.add` mit Listen-Zuordnung – teilweise gut.)

Aber: Die **Haselnuss-Waffeln** als Ersatz rutschen durch. Niemand merkt, dass Emil morgen eine Nussallergie hat. Lina sieht sie erst Samstagmittag. Das ist der kritischste Fall der Woche.

**Befund:** Ersatzartikel und fehlende Artikel aus der Picnic-Lieferung kommen nicht in FamHub an. Es fehlt ein Abgleich „geliefert / ersetzt / fehlt“ – und eine Allergen-Prüfung gegen die Gäste-/Familienallergien.

### 19:10 – Oma kommt an

Oma steht im Flur, das Tablet erkennt sie nicht (keine Person). Mit `face_watch` bleibt es stumm (8 s Ruhe bei Fremden), gut. Oma fragt laut: „Und was gibt's heute Abend?“ – ohne Aktivierungswort passiert nichts. Lina: „Du musst ‚Hallo Tablet‘ sagen!“ Oma: „Hallo Tablet, was gibt es heute zu essen?“

> Tablet: „Heute Abend gibt es Pizza.“

Funktioniert. Aber Oma will später „Wo sind die Handtücher fürs Gästebett?“ wissen – das weiß die App nicht (sollte sie auch nicht unbedingt), und Oma kann nichts eintragen (kein Profil, keine PIN).

**Wunsch Mama:** Oma als **Gast für das Wochenende** anlegen (Name, Foto/Stimme optional, Zeitraum bis Sonntag 18 Uhr): Sie darf Einkaufsliste ergänzen, Timer stellen, Essensplan sehen, aber keine Punkte, keine Medizin, keine privaten Termine. Danach verfällt der Zugang inkl. biometrischer Merkmale automatisch.

### 21:30 – Papa und Mama, Kuchen backen für morgen

Rezept „Schokoladen-Blechkuchen“ im Rezeptbuch, 12 Stücke. Mama hat Teig an den Händen.

> Mama: „Hallo Tablet, Rezept Schokokuchen für 16 Stück.“
> Tablet öffnet die Kochansicht (über „Zeig …“ gerät es auf die Essensseite, nicht direkt aufs Rezept – Rezept per Sprache öffnen ist nicht vorgesehen).

Mama tippt mit dem Ellbogen auf das Rezept, stellt per Tipp auf 16 Portionen um (Umrechnung gibt es). Dann:

> Mama: „Weiter.“ (meint: nächster Schritt)
> Tablet: nichts – Schritte gehen nur per Tipp.

> Papa: „Timer 45 Minuten Kuchen.“ → läuft.
> 10 Minuten später: „Timer 12 Minuten Pizza für morgen testen“ (Probe-Pizzateig) → **überschreibt** den Kuchen-Timer (nur einer möglich). Der Kuchen wird zwar rechtzeitig gerettet, weil Papa auf die Uhr schaut, aber das Vertrauen ist weg.

**Befunde:** Kochansicht braucht Sprache/Gesten: „weiter“, „zurück“, „wie viel Zucker?“, „lies Schritt 3 vor“, Wischen = nächster Schritt. Timer müssen **mehrere, benannte** sein („Kuchen noch 31 Minuten, Pizza noch 8“) und aus dem Rezept heraus vorgeschlagen werden („Schritt 5: 45 Minuten backen – Timer starten?“ Daumen hoch).

---

## Samstag, 16. Januar 2027 – Linas Party (vorgefeiert), Oma im Haus

### 08:00 – Oma und Ben allein unten

Ben (Gesicht erkannt) zeigt der Oma, wie man mit dem Tablet spricht. Ben: „Hallo Tablet, wie viele Sterne hab ich?“ – „Du hast 27 Sterne.“ Oma: „Und wie viele hat Lina?“ – „Lina hat 42 Sterne.“ Ben ärgert sich lautstark. Kein Problem der App, aber: Punkte anderer Kinder auf Zuruf preisgeben schürt Konkurrenz – manche Eltern wollen das abschalten können.

### 11:30 – Mama prüft die Gästeliste

Die Zusagen kamen über WhatsApp an Mama. In FamHub existiert die Party nur als Kalendertermin. Mama hat eine Pinnwand-Notiz: „Party: Emil (Nüsse!!), Mila veg., Sophie laktosefrei, Noah → Papa fährt um 17 Uhr“.

> Mama: „Hallo Tablet, wer kommt heute alles?“
> Tablet: „Heute um 14 Uhr: Linas Party.“

Keine Gästeliste, keine Allergien als Daten, keine Abholzeiten. Die Pinnwand-Notiz wird auf der Startseite gekürzt („Party: Emil (Nüsse!!), Mila …“).

**Befund:** Es fehlt ein **Fest-Planer**: Gästeliste mit Zusage/Absage, Allergien und Ernährung je Gast, Abholer und -zeit, Telefonnummer der Eltern (nur fürs Fest, danach gelöscht), Fahrdienst-Zuteilung, Mitgebsel-Anzahl, Einkaufsliste fürs Fest. Allergien müssen gegen Rezepte und Einkaufsartikel geprüft werden.

### 13:20 – Lina findet die Haselnuss-Waffeln

Lina: „Mama, da sind Nüsse drin!“ Mama ist erschrocken – hätte sie es nicht gesehen, wäre es gefährlich geworden. Papa fährt zu Rewe (Butterwaffeln + Sahne + Joghurt).

> Papa (in der Tür, Handy): Rewe-Liste in der App – vier Artikel, Joghurt steht drauf, Sahne auch. Gut.

**Lehre:** Allergiehinweis muss bis zur Lieferung durchgreifen: Picnic-Ersatz „Haselnuss“ + Gast „Nussallergie“ → laute Warnung am Tablet, Push an beide Eltern.

### 14:00–17:00 – Party, 8 Kinder im Flur und in der Küche

Was passiert:

- Kinder rufen ständig „Hallo Tablet!“ und „Erzähl einen Witz!“. Das Tablet erzählt Witze, die Kinder johlen. Dann fragt ein Gast „Hallo Tablet, wie viele Sterne hat Lina?“ – „Lina hat 42 Sterne.“ Und ein anderer: „Was hat Ben heute für Aufgaben?“ – Antwort kommt. Ein Gastkind fragt „Was ist auf der Einkaufsliste?“ – „Auf der Liste Drogerie stehen: Klopapier, Läusemittel, …“ (Lina wird knallrot. Läusemittel stand seit dem letzten Elternbrief drauf.)
- Kamera erkennt mehrfach „Lina“ in Mila (ähnliche Haarfarbe, Brille, Licht von hinten), Lina-Startseite erscheint kurz mit „Schwimmtasche packen“ und Sternen.
- Die Kamera beobachtet acht fremde Kinder dauerhaft (Gesichtsmerkmale werden laut Code nicht gespeichert, aber die Eltern der Gäste wissen nichts davon). Mama fühlt sich unwohl.
- Die offene Hand beim Topfschlagen-Spiel stoppt eine Ansage.
- 15:10 meldet das Tablet von selbst (Restock): „Klopapier ist bald fällig – auf die Liste?“ vor allen Gästen.

**Befund (hoch):** **Party-/Gäste-Modus** per Sprache („Hallo Tablet, Partymodus bis 18 Uhr“, nur Eltern): Kamera-Erkennung aus, keine Antworten über Personen, Punkte, Medizin, Einkaufsliste, Schule; nur Uhr, Timer, Musik/Spiel-Timer, Witze, Fest-Ablauf („Um 15:30 Schatzsuche, 16:30 Pizza“), Notfallinfo (Emil: Notfallset in seiner Tasche, Eltern-Nummer) nur für Erwachsene. Keine Vorschläge und Meldungen in der Zeit.

### 16:20 – Pizza für 10 Kinder und 3 Erwachsene

Oma schiebt Pizza in den Ofen.

> Oma: „Hallo Tablet, Timer 12 Minuten.“ – läuft (Oma ist nicht erkannt, Timer darf jeder stellen – gut).
> Gleichzeitig will Mama den Timer für das Ende der Schatzsuche (10 Minuten) – überschreibt Omas Pizza-Timer. Die erste Pizza wird schwarz am Rand.

Zweiter Beleg für **mehrere benannte Timer**.

### 17:00–17:30 – Abholung

Eltern der Gäste klingeln nacheinander. Papa fährt Noah nach Oberursel. Mama will wissen, wer noch fehlt.

> Mama: „Hallo Tablet, wer wird noch abgeholt?“ – nicht beantwortbar.

Emils Mutter fragt, was es zu essen gab (wegen Allergie). Mama: „Das Rezept war nussfrei, Waffeln haben wir getauscht.“ Schön wäre: die Zutatenliste des Kuchens aufs Handy der Mutter teilen (Rezept-Link teilen).

### 20:30 – Reste

Übrig: halber Schokokuchen, 4 Stück Pizza, 15 Würstchen, eine offene Packung Sahne, Gemüsesticks.

> Mama: „Hallo Tablet, merk dir: Reste Pizza und Würstchen im Kühlschrank.“
> Tablet: setzt „Reste Pizza und Würstchen“ auf die Einkaufsliste (Sprache kennt „merk dir“ als Einkauf). Mama: „Nein!“ (Daumen runter) – das Tablet nimmt es zurück, weil es nachgefragt hat. Gut, dass es fragt, aber eine Reste-Funktion gibt es nicht.

Vorrat-Eintrag per Hand ginge, braucht aber ein MHD-Datum; „Reste“ haben eher „2 Tage“. Kein Ort „Kühlschrank“.

**Befund:** **Reste-Fach**: „Reste“ per Sprache mit automatischer Haltbarkeit (gekocht 2–3 Tage, Kuchen mit Sahne 2 Tage), erscheint im Essensplan als Vorschlag („Sonntagmittag Reste: Pizza, Würstchen“), Daumen hoch trägt ein.

---

## Sonntag, 17. Januar 2027 – Oma, Aufräumen, Wochenplanung

### 08:30 – Lina und Oma, Frühstück

Lina will Pfannkuchen mit Oma machen.

> Lina: „Hallo Tablet, haben wir noch Eier?“
> Tablet (über `ask`, ohne Daten): „Ob noch Eier da sind, kann ich nicht nachsehen – schau im Kühlschrank nach!“

Die App kennt Eier im Vorrat (eingeräumt mit MHD 28.1.). Diese Antwort wirkt dumm.

**Befund (hoch):** „Haben wir noch …?“, „Wann läuft … ab?“, „Was muss weg?“ müssen aus Vorrat, Einkaufsliste (offen/abgehakt) und Picnic-Lieferung beantwortet werden.

### 11:00 – Mama plant die Woche (Sonntagsritual), 1,5 m Abstand

> Mama: „Hallo Tablet, plan das Essen für die Woche.“
> Tablet: „Vorschlag für die nächsten fünf Abende: Montag Würstchen mit Kartoffelsalat (Reste), Dienstag Gemüsecurry, Mittwoch Spaghetti Bolognese, Donnerstag Ofengemüse, Freitag Fischstäbchen. Eintragen?“

(Das gibt es mit `mealplan` – teilweise gut. Die Reste nimmt die App aber nur, wenn sie im Vorrat stehen.) Mama: „Mittwoch hat Lina Geburtstag, sie wünscht sich Lasagne. Und Dienstag ist Papa nicht da.“

Das Tablet versteht „Mittwoch Lasagne“ nicht als Änderung an der laufenden Rückfrage; die Rückfrage verfällt. Mama tippt.

**Befunde:**

- Vorschläge müssen im Dialog **änderbar** sein: „Mittwoch statt dessen Lasagne“, „Freitag nicht Fisch“ – dann neu fragen.
- **Geburtstagswunsch-Essen**: Bei Geburtstagen das Wunschessen des Kindes fragen („Lina, was wünschst du dir am Mittwoch zum Essen?“) und eintragen.
- **Esser je Mahlzeit**: Papa Dienstagabend auswärts (Kalender „Geschäftsessen“), Oma bis Sonntag mit → Portionen und Einkaufsmengen anpassen.

### 13:00 – Oma räumt auf, will helfen

Oma: „Hallo Tablet, was muss heute noch erledigt werden?“ – Tablet: „Ben: Zimmer aufräumen. Lina: Hamster füttern.“ Oma kann nichts abhaken (keine Person). Sie fragt: „Kann ich Ben helfen?“ – nicht vorgesehen.

### 15:30 – Oma fährt, Papa bringt sie zum Bahnhof

Mama: „Hallo Tablet, wann fährt Omas Zug?“ – Omas Rückfahrt ist nicht im Kalender. Wäre nett: Gast-Profil mit Abfahrt → Erinnerung „In 40 Minuten zum Bahnhof losfahren“. (Abfahrtsmonitor gibt es nur für eingetragene Haltestellen.)

### 19:00 – Wochenstart-Briefing (gewünscht)

Papa sitzt am Esstisch, schaut aufs Tablet:

> Papa: „Hallo Tablet, was steht die Woche an?“
> Tablet: liest Termine von heute und morgen (agenda), nicht die Woche, nichts zu Geld, Lieferungen, Fristen.

**Befund:** **Wochenbriefing** (steht schon als Idee im Brainstorming, SPEC Zeile 177): Termine der Woche, wer kocht/holt ab, Picnic-Bestellschluss, Fristen und Rechnungen, Geburtstage (Lina Mittwoch!), Geschenke-Status (nur für Eltern), Handwerker, Wetter-Trend. Per Daumen „aufs Handy schicken“.

---

## Montag, 18. Januar 2027 – Waschmaschine, Rechnungen, Angebote

### 06:50 – Mama, Waschmaschine piept E18

> Mama: „Hallo Tablet, Waschmaschine Fehler E18.“
> Tablet (über `ask` ohne Daten): „Ich weiß nicht, welche Waschmaschine ihr habt. Schau in die Anleitung oder frag einen Erwachsenen.“

Die Bergers wissen nicht, ob noch Garantie besteht; der Kaufbeleg liegt irgendwo im Ordner.

**Befund:** **Geräte-Akte** (kein Smart-Home, nur Daten): Gerät, Modell, gekauft am, Garantie/Verlängerung bis (→ Frist), Kaufbeleg als Foto/PDF, Kundendienst-Nummer, Anleitung-Link, Fehlercodes. Dann kann die KI antworten: „Eure Bosch Serie 6 (2023) – E18 heißt meist ‚Pumpe/Flusensieb verstopft‘. Garantie lief bis November 2025. Kundendienst-Nummer aufs Handy?“

### 08:30 – Mama ruft Kundendienst an, Termin Do 21.1. 8–12 Uhr

> Mama: „Hallo Tablet, trag ein: Donnerstag Kundendienst Waschmaschine zwischen 8 und 12.“
> Tablet: Termin ist kein eigener Sprachbefehl (nur `absence`, kein „Termin anlegen“). Es kommt „Das habe ich nicht verstanden“ bzw. mit KI ein Versuch, der als `ask` endet.

Mama trägt es am Handy ein. Zeitfenster (8–12, „kommt irgendwann“) und „wer ist zu Hause?“ kann der Kalender nur als Termin 8–12 abbilden.

**Befunde:**

- **Termin per Sprache anlegen** mit Rückfrage („Donnerstag 8 bis 12 Uhr, Kundendienst Waschmaschine, für Mama – eintragen?“ Daumen hoch).
- **Handwerker-Termin** als Art: Zeitfenster, wer muss da sein (Konflikt-Check mit Homeoffice/Pendeln), Vorbereitungs-Checkliste („Waschmaschine leer, Zugang frei, Kaufbeleg bereit“), Anruf-Ankündigung, danach „Rechnung erwartet“.

### 12:10 – Mama, Angebote vergleichen (Homeoffice-Pause)

> Mama: „Hallo Tablet, wo ist diese Woche Waschmittel am günstigsten?“
> Tablet: `ask` ohne Daten: „Aktuelle Preise kenne ich nicht.“

Die App hat marktguru-Angebote je Postleitzahl und einen gemerkten Picnic-Preis. Am Tablet sieht Mama auf der Einkaufsseite das Angebot am Artikel – per Sprache gibt es das nicht.

**Befund:** Fragen zu Preisen/Angeboten beantworten: „Persil 20 WL: Rossmann 4,99 € bis Samstag, Picnic 6,49 €, euer letzter Preis 5,79 €. Auf die Drogerie-Liste mit Rossmann-Angebot?“ Dazu **Listen-Aufteilung nach Markt**: „Wenn du diese 6 Sachen bei Rossmann holst statt Picnic, sparst du 7,80 €.“

### 17:40 – Lina, Schwimmkurs vorbei, hat Hunger

> Lina: „Hallo Tablet, was gibt's heute?“ – „Heute Abend gibt es Würstchen mit Kartoffelsalat.“ Lina: „Schon wieder Würstchen!“ (Reste). Lina (10 Tage vor ihrem Geburtstag, jetzt 9): Daumen runter.
> Das Tablet weiß nicht, was der Daumen runter bedeutet (keine offene Frage). Lina wollte ihre Meinung zum Essen sagen.

**Befund:** **Essen bewerten** per Daumen nach dem Essen (Tablet fragt um 19:15 „Wie war's?“ an die, die zu Hause sind) → fließt in die Wochenvorschläge ein (Liebling/nicht so). Kinder bewerten nur für sich.

### 21:00 – Mama und Papa, Rechnungen

Post: Rechnung Kinderarzt (privat, Lina, 86,40 €, zahlbar bis 1.2.), Stromabschlag-Änderung, Rechnung Schwimmkurs 2. Halbjahr (120 €, bis 31.1.).
Papa: „Können wir die abfotografieren wie die Elternbriefe?“ Der Elternbrief-Scanner ist auf Schule zugeschnitten (Termine, Mitbringsel, Fristen) – ein Rechnungsfoto liefert eine Frist „Zahlen bis 1.2.“, aber keinen Betrag, keinen Empfänger, keine Erstattungs-Erinnerung (Kinderarzt → Beihilfe/Krankenkasse einreichen).

**Befund:** **Rechnungs-/Belegscanner**: Betrag, Fällig, Empfänger, Kategorie; Frist mit 💶; „bezahlt“ per Daumen am Tablet (nur Eltern, nur Betrag sichtbar, IBAN nie am Tablet); bei Arztrechnungen Folgefrist „bei Versicherung einreichen“, bei „bezahlt“ Erstattung offen. Monatsliste offene Rechnungen am Handy.

Datenschutz-Hinweis Mama: Rechnungsbeträge, Arzt und Diagnose-Kürzel dürfen nie auf der Familienansicht oder bei Kindern erscheinen.

---

## Dienstag, 19. Januar 2027 – Budget, Geschenke, Picnic für die Woche

### 07:00 – Papa (pendelt), schnell im Flur, 3 m Abstand

Fernansicht: Uhr, Bus/Bahn „S5 7:18“, „Picnic heute bestellen? Lieferung Do 18–19“. Papa ist nicht stehen geblieben. Die Fernansicht hat zu viel Picnic: Für Papa ist das irrelevant, er bestellt nie.

**Befund:** Fernansicht pro erkannter Person priorisieren, auch auf 3 m (Gang erkennen/Silhouette reicht nicht, Gesicht schon) – Papa morgens nur Abfahrt und Wetter.

### 12:30 – Mama, Picnic-Wochenbestellung

Die Liste hat 23 Artikel. Mama will per Sprache bestellen.

> Mama: „Hallo Tablet, leg alles in den Picnic-Korb.“
> Tablet: Warenkorb füllen gibt es nur über die Einkaufsseite (Auswahl je Artikel). Per Sprache nicht.

Mama geht nah ran und tippt sich durch. Nach dem Füllen: Summe 31,90 € – Picnic verlangt Mindestbestellwert (laut Mama 35 €). Das merkt sie erst in der Picnic-App.
Zweites Problem: Sie füllt den Korb am Nachmittag noch einmal, weil zwei Artikel nachgekommen sind – die schon vorhandenen werden **doppelt** hineingelegt (Picnic addiert Mengen, FamHub kennt den Korb nicht).

**Befunde:**

- **Picnic-Korb lesen und abgleichen**: was ist schon drin, Mengen nicht doppelt, Summe, Mindestbestellwert, Bestellschluss, „noch 3,10 € bis zum Mindestwert – Vorschlag: Klopapier (fällig) 3,49 €“ (Daumen).
- Per Sprache: „Bestell die Liste bei Picnic“ → „19 Artikel, 4 ohne Treffer (Geburtstagskerzen, Luftballons …), 52,30 €, Lieferung Do 18–19 Uhr. In den Korb?“ – Bezahlen bleibt in der Picnic-App.

### 15:00 – Lina will ihre Sterne für den Geburtstag einlösen

Lina (42 Sterne): „Hallo Tablet, ich will 30 Minuten Tablet einlösen.“ Belohnung einlösen per Sprache gibt es nicht (nur am Tablet nach Anmeldung). Lina wird erkannt, tippt dann doch.
Lina fragt: „Bekomme ich zum Geburtstag Extra-Sterne?“ – Eltern haben das nie eingestellt.

**Befund:** **Geburtstags-Bonus** optional (z. B. 10 Sterne am Morgen + Feier-Animation), Einlösen per Sprache mit Rückfrage und Daumen (Kind bestätigt Eigenes).

### 20:30 – Mama und Papa, Geschenke für Mittwoch

Lina liegt oben im Bett. Papa steht vor dem Tablet:

> Papa: „Hallo Tablet, ist das Lego-Set für Lina schon da?“
> Das Tablet würde – wenn es die Paketverfolgung kennt – laut antworten „Das DHL-Paket ‚Lego Friends‘ wurde heute zugestellt“. In diesem Moment kommt Lina die Treppe runter (Wasser holen). Die Kamera sieht sie, das Tablet spricht trotzdem.

(Die Wunschzettel-Reservierung wird Lina nie angezeigt – gut. Paket-Titel und Sprachantworten sind aber nicht geschützt.)

**Befund (hoch):** **Geheimnis-Schutz anwesenheitsbewusst**: Sobald die beschenkte Person im Bild/Raum ist oder ihre Stimme erkannt wird, keine Antworten über Geschenke, Pakete mit Geschenk-Markierung, Geschenkideen, Party-Überraschungen; Antwort „Schick ich dir aufs Handy“ (Push nur an den Fragenden). Pakete als „Geschenk für Lina“ markierbar → am Tablet nur „Paket für Papa“.

### 21:15 – Budget-Gespräch

Mama: „Wie viel haben wir diesen Monat für Lebensmittel ausgegeben?“ – Die App weiß es nicht. Preise am Artikel und Summen gibt es, aber gekaufte Mengen und Preise werden nicht gespeichert (`shopping_purchases` ohne Preis), Picnic-Bestellsummen auch nicht.
Papa rechnet: Picnic 3× (ca. 290 €), Rewe 4× (ca. 140 €), Party extra (ca. 95 €). Sie sind bei ~525 € am 19. – „geht“.

**Befund:** **Haushaltsbudget light**: Ausgaben aus abgehakten Artikeln (eigener Preis/Angebot), Picnic-Bestellsummen und manuell („Rewe 34,20“ per Sprache) – Monatsziel, Hochrechnung, Anteil Feste/Anlässe getrennt („Party 95 €“). Nur für Eltern, nie auf der Familienansicht. Ohne Kontoanbindung.

---

## Mittwoch, 20. Januar 2027 – Linas 10. Geburtstag

### 06:45 – Lina kommt runter, Mama, Papa, Ben warten

Das Tablet erkennt Lina auf 2 m. Begrüßung (keine freche Variante am Geburtstag – gibt es):

> Tablet: „Alles Gute zum zehnten Geburtstag, Lina!“

Gut. Aber Ben wollte mit Daumen-hoch das Ständchen auslösen, das er gestern mit Papa „ausgemacht“ hat. Gibt es nicht. Eine **Geburtstags-Ansicht** (Konfetti, Foto vom letzten Jahr über „Heute vor einem Jahr“, Ständchen über die Sprachausgabe, Wunschessen „Heute Abend: Lasagne – dein Wunsch“) wäre der Höhepunkt.

**Befund:** Geburtstagsmorgen als Szene: Ständchen/Musik per Sprache („Hallo Tablet, sing Happy Birthday für Lina“), Foto „So warst du mit 9“ (gibt es teilweise über Heute vor einem Jahr), Glückwünsche der Familie als Sprachnachrichten abspielen (Sprachnachrichten vom Tablet gehen nur an Eltern; Oma will Lina eine schicken – Oma hat kein Konto).

### 07:10 – Morgenstress, Lina will nicht los

Der Morgen-Fahrplan läuft normal. Lina: „Hallo Tablet, ich hab Geburtstag, muss ich trotzdem zur Schule?“ – über `ask`: allgemeine Antwort. Okay, lustig.

### 15:30 – Mama, Kuchen für die Klasse morgen?

Elternbrief-Notiz: Geburtstagskind bringt Muffins mit (Klasse 4b, 24 Kinder, nussfrei). Steht als Mitbringsel am Donnerstag (aus dem Scanner) – gut. Mama will das Rezept skalieren: „Hallo Tablet, Muffins für 24.“ – Rezept per Sprache öffnen und skalieren gibt es nicht.

> Mama: „Hallo Tablet, haben wir genug Mehl für 24 Muffins?“ – nicht beantwortbar (Vorrat hat Mehl nicht, weil Mehl ohne MHD selten eingeräumt wird; Bestand gibt es nicht).

**Befund:** **Rezept gegen Vorrat prüfen**: „Für 24 Muffins fehlen: 2 Eier (6 da, 8 nötig), Butter.“ → „Auf die Rewe-Liste?“ Daumen hoch. Dazu Grundvorrat mit groben Füllständen („Mehl: viel/wenig/leer“) statt MHD-Pflicht.

### 17:30 – Kochen Lasagne, Mama + Lina (Geburtstagskind darf helfen)

Mehrfach-Timer wieder nötig: Béchamel 8 min, Lasagne 40 min, Brötchen aufbacken 10 min. Lina will die Lasagne selbst steuern.

> Lina: „Hallo Tablet, nächster Schritt.“ – nichts.
> Mama hebt Zeigefinger: „Wie viel Milch für die Béchamel?“ – Antwort aus dem offenen Rezept fehlt.

**Befund wiederholt:** Kochassistent mit Sprache, Zutatenfragen, Schritt-Timer – und **Kinder-Kochmodus** (Schritte mit Gefahr wie „Ofen“/„Messer“ fordern einen Erwachsenen per Daumen hoch).

### 19:30 – Geschenke auspacken, Fotos

Mama fotografiert per Handy. Papa: „Hallo Tablet, mach ein Foto von uns allen.“ – Tablet-Kamera gibt es nur für Pinnwand-Fotos (mit Dialog, Countdown). Sprachbefehl „Foto“ fehlt.
Lina will eine Dankes-Sprachnachricht an Oma schicken – geht nicht (Oma nicht Mitglied; Sprachnachrichten vom Tablet nur an Eltern).

**Befund:** **Gruppenfoto per Sprache/Geste** (Countdown, „Daumen hoch zum Behalten“) → Bildschirmschoner/Pinnwand; **Danke-Liste** nach dem Geburtstag: Wer hat was geschenkt (Oma: Fahrradhelm, Emil: Buch …), „Danke gesagt?“ abhaken; Danke an Externe über geteilten Link (Sprachnachricht als Link, 7 Tage gültig).

### 21:00 – Abend, Eltern

Der Wunschzettel: Lina hat drei Wünsche als „bekommen“ – das muss jemand manuell bereinigen. Geschenke-Ideen-Liste von Mama für Lina bleibt voll („Fahrradhelm“ längst gekauft). Kein Abschluss.

**Befund:** Nach dem Geburtstag **Wunschzettel aufräumen**: „Lina hat heute Geburtstag gehabt – 3 reservierte Wünsche als ‚geschenkt‘ abhaken?“ (Push an Eltern, nicht am Tablet sichtbar).

---

## Donnerstag, 21. Januar 2027 – Kundendienst, Klopapier, Monatsabschluss-Gefühl

### 07:30 – Mama Homeoffice, Kundendienst 8–12

Tablet (Morgen-Ansage, Fully onMotion): „Heute um 8 Uhr: Kundendienst Waschmaschine.“ – Fehlt: „Mama ist heute im Homeoffice, das passt. Waschmaschine ist noch voll mit nasser Wäsche (Montag)“ – würde die App nur wissen, wenn Mama es irgendwo notiert hätte. Mama hat es als Pinnwand-Notiz.
Der Techniker ruft um 10:40 an „komme in 20 Min.“ – Ben ist nicht da; kein Problem.

### 11:15 – Kundendienst fertig: Pumpe getauscht, 189 € Rechnung, zahlbar 14 Tage

> Mama: „Hallo Tablet, Waschmaschine wieder repariert, Rechnung 189 Euro bis 4. Februar.“
> Tablet: nicht verstanden. Mit KI vielleicht `ask`. Frist anlegen per Sprache gibt es nicht.

**Befund:** **Fristen und Rechnungen per Sprache** anlegen („bis 4. Februar 189 Euro Kundendienst zahlen“ → Frist 💶 mit Betrag, nur Eltern, Rückfrage mit Daumen). Und: Geräte-Akte bekommt Reparatur-Eintrag (Datum, was, Kosten) – nützlich bei nächstem Fehler.

### 16:00 – Ben ruft „Klopapier ist alle!“

> Ben: „Hallo Tablet, Klopapier ist leer.“
> Tablet: „Soll ich Klopapier auf die Liste Drogerie setzen?“ – Ben: Daumen hoch. Erledigt (Kinder dürfen in die Einkaufsliste schreiben – passt).

Aber: Der Nachkauf-Vorschlag „Klopapier“ hätte schon am Samstag (vor den Gästen …) und dann wieder Montag gemeldet – Mama hat zweimal „nicht jetzt“ gesagt (7 Tage Pause), jetzt ist es leer. Der Rhythmus stimmte (Party + Oma = mehr Verbrauch).

**Befunde:**

- **Dauerartikel mit Vorratsstand**: Klopapier, Waschmittel, Spülmaschinen-Tabs, Kaffee: „Packungen im Haus“ (z. B. 2× 10 Rollen) und „letzte Packung angebrochen“ per Sprache → rechtzeitig auf die nächste Picnic-Bestellung. Gäste/Feste erhöhen den Verbrauch (Kalender: Oma übernachtet → Klopapier-Rhythmus vorziehen).
- **Nachkauf-Hinweis taktvoll**: nicht vorlesen, wenn Fremde da sind; Drogerie-Kram nicht auf der Fernansicht.

### 18:10 – Picnic-Lieferung, Lina packt aus

Lina (jetzt 10): „Hallo Tablet, Picnic ist da, alles abhaken.“ – Kann die App nicht (keine Liefer-Abgleich-Funktion). Einkaufsliste bleibt voll mit Sachen, die jetzt im Kühlschrank liegen, bis jemand am Handy abhakt. Mama macht das am Abend, „vergisst“ zwei Artikel, die bleiben eine Woche auf der Liste und werden mit der nächsten Bestellung doppelt gekauft.

**Befund (hoch):** **Picnic-Lieferung abgleichen**: Nach dem Lieferfenster die Bestellung lesen: Gelieferte Artikel auf der Liste abhaken (mit Preis → Budget), Vorrat mit typischer Haltbarkeit einräumen (Milch 7 Tage, Joghurt …), fehlende Artikel zurück auf die Liste (oder auf „Rewe“), Ersatz anzeigen und gegen Allergien prüfen. Per Daumen bestätigen.

### 20:00 – Wochenrückblick der Eltern

Mama und Papa fassen zusammen, was die Woche ausgemacht hat:

- Das Tablet kann vieles, aber **es weiß nicht, was es weiß**: Fragen zu Vorrat, Preisen, Picnic, Gästen, Geschenken landen in einer KI-Antwort ohne Familiendaten.
- Berührungslos klappt nur bei „einfachen“ Sachen (Was gibt's? Timer, Einkauf). Kochen, Bestellen, Rechnungen gehen nur per Tipp/Handy.
- Mit Gästen (8 Kinder, Oma) braucht es Rollen und einen Modus, der schützt (Kamera, Daten, Ansagen).
- Geld ist ein blinder Fleck: viele Preise in der App, aber keine Summe über den Monat.

---

## Befundliste (Kurzform, siehe Antwort an den Koordinator)

W3-01 bis W3-28 – vollständige Tabelle siehe Rückmeldung. Schwerpunkte:

1. Wissen aus dem eigenen Kosmos (Vorrat, Preise, Picnic, Gäste) in Sprachantworten.
2. Picnic als geschlossener Kreislauf (Korb lesen, Mindestwert, Bestellschluss, Lieferabgleich, Ersatz/Allergene).
3. Kochassistent berührungslos mit mehreren Timern.
4. Fest-Planer + Party-/Gästemodus + Gast-Profile.
5. Geld: Rechnungen, Ausgaben, Budget, Geräte-Akte.
6. Anwesenheitsbewusster Geheimnis- und Kinderschutz.
