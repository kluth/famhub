# Simulation: ein Monat Familienleben mit dem Tablet

Fünf Simulationen haben den Januar 2027 mit der Demo-Familie Berger (Bad Homburg, Hessen; Mama, Papa, Lina 9→10, Ben 6, Oma, Babysitterin Jule) Tag für Tag durchgespielt. Grundlage war der Stand der App laut [SPEC.md](../SPEC.md) und das neue Bedienkonzept „ohne Anfassen“ (Abstand, Erkennen, Sprache, Gesten). Jeder Befund wurde im Code geprüft, bevor er als fehlend galt.

| Teil       | Zeitraum     | Schwerpunkt                                                                           | Tagebuch                                 |
| ---------- | ------------ | ------------------------------------------------------------------------------------- | ---------------------------------------- |
| Woche 1    | 1.–7.1.      | Neujahr, Ferienende, Müll nach Feiertag, Glätte, Geschenke-Nachlese                   | [woche-1.md](2027-01/woche-1.md)         |
| Woche 2    | 8.–14.1.     | Schulstart, Morgenhektik, Bringen/Abholen, Ben krank                                  | [woche-2.md](2027-01/woche-2.md)         |
| Woche 3    | 15.–21.1.    | Essen, Vorrat, Picnic, Geld, Linas 10. Geburtstag, Oma zu Besuch                      | [woche-3.md](2027-01/woche-3.md)         |
| Woche 4    | 22.–31.1.    | Sicht der Kinder: Punkte, Tricks, Fairness, Zeugnis, Schulwahl                        | [woche-4.md](2027-01/woche-4.md)         |
| Grenzfälle | ganzer Monat | Mehrere Personen, Lärm, Gesten aus Versehen, Ausfälle, Privatsphäre, Barrierefreiheit | [grenzfaelle.md](2027-01/grenzfaelle.md) |

Insgesamt **149 Befunde**. Ferientermine, Zeugnistag und Schulwechsel-Frist sind Annahmen der Simulation (Zeugnistag und Anmeldefrist legt in Hessen jede Schule selbst fest, siehe [kultus.hessen.de](https://kultus.hessen.de/Schulsystem/Grundschule/Uebergang-von-4-nach-5)).

## Was sich durch den ganzen Monat zieht

1. **Das Tablet hat die Daten, nutzt sie aber nicht beim Antworten.** Die freie Frage (`ask`, `src/lib/voice/fun.ts`) bekommt keine Familiendaten. „Haben wir noch Eier?“, „Wann zuletzt Fiebersaft?“, „Wer holt Ben?“ laufen ins Leere oder werden aus Allgemeinwissen beantwortet. Das ist die größte einzelne Lücke zum Ziel „die App weiß alles in ihrem Kosmos“.
2. **Antworten sagen nicht, woher sie kommen und wie alt sie sind.** Ein abgelaufener Google-Zugang führt zu einem selbstbewussten „heute nichts“.
3. **Ohne Anfassen braucht es ein Zurück.** Rückgängig gibt es nur bei Punkten und „Wer ist dran?“, ein Änderungsprotokoll fehlt.
4. **Privatsphäre muss alle Anwesenden berücksichtigen**, nicht nur die Person vorn: Gäste, Geschwister, Beschenkte, Handwerker.
5. **Eltern/Kind reicht als Rollenmodell nicht** für Oma, Babysitterin, Gäste und ein älter werdendes Kind.
6. **Abwesenheit und Krankheit wirken kaum**: Rotation, Garten, Termine, Abholplan und Betreuung laufen weiter, als wäre nichts.
7. **Zeiten kennen nur Wochentage**, keine Ferien, Feiertage oder Kranktage (Ampel, Schlafenszeit, Müll, Losgehzeit).
8. **Betriebsprobleme sind unsichtbar**: Verbindungsfehler stehen nur auf Einstellungsseiten, das Tablet meldet keinen Selbsttest.

## Sofort: Lücken im heutigen Stand (im Code bestätigt)

| Lücke                                                                           | Wo                                                                                      | Folge in der Simulation                                  | Befunde             |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------- |
| Abendroutine ohne Anmeldung und ohne Zeitfenster abhakbar, auch für Geschwister | `src/routes/kiosk/evening/+server.ts` → `toggleEveningStep`                             | Ben holt sich in 4 Sekunden 10 ⭐                        | W4-01               |
| „Wer ist dran?“ ohne Anmeldung weitertippen                                     | `kiosk/(dashboard)/+page.server.ts` Aktion `turn`                                       | Kinder tippen sich gegenseitig weg                       | W4-02               |
| Medizin am Tablet ohne Anmeldung abhaken, auch von Kindern                      | `kiosk/(dashboard)/health/+page.server.ts` Aktion `give` (bewusst offen für Babysitter) | Ben hakt eine Dosis ab, Papa glaubt an eine falsche Gabe | W2-15               |
| Gesichtserkennung ohne Lebend- und Fälschungserkennung                          | `src/lib/face/engine.ts` (`liveness`, `antispoof` aus)                                  | Ein Handyfoto meldet das Geschwisterkind an              | GF-34, W4-04        |
| Sprachnachrichten am Tablet für alle abspielbar                                 | `voiceForDevice` in `src/lib/server/together.ts` ohne Empfängerprüfung                  | Ben hört Linas Nachrichten                               | GF-20               |
| Medikamente und Abwesenheiten auf der Startseite auch vor Fremden               | Startseite und Gesundheit ohne Anmeldung                                                | Sternsinger sehen „Ben: Fiebersaft“                      | GF-02, W1-16, W2-23 |

## Neue Funktionen, gebündelt in Pakete

Wert: ★★★ = in mehreren Simulationen unabhängig gefunden und hoch bewertet.

### P1 · Familienwissen für Antworten ★★★

Die KI bekommt lesenden Zugriff auf alle Bereiche (Kalender, Bringen/Abholen, Abwesenheiten, Aufgaben, Punkte, Essen, Rezepte, Vorrat, Einkauf, Picnic-Lieferung, Angebote, Medizin, Untis, Fristen, Briefe, Pakete, Abfahrten, Babysitter-Hinweise), gefiltert nach den Rechten der erkannten Person.

- Antworten nennen **Quelle und Datenstand** („laut Kalender von Papa, zuletzt abgeglichen Freitag“).
- Daten, Uhrzeiten und Mengen nur wörtlich aus Datensätzen; sonst „finde ich nicht“, nie erfinden.
- Babysitter-Fragen (Bettzeit, Allergien, „darf Ben fernsehen?“) aus den Hinweisen der Eltern, nie aus Allgemeinwissen bei Gesundheit.
- „Ist morgen Schule/Feiertag?“, „Reicht das Mehl für 24 Muffins?“, „Wo ist Waschmittel am günstigsten?“
- Befunde: W1-05, W1-06, W2-01, W3-06, W3-07, W3-15, GF-10, GF-13, GF-15, GF-16

### P2 · Fehlende Sprachbefehle ★★★

- **Termin anlegen** mit Rückfrage und Konfliktprüfung; Kinder reichen nur Wünsche ein; Termine anderer Erwachsener als Anfrage (W1-12, W2-03, W3-11, GF-29).
- Stundenplan, Abfahrten, Bringen/Abholen inkl. „Ich kann nicht abholen“, Fristen, Medizin „wann zuletzt?“ (W2-02, W1-15).
- „Sag Papa …“ als Sprachnachricht, auch an Oma (W4-14).
- „Füll den Picnic-Korb“ mit Zusammenfassung und Eltern-Daumen (W1-08, W3-05, GF-31).
- **Wochenbriefing** sonntags und auf Zuruf, gesprochen ~30 s plus Wochenband; Tagesrückblick „Was hab ich verpasst?“ (W1-25, W2-26, W3-26, W4-26).

### P3 · Vertrauen: Protokoll, Rückgängig, Wächter ★★★

- **Änderungsprotokoll**: wer (mit Erkennungssicherheit), Kanal, vorher/nachher, je Zeile rückgängig (GF-30).
- **„Zurück!“** per Sprache oder Wischen nach links für die letzten 10 Minuten (GF-04).
- **Änderungs-Echo**: stille Push an die Eltern bei Änderungen per Stimme, mit Rückgängig-Knopf (GF-06).
- **Papierkorb** für Termine (30 Tage, legt bei Google neu an), Rückfrage vor jedem Löschen mit vorgelesenem Titel (GF-12).
- **Verbindungswächter**: Google, Picnic, Untis, iCal, Wetter; Push an den Besitzer mit „neu verbinden“, Statuspunkt am Tablet (W1-11, GF-13, GF-14).
- **Tablet-Selbsttest** nach jedem Start (Kamera, Mikro, Akku), Push bei Stille oder leerem Akku, Fully-Neustart aus der App (GF-19).
- **Backup-Wächter**: Speicher, Alter des Backups, externes verschlüsseltes Backup mit Wiederherstellungstest, Export je Familie (GF-33).
- Bericht nach einem Ausfall; Timer serverseitig mit Endzeit (GF-18).

### P4 · Wer ist im Raum? Privatsphäre nach Anwesenheit ★★★

- **Mehrere Personen**: ab zwei Erkannten Familienansicht mit Spalten oder Schnittmenge; eigene Ansicht nur bei < 1 m oder erhobenem Finger; „Am Tisch“-Modus mit Hysterese gegen Flackern (W1-23, W2-21, W4-21).
- **Sprecher aus der Stimme** statt „nächstes Gesicht“; „Das war Ben“ bucht um (GF-07).
- **Fremden-/Gästemodus**: bei unbekannten Gesichtern oder „Wir haben Besuch“ keine Namen, Medizin, Geld, Abwesenheiten, Nachrichten; offene Hand 2 s = Kamera und Mikro 1 h aus (GF-02, W1-16).
- **Party-Modus** mit Endzeit: Kamera aus, nur Uhr, Timer, Ablauf, Witze (W3-19, GF-25).
- **„Geheim vor …“** für Termine, Countdowns, Artikel, Pakete, Notizen; nie im KI-Kontext der Person; nur wenn ausschließlich Berechtigte da sind (W3-21, GF-21).
- **Privates für ältere Kinder** (ab ca. 10): private Termine und Nachrichten, abspielen nur nach Erkennung (GF-20).
- Gut sichtbare Kamera-Anzeige; „Was speicherst du?“ beantworten (W2-23, W1-16).

### P5 · Gesten, die nicht aus Versehen auslösen ★★★

- Zählen nur mit Blick zum Tablet, in 0,5–2,5 m, Hand ≥ 0,7–1 s ruhig, Hand nicht am Ohr (GF-01, GF-03, W1-22).
- Hand wird dem Gesicht zugeordnet; nur die angesprochene Person bestätigt; Kinder bestätigen nur Eigenes (W2-20, W3-22, W4-22, GF-25).
- Sichtbarer Ring-Countdown für jede Rückfrage (8 s) (GF-03, W1-22).
- Daumen ohne offene Frage = Bewertung des Gezeigten („weniger davon“) (W3-22, W1-25).
- Bild-Rückfragen für Nichtleser, „Hand ans Ohr“ = nochmal; ein Nein von Kleinen führt zur Nachfrage (GF-26).
- Spielen mit Gesten erkennen → kurze Pause für diese Person (W4-22, W2-20).

### P6 · Rollen: Oma, Babysitterin, Gäste ★★★

- Rolle **Gast/Großeltern** mit Ablaufdatum: lesen, Einkauf, Timer, Medizin und Abendroutine abhaken, Bring-Aufgaben übernehmen, Sprachnachricht (W2-22, W3-20, GF-05, W1-24).
- **Gastzugang per QR** mit Zeitfenster, Stimme in 10 s anlernen, alles im Protokoll; Merkmale am Ende löschen (GF-11, W3-20).
- Erkennung mit „unbekannt“ unter der Schwelle statt Verwechslung Oma ↔ Mama (GF-05).
- Elternaktionen nie mit Gesicht allein: Stimme plus Gesicht, Lebenderkennung (GF-34, W4-04).

### P7 · Abwesenheit und Krankheit wirken überall ★★★

- Rotation, „Wer ist dran?“, Aufgaben und Garten überspringen bzw. frieren ein; Einspringer bekommen einen Bonus (W1-21, W2-18, W4-23).
- **Krank-Kaskade**: Push „Abholen entfällt“ an den Eingeteilten, betroffene Termine absagen (mit Absagetext), Betreuung und Hort informieren, Entwurf der Krankmeldung bzw. Entschuldigung an die Schule, Kontakte je Kind (W1-18, W2-10, W2-11, W2-12).
- Ausfall für einzelne Termine („Lina geht heute nicht zum Schwimmen“) (W2-13).
- **Medizin bei Bedarf**: Mindestabstand und Tageshöchstmenge mit Warnung; **Fieber- und Symptomprotokoll** per Sprache mit Verlauf für den Kinderarzt; nachts Flüster-Antwort nur auf dem Bildschirm (W1-17, W2-14, W2-16).
- „Wer bleibt morgen zu Hause?“ aus den Arbeitskalendern (nur frei/belegt), Zähler für Kinderkrankentage (W2-17).
- **Ferienbetreuungsplan** je Kind und Tag mit Lücken-Warnung 7 Tage vorher und Anfrage-Link an Oma/Jule (W1-09).

### P8 · Zeiten für Schule, Ferien, Feiertage ★★★

- **Zeitprofile** Schule/Ferien/Krank für Aufsteh-Ampel, Schlafenszeit, Routinen und Nachtruhe, automatisch umgeschaltet; einmalige Ausnahme per Sprache mit Eltern-Daumen; Eingewöhnung zum Ferienende (W1-01, W2-04).
- **Schulstart-Assistent** 3 Tage vor Ferienende: Checkliste als Kinderaufgaben (W1-19, W2-05).
- **Müll**: feste Rhythmen nach Feiertagen verschieben, Sondersammlung Weihnachtsbaum mit Aufgabe „Baum abschmücken“ (W1-02, W1-03).
- **Losgehzeit aus der ersten Untis-Stunde** plus Wetterpuffer; Mitbringliste schon am Vorabend und an Untis-Fächer gekoppelt („Sport fällt aus → kein Turnbeutel“) (W2-06, W2-07).
- **Hinweis vor jedem Termin** 30–45 Min. vorher mit Mitbringliste, auch für Erwachsene und beim Vorbeigehen; Bringen/Abholen je Termin, nicht nur Schule (W2-24, W4-20).
- **DWD-Unwetter- und Glättewarnungen** als Fokus-Karte, Pendler-Hinweis, Räumpflicht als Aufgabe (W1-14, W2-08).
- Pendelverbindung je Elternteil mit Ausfall-Push; Busankunft gegen Schulbeginn rechnen (W1-15, W2-09).
- Sondertage mit Endzeit aus dem Elternbrief direkt in den Abholplan (W4-12).

### P9 · Einkauf, Picnic und Geld ★★★

- **Picnic-Korb lesen**: Inhalt, Summe, Lücke zum Mindestbestellwert, keine Doppelten; Bestellschluss-Erinnerung am Vorabend (W3-03, W3-04).
- **Lieferabgleich**: Geliefertes abhaken (mit Preis), in den Vorrat einräumen, Fehlendes zurück auf die Liste; **Ersatzartikel gegen Allergien prüfen** (W3-01, W3-02).
- **Haushaltsbudget** ohne Bankanbindung aus Käufen, Picnic-Summen und Sprache („Rewe 34,20“), nur für Eltern (W3-08).
- **Rechnungen** wie Elternbriefe scannen: Betrag, Fälligkeit, „bezahlt“ per Eltern-Daumen, Folgefrist Versicherung (W3-09).
- Kinderwünsche auf der Liste als „Wunsch von Ben“, beim Picnic-Füllen gesondert bestätigen (W4-19).
- **Reste und Angebrochenes** mit geschätzter Haltbarkeit, per Sprache/Foto, im Essensplan vorschlagen; Grundvorrat mit Füllstand ohne MHD; Dauerartikel mit Bestand, Gäste ziehen Nachkauf vor; Feiertagskäufe als Ausreißer (W1-07, W1-08, W3-15, W3-16, W3-17).
- Einräum-Modus: Strichcodes fortlaufend scannen (W2-29).
- Geräte-Akte: Modell, Garantie als Frist, Beleg, Kundendienst, Fehlercodes erklären (W3-10).

### P10 · Küche ★★

- **Mehrere benannte Timer** bis 4 Stunden, „wie lange noch Kuchen?“ (W3-12).
- **Kochassistent** per Sprache und Wischen: weiter/zurück, Mengen abfragen, umrechnen, Timer je Schritt vorschlagen (W2-30, W3-13).
- Kinder-Kochmodus: Schritte mit Ofen oder Messer brauchen den Daumen eines Erwachsenen (W3-14).
- Esser je Mahlzeit aus Kalender, Abwesenheiten und Gästen → Portionen und Mengen (W3-24).
- Essen per Daumen bewerten, Vorlieben je Person, Geburtstagskind wünscht sich das Essen; Essensplan-Vorschlag im Dialog ändern (W3-23, W3-25).

### P11 · Feste und Anlässe ★★

- **Fest-Planer**: Gäste, Zusagen, Allergien, Abholer, Fahrdienste, Mitgebsel, eigene Einkaufsliste, Ablauf; Gastdaten danach löschen (W3-18).
- Geburtstagsszene am Tablet (Ständchen, „so warst du mit 9“, Glückwünsche) (W3-27).
- Wunsch „bekommen ✓ von …“ (auch von Nicht-Mitgliedern), **Danke-Liste** als Kinderaufgabe, Geschenk-Historie (W1-04, W3-28).
- Ausflugs-Assistent: Wetter am Zielort, Packlisten-Vorlagen, Notizen fürs nächste Mal (W1-13).
- Gutscheine (Kino von Oma) mit Ablaufdatum (W1-26).

### P12 · Kinder: Motivation, Fairness, Mitbestimmung ★★★

- **Nachweis-Stufen** je Aufgabe (keine / Foto vorher-nachher / Eltern-Daumen), Stichproben, Teilpunkte mit Begründung (W4-03).
- **Belohnungs-Grenzen** je Tag/Woche, Zeitfenster, Sperrzeiten vor dem Schlafen, Gutscheine im Babysitter-Modus sichtbar (W4-05, W2-27).
- **Fairness**: Altersfaktor oder persönliche Wochenziele; Punkte nur für die erkannte Person zeigen (W4-08, W3-29).
- Motivationstrend an die Eltern, Zwischen-Abzeichen, Serien-Joker (W4-09).
- **Vorschlags-Postfach**: Kinder schlagen Gewohnheiten, Aufgaben, Belohnungen, Abstimmungen und Punkte vor; Eltern bestätigen per Daumen; „Das entscheidet Mama, ich frag sie“ (W1-26, W4-17, W4-28).
- Vorlese-Modus für Nichtleser bei Erkennung (W4-07); Sparziel mit Balken (W4-18); Lob fürs Warten an der Ampel (W4-24); Familien-Glas mit Folgeaktion (W4-25).
- Kinder-Sprachruhe ab Bettzeit, eine Geschichte pro Abend (W4-15).
- _Zur Entscheidung:_ **Medienzeit-Konto** (W4-06) ist in der SPEC bisher bewusst ausgeschlossen, wurde aber von den Eltern in der Simulation am häufigsten vermisst.

### P13 · Lernen, Schule, Kinderschutz ★★

- **Übungsmodus**: Lernwörter per Kamera, Diktat, Einmaleins-Runden, Blatt in die Kamera → Korrektur; Hausaufgabenhilfe „erklären statt vorsagen“ (W4-10).
- Hausaufgaben und Klassenarbeiten aus dem Wochenplan-Foto, Countdown mit Lernplan (W4-11).
- „Hör mir zu“: Lesen üben mit der Buchseite (W4-29; als Lesehilfe, nicht als Tracker).
- Projekt **Schulwechsel**: Schulweg, Fristen, Tage der offenen Tür, Notizen auch vom Kind (W4-13).
- Elternbrief per Tablet-Kamera; neue Typen „Ausweichtermin“ und „Geld mitgeben“; Unterschreib-Erinnerung am Vorabend; Zusammenfassungen bis Schuljahresende durchsuchbar (W1-20, W2-25).
- Optionaler Rückblick für Eltern „Themen, die Ben beschäftigen“, für das Kind sichtbar, standardmäßig aus (W2-28, W4-16).

### P14 · Rücksicht: Ruhe, Nacht, Barrierefreiheit, Geräte ★★

- **Leise-/Call-Modus**: nur Bildschirm, per Handy, Sprache, offene Hand oder automatisch aus dem Arbeitskalender; Kinder schicken dann Push statt zu rufen; Krank-Modus leiser (W1-10, W2-19, W4-30).
- **Meldungs-Budget** und Bündelung je Person und Tageszeit; keine Erinnerung für Feiertage (W1-25).
- Nachtlicht-Modus; Ruf „Mama?“ oder offene Hand 3 s → stille Push an ein Elternteil (GF-32).
- **Barrierefreiheitsprofil** je Person: Schrift ×2, Sprechtempo 0,8, lauter, Untertitel, langsamere Wiederholung (GF-27).
- Familien-Wörterbuch für Dialekt, lernt aus Korrekturen (GF-28); Hilfe bei Gegenlicht und Dunkelheit (GF-08).
- **Geräteprofile** für ein zweites Tablet (Raum, Bereiche, Personen, Nachtruhe, Kamera/Mikro); „ersetzt Tablet X“ (GF-22, GF-23).
- Lokale Ausweichadresse, wenn das Internet weg ist (GF-17); „Handy verloren“: Sitzungen und Push einzeln beenden, auch durch den Partner (GF-24).

## Vorgeschlagene Reihenfolge

1. **Lücken schließen** (Tabelle oben): klein, sofort.
2. **P1 Familienwissen + P3 Vertrauen**: macht alle Sprachantworten belastbar und ist Voraussetzung für Bedienen ohne Anfassen.
3. **P4 Anwesenheit + P5 Gesten + P6 Rollen**: Kern des neuen Bedienkonzepts.
4. **P2 Sprachbefehle + P7 Abwesenheit + P8 Zeitprofile**: größter Alltagsnutzen.
5. **P9 Einkauf/Geld, P12 Kinder**, danach P10, P11, P13, P14.

## Alle Befunde

Die vollständigen Listen mit Tag, Befund, Vorschlag und Codeverweis stehen am Ende jedes Tagebuchs bzw. in der Antwort der jeweiligen Simulation; die Kurzfassung:

### Befunde Woche 1 (Neujahr, Ferienende)

Annahme (ungeprüft): Weihnachtsferien Hessen 23.12.–12.01., erster Schultag Mi 13.1.
Code: ask ohne Familiendaten; keine Sprach-Absichten für Vorrat, Abfahrten, Medizin, Pakete, Briefe, Termin anlegen, Abstimmungen; waste_rules ohne Feiertagsverschiebung; Ampel/Schlafenszeit nur je Wochentag; Rotation ignoriert Abwesenheit; Google-Fehler nur in App-Einstellungen; Gesten aus.

- W1-01 hoch | Ferien-/Feiertagsprofil für Aufstehen, Schlafen, Routinen, Nachtruhe; einmalige Ausnahme per Sprache mit Eltern-Daumen; Eingewöhnung zum Ferienende | nein
- W1-02 hoch | Feste Müll-Rhythmen nach Feiertagen verschieben, Hinweis | teilweise
- W1-03 mittel | Abfuhrtyp Weihnachtsbaum/Sondersammlung + Aufgabe „Baum abschmücken“ | nein
- W1-04 hoch | Wunsch „bekommen ✓ von …“ (auch Nicht-Mitglieder), Danke-Aufgaben mit Punkten, Geschenk-Historie | nein
- W1-05 hoch | Ferienende/erster Schultag als Countdown; „Ist morgen Ferien/Feiertag?“; bei Unsicherheit „weiß ich nicht“ | teilweise
- W1-06 hoch | Abfrage über ganzen Familienbestand: KI liest Familiendaten nach Sprecherrechten, Antwort mit Quelle | nein
- W1-07 hoch | Reste/angebrochen mit geschätzter Haltbarkeit, Erfassung per Sprache/Foto, Resteessen-Hinweis | teilweise
- W1-08 mittel | Feiertagskäufe als Ausreißer im Kaufrhythmus; Auffüllen-Vorschlag; Picnic per Sprache | teilweise
- W1-09 hoch | Ferienbetreuungsplan je Kind/Tag, Lücken-Warnung 7 Tage vorher, Anfrage-Link an Oma/Jule | nein
- W1-10 hoch | Status „im Call bis 10:00“ (Sprache/Geste/Arbeitskalender): Tablet leise, Kinder schicken Push statt rufen; „Ruhe“ aus der Ferne | nein
- W1-11 hoch | Datenaktualität je Quelle in Antworten, Statuspunkt, Push „neu verbinden“ | teilweise
- W1-12 hoch | Termin per Sprache anlegen mit Rückfrage; Kinder nur Wünsche; Konfliktvorschlag | nein
- W1-13 mittel | Ausflugs-Assistent: Wetter am Zielort, Packlisten-Vorlagen, Notizen, Abfahrtserinnerung | teilweise
- W1-14 hoch | DWD-Unwetter/Glätte als Fokus-Karte, Pendler-Hinweis, Räumpflicht-Aufgabe | teilweise
- W1-15 mittel | Pendelverbindung je Elternteil mit Ausfall-Push; Sprach-Absicht Abfahrten | teilweise
- W1-16 hoch | Gästemodus: nur Unbekannte → neutrale Ansicht; „Wir haben Besuch“/offene Hand 2 s → Kamera+Mikro 1 h aus; „Was speicherst du?“ | teilweise
- W1-17 hoch | Bedarfsmedizin: Mindestabstand, Tageshöchstmenge mit Warnung; Fieber-Log per Sprache mit Kurve; „Wann zuletzt?“; Beipackzettel vor Kamera | teilweise
- W1-18 hoch | Krank-Kaskade: Betreuungslücke, Betreuer informieren, Termine absagen, Kinderkrankentag, Krankmeldung Schule | teilweise
- W1-19 hoch | Schulstart-Assistent 3 Tage vorher: Checkliste als Kinderaufgaben | nein
- W1-20 mittel | Brief-Zusammenfassungen bis Schuljahresende, per Sprache durchsuchbar, offene Vorschläge erneut vorlegen | teilweise
- W1-21 mittel | Rotation/Wer-ist-dran überspringen Abwesende; Aufgaben pausieren ohne Welken | nein
- W1-22 hoch | Geste nur mit Blick + ≥1 s ruhig; Ring-Countdown bei Bestätigung; Kinder-Einkaufswünsche als Vorschlag | nein
- W1-23 hoch | Mehrpersonen-Regel: nur gemeinsame erlaubte Schnittmenge; Am-Tisch-Modus mit Hysterese | nein
- W1-24 mittel | Gastprofile mit Babysitter-Rechten, automatisch laut Betreuungsplan; Handy-Link für Sprachnachricht/Foto | teilweise
- W1-25 hoch | Meldungs-Budget und Bündelung je Person; keine Erinnerung für Feiertage; Daumen runter = weniger; Tagesrückblick; Wochenbriefing | teilweise
- W1-26 mittel | Kinder beantragen Punkte/Wünsche/Gutscheine, Eltern bestätigen; Gutscheine mit Ablauf | nein

### Befunde Woche 2 (Schulstart, Ben krank)

Annahme (ungeprüft): Ferien bis Di 12.1., erster Schultag Mi 13.1.
Gut lief: Lücken-Warnung am Vorabend mit Übernahme per Push, Ausfall per Sprache, Essensvorschläge mit Daumen, Babysitter-Startseite, Abfahrtsmonitor, Wer-ist-dran, kindgerechte Antworten auf schwere Fragen.

- W2-01 hoch | Wissens-Kontext für KI aus allen Familiendaten nach Rolle; Agenda fasst alles zusammen | teilweise
- W2-02 hoch | Sprachbefehle school, departures, escort (+ „kann nicht abholen“), deadlines, meds | nein
- W2-03 hoch | event.add per Sprache; Babysitter-Abend-Paket (Termin + Modus + Schlafenszeiten) | nein
- W2-04 hoch | Ampel/Routine-Zeiten für Schule/Ferien/Krankheit, automatisch umgeschaltet | nein
- W2-05 hoch | Ferienende-Check am letzten Ferien-Sonntag, abhakbar | nein
- W2-06 hoch | Mitbringliste am Vorabend; Regeln an Untis-Fächer koppeln; Ranzen nach Stundenplan | teilweise
- W2-07 hoch | Losgehzeit aus erster Untis-Stunde + Wetterpuffer | nein
- W2-08 mittel | DWD-Warnungen Fokus-Karte + Push; Streu-Erinnerung | nein
- W2-09 mittel | Busankunft gegen Schulbeginn, „Mama fährt?“ per Daumen; proaktiv | teilweise
- W2-10 hoch | Ausfall → Push „Abholen entfällt“ an Eingeteilten; „Wen informieren?“ (Hort, Trainer) | nein
- W2-11 hoch | Krankmeldung/Entschuldigung an Schule als Entwurf; Kontakte je Kind | nein
- W2-12 hoch | Ausfall → betroffene Termine absagen, Absagetext, Karten ausblenden | nein
- W2-13 mittel | Ausfall für einzelne Termine mit Nachricht + Nachholtermin | nein
- W2-14 hoch | Bedarfsmedizin Abstand/Höchstmenge, Warnung; nachts Flüster-Antwort nur Bildschirm | teilweise
- W2-15 hoch | BUG: Medizin am Tablet ohne Anmeldung abhakbar (kiosk health give) → nur Erwachsene/Gäste | Lücke bestätigt
- W2-16 hoch | Fieber-/Symptom-Protokoll per Sprache, Verlauf für Arzt, bedingte Wiedervorstellung | nein
- W2-17 mittel | Frei/Belegt aus Arbeitskalendern, Aufteilungsvorschlag; Kinderkrankentage-Zähler | nein
- W2-18 hoch | Ausfälle frieren Garten/Pflichten ein, Rotation springt, Einspringer-Bonus | nein
- W2-19 hoch | Zustand „Leise“ (nur Bildschirm) per Handy/Sprache/offene Hand; Krank-Modus leiser | nein
- W2-20 hoch | Hand mit Gesicht + offener Frage verknüpfen; bei mehreren Personen Sprache statt Daumen | nein
- W2-21 hoch | Ab 2 Personen Familienansicht mit Spalten; eigene Ansicht nur <1 m oder Finger | nein
- W2-22 hoch | Gast-Rolle zeitlich begrenzt (Oma, Jule): lesen, Medizin/Routine abhaken, einkaufen, Bringen, Push per Gast-Link | nein
- W2-23 hoch | Sichtbare Kamera-Anzeige; Erkennung im Babysitter-Modus nur mit Einwilligung; Sensibles nur bei Berechtigten | teilweise
- W2-24 hoch | Bringen/Abholen je Termin; Hinweis 30–45 Min vorher mit Mitbringliste, auch für Erwachsene | teilweise
- W2-25 hoch | Elternbrief-Scan an Tablet-Kamera; Typen Ausweichtermin, Geld; Unterschreib-Erinnerung; Klasse aus Untis | teilweise
- W2-26 mittel | Wochenbriefing gesprochen ~30 s + Wochenband | nein
- W2-27 mittel | Jede Fokus-Karte als Daumen-Frage; Belohnungs-Sperrzeiten | nein
- W2-28 mittel | Optional sensible Kinderfragen an Eltern melden (für Kind sichtbar, Standard aus) | teilweise
- W2-29 niedrig | Einräum-Modus: Strichcodes fortlaufend per Sprache scannen | teilweise
- W2-30 mittel | Kochmodus mit Sprache, Mengen, Timer je Schritt | teilweise

### Befunde Woche 3 (Haushalt, Geld, Geburtstag)

Kernlücken: `ask` (fun.ts askPrompt) bekommt keine Familiendaten; nur ein Timer, max 60 Min; Picnic: Korb füllen, aber nicht lesen; Lieferfenster ja, Inhalt nein; keine Preise in shopping_purchases.

- W3-01 hoch | Picnic-Ersatzartikel gegen Allergien von Familie+Gästen prüfen (Open Food Facts), Warnung Tablet+Push | nein
- W3-02 hoch | Lieferabgleich: Geliefertes abhaken mit Preis, in Vorrat einräumen, Fehlendes zurück/Rewe, ein Daumen | nein
- W3-03 hoch | Picnic-Korb lesen: Inhalt, Summe, Mindestbestellwert-Lücke + Nachkauf-Vorschlag, keine Doppelten | nein
- W3-04 hoch | Bestellschluss-Erinnerung am Vorabend mit fehlenden Listenartikeln „Dazulegen?“ | nein
- W3-05 mittel | Sprach-Absicht picnic.fill mit Zusammenfassung + Daumen | teilweise
- W3-06 hoch | Fragen zu Vorrat/Liste/Lieferung aus eigenen Daten (stock.ask bzw. Fakten an ask) | nein
- W3-07 mittel | Preisfrage per Sprache, Liste nach Markt aufteilen mit Ersparnis | teilweise
- W3-08 hoch | Haushaltsbudget ohne Bank: Ausgaben aus Käufen, Picnic-Summen, Sprache „Rewe 34,20“; Monatsziel, Hochrechnung; nur Eltern | nein
- W3-09 hoch | Rechnungsscanner + Sprache → Frist 💶, bezahlt per Daumen (Eltern), Folgefrist Versicherung; IBAN nie öffentlich | teilweise
- W3-10 mittel | Geräte-Akte: Modell, Garantie als Frist, Beleg, Kundendienst, Fehlercode-Erklärung | nein
- W3-11 hoch | Termin per Sprache anlegen; Handwerker-Termin mit Zeitfenster, wer muss da sein, Checkliste, Rechnung erwartet | nein
- W3-12 hoch | Mehrere benannte Timer bis 4 h, „wie lange noch Kuchen?“ | teilweise
- W3-13 hoch | Kochassistent per Sprache/Geste: weiter/zurück, Mengen abfragen, umrechnen, Timer vorschlagen | teilweise
- W3-14 mittel | Kinder-Kochmodus: Gefahrenschritte brauchen Daumen eines Erwachsenen | nein
- W3-15 mittel | Rezept gegen Vorrat prüfen; Grundvorrat mit Füllstand ohne MHD | teilweise
- W3-16 mittel | Reste-Fach per Sprache, 2–3 Tage, im Essensplan vorschlagen | nein
- W3-17 mittel | Dauerartikel mit Bestand; Gäste im Kalender ziehen Nachkauf vor | teilweise
- W3-18 hoch | Fest-Planer: Gäste, Zusagen, Allergien, Abholer, Fahrdienst, Mitgebsel, eigene Liste, Ablauf; Gastdaten danach löschen | nein
- W3-19 hoch | Party-/Gästemodus mit Endzeit: Kamera aus, keine Personendaten, nur Uhr/Timer/Ablauf/Witze | nein
- W3-20 hoch | Gast-Profil mit Ablauf (Oma, Jule): Einkauf, Timer, Essen, Sprachnachricht; Biometrie danach löschen | nein
- W3-21 hoch | Anwesenheitsbewusster Geheimnisschutz: Geschenke/Pakete nicht laut, wenn Beschenkte da; Paket als Geschenk markieren | teilweise
- W3-22 hoch | Geste nur von angesprochener Person; Daumen ohne Frage = Rückmeldung zum Gezeigten | nein
- W3-23 mittel | Essensplan-Vorschlag im Dialog ändern | teilweise
- W3-24 mittel | Esser je Mahlzeit aus Kalender/Abwesenheit/Gästen → Portionen, Mengen | nein
- W3-25 mittel | Essen per Daumen bewerten, Vorlieben je Person, Geburtstagskind wählt Essen | nein
- W3-26 mittel | Wochenbriefing (Termine, Bestellschluss, Fristen, Geburtstage, Handwerker, Geschenke) | teilweise
- W3-27 mittel | Geburtstagsszene: Ständchen, „so warst du mit 9“, Glückwünsche, Bonus, Gruppenfoto | teilweise
- W3-28 niedrig | Danke-Liste nach Geschenken, Wunschzettel aufräumen | nein
- W3-29 niedrig | Punkte anderer nur für Eltern ansagen | nein

### Befunde Woche 4 (Sicht der Kinder)

Annahmen: Zeugnisausgabe Hessen schulindividuell, angenommen Fr 29.1.; Anmeldung weiterführende Schule angenommen 5.3. Quellen: [kultus.hessen.de – Übergang 4→5](https://kultus.hessen.de/Schulsystem/Grundschule/Uebergang-von-4-nach-5), [profiling-institut.de – Zeugnistermine 2027](https://www.profiling-institut.de/zeugnistermine/)

- W4-01 hoch | LÜCKE: Abendroutine ohne Anmeldung/Zeitfenster abhakbar (5 Schritte in 4 s = 10 ⭐, auch für Geschwister) → nur erkannte Person/Eltern, nur im Fenster | teilweise (kiosk/evening/+server.ts)
- W4-02 hoch | LÜCKE: Wer-ist-dran ohne Anmeldung weitertippen → weiter nur nach „erledigt“/Eltern, Tausch mit Daumen des anderen, Verlauf, Glücksrad | teilweise
- W4-03 hoch | Nachweis-Stufen je Aufgabe (Foto vorher/nachher, Eltern-Daumen), Stichprobe, Teilpunkte, Begründung | nein
- W4-04 hoch | Lebenderkennung per Geste, Gesicht+Stimme für Punkte, „Bist du Ben?“, Anmeldeprotokoll | teilweise (liveness/antispoof aus)
- W4-05 hoch | Belohnungs-Grenzen je Tag/Woche, Zeitfenster, Freigabe; Gutscheine im Babysitter-Modus sichtbar | nein
- W4-06 hoch | Medienzeit-Konto in Minuten, Wochenkontingent, Sanduhr, Regeln als KI-Wissen | nein (SPEC: Bildschirmzeit bewusst ausgeschlossen)
- W4-07 hoch | Vorlese-Modus für Nichtleser bei Erkennung, „Was kommt jetzt?“, Bild je Abstimmungsantwort | teilweise
- W4-08 hoch | Fairness: Altersfaktor/persönliche Wochenziele, Punkte nur für erkannte Person, Bestleistung statt Vergleich | nein
- W4-09 hoch | Motivationstrend an Eltern, Wochen-Aufgaben, Zwischen-Abzeichen, Serien-Joker | teilweise
- W4-10 hoch | Übungsmodus: Lernwörter per Kamera, Diktat, Korrektur, Quiz-Runden, „erklären statt vorsagen“ | nein
- W4-11 hoch | Hausaufgaben/Klassenarbeiten aus Wochenplan-Foto, Countdown mit Lernplan, Kind schlägt Termin vor | nein
- W4-12 mittel | Sondertage mit Endzeit aus Brief-Scan → Abholplan, Lücken-Warnung, Zeugnis-Bonus | teilweise
- W4-13 mittel | Projekt Schulwechsel: Schulweg, Sprachnotizen auch vom Kind, Fristen, Tage der offenen Tür, Checkliste | teilweise
- W4-14 mittel | „Nachricht an X“ per Sprache, Senden per Daumen, Ankündigung bei Erkennung, Oma als Empfängerin | teilweise
- W4-15 mittel | Kinder-Sprachruhe ab Bettzeit, eine Geschichte pro Abend, Push an Eltern | nein
- W4-16 hoch | Rückblick für Eltern „Themen, die Ben beschäftigen“, Altersprofile | teilweise
- W4-17 mittel | Kinder schlagen Abstimmungen vor, Abstimmen per Fingerzahl, Bild je Option, Wetter-/Kalendercheck | teilweise
- W4-18 mittel | Wunsch per Sprache/Prospekt-Foto, Sparziel mit Balken | teilweise
- W4-19 mittel | Kinder-Einträge auf Einkaufsliste als „Wunsch von Ben“, beim Picnic-Füllen gesondert bestätigen | teilweise
- W4-20 hoch | Hinweis je Person bei Erkennung: nächster Termin + Mitbringliste, mit Meldungsschutz | teilweise
- W4-21 hoch | Geteilte Ansicht links/rechts, Sprecher über Gesicht+Richtung, „Für wen?“ | nein
- W4-22 hoch | Gesten nur von angesprochener Person, Kinder nur Eigenes, Spielen erkennen → Pause | nein
- W4-23 hoch | Abwesenheiten in Garten, Aufgaben, Wer-ist-dran | nein
- W4-24 mittel | ⭐ fürs Warten bis Ampel grün, leise Ansage, Hörspiel | teilweise
- W4-25 mittel | Glas voll → Termin/Essen/Einkauf vorschlagen, nächstes Ziel abstimmen | teilweise
- W4-26 mittel | Sonntagsrunde: Erfolge je Kind, Held der Woche, Ausblick | nein
- W4-27 mittel | Familien-Quiz, „Wer bin ich?“, gespeicherte Geschichten-Serien | teilweise
- W4-28 mittel | Vorschlags-Postfach der Kinder (Gewohnheit, Aufgabe, Belohnung), Eltern bestätigen | nein
- W4-29 mittel | „Hör mir zu“: Vorlesen üben mit Buchseite per Kamera | nein (SPEC: Lese-Tracker ausgeschlossen; das wäre Lesehilfe)
- W4-30 niedrig | Leise-Modus aus Kalender | nein

### Befunde Grenzfälle (ganzer Januar)

Querschnitt: keine Erkennungssicherheit, Quelle oder Datenstand in Antworten; kaum Rückgängig; Privatsphäre muss alle Anwesenden berücksichtigen; Betriebsfehler nur auf Einstellungsseiten; Rollen parent/child reichen nicht.

- GF-01 hoch | Gesten nur bei Blick zum Tablet, 0,5–2,5 m, ≥0,7 s gehalten (Winken ≠ Stopp) | nein
- GF-02 hoch | Fremden-Sicht: unbekanntes Gesicht oder „Wir haben Besuch“ blendet Gesundheit, Geld, private Termine, Nachrichten aus | nein (Gesundheit ohne Anmeldung auf Start)
- GF-03 hoch | Aufmerksamkeitsprüfung (frontal, Hand nicht am Ohr), sichtbarer 8-s-Countdown bei Rückfragen | nein
- GF-04 hoch | „Zurück!“/Wischen links nimmt letzte 10 Min zurück | teilweise (nur Punkte, Wer-ist-dran)
- GF-05 hoch | Rolle Großeltern/Gast mit eigenen Merkmalen; „unbekannt“ unter Schwelle | nein (memberRole parent/child)
- GF-06 hoch | Änderungs-Echo: stille Push an Eltern mit Person, Sicherheit, Rückgängig-Knopf | nein
- GF-07 hoch | Sprecher aus Stimme bestimmen statt nächstes Gesicht; geteilte Nahansicht; „Das war Ben“ bucht um | teilweise (speaker.ts)
- GF-08 mittel | Belichtung prüfen, Display als Aufhellung, dann Name sagen, dann PIN | nein
- GF-09 hoch | Präsenz-Tor gegen TV; Schreiben nur mit Familienstimme | teilweise
- GF-10 hoch | Babysitter-Assistent antwortet aus Familiendaten (Bettzeit, Allergien, Nummern) mit Quelle, nie allgemein zu Gesundheit | teilweise
- GF-11 mittel | Gastzugang per QR mit Zeitfenster, Stimme anlernen, Protokoll | nein
- GF-12 hoch | Kalender-Papierkorb 30 Tage (auch Google), Rückfrage vor Löschen mit Titel/Uhrzeit | nein
- GF-13 hoch | Jede Antwort nennt Datenstand („seit Freitag nicht abgeglichen“) | nein
- GF-14 hoch | Verbindungswächter: Push an Betroffene mit „neu verbinden“, Statuspunkt am Tablet | teilweise
- GF-15 hoch | Jeder Hinweis mit Quelle (Regel, Autor, Datum); Widersprüche melden | nein
- GF-16 hoch | Belegte Familien-Antworten: Daten nur wörtlich aus Datensätzen, sonst „finde nichts“ | nein
- GF-17 hoch | Lokale https-Ausweichadresse; Uhr, Timer, Tagestermine, Aktivierungswort offline | teilweise
- GF-18 mittel | Bericht nach Ausfall; Timer serverseitig mit Endzeit | teilweise
- GF-19 hoch | Tablet-Selbsttest nach Start; Push bei Stille >20 min, Akku <20 %; Fully-Neustart aus App | teilweise
- GF-20 hoch | Kinder-Privatsphäre ab ~10: private Termine/Nachrichten, abspielen nur nach Erkennung | nein (voiceForDevice ohne Empfängerprüfung)
- GF-21 hoch | „Geheim vor …“ für Termin, Countdown, Artikel, Notiz; nie im KI-Kontext; nur wenn nur Berechtigte da | teilweise
- GF-22 hoch | Geräteprofile: Raum, Bereiche, Personen, Nachtruhe, Kamera/Mikro/Begrüßung, Flüstermodus | nein
- GF-23 mittel | „Ersetzt Tablet X“: Profil übernehmen, altes widerrufen, Fully-Einstellungen per QR | teilweise
- GF-24 hoch | „Handy verloren“: Sitzungen/Push einzeln beenden, auch durch Partner | teilweise
- GF-25 mittel | Geste nur von gefragter Person; Party-Modus; Grenzen für Unbekannte | nein
- GF-26 mittel | Bild-Rückfragen für Nichtleser, „Hand ans Ohr“ = nochmal, Nein von Kleinen → Nachfrage | teilweise
- GF-27 hoch | Barrierefreiheitsprofil je Person: Schrift ×2, Tempo 0,8, lauter, Untertitel | nein (tts speed fest)
- GF-28 mittel | Familien-Wörterbuch lernt aus Korrekturen je Sprecher → Whisper-Prompt | teilweise
- GF-29 hoch | Konfliktwächter für Termine mit Vorschlag; Termine anderer Erwachsener als Anfrage; Termin per Sprache | nein
- GF-30 hoch | Änderungsprotokoll: Person, Sicherheit, Kanal, vorher/nachher, je Zeile rückgängig | nein
- GF-31 mittel | Picnic-Login-Push vor Bestelltag; Warenkorb per Sprache mit Eltern-Daumen | teilweise
- GF-32 mittel | Nachtlicht-Modus leise; Ruf „Mama“/3 s offene Hand → stille Push an Elternteil | teilweise
- GF-33 hoch | Speicher-/Backup-Wächter, externes verschlüsseltes Backup mit Wiederherstellungstest, Export je Familie | teilweise
- GF-34 hoch | Lebenderkennung an; Elternaktionen nie mit Gesicht allein (Stimme + Gesicht) | nein (liveness: false)
