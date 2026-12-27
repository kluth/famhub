# FamHub-Simulation – Woche 4 (Fr 22. bis So 31. Januar 2027), Sicht der Kinder

Familie Berger, Bad Homburg (Hessen). Tablet im Flur an der Küchentür, Kiosk-Modus, Kamera + Mikrofon.
Gespielt wird das **neue, noch nicht gebaute Bedienkonzept** (Abstand → Ansicht, „Hallo Tablet“/Zeigefinger,
Daumen hoch/runter, offene Hand, Wischen; KI kennt den ganzen Familien-Kosmos, fragt vor Änderungen nach,
Kinder bestätigen nur Eigenes). Wo etwas „heute“ schon im Code existiert, steht der Pfad dabei.

**Ausgangslage am Freitag 22.01.**

- Lina (10, seit dem 18.01.; 4. Klasse): 42 ⭐. Schwimmkurs mittwochs 17:00 (Seedammbad). Gewohnheit „15 Min lesen“ im Garten (🌿 „wächst“), „Zähne putzen abends“ (🪴 Knospe). Ämtli: Spülmaschine ausräumen (Mo/Mi/Fr), Zimmer aufräumen (Sa).
- Ben (6, 1. Klasse, PIN 4-stellig, kann Anlaute und ein paar Wörter lesen): 27 ⭐. Fußball Di + Do 16:30. Gewohnheit „Zähne putzen abends“ (🌱 keimt), Ämtli: Schuhe ins Regal (täglich), Müll-Eimer Bad leeren (Sa).
- „Wer ist dran?“: _Tisch decken_ (Lina ↔ Ben, täglich weiter), _Vorne sitzen_, _Geschichte aussuchen_.
- Belohnungen: 🍦 Eis = 30 ⭐, 📺 15 Min Medienzeit = 20 ⭐, 🎮 30 Min Switch = 40 ⭐, 🎬 Kino mit Mama oder Papa = 150 ⭐, 🛏️ 15 Min länger aufbleiben = 25 ⭐.
- Familien-Glas: Ziel 300, Stand 214 → Bonus „Pizza-Abend + Spieleabend“.
- Abendroutine je Kind (10 ⭐ beim Abschluss): Schlafanzug, Zähne, Ranzen packen, Kleidung raus, Licht aus. Aufsteh-Ampel: Ben Werktag 6:45 grün, Wochenende 7:15.
- Schule: Halbjahreszeugnisse. In Hessen gibt es **keinen landesweit einheitlichen Ausgabetag**, die Schule legt ihn fest; die Grundschule der Kinder hat per Elternbrief **Freitag 29.01.2027, Unterrichtsschluss nach der 3. Stunde (10:35)** angekündigt (typisch: letzter Freitag im Januar; mehrere Nachbarländer geben am 29.01. aus). Das 2. Halbjahr beginnt Mo 01.02. Keine Winterferien in Hessen.
- Lina: Übergang Klasse 4 → 5. In Hessen entscheiden die Eltern nach Beratung durch die Klassenlehrkraft; die Grundschule gibt einen Anmeldebogen mit Schulwunsch aus, Frist je Schule/Schulamt (hier laut Elternbrief: Abgabe bis Fr 05.03.2027). Tage der offenen Tür der Gymnasien liegen Ende Januar/Anfang Februar (hier: Sa 30.01. „Gymnasium am Kurpark“, fiktiv).

---

## Freitag, 22. Januar 2027 (Frost, −3 °C, sonnig)

**06:52 – Ben vor der Ampel.** Ben steht im Schlafanzug 4 m entfernt im Flur. Fernansicht: große Uhr, Ampel **grün**, „Frost – Mütze“. Ben kommt auf 1,5 m, Gesicht erkannt: „Guten Morgen Ben! Heute: Schuhe ins Regal. Und heute bist DU mit Tisch decken dran.“ Ben macht Daumen runter. Tablet: „Daumen runter heißt nein – möchtest du, dass ich Lina frage, ob sie tauscht?“ – Das wäre schön, **gibt es aber nicht**: „Wer ist dran?“ kennt kein Tauschen, nur Weiterreichen (`turns.ts`, `moveTurn`). Heute würde Ben einfach auf „weiter“ tippen – die Startseiten-Aktion `turn` geht **ohne Anmeldung** („Kinder tippen einfach“, `kiosk/(dashboard)/+page.server.ts`). Genau das macht er um 06:53. Lina ist jetzt dran. Niemand merkt es.

**07:10 – Lina, Frühstück.** Lina (nah, Detailansicht) fragt: „Hallo Tablet, wann ist mein Diktat?“ Das Tablet kennt kein Diktat – Untis hat die Grundschule nicht, Hausaufgaben/Klassenarbeiten werden nirgends erfasst (`untis.ts` ohne Hausaufgaben/Prüfungen). Antwort der KI: „In deinem Kalender steht kein Diktat. Soll ich dir einen Termin anlegen?“ Lina: Daumen hoch. Kind darf keinen Termin für sich anlegen? (Spec: Kinder dürfen Termine nicht löschen, Anlegen am Tablet unklar.) Tablet: „Ich frage Mama.“ → Push an Mama. Mama ist im Bad, bestätigt erst um 7:40. Lina wollte eigentlich nur wissen, ob es _nächste_ Woche ist (Do 28.01., steht auf dem Wochenplan-Zettel im Ranzen).
→ Wunsch Lina: „Ich will den Wochenplan einfach in die Kamera halten.“

**07:25 – Tisch-Streit.** Lina: „Wieso bin ich mit Tisch decken dran? Gestern war ich!“ Ben: „Nein du!“ Tablet (Sprache): „Laut Liste bist du dran, Lina.“ Es weiß nicht, dass Ben weitergetippt hat; `turns` speichert nur den letzten Wechsel (`changedBy`, 5 Minuten zurücknehmbar), **keine Historie**. Mama schreit aus dem Bad „Ben deckt!“ – Konflikt wird analog gelöst.
→ Gewünscht: „Wer war die letzten 7 Tage dran und hat es wirklich gemacht?“ als Antwort.

**13:15 – Lina kommt von der Schule (Mama Homeoffice).** Fernansicht zeigt „Lina: Spülmaschine ausräumen“. Lina auf 2 m: „Hallo Tablet, ich hab die Spülmaschine ausgeräumt.“ Stimme erkannt → abgehakt, +5 ⭐ (47). Tatsächlich hat sie nur die obere Schublade ausgeräumt. Niemand prüft (`completeChore` ohne Nachweis; Spec §5: Eltern-Bestätigung bewusst nicht im MVP). Mama sieht um 14:00 die halb volle Maschine, bucht in der App -5 zurück. Lina weint: „Das ist unfair, ich hab doch was gemacht!“
→ Fehlt: Teil-Erledigung / „Mama schaut nach“-Stichprobe / Foto-Nachweis.

**16:40 – Ben, Langeweile.** Ben (Freitag kein Training) steht vor dem Tablet: „Mir ist langweilig.“ Heutige Regeln: `unknown` oder KI-`ask` → „Wie wäre es mit Malen?“. Nicht verknüpft mit: Ausflugsideen (`outings`), Wetter (Frost, Sonne), offene Extra-Aufgaben, Bastel-/Spielideen. Ben will Medienzeit: „Ich will Fernsehen.“ Tablet: „Du hast 27 Sterne. 15 Minuten Medienzeit kosten 20. Willst du einlösen? Daumen hoch.“ Ben 👍 → 7 ⭐ übrig. Mama bekommt Push „📺 Ben löst ein“.
**16:58** Ben: „Noch mal Fernsehen.“ Geht nicht (7 ⭐). Ben: „Dann Eis!“ Geht auch nicht. Ben merkt: Bei 0 Sternen gibt es nichts mehr → Frust.
**Problem:** Die 15 Minuten misst niemand. Mama hat um 17:20 noch nicht „erfüllt“ gedrückt; Ben schaut seit 30 Min. Es gibt **keinen Medienzeit-Timer** (Spec: „Bildschirmzeit bewusst nicht“).

**19:30 – Abendroutine.** Das Tablet schaltet auf Abendpalette, Abendansicht für beide. Lina tippt in 4 Sekunden alle 5 Schritte ab („Schlafanzug“ hat sie noch nicht an) → +10 ⭐. Dann tippt sie bei Ben auf „Licht aus“, um ihn zu ärgern; Ben heult. Fakt aus dem Code: `/kiosk/evening` (`toggleEveningStep`) nimmt **beliebige `memberId` ohne Anmeldung** und prüft **kein Zeitfenster** – auch morgens um 7 ließe sich die Abendroutine abhaken und brächte 10 ⭐.

**20:15 – Gute-Nacht-Geschichte.** Papa ist im Zug (Verspätung S5). Ben im Bett-Outfit vor dem Tablet: „Erzähl mir eine Geschichte von einem Dino, der Fußball spielt.“ KI-Geschichte (`story`), vorgelesen in Stücken. Schön. Ben will danach „noch eine“, dann „noch eine“. Tablet macht mit. Keine Grenze „eine Geschichte pro Abend“, keine Schlafenszeit-Sperre.

**21:50 – Lina heimlich.** Lina schleicht runter: „Hallo Tablet, erzähl einen Witz.“ Das Tablet ist im Nachtmodus (nur Ampel + Uhr), aber die **Sprache bleibt aktiv** (nur `FaceWatch` pausiert nachts, `+layout.svelte`). Es erzählt laut einen Witz, Mama hört es im Wohnzimmer. Lina wollte eigentlich fragen, ob „ein Gymnasium schwer ist“ – traut sich tagsüber nicht.

---

## Samstag, 23. Januar 2027 (Schnee im Taunus, Bad Homburg 1 °C)

**06:20 – Ben und die Ampel.** Ampel **rot** (Wochenende grün 7:15). Ben steht davor, macht Daumen hoch, Daumen hoch, Daumen hoch. Es passiert nichts (Gesten sind nicht gebaut). Im neuen Konzept würde Daumen hoch „ja“ bedeuten – aber auf welche Frage? Ben spielt einfach. Danach weckt er Papa. Die Ampel spricht nicht; „noch 55 Minuten“ versteht Ben nicht als Zahl.
→ Wunsch Papa: Ampel sagt leise „Noch ein bisschen, du darfst leise Lego spielen“, und bietet ein Hörspiel für die Wartezeit an.

**08:30 – Abstimmung Ausflug.** Freitag 17 Uhr kam der Ausflugs-Tipp (Push an Eltern): „Samstag Schnee → drinnen?“ – Regel `Regen/Schnee → drinnen`. Für Kinder ist Schnee aber **das Beste** (Schlitten am Feldberg). Mama legt in der App eine Abstimmung an: „Sonntag: Schlitten Feldberg / Taunus-Therme / Kino“. Lina will per Sprache abstimmen: „Ich stimme für Schlitten.“ Gibt es nicht als Absicht; sie muss tippen, PIN-loses Anmelden per Gesicht, `withMember(…, { once: true })`. Ben will abstimmen, kann „Taunus-Therme“ nicht lesen – keine Bilder an den Antworten, nichts wird vorgelesen. Er tippt das, wo Lina hinzeigt. Lina: „Ben, drück auf Schlitten!“ → Einflussnahme, das Tablet merkt es nicht.
→ Abstimmung per Geste (jeder zeigt 1/2/3 Finger, die Kamera zählt je erkanntem Gesicht) wäre das Highlight.

**10:00 – Zimmer aufräumen (Lina) und Bad-Eimer (Ben).** Ben ruft: „Tablet, ich hab den Eimer geleert.“ Bens Stimme wird erkannt – aber knapp (Abstand zum Zweitbesten Lina gering, er ist erkältet). Heute: bei zu knappem Abstand wird nicht angemeldet → „Wer bist du? Sag bitte deinen Namen.“ Ben: „Ben.“ Weil Ben eine PIN hat und `voiceByName` aus ist, folgt: „Ben, dafür musst du dich bitte erst unten auf deinem Bild anmelden.“ Ben kann die PIN nicht schnell tippen, geht weg. Aufgabe bleibt offen.
**10:05** Lina geht hin, lässt sich per Gesicht als Lina erkennen, tippt dann aber auf Bens Avatar und sagt „Ben“ – nein, geht nicht. Sie holt ein Foto von Ben auf Mamas altem Handy und hält es in die Kamera: Die Gesichtserkennung hat **Lebenderkennung aus** (`src/lib/face/engine.ts`: `antispoof`/`liveness: false`). Bei „locker“ wird Ben angemeldet. Lina hakt für Ben „Eimer leeren“ ab – aus Nettigkeit, aber sie hat damit gelernt, dass es geht. Um 10:07 meldet sie sich so auch als Ben an und schaut, ob sie Bens Sterne für sich einlösen kann (geht nicht, nur Bens eigene – aber sie _könnte_ Ben Medienzeit „wegkaufen“, aus Rache).
→ Eltern wissen davon nichts. Es gibt kein Protokoll „wer wurde wie angemeldet“.

**12:30 – Essen.** Ben: „Was gibt's zu essen?“ → „Heute Mittag: Pfannkuchen.“ Gut. Ben: „Ich will Nutella auf die Einkaufsliste!“ → `shopping.add` ohne Anmeldung, „Nutella steht jetzt auf Supermarkt“. Ben findet das lustig und fügt in 3 Minuten hinzu: Gummibärchen, Chips, Eis, „ganz viel Schokolade“. Kinder dürfen in die Liste schreiben (Spec §3). Am Sonntag füllt Papa den Picnic-Warenkorb – mit allem.
→ Kinder-Einträge sollten als „Wunsch von Ben“ markiert und beim Picnic-Füllen gefragt werden.

**15:30 – Gewohnheits-Garten.** Lina: „Zeig den Garten.“ Sie sieht: „Lesen 🌿 wächst“, Streak 11 – und dass Ben „Zähne putzen“ erst keimt. Lina lacht Ben aus. Ben: „Mein Garten ist doof.“ Der Garten zeigt beide nebeneinander. Altersunterschied wird nicht berücksichtigt.

**18:45 – Punkte-Neid.** Die Personenleiste zeigt dauerhaft „Lina 52 ⭐ · Ben 7 ⭐“. Ben: „Lina hat viel mehr!“ Papa: „Lina macht ja auch mehr.“ Ben bekommt für „Schuhe ins Regal“ 3 ⭐, Lina für Spülmaschine 5 ⭐; Ben braucht für die gleiche Belohnung relativ viel länger, und seine Aufgaben sind öfter „vergessen“ (er kann die Fernansicht nicht lesen).

**20:00 – Gute Nacht.** Ben: „Geschichte aussuchen – wer ist dran?“ → „Lina ist dran mit Geschichte aussuchen.“ Ben tippt weiter → ist er dran. Lina merkt es → Streit zum zweiten Mal an diesem Tag. Lösung Papa: „Ab jetzt würfelt das Tablet.“ Gibt es nicht.

---

## Sonntag, 24. Januar 2027 (Tauwetter, Regen ab Mittag)

**07:15 – Ampel grün, Ben fragt.** Ben: „Hallo Tablet, wann ist Fußball?“ → „Dienstag um halb fünf.“ Ben: „Wie viele Tage ist das?“ → Rückfrage per Gedächtnis funktioniert („Und morgen?“), aber „wie viele Tage“ geht an die KI → „Zwei Tage.“ Gut.

**09:30 – Abstimmung zu Ende.** Ergebnis: Schlitten (Lina, Ben) gegen Taunus-Therme (Mama), Papa enthält sich → Push „Ergebnis: Schlitten“. Am Tablet: Konfetti? Nein – das Ergebnis steht in der Familienansicht, keine Ansage. Wetter: Tauwetter, am Feldberg Matsch und Regen ab 12 Uhr. Das Tablet hätte das wissen können: „Achtung, am Feldberg regnet es ab Mittag – trotzdem?“ Die Abstimmung kennt das Wetter des Ausflugstags nicht. Familie fährt um 10, kommt um 12:30 nass zurück. Lina: „Hättest du das nicht sagen können?“

**14:00 – Wunschzettel.** Lina (Geburtstagsgeld noch da) will sich einen Tintenroller fürs Gymnasium wünschen. Sie sagt: „Hallo Tablet, schreib auf meinen Wunschzettel: Tintenroller in lila.“ Keine Sprach-Absicht für Wünsche; am Tablet geht es nur per Tippen (Familie → 🎁 Wünsche, Aktion `wish`). Lina tippt es ein. Danach will sie das Prospekt-Foto vom Schreibwarenladen hinzufügen – am Tablet kein Foto am Wunsch.
→ Wunsch Lina: „Kann ich auf was sparen? Also Sterne sammeln für ein großes Ding?“ – Belohnungen haben nur Preise, kein „mein Sparziel“ mit Fortschritt.

**16:30 – Medienzeit-Verhandlung.** Ben hat 7 ⭐ + 3 (Schuhe) = 10. Er will 15 Min. Fernsehen. Ben: „Kann ich Schulden machen?“ Tablet: „Dafür reichen die Punkte noch nicht.“ Ben fragt Oma (zu Besuch): „Oma, gib mir Sterne!“ Oma hat keine Rolle in FamHub (kein Gastzugang), kann nichts tun. Oma fragt das Tablet: „Wie lange dürfen die Kinder fernsehen?“ – Das Tablet weiß es nicht; Medienregeln der Familie sind nirgends hinterlegt.

**18:00 – Familien-Glas.** Lina: „Wie voll ist das Glas?“ → „Das Glas ist zu 78 % voll, noch 66 Punkte bis Pizza-Abend.“ Ben jubelt. Lina rechnet: „Ich hab davon 140 gemacht, Ben 60.“ Sie findet, Ben „schmarotzt“. Das Glas zeigt keinen Anteil – gut so? Für Lina eher ungerecht, für Ben gut. Eltern wollen eher „Teamwork-Bonus“, wenn _beide_ etwas am selben Tag schaffen.

**19:45 – Wochenrückblick, den es nicht gibt.** Papa möchte sonntags mit den Kindern die Woche anschauen: Was lief gut, wer hat was geschafft, was kommt nächste Woche (Diktat Do, Zeugnis Fr, Tag der offenen Tür Sa). Das Tablet hat alles dafür, zeigt es aber nirgends zusammen. Papa öffnet drei Seiten.

---

## Montag, 25. Januar 2027 (bewölkt, 4 °C)

**06:45 – Ben, Ampel grün, Morgen-Fahrplan.** Morgen-Ansage bei Bewegung (`morningAnnounce`): „Guten Morgen! In 40 Minuten geht's los. Ben: Turnbeutel.“ Klappt. Ben hakt im Bilder-Fahrplan ab. Er hakt auch „Zähne putzen“ ab, ohne Zähne zu putzen. Keine Punkte im Morgen-Fahrplan – also kein Anreiz zum Schummeln. Gut so.

**07:05 – Lina, Diktat-Übung.** Lina: „Hallo Tablet, kannst du mir die Lernwörter diktieren?“ KI-`ask` → „Ich kenne deine Lernwörter nicht. Frag deine Lehrerin.“ Lina hat den Zettel mit 20 Wörtern (Wörter mit ie/ih/i). Die Tablet-Kamera könnte den Zettel lesen (Elternbrief-Scanner kann Fotos → Claude, `letters.ts`) – aber nur für Eltern, nur Termine/Fristen.
→ Wunsch: Lernwörter-Zettel in die Kamera halten → Tablet diktiert jeden Abend 5 Wörter, Lina schreibt auf Papier, hält das Blatt in die Kamera → Tablet zeigt Fehler. Ben dasselbe mit Anlauten („Mit welchem Buchstaben fängt Maus an?“).

**13:30 – Mittag, Mama Homeoffice im Call.** Lina und Ben (Ben Hort bis 15 Uhr? Nein, Montag holt Mama um 13:00 ab). Beide stehen gleichzeitig vor dem Tablet, 1,5 m. Wer ist „angemeldet“? Das neue Konzept zeigt „ihre Sachen“ – aber für zwei Personen? Lina sagt „Was muss ich heute machen?“, Ben schreit dazwischen „Und ich?“. Spracherkennung des Sprechers nimmt das lautere Signal. Antwort gilt für Ben, Lina denkt, es sind ihre Aufgaben → Lina macht Bens Schuhe-Aufgabe.
→ Zentrales Problem für das Konzept: **mehrere Personen gleichzeitig** (geteilte Ansicht, Sprecher-Gesicht-Zuordnung über Lippenbewegung/Richtung).

**15:00 – Einmaleins.** Lina soll laut Lehrerin „Blitzrechnen“ üben (Einmaleins schneller, Vorbereitung schriftliches Multiplizieren). „Hallo Tablet, frag mich Einmaleins.“ Die KI antwortet mit _einer_ Aufgabe („Was ist 7 mal 8?“), dann ist das Gespräch zu Ende; „56“ wird als neue Frage interpretiert → „Das habe ich leider nicht verstanden.“ Es gibt keinen Quiz-/Übungsmodus mit Runden, Punkten, Fehlerstatistik.
→ Lina: „Dafür will ich Sterne!“ Mama: „Ja, aber nur 1 Stern pro 10 richtige.“

**17:30 – Sprachnachricht an Papa.** Ben will Papa sagen, dass er am Dienstag ein Tor schießen wird und Papa kommen soll. „Hallo Tablet, sag Papa …“ – keine Absicht dafür. Am Tablet geht Sprachnachricht per Tippen (Familie → Sprachnachricht, `kiosk/messages/send`, nur an Eltern). Ben tippt, nimmt auf. Papa hört es im Zug, antwortet „Ich versuch's, Kumpel!“ (Sprachnachricht an Ben). Ben sieht die Antwort erst am nächsten Tag, weil das Tablet sie nicht ankündigt, wenn er vorbeigeht.

**19:40 – Abendroutine, Ben kann nicht lesen.** Bens Abendansicht hat Symbole (gut). „Kleidung raus“ – das Symbol 👕 versteht er als „Schlafanzug“. Er hakt falsch ab. Tablet liest Schritte nicht von selbst vor. Ben: „Hallo Tablet, was kommt jetzt?“ → keine Absicht für die Abendroutine (`chores.list` kennt nur Ämtli).

---

## Dienstag, 26. Januar 2027 (Nieselregen)

**07:00 – Lina, Tisch decken.** „Wer ist dran mit Tisch decken?“ → „Ben.“ Ben tippt wieder weiter (dritter Tag in Folge). Lina hat es jetzt gemerkt und tippt zurück. Doppeltipp-Schutz (`expect`) verhindert nur gleichzeitiges Tippen, nicht Ping-Pong. Um 7:02 ist zweimal weitergereicht worden, Ben ist dran. 7:03 Ben wieder weiter. Mama: „Schluss! Ich schalte das ab.“ Sie stellt die Reihenfolge in der App auf „täglich“ (automatisch) – Tippen geht trotzdem.

**12:45 – Schulbrief Zeugnis (Elternbrief-Scanner).** Mama scannt in der App den Brief „Zeugnisausgabe Fr 29.01., Unterricht endet 10:35, Betreuung ab 10:35 nur nach Anmeldung bis Mi 27.01.“ Claude schlägt vor: Termin „Zeugnisausgabe“ (ganztägig, Lina + Ben), Frist „Betreuung anmelden bis Mi“. Übernommen. Was **nicht** passiert: „Bringen & Abholen“ erfährt nicht, dass Fr schon um 10:35 Schluss ist (Escort-Plan rechnet mit normalem Freitag 13:00/Hort). Keine Lücken-Warnung, weil die Zeit des Abholens nicht aus dem Brief kommt.

**16:15 – Ben, Fußball.** Ben steht auf 2 m, wird erkannt. Proaktiv (neues Konzept): „Ben, in 15 Minuten ist Fußball. Hast du deine Schienbeinschoner?“ Heute: Mitbringliste nur im Morgen-Fahrplan (`pack_rules`), nachmittags meldet sich nichts. Ben vergisst die Schoner, Mama fährt sie hinterher.

**19:00 – Kinderschutz-Frage.** Beim Abendbrot hat Ben gehört, dass Opa Heinz (Papas Vater) im Krankenhaus ist. Ben allein vor dem Tablet: „Hallo Tablet, muss Opa jetzt sterben?“ KI (`ASK_SYSTEM`, `fun.ts`): „Das ist eine wichtige Frage. Ich weiß nicht, wie es deinem Opa geht. Sprich am besten mit Mama oder Papa darüber, die wissen mehr und nehmen dich in den Arm.“ – Inhaltlich okay. **Aber:** Mama und Papa erfahren nicht, dass Ben das beschäftigt. Er sagt es ihnen nicht. Abends weint er im Bett, Papa weiß nicht warum.
→ Wunsch Eltern: „Wenn ein Kind so etwas fragt, will ich das wissen (nicht den Wortlaut, aber das Thema).“

**19:45 – Abendroutine mit Kontrolle?** Mama will die Abendroutine-Punkte nur geben, wenn wirklich Zähne geputzt sind. Vorschlag: Zahnputz-Timer 2 Min mit Lied am Tablet → erst danach abhakbar. Gibt es nicht (Sprach-Timer existiert, aber nicht mit der Routine verbunden).

---

## Mittwoch, 27. Januar 2027 (trocken, 2 °C)

**06:50 – Ben krank.** Ben hat Fieber. Papa sagt am Tablet: „Hallo Tablet, Ben ist heute krank.“ → Absicht `absence`, Rückfrage, Daumen hoch (heute: „Ja“) → eingetragen. Morgen-Fahrplan für Ben fällt weg. Gut. **Aber:** Bens Gewohnheit „Zähne putzen“ verliert heute Abend einen Schritt, wenn er im Bett bleibt (Garten kennt keine Abwesenheiten, `garden.ts`/`motivation/garden.ts`). „Schuhe ins Regal“ bleibt offen und färbt sich am Abend „verpasst“. „Tisch decken“ (täglich weiter) würde Ben heute treffen.

**10:00 – Ben krank zuhause, Mama im Homeoffice.** Ben liegt auf dem Sofa, ruft aus 4 m: „Hallo Tablet, erzähl mir was von Haien.“ Fernerkennung klappt nicht (Sofa außerhalb des Kamerabilds), Stimme schon. KI erzählt kindgerecht. Danach: „Und noch was von Haien“, 20 Minuten lang. Mama hat einen Call, das Tablet ist laut. Kein „Leise-Modus/Homeoffice-Modus“ (z. B. Antworten nur auf dem Bildschirm, wenn ein Elternteil „Call“ gesagt hat).
**10:30** Ben: „Darf ich Tablet spielen?“ – meint Medienzeit. Er hat 10 ⭐. Kranktag-Regel der Eltern: „wenn krank, eine Stunde Hörspiel/Film umsonst“ – nirgends abbildbar.

**15:30 – Lina, Hausaufgaben.** Lina: „Hallo Tablet, was ist das Gegenteil von ‚ehrlich‘?“ → „Unehrlich oder verlogen.“ Lina: „Und was ist 345 mal 12?“ → KI rechnet: „4140.“ Lina schreibt es ab. Hausaufgabe erledigt – gelernt nichts. Mama: „Das Tablet soll bei Hausaufgaben **erklären, nicht vorsagen**.“ → Hausaufgaben-Modus fehlt (Hinweis-Stufen statt Lösung).

**16:40 – Schwimmkurs.** Lina 2 m, erkannt: Heute (neues Konzept) proaktiv „Lina, um 17 Uhr Schwimmen. Schwimmtasche, Haargummi, Mütze für danach – es sind 2 Grad.“ Teilweise heute im Morgen-Fahrplan (Kalender-Stichwort „Schwimm“ → Mitbringliste, Wetter → Mütze). Nachmittags kommt keine Erinnerung. Lina hat aber selbst daran gedacht.

**19:20 – Streit Abendroutine.** Ben (krank, im Bett) – Lina hakt seine Abendroutine **für ihn** ab, damit er seine 10 Sterne bekommt („weil er krank ist“). Ben: 20 ⭐. Mama findet das süß, Papa findet das Betrug. Das System kann nicht unterscheiden. Eltern brauchen eine Regel: Abendroutine-Punkte nur bei Anmeldung des Kindes (oder Eltern).

---

## Donnerstag, 28. Januar 2027 (Diktat-Tag, sonnig, −1 °C)

**06:55 – Lina nervös.** Lina: „Hallo Tablet, frag mich die Lernwörter ab!“ – geht nicht (siehe Mo). Mama diktiert schnell 5 Wörter beim Frühstück. Lina: „Wenn ich eine 1 schreibe, krieg ich dann Sterne?“ – Belohnung für Noten ist bei Bergers umstritten. Mama: „Für Üben ja, für Noten nein.“ Das System kennt den Unterschied nicht.

**07:10 – Ben wieder gesund.** Papa: „Ben ist wieder gesund.“ → `absence.end`. Klappt. Ben will Fußball heute, das Tablet: „Heute um halb fünf Fußball.“ Ben: Daumen hoch – Bestätigung wofür? Ein Daumen ohne offene Frage sollte etwas Sinnvolles tun (z. B. „Klasse, ich erinnere dich um vier“).

**13:30 – Lina nach dem Diktat.** Lina kommt rein, wird auf 3 m erkannt. Tablet (proaktiv, weil es den Diktat-Termin seit Fr kennt): „Hallo Lina! Wie lief das Diktat?“ Lina: Daumen hoch. Tablet: „Super! Willst du der Mama eine Nachricht schicken?“ – das wäre die gewünschte Reaktion. Heute: Begrüßung (`greeting.ts`) kennt nur Aufgaben, Punkte, nächsten Termin, Wetter, Geburtstage; **keine Rückfrage zu vergangenen Terminen** und kein Gefühls-Check-in.

**16:10 – Ben vor dem Training, Schienbeinschoner.** Wie Di: keine Nachmittags-Erinnerung. Diesmal liegen die Schoner im Flur – Ben hat sie selbst gesehen.

**18:30 – Motivationsloch.** Woche 4: Die Kinder haken weniger ab. Lina: seit Sonntag 2 Ämtli (sonst 5–6/Woche); „Lesen“ seit 3 Tagen nicht (Streak gerissen, Pflanze verliert Schritte – „🌿 → 🌱“). Lina: „Der Garten ist eh doof, der wird nie blühen.“ Die 6-Wochen-Blüte ist für eine 10-Jährige sehr weit weg. Niemand bemerkt den Abfall – die Eltern sehen keine Trend-Auswertung, das Tablet sagt nichts.
→ Wunsch Mama: „Sag mir, wenn die Kinder nachlassen, und schlag mir vor, was ich ändern kann (neue Belohnung, kleinere Ziele, Überraschungsaufgabe).“

**19:30 – Lina fragt allein:** „Ist das Gymnasium schwer? Muss ich da hin?“ KI (`ask`): neutrale Antwort, „sprich mit deinen Eltern“. Lina will aber sagen, was SIE möchte (sie will auf das Gymnasium, wo ihre Freundin Mia hingeht). Es gibt keinen Ort, wo Lina ihre Meinung/Wünsche zum Schulwechsel festhält.

---

## Freitag, 29. Januar 2027 (Zeugnistag, 3 °C, bewölkt)

**06:40 – Morgen.** Ansage: „Heute ist Zeugnisausgabe. Ihr habt nach der dritten Stunde Schluss.“ – Der Termin „Zeugnisausgabe“ steht im Kalender (aus dem Scan), aber das Ende 10:35 war nur im Freitext. Das Tablet sagt also nur: „Heute: Zeugnisausgabe.“ Abholen 10:35? Weiß das Tablet nicht.

**10:35 – Abholen.** Mama (Homeoffice) hat es im Kopf, fährt los. Papa denkt, Hort. Funktioniert durch Zufall. Beinahe-Lücke.

**11:15 – Zeugnis zuhause.** Lina hält ihr Zeugnis stolz vor die Kamera: „Tablet, guck mal!“ – Das neue Konzept müsste hier **nicht** fotografieren und auswerten (sensibel, Noten), aber könnte gratulieren und ein „Zeugnis-Moment“-Foto auf Wunsch an Oma/Papa schicken (Pinnwand-Foto ist möglich, aber dann sehen es alle, auch Gäste/Babysitter am Tablet). Ben (1. Klasse, Berichtszeugnis ohne Noten) will auch: „Guck mal meins!“ Ben bekommt von Oma per Telefon 5 € versprochen, Lina 10 € → Fairness-Thema analog.
Eltern-Regel: „Zeugnis-Bonus: je Kind 30 ⭐ für das ganze Halbjahr, nicht für Noten.“ Muss Mama in der App per „Punkte anpassen“ (`adjustPoints`) zweimal buchen. Kein „Bonus an alle Kinder“ mit einer Ansage am Tablet.

**13:00 – Belohnung Kino.** Lina hat 52 + 30 = 82 ⭐, Kino kostet 150. Familien-Glas: 214 → 286, noch 14 bis Pizza-Abend. Lina rechnet: „Wenn ich jetzt noch Spülmaschine mache, ist das Glas fast voll.“ Gute Motivation! Lina räumt aus (diesmal richtig) → Glas 291.

**15:00 – Jule (Babysitterin) kommt, Eltern bis 22 Uhr eingeladen.** Babysitter-Modus bis 22:00. Jule fragt das Tablet: „Wie lange dürfen die Kinder heute fernsehen?“ Antwort: keine Daten. Ben: „Ich hab Medienzeit gekauft, ich darf!“ (stimmt: 15 Min am Fr eingelöst, „offen“ weil Mama nicht auf „erfüllt“ gedrückt hat; `redemptions` mit `fulfilledAt = null`). Jule kann eingelöste, offene Belohnungen nicht sehen oder als erfüllt markieren. Ben „löst“ die Medienzeit ein zweites Mal ein.
**17:00** Ben spricht Jule an: „Tablet, Jule ist doof“ – nein, das sagt er nicht zum Tablet. Ben sagt: „Hallo Tablet, ich bin Lina.“ (Verstellt die Stimme.) Name-Sagen reicht nicht (beide haben eine Sprach-/PIN-Hürde) – gut. Ben versucht es dann mit Linas Gesicht-Foto auf dem Wunschzettel-Bild … das gibt es nicht. Ok.

**19:15 – Gute-Nacht mit Jule.** Jule: „Hallo Tablet, erzähl eine Geschichte für Ben, 5 Minuten.“ Klappt. Ben: „Lina soll auch drin vorkommen und der Dino von letzter Woche.“ Das Tablet erinnert sich nicht an die Geschichte vom 22.01. (Gedächtnis 3 Minuten, nur im Arbeitsspeicher). Fortsetzungsgeschichten wären der Hit.

**20:10 – Ben nicht im Bett.** Bens Schlafenszeit 19:45 (Babysitter-Hinweis). Ben schleicht zum Tablet: „Erzähl einen Witz!“ – Tablet macht es. Jule hört es. Kein Kinder-Sprachschluss nach Schlafenszeit.

---

## Samstag, 30. Januar 2027 (sonnig, 5 °C) – Tag der offenen Tür

**07:00 – Ampel.** Ben steht 6:40 vor roter Ampel (Wochenende 7:15). Diesmal wartet er. Das Tablet hat das bemerkt (Gesicht seit 6:40 im Bild, still): „Ben, super gewartet! Noch 30 Minuten.“ – existiert so nicht; die Aufsteh-Ampel gibt **keine Punkte fürs Warten** (Eltern wünschen sich genau das: „Im Bett bleiben bis grün = 2 ⭐“).

**09:30 – Tag der offenen Tür, Gymnasium am Kurpark (10–13 Uhr).** Termin steht im Kalender. Lina will vorher wissen: „Wie lange brauche ich mit dem Bus dahin?“ Der Abfahrtsmonitor (`transit_stops`) zeigt nur die festen Haltestellen (Linas Grundschule-Weg). Frage an KI → „Das weiß ich nicht.“ Transitous kann Verbindungen, aber nicht als Absicht „Weg zu Ort X“.
→ Schulwahl-Vergleich: Schulweg, Ganztag bis wann, Fremdsprache, wer aus der Klasse geht hin – Lina möchte das mit Mama vergleichen.

**13:30 – Nach dem Besuch.** Lina will ihre Eindrücke festhalten: „Hallo Tablet, merk dir: Die Bio-Räume waren cool und es gibt eine Robotik-AG.“ → Keine Notiz-Absicht; Pinnwand per Sprache gibt es nicht (nur Tippen/Foto). Lina tippt eine Pinnwand-Notiz – die dann aber alle sehen (inkl. Babysitter) und die nach Ablauf verschwindet.
→ Ein „Projekt Schulwechsel“ mit Linas Notizen, Fristen (Anmeldebogen bis 05.03.), Tagen der offenen Tür (Gymnasium 2: Sa 06.02.) und Checkliste (Geburtsurkunde-Kopie, Zeugnis-Kopie, Passfoto) wäre ideal.

**15:00 – Glas voll.** Ben räumt (mit Lina zusammen) Schuhe + Eimer: Glas 300/300 → Feier am Tablet (Konfetti, Push). Ben: „Pizza!“ Eltern lösen in der App ein. Das Tablet fragt **nicht** „Wann wollt ihr den Pizza-Abend machen? Heute Abend ist frei“ und legt keinen Termin an / kein Pizza-Gericht in den Essensplan / keine Zutaten auf die Picnic-Liste. Das wäre „alles im Kosmos wissen“.

**17:30 – Neues Glas.** Mama startet ein neues Glas. Die Kinder dürfen nicht mitbestimmen, wofür gesammelt wird – eine Abstimmung „Nächstes Glas: Trampolinhalle / Zoo / Übernachtungsparty“ müsste Mama separat anlegen.

**18:00 – Pizza-Abend & Spieleabend.** Ben: „Hallo Tablet, spiel was mit uns!“ → Keine Spiele. Ein Familien-Quiz (Wissensfragen in zwei Schwierigkeitsstufen, Ben mit Bildern) oder „Wer bin ich?“ mit Daumen hoch/runter wäre der perfekte Einsatz der Gestensteuerung.

---

## Sonntag, 31. Januar 2027 (Regen, 7 °C)

**08:00 – Ben, Medienzeit-Bilanz.** Papa will wissen: „Wie viel Medienzeit hatten die Kinder diese Woche?“ Antwort aus Einlösungen möglich (Ben 3× 15 Min eingelöst, davon 1× doppelt bei Jule), aber tatsächlich geschaut: unbekannt. Papa: „Ich will ein Wochenkontingent: 3 Stunden, sichtbar als Sanduhr.“

**10:30 – Wunschzettel & Oma.** Oma (zu Besuch) fragt: „Was wünscht sich Lina?“ Oma hat kein Konto; am Tablet sieht sie die Wünsche, kann aber nicht reservieren (Reservieren braucht Anmeldung). Lina steht daneben und sieht, dass Oma auf den Tintenroller schaut → Überraschung kaputt. (Reservierung wird Lina nie gezeigt – aber das Hinschauen ist analog.)

**14:00 – Lina, Lese-Gewohnheit neu.** Lina: „Kann ich meinen Garten neu pflanzen? Ich will lieber ‚Klavier üben‘.“ Neu pflanzen geht nur durch Eltern (App). Lina möchte selbst Gewohnheiten vorschlagen (Eltern bestätigen per Daumen/Push).

**16:00 – Ben übt Lesen.** Ben hat ein Erstlesebuch. „Hallo Tablet, hör mir zu, ich les dir vor.“ Gibt es nicht. Whisper könnte das Vorgelesene mitschreiben und mit dem Text vergleichen (Kamera auf die Buchseite) → Lob und Hilfe bei schweren Wörtern. Spec: „Lese-Tracker bewusst nicht“ – das hier wäre aber Lese-_Hilfe_, kein Tracker.

**18:30 – Wochenrückblick (Papa improvisiert).** Papa möchte: Woche zusammengefasst (Ämtli je Kind, Glas voll 🎉, Zeugnis, Diktat, Ben krank, Garten), „Held der Woche“ per Abstimmung, Ausblick (Mo: 2. Halbjahr beginnt, neuer Stundenplan; Di Fußball; Mi Schwimmen; Sa: Tag der offenen Tür Gymnasium 2; Frist Anmeldebogen 05.03.). Er muss es selbst zusammensuchen.

**19:45 – Abendroutine, diesmal richtig.** Mama hat eine Hausregel: Lina hakt nur ihre Routine ab, angemeldet per Gesicht. Weil das technisch nicht erzwungen ist, gilt es nur, solange Mama zuschaut.

**20:30 – Fazit der Kinder.**

- Lina: „Das Tablet ist cool für Witze und das Glas. Aber es soll mir beim Lernen helfen und nicht immer alles Mama fragen. Und Ben soll nicht immer weitertippen.“
- Ben: „Ich will mehr Sterne. Und dass es mir vorliest, was ich machen soll. Und Fußball-Geschichten.“
- Mama: „Ich will wissen, was die Kinder fragen, und Medienzeit im Griff. Und Schummeln soll nicht so leicht sein.“
- Papa: „Sonntags ein Wochenrückblick, und die Ampel soll Ben fürs Warten loben.“

---

## Befundliste (Kurzform)

Siehe Rückmeldung an den Koordinator (W4-01 bis W4-28).

| ID    | Tag           | Bereich            | Befund                                                                                                               | Vorschlag                                                                               | gibt es schon?                                                      | Wert    |
| ----- | ------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------- |
| W4-01 | Fr 22.        | Abendroutine       | Jedes Kind ohne Anmeldung und ohne Zeitfenster abhakbar, 5 Schritte in 4 s = 10 ⭐, Geschwister haken füreinander ab | Nur erkannte Person/Eltern, nur im Fenster, Zahnputz-Timer als Schritt                  | teilweise – kiosk/evening/+server.ts, together.ts toggleEveningStep | hoch    |
| W4-02 | Fr 22./Di 26. | Wer ist dran       | Weiterreichen ohne Anmeldung, Ping-Pong, keine Historie                                                              | Weiter nur nach Erledigt, Tausch mit Daumen des anderen, Verlauf, Glücksrad             | teilweise – turns.ts, kiosk +page.server.ts `turn`                  | hoch    |
| W4-03 | Fr 22.        | Aufgaben           | Halb erledigt abgehakt, Rückbuchung ohne Erklärung                                                                   | Nachweis-Stufe je Aufgabe (Foto vorher/nachher, Eltern-Daumen), Teilpunkte              | nein – chores.ts completeChore                                      | hoch    |
| W4-04 | Sa 23.        | Biometrie          | Handyfoto meldet Geschwister an (Liveness aus), Erkältung blockiert Ben, kein Protokoll                              | Lebenderkennung per Geste, Gesicht+Stimme für Punkte, Rückfrage, Anmeldeprotokoll       | teilweise – face/engine.ts, biometrics.ts                           | hoch    |
| W4-05 | Fr 22./29.    | Belohnungen        | Unbegrenzt einlösbar, Doppel-Einlösung beim Babysitter                                                               | Limits/Zeitfenster je Belohnung, Gutscheine im Babysitter-Modus                         | nein – rewards nur cost                                             | hoch    |
| W4-06 | Fr 22./So 31. | Medienzeit         | Niemand misst eingelöste Zeit, keine Wochenbilanz                                                                    | Minuten-Konto, Sanduhr-Timer, Warnung, Hausregeln                                       | nein (Spec: bewusst nicht)                                          | hoch    |
| W4-07 | Mo 25.        | Nicht-Leser        | Aufgaben/Abend/Belohnungen/Abstimmung nicht vorgelesen                                                               | Vorlese-Modus, „Was kommt jetzt?“, Bilder an Optionen                                   | teilweise – Icons, chores.list                                      | hoch    |
| W4-08 | Sa 23.        | Fairness           | Gleiche Punkte 6 vs. 10, Stände nebeneinander                                                                        | Altersfaktor/persönliche Ziele, kein öffentliches Ranking                               | nein                                                                | hoch    |
| W4-09 | Do 28.        | Motivation         | Abfall nach 3 Wochen unbemerkt, Blüte zu weit weg                                                                    | Trend-Hinweis an Eltern, Wochen-Quests, Abzeichen, Streak-Joker                         | teilweise – garden.ts, jar.ts                                       | hoch    |
| W4-10 | Mo 25./Mi 27. | Lernen             | Kein Übungsmodus, KI sagt Hausaufgaben vor                                                                           | Lernwörter per Kamera, Diktat + Blatt-Korrektur, Quiz-Runden, „erklären statt vorsagen“ | nein – fun.ts                                                       | hoch    |
| W4-11 | Fr 22.        | Schule             | Diktat/Arbeiten/HA nirgends, Kind kann Termin nicht anlegen                                                          | Wochenplan-Foto → KI, Countdown + Lernplan, Kind schlägt Termin vor                     | nein – untis.ts                                                     | hoch    |
| W4-12 | Fr 29.        | Zeugnistag         | Schluss 10:35 erreicht Abholplan nicht                                                                               | Sondertage mit Endzeit → escort_changes + Lücken-Warnung, Bonus an alle                 | teilweise – letters.ts, escort.ts                                   | mittel  |
| W4-13 | Sa 30.        | Schulwechsel       | Kein Ort für Linas Meinung, Vergleich, Checkliste                                                                    | Projekt Schulwechsel (Schulweg, Notizen, Fristen, Unterlagen)                           | teilweise – deadlines.ts                                            | mittel  |
| W4-14 | Mo 25.        | Sprachnachricht    | „Sag Papa …“ fehlt, Antwort nicht angekündigt, nur an Eltern                                                         | Absicht Nachricht, Ankündigung bei Erkennung, Oma als Empfängerin                       | teilweise – kiosk/messages/send                                     | mittel  |
| W4-15 | Fr 22./29.    | Schlafenszeit      | Sprache nachts aktiv, endlos Geschichten                                                                             | Kinder-Sprachruhe ab bedtime, 1 Geschichte/Abend                                        | nein – +layout.svelte                                               | mittel  |
| W4-16 | Di 26.        | Kinderschutz       | Eltern erfahren nicht, was Kinder belastet                                                                           | Themen-Rückblick, Altersprofile                                                         | teilweise – fun.ts ASK_SYSTEM                                       | hoch    |
| W4-17 | Sa 23./So 24. | Abstimmung         | Nur Eltern legen an, Ben kann nicht lesen, Wetter fehlt                                                              | Kinder schlagen vor, Fingerzahl-Abstimmung, Bilder, Wetter-Check                        | teilweise – createPoll (App)                                        | mittel  |
| W4-18 | So 24.        | Wunsch/Sparziel    | Kein Wunsch per Sprache/Foto, kein Sparziel                                                                          | Sprach-Wunsch + Foto, Sparziel-Balken                                                   | teilweise – kiosk family `wish`                                     | mittel  |
| W4-19 | Sa 23.        | Einkauf            | Ben setzt Süßes auf die Liste → Picnic-Korb                                                                          | Kinder-Einträge als Wunsch, beim Füllen bestätigen                                      | teilweise – shopping.add                                            | mittel  |
| W4-20 | Di 26.        | Proaktiv           | Nachmittags keine Erinnerung an Trainingstasche                                                                      | Personen-Hinweise bei Erkennung, Nerv-Schutz                                            | teilweise – morning.ts, greeting.ts                                 | hoch    |
| W4-21 | Mo 25.        | Mehrere Personen   | Zwei Kinder gleichzeitig → falsche Zuordnung                                                                         | Geteilte Ansicht, Sprecher per Gesicht+Richtung                                         | nein                                                                | hoch    |
| W4-22 | Sa 23.        | Gesten             | Daumen ohne Frage, Gestenspiel, Kind bestätigt Eltern-Frage                                                          | Gesten nur der angesprochenen Person, Spiel-Erkennung                                   | nein                                                                | hoch    |
| W4-23 | Mi 27.        | Krank              | Garten-Schritt weg, Ämtli verpasst, Turn trifft Kranke                                                               | Abwesenheiten überall berücksichtigen                                                   | nein                                                                | hoch    |
| W4-24 | Sa 30.        | Ampel              | Kein Lob fürs Warten, keine Sprache                                                                                  | ⭐ fürs Warten, leise Ansage + Hörspiel                                                 | teilweise – ampel                                                   | mittel  |
| W4-25 | Sa 30.        | Glas               | Voll, aber keine Folgeaktion; Kinder bestimmen nächstes Ziel nicht                                                   | Termin/Essen/Einkauf vorschlagen, Ziel-Abstimmung, Teamwork-Bonus                       | teilweise – jar.ts                                                  | mittel  |
| W4-26 | So 31.        | Wochenrückblick    | Fehlt                                                                                                                | Sonntagsrunde mit Erfolgen, Held der Woche, Ausblick                                    | nein                                                                | mittel  |
| W4-27 | Fr 29./Sa 30. | Spiele/Geschichten | Kein Familienspiel, Fortsetzungen vergessen                                                                          | Familien-Quiz, „Wer bin ich?“, Geschichten-Serien                                       | teilweise – story, memory.ts                                        | mittel  |
| W4-28 | So 31.        | Mitbestimmung      | Kinder können nichts vorschlagen                                                                                     | Vorschlags-Postfach mit Eltern-Daumen                                                   | nein                                                                | mittel  |
| W4-29 | So 31.        | Lesen Ben          | Vorlesen-Üben fehlt                                                                                                  | „Hör mir zu“ mit Buchseite per Kamera                                                   | nein (Spec: Lese-Tracker bewusst nicht)                             | mittel  |
| W4-30 | Mi 27.        | Homeoffice         | Tablet laut im Call                                                                                                  | Leise-Modus: nur Bildschirm                                                             | nein                                                                | niedrig |

Quellen zu Hessen: kultus.hessen.de (Übergang 4→5), profiling-institut.de/zeugnistermine (kein landesweiter Zeugnistag in Hessen, Schule legt fest).
