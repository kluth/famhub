/**
 * „Was ist neu?“ – kurze Hinweise nach einem Update, in der App für Erwachsene. Neueste zuerst.
 * Ein Eintrag erscheint, bis die Person ihn als gelesen markiert.
 */
export type NewsEntry = {
	/** Tag der Veröffentlichung (UTC), JJJJ-MM-TT */
	date: string;
	title: string;
	text: string;
	/** Optionaler Link in der App */
	href?: string;
};

export const NEWS: NewsEntry[] = [
	{
		date: '2027-01-02',
		title: 'Neu: Anschaffungen mit Preisvergleich – und aktuelle Vertragspreise',
		text: 'Unter Mehr → Anschaffungen plant ihr größere Käufe wie eine Waschmaschine: bis zu drei Modelle je Gerät, FamHub prüft die Preise alle paar Stunden auf der Produktseite und in den Prospekten und meldet neue Tiefstpreise. Pakete wie ein NAS bekommen Komponenten (4× Festplatte …). Zweck und wegfallende Abos erkennt die KI – ohne KI helfen Faustregeln – und FamHub rechnet grob aus, wann sich der Kauf bezahlt macht. Mit eigenem Anthropic-Schlüssel sucht die KI fehlende Preise im Netz und recherchiert einmal im Monat die aktuellen Preise eurer Abos und Verträge; übernommen wird nur, was ihr antippt. Per Sprache: „Was kostet die Waschmaschine gerade?“',
		href: '/app/anschaffungen'
	},
	{
		date: '2027-01-02',
		title: 'Aufgeräumt: jede Seite zeigt nur das Nötige',
		text: 'Erklärtexte sind jetzt ausgeblendet – das „?“ oben rechts blendet sie wieder ein, wenn ihr etwas nachlesen wollt. Einstellungen, Fahrpläne und Abendroutinen sind zugeklappt und zeigen nur eine Zeile Stand; antippen klappt sie auf. „Mehr“ ist ein Kachelraster, die Suche findet weiter alles. Sprachbefehle sind nach Bereich sortiert und zugeklappt, beim Suchen gehen sie auf.',
		href: '/app/more'
	},
	{
		date: '2027-01-02',
		title: 'Übersichtlicher am Handy: „＋“ unten rechts und Bearbeiten direkt am Eintrag',
		text: 'Unten rechts sitzt jetzt ein „＋“: antippen, und es klappt ein Menü auf – Neuer Termin, Neue Aufgabe, Auf die Einkaufsliste, Notiz an die Pinnwand, Morgen-Erinnerung, Mitnehmen-Regel. Was zur gerade offenen Seite gehört, steht ganz unten, direkt am Daumen. Formulare öffnen sich als Fenster von unten statt als lange Liste, und jeder Eintrag hat seinen Stift: Aufgaben, Morgen-Erinnerungen und Mitnehmen-Regeln lassen sich direkt dort ändern.',
		href: '/app/chores'
	},
	{
		date: '2027-01-02',
		title: 'Nichts mehr vergessen: Erinnerungen aufs Handy und dringende Aufgaben',
		text: 'Morgen-Erinnerungen („Nicht vergessen“) kommen jetzt zur eingestellten Uhrzeit (Standard 6:30) als Mitteilung aufs Handy, bei Kindern auch an die Eltern. Neue Aufgaben lassen sich als „❗ Dringend“ markieren: Sie stehen ganz oben und hervorgehoben, kommen morgens aufs Handy und nachmittags (Standard 16:00) nochmal, falls sie noch offen sind. Beide Uhrzeiten stehen unter Morgen. Per Sprache: „Erinnere Ben jeden Montag früh an die Schwimmsachen“ oder „Neue dringende Aufgabe: Anmeldung unterschreiben“.',
		href: '/app/morning'
	},
	{
		date: '2027-01-02',
		title: 'Alle 2 Wochen – irgendwann in der Woche',
		text: 'Neuer Rhythmus „Alle N Wochen“: Die Aufgabe ist die ganze Woche über dran, welcher Tag, ist egal. Klappt es nicht, bleibt sie als „überfällig“ oben stehen, bis sie erledigt ist. Aufgaben mit Spielraum zeigen „diese Woche · noch 3 Tage“. Mit „Nicht bei Regen oder Sturm“ nennt FamHub bei schlechtem Wetter den besseren Tag, etwa „Heute Sturm – besser am Donnerstag“. Per Sprache: „Neue Aufgabe für Ben: Kaninchenstall ausmisten alle zwei Wochen“.',
		href: '/app/chores'
	},
	{
		date: '2027-01-02',
		title: 'Aufgaben beliebig oft abhaken',
		text: 'Beim Anlegen einer Aufgabe gibt es „Auch öfter abhaken“ – für die fünfte Waschmaschine am Tag. Auf Wunsch gibt es Punkte nur für die ersten Male. Fertige Aufgaben wandern in der App nach „Erledigt heute“ und am Tablet in „Erledigt“ unter jeder Person; ein Balken zeigt, wie viel vom Tag geschafft ist. Dort lässt sich jederzeit „noch einmal“ abhaken. Per Sprache: „Ich habe die Waschmaschine angemacht“ oder „Wie oft wurde heute die Waschmaschine angemacht?“.',
		href: '/app/chores'
	},
	{
		date: '2027-01-02',
		title: 'Aufgaben-Vorlagen mit Auswahl',
		text: 'Vorlagen wie „{Raum} aufräumen“ oder „{Ding} wegräumen“: Beim Anlegen einer Aufgabe tippt ihr die Vorlage an und wählt Räume oder Dinge aus – einen oder mehrere, als eigene Aufgaben oder zusammen als eine. Vorlagen und Auswahllisten (Räume, Dinge oder eigene wie „Fenster“) pflegt ihr unter Aufgaben → Vorlagen & Listen. Per Sprache: „Neue Aufgabe für Ben: Bad und Flur aufräumen“ oder „Neuer Raum: Dachboden“.',
		href: '/app/chores/vorlagen'
	},
	{
		date: '2027-01-01',
		title: 'Morgen-Erinnerungen für alle',
		text: 'Unter Morgen in der App gibt es jetzt „Erinnerungen am Morgen“: für eine Person oder alle, an einem Tag oder jede Woche – auch für Erwachsene ohne eigenen Fahrplan. Morgens stehen sie groß am Tablet unter „Nicht vergessen“, oben auf der Startseite und in der Morgen-Ansage. Antippen hakt sie für heute ab. Per Sprache: „Erinnere mich morgen früh an den Zahnarzttermin“ oder „Was soll ich heute nicht vergessen?“.',
		href: '/app/morning'
	},
	{
		date: '2027-01-01',
		title: 'Spieleabend: Figuren, Moderator und Buzzer-Pulte',
		text: 'Statt Tier-Emojis wählt jetzt jede Person am Handy eine eigene Cartoon-Figur – von Kapitänin Flosse bis Robo Bit. Die Figuren stehen am Fernseher hinter leuchtenden Buzzer-Pulten, grübeln, drücken, jubeln oder lassen die Schultern hängen. Moderator Rico Rampenlicht begrüßt alle und kommentiert die Auflösung in einer Sprechblase.'
	},
	{
		date: '2027-01-01',
		title: 'Spieleabend wird zur Show',
		text: 'Mit Musik, Moderator, Konfetti und Siegerehrung samt Ehrenpreisen. Neu ist das Kritzel-Duell: Eine Person malt am Handy, alle anderen raten, und der Fernseher zeigt jeden Strich. Vom Handy fliegen Emoji-Reaktionen über den Bildschirm. Musik und Moderator lassen sich oben am Tablet abschalten.'
	},
	{
		date: '2027-01-01',
		title: 'Spieleabend: Partyspiele mit dem Handy',
		text: 'Tablet oder Fernseher wird zur Spielshow: Auf der Familienseite „Spieleabend“ antippen oder sagen „Spieleabend starten“. Alle scannen den QR-Code mit dem Handy – ganz ohne Konto – und spielen Blitz-Quiz, Schätzmeister oder „Wer von uns?“. Das Handy ist der Controller, der Fernseher zeigt Fragen, Auflösung und Siegerehrung.'
	},
	{
		date: '2026-12-31',
		title: 'Morgenroutine jederzeit starten',
		text: 'Wochenende, Ferien oder Sport am Nachmittag: Startet die Morgenroutine mit Fahrplan, Mitbringliste und Zeit-Scheibe, wann ihr wollt – am Tablet über den runden Knopf unten rechts, in der App unter Morgen oder per Sprache: „Morgenroutine starten, los um 15 Uhr“.',
		href: '/app/morning'
	},
	{
		date: '2026-12-31',
		title: 'Läuft jetzt auch auf älteren Fernsehern',
		text: 'FamHub funktioniert jetzt auch im Browser älterer Smart-TVs (etwa ab Baujahr 2021). Ist ein Browser noch älter, erklärt FamHub, wie es trotzdem geht – zum Beispiel per Bildschirm spiegeln oder mit dem Handy als Fernbedienung.',
		href: '/app/fernbedienung'
	},
	{
		date: '2026-12-31',
		title: 'FamHub im Urlaub – auch auf dem Fernseher',
		text: 'Koppelt den Fernseher in der Ferienwohnung „nur auf Zeit“ – nach dem letzten Tag wird die Kopplung von selbst gelöscht. Bedient wird er mit den Pfeiltasten der Fernbedienung oder mit eurem Handy als Fernbedienung, inklusive „Sag es dem Fernseher“ statt Mikro.',
		href: '/app/devices'
	},
	{
		date: '2026-12-30',
		title: 'Richtige Entfernungen auf der Karte',
		text: 'Tragt in den Einstellungen die Adresse eures Haushalts ein – dann stimmen die Entfernungen zu Terminen. Am Handy zeigt „Entfernung von mir“ die Strecke von dort, wo du gerade bist. Orte, die weit weg gefunden werden, markiert FamHub zum Prüfen.',
		href: '/app/settings#zuhause'
	},
	{
		date: '2026-12-30',
		title: 'Aufgaben-Pool und Runden',
		text: 'Aufgaben ohne feste Zuständigkeit landen im Pool – wer mag, tippt „Nehm ich“ oder sagt „Ich übernehme die Wäsche“. Außerdem können Aufgaben mehrmals anfallen: fest (3× am Tag) oder je nach Personenzahl im Haushalt.',
		href: '/app/chores#pool'
	},
	{
		date: '2026-12-30',
		title: 'ElevenLabs-Ansagen werden gespeichert',
		text: 'Was ElevenLabs einmal vorgelesen hat, liegt jetzt in FamHub und wird wiederverwendet – Satz für Satz. Das spart Kontingent; in den Einstellungen siehst du, wie viel.',
		href: '/app/settings#sprachausgabe'
	},
	{
		date: '2026-12-30',
		title: 'Termine auf der Karte',
		text: 'Termine mit Ort zeigen jetzt eine Karte mit Entfernung und Route. Alle Ziele der nächsten zwei Wochen siehst du unter Kalender → Karte, am Tablet fragst du „Wo ist der nächste Termin?“.',
		href: '/app/calendar/karte'
	},
	{
		date: '2026-12-29',
		title: 'Babysitter, Pinnwand-Foto und Steuerbelege per Sprache',
		text: '„Babysitter-Modus bis 23 Uhr“, „Mach ein Foto für die Pinnwand“ und „Beleg für die Steuer fotografieren“ – das Tablet öffnet gleich die Kamera. Steuerbelege landen direkt in der Steuer-Mappe (nur Eltern).',
		href: '/app/sprachbefehle'
	},
	{
		date: '2026-12-29',
		title: 'Routinen: Bausteine gleichzeitig',
		text: 'Bausteine einer Routine können jetzt auch parallel laufen: „⇉ gleichzeitig“ hängt einen Baustein an den davor. Das Tablet liest trotzdem alles in der Reihenfolge der Liste vor.',
		href: '/app/routinen'
	},
	{
		date: '2026-12-29',
		title: 'Eigene Routinen',
		text: 'Baut euch Abläufe aus Bausteinen: „Wir haben verschlafen!“ zeigt die Schnell-fertig-Liste, sagt, wer fahren kann, warnt vor Terminkonflikten und schreibt den Eltern. Jeder Sprachbefehl kann ein Baustein sein – auslösen per Satz oder per Knopf im Schnellzugriff.',
		href: '/app/routinen'
	},
	{
		date: '2026-12-29',
		title: 'Noch mehr per Sprache',
		text: 'Fragt das Tablet jetzt auch nach Kündigungsfristen, fehlenden Steuer-Belegen, Babysitter-Stunden, Einladungen und dem Garplan fürs Festessen. „Meilenstein: Ben kann Fahrrad fahren“ landet direkt auf der Erfolge-Wand.',
		href: '/app/sprachbefehle'
	},
	{
		date: '2026-12-29',
		title: 'Picnic an Feiertagen',
		text: 'Zehn Tage vor Feiertagen ohne Lieferung warnt FamHub und schlägt zwei Lieferungen vor. „Reicht das Essen bis zur nächsten Lieferung?“ rechnet mit Gästen und dem Essensplan.',
		href: '/app/shopping/picnic'
	},
	{
		date: '2026-12-29',
		title: 'Gewitter-Countdown, Fotokalender, Steuer-Mappe',
		text: 'Fragt am Tablet „Wann hört der Regen auf?“ oder „Kommt ein Gewitter?“ – zieht etwas auf, zeigt die Startseite einen Countdown mit Checkliste. Neu sind außerdem der Fotokalender mit Daumen-Abstimmung, das Babysitter-Stundenkonto mit Quittung und die Steuer-Mappe mit „fehlt noch“.',
		href: '/app/fotokalender'
	},
	{
		date: '2026-12-29',
		title: 'Erfolge-Wand, Verträge, Listen per Link',
		text: 'Meilensteine je Kind mit Monatsrückblick, Verträge mit Kündigungsfrist im Fristenwächter und „Wer bringt was?“-Listen für andere Familien.',
		href: '/app/meilensteine'
	},
	{
		date: '2026-12-29',
		title: 'Besuch, Belastung, Einladungen',
		text: 'Übernachtungsplan mit „Wo schläft Oma?“, „Wer trägt was?“ für Eltern und Anlässe von anderen mit Geschenk und Zusage.',
		href: '/app/uebernachtung'
	},
	{
		date: '2026-12-29',
		title: 'Ideen-Glas gegen Langeweile',
		text: 'Sagt am Tablet „Mir ist langweilig“ – FamHub zieht eine Idee passend zu Wetter und Alter. Außerdem: wer welche Tonne rausbringt, und Saisonartikel im Nachkauf.',
		href: '/app/ideen'
	},
	{
		date: '2026-12-29',
		title: 'Durchsage und Kerzen-Wächter',
		text: '„Essen ist fertig!“ vom Handy aufs Tablet – mit Gong. Und sagt „Kerzen an“: Ist länger niemand im Raum, fragt FamHub nach.',
		href: '/app/durchsage'
	},
	{
		date: '2026-12-29',
		title: 'Festmenü mit Garplan',
		text: 'Plant beim Fest die Gänge: FamHub warnt, wenn ein Gericht für jemanden am Tisch nicht passt, rechnet aus, wann was in den Ofen muss, und erinnert an Vorbestellungen beim Metzger oder Bäcker.',
		href: '/app/feste'
	},
	{
		date: '2026-12-29',
		title: 'Ohne Internet weiter',
		text: 'Fällt das Internet aus, läuft das Tablet über euer Heimnetz weiter und wechselt danach von selbst zurück. Die Adresse im Heimnetz tragt ihr unter „Tablets“ ein.',
		href: '/app/devices'
	},
	{
		date: '2026-12-29',
		title: 'Ein Profil für jedes Tablet',
		text: 'Ein zweites Tablet im Kinderzimmer? Unter „Tablets“ legt ihr fest, welche Bereiche es zeigt, wer sich dort anmeldet und wann nachts Kamera und Mikro schlafen. Ein neues Gerät übernimmt mit „Ersetzt“ alles vom alten.',
		href: '/app/devices'
	},
	{
		date: '2026-12-29',
		title: 'Familien-Wörterbuch',
		text: 'Sagt ihr „Brötle“ statt „Brötchen“? Unter „Sprachbefehle“ bringt ihr dem Tablet eure Wörter bei. Wenn es etwas erst beim zweiten Anlauf versteht, schlägt es das Wortpaar selbst vor.',
		href: '/app/sprachbefehle'
	},
	{
		date: '2026-12-29',
		title: 'Ruhezeit für Mitteilungen',
		text: 'Unter „Mitteilungen“ stellt ihr eine Ruhezeit ein: Was in der Zeit kommt, gibt es danach als eine Zusammenfassung. Dazu: höchstens ein paar laute Meldungen pro Stunde und Feiertage ohne Ton.',
		href: '/app/notifications'
	},
	{
		date: '2026-12-29',
		title: 'Lesen und Hören',
		text: 'Größere Schrift, langsamer oder lauter sprechen: Unter „Für mich“ stellt jede Person das für sich ein – für Kinder geht es unter Mitglieder. Das Tablet richtet sich danach, sobald es die Person erkennt.',
		href: '/app/ich'
	},
	{
		date: '2026-12-29',
		title: 'Handy verloren?',
		text: 'Unter „Für mich“ seht ihr, wo ihr angemeldet seid, und meldet einzelne Geräte ab. Ist ein Handy weg, meldet Mama oder Papa die Person unter Mitglieder mit einem Tipp überall ab.',
		href: '/app/ich'
	},
	{
		date: '2026-12-29',
		title: 'Leise-Modus für Calls',
		text: 'Im Call oder Meeting? Unter „Für mich“ oder per Sprache („Ich bin im Call bis 10 Uhr“) bleibt das Tablet still. Die Kinder tippen am Tablet, was sie brauchen, und du bekommst es leise aufs Handy. Und „Mama, kannst du kommen?“ ruft leise statt laut.',
		href: '/app/ich'
	},
	{
		date: '2026-12-29',
		title: 'Abendroutine früher starten',
		text: 'Sind die Kinder schon müde, startet ihr die Abendroutine sofort: in der App, am Tablet über den Schnellzugriff („schon müde?“) oder per Sprache („Lina ist müde, Abendroutine starten“). Gilt nur für heute.',
		href: '/app/evening'
	},
	{
		date: '2026-12-29',
		title: 'Alles per Sprache',
		text: 'Das Tablet versteht jetzt viel mehr: Fristen, Countdowns, Wunschzettel, Punkte, Essensplan, Hausaufgaben, Termine verschieben und mehr. Fehlt etwas, fragt es nach. Unter „Sprachbefehle“ seht ihr alles, tragt eigene Wörter ein und lasst die KI weitere ergänzen.',
		href: '/app/sprachbefehle'
	},
	{
		date: '2026-12-29',
		title: 'Lange Listen am Tablet',
		text: 'Einkaufsliste, Vorrat, Rezept und Gesundheit scrollen am Tablet jetzt bis zum letzten Eintrag – auch wenn die Liste länger als der Bildschirm ist. Der Schnellzugriff unten rechts verdeckt nichts mehr.',
		href: '/app/shopping'
	},
	{
		date: '2026-12-29',
		title: 'Gesichtserkennung ruhiger',
		text: 'Das Tablet hält Familienmitglieder bei schlechtem Licht oder schräg im Bild nicht mehr für Fremde: Es schaut über mehrere Bilder, zählt unscharfe Bilder nicht und schaltet erst bei eindeutig Fremden auf Besuch. Nicht erkannt und dann mit PIN angemeldet? Dann lernt es dein Gesicht von eben dazu.',
		href: '/app/settings'
	},
	{
		date: '2026-12-29',
		title: 'Schulwechsel',
		text: 'Schulen zur Auswahl vergleichen: Schulweg, Tag der offenen Tür im Kalender, Anmeldefrist im Fristenwächter, Notizen und Daumen vom Kind und eine Checkliste bis zum ersten Schultag.',
		href: '/app/schulwechsel'
	},
	{
		date: '2026-12-29',
		title: 'Was beschäftigt …?',
		text: 'Auf Wunsch je Kind: FamHub merkt sich die Wissensfragen am Tablet und zeigt die Themen der letzten vier Wochen. Das Kind sieht dieselbe Liste und kann Fragen löschen. Standardmäßig aus.',
		href: '/app/themen'
	},
	{
		date: '2026-12-29',
		title: 'Elternbriefe: Tablet-Kamera, Ausweichtermin, Geld, Suche',
		text: 'Briefe aus dem Ranzen lassen sich jetzt direkt am Tablet fotografieren. Ein Ausweichtermin ersetzt den alten Termin, mitzugebendes Geld kommt auf die Mitbringliste, Zettel zum Unterschreiben erscheinen am Vorabend. Alle Briefe des Schuljahres sind durchsuchbar.',
		href: '/app/letters'
	},
	{
		date: '2026-12-29',
		title: 'Hör mir zu',
		text: 'Kinder können dem Tablet eine Buchseite vorlesen: Seite fotografieren, laut lesen – FamHub lobt und nennt ein paar Wörter zum Üben. Gespeichert wird nichts. Am Tablet: Schule → „Hör mir zu“.'
	},
	{
		date: '2026-12-29',
		title: 'Hausaufgaben & Klassenarbeiten',
		text: 'Tragt Hausaufgaben und Arbeiten je Kind ein – oder fotografiert den Wochenplan. Für jede Arbeit gibt es einen kleinen Lernplan, am Tablet fragt ihr „Was habe ich auf?“.',
		href: '/app/hausaufgaben'
	},
	{
		date: '2026-12-29',
		title: 'Üben am Tablet',
		text: 'Lernwörter und Einmaleins-Reihen unter Mehr → Lernen anlegen, auch per Foto vom Blatt. Am Tablet: „Frag mich das Einmaleins“, „Diktat üben“ oder „Lernwörter abfragen“. Nach dem Diktat das Blatt in die Kamera halten. Bei Hausaufgaben erklärt das Tablet den Weg, sagt aber nicht das Ergebnis.',
		href: '/app/lernen'
	},
	{
		date: '2026-12-29',
		title: 'Ausflüge vorbereiten und Gutscheine',
		text: 'Bei jeder Ausflugsidee gibt es jetzt „Vorbereiten“: Wetter am Zielort, eine Packliste mit Vorlagen und eine Notiz fürs nächste Mal. Geschenkte Gutscheine wie „Kino von Oma“ stehen unter Mehr → Gutscheine – FamHub erinnert, bevor sie ablaufen. Am Tablet: „Was müssen wir für den Ausflug einpacken?“ und „Welche Gutscheine haben wir?“',
		href: '/app/gutscheine'
	},
	{
		date: '2026-12-29',
		title: 'Geburtstag: Ständchen, Glückwünsche und Danke-Liste',
		text: 'Am Geburtstag zeigt das Tablet eine eigene Seite mit Ständchen, Fotos aus dem letzten Jahr und Glückwünschen – auch von Verwandten über den Wunschzettel-Link. Wünsche lassen sich als „bekommen von …“ markieren, daraus wird die Danke-Liste.',
		href: '/app/wishes'
	},
	{
		date: '2026-12-29',
		title: 'Fest-Planer für den Kindergeburtstag',
		text: 'Unter „Mehr → Feste“: Gäste eintragen, jedem einen Zusage-Link schicken, Allergien und Abholer auf einen Blick, Mitgebsel und eigene Einkaufsliste. Eine Woche danach werden die Gastdaten gelöscht.',
		href: '/app/feste'
	},
	{
		date: '2026-12-29',
		title: 'Wer isst mit – und war es lecker?',
		text: 'Der Essensplan zählt, wer mitisst (Abwesende, Mensa, Gäste), und das Tablet rechnet die Portionen. 👍/👎 oder „Das war lecker“ fließen in die Vorschläge ein – und am Geburtstag gibt es das Lieblingsessen.',
		href: '/app/meals'
	},
	{
		date: '2026-12-29',
		title: 'Kochassistent am Tablet',
		text: 'Rezept öffnen, „Kochen“ tippen – dann Schritt für Schritt per Sprache: „weiter“, „Wie viel Mehl?“, Timer je Schritt. Im Kinder-Kochmodus geben Erwachsene Ofen- und Messer-Schritte frei.',
		href: '/app/meals'
	},
	{
		date: '2026-12-29',
		title: 'Mehrere Küchen-Timer',
		text: 'Kuchen und Nudeln zugleich: Das Tablet führt jetzt mehrere benannte Timer bis 4 Stunden. „Wie lange noch Kuchen?“ sagt die Restzeit, „Stopp den Kuchen-Timer“ beendet ihn.',
		href: '/app'
	},
	{
		date: '2026-12-29',
		title: 'Übe-Modus und Kleidergrößen',
		text: '„Ben übt jetzt Klavier“: Das Tablet startet den Timer, sagt die Notiz der Lehrkraft und hört bis „fertig mit üben“ weg. Neu unter „Mehr“: Kleidergrößen je Kind mit Verlauf – auch Oma kann nachsehen.',
		href: '/app/groessen'
	},
	{
		date: '2026-12-29',
		title: 'Kurse & Mensa, Rad oder Bus',
		text: 'Unter „Mehr“ gibt es jetzt „Kurse & Mensa“: Kurse mit Block-Ende und Anmeldefrist, Mensa-Tage mit Guthaben. Im Morgenplan wählt ihr je Tag Rad, Bus oder zu Fuß – der Helm steht dann auf der Liste.',
		href: '/app/kurse'
	},
	{
		date: '2026-12-29',
		title: 'Früher Schluss, Ferienprogramm und Mitbringsel mit Vorlauf',
		text: 'Sagt am Tablet „Ben hat heute um halb zwölf aus“ – FamHub legt das Abholen um und sagt, wer frei wäre. Ferienprogramm mit Zeiten steht wie ein Schultag bei Bringen & Abholen, und Kuchen oder Kostüm fürs Fest erinnern rechtzeitig.',
		href: '/app/care'
	},
	{
		date: '2026-12-29',
		title: 'Schulakte und Fragen für den Elternabend',
		text: 'Neu unter Mehr → Schulakte: Klasse, Lehrkräfte, Elternvertreter, Regeln, Kosten und Notizen je Kind und Schuljahr. An jedem Termin könnt ihr Fragen sammeln – auch per Sprache: „Frage für den Elternabend: Wann ist die Klassenfahrt?“ Danach Ergebnis festhalten, Folgefrist anlegen und der Partner bekommt Bescheid.',
		href: '/app/schule'
	},
	{
		date: '2026-12-29',
		title: 'Klassenchat? FamHub liest mit',
		text: 'Nachrichten aus dem Klassenchat einfach über „Teilen → FamHub“ schicken oder unter Elternbriefe einfügen: Termine, Mitbringsel, Geld, Materiallisten und früherer Schluss landen als Vorschläge zum Prüfen. Kinder können auch teilen – ihr entscheidet. Zeitfenster für Elterngespräche prüft FamHub gegen Kalender und Schichtplan, Vertrauliches bleibt vor den Kindern verborgen.',
		href: '/app/letters'
	},
	{
		date: '2026-12-29',
		title: 'Oma, Opa und Bello sind mit dabei',
		text: 'Unter Gesundheit → „Angehörige pflegen“ plant ihr Fahrten zum Arzt („Ich fahre“), behaltet Fristen der Pflegekasse im Blick und führt ein Pflegetagebuch. Ist jemand gefährdet, warnt FamHub, wenn ein Kind krank ist. Neu unter Mehr → Haustiere: Tagesablauf zum Abhaken in der App, am Tablet und per Sprache („Bello ist gefüttert“), Vorsorge-Erinnerungen und ein Zettel für den Tiersitter.',
		href: '/app/tiere'
	},
	{
		date: '2026-12-29',
		title: 'Vorsorge für alle, Zecken, Pollen- und Hitzetage',
		text: 'Unter Gesundheit → Vorsorge & Jahreslauf erinnert FamHub an Zahnarzt, Check-up und Grippe-Impfung – für Erwachsene genauso wie für Kinder. Nach einem Zeckenstich sagt es nach 7, 14 und 28 Tagen Bescheid. An Pollen- und Hitzetagen zeigt das Tablet eure Schritte, Heuschnupfen haltet ihr mit einem Tipp fest, und den Gesundheitsbogen für die Klassenfahrt gibt es per Klick. Medikamente lassen sich als „Diskret“ markieren: Das Tablet zeigt dann nur 🩺 und die Uhrzeit.',
		href: '/app/health/vorsorge'
	},
	{
		date: '2026-12-29',
		title: 'Hausapotheke und „Darf wieder in die Schule?“',
		text: 'Unter Gesundheit gibt es jetzt die Hausapotheke: was da ist, was bald abläuft und was nachgekauft werden muss. Medikamente können nur an bestimmten Tagen laufen (Läuse: Tag 1 und 9), und FamHub sagt aus dem Fieberprotokoll, ab wann ein Kind wieder hin darf – auch per Sprache.',
		href: '/app/health/hausapotheke'
	},
	{
		date: '2026-12-29',
		title: 'Für die Kleinen: Vorlesen, Sparziel, Sprachruhe und Medienzeit',
		text: 'Für Kinder, die noch nicht lesen, sagt das Tablet laut, was sie antippen, und auf „🔊 Was kommt jetzt?“ die nächste Aufgabe. Ist eine Belohnung zu teuer, wird sie zum Sparziel mit Balken. Wer an der Ampel bis Grün wartet, bekommt Sterne. Ein volles Familien-Glas tragt ihr gleich als Ausflug ein. Ab der Schlafenszeit gibt es für Kinder nur noch eine Geschichte, und das Medienzeit-Konto mit Sanduhr könnt ihr bei Belohnungen einschalten.',
		href: '/app/chores/rewards#medienzeit'
	},
	{
		date: '2026-12-29',
		title: 'Kinder reden mit: Vorschläge, Abzeichen, Joker',
		text: 'Kinder schlagen Aufgaben, Belohnungen oder Abstimmungen vor – in der App oder am Tablet mit „Ich schlage vor …“. Ihr sagt mit 👍 ja, und FamHub legt es an. Dazu Abzeichen für Sterne und Serien, ein Joker für verpasste Tage und ein Hinweis, wenn die Motivation sinkt.',
		href: '/app/chores#vorschlaege'
	},
	{
		date: '2026-12-29',
		title: 'Aufgaben mit Nachweis, faire Punkte',
		text: 'Aufgaben können jetzt ein Foto oder euren Daumen brauchen, auch Teilpunkte mit Begründung gehen. Belohnungen bekommen Grenzen (z. B. 1× am Tag, nicht kurz vor dem Schlafen), und jüngere Kinder können für dieselbe Aufgabe mehr Sterne bekommen.',
		href: '/app/chores/rewards'
	},
	{
		date: '2026-12-29',
		title: 'Reste, Grundvorrat und Einräum-Modus',
		text: 'Sagt am Tablet „Reste Bolognese“ oder „Die Sahne ist angebrochen“ – FamHub schätzt, wie lange es hält, und schlägt die Reste zuerst zum Essen vor. Mehl, Reis und Klopapier stehen im Grundvorrat mit Füllstand; „Mehl wird knapp“ setzt es auf die Liste. Zum Einräumen nach dem Einkauf: Einräum-Modus starten und Packung für Packung scannen.',
		href: '/app/shopping/vorrat'
	},
	{
		date: '2026-12-29',
		title: 'Haushaltsbuch, Rechnungen und Geräte-Akte',
		text: 'Unter Mehr → Haushaltsbuch seht ihr, was diesen Monat ausgegeben wurde, und könnt ein Budget festlegen. Am Tablet reicht „Rewe 34,20“, Picnic-Lieferungen kommen nach dem Abgleich von selbst dazu. Rechnungen – auch fotografiert über „Elternbrief lesen“ – stehen mit Fälligkeit bei den Fristen; „Die Stadtwerke-Rechnung ist bezahlt“ trägt sie aus. In der Geräte-Akte merkt sich FamHub Modell und Garantie.',
		href: '/app/haushalt'
	},
	{
		date: '2026-12-29',
		title: 'Picnic: Korb, Bestellschluss und Lieferabgleich',
		text: 'Auf der Picnic-Seite seht ihr jetzt den Korb mit Summe und was bis zum Mindestbestellwert fehlt – am Tablet auch auf „Was ist im Picnic-Korb?“. Abends kommt eine Erinnerung vor dem Bestellschluss. Nach der Lieferung hakt ihr kurz ab, was fehlt, und legt Haltbares in den Vorrat. Allergien aus den Gesundheitshinweisen werden markiert, Wünsche der Kinder bestellt ihr nur mit Häkchen mit.',
		href: '/app/shopping/picnic'
	},
	{
		date: '2026-12-29',
		title: 'Sag Papa, trag ein, füll den Korb',
		text: '„Sag Papa, ich habe eine Eins in Mathe“ schickt eine Nachricht. „Trag Freitag um 15 Uhr Zahnarzt ein“ fragt kurz nach und warnt bei Überschneidungen – Kinder schicken einen Wunsch an euch. „Füll den Picnic-Korb“ und „Was steht diese Woche an?“ gehen jetzt auch. Wie die Kinder euch nennen (Papa, Oma …), stellt ihr bei den Mitgliedern ein.',
		href: '/app/calendar'
	},
	{
		date: '2026-12-29',
		title: 'Fragt das Tablet',
		text: '„Wer holt Lina heute ab?“, „Wann fährt der nächste Bus?“, „Welche Fristen sind offen?“, „Wann hatte Ben zuletzt Fiebersaft?“ oder „Was hab ich verpasst?“ – das Tablet antwortet, auch ohne KI. Und „Ich kann heute nicht abholen“ fragt gleich die anderen Erwachsenen.',
		href: '/app/escort'
	},
	{
		date: '2026-12-29',
		title: 'Lernheft, Freunde und eigene Stimme',
		text: 'Große Kinder führen ihr Lernheft selbst und teilen nur, was sie wollen. Freunde mit Eltern-Telefon, Verabredungen mit einem Tipp auf Ja, Nachrichten unter Geschwistern – und in Abstimmungen bleibt geheim, was ein Kind gewählt hat. Belohnungen gelten jetzt je Kind, ab einem Alter oder als Privileg ohne Punkte.',
		href: '/app/lernheft'
	},
	{
		date: '2026-12-29',
		title: 'Für mich',
		text: 'Unter Mehr → Für mich bestimmt jede Person selbst: schwerer Tag ohne Necken, nicht erkannt werden oder Gesicht löschen, allein zu Hause mit stiller Nachricht an die Eltern und Punkte ausblenden.',
		href: '/app/ich'
	},
	{
		date: '2026-12-29',
		title: 'FamHub aufs Kinderhandy',
		text: 'Unter Mitglieder gibt es je Kind einen QR-Code: Das Handy des Kindes zeigt dann eigene Termine, Aufgaben, Abholung, Wunschzettel und Nachrichten – ohne Passwort und jederzeit wieder trennbar.',
		href: '/app/members'
	},
	{
		date: '2026-12-29',
		title: 'Fahrgemeinschaft im Wechsel',
		text: 'Im Wochenplan fährt in B-Wochen jemand anderes – etwa Familie Kaya jeden zweiten Dienstag. Und wer Oma vom Arzt zurückbringt, meldet mit „Wieder zu Hause“ allen, dass sie gut angekommen ist.',
		href: '/app/escort'
	},
	{
		date: '2026-12-29',
		title: 'Schichtdienst',
		text: 'Schichtmuster wie FFSSNN-- eintragen: FamHub zeigt, wo Bringen und Abholen mit der Schicht kollidiert, schlägt vor, wer übernimmt, hält das Tablet nach dem Nachtdienst still und kauft nur für die ein, die mitessen.',
		href: '/app/schicht'
	},
	{
		date: '2026-12-29',
		title: 'Outlook und Dienstplan im Familienkalender',
		text: 'Unter Kalender → „Kalender abonnieren“ fügt ihr einen Kalender-Link (iCal/ICS) hinzu – etwa Outlook aus dem Büro oder den Schichtplan. Wer mag, zeigt nur „belegt“ statt der Details.',
		href: '/app/calendar/abos'
	},
	{
		date: '2026-12-29',
		title: 'Fahrdienst für alle – auch ohne Konto',
		text: 'Unter „Bringen & Abholen“ tragt ihr jetzt auch einzelne Fahrten für Oma oder Papa ein, etwa zum Arzt. Fahrgemeinschaft und Nachbarn brauchen kein Konto: Einmal als „Fahrer ohne Konto“ eintragen, dann stehen sie im Wochenplan zur Auswahl.',
		href: '/app/escort'
	},
	{
		date: '2026-12-29',
		title: 'Alle krank? Das Tablet hilft den Kindern',
		text: 'Liegen Mama und Papa beide krank im Bett, führt das Tablet die Kinder durch den Tag – Frühstück, Mittagessen, leise spielen, früh ins Bett – und zeigt, wen sie im Notfall anrufen. Außerdem rechnet „Zutaten auf die Liste“ im Essensplan jetzt mit den Essern des Tages: Wer unterwegs ist, isst nicht mit.',
		href: '/app/meals'
	},
	{
		date: '2026-12-29',
		title: 'Kita zu? Mehrere auf einmal fragen',
		text: 'Unter Mehr → Notfall-Betreuung fragt ihr Oma, Tante und Nachbarn gleichzeitig – jede Person bekommt ihren eigenen Link, per WhatsApp mit fertigem Text. Die erste Zusage gewinnt, alle anderen sehen „schon geregelt“, und ihr bekommt sofort Bescheid.',
		href: '/app/notfall'
	},
	{
		date: '2026-12-29',
		title: 'Wir sind verreist – FamHub passt auf',
		text: 'Unter Mehr → Wir sind verreist tragt ihr euren Urlaub ein. Aufgaben, Garten und Bringen/Abholen ruhen, Müll- und Aufgaben-Mitteilungen bleiben still. Das Tablet zeigt nur die Uhr (oder ist schwarz), Kamera und Mikro sind aus. Am Tag vor der Rückkehr landet der Rückkehr-Korb auf der Einkaufsliste, und am Rückkehrtag begrüßt euch FamHub mit dem Wichtigsten.',
		href: '/app/verreist'
	},
	{
		date: '2026-12-29',
		title: 'Übergabe an Oma – und die Nachbarin gießt mit Foto',
		text: 'Unter Mehr → Übergabe & Haussitter entsteht ein Link für Oma oder den Babysitter: Allergien, Medizin, Kontakte, Regeln und Tag für Tag, wer wann aufsteht, gebracht und abgeholt wird – alles aus euren Daten, ohne Konto und nur im gewählten Zeitraum. Für die Nachbarin gibt es einen Haussitter-Link mit den Aufgaben von heute, die Tonnen nach dem Müllkalender. Abgehakt (gern mit Foto) meldet sich sofort bei euch.',
		href: '/app/uebergabe'
	},
	{
		date: '2026-12-28',
		title: 'Mama ist unterwegs – und alle wissen Bescheid',
		text: 'Unter Mehr → Bringen & Abholen → Fällt aus können jetzt auch Erwachsene eingetragen werden: krank, unterwegs oder Urlaub, mit Notiz und Vertretung. Bringen und Abholen werden offen oder gehen an die Vertretung, die auch die Mitteilungen mitbekommt. Am Tablet zählen die Kinder die Nächte, „Wo ist Mama?“ hat eine Antwort, und abends kommt ein kurzer Bericht von zu Hause.',
		href: '/app/escort'
	},
	{
		date: '2026-12-28',
		title: 'Durchsicht: Geburtstag, Aufräumen, Zeitumstellung',
		text: 'Unter Mehr → Durchsicht schlägt FamHub rund um jeden Geburtstag vor, was mitwachsen sollte – etwa eine spätere Schlafenszeit. Einmal im Monat stehen dort Aufgaben und Belohnungen, die lange nicht genutzt wurden: behalten oder archivieren. In der Abendroutine lässt sich die Zeitumstellung vorbereiten, und Mitbringregeln wie Stundenplan können „ab“ einem Datum gelten.',
		href: '/app/durchsicht'
	},
	{
		date: '2026-12-28',
		title: 'Stundenplan ohne WebUntis, Hort und neues Schuljahr',
		text: 'Unter Mehr → Stundenplan lässt sich der Plan jetzt auch von Hand eintragen, samt Hortzeiten – er wirkt wie ein WebUntis-Plan auf Losgehzeit und Mitbringliste. Liefert WebUntis plötzlich keine Stunden mehr, sagt FamHub Bescheid. Und vier Wochen vor dem ersten Schultag gibt es eine kurze Liste je Kind.',
		href: '/app/school'
	},
	{
		date: '2026-12-28',
		title: 'Filter alle 14 Tage, Rauchmelder monatlich',
		text: 'Aufgaben können jetzt alle N Tage, monatlich oder jährlich kommen – und bleiben stehen, bis jemand sie erledigt. Unter „Saison, Zeitraum, Wetter, Projekt“ gibt es aktive Monate, ein „bis“-Datum, „bei Regen aussetzen“ und Projekte wie „Frühjahrsputz“ mit Fortschritt. Die Liste zeigt, wann etwas zuletzt erledigt wurde.',
		href: '/app/chores'
	},
	{
		date: '2026-12-28',
		title: 'Bus fällt aus? Früher Schluss?',
		text: 'Unter Mehr → Abfahrten lässt sich je Haltestelle „Meine Verbindung um …“ eintragen: Fällt sie aus oder ist sie 5 Minuten oder mehr zu spät, kommt eine Mitteilung – mit Fahrzeit auch, ob es noch zur ersten Stunde reicht. Und der Elternbrief-Scanner erkennt Sondertage: früher Schluss landet beim Abholen, Schließtage als „Kita zu“.',
		href: '/app/departures'
	},
	{
		date: '2026-12-28',
		title: 'Glätte, Sturm, Räumpflicht',
		text: 'Amtliche Warnungen des Deutschen Wetterdienstes erscheinen jetzt am Tablet und – ab „markant“ – einmal als Mitteilung, mit Tipp, wenn der Weg am Morgen betroffen ist. Wer Räumpflicht hat, schaltet sie unter Einstellungen → Familie & Wetter ein: Bei Schnee oder Glätte kommt dann „Gehweg räumen und streuen“ als Aufgabe.',
		href: '/app/settings#warnungen'
	},
	{
		date: '2026-12-28',
		title: 'Turnbeutel nicht vergessen',
		text: 'Unter Mehr → Morgen passen Mitbring-Regeln jetzt auch auf Schulfächer: „Sport“ → Turnbeutel, und fällt Sport laut WebUntis aus, bleibt er zu Hause. Fällt die erste Stunde aus, geht es später los; bei Regen oder Glätte auf Wunsch früher. Abends zeigt das Tablet die Tasche für morgen, und vor Terminen heißt es „Denk an …“.',
		href: '/app/morning'
	},
	{
		date: '2026-12-28',
		title: 'Ferienzeiten und Ausschlafen',
		text: 'Unter Mehr → Abendroutine bekommt jedes Kind eigene Zeiten für Ferien und freie Tage – zum Schulstart rücken sie langsam zurück. „Ben darf morgen bis 9 schlafen“ geht auch per Sprache; fragt ein Kind selbst, entscheidet ihr mit 👍. Dazu: Schulstart-Liste, Müll nach Feiertagen und die Weihnachtsbaum-Abholung.',
		href: '/app/evening'
	},
	{
		date: '2026-12-27',
		title: 'Ferienbetreuung planen',
		text: 'Unter Mehr → Ferienbetreuung tragt ihr je Kind und Ferientag ein, wer aufpasst – Mama, Papa, Oma, Hort oder „Zusammen Urlaub“. Was eine Woche vorher noch offen ist, meldet FamHub. Und mit „Link erstellen“ kann Oma ohne Konto ankreuzen, welche Tage sie übernimmt.',
		href: '/app/care'
	},
	{
		date: '2026-12-27',
		title: 'Fieber notieren, Medizin mit Abstand',
		text: 'Sagt am Tablet „Lina hat 38,5 Fieber“ oder „Lina hat Ibuprofen bekommen“ – unter Gesundheit steht der Verlauf für die Kinderärztin. Bei Bedarfsmedikamenten könnt ihr Mindestabstand und Höchstmenge eintragen, FamHub warnt bei zu früh. Und nachts antwortet das Tablet nur noch auf dem Bildschirm.',
		href: '/app/health'
	},
	{
		date: '2026-12-27',
		title: 'Krank? FamHub denkt mit',
		text: 'Wer krank oder verreist eingetragen ist, fehlt jetzt überall: „Wer ist dran?“ überspringt, Aufgaben übernimmt die/der Nächste mit Bonus, der Garten welkt nicht, Termine zeigen „fällt aus“. Bei Krankheit erfahren die Eingeteilten, dass Bringen/Abholen entfällt, und unter Bringen & Abholen gibt es Krankmeldung, Kontakte, „Wer bleibt zu Hause?“ und die Kinderkrankentage. Einzelne Termine absagen: „Lina geht heute nicht zum Schwimmen“.',
		href: '/app/escort#krank'
	},
	{
		date: '2026-12-27',
		title: 'Gesten: Daumen, Hand, Wischen',
		text: 'Mit „Kamera bleibt an“ versteht das Tablet jetzt Gesten: 👍/👎 beantwortet Rückfragen oder bewertet die letzte Antwort (schlechte Witze kommen nicht wieder), offene Hand 2 Sekunden schaltet Kamera und Mikro für eine Stunde aus, Hand ans Ohr heißt „nochmal“, Wischen nach links „zurück“. Es zählt nur, wer herschaut – abschalten unter Einstellungen → Anmeldung.',
		href: '/app/settings#anmeldung'
	},
	{
		date: '2026-12-27',
		title: 'Geheim vor …, Besuch und Party',
		text: 'Termine, Countdowns, Einkauf, Pakete und Notizen lassen sich vor einzelnen Personen verbergen – das Tablet zeigt sie nur, wenn ausschließlich Eingeweihte davorstehen. Unter Einstellungen → Besuch & Party (oder „Wir haben Besuch“) blendet das Tablet Privates aus; bei der Party ist die Kamera aus. „Kamera aus“ und „Was speicherst du?“ versteht es auch.',
		href: '/app/settings#besuch'
	},
	{
		date: '2026-12-27',
		title: 'Gäste: Oma, Opa und die Babysitterin',
		text: 'Unter Mitglieder → Gäste legt ihr Besuch mit Enddatum an. Per QR-Code kommt FamHub auf ihr Handy – mit Einkauf, Kalender, Medizin, Abendroutine und Bringen & Abholen, aber ohne Geld, Fristen oder Einstellungen. Am Ende ist alles gelöscht. Außerdem: Am Gesicht allein ändert das Tablet nichts für Eltern.',
		href: '/app/members'
	},
	{
		date: '2026-12-27',
		title: 'Überraschungen: Geschenke, Adventskalender, Wichteln',
		text: 'Unter Mehr → Überraschungen plant ihr Geschenke (auch für Oma), füllt den Adventskalender je Kind, lost Wichtel aus und legt eine Schatzsuche an. Verwandte bekommen einen Wunschzettel-Link ohne Konto. Je Kind stellt ihr ein, ob es noch ans Christkind glaubt – das Tablet verrät nichts. Pinnwand-Nachrichten lassen sich für später planen.',
		href: '/app/ueberraschungen'
	},
	{
		date: '2026-12-27',
		title: '„Zurück!“, Änderungsprotokoll und Papierkorb',
		text: 'Hat das Tablet etwas falsch verstanden, sagt „Zurück!“ – in den ersten 10 Minuten wird es zurückgenommen. Unter Mehr → Änderungsprotokoll seht ihr, wer was per Sprache geändert hat. Gelöschte Termine liegen 30 Tage im Papierkorb. Hakt eine Verbindung (Google, Picnic, Untis), meldet FamHub sich.',
		href: '/app/protokoll'
	},
	{
		date: '2026-12-27',
		title: 'Familienregeln und ein Tablet, das Bescheid weiß',
		text: 'Unter Mehr → Familienregeln schreibt ihr auf, was bei euch gilt. Das Tablet liest sie wörtlich vor („Welche Regeln gelten für Medien?“) und führt Strichlisten („Ben hatte ein Eis“). Fragen wie „Haben wir noch Mehl?“ beantwortet die KI jetzt aus euren Daten – mit Quelle.',
		href: '/app/regeln'
	},
	{
		date: '2026-12-27',
		title: 'Fotos: wer drauf ist, merken, Jahresrückblick',
		text: 'Tippe ein Foto an: markiere, wer drauf ist, merke besondere Momente oder blende es aus. Wer auf einem Foto ist, kann „Bitte nicht zeigen“ sagen. Neu unter Mehr: der Jahresrückblick.',
		href: '/app/photos'
	},
	{
		date: '2026-12-27',
		title: 'Tablet: Erkennung, Akku und Putz-Modus',
		text: 'Das Tablet lernt Gesichter und Stimmen nach, warnt bei leerem Akku und kennt einen Verkleidungstag. Wer krank ist, bestätigt die Anmeldung am Handy. „Putzmodus“ sperrt eine Minute lang das Tippen.',
		href: '/app/settings#anmeldung'
	},
	{
		date: '2026-12-27',
		title: 'Betrieb: Sicherung vor Updates und KI-Status',
		text: 'Vor jedem Update sichert FamHub die Datenbank. Unter Einstellungen → Verstehen siehst du, was die KI diesen Monat gekostet hat, und kannst eine Obergrenze setzen.',
		href: '/app/settings#ki-status'
	},
	{
		date: '2026-12-27',
		title: 'Mehr Schutz am Tablet',
		text: 'Medizin hakt am Tablet nur Mama oder Papa ab, Sprachnachrichten hört nur, für wen sie sind, und ein Foto vor der Kamera meldet niemanden mehr an. Pakete lassen sich als „Geschenk“ markieren.'
	},
	{
		date: '2026-12-20',
		title: 'Neues Tablet-Design: Kacheln',
		text: 'Die Startseite am Tablet zeigt alles in großen, farbigen Kacheln – zum Blättern unten auf die Punkte tippen.'
	}
];

/** Ungelesene Einträge: am Tag ihres Datums (0 Uhr UTC) nach `seenAt` erschienen */
export function unreadNews(seenAt: Date, news = NEWS, max = 3): NewsEntry[] {
	return news.filter((n) => Date.parse(`${n.date}T00:00:00Z`) > seenAt.getTime()).slice(0, max);
}
