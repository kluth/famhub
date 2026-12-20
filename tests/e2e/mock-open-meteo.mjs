// Minimaler Ersatz für die Open-Meteo-APIs in E2E-Tests.
import { createServer } from 'node:http';

const port = Number(process.env.MOCK_PORT ?? 4199);
const stats = { forecast: 0, search: 0 };

const forecast = {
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
		precipitation_probability_max: [80, 10, 60]
	}
};

createServer((req, res) => {
	const url = new URL(req.url ?? '/', `http://localhost:${port}`);
	/** @param {number} status @param {unknown} body */
	const send = (status, body) => {
		res.writeHead(status, { 'content-type': 'application/json' });
		res.end(JSON.stringify(body));
	};
	if (url.pathname === '/v1/forecast') {
		stats.forecast++;
		return send(200, forecast);
	}
	if (url.pathname === '/v1/search') {
		stats.search++;
		const name = url.searchParams.get('name') ?? '';
		if (!/muster/i.test(name)) return send(200, { generationtime_ms: 0.1 });
		return send(200, {
			results: [
				{
					name: 'Musterstadt',
					latitude: 50.1,
					longitude: 8.6,
					country: 'Deutschland',
					admin1: 'Hessen',
					timezone: 'Europe/Berlin'
				},
				{
					name: 'Musterdorf',
					latitude: 48.1,
					longitude: 11.5,
					country: 'Deutschland',
					admin1: 'Bayern',
					timezone: 'Europe/Berlin'
				}
			]
		});
	}
	if (url.pathname === '/stats') return send(200, stats);
	send(404, { error: true });
}).listen(port, () => console.log(`Mock Open-Meteo auf Port ${port}`));
