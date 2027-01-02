/**
 * Sprachbefehle für alles (Befehlsregister): jede Funktion mit Auslöse-Sätzen, Parametern
 * und einem Beispiel. Greift, wenn die festen Regeln nichts erkannt haben – und die KI kann
 * jeden Befehl hier per Kennung wählen. Je Familie ergänzt die KI Alternativwörter (wie bei
 * den Picnic-Suchbegriffen); in der App lassen sie sich bearbeiten oder abschalten.
 *
 * Reine Logik ohne Datenbank – ausgeführt wird in `#lib/server/voice/commands.ts`.
 */
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { numberWord, STOPWORDS, tokenize, wordMatch, type Token } from './text.js';
import { mentionedDay, spokenClock, type KioskPage } from './intents.js';
import { spokenRhythm } from './rhythm.js';
import { spokenWeekdays } from './weekdays.js';

const URGENT = new Set(['dringend', 'dringende', 'dringenden', 'dringendes', 'eilig', 'eilige']);

export type ParamType =
	'text' | 'day' | 'time' | 'member' | 'number' | 'rhythm' | 'weekdays' | 'urgent';

export type CommandParam = {
	name: string;
	type: ParamType;
	/** So fragt das Tablet nach, wenn der Wert fehlt */
	ask: string;
	optional?: boolean;
};

export type CommandDef = {
	id: string;
	area: string;
	label: string;
	/** Beispielsatz (Hilfe, App, KI) */
	example: string;
	/** Auslöse-Sätze; jedes Inhaltswort muss vorkommen (Füllwörter zählen nicht) */
	phrases: readonly string[];
	params?: readonly CommandParam[];
	/** Nur Eltern (am Tablet mit Stimme, PIN oder Namen – nicht nur am Gesicht) */
	parentOnly?: boolean;
	/** Nur zu einer Tablet-Seite wechseln */
	page?: KioskPage;
	/**
	 * Ein voller Auslöse-Satz (ab zwei Wörtern) geht den festen Regeln vor – für sehr
	 * eindeutige Sätze, die sonst z. B. als Einkauf gelesen würden („Was fehlt für die Steuer?“)
	 */
	strong?: boolean;
};

const TEXT = (ask: string, optional = false): CommandParam => ({
	name: 'text',
	type: 'text',
	ask,
	optional
});
const DAY = (ask = 'An welchem Tag?', optional = false): CommandParam => ({
	name: 'day',
	type: 'day',
	ask,
	optional
});
const TIME: CommandParam = { name: 'time', type: 'time', ask: 'Um wie viel Uhr?', optional: true };
const WHO = (optional = true): CommandParam => ({
	name: 'member',
	type: 'member',
	ask: 'Für wen?',
	optional
});

/** Das Register. Neue Funktionen bekommen hier einen Eintrag und in der Ausführung einen Fall. */
export const COMMANDS = [
	// --- Seiten am Tablet -------------------------------------------------------------
	nav('go.home', 'die Startseite', ['startseite', 'zur startseite', 'nach hause'], '/kiosk'),
	nav('go.calendar', 'den Kalender', ['kalender', 'termine zeigen'], '/kiosk/calendar'),
	nav(
		'go.week',
		'die Woche',
		['wochenansicht', 'kalender woche', 'diese woche zeigen'],
		'/kiosk/calendar/week'
	),
	nav(
		'go.month',
		'den Monat',
		['monatsansicht', 'kalender monat', 'ganzen monat'],
		'/kiosk/calendar/month'
	),
	nav('go.chores', 'die Aufgaben', ['aufgaben zeigen', 'aemtchen'], '/kiosk/chores'),
	nav('go.rewards', 'die Belohnungen', ['belohnungen', 'punktestand zeigen'], '/kiosk/rewards'),
	nav('go.shopping', 'die Einkaufsliste', ['einkaufsliste zeigen'], '/kiosk/shopping'),
	nav(
		'go.pantry',
		'den Vorrat',
		['vorrat', 'vorratsschrank', 'was haben wir da'],
		'/kiosk/shopping/vorrat'
	),
	nav('go.meals', 'den Essensplan', ['essensplan', 'speiseplan'], '/kiosk/meals'),
	nav('go.garden', 'den Garten', ['garten', 'gewohnheiten'], '/kiosk/garden'),
	nav(
		'go.family',
		'die Familienseite',
		['familienseite', 'familie zeigen', 'abstimmungen zeigen', 'wunschzettel zeigen'],
		'/kiosk/family'
	),
	nav(
		'go.health',
		'die Gesundheit',
		['gesundheit', 'medikamente zeigen', 'hausapotheke zeigen'],
		'/kiosk/health'
	),
	nav(
		'go.school',
		'die Schule',
		['schulseite', 'schule zeigen', 'stundenplan zeigen'],
		'/kiosk/school'
	),
	nav('go.pets', 'die Tiere', ['tiere', 'haustiere'], '/kiosk/tiere'),
	nav(
		'go.travel',
		'Unterwegs',
		['unterwegs', 'abfahrten zeigen', 'bus zeigen'],
		'/kiosk/unterwegs'
	),
	nav('go.light', 'die Aufsteh-Ampel', ['ampel', 'aufsteh ampel', 'aufstehampel'], '/kiosk/ampel'),
	nav('go.birthday', 'die Geburtstagsseite', ['geburtstagsseite'], '/kiosk/geburtstag'),
	nav('go.practice', 'die Übungsseite', ['uebungsseite', 'ueben zeigen'], '/kiosk/ueben'),
	nav('go.reading', 'die Lese-Seite', ['leseseite', 'vorlesen zeigen'], '/kiosk/lesen'),
	nav('go.letter', 'den Elternbrief', ['elternbrief seite', 'brief fotografieren'], '/kiosk/brief'),
	nav(
		'go.map',
		'die Karte',
		['karte zeigen', 'zeig die karte', 'termine auf der karte', 'wohin gehts', 'landkarte'],
		'/kiosk/karte'
	),

	// --- Einkauf ------------------------------------------------------------------------
	{
		id: 'shopping.check',
		area: 'Einkauf',
		label: 'Artikel abhaken',
		example: 'Hak die Milch auf der Einkaufsliste ab',
		phrases: ['abhaken', 'hak ab', 'ist gekauft', 'haben gekauft', 'streich', 'durchstreichen'],
		params: [TEXT('Was soll ich abhaken?')]
	},
	{
		id: 'shopping.remove',
		area: 'Einkauf',
		label: 'Artikel löschen',
		example: 'Nimm die Butter von der Einkaufsliste',
		phrases: [
			'von der liste nehmen',
			'nimm von der liste',
			'nimm von der einkaufsliste',
			'von der liste loeschen',
			'von der einkaufsliste loeschen',
			'brauchen nicht mehr',
			'von der liste entfernen'
		],
		params: [TEXT('Was soll ich löschen?')]
	},
	{
		id: 'shopping.clear',
		area: 'Einkauf',
		label: 'Abgehakte entfernen',
		example: 'Räum die Einkaufsliste auf',
		phrases: [
			'einkaufsliste aufraeumen',
			'raeum einkaufsliste',
			'raeum liste',
			'abgehakte entfernen',
			'gekaufte loeschen',
			'liste aufraeumen'
		]
	},

	// --- Kalender -----------------------------------------------------------------------
	{
		id: 'event.delete',
		area: 'Kalender',
		label: 'Termin löschen',
		example: 'Lösch den Termin Zahnarzt am Freitag',
		phrases: ['termin loeschen', 'termin absagen', 'termin streichen', 'termin entfernen'],
		params: [TEXT('Welcher Termin?'), DAY('An welchem Tag?', true)],
		parentOnly: true
	},
	{
		id: 'event.move',
		area: 'Kalender',
		label: 'Termin verschieben',
		example: 'Verschieb den Zahnarzt auf Freitag um 10 Uhr',
		phrases: ['termin verschieben', 'verschieb', 'verschiebe', 'verlege', 'termin verlegen'],
		params: [TEXT('Welcher Termin?'), DAY('Auf welchen Tag?'), TIME],
		parentOnly: true
	},

	{
		id: 'event.where',
		area: 'Kalender',
		label: 'Wo ist ein Termin?',
		example: 'Wo findet das Schwimmen statt?',
		phrases: [
			'wo ist der termin',
			'wo ist der naechste termin',
			'wo findet statt',
			'wohin muessen wir',
			'wie weit ist der termin',
			'wie weit ist es zum naechsten termin'
		],
		params: [TEXT('Welcher Termin?', true)],
		strong: true
	},

	// --- Fristen & Countdowns ----------------------------------------------------------
	{
		id: 'deadline.add',
		area: 'Fristen',
		label: 'Frist eintragen',
		example: 'Neue Frist: Reisepass verlängern bis 15. März',
		phrases: ['frist eintragen', 'neue frist', 'frist anlegen', 'frist bis', 'laeuft ab am'],
		params: [TEXT('Welche Frist?'), DAY('Bis wann?'), WHO()],
		parentOnly: true
	},
	{
		id: 'countdown.add',
		area: 'Countdowns',
		label: 'Countdown anlegen',
		example: 'Neuer Countdown: Urlaub am 1. August',
		phrases: [
			'neuer countdown',
			'countdown anlegen',
			'countdown bis',
			'countdown fuer',
			'tage zaehlen bis'
		],
		params: [TEXT('Wofür ist der Countdown?'), DAY('An welchem Tag?')]
	},

	// --- Morgenroutine (jederzeit) --------------------------------------------------------
	{
		id: 'morning.start',
		area: 'Morgenroutine',
		label: 'Morgenroutine jetzt starten (auch Wochenende, nachmittags)',
		example: 'Morgenroutine für Lina starten, los um 15 Uhr',
		phrases: [
			'morgenroutine starten',
			'morgenroutine jetzt',
			'morgenroutine anfangen',
			'morgenroutine los',
			'starte die morgenroutine',
			'starte morgenroutine',
			'fahrplan starten',
			'morgen fahrplan starten',
			'losgeh routine'
		],
		params: [TIME, WHO()],
		parentOnly: true
	},
	{
		id: 'morning.note.add',
		area: 'Morgenroutine',
		label: 'Morgen-Erinnerung anlegen („Nicht vergessen“ groß am Tablet)',
		example: 'Erinnere mich morgen früh an den Zahnarzttermin',
		phrases: [
			'erinnere frueh',
			'erinner frueh',
			'erinnere morgens',
			'erinnerung frueh',
			'morgenerinnerung',
			'morgen erinnerung',
			'erinnerung morgenroutine',
			'nicht vergessen morgens'
		],
		params: [
			TEXT('Woran soll ich erinnern?'),
			{ name: 'weekdays', type: 'weekdays', ask: 'An welchen Tagen?', optional: true },
			DAY('Für welchen Morgen?', true),
			WHO()
		],
		strong: true
	},
	{
		id: 'morning.note.list',
		area: 'Morgenroutine',
		label: 'Morgen-Erinnerungen von heute vorlesen',
		example: 'Was soll ich heute nicht vergessen?',
		phrases: [
			'was nicht vergessen',
			'woran denken heute',
			'erinnerungen +heute',
			'welche erinnerungen',
			'morgen erinnerungen vorlesen'
		],
		strong: true
	},
	{
		id: 'morning.note.done',
		area: 'Morgenroutine',
		label: 'Morgen-Erinnerung für heute abhaken',
		example: 'Erinnerung Arzt anrufen erledigt',
		phrases: ['erinnerung +erledigt', 'erinnerung abhaken', 'erinnerung +fertig', 'dran gedacht'],
		params: [TEXT('Welche Erinnerung?', true)],
		strong: true
	},
	{
		id: 'party.start',
		area: 'Spieleabend',
		label: 'Spieleabend öffnen – Handys treten per QR-Code bei',
		example: 'Spieleabend starten',
		phrases: [
			'spieleabend',
			'spieleabend starten',
			'lass uns spielen',
			'partyspiele',
			'quiz spielen',
			'familienquiz'
		],
		strong: true
	},
	{
		id: 'party.play.quiz',
		area: 'Spieleabend',
		label: 'Blitz-Quiz beim Spieleabend starten',
		example: 'Blitz-Quiz spielen',
		phrases: ['blitz quiz', 'blitzquiz', 'blitz quiz spielen', 'blitzquiz starten'],
		strong: true
	},
	{
		id: 'party.play.schaetzen',
		area: 'Spieleabend',
		label: 'Schätzmeister beim Spieleabend starten',
		example: 'Schätzmeister spielen',
		phrases: ['schaetzmeister', 'schaetzmeister spielen', 'schaetzspiel', 'schaetzen spielen'],
		strong: true
	},
	{
		id: 'party.play.wer',
		area: 'Spieleabend',
		label: '„Wer von uns?“ beim Spieleabend starten',
		example: 'Wer von uns spielen',
		phrases: ['wer von uns', 'wer von uns spielen', 'wer von uns starten'],
		strong: true
	},
	{
		id: 'party.play.kritzeln',
		area: 'Spieleabend',
		label: 'Kritzel-Duell beim Spieleabend starten',
		example: 'Kritzel-Duell spielen',
		phrases: [
			'kritzel duell',
			'kritzelduell',
			'kritzel duell spielen',
			'malen und raten',
			'montagsmaler spielen'
		],
		strong: true
	},
	{
		id: 'party.next',
		area: 'Spieleabend',
		label: 'Beim Spieleabend auflösen bzw. zur nächsten Frage',
		example: 'Nächste Frage',
		phrases: ['naechste frage', 'naechste runde', 'frage aufloesen', 'aufloesen bitte'],
		strong: true
	},
	{
		id: 'party.score',
		area: 'Spieleabend',
		label: 'Spielstand beim Spieleabend vorlesen',
		example: 'Wer führt?',
		phrases: ['wer fuehrt', 'wer liegt vorne', 'spielstand', 'wer gewinnt gerade'],
		strong: true
	},
	{
		id: 'party.end',
		area: 'Spieleabend',
		label: 'Spieleabend beenden',
		example: 'Spieleabend beenden',
		phrases: ['spieleabend beenden', 'spieleabend stoppen', 'spiel beenden', 'genug gespielt'],
		strong: true
	},
	{
		id: 'morning.stop',
		area: 'Morgenroutine',
		label: 'Von Hand gestartete Morgenroutine beenden',
		example: 'Morgenroutine beenden',
		phrases: [
			'morgenroutine beenden',
			'morgenroutine stoppen',
			'morgenroutine abbrechen',
			'morgenroutine +aus',
			'fahrplan beenden'
		],
		parentOnly: true
	},

	// --- Abendroutine ---------------------------------------------------------------------
	{
		id: 'evening.start',
		area: 'Abendroutine',
		label: 'Abendroutine früher starten',
		example: 'Lina ist müde, Abendroutine starten',
		phrases: [
			'abendroutine starten',
			'abendroutine jetzt',
			'abendroutine frueher',
			'abendroutine anfangen',
			'schon muede',
			'ist muede',
			'sind muede',
			'bettfertig machen',
			'fertig machen fuers bett'
		],
		params: [WHO()],
		parentOnly: true
	},

	// --- Leise / Rufen -------------------------------------------------------------------
	{
		id: 'quiet.start',
		area: 'Leise-Modus',
		label: 'Leise-Modus (Call, Meeting)',
		example: 'Ich bin im Call bis 10 Uhr',
		phrases: [
			'im call',
			'in einem call',
			'im meeting',
			'in einem meeting',
			'ich telefoniere',
			'telefonkonferenz',
			'videokonferenz',
			'leise modus',
			'leisemodus',
			'tablet leise',
			'ruhe bitte'
		],
		params: [TIME, { name: 'number', type: 'number', ask: 'Wie lange?', optional: true }, WHO()]
	},
	{
		id: 'quiet.stop',
		area: 'Leise-Modus',
		label: 'Leise-Modus beenden',
		example: 'Call ist vorbei',
		phrases: [
			'call vorbei',
			'call ist vorbei',
			'call beendet',
			'meeting vorbei',
			'meeting ist vorbei',
			'fertig telefoniert',
			'wieder laut',
			'leise modus +aus',
			'leise +aus',
			'leise modus beenden',
			'leisemodus +aus',
			'leise modus ausschalten'
		]
	},
	{
		id: 'call.parent',
		area: 'Leise-Modus',
		label: 'Mama oder Papa leise rufen',
		example: 'Mama, kannst du kommen?',
		phrases: [
			'kannst du kommen',
			'kannst du mal kommen',
			'komm mal her',
			'kann nicht schlafen',
			'schlecht getraeumt',
			'albtraum',
			'ich brauche dich'
		],
		params: [WHO()]
	},

	// --- Pinnwand -----------------------------------------------------------------------
	{
		id: 'weather.when',
		area: 'Wetter',
		label: 'Regen zur Tageszeit oder Uhrzeit',
		example: 'Regnet es heute Nachmittag?',
		phrases: ['regnet es heute nachmittag', 'regnet es um 17 uhr', 'wird es heute abend nass']
	},
	{
		id: 'weather.rain',
		area: 'Wetter',
		label: 'Wann der Regen kommt oder aufhört',
		example: 'Wann hört der Regen auf?',
		phrases: ['wann hoert der regen auf', 'wann faengt es an zu regnen', 'wann regnet es']
	},
	{
		id: 'weather.dry',
		area: 'Wetter',
		label: 'Trockenes Fenster (Rasen mähen, Wäsche)',
		example: 'Wann kann ich Rasen mähen?',
		phrases: ['wann kann ich rasen maehen', 'maehfenster', 'wann ist es trocken']
	},
	{
		id: 'weather.storm',
		area: 'Wetter',
		label: 'Kommt ein Unwetter?',
		example: 'Kommt ein Gewitter?',
		phrases: ['kommt ein gewitter', 'gibt es unwetter', 'zieht ein sturm auf']
	},
	{
		id: 'picnic.enough',
		area: 'Einkauf',
		label: 'Reicht das Essen bis zur nächsten Lieferung?',
		example: 'Reicht das Essen bis zur nächsten Lieferung?',
		phrases: [
			'reicht das essen bis zur lieferung',
			'haben wir genug bis zur nächsten lieferung',
			'liefert picnic an den feiertagen'
		]
	},
	{
		id: 'milestones.month',
		area: 'Familie',
		label: 'Monatsrückblick der Erfolge-Wand',
		example: 'Was habe ich diesen Monat geschafft?',
		phrases: [
			'monatsrueckblick',
			'was habe ich diesen monat geschafft',
			'was hat sie im monat erreicht'
		]
	},
	{
		id: 'sleepWhere',
		area: 'Zuhause',
		label: 'Wer schläft wo (Übernachtungsplan)',
		example: 'Wo schläft Oma?',
		phrases: ['wo schlaeft oma', 'wo uebernachtet opa', 'wo pennt der besuch']
	},
	{
		id: 'candles.on',
		area: 'Zuhause',
		label: 'Kerzen-Wächter an',
		example: 'Kerzen angezündet',
		phrases: ['kerzen angezuendet', 'kerzen brennen', 'kerzenwaechter einschalten']
	},
	{
		id: 'candles.off',
		area: 'Zuhause',
		label: 'Kerzen-Wächter aus',
		example: 'Kerzen ausgemacht',
		phrases: ['kerzen ausgemacht', 'kerzen ausgepustet', 'kerzenwaechter abschalten']
	},
	{
		id: 'device.stay',
		area: 'Zuhause',
		label: 'Bis wann dieses Gerät gekoppelt ist',
		example: 'Bis wann ist der Fernseher gekoppelt?',
		phrases: [
			'bis wann gekoppelt',
			'wie lange gekoppelt',
			'wann endet die kopplung',
			'wann wird die kopplung geloescht'
		]
	},
	{
		id: 'device.help',
		area: 'Zuhause',
		label: 'Bedienung ohne Touch erklären',
		example: 'Wie bediene ich den Fernseher?',
		phrases: [
			'wie bediene ich den fernseher',
			'fernseher bedienen',
			'handy als fernbedienung',
			'wie geht die fernbedienung'
		]
	},
	{
		id: 'board.post',
		area: 'Pinnwand',
		label: 'Nachricht an die Pinnwand',
		example: 'Schreib an die Pinnwand: Bin um sechs zurück',
		phrases: [
			'an die pinnwand',
			'pinnwand schreiben',
			'pinnwand notiz',
			'zettel an die pinnwand',
			'auf die pinnwand'
		],
		params: [TEXT('Was soll an die Pinnwand?')]
	},
	{
		id: 'board.read',
		area: 'Pinnwand',
		label: 'Pinnwand vorlesen',
		example: 'Was steht an der Pinnwand?',
		phrases: [
			'pinnwand vorlesen',
			'steht an der pinnwand',
			'neues an der pinnwand',
			'lies die pinnwand'
		]
	},

	// --- Wunschzettel & Familie --------------------------------------------------------
	{
		id: 'wish.add',
		area: 'Wunschzettel',
		label: 'Wunsch eintragen',
		example: 'Schreib ein Fahrrad auf meinen Wunschzettel',
		phrases: ['wunschzettel', 'wuensche mir', 'wunsch eintragen', 'auf meinen wunschzettel'],
		params: [TEXT('Was wünschst du dir?'), WHO()]
	},
	{
		id: 'wish.read',
		area: 'Wunschzettel',
		label: 'Wunschzettel vorlesen',
		example: 'Was wünscht sich Ben?',
		phrases: [
			'wuenscht sich',
			'wunschzettel vorlesen',
			'steht auf dem wunschzettel',
			'was wuensche ich mir'
		],
		params: [WHO()]
	},
	{
		id: 'poll.query',
		area: 'Familie',
		label: 'Abstimmungen vorlesen',
		example: 'Wie steht die Abstimmung?',
		phrases: ['abstimmung', 'umfrage', 'wer hat abgestimmt']
	},
	{
		id: 'outing.add',
		area: 'Familie',
		label: 'Ausflugsidee merken',
		example: 'Merk dir als Ausflug: Kletterpark',
		phrases: ['ausflugsidee', 'ausflug merken', 'als ausflug', 'ausflug eintragen'],
		params: [TEXT('Welcher Ausflug?')]
	},

	// --- Aufgaben & Punkte ------------------------------------------------------------
	{
		id: 'chore.add',
		area: 'Aufgaben',
		label: 'Aufgabe anlegen',
		example: 'Neue Aufgabe für Ben: Bad und Flur aufräumen',
		phrases: [
			'neue aufgabe',
			'aufgabe anlegen',
			'aufgabe eintragen',
			'aufgabe erstellen',
			'dringende aufgabe'
		],
		params: [
			TEXT('Welche Aufgabe?'),
			WHO(),
			{ name: 'urgent', type: 'urgent', ask: 'Ist sie dringend?', optional: true },
			{ name: 'rhythm', type: 'rhythm', ask: 'Wie oft?', optional: true },
			{ name: 'number', type: 'number', ask: 'Wie viele Punkte?', optional: true },
			DAY('Für welchen Tag?', true)
		],
		parentOnly: true,
		strong: true
	},
	{
		id: 'chore.count',
		area: 'Aufgaben',
		label: 'Wie oft eine Aufgabe heute erledigt wurde',
		example: 'Wie oft wurde heute die Waschmaschine angemacht?',
		phrases: [
			'wie oft heute',
			'wie oft habe',
			'wie oft hab',
			'wie oft hat',
			'wie oft haben',
			'wie oft wurde',
			'wie oft schon',
			'wievielte mal'
		],
		params: [TEXT('Welche Aufgabe?')],
		strong: true
	},
	{
		id: 'chore.option.add',
		area: 'Aufgaben',
		label: 'Eintrag in eine Auswahlliste der Vorlagen (Räume, Dinge …)',
		example: 'Neuer Raum: Dachboden',
		phrases: [
			'neuer raum',
			'neues zimmer',
			'raum hinzufuegen',
			'zimmer hinzufuegen',
			'auswahlliste',
			'zur auswahl'
		],
		params: [TEXT('Was soll in die Liste?')],
		parentOnly: true,
		strong: true
	},
	{
		id: 'chore.templates',
		area: 'Aufgaben',
		label: 'Aufgaben-Vorlagen vorlesen',
		example: 'Welche Aufgaben-Vorlagen gibt es?',
		phrases: ['aufgabenvorlagen', 'aufgaben vorlagen', 'welche vorlagen', 'vorlagen vorlesen'],
		strong: true
	},
	{
		id: 'chore.pool',
		area: 'Aufgaben',
		label: 'Aufgaben-Pool vorlesen',
		example: 'Was ist im Aufgaben-Pool?',
		phrases: [
			'aufgabenpool',
			'aufgaben pool',
			'im pool',
			'was kann ich uebernehmen',
			'was kann ich mir nehmen'
		]
	},
	{
		id: 'chore.claim',
		area: 'Aufgaben',
		label: 'Aufgabe aus dem Pool nehmen',
		example: 'Ich übernehme die Wäsche',
		phrases: [
			'ich uebernehme',
			'uebernehme ich',
			'uebernimmt',
			'nehm ich',
			'nehme ich',
			'ich nehme mir',
			'nimmt sich'
		],
		params: [TEXT('Welche Aufgabe nimmst du?'), WHO()]
	},
	{
		id: 'chore.release',
		area: 'Aufgaben',
		label: 'Genommene Aufgabe zurückgeben',
		example: 'Die Wäsche mache ich doch nicht',
		phrases: ['mache ich doch nicht', 'mach ich doch nicht', 'gebe ich ab', 'zurueck in den pool'],
		params: [TEXT('Welche Aufgabe gibst du ab?'), WHO()]
	},
	{
		id: 'points.give',
		area: 'Aufgaben',
		label: 'Punkte geben oder abziehen',
		example: 'Gib Ben 5 Punkte fürs Helfen',
		phrases: [
			'punkte geben',
			'gib punkte',
			'punkte gutschreiben',
			'punkte abziehen',
			'zieh punkte ab',
			'bonuspunkte'
		],
		params: [
			WHO(false),
			{ name: 'number', type: 'number', ask: 'Wie viele Punkte?' },
			TEXT('Wofür?', true)
		],
		parentOnly: true
	},
	{
		id: 'reward.list',
		area: 'Aufgaben',
		label: 'Belohnungen vorlesen',
		example: 'Welche Belohnungen gibt es?',
		phrases: [
			'welche belohnungen',
			'belohnungen gibt es',
			'was kann ich mir holen',
			'was kann ich einloesen'
		]
	},
	{
		id: 'reward.redeem',
		area: 'Aufgaben',
		label: 'Belohnung einlösen',
		example: 'Ich möchte Kinoabend einlösen',
		phrases: ['einloesen', 'belohnung holen', 'belohnung einloesen'],
		params: [TEXT('Welche Belohnung?'), WHO()]
	},

	// --- Essen --------------------------------------------------------------------------
	{
		id: 'meal.set',
		area: 'Essen',
		label: 'Essen eintragen',
		example: 'Trag für Montag Spaghetti in den Essensplan ein',
		phrases: [
			'in den essensplan',
			'essen eintragen',
			'trag essensplan',
			'auf den essensplan',
			'essensplan eintragen',
			'zum abendessen gibt es',
			'zum mittagessen gibt es'
		],
		params: [TEXT('Was gibt es?'), DAY('An welchem Tag?', true)]
	},
	{
		id: 'meal.clear',
		area: 'Essen',
		label: 'Essen aus dem Plan nehmen',
		example: 'Nimm das Essen am Freitag aus dem Plan',
		phrases: ['essen aus dem plan', 'essen streichen', 'essen loeschen', 'essensplan loeschen'],
		params: [DAY('An welchem Tag?', true)]
	},

	// --- Schule ---------------------------------------------------------------------------
	{
		id: 'homework.add',
		area: 'Schule',
		label: 'Hausaufgabe eintragen',
		example: 'Ben hat Mathe Seite 12 auf bis Donnerstag',
		phrases: [
			'hausaufgabe eintragen',
			'hausaufgaben eintragen',
			'hat auf bis',
			'aufgabe auf bis',
			'hausaufgabe bis'
		],
		params: [TEXT('Welche Hausaufgabe?'), DAY('Bis wann?'), WHO()]
	},
	{
		id: 'exam.add',
		area: 'Schule',
		label: 'Klassenarbeit eintragen',
		example: 'Ben schreibt am Freitag eine Mathearbeit',
		phrases: [
			'klassenarbeit eintragen',
			'schreibt eine arbeit',
			'schreibt einen test',
			'arbeit eintragen',
			'test eintragen',
			'schreibt klassenarbeit'
		],
		params: [TEXT('In welchem Fach?'), DAY('Wann ist die Arbeit?'), WHO()]
	},
	{
		id: 'schoolchange.query',
		area: 'Schule',
		label: 'Schulwechsel: nächste Schritte',
		example: 'Wann ist der nächste Tag der offenen Tür?',
		phrases: ['tag der offenen tuer', 'schulwechsel', 'anmeldung schule', 'neue schule']
	},

	// --- Unterwegs ----------------------------------------------------------------------
	{
		id: 'parcel.query',
		area: 'Pakete',
		label: 'Pakete abfragen',
		example: 'Wann kommt mein Paket?',
		phrases: ['paket', 'pakete', 'sendung', 'paketverfolgung', 'lieferung']
	},

	// --- Haushalt & Verwaltung (nur Eltern) ------------------------------------------------
	{
		id: 'contracts.query',
		area: 'Haushalt',
		label: 'Verträge: was bald gekündigt werden muss',
		example: 'Welche Verträge müssen wir bald kündigen?',
		phrases: [
			'vertraege kuendigen',
			'welche vertraege',
			'kuendigungsfrist',
			'was kosten unsere vertraege'
		],
		parentOnly: true,
		strong: true
	},
	{
		id: 'contract.cancel',
		area: 'Haushalt',
		label: 'Vertrag als gekündigt markieren',
		example: 'Fitnessstudio ist gekündigt',
		phrases: ['ist gekuendigt', 'habe gekuendigt', 'vertrag gekuendigt', 'gekuendigt markieren'],
		params: [TEXT('Welchen Vertrag?')],
		parentOnly: true,
		strong: true
	},
	{
		id: 'contracts.research',
		area: 'Haushalt',
		label: 'Aktuelle Preise der Verträge recherchieren (KI)',
		example: 'Bitte die Vertragspreise recherchieren',
		phrases: [
			'vertragspreise recherchieren',
			'vertraege recherchieren',
			'preise der vertraege recherchieren'
		],
		parentOnly: true,
		strong: true
	},
	{
		id: 'acquisition.query',
		area: 'Haushalt',
		label: 'Anschaffungen: aktueller Preis und wann es sich rechnet',
		example: 'Was kostet die Waschmaschine gerade?',
		phrases: [
			'kostet gerade',
			'wie teuer ist',
			'preis gerade',
			'anschaffungen',
			'rechnet sich die anschaffung'
		],
		params: [TEXT('Welche Anschaffung?', true)],
		parentOnly: true,
		strong: true
	},
	{
		id: 'acquisition.add',
		area: 'Haushalt',
		label: 'Neue Anschaffung planen',
		example: 'Neue Anschaffung Waschmaschine',
		phrases: ['neue anschaffung', 'anschaffung planen', 'anschaffung anlegen'],
		params: [TEXT('Was wollt ihr anschaffen?')],
		parentOnly: true,
		strong: true
	},
	{
		id: 'acquisition.check',
		area: 'Haushalt',
		label: 'Preise der Anschaffungen jetzt prüfen',
		example: 'Bitte die Anschaffungspreise prüfen',
		phrases: ['anschaffungspreise pruefen', 'preise der anschaffungen pruefen', 'preise pruefen'],
		parentOnly: true,
		strong: true
	},
	{
		id: 'tax.query',
		area: 'Haushalt',
		label: 'Steuer-Mappe: was noch fehlt',
		example: 'Was fehlt noch für die Steuer?',
		phrases: ['fehlt fuer die steuer', 'steuer mappe', 'steuermappe', 'steuererklaerung'],
		parentOnly: true,
		strong: true
	},
	{
		id: 'sitter.hours',
		area: 'Haushalt',
		label: 'Babysitter-Stunden diesen Monat',
		example: 'Wie viele Babysitter-Stunden hatten wir?',
		phrases: [
			'babysitter stunden',
			'babysitterstunden',
			'was schulden wir dem babysitter',
			'wie lange war der babysitter da'
		],
		parentOnly: true,
		strong: true
	},
	{
		id: 'load.query',
		area: 'Familie',
		label: 'Wer hat diese Woche mehr zu tun?',
		example: 'Wer hat diese Woche mehr zu tun?',
		phrases: ['wer hat mehr zu tun', 'belastung', 'wer macht mehr', 'ist das fair verteilt'],
		parentOnly: true,
		strong: true
	},
	{
		id: 'occasions.query',
		area: 'Familie',
		label: 'Einladungen und Anlässe anderer',
		example: 'Zu welchen Geburtstagen sind wir eingeladen?',
		phrases: [
			'sind wir eingeladen',
			'welche einladungen',
			'anlaesse',
			'muessen wir noch zusagen',
			'brauchen wir ein geschenk'
		],
		strong: true
	},
	// „Babysitter-Modus aus“ trifft auch „Babysitter-Modus“: bei Gleichstand gewinnt der erste
	{
		id: 'babysitter.stop',
		area: 'Gesundheit',
		label: 'Babysitter-Modus beenden',
		example: 'Babysitter-Modus aus',
		phrases: [
			'babysitter modus +aus',
			'babysitter modus beenden',
			'babysittermodus +aus',
			'babysitter ist weg',
			'babysitter ist gegangen'
		],
		parentOnly: true,
		strong: true
	},
	{
		id: 'babysitter.start',
		area: 'Gesundheit',
		label: 'Babysitter-Modus einschalten',
		example: 'Babysitter-Modus bis 23 Uhr',
		phrases: [
			'babysitter modus',
			'babysittermodus',
			'babysitter kommt',
			'der babysitter ist da',
			'die babysitterin ist da',
			'wir gehen aus'
		],
		params: [{ name: 'time', type: 'time', ask: 'Bis wann? Zum Beispiel „bis 23 Uhr“.' }],
		parentOnly: true,
		strong: true
	},
	{
		id: 'board.photo',
		area: 'Pinnwand',
		label: 'Foto für die Pinnwand',
		example: 'Mach ein Foto für die Pinnwand',
		phrases: [
			'foto fuer die pinnwand',
			'foto an die pinnwand',
			'foto notiz',
			'fotonotiz',
			'mach ein foto',
			'foto machen'
		],
		strong: true
	},
	{
		id: 'tax.photo',
		area: 'Verwaltung',
		label: 'Beleg für die Steuer fotografieren',
		example: 'Beleg für die Steuer fotografieren',
		phrases: [
			'beleg fuer die steuer',
			'beleg fotografieren',
			'quittung fotografieren',
			'rechnung fuer die steuer',
			'steuerbeleg',
			'in die steuer mappe'
		],
		parentOnly: true,
		strong: true
	},
	{
		id: 'routines.list',
		area: 'Familie',
		label: 'Eigene Routinen aufzählen',
		example: 'Welche Routinen gibt es?',
		phrases: ['welche routinen', 'routinen gibt es', 'was fuer routinen', 'meine routinen'],
		strong: true
	},
	{
		id: 'milestone.add',
		area: 'Familie',
		label: 'Meilenstein eintragen',
		example: 'Meilenstein: Ben kann Fahrrad fahren',
		phrases: ['meilenstein', 'erfolg eintragen', 'auf die erfolge wand', 'erfolgewand'],
		params: [TEXT('Was ist geschafft?'), WHO(false)],
		strong: true
	},
	{
		id: 'feast.plan',
		area: 'Feste',
		label: 'Garplan fürs Festessen',
		example: 'Wann muss der Braten in den Ofen?',
		phrases: [
			'wann muss in den ofen',
			'garplan',
			'wann muss der braten',
			'wann fange ich mit dem essen an',
			'festmenue'
		],
		strong: true
	},

	// --- Hilfe ----------------------------------------------------------------------------
	{
		id: 'commands.help',
		area: 'Hilfe',
		label: 'Was kann ich sagen?',
		example: 'Was kann ich zum Kalender sagen?',
		phrases: [
			'was kann ich sagen',
			'welche befehle',
			'was kann ich zum',
			'was kann ich zur',
			'sprachbefehle'
		],
		params: [TEXT('Zu welchem Bereich?', true)]
	}
] as const satisfies readonly CommandDef[];

function nav(id: string, what: string, phrases: string[], page: KioskPage): CommandDef {
	return {
		id,
		area: 'Seiten',
		label: `Zeig ${what}`,
		example: `Zeig ${what}`,
		phrases: [...phrases, `zeig ${what}`],
		page
	};
}

export type CommandId = (typeof COMMANDS)[number]['id'];
export const COMMAND_IDS: CommandId[] = COMMANDS.map((c) => c.id);

export function commandById(id: string): CommandDef | null {
	return COMMANDS.find((c) => c.id === id) ?? null;
}

export function isCommandId(id: string): id is CommandId {
	return COMMAND_IDS.includes(id);
}

/** Bereiche in der Reihenfolge des Registers */
export function commandAreas(): string[] {
	return [...new Set(COMMANDS.map((c) => c.area))];
}

// --- Erkennung -------------------------------------------------------------------------

/** Wörter, die zwischen Befehl und Inhalt stehen und nie zum Inhalt gehören */
const FILLER = new Set([
	...STOPWORDS,
	'bis',
	'um',
	'uhr',
	'auf',
	'liste',
	'einkaufsliste',
	'trag',
	'trage',
	'eintragen',
	'ein',
	'neue',
	'neuer',
	'neues',
	'neuen',
	'bitte',
	'kannst',
	'koenntest',
	'moechte',
	'moechten',
	'will',
	'wuerde',
	'gern',
	'gerne',
	'mach',
	'machen',
	'schreib',
	'schreibe',
	'setz',
	'setze',
	'lass',
	'sag',
	'nimm',
	'den',
	'dem',
	'punkte',
	'punkt',
	'fuers',
	'fuer',
	'als',
	'naechste',
	'naechsten',
	'woche',
	'tagen'
]);

export type ParamValue = string | number;
export type CommandMatch = {
	id: CommandId;
	params: Record<string, ParamValue>;
	/** Pflichtangaben, die fehlen (das Tablet fragt nach) */
	missing: string[];
	/** Wie viele Inhaltswörter des Auslöse-Satzes getroffen wurden */
	score: number;
};

export type MatchOptions = {
	today: string;
	members: { id: string; name: string; alias?: string | null }[];
	/** Alternativwörter je Befehl (KI oder von Hand) */
	aliases?: Partial<Record<string, readonly string[]>>;
	/** Abgeschaltete Befehle */
	disabled?: ReadonlySet<string>;
};

/** Inhaltswörter eines Auslöse-Satzes (gefaltet) */
export function phraseWords(phrase: string): string[] {
	// „+aus“: dieses Wort zählt, obwohl es sonst ein Füllwort ist („Leise-Modus +aus“)
	const keep = new Set(
		phrase
			.split(/\s+/)
			.filter((w) => w.startsWith('+'))
			.flatMap((w) => tokenize(w.slice(1)).map((t) => t.norm))
	);
	const all = tokenize(phrase.replaceAll('+', ' ')).map((t) => t.norm);
	const words = all.filter((w) => !STOPWORDS.has(w) || keep.has(w));
	// Bleiben nur schwache Wörter übrig („hat auf bis“ → „bis“), zählt der ganze Satz
	return words.every((w) => WEAK.has(w)) ? all : words;
}

/** Wörter, die allein keinen Befehl auslösen („bis“, „am“) */
const WEAK = new Set([
	'bis',
	'am',
	'um',
	'ab',
	'an',
	'in',
	'im',
	'fuer',
	'mit',
	'von',
	'vom',
	'zum',
	'zur',
	'zu',
	'auf',
	'noch',
	'mal',
	'jetzt',
	'heute',
	'morgen'
]);

/** Findet für jedes Wort des Satzes ein gesprochenes Wort (Index), sonst null */
function locate(words: string[], spoken: Token[], taken: Set<number>): number[] | null {
	const hits: number[] = [];
	for (const w of words) {
		let best = -1;
		let bestScore = 0;
		spoken.forEach((t, i) => {
			if (taken.has(i) || hits.includes(i)) return;
			// Zusammengesetzt: „Mathearbeit“ enthält „arbeit“, „Deutschtest“ enthält „test“
			const compound = w.length >= 4 && t.norm.length >= w.length + 3 && t.norm.endsWith(w);
			const s = compound ? 0.96 : wordMatch(w, t.norm);
			// Kurze Wörter genau, längere mit kleinem Hörfehler
			const need = w.length <= 4 ? 0.95 : 0.84;
			if (s >= need && s > bestScore) {
				best = i;
				bestScore = s;
			}
		});
		if (best < 0) return null;
		hits.push(best);
	}
	return hits;
}

const MONTHS: Record<string, number> = {
	januar: 1,
	jaenner: 1,
	februar: 2,
	maerz: 3,
	april: 4,
	mai: 5,
	juni: 6,
	juli: 7,
	august: 8,
	september: 9,
	oktober: 10,
	november: 11,
	dezember: 12
};
const ORDINALS: Record<string, number> = {
	ersten: 1,
	erste: 1,
	zweiten: 2,
	dritten: 3,
	vierten: 4,
	fuenften: 5,
	sechsten: 6,
	siebten: 7,
	achten: 8,
	neunten: 9,
	zehnten: 10,
	elften: 11,
	zwoelften: 12
};

function pad(n: number) {
	return String(n).padStart(2, '0');
}

/**
 * Gesprochenes Datum → 'YYYY-MM-DD' und die Wortstellen. Versteht „heute“, „morgen“,
 * Wochentage, „in 3 Tagen“, „nächste Woche“, „15. März“, „am 3.4.“ (nächstes Vorkommen).
 */
export function spokenDate(
	spoken: Token[],
	today: string,
	skip: Set<number> = new Set()
): { day: string; used: number[] } | null {
	const w = spoken.map((t, i) => (skip.has(i) ? '' : t.norm));
	const raw = spoken.map((t) => t.raw);
	// „in 3 Tagen“, „in zwei Wochen“
	for (let i = 0; i + 2 < w.length; i++) {
		if (w[i] !== 'in') continue;
		const n = numberWord(w[i + 1]);
		if (n === null) continue;
		if (w[i + 2] === 'tagen' || w[i + 2] === 'tag')
			return { day: addDays(today, n), used: [i, i + 1, i + 2] };
		if (w[i + 2] === 'wochen' || w[i + 2] === 'woche')
			return { day: addDays(today, n * 7), used: [i, i + 1, i + 2] };
	}
	// „15. März“, „ersten Mai“
	for (let i = 0; i + 1 < w.length; i++) {
		const month = MONTHS[w[i + 1]];
		if (!month) continue;
		const d = /^\d{1,2}$/.test(w[i]) ? Number(w[i]) : (ORDINALS[w[i]] ?? null);
		if (!d || d > 31) continue;
		return { day: nextOccurrence(today, month, d), used: [i, i + 1] };
	}
	// „am 3.4.“ (Whisper schreibt Ziffern mit Punkt; tokenize trennt sie)
	for (let i = 0; i + 1 < raw.length; i++) {
		if (skip.has(i) || skip.has(i + 1)) continue;
		if (!/^\d{1,2}$/.test(raw[i]) || !/^\d{1,2}$/.test(raw[i + 1])) continue;
		const d = Number(raw[i]);
		const m = Number(raw[i + 1]);
		if (d >= 1 && d <= 31 && m >= 1 && m <= 12 && w[i - 1] === 'am') {
			return { day: nextOccurrence(today, m, d), used: [i - 1, i, i + 1] };
		}
	}
	// „nächste Woche“ = Montag der nächsten Woche (ohne Wochentag)
	const next = w.findIndex(
		(x, i) => (x === 'naechste' || x === 'naechsten') && w[i + 1] === 'woche'
	);
	const weekday = WEEKDAY_WORDS.findIndex((d) => w.includes(d) || w.includes(`${d}s`));
	if (next >= 0 && weekday < 0) {
		return { day: addDays(today, 8 - isoWeekday(today)), used: [next, next + 1] };
	}
	const offset = mentionedDay(w, today);
	if (offset === null) return null;
	const used = w
		.map((x, i) =>
			['heute', 'morgen', 'uebermorgen', 'wochenende', 'am'].includes(x) ||
			WEEKDAY_WORDS.some((d) => x === d || x === `${d}s`)
				? i
				: -1
		)
		.filter((i) => i >= 0);
	// „nächsten Freitag“: eine Woche später, wenn Freitag heute wäre
	const nextDay = w.findIndex(
		(x, i) =>
			(x === 'naechste' || x === 'naechsten') &&
			WEEKDAY_WORDS.some((d) => w[i + 1] === d || w[i + 1] === `${d}s`)
	);
	const plusWeek = nextDay >= 0 && offset === 0 ? 7 : 0;
	if (nextDay >= 0) used.push(nextDay);
	return { day: addDays(today, offset + plusWeek), used };
}

const WEEKDAY_WORDS = [
	'montag',
	'dienstag',
	'mittwoch',
	'donnerstag',
	'freitag',
	'samstag',
	'sonntag'
];

function nextOccurrence(today: string, month: number, day: number): string {
	const year = Number(today.slice(0, 4));
	const candidate = `${year}-${pad(month)}-${pad(day)}`;
	return candidate >= today ? candidate : `${year + 1}-${pad(month)}-${pad(day)}`;
}

/** „um 15 Uhr“, „halb acht“ → 'HH:MM' */
function spokenTime(w: string[], skip: Set<number>): { time: string; used: number[] } | null {
	for (let i = 0; i < w.length; i++) {
		if (skip.has(i)) continue;
		const clock = w[i] === 'um' || w[i + 1] === 'uhr' || w[i] === 'halb' || w[i] === 'viertel';
		if (!clock) continue;
		const at = w[i] === 'um' ? i + 1 : i;
		const c = spokenClock(w, at);
		if (!c || c.h > 23 || c.h < 0) continue;
		let h = c.h;
		if (h < 7 && !w.includes('morgens') && !w.includes('frueh')) h += 12;
		const span = w[at] === 'halb' || w[at] === 'dreiviertel' ? 2 : w[at] === 'viertel' ? 3 : 1;
		const used: number[] = [];
		for (let k = i; k < at + span; k++) used.push(k);
		if (w[at + span] === 'uhr') used.push(at + span);
		return { time: `${pad(h)}:${pad(c.m)}`, used };
	}
	return null;
}

function findMember(
	spoken: Token[],
	members: MatchOptions['members'],
	skip: Set<number>
): { id: string; used: number[] } | null {
	for (const m of members) {
		for (const name of [m.name, m.alias].filter((n): n is string => !!n)) {
			const parts = tokenize(name).map((t) => t.norm);
			for (let i = 0; i + parts.length <= spoken.length; i++) {
				const fits = parts.every((p, j) => {
					const t = spoken[i + j].norm;
					return !skip.has(i + j) && (t === p || t === `${p}s` || wordMatch(p, t) >= 0.9);
				});
				if (fits) return { id: m.id, used: parts.map((_, j) => i + j) };
			}
		}
	}
	return null;
}

/** Parameter aus den übrigen Wörtern lesen */
export function readParams(
	def: CommandDef,
	spoken: Token[],
	opts: MatchOptions,
	taken: Set<number>
): { params: Record<string, ParamValue>; missing: string[] } {
	const params: Record<string, ParamValue> = {};
	const used = new Set(taken);
	const w = spoken.map((t) => t.norm);
	const kinds = new Set((def.params ?? []).map((p) => p.type));
	if (kinds.has('time')) {
		const t = spokenTime(w, used);
		if (t) {
			params.time = t.time;
			t.used.forEach((i) => used.add(i));
		}
	}
	// „jeden Montag“ vor dem einzelnen Tag lesen – sonst wird daraus der nächste Montag
	if (kinds.has('weekdays')) {
		const r = spokenWeekdays(w, used);
		if (r) {
			params.weekdays = r.days.join(',');
			r.used.forEach((i) => used.add(i));
		}
	}
	if (kinds.has('urgent')) {
		const i = w.findIndex((x, k) => !used.has(k) && URGENT.has(x));
		if (i >= 0) {
			params.urgent = 1;
			used.add(i);
		}
	}
	if (kinds.has('day')) {
		const d = spokenDate(spoken, opts.today, used);
		if (d) {
			params.day = d.day;
			d.used.forEach((i) => used.add(i));
		}
	}
	if (kinds.has('member')) {
		const m = findMember(spoken, opts.members, used);
		if (m) {
			params.member = m.id;
			m.used.forEach((i) => used.add(i));
		}
	}
	// „alle 2 Wochen“ vor den Zahlen lesen – die 2 sind keine Punkte
	if (kinds.has('rhythm')) {
		const r = spokenRhythm(w, used);
		if (r) {
			params.rhythm = r.value;
			r.used.forEach((i) => used.add(i));
		}
	}
	if (kinds.has('number')) {
		const i = w.findIndex(
			(x, k) => !used.has(k) && numberWord(x) !== null && !['ein', 'eine', 'einen'].includes(x)
		);
		if (i >= 0) {
			const n = numberWord(w[i])!;
			const minus = w.some(
				(x) => x === 'abziehen' || x === 'abzug' || x === 'minus' || x === 'zieh'
			);
			params.number = minus ? -n : n;
			used.add(i);
		}
	}
	if (kinds.has('text')) {
		const text = spoken
			.filter((t, i) => !used.has(i) && !FILLER.has(t.norm))
			.map((t) => t.raw)
			.join(' ')
			.trim();
		if (text) params.text = text[0].toUpperCase() + text.slice(1);
	}
	const missing = (def.params ?? [])
		.filter((p) => !p.optional && params[p.name] === undefined)
		.map((p) => p.name);
	return { params, missing };
}

/** Bester Befehl für den Satz, oder null */
export function matchCommand(spoken: Token[], opts: MatchOptions): CommandMatch | null {
	let best: { def: CommandDef; hits: number[]; score: number } | null = null;
	for (const def of COMMANDS as readonly CommandDef[]) {
		if (opts.disabled?.has(def.id)) continue;
		const phrases = [...def.phrases, ...(opts.aliases?.[def.id] ?? [])];
		for (const phrase of phrases) {
			const words = phraseWords(phrase);
			if (!words.length) continue;
			const hits = locate(words, spoken, new Set());
			if (!hits) continue;
			// Mehr getroffene Wörter gewinnen; eigene Alternativwörter zählen wie das Register
			// Seitenwechsel verlieren bei Gleichstand gegen Aktionen („… in den Essensplan“)
			const score = words.length - (def.page ? 0.5 : 0);
			// Zusammengesetzte Wörter bleiben Inhalt („Mathearbeit“ ist das Fach)
			const own = hits.filter(
				(i, k) =>
					!(spoken[i].norm.length >= words[k].length + 3 && spoken[i].norm.endsWith(words[k]))
			);
			if (!best || score > best.score) best = { def, hits: own, score };
		}
	}
	if (!best) return null;
	const { params, missing } = readParams(best.def, spoken, opts, new Set(best.hits));
	return { id: best.def.id, params, missing, score: best.score };
}

/** Parameter aus der KI-Antwort (Name → gesprochener Wert) mit denselben Regeln lesen */
export function paramsFromAi(
	def: CommandDef,
	args: { name: string; value: string }[],
	opts: MatchOptions
): { params: Record<string, ParamValue>; missing: string[] } {
	const params: Record<string, ParamValue> = {};
	for (const p of def.params ?? []) {
		const value = args.find((a) => a.name === p.name)?.value?.trim();
		if (!value) continue;
		if (p.type === 'text') params[p.name] = value.slice(0, 120);
		else if (p.type === 'weekdays') {
			const r = spokenWeekdays(tokenize(value).map((t) => t.norm));
			if (r) params[p.name] = r.days.join(',');
		} else if (p.type === 'urgent') {
			if (/^(ja|true|1|dringend)$/i.test(value)) params[p.name] = 1;
		} else if (p.type === 'rhythm') {
			const r = spokenRhythm(tokenize(value).map((t) => t.norm));
			if (r) params[p.name] = r.value;
		} else if (p.type === 'day') {
			if (/^\d{4}-\d{2}-\d{2}$/.test(value)) params[p.name] = value;
			else {
				const d = spokenDate(tokenize(value), opts.today);
				if (d) params[p.name] = d.day;
			}
		} else if (p.type === 'time') {
			if (/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) params[p.name] = value;
		} else if (p.type === 'member') {
			const m =
				opts.members.find((x) => x.id === value) ??
				findMember(tokenize(value), opts.members, new Set());
			if (m) params[p.name] = m.id;
		} else if (p.type === 'number') {
			const n = Number(value.replace(',', '.'));
			if (Number.isFinite(n)) params[p.name] = Math.round(n);
		}
	}
	const missing = (def.params ?? [])
		.filter((p) => !p.optional && params[p.name] === undefined)
		.map((p) => p.name);
	return { params, missing };
}

/** Befehle eines Bereichs (für „Was kann ich zum Kalender sagen?“) */
export function commandsFor(areaText: string): CommandDef[] {
	const spoken = tokenize(areaText);
	const areas = commandAreas().filter((a) =>
		phraseWords(a).some((w) => spoken.some((t) => wordMatch(w, t.norm) >= 0.84))
	);
	return (COMMANDS as readonly CommandDef[]).filter((c) => areas.includes(c.area));
}

// --- KI-Alternativwörter -------------------------------------------------------------

export const ALT_MAX = 12;
export const ALT_LEN = 60;

export const ALT_SCHEMA = {
	type: 'object',
	properties: {
		commands: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					id: { type: 'string' },
					phrases: { type: 'array', items: { type: 'string' } }
				},
				required: ['id', 'phrases'],
				additionalProperties: false
			}
		}
	},
	required: ['commands'],
	additionalProperties: false
} as const;

export const ALT_SYSTEM = `Du hilfst einer deutschen Familien-App, gesprochene Befehle am Tablet zu verstehen.
Für jeden Befehl schreibst du bis zu ${ALT_MAX} kurze Alternativen, wie Eltern und Kinder (auch kleine) ihn im Alltag sagen: Umgangssprache, Kindersprache, regionale Wörter, typische Hörfehler der Spracherkennung.
Regeln:
- Nur die Auslöse-Wörter, nicht den Inhalt (für „Termin löschen“: „Termin canceln“, „Termin fällt aus“, nicht „Zahnarzt löschen“).
- 1 bis 5 Wörter, kleingeschrieben, ohne Satzzeichen, keine Namen, keine Zahlen.
- Nichts, was einen anderen Befehl der Liste meinen könnte.
- Antworte nur mit JSON nach dem Schema.`;

export function altPrompt(defs: readonly CommandDef[]): string {
	return defs
		.map(
			(d) =>
				`${d.id}: ${d.label} – z. B. „${d.example}“ (bisher: ${d.phrases.join(', ').replaceAll('+', '')})`
		)
		.join('\n');
}

/** Eine Alternative säubern; null = unbrauchbar */
export function cleanAlt(phrase: string): string | null {
	const p = phrase
		.toLocaleLowerCase('de-DE')
		.replace(/[^\p{L}\p{N}\s-]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, ALT_LEN);
	if (!p || /\d/.test(p)) return null;
	const words = phraseWords(p);
	if (!words.length || words.length > 5) return null;
	return p;
}

/** Antwort der KI prüfen: nur bekannte Befehle, gesäuberte und neue Alternativen */
export function parseAltAnswer(raw: unknown, ids: readonly string[]): Map<string, string[]> {
	const out = new Map<string, string[]>();
	if (!raw || typeof raw !== 'object' || !('commands' in raw) || !Array.isArray(raw.commands))
		return out;
	for (const c of raw.commands as unknown[]) {
		if (!c || typeof c !== 'object' || !('id' in c) || !('phrases' in c)) continue;
		const id = typeof c.id === 'string' ? c.id : '';
		if (!ids.includes(id) || !Array.isArray(c.phrases)) continue;
		const def = commandById(id);
		const known = new Set((def?.phrases ?? []).map((p) => phraseWords(p).join(' ')));
		const list: string[] = [];
		for (const p of c.phrases as unknown[]) {
			const clean = typeof p === 'string' ? cleanAlt(p) : null;
			const key = clean ? phraseWords(clean).join(' ') : '';
			if (!clean || known.has(key)) continue;
			known.add(key);
			list.push(clean);
			if (list.length >= ALT_MAX) break;
		}
		if (list.length) out.set(id, list);
	}
	return out;
}
