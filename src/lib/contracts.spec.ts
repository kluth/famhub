import { describe, expect, it } from 'vitest';
import { cancelBy, contractTotals, currentEnd, monthlyCents } from './contracts.js';

const base = {
	amountCents: 1299,
	everyMonths: 1,
	endsOn: '2027-03-31',
	noticeDays: 91,
	renewMonths: 12
};

describe('Verträge', () => {
	it('rechnet auf den Monat um', () => {
		expect(monthlyCents(base)).toBe(1299);
		expect(monthlyCents({ amountCents: 12000, everyMonths: 12 })).toBe(1000);
		expect(monthlyCents({ amountCents: 1000, everyMonths: 3 })).toBe(333);
		expect(contractTotals([base, { ...base, amountCents: 12000, everyMonths: 12 }])).toEqual({
			monthCents: 2299,
			yearCents: 27588
		});
	});
	it('Laufzeit rollt weiter, Kündigung vor Ende', () => {
		expect(currentEnd(base, '2027-01-10')).toBe('2027-03-31');
		expect(currentEnd(base, '2027-04-02')).toBe('2028-03-31');
		expect(currentEnd({ ...base, renewMonths: 0 }, '2027-04-02')).toBe('2027-03-31');
		expect(currentEnd({ ...base, endsOn: null }, '2027-04-02')).toBeNull();
		expect(cancelBy(base, '2027-01-10')).toBe('2026-12-30');
		expect(cancelBy({ ...base, noticeDays: 0 }, '2027-01-10')).toBe('2027-03-31');
		expect(cancelBy({ ...base, endsOn: null }, '2027-01-10')).toBeNull();
	});
});
