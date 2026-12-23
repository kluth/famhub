import { describe, expect, it } from 'vitest';
import { parseForecast } from './weather-parse';
import { dailyHint, describeWeather } from '#lib/weather-codes.js';

const sample = {
	current: {
		time: '2026-12-20T10:00',
		interval: 900,
		temperature_2m: 2.6,
		apparent_temperature: -1.4,
		weather_code: 61,
		is_day: 1,
		wind_speed_10m: 14.2
	},
	daily: {
		time: ['2026-12-20', '2026-12-21', '2026-12-22'],
		weather_code: [61, 3, 71],
		temperature_2m_max: [4.4, 3.1, 0.6],
		temperature_2m_min: [0.4, -1.2, -3.5],
		precipitation_probability_max: [80, 10, 60],
		uv_index_max: [1.45, 2.6, null]
	}
};

describe('parseForecast', () => {
	it('wandelt die Open-Meteo-Antwort um', () => {
		const w = parseForecast(sample, new Date('2026-12-20T10:05:00Z'));
		expect(w.current).toMatchObject({
			temperature: 3,
			apparentTemperature: -1,
			label: 'Leichter Regen',
			icon: '🌦️',
			windSpeed: 14
		});
		expect(w.days).toHaveLength(3);
		expect(w.days[2]).toMatchObject({
			date: '2026-12-22',
			tempMax: 1,
			tempMin: -4,
			label: 'Leichter Schneefall',
			uvIndex: null
		});
		expect(w.days.map((d) => d.uvIndex)).toEqual([1, 3, null]);
		expect(w.hint).toBe('Regenjacke oder Schirm mitnehmen ☔');
	});

	it('wirft bei unvollständigen Daten', () => {
		expect(() => parseForecast({})).toThrow();
	});
});

describe('Wettercodes', () => {
	it('liefert Nachtsymbole und Fallback', () => {
		expect(describeWeather(0, false).icon).toBe('🌙');
		expect(describeWeather(0, true).icon).toBe('☀️');
		expect(describeWeather(1234).label).toBe('Unbekannt');
	});

	it('gibt passende Tipps', () => {
		const base = { code: 1, tempMax: 15, tempMin: 5, precipitationProbability: 0 };
		expect(dailyHint(base)).toBeNull();
		expect(dailyHint({ ...base, code: 95 })).toContain('gewittern');
		expect(dailyHint({ ...base, code: 73 })).toContain('schneit');
		expect(dailyHint({ ...base, tempMin: -2 })).toContain('Frostig');
		expect(dailyHint({ ...base, tempMax: 31 })).toContain('Heiß');
	});
});
