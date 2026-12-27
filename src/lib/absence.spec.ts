import { describe, expect, it } from 'vitest';
import { absentDays, assigneeOn, excuseText, sickWeekdays, whoStaysHome } from './absence.js';
import type { ChoreRule } from '#lib/chores/schedule.js';

const rotating: ChoreRule = {
	recurrence: 'daily',
	weekdays: [],
	assignment: 'rotating',
	assigneeIds: ['a', 'b', 'c']
};

describe('Abwesenheit wirkt überall (P7)', () => {
	it('lässt bei rotierenden Aufgaben die nächste Person einspringen', () => {
		const day = '2026-03-02';
		const base = assigneeOn(rotating, day, new Set())!;
		expect(base.standInFor).toBeNull();
		const away = assigneeOn(rotating, day, new Set([base.memberId!]))!;
		expect(away.standInFor).toBe(base.memberId);
		expect(away.memberId).not.toBe(base.memberId);
		// Fehlen alle, bleibt die eingeteilte Person
		expect(assigneeOn(rotating, day, new Set(['a', 'b', 'c']))).toEqual(base);
		expect(assigneeOn({ ...rotating, assignment: 'each' }, day, new Set())).toBeNull();
	});

	it('zählt Abwesenheitstage im Fenster', () => {
		const list = [
			{ memberId: 'a', fromDay: '2026-03-01', toDay: '2026-03-03', reason: 'sick' },
			{ memberId: 'b', fromDay: '2026-03-02', toDay: '2026-03-02', reason: 'off' }
		];
		expect([...absentDays(list, 'a', '2026-03-02', '2026-03-10')]).toEqual([
			'2026-03-02',
			'2026-03-03'
		]);
	});

	it('zählt Kinderkrankentage nur werktags und nur „krank“', () => {
		const list = [
			// Fr 6.3. bis Di 10.3. = Fr, Mo, Di
			{ memberId: 'a', fromDay: '2026-03-06', toDay: '2026-03-10', reason: 'sick' },
			{ memberId: 'a', fromDay: '2026-04-01', toDay: '2026-04-03', reason: 'vacation' },
			{ memberId: 'a', fromDay: '2025-12-30', toDay: '2026-01-02', reason: 'sick' }
		];
		expect(sickWeekdays(list, 'a', 2026)).toBe(3 + 2);
		expect(sickWeekdays(list, 'a', 2026, (d) => d === '2026-01-01')).toBe(4);
	});

	it('schreibt Krankmeldung und Entschuldigung', () => {
		const today = excuseText({
			kind: 'today',
			child: 'Lina',
			from: '2026-03-02',
			to: '2026-03-02',
			toName: 'Frau Berg',
			signer: 'Anna Muster',
			group: 'Klasse 2b'
		});
		expect(today.subject).toBe('Krankmeldung Lina');
		expect(today.body).toContain('Guten Tag Frau Berg,');
		expect(today.body).toContain('Lina (Klasse 2b) ist krank und kann am 2.3.2026');
		const later = excuseText({
			kind: 'excuse',
			child: 'Lina',
			from: '2026-03-02',
			to: '2026-03-04',
			signer: 'Anna'
		});
		expect(later.body).toContain('vom 2.3.2026 bis 4.3.2026 wegen Krankheit');
	});

	it('schlägt vor, wer zu Hause bleibt', () => {
		const mama = { memberId: 'm', name: 'Mama', busy: 3, used: 2 };
		const papa = { memberId: 'p', name: 'Papa', busy: 1, used: 5 };
		expect(whoStaysHome([mama, papa])!.pick.name).toBe('Papa');
		expect(whoStaysHome([mama, papa])!.why).toBe('Papa hat einen Termin, Mama 3 Termine.');
		const tie = whoStaysHome([mama, { ...papa, busy: 3 }])!;
		expect(tie.pick.name).toBe('Mama');
		expect(tie.why).toContain('erst 2 Kinderkrankentage');
		expect(whoStaysHome([])).toBeNull();
	});
});
