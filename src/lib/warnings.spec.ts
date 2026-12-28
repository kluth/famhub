import { describe, expect, it } from 'vitest';
import {
	alertKind,
	alertNotice,
	alertTitle,
	alertWhen,
	hitsMorning,
	needsClearing,
	notable,
	parseAlerts,
	relevantAlerts,
	type WeatherAlert
} from './warnings.js';

const TZ = 'Europe/Berlin';
// 28.12.2026, 20 Uhr in Berlin
const NOW = new Date('2026-12-28T19:00:00Z');

const alert = (over: Partial<WeatherAlert> = {}): WeatherAlert => ({
	id: 'a',
	event: 'GLÄTTE',
	headline: 'Amtliche WARNUNG vor GLÄTTE',
	severity: 'moderate',
	onset: '2026-12-28T22:00:00Z',
	expires: '2026-12-29T09:00:00Z',
	instruction: null,
	...over
});

describe('Wetterwarnungen', () => {
	it('liest die Antwort von Bright Sky', () => {
		const json = {
			alerts: [
				{
					id: 1,
					alert_id: 'x.1',
					onset: '2026-12-28T22:00:00+00:00',
					expires: '2026-12-29T09:00:00+00:00',
					severity: 'moderate',
					event_de: 'GLÄTTE',
					headline_de: 'Amtliche WARNUNG vor GLÄTTE',
					instruction_de: 'Vorsicht'
				},
				{ id: 2, severity: 'quatsch', event_de: 'X', onset: 'gestern', expires: 'nie' }
			]
		};
		expect(parseAlerts(json)).toEqual([
			{
				id: 'x.1',
				event: 'GLÄTTE',
				headline: 'Amtliche WARNUNG vor GLÄTTE',
				severity: 'moderate',
				onset: '2026-12-28T22:00:00+00:00',
				expires: '2026-12-29T09:00:00+00:00',
				instruction: 'Vorsicht'
			}
		]);
		expect(parseAlerts(null)).toEqual([]);
		expect(parseAlerts({ alerts: 'nein' })).toEqual([]);
	});

	it('ordnet Ereignisse ein', () => {
		expect(alertKind('GLATTEIS')).toBe('ice');
		expect(alertKind('LEICHTER SCHNEEFALL')).toBe('snow');
		expect(alertKind('SCHWERE STURMBÖEN')).toBe('storm');
		expect(alertKind('STARKES GEWITTER')).toBe('thunder');
		expect(alertKind('DAUERREGEN')).toBe('rain');
		expect(alertKind('FROST')).toBe('frost');
		expect(alertKind('NEBEL')).toBe('fog');
		expect(alertKind('IRGENDWAS')).toBe('other');
		expect(alertTitle({ event: 'SCHWERE STURMBÖEN' })).toBe('Schwere Sturmböen');
		expect(needsClearing([{ event: 'GLÄTTE' }])).toBe(true);
		expect(needsClearing([{ event: 'STURMBÖEN' }])).toBe(false);
		expect(notable({ severity: 'minor' })).toBe(false);
		expect(notable({ severity: 'severe' })).toBe(true);
	});

	it('zeigt Gültiges und bald Beginnendes, Schwerstes zuerst', () => {
		const list = [
			alert({ id: 'vorbei', expires: '2026-12-28T18:00:00Z' }),
			alert({
				id: 'spaet',
				event: 'FROST',
				onset: '2026-12-30T22:00:00Z',
				expires: '2026-12-31T09:00:00Z'
			}),
			alert({ id: 'sturm', event: 'STURMBÖEN', severity: 'severe' }),
			alert({ id: 'glatt' }),
			alert({ id: 'glatt2' })
		];
		expect(relevantAlerts(list, NOW).map((a) => a.id)).toEqual(['sturm', 'glatt']);
	});

	it('beschreibt die Zeit und den Weg am Morgen', () => {
		const a = alert();
		expect(alertWhen(a, NOW, TZ)).toBe('ab 23 Uhr bis morgen 10 Uhr');
		expect(alertWhen(alert({ onset: '2026-12-28T18:00:00Z' }), NOW, TZ)).toBe('bis morgen 10 Uhr');
		expect(hitsMorning(a, TZ, NOW)).toBe(true);
		expect(hitsMorning(alert({ expires: '2026-12-29T03:00:00Z' }), TZ, NOW)).toBe(false);
		expect(alertNotice(a, NOW, TZ)).toEqual({
			title: '🧊 Amtliche Warnung: Glätte',
			body: 'Ab 23 Uhr bis morgen 10 Uhr. Morgens mehr Zeit für den Weg einplanen.'
		});
		expect(alertNotice(alert({ event: 'STURMBÖEN' }), NOW, TZ).body).toContain(
			'Lose Sachen draußen sichern.'
		);
	});
});
