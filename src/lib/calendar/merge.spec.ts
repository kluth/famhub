import { describe, expect, it } from 'vitest';
import { mergeDuplicates, sameEvent, type MergeableEvent } from './merge';

const ev = (over: Partial<MergeableEvent> = {}): MergeableEvent => ({
	id: 'e1',
	calendarId: 'mama',
	title: 'Elternabend',
	location: 'Grundschule',
	description: null,
	allDay: false,
	startDate: null,
	endDate: null,
	startAt: new Date('2027-01-12T18:00:00Z'),
	endAt: new Date('2027-01-12T19:30:00Z'),
	memberIds: [],
	calendarMemberId: 'm-mama',
	calendarColor: '#f00',
	writable: false,
	...over
});

describe('doppelte Termine', () => {
	it('erkennt denselben Termin in einem anderen Kalender', () => {
		const b = ev({ id: 'e2', calendarId: 'papa', title: 'elternabend!', location: null });
		expect(sameEvent(ev(), b)).toBe(true);
		expect(
			sameEvent(ev(), ev({ id: 'e2', calendarId: 'papa', location: 'grundschule, Raum 4' }))
		).toBe(true);
	});

	it('trennt bei anderem Kalender-Eintrag, Zeit, Länge, Titel oder Ort', () => {
		expect(sameEvent(ev(), ev({ id: 'e2' }))).toBe(false);
		const papa = { id: 'e2', calendarId: 'papa' };
		expect(sameEvent(ev(), ev({ ...papa, endAt: new Date('2027-01-12T20:00:00Z') }))).toBe(false);
		expect(sameEvent(ev(), ev({ ...papa, startAt: new Date('2027-01-12T18:30:00Z') }))).toBe(false);
		expect(sameEvent(ev(), ev({ ...papa, title: 'Zahnarzt' }))).toBe(false);
		expect(sameEvent(ev(), ev({ ...papa, location: 'Rathaus' }))).toBe(false);
		expect(
			sameEvent(ev(), ev({ ...papa, allDay: true, startDate: '2027-01-12', endDate: '2027-01-13' }))
		).toBe(false);
	});

	it('ganztägig: gleiche Tage', () => {
		const day = { allDay: true, startDate: '2027-01-12', endDate: '2027-01-13', location: null };
		expect(sameEvent(ev(day), ev({ ...day, id: 'e2', calendarId: 'papa' }))).toBe(true);
		expect(
			sameEvent(ev(day), ev({ ...day, id: 'e2', calendarId: 'papa', endDate: '2027-01-14' }))
		).toBe(false);
	});

	it('fasst zusammen: alle Beteiligten, bearbeitbare Vorlage, Ort ergänzt', () => {
		const list = [
			ev({ location: null }),
			ev({
				id: 'e2',
				calendarId: 'papa',
				calendarMemberId: 'm-papa',
				writable: true,
				calendarColor: '#00f'
			}),
			ev({ id: 'e3', calendarId: 'mama', title: 'Zahnarzt' })
		];
		const out = mergeDuplicates(list);
		expect(out.map((e) => e.id)).toEqual(['e2', 'e3']);
		expect(out[0].memberIds).toEqual(['m-mama', 'm-papa']);
		expect(out[0].location).toBe('Grundschule');
		expect(out[0].alsoIn).toEqual([{ id: 'e1', calendarId: 'mama', calendarColor: '#f00' }]);
		expect(out[1].alsoIn).toEqual([]);
	});

	it('drei Kalender, Ausfälle werden vereint', () => {
		const out = mergeDuplicates([
			ev({ memberIds: ['kind'], away: ['kind'] }),
			ev({ id: 'e2', calendarId: 'papa', away: [] }),
			ev({ id: 'e3', calendarId: 'schule', memberIds: ['kind'], away: [] })
		]);
		expect(out).toHaveLength(1);
		expect(out[0].alsoIn).toHaveLength(2);
		expect(out[0].memberIds).toEqual(['kind', 'm-mama']);
		expect(out[0].away).toEqual(['kind']);
	});
});
