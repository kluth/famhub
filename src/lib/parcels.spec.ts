import { describe, expect, it } from 'vitest';
import {
	cleanNumber,
	expectedText,
	guessCarrier,
	isCarrier,
	parcelsToday,
	parseDhl,
	trackingUrl
} from './parcels';

const TZ = 'Europe/Berlin';

describe('Sendungsnummern', () => {
	it('säubern', () => {
		expect(cleanNumber(' 0034 0434-1612 3456 7890 ')).toBe('00340434161234567890');
		expect(cleanNumber('1z999aa10123456784')).toBe('1Z999AA10123456784');
		expect(cleanNumber('abc')).toBeNull();
		expect(cleanNumber('<script>')).toBeNull();
	});

	it('Dienst raten', () => {
		expect(guessCarrier('1Z999AA10123456784')).toBe('ups');
		expect(guessCarrier('TBA123456789012')).toBe('amazon');
		expect(guessCarrier('H1001990123456789012')).toBe('hermes');
		expect(guessCarrier('JJD000390007882948282')).toBe('dhl');
		expect(guessCarrier('00340434161234567890')).toBe('dhl');
		expect(guessCarrier('RR123456785DE')).toBe('dhl');
		expect(guessCarrier('123456789012')).toBe('dhl');
		expect(guessCarrier('01234567890123')).toBe('dpd');
		expect(guessCarrier('12345678901')).toBe('gls');
		expect(guessCarrier('ZB4KQ2X9')).toBe('gls');
		expect(guessCarrier('12345678')).toBe('other');
		expect(isCarrier('dhl')).toBe(true);
		expect(isCarrier('toString')).toBe(false);
	});

	it('Links zur Sendungsverfolgung', () => {
		expect(trackingUrl('dhl', '123456789012')).toContain('piececode=123456789012');
		expect(trackingUrl('dpd', '01234567890123')).toBe(
			'https://tracking.dpd.de/status/de_DE/parcel/01234567890123'
		);
		expect(trackingUrl('amazon', 'TBA123456789012')).toBeNull();
		expect(trackingUrl('other', 'X')).toBeNull();
	});
});

describe('DHL-Antwort', () => {
	const ship = (status: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
		shipments: [{ id: '1', status, ...extra }]
	});

	it('in Zustellung mit Zeitfenster', () => {
		const r = parseDhl(
			ship(
				{
					statusCode: 'transit',
					status: 'In Zustellung',
					description: 'Die Sendung wurde in das Zustellfahrzeug geladen.',
					location: { address: { addressLocality: 'Musterstadt' } }
				},
				{
					estimatedDeliveryTimeFrame: {
						estimatedFrom: '2026-12-23T09:00:00Z',
						estimatedThrough: '2026-12-23T12:00:00Z'
					}
				}
			)
		)!;
		expect(r.status).toBe('out');
		expect(r.statusText).toBe('Die Sendung wurde in das Zustellfahrzeug geladen.');
		expect(r.location).toBe('Musterstadt');
		expect(r.expectedFrom?.toISOString()).toBe('2026-12-23T09:00:00.000Z');
		expect(r.expectedTo?.toISOString()).toBe('2026-12-23T12:00:00.000Z');
		expect(r.deliveredAt).toBeNull();
	});

	it('Zustand je Code', () => {
		expect(parseDhl(ship({ statusCode: 'pre-transit' }))!.status).toBe('pre');
		expect(parseDhl(ship({ statusCode: 'transit', status: 'Im Paketzentrum' }))!.status).toBe(
			'transit'
		);
		expect(parseDhl(ship({ statusCode: 'failure' }))!.status).toBe('failed');
		expect(parseDhl(ship({ statusCode: 'seltsam' }))!.status).toBe('unknown');
		const done = parseDhl(
			ship({
				statusCode: 'delivered',
				status: 'Zugestellt in Packstation 123',
				timestamp: '2026-12-23T10:15:00Z'
			})
		)!;
		expect(done.status).toBe('delivered');
		expect(done.deliveredAt?.toISOString()).toBe('2026-12-23T10:15:00.000Z');
		expect(
			parseDhl(ship({}, { estimatedTimeOfDelivery: '2026-12-24T08:00:00Z' }))!.expectedFrom
		).toEqual(new Date('2026-12-24T08:00:00Z'));
		expect(parseDhl({ shipments: [] })).toBeNull();
		expect(parseDhl('nope')).toBeNull();
	});
});

describe('Anzeige', () => {
	it('erwartet', () => {
		const from = new Date('2026-12-23T09:00:00Z');
		const to = new Date('2026-12-23T13:00:00Z');
		expect(expectedText(from, to, TZ, '2026-12-23', '2026-12-24')).toBe('heute 10:00–14:00');
		expect(expectedText(from, null, TZ, '2026-12-22', '2026-12-23')).toBe('morgen');
		expect(expectedText(from, null, TZ, '2026-12-20', '2026-12-21')).toBe('Mi 23.12.');
		expect(expectedText(null, null, TZ, '2026-12-20', '2026-12-21')).toBeNull();
	});

	it('was heute zählt', () => {
		const base = { statusText: null, expectedFrom: null, deliveredAt: null };
		const r = parcelsToday(
			[
				{ ...base, id: '1', label: 'Schuhe', carrier: 'dhl', status: 'out' },
				{
					...base,
					id: '2',
					label: null,
					carrier: 'dpd',
					status: 'transit',
					expectedFrom: new Date('2026-12-23T09:00:00Z')
				},
				{
					...base,
					id: '3',
					label: 'Buch',
					carrier: 'dhl',
					status: 'delivered',
					statusText: 'Packstation',
					deliveredAt: new Date('2026-12-23T08:00:00Z')
				},
				{
					...base,
					id: '4',
					label: 'Alt',
					carrier: 'dhl',
					status: 'delivered',
					deliveredAt: new Date('2026-12-20T08:00:00Z')
				},
				{
					...base,
					id: '5',
					label: 'Später',
					carrier: 'dhl',
					status: 'transit',
					expectedFrom: new Date('2026-12-25T09:00:00Z')
				}
			],
			TZ,
			'2026-12-23'
		);
		expect(r).toEqual({
			out: ['Schuhe'],
			expected: ['Paket von DPD'],
			arrived: [{ name: 'Buch', where: 'Packstation' }]
		});
	});

	it('Geschenk: am Tablet ohne Inhalt', () => {
		const gift = {
			id: 'g',
			label: 'Lego Feuerwehr',
			carrier: 'dhl',
			status: 'out',
			statusText: null,
			expectedFrom: null,
			deliveredAt: null,
			gift: true
		};
		expect(parcelsToday([gift], TZ, '2026-12-23').out).toEqual(['Paket von DHL']);
	});
});
