import { describe, expect, it } from 'vitest';
import {
	deadlinesAnswer,
	departuresAnswer,
	escortAnswer,
	lastDoseAnswer,
	missedAnswer,
	scheduleAnswer,
	weekBrief
} from './answers';

describe('Abfragen per Sprache (P2)', () => {
	it('Bringen und Abholen', () => {
		const lines = [
			{ child: 'Lina', kind: 'bring' as const, who: 'Papa', time: '07:45', status: 'planned' },
			{ child: 'Lina', kind: 'pick' as const, who: 'Mama', time: '15:00', status: 'planned' },
			{ child: 'Ben', kind: 'pick' as const, who: null, time: '16:30', status: 'open' }
		];
		expect(escortAnswer(lines, 'heute', 'pick', 'Lina')).toBe('Heute holt Mama Lina um 15 Uhr ab.');
		expect(escortAnswer(lines, 'morgen', 'bring', null)).toBe(
			'Morgen bringt Papa Lina um 7 Uhr 45.'
		);
		expect(escortAnswer(lines, 'heute', 'pick', 'Ben')).toBe(
			'Ben abholen um 16 Uhr 30: noch offen – wer kann?'
		);
		expect(
			escortAnswer(
				[{ child: 'Ben', kind: 'bring', who: 'Papa', time: '08:00', status: 'off' }],
				'heute',
				null,
				null
			)
		).toBe('Ben muss heute nicht gebracht werden.');
		expect(escortAnswer([], 'am Montag', null, 'Lina')).toBe(
			'Am Montag ist für Lina fürs Bringen und Abholen nichts eingetragen.'
		);
	});

	it('Stundenplan', () => {
		const lessons = [
			{ start: '08:00', end: '08:45', subject: 'M', subjectLong: 'Mathe', status: 'normal' },
			{ start: '08:50', end: '09:35', subject: 'D', subjectLong: null, status: 'normal' },
			{ start: '09:55', end: '10:40', subject: 'Sp', subjectLong: 'Sport', status: 'cancelled' }
		];
		expect(scheduleAnswer('Lina', 'morgen', lessons)).toBe(
			'Lina hat morgen 2 Stunden: Mathe und D. Schluss ist um 9 Uhr 35. Sport fällt aus.'
		);
		expect(scheduleAnswer('Ben', 'heute', [])).toBe(
			'Für Ben ist heute kein Unterricht eingetragen.'
		);
		expect(scheduleAnswer('Ben', 'heute', [lessons[2]])).toBe(
			'Ben hat heute keinen Unterricht – alles fällt aus.'
		);
	});

	it('Abfahrten', () => {
		const now = new Date('2026-12-29T07:00:00Z');
		const at = (m: number) => new Date(now.getTime() + m * 60_000).toISOString();
		expect(
			departuresAnswer(
				[
					{
						name: 'Lindenplatz',
						walkMinutes: 3,
						departures: [
							{ line: 'Bus 42', headsign: 'Bahnhof', expected: at(1), cancelled: false },
							{ line: 'Bus 42', headsign: 'Bahnhof', expected: at(4), cancelled: false },
							{ line: 'Bus 7', headsign: 'Zoo', expected: at(14), cancelled: false }
						]
					}
				],
				now
			)
		).toBe(
			'Ab Lindenplatz: Bus 42 nach Bahnhof in 4 Minuten, danach Bus 7 in 14 Minuten. Zu Fuß sind es 3 Minuten.'
		);
		expect(departuresAnswer([{ name: 'X', walkMinutes: 0, departures: null }], now)).toContain(
			'nicht an den Fahrplan'
		);
		expect(departuresAnswer([], now)).toContain('keine Haltestelle');
		expect(departuresAnswer([{ name: 'X', walkMinutes: 0, departures: [] }], now)).toBe(
			'Ab X fährt gerade nichts.'
		);
	});

	it('Fristen', () => {
		expect(deadlinesAnswer([], '2026-12-29')).toBe('Gerade sind keine Fristen offen.');
		expect(
			deadlinesAnswer(
				[
					{ title: 'Elternbrief', due: '2026-12-28', who: null },
					{ title: 'Schwimmkurs', due: '2026-12-30', who: 'Lina' },
					{ title: 'Steuer', due: '2027-01-03', who: null },
					{ title: 'Kita', due: '2027-01-10', who: null }
				],
				'2026-12-29'
			)
		).toBe(
			'4 Fristen sind offen: Elternbrief seit 28. Dezember überfällig, Schwimmkurs (Lina) bis morgen und Steuer bis 3. Januar. Dazu 1 weitere in der App.'
		);
	});

	it('Medizin: wann zuletzt?', () => {
		const now = new Date('2026-12-29T15:00:00Z');
		const clock = (at: Date) => ({
			day: at.toISOString().slice(0, 10),
			time: at.toISOString().slice(11, 16)
		});
		const meds = [
			{ person: 'Lina', name: 'Ibuprofen', lastGiven: new Date('2026-12-29T12:10:00Z') },
			{ person: 'Ben', name: 'Nasenspray', lastGiven: null }
		];
		expect(lastDoseAnswer(meds, { med: 'ibuprofen', person: null }, now, clock, '2026-12-29')).toBe(
			'Lina hat Ibuprofen zuletzt heute um 12 Uhr 10 bekommen – vor 2 Stunden.'
		);
		expect(lastDoseAnswer(meds, { med: null, person: 'Ben' }, now, clock, '2026-12-29')).toBe(
			'Ben hat Nasenspray noch nicht bekommen.'
		);
		expect(
			lastDoseAnswer(meds, { med: 'Hustensaft', person: null }, now, clock, '2026-12-29')
		).toBe('Dazu ist kein Medikament eingetragen.');
	});

	it('Was hab ich verpasst?', () => {
		expect(missedAnswer('Lina', [])).toBe('Lina, du hast nichts verpasst – alles ruhig.');
		expect(missedAnswer(null, ['eine Nachricht von Papa', 'zwei neue Zettel'])).toBe(
			'Seit du zuletzt da warst: eine Nachricht von Papa und zwei neue Zettel.'
		);
	});
});

describe('weekBrief', () => {
	it('fasst die Woche zusammen und hält sich kurz', () => {
		const days = [
			{ day: '2026-12-28', events: [{ title: 'Zahnarzt', time: '15:00' }], notes: [] },
			{ day: '2026-12-29', events: [], notes: [] },
			{
				day: '2026-12-30',
				events: [{ title: 'Elternabend', time: '19:30' }],
				notes: ['Paul hat Geburtstag', 'Biotonne']
			}
		];
		const { say, band } = weekBrief(days, '2026-12-28');
		expect(say).toBe(
			'Deine Woche. Heute: Zahnarzt um 15 Uhr. Mittwoch: Elternabend um 19 Uhr 30, Paul hat Geburtstag und Biotonne.'
		);
		expect(band.map((b) => b.label)).toEqual(['Mo 28.12.', 'Di 29.12.', 'Mi 30.12.']);
		expect(band[2].items).toEqual(['19:30 Elternabend', 'Paul hat Geburtstag', 'Biotonne']);
	});
	it('leere Woche und zu viel auf einmal', () => {
		expect(weekBrief([{ day: '2026-12-28', events: [], notes: [] }], '2026-12-27').say).toBe(
			'Die Woche ist noch ganz frei.'
		);
		const many = Array.from({ length: 5 }, (_, i) => ({
			day: `2027-01-0${i + 4}`,
			events: [1, 2, 3].map((n) => ({ title: `T${n}`, time: null })),
			notes: []
		}));
		const { say } = weekBrief(many, '2027-01-03');
		expect(say).toContain('Morgen: T1, T2 und T3.');
		expect(say).toContain('Dazu noch 5 Dinge');
		expect(say).not.toContain('Freitag');
	});
});
