import { describe, expect, it } from 'vitest';
import { deviceWarnings, parseStatus, type DeviceStatus } from './device-health';

const now = new Date('2026-12-27T10:00:00Z');
const status = (o: Partial<DeviceStatus> = {}): DeviceStatus => ({
	battery: { level: 60, charging: true },
	checks: { secure: true, camera: true, microphone: true },
	fully: true,
	agent: 'Fully 1.55',
	...o
});

describe('parseStatus', () => {
	it('liest nur Bekanntes, begrenzt Werte', () => {
		expect(
			parseStatus({
				battery: { level: 140.4, charging: 'ja' },
				checks: { camera: false, evil: true, microphone: 'x' },
				fully: true,
				agent: 'a'.repeat(300)
			})
		).toEqual({
			battery: { level: 100, charging: false },
			checks: { camera: false },
			fully: true,
			agent: 'a'.repeat(200)
		});
		expect(parseStatus(null)).toBeNull();
		expect(parseStatus({ battery: { level: 'voll' } })?.battery).toBeNull();
	});
});

describe('deviceWarnings', () => {
	it('alles gut', () => {
		expect(deviceWarnings('Küche', status(), status(), now, now, 11)).toEqual([]);
	});
	it('Akku leer und nicht am Strom → Mitteilung, einmal am Tag', () => {
		const w = deviceWarnings(
			'Küche',
			status({ battery: { level: 12, charging: false } }),
			null,
			now,
			now,
			11
		);
		expect(w).toEqual([expect.objectContaining({ key: 'battery-low:2026-12-27', push: true })]);
		expect(w[0].text).toContain('12 %');
	});
	it('dauernd 100 % am Strom → Hinweis Akkuschutz, keine Mitteilung', () => {
		const w = deviceWarnings(
			'Küche',
			status({ battery: { level: 100, charging: true } }),
			null,
			now,
			now,
			11
		);
		expect(w).toEqual([expect.objectContaining({ key: 'battery-full', push: false })]);
		expect(w[0].text).toContain('Akku schützen');
	});
	it('Selbsttest: vorher ok, jetzt nicht → Mitteilung, mit Update-Hinweis', () => {
		const w = deviceWarnings(
			'Küche',
			status({ checks: { camera: false }, agent: 'Fully 1.56' }),
			status(),
			now,
			now,
			11
		);
		expect(w).toEqual([
			expect.objectContaining({ key: 'check:camera:Fully 1.56', level: 'bad', push: true })
		]);
		expect(w[0].text).toContain('seit einem Update');
		const never = deviceWarnings(
			'Küche',
			status({ checks: { microphone: false } }),
			null,
			now,
			now,
			11
		);
		expect(never).toEqual([expect.objectContaining({ level: 'warn', push: false })]);
	});
	it('still – nur tagsüber', () => {
		const seen = new Date(now.getTime() - 45 * 60_000);
		const w = deviceWarnings('Küche', status(), null, seen, now, 11);
		expect(w).toEqual([
			expect.objectContaining({ key: `silent:${seen.toISOString()}`, push: true })
		]);
		expect(w[0].text).toContain('45 Minuten');
		expect(deviceWarnings('Küche', status(), null, seen, now, 23)).toEqual([]);
		expect(
			deviceWarnings('Küche', status(), null, new Date(now.getTime() - 5 * 60_000), now, 11)
		).toEqual([]);
	});
});
