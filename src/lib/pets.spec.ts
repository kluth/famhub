import { describe, expect, it } from 'vitest';
import {
	dueSlots,
	formatRoutine,
	matchSlot,
	isPetSpecies,
	nextCare,
	parseRoutine,
	petCareState,
	sitterSheet,
	slotFromKey,
	slotKey
} from './pets';

describe('Haustiere (P20c)', () => {
	it('erkennt Tierarten', () => {
		expect(isPetSpecies('hund')).toBe(true);
		expect(isPetSpecies('constructor')).toBe(false);
	});

	it('liest den Tagesablauf', () => {
		const r = parseRoutine(
			'17:30 Gassi\n7.00 Uhr – Füttern\nquatsch\n25:00 x\n08:61 y\n  9:15: Wasser  '
		);
		expect(r).toEqual([
			{ time: '07:00', task: 'Füttern' },
			{ time: '09:15', task: 'Wasser' },
			{ time: '17:30', task: 'Gassi' }
		]);
		expect(formatRoutine(r)).toBe('07:00 Füttern\n09:15 Wasser\n17:30 Gassi');
		expect(
			parseRoutine(Array.from({ length: 12 }, (_, i) => `10:${10 + i} x`).join('\n'))
		).toHaveLength(10);
		expect(slotKey(r[0])).toBe('07:00 Füttern');
		expect(slotFromKey('07:00 Füttern')).toEqual(r[0]);
		expect(slotFromKey('kaputt')).toBeNull();
	});

	it('zeigt, was gerade dran ist', () => {
		const r = parseRoutine('07:00 Füttern\n12:30 Gassi\n17:30 Gassi');
		expect(dueSlots(r, [], '06:29')).toEqual([]);
		expect(dueSlots(r, [], '06:30')).toEqual([{ time: '07:00', task: 'Füttern', late: false }]);
		expect(dueSlots(r, [], '07:31')).toEqual([{ time: '07:00', task: 'Füttern', late: true }]);
		expect(dueSlots(r, [], '07:30')[0].late).toBe(false);
		expect(dueSlots(r, [], '09:00')).toEqual([{ time: '07:00', task: 'Füttern', late: true }]);
		expect(dueSlots(r, [], '09:01')).toEqual([]);
		expect(dueSlots(r, ['07:00 Füttern'], '07:10')).toEqual([]);
	});

	it('rechnet die nächste Vorsorge', () => {
		expect(nextCare({ title: 'Impfung', lastOn: '2025-03-31', months: 12, dueOn: null })).toBe(
			'2026-03-31'
		);
		expect(nextCare({ title: 'x', lastOn: '2025-03-31', months: null, dueOn: '2026-01-01' })).toBe(
			'2026-01-01'
		);
		expect(nextCare({ title: 'x', lastOn: null, months: 3, dueOn: null })).toBeNull();
		const c = (lastOn: string) => ({ title: 'Wurmkur', lastOn, months: 3, dueOn: null });
		expect(petCareState(c('2026-01-01'), '2026-04-01')).toBe('due');
		expect(petCareState(c('2026-01-01'), '2026-03-31')).toBe('soon');
		expect(petCareState(c('2026-01-01'), '2026-03-01')).toBe('soon');
		expect(petCareState(c('2026-01-01'), '2026-02-28')).toBe('ok');
		expect(
			petCareState({ title: 'x', lastOn: null, months: null, dueOn: null }, '2026-01-01')
		).toBe('unknown');
	});

	it('schreibt den Tiersitter-Zettel', () => {
		const text = sitterSheet({
			name: 'Bello',
			species: 'hund',
			routine: parseRoutine('07:00 Gassi\n18:00 Füttern'),
			notes: 'Zieht an der Leine',
			vetName: 'Tierarzt Dr. Wuff',
			vetPhone: '0221 123',
			chip: '276000',
			care: [
				{ title: 'Impfung', next: '2026-05-01' },
				{ title: 'Wurmkur', next: null }
			],
			contacts: [{ name: 'Mama', phone: '0151 1' }]
		});
		expect(text).toBe(
			[
				'🐕 Bello (Hund)',
				'',
				'Tagesablauf:',
				'– 07:00 Gassi',
				'– 18:00 Füttern',
				'',
				'Hinweise: Zieht an der Leine',
				'Chip: 276000',
				'',
				'Tierarzt: Tierarzt Dr. Wuff, 0221 123',
				'',
				'Steht an:',
				'– Impfung: 01.05.2026',
				'',
				'Wir sind erreichbar:',
				'– Mama: 0151 1'
			].join('\n')
		);
		const empty = sitterSheet({
			name: 'Mimi',
			species: 'katze',
			routine: [],
			notes: null,
			vetName: null,
			vetPhone: null,
			chip: null,
			care: [],
			contacts: []
		});
		expect(empty).toContain('– bitte ergänzen');
		expect(empty).toContain('Tierarzt: bitte ergänzen');
		expect(empty).not.toContain('Steht an');
		expect(empty).not.toContain('Chip');
	});
});

describe('Haustiere per Sprache', () => {
	const r = parseRoutine('07:00 Gassi\n07:30 Füttern\n12:30 Gassi\n17:30 Füttern\n21:30 Gassi');
	it('findet den gemeinten Eintrag', () => {
		expect(matchSlot(r, [], 'Füttern', '07:40')?.time).toBe('07:30');
		expect(matchSlot(r, [], 'Füttern', '16:00')?.time).toBe('17:30');
		expect(matchSlot(r, ['07:30 Füttern'], 'Füttern', '08:00')?.time).toBe('17:30');
		expect(matchSlot(r, [], 'Gassi', '13:00')?.time).toBe('12:30');
		expect(matchSlot(r, [], 'Gassi', '10:00')?.time).toBe('07:00');
		expect(matchSlot(r, [], 'Gassi', '11:45')?.time).toBe('12:30');
		expect(matchSlot(r, [], 'Katzenklo', '08:00')).toBeNull();
		expect(matchSlot(r, [], null, '21:00')?.time).toBe('21:30');
		expect(matchSlot(parseRoutine('08:00 Futter geben'), [], 'Füttern', '08:00')?.task).toBe(
			'Futter geben'
		);
	});
});
