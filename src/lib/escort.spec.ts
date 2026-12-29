import { describe, expect, it } from 'vitest';
import {
	whereIsText,
	sleepsUntilBack,
	awayNotice,
	slotsOf,
	absentOn,
	askNotice,
	escortDay,
	escortGaps,
	earlyText,
	escortReason,
	escortSentence,
	escortsDone,
	gapNotice,
	isEscortKind,
	resolveEscort,
	weekLetter,
	shortDay,
	takenNotice,
	type EscortEntry,
	escortName,
	parseDrivers,
	parseEscortChoice,
	passengerIds
} from './escort';

// 2026-12-21 ist ein Montag
const MON = '2026-12-21';
const TUE = '2026-12-22';
const plan = [
	{ memberId: 'lina', weekday: 1, kind: 'bring', escortId: 'papa', time: '07:30' },
	{ memberId: 'lina', weekday: 1, kind: 'pick', escortId: 'mama', time: '16:00' },
	{ memberId: 'tom', weekday: 1, kind: 'bring', escortId: 'mama', time: '' },
	{ memberId: 'lina', weekday: 2, kind: 'bring', escortId: 'mama', time: '07:30' }
];

describe('Bringen und Abholen', () => {
	it('nimmt den Wochenplan', () => {
		expect(resolveEscort(plan, [], 'lina', MON, 'bring')).toEqual({
			memberId: 'lina',
			kind: 'bring',
			day: MON,
			status: 'planned',
			escortId: 'papa',
			driver: null,
			note: null,
			time: '07:30'
		});
		expect(resolveEscort(plan, [], 'lina', TUE, 'pick')).toBe(null);
		expect(resolveEscort(plan, [], 'tom', MON, 'pick')).toBe(null);
	});

	it('Ausnahmen schlagen den Plan', () => {
		const changes = [
			{ memberId: 'lina', day: MON, kind: 'bring', status: 'open', escortId: null },
			{ memberId: 'lina', day: MON, kind: 'pick', status: 'taken', escortId: 'oma' },
			{ memberId: 'tom', day: MON, kind: 'bring', status: 'off', escortId: null },
			// Übernahme an einem Tag ohne Plan
			{ memberId: 'tom', day: TUE, kind: 'pick', status: 'taken', escortId: 'papa' },
			// „taken“ ohne Person zählt als offen
			{ memberId: 'lina', day: TUE, kind: 'bring', status: 'taken', escortId: null }
		];
		expect(resolveEscort(plan, changes, 'lina', MON, 'bring')).toMatchObject({
			status: 'open',
			escortId: null,
			time: '07:30'
		});
		expect(resolveEscort(plan, changes, 'lina', MON, 'pick')).toMatchObject({
			status: 'taken',
			escortId: 'oma',
			time: '16:00'
		});
		expect(resolveEscort(plan, changes, 'tom', MON, 'bring')).toMatchObject({
			status: 'off',
			escortId: null
		});
		expect(resolveEscort(plan, changes, 'tom', TUE, 'pick')).toMatchObject({
			status: 'taken',
			escortId: 'papa',
			time: ''
		});
		expect(resolveEscort(plan, changes, 'lina', TUE, 'bring')?.status).toBe('open');

		const day = escortDay(['lina', 'tom'], plan, changes, MON);
		expect(day.map((e) => `${e.memberId}:${e.kind}:${e.status}`)).toEqual([
			'lina:bring:open',
			'lina:pick:taken',
			'tom:bring:off'
		]);
		expect(escortGaps(day).map((e) => e.memberId)).toEqual(['lina']);
		// Freie Kinder fallen weg
		expect(escortDay(['lina', 'tom'], plan, changes, MON, new Set(['lina']))).toHaveLength(1);
		// … außer im Ferienprogramm: nur die ausdrücklichen Ferien-Einträge, nicht der Plan
		const camp = [
			...changes,
			{
				memberId: 'lina',
				day: TUE,
				kind: 'bring',
				status: 'open',
				escortId: null,
				time: '08:30',
				holiday: true
			}
		];
		expect(
			escortDay(['lina'], plan, camp, TUE, new Set(['lina'])).map(
				(e) => `${e.kind}:${e.status}:${e.time}`
			)
		).toEqual(['bring:open:08:30']);
	});

	it('formuliert Sätze und Mitteilungen', () => {
		expect(isEscortKind('bring')).toBe(true);
		expect(isEscortKind('drop')).toBe(false);
		expect(shortDay('2026-12-24')).toBe('Do 24.12.');
		expect(escortSentence('Papa', 'Lina', 'bring', '07:30')).toBe('Papa bringt Lina um 7:30');
		expect(escortSentence('Mama', 'Lina', 'pick', '')).toBe('Mama holt Lina ab');
		expect(escortSentence('Mama', 'Lina', 'pick', '16:05')).toBe('Mama holt Lina um 16:05 ab');
		expect(askNotice('Mama', 'Lina', 'pick', '2026-12-24')).toEqual({
			title: '🙋 Wer kann Lina abholen?',
			body: 'Mama kann am Do 24.12. nicht. Tippen zum Übernehmen.'
		});
		expect(gapNotice('Lina', 'bring', '2026-12-24', '07:30')).toEqual({
			title: '⚠️ Morgen: niemand zum Bringen',
			body: 'Lina am Do 24.12. um 07:30 – wer übernimmt?'
		});
		expect(gapNotice('Lina', 'pick', '2026-12-24', '').body).toBe(
			'Lina am Do 24.12. – wer übernimmt?'
		);
		expect(takenNotice('Papa', 'Lina', 'bring', '2026-12-24')).toEqual({
			title: '✅ Papa übernimmt',
			body: 'Lina bringen am Do 24.12.'
		});
	});
});

describe('Punkte fürs Bringen und Abholen', () => {
	const entry = (over: Partial<EscortEntry>): EscortEntry => ({
		memberId: 'lina',
		kind: 'bring',
		day: '2026-12-23',
		status: 'planned',
		escortId: 'papa',
		driver: null,
		note: null,
		time: '07:30',
		...over
	});

	it('zählt erst, wenn die Uhrzeit vorbei ist', () => {
		expect(escortsDone([entry({})], '2026-12-23', '07:29')).toEqual([]);
		expect(escortsDone([entry({})], '2026-12-23', '07:30')).toHaveLength(1);
		expect(
			escortsDone([entry({ status: 'taken', escortId: 'oma' })], '2026-12-23', '08:00')
		).toEqual([entry({ status: 'taken', escortId: 'oma' })]);
	});

	it('ohne Uhrzeit: Bringen ab 12, Abholen ab 18 Uhr', () => {
		const bring = entry({ time: '' });
		const pick = entry({ kind: 'pick', time: '' });
		expect(escortsDone([bring, pick], '2026-12-23', '11:59')).toEqual([]);
		expect(escortsDone([bring, pick], '2026-12-23', '12:00')).toEqual([bring]);
		expect(escortsDone([bring, pick], '2026-12-23', '18:00')).toEqual([bring, pick]);
	});

	it('gestern zählt immer, morgen nie; offen oder fällt aus nie', () => {
		expect(
			escortsDone([entry({ day: '2026-12-22', time: '23:00' })], '2026-12-23', '00:01')
		).toHaveLength(1);
		expect(
			escortsDone([entry({ day: '2026-12-24', time: '00:00' })], '2026-12-23', '23:59')
		).toEqual([]);
		expect(
			escortsDone(
				[entry({ status: 'open', escortId: null }), entry({ status: 'off', escortId: null })],
				'2026-12-23',
				'23:59'
			)
		).toEqual([]);
	});

	it('Begründung im Punktekonto', () => {
		expect(escortReason('Lina', 'bring')).toBe('🚸 Lina gebracht');
		expect(escortReason('Lina', 'pick')).toBe('🏠 Lina abgeholt');
	});
});

describe('Fällt aus', () => {
	const away = [
		{ memberId: 'lina', fromDay: '2026-12-21', toDay: '2026-12-23', reason: 'sick' },
		{ memberId: 'ben', fromDay: '2026-12-23', toDay: '2026-12-23', reason: 'closed' },
		{ memberId: 'ben', fromDay: '2026-12-23', toDay: '2026-12-30', reason: 'kaputt' }
	];
	it('gilt von–bis einschließlich, erster Grund zählt', () => {
		expect([...absentOn(away, '2026-12-20')]).toEqual([]);
		expect(absentOn(away, '2026-12-21').get('lina')).toBe('🤒 krank');
		expect([...absentOn(away, '2026-12-23')]).toEqual([
			['lina', '🤒 krank'],
			['ben', '🏫 Kita/Schule zu']
		]);
		// Unbekannter Grund: einfach frei
		expect([...absentOn(away, '2026-12-24')]).toEqual([['ben', '🏠 frei']]);
	});
});

describe('Sondertag: andere Uhrzeit', () => {
	it('die Uhrzeit der Ausnahme schlägt die geplante', () => {
		const plan = [{ memberId: 'k', weekday: 5, kind: 'pick', escortId: 'p', time: '13:00' }];
		const changes = [
			{
				memberId: 'k',
				day: '2027-01-29',
				kind: 'pick',
				status: 'open',
				escortId: null,
				time: '11:30'
			}
		];
		expect(resolveEscort(plan, changes, 'k', '2027-01-29', 'pick')).toEqual({
			memberId: 'k',
			kind: 'pick',
			day: '2027-01-29',
			status: 'open',
			escortId: null,
			driver: null,
			note: null,
			time: '11:30'
		});
		expect(resolveEscort(plan, [], 'k', '2027-01-29', 'pick')?.time).toBe('13:00');
	});
});

describe('Erwachsene unterwegs (P16)', () => {
	const plan = [
		{ memberId: 'lina', weekday: 1, kind: 'bring', escortId: 'mama', time: '07:30' },
		{ memberId: 'lina', weekday: 1, kind: 'pick', escortId: 'papa', time: '15:00' },
		{ memberId: 'lina', weekday: 2, kind: 'bring', escortId: 'mama', time: '07:30' }
	];
	it('findet das Bringen und Abholen der abwesenden Person', () => {
		// 2026-12-21 ist Montag, 22. Dienstag, 23. Mittwoch
		const days = ['2026-12-21', '2026-12-22', '2026-12-23'];
		const slots = slotsOf('mama', ['lina'], plan, [], days);
		expect(slots.map((s) => `${s.day}:${s.kind}`)).toEqual([
			'2026-12-21:bring',
			'2026-12-22:bring'
		]);
		// Schon von Mama übernommen zählt auch, an Papa abgegeben nicht
		const changes = [
			{ memberId: 'lina', day: '2026-12-21', kind: 'pick', status: 'taken', escortId: 'mama' },
			{ memberId: 'lina', day: '2026-12-22', kind: 'bring', status: 'taken', escortId: 'papa' }
		];
		expect(slotsOf('mama', ['lina'], plan, changes, days).map((s) => s.kind)).toEqual([
			'bring',
			'pick'
		]);
		// Freie Kinder fallen weg
		expect(slotsOf('mama', ['lina'], plan, [], days, () => new Set(['lina']))).toEqual([]);
	});

	it('Mitteilung nennt offene Slots oder die Vertretung', () => {
		expect(awayNotice('Mama', 'away', '2026-12-21', '2026-12-23', 2, null)).toEqual({
			title: '✈️ Mama ist Mo 21.12. – Mi 23.12. unterwegs',
			body: '2× Bringen oder Abholen ist jetzt offen – bitte übernehmen.'
		});
		expect(awayNotice('Mama', 'sick', '2026-12-21', '2026-12-21', 1, 'Oma').body).toBe(
			'Oma übernimmt Bringen und Abholen (1×).'
		);
	});

	it('„Wo ist Mama?“ kindgerecht mit Schlafen-Countdown', () => {
		expect(sleepsUntilBack('2026-12-21', '2026-12-23')).toBe(3);
		expect(
			whereIsText(
				'Mama',
				{ reason: 'away', toDay: '2026-12-23', note: 'Dienstreise' },
				'2026-12-21'
			)
		).toBe(
			'Mama ist unterwegs – Dienstreise. Noch 3-mal schlafen, dann ist Mama wieder da – am Donnerstag.'
		);
		expect(whereIsText('Papa', { reason: 'vacation', toDay: '2026-12-21' }, '2026-12-21')).toBe(
			'Papa hat Urlaub. Noch einmal schlafen, dann ist Papa wieder da.'
		);
		expect(whereIsText('Mama', { reason: 'sick', toDay: '2026-12-25' }, '2026-12-21')).toBe(
			'Mama ist krank und ruht sich aus.'
		);
		expect(whereIsText('Mama', null, '2026-12-21')).toBeNull();
	});
});

describe('Begleitung für jede Person (P16)', () => {
	const MON = '2027-03-01';
	it('Fahrer ohne Konto im Plan und als Ausnahme', () => {
		const plan = [
			{
				memberId: 'lina',
				weekday: 1,
				kind: 'bring',
				escortId: null,
				driver: 'Familie Kaya',
				time: ''
			},
			{ memberId: 'lina', weekday: 2, kind: 'bring', escortId: null, driver: null, time: '' }
		];
		expect(resolveEscort(plan, [], 'lina', MON, 'bring')).toMatchObject({
			status: 'planned',
			escortId: null,
			driver: 'Familie Kaya'
		});
		// ohne Fahrer und ohne Person gilt der Tag als nicht geplant
		expect(resolveEscort(plan, [], 'lina', '2027-03-02', 'bring')).toBe(null);
		const changes = [
			{
				memberId: 'oma',
				day: MON,
				kind: 'bring',
				status: 'taken',
				escortId: null,
				driver: 'Nachbar Jens',
				note: 'Arzt',
				time: '10:00'
			}
		];
		expect(resolveEscort([], changes, 'oma', MON, 'bring')).toEqual({
			memberId: 'oma',
			kind: 'bring',
			day: MON,
			status: 'taken',
			escortId: null,
			driver: 'Nachbar Jens',
			note: 'Arzt',
			time: '10:00'
		});
		expect(escortName({ escortId: null, driver: 'Nachbar Jens' }, () => 'x')).toBe('Nachbar Jens');
		expect(escortName({ escortId: 'papa', driver: 'egal' }, (id) => id.toUpperCase())).toBe('PAPA');
		expect(escortName({ escortId: null }, () => 'x')).toBe(null);
	});

	it('Kinder und jede Person mit Plan oder Fahrt werden begleitet', () => {
		const people = [
			{ id: 'lina', role: 'child' },
			{ id: 'oma', role: 'guest' },
			{ id: 'papa', role: 'parent' }
		];
		expect(passengerIds(people, [], [])).toEqual(['lina']);
		expect(passengerIds(people, [], [{ memberId: 'oma' }])).toEqual(['lina', 'oma']);
	});

	it('Fahrerliste und Auswahl', () => {
		expect(parseDrivers(' Familie Kaya \nfamilie kaya\n\n  Nachbar   Jens')).toEqual([
			'Familie Kaya',
			'Nachbar Jens'
		]);
		expect(parseDrivers(Array.from({ length: 20 }, (_, i) => `F${i}`).join('\n'))).toHaveLength(12);
		const ids = new Set(['papa']);
		expect(parseEscortChoice('', ids, [])).toBe(null);
		expect(parseEscortChoice('papa', ids, [])).toEqual({ escortId: 'papa', driver: null });
		expect(parseEscortChoice('ext:Familie Kaya', ids, ['Familie Kaya'])).toEqual({
			escortId: null,
			driver: 'Familie Kaya'
		});
		expect(parseEscortChoice('ext:Fremd', ids, ['Familie Kaya'])).toBe(undefined);
		expect(parseEscortChoice('mama', ids, [])).toBe(undefined);
	});
});

describe('Fahrgemeinschaft im Wechsel (P16)', () => {
	it('A- und B-Wochen wechseln ab, auch über den Jahreswechsel', () => {
		// Mo 4.1.2027 und So 10.1.2027 liegen in derselben Woche
		expect(weekLetter('2027-01-04')).toBe(weekLetter('2027-01-10'));
		expect(weekLetter('2027-01-11')).not.toBe(weekLetter('2027-01-04'));
		expect(weekLetter('2027-01-18')).toBe(weekLetter('2027-01-04'));
		// 2026 hat 53 Kalenderwochen – der Wechsel läuft trotzdem weiter
		expect(weekLetter('2026-12-28')).not.toBe(weekLetter('2027-01-04'));
		expect(['A', 'B']).toContain(weekLetter('1970-01-01'));
	});

	it('in B-Wochen fährt der Wechselpartner', () => {
		const a = weekLetter('2027-01-04') === 'A' ? '2027-01-04' : '2027-01-11';
		const b = a === '2027-01-04' ? '2027-01-11' : '2027-01-04';
		const plan = [
			{
				memberId: 'lina',
				weekday: 1,
				kind: 'pick',
				escortId: 'mama',
				altDriver: 'Familie Kaya',
				time: '13:00'
			},
			{
				memberId: 'lina',
				weekday: 1,
				kind: 'bring',
				escortId: null,
				driver: 'Familie Kaya',
				altEscortId: 'papa',
				time: ''
			},
			{ memberId: 'tom', weekday: 1, kind: 'pick', escortId: 'papa', time: '' }
		];
		expect(resolveEscort(plan, [], 'lina', a, 'pick')).toMatchObject({
			escortId: 'mama',
			driver: null
		});
		expect(resolveEscort(plan, [], 'lina', b, 'pick')).toMatchObject({
			escortId: null,
			driver: 'Familie Kaya',
			status: 'planned',
			time: '13:00'
		});
		expect(resolveEscort(plan, [], 'lina', a, 'bring')).toMatchObject({
			escortId: null,
			driver: 'Familie Kaya'
		});
		expect(resolveEscort(plan, [], 'lina', b, 'bring')).toMatchObject({
			escortId: 'papa',
			driver: null
		});
		expect(resolveEscort(plan, [], 'tom', b, 'pick')).toMatchObject({ escortId: 'papa' });
	});
});

describe('Früher Schluss (P21c)', () => {
	it('sagt, wer frei wäre', () => {
		expect(earlyText('Ben', '11:30', 0, ['Papa'], 2)).toBe(
			'Okay, Ben hat heute schon um 11:30 Schluss – das Abholen ist umgelegt. Frei wäre Papa. Ich frage nach.'
		);
		expect(earlyText('Ben', '09:45', 1, ['Mama', 'Papa'], 2)).toBe(
			'Okay, Ben hat morgen schon um 9:45 Schluss – das Abholen ist umgelegt. Frei wären Mama und Papa. Ich frage nach.'
		);
		expect(earlyText('Ben', '12:00', 3, [], 2)).toMatch(/an dem Tag .* alle Eltern verplant/);
		expect(earlyText('Ben', '12:00', 0, [], 0)).toMatch(/Wer holt ab\?$/);
	});
});
