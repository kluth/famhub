// Pollenflug-Gefahrenindex des DWD (s31fg.json), immer mit heutigem Datum
export const POLLEN_REGION = 92; // Hessen: Rhein-Main

const berlinDay = () =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());

const stats = { pollen: 0 };

/**
 * @param {URL} url
 * @param {(status: number, body?: unknown) => void} send
 * @returns {boolean} true, wenn die Anfrage hier beantwortet wurde
 */
export function handleDwd(url, send) {
	if (url.pathname === '/dwd/_state') return (send(200, stats), true);
	if (url.pathname !== '/dwd/s31fg.json') return false;
	stats.pollen++;
	const none = { today: '0', tomorrow: '0', dayafter_to: '0' };
	send(200, {
		name: 'Pollenflug-Gefahrenindex für Deutschland ausgegeben vom Deutschen Wetterdienst',
		sender: 'Deutscher Wetterdienst - Medizin-Meteorologie',
		last_update: `${berlinDay()} 11:00 Uhr`,
		next_update: `${berlinDay()} 11:00 Uhr`,
		content: [
			{
				region_id: 90,
				region_name: 'Hessen',
				partregion_id: POLLEN_REGION,
				partregion_name: 'Rhein-Main',
				Pollen: {
					Birke: { today: '3', tomorrow: '2-3', dayafter_to: '2' },
					Erle: { today: '1-2', tomorrow: '1', dayafter_to: '1' },
					Graeser: { today: '2', tomorrow: '1', dayafter_to: '0-1' },
					Hasel: none,
					Esche: none,
					Roggen: none,
					Beifuss: none,
					Ambrosia: none
				}
			},
			{
				region_id: 90,
				region_name: 'Hessen',
				partregion_id: 91,
				partregion_name: 'Nordhessen',
				Pollen: { Birke: none }
			}
		]
	});
	return true;
}
