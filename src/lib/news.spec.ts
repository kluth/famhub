import { describe, expect, it } from 'vitest';
import { NEWS, unreadNews } from './news';

describe('Was ist neu?', () => {
	it('zeigt nur Einträge nach dem Lesen, neueste zuerst', () => {
		const news = [
			{ date: '2026-12-27', title: 'B', text: '' },
			{ date: '2026-12-20', title: 'A', text: '' }
		];
		expect(unreadNews(new Date('2026-12-01T00:00:00Z'), news).map((n) => n.title)).toEqual([
			'B',
			'A'
		]);
		expect(unreadNews(new Date('2026-12-21T08:00:00Z'), news).map((n) => n.title)).toEqual(['B']);
		expect(unreadNews(new Date('2026-12-27T08:00:00Z'), news)).toEqual([]);
	});
	it('Einträge sind absteigend sortiert und haben gültige Daten', () => {
		const dates = NEWS.map((n) => n.date);
		expect([...dates].sort().reverse()).toEqual(dates);
		for (const d of dates) expect(Number.isNaN(Date.parse(d))).toBe(false);
	});
});
