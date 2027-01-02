// Minimaler Ersatz für Open-Meteo, Google (mock-google.mjs), Web Push (mock-push.mjs) und
// Abfuhrkalender (mock-waste.mjs) und Whisper (mock-stt.mjs) in E2E-Tests.
import { createServer } from 'node:http';
import { handleGoogle } from './mock-google.mjs';
import { handlePush } from './mock-push.mjs';
import { handleStt } from './mock-stt.mjs';
import { handleRecipes } from './mock-recipes.mjs';
import { handleWaste } from './mock-waste.mjs';
import { handleOffers } from './mock-offers.mjs';
import { handlePhotos } from './mock-photos.mjs';
import { handleAnthropic } from './mock-anthropic.mjs';
import { handlePicnic } from './mock-picnic.mjs';
import { handleOpenFoodFacts } from './mock-openfoodfacts.mjs';
import { handleUntis } from './mock-untis.mjs';
import { handleTransit } from './mock-transit.mjs';
import { handleDwd } from './mock-dwd.mjs';
import { handleBrightSky } from './mock-brightsky.mjs';
import { handleFlaschenpost } from './mock-flaschenpost.mjs';
import { handleMaps } from './mock-maps.mjs';
import { handleShop } from './mock-shop.mjs';

const port = Number(process.env.MOCK_PORT ?? 4199);
/** @type {Record<string, number>} */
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
		precipitation_probability_max: [80, 10, 60],
		uv_index_max: [2.2, 3.1, 1]
	}
};

/**
 * Stundenwerte ab heute 0 Uhr (Berlin) für 48 Stunden. Standard: trocken und ruhig.
 * Mit `storm`: es regnet jetzt, hört in zwei Stunden auf, und in drei Stunden kommt ein Gewitter.
 * @param {boolean} storm
 */
function hourly(storm) {
	const fmt = new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Berlin',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		hourCycle: 'h23'
	});
	const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
	const today = `${parts.year}-${parts.month}-${parts.day}`;
	const nowH = Number(parts.hour);
	/** @type {string[]} */ const time = [];
	/** @type {number[]} */ const temp = [];
	/** @type {number[]} */ const prob = [];
	/** @type {number[]} */ const rain = [];
	/** @type {number[]} */ const code = [];
	/** @type {number[]} */ const gusts = [];
	for (let i = 0; i < 48; i++) {
		const d = new Date(`${today}T12:00:00Z`);
		d.setUTCDate(d.getUTCDate() + Math.floor(i / 24));
		const h = i % 24;
		time.push(`${d.toISOString().slice(0, 10)}T${String(h).padStart(2, '0')}:00`);
		const ahead = i - nowH;
		const wet = storm && ahead >= 0 && ahead < 2;
		const thunder = storm && ahead === 3;
		temp.push(storm ? 22 : 3);
		prob.push(wet || thunder ? 90 : 5);
		rain.push(wet ? 1.5 : thunder ? 6 : 0);
		code.push(thunder ? 95 : wet ? 61 : 2);
		gusts.push(thunder ? 75 : 15);
	}
	return {
		time,
		temperature_2m: temp,
		precipitation_probability: prob,
		precipitation: rain,
		weather_code: code,
		wind_gusts_10m: gusts
	};
}

/** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
async function handle(req, res) {
	const url = new URL(req.url ?? '/', `http://localhost:${port}`);
	/** @param {number} status @param {unknown} [body] @param {Record<string, string>} [headers] */
	const send = (status, body, headers = {}) => {
		res.writeHead(status, { 'content-type': 'application/json', ...headers });
		res.end(body === undefined ? '' : JSON.stringify(body));
	};
	if (await handlePush(url, req, send)) return;
	if (await handleStt(url, req, send, res)) return;
	if (handleRecipes(url, req, send, res)) return;
	if (handleOffers(url, req, send, res)) return;
	if (handlePhotos(url, req, send, res)) return;
	if (await handleAnthropic(url, req, send)) return;
	if (await handlePicnic(url, req, send)) return;
	if (handleOpenFoodFacts(url, send)) return;
	if (await handleUntis(url, req, send, res)) return;
	if (handleTransit(url, req, send)) return;
	if (handleDwd(url, send)) return;
	if (handleBrightSky(url, send)) return;
	if (handleFlaschenpost(url, send)) return;
	if (handleMaps(url, req, send, res)) return;
	if (handleWaste(url, res)) return;
	const readBody = async () => {
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		const text = Buffer.concat(chunks).toString('utf8');
		if (!(req.headers['content-type'] ?? '').includes('json')) return text;
		const parsed = /** @type {unknown} */ (JSON.parse(text || '{}'));
		return parsed;
	};
	if (await handleGoogle(url, req, send, readBody)) return;
	if (await handleShop(url, req, send, res, readBody)) return;
	if (url.pathname === '/holidays/SchoolHolidays') {
		stats.holidays = (stats.holidays ?? 0) + 1;
		// Ferien liegen im Test 20 Tage voraus: Countdown und Ferien im Kalender
		const subdivision = url.searchParams.get('subdivisionCode') ?? '';
		// Wie die App: Tage in Berliner Zeit zählen
		const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(
			new Date()
		);
		const day = (/** @type {number} */ n) => {
			const d = new Date(`${today}T12:00:00Z`);
			d.setUTCDate(d.getUTCDate() + n);
			return d.toISOString().slice(0, 10);
		};
		return send(200, [
			{
				id: '1',
				startDate: day(20),
				endDate: day(31),
				type: 'SchoolHolidays',
				name: [
					{ language: 'EN', text: 'Autumn holidays' },
					{ language: 'DE', text: `Testferien ${subdivision.slice(3)}` }
				],
				regionalScope: 'Regional',
				temporalScope: 'FullDay',
				nationwide: false
			},
			// Genau sechs Wochen voraus: Vorwarnung an die Eltern
			{
				id: '2',
				startDate: day(42),
				endDate: day(50),
				type: 'SchoolHolidays',
				name: [{ language: 'DE', text: `Testsommer ${subdivision.slice(3)}` }],
				regionalScope: 'Regional',
				temporalScope: 'FullDay',
				nationwide: false
			}
		]);
	}
	if (url.pathname === '/v1/forecast') {
		stats.forecast++;
		// Musterdorf (Ausflugsziel in 89-ausflug): Vorhersage ab heute, sonnig und warm
		if (url.searchParams.get('latitude') === '48.100') {
			const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(
				new Date()
			);
			/** @param {number} n */
			const day = (n) => {
				const d = new Date(`${today}T12:00:00Z`);
				d.setUTCDate(d.getUTCDate() + n);
				return d.toISOString().slice(0, 10);
			};
			return send(200, {
				current: forecast.current,
				daily: {
					time: [day(0), day(1), day(2)],
					weather_code: [0, 0, 61],
					temperature_2m_max: [28.4, 29.1, 20],
					temperature_2m_min: [16, 17, 12],
					precipitation_probability_max: [5, 10, 70],
					uv_index_max: [7, 7, 3]
				}
			});
		}
		// Stallhausen (122-freier-rhythmus): eine Woche ab heute – heute Sturm und Regen, morgen
		// Regen, übermorgen trocken und ruhig
		if (url.searchParams.get('latitude') === '51.200') {
			const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(
				new Date()
			);
			const days = Array.from({ length: 7 }, (_, n) => {
				const d = new Date(`${today}T12:00:00Z`);
				d.setUTCDate(d.getUTCDate() + n);
				return d.toISOString().slice(0, 10);
			});
			return send(200, {
				current: forecast.current,
				daily: {
					time: days,
					weather_code: [63, 61, 1, 3, 3, 3, 3],
					temperature_2m_max: [8, 7, 9, 8, 8, 8, 8],
					temperature_2m_min: [3, 2, 1, 2, 2, 2, 2],
					precipitation_probability_max: [90, 80, 5, 30, 30, 30, 30],
					uv_index_max: [1, 1, 2, 1, 1, 1, 1],
					wind_gusts_10m_max: [85, 40, 20, 30, 30, 30, 30]
				},
				hourly: hourly(false)
			});
		}
		// Gewitterdorf (Unwetter in 109-wetter-fotokalender-steuer): Regen jetzt, Gewitter in drei Stunden
		if (url.searchParams.get('latitude') === '50.500') {
			return send(200, { ...forecast, hourly: hourly(true) });
		}
		return send(200, { ...forecast, hourly: hourly(false) });
	}
	if (url.pathname === '/v1/search') {
		stats.search++;
		const name = url.searchParams.get('name') ?? '';
		if (!/muster/i.test(name)) return send(200, { generationtime_ms: 0.1 });
		if (/musterdorf/i.test(name)) {
			return send(200, {
				results: [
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
}

createServer((req, res) => void handle(req, res)).listen(port, () =>
	console.log(`Mock Open-Meteo auf Port ${port}`)
);
