# FamHub – Januar 2027 bei Familie Berger: Grenzfälle, Betrieb, Vertrauen

Simulation des neuen Bedienkonzepts „möglichst ohne Anfassen“ (Abstand steuert die Ansicht, Gesicht/Stimme erkennt die Person, „Hallo Tablet“ oder Zeigefinger zum Zuhören, Daumen hoch/runter = ja/nein, offene Hand = Stopp, Wischen = weiter, KI weiß alles im Familien-Kosmos, meldet sich selbst, fragt vor Änderungen nach, Kinder bestätigen nur Eigenes, Tippen ist die Notlösung).

Grundlage ist der Stand laut `docs/SPEC.md` (Meilensteine 0–44) und `docs/SECURITY-REVIEW.md`. Bei jedem Befund wurde im Code geprüft, ob es die Funktion schon gibt. Dateiangaben beziehen sich auf `/home/user/famhub`.

Besetzung: Mama (Sandra, spricht Hessisch, Google-Konto A), Papa (Markus, Google-Konto B, Pendler), Lina (9, wird am 19.01. zehn), Ben (6, PIN, kann kaum lesen), Oma Gisela (78, Grauer Star, schwerhörig, kein Mitglied in FamHub), Babysitterin Jule (17, nie eingelernt). Tablet „Flur“ (Samsung Tab, Fully Kiosk), ab 22.01. zweites Tablet „Kinderzimmer“.

---

## 1. Fr 01.01.2027, 00:40 – Silvester-Gäste und Fehlalarme

**Situation.** Acht Gäste stehen im Flur, Sekt, Musik, alle reden durcheinander. Ein Gast ruft lachend „Hallo Tablet, erzähl einen Witz!“. Das Tablet erzählt einen. Dann ruft jemand „Hallo Tablet, setz Sekt auf die Liste“ – „Sekt“ landet auf der Einkaufsliste, ohne Rückfrage, denn `shopping.add` braucht keine Anmeldung. Ein anderer Gast winkt zum Abschied mit offener Hand: Das Tablet bricht die laufende Witz-Ansage ab (Stopp-Geste). Ein Gast zeigt beim Erzählen mit dem Zeigefinger zur Decke: das Tablet piept und hört zu.

**Was fehlte.**

- Das Tablet kennt keinen „Gäste-/Party-Modus“. Sprachaktivierung durch Unbekannte ist voll wirksam für alles, was keine Anmeldung braucht (Einkaufsliste, Navigation, Witze, Fragen).
- Die Startseite zeigt in der Familienansicht (ohne Anmeldung) alles: Medikamente (Papas Blutdrucktabletten im Schnellzugriff und unter _Gesundheit_), Punkte der Kinder, Pinnwand mit „Bitte Kreditkartenabrechnung prüfen“.
- Gesten aus Versehen: Winken = offene Hand, Zeigen = Zeigefinger.

**Prüfung im Code.** `FaceWatch` erkennt Fremde nur, um danach 8 s Ruhe zu halten (SPEC M31). Es gibt keine Rolle „Gast“ (`memberRole` nur `parent`/`child`, `src/lib/server/db/schema.ts:25`). Gesundheit ist am Tablet ohne Anmeldung abrufbar (`src/routes/kiosk/(dashboard)/+page.server.ts` lädt `meds`, Schnellzugriff `quick.doses`). Gesten gibt es noch nicht.

**Vorschlag.** (a) **Fremden-/Gäste-Sicht**: Sobald unbekannte Gesichter im Bild sind oder ein Elternteil „Wir haben Besuch“ sagt, blendet das Tablet sensible Klassen aus (Gesundheit, Geld/Preise, private Termine, Nachrichten an Personen, Punkte) und nimmt Sprachbefehle nur von erkannten Familienmitgliedern an. Ende per Elternstimme oder automatisch, wenn 30 min kein Fremder mehr gesehen wurde. (b) **Gesten-Absicherung**: Gesten zählen nur, wenn eine erkannte Person zum Tablet schaut, im Abstand 0,5–2,5 m steht und die Geste ≥ 0,7 s ruhig hält; der Zeigefinger startet das Zuhören nur mit Blickkontakt.

---

## 2. Sa 02.01., 10:15 – Daumen beim Telefonieren

**Situation.** Das Tablet meldet sich von selbst: „Markus, die Zutaten für Sonntag fehlen noch. Soll ich Hackfleisch, Lasagneplatten und Ricotta auf die Liste setzen? Daumen hoch für ja.“ Papa steht telefonierend am Fenster, hebt zufällig den Daumen zum Gesprächspartner („Super, machen wir so!“). Das Tablet nimmt das als Ja und trägt ein. Im Hintergrund sagt Papa ins Telefon „Ja, ja, lösch das einfach“ – das Tablet hört nach einer Rückfrage noch nach (Nachhören ohne Aktivierungswort) und versteht „lösch das“.

**Was fehlte.** Eine Rückfrage erkennt nicht, ob die Person gerade mit dem Tablet spricht. Nachhören ohne Aktivierungswort ist bei Telefonaten gefährlich. Rückgängig per Sprache gibt es nicht (keine Absicht `undo` in `src/lib/voice/intents.ts`).

**Vorschlag.** (a) **Aufmerksamkeits-Prüfung**: Nachhören und Gesten gelten nur, wenn Gesicht der angesprochenen Person frontal zum Tablet zeigt; Telefonhaltung (Hand am Ohr) oder anderes Gerät am Ohr pausiert Nachhören. (b) **Sichtbare Rückfrage mit Countdown** (Ring, 8 s), danach verfällt sie lautlos. (c) **Rückgängig per „Zurück!“ oder Wischen nach links** für alle Aktionen der letzten 10 Minuten, mit Ansage „Ich habe Hackfleisch, Platten und Ricotta wieder gestrichen“.

---

## 3. So 03.01., 18:30 – Mama oder Oma?

**Situation.** Oma Gisela ist zum Abendessen da, trägt ihre Brille, steht neben Mama. Oma sagt: „Hallo Tablet, Ben ist morgen krank.“ (Ben hatte gehustet.) Die Stimme ähnelt Mama; die Sprecher-Erkennung arbeitet mit einer geschlossenen Menge (nur eingelernte Personen) und liefert Mama mit knapper, aber ausreichender Ähnlichkeit. Das Tablet fragt „Soll ich eintragen, dass Ben morgen krank ist?“, Oma sagt „Ja“ – eingetragen; die Bring-Punkte für Montag werden gestrichen, der Morgen-Fahrplan zeigt „🤒 krank“. Mama erfährt erst am Montagmorgen davon.

**Was fehlte.** Oma ist nicht in FamHub, also kann sie nur „falsch“ erkannt werden. Elternrechte per Stimme ohne zweite Absicherung. Keine Mitteilung an die Eltern bei Änderungen per Sprache.

**Prüfung.** `mayActByVoice` (`src/lib/server/voice/handle.ts:166`) zählt die erkannte Stimme wie eine Anmeldung. Ein Mindestabstand zum Zweitbesten existiert (SPEC M20), aber nur unter Eingelernten.

**Vorschlag.** (a) **Rolle „Großeltern/Gast“** mit eigenem Gesicht/Stimme, eigenen Rechten (Fragen, Einkaufsliste, Medizin abhaken, keine Abwesenheiten/Termine) – damit wird Oma als Oma erkannt statt als Mama. (b) **Offene-Menge-Erkennung**: Wer unter der Schwelle liegt, ist „unbekannt“, nicht „ähnlichste Person“. (c) **Änderungs-Echo**: Jede Änderung per Sprache/Geste geht als stille Mitteilung an die Eltern („Per Stimme von ‚Mama?‘ (72 %): Ben morgen krank – rückgängig?“).

---

## 4. Di 05.01., 07:20 – Morgenchaos, drei Personen vor dem Tablet

**Situation.** Lina, Ben und Mama stehen gleichzeitig vor dem Tablet. Ben ruft „Ich hab Zähne geputzt!“, Lina gleichzeitig „Hallo Tablet, was haben wir heute in der Schule?“. Die Gesichtserkennung meldet Lina an (sie steht am nächsten). Bens Satz wird als Linas Aufgabe gewertet: „Zähne putzen“ wird für Lina abgehakt, Lina bekommt 5 Punkte. Ben weint.

**Was fehlte.** Die Abstandssteuerung kennt nur „eine Person“. Wer spricht, wird aus der Gesichtsanmeldung abgeleitet, nicht aus der Stimme. Keine Möglichkeit, „Das war Ben“ zu sagen und umzubuchen.

**Prüfung.** `chores.done` benutzt `ctx.activeMember` bzw. `ctx.voiceSpeaker` (`handle.ts:494`). FaceWatch wertet eine Person aus. Rücknahme gibt es (`points_ledger.kind='undo'`), aber nur über Tippen.

**Vorschlag.** (a) **Mehrpersonen-Ansicht**: Bei 2–4 erkannten Personen teilt sich die Nahansicht in Spalten je Person (Avatar groß oben). (b) **Sprecher = Stimme, nicht nächstes Gesicht**: Schreibaktionen werden der Stimme zugeordnet; bei Widerspruch Stimme/Gesicht oder knapper Ähnlichkeit Rückfrage mit zwei großen Avataren („Lina oder Ben? Zeig mit dem Daumen“). (c) **Korrektursatz** „Das war Ben, nicht Lina“ bucht um.

---

## 5. Mi 06.01., 06:45 – Dunkler Flur, Gegenlicht

**Situation.** Papa geht im Dunkeln los, Flurlicht aus. Das Tablet ist im Nachtmodus (gedimmt amber). Gesichtserkennung scheitert. Papa sagt „Hallo Tablet, fährt die S5 pünktlich?“ – geht, weil Fragen keine Anmeldung brauchen. Um 15:30 steht Lina mit der Wintersonne im Rücken (Flurfenster) vor dem Tablet: Das Gesicht ist nur eine Silhouette, Anmeldung klappt nicht, ihre persönliche Ansicht kommt nicht.

**Was fehlte.** Kein Hinweis, warum die Erkennung nicht geht, kein automatischer Wechsel auf Stimme.

**Vorschlag.** **Erkennungs-Fallback-Kette mit Begründung**: Bildhelligkeit/Gegenlicht messen; bei schlechtem Bild Display kurz hell als „Gesichtslicht“ (Front-Aufhellung), sonst Ansage „Ich sehe dich schlecht – sag deinen Namen“, dann Stimmerkennung; PIN als letzter Schritt. Statistik in der App („Gesicht klappt nachmittags schlecht – Gegenlicht?“).

---

## 6. Do 07.01., 19:10 – Fernseher sagt das Aktivierungswort

**Situation.** Im Wohnzimmer läuft eine Kochshow, Tür offen. Ein Satz im Fernsehen („… hallo, Tablet-Generation! Wir brauchen jetzt Butter und Sahne …“) aktiviert das Tablet; „Butter“ und „Sahne“ landen auf der Einkaufsliste. Gleichzeitig läuft der Geschirrspüler. Wenig später ist die Liste beim Picnic-Warenkorb-Füllen dabei.

**Prüfung.** Aktivierungswort mit Grammatik und 5 Fehlalarmen in 480 Prüfungen (SPEC M36); Rauschunterdrückung und Rauschboden (`src/lib/voice/record.ts:47`, `NoiseFloor`). Kein Abgleich, ob ein Mensch vor dem Tablet steht.

**Vorschlag.** **Präsenz-Tor**: Das Tablet reagiert auf Sprache nur, wenn die Kamera eine Person im Bereich bis 3 m sieht (oder Bewegung in den letzten 10 s), und Schreibaktionen nur bei erkannter Familienstimme. Bei Lärm (Pegel dauerhaft hoch) zeigt das Tablet „Zu laut – zeig mir den Zeigefinger und sprich direkt zu mir“ und bevorzugt Gesten. Einkaufs-Einträge per Sprache von Unbekannten werden als „Vorschlag“ (grau) eingetragen, nicht als fester Artikel.

---

## 7. Fr 08.01., 16:00 – Babysitterin Jule, nicht eingelernt

**Situation.** Die Eltern gehen ins Kino. Mama hat den Babysitter-Modus am Handy bis 23 Uhr eingeschaltet. Jule kommt, kennt FamHub nicht. Sie fragt: „Hallo Tablet, wann muss Ben ins Bett?“ – das wird als freie Frage `ask` erkannt, die KI hat keine Familiendaten und antwortet: „Kinder in Bens Alter brauchen meist 10–11 Stunden Schlaf …“. Die Schlafenszeit steht aber in FamHub (`members.bedtime`). Ben hat eine Erdnussallergie (Hinweis im Profil) – Jule fragt „Darf Ben Erdnussflips?“ – die KI sagt „Viele Kinder essen gern Erdnussflips, achte auf Allergien.“ Gefährlich nah an einer falschen Auskunft.

**Prüfung.** `askPrompt` (`src/lib/voice/fun.ts:61`) enthält nur Frage und Zuhörer. Babysitter-Modus zeigt Hinweise und Schlafenszeit nur als Bildschirm (SPEC M25).

**Vorschlag.** (a) **Babysitter-Assistent**: Im Babysitter-Modus beantwortet das Tablet Fragen aus den Babysitter-Daten (Schlafenszeit, Allergien, Medizin, Nummern) mit Zitat der Quelle („Laut Mama: Ben geht um 19:30 ins Bett“); bei Allergie-/Gesundheitsfragen nie aus Allgemeinwissen, immer Hinweis auf Eltern. (b) **Gastzugang mit Zeitfenster** für Jule (QR-Code am Handy der Eltern, Name, bis 23 Uhr): ihre Stimme wird 10 s angelernt, damit sie Medizin abhaken und „Ruf Mama an“ nutzen kann; alles, was sie tut, landet im Protokoll.

---

## 8. Sa 09.01., 11:00 – Falscher Termin gelöscht

**Situation.** Mama tippt in der Nahansicht (Notlösung, weil es schnell gehen muss) im Kalender auf den Termin „Zahnarzt Ben“, um ihn zu verschieben, erwischt aber „Löschen“. Der Termin verschwindet sofort aus FamHub und aus Google. Ein Rückgängig gibt es nicht. Mama weiß die Uhrzeit nicht mehr.

**Prüfung.** `deleteEvent` (`src/lib/server/calendar.ts:282`) löscht lokal und markiert für Google (`deletedAt` nur als „ausstehend“). Kein Papierkorb.

**Vorschlag.** **Papierkorb für Termine (30 Tage)** mit „Wiederherstellen“ (legt bei Google neu an), Sprachbefehl „Hol den Zahnarzt-Termin zurück“, Wisch-Geste „zurück“ 10 min lang; vor dem Löschen per Sprache/Geste immer eine Rückfrage mit Titel und Uhrzeit vorlesen.

---

## 9. Mo 11.01., 07:05 – Google-Token abgelaufen, KI sagt „nichts“

**Situation.** Papas Google-Verbindung ist seit Freitag abgelaufen (Testmodus, Refresh-Token nach 7 Tagen, SPEC Abschnitt 8). Papa fragt: „Hallo Tablet, was hab ich heute?“ – Antwort: „Heute steht nichts im Kalender.“ Papa hat aber um 9 Uhr einen Kundentermin in Frankfurt, den er am Samstag in Google eingetragen hat. Er verlässt sich darauf und kommt zu spät.

**Prüfung.** `syncAccount` setzt `lastError` (`src/lib/server/calendar-sync.ts:223`). Angezeigt nur unter _App → Kalender → Einstellungen_ (`src/routes/app/calendar/settings/+page.svelte:86`). Keine Push, kein Hinweis am Tablet, die Sprachantwort `agenda` (`handle.ts:406`) kennt keinen Datenstand.

**Vorschlag.** (a) **Datenstand in Antworten**: Ist die Quelle älter als 30 min oder fehlerhaft, sagt das Tablet es dazu („Dein Google-Kalender ist seit Freitag nicht abgeglichen – ich sehe nur ältere Termine“). (b) **Verbindungswächter**: Push an genau die Person, deren Konto ausgefallen ist, mit „Neu verbinden“-Link; Tablet-Statuspunkt oben rechts (grün/gelb/rot), Sprachfrage „Ist alles in Ordnung?“ liest den Status vor. Gilt ebenso für Picnic, WebUntis, DHL, ElevenLabs, KI-Abo.

---

## 10. Mi 13.01., 17:30 – „Woher weißt du das?“

**Situation.** Das Tablet meldet sich von selbst: „Lina, morgen ist Schwimmen, denk an die Badesachen.“ Lina: „Woher weißt du das? Schwimmen ist doch ausgefallen.“ Tatsächlich: Mitbringregel „Mittwoch → Badesachen“ ist eine Wochentag-Regel; dass Schwimmen in diesem Halbjahr auf Donnerstag liegt, wurde nie geändert, und laut WebUntis fällt die Stunde aus. Das Tablet kann keine Herkunft nennen.

**Vorschlag.** **„Warum?“-Antwort zu jedem Hinweis**: Jeder Vorschlag/Hinweis trägt seine Quelle (Regel „Mittwoch: Badesachen“, angelegt von Mama am 12.09.; WebUntis-Stunde „Sport“, Ausfall). Die Frage „Woher weißt du das?“ oder Daumen runter liest die Quelle vor und bietet an: „Soll ich die Regel ändern?“ – Eltern bestätigen. Widerspruch zwischen Quellen (Regel sagt Schwimmen, Untis sagt Ausfall) wird vorab gemeldet statt still eine Seite zu wählen.

---

## 11. Do 14.01., 20:15 – Die KI erfindet einen Termin

**Situation.** Mama fragt: „Hallo Tablet, wann ist nochmal Linas Kindergeburtstag-Feier?“ Die Regeln erkennen keine passende Absicht, Claude ordnet `ask` zu. Die KI kennt keine Termine (Frage ohne Familiendaten) und antwortet ausweichend; mit etwas Pech formuliert sie „Am Samstag, den 23. Januar“, weil im Satz „Kindergeburtstag“ und im Gesprächsgedächtnis „Samstag“ vorkam. Die Feier ist tatsächlich am Sonntag, 24.01., als Termin in Mamas Kalender.

**Prüfung.** `ASK_SYSTEM` verbietet Aktuelles, hat aber keine Daten (`fun.ts:50–63`). Eine „Familienwissen“-Absicht fehlt.

**Vorschlag.** **Belegte Familien-Antworten**: Freie Fragen über die Familie werden gegen einen Index aller Familiendaten beantwortet (Termine, Countdowns, Essen, Schule, Abholen, Notizen – je mit ID). Die KI darf nur mit zitierten IDs antworten; die App prüft, dass Datum/Uhrzeit wörtlich aus dem Datensatz stammen, und zeigt die Karte des Termins groß. Ohne Beleg: „Dazu finde ich nichts.“

---

## 12. Sa 16.01., 09:00 – Internet weg

**Situation.** Die Telekom hat Störung. Das Tablet öffnet FamHub über die https-Adresse des Cloudflare-Tunnels (nötig für Mikrofon und Kamera). Ohne Internet erreicht es den Server nicht, obwohl der im Abstellraum steht. Das Tablet zeigt den letzten Stand mit Offline-Hinweis. Keine Sprachsteuerung, kein Timer per Stimme, keine Medizin-Abhaken-Synchronisierung. Ben fragt „Hallo Tablet?“ – nichts passiert, weil Sprache Server braucht.

**Prüfung.** Offline-Hinweis existiert (`src/routes/kiosk/(dashboard)/+layout.svelte:708`). LAN-Betrieb nur über http (README Z. 432), dann ohne Mikrofon/Kamera.

**Vorschlag.** (a) **Lokale https-Adresse** (eigenes Zertifikat über DNS-Challenge, Split-DNS oder `famhub.local` mit installiertem Zertifikat) als automatischer Ausweichweg des Tablets; Server prüft beim Start, ob der Tunnel steht. (b) **Offline-Kern am Tablet**: Uhr, heutige Termine, Medizinplan, Timer und Aktivierungswort laufen lokal; Antworten ohne KI nach Regeln; Ansage „Das Internet ist weg – ich kann gerade nur Uhrzeit, Timer und heutige Termine“.

---

## 13. So 17.01., 14:20 – Stromausfall, Server-Neustart

**Situation.** 40 min Stromausfall im Viertel. Tablet läuft auf Akku weiter, Mini-PC geht aus. Ein Sprach-Timer für den Kuchen (Mama, 25 min) läuft im Tablet weiter, aber die Rückfrage „Soll ich den Kuchen-Timer verlängern?“ geht ins Leere. Papas Medizin um 14:30 wird erst nach 45 min erinnert (Erinnerung im Fenster 15–180 min, holt nach). Nach dem Neustart weiß das Tablet nicht, dass es aus war; der Babysitter-Modus und Kurzgedächtnis sind leer (nur im Arbeitsspeicher). Der Server startet, die Datenbank prüft die Platte.

**Vorschlag.** **Nach-Ausfall-Bericht**: Der Server merkt sich den letzten Herzschlag; nach Neustart > 5 min Lücke meldet das Tablet „Ich war von 14:20 bis 15:00 aus. Verpasst: Papas Medizin um 14:30 (noch nicht abgehakt).“ Timer werden serverseitig mit Endzeit gespeichert und nach Wiederkehr fortgesetzt. Push an Eltern bei ungeplantem Neustart.

---

## 14. Mo 18.01., 06:30 – Fully Kiosk hängt, Akku leer

**Situation.** Über Nacht hat ein Android-Update das Tablet neu gestartet. Fully startete, aber die Freigaben für Mikrofon und Kamera waren nach dem WebView-Update weg. Das Tablet zeigt die Startseite, reagiert aber nicht auf „Hallo Tablet“. Niemand merkt es bis zum Abend. Zwei Tage später: Das Netzteil steckt locker, das Tablet geht bei 0 % aus; die Eltern merken es erst, als Ben fragt, warum die Ampel nicht grün wird.

**Prüfung.** Geräteliste zeigt „Zuletzt aktiv“ (`src/routes/app/devices/+page.svelte:105`), FaceWatch zeigt „Kamera aus“. Keine Push, kein Selbsttest, keine Akku-Abfrage (`fully.getBatteryLevel` wird nicht genutzt; einzige Fully-Funktion ist `textToSpeech`).

**Vorschlag.** (a) **Selbsttest nach jedem Start**: Mikrofon, Kamera, Lautsprecher, Aktivierungswort, Bewegungserkennung, Uhrzeit; Ergebnis an Server, bei Fehlern Push „Tablet Flur: Mikrofon gesperrt – so geht’s“. (b) **Geräte-Wächter**: Push, wenn ein Tablet in der Wachzeit > 20 min nicht meldet, Akku < 20 % oder nicht lädt; Neustart von Fully per App (Fully-Remote-Admin). (c) Akkuschonung: Hinweis, Laden zwischen 40–80 % zu halten (Smart-Plug oder Samsung „Akku schützen“).

---

## 15. Di 19.01., 07:00 – Linas 10. Geburtstag und die Begrüßung

**Situation.** Lina wird zehn. Die Begrüßung per Gesicht sagt „Alles Gute, Lina!“ – schön. Ben will eine Überraschung, ruft „Hallo Tablet, zeig Lina ihre Geschenke!“ – das Tablet zeigt nichts (gut, Geschenkideen werden der beschenkten Person nie geliefert, SPEC M26). Am Nachmittag fragt Ben „Hallo Tablet, was schenkt Papa Lina?“ – als `ask` geht die Frage an die KI, die nichts weiß (gut).

Aber: Lina will ab jetzt, dass ihre Termine („Treffen mit Emma“, „Kieferorthopäde“) nicht mehr groß in der Familienansicht stehen, wenn Ben oder Besuch davorsteht. Und sie möchte, dass Sprachnachrichten an sie (von Mama) nur sie abspielen kann.

**Prüfung.** `voiceForDevice` (`src/lib/server/together.ts:646`) liefert dem Tablet alle Sprachnachrichten ohne Empfängerprüfung; jeder vor dem Tablet kann Linas Nachricht abspielen. Kalender-Filter „nur für mich“ (`calendar_filters`) gehören der Person, aber Kinder haben kein Handy-Konto, um sie anzulegen.

**Vorschlag.** **Privatsphäre wächst mit**: Ab einstellbarem Alter (z. B. 10) eigene „privat“-Markierung für Termine/Nachrichten des Kindes; private Inhalte erscheinen nur in Linas Nahansicht nach Erkennung, in der Familienansicht als „Lina: Termin 15–16 Uhr“. Sprachnachrichten an eine Person spielen nur nach Erkennung dieser Person. Lina kann per Stimme sagen „Das ist privat“ – gilt für das gerade Besprochene.

---

## 16. Mi 20.01., 21:30 – Überraschung für Mamas 40.

**Situation.** Papa plant Mamas 40. Geburtstag (Februar) als Überraschungsfeier. Er legt in seinem Google-Kalender „Restaurant Sonnenhof reservieren – Überraschung Sandra“ an und setzt einen Titelfilter „Überraschung“ → nur für mich. Er setzt „Sekt 12 Fl.“ auf die Einkaufsliste. Am nächsten Morgen: Die proaktive KI-Begrüßung sagt zu Mama „Guten Morgen Sandra, Sekt steht übrigens auf der Liste – feiert ihr was?“. Und die Flaschenpost-Summe zeigt „12 Fl. Sekt“. Außerdem hört Ben, wie Papa am Tablet fragt „Hallo Tablet, wie viele Tage noch bis Mamas Party?“ – das Tablet antwortet laut (Countdown).

**Prüfung.** Geheime Geschenkideen existieren (`gift_ideas`, `together.ts:523`), Kalenderfilter nach Titelmuster existieren. Kein „geheim vor Person X“ für Einkaufsartikel, Countdowns, Notizen; keine Prüfung, wer gerade mithört.

**Vorschlag.** **„Geheim vor …“ als durchgängige Eigenschaft** (Termin, Countdown, Einkaufsartikel, Pinnwand, Geschenk): erscheint nicht, wenn die betroffene Person erkannt im Raum ist, wird nie in Begrüßung/KI-Kontext für sie verwendet, Einkaufsartikel nur auf Papas Handy-Liste. Sprachantworten zu geheimen Dingen nur, wenn ausschließlich Berechtigte erkannt sind, sonst: „Das sag ich dir lieber am Handy“ + Push.

---

## 17. Fr 22.01., 18:00 – Zweites Tablet im Kinderzimmer

**Situation.** Ein altes Tab wird im Kinderzimmer aufgehängt, für Abendroutine, Ampel und Geschichten. Beim Koppeln bekommt es denselben Familienstatus wie das Flur-Tablet: Es zeigt Pinnwand, Medizin der Eltern, Einkaufspreise; die Begrüßung per Gesicht spricht um 20:45 laut „Hallo Markus, noch wach?“, als Papa zum Gute-Nacht-Sagen reinkommt – Ben wacht auf. Die Morgen-Ansage startet um 6:30 bei Bewegung im Kinderzimmer, obwohl Ben noch schläft und sich nur umdreht. Ein Sprachbefehl im Flur und einer im Kinderzimmer kommen gleichzeitig.

**Prüfung.** `devices` hat nur Name, Token, aktive Person, zuletzt gesehen (`schema.ts:228`). Alle Einstellungen (Nachtruhe, Kamera, Begrüßung, Start-Bereiche) sind familienweit.

**Vorschlag.** **Geräteprofile je Tablet**: Raum, sichtbare Bereiche, zugelassene Personen, eigene Nachtruhe/Lautstärke, Kamera/Mikro/Begrüßung an/aus, Morgen-Ansage nur nach Aufstehzeit, Flüstermodus. Einrichtungs-Assistent „Neues Tablet“ mit Vorlagen „Flur/Küche“, „Kinderzimmer“, „Wohnzimmer“ und QR-Code für Fully-Einstellungen.

---

## 18. Sa 23.01., 10:30 – Neues Tablet einrichten nach Defekt

**Situation.** Das Flur-Tablet fällt runter, Display gebrochen. Ein neues wird gekauft. Papa koppelt es neu: Fully-Einstellungen (Motion, Webcam, Mikro, Kiosk-PIN, Autostart, Bildschirm-an) muss er aus der README abtippen, 40 min. Die biometrischen Merkmale der Familie bleiben auf dem Server (gut), aber das neue Tablet hat eine andere Kamera: Erkennungsquote sinkt, Ben wird oft nicht erkannt. Das alte Tablet hat noch ein gültiges Geräte-Token und liegt kaputt im Müll.

**Prüfung.** Kopplung per Code/QR existiert, Widerrufen in `src/routes/app/devices/+page.server.ts:50`.

**Vorschlag.** (a) **Umzug alt → neu**: „Ersetzt Tablet Flur“ übernimmt Geräteprofil und widerruft das alte automatisch. (b) **Fully-Konfiguration als Datei/QR** aus FamHub erzeugen (Fully kann Einstellungen importieren). (c) **Nachlernen**: Nach Gerätewechsel sammelt das Tablet bei sicheren Erkennungen (PIN + Gesicht) neue Merkmale, damit die Quote wieder steigt; App zeigt „Ben wird an Tablet Flur zu 60 % erkannt – kurz neu einlernen?“.

---

## 19. Sa 23.01., 22:00 – Handy verloren

**Situation.** Mama verliert ihr Handy im Kino. Die FamHub-PWA ist angemeldet, hat den letzten Stand offline (bis 7 Tage, mit Termine, Einkauf, Pinnwand, Gesundheit) und bekommt Push mit Inhalten („💊 Ben: Antibiotikum 20 Uhr“). Papa will Mamas Handy aus FamHub werfen – geht nicht; er kann nur das Tablet widerrufen. Mama kann sich am Laptop anmelden und das Passwort ändern (beendet alle anderen Sitzungen). Ob dabei auch die Push-Abos des verlorenen Handys verschwinden, sieht sie nirgends.

**Prüfung.** Passwortwechsel beendet andere Sitzungen (SECURITY-REVIEW, „Geprüft“). Keine Liste eigener Sitzungen/Geräte, keine Möglichkeit für das andere Elternteil.

**Vorschlag.** **„Handy verloren“**: Sitzungsliste je Person (Gerät, zuletzt aktiv, Ort grob) mit „Abmelden“; das andere Elternteil darf Sitzungen eines Erwachsenen der Familie sperren (mit Mitteilung an diesen); Push-Abos des Geräts werden gelöscht, PWA-Cache wird beim nächsten Kontakt gelöscht; am Tablet per Elternstimme: „Hallo Tablet, Mamas Handy ist weg“ → Rückfrage → Sperre.

---

## 20. So 24.01., 15:00 – Kindergeburtstag, Lärm, Kinder winken

**Situation.** Zehn Kinder im Flur, Linas Feier. Kinder entdecken: Wenn man den Zeigefinger hebt, piept das Tablet. Sie heben alle Finger, rufen „Tablet, mach Pupsgeräusch“, „Tablet, setz 100 Lollis auf die Liste“. Ein Kind macht Daumen hoch bei Bens Rückfrage „Soll ich Ben 50 Punkte für das Glas …“ Die Regel „Kinder bestätigen nur Eigenes“ greift nicht, weil die Geste keiner Person zugeordnet wird – es zählt nur „Daumen hoch im Bild“.

**Vorschlag.** (a) **Gesten nur von der Person, die gefragt wurde** (Gesicht und Hand müssen zusammengehören – Hand-Skelett der erkannten Person), sonst ignoriert. (b) **Party-Modus per Elternstimme** („Wir feiern“): Sprache und Gesten nur für Eltern, Tablet zeigt Countdown zur Torte, Fotos, Musik. (c) Rate-Limit für Sprachbefehle von Unbekannten (z. B. 3 je 10 min), Einkaufs-Einträge von Fremden nur als Vorschlag.

---

## 21. Mo 25.01., 07:40 – Ben kann nicht lesen

**Situation.** Ben steht allein vor dem Tablet. Das Tablet fragt „Ben, soll ich ‚Ranzen packen‘ abhaken?“ – als Text mit kleinem Daumen-Symbol, Ansage über Lautsprecher, während der Geschirrspüler pumpt. Ben versteht nur „Ben“. Er macht Daumen runter, weil er unsicher ist; das Tablet wertet das als „nein“ und fragt nicht nochmal. Der Fahrplan bleibt offen, Ben kommt zu spät.

**Prüfung.** „Uhrzeiten und Erklärungen“ für Kinder abschaltbar (SPEC M24), Bilder im Fahrplan (M16).

**Vorschlag.** **Bild-Rückfragen für Nicht-Leser**: Rückfrage als großes Bild der Aufgabe + animierter grüner Daumen/roter Daumen, Ansage lauter und langsamer bei Kindern unter 7, „Nochmal sagen“-Geste (Hand ans Ohr). Daumen runter bei Kindern → „Was meinst du?“ statt endgültigem Nein.

---

## 22. Di 26.01., 11:00 – Oma allein zu Hause, sieht und hört schlecht

**Situation.** Oma passt auf den kranken Ben auf. Sie will wissen, wann Ben das Antibiotikum bekommt. Die Medizin-Kachel ist klein, die Schrift 16 px, Oma hat keine Lesebrille dabei. Sie fragt laut „Tablet! Wann kriegt der Bub seine Medizin?“ – kein Aktivierungswort, nichts passiert. Mit „Hallo Tablet“ klappt es, aber die Antwort kommt schnell und leise, Oma versteht „… um zwölf …“ nicht, fragt „Wie bitte?“ – Wiederholung gleich schnell.

**Prüfung.** Sprachausgabe mit festem Tempo (`src/lib/server/voice/tts.ts:70` `speed: 1`), keine personenbezogene Schriftgröße/Lautstärke.

**Vorschlag.** **Barrierefreiheits-Profil je Person** (auch für Gäste/Oma): Schriftgröße ×1,5–2 bei Erkennung, hoher Kontrast, Sprechtempo 0,8, Lautstärke +, jede Ansage zusätzlich groß als Untertitel. „Wie bitte?“ wiederholt langsamer und lauter. Alternatives Aktivierungswort je Familie („Tablet!“) plus Bewegung zum Tablet + Blickkontakt als Aktivierung.

---

## 23. Mi 27.01., 18:45 – Mama spricht Hessisch

**Situation.** Mama: „Hallo Tablet, mir brauche noch Weck un Grie Soß un e Flasch Äppler.“ Whisper liefert „Mir brauchen noch Weck und grüne Soße und eine Flasche Äppler“. „Weck“ wird als Artikel „Weck“ (Einmachglas-Marke) eingetragen, „Äppler“ unbekannt. Picnic findet nichts. Mama korrigiert am Handy auf „Brötchen“ und „Apfelwein“ – beim nächsten Mal passiert dasselbe.

**Prüfung.** Whisper bekommt einen Prompt (`src/lib/server/voice/stt.ts:52`); `shopping_aliases` speichern andere Suchbegriffe für Picnic/Angebote (SPEC M39/40), lernen aber nicht aus Korrekturen am Artikelnamen.

**Vorschlag.** **Familien-Wörterbuch, das aus Korrekturen lernt**: Wird ein per Sprache eingetragener Artikel innerhalb eines Tages umbenannt, merkt sich FamHub „Weck → Brötchen“ (für diese Sprecherin) und nutzt es künftig; Wörterbuch in der App pflegbar, Dialektbegriffe fließen in den Whisper-Prompt. Rückfrage bei Unsicherheit mit Bild: „Meinst du Brötchen?“ (Daumen).

---

## 24. Do 28.01., 20:00 – Eltern streiten über den Kalender

**Situation.** Papa trägt am Tablet per Sprache „Samstag 10 Uhr Ben Fußballturnier Oberursel“ ein (Absicht existiert so nicht, Claude ordnet `unknown` zu; Papa tippt es dann ein). Mama hat Samstag 10 Uhr „Yoga“ und soll laut Bringen-Plan Ben fahren. Keiner merkt den Konflikt. Samstag 9:40 Streit: „Wer hat das eingetragen?“ – „Du hast mir nichts gesagt!“. Ein Protokoll, wer wann was eingetragen hat, gibt es nicht.

**Prüfung.** Keine Überschneidungs-Prüfung (kein Treffer für overlap/Konflikt in `src/lib`), kein Aktionsprotokoll (nur `points_ledger`). Sprach-Absichten kennen keine Termine anlegen (`intents.ts`).

**Vorschlag.** (a) **Konfliktwächter**: Beim Anlegen und nachts prüft FamHub Überschneidungen zwischen Terminen der Beteiligten und mit Bringen/Abholen; meldet „Samstag 10 Uhr: Turnier Ben, aber Mama hat Yoga und ist zum Bringen eingetragen – soll ich Papa als Fahrer vorschlagen?“ (Daumen). (b) **Änderungs-Protokoll** je Familie: wer (erkannte Person + Sicherheit), wie (Stimme, Geste, Tippen, App, Google), wann, was vorher/nachher; in der App filterbar, jede Zeile rückgängig. (c) **Termin per Sprache anlegen** mit vorgelesener Zusammenfassung und Bestätigung; Termine anderer Erwachsener nur als Vorschlag an diese.

---

## 25. Fr 29.01., 13:00 – Picnic-Login abgelaufen, „Bestellung“ gewünscht

**Situation.** Papa sagt: „Hallo Tablet, bestell den Wocheneinkauf bei Picnic.“ Keine Absicht dafür; Claude antwortet als `ask`: „Das kann ich leider nicht, schau in der App.“ In der App: Picnic-Sitzung beendet („bitte neu verbinden“), seit Dienstag. Die Lieferung für Samstag fehlt, niemand wurde benachrichtigt.

**Prüfung.** `picnic.ts:547` setzt `lastError`, angezeigt in `src/routes/app/shopping/picnic/+page.svelte:59`. Keine Push.

**Vorschlag.** (a) Verbindungswächter (siehe 9) auch für Picnic mit Push vor dem gewohnten Bestelltag. (b) **„Warenkorb füllen“ per Sprache** mit vorgelesener Zusammenfassung (Artikelzahl, Summe, Lieferfenster) und Daumen-Bestätigung durch ein Elternteil; Bezahlen bleibt bewusst in der Picnic-App (Schutz vor ungewollten Bestellungen). Ansage „Bestellen musst du in der Picnic-App, ich habe dir den Link geschickt.“

---

## 26. Sa 30.01., 03:10 – Nachts: Ben muss aufs Klo

**Situation.** Ben geht nachts durch den Flur. Bewegung weckt das Display; im Nachtmodus gedimmt amber, Ampel rot. Ben hat Angst, ruft leise „Mama?“ – das Tablet reagiert nicht (kein Aktivierungswort). Er hebt den Zeigefinger (hat er tagsüber gelernt) – das Tablet piept laut, Lautstärke wie tagsüber. Papa wacht auf, genervt.

**Prüfung.** Nachtmodus mit Ampel und Helligkeit (`src/lib/daypart.ts`, SPEC M27), FaceWatch nachts aus.

**Vorschlag.** **Nachtlicht- und Kinder-Hilfe-Modus**: In der Nachtruhe nur warmes Orientierungslicht bei Bewegung, Töne leise oder aus, Sprache nur flüsternd; ein Kind kann „Mama“/„Papa“ rufen oder die offene Hand 3 s zeigen → stille Push an das gewählte Elternteil („Ben ist im Flur wach“). Keine Begrüßung, keine Morgen-Ansage vor der Aufstehzeit.

---

## 27. So 31.01., 10:00 – Speicher voll, Backup-Test

**Situation.** Der Mini-PC hat 128 GB. Fotos (Bildschirmschoner, max. Anzahl je Familie), Sprachnachrichten (7 Tage), Docker-Images alter Versionen, 14 tägliche Backups und Whisper-Modelle füllen die Platte. Postgres stoppt bei 100 %; das Tablet zeigt „Server antwortet nicht“. Papa will das letzte Backup zurückspielen, merkt dabei: Backups liegen auf derselben Platte, unverschlüsselt, mit Google-Tokens und Schlüssel (README Z. 587). Wiederherstellen überschreibt alle Familien der Instanz; nur ein versehentlich gelöschtes Rezept wiederholen geht nicht.

**Prüfung.** Backup-Dienst lokal, 14 Tage (README Z. 572–588); `healthz` prüft nur die DB (`src/routes/healthz/+server.ts`). Keine Plattenplatz-Überwachung.

**Vorschlag.** (a) **Statusseite + Push** für Eltern/Admin: freier Speicher, Alter des letzten Backups, letzter erfolgreicher Wiederherstellungstest, Zertifikat/Tunnel, Dienste. Warnung ab 85 %. (b) **Externes, verschlüsseltes Backup** (rclone/NAS/S3) mit Passwort, monatlicher automatischer Wiederherstellungstest in eine Wegwerf-DB. (c) **Export/Wiederherstellen je Familie** und Papierkorb je Bereich (Rezepte, Termine, Aufgaben, Listen) für kleine Unfälle.

---

## Querschnitt: Was sich durch den Monat zieht

1. **Die App weiß nicht, wie sicher sie ist.** Ob Erkennung, Datenstand oder KI-Antwort – nirgends steht „wie sicher“ und „woher“. Ein gemeinsames Konzept „Beleg + Sicherheit + Stand“ für jede Antwort und jede Aktion würde Vertrauen schaffen und Fehler auffangen.
2. **Rückgängig fehlt außer bei Punkten und „Wer ist dran?“.** Ohne Anfassen ist Rückgängig per Stimme/Geste noch wichtiger als bei Touch.
3. **Wer im Raum ist, zählt für Privatsphäre.** Das neue Konzept erkennt Personen ohnehin – also sollte die Sicht nicht nur „wer steht vorn“, sondern „wer ist alles da“ berücksichtigen (Gäste, Kinder, Beschenkte).
4. **Betrieb ist unsichtbar.** Ausfälle (Google, Picnic, Tablet, Platte, Backup) landen nur in Einstellungsseiten. Ein Statuspunkt am Tablet und gezielte Push lösen viel.
5. **Rollen sind zu grob.** Eltern/Kind reicht nicht für Oma, Babysitterin, Gäste und ein älter werdendes Kind.
