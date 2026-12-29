import { describe, expect, it } from 'vitest';
import {
	daysLeft,
	leftLabel,
	reminderDue,
	sortVouchers,
	voucherName,
	voucherSpeech,
	voucherState
} from './vouchers';

const T = '2026-12-29';
const v = (
	title: string,
	expiresOn: string | null,
	over: Partial<{ fromName: string | null; usedOn: string | null }> = {}
) => ({
	title,
	fromName: 'Oma',
	expiresOn,
	usedOn: null,
	...over
});

describe('Geschenk-Gutscheine', () => {
	it('kennt Restzeit und Zustand', () => {
		expect(daysLeft(v('Kino', '2027-01-03'), T)).toBe(5);
		expect(daysLeft(v('Kino', null), T)).toBeNull();
		expect(voucherState(v('Kino', '2027-01-05'), T)).toBe('soon');
		expect(voucherState(v('Kino', '2027-01-06'), T)).toBe('open');
		expect(voucherState(v('Kino', '2026-12-28'), T)).toBe('expired');
		expect(voucherState(v('Kino', null), T)).toBe('open');
		expect(voucherState(v('Kino', '2026-12-28', { usedOn: T }), T)).toBe('used');
	});

	it('beschriftet', () => {
		expect(voucherName(v('Kino', null))).toBe('Kino von Oma');
		expect(voucherName(v('Eis', null, { fromName: null }))).toBe('Eis');
		expect(leftLabel(v('K', T), T)).toBe('läuft heute ab');
		expect(leftLabel(v('K', '2026-12-30'), T)).toBe('läuft morgen ab');
		expect(leftLabel(v('K', '2027-01-08'), T)).toBe('noch 10 Tage');
		expect(leftLabel(v('K', '2026-12-01'), T)).toBe('abgelaufen');
		expect(leftLabel(v('K', null), T)).toBe('ohne Ablaufdatum');
		expect(leftLabel(v('K', null, { usedOn: T }), T)).toBe('eingelöst');
	});

	it('sortiert: bald ablaufend, offen, abgelaufen, eingelöst', () => {
		const list = [
			v('Eingelöst', '2027-01-01', { usedOn: T }),
			v('Ohne', null),
			v('Alt', '2026-01-01'),
			v('Bald', '2027-01-02'),
			v('Später', '2027-06-01')
		];
		expect(sortVouchers(list, T).map((x) => x.title)).toEqual([
			'Bald',
			'Später',
			'Ohne',
			'Alt',
			'Eingelöst'
		]);
	});

	it('erinnert 30 und 7 Tage vorher, je einmal', () => {
		const r = (expiresOn: string, remindedDays: number | null, usedOn: string | null = null) =>
			reminderDue({ ...v('Kino', expiresOn, { usedOn }), remindedDays }, T);
		expect(r('2027-03-01', null)).toBeNull();
		expect(r('2027-01-20', null)).toBe(30);
		expect(r('2027-01-20', 30)).toBeNull();
		expect(r('2027-01-03', 30)).toBe(7);
		expect(r('2027-01-03', null)).toBe(7);
		expect(r('2027-01-03', 7)).toBeNull();
		expect(r('2026-12-01', null)).toBeNull();
		expect(r('2027-01-03', null, T)).toBeNull();
		expect(reminderDue({ ...v('Kino', null), remindedDays: null }, T)).toBeNull();
	});

	it('sagt offene Gutscheine an', () => {
		expect(voucherSpeech([], T)).toBe('Gerade gibt es keine offenen Gutscheine.');
		expect(voucherSpeech([v('Kino', '2027-01-03'), v('Eis', null, { fromName: 'Opa' })], T)).toBe(
			'Offen sind: Kino von Oma (noch 5 Tage), Eis von Opa.'
		);
		expect(voucherSpeech([v('Kino', '2027-06-03')], T)).toBe('Offen ist: Kino von Oma.');
		const many = ['A', 'B', 'C', 'D', 'E', 'F'].map((t) => v(t, null));
		expect(voucherSpeech(many, T)).toMatch(/und 2 weitere\.$/);
	});
});
