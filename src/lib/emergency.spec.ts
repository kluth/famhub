import { describe, expect, it } from 'vitest';
import { isTime, parseRecipientLines, requestText, waLink, waNumber } from './emergency';

describe('Notfall-Betreuung (P16)', () => {
	it('macht aus deutschen Nummern wa.me-Nummern', () => {
		expect(waNumber('0171 234 56 78')).toBe('491712345678');
		expect(waNumber('+49 (171) 2345678')).toBe('491712345678');
		expect(waNumber('0049 171 2345678')).toBe('491712345678');
		expect(waNumber('12')).toBeNull();
	});

	it('schreibt die Anfrage freundlich und mit Link', () => {
		const text = requestText({
			family: 'Familie Staffel',
			children: ['Pia', 'Ben', 'Ida'],
			when: 'heute',
			from: '14:00',
			to: '18:00',
			message: 'Kita schließt wegen Streik.',
			url: 'https://famhub.example/notfall/abc'
		});
		expect(text).toBe(
			'Hallo, hier Familie Staffel. Kannst du heute von 14:00 bis 18:00 Uhr auf Pia, Ben und Ida aufpassen?\n' +
				'Kita schließt wegen Streik.\n' +
				'Bitte kurz zu- oder absagen: https://famhub.example/notfall/abc'
		);
		expect(
			requestText({
				family: 'F',
				children: ['Pia'],
				when: 'morgen',
				from: '8:00',
				to: '9:00',
				message: null,
				url: 'u'
			})
		).toBe(
			'Hallo, hier F. Kannst du morgen von 8:00 bis 9:00 Uhr auf Pia aufpassen?\nBitte kurz zu- oder absagen: u'
		);
	});

	it('baut WhatsApp-Links mit und ohne Nummer', () => {
		expect(waLink('0171 2345678', 'Hi du')).toBe('https://wa.me/491712345678?text=Hi%20du');
		expect(waLink(null, 'Hi')).toBe('https://wa.me/?text=Hi');
	});

	it('liest Namen und Nummern aus freien Zeilen', () => {
		expect(
			parseRecipientLines('Oma Gisela, 0171 2345678\nTante Uli\n\nHerr Berg: +49 221 99 88')
		).toEqual([
			{ name: 'Oma Gisela', phone: '0171 2345678' },
			{ name: 'Tante Uli', phone: null },
			{ name: 'Herr Berg', phone: '+49 221 99 88' }
		]);
	});

	it('prüft Uhrzeiten', () => {
		expect(isTime('07:30')).toBe(true);
		expect(isTime('7:30')).toBe(false);
		expect(isTime('24:00')).toBe(false);
	});
});
