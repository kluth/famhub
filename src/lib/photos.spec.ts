import { describe, expect, it } from 'vitest';
import { centerSquare, durationMs, fitInside, shuffled, sniffImage } from './photos';
import { saverDue, saverLines } from './screensaver';

describe('sniffImage', () => {
	it('erkennt JPEG, PNG und WebP an den ersten Bytes', () => {
		expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
		expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
			'image/png'
		);
		expect(sniffImage(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
	});

	it('lehnt alles andere ab, auch SVG und abgeschnittene Dateien', () => {
		expect(sniffImage(new TextEncoder().encode('<svg onload="x"/>'))).toBeNull();
		expect(sniffImage(new Uint8Array([0xff, 0xd8]))).toBeNull();
		expect(sniffImage(new TextEncoder().encode('RIFF\0\0\0\0WAVE'))).toBeNull();
		expect(sniffImage(new Uint8Array())).toBeNull();
	});

	it('braucht die ganze Signatur, nicht nur einen Teil', () => {
		expect(sniffImage(new Uint8Array([0xff, 0xd8, 0x00]))).toBeNull();
		expect(sniffImage(new Uint8Array([0x00, 0xd8, 0xff]))).toBeNull();
		expect(sniffImage(new Uint8Array([0xff, 0x00, 0xff]))).toBeNull();
		expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x00]))).toBeNull();
		expect(sniffImage(new Uint8Array([0x89, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]))).toBeNull();
		expect(sniffImage(new TextEncoder().encode('RIFX\0\0\0\0WEBP'))).toBeNull();
		expect(sniffImage(new TextEncoder().encode('RIFF\0\0\0\0WEBX'))).toBeNull();
		expect(sniffImage(new TextEncoder().encode('RIFF\0\0\0WEBP'))).toBeNull();
	});
});

describe('Bildgrößen', () => {
	it('passt ein, ohne zu vergrößern', () => {
		expect(fitInside(4000, 3000, 1920)).toEqual({ width: 1920, height: 1440 });
		expect(fitInside(3000, 4000, 1920)).toEqual({ width: 1440, height: 1920 });
		expect(fitInside(800, 600, 1920)).toEqual({ width: 800, height: 600 });
	});

	it('schneidet das Vorschaubild aus der Mitte', () => {
		expect(centerSquare(800, 600)).toEqual({ x: 100, y: 0, size: 600 });
		expect(centerSquare(600, 800)).toEqual({ x: 0, y: 100, size: 600 });
	});
});

describe('shuffled', () => {
	it('mischt, ohne etwas zu verlieren oder die Vorlage zu ändern', () => {
		const list = [1, 2, 3, 4, 5];
		const out = shuffled(list, () => 0);
		expect(out).toEqual([2, 3, 4, 5, 1]);
		expect(list).toEqual([1, 2, 3, 4, 5]);
		expect([...shuffled(list)].sort()).toEqual(list);
		// Zufall knapp unter 1: jedes Element bleibt, wo es ist
		expect(shuffled(list, () => 0.999)).toEqual(list);
		expect(shuffled(list, () => 0.5)).toEqual([1, 4, 2, 5, 3]);
	});
});

describe('durationMs', () => {
	it('liest Google-Dauern mit Grenzen', () => {
		expect(durationMs('5s', 1000)).toBe(5000);
		expect(durationMs('0.5s', 1000)).toBe(500);
		expect(durationMs('0.01s', 1000)).toBe(500);
		expect(durationMs('3600s', 1000)).toBe(60_000);
		expect(durationMs(undefined, 1234)).toBe(1234);
		expect(durationMs('fünf', 1234)).toBe(1234);
		expect(durationMs('x5s', 1234)).toBe(1234);
		expect(durationMs('5sx', 1234)).toBe(1234);
		expect(durationMs('', 1234)).toBe(1234);
	});
});

describe('saverDue', () => {
	const base = { idleMs: 5 * 60_000, minutes: 5, photos: 3, night: false };
	it('startet nach der Wartezeit, nur mit Fotos und nicht nachts', () => {
		expect(saverDue(base)).toBe(true);
		expect(saverDue({ ...base, idleMs: 5 * 60_000 - 1 })).toBe(false);
		expect(saverDue({ ...base, photos: 0 })).toBe(false);
		expect(saverDue({ ...base, night: true })).toBe(false);
		expect(saverDue({ ...base, minutes: 0, idleMs: 1e9 })).toBe(false);
	});
});

describe('saverLines', () => {
	const tz = 'Europe/Berlin';
	const now = new Date('2026-12-21T13:00:00Z'); // 14:00 in Berlin
	const ev = (title: string, iso: string, allDay = false) => ({
		title,
		allDay,
		startDate: allDay ? iso : null,
		startAt: new Date(allDay ? `${iso}T00:00:00Z` : iso)
	});

	it('Müll zuerst, dann die nächsten Termine heute, dann ganztägige', () => {
		const lines = saverLines({
			events: [
				ev('Fußball', '2026-12-21T16:30:00Z'),
				ev('Zahnarzt', '2026-12-21T09:00:00Z'),
				ev('Ferien', '2026-12-21', true),
				ev('Klavier', '2026-12-21T15:00:00Z'),
				ev('Morgen', '2026-12-22T09:00:00Z'),
				ev('Jetzt', '2026-12-21T13:00:00Z'),
				ev('Urlaub ab morgen', '2026-12-22', true)
			],
			waste: 'Morgen rausstellen: Papier',
			now,
			timeZone: tz,
			max: 4
		});
		expect(lines).toEqual([
			'Morgen rausstellen: Papier',
			'16:00 Klavier',
			'17:30 Fußball',
			'Heute: Ferien'
		]);
	});

	it('höchstens drei Zeilen, leer ohne alles', () => {
		const events = ['a', 'b', 'c', 'd'].map((t, i) => ev(t, `2026-12-21T1${4 + i}:00:00Z`));
		expect(saverLines({ events, waste: null, now, timeZone: tz })).toHaveLength(3);
		expect(saverLines({ events: [], waste: null, now, timeZone: tz })).toEqual([]);
	});
});
