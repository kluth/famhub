import { describe, expect, it } from 'vitest';
import {
	budgetAnswer,
	euroText,
	guessExpenseCategory,
	monthSummary,
	parseAmount,
	parseSpending,
	spendingAnswer
} from './money';

describe('Beträge', () => {
	it('liest übliche Schreibweisen', () => {
		expect(parseAmount('34,20')).toBe(3420);
		expect(parseAmount('34.2')).toBe(3420);
		expect(parseAmount('34 €')).toBe(3400);
		expect(parseAmount('1.234,50')).toBe(123450);
		expect(parseAmount('7 Euro')).toBe(700);
	});
	it('lehnt Unsinn ab', () => {
		expect(parseAmount('')).toBeNull();
		expect(parseAmount('abc')).toBeNull();
		expect(parseAmount('0')).toBeNull();
		expect(parseAmount('99999999')).toBeNull();
		expect(parseAmount('12,345')).toBeNull();
	});
});

describe('Ausgaben per Sprache', () => {
	it('„Rewe 34,20“ und Varianten', () => {
		expect(parseSpending('Rewe 34,20')).toEqual({ store: 'Rewe', cents: 3420 });
		expect(parseSpending('Rewe, 34,20 Euro.')).toEqual({ store: 'Rewe', cents: 3420 });
		expect(parseSpending('Bei dm 12 Euro 50 ausgegeben')).toEqual({ store: 'Dm', cents: 1250 });
		expect(parseSpending('Ich habe 23,90 bei Aldi bezahlt')).toEqual({
			store: 'Aldi',
			cents: 2390
		});
		expect(parseSpending('Tankstelle 60 Euro')).toEqual({ store: 'Tankstelle', cents: 6000 });
		expect(parseSpending('Wir haben 8 € beim Bäcker ausgegeben')).toEqual({
			store: 'Bäcker',
			cents: 800
		});
	});
	it('keine Verwechslung mit Timern, Punkten und Fragen', () => {
		expect(parseSpending('Stell einen Timer auf 10')).toBeNull();
		expect(parseSpending('Timer 10,5')).toBeNull();
		expect(parseSpending('Fieber 38,50')).toBeNull();
		expect(parseSpending('Paula 38,5')).toBeNull();
		expect(parseSpending('Lina 5 Punkte')).toBeNull();
		expect(parseSpending('Rewe 34')).toBeNull();
		expect(parseSpending('Wie viel ist 3,5')).toBeNull();
		expect(parseSpending('Der große neue Supermarkt am Eck 12,50')).toBeNull();
	});
});

describe('Kategorien', () => {
	it('rät nach dem Laden', () => {
		expect(guessExpenseCategory('Rewe')).toBe('lebensmittel');
		expect(guessExpenseCategory('dm')).toBe('drogerie');
		expect(guessExpenseCategory('IKEA')).toBe('haushalt');
		expect(guessExpenseCategory('Aral')).toBe('mobil');
		expect(guessExpenseCategory('Zoo')).toBe('freizeit');
		expect(guessExpenseCategory('Onkel Heinz')).toBe('sonstiges');
	});
});

const rows = [
	{ day: '2026-12-02', amountCents: 5000, store: 'Rewe', category: 'lebensmittel' },
	{ day: '2026-12-10', amountCents: 2000, store: 'dm', category: 'drogerie' },
	{ day: '2026-12-11', amountCents: 3000, store: 'Rewe', category: 'lebensmittel' },
	{ day: '2026-11-30', amountCents: 9900, store: 'Rewe', category: 'lebensmittel' }
];

describe('Monatsübersicht', () => {
	it('Summe, Kategorien, Läden, Rest pro Tag', () => {
		const sum = monthSummary(rows, '2026-12', 20000, '2026-12-22');
		expect(sum.totalCents).toBe(10000);
		expect(sum.byCategory).toEqual([
			{ key: 'lebensmittel', label: 'Lebensmittel', cents: 8000 },
			{ key: 'drogerie', label: 'Drogerie', cents: 2000 }
		]);
		expect(sum.byStore[0]).toEqual({ store: 'Rewe', cents: 8000 });
		expect(sum.leftCents).toBe(10000);
		// 22. bis 31. = 10 Tage
		expect(sum.perDayCents).toBe(1000);
	});
	it('ohne Budget kein Rest; anderer Monat kein Tagesbetrag', () => {
		expect(monthSummary(rows, '2026-12', null, '2026-12-22').leftCents).toBeNull();
		expect(monthSummary(rows, '2026-11', 5000, '2026-12-22').perDayCents).toBeNull();
	});
	it('Ansagen', () => {
		expect(budgetAnswer(monthSummary(rows, '2026-12', 20000, '2026-12-22'))).toBe(
			'Diesen Monat habt ihr 100 Euro ausgegeben, davon 80 Euro für Lebensmittel. Vom Budget sind noch 100 Euro übrig – etwa 10 Euro pro Tag.'
		);
		expect(budgetAnswer(monthSummary(rows, '2026-12', 8000, '2026-12-22'))).toBe(
			'Diesen Monat habt ihr 100 Euro ausgegeben, davon 80 Euro für Lebensmittel. Das sind 20 Euro über dem Budget.'
		);
		expect(budgetAnswer(monthSummary([], '2026-12', null, '2026-12-22'))).toBe(
			'Diesen Monat ist noch nichts eingetragen.'
		);
		expect(budgetAnswer(monthSummary([], '2026-12', 50000, '2026-12-22'))).toBe(
			'Diesen Monat ist noch nichts eingetragen. Das Budget sind 500 Euro.'
		);
		const sum = monthSummary(rows, '2026-12', 20000, '2026-12-22');
		expect(spendingAnswer('Rewe', 3420, sum)).toBe(
			'Notiert: 34,20 Euro bei Rewe. Vom Budget sind noch 100 Euro übrig.'
		);
		expect(spendingAnswer('Rewe', 3420, monthSummary(rows, '2026-12', null, '2026-12-22'))).toBe(
			'Notiert: 34,20 Euro bei Rewe. Diesen Monat sind es 100 Euro.'
		);
		expect(euroText(-150)).toBe('minus 1,50 Euro');
	});
});
