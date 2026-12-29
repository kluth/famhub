import { describe, expect, it } from 'vitest';
import {
	careReminders,
	diaryText,
	eventTouches,
	isCareKind,
	overdue,
	upcoming,
	vulnerableWarnings,
	type CareEntryLike
} from './care';

const entry = (p: Partial<CareEntryLike>): CareEntryLike => ({
	id: 'x',
	kind: 'ride',
	on: '2026-03-10',
	time: null,
	title: 'Hausarzt',
	driverId: null,
	minutes: null,
	done: false,
	...p
});

describe('Angehörige pflegen (P20c)', () => {
	it('erkennt Arten', () => {
		expect(isCareKind('ride')).toBe(true);
		expect(isCareKind('toString')).toBe(false);
	});

	it('sortiert Anstehendes und lässt Erledigtes, Tagebuch und Vergangenes weg', () => {
		const list = [
			entry({ id: 'b', on: '2026-03-12' }),
			entry({ id: 'a', on: '2026-03-10', time: '09:00' }),
			entry({ id: 'd', on: '2026-03-10', kind: 'diary' }),
			entry({ id: 'e', on: '2026-03-11', done: true }),
			entry({ id: 'f', on: '2026-03-09' }),
			entry({ id: 'g', on: '2026-06-01' })
		];
		expect(upcoming(list, '2026-03-10').map((e) => e.id)).toEqual(['a', 'b']);
		expect(upcoming(list, '2026-03-10', 90).map((e) => e.id)).toEqual(['a', 'b', 'g']);
	});

	it('überfällig sind nur offene Fristen', () => {
		const list = [
			entry({ id: 'a', kind: 'deadline', on: '2026-03-01' }),
			entry({ id: 'b', kind: 'ride', on: '2026-03-01' }),
			entry({ id: 'c', kind: 'deadline', on: '2026-03-01', done: true })
		];
		expect(overdue(list, '2026-03-10').map((e) => e.id)).toEqual(['a']);
	});

	it('erinnert an Fahrten morgen und Fristen in 7 Tagen und heute', () => {
		const list = [
			entry({ id: 'open', on: '2026-03-11' }),
			entry({ id: 'set', on: '2026-03-11', driverId: 'papa' }),
			entry({ id: 'later', on: '2026-03-12' }),
			entry({ id: 'week', kind: 'deadline', on: '2026-03-17' }),
			entry({ id: 'now', kind: 'deadline', on: '2026-03-10' }),
			entry({ id: 'done', kind: 'deadline', on: '2026-03-10', done: true })
		];
		expect(careReminders(list, '2026-03-10').map((r) => [r.kind, r.entry.id])).toEqual([
			['ride-open', 'open'],
			['ride', 'set'],
			['deadline', 'week'],
			['deadline', 'now']
		]);
		const r = careReminders(list, '2026-03-10').filter((x) => x.kind === 'deadline');
		expect(r.map((x) => (x.kind === 'deadline' ? x.days : -1))).toEqual([7, 0]);
	});

	it('schreibt das Pflegetagebuch nach Tagen mit Summe', () => {
		const text = diaryText('Oma Erna', [
			{
				kind: 'diary',
				on: '2026-03-02',
				time: '08:00',
				title: 'Beim Anziehen geholfen',
				minutes: 20
			},
			{ kind: 'diary', on: '2026-03-01', time: null, title: 'Einkauf', minutes: 45 },
			{
				kind: 'diary',
				on: '2026-03-02',
				time: '19:00',
				title: 'Tabletten gerichtet',
				minutes: null
			},
			{ kind: 'ride', on: '2026-03-02', time: null, title: 'Fahrt', minutes: 30 }
		]);
		expect(text).toBe(
			[
				'Pflegetagebuch Oma Erna',
				'',
				'01.03.2026',
				'– Einkauf (45 Min.)',
				'',
				'02.03.2026',
				'– 08:00 Beim Anziehen geholfen (20 Min.)',
				'– 19:00 Tabletten gerichtet',
				'',
				'Zusammen 65 Minuten an 2 Tagen.'
			].join('\n')
		);
		expect(diaryText('Oma', [])).toBe('Pflegetagebuch Oma\n\n– noch keine Einträge');
		expect(
			diaryText('Oma', [{ kind: 'diary', on: '2026-03-01', time: null, title: 'x', minutes: 5 }])
		).toContain('an 1 Tag.');
	});
});

describe('Gefährdete Kontakte (ON-12)', () => {
	const ev = (title: string, memberIds: string[] = []) => ({
		title,
		allDay: true,
		startDate: '2026-03-11',
		startAt: new Date(),
		memberIds
	});
	it('findet Termine nach Name im Titel oder Teilnahme', () => {
		const oma = { name: 'Oma', memberId: 'm-oma' };
		expect(eventTouches(ev('Besuch bei Oma'), oma)).toBe(true);
		expect(eventTouches(ev('Kaffee bei OMA!'), oma)).toBe(true);
		expect(eventTouches(ev('Omaha Reise'), oma)).toBe(false);
		expect(eventTouches(ev('Geburtstag', ['m-oma']), oma)).toBe(true);
		expect(eventTouches(ev('Uroma Gisela'), { name: 'Gisela', memberId: null })).toBe(true);
		expect(eventTouches(ev('Jörg'), { name: 'jörg', memberId: null })).toBe(true);
		expect(eventTouches(ev('Besuch'), { name: 'X', memberId: null })).toBe(false);
		expect(eventTouches(ev('Tante AxB'), { name: 'A.B', memberId: null })).toBe(false);
		expect(eventTouches(ev('Tante A.B kommt'), { name: 'A.B', memberId: null })).toBe(true);
	});
	it('baut Warnzeilen mit und ohne Termine', () => {
		const lines = vulnerableWarnings(
			'Ben',
			[
				{ name: 'Oma', memberId: null },
				{ name: 'Uropa', memberId: null }
			],
			[ev('Besuch bei Oma'), ev('Schwimmen')],
			() => 'Mi.'
		);
		expect(lines).toEqual([
			'Oma ist gefährdet – „Besuch bei Oma“ (Mi.) lieber verschieben, solange Ben krank ist.',
			'Uropa ist gefährdet – Besuche lieber verschieben, solange Ben krank ist.'
		]);
	});
});
