import { describe, expect, it } from 'vitest';
import { hoursText, shiftCents, shiftMinutes, totalsByName } from './sitter-hours.js';
import { missing, taxDeadline, taxYear } from './tax-folder.js';

const at = (hm: string) => new Date(`2026-12-05T${hm}:00Z`);

describe('Babysitter-Stundenkonto', () => {
	it('rechnet Zeit und Betrag', () => {
		const s = { startAt: at('18:00'), endAt: at('21:15'), rateCents: 1400 };
		expect(shiftMinutes(s)).toBe(195);
		expect(shiftCents(s)).toBe(4550);
		expect(shiftMinutes({ startAt: at('21:00'), endAt: at('18:00') })).toBe(0);
		expect(hoursText(195)).toBe('3 Std. 15 Min.');
		expect(hoursText(120)).toBe('2 Std.');
		expect(hoursText(45)).toBe('45 Min.');
	});
	it('summiert je Babysitter und zeigt Offenes', () => {
		const t = totalsByName([
			{ name: 'Lea', startAt: at('18:00'), endAt: at('20:00'), rateCents: 1200, paidAt: null },
			{
				name: 'Lea',
				startAt: at('10:00'),
				endAt: at('11:30'),
				rateCents: 1200,
				paidAt: at('12:00')
			},
			{ name: 'Tom', startAt: at('18:00'), endAt: at('19:00'), rateCents: 1000, paidAt: null }
		]);
		expect(t).toEqual([
			{ name: 'Lea', shifts: 2, minutes: 210, cents: 4200, openCents: 2400 },
			{ name: 'Tom', shifts: 1, minutes: 60, cents: 1000, openCents: 1000 }
		]);
	});
});

describe('Steuer-Mappe', () => {
	it('Steuerjahr, Frist und was fehlt', () => {
		expect(taxYear('2027-03-10')).toBe(2026);
		expect(taxYear('2026-12-29')).toBe(2026);
		expect(taxDeadline(2026)).toBe('2027-07-31');
		const m = missing([{ category: 'wage' }], ['donations'], { childcare: 4200 });
		expect(m).not.toContain('wage');
		expect(m).not.toContain('donations');
		expect(m).not.toContain('childcare');
		expect(m).not.toContain('other');
		expect(m).toContain('insurance');
	});
});
