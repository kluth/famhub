# FamHub – Spezifikation (MVP)

Stand: 2026-12-20 · Ergebnis des Anforderungs-Interviews

## 1. Vision

Ein Familiendashboard, das im **Kioskmodus auf einem Samsung Galaxy Tab A11+** (11", 1920×1200, Querformat) an zentraler Stelle hängt. Die Eltern pflegen es zusätzlich per Handy (PWA). Ein selbst gehosteter Server kann **mehrere Familien** bedienen, die nur auf Einladung dazukommen.

## 2. Getroffene Entscheidungen

| Thema               | Entscheidung                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| Hosting             | Hybrid: selbst gehostet auf **Mini-PC/Heimserver** (Docker), von außen erreichbar                         |
| Externer Zugang     | **Eigene Domain + Cloudflare Tunnel** (HTTPS, keine Portfreigabe)                                         |
| Mandanten           | **Echte Multi-Familie**: mehrere Familien, strikt getrennte Daten                                         |
| Onboarding Familien | **Nur auf Einladung** durch den Server-Admin                                                              |
| Auth                | **Eltern:** E-Mail/Passwort (optional Google) · **Am Tablet:** Avatar + **PIN** · **Kinder:** ohne E-Mail |
| Kalender            | **Google Kalender, Zwei-Wege-Sync**                                                                       |
| Aufgaben            | **Punkte + Belohnungen** (Eltern legen Belohnungen fest, Kinder lösen ein)                                |
| Einkaufsliste       | **Mehrere Listen, Kategorien/Gang-Sortierung, Vorschläge/Verlauf**                                        |
| Push (Handys)       | **Termin-Erinnerungen, Aufgaben/Belohnungen, Pinnwand**                                                   |
| Kinder-UI           | **Gemischt**: auch für Kleinkinder, also Icons und Bilder, wenig Text                                     |
| Ruhemodus           | **Aufwachen bei Bewegung** (Frontkamera über Fully Kiosk)                                                 |
| Sprache             | **Deutsch**, i18n-fähig                                                                                   |
| Tech-Stack          | von Claude gewählt (siehe Abschnitt 6)                                                                    |

## 3. Rollen und Authentifizierung

### Rollen

- **Server-Admin**: verwaltet die Instanz, erzeugt Einladungen für neue Familien und kann Familien sperren.
- **Elternteil (Familien-Admin)**: verwaltet Mitglieder, Geräte, Belohnungen und Kalenderverknüpfungen.
- **Kind**: hakt Aufgaben ab, löst Belohnungen ein, schreibt auf die Pinnwand und in die Einkaufsliste. Termine darf es nicht löschen.

### Abläufe

1. **Familie anlegen**: Der Server-Admin erzeugt einen Einladungslink. Das erste Elternteil registriert sich damit und legt die Familie an.
2. **Mitglieder**: Eltern laden weitere Erwachsene per E-Mail-Link ein. Kinder werden als **Profil ohne Login** angelegt (Name, Avatar, Farbe, PIN).
3. **Tablet koppeln**: Das Tablet zeigt einen Kopplungscode (bzw. QR-Code). Ein Elternteil bestätigt ihn am Handy. Das Tablet erhält dann ein langlebiges, widerrufbares **Geräte-Token**, das an die Familie gebunden ist. Ein Benutzerlogin auf dem Tablet gibt es nicht.
4. **Am Tablet handeln**: Die Ansicht ist familienweit lesbar. Für schreibende oder persönliche Aktionen tippt man den Avatar an und gibt die PIN ein. Wer Gesicht oder Stimme eingelernt hat, kann statt der PIN in die Kamera schauen oder etwas sagen (optional, je Familie abschaltbar). Nach Inaktivität fällt die Sitzung automatisch auf die Familienansicht zurück.
5. **Sicherheit**: PIN-Versuche werden begrenzt (Rate-Limit), Passwörter mit Argon2 gehasht, Geräte und Sitzungen lassen sich widerrufen. Jede Abfrage ist auf die Familie (`family_id`) beschränkt.

## 4. MVP-Funktionen

### 4.1 Startbildschirm (Kiosk)

- Große Uhr, Datum, **Wetter** (Open-Meteo, Standort pro Familie)
- „Heute“: Termine von heute und morgen, „Wer ist dran?“
- „Im Blick“: das gerade Wichtigste groß in der Mitte, höchstens drei weitere Hinweise daneben (Termine, Abholen, Tonne, Essen, Countdowns, Aufgaben, Familien-Glas – nach Uhrzeit gewichtet)
- Pinnwand (kompakt)
- Personenleiste mit Avataren und Punkteständen
- Navigation: Kalender · Aufgaben · Einkauf · Pinnwand

### 4.2 Familienkalender

- Tages-, Wochen- und Monatsansicht, eine **Farbe pro Person**
- **Zwei-Wege-Sync mit Google**: Jedes Elternteil verknüpft sein Google-Konto per OAuth und ordnet seine Kalender Personen zu (z. B. „Fußball Ben“ → Ben).
- Abgleich: Lokale Änderungen gehen sofort zu Google. Änderungen aus Google holt FamHub alle 5 Minuten für das Fenster von 30 Tagen zurück bis ein Jahr voraus. Abgeglichen wird über `etag`, und was bei Google gelöscht wurde, verschwindet auch lokal.
  _Umgesetzt ist Polling statt `syncToken` und Push-Kanälen. Das ist für eine Familie schnell genug und braucht keinen öffentlich erreichbaren Webhook._
- Termine am Tablet oder Handy anlegen und bearbeiten; sie werden in den zugeordneten Google-Kalender geschrieben.
- Erinnerungen per Push (30 Minuten vorher, ganztägige Termine um 7 Uhr)

### 4.3 Aufgaben/Ämtli mit Punkten

- Aufgaben einmalig oder wiederkehrend (täglich, an bestimmten Wochentagen, wöchentlich), pro Person oder rotierend
- **Icon bzw. Bild pro Aufgabe** (für Kleinkinder), Punktwert pro Aufgabe
- Abhaken am Tablet nach Avatar und PIN, mit kurzer Animation als Belohnung
- **Punktekonto** als Buchungsjournal (Ledger), damit Änderungen nachvollziehbar sind
- **Belohnungen**: Eltern legen fest, was es gibt und was es kostet (z. B. „30 min Tablet = 50 Punkte“). Das Kind löst ein, und die Eltern bekommen eine Push-Nachricht.

### 4.4 Einkaufslisten

- **Mehrere Listen** (Supermarkt, Drogerie, …)
- **Kategorien/Gang-Sortierung** mit automatischer Zuordnung über einen Artikelkatalog, der dazulernt
- **Vorschläge/Verlauf**: Häufig gekaufte Artikel lassen sich mit einem Tipp wieder hinzufügen.
- Echtzeit-Abgleich zwischen Tablet und Handys (die Liste wird beim Einkaufen am Handy genutzt)

### 4.5 Pinnwand

- Kurze Nachrichten an die Familie, optional mit Ablaufdatum und anheftbar
- Optional mit Foto: am Tablet mit dessen Kamera (Countdown, Vorschau, Front- oder Rückkamera), am Handy mit Kamera oder Galerie; mit Foto darf der Text fehlen
- Push an die Handys der Erwachsenen (außer an den Absender)

### 4.6 Kiosk-Betrieb

- **Fully Kiosk Browser (Plus-Lizenz)** auf dem Tab A11+: Autostart, Display bleibt an, Kioskmodus gesperrt, **Bewegungserkennung weckt das Display**, Fernverwaltung
- Die App ist touch-optimiert (große Touch-Ziele, kein Hover) und läuft dauerhaft ohne Speicherlecks. Reißt die Verbindung ab, verbindet sie sich selbst neu.

## 5. Bewusst nicht im MVP (später)

Foto-Diashow · Home-Assistant-Integration · weitere Sprachen · Taschengeld · Bestätigung erledigter Aufgaben durch Eltern

## 6. Technische Architektur (Vorschlag)

- **Frontend und Backend**: SvelteKit 3 / Svelte 5 (TypeScript, adapter-node) als eine App, auch als PWA für die Handys. Gründe: leichtgewichtig und flüssig auf dem Mid-Range-Tablet, wenig Boilerplate.
- **Datenbank**: PostgreSQL mit dem ORM Drizzle
- **Auth**: eigene, schlanke Umsetzung (Sitzungen in Postgres, Argon2id, Tokens nur als SHA-256 gespeichert). Better Auth wurde verworfen: Geräte-Kopplung, PIN-Profile für Kinder ohne Konto und die Mandantentrennung wären ohnehin Eigenbau gewesen. Google-OAuth (mit PKCE) wird nur für den Kalender genutzt, nicht als Login.
- **Echtzeit**: Server-Sent Events (`/events`), Event-Bus im Prozess. Der Client lädt bei einer Änderung nur die betroffenen Daten neu.
- **Push**: Web Push (VAPID) über die PWA; funktioniert auf Android und auf iOS ab 16.4 bei installierter PWA
- **Hintergrundjobs**: Kalender-Abgleich, Erinnerungen und Aufräumen laufen als Timer im App-Prozess (eine Instanz pro Server, daher ohne Job-Queue). Wiederkehrende Aufgaben brauchen keinen Job: Sie werden beim Anzeigen aus der Regel berechnet.
- **i18n**: Paraglide ist eingerichtet. Die Texte stehen in M0 noch direkt im Code und werden ausgelagert, sobald eine zweite Sprache dazukommt.
- **Betrieb**: Docker Compose (App, Postgres, cloudflared) auf dem Mini-PC; tägliche Backups mit `pg_dump`
- **Sprache**: Das Aktivierungswort erkennt Vosk (WebAssembly, deutsches Small-Modell) im Browser, weil die WebView von Fully keine Web Speech API hat. Den Satz danach erkennt Whisper (speaches, optionaler Compose-Dienst). Die Intents werden regelbasiert erkannt (unscharfer Abgleich mit Namen, Aufgaben, Listen). Ein kurzes Gedächtnis je Tablet (3 Minuten, nur im Arbeitsspeicher) löst Nachfragen auf. Optional bestimmt Claude (Anthropic-SDK, strukturierte Ausgabe, Aufwand „low“, bei Opus/Sonnet mit serverseitigem Ausweichmodell) die Absicht aus Satz, Verlauf und Familiendaten; die App prüft jede ID und führt wie bisher selbst aus. Fällt Claude aus oder antwortet nach 8 Sekunden nicht, gelten die Regeln. Wo der Browser selbst Sprache erkennt und kein Whisper eingerichtet ist, wird die Browser-Erkennung genutzt. Optional übernimmt ElevenLabs (Scribe) die Erkennung. Antworten liest der Server vor (Piper im Whisper-Dienst oder ElevenLabs, MP3), das Tablet spielt sie über den laufenden AudioContext ab; Fully/Browser-Sprachausgabe ist der Ersatz.

### Datenmodell (Skizze)

`users` · `families` (inkl. verschlüsseltem DHL-Schlüssel, Postleitzahl und Märkte für Angebote, Postleitzahl für Flaschenpost, Bildschirmschoner und Nachtruhe, Sprachsteuerung: Erkennung, Ausgabe, verschlüsselter ElevenLabs-Schlüssel, Nachhören, verschlüsselter Anthropic-Schlüssel und Modell, Morgenansicht: Vorlauf, Wetter-Tipps, Ansage, Bundesland, Pollen-Gebiet, Giftnotruf, Babysitter-Hinweis und -Modus bis) · `sessions` · `members` (Rolle, Avatar, Farbe, PIN, Mitteilungs-Einstellungen, Sprach-Freigabe, Bereiche der Tablet-Startseite, Pollen-Allergien, Hinweise und Schlafenszeit für den Babysitter; Eltern mit `user_id`) · `invites` · `devices` · `device_pairings` · `posts` · `post_photos` (Foto einer Nachricht: verkleinert und Vorschau, verschwindet mit ihr) · `shopping_lists` · `shopping_items` (inkl. übernommenem Angebot: Markt, Preis, letzter Tag) · `shopping_catalog` (gelernte Kategorien, Häufigkeit, eigener letzter Preis) · `shopping_purchases` (wann was abgehakt wurde, für den Kaufrhythmus, ein Jahr lang) · `restock_snoozes` (Nachkauf-Vorschlag „nicht jetzt“ bis) · `pantry_items` (Vorrat: Name, Menge, Strichcode, Mindesthaltbarkeit) · `barcode_names` (gemerkte Strichcodes der Familie) · `picnic_accounts` (verschlüsselter Picnic-Sitzungsschlüssel, kein Passwort; Land, Name, letzter Fehler) · `picnic_products` (gemerkte Picnic-Produktwahl je Artikel) · `flaschenpost_products` (gemerkte Flaschenpost-Kiste je Artikel: Artikelnummer, Gebinde) · `untis_accounts` (WebUntis-Zugang: Server, Schule, Benutzer, verschlüsseltes Passwort, sichtbare Schüler/Klassen, letzter Fehler) · `untis_links` (Kind ↔ Schüler oder Klasse) · `school_lessons` (Stunden je Kind und Tag mit Ausfall/Änderung) · `transit_stops` (Haltestellen: Fußweg, Linien, Richtung, für wen, Zeitfenster) · `parcels` (Sendungen: Dienst, Nummer, Stand, erwartet, zugestellt) · `chores` (inkl. Gewohnheit seit) · `chore_completions` (je Zeitraum und Person) · `habit_plants` (Gewohnheits-Garten je Aufgabe und Person: neu gepflanzt am, geblüht am) · `family_jars` (Familien-Glas: Ziel, Bonus, Start, voll, eingelöst) · `turns` („Wer ist dran?“: Reihenfolge, aktuelle Position, Modus, letzter Wechsel zum Zurücknehmen) · `points_ledger` · `rewards` · `redemptions` · `google_accounts` (verschlüsselte Refresh-Tokens) · `calendars` (Google oder lokal, Person, Farbe) · `events` (inkl. ausstehender Änderungen für Google) · `calendar_filters` (Termine ausblenden: „Titel enthält …“, nur für mich oder nur nicht am Tablet) · `countdowns` · `notice_log` (verschickte Tages-Hinweise) · `dishes` (Lieblingsgerichte und Rezeptbuch: Zutaten, Portionen, Zubereitung, Bild, Quelle aus der Rezeptsuche) · `meals` (Essensplan je Tag und Mahlzeit) · `waste_rules` (feste Abfuhr-Rhythmen) · `waste_pickups` (Termine aus dem iCal-Abfuhrkalender) · `morning_plans` (Losgehzeit je Wochentag, Wegzeit, Fahrplan-Schritte) · `pack_rules` (Mitnehmen an Wochentagen oder bei Stichwort) · `morning_progress` (heute Abgehaktes) · `pack_items` (Mitnehmen an einem Tag) · `school_holidays` (Schulferien je Bundesland, von OpenHolidays) · `deadlines` (Fristen mit Vorlauf und Wiederholung) · `escort_plan` (wer bringt/holt je Kind und Wochentag) · `escort_changes` (Ausnahmen je Tag: offen, übernommen, fällt aus) · `letter_scans` (gelesene Elternbriefe: Titel, Zusammenfassung, Vorschläge – ohne Bild, nach 30 Tagen gelöscht) · `photos` (Bildschirmschoner: verkleinertes Foto und Vorschaubild, Herkunft, Google-ID gegen Doppelte) · `biometric_samples` (Merkmale für Gesicht oder Stimme je Person und Modell – keine Bilder, keine Aufnahmen) · `medications` (Medikament je Person: Menge, Uhrzeiten oder bei Bedarf, Zeitraum) · `medication_doses` (abgehakte Dosen: Tag, Uhrzeit, von wem) · `checkups` (erledigte U-Untersuchungen und J1) · `vaccinations` (Impfung: gegeben am, fällig am) · `health_contacts` (Nummern für den Babysitter) · `polls`, `poll_votes` (Abstimmung mit Antworten, Ende, Ergebnis; eine Stimme je Person) · `outings` (Ausflugsidee: Ort, drinnen/draußen, Link, Zeitraum, wer mitwill, zuletzt gemacht) · `wishes` (Wunsch mit Link, Hinweis, Herzenswunsch, wer besorgt) · `gift_ideas` (geheime Ideen für eine Person) · `voice_messages` (Aufnahme, Dauer, von Person oder Tablet, an wen, gehört; 7 Tage) · `evening_plans` (je Kind: Vorlauf, Schritte, Aufstehzeit je Wochentag, Gelb-Vorlauf) · `push_subscriptions` · `server_settings` (VAPID-Schlüssel, Google-Zugang, Token-Schlüssel)

Alles Fachliche hängt an `family_id`. Wiederkehrende Aufgaben werden nicht vorab erzeugt, sondern aus der Regel berechnet. Gespeichert wird nur, was erledigt ist.

## 7. Meilensteine

1. ✅ **M0 Fundament**: Projektgerüst, Docker Compose, Datenbank, Auth, Mandanten, Einladungen, Geräte-Kopplung, PIN-Profile
2. ✅ **M1 Startbildschirm**: Kiosk-Layout, Uhr/Wetter, Pinnwand, Echtzeit (SSE)
3. ✅ **M2 Einkaufslisten**
4. ✅ **M3 Aufgaben, Punkte, Belohnungen**
5. ✅ **M4 Google Kalender** (Zwei-Wege-Sync)
6. ✅ **M5 Push und Kiosk-Feinschliff** (Web Push, PWA, Erinnerungen, Nachtmodus, Fully-Kiosk-Konfiguration)
7. ✅ **M6 Deployment** (Docker-Image geprüft, Backups mit Wiederherstellung, CI, Doku)
8. ✅ **M7 Geburtstage & Countdowns**
9. ✅ **M8 Essensplan** (Woche mittags/abends, Lieblingsgerichte, Zutaten auf die Einkaufsliste; später: Rezeptsuche über TheMealDB, Spoonacular und schema.org-Rezeptseiten mit Portionen-Umrechnung, deutschen metrischen Mengen und zusammengerechneten Mengen auf der Einkaufsliste; Rezeptbuch mit Zubereitung, am Tablet als Kochansicht)
10. ✅ **M9 Müllabfuhrkalender** (iCal der Stadt oder fester Rhythmus, Müllabfuhr-Karte mit den nächsten Abholtagen auf beiden Startseiten, farbige Tonnen in beiden Kalendern, Mitteilung am Vorabend)
11. ✅ **M10 Sprachsteuerung** (Aktivierungswort offline am Tablet, Satz-Erkennung mit Whisper auf dem eigenen Server; Fragen beantworten, Aufgaben abhaken, Einkaufsliste, Seiten öffnen. „Name sagen reicht“ für Kinder ohne PIN und freigeschaltete Mitglieder)
12. ✅ **M11 PWA** (Einkaufsliste offline mit Warteschlange und Background Sync, letzter Stand offline (max. 7 Tage, beim Abmelden gelöscht), Teilen in die App (Einkauf, Pinnwand) und aus der App, Bildschirm anlassen, App-Badge, Aktions-Knöpfe in Mitteilungen, Shortcuts, Install-Hinweis, Update-Hinweis)
13. ✅ **Angebote und Preise** (marktguru-Prospektangebote je Postleitzahl und gewählten Märkten, an passenden Artikeln und frei suchbar; übernommene Angebote mit Markt am Artikel; Preis je Artikel und Summe aus Angebot, eigenem Preis oder typischem Preis)
14. ✅ **Bildschirmschoner mit Fotos** (Diashow nach einstellbarer Wartezeit mit Uhr, Wetter und Hinweisen, einstellbare Nachtruhe; Fotos hochladen (im Browser verkleinert), per „Teilen“ aus der Galerie oder über die Google-Photos-Picker-API, gespeichert in der eigenen Datenbank)
15. ✅ **Sprache aus dem Zusammenhang** (Gesprächsgedächtnis je Tablet für Nachfragen wie „Und morgen?“, „Und Paul?“, „Und Brot“, „Wie bitte?“; kurzes Nachhören ohne Aktivierungswort; mehr Alltagssätze in den Regeln; optional Claude mit eigenem Anthropic-Schlüssel für freie Sätze – strukturierte Ausgabe, streng gegen die Daten der Familie geprüft, Regeln als Ersatz)
16. ✅ **Morgen** (Fahrplan in Bildern je Kind zum Abhaken, sichtbare Zeit bis zum Losgehen, Mitbringliste aus Wochentag-Regeln, Kalender-Stichwörtern und Wetter; Losgehzeit je Wochentag, früher Termin minus Wegzeit gewinnt; frei an bundesweiten Feiertagen und bei ganztägigen „Ferien/Urlaub/krank/Schließtag“-Terminen; Morgen-Ansage bei der ersten Bewegung (Fully `onMotion`); Sprach-Timer)
17. ✅ **Orga** (Elternbrief-Scanner: Fotos/PDF → Claude mit strukturierter Ausgabe schlägt Termine, Mitbringsel und Fristen vor, Eltern prüfen und übernehmen, Fotos werden nicht gespeichert; Bundesland mit regionalen Feiertagen und Schulferien von OpenHolidays im Kalender, als Countdown und Vorwarnung 6 Wochen vorher, frei im Morgen-Fahrplan; Fristenwächter mit gestaffelten Erinnerungen und Wiederholung; Bringen & Abholen mit Wochenplan, Ausnahmen, Tausch-Anfrage und Übernahme per Push, Lücken-Warnung am Vorabend; Mitnehmen an einem einzelnen Tag)
18. ✅ **Motivation** (Familien-Glas: gemeinsames Punkteziel aller, jede Erledigung zählt zusätzlich ins Glas, Bonus der Eltern, voll → Feier am Tablet und Push, einlösen und neues Glas, frühere Gläser; Gewohnheits-Garten: Aufgabe „jeder für sich“ und wiederkehrend als Gewohnheit markieren, je Person wächst eine Pflanze mit jedem geschafften Termin und verliert bei verpassten einen Schritt, blüht bei rund 85 % der Termine aus 6 Wochen, danach ohne Punkte, „Neu pflanzen“ je Kind; „Wer ist dran?“: Reihenfolgen mit Vorlagen, weiter per Tipp oder täglich, Doppeltipp-Schutz, 5 Minuten zurücknehmbar, am Tablet auf der Startseite; Sprache: „Wer ist dran mit vorne sitzen?“, „Wie voll ist das Glas?“, „Zeig den Garten“)
19. ✅ **Ruhige Startseite** (das gerade Wichtigste groß in der Mitte, ausgewählt nach Uhrzeit und Dringlichkeit; höchstens drei weitere Hinweise; Müll, Essen, Countdowns, Abholen, Aufgaben und Familien-Glas nur noch, wenn sie zählen; kleinere Pinnwand mit gekürzten Notizen)
20. ✅ **Anmelden mit Gesicht oder Stimme** (für Kinder, die keine PIN tippen können; je Familie einzeln aus/locker/normal/streng; Gesicht im Browser mit Human (TF.js, faceres-Merkmale, 1024 Zahlen) mit Hinweisen zu Abstand und Mitte, Stimme auf dem Server mit WeSpeaker ResNet34 über onnxruntime-web (WebAssembly, läuft auch im Alpine-Image) und Kaldi-Filterbank in TypeScript (256 Zahlen); gespeichert werden nur Merkmale, keine Bilder oder Aufnahmen; Abgleich per Kosinus, Mittel der drei besten Aufnahmen je Person, Mindestabstand zum Zweitbesten gegen Verwechslung von Geschwistern; Einlernen vom Handy aus am Tablet oder mit dem Handy; Sprachbefehle erkennen den Sprecher ohne Namen; PIN bleibt als Ausweg)
21. ✅ **Foto-Nachrichten** (Pinnwand-Notiz mit Foto; Tablet: Kamera im Dialog mit Countdown, Nochmal/Nehmen, Kamera wechseln, Frontkamera spiegelbildlich; Handy: Kamera oder Galerie; im Browser auf 1280 px verkleinert plus Vorschaubild; Server prüft Bildformat, Größe und Maße; nur für die eigene Familie abrufbar; Push „📷 …“; verschwindet mit der Nachricht)
22. ✅ **Einkauf-Paket** (Picnic über die inoffizielle Storefront-API (`picnic-api`): Konto mit E-Mail, Passwort und SMS-Code verbinden, gespeichert wird nur der verschlüsselte Sitzungsschlüssel; je offenem Artikel bis zu 5 Picnic-Produkte zur Wahl, gemerkte Wahl zuerst, Stückzahl aus der Menge; Warenkorb füllen, Bestellen und Bezahlen in der Picnic-App; Lieferfenster in App, Tablet-Einkauf und als Hinweis auf der Startseite. Nachkauf-Vorschläge aus dem Kaufrhythmus (abgehakte Artikel, mindestens 3 Käufe an verschiedenen Tagen, Median der Abstände, fällig ab 90 %), „nicht jetzt“ pausiert. Vorrat & Haltbarkeit: einräumen per Strichcode (BarcodeDetector, Prüfziffer, Open Food Facts, gemerkte Codes der Familie) oder per Hand, MHD per Tipp, Warnung am Vortag per Push und auf der Startseite, Lieblingsgerichte zum Aufbrauchen)
23. ✅ **Schule & Unterwegs** (WebUntis über die inoffizielle JSON-RPC-Schnittstelle der Web-App: Schulsuche, Anmeldung mit Eltern- oder Schülerzugang, Kinder aus den App-Daten bzw. Klassen als Ausweg, Passwort verschlüsselt, Sitzung je Abgleich; Stunden von Montag dieser Woche bis 13 Tage voraus, Ausfall, Vertretung, Raumwechsel, Stundennummer aus dem Zeitraster; Abgleich alle 30 Min. von 6 bis 20 Uhr, sonst alle 3 Std.; Push an die Eltern bei Änderungen heute/morgen, einmal je Stand, nicht in der Nachtruhe; Wochenraster in App und Tablet, Fokus-Karte. Abfahrtsmonitor mit Transitous (MOTIS 2: Geocoding, Stoptimes; User-Agent mit Kontakt, Quellen-Link, 60 s Zwischenspeicher, nur im Zeitfenster), Fußweg, Linien- und Richtungsfilter, Losgehzeit auf der Startseite. Paketverfolgung: Dienst aus dem Nummernformat, Links zu DHL/Hermes/DPD/GLS/UPS, DHL über die offizielle Unified-Tracking-API mit eigenem Schlüssel der Familie (verschlüsselt, beim Speichern geprüft), Abfrage alle 30 Min. von 7 bis 21 Uhr, Push bei Zustellung und Ankunft, Aufräumen nach 3 bzw. 30 Tagen)
24. ✅ **Startseite je Person** (`members.start_topics`: Bereiche der Tablet-Startseite, solange die Person angemeldet ist; ohne Einstellung Vorlage nach Rolle und Alter – Eltern „Alles“, Kinder bis 5 „Kleines Kind“, sonst „Schulkind“; Kinder sehen nur Eigenes: eigene Termine, eigenes Abholen, eigene und offene Aufgaben, Reihenfolgen mit ihnen, eigene Schule und Abfahrten; „Uhrzeiten und Erklärungen“ abschaltbar für Kinder, die nicht lesen; Ansprache „Mama holt dich ab“; ohne Anmeldung Familienansicht mit allem)
25. ✅ **Gesundheit** (`medications`, `medication_doses` (eindeutig je Medikament, Tag und Uhrzeit), `checkups` (Kind + Code), `vaccinations`, `health_contacts`; an `families`: `pollen_region`, `poison_centre`, `babysitter_note`, `babysitter_until`; an `members`: `pollen_allergies`, `health_notes`, `bedtime`, `notify_health`. Medikamente mit festen Uhrzeiten oder bei Bedarf, Zeitraum oder dauerhaft; abhaken in App, Tablet (ohne Anmeldung) und per Push-Aktion; Erinnerung 15–180 Min. nach der Uhrzeit, einmal je Dosis, an Eltern und Person, auch nachts. Pollen: DWD-Gefahrenindex `s31fg.json` (27 Teilgebiete, Stufen 0–3 mit Zwischenstufen, 1 h Zwischenspeicher, vor 11 Uhr die Datei von gestern verschoben), Allergien je Person, Fokus-Karte ab „mittel“. UV-Index `uv_index_max` von Open-Meteo, BfS-Stufen, Sonnenschutz ab 6. Vorsorge U1–U9 nach Kinder-RL § 2 (Zeitraum und Toleranz, Tage/Wochen/Monate ab Geburt), J1 nach JGU-RL (12–15 J.); Push wenn dran und 14 Tage vor Toleranzende, ab 9 Uhr, nicht in der Nachtruhe. Impfungen mit Gabe und Fälligkeit, Push 14 Tage vorher und am Tag. Babysitter-Modus bis Uhrzeit (heute oder morgen): Startseite mit Notrufen, Giftnotruf nach BfR-Zuständigkeit (Vorschlag für BW/BY/BE/BB/NW), eigenen Nummern, Kinder mit Schlafenszeit und Hinweisen, Medizin zum Abhaken)
26. ✅ **Familie & Kinder** (`polls`, `poll_votes`, `outings`, `wishes`, `gift_ideas`, `voice_messages`, `evening_plans`; an `members`: `notify_family`; an `morning_progress`: `evening`. Abstimmungen: 2–8 Antworten, Ende optional, sonst vorbei, wenn alle Mitglieder abgestimmt haben; Ergebnis-Push einmal; am Tablet abstimmen mit Anmeldung je Kind. Ausflüge: Zeitraum optional, Wochenend-Tipp nach Wetter am Samstag (Regen/Schnee/Gewitter → drinnen), endenden Veranstaltungen und Fans, Push freitags ab 17 Uhr einmal je Familie; „Planen“ legt einen ganztägigen Termin im lokalen Kalender für die Fans an. Wunschzettel: Reservierung und Geschenkideen werden der beschenkten Person nie geliefert (auch nicht am Tablet). Heute vor einem Jahr: Fotos nach Aufnahme- bzw. Hochladetag in der Familien-Zeitzone und Termine, bis 10 Jahre zurück, Fokus-Karte mit Bild und zuerst in der Diashow. Sprachnachrichten: Upload als multipart, Format per Kennbytes (WebM, Ogg, MP4, WAV, MP3), höchstens 3 MB und 2 Minuten, vom Tablet nur an Eltern, Abruf nur für Familie und gekoppeltes Tablet, nach 7 Tagen gelöscht. Abendroutine: Fenster vor der Schlafenszeit (10–180 Min.), Schritte mit Symbol, Abhaken atomar je Tag; Aufsteh-Ampel rot → gelb (0–60 Min. vorher) → grün (60 Min.), im Nachtmodus des Tablets und als eigene Seite `/kiosk/ampel`)

27. ✅ **Alle Ansichten überarbeitet** (fünf Fachleute je Bereich nach `docs/UX-RICHTLINIEN.md`, geprüft mit der Screenshot-Matrix `tests/shots/matrix.spec.ts` zu sechs Tageszeiten, leer und voll: Tablet nachts nur Ampel und Uhr in gedimmtem Amber, Abendpalette ab 3 h vor der Schlafenszeit, Helligkeit über Fully Kiosk, Offline-Hinweis mit Stand; Tablet-Bereiche mit Leerzuständen, „N mehr“ und großen Tippzielen; Handy mit Tagesphase auf der Übersicht, Fehlern am Feld, Safe-Area; Fehlerseiten im App- bzw. Tablet-Rahmen, Kontraste der Farb-Tokens ≥ 4,5:1)
28. ✅ **Flaschenpost-Zettel** (`flaschenpost_products`, an `families`: `flaschenpost_zip`. Inoffizieller, offener Katalog von flaschenpost.de ohne Konto: Liefergebiet und Gebühren je Postleitzahl, Kategoriebaum, Artikel je Unterkategorie, gemerkte Artikel nach Nummer mit frischem Preis. Zuordnung über Alltagswörter und Namen der Unterkategorien (höchstens drei je Artikel), Gebinde mit Preis, Pfand, Grundpreis und Bild; Summe mit Pfand, Mindestbestellwert und Gebührenstufen. Kein Warenkorb: Login per Cloudflare Turnstile und Gateway-Schlüssel des Shops werden nicht umgangen; bestellt wird über Links in den Shop oder den kopierten Zettel)
29. ✅ **Begrüßung per Gesicht** (an `families`: `greet_on_face`. Nach der Anmeldung per Gesicht holt das Tablet `/kiosk/greeting`; der Server merkt sich die Erkennung je Tablet zwei Minuten lang, verlangt, dass die Person noch angemeldet ist, und begrüßt jede Person höchstens alle 3 Stunden und nie in der Nachtruhe. Text von Claude (Effort low, 6 s, Fakten als Daten markiert, Emojis/Markdown entfernt, Name muss vorkommen) oder aus Bausteinen; die letzten acht Begrüßungen je Person werden vermieden. Vorgelesen über die normale Sprachausgabe, also ElevenLabs, falls gewählt)
30. ✅ **KI-Abos statt API-Schlüssel** (an `families`: `ai_provider`, `ai_claude_token`, `ai_codex_auth`, `ai_gemini_auth`, verschlüsselt. Offizielle Programme – Claude Code, Codex, Gemini CLI – werden aus den Einstellungen per npm nach `~/.famhub-tools` installiert (Docker-Speicher `ai-tools`). Jeder Aufruf: frischer Ordner mit leerem Zuhause, Umgebung nur PATH/HOME/Sprache/Proxy plus Anmeldung, Frage über stdin, Werkzeuge aus (Claude `--tools ""` und `--strict-mcp-config`, Codex `--sandbox read-only` ohne Shell und Websuche, Gemini ohne Kernwerkzeuge im Planmodus), je Familie und Programm nacheinander, erneuerte Anmeldedateien werden zurückgeschrieben. ChatGPT per Gerätecode (`codex login --device-auth`), Claude per `setup-token`, Gemini per eingefügter `oauth_creds.json`. Zeitlimit 15 s fürs Verstehen, 20 s für die Begrüßung, danach Regeln bzw. Vorlagen. Elternbriefe bleiben beim API-Schlüssel)
31. ✅ **Kamera bleibt an, Veräppeln, Fragen/Witze/Geschichten** (an `families`: `face_watch`, `greet_style` nice/tease/mixed; an `members`: `tease_ok`. Das Tablet erkennt still im Hintergrund – unsichtbares Video, alle 0,9 s ein Blick, drei gute Bilder, dann `/kiosk/greeting/seen` – und meldet niemanden an; danach 8 s (Fremde), 45 s (schon begrüßt) oder 60 s Ruhe; aus in der Nachtruhe, bei offener Anmelde-Kamera und im Hintergrund. Freche Begrüßung mit eigenen Bausteinen bzw. eigenem Prompt mit Tabus, nie am eigenen Geburtstag. Neue Absichten `ask`, `joke`, `story` (Regeln und KI-Schema mit `topic`): Antworten über `aiText` (API oder Abo), Geschichten mit längerem Zeitlimit, lange Texte liest das Tablet in Stücken bis 600 Zeichen vor)
32. ✅ **Essensvorschläge für die Woche** (`#lib/meal-suggest`: Bewertung je Gericht und Tag aus Vorräten bis 6 Tage, Angeboten über den Angebots-Zwischenspeicher, Verlauf 90 Tage, Zubereitungszeit und Nachbarbild; gierig Tag für Tag mit etwas Zufall und je drei Ausweich-Gerichten. Mit KI über `aiJson` (API mit JSON-Schema oder Abo mit Schema): Wünsche als Daten in `<wuensche>`, Antwort streng gegen angefragte Plätze und bekannte Gerichte geprüft, frei gelassene Plätze nach Regeln ohne Doppelte. Übernehmen nur in freie Plätze)
33. ✅ **Essensvorschläge am Tablet** (Absicht `mealplan` mit `day` oder null = nächste fünf Abende, nur nach Regeln und ohne KI-Planung, damit die Antwort schnell kommt; Vorlesetext `spokenSuggestions`. Rückfrage `pending: { need: 'confirm', action: 'mealplan' | 'mealshop' }` – die Einzelheiten liegen serverseitig je Tablet (3 Minuten), das Tablet schickt nur die Art zurück. Eintragen nur für Eltern, die `mayActByVoice` erfüllen; `yesNo` erkennt Ja/Nein, sonst verfällt die Rückfrage)
34. ✅ **Punkte fürs Bringen/Abholen und die Abendroutine; eigene Stimme bleibt eigene Stimme** (`bonus_credits` mit eindeutigem `family_id, key, day` – `escort:<Kind>:<bring|pick>`, `evening:<Kind>` –, Buchung `points_ledger.kind = 'bonus'`; an `families`: `escort_points` (5), an `evening_plans`: `points` (10). Bringen/Abholen schreibt `creditEscorts` im Erinnerungs-Takt und beim Öffnen von _Bringen & Abholen_ gut (heute soweit vorbei, gestern ganz; `escortsDone`), die Abendroutine `toggleEveningStep`. Das Familien-Glas zählt beides mit. Tablet: `kioskSubmit` schickt `kioskAs` mit, `requireKioskMember`/`kioskActor` lehnen ab, wenn auf dem Server inzwischen jemand anderes angemeldet ist; `withMember(…, { once: true })` für Abstimmen und „Will ich mit“ – nur innerhalb von 30 s nach dem eigenen Anmelden und nur einmal, sonst abmelden und neu fragen. „Will ich mit“ schaltet in einer SQL-Anweisung um, „Ich besorge das“ nur, wenn sich nichts geändert hat)

### Fahrplan aus dem Interview (Dezember 2026)

Gewünscht, in dieser Reihenfolge:

1. ✅ **Orga-Paket** (Meilenstein 17)
   - Elternbrief-Scanner: Foto → Claude schlägt Termine, Mitbringsel (landen am Tag auf der Mitbringliste) und Fristen („Unterschreiben bis Do“) vor; Eltern bestätigen. Nur mit eigenem Anthropic-Schlüssel, Fotos gehen an Anthropic.
   - Schulferien und regionale Feiertage des Bundeslands automatisch (frei im Morgen-Fahrplan, Vorwarnung „Herbstferien in 8 Wochen“).
   - Fristenwächter: Pass, TÜV, Verträge, Versicherungen mit gestaffelten Erinnerungen (90/30/7 Tage).
   - Wer bringt, wer holt ab: Wochenansicht je Kind, Lücken-Warnung, Tausch-Anfrage per Push.
2. ✅ **Motivations-Paket** (Meilenstein 18)
   - Familien-Glas: gemeinsames Ziel aller Kinder zusätzlich zu den Einzelpunkten.
   - Gewohnheits-Garten: klappt eine Routine etwa 6 Wochen, „blüht“ sie und gibt keine Punkte mehr.
   - „Wer ist dran?“: merkt sich die Reihenfolge bei Streitpunkten (vorne sitzen, Geschichte aussuchen).
3. **Smart-Home-Paket** (vorhanden: SwitchBot Schloss, Numpad, Relais mit Licht/Gerät; X-Sense-Rauchmelder; FritzBox; Alexa/Google Home)
   - SwitchBot (offizielle Cloud-API, Token + Secret in der Web-UI): Schloss-Status am Tablet und abends Push, wenn offen; nur **Abschließen** per Tablet/Sprache, Öffnen bewusst nicht; Numpad-Codes auf Zeit für Gäste (mit Gastzugang); Relais schalten (unkritisch, jeder am Tablet).
   - Rauchalarm von X-Sense als Vollbild und Push – nur über einen inoffiziellen Weg, kann brechen.
   - Ansagen über Alexa/Google in anderen Räumen (aufwendig, eher zuletzt).

### Fahrplan aus dem zweiten Interview (Dezember 2026)

1. ✅ **Einkauf-Paket** (Meilenstein 22): Picnic-Warenkorb füllen, Nachkauf-Vorschläge, Vorrat mit Mindesthaltbarkeit. REWE optional später.
2. ✅ **Schule & Unterwegs** (Meilenstein 23): Stundenplan aus WebUntis, Abfahrtsmonitor, Paketverfolgung.
3. ✅ **Gesundheit** (Meilenstein 25): Pollenflug und UV (DWD), U-Untersuchungen und Impfungen, Medikamenten-Erinnerung, Babysitter-Modus am Tablet.
4. ✅ **Familie & Kinder** (Meilenstein 26): Abstimmungen, Ausflugsideen mit Veranstaltungen, Wunschzettel und geheime Geschenkideen, „Heute vor einem Jahr“, Sprachnachrichten in beide Richtungen (7 Tage), Abendroutine mit Aufsteh-Ampel.

Bewusst nicht: Taschengeld, Bildschirmzeit, Lese-Tracker, „Bin unterwegs“, Home Assistant, Waschmaschine, Strompreis, E-Mail-Postfach. Das Smart-Home-Paket ist zurückgestellt.

35. ✅ **Fällt aus (krank, Urlaub, Kita zu) und jedes Mal neu fragen** (Tabelle `absences`: Kind, `from_day`–`to_day`, `reason` sick/vacation/closed/off; `addAbsence`/`removeAbsence` unter _Bringen & Abholen_, nur Eltern, ab gestern, höchstens 60 Tage am Stück und ein Jahr im Voraus. `freeChildren` und `freeReason` (Morgenansicht) zählen Ausfälle als frei. `creditEscortsFor` gleicht ab: Gutschriften für gestern/heute, die nicht mehr passen (Ausfall, „Fällt aus“, jemand anderes), werden gelöscht und mit `points_ledger.kind = 'undo'` zurückgebucht, dann neu vergeben. Tablet: Aufgaben abhaken, Rückgängig und Belohnung einlösen nutzen `withMember(…, { once: true })`; bevor das Tablet abmeldet und neu fragt, wartet es auf noch laufende Formulare (`kioskSettled`)) 36. ✅ **Fällt aus am Tablet und per Sprache; Aktivierungswort zuverlässiger** (Tablet: Reiter _Familie → Fällt aus_, Aktionen `absence`/`present`, nur Eltern, `withMember(…, { once: true })`. Sprache: Absichten `absence` (Grund, von/bis in Tagen ab heute) und `absence.end`, nur mit Person oder Kita/Schule im Satz, keine Fragen; Antwort mit Ja/Nein-Rückfrage (`pending.action = 'absence'`), eintragen nur Eltern (`parentActing`). `addAbsenceDays`, `endAbsence` (läuft seit gestern: endet gestern, sonst gelöscht). Aktivierungswort: Vosk-Erkenner mit Grammatik (`wakeGrammar`: Aktivierungswort, Alltagswörter, Familiennamen, `[unk]`), `wakeHeard` – im Zwischenergebnis erst mit folgendem Wort, sonst im Endergebnis; Vorlauf 1,8 s. Gemessen mit 164 synthetischen Aufnahmen: 44/44 statt 23/44 erkannt, 5 Fehlalarme in 480 Prüfungen) 37. ✅ **Schnellzugriff am Tablet** (runder Knopf rechts im Fußbereich, `QuickFab`; `quickItems` in `#lib/quick.ts`: Babysitter, Morgen-Fahrplan, Abendroutine, grüne Ampel – im Fenster oder bis `RECENT_MINUTES` = 60 danach, als „vorhin“. Die Leiste lädt die Fenster von heute (`quick.morning`, `quick.evening` über `eveningPlansFor`), welche dran sind, rechnet das Tablet minütlich. Einträge öffnen `/kiosk?show=morning|evening`; die Startseite zeigt die Ansicht dann auch nach „Übersicht“ und meldet über `ctx.showing()`, was sie groß zeigt – das fehlt im Knopf. `eveningFor(…, graceMinutes)` liefert gerade vorbei Kinder mit `active: false`, von selbst erscheint die Abendansicht nur mit aktiven.)
    Weitere Ideen aus dem Brainstorming, noch nicht gewählt: Statusampel und externes Backup mit Wiederherstellungstest, Gastzugang für Oma/Babysitter, ruhigere Startseite je Tageszeit, Familienzeit-Modus, Gesundheitsakte/Impfwecker, Packlisten, Wochenbriefing, Gefühls-Check-in, Jahresrückblick.

## 8. Offene Punkte / Risiken

- **Picnic** hat keine offizielle Schnittstelle. FamHub nutzt die Storefront-API, die auch die App verwendet (über das MIT-lizenzierte Paket `picnic-api`). Ändert Picnic sie, kann das Verbinden, Suchen oder Füllen ausfallen, bis das Paket nachzieht; die Einkaufsliste selbst bleibt davon unberührt.
- **Flaschenpost** hat keine offizielle Schnittstelle. FamHub liest nur den offenen Katalog (eine Anfrage zur Zeit mit Pause, sechs Stunden Zwischenspeicher, höchstens drei Unterkategorien je Artikel). Warenkorb und Bestellung bleiben im Shop. Ändert Flaschenpost den Katalog, findet die Suche zeitweise nichts.
- **WebUntis** bietet Familien keine offizielle Schnittstelle. FamHub nutzt die JSON-RPC-Schnittstelle der Web-App (wie die quelloffenen Clients); getestet ist das nur gegen eine Nachbildung, nicht gegen eine echte Schule. Ob ein Elternzugang die Kinder über die App-Daten liefert, hängt vom Untis-Server ab – sonst bleibt der Klassenplan. Ändert Untis etwas, fällt der Abgleich aus und das Schulkonto zeigt den Fehler.
- **Transitous** ist ein ehrenamtlich betriebener Dienst ohne Zusage; die Nutzungsregeln verlangen nicht-kommerziellen Einsatz, sparsame Abfragen, Kontakt im User-Agent und den Quellen-Link.
- **Pakete** anderer Dienste als DHL lassen sich ohne Geschäftskonto nicht automatisch verfolgen; dort gibt es nur Links und „Ist da“.
- **Google OAuth**: Der Kalender-Scope ist „sensibel“. Solange die App im Testmodus ist, laufen die Refresh-Tokens nach **7 Tagen ab** (maximal 100 Testnutzer). Für den Dauerbetrieb mit mehreren Familien muss die Google-Verifizierung durchlaufen werden.
- Domain-Name und Google-Cloud-Projekt müssen noch angelegt werden.
- Bewegungserkennung braucht eine Fully-Kiosk-Plus-Lizenz pro Tablet.
