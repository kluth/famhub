# Simulation: ein Jahr Familienleben mit dem Tablet

Zwölf Simulationen haben das Jahr 2027 mit der Demo-Familie Berger (Bad Homburg, Hessen; Mama, Papa, Lina 9→10, Ben 6, Oma, Babysitterin Jule) durchgespielt: der Januar Tag für Tag in fünf Teilen, Februar bis Dezember in Zwei-Monats-Blöcken mit je 22–24 Tagen, dazu ein Längsschnitt über das ganze Jahr. Grundlage war der Stand der App laut [SPEC.md](../SPEC.md) und das neue Bedienkonzept „ohne Anfassen“ (Abstand, Erkennen, Sprache, Gesten). Jeder Befund wurde im Code geprüft, bevor er als fehlend galt.

| Teil       | Zeitraum     | Schwerpunkt                                                                           | Tagebuch                                 |
| ---------- | ------------ | ------------------------------------------------------------------------------------- | ---------------------------------------- |
| Woche 1    | 1.–7.1.      | Neujahr, Ferienende, Müll nach Feiertag, Glätte, Geschenke-Nachlese                   | [woche-1.md](2027-01/woche-1.md)         |
| Woche 2    | 8.–14.1.     | Schulstart, Morgenhektik, Bringen/Abholen, Ben krank                                  | [woche-2.md](2027-01/woche-2.md)         |
| Woche 3    | 15.–21.1.    | Essen, Vorrat, Picnic, Geld, Linas 10. Geburtstag, Oma zu Besuch                      | [woche-3.md](2027-01/woche-3.md)         |
| Woche 4    | 22.–31.1.    | Sicht der Kinder: Punkte, Tricks, Fairness, Zeugnis, Schulwahl                        | [woche-4.md](2027-01/woche-4.md)         |
| Grenzfälle | ganzer Monat | Mehrere Personen, Lärm, Gesten aus Versehen, Ausfälle, Privatsphäre, Barrierefreiheit | [grenzfaelle.md](2027-01/grenzfaelle.md) |
| Feb/März   | 1.2.–31.3.   | Halbjahr, Fasching, Grippewelle, Mamas Dienstreise, Schulanmeldung, Zeitumstellung    | [2027-02-03.md](2027/2027-02-03.md)      |
| April/Mai  | 1.4.–31.5.   | Oma-Ostern, Nordsee über Himmelfahrt, Garten, Pollen, Muttertag-Geheimnis, Zahnfee    | [2027-04-05.md](2027/2027-04-05.md)      |
| Juni/Juli  | 1.6.–31.7.   | Hitze, Abschied Grundschule, Ferienspiele, Oma-Woche, Italien-Urlaub mit leerem Haus  | [2027-06-07.md](2027/2027-06-07.md)      |
| Aug/Sept   | 1.8.–30.9.   | Schuljahreswechsel, Lina am Gymnasium, Klassenchats, Papa im Schichtdienst            | [2027-08-09.md](2027/2027-08-09.md)      |
| Okt/Nov    | 1.10.–30.11. | Herbstferien, Läuse, Omas Arzttermine, Halloween, St. Martin, Advent-Vorbereitung     | [2027-10-11.md](2027/2027-10-11.md)      |
| Dezember   | 1.–31.12.    | Christkind-Geheimnis, Geschenke, Festessen für 9, Übernachtungen, Silvester           | [2027-12.md](2027/2027-12.md)            |
| Jahr       | 1.1.–31.12.  | Kinder werden älter, Daten wachsen, Begeisterung lässt nach, Betrieb über 12 Monate   | [2027-jahr.md](2027/2027-jahr.md)        |

Insgesamt **321 Befunde**: 149 aus dem Januar, 172 aus dem Rest des Jahres (davon gut 40 als Verstärkung bekannter Befunde). Die späteren Simulationen kannten die Januar-Befunde und haben nur Neues gemeldet. Ferientermine stammen aus Ferienportalen, die sich auf das Kultusministerium berufen (Sommerferien 28.6.–6.8.2027, Herbstferien 4.–16.10., Weihnachtsferien 23.12.2027–11.1.2028); Zeugnistag, Anmeldefristen, bewegliche Ferientage und Familienereignisse sind Annahmen der Simulation (Zeugnistag und Anmeldefrist legt in Hessen jede Schule selbst fest, siehe [kultus.hessen.de](https://kultus.hessen.de/Schulsystem/Grundschule/Uebergang-von-4-nach-5)).

## Was sich durch den ganzen Monat zieht

1. **Das Tablet hat die Daten, nutzt sie aber nicht beim Antworten.** Die freie Frage (`ask`, `src/lib/voice/fun.ts`) bekommt keine Familiendaten. „Haben wir noch Eier?“, „Wann zuletzt Fiebersaft?“, „Wer holt Ben?“ laufen ins Leere oder werden aus Allgemeinwissen beantwortet. Das ist die größte einzelne Lücke zum Ziel „die App weiß alles in ihrem Kosmos“.
2. **Antworten sagen nicht, woher sie kommen und wie alt sie sind.** Ein abgelaufener Google-Zugang führt zu einem selbstbewussten „heute nichts“.
3. **Ohne Anfassen braucht es ein Zurück.** Rückgängig gibt es nur bei Punkten und „Wer ist dran?“, ein Änderungsprotokoll fehlt.
4. **Privatsphäre muss alle Anwesenden berücksichtigen**, nicht nur die Person vorn: Gäste, Geschwister, Beschenkte, Handwerker.
5. **Eltern/Kind reicht als Rollenmodell nicht** für Oma, Babysitterin, Gäste und ein älter werdendes Kind.
6. **Abwesenheit und Krankheit wirken kaum**: Rotation, Garten, Termine, Abholplan und Betreuung laufen weiter, als wäre nichts.
7. **Zeiten kennen nur Wochentage**, keine Ferien, Feiertage oder Kranktage (Ampel, Schlafenszeit, Müll, Losgehzeit).
8. **Betriebsprobleme sind unsichtbar**: Verbindungsfehler stehen nur auf Einstellungsseiten, das Tablet meldet keinen Selbsttest.

## Was das ganze Jahr zeigt

Die Monate nach dem Januar bestätigen die acht Punkte oben und fügen fünf neue hinzu:

9. **Alles bleibt auf Januar-Stand.** Pläne, Regeln, Rechte, Startansicht und Gesichtserkennung haben kein „gültig ab/bis“. Halbjahr, Schuljahreswechsel, Geburtstag und Saison brechen still mehrere Bereiche gleichzeitig (Untis leer ohne Fehler, alte Losgehzeit, alte Haltestelle, Sterne für eine 11-Jährige). Drei Anlässe – Geburtstag, Schuljahr, Saison – würden das meiste abfangen (AS-01, AS-03, FM-01, JJ-12, JA-10, JA-18).
10. **Erwachsene fehlen auch.** Dienstreise, Krankheit, Schichtdienst und Urlaub der ganzen Familie lassen sich nicht abbilden, weil Abwesenheit und Begleitung nur für Kinder gehen (`escort.ts`). Gerade dann bräuchte die Familie eine Übergabe aus den vorhandenen Daten (FM-06–08, ON-02/03, JJ-04, AM-01).
11. **Geheimnisse brauchen ein eigenes Modell.** Christkind, Zahnfee, Geschenke, Muttertag, Ostereier: wer was über wen wissen darf, hängt am Kinderglauben, an den Beschenkten und an den Anwesenden – nicht nur an Eltern/Kind (AM-07/08, ON-05/06, DZ-01–04).
12. **Ältere Kinder wollen Würde und eigene Kontrolle**: eigenes Handy, eigene Termine, keine Sterne, keine Noten im Flur, Gesicht selbst löschen, kein Veräppeln vor Freunden, Rücksicht an schweren Tagen (AS-13–15, ON-16, JJ-14, JA-12/14/15).
13. **Betrieb über ein Jahr**: Tokens laufen ab, Updates scheitern nachts, der Akku bläht sich, Fotos füllen die Datenbank, nur Papa kann den Server – die Familie merkt nur „das Tablet ist blöd geworden“ (JA-17, JA-22–25).

## Sofort: Lücken im heutigen Stand (im Code bestätigt)

**Stand: alle neun geschlossen.** So sind sie gelöst:

- Abendroutine: nur das Kind selbst, Mama/Papa oder im Babysitter-Modus, und nur im Zeitfenster (Schlafenszeit ± 1 Stunde).
- Wer ist dran: weiterreichen nur, wer dran ist, oder Mama/Papa; zurücknehmen nur, wer weitergereicht hat, oder Mama/Papa.
- Medizin: abhaken nur Mama/Papa (am Tablet mit PIN) oder im Babysitter-Modus.
- Gesichtserkennung: Fälschungs- und Lebenderkennung an; ein Foto zählt nicht („Bitte selbst in die Kamera schauen“).
- Sprachnachrichten: nur Empfänger und Absender hören sie, auch der Server prüft das.
- Ohne Anmeldung steht auf der Startseite nur „Medizin um 12:00“, ohne Namen; die Gesundheitsseite zeigt erst nach Anmeldung, wer krank ist.
- Wunschzettel: Kinder sehen nicht, wer was besorgt, und nur eigene Geschenkideen; die KI verrät nie, wer Christkind oder Osterhase ist.
- Geschenk-Pakete: ein Haken „Geschenk“ beim Paket hält den Inhalt geheim, am Tablet und für die beschenkte Person.
- Google trennen: Termine, die älter sind als das Abgleichfenster, wandern in den Kalender „Familie“ statt zu verschwinden.

| Lücke                                                                                                                         | Wo                                                                                              | Folge in der Simulation                                  | Befunde             |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------- |
| Abendroutine ohne Anmeldung und ohne Zeitfenster abhakbar, auch für Geschwister                                               | `src/routes/kiosk/evening/+server.ts` → `toggleEveningStep`                                     | Ben holt sich in 4 Sekunden 10 ⭐                        | W4-01               |
| „Wer ist dran?“ ohne Anmeldung weitertippen                                                                                   | `kiosk/(dashboard)/+page.server.ts` Aktion `turn`                                               | Kinder tippen sich gegenseitig weg                       | W4-02               |
| Medizin am Tablet ohne Anmeldung abhaken, auch von Kindern                                                                    | `kiosk/(dashboard)/health/+page.server.ts` Aktion `give` (bewusst offen für Babysitter)         | Ben hakt eine Dosis ab, Papa glaubt an eine falsche Gabe | W2-15               |
| Gesichtserkennung ohne Lebend- und Fälschungserkennung                                                                        | `src/lib/face/engine.ts` (`liveness`, `antispoof` aus)                                          | Ein Handyfoto meldet das Geschwisterkind an              | GF-34, W4-04        |
| Sprachnachrichten am Tablet für alle abspielbar                                                                               | `voiceForDevice` in `src/lib/server/together.ts` ohne Empfängerprüfung                          | Ben hört Linas Nachrichten                               | GF-20               |
| Medikamente und Abwesenheiten auf der Startseite auch vor Fremden                                                             | Startseite und Gesundheit ohne Anmeldung                                                        | Sternsinger sehen „Ben: Fiebersaft“                      | GF-02, W1-16, W2-23 |
| Angemeldete Kinder sehen Geschenkideen für Geschwister und wer welchen Wunsch besorgt; die KI erklärt das Christkind sachlich | `giftIdeasFor`/`wishForViewer` in `src/lib/together.ts`, `ASK_SYSTEM` in `src/lib/voice/fun.ts` | Ben sieht „Mama besorgt das“ bei Linas Wünschen          | ON-05, DZ-01, AM-08 |
| Paketname eines Geschenks auf der Startseite und in der Push                                                                  | `parcelsToday` in `src/lib/parcels.ts`, `announce` in `src/lib/server/parcels.ts`               | „Kommt heute: Lego Feuerwehr“ vor Ben                    | DZ-04, AM-07        |
| Google trennen löscht alle vergangenen Termine (Kaskade), neu geholt werden nur 30 Tage                                       | `events.calendarId` mit `onDelete: 'cascade'` in `schema.ts`                                    | „Heute vor einem Jahr“ und Rückblick leer                | JA-01               |

## Neue Funktionen, gebündelt in Pakete

Wert: ★★★ = in mehreren Simulationen unabhängig gefunden und hoch bewertet.

### P1 · Familienwissen für Antworten ★★★

Die KI bekommt lesenden Zugriff auf alle Bereiche (Kalender, Bringen/Abholen, Abwesenheiten, Aufgaben, Punkte, Essen, Rezepte, Vorrat, Einkauf, Picnic-Lieferung, Angebote, Medizin, Untis, Fristen, Briefe, Pakete, Abfahrten, Babysitter-Hinweise), gefiltert nach den Rechten der erkannten Person.

- Antworten nennen **Quelle und Datenstand** („laut Kalender von Papa, zuletzt abgeglichen Freitag“).
- Daten, Uhrzeiten und Mengen nur wörtlich aus Datensätzen; sonst „finde ich nicht“, nie erfinden.
- Babysitter-Fragen (Bettzeit, Allergien, „darf Ben fernsehen?“) aus den Hinweisen der Eltern, nie aus Allgemeinwissen bei Gesundheit.
- „Ist morgen Schule/Feiertag?“, „Reicht das Mehl für 24 Muffins?“, „Wo ist Waschmittel am günstigsten?“
- Befunde: W1-05, W1-06, W2-01, W3-06, W3-07, W3-15, GF-10, GF-13, GF-15, GF-16

> Stand: umgesetzt (SPEC Punkt 50). Offen: Picnic-Lieferung, Untis, Abfahrten und Elternbriefe fließen noch nicht ein; „Wo ist Waschmittel am günstigsten?“ kennt nur die Angebote, die schon auf der Liste stehen.

### P2 · Fehlende Sprachbefehle ★★★

- **Termin anlegen** mit Rückfrage und Konfliktprüfung; Kinder reichen nur Wünsche ein; Termine anderer Erwachsener als Anfrage (W1-12, W2-03, W3-11, GF-29).
- Stundenplan, Abfahrten, Bringen/Abholen inkl. „Ich kann nicht abholen“, Fristen, Medizin „wann zuletzt?“ (W2-02, W1-15).
- „Sag Papa …“ als Sprachnachricht, auch an Oma (W4-14).
- „Füll den Picnic-Korb“ mit Zusammenfassung und Eltern-Daumen (W1-08, W3-05, GF-31).
- **Wochenbriefing** sonntags und auf Zuruf, gesprochen ~30 s plus Wochenband; Tagesrückblick „Was hab ich verpasst?“ (W1-25, W2-26, W3-26, W4-26).

> Stand: umgesetzt (SPEC Punkte 78 und 79): Wer holt ab, „Ich kann nicht abholen“, Stundenplan, Abfahrten, Fristen, Medizin zuletzt, „Was hab ich verpasst?“, Termin anlegen mit Rückfrage/Anfrage, „Sag Papa …“, Picnic-Korb mit Daumen und Wochenbriefing mit Band. Offen: „Sag Papa“ schickt Text, keine Aufnahme.

> _Stand:_ Sprache überall: Befehlsregister für alle Aktionen mit Nachfrage bei fehlenden Angaben, eigene und KI-Alternativwörter, Befehle in der App abschaltbar (SPEC 106).

### P3 · Vertrauen: Protokoll, Rückgängig, Wächter ★★★

- **Änderungsprotokoll**: wer (mit Erkennungssicherheit), Kanal, vorher/nachher, je Zeile rückgängig (GF-30).
- **„Zurück!“** per Sprache oder Wischen nach links für die letzten 10 Minuten (GF-04).
- **Änderungs-Echo**: stille Push an die Eltern bei Änderungen per Stimme, mit Rückgängig-Knopf (GF-06).
- **Papierkorb** für Termine (30 Tage, legt bei Google neu an), Rückfrage vor jedem Löschen mit vorgelesenem Titel (GF-12).
- **Verbindungswächter**: Google, Picnic, Untis, iCal, Wetter; Push an den Besitzer mit „neu verbinden“, Statuspunkt am Tablet (W1-11, GF-13, GF-14).
- **Tablet-Selbsttest** nach jedem Start (Kamera, Mikro, Akku), Push bei Stille oder leerem Akku, Fully-Neustart aus der App (GF-19).
- **Backup-Wächter**: Speicher, Alter des Backups, externes verschlüsseltes Backup mit Wiederherstellungstest, Export je Familie (GF-33).
- Bericht nach einem Ausfall; Timer serverseitig mit Endzeit (GF-18).

> Stand: umgesetzt (SPEC Punkt 51); Tablet-Selbsttest und Backup-Wächter schon mit P22 (SPEC Punkte 47, 48). Wischen nach links als Geste für „Zurück!“ kam mit P5 (SPEC Punkt 55). Offen: Änderungen in der App selbst (außer Termine löschen) stehen noch nicht im Protokoll.

### P4 · Wer ist im Raum? Privatsphäre nach Anwesenheit ★★★

- **Mehrere Personen**: ab zwei Erkannten Familienansicht mit Spalten oder Schnittmenge; eigene Ansicht nur bei < 1 m oder erhobenem Finger; „Am Tisch“-Modus mit Hysterese gegen Flackern (W1-23, W2-21, W4-21).
- **Sprecher aus der Stimme** statt „nächstes Gesicht“; „Das war Ben“ bucht um (GF-07).
- **Fremden-/Gästemodus**: bei unbekannten Gesichtern oder „Wir haben Besuch“ keine Namen, Medizin, Geld, Abwesenheiten, Nachrichten; offene Hand 2 s = Kamera und Mikro 1 h aus (GF-02, W1-16).
- **Party-Modus** mit Endzeit: Kamera aus, nur Uhr, Timer, Ablauf, Witze (W3-19, GF-25).
- **„Geheim vor …“** für Termine, Countdowns, Artikel, Pakete, Notizen; nie im KI-Kontext der Person; nur wenn ausschließlich Berechtigte da sind (W3-21, GF-21).
- **Privates für ältere Kinder** (ab ca. 10): private Termine und Nachrichten, abspielen nur nach Erkennung (GF-20).
- Gut sichtbare Kamera-Anzeige; „Was speicherst du?“ beantworten (W2-23, W1-16).

> Stand: umgesetzt (SPEC Punkt 54), die offene Hand für „Kamera aus“ mit P5 (Punkt 55). Offen: bei mehreren Personen zeigt das Tablet „Am Tisch: …“ und meldet nur an, wer nah dran ist – eigene Spalten je Person gibt es nicht; Sprachnachrichten sind schon seit Punkt 46 nur für Empfänger abspielbar.

### P5 · Gesten, die nicht aus Versehen auslösen ★★★

- Zählen nur mit Blick zum Tablet, in 0,5–2,5 m, Hand ≥ 0,7–1 s ruhig, Hand nicht am Ohr (GF-01, GF-03, W1-22).
- Hand wird dem Gesicht zugeordnet; nur die angesprochene Person bestätigt; Kinder bestätigen nur Eigenes (W2-20, W3-22, W4-22, GF-25).
- Sichtbarer Ring-Countdown für jede Rückfrage (8 s) (GF-03, W1-22).
- Daumen ohne offene Frage = Bewertung des Gezeigten („weniger davon“) (W3-22, W1-25).
- Bild-Rückfragen für Nichtleser, „Hand ans Ohr“ = nochmal; ein Nein von Kleinen führt zur Nachfrage (GF-26).
- Spielen mit Gesten erkennen → kurze Pause für diese Person (W4-22, W2-20).

> Stand: umgesetzt (SPEC Punkt 55). Offen: „Kinder bestätigen nur Eigenes“ ist angenähert – es zählt nur die Hand der nächsten (größten) Person; wer das ist, erkennt das Tablet nicht für jede Geste einzeln. Die Spiel-Pause gilt fürs ganze Tablet, nicht nur für die spielende Person. Daumen bewerten nur Antworten der Sprachsteuerung (Witze, Geschichten, Vorschläge), keine Fotos oder Kacheln.

### P6 · Rollen: Oma, Babysitterin, Gäste ★★★

- Rolle **Gast/Großeltern** mit Ablaufdatum: lesen, Einkauf, Timer, Medizin und Abendroutine abhaken, Bring-Aufgaben übernehmen, Sprachnachricht (W2-22, W3-20, GF-05, W1-24).
- **Gastzugang per QR** mit Zeitfenster, Stimme in 10 s anlernen, alles im Protokoll; Merkmale am Ende löschen (GF-11, W3-20).
- Erkennung mit „unbekannt“ unter der Schwelle statt Verwechslung Oma ↔ Mama (GF-05).
- Elternaktionen nie mit Gesicht allein: Stimme plus Gesicht, Lebenderkennung (GF-34, W4-04).

> Stand: umgesetzt (SPEC Punkt 53). Offen: Stimme anlernen geht für Gäste über die bestehende Einlern-Seite, nicht als eigener 10-Sekunden-Ablauf; App-Aktionen von Gästen stehen nur im Protokoll, soweit sie per Sprache passieren.

### P7 · Abwesenheit und Krankheit wirken überall ★★★

- Rotation, „Wer ist dran?“, Aufgaben und Garten überspringen bzw. frieren ein; Einspringer bekommen einen Bonus (W1-21, W2-18, W4-23).
- **Krank-Kaskade**: Push „Abholen entfällt“ an den Eingeteilten, betroffene Termine absagen (mit Absagetext), Betreuung und Hort informieren, Entwurf der Krankmeldung bzw. Entschuldigung an die Schule, Kontakte je Kind (W1-18, W2-10, W2-11, W2-12).
- Ausfall für einzelne Termine („Lina geht heute nicht zum Schwimmen“) (W2-13).
- **Medizin bei Bedarf**: Mindestabstand und Tageshöchstmenge mit Warnung; **Fieber- und Symptomprotokoll** per Sprache mit Verlauf für den Kinderarzt; nachts Flüster-Antwort nur auf dem Bildschirm (W1-17, W2-14, W2-16).
- „Wer bleibt morgen zu Hause?“ aus den Arbeitskalendern (nur frei/belegt), Zähler für Kinderkrankentage (W2-17).
- **Ferienbetreuungsplan** je Kind und Tag mit Lücken-Warnung 7 Tage vorher und Anfrage-Link an Oma/Jule (W1-09).

> Stand: Rotation, Aufgaben mit Einspringer-Bonus, ruhender Garten, Ausfall einzelner Termine (App und Sprache), Krank-Kaskade mit Krankmeldung, Kontakten je Kind, „Wer bleibt zu Hause?“ und Kinderkrankentagen umgesetzt (SPEC Punkt 56). Bedarfsmedizin mit Mindestabstand und Höchstmenge, Fieber-/Beschwerden-Protokoll per Sprache mit Verlauf für die Kinderärztin und nachts leise Antworten folgten (SPEC Punkt 57), dazu der Ferienbetreuungsplan mit Lücken-Warnung und Anfrage-Link (SPEC Punkt 58). P7 ist damit komplett. „Wer bleibt zu Hause?“ nutzt die Termine der Eltern in FamHub (frei/belegt), keine eigenen Arbeitskalender-Abos (die kommen mit P16). Die Krank-Kaskade sagt Termine nicht beim Verein ab, sondern markiert sie und nennt die Kontakte.

### P8 · Zeiten für Schule, Ferien, Feiertage ★★★

- **Zeitprofile** Schule/Ferien/Krank für Aufsteh-Ampel, Schlafenszeit, Routinen und Nachtruhe, automatisch umgeschaltet; einmalige Ausnahme per Sprache mit Eltern-Daumen; Eingewöhnung zum Ferienende (W1-01, W2-04).
- **Schulstart-Assistent** 3 Tage vor Ferienende: Checkliste als Kinderaufgaben (W1-19, W2-05).
- **Müll**: feste Rhythmen nach Feiertagen verschieben, Sondersammlung Weihnachtsbaum mit Aufgabe „Baum abschmücken“ (W1-02, W1-03).
- **Losgehzeit aus der ersten Untis-Stunde** plus Wetterpuffer; Mitbringliste schon am Vorabend und an Untis-Fächer gekoppelt („Sport fällt aus → kein Turnbeutel“) (W2-06, W2-07).
- **Hinweis vor jedem Termin** 30–45 Min. vorher mit Mitbringliste, auch für Erwachsene und beim Vorbeigehen; Bringen/Abholen je Termin, nicht nur Schule (W2-24, W4-20).
- **DWD-Unwetter- und Glättewarnungen** als Fokus-Karte, Pendler-Hinweis, Räumpflicht als Aufgabe (W1-14, W2-08).
- Pendelverbindung je Elternteil mit Ausfall-Push; Busankunft gegen Schulbeginn rechnen (W1-15, W2-09).
- Sondertage mit Endzeit aus dem Elternbrief direkt in den Abholplan (W4-12).

> Stand: Zeitprofile für Ferien, freie Tage und Krankheit mit Eingewöhnung, Ausnahmen per Sprache mit Eltern-Daumen, Ferien-Nachtruhe, Schulstart-Liste als Kinderaufgaben und Müll nach Feiertagen mit Weihnachtsbaum-Aufgabe umgesetzt (SPEC Punkt 59). Losgehzeit nach Stundenplan mit Wetterpuffer, Mitbringliste nach Fächern, am Vorabend am Tablet und als Mitteilung, „Denk an …“ vor Terminen (Erinnerung und Fokus-Karte, auch für Erwachsene) und die Sprachfrage „Was muss ich morgen mitnehmen?“ folgten (SPEC Punkt 60). Amtliche DWD-Warnungen (über Bright Sky) am Tablet und als Mitteilung mit Hinweis für den Weg am Morgen, dazu die Räumpflicht als Aufgabe bei Schnee und Glätte (SPEC Punkt 61). Pendel-Hinweis je Haltestelle (Ausfall, Verspätung, Abgleich mit der ersten Stunde) und Sondertage aus dem Elternbrief (früher Schluss zum Abholen, Schließtag als „Kita zu“) schließen P8 ab (SPEC Punkt 62). Bringen/Abholen bleibt je Kind und Tag; je Termin trägt man es weiter im Termin selbst ein.

### P9 · Einkauf, Picnic und Geld ★★★

> Stand: Picnic-Korb lesen, nichts doppelt, Bestellschluss-Erinnerung, Lieferabgleich, Allergie-Hinweise und Kinderwünsche umgesetzt (SPEC Punkt 80); Haushaltsbuch mit Budget, Rechnungen aus dem Brief-Scanner und Geräte-Akte ebenso (SPEC Punkt 81); Reste, Angebrochenes, Grundvorrat mit Füllstand und Bestand, Besuch zieht den Nachkauf vor, Einräum-Modus (SPEC Punkt 82). P9 ist damit vollständig.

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

_Stand:_ Fest-Planer mit Zusage-Links, Allergien, Abholern, Mitgebseln, Ablauf, eigener Einkaufsliste und automatischem Löschen der Gastdaten umgesetzt (SPEC 97). Geburtstagsseite am Tablet (Ständchen, „So warst du mit 8“, Glückwünsche), Wünsche „bekommen ✓ von …“, Geschenke-Verlauf und Danke-Liste als Kinderaufgabe umgesetzt (SPEC 98); Ausflugs-Assistent (Wetter am Zielort, Packlisten-Vorlagen, Notizen fürs nächste Mal) und Geschenk-Gutscheine mit Ablauf-Erinnerung umgesetzt (SPEC 99).

- **Fest-Planer**: Gäste, Zusagen, Allergien, Abholer, Fahrdienste, Mitgebsel, eigene Einkaufsliste, Ablauf; Gastdaten danach löschen (W3-18).
- Geburtstagsszene am Tablet (Ständchen, „so warst du mit 9“, Glückwünsche) (W3-27).
- Wunsch „bekommen ✓ von …“ (auch von Nicht-Mitgliedern), **Danke-Liste** als Kinderaufgabe, Geschenk-Historie (W1-04, W3-28).
- Ausflugs-Assistent: Wetter am Zielort, Packlisten-Vorlagen, Notizen fürs nächste Mal (W1-13).
- Gutscheine (Kino von Oma) mit Ablaufdatum (W1-26).

### P12 · Kinder: Motivation, Fairness, Mitbestimmung ★★★

_Stand:_ Nachweis-Stufen, Teilpunkte, Belohnungs-Grenzen, Gutscheine in der Übergabe und Fairness (Faktor, Wochenziel, private Punkte) sind umgesetzt (SPEC 83). Vorschlags-Postfach, Zwischen-Abzeichen, Serien-Joker und Motivationstrend umgesetzt (SPEC 84). Vorlese-Modus, Sparziel, Ampel-Lob, Glas-Folgeaktion, Kinder-Sprachruhe und Medienzeit-Konto umgesetzt (SPEC 85); das Medienzeit-Konto ist bewusst freiwillig und ab Werk aus – manche Familien wollen Bildschirmzeit nicht zählen.

- **Nachweis-Stufen** je Aufgabe (keine / Foto vorher-nachher / Eltern-Daumen), Stichproben, Teilpunkte mit Begründung (W4-03).
- **Belohnungs-Grenzen** je Tag/Woche, Zeitfenster, Sperrzeiten vor dem Schlafen, Gutscheine im Babysitter-Modus sichtbar (W4-05, W2-27).
- **Fairness**: Altersfaktor oder persönliche Wochenziele; Punkte nur für die erkannte Person zeigen (W4-08, W3-29).
- Motivationstrend an die Eltern, Zwischen-Abzeichen, Serien-Joker (W4-09).
- **Vorschlags-Postfach**: Kinder schlagen Gewohnheiten, Aufgaben, Belohnungen, Abstimmungen und Punkte vor; Eltern bestätigen per Daumen; „Das entscheidet Mama, ich frag sie“ (W1-26, W4-17, W4-28).
- Vorlese-Modus für Nichtleser bei Erkennung (W4-07); Sparziel mit Balken (W4-18); Lob fürs Warten an der Ampel (W4-24); Familien-Glas mit Folgeaktion (W4-25).
- Kinder-Sprachruhe ab Bettzeit, eine Geschichte pro Abend (W4-15).
- _Zur Entscheidung:_ **Medienzeit-Konto** (W4-06) ist in der SPEC bisher bewusst ausgeschlossen, wurde aber von den Eltern in der Simulation am häufigsten vermisst.

### P13 · Lernen, Schule, Kinderschutz ★★

> _Stand:_ Übungsmodus mit Lernwörtern (auch vom Foto), Diktat, Einmaleins, Blatt-Prüfung per Kamera und Hausaufgabenhilfe „erklären statt vorsagen“ umgesetzt (SPEC 100). Hausaufgaben und Klassenarbeiten mit Countdown, Lernplan und Wochenplan-Foto umgesetzt (SPEC 101). „Hör mir zu“ als Lesehilfe ohne Speicherung umgesetzt (SPEC 102). Elternbrief per Tablet-Kamera, Brief-Typen „Ausweichtermin“ und „Geld mitgeben“, Unterschreib-Erinnerung am Vorabend und Briefe bis Schuljahresende durchsuchbar (App und Sprache) folgten (SPEC 103). Schulwechsel-Projekt mit Checkliste und das abschaltbare „Was beschäftigt …?“ schließen P13 ab (SPEC 104).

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

> _Stand:_ Leise-/Call-Modus per App und Sprache mit stillen Nachrichten vom Tablet und „Kannst du kommen?“ als leise Push umgesetzt (SPEC 108). Geräte-Übersicht und „Handy verloren“ (auch durch den Partner) umgesetzt (SPEC 109). Barrierefreiheitsprofil je Person (Schrift, Tempo, Lautstärke, Antworten länger) umgesetzt (SPEC 110). Meldungs-Budget mit Ruhezeit, Zusammenfassung, Stundenbudget und ruhigen Feiertagen umgesetzt (SPEC 111). Familien-Wörterbuch mit Lernen aus Korrekturen umgesetzt (SPEC 112). Geräteprofile für weitere Tablets und „ersetzt Tablet X“ umgesetzt (SPEC 113). Lokale Ausweichadresse mit Ticket, Heimnetz-Anzeige und automatischer Rückkehr umgesetzt (SPEC 114). P14 ist damit vollständig.

### P15 · Gültig ab/bis: Schuljahr, Halbjahr, Saison, Alter ★★★

- **Versionierte Pläne** (Morgen, Bringen/Abholen, Mitbringregeln, Haltestellen, Hort) mit „gültig ab“; alte Regeln archivieren statt still weiterlaufen lassen (JA-10, FM-01).
- **Schuljahres-Assistent** je Kind 2–4 Wochen vor Schulstart: Schule/Klasse, Untis neu zuordnen, Schulweg-Kette üben, Ticket- und Bücherfristen, Abholberechtigte prüfen (AS-03, JJ-12, AS-10).
- **Untis-Wächter**: leerer oder lückenhafter Plan nach Wechsel als Fehler melden; Ferien, Prüfungen und Hausaufgaben aus Untis lesen (AS-01, AS-22, AS-26, FM-02).
- Stundenplan ohne Untis von Hand oder per Foto, mit Hortzeiten (AS-02).
- **Aufgaben mit Rhythmus**: alle N Tage, monatlich, jährlich, aktive Monate, Zeitraum („Baum gießen bis 6.1.“), Wetterbedingungen (Regen setzt aus, Frost zieht Reifen vor); Haus-Jahreskalender mit „zuletzt erledigt“ (AM-12, ON-23, JA-05, DZ-07).
- **Projekte** mit Teilaufgaben (Frühjahrsputz, Schulwechsel) (FM-19).
- **Alters-Check** zu Geburtstag und Schuljahr: Vorschläge an die Eltern für Schlafenszeit, Ansicht, Rechte, Belohnungen, Lesestufe (JA-18, JJ-22, JA-19).
- **Aufräum-Assistent** monatlich: Regeln, Aufgaben und Kontakte, die 8 Wochen nicht griffen, zum Archivieren vorschlagen (JA-03).
- Zeitumstellung vorbereiten: Ampel und Schlafenszeit gleitend (FM-22, ON-04).

> Stand: Aufgaben mit Rhythmus (alle N Tage, monatlich, jährlich), aktiven Monaten, „bis“-Datum, „bei Regen aussetzen“, „zuletzt erledigt“ und Projekten mit Fortschritt umgesetzt (SPEC Punkt 63). Stundenplan von Hand mit Hortzeiten, Untis-Wächter für leere Pläne und der Schuljahres-Assistent vier Wochen vor Schulbeginn folgten (SPEC Punkt 64). Alters-Check zum Geburtstag, monatlicher Aufräum-Assistent, gleitende Zeitumstellung und „gültig ab/bis“ für Mitbringregeln und Stundenplan von Hand schließen den Rest (SPEC Punkt 65). Offen: Losgehzeiten, Bringen/Abholen und Haltestellen haben noch kein „gültig ab“ (sie gelten bis zur nächsten Änderung); Frost zieht Reifenwechsel noch nicht vor; Prüfungen und Hausaufgaben aus Untis und der Plan per Foto fehlen; der Aufräum-Assistent sieht noch keine Kontakte.

### P16 · Abwesende Erwachsene, Übergabe, verreist ★★★

- **Abwesenheit und Krankheit für Erwachsene**, wirkt auf Bringen/Abholen, Push, Portionen und Antworten (FM-06, ON-03).
- **Übergabe-Briefing** aus den Daten für Vertretung, Oma-Woche und Babysitter-Wechsel; Abendbericht an die Eltern; Zuständigkeit und Push während der Abwesenheit umleiten (FM-07, FM-08, JJ-11, JA-08).
- **Modus „Wir sind verreist“**: neutrale Ansicht oder aus, Kamera/Mikro aus, Push bündeln, Müll/Picnic/Garten pausieren, Rückkehr-Korb, **Willkommen-zurück-Briefing** (JJ-04, JJ-08, JJ-09, AM-01, AS-21).
- **Haussitter/Nachbarin** per Link mit Zeitfenster: nur Gießen, Tonnen, Briefkasten, Tier; Foto-Abhaken (JJ-05, AM-02).
- **Schichtdienst**: Schichtmuster oder Plan-Foto → Bringplan-Vorschlag, Tagschlaf-Ruhe, Esser (AS-08, ON-01, DZ-14, JA-13, AS-24).
- Kalender-Abos per ICS/Outlook, nur lesen oder nur frei/belegt (AS-07).
- **Begleitung für jede Person**: Fahrdienst für Oma, externe Fahrer und Fahrgemeinschaften ohne Konto (ON-02, AS-09, DZ-20).
- Notfall-Betreuung: Anfrage parallel an mehrere, erste Zusage gewinnt (FM-14).
- Kinder-Selbstständig-Modus, wenn beide Eltern krank sind (FM-13); kindgerecht „Wo ist Mama?“ mit Countdown (FM-09).

> Stand: Abwesenheit und Krankheit für Erwachsene mit Vertretung, offenen Bring-/Abhol-Slots, umgeleiteten Mitteilungen, Abendbericht und „Wo ist Mama?“ mit Countdown umgesetzt (SPEC Punkt 66). Übergabe-Briefing für Oma/Babysitter und Haussitter-Link mit Foto-Abhaken folgten (SPEC Punkt 67), dann „Wir sind verreist“ mit geschütztem Tablet, Rückkehr-Korb und Willkommen-zurück-Briefing (SPEC Punkt 68; Push wird für Aufgaben und Müll stumm geschaltet statt gebündelt). Notfall-Betreuung mit paralleler Anfrage und „erste Zusage gewinnt“ ist da (SPEC Punkt 69). Kinder-Selbstständig-Modus, wenn alle Eltern krank sind, und Zutaten nach Essern des Tages folgten (SPEC Punkt 70). Fahrdienst für jede Person und Fahrer ohne Konto (Fahrgemeinschaft) im Wochenplan sind da (SPEC Punkt 71). Kalender-Abos per ICS/Outlook-Link je Person, auch „nur belegt“, sind da (SPEC Punkt 72). Schichtdienst mit rollierendem Muster, Konflikten beim Bringen samt Vorschlag, Tagschlaf-Ruhe am Tablet und Essern nach Schicht ist umgesetzt (SPEC Punkt 73). Fahrgemeinschaft im A/B-Wochenwechsel und „Wieder zu Hause“ sind umgesetzt (SPEC Punkt 74). Das Kinderkonto aufs eigene Handy per QR ist umgesetzt (SPEC Punkt 75). „Ab 10“, eigene Kontrolle über die Erkennung, „Schwerer Tag“, kein Veräppeln vor Nicht-Familie und „Allein zu Hause“ sind umgesetzt (SPEC Punkt 76). Große Kinder bekommen ein privates Lernheft, Freunde mit Eltern-Kontakt und Verabredungen mit Eltern-Ja, Nachrichten untereinander, geheime Stimmen in Abstimmungen und Belohnungen je Kind und Alter samt Privilegien (SPEC Punkt 77).

### P17 · Geheimnisse und Kinderglaube ★★★

- **Kinderglaube je Kind** (Christkind, Nikolaus, Osterhase, Zahnfee) als Regel für Antworten, Begrüßung, Geschichten und Babysitter-Modus; Mitwisser wählbar (AM-08, ON-05, DZ-01).
- **„Geschenk für X“** an Paketen, Aufgaben, Einkaufsartikeln, Nachrichten: neutral anzeigen, Push nur an Eingeweihte, Warnung bei Konto der Beschenkten (AM-07, DZ-04).
- **Geschenk-Planer**: auch für Externe, Budget, Status bis „versteckt (wo)“, „Was fehlt noch?“ nur für Eltern ohne Kinder im Raum (ON-06, DZ-03).
- **Wunschzettel-Link** für Verwandte ohne Konto mit Reservieren (ON-07, DZ-05).
- **Zeitversetzte Überraschung**: Nachricht „erscheint am 9.5. um 8 Uhr“ (AM-06).
- Personenwechsel vor dem Tablet beendet die Sitzung sofort (DZ-02).
- Adventskalender je Kind, Osterei-Versteckliste, Schatzsuche, Wichteln (ON-08, DZ-06, FM-24, AM-21, DZ-16).

> Stand: umgesetzt (SPEC Punkt 52); „Geschenk für X“ an Paketen schon mit den Lücken (SPEC Punkt 46). Offen: „Geschenk für X“ an Aufgaben, Einkauf und Nachrichten, „Mitwisser“ und das sofortige Abmelden beim Personenwechsel hängen an der Anwesenheit (P4).

### P18 · Ältere Kinder: eigenes Handy, Würde, Kontrolle ★★★

- **Kinderkonto aufs eigene Handy** per QR der Eltern: eigene Termine, Abholung, Wünsche, Nachricht, Push; widerrufbar (ON-16, DZ-25, JA-12).
- **Startseiten-Vorlage „Ab 10“**: Abmachungen statt Sterne, Punkte ausblendbar, private Termine; Belohnungen je Kind und Alter, Privilegien statt Punkte (AS-13, JA-15).
- **Eigene Kontrolle über die Erkennung**: pausieren, „Vergiss mein Gesicht“, nicht begrüßen/beobachten; Eltern informiert (AS-14, JA-14).
- **Noten und Lernheft** führt das Kind selbst und teilt selbst; nie in Familienansicht oder KI-Kontext Dritter (AS-19, ON-21).
- **„Schwerer Tag“**: keine Neckerei, keine Vergleiche, einfühlsame Antwort; bei Kummer weitere Vertrauenspersonen und Nummer gegen Kummer 116 111 (JJ-14, ON-20).
- Veräppeln nie vor Nicht-Familie (AS-15).
- **„Allein zu Hause“**, freiwillig fürs Kind: leise Begrüßung mit Plan, stille Push „Lina ist da“, ohne Ortung (AS-11, ON-17, JA-21).
- Meinung des Kindes zu Entscheidungen privat und getrennt (FM-18); KI bleibt neutral bei Kinderanliegen (AM-18).
- Freunde je Kind mit Eltern-Kontakt, Verabredungs-Anfrage (JJ-15); Kind-an-Kind-Nachricht (AM-22).

### P19 · Familien-Regelbuch ★★★

- Regeln (Süßes, Medien, Bettzeit, allein Bus/Rad, Gäste) per Sprache mit Eltern-Daumen, Autor, „gültig ab“, Wiedervorlage; Widersprüche zwischen den Eltern melden (AM-17, JA-16).
- Tablet zitiert wörtlich mit Quelle – für Kinder, Oma und Babysitterin; Strichlisten per Sprache („Ben hatte ein Eis“) (JJ-10, ON-22).
- Kinder schlagen Änderungen vor (W4-28). Grundlage für P1.

> Stand: umgesetzt (SPEC Punkt 50).

### P20 · Gesundheit im Jahreslauf ★★

- **Hausapotheke** mit Bestand, Ablauf, Anbruch, Reichweite; Notdienst-Apotheke und 116117 (FM-11, JJ-07).
- **Behandlungspläne mit Tagesmuster** (Läuse Tag 1/8–10, Wurmkur, Antibiotika) (ON-10).
- „Darf Ben wieder in die Schule?“ aus Merkblatt-Regel und letztem Symptom (FM-12).
- Pollen-Plan mit Routineschritten an Pollentagen und Symptomtagebuch; Hitzetag-Modus mit DWD-Hitzewarnung (AM-11, JJ-01).
- Wiederkehrende Vorsorge für alle, Saison-Impfungen auch für Oma, Zeckenstich-Nachschau (AM-14, ON-13, AM-15).
- **Gesundheitsbogen** per Klick aus vorhandenen Daten (Klassenfahrt, Schulanmeldung) (AM-16).
- „Diskret“-Markierung: am Tablet nur 🩺 + Uhrzeit (ON-11); gefährdete Kontakte in der Krank-Kaskade (ON-12).
- **Angehörige pflegen**: Bereich für Oma mit Fahrdienst, Medikamentenplan, Pflegekassen-Fristen, Pflegetagebuch (JA-07).
- Haustier als eigene Mitgliedsart (Futter, Gassi, Impfungen, Tierarzt, Tiersitter); Ansage nur bei Menschen (JA-06, DZ-21).

_Stand:_ P20a umgesetzt – Hausapotheke (Bestand, Ablauf, Anbruch, Nachkaufen, Notdienst 116117), Behandlungspläne mit Tagesmuster und Vorlagen, „Darf … wieder in die Schule?“ mit einstellbaren Regeln, beides auch per Sprache. P20b umgesetzt – Vorsorge für alle mit Erinnerung, Grippe im Herbst (auch für Oma), Zeckenstich-Nachschau, Pollen- und Hitzetag-Schritte auf den Kacheln, Heuschnupfen-Tagebuch, Gesundheitsbogen per Klick, „Diskret“ am Tablet. P20c ✅: Angehörige pflegen (Fahrdienst mit „Ich fahre“, Pflegekassen-Fristen, Pflegetagebuch als Text, Medikamentenplan über Gast), gefährdete Angehörige als Warnung in der Krank-Kaskade, Haustiere mit Tagesablauf (App, Tablet, Sprache, Fokus-Karte), Vorsorge und Tiersitter-Zettel.

### P21 · Schule und Klassenchat ★★

> _Stand:_ P21a ✅ Klassenchat auswerten (Teilen und Einfügen, Regeln oder Claude), Brief-Typen „Einkaufen“ und „Zur Auswahl“ mit Kalender- und Schichtprüfung, Vertrauliches nur für die Eltern (SPEC Punkt 89). P21b ✅ Schulakte je Kind und Schuljahr, Termine vor- und nachbereiten mit Fragen per Sprache, Folgefrist und Info an den Partner (SPEC Punkt 90). P21c Teil 1 ✅ früher Schluss per Sprache mit freien Eltern, Ferienprogramm mit Zeiten wie ein Schultag, Mitbringsel mit Vorlauf (Einkaufsliste/Vorabend) (SPEC Punkt 91). P21c Teil 2 ✅ Verkehrsmittel je Tag (Helm, Fahrkarte, Rad-Warnung), Kurse mit Block-Ende/Anmeldefrist/neuen Zeiten, Mensa mit Tagen aus dem Stundenplan, Guthaben, Bestelltag und Hinweis im Essensplan (SPEC Punkt 92). P21c Teil 3 ✅ Übe-Modus (Timer, taubes Mikro, Wochenziel, Lehrer-Notiz) und Kleidergrößen mit Verlauf, per Sprache, für Oma lesbar (SPEC Punkt 93) – damit ist P21 komplett. P10 Teil 1 ✅ mehrere benannte Timer bis 4 Stunden, Restzeit und Stopp per Sprache (SPEC Punkt 94). Kochassistent mit Kinder-Kochmodus (SPEC Punkt 95). Portionen nach Essern, Essen bewerten, Geburtstagskind wählt (SPEC Punkt 96) – P10 komplett.

- **Teilen-Ziel „auswerten“** für Chat-Text und Bilder → Termin, Mitbringsel, Geld, Abholänderung (AS-06).
- Brief-Scanner: neue Typen „Einkauf“ (Materialliste) und „Auswahl“ (Zeitfenster gegen Kalender und Schichten); sensible Briefe zuerst nur ans Eltern-Handy (AS-05, JJ-13, ON-14, AM-19).
- **Schuljahres-Akte** je Kind: Lehrkräfte, Elternvertreter, Regeln, Kosten; Sprachnotizen nach dem Elternabend (AS-04).
- **Termine vor- und nachbereiten**: Fragen per Sprache sammeln, vorlesen, danach Ergebnis + Folgefrist + Info an den Partner (FM-15, ON-15).
- Kurzfristig früher Schluss per Sprache → Abholung heute umlegen (JJ-02); Ferienbetreuung wie Schultage behandeln (JJ-03).
- Mitbringsel mit Vorlauf (DZ-13), Verkehrsmittel je Tag (FM-21), Kurse mit Block-Ende (FM-20), Mensa (AS-17), Übe-Modus (AS-16), Kleidergrößen (FM-05).

### P22 · Betrieb über Jahre ★★★

> Stand: Updates, KI-Status und Bus-Faktor umgesetzt (SPEC Punkt 47); Erkennung altert mit und Gerät ebenfalls (SPEC Punkt 48); Daten, Rückblick, Push-Quote und Erinnerungen mit Feingefühl (SPEC Punkt 49). Offen: Hinweis bei fremden Kindern und „nicht bei Gästen“ hängen an der Anwesenheit (P4). Ein automatisches Update-Fenster entfällt: FamHub aktualisiert sich nicht selbst, der README-Abschnitt nennt die gute Zeit.

- **Updates**: Backup vor jeder Migration, Zurückrollen, Update-Fenster außerhalb der Schulmorgen, „Was ist neu?“ (JA-17).
- **KI-Status**: Token-Ablauf als Frist, Modellprüfung mit Ausweichmodell, Kosten und Obergrenze je Monat (JA-25).
- **Bus-Faktor**: zweiter Admin mit Notfallrechten, Notfall-Handbuch aus dem Ist-Stand, Betriebsfristen an beide (JA-23).
- **Erkennung altert mit**: Trefferprotokoll, Auffrischung, Drift-Warnung, „Lern mich neu“, Hinweis nach Modellwechsel; Verkleidung und Krankheit (JA-02, JJ-20, AM-10, FM-03, FM-04).
- **Gerät**: Akkuschutz, Temperatur, Selbsttest nach Fully-Update, Putz-Modus, Personen-Tor statt Pixelbewegung (JA-22, JJ-21, FM-23, DZ-18).
- **Daten**: Aufbewahrung je Datenart, Fotoarchiv, gestaffelte Backups, Kennzahlen verdichten vor dem Löschen, „Moment merken“ (JA-24, JA-27, DZ-23); Nutzungsstatistik und Push-Quote (JA-04).
- Erinnerungen mit Feingefühl: „Heute vor einem Jahr“ ohne Serien, Gesundheit und Trauer (JA-26, DZ-22); Fotos mit Personen und Veto (ON-18, JJ-16).

### Weitere Einzelideen aus dem Jahr

> _Stand:_ Festmenü mit Allergenprüfung, Garplan rückwärts und Vorbestellungen umgesetzt (SPEC 115). Durchsage vom Handy und Kerzen-Wächter umgesetzt (SPEC 116). Ideen-Glas, Müll-Zuständigkeit und Saison im Nachkauf umgesetzt (SPEC 117). Übernachtungsplan, Belastungs-Überblick und Anlässe Außenstehender umgesetzt (SPEC 118). Meilensteine je Kind, Verträge und Mitgliedschaften sowie Listen per Link umgesetzt (SPEC 119); den Jahresrückblick (DZ-23) gab es schon unter /app/rueckblick. Stundenwetter mit Kurzfrist-Unwetter, Fotokalender, Babysitter-Stundenkonto mit Steuer-Mappe (SPEC 120–122) und Picnic-Lieferfenster mit Feiertags-Hochrechnung (SPEC 123) sind umgesetzt. Damit sind alle Einzelideen dieser Liste erledigt.

Festmenü mit mehreren Gängen und Allergenprüfung gegen die Esser (DZ-09), Garplan rückwärts (DZ-10), Picnic-Lieferfenster und Feiertags-Hochrechnung (DZ-11, FM-25), Vorbestellungen (DZ-12), Übernachtungsplan (DZ-19), Kerzen- und Haus-Check (DZ-08, ON-09), Live-Durchsage vom Handy (DZ-17), Belastungs-Überblick je Elternteil (DZ-15), Stundenvorhersage (AM-05), Kurzfrist-Unwetter (JJ-17), Ideen-Glas gegen Langeweile (JJ-19), Meilensteine je Kind (AM-09), Fotokalender per Daumen (ON-19), Jahresrückblick (DZ-23), Babysitter-Stundenkonto und Steuer-Mappe (FM-16, FM-17, JA-09), Verträge und Mitgliedschaften (AS-18), Anlässe Außenstehender (AS-20), Müll-Zuständigkeit (AM-03), Saison im Nachkauf (JA-20), Listen per Link für andere Haushalte (AM-23).

## Vorgeschlagene Reihenfolge

1. **Lücken schließen** (Tabelle oben, jetzt neun): erledigt.
2. **P22 Betrieb (Update-Backup, KI-Status, zweiter Admin)**: wenig Aufwand, verhindert stille Ausfälle über das Jahr.
3. **P1 Familienwissen + P19 Regelbuch + P3 Vertrauen**: macht alle Sprachantworten belastbar und ist Voraussetzung für Bedienen ohne Anfassen.
4. **P4 Anwesenheit + P5 Gesten + P6 Rollen + P17 Geheimnisse**: Kern des neuen Bedienkonzepts; P17 vor dem nächsten Dezember.
5. **P15 Gültig ab/bis + P16 Abwesende Erwachsene + P7/P8**: fängt Schuljahreswechsel, Schichtdienst, Reisen und Krankheit ab – größter Alltagsnutzen.
6. **P18 Ältere Kinder** vor Linas Wechsel aufs Gymnasium; danach P2, P9, P12, P20, P21, P10, P11, P13, P14.

## Alle Befunde

Die vollständigen Listen mit Tag, Befund, Vorschlag und Codeverweis stehen in den Tagebüchern; hier die Kurzfassung (Wert | Befund → Vorschlag | gibt es schon?):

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

### Befunde Februar/März (Fasching, Grippewelle, Dienstreise, Schulanmeldung)

Annahmen: Osterferien Hessen 22.3.–2.4.2027 (eine Quelle nennt 30.3.–10.4.), Rosenmontag 8.2. beweglicher Ferientag, Zeitumstellung 28.3. (Ostersonntag). Quellen: [kalenderpedia.de](https://www.kalenderpedia.de/ferien/ferien-hessen-2027.html), [schulferienplaner.de](https://schulferienplaner.de/ferien/osterferien-2027)

- FM-01 hoch | Halbjahres-Stundenplan: Mitbring-/Losgehregeln veralten still → Planwechsel erkennen, Regeln ans Fach koppeln | nein (verstärkt W2-06)
- FM-02 hoch | Bewegliche Ferientage/Sondertage unbekannt → Ferien aus Untis und Brief-Scans, „Für alle frei“ per Sprache | nein (verstärkt W1-05/W4-12)
- FM-03 mittel | Verkleidung: Kind als Fremder, Lina fast als Mama → Verkleidungstag-Modus, Stimme vor Gesicht, „unsicher“ statt „fremd“ | nein
- FM-04 hoch | Krank (heiser, Maske): Erkennung scheitert, PIN heißt Anfassen → Bestätigung per Handy-Push, nicht auf kranke Stimme umlernen | nein
- FM-05 mittel | Kleidergrößen je Kind mit Verlauf, per Sprache, Oma darf lesen | nein
- FM-06 hoch | Abwesenheit auch für Erwachsene (wirkt auf Abholen, Push, Portionen) | nein (escort.ts nur Kinder)
- FM-07 hoch | Übergabe-Briefing für Vertretungszeit aus allen Daten, Lücken genannt | nein
- FM-08 hoch | Zuständigkeit/Push während Abwesenheit umleiten, Tageszusammenfassung an Abwesende | nein
- FM-09 mittel | Kindgerecht „Wo ist Mama?“ mit Schlafen-Countdown, geplante Gute-Nacht-Nachricht, Videoanruf nur Familie | teilweise
- FM-10 mittel | Rückkehr-Rückblick nach Reise statt „Gut geschlafen?“ | teilweise (verstärkt W1-25)
- FM-11 hoch | Hausapotheke mit Bestand, Haltbarkeit, Anbruch; Notdienst-Apotheke und 116117 | nein (medications ohne Bestand)
- FM-12 hoch | „Darf Ben wieder in die Schule?“ aus Merkblatt-Regel und letztem Symptom | nein
- FM-13 hoch | Kinder-Selbstständig-Modus, wenn beide Eltern krank: Tablet führt durch den Morgen | nein
- FM-14 hoch | Notfall-Betreuung: Anfrage parallel an Oma/Jule/Nachbarin, erste Zusage gewinnt; Kinderkrankentage zählen | teilweise (verstärkt W1-09/W2-17)
- FM-15 hoch | Fragen für Elternsprechtag per Sprache sammeln, Notizen nur Eltern, Terminvorschlag | teilweise
- FM-16 mittel | Babysitter-Stundenprotokoll aus dem Modus, Monatssumme, Beleg | nein
- FM-17 mittel | Steuer-Mappe je Jahr, nur Eltern, „fehlt noch“, Frist 31.7. | nein (letter_scans 30 Tage)
- FM-18 hoch | Schulanmeldung: Unterlagen-Check aus vorhandenen Daten; Meinung des Kindes privat | teilweise (verstärkt W4-13/GF-20)
- FM-19 hoch | Projekte mit Teilaufgaben (Frühjahrsputz), jährliche/saisonale Aufgaben mit Notizen | nein (once/daily/weekdays/weekly)
- FM-20 mittel | Kurse/Vereine mit Block-Ende, Zeitenwechsel, Anmeldefrist, Mitbringen je Kurs | nein
- FM-21 mittel | Verkehrsmittel je Tag (Rad/Fuß/Bus) mit Wegzeit, Wetter, Mitbringliste (Helm) | nein
- FM-22 mittel | Zeitumstellung vorbereiten: Schlafenszeit/Ampel schrittweise, Uhren-Checkliste | nein
- FM-23 niedrig | „Ich putze dich“: Tippen/Gesten 60 s sperren | nein
- FM-24 niedrig | Geheime Osterei-Versteckliste, „wie viele fehlen?“ | nein
- FM-25 mittel | Feiertags-Hochrechnung „reicht bis zur nächsten Lieferung?“ samt Gästen | teilweise (verstärkt W3-04/W1-08)

### Befunde April/Mai (Oma-Ostern, Nordsee über Himmelfahrt, Garten, Muttertag)

Daten: Ostern 28.3.2027, Osterferien Hessen 22.3.–2.4. (OpenHolidays), Himmelfahrt 6.5., Muttertag 9.5., Pfingstmontag 17.5., Fronleichnam 27.5. Annahmen: Oma-Ostern 3.4., Nordsee 5.–9.5., Klassenfahrt 25.–27.5.

- AM-01 hoch | Haus-allein-Modus: nur Uhr, Mikro/Erkennung aus, „was läuft ab“, Picnic zur Ankunft, Rückkehr-Briefing | nein (addAbsence nur Kinder)
- AM-02 hoch | Haussitter-Auftrag per Handy-Link: nur eigene Aufgaben, Foto-Abhaken, läuft ab | nein (verstärkt P6/GF-11)
- AM-03 mittel | Müll: zuständige Person je Abfuhr, Vertretung, Rhythmus je Saison | teilweise (waste.ts)
- AM-04 mittel | Aufenthaltsort für Zeitraum (Pollen, Wetter, Notdienst); Packliste mit „letztes Mal vergessen“ | teilweise (verstärkt W1-13)
- AM-05 mittel | Stundenvorhersage für Antworten (Regen zur Rückfahrt, Mähfenster) | nein (weather.ts nur Tageswerte)
- AM-06 hoch | Zeitversetzte Überraschungs-Nachricht („erscheint am 9.5. um 8 Uhr“) | nein (VOICE_KEEP_DAYS)
- AM-07 hoch | Paket/Aufgabe/Artikel als „Geschenk für X“: Push nur an Eingeweihte, Warnung bei Konto der Beschenkten | teilweise (parcels.ts announce; verstärkt GF-21/W3-21)
- AM-08 hoch | Kinderglaube je Kind (Zahnfee, Osterhase, Christkind); Eltern-Erinnerung „Zahn tauschen“ nur aufs Handy | nein (fun.ts ASK_SYSTEM)
- AM-09 mittel | Meilensteine und Erfolge-Wand je Kind, Monatsrückblick | nein
- AM-10 mittel | Stimme nachlernen bei Schnupfen/Zahnlücke, wenn Gesicht sicher | nein (biometrics.ts)
- AM-11 hoch | Pollen-Plan: Routineschritte nur an Pollentagen, Allergiemittel ab Stufe X, Symptomtagebuch | teilweise (focus.ts)
- AM-12 hoch | Aufgaben „alle N Tage“, Saison, Wetterbedingungen, Frost „Setzlinge rein“, Sonntagsruhe | nein (choreRecurrence)
- AM-13 niedrig | Projekt-Fototagebuch mit Zeitraffer | nein
- AM-14 mittel | Wiederkehrende Vorsorge für alle (Zahnarzt, Bonusheft), Folgetermin vorschlagen | teilweise
- AM-15 mittel | Zeckenstich-Protokoll mit Nachschau-Erinnerungen | nein
- AM-16 hoch | Gesundheitsbogen (Klassenfahrt, Masernnachweis) per Klick aus vorhandenen Daten | nein
- AM-17 hoch | Familien-Regelbuch mit Autor, nur Eltern ändern, Widersprüche melden | teilweise
- AM-18 mittel | KI neutral bei Kinderanliegen, Vereinbarung mit Bedingung, Entscheidungsart „Eltern entscheiden“ | nein (verstärkt W4-28)
- AM-19 hoch | Sensible Briefe (Zusage/Absage, Zeugnis, Befund) zuerst nur ans Handy der Eltern | nein
- AM-20 mittel | Ausflugs-Tipp für jeden freien Tag, bewegliche Ferientage aus Elternbrief | teilweise (verstärkt P8)
- AM-21 niedrig | Schatzsuche-Modus mit geheimen Hinweisen | nein
- AM-22 niedrig | Kind-an-Kind-Nachricht, wartet auf Erkennung | nein (verstärkt GF-20/W4-14)
- AM-23 mittel | Listen per Link für andere Haushalte (Fahrgemeinschaft, wer bringt was) | nein (verstärkt W2-24/W3-18)

### Befunde Juni/Juli (Hitze, Abschied Grundschule, Ferienbetreuung, Italien-Urlaub)

Annahmen: Sommerferien Hessen 28.6.–6.8.2027, Bens Geburtstag 12.6., Ferienspiele 28.6.–9.7., Oma-Woche 12.–16.7., Urlaub 17.–31.7. Quellen: [kalenderpedia.de](https://www.kalenderpedia.de/ferien/ferien-hessen-2027.html), [deutschland-rechner.de](https://www.deutschland-rechner.de/sommerferien-2027)

- JJ-01 hoch | Hitzetag-Modus: DWD-Hitzewarnung mit Handlung, Sonnencreme auf Mitbringliste, Nachcrem-Timer, Trink-Zähler, Lüftungszeiten, Gießen nach Regen | teilweise (weather-codes.ts, focus.ts)
- JJ-02 hoch | „Ben hat heute um halb zwölf aus“: Abholung heute umlegen, Lücke, Anfrage Oma/Jule | nein (verstärkt W4-12/W2-10)
- JJ-03 hoch | Ferienbetreuung wie Schultage (Morgenplan, Mitbringliste, Abholzeit je Tag), Programmheft-Scan | nein (escort.ts freeChildren; verstärkt W1-09)
- JJ-04 hoch | „Wir sind verreist“: Bildschirm neutral/aus, Kamera/Mikro aus, Pushes bündeln, Garten/Aufgaben einfrieren | nein (verstärkt W1-21)
- JJ-05 mittel | Rolle Haushüter per QR: nur Gießen/Tonnen/Briefkasten, Foto-Push, Unwetterwarnung | nein (verstärkt P6)
- JJ-06 hoch | Reise-Assistent: Dokumente gegen Rückreisedatum, Packliste je Person mit Bildern, „Haus verlassen“-Liste | teilweise (verstärkt W1-13)
- JJ-07 mittel | Medikamente mit Bestand, Ablauf, Reichweite; Rezept-Erinnerung vor Reisen | nein (verstärkt FM-11)
- JJ-08 hoch | Vor Reise aufbrauchen, Nachkauf stumm, Rückkehr-Korb mit Bestellschluss-Erinnerung | teilweise
- JJ-09 hoch | Willkommen-zurück-Briefing nach ≥ 3 Tagen weg, Rückkehr-Aufgaben | nein (verstärkt GF-14/W1-25)
- JJ-10 hoch | Hausregeln als Familienwissen + Strichlisten per Sprache („Ben hatte ein Eis“), für alle Betreuenden | nein
- JJ-11 hoch | Mehrtägige Übergabe an Oma aus den Daten, Abendbericht an die Eltern | teilweise (verstärkt P6/GF-10)
- JJ-12 hoch | Schuljahreswechsel-Assistent (alte Einstellungen archivieren, neues Untis, Schulweg üben, Ticket) | nein (verstärkt W4-13)
- JJ-13 mittel | Brief-Vorschlagstyp „Einkauf“ für Materiallisten | nein (letters.ts)
- JJ-14 hoch | „Schwerer Tag“ je Person: keine Neckerei, keine Vergleiche, einfühlsame Antwort; Eltern nur mit Daumen des Kindes | nein (greeting.ts)
- JJ-15 mittel | Freunde je Kind mit Eltern-Kontakt (nur Handy), Verabredungs-Anfrage, Erinnerungsalbum | nein
- JJ-16 mittel | Fotos/Notizen „nur Familie / nicht im Bildschirmschoner“, Hinweis bei fremden Kindern | nein (verstärkt P4/GF-02)
- JJ-17 mittel | Kurzfrist-Unwetter mit Countdown und Checkliste, Warnung an Haushüterin | teilweise (verstärkt W1-14)
- JJ-18 mittel | Fest-Planer mit Wetter-Plan-B, Helferschicht, Kuchenzusage | nein (verstärkt W3-18)
- JJ-19 mittel | Ideen-Glas gegen Langeweile (Wetter, wer da ist, Öffnungszeiten), Geschichten-Limit | teilweise
- JJ-20 mittel | Erkennungsdrift: Warnung je Person, „Lern mich neu“ per Sprache mit Eltern-Daumen | teilweise
- JJ-21 mittel | Akkutemperatur im Selbsttest, Ladebegrenzung, Push „Tablet überhitzt“ | nein (verstärkt GF-19)
- JJ-22 niedrig | Geburtstag löst Eltern-Rückfrage aus: Schlafenszeit, Ansicht, Rechte anpassen? | teilweise

### Befunde August/September (Schuljahreswechsel, Gymnasium, Schichtdienst)

Annahmen: Sommerferien Hessen 28.6.–6.8.2027, erster Schultag 9.8., Herbstferien 4.–16.10. Quellen: [kalenderpedia.de](https://www.kalenderpedia.de/ferien/ferien-hessen-2027.html), [deutschland-rechner.de](https://www.deutschland-rechner.de/sommerferien-2027)

- AS-01 hoch | Untis-Stundenplan nach Schuljahreswechsel still leer (lastError bleibt null) → Wechsel erkennen, Push „Klasse neu zuordnen“ | nein (untis.ts syncAccount)
- AS-02 hoch | Grundschule ohne Untis: Stundenplan von Hand/per Foto mit Hortzeiten und Gültigkeit | nein
- AS-03 hoch | Schuljahres-Assistent je Kind: Schule/Klasse, Untis, Schulweg, Losgehzeiten, Hort, Pack-Regeln, Abholberechtigte | nein (morning_plans ohne Gültigkeit)
- AS-04 hoch | Schuljahres-Akte je Kind: Lehrkräfte, Elternvertreter, Regeln, Kosten; Sprachnotiz nach Elternabend | nein
- AS-05 hoch | Brief-Scanner: Materialliste als Einkauf (nach Laden) mit Fortschritt je Kind und Kosten | nein (letters.ts: event/pack/deadline)
- AS-06 hoch | Teilen-Ziel „auswerten“ für Klassenchat-Text/Bilder → Termin, Mitbringsel, Geld, Abholänderung | nein (app/share)
- AS-07 hoch | Kalender-Abos ICS/Outlook, nur lesen, optional nur frei/belegt | nein
- AS-08 hoch | Schichtplan/Wochenmuster A/B/C (auch PDF per KI) → Bring-Plan-Vorschlag, Leise-Zeiten, Lücken | nein (escort_plan je Wochentag)
- AS-09 mittel | Externe Fahrer (Fahrgemeinschaft) ohne Konto, Wechselrhythmus | nein
- AS-10 hoch | Abholberechtigte je Einrichtung, Warnung bei Nicht-Berechtigten, Frist „Vollmacht abgeben“ | nein
- AS-11 hoch | Stille Push „Lina ist zu Hause“ aus Erkennung, Push wenn bis X Uhr nicht da; Kind sieht das | nein
- AS-12 hoch | Schulweg-Kette je Kind mit Prüfung vor Losgehen, Plan B, Push an Eltern | teilweise (verstärkt P8/W2-09)
- AS-13 hoch | Startseiten-Vorlage „Ab 10“: keine Sterne/Garten, Abmachungen statt Punkte, private Termine | nein (START_PRESETS)
- AS-14 hoch | Kind pausiert/löscht eigene Erkennung (Eltern informiert), Einwilligung nach Alter erneuern | nein (requireParent)
- AS-15 mittel | Veräppeln nie vor Nicht-Familie, per Sprache abschaltbar | nein (greeting.ts)
- AS-16 mittel | Übe-Modus fürs Instrument: Timer, Wochenziel, Mikro taub, Lehrer-Notiz | teilweise
- AS-17 mittel | Mensa-Tage aus Stundenplan, Bestellfrist/Guthaben, Abendessen anpassen | nein (verstärkt P10/W3-24)
- AS-18 mittel | Mitgliedschaften/Verträge mit Beitrag, Abbuchung, Kündigungsfrist | teilweise (verstärkt P9/W3-08)
- AS-19 mittel | Klassenarbeiten-Noten nur für Kind+Eltern, nie in Familienansicht/KI-Kontext Dritter | nein
- AS-20 mittel | Anlässe Außenstehender (Einschulung, Kindergeburtstag): Geschenk, Budget, Zusage | nein (gift_ideas → members)
- AS-21 mittel | Modus „Wir sind verreist“ + „Willkommen zurück“ mit Rückkehr-Liste | nein
- AS-22 mittel | Untis-Plausibilität in den ersten 2 Schulwochen statt Ausfall-Push | nein
- AS-23 niedrig | Jährliche Saison-Notiz (Ernte), Ernte → Rezept/Vorrat | teilweise
- AS-24 hoch | Leise-Zeiten aus Schichtplan, Briefing nach Tagesrhythmus | nein (verstärkt P14/W1-10)
- AS-25 hoch | Betreuungsplan berücksichtigt Schichten und Schließtage | nein (verstärkt P7/W1-09)
- AS-26 mittel | Untis-Prüfungen und -Hausaufgaben einlesen | nein (verstärkt P13/W4-11)

### Befunde Oktober/November (Schichtdienst, Oma, Läuse, Advent, Geheimnisse)

Annahmen: Herbstferien Hessen 4.–16.10.2027, Zeitumstellung 31.10., St. Martin 11.11. Quellen: [schulferienplaner.de](https://schulferienplaner.de/ferien/herbstferien-2027), [kalenderpedia.de](https://www.kalenderpedia.de/ferien/herbstferien-2027.html)

- ON-01 hoch | Rollierende Schichten → Kalender, Bringplan aus Schichten, „Papa schläft bis 14 Uhr“ = nur Bildschirm | nein (escort_plan je Wochentag)
- ON-02 hoch | Begleitung/Fahrdienst für jede Person (Oma zum Arzt), Fahrer gegen Schichten prüfen, „wieder zu Hause“ | nein (escort.ts nur Kinder)
- ON-03 hoch | Krankheit Erwachsener verteilt Bringen/Abholen, Aufgaben, Essen neu | nein (verstärkt P7/W1-18)
- ON-04 mittel | Zeitumstellung: Ampel/Schlafenszeit gleitend, Aufgabe „Uhren umstellen“ | nein
- ON-05 hoch | LÜCKE: Angemeldete Kinder sehen Geschenkideen für Geschwister und Reservierungen; `ask` erklärt das Christkind → Ideen/Reservierungen nur Erwachsene; Einstellung „glaubt ans Christkind/Zahnfee“ | nein (together.ts giftIdeasFor/wishForViewer, fun.ts)
- ON-06 hoch | Geschenke-Planer auch für Externe: Idee → gekauft → versteckt (wo) → verpackt, Budget, Paket | teilweise
- ON-07 hoch | Wunschzettel-Link für Verwandte ohne Konto mit Reservieren (fürs Kind unsichtbar) | nein
- ON-08 mittel | Adventskalender-Planer je Kind, Türchen morgens fürs erkannte Kind | nein
- ON-09 mittel | Advent: ab 21:30 „Brennen noch Kerzen?“ | nein
- ON-10 hoch | Behandlungsplan mit Tagesmuster (Läuse Tag 1/8–10, Auskämmen), Vorlagen | nein (medications nur Uhrzeiten)
- ON-11 hoch | Gesundheitseinträge „diskret“: am Tablet nur 🩺 + Uhrzeit | nein (verstärkt GF-02)
- ON-12 mittel | Gefährdete Kontakte je Person; Krank-Kaskade fragt „Oma-Besuch verschieben?“ | nein (verstärkt W1-18)
- ON-13 mittel | Jährliche Saison-Impfungen, auch für Oma | teilweise
- ON-14 hoch | Brief-Vorschlagstyp „Auswahl“ (Zeitfenster Elternsprechtag gegen Kalender/Schichten) | nein (letters.ts)
- ON-15 hoch | Fragen per Sprache an Termine hängen, vorher vorlesen, danach Ergebnis-Notiz + Folgefrist + Info an Partner | nein
- ON-16 hoch | Kinder-Zugang am eigenen Handy per QR: eingeschränkte PWA, Push, widerrufbar | nein (addChild ohne Login)
- ON-17 hoch | Stille Push „Lina ist zu Hause“ mit Zustimmung des Kindes, kein Standort | nein (verstärkt GF-08)
- ON-18 hoch | Personen auf Fotos, Veto der Abgebildeten, Daumen runter in der Diashow, „nicht bei Gästen“ | nein (photos ohne Personen)
- ON-19 mittel | Fotokalender: Auswahl je Monat per Daumen, Export | nein
- ON-20 hoch | Bei Kummer/Angst/Mobbing weitere Vertrauenspersonen und Nummer gegen Kummer 116 111 nennen | teilweise (ASK_SYSTEM)
- ON-21 mittel | Noten- und Lernheft, das das Kind selbst führt und teilt | nein (verstärkt GF-20)
- ON-22 mittel | Familien-Regelbuch, das Tablet zitiert wörtlich mit Quelle | teilweise (Babysitter-Hinweise)
- ON-23 mittel | Saison-/Wetter-Aufgaben (Frost zieht Reifen vor, „nach Sturm“), „zuletzt erledigt“ | teilweise (deadlines.repeatMonths)
- ON-24 mittel | Haustür-Bereich im Kamerabild maskieren, Fremde nicht auswerten | nein (verstärkt GF-02/W1-16)

### Befunde Dezember (Advent, Geheimnisse, Festessen für 9, Silvester)

Daten: Weihnachtsferien Hessen 23.12.2027–11.1.2028; 25./26.12. fallen auf Sa/So. Annahmen: Hund Paula, Opa 2027 verstorben, Onkel-Familie mit Mats (9, Nussallergie) und Ida (5). Quellen: [deutschland-rechner.de](https://www.deutschland-rechner.de/weihnachtsferien-2027), [kalenderpedia.de](https://www.kalenderpedia.de/ferien/ferien-hessen-schuljahr-2027-2028.html)

- DZ-01 hoch | Mythos-Schutz je Kind (Christkind, Nikolaus, Osterhase, Zahnfee) für Fragen, Begrüßung, Geschichten, Babysitter; Reservierungen/Ideen verbergen | nein (fun.ts, together.ts; = ON-05)
- DZ-02 hoch | Personenwechsel vor dem Tablet beendet die Sitzung sofort; Geheimes nur, solange die Berechtigte vorn steht | teilweise (verstärkt P4/W2-21, GF-34)
- DZ-03 hoch | Geschenk-Planer: Budget, Status bis „versteckt (Ort)“, Schenker, „Was fehlt noch?“, Umtauschfrist | teilweise (gift_ideas.done; = ON-06)
- DZ-04 hoch | LÜCKE: Paketname auf der Startseite („Kommt heute: Lego Feuerwehr“) → Haken „Geschenk/geheim“, neutral, keine Push an Beschenkte | teilweise (parcels.ts parcelsToday; verstärkt W3-21)
- DZ-05 mittel | Wunschzettel-Link für Verwandte ohne Konto mit Reservieren | nein (= ON-07)
- DZ-06 mittel | Digitaler Adventskalender je Kind, öffnet nur das erkannte Kind | nein (= ON-08)
- DZ-07 mittel | Aufgaben mit Zeitraum/Saison, einmalige Zusatzschritte in Routinen | nein
- DZ-08 hoch | Kerzen- und Haus-Check: „Kerzen an“ startet Wächter, Ansage/Push wenn 10 Min. niemand im Raum | nein (= ON-09, stärker)
- DZ-09 hoch | Festmenü: mehrere Gänge, Brunch/Kaffee, Esser mit Gästen → Mengen, Allergene je Rezept gegen Esser | nein (verstärkt W3-24/W3-18)
- DZ-10 mittel | Garplan rückwärts mit Ofenbelegung, Back-Session über mehrere Tage | teilweise
- DZ-11 hoch | Picnic-Lieferfenster abfragen, 10 Tage vor Feiertagen warnen, Einkauf auf zwei Lieferungen aufteilen | nein (picnic.ts)
- DZ-12 mittel | Vorbestellungen (Metzger, Bäcker, Baum): Frist, Abholfenster, wer holt | teilweise
- DZ-13 mittel | Mitbringsel mit Vorlauf („besorgen bis“, „backen am Vortag“) | teilweise (verstärkt W2-06)
- DZ-14 hoch | Schichtplan als Muster: Tagschlaf → leise, Abholen in freien Fenstern | nein (= AS-08/ON-01)
- DZ-15 mittel | Belastungs-Überblick je Elternteil, Vorschlag zum Verteilen (nur Eltern) | nein
- DZ-16 niedrig | Wichteln auslosen mit Ausschlüssen, geheime Zuteilung | nein
- DZ-17 mittel | Live-Durchsage/Klang vom Handy aufs Tablet („Essen ist fertig“) | teilweise
- DZ-18 mittel | Personen-Tor statt Pixelbewegung, Ausschlusszone; Festnacht-Modus mit Endzeit | teilweise (verstärkt W1-01/W3-19)
- DZ-19 mittel | Übernachtungsplan: Schlafplätze je Nacht, Bettwäsche, „Wo schläft Ida?“ | nein (verstärkt W3-18)
- DZ-20 mittel | Feiertags-Fahrplan über Haushalte, „Hund allein seit/bis“ | teilweise
- DZ-21 mittel | Haustier-Profil: Futter, Gassi, Medizin, Impfungen, Tiersitter | nein
- DZ-22 mittel | Erinnerungen mit Feingefühl: Foto aus Rückblick nehmen, Gedenktage, Trauer meiden | nein
- DZ-23 mittel | Jahresrückblick an Silvester; „Moment merken“, damit er das Löschen übersteht | nein
- DZ-24 niedrig | Vorsätze je Person mit Check-in nach 4 Wochen | teilweise
- DZ-25 mittel | Eingeschränkter Handy-Zugang für Kinder ab ca. 10 per QR | nein (= ON-16)

### Befunde Jahres-Längsschnitt 2027 (Kinder werden älter, Daten wachsen, Betrieb)

Annahmen: Katze ab Mai, Jule hört im Sommer auf, Papa ab September Schichtdienst, Oma als Kind-Profil angelegt.

- JA-01 hoch | Google trennen löscht alle vergangenen Termine (Kaskade), neu nur −30 Tage → archivieren, „neu verbinden“ ohne Trennen | nein (schema.ts events onDelete cascade)
- JA-02 hoch | Erkennung altert mit (Kindergesichter/-stimmen), Modellwechsel ignoriert Proben still → Trefferprotokoll, Auffrischung, Hinweis | nein (biometrics.ts)
- JA-03 hoch | Monatlicher Aufräum-Assistent für verwaiste Regeln, „gültig bis“ | nein
- JA-04 mittel | Lokale Nutzungsstatistik, Push-Arten mit Quote ≈ 0 abschalten, gescheiterte Sätze als Wörterbuch-Vorschlag | nein (verstärkt P14/W1-25)
- JA-05 mittel | Aktive Monate je Aufgabe/Regel, monatlich/jährlich, Haus-Jahreskalender | teilweise
- JA-06 hoch | Mitgliedsart „Tier“ (Füttern, Impfungen, Tierarzt, Nachkauf); Ansage nur bei Menschen | nein (claimAnnouncement/onMotion)
- JA-07 hoch | Bereich Angehörige/Oma: Fahrdienst-Rotation, Medikamentenplan, Pflegekassen-Fristen, Pflegetagebuch | nein
- JA-08 hoch | Betreuerwechsel: Übergabe-Mappe aus Daten, Personenstatus aktiv/ehemalig | teilweise (verstärkt P6)
- JA-09 mittel | Stundenkonto Babysitterin, Monatsabrechnung, Steuer-Sammelmappe | nein (= FM-16/FM-17)
- JA-10 hoch | Versionierte Pläne „gültig ab“ (Morgen, Abholen, Mitbringen) und Schuljahres-Assistent | nein (= AS-03/JJ-12)
- JA-11 mittel | Modus „verreist“ + externer Totmannschalter (Server 9 Tage aus, niemand merkt es) | teilweise (verstärkt GF-19/P7)
- JA-12 hoch | Kinderkonto aufs eigene Handy (jede Einladung macht heute zum Elternteil) | nein (families.ts role:'parent'; = ON-16)
- JA-13 hoch | Schichtmuster → Abholvorschläge, Tagschlaf-Ruhe, Esser | nein (= AS-08)
- JA-14 hoch | Je Person „nicht begrüßen/beobachten“, „Vergiss mein Gesicht“ ab ca. 10 | teilweise (= AS-14)
- JA-15 hoch | Belohnungen je Kind und Alter, Privilegien statt Punkte, Inflationswarnung; Taschengeld zur Entscheidung | nein (verstärkt W4-08)
- JA-16 hoch | Regelbuch per Sprache mit Eltern-Daumen, gültig ab, Wiedervorlage | nein (= AM-17/JJ-10)
- JA-17 hoch | Updates: Backup vor Migration, Zurückrollen, Update-Fenster, „Was ist neu?“ | teilweise (README-Cron)
- JA-18 hoch | Alters-Check zu Geburtstag und Schuljahr: Vorschläge an Eltern | nein (= JJ-22, stärker)
- JA-19 mittel | Lesestufen Bild → Wort → Satz → Text | teilweise (ergänzt W4-07)
- JA-20 mittel | Nachkauf mit Saison (Sonnencreme, Lebkuchen) | nein (ergänzt W1-08)
- JA-21 hoch | „Allein zu Hause“ freiwillig fürs Kind, stille Push „Lina ist da“ | nein (= AS-11/ON-17)
- JA-22 mittel | Akkuschutz, Akku/Temperatur aus Fully, Selbsttest nach Update | nein (verstärkt GF-19)
- JA-23 hoch | Bus-Faktor: zweiter Admin, Notfall-Handbuch, Betriebsfristen an beide | nein
- JA-24 hoch | Fotoarchiv/Massenlöschen, Aufbewahrung je Datenart, gestaffelte Backups | teilweise (verstärkt GF-33)
- JA-25 hoch | KI-Status: Token-Ablauf als Frist, Modellprüfung mit Ausweichmodell, Kosten und Obergrenze | nein
- JA-26 mittel | „Heute vor einem Jahr“ ohne Serien und Gesundheit, Daumen runter; Wunschzettel archivieren | teilweise
- JA-27 mittel | Silvester-Jahresrückblick, Kennzahlen verdichten bevor gelöscht wird | nein (= DZ-23)
