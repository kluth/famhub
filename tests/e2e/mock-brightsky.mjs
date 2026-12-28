// Bright Sky /alerts (amtliche DWD-Warnungen). Nur am Testort „Glatteis“ gibt es eine Warnung,
// alle anderen Orte bleiben warnungsfrei – sonst rutschten Hinweise in fremde Tests.
export const ALERT_LAT = 54.321;
export const ALERT_LON = 10.123;

const stats = { alerts: 0 };

/**
 * @param {URL} url
 * @param {(status: number, body?: unknown) => void} send
 * @returns {boolean} true, wenn die Anfrage hier beantwortet wurde
 */
export function handleBrightSky(url, send) {
	if (url.pathname === '/brightsky/_state') return (send(200, stats), true);
	if (url.pathname !== '/brightsky/alerts') return false;
	stats.alerts++;
	const lat = Number(url.searchParams.get('lat'));
	const lon = Number(url.searchParams.get('lon'));
	if (Math.abs(lat - ALERT_LAT) > 0.01 || Math.abs(lon - ALERT_LON) > 0.01) {
		send(200, { alerts: [], location: null });
		return true;
	}
	const hour = 3_600_000;
	const start = new Date(Math.floor(Date.now() / hour) * hour - hour);
	send(200, {
		alerts: [
			{
				id: 1,
				alert_id: `test.glaette.${start.toISOString().slice(0, 10)}`,
				status: 'actual',
				effective: start.toISOString(),
				onset: start.toISOString(),
				expires: new Date(start.getTime() + 30 * hour).toISOString(),
				category: 'met',
				response_type: 'prepare',
				urgency: 'immediate',
				severity: 'moderate',
				certainty: 'likely',
				event_code: 84,
				event_en: 'icy surfaces',
				event_de: 'GLÄTTE',
				headline_en: 'Official WARNING of ICY SURFACES',
				headline_de: 'Amtliche WARNUNG vor GLÄTTE',
				description_de: 'Es tritt Glätte durch überfrierende Nässe auf.',
				instruction_de: null
			}
		],
		location: { warn_cell_id: 1, name: 'Testort', state_short: 'SH' }
	});
	return true;
}
