import { dailyHint, describeWeather } from '#lib/weather-codes.js';
import type { Hour } from '#lib/hourly.js';

export type Weather = {
	current: {
		temperature: number;
		apparentTemperature: number;
		code: number;
		isDay: boolean;
		windSpeed: number;
		label: string;
		icon: string;
	};
	days: {
		date: string;
		code: number;
		tempMax: number;
		tempMin: number;
		precipitationProbability: number | null;
		/** Höchster UV-Index des Tages (gerundet), wenn bekannt */
		uvIndex: number | null;
		/** Stärkste Böe des Tages in km/h, wenn bekannt */
		windMax: number | null;
		label: string;
		icon: string;
	}[];
	hint: string | null;
	/** Stundenwerte (Ortszeit), leer wenn die API keine liefert */
	hours: Hour[];
	fetchedAt: string;
};

export type ForecastResponse = {
	current?: {
		temperature_2m: number;
		apparent_temperature: number;
		weather_code: number;
		is_day: number;
		wind_speed_10m: number;
	};
	daily?: {
		time: string[];
		weather_code: number[];
		temperature_2m_max: number[];
		temperature_2m_min: number[];
		precipitation_probability_max?: (number | null)[];
		uv_index_max?: (number | null)[];
		wind_gusts_10m_max?: (number | null)[];
	};
	hourly?: {
		time: string[];
		temperature_2m?: (number | null)[];
		precipitation_probability?: (number | null)[];
		precipitation?: (number | null)[];
		weather_code?: (number | null)[];
		wind_gusts_10m?: (number | null)[];
	};
};

function parseHours(h: ForecastResponse['hourly']): Hour[] {
	if (!h?.time) return [];
	return h.time.map((time, i) => ({
		time,
		temp: round(h.temperature_2m?.[i] ?? 0),
		rainProb: h.precipitation_probability?.[i] ?? null,
		rain: h.precipitation?.[i] ?? 0,
		code: h.weather_code?.[i] ?? 0,
		gusts: h.wind_gusts_10m?.[i] ?? null
	}));
}

/** Kaufmännisch runden, auch bei negativen Werten (-3,5 → -4) */
function round(n: number): number {
	return Math.sign(n) * Math.round(Math.abs(n));
}

/** Wandelt die Open-Meteo-Antwort in unser Format um. */
export function parseForecast(json: ForecastResponse, now = new Date()): Weather {
	if (!json.current || !json.daily) throw new Error('Unerwartete Wetterdaten');
	const c = json.current;
	const d = json.daily;
	const days = d.time.map((date, i) => {
		const code = d.weather_code[i];
		const { label, icon } = describeWeather(code, true);
		return {
			date,
			code,
			tempMax: round(d.temperature_2m_max[i]),
			tempMin: round(d.temperature_2m_min[i]),
			precipitationProbability: d.precipitation_probability_max?.[i] ?? null,
			uvIndex: typeof d.uv_index_max?.[i] === 'number' ? Math.round(d.uv_index_max[i]) : null,
			windMax:
				typeof d.wind_gusts_10m_max?.[i] === 'number' ? Math.round(d.wind_gusts_10m_max[i]) : null,
			label,
			icon
		};
	});
	const current = describeWeather(c.weather_code, c.is_day === 1);
	return {
		current: {
			temperature: round(c.temperature_2m),
			apparentTemperature: round(c.apparent_temperature),
			code: c.weather_code,
			isDay: c.is_day === 1,
			windSpeed: round(c.wind_speed_10m),
			label: current.label,
			icon: current.icon
		},
		days,
		hint: days[0] ? dailyHint(days[0]) : null,
		hours: parseHours(json.hourly),
		fetchedAt: now.toISOString()
	};
}
