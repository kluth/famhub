import { describe, expect, it } from 'vitest';
import {
	validOn,
	badWeather,
	campLeave,
	eventPackItems,
	announcement,
	freeReason,
	inWindow,
	isTime,
	joinList,
	leavePlan,
	matchesKeyword,
	minutesOf,
	manualLeave,
	morningWindow,
	packList,
	remainingLabel,
	spokenTime,
	timeDisc,
	timeOf,
	weatherItems,
	type PackRuleLike
} from './morning.js';

// 2026-12-16 ist ein Mittwoch
const WED = '2026-12-16';
const PLAN = ['07:35', '07:35', '07:35', '07:35', '07:20', '', ''];

describe('Uhrzeiten', () => {
	it('prüft und rechnet', () => {
		expect(isTime('07:35')).toBe(true);
		expect(isTime('7:35')).toBe(false);
		expect(isTime('24:00')).toBe(false);
		expect(minutesOf('07:35')).toBe(455);
		expect(timeOf(455)).toBe('07:35');
		expect(timeOf(-10)).toBe('00:00');
		expect(timeOf(24 * 60 + 5)).toBe('23:59');
		expect(spokenTime('07:35')).toBe('7 Uhr 35');
		expect(spokenTime('08:00')).toBe('8 Uhr');
	});
});

describe('Feiertage und freie Tage', () => {
	it('frei an Feiertagen und bei ganztägigen Ferien-Terminen', () => {
		expect(freeReason('2026-12-25', [])).toBe('1. Weihnachtstag');
		// Landesweite Feiertage nur mit Bundesland
		expect(freeReason('2026-11-01', [])).toBe(null);
		expect(freeReason('2027-11-01', [], { state: 'DE-NW' })).toBe('Allerheiligen');
		// Eingetragener Ausfall geht vor
		expect(freeReason('2026-12-25', [], { absent: '🤒 krank' })).toBe('🤒 krank');
		expect(freeReason('2026-11-02', [], { absent: null })).toBe(null);
		// Schulferien
		const school = [{ name: 'Weihnachtsferien', start: '2026-12-23', end: '2027-01-06' }];
		expect(freeReason('2026-12-22', [], { school })).toBe(null);
		expect(freeReason('2026-12-23', [], { school })).toBe('Weihnachtsferien');
		expect(freeReason('2027-01-06', [], { school, state: 'DE-BY' })).toBe('Heilige Drei Könige');
		expect(freeReason('2027-01-07', [], { school })).toBe(null);
		expect(leavePlan('2026-12-23', PLAN, 15, [], { school }).free).toBe('Weihnachtsferien');
		expect(freeReason(WED, [{ title: 'Weihnachtsferien', allDay: true, start: null }])).toBe(
			'Weihnachtsferien'
		);
		expect(freeReason(WED, [{ title: 'Kita Schließtag', allDay: true, start: null }])).toBe(
			'Kita Schließtag'
		);
		expect(freeReason(WED, [{ title: 'Lina krank', allDay: true, start: null }])).toBe(
			'Lina krank'
		);
		// Nur ganztägige Termine zählen, und nicht jedes Wort
		expect(freeReason(WED, [{ title: 'Ferien planen', allDay: false, start: '18:00' }])).toBe(null);
		expect(freeReason(WED, [{ title: 'Freibad', allDay: true, start: null }])).toBe(null);
		expect(freeReason(WED, [])).toBe(null);
		expect(freeReason(WED, [{ title: 'Familienurlaub', allDay: true, start: null }])).toBe(
			'Familienurlaub'
		);
		expect(freeReason(WED, [{ title: 'Urlaubsplanung', allDay: true, start: null }])).toBe(null);
	});
});

describe('Losgehzeit', () => {
	it('nimmt die feste Zeit des Wochentags', () => {
		expect(leavePlan(WED, PLAN, 15, [])).toEqual({
			leaveAt: '07:35',
			source: 'plan',
			eventTitle: null,
			free: null
		});
		expect(leavePlan('2026-12-18', PLAN, 15, []).leaveAt).toBe('07:20');
		expect(leavePlan('2026-12-19', PLAN, 15, []).leaveAt).toBe(null);
	});

	it('ein früher Termin gewinnt, ein später nicht', () => {
		const early = leavePlan(WED, PLAN, 15, [{ title: 'Zahnarzt', allDay: false, start: '07:30' }]);
		expect(early).toEqual({
			leaveAt: '07:15',
			source: 'event',
			eventTitle: 'Zahnarzt',
			free: null
		});
		expect(
			leavePlan(WED, PLAN, 15, [{ title: 'Klavier', allDay: false, start: '16:00' }]).leaveAt
		).toBe('07:35');
		// Vormittags-Termine zählen auch ohne feste Zeit (Samstag)
		expect(
			leavePlan('2026-12-19', PLAN, 20, [{ title: 'Turnier', allDay: false, start: '09:00' }])
		).toMatchObject({ leaveAt: '08:40', source: 'event' });
		expect(
			leavePlan('2026-12-19', PLAN, 20, [{ title: 'Kino', allDay: false, start: '12:00' }]).leaveAt
		).toBe(null);
	});

	it('ignoriert ganztägige, kaputte und gleich frühe Termine', () => {
		const plan = (start: string | null, allDay = false) =>
			leavePlan(WED, PLAN, 15, [{ title: 'X', allDay, start }]);
		expect(plan('07:00', true).source).toBe('plan');
		expect(plan(null).source).toBe('plan');
		expect(plan('7 Uhr').source).toBe('plan');
		// 07:50 minus 15 Minuten = 07:35, also genauso früh wie geplant
		expect(plan('07:50').source).toBe('plan');
		expect(plan('07:49').source).toBe('event');
	});

	it('frei schlägt alles', () => {
		expect(
			leavePlan(WED, PLAN, 15, [
				{ title: 'Herbstferien', allDay: true, start: null },
				{ title: 'Zahnarzt', allDay: false, start: '07:30' }
			])
		).toEqual({ leaveAt: null, source: null, eventTitle: null, free: 'Herbstferien' });
	});
});

describe('Wetter-Tipps', () => {
	const day = { code: 3, tempMax: 12, tempMin: 6, precipitationProbability: 10 };
	it('Regen, Kälte, Sonne', () => {
		expect(weatherItems(null)).toEqual([]);
		expect(weatherItems(day)).toEqual([]);
		expect(weatherItems({ ...day, precipitationProbability: 60 }).map((i) => i.key)).toEqual([
			'weather:rain'
		]);
		expect(weatherItems({ ...day, code: 63, precipitationProbability: null })[0].item).toBe(
			'Regenjacke'
		);
		const cold = weatherItems({ ...day, tempMin: 1 });
		expect(cold).toEqual([
			{ key: 'weather:cold', icon: '🧤', item: 'Mütze und Handschuhe', why: 'Nur 1 Grad' }
		]);
		expect(weatherItems({ ...day, code: 73 })).toEqual([
			{ key: 'weather:cold', icon: '🧤', item: 'Mütze und Handschuhe', why: 'Es schneit' }
		]);
		expect(weatherItems({ ...day, tempMax: 27 })[0]).toMatchObject({
			key: 'weather:sun',
			why: 'Bis 27 Grad'
		});
		// Grenzen: genau 50 % Regen, 3 Grad und 25 Grad zählen
		expect(weatherItems({ ...day, precipitationProbability: 50 })).toEqual([
			{ key: 'weather:rain', icon: '🧥', item: 'Regenjacke', why: 'Es regnet heute' }
		]);
		expect(weatherItems({ ...day, precipitationProbability: 49 })).toEqual([]);
		expect(weatherItems({ ...day, tempMin: 3 })[0].key).toBe('weather:cold');
		expect(weatherItems({ ...day, tempMin: 3.2 })).toEqual([]);
		expect(weatherItems({ ...day, tempMax: 25 })).toEqual([
			{ key: 'weather:sun', icon: '🧢', item: 'Sonnencreme und Kappe', why: 'Bis 25 Grad' }
		]);
		expect(weatherItems({ ...day, tempMax: 24.9 })).toEqual([]);
		// Kühl, aber hoher UV-Index: trotzdem Sonnencreme
		expect(weatherItems({ ...day, uvIndex: 6 })).toEqual([
			{ key: 'weather:sun', icon: '🧢', item: 'Sonnencreme und Kappe', why: 'UV-Index 6' }
		]);
		expect(weatherItems({ ...day, uvIndex: 5 })).toEqual([]);
		// Heiß, aber Gewitter: keine Sonnencreme
		expect(weatherItems({ ...day, code: 95, tempMax: 30 }).map((i) => i.key)).toEqual([
			'weather:rain'
		]);
	});
});

describe('Mitbringliste', () => {
	const rules: PackRuleLike[] = [
		{ id: 'r1', memberId: 'lina', weekdays: [3], keyword: null, item: 'Turnbeutel', icon: '🎒' },
		{ id: 'r2', memberId: null, weekdays: [], keyword: 'Schwimm', item: 'Badesachen', icon: '🩱' },
		{ id: 'r3', memberId: 'tom', weekdays: [3], keyword: null, item: 'Flöte', icon: '🪈' },
		{ id: 'r4', memberId: null, weekdays: [1], keyword: 'Ausflug', item: 'Brotdose', icon: '🥪' },
		{ id: 'r5', memberId: 'lina', weekdays: [3], keyword: null, item: 'turnbeutel', icon: '🎒' }
	];

	it('Stichwörter passen auf Wortanfänge', () => {
		expect(matchesKeyword('Schwimmkurs', 'schwimm')).toBe(true);
		expect(matchesKeyword('Lina: Schwimmen', 'Schwimmen')).toBe(true);
		expect(matchesKeyword('Kinderschwimmen', 'schwimmen')).toBe(true);
		expect(matchesKeyword('Kinderschwimmen', 'schwi')).toBe(false);
		expect(matchesKeyword('Elternabend', 'Ausflug')).toBe(false);
		expect(matchesKeyword('Ausflug', '')).toBe(false);
		// Mehrere Wörter: alle müssen vorkommen
		expect(matchesKeyword('Ausflug in den Zoo', 'Ausflug Zoo')).toBe(true);
		expect(matchesKeyword('Ausflug ins Museum', 'Ausflug Zoo')).toBe(false);
		expect(matchesKeyword('Schulschwimmen', 'Schwimmen')).toBe(true);
		expect(matchesKeyword('Schwimmhalle', 'halle')).toBe(false);
		expect(matchesKeyword('Turnhalle', 'Turnha')).toBe(true);
		expect(matchesKeyword('Kinderturnhalle', 'turnha')).toBe(true);
		expect(matchesKeyword('Kinderturnhalle', 'turnh')).toBe(false);
	});

	it('Wochentag, Stichwort, Person, Wetter – ohne Doppelte', () => {
		const list = packList(
			WED,
			'lina',
			rules,
			[{ title: 'Schwimmkurs', allDay: false, start: '15:00' }],
			{ code: 61, tempMax: 8, tempMin: 2, precipitationProbability: 80 }
		);
		expect(list.map((i) => i.item)).toEqual([
			'Turnbeutel',
			'Badesachen',
			'Regenjacke',
			'Mütze und Handschuhe'
		]);
		expect(list[0].why).toBe('Wie jeden Mittwoch');
		expect(list[1].why).toBe('Schwimmkurs');
		// Stichwort-Regel nur montags
		expect(
			packList(WED, 'tom', rules, [{ title: 'Ausflug', allDay: true, start: null }], null).map(
				(i) => i.item
			)
		).toEqual(['Flöte']);
		expect(
			packList(
				'2026-12-14',
				'tom',
				rules,
				[{ title: 'Ausflug Zoo', allDay: true, start: null }],
				null
			).map((i) => i.item)
		).toEqual(['Brotdose']);
	});

	it('Für einen Tag notierte Sachen stehen vorn', () => {
		const dated = [
			{ id: 'x', memberId: 'lina', day: WED, item: '5 € Ausflug', icon: '💶' },
			{ id: 'y', memberId: null, day: WED, item: 'Laterne', icon: '🏮' },
			{ id: 'z', memberId: 'tom', day: WED, item: 'Bastelschere', icon: '✂️' },
			{ id: 'w', memberId: 'lina', day: '2026-12-17', item: 'Gestern', icon: '🎒' },
			// Doppelt zur Regel: nur einmal
			{ id: 'v', memberId: 'lina', day: WED, item: 'turnbeutel', icon: '👟' }
		];
		const list = packList(WED, 'lina', rules, [], null, dated);
		expect(list.map((i) => i.item)).toEqual(['5 € Ausflug', 'Laterne', 'turnbeutel']);
		expect(list[0]).toMatchObject({ key: 'item:x', why: 'Für heute notiert', icon: '💶' });
	});
});

describe('Morgenroutine von Hand starten', () => {
	it('los um die gewünschte Zeit, sonst jetzt plus Vorlauf', () => {
		expect(manualLeave('15:00', 45)).toBe('15:45');
		expect(manualLeave('15:00', 45, '16:10')).toBe('16:10');
		// Vorbei oder Unsinn: Vorlauf
		expect(manualLeave('15:00', 45, '14:00')).toBe('15:45');
		expect(manualLeave('15:00', 45, '15:00')).toBe('15:45');
		expect(manualLeave('15:00', 45, '25:00')).toBe('15:45');
		expect(manualLeave('15:00', 0)).toBe('15:05');
		// Nicht über Mitternacht
		expect(manualLeave('23:50', 45)).toBe('23:59');
		// Das Fenster beginnt jetzt
		expect(inWindow(morningWindow([manualLeave('15:00', 45)], 45), '15:00')).toBe(true);
	});
});

describe('Zeitfenster und Zeit-Scheibe', () => {
	it('Fenster vom ersten bis nach dem letzten Losgehen', () => {
		expect(morningWindow([null, null], 90)).toBe(null);
		const w = morningWindow(['08:15', null, '07:35'], 90);
		expect(w).toEqual({ from: '06:05', until: '08:25' });
		expect(inWindow(w, '06:04')).toBe(false);
		expect(inWindow(w, '06:05')).toBe(true);
		expect(inWindow(w, '08:25')).toBe(true);
		expect(inWindow(w, '08:26')).toBe(false);
		expect(inWindow(null, '07:00')).toBe(false);
	});

	it('Scheibe und Text', () => {
		expect(timeDisc(90 * 60_000)).toEqual({ fraction: 1, minutes: 90, tone: 'ok' });
		expect(timeDisc(30 * 60_000)).toEqual({ fraction: 0.5, minutes: 30, tone: 'ok' });
		expect(timeDisc(15 * 60_000).tone).toBe('soon');
		expect(timeDisc(16 * 60_000).tone).toBe('ok');
		expect(timeDisc(5 * 60_000).tone).toBe('now');
		expect(timeDisc(6 * 60_000).tone).toBe('soon');
		expect(timeDisc(-5000)).toEqual({ fraction: 0, minutes: 0, tone: 'now' });
		expect(timeDisc(61_000).minutes).toBe(2);
		expect(remainingLabel(0)).toBe('Los geht’s!');
		expect(remainingLabel(1)).toBe('noch 1 Minute');
		expect(remainingLabel(12)).toBe('noch 12 Minuten');
		expect(remainingLabel(60)).toBe('noch 1 Stunde');
		expect(remainingLabel(125)).toBe('noch 2 Stunden 5 Min.');
	});
});

describe('Ansage', () => {
	it('fasst den Morgen zusammen', () => {
		expect(joinList([])).toBe('');
		expect(joinList(['A', 'B'])).toBe('A und B');
		expect(joinList(['A'])).toBe('A');
		expect(joinList(['A', 'B', 'C'])).toBe('A, B und C');
		const text = announcement(
			WED,
			[
				{
					name: 'Lina',
					leaveAt: '07:35',
					eventTitle: null,
					free: null,
					pack: [
						{ key: 'a', icon: '🎒', item: 'Turnbeutel', why: '' },
						{ key: 'b', icon: '🧥', item: 'Regenjacke', why: '' }
					]
				},
				{ name: 'Tom', leaveAt: '07:15', eventTitle: 'Zahnarzt', free: null, pack: [] },
				{ name: 'Mia', leaveAt: null, eventTitle: null, free: 'Kita zu', pack: [] },
				{ name: 'Paul', leaveAt: null, eventTitle: null, free: null, pack: [] }
			],
			{ temperature: 3.6, label: 'Leichter Regen' }
		);
		expect(text).toBe(
			'Guten Morgen! Heute ist Mittwoch. Draußen sind es 4 Grad – Leichter Regen. ' +
				'Lina, los geht es um 7 Uhr 35. Denk an Turnbeutel und Regenjacke. ' +
				'Tom, los geht es um 7 Uhr 15, wegen Zahnarzt. ' +
				'Mia, du hast heute frei.'
		);
		expect(announcement(WED, [], null)).toBe('Guten Morgen! Heute ist Mittwoch.');
	});
});

describe('Stundenplan und Wetter (P8)', () => {
	const lessons = (start: string | null) => ({ start, regularStart: '08:00' });
	it('später Schulbeginn verschiebt das Losgehen', () => {
		expect(leavePlan(WED, PLAN, 15, [], { lessons: lessons('09:45') })).toEqual({
			leaveAt: '09:20',
			source: 'school',
			eventTitle: 'Schulbeginn um 09:45',
			free: null
		});
		expect(leavePlan(WED, PLAN, 15, [], { lessons: lessons('08:00') }).source).toBe('plan');
		expect(leavePlan(WED, PLAN, 15, [], { lessons: lessons(null) })).toMatchObject({
			leaveAt: null,
			free: 'Alle Stunden fallen aus'
		});
	});
	it('bei schlechtem Wetter früher los', () => {
		expect(leavePlan(WED, PLAN, 15, [], { weatherBuffer: 10 })).toMatchObject({
			leaveAt: '07:25',
			buffer: 10
		});
		expect(badWeather({ code: 3, tempMax: 8, tempMin: 2, precipitationProbability: 10 })).toBe(
			false
		);
		expect(badWeather({ code: 3, tempMax: 4, tempMin: -1, precipitationProbability: 0 })).toBe(
			true
		);
		expect(badWeather({ code: 61, tempMax: 9, tempMin: 5, precipitationProbability: 80 })).toBe(
			true
		);
		expect(badWeather(null)).toBe(false);
	});
	it('Mitbringliste nach Fächern, die stattfinden', () => {
		const rules: PackRuleLike[] = [
			{ id: 's', memberId: null, weekdays: [], keyword: 'Sport', item: 'Turnbeutel', icon: '👟' }
		];
		expect(packList(WED, 'lina', rules, [], null, [], ['SP Sport'])).toEqual([
			{ key: 's', icon: '👟', item: 'Turnbeutel', why: 'SP Sport' }
		]);
		// Sport fällt aus: das Fach steht nicht in der Liste
		expect(packList(WED, 'lina', rules, [], null, [], ['D Deutsch'])).toEqual([]);
	});
});

describe('Mitbringsel zur Termin-Erinnerung', () => {
	const rules: PackRuleLike[] = [
		{ id: 'a', memberId: null, weekdays: [], keyword: 'Schwimm', item: 'Badesachen', icon: '🩱' },
		{ id: 'b', memberId: 'papa', weekdays: [], keyword: 'Tennis', item: 'Schläger', icon: '🎾' },
		{ id: 'c', memberId: null, weekdays: [3], keyword: null, item: 'Turnbeutel', icon: '👟' }
	];
	it('passt Stichwort und Person', () => {
		expect(eventPackItems('Schwimmkurs', ['lina'], rules)).toEqual([
			{ icon: '🩱', item: 'Badesachen' }
		]);
		expect(eventPackItems('Tennis mit Jan', ['papa'], rules)).toEqual([
			{ icon: '🎾', item: 'Schläger' }
		]);
		expect(eventPackItems('Tennis mit Jan', ['lina'], rules)).toEqual([]);
		// Termin ohne Person: Regeln gelten für alle
		expect(eventPackItems('Tennis', [], rules)).toHaveLength(1);
		expect(eventPackItems('Elternabend', [], rules)).toEqual([]);
	});
});

describe('Gültig ab/bis (P15)', () => {
	const rule = {
		id: 'r',
		memberId: null,
		weekdays: [2],
		keyword: null,
		item: 'Badesachen',
		icon: '🩱',
		validFrom: '2027-08-16',
		validUntil: '2028-07-01'
	};
	it('gilt nur im Zeitraum', () => {
		expect(validOn(rule, '2027-08-10')).toBe(false);
		expect(validOn(rule, '2027-08-17')).toBe(true);
		expect(validOn({}, '2027-08-10')).toBe(true);
		// Dienstag vor und nach dem Wechsel
		expect(packList('2027-08-10', 'k', [rule], [], null)).toEqual([]);
		expect(packList('2027-08-17', 'k', [rule], [], null).map((p) => p.item)).toEqual([
			'Badesachen'
		]);
		expect(
			eventPackItems('Schwimmen', [], [{ ...rule, keyword: 'Schwimmen' }], '2027-08-10')
		).toEqual([]);
	});
});

describe('Ferienprogramm am Morgen (P21c)', () => {
	it('rechnet die Losgehzeit aus der Hinbringzeit', () => {
		expect(campLeave('08:30', 15, 0)).toBe('08:15');
		expect(campLeave('08:30', 15, 10)).toBe('08:05');
		expect(campLeave('00:10', 30, 0)).toBe('00:00');
	});
});
