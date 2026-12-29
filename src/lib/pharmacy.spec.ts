import { describe, expect, it } from 'vitest';
import { activeOn } from './health';
import {
	backAnswer,
	backToSchool,
	cabinetAnswer,
	cabinetExpiry,
	cabinetState,
	findInCabinet,
	formatDayPattern,
	parseDayPattern,
	patternEnd,
	treatmentDay
} from './pharmacy';

describe('Behandlungspläne', () => {
	it('liest Tagesmuster', () => {
		expect(parseDayPattern('1, 8-10')).toEqual([1, 8, 9, 10]);
		expect(parseDayPattern('Tag 1 und Tag 9')).toEqual([1, 9]);
		expect(parseDayPattern('1–7')).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(parseDayPattern('')).toEqual([]);
		expect(parseDayPattern('0')).toBeNull();
		expect(parseDayPattern('5-3')).toBeNull();
		expect(parseDayPattern('morgens')).toBeNull();
		expect(parseDayPattern('99')).toBeNull();
	});
	it('schreibt Tagesmuster kurz', () => {
		expect(formatDayPattern([1, 8, 9, 10])).toBe('1, 8–10');
		expect(formatDayPattern([1, 2])).toBe('1, 2');
		expect(formatDayPattern([1, 5, 9])).toBe('1, 5, 9');
		expect(formatDayPattern([])).toBe('');
	});
	it('zählt Behandlungstage', () => {
		expect(treatmentDay('2026-03-01', '2026-03-01')).toBe(1);
		expect(treatmentDay('2026-03-01', '2026-03-09')).toBe(9);
		expect(treatmentDay('2026-03-28', '2026-03-30')).toBe(3);
		expect(patternEnd('2026-03-01', [1, 9])).toBe('2026-03-09');
		expect(patternEnd('2026-03-01', [])).toBeNull();
	});
});

describe('Hausapotheke', () => {
	const item = {
		name: 'Fiebersaft',
		expiresOn: '2027-06-30',
		openedOn: null,
		openDays: null,
		low: false
	};
	it('nimmt das frühere Ende: Ablauf oder Anbruch + Haltbarkeit', () => {
		expect(cabinetExpiry(item)).toBe('2027-06-30');
		expect(cabinetExpiry({ ...item, openedOn: '2027-01-01', openDays: 180 })).toBe('2027-06-30');
		expect(cabinetExpiry({ ...item, openedOn: '2027-01-01', openDays: 30 })).toBe('2027-01-31');
		expect(cabinetExpiry({ ...item, expiresOn: null, openedOn: '2027-01-01', openDays: 30 })).toBe(
			'2027-01-31'
		);
		expect(cabinetExpiry({ ...item, expiresOn: null })).toBeNull();
	});
	it('meldet abgelaufen, bald, fast leer', () => {
		expect(cabinetState(item, '2027-07-01')).toBe('expired');
		expect(cabinetState(item, '2027-06-30')).toBe('soon');
		expect(cabinetState(item, '2027-05-31')).toBe('soon');
		expect(cabinetState(item, '2027-05-30')).toBe('ok');
		expect(cabinetState({ ...item, low: true }, '2027-01-01')).toBe('low');
		expect(cabinetState({ ...item, expiresOn: null }, '2030-01-01')).toBe('ok');
	});
	it('findet Einträge auch mit Teilwörtern', () => {
		const items = [item, { ...item, name: 'Fieberzäpfchen 125 mg' }, { ...item, name: 'Pflaster' }];
		expect(findInCabinet(items, 'fiebersaft').map((i) => i.name)).toEqual(['Fiebersaft']);
		expect(findInCabinet(items, 'Zäpfchen').map((i) => i.name)).toEqual(['Fieberzäpfchen 125 mg']);
		expect(findInCabinet(items, 'Pflaster für Kinder').map((i) => i.name)).toEqual(['Pflaster']);
		expect(findInCabinet(items, 'ab')).toEqual([]);
	});
});

describe('Darf das Kind wieder in die Schule?', () => {
	const now = new Date('2026-03-10T07:00:00Z');
	const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
	it('ohne Einträge: weiß ich nicht', () => {
		expect(backToSchool([], now).state).toBe('unknown');
		expect(backToSchool([{ at: hoursAgo(24 * 20), temperature: 390, text: null }], now).state).toBe(
			'unknown'
		);
		expect(backToSchool([{ at: hoursAgo(5), temperature: null, text: 'Husten' }], now).state).toBe(
			'unknown'
		);
	});
	it('Fieber: 24 Stunden fieberfrei', () => {
		const wait = backToSchool([{ at: hoursAgo(10), temperature: 385, text: null }], now);
		expect(wait).toEqual({
			state: 'wait',
			until: '2026-03-10T21:00:00.000Z',
			reason: '24 Stunden ohne Fieber'
		});
		expect(backToSchool([{ at: hoursAgo(25), temperature: 385, text: null }], now)).toMatchObject({
			state: 'ok'
		});
		// Gemessen, aber kein Fieber: zählt nicht als Fieber
		expect(
			backToSchool([{ at: hoursAgo(2), temperature: 372, text: 'Fieber gemessen' }], now).state
		).toBe('unknown');
	});
	it('Magen-Darm: 48 Stunden, und die Regel eurer Schule gilt', () => {
		const notes = [{ at: hoursAgo(30), temperature: null, text: 'Hat sich übergeben' }];
		expect(backToSchool(notes, now)).toMatchObject({
			state: 'wait',
			reason: '48 Stunden ohne Erbrechen und Durchfall'
		});
		expect(backToSchool(notes, now, { feverHours: 24, stomachHours: 24 })).toMatchObject({
			state: 'ok'
		});
	});
	it('nimmt die längere Wartezeit', () => {
		const notes = [
			{ at: hoursAgo(20), temperature: 390, text: null },
			{ at: hoursAgo(10), temperature: null, text: 'Durchfall' }
		];
		expect(backToSchool(notes, now)).toMatchObject({
			state: 'wait',
			until: '2026-03-11T21:00:00.000Z'
		});
	});
	it('Läuse und meldepflichtige Krankheiten', () => {
		const lice = [{ at: hoursAgo(3), temperature: null, text: 'Läuse entdeckt' }];
		expect(backToSchool(lice, now).state).toBe('doctor');
		expect(backToSchool(lice, now, undefined, true)).toEqual({
			state: 'ok',
			reason: 'Läuse sind behandelt.'
		});
		expect(
			backToSchool([{ at: hoursAgo(3), temperature: null, text: 'Scharlach' }], now).state
		).toBe('doctor');
	});
});

describe('Antworten fürs Tablet', () => {
	const items = [
		{ name: 'Fiebersaft', expiresOn: '2027-06-30', openedOn: null, openDays: null, low: false },
		{ name: 'Pflaster', expiresOn: null, openedOn: null, openDays: null, low: true },
		{ name: 'Nasenspray', expiresOn: '2026-01-01', openedOn: null, openDays: null, low: false }
	];
	it('beantwortet „Haben wir noch …?“', () => {
		expect(cabinetAnswer(items, 'fiebersaft', '2026-03-01')).toBe(
			'Ja, Fiebersaft ist da – haltbar bis 30.06.2027.'
		);
		expect(cabinetAnswer(items, 'pflaster', '2026-03-01')).toBe('Pflaster ist fast leer.');
		expect(cabinetAnswer(items, 'nasenspray', '2026-03-01')).toBe(
			'Nasenspray ist abgelaufen – bitte entsorgen und neu kaufen.'
		);
		expect(cabinetAnswer(items, 'globuli', '2026-03-01')).toBe(
			'Globuli steht nicht in der Hausapotheke.'
		);
		expect(cabinetAnswer([], 'globuli', '2026-03-01')).toBe(
			'In der Hausapotheke ist noch nichts eingetragen.'
		);
	});
	it('fasst ohne Suchwort zusammen', () => {
		expect(cabinetAnswer(items, '', '2026-03-01')).toBe(
			'Pflaster: fast leer. Nasenspray: abgelaufen – entsorgen.'
		);
		expect(cabinetAnswer([items[0]], '', '2026-03-01')).toBe(
			'In der Hausapotheke ist alles in Ordnung – 1 Sache.'
		);
	});
	it('sagt, ab wann es wieder geht', () => {
		const local = (iso: string) => ({ day: iso.slice(0, 10), time: iso.slice(11, 16) });
		expect(
			backAnswer(
				'Ben',
				{ state: 'wait', until: '2026-03-11T07:00:00Z', reason: '24 Stunden ohne Fieber' },
				local,
				'2026-03-10'
			)
		).toBe('Noch nicht: 24 Stunden ohne Fieber. Frühestens morgen um 07:00 Uhr.');
		expect(
			backAnswer('Ben', { state: 'ok', reason: 'Läuse sind behandelt.' }, local, '2026-03-10')
		).toBe('Ja, Ben darf wieder hin. Läuse sind behandelt.');
		expect(backAnswer('Ben', { state: 'unknown' }, local, '2026-03-10')).toContain('nichts');
	});
});

describe('Behandlungspläne im Medikamentenplan', () => {
	it('läuft nur an den Behandlungstagen', () => {
		const med = {
			id: 'm',
			memberId: 'ben',
			name: 'Läusemittel',
			dose: null,
			times: ['19:00'],
			startOn: '2026-03-01',
			endOn: '2026-03-09',
			asNeeded: false,
			days: [1, 9]
		};
		expect(activeOn(med, '2026-03-01')).toBe(true);
		expect(activeOn(med, '2026-03-05')).toBe(false);
		expect(activeOn(med, '2026-03-09')).toBe(true);
		expect(activeOn({ ...med, days: [] }, '2026-03-05')).toBe(true);
	});
});
