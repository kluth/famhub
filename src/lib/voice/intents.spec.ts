import { describe, expect, it } from 'vitest';
import {
	containsWakeWord,
	dayWords,
	extractShoppingItems,
	parseUtterance,
	yesNo,
	type VoiceContext
} from './intents';
import { easterSunday, HOLIDAYS, nextHoliday } from './holidays';
import { stem, titleScore, tokenize } from './text';

const ctx: VoiceContext = {
	today: '2026-12-21', // Montag
	members: [
		{ id: 'emma', name: 'Emma' },
		{ id: 'paul', name: 'Paul' },
		{ id: 'mama', name: 'Mama' },
		{ id: 'oma', name: 'Oma Gisela' }
	],
	chores: [
		{ id: 'teeth', title: 'Zähne putzen' },
		{ id: 'room', title: 'Zimmer aufräumen' },
		{ id: 'table', title: 'Tisch decken' },
		{ id: 'trash', title: 'Müll rausbringen' },
		{ id: 'plants', title: 'Blumen gießen' },
		{ id: 'homework', title: 'Hausaufgaben' }
	],
	lists: [
		{ id: 'super', name: 'Supermarkt' },
		{ id: 'drog', name: 'Drogerie' }
	],
	specials: [
		{ key: 'countdown:urlaub', title: 'Urlaub in Dänemark' },
		{ key: 'countdown:zoo', title: 'Zoobesuch' }
	],
	turns: [
		{ id: 'front', title: 'Vorne sitzen' },
		{ id: 'story', title: 'Geschichte aussuchen' }
	],
	wakeWord: 'hallo tablet'
};

const parse = (text: string) => parseUtterance(text, ctx);

describe('Aktivierungswort', () => {
	it.each([
		['hallo tablet', true],
		['hallo tablet was gibt es heute zu essen', true],
		['ja hallo tablet', true],
		['hallo papa', false],
		['das tablet ist kaputt', false],
		['hallo', false]
	])('%s', (text, expected) => {
		expect(containsWakeWord(text, 'hallo tablet')).toBe(expected);
	});
});

describe('Textwerkzeuge', () => {
	it.each([
		['putzen', 'geputzt'],
		['aufraeumen', 'aufgeraeumt'],
		['decken', 'gedeckt']
	])('%s ≈ %s', (a, b) => {
		expect(stem(a)).toBe(stem(b));
	});

	it('tokenisiert „gibt’s“', () => {
		expect(tokenize('Was gibt’s heute?').map((t) => t.norm)).toEqual([
			'was',
			'gibt',
			'es',
			'heute'
		]);
	});

	it('bewertet Titel', () => {
		expect(titleScore('Zähne putzen', tokenize('ich hab meine Zähne geputzt'))).toBe(1);
		expect(titleScore('Zähne putzen', tokenize('ich habe Hunger'))).toBe(0);
	});
});

describe('Aufgaben', () => {
	it.each([
		['Ich habe Zähne geputzt', ['teeth']],
		['Hallo Tablet, ich hab mir die Zähne geputzt.', ['teeth']],
		['Ich bin fertig mit Zimmer aufräumen', ['room']],
		['Ich habe mein Zimmer aufgeräumt!', ['room']],
		['Tisch ist gedeckt', ['table']],
		['Ich habe den Tisch gedeckt', ['table']],
		['Ich hab den Müll rausgebracht', ['trash']],
		['Blumen sind gegossen, ich hab die Blumen gegossen', ['plants']],
		['Hausaufgaben sind fertig', ['homework']]
	])('%s', (text, ids) => {
		const r = parse(text);
		expect(r.intent).toEqual({ kind: 'chores.done', choreIds: ids });
	});

	it('erkennt den Sprecher am Namen', () => {
		const r = parse('Ich bin Emma, ich habe Zähne geputzt');
		expect(r.speakerId).toBe('emma');
		expect(r.intent.kind).toBe('chores.done');
		expect(parse('Paul hat sein Zimmer aufgeräumt').speakerId).toBe('paul');
		expect(parse('Hier ist Emma. Zähne sind geputzt.').speakerId).toBe('emma');
	});

	it('ohne passende Aufgabe', () => {
		expect(parse('Ich habe die Aufgabe erledigt').intent).toEqual({
			kind: 'chores.done',
			choreIds: []
		});
	});

	it.each([
		'Welche Aufgaben habe ich noch?',
		'Was muss ich heute noch machen?',
		'Hab ich noch was zu tun?'
	])('Liste: %s', (text) => {
		expect(parse(text).intent.kind).toBe('chores.list');
	});

	it.each(['Was ist im Aufgaben-Pool?', 'Lies den Aufgabenpool vor', 'Ich übernehme die Wäsche'])(
		'Pool geht an die Befehle, nicht an die Liste: %s',
		(text) => {
			expect(parse(text).intent.kind).not.toBe('chores.list');
			expect(parse(text).intent.kind).not.toBe('chores.done');
		}
	);

	it('Punkte', () => {
		expect(parse('Wie viele Punkte habe ich?').intent.kind).toBe('points');
		expect(parse('Wie viele Punkte habe ich?').firstPerson).toBe(true);
	});
});

describe('Einkaufsliste', () => {
	it.each([
		['Schreib Milch auf die Einkaufsliste', ['Milch'], null],
		['Schreib bitte Milch und Eier auf die Einkaufsliste.', ['Milch', 'Eier'], null],
		['Setz zwei Gurken auf die Liste', ['zwei Gurken'], null],
		['Wir brauchen noch Bananen', ['Bananen'], null],
		['Klopapier brauchen wir', ['Klopapier'], null],
		['Kannst du Zahnpasta auf die Drogerieliste schreiben?', ['Zahnpasta'], 'drog'],
		['Pack Shampoo auf die Liste für die Drogerie', ['Shampoo'], 'drog'],
		[
			'Schreib eine Packung Nudeln, Tomaten und Käse auf die Einkaufsliste',
			['Packung Nudeln', 'Tomaten', 'Käse'],
			null
		],
		['Es fehlt Butter', ['Butter'], null]
	])('%s', (text, items, listId) => {
		expect(parse(text).intent).toEqual({ kind: 'shopping.add', items, listId });
	});

	it('liest vor', () => {
		expect(parse('Was steht auf der Einkaufsliste?').intent).toEqual({
			kind: 'shopping.read',
			listId: null
		});
		expect(parse('Was müssen wir kaufen?').intent.kind).toBe('shopping.read');
		expect(parse('Was steht auf der Drogerieliste?').intent).toEqual({
			kind: 'shopping.read',
			listId: 'drog'
		});
	});

	it('extractShoppingItems begrenzt die Menge', () => {
		const r = extractShoppingItems(
			tokenize('schreib a und b und c und d und e und f auf die liste'),
			[]
		);
		expect(r.items).toHaveLength(5);
	});
});

describe('Fragen', () => {
	it.each([
		['Was gibt es heute zu essen?', { kind: 'meal', day: 0, slot: null }],
		['Was gibt’s heute Mittag?', { kind: 'meal', day: 0, slot: 'lunch' }],
		['Was essen wir morgen Abend?', { kind: 'meal', day: 1, slot: 'dinner' }],
		['Was gibt es am Donnerstag zu essen?', { kind: 'meal', day: 3, slot: null }],
		['Ich habe Hunger', { kind: 'meal', day: 0, slot: null }],
		['Was steht heute an?', { kind: 'agenda', day: 0 }],
		['Welche Termine haben wir morgen?', { kind: 'agenda', day: 1 }],
		['Was machen wir am Samstag?', { kind: 'agenda', day: 5 }],
		['Wann kommt der Müll?', { kind: 'waste', type: null }],
		['Wann wird die Biotonne geleert?', { kind: 'waste', type: 'bio' }],
		['Kommt morgen der gelbe Sack?', { kind: 'waste', type: 'plastic' }],
		['Wie spät ist es?', { kind: 'time' }],
		['Wie viel Uhr ist es?', { kind: 'time' }],
		['Welcher Tag ist heute?', { kind: 'date' }],
		['Wie wird das Wetter?', { kind: 'weather', day: 0 }],
		['Regnet es morgen?', { kind: 'weather', day: 1 }],
		['Brauche ich eine Jacke?', { kind: 'weather', day: 0 }],
		['Was kannst du?', { kind: 'help' }],
		['Danke', { kind: 'thanks' }],
		['Nichts', { kind: 'cancel' }],
		['Blablub', { kind: 'unknown' }]
	])('%s', (text, intent) => {
		expect(parse(text).intent).toEqual(intent);
	});
});

describe('Countdowns', () => {
	it.each([
		['Wie oft muss ich noch schlafen bis Weihnachten?', { kind: 'holiday', title: 'Weihnachten' }],
		['Wie lange noch bis Ostern?', { kind: 'holiday', title: 'Ostern' }],
		['Wann ist Halloween?', { kind: 'holiday', title: 'Halloween' }],
		['Wie lange dauert es noch bis zum Urlaub?', { kind: 'special', key: 'countdown:urlaub' }],
		['Wann hat Emma Geburtstag?', { kind: 'birthday', memberId: 'emma' }],
		['Wann ist Emmas Geburtstag?', { kind: 'birthday', memberId: 'emma' }],
		['Wann habe ich Geburtstag?', { kind: 'birthday', memberId: null }],
		['Wie lange noch bis zu meinem Geburtstag?', { kind: 'birthday', memberId: null }],
		['Wie oft noch schlafen?', { kind: 'next' }]
	])('%s', (text, target) => {
		expect(parse(text).intent).toEqual({ kind: 'countdown', target });
	});

	it('Ostern und Feiertage', () => {
		expect(easterSunday(2026)).toBe('2026-04-05');
		expect(easterSunday(2027)).toBe('2027-03-28');
		const xmas = HOLIDAYS.find((h) => h.title === 'Weihnachten')!;
		expect(nextHoliday(xmas, '2026-12-21')).toBe('2026-12-24');
		expect(nextHoliday(xmas, '2026-12-25')).toBe('2027-12-24');
		const mother = HOLIDAYS.find((h) => h.title === 'Muttertag')!;
		expect(nextHoliday(mother, '2027-01-01')).toBe('2027-05-09');
	});
});

describe('Seiten und Begrüßung', () => {
	it.each([
		['Zeig mir den Kalender', '/kiosk/calendar'],
		['Öffne den Essensplan', '/kiosk/meals'],
		['Zeig die Einkaufsliste', '/kiosk/shopping'],
		['Kalender', '/kiosk/calendar'],
		['Geh zur Startseite', '/kiosk'],
		['Zeig mir meine Punkte', '/kiosk/rewards'],
		['Zeig den Garten', '/kiosk/garden']
	])('%s', (text, page) => {
		expect(parse(text).intent).toEqual({ kind: 'navigate', page });
	});

	it('Name allein', () => {
		const r = parse('Ich bin Paul');
		expect(r.intent.kind).toBe('greet');
		expect(r.speakerId).toBe('paul');
		expect(parse('Emma').speakerId).toBe('emma');
		expect(parse('Gisela').speakerId).toBe('oma');
	});

	it('Tage in Worten', () => {
		expect(dayWords(0, ctx.today)).toBe('heute');
		expect(dayWords(3, ctx.today)).toBe('am Donnerstag');
	});
});

describe('Motivation', () => {
	it.each([
		['Wer ist dran mit vorne sitzen?', 'front'],
		['Wer darf heute vorne sitzen?', 'front'],
		['Wer ist an der Reihe beim Geschichte aussuchen', 'story'],
		['Wer sucht die Geschichte aus?', 'story'],
		['Wer ist dran?', null]
	])('%s', (text, turnId) => {
		expect(parse(text).intent).toEqual({ kind: 'turn', turnId });
	});

	it('ohne Reihenfolgen nur die allgemeine Frage', () => {
		const bare = { ...ctx, turns: undefined };
		expect(parseUtterance('Wer ist dran?', bare).intent).toEqual({ kind: 'turn', turnId: null });
		expect(parseUtterance('Wer darf?', bare).intent.kind).not.toBe('turn');
	});

	it.each([
		'Wie voll ist das Glas?',
		'Wie viele Punkte fehlen noch im Glas?',
		'Was ist im Familienglas?',
		'Wie viele Murmeln sind im Glas'
	])('Glas: %s', (text) => {
		expect(parse(text).intent).toEqual({ kind: 'jar' });
	});

	it('anderes Glas bleibt, was es war', () => {
		expect(parse('Schreib ein Glas Honig auf die Liste').intent.kind).toBe('shopping.add');
		expect(parse('Wann wird das Glas abgeholt').intent.kind).not.toBe('jar');
	});
});

describe('Witze, Geschichten, Wissensfragen', () => {
	const kind = (text: string) => parseUtterance(text, ctx).intent;
	it('erkennt Witze', () => {
		expect(kind('Erzähl mir einen Witz')).toEqual({ kind: 'joke' });
		expect(kind('Kennst du noch einen Witz?')).toEqual({ kind: 'joke' });
		expect(kind('Das ist kein Witz, wir brauchen Milch').kind).not.toBe('joke');
	});
	it('erkennt Geschichten mit Thema – auch wenn darin Essen vorkommt', () => {
		expect(kind('Erzähl mir eine Gute-Nacht-Geschichte')).toEqual({ kind: 'story', topic: null });
		expect(kind('Erzähl uns eine Geschichte über einen Hund, der Hunger hat')).toEqual({
			kind: 'story',
			topic: 'einen Hund der Hunger hat'
		});
		expect(kind('Lies mir ein Märchen von einer Prinzessin vor')).toEqual({
			kind: 'story',
			topic: 'einer Prinzessin vor'
		});
		// „Wer ist dran?“ bleibt „Wer ist dran?“
		expect(kind('Wer darf die Geschichte aussuchen?').kind).toBe('turn');
	});
	it('erkennt Wissensfragen, aber nicht Familienfragen', () => {
		expect(kind('Warum ist der Himmel blau?')).toEqual({
			kind: 'ask',
			question: 'Warum ist der Himmel blau?'
		});
		expect(kind('Wie funktioniert ein Regenbogen').kind).toBe('ask');
		expect(kind('Was ist ein Vulkan?').kind).toBe('ask');
		expect(kind('Wo leben Pinguine?').kind).toBe('ask');
		expect(kind('Wann lebten die Dinosaurier?').kind).toBe('ask');
		expect(kind('Was gibt es heute zu essen?').kind).toBe('meal');
		expect(kind('Wie spät ist es?').kind).toBe('time');
		expect(kind('Wie lange noch bis Weihnachten?').kind).toBe('countdown');
	});
});

describe('Essensvorschläge per Sprache', () => {
	const kind = (text: string) => parseUtterance(text, ctx).intent;
	it('Woche oder ein bestimmter Tag', () => {
		expect(kind('Was sollen wir diese Woche kochen?')).toEqual({ kind: 'mealplan', day: null });
		expect(kind('Hast du Essensvorschläge?')).toEqual({ kind: 'mealplan', day: null });
		expect(kind('Was kochen wir diese Woche')).toEqual({ kind: 'mealplan', day: null });
		expect(kind('Was soll ich heute kochen?')).toEqual({ kind: 'mealplan', day: 0 });
		expect(kind('Hast du eine Idee für das Abendessen morgen?')).toEqual({
			kind: 'mealplan',
			day: 1
		});
		// Montag 21.12.: Freitag ist in vier Tagen
		expect(kind('Schlag mir ein Gericht für Freitag vor')).toEqual({ kind: 'mealplan', day: 4 });
	});
	it('Was es gibt, bleibt die Frage nach dem Plan', () => {
		expect(kind('Was gibt es heute zu essen?').kind).toBe('meal');
		expect(kind('Was gibt es morgen Abend?').kind).toBe('meal');
		expect(kind('Wer soll heute kochen?').kind).not.toBe('mealplan');
	});
	it('Ja oder nein auf eine Rückfrage', () => {
		expect(yesNo('Ja')).toBe('yes');
		expect(yesNo('Ja, gerne!')).toBe('yes');
		expect(yesNo('Okay, mach das')).toBe('yes');
		expect(yesNo('Nein danke')).toBe('no');
		expect(yesNo('Lieber nicht')).toBe('no');
		expect(yesNo('Was gibt es heute zu essen?')).toBeNull();
		expect(yesNo('')).toBeNull();
	});
});

describe('Fällt aus', () => {
	// ctx.today ist Montag, 21.12.2026
	const intent = (text: string) => parse(text).intent;
	it('krank, frei, Urlaub, Kita zu – mit Tagen', () => {
		expect(intent('Emma ist heute krank')).toEqual({
			kind: 'absence',
			reason: 'sick',
			from: 0,
			to: 0
		});
		expect(intent('Paul hat morgen frei')).toEqual({
			kind: 'absence',
			reason: 'off',
			from: 1,
			to: 1
		});
		expect(intent('Emma ist bis Mittwoch krank')).toEqual({
			kind: 'absence',
			reason: 'sick',
			from: 0,
			to: 2
		});
		expect(intent('Paul ist ab morgen bis Freitag im Urlaub')).toEqual({
			kind: 'absence',
			reason: 'vacation',
			from: 1,
			to: 4
		});
		expect(intent('Emma hat Fieber, die ganze Woche')).toMatchObject({ reason: 'sick', to: 4 });
		expect(intent('Emma ist drei Tage krank')).toMatchObject({ from: 0, to: 2 });
		expect(intent('Die Kita ist morgen zu')).toEqual({
			kind: 'absence',
			reason: 'closed',
			from: 1,
			to: 1
		});
		expect(intent('Paul geht heute nicht in die Schule')).toMatchObject({ reason: 'off' });
		expect(parse('Ich bin krank').firstPerson).toBe(true);
		expect(intent('Ich bin krank')).toMatchObject({ kind: 'absence', reason: 'sick' });
	});
	it('wieder gesund', () => {
		expect(intent('Emma ist wieder gesund')).toEqual({ kind: 'absence.end' });
		expect(intent('Paul geht wieder in die Kita')).toEqual({ kind: 'absence.end' });
	});
	it('Fragen und Countdowns bleiben, was sie sind', () => {
		expect(intent('Ist Emma krank?').kind).not.toBe('absence');
		expect(intent('Wer hat morgen frei?').kind).not.toBe('absence');
		expect(intent('Wie lange noch bis zum Urlaub?').kind).toBe('countdown');
		expect(intent('Emma hat Zähne geputzt').kind).toBe('chores.done');
	});
});

describe('Putz-Modus', () => {
	const ctx = {
		today: '2026-12-27',
		members: [],
		chores: [],
		lists: [],
		specials: []
	};
	it('versteht den Putz-Modus, aber nicht Zähneputzen', () => {
		expect(parseUtterance('Putzmodus', ctx).intent).toEqual({ kind: 'clean' });
		expect(parseUtterance('Ich will den Bildschirm abwischen', ctx).intent).toEqual({
			kind: 'clean'
		});
		expect(parseUtterance('Ich muss noch Zähne putzen', ctx).intent.kind).not.toBe('clean');
	});
});

describe('Regelbuch per Sprache', () => {
	it('neue Regel', () => {
		expect(parseUtterance('Neue Regel: Süßes nur nach dem Mittagessen.', ctx).intent).toEqual({
			kind: 'rule.add',
			text: 'Süßes nur nach dem Mittagessen'
		});
		expect(parseUtterance('Ab jetzt gilt, dass Paul um acht ins Bett geht', ctx).intent).toEqual({
			kind: 'rule.add',
			text: 'Paul um acht ins Bett geht'
		});
	});

	it('Regeln vorlesen', () => {
		expect(parseUtterance('Welche Regeln gelten für Fernsehen?', ctx).intent).toEqual({
			kind: 'rules',
			topic: 'medien'
		});
		expect(parseUtterance('Lies die Familienregeln vor', ctx).intent).toEqual({
			kind: 'rules',
			topic: null
		});
	});

	it('Strichliste – der Name ist nicht der Sprecher', () => {
		const parsed = parseUtterance('Paul hatte ein Eis', ctx);
		expect(parsed.intent).toEqual({ kind: 'tally', memberId: 'paul', label: 'Eis' });
		expect(parsed.speakerId).toBeNull();
		expect(parseUtterance('Emma hat einen Lolli gegessen', ctx).intent).toEqual({
			kind: 'tally',
			memberId: 'emma',
			label: 'Lolli'
		});
		expect(parseUtterance('Emma hat Hausaufgaben gemacht', ctx).intent.kind).not.toBe('tally');
	});
});

describe('Zurück per Sprache', () => {
	it('versteht „Zurück!“ und „Mach das rückgängig“', () => {
		for (const t of ['Zurück!', 'Mach das rückgängig', 'Das war falsch', 'Nimm das zurück'])
			expect(parseUtterance(t, ctx).intent).toEqual({ kind: 'undo' });
		expect(parseUtterance('Zurück zur Übersicht', ctx).intent.kind).not.toBe('undo');
	});
});

describe('Lieferung und Feiertage', () => {
	it.each([
		'Reicht das Essen bis zur nächsten Lieferung?',
		'Haben wir genug bis zur Lieferung?',
		'Liefert Picnic an Weihnachten?',
		'Wann liefert Picnic über die Feiertage?'
	])('%s', (text) => {
		expect(parse(text).intent).toEqual({ kind: 'picnic.enough' });
	});
});

describe('Stundenvorhersage', () => {
	it('Regen zur Tageszeit, zur Uhrzeit, Ende, Mähfenster, Unwetter', () => {
		const p = (t: string) => parseUtterance(t, ctx).intent;
		expect(p('Regnet es heute Nachmittag?')).toEqual({
			kind: 'weather.when',
			day: 0,
			part: 'nachmittags',
			hour: null
		});
		expect(p('Regnet es morgen um 17 Uhr')).toEqual({
			kind: 'weather.when',
			day: 1,
			part: null,
			hour: 17
		});
		expect(p('Regnet es heute Morgen')).toMatchObject({ kind: 'weather.when', part: 'morgens' });
		expect(p('Wann hört der Regen auf?')).toEqual({ kind: 'weather.rain', stop: true });
		expect(p('Wann fängt es an zu regnen')).toEqual({ kind: 'weather.rain', stop: false });
		expect(p('Wann kann ich Rasen mähen?')).toEqual({ kind: 'weather.dry' });
		expect(p('Kommt ein Gewitter?')).toEqual({ kind: 'weather.storm' });
		expect(p('Wie wird das Wetter morgen')).toMatchObject({ kind: 'weather', day: 1 });
		expect(p('Regnet es morgen')).toMatchObject({ kind: 'weather', day: 1 });
	});
});

describe('Überraschungen', () => {
	it('Adventskalender, Schatzsuche, Wichteln, Geschenke', () => {
		expect(parseUtterance('Türchen öffnen', ctx).intent).toEqual({ kind: 'advent' });
		const candle = (t: string) => parseUtterance(t, ctx).intent;
		expect(parseUtterance('Was hat Ben diesen Monat geschafft?', ctx).intent).toMatchObject({
			kind: 'milestones.month',
			last: false
		});
		expect(parseUtterance('Monatsrückblick letzten Monat', ctx).intent).toEqual({
			kind: 'milestones.month',
			memberId: null,
			last: true
		});
		expect(parseUtterance('Wo schläft Oma?', ctx).intent).toEqual({
			kind: 'sleepWhere',
			name: 'oma'
		});
		expect(parseUtterance('Wo schläft eigentlich Tante Eva', ctx).intent).toEqual({
			kind: 'sleepWhere',
			name: 'tante eva'
		});
		expect(parseUtterance('Wo schlafen wir im Urlaub', ctx).intent).not.toMatchObject({
			kind: 'sleepWhere'
		});
		for (const t of [
			'Mir ist langweilig',
			'Was können wir machen?',
			'Was soll ich jetzt spielen',
			'Hast du eine Idee, was wir spielen können?'
		])
			expect(parseUtterance(t, ctx).intent).toEqual({ kind: 'boredom' });
		expect(candle('Kerzen an')).toEqual({ kind: 'command', id: 'candles.on', args: [] });
		expect(candle('Wir haben die Kerzen angezündet')).toMatchObject({ id: 'candles.on' });
		expect(candle('Die Kerzen sind aus')).toMatchObject({ id: 'candles.off' });
		expect(candle('Adventskranz ausgepustet')).toMatchObject({ id: 'candles.off' });
		expect(candle('Brennen die Kerzen noch')).not.toMatchObject({ id: 'candles.on' });
		expect(parseUtterance('Mach meinen Adventskalender auf', ctx).intent).toEqual({
			kind: 'advent'
		});
		expect(parseUtterance('Schatzsuche!', ctx).intent).toEqual({ kind: 'hunt' });
		expect(parseUtterance('Wen habe ich beim Wichteln?', ctx).intent).toEqual({ kind: 'wichtel' });
		expect(parseUtterance('Was fehlt noch an Geschenken?', ctx).intent).toEqual({
			kind: 'gifts.missing'
		});
	});
});

describe('Anwesenheit (P4)', () => {
	const p = (t: string) => parseUtterance(t, ctx).intent;
	it('Besuch und Party mit Endzeit', () => {
		expect(p('Wir haben Besuch')).toMatchObject({ kind: 'company', mode: 'visitors', on: true });
		expect(p('Wir haben Besuch bis 18 Uhr 30')).toMatchObject({
			kind: 'company',
			mode: 'visitors',
			on: true,
			time: '18:30'
		});
		expect(p('Party bis 23 Uhr')).toMatchObject({ kind: 'company', mode: 'party', time: '23:00' });
		expect(p('Besuch für zwei Stunden')).toMatchObject({ kind: 'company', hours: 2 });
		expect(p('Der Besuch ist weg')).toMatchObject({ kind: 'company', mode: 'visitors', on: false });
		expect(p('Party vorbei')).toMatchObject({ kind: 'company', mode: 'party', on: false });
		// Oma ist ein Name, kein Besuchsmodus
		expect(p('Oma kommt zu Besuch').kind).not.toBe('company');
	});
	it('Kamera aus, wieder an', () => {
		expect(p('Kamera aus')).toEqual({ kind: 'camera', off: true, minutes: 60 });
		expect(p('Mikro aus für 2 Stunden')).toEqual({ kind: 'camera', off: true, minutes: 120 });
		expect(p('Kamera wieder an')).toMatchObject({ kind: 'camera', off: false });
	});
	it('„Was speicherst du?“', () => {
		for (const t of ['Was speicherst du?', 'Was speicherst du über uns', 'Nimmst du uns auf?'])
			expect(p(t)).toEqual({ kind: 'privacy' });
	});
	it('„Das war Emma“ bucht um, „Das war falsch“ nimmt zurück', () => {
		expect(p('Das war Emma')).toEqual({ kind: 'speaker.fix', memberId: 'emma' });
		expect(p('Nein, das war Paul!')).toEqual({ kind: 'speaker.fix', memberId: 'paul' });
		expect(p('Das war falsch')).toEqual({ kind: 'undo' });
	});
});

describe('Termin fällt aus (P7)', () => {
	it('versteht „geht heute nicht zum Schwimmen“', () => {
		expect(parse('Emma geht heute nicht zum Schwimmen').intent).toEqual({
			kind: 'event.skip',
			title: 'Schwimmen',
			day: 0,
			back: false
		});
		expect(parse('Paul fällt morgen beim Fußball aus').intent).toMatchObject({
			kind: 'event.skip',
			title: 'Fußball',
			day: 1
		});
		expect(parse('Emma geht doch zum Schwimmen').intent).toMatchObject({
			kind: 'event.skip',
			back: true
		});
	});

	it('lässt Schule, Kita und Fragen beim Ausfall', () => {
		expect(parse('Emma geht heute nicht zur Schule').intent.kind).toBe('absence');
		expect(parse('Geht Emma heute zum Schwimmen').intent.kind).not.toBe('event.skip');
	});
});

describe('Fieber, Beschwerden, Medizin (P7)', () => {
	const meds = { ...ctx, meds: [{ name: 'Ibuprofen' }, { name: 'Nasenspray' }] };
	it.each([
		['Emma hat 38,5 Fieber', 385, null],
		['Emma hat 38.5 Grad', 385, null],
		['Paul hat 39 Komma 2 Fieber', 392, null],
		['Fieber gemessen bei Emma 37,8', 378, null],
		['Paul hat Bauchweh', null, 'Bauchweh'],
		['Emma hat sich übergeben und hat 38,9 Fieber', 389, 'Erbrochen']
	])('%s', (text, temperature, symptom) => {
		expect(parseUtterance(text, meds).intent).toEqual({
			kind: 'symptom',
			temperature,
			text: symptom
		});
	});

	it('ohne Zahl bleibt „Fieber“ eine Krankmeldung', () => {
		expect(parse('Emma hat Fieber').intent).toMatchObject({ kind: 'absence', reason: 'sick' });
		expect(parse('Paul ist krank und hat Husten').intent).toMatchObject({ kind: 'absence' });
		expect(parse('Emma hat 38 Punkte').intent.kind).not.toBe('symptom');
	});

	it('Verlauf als Frage', () => {
		expect(parse('Wie war das Fieber von Emma?').intent).toEqual({ kind: 'symptom.history' });
		expect(parse('Fieberverlauf Paul').intent).toEqual({ kind: 'symptom.history' });
		expect(parse('Hat Emma Fieber?').intent.kind).not.toBe('symptom');
		// Letzte Gabe eines Medikaments: das beantwortet die Wissensfrage
		expect(parse('Wann hatte Emma zuletzt Fiebersaft?').intent.kind).not.toBe('symptom.history');
	});

	it('Medizin gegeben', () => {
		expect(parseUtterance('Emma hat Ibuprofen bekommen', meds).intent).toEqual({
			kind: 'dose.give',
			name: 'Ibuprofen'
		});
		expect(parseUtterance('Ich habe Paul Nasenspray gegeben', meds).intent).toEqual({
			kind: 'dose.give',
			name: 'Nasenspray'
		});
		expect(parseUtterance('Emma hat Hustensaft bekommen', meds).intent.kind).not.toBe('dose.give');
	});
});

describe('Ausnahmen bei Aufstehen und Schlafenszeit (P8)', () => {
	it('ausschlafen: morgen, wenn kein Tag genannt ist', () => {
		expect(parse('Emma darf morgen bis 9 schlafen').intent).toEqual({
			kind: 'time.exception',
			which: 'wake',
			time: '09:00',
			day: 1
		});
		expect(parse('Paul darf bis halb neun ausschlafen').intent).toMatchObject({
			which: 'wake',
			time: '08:30',
			day: 1
		});
		expect(parse('Darf ich morgen bis 9 Uhr 30 schlafen?').intent).toMatchObject({
			kind: 'time.exception',
			time: '09:30'
		});
	});
	it('später ins Bett: heute, Stunden unter 12 sind abends', () => {
		expect(parse('Emma geht heute um 20 Uhr ins Bett').intent).toEqual({
			kind: 'time.exception',
			which: 'bed',
			time: '20:00',
			day: 0
		});
		expect(parse('Paul darf bis viertel nach neun aufbleiben').intent).toMatchObject({
			which: 'bed',
			time: '21:15',
			day: 0
		});
		const parsed = parse('Emma darf am Samstag um 21 Uhr ins Bett');
		expect(parsed.intent).toMatchObject({ which: 'bed', time: '21:00' });
		expect(parsed.speakerId).toBeNull();
	});
	it('ohne Uhrzeit oder als Wissensfrage keine Ausnahme', () => {
		expect(parse('Wann geht Emma ins Bett?').intent.kind).not.toBe('time.exception');
		expect(parse('Emma will schlafen').intent.kind).not.toBe('time.exception');
		expect(parse('Emma darf bis 3 schlafen').intent.kind).not.toBe('time.exception');
	});
});

describe('Mitbringliste per Sprache (P8)', () => {
	it('fragt nach dem Tag und der Person', () => {
		expect(parse('Was muss ich morgen mitnehmen?').intent).toEqual({ kind: 'pack.query', day: 1 });
		expect(parse('Was braucht Emma heute für die Schule mit?').intent).toEqual({
			kind: 'pack.query',
			day: 0
		});
		const named = parse('Was muss Paul einpacken?');
		expect(named.intent).toEqual({ kind: 'pack.query', day: null });
		expect(named.mentionedIds).toEqual(['paul']);
	});
	it('Einkaufen bleibt Einkaufen', () => {
		expect(parse('Pack Milch auf die Liste').intent.kind).toBe('shopping.add');
		expect(parse('Was muss ich einkaufen?').intent.kind).not.toBe('pack.query');
		expect(parse('Was soll ich mit dem Rest machen?').intent.kind).not.toBe('pack.query');
	});
});

describe('Wo ist Mama? (P16)', () => {
	it('fragt nach einer Person oder nach Mama/Papa', () => {
		expect(parse('Wo ist Mama?').intent).toEqual({
			kind: 'whereis',
			memberId: 'mama',
			word: 'mama'
		});
		expect(parse('Wann kommt Papa wieder?').intent).toEqual({
			kind: 'whereis',
			memberId: null,
			word: 'papa'
		});
		expect(parse('Wo ist Oma Gisela?').intent).toEqual({
			kind: 'whereis',
			memberId: 'oma',
			word: null
		});
		expect(parse('Wann kommt Paul nach Hause?').intent.kind).toBe('whereis');
		expect(parse('Wo ist mein Paket?').intent.kind).not.toBe('whereis');
	});
});

describe('P18: Schwerer Tag und Ankommen', () => {
	const kind = (text: string) => parse(text).intent;
	it('erkennt einen schweren Tag', () => {
		expect(kind('Ich habe einen schweren Tag')).toEqual({ kind: 'hardDay' });
		expect(kind('Heute war ein blöder Tag')).toEqual({ kind: 'hardDay' });
		expect(kind('Ich bin traurig')).toEqual({ kind: 'hardDay' });
		expect(kind('Mir geht es heute so schlecht')).toEqual({ kind: 'hardDay' });
	});

	it('erkennt das Ankommen', () => {
		expect(kind('Ich bin zu Hause')).toEqual({ kind: 'arrived' });
		expect(kind('Bin wieder da')).toEqual({ kind: 'arrived' });
		expect(kind('Ich bin daheim')).toEqual({ kind: 'arrived' });
	});
});

describe('P2: Abfragen per Sprache', () => {
	const kind = (text: string) =>
		parseUtterance(text, { ...ctx, meds: [{ name: 'Ibuprofen' }] }).intent;
	it('Stundenplan', () => {
		expect(kind('Was hat Emma morgen für Fächer?')).toEqual({
			kind: 'schedule',
			day: 1,
			memberId: 'emma'
		});
		expect(kind('Wann ist heute die Schule aus?')).toEqual({
			kind: 'schedule',
			day: 0,
			memberId: null
		});
		expect(kind('Wie viele Stunden hat Paul am Mittwoch?')).toEqual({
			kind: 'schedule',
			day: 2,
			memberId: 'paul'
		});
		expect(kind('Stell einen Timer auf 2 Stunden').kind).not.toBe('schedule');
	});
	it('Abfahrten', () => {
		expect(kind('Wann fährt der nächste Bus?')).toEqual({ kind: 'departures' });
		expect(kind('Wann kommt die Straßenbahn?')).toEqual({ kind: 'departures' });
	});
	it('Wer bringt, wer holt ab – und „ich kann nicht“', () => {
		expect(kind('Wer holt Emma heute ab?')).toEqual({
			kind: 'escort.query',
			day: 0,
			escort: 'pick',
			memberId: 'emma'
		});
		expect(kind('Wer bringt morgen Paul?')).toEqual({
			kind: 'escort.query',
			day: 1,
			escort: 'bring',
			memberId: 'paul'
		});
		expect(kind('Ich kann heute nicht abholen')).toEqual({
			kind: 'escort.cant',
			day: 0,
			escort: 'pick',
			memberId: null
		});
		expect(kind('Ich schaffe es morgen nicht, Paul zu bringen')).toEqual({
			kind: 'escort.cant',
			day: 1,
			escort: 'bring',
			memberId: 'paul'
		});
	});
	it('Fristen, Medizin, Verpasstes', () => {
		expect(kind('Welche Fristen sind offen?')).toEqual({ kind: 'deadlines' });
		expect(kind('Was ist diese Woche fällig?')).toEqual({ kind: 'deadlines' });
		expect(kind('Wann hatte Emma zuletzt Ibuprofen?')).toEqual({
			kind: 'dose.last',
			name: 'Ibuprofen',
			memberId: 'emma'
		});
		expect(kind('Wann hat Paul das letzte Mal Medizin bekommen?')).toEqual({
			kind: 'dose.last',
			name: null,
			memberId: 'paul'
		});
		expect(kind('Was hab ich verpasst?')).toEqual({ kind: 'missed' });
		expect(kind('Was gibt es Neues?')).toEqual({ kind: 'missed' });
	});
});

describe('P2: Aktionen per Sprache', () => {
	const c = {
		...ctx,
		members: [...ctx.members, { id: 'papa', name: 'Thomas', alias: 'Papa' }]
	};
	const kind = (text: string) => parseUtterance(text, c).intent;
	it('„Sag Papa …“ – der Inhalt ist kein Befehl', () => {
		expect(kind('Sag Papa, wir brauchen Milch')).toEqual({
			kind: 'tell',
			memberId: 'papa',
			text: 'Wir brauchen Milch'
		});
		expect(kind('Richte Oma Gisela aus, danke für den Kuchen')).toEqual({
			kind: 'tell',
			memberId: 'oma',
			text: 'Danke für den Kuchen'
		});
		expect(kind('Schick Mama eine Nachricht: ich bin bei Paul')).toEqual({
			kind: 'tell',
			memberId: 'mama',
			text: 'Ich bin bei Paul'
		});
		expect(kind('Sag Thomas Bescheid')).toEqual({ kind: 'tell', memberId: 'papa', text: '' });
		expect(kind('Sag das nochmal').kind).toBe('repeat');
	});
	it('Termin anlegen', () => {
		expect(kind('Trag Freitag um 15 Uhr Zahnarzt für Emma ein')).toEqual({
			kind: 'event.add',
			day: 4,
			time: '15:00',
			title: 'Zahnarzt',
			memberIds: ['emma']
		});
		expect(kind('Neuer Termin morgen um halb drei Elternabend')).toEqual({
			kind: 'event.add',
			day: 1,
			time: '14:30',
			title: 'Elternabend',
			memberIds: []
		});
		expect(kind('Termin eintragen: Samstag Kindergeburtstag bei Jonas')).toEqual({
			kind: 'event.add',
			day: 5,
			time: null,
			title: 'Kindergeburtstag bei Jonas',
			memberIds: []
		});
		expect(kind('Trag Milch auf die Einkaufsliste ein').kind).not.toBe('event.add');
	});
	it('Picnic und Wochenbriefing', () => {
		expect(kind('Füll den Picnic-Korb')).toEqual({ kind: 'picnic.fill' });
		expect(kind('Bestell bei Picnic')).toEqual({ kind: 'picnic.fill' });
		expect(kind('Was ist im Picnic-Korb?')).toEqual({ kind: 'picnic.cart' });
		expect(kind('Was liegt im Picnic Warenkorb')).toEqual({ kind: 'picnic.cart' });
		expect(kind('Wie viel fehlt bis zum Mindestbestellwert?')).toEqual({ kind: 'picnic.cart' });
		expect(kind('Was steht diese Woche an?')).toEqual({ kind: 'week.brief', next: false });
		expect(kind('Wochenbriefing')).toEqual({ kind: 'week.brief', next: false });
		expect(kind('Wie wird die nächste Woche?')).toEqual({ kind: 'week.brief', next: true });
		expect(kind('Was sollen wir diese Woche kochen?').kind).toBe('mealplan');
	});
	it('Haushaltsbuch', () => {
		expect(kind('Rewe 34,20')).toEqual({ kind: 'expense.add', store: 'Rewe', cents: 3420 });
		expect(kind('Hey Famhub, Rewe 34,20 Euro')).toEqual({
			kind: 'expense.add',
			store: 'Rewe',
			cents: 3420
		});
		expect(kind('Ich habe 12,99 bei dm ausgegeben')).toEqual({
			kind: 'expense.add',
			store: 'Dm',
			cents: 1299
		});
		expect(kind('Emma 34,20').kind).not.toBe('expense.add');
		expect(kind('Wie viel haben wir diesen Monat ausgegeben?')).toEqual({ kind: 'budget.query' });
		expect(kind('Wie steht das Budget?')).toEqual({ kind: 'budget.query' });
		expect(kind('Welche Rechnungen sind offen?')).toEqual({ kind: 'bills.open' });
		expect(kind('Die Stadtwerke-Rechnung ist bezahlt')).toEqual({
			kind: 'bill.paid',
			query: 'Stadtwerke'
		});
		expect(kind('Ich habe die Rechnung von der Kita überwiesen')).toEqual({
			kind: 'bill.paid',
			query: 'Kita'
		});
	});

	it('Reste, Angebrochenes und Grundvorrat', () => {
		expect(kind('Reste Bolognese')).toEqual({
			kind: 'stock.add',
			stock: 'leftover',
			name: 'Bolognese'
		});
		expect(kind('Hey Famhub, es ist noch Suppe übrig')).toEqual({
			kind: 'stock.add',
			stock: 'leftover',
			name: 'Suppe'
		});
		expect(kind('Die Sahne ist angebrochen')).toEqual({
			kind: 'stock.add',
			stock: 'opened',
			name: 'Sahne'
		});
		expect(kind('Ich habe die Milch aufgemacht')).toEqual({
			kind: 'stock.add',
			stock: 'opened',
			name: 'Milch'
		});
		expect(kind('Was ist noch übrig?')).toEqual({ kind: 'stock.query' });
		expect(kind('Welche Reste haben wir?')).toEqual({ kind: 'stock.query' });
		expect(kind('Mehl wird knapp')).toEqual({ kind: 'staple.level', name: 'Mehl', level: 'low' });
		expect(kind('Das Klopapier ist fast leer')).toEqual({
			kind: 'staple.level',
			name: 'Klopapier',
			level: 'low'
		});
		expect(kind('Wir haben noch 3 Rollen Klopapier')).toEqual({
			kind: 'staple.count',
			name: 'Klopapier',
			count: 3
		});
		// Bleibt, was es war
		expect(kind('Der Kaffee ist alle').kind).toBe('shopping.add');
		expect(kind('Noch 5 Minuten').kind).not.toBe('staple.count');
		expect(kind('Emma hat ihr Zimmer aufgeräumt').kind).not.toBe('stock.add');
	});
});

describe('Vorschläge per Sprache (P12)', () => {
	const kind = (text: string) => parse(text).intent;
	it('„Ich schlage vor …“ landet im Postfach, nicht als Befehl', () => {
		expect(kind('Ich schlage vor, dass wir am Sonntag in den Zoo gehen')).toEqual({
			kind: 'proposal',
			text: 'Wir am Sonntag in den Zoo gehen'
		});
		expect(kind('Ich hab eine Idee: Pizza am Freitag')).toEqual({
			kind: 'proposal',
			text: 'Pizza am Freitag'
		});
		expect(kind('Mein Vorschlag ist Milch auf die Einkaufsliste').kind).toBe('proposal');
	});
});

describe('Medienzeit per Sprache (P12)', () => {
	const kind = (text: string) => parse(text).intent;
	it('fragt das Konto ab', () => {
		expect(kind('Wie viel Medienzeit habe ich noch?')).toEqual({ kind: 'media.query' });
		expect(kind('Wie lange darf ich noch fernsehen?')).toEqual({ kind: 'media.query' });
		expect(kind('Wie viele Punkte habe ich?').kind).toBe('points');
	});
});

describe('Hausapotheke und Schule nach Krankheit (P20)', () => {
	const kind = (text: string, extra: Partial<VoiceContext> = {}) =>
		parseUtterance(text, { ...ctx, ...extra }).intent;
	it('fragt die Hausapotheke', () => {
		expect(kind('Haben wir noch Fiebersaft?')).toEqual({
			kind: 'cabinet.query',
			query: 'Fiebersaft'
		});
		expect(kind('Ist noch Nasenspray da?')).toEqual({ kind: 'cabinet.query', query: 'Nasenspray' });
		expect(kind('Haben wir noch Bepanthen?', { cabinet: [{ name: 'Bepanthen' }] })).toEqual({
			kind: 'cabinet.query',
			query: 'Bepanthen'
		});
		expect(kind('Was ist in der Hausapotheke abgelaufen?')).toEqual({
			kind: 'cabinet.query',
			query: ''
		});
		// Unbekanntes bleibt beim Einkauf oder Vorrat
		expect(kind('Haben wir noch Milch?').kind).not.toBe('cabinet.query');
	});
	it('fragt, ob ein Kind wieder hin darf', () => {
		expect(kind('Darf Emma wieder in die Schule?')).toEqual({
			kind: 'back.school',
			memberId: 'emma'
		});
		expect(kind('Kann Paul morgen wieder in die Kita?')).toEqual({
			kind: 'back.school',
			memberId: 'paul'
		});
		expect(kind('Darf ich wieder in die Schule?')).toEqual({ kind: 'back.school', memberId: null });
	});
});

describe('Haustiere per Sprache (P20c)', () => {
	const pets = [
		{ id: 'bello', name: 'Bello' },
		{ id: 'mimi', name: 'Mimi' }
	];
	const kind = (text: string, extra: Partial<VoiceContext> = { pets }) =>
		parseUtterance(text, { ...ctx, ...extra }).intent;
	it('hakt Füttern und Gassi ab', () => {
		expect(kind('Bello ist gefüttert')).toEqual({
			kind: 'pet.done',
			petId: 'bello',
			task: 'Füttern'
		});
		expect(kind('Ich habe Mimi gefüttert')).toEqual({
			kind: 'pet.done',
			petId: 'mimi',
			task: 'Füttern'
		});
		expect(kind('Ich war mit Bello Gassi')).toEqual({
			kind: 'pet.done',
			petId: 'bello',
			task: 'Gassi'
		});
		expect(kind('Mimis Katzenklo ist sauber')).toEqual({
			kind: 'pet.done',
			petId: 'mimi',
			task: 'Katzenklo'
		});
	});
	it('fragt, ob es schon jemand gemacht hat', () => {
		expect(kind('Hat jemand Bello gefüttert?')).toEqual({ kind: 'pet.query', petId: 'bello' });
		expect(kind('Wurde Mimi schon gefüttert')).toEqual({ kind: 'pet.query', petId: 'mimi' });
		expect(kind('War schon jemand mit Bello Gassi?')).toEqual({
			kind: 'pet.query',
			petId: 'bello'
		});
		expect(kind('Wurde der Hund schon gefüttert?')).toEqual({ kind: 'pet.query', petId: null });
	});
	it('ohne Tiere bleibt alles beim Alten', () => {
		expect(kind('Bello ist gefüttert', {}).kind).not.toBe('pet.done');
	});
});

describe('Schulakte und Termine vorbereiten (P21b)', () => {
	const kind = (text: string) => parseUtterance(text, ctx).intent;
	it('sammelt Fragen für einen Termin', () => {
		expect(kind('Frage für den Elternabend: Wann ist die Klassenfahrt?')).toEqual({
			kind: 'prep.ask',
			query: 'Elternabend',
			// Das Fragezeichen ergänzt addQuestion
			question: 'Wann ist die Klassenfahrt'
		});
		expect(kind('Notiere eine Frage für den Kinderarzt ob Emma wieder schwimmen darf')).toEqual({
			kind: 'prep.ask',
			query: 'Kinderarzt',
			question: 'ob Emma wieder schwimmen darf'
		});
		expect(kind('Frage zum nächsten Termin welche Hefte gebraucht werden')).toEqual({
			kind: 'prep.ask',
			query: 'Termin',
			question: 'welche Hefte gebraucht werden'
		});
	});
	it('liest die Fragen vor', () => {
		expect(kind('Lies die Fragen für den Elternabend vor')).toEqual({
			kind: 'prep.read',
			query: 'Elternabend'
		});
		expect(kind('Welche Fragen haben wir für den Kinderarzt?')).toEqual({
			kind: 'prep.read',
			query: 'Kinderarzt'
		});
	});
	it('schreibt in die Schulakte und liest sie', () => {
		expect(kind('Notiz für Emmas Schulakte: Klassenfahrt im Mai nach Hamburg')).toEqual({
			kind: 'school.note',
			memberId: 'emma',
			text: 'Klassenfahrt im Mai nach Hamburg'
		});
		expect(kind('Was steht in Pauls Schulakte?')).toEqual({
			kind: 'school.read',
			memberId: 'paul'
		});
	});
});

describe('Früher Schluss per Sprache (P21c)', () => {
	const kind = (text: string) => parseUtterance(text, ctx).intent;
	it('legt das Abholen um', () => {
		expect(kind('Emma hat heute um halb zwölf aus')).toEqual({
			kind: 'escort.early',
			day: 0,
			memberId: 'emma',
			time: '11:30'
		});
		expect(kind('Paul hat morgen schon um 12 Schluss')).toEqual({
			kind: 'escort.early',
			day: 1,
			memberId: 'paul',
			time: '12:00'
		});
		expect(kind('Bei Emma ist heute um 1 Schluss')).toMatchObject({ time: '13:00' });
		const p = parseUtterance('Ich bin Paul. Emma hat morgen um 12 aus', ctx);
		expect(p.intent).toMatchObject({ memberId: 'emma' });
		expect(p.speakerId).toBe('paul');
		expect(parseUtterance('Emma hat heute um 12 aus', ctx).speakerId).toBeNull();
	});
	it('verwechselt das nicht mit Geräten', () => {
		expect(kind('Paul macht um 8 das Licht aus').kind).not.toBe('escort.early');
	});
});

describe('Kurse per Sprache (P21c)', () => {
	it('fragt nach Kursen', () => {
		expect(parseUtterance('Welche Kurse hat Paul?', ctx).intent).toEqual({
			kind: 'course.query',
			memberId: 'paul'
		});
		expect(parseUtterance('Wann ist Training', ctx).intent).toEqual({
			kind: 'course.query',
			memberId: null
		});
	});
});

describe('Übe-Modus und Kleidergrößen per Sprache (P21c)', () => {
	const intent = (t: string) => parseUtterance(t, ctx).intent;
	it('startet, beendet und fragt das Üben', () => {
		expect(intent('Ich übe jetzt Klavier')).toEqual({ kind: 'practice.start', memberId: null });
		expect(intent('Paul übt jetzt Geige')).toEqual({ kind: 'practice.start', memberId: 'paul' });
		expect(intent('Ich bin Emma, ich übe jetzt')).toEqual({
			kind: 'practice.start',
			memberId: 'emma'
		});
		expect(intent('Fertig mit Üben')).toEqual({ kind: 'practice.stop' });
		expect(intent('Wie viel hat Paul diese Woche geübt?')).toEqual({
			kind: 'practice.query',
			memberId: 'paul'
		});
	});
	it('trägt Größen ein und liest sie vor', () => {
		expect(intent('Paul hat jetzt Schuhgröße 32')).toEqual({
			kind: 'size.set',
			memberId: 'paul',
			size: 'shoes',
			value: '32'
		});
		expect(intent('Emma trägt jetzt Größe 134/140')).toEqual({
			kind: 'size.set',
			memberId: 'emma',
			size: 'clothes',
			value: '134/140'
		});
		expect(intent('Welche Schuhgröße hat Paul?')).toEqual({
			kind: 'size.query',
			memberId: 'paul',
			size: 'shoes'
		});
		expect(intent('Welche Größen hat Emma?')).toEqual({
			kind: 'size.query',
			memberId: 'emma',
			size: null
		});
		expect(intent('Hose auf die Einkaufsliste').kind).not.toMatch(/^size/);
	});
});

describe('Mehrere Timer per Sprache (P10)', () => {
	const intent = (t: string) => parseUtterance(t, ctx).intent;
	it('fragt die Restzeit und stoppt', () => {
		expect(intent('Wie lange noch Kuchen?')).toEqual({ kind: 'timer.query', label: 'Kuchen' });
		expect(intent('Wie lange läuft der Timer noch?')).toEqual({
			kind: 'timer.query',
			label: null
		});
		expect(intent('Wie lange braucht der Nudel-Timer noch?')).toEqual({
			kind: 'timer.query',
			label: 'Nudel'
		});
		expect(intent('Stopp den Kuchen-Timer')).toEqual({ kind: 'timer.stop', label: 'Kuchen' });
		expect(intent('Timer aus')).toEqual({ kind: 'timer.stop', label: null });
		expect(intent('Wie lange laufen die Timer noch?')).toEqual({
			kind: 'timer.query',
			label: null
		});
		expect(intent('Zwei Stunden Schmorbraten')).toEqual({
			kind: 'timer',
			seconds: 7200,
			label: 'Schmorbraten'
		});
		expect(intent('Wie lange noch bis Weihnachten?').kind).not.toBe('timer.query');
		expect(intent('Mach das Licht aus').kind).not.toBe('timer.stop');
	});
});

describe('Kochassistent per Sprache (P10)', () => {
	const intent = (t: string) => parseUtterance(t, ctx).intent;
	it('blättert, fragt Mengen und gibt frei', () => {
		expect(intent('Weiter')).toEqual({ kind: 'cook.step', delta: 1 });
		expect(intent('Nächster Schritt')).toEqual({ kind: 'cook.step', delta: 1 });
		expect(intent('Okay, weiter.')).toEqual({ kind: 'cook.step', delta: 1 });
		expect(intent('Einen Schritt zurück')).toEqual({ kind: 'cook.step', delta: -1 });
		// „Zurück“ allein ist Rückgängig – beim Kochen macht der Server daraus den Schritt zurück
		expect(intent('Zurück')).toEqual({ kind: 'undo' });
		expect(intent('Lies den Schritt nochmal')).toEqual({ kind: 'cook.step', delta: 0 });
		expect(intent('Wie viel Mehl?')).toEqual({ kind: 'cook.amount', item: 'Mehl' });
		expect(intent('Wie viele Eier brauche ich?')).toEqual({ kind: 'cook.amount', item: 'Eier' });
		expect(intent('Ich bin Mama, ich helfe')).toEqual({ kind: 'cook.approve' });
		expect(intent('Kochen beenden')).toEqual({ kind: 'cook.end' });
		expect(intent('Wie viel Uhr ist es?').kind).not.toBe('cook.amount');
		expect(intent('Zurück zur Startseite').kind).not.toBe('cook.step');
	});
});

describe('Essen bewerten per Sprache (P10)', () => {
	const intent = (t: string) => parseUtterance(t, ctx).intent;
	it('lecker und nicht lecker', () => {
		expect(intent('Das war lecker!')).toEqual({ kind: 'meal.rate', rating: 1 });
		expect(intent('Mmh, das war echt lecker')).toEqual({ kind: 'meal.rate', rating: 1 });
		expect(intent('Hat super geschmeckt')).toEqual({ kind: 'meal.rate', rating: 1 });
		expect(intent('Ich bin Ben, das war lecker')).toEqual({ kind: 'meal.rate', rating: 1 });
		expect(intent('Das hat mir nicht geschmeckt')).toEqual({ kind: 'meal.rate', rating: -1 });
		expect(intent('Das war nicht so lecker')).toEqual({ kind: 'meal.rate', rating: -1 });
		expect(intent('Was gibt es heute zu essen?').kind).not.toBe('meal.rate');
	});
});

describe('Fest-Planer per Sprache (P11)', () => {
	const intent = (t: string) => parseUtterance(t, ctx).intent;
	it('fragt nach Gästen', () => {
		expect(intent('Wer kommt zum Geburtstag?')).toEqual({ kind: 'party.query' });
		expect(intent('Wer hat für die Party zugesagt?')).toEqual({ kind: 'party.query' });
		expect(intent('Wann hat Ben Geburtstag?').kind).not.toBe('party.query');
		expect(intent('Sing ein Ständchen')).toEqual({ kind: 'birthday.scene' });
		expect(intent('Sing das Lied zum Geburtstag')).toEqual({ kind: 'birthday.scene' });
		expect(intent('Wer hat heute Geburtstag?')).toEqual({ kind: 'birthday.scene' });
		expect(intent('Zeig die Geburtstagsseite')).toEqual({ kind: 'birthday.scene' });
		expect(intent('Wann hat Ben Geburtstag?').kind).not.toBe('birthday.scene');
		expect(intent('Welche Gutscheine haben wir?')).toEqual({ kind: 'voucher.query' });
		expect(intent('Frag mich das Einmaleins')).toEqual({
			kind: 'drill.start',
			mode: 'times',
			memberId: null
		});
		expect(intent('Ich will Diktat üben')).toMatchObject({ kind: 'drill.start', mode: 'diktat' });
		expect(intent('Lernwörter abfragen')).toMatchObject({ kind: 'drill.start', mode: 'words' });
		expect(intent('Einmaleins beenden')).toEqual({ kind: 'drill.end' });
		expect(intent('Abfrage beenden')).toEqual({ kind: 'drill.end' });
		expect(intent('56')).toEqual({ kind: 'drill.answer', value: 56 });
		expect(intent('Die Antwort ist sechsundfünfzig')).toEqual({ kind: 'drill.answer', value: 56 });
		expect(intent('Weiß ich nicht')).toEqual({ kind: 'drill.answer', value: null });
		expect(intent('Keine Ahnung')).toEqual({ kind: 'drill.answer', value: null });
		expect(intent('Verdecken')).toEqual({ kind: 'drill.hide', hidden: true });
		expect(intent('Aufdecken')).toEqual({ kind: 'drill.hide', hidden: false });
		expect(intent('Richtig')).toEqual({ kind: 'drill.self', ok: true });
		expect(intent('Hatte ich richtig')).toEqual({ kind: 'drill.self', ok: true });
		expect(intent('Hatte ich falsch')).toEqual({ kind: 'drill.self', ok: false });
		expect(intent('Falsch')).toEqual({ kind: 'undo' });
		expect(intent('Noch nicht')).toEqual({ kind: 'drill.self', ok: false });
		expect(intent('Erklär mir, wie schriftliches Teilen geht')).toEqual({
			kind: 'homework',
			question: 'Erklär mir, wie schriftliches Teilen geht'
		});
		expect(intent('Kannst du mir bei der Matheaufgabe helfen?')).toMatchObject({
			kind: 'homework'
		});
		expect(intent('Ich übe jetzt Klavier').kind).toBe('practice.start');
		expect(intent('Haben wir noch einen Gutschein?')).toEqual({ kind: 'voucher.query' });
		expect(intent('Was habe ich auf?')).toEqual({ kind: 'schoolwork.query', memberId: null });
		expect(intent('Hör mir zu')).toEqual({ kind: 'reading.start' });
		expect(intent('Was stand im Elternbrief zum Sportfest?')).toEqual({
			kind: 'letter.search',
			query: 'Sportfest'
		});
		expect(intent('Was steht in dem Brief über die Klassenfahrt')).toEqual({
			kind: 'letter.search',
			query: 'Klassenfahrt'
		});
		expect(intent('Suche in den Elternbriefen nach Läusen')).toEqual({
			kind: 'letter.search',
			query: 'Läusen'
		});
		expect(intent('Was stand im letzten Elternbrief?')).toEqual({
			kind: 'letter.search',
			query: ''
		});
		expect(intent('Ich hab einen Elternbrief')).toEqual({ kind: 'letter.scan' });
		expect(intent('Hier ist ein Zettel von der Schule')).toEqual({ kind: 'letter.scan' });
		expect(intent('Elternbrief scannen')).toEqual({ kind: 'letter.scan' });
		expect(intent('Ich will dir was vorlesen')).toEqual({ kind: 'reading.start' });
		expect(intent('Darf ich dir vorlesen?')).toEqual({ kind: 'reading.start' });
		expect(intent('Lesen üben')).toEqual({ kind: 'reading.start' });
		expect(intent('Lies mir eine Geschichte vor').kind).not.toBe('reading.start');
		expect(intent('Was hat Emma auf?')).toEqual({ kind: 'schoolwork.query', memberId: 'emma' });
		expect(intent('Welche Hausaufgaben hat Paul noch?')).toEqual({
			kind: 'schoolwork.query',
			memberId: 'paul'
		});
		expect(intent('Was habe ich auf dem Einkaufszettel?').kind).not.toBe('schoolwork.query');
		expect(intent('Wann ist die nächste Klassenarbeit?')).toEqual({
			kind: 'exam.query',
			memberId: null
		});
		expect(intent('Wann schreibt Emma die Mathearbeit?')).toEqual({
			kind: 'exam.query',
			memberId: 'emma'
		});
		expect(intent('Was steht heute im Lernplan?')).toEqual({ kind: 'exam.query', memberId: null });
		expect(intent('Wann muss Mama zur Arbeit?').kind).not.toBe('exam.query');
		expect(intent('Mathe-Hausaufgabe fertig')).toEqual({
			kind: 'schoolwork.done',
			subject: 'Mathe',
			memberId: null
		});
		expect(intent('Ich habe die Hausaufgaben in Deutsch erledigt')).toEqual({
			kind: 'schoolwork.done',
			subject: 'Deutsch',
			memberId: null
		});
		expect(intent('Kannst du mir bei der Matheaufgabe helfen?').kind).toBe('homework');
		expect(intent('Was müssen wir für den Ausflug einpacken?')).toEqual({ kind: 'outing.pack' });
		expect(intent('Zeig die Packliste')).toEqual({ kind: 'outing.pack' });
		expect(intent('Wie wird das Wetter beim Ausflug?')).toEqual({ kind: 'outing.pack' });
	});
});
