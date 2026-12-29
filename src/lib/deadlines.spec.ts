import { describe, expect, it } from 'vitest';
import {
	LEAD_PRESETS,
	addMonths,
	daysUntil,
	deadlineTone,
	dueLabel,
	leadPreset,
	leadValue,
	needsSignature,
	nextDue,
	reminderLead,
	reminderText,
	upcoming
} from './deadlines';

const TODAY = '2026-12-22';

describe('Fristen', () => {
	it('erkennt Zettel zum Unterschreiben', () => {
		expect(needsSignature({ title: 'Abschnitt Ausflug', icon: '📝' })).toBe(true);
		expect(needsSignature({ title: 'Rückmeldung Elternabend', icon: '📌' })).toBe(true);
		expect(needsSignature({ title: 'Irgendwas', icon: '✍️' })).toBe(true);
		expect(needsSignature({ title: 'TÜV Auto', icon: '🚗' })).toBe(false);
	});

	it('zählt Tage bis zur Frist', () => {
		expect(daysUntil(TODAY, '2026-12-22')).toBe(0);
		expect(daysUntil(TODAY, '2027-01-01')).toBe(10);
		expect(daysUntil(TODAY, '2026-12-20')).toBe(-2);
		// Zeitumstellung spielt keine Rolle
		expect(daysUntil('2027-03-27', '2027-03-29')).toBe(2);
	});

	it('färbt nach Dringlichkeit', () => {
		expect(deadlineTone(TODAY, '2026-12-21')).toBe('overdue');
		expect(deadlineTone(TODAY, '2026-12-22')).toBe('soon');
		expect(deadlineTone(TODAY, '2026-12-29')).toBe('soon');
		expect(deadlineTone(TODAY, '2026-12-30')).toBe('later');
	});

	it('beschreibt die Fälligkeit', () => {
		expect(dueLabel(TODAY, '2026-12-19')).toBe('seit 3 Tagen überfällig');
		expect(dueLabel(TODAY, '2026-12-21')).toBe('seit gestern überfällig');
		expect(dueLabel(TODAY, TODAY)).toBe('heute');
		expect(dueLabel(TODAY, '2026-12-23')).toBe('morgen');
		expect(dueLabel(TODAY, '2026-12-24')).toBe('in 2 Tagen');
		expect(dueLabel(TODAY, '2027-02-19')).toBe('in 59 Tagen');
		expect(dueLabel(TODAY, '2027-02-20')).toBe('in 2 Monaten');
		expect(dueLabel(TODAY, '2028-12-01')).toBe('in 23 Monaten');
		expect(dueLabel(TODAY, '2036-12-22')).toBe('in 10 Jahren');
	});

	it('verschiebt um Monate und kappt am Monatsende', () => {
		expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
		expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
		expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
		expect(addMonths('2026-12-22', 120)).toBe('2036-12-22');
		expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
		expect(nextDue('2026-12-22', 24)).toBe('2028-12-22');
		expect(nextDue('2026-12-22', null)).toBe(null);
		expect(nextDue('2026-12-22', 0)).toBe(null);
	});

	it('kennt die Vorlauf-Voreinstellungen', () => {
		expect(leadPreset('7,1')?.days).toEqual([7, 1]);
		expect(leadPreset('5')).toBe(null);
		expect(leadValue([90, 30, 7])).toBe('90,30,7');
		expect(leadValue([2])).toBe('30,7,1');
		expect(LEAD_PRESETS.map((p) => p.value)).toEqual(['1', '7,1', '30,7,1', '90,30,7']);
	});

	it('erinnert genau an den Vorlauf-Tagen und am Tag selbst', () => {
		const d = { due: '2027-01-21', leadDays: [30, 7, 1] };
		expect(reminderLead('2026-12-22', d)).toBe(30);
		expect(reminderLead('2026-12-23', d)).toBe(null);
		expect(reminderLead('2027-01-14', d)).toBe(7);
		expect(reminderLead('2027-01-20', d)).toBe(1);
		expect(reminderLead('2027-01-21', d)).toBe(0);
		expect(reminderLead('2027-01-22', d)).toBe(null);
	});

	it('formuliert die Erinnerung', () => {
		const d = { title: 'Reisepass Lina', icon: '🛂', due: '2027-01-21', leadDays: [7] };
		expect(reminderText('2027-01-14', d, null)).toEqual({
			title: '🛂 Reisepass Lina',
			body: 'Fällig in 7 Tagen – am 21.1.2027'
		});
		expect(reminderText('2027-01-21', d, 'Lina')).toEqual({
			title: '🛂 Reisepass Lina (Lina)',
			body: 'Heute fällig (21.1.2027)'
		});
	});

	it('listet bald fällige offene Fristen', () => {
		const list = [
			{ id: 'a', due: '2027-01-10', doneAt: null },
			{ id: 'b', due: '2026-12-20', doneAt: null },
			{ id: 'c', due: '2026-12-24', doneAt: new Date() },
			{ id: 'd', due: '2026-12-25', doneAt: null }
		];
		expect(upcoming(list, TODAY).map((d) => d.id)).toEqual(['b', 'd']);
		expect(upcoming(list, TODAY, 30).map((d) => d.id)).toEqual(['b', 'd', 'a']);
	});
});
