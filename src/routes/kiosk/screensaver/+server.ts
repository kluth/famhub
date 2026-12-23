import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { photoIds } from '#lib/server/photos.js';
import { getWeather } from '#lib/server/weather.js';
import { eventsForDays } from '#lib/server/calendar.js';
import { pickupsBetween } from '#lib/server/waste.js';
import { todayFor } from '#lib/server/today.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { addDays } from '#lib/chores/schedule.js';
import { pickupHint, pickupLabel } from '#lib/waste.js';
import { saverLines } from '#lib/screensaver.js';
import { onThisDay } from '#lib/server/together.js';
import { yearsAgoText } from '#lib/together.js';

/** Daten für die Diashow am Tablet: Foto-IDs, Wetter und ein paar Hinweise */
export const GET: RequestHandler = async (event) => {
	const { family } = requireDevice(event);
	const today = todayFor(family);
	const [ids, weather, events, pickups, memories] = await Promise.all([
		photoIds(family.id),
		getWeather(family.latitude, family.longitude, family.timezone).catch(() => null),
		eventsForDays(family, today, 1, KIOSK_VIEWER),
		pickupsBetween(family.id, today, addDays(today, 1)),
		onThisDay(family, today)
	]);
	const hint = pickupHint(pickups, today);
	const waste = hint
		? `${hint.when === 'Morgen' ? 'Morgen rausstellen' : 'Heute Müllabfuhr'}: ${hint.pickups.map(pickupLabel).join(', ')}`
		: null;
	return json(
		{
			photos: ids,
			weather: weather
				? {
						temperature: Math.round(weather.current.temperature),
						icon: weather.current.icon,
						label: weather.current.label
					}
				: null,
			lines: saverLines({ events, waste, now: new Date(), timeZone: family.timezone }),
			memories: memories.photos.map((p) => ({ id: p.id, caption: yearsAgoText(p.years) }))
		},
		{ headers: { 'cache-control': 'no-store' } }
	);
};
