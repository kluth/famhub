# FamHub-Simulation – Woche 2 (Fr 8. bis Do 14. Januar 2027)

Familie Berger, Bad Homburg (Hessen). Tablet im Flur an der Küchentür, Kiosk-Modus, Kamera + Mikro.
Bedienkonzept „ohne Anfassen“ (Entwurf): Abstand steuert die Ansicht, „Hallo Tablet“ oder Zeigefinger heben = zuhören, Daumen hoch/runter = ja/nein, offene Hand = Stopp, Wischen = weiter. Antippen nur im Notfall.

**Kalender-Rahmen (geprüft):** Hessische Weihnachtsferien 2026/27 laufen vom 23.12.2026 bis Di 12.01.2027. **Erster Schultag ist Mittwoch, 13. Januar.** Fr 8. bis Di 12. sind also für Lina und Ben noch Ferien, die Eltern arbeiten aber wieder. FamHub holt die Ferien von OpenHolidays (`src/lib/server/holidays.ts`, Fenster 1.1. bis Ende des Folgejahres – der Zeitraum ist also da) und macht den Morgen-Fahrplan an Ferientagen frei.

Legende: 🟢 klappt mit dem, was es gibt · 🟡 klappt halb · 🔴 fehlt oder geht schief · 💡 Wunsch

---

## Freitag, 8. Januar – letzter Ferien-Freitag, Mama im Homeoffice

**06:28 – Papa geht zur S-Bahn (Fernansicht).**
Papa läuft in Jacke am Tablet vorbei, ca. 4 m entfernt. Fernansicht: Uhr, −2 °C, „S5 06:41 +4“. Gut lesbar, ohne Stehenbleiben. 🟢 (Abfahrtsmonitor mit Echtzeit gibt es: `src/lib/departures.ts`, `delayMinutes`.)
Was er eigentlich wissen will: „Reicht es noch, oder muss ich die Scheibe kratzen?“ – Das Tablet weiß, dass es friert (Open-Meteo `tempMin`), rechnet aber keinen Puffer in die Losgehzeit. Die Morgen-Logik kennt nur „Mütze/Handschuhe“ für Kinder (`weatherItems` in `src/lib/morning.ts`). 🔴
💡 Papa: „Sag mir bei Frost einfach 10 Minuten früher Bescheid, und wenn Glatteis gemeldet ist, 20.“

**06:30 – Die Aufsteh-Ampel springt auf Grün. Es sind Ferien.**
Ben (6) schläft im Zimmer neben dem Flur, die Ampel-Seite läuft im Nachtmodus. Sie springt nach den Wochentags-Zeiten auf Grün. Ben sieht beim Pinkeln „grün“ und weckt Lina. Mama ist sauer, sie wollte bis 7:30 ihre Ruhe.
Geprüft: `wakeTimes` je Wochentag in `src/lib/server/together.ts`, keine Prüfung auf Ferien, Feiertage oder Ausfälle. Der Morgen-Fahrplan dagegen ist an Ferien frei. Inkonsistent. 🔴
💡 Mama: „Ferien-Zeiten und Schul-Zeiten. Und das Tablet soll selbst wissen, was gerade ist.“

**09:05 – Mama in der Videokonferenz, Ben ruft „Hallo Tablet“.**
Mama sitzt im Arbeitszimmer, Tür halb offen. Ben fragt laut: „Hallo Tablet, wie viele Sterne hab ich?“ – „Ben, du hast 27 Sterne!“ in voller Lautstärke. Im Call hört man es. 🟡 (Antwort korrekt, `points`-Absicht.)
Danach hebt Ben den Zeigefinger und redet ohne Aktivierungswort weiter: „Und wie viele hat Lina?“ – „Lina hat 42 Sterne.“ Ben: „Gemein!“ – das Tablet versteht „Gemein“ nicht und fragt „Wie bitte?“. Ben macht dreimal Zeigefinger, um es zu ärgern. Das ist das Kinder-Spiel der Woche. 🔴
💡 Mama: „Ich will vom Handy aus ‚Leise, ich telefoniere‘ schalten können – das Tablet antwortet dann nur noch auf dem Bildschirm.“ Und: Gesten-Spam bremsen (nach 3 Fehlversuchen 2 Minuten Pause für diese Person).
Datenschutz-Gedanke Mama: Muss Lina hören, wie viele Sterne Ben hat? Bei Kindern kein Problem, bei Arztterminen schon (siehe Do).

**12:10 – Mittagessen, Kinder allein am Tablet (1–3 m).**
Lina (9) wird per Gesicht erkannt, sieht ihre Sachen: „Heute: frei · Mittag: Nudeln mit Tomatensoße (Mama kocht)“. 🟢 (Essensplan M8.)
Lina: „Hallo Tablet, was machen wir heute Nachmittag?“ – Absicht `agenda`: „Heute stehen keine Termine an.“ Richtig, aber leer. Was Lina meint: „Was kann ich machen?“ – es gibt Ausflugsideen (`outings`) mit Wetter-Tipp nur freitags ab 17 Uhr als Push an die Eltern. 🟡
💡 Lina: „Wenn nichts ist, soll es mir was vorschlagen – Rodeln, Schwimmbad, Spieleabend.“ Vorschlag per Daumen hoch → landet als Vorschlag bei Mama (Kind schlägt vor, Eltern entscheiden).

**17:05 – Wochenend-Tipp.**
Push „Ausflugstipp fürs Wochenende: Rodeln am Großen Feldberg (Schnee am Samstag)“. 🟢 (gibt es, `outings`, Freitag ab 17 Uhr.)
Am Tablet sieht Papa abends den Tipp in der Nahansicht, Daumen hoch → nichts passiert. Planen geht nur per Tippen („Planen“ legt einen Termin an). 🔴 im neuen Konzept: Jede Karte mit Aktion braucht eine Daumen-Entsprechung.

**20:40 – Eltern planen den Babysitter-Abend (Samstag).**
Papa: „Hallo Tablet, Jule kommt morgen um 19 Uhr, wir gehen essen.“ – Das Tablet versteht keinen Termin-Eintrag per Sprache (Absichten: agenda, absence, shopping …, kein `event.add`). Antwort: „Das habe ich nicht verstanden.“ 🔴
Babysitter-Modus gibt es (`families.babysitter_until`, Startseite mit Notrufen, Kinder, Schlafenszeiten, Medizin). Einschalten aber nur in der App unter Gesundheit → Babysitter. 🟡
💡 Papa: „Ein Satz, und das Tablet macht: Termin ‚Jule babysittet‘, Babysitter-Modus ab 18:45 bis 23:30, Abendessen-Plan für die Kinder, Schlafenszeiten ansagen, und um 18:30 an Jule eine Erinnerung.“ – Jule ist aber kein Mitglied, bekommt also keine Push. Sie hat keinen Zugang.

**21:15 – Wochenvorschau.**
Mama: „Was ist nächste Woche los?“ – `agenda` kennt nur einen Tag („day“). Antwort: „Morgen: Jule babysittet“ (falls eingetragen). Die eigentliche Neuigkeit fehlt: „Mittwoch ist der erste Schultag, Ben hat Dienstag erstes Hallentraining, Lina Donnerstag Schwimmen, Papa hat Donnerstag Infoabend Gymnasium.“ 🔴
💡 Wochenbriefing (steht schon als Brainstorming-Idee in SPEC 7, nicht gewählt): sonntags/auf Zuruf, gesprochen 30 Sekunden, auf dem Bildschirm als Wochenband.

---

## Samstag, 9. Januar – Picnic, Schnee, Babysitter-Abend

**08:20 – Picnic-Lieferung.**
Das Tablet zeigte gestern „Picnic kommt Sa 8:00–9:00“. 🟢 (Lieferfenster M22.)
Papa räumt ein, Ben will helfen: hält Joghurt in die Kamera. Strichcode-Erkennung gibt es (BarcodeDetector), aber nur im Vorrats-Dialog mit Tippen auf „Scannen“. Ben weiß nicht, wo. 🟡
💡 Ben: „Ich halt's hin und es piept!“ – Vorschlag: „Einräum-Modus“ per Sprache („Hallo Tablet, ich räume ein“), dann erkennt die Kamera nacheinander Strichcodes, das Tablet sagt „Joghurt, bis 18. Januar“ und Daumen hoch speichert. Kind darf einräumen (nichts Gefährliches).

**10:00 – Rodeln? Wetter und Glätte.**
Mama: „Ist es heute glatt auf der Straße zum Feldberg?“ – Wetter-Absicht liefert Temperatur und Schnee, keine Straßen- oder Glätte-Warnung. DWD-Warnungen (Glätte, Schneefall, Sturm) gibt es in FamHub nicht (nur DWD-Pollen). 🔴
Die Familie fährt trotzdem, Wiesen am Sandplacken. 🟢 Am Abend „Heute vor einem Jahr“ im nächsten Jahr wird sich freuen.

**18:45 – Jule kommt. Fremde Person vor der Kamera.**
`face_watch` ist an. Jule steht im Flur, die Kamera schaut alle 0,9 s, erkennt „Fremde“, Pause 8 s, wieder schauen. Jule fragt: „Filmt das Ding mich?“ Mama ist es peinlich. Es speichert nichts (nur Merkmale von eingelernten Personen), aber das sieht man nicht. 🔴 (Kinder-/Datenschutz: Dritte werden ungefragt analysiert.)
💡 Sichtbare Kamera-Anzeige („Kamera schaut“ / „Kamera aus“), im Babysitter-Modus automatisch Gesichtserkennung aus oder Jule als Gast mit Einwilligung einlernen (und nach dem Abend wieder löschen).

**19:10 – Babysitter-Modus.**
Startseite zeigt: Notruf 112, Giftnotruf (Hessen → Giftinformationszentrum Mainz), Kinderarzt, Mama-/Papa-Handy, Ben 19:30 ins Bett, Lina 20:00, „Ben schläft nur mit Licht im Flur“. 🟢 (M25.)
Jule (weiter weg): „Hallo Tablet, wann muss Lina ins Bett?“ – Antwort „Lina soll um 20 Uhr schlafen.“ 🟢 (Schlafenszeiten kennt die Sprache, `askWhen`+„schlafen“.)
Jule: „Was dürfen die Kinder noch naschen?“ – `ask` geht an die KI ohne Familiendaten: „Das musst du die Eltern fragen.“ 🟡 Die Antwort stand in Mamas Babysitter-Hinweis. Die freie Frage sieht ihn nicht.
💡 „Fragen beantworten“ muss Hinweise, Regeln, Pläne der Familie als Daten bekommen (aber gefiltert nach Rolle: Babysitter sieht Babysitter-Hinweise, nicht Arztbriefe).

**19:35 – Ben will das Tablet als Taschenlampe/Spiel, und das Daumen-Problem.**
Ben: „Hallo Tablet, ich will 30 Minuten Tablet einlösen!“ – Belohnung einlösen per Sprache gibt es nicht (nur am Tablet mit PIN). Ben tippt den Avatar, PIN – er kennt sie –, löst ein. Push an Eltern im Restaurant. 🟢/🟡 – Papa: „Abends mit Babysitter will ich das nicht.“
💡 Belohnungs-Sperrzeiten (z. B. nach Schlafenszeit minus 30 Min. und im Babysitter-Modus nur mit Okay der Eltern per Push-Daumen).
Gedankenspiel mit dem neuen Konzept: Das Tablet fragt laut „Soll ich 50 Sterne von Ben abziehen?“ – Ben ist zu nah, Lina daneben hebt den Daumen (zum Spaß). Wer bestätigt? Regel „Kinder bestätigen nur Eigenes“ hilft hier nicht, weil es Bens Sache ist und Lina den Daumen hebt. Die Kamera muss **die Hand der gefragten Person zuordnen** (Hand gehört zum erkannten Gesicht), sonst kein Ja.

**21:50 – Jule will den Eltern Bescheid geben.**
Jule: „Hallo Tablet, sag den Eltern, alles ruhig, Ben schläft.“ – Sprachnachricht vom Tablet an Eltern gibt es (`voice_messages`, „vom Tablet nur an Eltern“), aber per Aktivierungswort? Es gibt keine Absicht „Nachricht an …“; Aufnahme nur über Tippen. 🟡
💡 „Sag Mama …“ → kurze Aufnahme oder Text-Push „Von Jule am Tablet: Alles ruhig, Ben schläft.“

---

## Sonntag, 10. Januar – Familienrat und Schulstart-Vorbereitung

**09:30 – Frühstück, alle vier im Raum.**
Vier Gesichter, 1–3 m. Wessen Ansicht zeigt das Tablet? Im Entwurf: „Person wird erkannt und sieht ihre Sachen“. Bei vier Personen springt die Ansicht hin und her, je nachdem, wer gerade am besten zu sehen ist. 🔴 (Konzeptlücke.)
💡 Ab 2 erkannten Personen: Familienansicht mit kleinen Personen-Spalten; die eigene Ansicht nur, wer zum Tablet tritt (< 1 m) oder den Finger hebt.

**10:00 – Wochenessen.**
Mama: „Hallo Tablet, mach Essensvorschläge für die Woche.“ – Absicht `mealplan`: fünf Abende vorgelesen, „Soll ich die eintragen?“ – Mama Daumen hoch → eingetragen. 🟢 (M33, Rückfrage `confirm`.) Dann „Und die Zutaten auf die Liste?“ → `mealshop` 🟢.
Ben ruft dazwischen „Nein, keine Linsen!“ und hält den Daumen runter. Der Daumen zählt nicht, weil Mama gefragt wurde – gut so. Aber Bens Wunsch geht verloren. 💡 Kinder-Veto/Wunsch als Notiz am Vorschlag („Ben mag keine Linsen“) – merkt sich das für spätere Vorschläge.

**11:00 – Schulstart-Liste.**
Mama: „Was brauchen die Kinder für Mittwoch?“ – Das Tablet weiß nicht, dass Mittwoch Schulstart ist, kennt aber die Ferien (Countdown „Ferien enden in 3 Tagen“ gäbe es nicht – Countdowns gibt es nur bis Ferien*beginn* bzw. als Vorwarnung). 🔴
Mitbringliste für Mittwoch: Pack-Regeln (Wochentag + Stichwort) gibt es: „Mi: Turnbeutel (Lina)“. 🟢 Aber: Der Turnbeutel liegt seit den Ferien gewaschen im Keller, und die Liste meldet ihn erst am Mittwochmorgen um 7:15. Zu spät.
💡 „Ferienende-Check“ am letzten Ferien-Sonntag und am Abend davor: Turnbeutel zurück, Hausaufgaben aus den Ferien, Hefte/Kleber nachkaufen (→ Drogerie-Liste), Unterschriften, Wecker auf Schulzeit, Abendroutine wieder an. Alles per Daumen abhaken.

**11:20 – Hefte und Kleber.**
Lina: „Hallo Tablet, schreib Kleber und ein Heft Lineatur 4 auf.“ – `shopping.add` 🟢, landet auf „Supermarkt“, weil Kleber nicht im Katalog ist. Die Drogerie-Liste wäre richtig, Kategorie lernt mit der Zeit. 🟡 Picnic hat keine Schulhefte; die Liste sollte „Rewe/Drogerie“ vorschlagen.

**15:00 – Stundenplan.**
Lina: „Hallo Tablet, was hab ich am Mittwoch?“ – Es gibt keine Schul-Absicht in der Sprache (`src/lib/voice/intents.ts`: agenda, absence, … kein school). Die KI-`ask` bekommt keine Familiendaten und sagt ehrlich „Das weiß ich nicht“. Am Tablet unter „Schule“ steht der Plan aus WebUntis (Abgleich bis 13 Tage voraus). 🔴 Sprache / 🟢 Bildschirm.
💡 „Was hab ich morgen/Mittwoch?“ → „Mittwoch: 4 Stunden, Deutsch, Mathe, zweimal Sport. Aus um 11:30. Denk an den Turnbeutel.“

**20:30 – Abendroutine, und schon wieder Ferienzeit.**
Die Abendroutine erscheint um 18:30 (Schul-Vorlauf vor Bens Schlafenszeit 19:30), aber morgen und übermorgen sind noch Ferien. Lina: „Warum muss ich jetzt schon Zähne putzen, ist doch Ferien!“ 🔴 (siehe Fr: kein Ferien-/Krank-Profil für Abend und Ampel.)

**21:00 – Glatteis-Prognose für Montag.**
Wetter: Montag früh −4 °C nach Regen am Sonntagabend. Klassische Glatteis-Lage. Das Tablet meldet nichts. Papa liest es abends in der Warn-App. 🔴
💡 DWD-Warnungen für den Landkreis (Hochtaunuskreis) als Fokus-Karte, Losgehzeit +X Min., Erinnerung „Gehweg streuen“ (Räum- und Streupflicht der Anlieger laut Ortssatzung) am Vorabend, Streusalz im Vorrat prüfen.

---

## Montag, 11. Januar – noch Ferien, Glatteis, Oma passt auf

**06:15 – Glatteis.**
Papa kommt verschlafen in den Flur. Fernansicht: Uhr, −4 °C, „S5 06:41 fällt aus“ (Transitous meldet `cancelled`). 🟢 Ausfall ist sichtbar.
Papa hebt den Finger: „Wann fährt die nächste?“ – Keine Abfahrts-Absicht in der Sprache. 🔴 Er muss hingehen und tippen (Unterwegs-Seite).
💡 „Wann muss ich los?“, „Fährt meine Bahn?“ mit Antwort aus Abfahrtsmonitor + Fußweg + Wetterpuffer. Und **von selbst**: Wenn Papa im Zeitfenster vor dem Tablet steht und seine Linie ausfällt, sagt es das ungefragt.

**06:20 – Gehweg.**
Papa rutscht fast auf der Einfahrt. Niemand hat gestreut. Mama (später): „Das hätte das Tablet gestern Abend sagen sollen.“ Haftungsthema, Nachbarn, Briefträger. 🔴 (siehe So.)

**08:30 – Oma kommt (Ferienbetreuung Mo/Di).**
Oma ist im System nicht vorhanden. Rollen gibt es nur `parent` und `child` (`memberRole` in `src/lib/server/db/schema.ts`). Als „Elternteil“ hätte sie volle Rechte (Mitglieder, Geräte, PINs) – will niemand. Also ist Oma „Fremde“. 🔴
Oma: „Hallo Tablet, was gibt's heute Mittag?“ – Antwort kommt (lesen ist familienweit). 🟢
Oma: „Schreib Butter auf.“ – Geht (Einkauf ohne Anmeldung?). 🟢/🟡
Oma: „Wann muss Ben morgen zum Fußball?“ – `agenda` mit „morgen“: „Morgen: Fußball Ben 16:30.“ 🟢 Aber Oma will wissen, **wer** ihn bringt (sie?). Bringen & Abholen gibt es nur für Schule (Wochentag × bring/pick), nicht für Termine wie Fußball. 🔴
💡 Gast-Rolle (Oma, Babysitterin): eigenes Gesicht/Stimme optional, darf lesen, abhaken (Medizin, Abendroutine), einkaufen, Bring-/Abhol-Aufgaben übernehmen, Push auf eigenes Handy (Gast-Link ohne Konto), zeitlich begrenzt.

**12:15 – Oma kocht aus dem Rezeptbuch.**
Oma macht Kartoffelsuppe, Hände voller Mehl/Kartoffelschalen. Kochansicht am Tablet. 🟢
Neues Konzept: Wischen in der Luft = nächster Schritt – genau das, was Oma will. Erster Versuch: Oma wischt, gleichzeitig wischt Ben im Hintergrund (spielt Flugzeug). Doppelt weiter. 🔴 Geste nur von der Person, die die Kochansicht geöffnet hat bzw. die vorne steht.
Oma: „Wie viel Majoran?“ – keine Absicht für Rezeptfragen; KI-`ask` kennt das Rezept nicht. 🔴
💡 Kochmodus mit Sprache: „Nächster Schritt“, „Wie viel Majoran?“, „Stell einen Timer für die Kartoffeln“ (Timer gibt es 🟢, aber ohne Bezug zum Schritt).

**15:00 – Kinder streiten, wer vorne sitzt.**
Oma fährt mit den Kindern zum Schwimmbad (Taunus Therme ist zu teuer, Seedammbad). „Hallo Tablet, wer ist dran mit vorne sitzen?“ – „Lina ist dran.“ 🟢 (M18, „Wer ist dran?“) Ben: Daumen runter. Ignoriert, gut.

**18:40 – Papa kommt nicht.**
S5 Stellwerksstörung, Papa 50 Minuten später. Papa schickt vom Handy eine Sprachnachricht an das Tablet. 🟢 (M26.) Das Tablet spielt sie ab, als Mama und Oma in der Küche sind – gut. Aber wann ist das? Lina fragt: „Wann kommt Papa?“ → keine Antwort. („Bin unterwegs“ hat die Familie bewusst abgelehnt, SPEC 7 – kein Ortungs-Feature. Ein manueller Status „komme ca. 19:30“ aus der Sprachnachricht/Push wäre ok.) 🟡

---

## Dienstag, 12. Januar – letzter Ferientag, erstes Hallentraining, Schulstart-Abend

**07:00 – Ruhiger Morgen.** Morgen-Fahrplan zeigt „Ferien“ 🟢. Die Ampel war wieder um 6:30 grün 🔴 (Mama hat sie inzwischen in der App für Di auf 7:30 gestellt – und muss daran denken, sie zurückzustellen).

**10:30 – Erinnerung an Fristen.**
Fokus-Karte: „TÜV Auto bis 31.01.“ (Fristenwächter 🟢). Mama, vorbeigehend, hebt den Daumen. Nichts passiert, weil die Karte keine Frage stellt. 🟡
💡 Fristen-Karte als Frage: „TÜV: Soll ich Papa eine Erinnerung schicken / einen Termin-Platzhalter anlegen?“ Daumen → Aktion.
Mama: „Hallo Tablet, welche Fristen laufen diesen Monat ab?“ – keine Fristen-Absicht. 🔴

**15:45 – Erstes Hallentraining nach der Pause (Fußball Ben 16:30, Sporthalle statt Platz).**
Mitbringliste mit Stichwort-Regel „Fußball → Hallenschuhe, Trinkflasche“ – erscheint nur im Morgen-Fahrplan (morgens), nicht 45 Min. vor dem Termin am Nachmittag. 🔴
Oma: „Hallo Tablet, was braucht Ben zum Fußball?“ – keine Antwort. 🔴
💡 Vor-Termin-Hinweis: 45 Min. vor Kinderterminen kommt von selbst „Ben, in 45 Minuten Fußball. Hallenschuhe, Flasche. Oma bringt dich.“ – mit Bring-Zuordnung für Termine.
Wer holt ab? Papa (aus dem Kalender-Titel „Fußball (P holt)“ – Mama schreibt das so, weil es kein Feld dafür gibt). 🔴

**18:30 – „Morgen ist Schule“-Abend (wichtigste Szene des Tages).**
Was das Tablet heute tut: Abendroutine erscheint (endlich passend 🟢), Lücken-Warnung für Bringen/Abholen am Vorabend: „Morgen holt niemand Ben um 14:00 ab“ – Push an beide Eltern. 🟢 (gibt es, `sendEscortGaps`.) Papa übernimmt per Push-Knopf „Ich mache das“ 🟢.
Was fehlt:

- Kein Satz „Morgen ist wieder Schule“. Das Tablet weiß es (Ferienende), sagt es aber nicht. 🔴
- Der Turnbeutel für Lina (Mi Sport) steht erst morgen früh auf der Liste. 🔴 (Pack-Liste am Vorabend fehlt.)
- Lina hat laut WebUntis Mittwoch 1.–2. Stunde Sport, nicht 3.–4. wie vor den Ferien. Die Pack-Regel ist an den **Wochentag** gebunden, nicht an die Sportstunde im Stundenplan. Fällt Sport aus (Vertretung), steht der Turnbeutel trotzdem da. 🔴 (`packList` nutzt Regeln, Termine, Wetter – keine Untis-Stunden.)
- Ranzen packen nach Stundenplan („Mittwoch: Deutsch, Mathe, Sport → Deutschheft, Mathebuch, Turnbeutel“): gibt es nicht. 🔴
- Losgehzeit: Ben hat 1. Stunde um 8:00, Lina auch. Morgen-Plan nutzt feste Losgehzeit je Wochentag und frühe Kalendertermine – nicht die erste Stunde aus Untis (`src/lib/server/morning.ts` greift nicht auf `school_lessons` zu). Fällt die 1. Stunde aus, geht Lina trotzdem zu früh los. 🔴

**19:20 – Ben will nicht ins Bett.**
Ben: „Hallo Tablet, wie lange noch bis Schlafen?“ – 🟢 (Abendroutine, Schlafenszeit). Ben macht offene Hand „Stopp“ bei der Ansage. Tablet hört auf. Gut. Dann sagt es nach 2 Minuten wieder „Ben, Zähne putzen!“ Ben: „Nerv nicht!“ 🟡
💡 Ein Kind darf Ansagen 1× aufschieben (5 Min.), danach geht eine Info an die Eltern statt nochmal laut.

**21:30 – Eltern-Absprache Mittwoch.**
Mama hat Mittwoch Homeoffice, Papa ist im Büro. Mama: „Hallo Tablet, wer bringt die Kinder morgen?“ – keine Bring-Absicht in der Sprache. 🔴 Auf dem Bildschirm unter Familie → Bringen & Abholen steht es. 🟢
💡 „Wer bringt/holt …?“, „Ich kann morgen nicht abholen“ (→ `cant`, Tausch-Anfrage, gibt es in der App) per Sprache.

---

## Mittwoch, 13. Januar – erster Schultag, Glätte, Ben wird krank

**06:30 – Ampel grün, Morgen-Fahrplan aktiv.** 🟢
Ben steht vor dem Tablet (0,5 m), Nahansicht: Fahrplan in Bildern – anziehen, frühstücken, Zähne, Ranzen, Jacke. Ben hakt ab per Daumen hoch. Neues Konzept funktioniert hier gut, _wenn_ der Daumen Ben zugeordnet wird. 🟢/💡

**07:05 – Morgenhektik, drei Leute vor dem Tablet.**
Lina mit Mütze (Gesicht halb verdeckt) wird nicht erkannt → Familienansicht. Ben steht davor und sieht seine Liste. Lina hebt den Finger: „Was muss ich mitnehmen?“ – Stimmerkennung erkennt Lina (WeSpeaker), Antwort aber nur auf dem Bildschirm für die Person, deren Ansicht gerade läuft (Ben). Verwirrung. 🔴
Papa im Hintergrund zeigt Mama „Daumen hoch“ (heißt: „Ich hab die Brotdosen“). Das Tablet hatte gerade gefragt „Ben, Zähne geputzt?“ → zählt als Ja für Ben. Ben bekommt Punkte, ohne Zähne geputzt zu haben. 🔴
💡 Gesten nur von der Person werten, deren Frage offen ist (Hand ↔ Gesicht zuordnen, und die Person muss zum Tablet schauen). Bei mehreren Personen bevorzugt Sprache („Ja“) statt Daumen.
Mitbringliste Lina: „Turnbeutel – Wie jeden Mittwoch“. Turnbeutel ist im Keller. Papa rennt. 🟡 (gestern Abend wäre besser gewesen.)

**07:20 – Glätte und Bus.**
Lina fährt mit dem Stadtbus (Linie 1) zur Schule, wenn es glatt ist (sonst zu Fuß mit ihrer Freundin). Abfahrtsmonitor: „Linie 1, 07:28, +9 Min.“ 🟢 sichtbar. Losgehzeit auf der Startseite rechnet mit Plan-Zeit? Sie zeigt „Lina: in 3 Min. los“ – mit Verspätung wäre es 12. (Prüfen: `leaveIn(d, walkMinutes, now)` nutzt Abfahrtszeit inkl. Echtzeit, wenn vorhanden. 🟢 vermutlich korrekt.)
Was fehlt: „Kommt Lina mit dem Bus rechtzeitig?“ – Ankunft vs. Schulbeginn 8:00. Das Tablet weiß Schulbeginn (Untis) und Busverspätung, verknüpft sie nicht. 🔴
💡 „Bus 9 Min. später → Lina ist 7:52 an der Schule, reicht.“ / „Reicht nicht → Mama fährt? Daumen hoch.“ (Mama ist eh im Homeoffice.)

**07:35 – Papa geht, Bahn fährt (+6). Mama bringt Ben im Auto, Scheiben vereist.** Kein Puffer. Ben 3 Minuten zu spät, erster Schultag. 🔴 (Frost-Puffer, siehe Fr.)

**11:40 – Anruf aus dem Sekretariat: Ben hat 38,9 °C, bitte abholen.**
Mama holt Ben. Zurück um 12:15. Ben legt sich aufs Sofa (Sichtweite zum Tablet, ca. 4 m).
Mama am Tablet: „Hallo Tablet, Ben ist krank.“ → Absicht `absence`, Rückfrage „Ben ist ab heute krank, bis wann?“ / „Soll ich Ben für heute als krank eintragen?“ – Daumen hoch. 🟢 (M36.) Folgen heute: Morgen-Fahrplan frei, Bringen/Abholen für Ben fällt aus, Punkte-Gutschriften angepasst. 🟢
Was **nicht** passiert:

- Papa hat das Abholen um 14:00 übernommen – bekommt er Bescheid, dass das entfällt? Ausfall setzt Ben „frei“, eine Push an Papa „Ben ist krank, Abholen entfällt“ ist nicht vorgesehen. 🔴 (Papa wäre um 13:45 losgefahren.)
- Betreuung (Nachmittags-Betreuung bis 14 Uhr) weiß nichts. Die Schule weiß es, die Betreuung nicht. 🔴
- Fußball morgen (Do) steht weiter im Kalender, ohne Hinweis. 🔴
- Bens Aufgaben „Tisch decken“ (rotierend) und Gewohnheits-Garten „Zähne putzen abends“ laufen weiter. Die Pflanze verliert einen Schritt, wenn er krank im Bett liegt (`src/lib/motivation/garden.ts` kennt keine Ausfälle). 🔴 Ben, später: „Mein Baum ist kaputt, weil ich krank bin!“ – weint.

**13:00 – Fieber und Medizin.**
Mama gibt Ibuprofen-Saft. In der App legt sie „Ibuprofen-Saft, bei Bedarf“ an (Medikamente gibt es 🟢). Abhaken am Tablet geht **ohne Anmeldung** (`kiosk/(dashboard)/health/+page.server.ts`, „auch ohne Anmeldung (Babysitter)“).
Probleme:

- Bei Bedarf ohne Mindestabstand und Tageshöchstmenge: Wenn Papa abends wieder gibt, warnt nichts, dass erst 4 statt 6 Stunden vorbei sind. 🔴
- Fieber-Verlauf: Mama will um 15 und 18 Uhr messen und notieren („38,9 – 38,2 – 39,4“), damit sie beim Kinderarzt Werte hat. Gibt es nicht. 🔴
- Ben (6) läuft ans Tablet und hakt „Ibuprofen“ ab, weil er „mithelfen“ will. Niemand merkt es. Abends meint Papa, Ben habe um 17 Uhr eine Dosis bekommen. 🔴 Sicherheit: Medizin nur von Erwachsenen (inkl. Gast/Babysitter) bestätigen lassen, Kinder nie.

**14:30 – Ben langweilt sich, will etwas hören.**
Ben vom Sofa (4 m, liegend): „Hallo Tablet, erzähl mir eine Geschichte.“ – `story` mit KI 🟢. Er liegt, das Gesicht ist schräg – Erkennung klappt nicht, Stimme ist heiser → WeSpeaker erkennt ihn nicht sicher. Geschichte kommt trotzdem (ohne Namen). 🟢
Ben: „Muss ich sterben, wenn ich Fieber habe?“ – `ask`, ASK_SYSTEM: „ruhig und altersgerecht, mit Eltern reden“. Antwort: „Nein, Fieber ist, wie dein Körper gegen die Bazillen kämpft. Sag Mama Bescheid, wenn es dir schlechter geht.“ 🟢 Gut gelöst.
💡 Kinderschutz: Solche Fragen sollten die Eltern erfahren (leise Notiz „Ben hat gefragt, ob er sterben muss“), ohne dass Ben sich überwacht fühlt – sensible Abwägung. Default: aus, Eltern können „sensible Fragen melden“ einschalten; Kinder sehen das in ihrer Ansicht.

**15:30 – Mama im Call, Ben ruft aus dem Sofa „Hallo Tablet!“** – siehe Freitag: „Leise, ich telefoniere“ fehlt. Zusätzlich: Wenn Ben schläft, sollen proaktive Meldungen leise sein. 💡 „Krank-Modus“: Tablet spricht leise oder gar nicht, solange Ben auf dem Sofa schläft (Kamera sieht liegende Person / Eltern schalten).

**16:10 – Lina kommt heim, Ansteckung.**
Lina: „Darf ich mit Ben spielen?“ – KI-`ask` ohne Daten: „Frag deine Eltern.“ 🟡
💡 Das Tablet könnte aus dem Ausfall „Ben krank seit heute, Fieber“ einen Familienhinweis zeigen: „Ben ist krank: Händewaschen, eigene Handtücher, Lina eigenes Glas“ (allgemeine Hygiene-Tipps, keine Diagnose). Und Lina beobachten lassen? → Nein, **keine** Gesundheitsschlüsse aus Kamerabildern (z. B. „Lina sieht blass aus“). Das wäre übergriffig. Nur, was Eltern eintragen.

**19:30 – „Wer bleibt morgen zu Hause?“ (Eltern-Konflikt)**
Mama hat Donnerstag 10:00 eine Präsentation vor Ort in Frankfurt, Papa hat drei Meetings, eins davon verschiebbar. Beide stehen vor dem Tablet.
Papa: „Hallo Tablet, wer von uns hat morgen weniger Termine?“ – Arbeitskalender sind nicht verknüpft (nur Familien-Kalender in FamHub), und `agenda` beantwortet das ohnehin nicht. 🔴
💡 „Wer kann?“: optional Frei/Belegt aus den Arbeitskalendern der Eltern (nur Zeiten, keine Titel), Vorschlag „Papa vormittags, Mama ab 14 Uhr, Oma Freitag?“ per Daumen bestätigen – beide Eltern müssen zustimmen. Zähler „Kinderkrankentage“ je Elternteil und Kind (Anzahl nach aktueller Regelung einstellbar), damit es fair verteilt wird.
Einigung: Papa Do Homeoffice mit Kinderkrankentag, Oma Fr (Oma ist über 70 – Mama zögert wegen Ansteckung).

**20:00 – Krankmeldung an die Schule.**
In Hessen gilt: Eltern melden das Fehlen am ersten Tag, eine schriftliche Entschuldigung folgt (Details regelt die Schule). Die Schule weiß von heute, aber Donnerstag muss Mama die Klassenlehrerin informieren. 🔴 FamHub hat dafür nichts (kein Kontakt der Klassenlehrerin außerhalb von „Nummern für Babysitter“, keine Vorlage).
💡 Krankmeldung-Assistent: Aus „Ben ist krank“ Entwurf „Sehr geehrte Frau …, Ben fehlt ab 13.01. krankheitsbedingt …“ für E-Mail/Schul-App, an Schule und Betreuung; bei Rückkehr schriftliche Entschuldigung zum Ausdrucken/Abschreiben mit allen Fehltagen; Frist „Entschuldigung abgeben bis …“ automatisch im Fristenwächter.

**02:40 (Nacht auf Do) – Fieberzacke.**
Ben 39,6. Papa im Flur, Tablet nachts nur Ampel und Uhr (gedimmt, 🟢). Papa flüstert: „Hallo Tablet, wann hatte Ben zuletzt Ibuprofen?“ – keine Medizin-Absicht; außerdem Nachtruhe. Papa muss das Handy holen. 🔴
💡 Nachts: Flüster-Antwort nur auf dem Bildschirm, nur für erkannte Eltern: „Ibuprofen zuletzt 19:10 (Mama). Nächste frühestens 01:10 – darfst geben. Paracetamol noch nicht gegeben.“ Mit Daumen hoch „Ibuprofen jetzt gegeben“ eintragen. Und bei 39,6 nur der neutrale Hinweis auf 116117 / Bereitschaftsdienst (Nummer gibt es in `health_contacts`-Vorschlägen), keine Diagnose.

---

## Donnerstag, 14. Januar – Kinderarzt, Fußball fällt aus, Elternbrief, Lina hustet

**07:00 – Morgen nur mit Lina.** Morgen-Fahrplan zeigt nur Lina, Ben „krank“ 🟢. Die Morgen-Ansage bei der ersten Bewegung: „Guten Morgen! Heute: Ben ist krank …“ – laut, Ben schläft 4 m weiter auf dem Sofa (zog nachts um). 🔴 (Krank-/Leise-Modus.)
Lina geht zu Fuß (kein Glatteis heute, +2 °C) – das Tablet sagt „Heute reicht zu Fuß“. 🟡 (Gibt es so nicht, wäre schön: Weg-Empfehlung nach Wetter.)

**08:02 – Kinderarzt.**
Papa ruft an, bekommt 10:40. „Hallo Tablet, trag ein: Kinderarzt Ben heute 10:40.“ – keine Termin-Absicht. 🔴 Papa tippt den Termin am Handy.
„Was muss ich mitnehmen?“ – Pack-Regel mit Stichwort „Kinderarzt → Gesundheitskarte, gelbes Heft“ würde greifen, erscheint aber nur in Bens Morgen-Fahrplan (und Ben ist heute „frei“ = Fahrplan aus). 🔴
💡 Mitnehmen auch für Termine von Erwachsenen bzw. für Termine im Laufe des Tages: 30 Min. vorher „Papa, für den Kinderarzt: Gesundheitskarte, gelbes U-Heft, Impfpass, Fieberwerte“ – Fieberwerte aus dem Verlauf (fehlt, siehe Mi).

**11:30 – Zurück vom Arzt: Influenza A (Schnelltest), zu Hause bis fieberfrei, Nasenspray 3× täglich für 5 Tage, Fiebersaft bei Bedarf, Wiedervorstellung, wenn Fieber über 3 Tage.**
Papa: „Hallo Tablet, Ben ist bis Montag krank.“ → `absence` verlängern 🟢.
Nasenspray mit festen Zeiten 8/13/19 Uhr und Enddatum: in der App anlegen 🟢 (Medikamente mit Zeitraum). Per Sprache „Ben bekommt Nasenspray dreimal täglich, fünf Tage“ – geht nicht. 🔴
„Wiedervorstellung, wenn Fieber über 3 Tage“ → bedingte Erinnerung; gibt es nicht. 💡 Mit Fieber-Verlauf: „Ben hat seit Mittwoch Fieber. Laut Arzt am Samstag wieder hin, wenn es bleibt.“

**12:00 – Fußball absagen.**
Fußball heute 17:00. Papa muss dem Trainer schreiben (WhatsApp-Gruppe). Das Tablet: nichts. Der Termin steht weiter, die Fokus-Karte zeigt um 16:15 „Fußball Ben in 45 Min.“ – Ben sieht es vom Sofa und weint („Ich will aber!“). 🔴
💡 Ausfall wirkt auf Termine: „Ben ist bis Mo krank. Betroffen: Fußball Do, Kindergeburtstag Paul Sa 15 Uhr. Absagen?“ – Daumen hoch → Termine bekommen „Ben fehlt“ (nicht löschen, Google-Kalender gehört dem Verein), Kontakt des Trainers/der Gastgeber mit vorbereitetem Text zum Teilen, Ausblendung der Countdown-/Vorfreude-Karten für Ben.
Kindergeburtstag Paul am Samstag: Geschenk war schon gekauft (Wunschzettel/„Ich besorge das“). Absage an Pauls Mama – auch Text-Vorschlag.

**13:30 – Lina bringt einen Elternbrief mit: Wintersporttag.**
Lina hält den Zettel vor die Tablet-Kamera: „Hallo Tablet, lies das!“ – Elternbrief-Scanner gibt es nur am Handy (`src/routes/app/letters`), nicht am Tablet. 🔴
Papa scannt mit dem Handy 🟢. Claude schlägt vor:

- Termin: Fr 29.01. Wintersporttag Klasse 4, Großer Feldberg, 8:00–13:00 🟢
- Mitbringsel am 29.01.: Schneehose, Ersatzhandschuhe, Thermoskanne mit Tee, Schlitten/Po-Rutscher 🟢
- Frist: Rückmeldeabschnitt unterschreiben + 8 € Busgeld bis Mo 18.01. 🟢 (als Frist)
  Was fehlt:
- **Ausweichtermin** „bei Schneemangel Fr 05.02.“ – nur ein Termin möglich; der zweite geht verloren oder wird ein zweiter fester Termin. 🔴
- **Geld** (8 € passend in Umschlag) ist kein eigener Typ; landet im Titel der Frist. Am Montag früh fehlt das Kleingeld. 🔴 💡 Geld-Typ: „8 € passend“ → Mitbringliste am Abgabetag + „Kleingeld da?“-Frage am Vorabend.
- **Rückmeldezettel unterschreiben**: Frist ok, aber das Tablet sagt nicht „Lina, gib Papa den Zettel zum Unterschreiben“ am Abend. 🔴
- Ein Brief für **Lina** – Claude ordnet `memberId` zu, wenn der Name im Brief steht; hier steht „Klasse 4b“ → Zuordnung über Klasse aus WebUntis fehlt. 🟡
- Ben hat **keinen** Wintersporttag (1. Klasse) – Mitbringliste darf nicht bei Ben landen. 🟢 wenn richtig zugeordnet.

**15:00 – Lina hustet, Schwimmkurs um 17:00.**
Mama (aus dem Büro, per Handy) und Papa beraten. Lina: „Hallo Tablet, ich will aber zum Schwimmen!“ – Das Tablet hat keine Meinung, soll es auch nicht. Papa entscheidet: kein Schwimmen.
Problem: Ausfall gibt es nur ganztägig (Lina war in der Schule). „Lina geht heute nicht zum Schwimmen“ → Absicht `absence` würde Lina als „krank“ ab heute eintragen – falsch, morgen ist sie vielleicht wieder ok. 🔴
💡 Ausfall für einzelne Termine („Lina fehlt beim Schwimmkurs heute“), mit Nachricht an die Kursleitung und Hinweis „Nachholtermin?“ (Kurse haben oft Nachholregeln).
Thermometer: Lina 37,8. Mama will auch Linas Werte notieren → Fieber-Verlauf je Person. 🔴

**16:20 – Lina muss Bens Aufgabe übernehmen.**
„Wer ist dran mit Tisch decken?“ – „Ben ist dran.“ Ben ist krank. Lina: „Immer ich!“ 🔴 (Rotation überspringt kranke Kinder nicht.)
💡 Bei Ausfall: Aufgaben pausieren oder an die anderen geben, mit Bonus („Lina springt für Ben ein: +5 Sterne“), Garten/Gewohnheit für die Kranktage einfrieren, Familien-Glas bekommt einen „Zusammenhalt“-Bonus-Vorschlag an die Eltern.

**17:45 – Nachbarin bringt Hühnersuppe.**
Frau K. steht im Flur, Papa holt Schalen. Das Tablet meldet von selbst (Medizin-Erinnerung 15 Min. nach 17:30? Nein, Nasenspray 19 Uhr – aber Ibuprofen-Hinweis): „Ben bekommt jetzt Ibuprofen“ oder schlimmer „Ben hat Influenza“ in Sprache. 🔴 Gesundheitsdaten laut vor Fremden.
💡 Sensible Inhalte (Gesundheit, Arzttermine, Fristen mit Geld, Elternbriefe) nur sprechen, wenn ausschließlich erkannte Familienmitglieder/Gäste mit Recht da sind; bei Fremden nur Bildschirm und neutral („Medizin-Erinnerung“).

**19:00 – Infoabend Gymnasium (Lina, Übergang Klasse 5).**
Papa sollte mit Mama hin. Mama fährt allein, Papa bleibt bei Ben. Im Kalender stand „Infoabend KFG“, ohne Bezug zur Frist „Anmeldung weiterführende Schule“ (Stichtag laut Schreiben der Grundschule). FamHub kann Fristen anlegen 🟢, aber Termine und Fristen sind nicht verknüpft („Infoabende vor der Anmeldung“). 🟡
Mama will nach dem Abend Notizen zu den Schulen festhalten (Fahrzeit, Ganztag, Sprachen) und am Wochenende mit Lina abstimmen – Abstimmungen gibt es 🟢, Notizen zur Entscheidung nicht. 💡 Entscheidungs-Board „Weiterführende Schule“ mit Kriterien und Linas Stimme.

**20:30 – Wochen-Rückblick Papa.**
Papa ist erschöpft: „Hallo Tablet, was ist morgen?“ – `agenda`: „Morgen: keine Termine.“ Falsch im Sinne von unvollständig: Oma kommt um 8 (steht nicht im Kalender, nur abgesprochen), Ben Nasenspray 8 Uhr (Medizin ist nicht Teil der Agenda), Frist Wintersport-Geld Montag, Lina Schule mit 1. Stunde Ausfall laut Untis (Push kam um 17:12 an die Eltern 🟢, Losgehzeit bleibt aber 7:30 🔴).
💡 Die Agenda-Antwort braucht den ganzen Kosmos: Kalender + Bringen/Abholen + Ausfälle + Medizin + Schule (Untis-Änderungen) + Fristen + Mitbringen + Lieferungen. Das ist die Kern-Anforderung „die App weiß alles“.

---

## Querschnitt-Beobachtungen der Woche

1. **Die Sprache weiß weniger als der Bildschirm.** Schule, Abfahrten, Bringen/Abholen, Medizin, Fristen, Elternbriefe, Vorrat sind alle als Seiten da, aber ohne Sprach-Absicht. Die KI-`ask` bekommt bewusst keine Familiendaten (ASK_SYSTEM: „Aktuelles kennst du nicht“). Das ist die größte Lücke zum neuen Konzept.
2. **„Krank“ ist nur ein halbes Ereignis.** Der Ausfall ändert Morgen, Bringen/Abholen und Punkte – aber nicht Termine, Aufgaben-Rotation, Garten, Ampel/Abendroutine, Schulmeldung, Benachrichtigung des Abholenden.
3. **Ferien/Schulstart** sind im Morgen-Fahrplan korrekt, in Ampel und Abendroutine nicht.
4. **Gesten brauchen Zuordnung Hand ↔ Gesicht ↔ offene Frage.** Sonst bestätigt der Falsche (Papa-Daumen, Lina-Daumen, Ben-Wischen).
5. **Dritte vor der Kamera** (Jule, Oma, Nachbarin): Erkennen, Einwilligung, und was laut gesagt werden darf.
6. **Lautstärke ist sozial**: Videocall, schlafendes krankes Kind, Nachtruhe – ein „Leise“-Zustand muss vom Handy und per Geste (offene Hand lang halten?) erreichbar sein.
7. **Was gut lief:** Lücken-Warnung am Vorabend mit Übernahme per Push, Ausfall per Sprache mit Rückfrage, Essensvorschläge mit Daumen, Babysitter-Startseite, Abfahrtsmonitor mit Ausfall, „Wer ist dran?“, Geschichten und kindgerechte Antworten auf schwere Fragen.
