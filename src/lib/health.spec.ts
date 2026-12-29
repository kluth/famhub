import { describe, expect, it } from 'vitest';
import {
	POISON_CENTRES,
	POLLEN_REGIONS,
	activeOn,
	feverLevel,
	formatTemperature,
	parseTemperature,
	prnStatus,
	prnWarning,
	addMonths,
	babysitterActive,
	checkupPlan,
	doseSlots,
	levelWord,
	nextCheckup,
	parsePollen,
	parseTimes,
	poisonCentreFor,
	pollenDays,
	pollenFor,
	pollenLevel,
	pollenText,
	regionsFor,
	telHref,
	uvWord,
	maskDiscreet
} from './health';

const dwd = {
	last_update: '2026-04-10 11:00 Uhr',
	content: [
		{
			region_id: 50,
			partregion_id: -1,
			Pollen: {
				Birke: { today: '3', tomorrow: '2-3', dayafter_to: '2' },
				Erle: { today: '1-2', tomorrow: '1', dayafter_to: '0' },
				Graeser: { today: '0', tomorrow: '0-1', dayafter_to: '-1' },
				Unbekannt: { today: '3', tomorrow: '3', dayafter_to: '3' }
			}
		},
		{ region_id: 120, partregion_id: 121, Pollen: { Hasel: { today: '2', tomorrow: '2' } } }
	]
};

describe('Pollenflug (DWD)', () => {
	it('liest Stufen mit Zwischenstufen', () => {
		expect(pollenLevel('0')).toBe(0);
		expect(pollenLevel('1-2')).toBe(1.5);
		expect(pollenLevel('2-3')).toBe(2.5);
		expect(pollenLevel('3')).toBe(3);
		expect(pollenLevel('-1')).toBeNull();
		expect(pollenLevel(3)).toBeNull();
		expect(levelWord(3)).toBe('stark');
		expect(levelWord(2)).toBe('mittel');
		expect(levelWord(0.5)).toBe('kaum');
	});

	it('nimmt das Gebiet (Teilregion oder Region) und ignoriert Unbekanntes', () => {
		const f = parsePollen(dwd, 50)!;
		expect(f.issued).toBe('2026-04-10');
		expect(f.days[0]).toEqual({ Birke: 3, Erle: 1.5, Graeser: 0 });
		expect(f.days[2]).toEqual({ Birke: 2, Erle: 0 });
		expect(parsePollen(dwd, 121)?.days[0]).toEqual({ Hasel: 2 });
		expect(parsePollen(dwd, 120)).toBeNull();
		expect(parsePollen({ nope: 1 }, 50)).toBeNull();
	});

	it('verschiebt vor 11 Uhr auf die Datei von gestern', () => {
		const f = parsePollen(dwd, 50)!;
		expect(pollenDays(f, '2026-04-10')?.today).toEqual(f.days[0]);
		expect(pollenDays(f, '2026-04-11')?.today).toEqual(f.days[1]);
		expect(pollenDays(f, '2026-04-11')?.tomorrow).toEqual(f.days[2]);
		expect(pollenDays(f, '2026-04-12')).toBeNull();
		expect(pollenDays(f, '2026-04-09')).toBeNull();
	});

	it('zeigt nur die Pollen, auf die jemand reagiert', () => {
		const day = { Birke: 3, Erle: 1.5, Graeser: 0 };
		const r = pollenFor(day, ['Erle', 'Birke', 'Graeser', 'Quatsch']);
		expect(r.max).toBe(3);
		expect(r.hits.map((h) => h.key)).toEqual(['Birke', 'Erle']);
		expect(pollenText(r.hits)).toBe('Birke stark, Erle schwach bis mittel');
		expect(pollenFor(day, []).max).toBe(0);
	});

	it('schlägt Gebiete im Bundesland vor', () => {
		expect(regionsFor('DE-BY').mine.map((r) => r.id)).toEqual([121, 122, 123, 124]);
		expect(regionsFor(null).mine).toEqual([]);
		expect(regionsFor('DE-BE').others).toHaveLength(POLLEN_REGIONS.length - 1);
	});

	it('stuft den UV-Index ein', () => {
		expect([0, 3, 6, 8, 11].map(uvWord)).toEqual([
			'niedrig',
			'mittel',
			'hoch',
			'sehr hoch',
			'extrem'
		]);
	});
});

describe('Vorsorge', () => {
	it('rechnet Monate über Monatsenden', () => {
		expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
		expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
		expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
	});

	it('legt die Zeiträume aus der Kinder-Richtlinie an', () => {
		const plan = checkupPlan('2026-01-15', {}, '2026-01-15');
		const by = Object.fromEntries(plan.map((c) => [c.code, c]));
		expect(by.U2).toMatchObject({ from: '2026-01-17', to: '2026-01-24', tolTo: '2026-01-28' });
		expect(by.U3).toMatchObject({
			from: '2026-02-05',
			to: '2026-02-18',
			tolFrom: '2026-01-29',
			tolTo: '2026-03-11'
		});
		expect(by.U4).toMatchObject({ from: '2026-03-15', to: '2026-05-14', tolTo: '2026-05-29' });
		expect(by.U7).toMatchObject({ from: '2027-09-15', to: '2028-01-14', tolTo: '2028-04-14' });
		expect(by.J1).toMatchObject({
			from: '2039-01-15',
			to: '2040-01-14',
			tolFrom: '2038-01-15',
			tolTo: '2041-01-14'
		});
		expect(plan.map((c) => c.code).join(' ')).toBe('U1 U2 U3 U4 U5 U6 U7 U7a U8 U9 J1');
	});

	it('zeigt den Stand: erledigt, dran, Toleranz, vorbei, kommt', () => {
		const plan = checkupPlan('2026-01-15', { U2: '2026-01-20', U3: null }, '2026-03-10');
		const state = Object.fromEntries(plan.map((c) => [c.code, c.state]));
		expect(state).toMatchObject({
			U1: 'missed',
			U2: 'done',
			U3: 'done',
			U4: 'grace',
			U5: 'upcoming'
		});
		expect(plan.find((c) => c.code === 'U3')?.doneOn).toBe('2026-02-05');
		expect(checkupPlan('2026-01-15', {}, '2026-04-01').find((c) => c.code === 'U4')?.state).toBe(
			'due'
		);
	});

	it('findet die nächste Untersuchung', () => {
		const done = { U1: null, U2: null, U3: null, U4: null };
		// U5 ist dran (6.–7. Monat)
		expect(nextCheckup(checkupPlan('2026-01-15', done, '2026-07-01'), '2026-07-01')?.code).toBe(
			'U5'
		);
		// U5 erledigt: U6 kommt erst ab 15.09. (Toleranz), also nichts in den nächsten 30 Tagen
		const calm = checkupPlan('2026-01-15', { ...done, U5: null }, '2026-08-01');
		expect(nextCheckup(calm, '2026-08-01')).toBeNull();
		expect(nextCheckup(calm, '2026-08-01', 60)?.code).toBe('U6');
		// Vergessen und noch in der Toleranz geht vor
		const late = checkupPlan('2026-01-15', { U1: null, U2: null, U3: null }, '2026-05-20');
		expect(nextCheckup(late, '2026-05-20')).toMatchObject({ code: 'U4', state: 'grace' });
	});
});

describe('Medikamente', () => {
	const med = {
		id: 'm1',
		memberId: 'ben',
		name: 'Amoxicillin',
		dose: '5 ml',
		times: ['08:00', '20:00'],
		startOn: '2026-03-01',
		endOn: '2026-03-07',
		asNeeded: false
	};

	it('liest Uhrzeiten großzügig', () => {
		expect(parseTimes('8, 13:30 und 20 Uhr')).toEqual(['08:00', '13:30', '20:00']);
		expect(parseTimes('20.00; 8:00 / 8')).toEqual(['08:00', '20:00']);
		expect(parseTimes('25:00')).toBeNull();
		expect(parseTimes('morgens')).toBeNull();
		expect(parseTimes('')).toEqual([]);
	});

	it('kennt den Zeitraum', () => {
		expect(activeOn(med, '2026-02-28')).toBe(false);
		expect(activeOn(med, '2026-03-07')).toBe(true);
		expect(activeOn({ ...med, endOn: null }, '2027-01-01')).toBe(true);
	});

	it('listet die Dosen von heute mit Stand', () => {
		const slots = doseSlots(
			[med, { ...med, id: 'm2', name: 'Nasenspray', asNeeded: true, times: [] }],
			[{ medicationId: 'm1', day: '2026-03-02', time: '08:00', givenAt: new Date() }],
			'2026-03-02',
			'19:45'
		);
		expect(slots.map((s) => [s.time, s.given, s.inMinutes])).toEqual([
			['08:00', true, -705],
			['20:00', false, 15]
		]);
		expect(doseSlots([med], [], '2026-03-08', '08:00')).toEqual([]);
	});
});

describe('Babysitter', () => {
	it('wählt den Giftnotruf nach Wahl, Zuständigkeit oder Land', () => {
		expect(poisonCentreFor(null, 'DE-HE')?.key).toBe('mainz');
		expect(poisonCentreFor(null, 'DE-SN')?.key).toBe('erfurt');
		expect(poisonCentreFor(null, 'DE-NW')?.key).toBe('bonn');
		expect(poisonCentreFor('muenchen', 'DE-HE')?.key).toBe('muenchen');
		expect(poisonCentreFor(null, null)).toBeNull();
		// Jedes Bundesland bekommt einen Vorschlag
		const states = [
			'BW',
			'BY',
			'BE',
			'BB',
			'HB',
			'HH',
			'HE',
			'MV',
			'NI',
			'NW',
			'RP',
			'SL',
			'SN',
			'ST',
			'SH',
			'TH'
		];
		for (const s of states) expect(poisonCentreFor(null, `DE-${s}`), s).not.toBeNull();
		expect(POISON_CENTRES).toHaveLength(7);
	});

	it('baut tel:-Links und kennt das Ende des Modus', () => {
		expect(telHref('0551 / 192 40')).toBe('tel:055119240');
		expect(telHref('+49 151 2345')).toBe('tel:+491512345');
		const now = new Date('2026-03-01T20:00:00Z');
		expect(babysitterActive(new Date('2026-03-01T21:00:00Z'), now)).toBe(true);
		expect(babysitterActive('2026-03-01T19:59:00Z', now)).toBe(false);
		expect(babysitterActive(null, now)).toBe(false);
	});
});

describe('Bei Bedarf (P7)', () => {
	const now = new Date('2026-12-27T14:00:00Z');
	const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);

	it('ohne Grenzen immer möglich', () => {
		expect(prnStatus({ minHours: null, maxPerDay: null }, [ago(1)], now)).toEqual({
			count: 1,
			next: null,
			reason: null
		});
	});

	it('Mindestabstand ab der letzten Gabe', () => {
		const s = prnStatus({ minHours: 6, maxPerDay: null }, [ago(10), ago(2)], now);
		expect(s.reason).toBe('interval');
		expect(s.next).toEqual(new Date('2026-12-27T18:00:00Z'));
		expect(prnStatus({ minHours: 6, maxPerDay: null }, [ago(7)], now).next).toBeNull();
	});

	it('Höchstmenge gleitend über 24 Stunden', () => {
		const s = prnStatus({ minHours: 4, maxPerDay: 3 }, [ago(20), ago(13), ago(5)], now);
		expect(s).toMatchObject({ count: 3, reason: 'max' });
		// die älteste der drei fällt um 18:00 heraus
		expect(s.next).toEqual(new Date('2026-12-27T18:00:00Z'));
		expect(
			prnStatus({ minHours: 4, maxPerDay: 3 }, [ago(25), ago(13), ago(5)], now).next
		).toBeNull();
	});

	it('Warnung als Satz', () => {
		const limits = { minHours: 6, maxPerDay: 3 };
		const s = prnStatus(limits, [ago(2)], now);
		expect(prnWarning('Ibuprofen', limits, s, () => '15:00')).toBe(
			'Ibuprofen: Mindestabstand 6 Std. – erst wieder ab 15:00 Uhr.'
		);
		expect(prnWarning('Ibuprofen', limits, prnStatus(limits, [], now), () => '')).toBeNull();
	});
});

describe('Temperatur (P7)', () => {
	it.each([
		['38,5', 385],
		['38.5', 385],
		['39', 390],
		[' 37,2 °C', 372],
		['385', null],
		['12', null],
		['abc', null]
	])('%s', (text, tenths) => expect(parseTemperature(text)).toBe(tenths));

	it('schreibt und ordnet ein', () => {
		expect(formatTemperature(385)).toBe('38,5 °C');
		expect(feverLevel(385)).toBe('fever');
		expect(feverLevel(377)).toBe('raised');
		expect(feverLevel(369)).toBe('normal');
		expect(feverLevel(401)).toBe('high');
	});
});

describe('Diskrete Medikamente (P20)', () => {
	const med = {
		id: 'm1',
		memberId: 'mama',
		name: 'Sertralin',
		dose: '50 mg',
		note: 'morgens',
		discreet: true
	};
	const slot = {
		medicationId: 'm1',
		memberId: 'mama',
		name: 'Sertralin',
		dose: '50 mg',
		time: '08:00'
	};
	it('verbirgt Name, Menge und Hinweis für alle anderen', () => {
		const out = maskDiscreet({ medications: [med], slots: [slot] }, null);
		expect(out.medications[0]).toMatchObject({ name: '🩺', dose: null, note: null });
		expect(out.slots[0]).toMatchObject({ name: '🩺', dose: null, time: '08:00' });
		expect(
			maskDiscreet({ medications: [med], slots: [slot] }, { id: 'ben', role: 'child' }).slots[0]
				.name
		).toBe('🩺');
	});
	it('zeigt es der Person selbst und Eltern', () => {
		expect(
			maskDiscreet({ medications: [med], slots: [slot] }, { id: 'mama', role: 'parent' }).slots[0]
				.name
		).toBe('Sertralin');
		const child = { ...med, memberId: 'ben' };
		expect(
			maskDiscreet(
				{ medications: [child], slots: [{ ...slot, memberId: 'ben' }] },
				{ id: 'ben', role: 'child' }
			).medications[0].name
		).toBe('Sertralin');
		expect(
			maskDiscreet({ medications: [{ ...med, discreet: false }], slots: [slot] }, null).slots[0]
				.name
		).toBe('Sertralin');
	});
});
