import { describe, expect, it } from 'vitest';
import {
	balanceLeft,
	dinnerHint,
	lowBalanceText,
	mealsSince,
	mensaOn,
	orderDue,
	type MensaPlanLike
} from './mensa';

const plan: MensaPlanLike = {
	memberId: 'ben',
	weekdays: [1, 3],
	fromTimetable: false,
	priceCents: 450,
	balanceCents: 2000,
	balanceDay: '2027-01-04',
	lowMeals: 3,
	orderWeekday: 4,
	orderTime: '12:00'
};

describe('Mensa (P21c)', () => {
	it('kennt die Mensa-Tage', () => {
		expect(mensaOn(plan, '2027-01-04', null, false)).toBe(true); // Mo
		expect(mensaOn(plan, '2027-01-05', null, false)).toBe(false); // Di
		expect(mensaOn(plan, '2027-01-04', null, true)).toBe(false); // frei
		// Aus dem Stundenplan: Unterricht bis 15:00 → Mensa, bis 12:15 → nicht
		const untis = { ...plan, fromTimetable: true };
		expect(mensaOn(untis, '2027-01-05', '15:00', false)).toBe(true);
		expect(mensaOn(untis, '2027-01-04', '12:15', false)).toBe(false);
		expect(mensaOn(untis, '2027-01-04', null, false)).toBe(true); // ohne Stundenplan: Wochentage
	});
	it('rechnet das Guthaben herunter', () => {
		const isMensa = (d: string) => mensaOn(plan, d, null, false);
		expect(mealsSince(plan, '2027-01-04', isMensa)).toBe(0);
		expect(mealsSince(plan, '2027-01-11', isMensa)).toBe(2); // Mo + Mi
		expect(mealsSince({ balanceDay: null }, '2027-01-11', isMensa)).toBe(0);
		expect(balanceLeft(plan, 2)).toEqual({ cents: 1100, meals: 2 });
		expect(balanceLeft(plan, 9)).toEqual({ cents: 0, meals: 0 });
		expect(balanceLeft({ ...plan, balanceCents: null }, 1)).toBeNull();
		expect(balanceLeft({ ...plan, priceCents: 0 }, 1)).toEqual({ cents: 2000, meals: null });
		expect(lowBalanceText('Ben', { cents: 1100, meals: 2 })).toBe(
			'Mensa-Guthaben von Ben: noch 11 Euro – das reicht noch für 2 Essen. Bitte aufladen.'
		);
	});
	it('erinnert am Bestelltag', () => {
		expect(orderDue(plan, '2027-01-07', '08:00')).toBe(true); // Do
		expect(orderDue(plan, '2027-01-07', '12:30')).toBe(false);
		expect(orderDue(plan, '2027-01-06', '08:00')).toBe(false);
		expect(orderDue({ ...plan, orderTime: null }, '2027-01-07', '20:00')).toBe(true);
		expect(orderDue({ ...plan, orderWeekday: null }, '2027-01-07', '08:00')).toBe(false);
	});
	it('passt das Abendessen an', () => {
		expect(dinnerHint([])).toBeNull();
		expect(dinnerHint(['Ben'])).toBe(
			'Ben isst mittags in der Mensa – abends reicht etwas Leichtes.'
		);
		expect(dinnerHint(['Ben', 'Lina', 'Tom'])).toBe(
			'Ben, Lina und Tom essen mittags in der Mensa – abends reicht etwas Leichtes.'
		);
	});
});
