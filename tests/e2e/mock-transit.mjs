// Ersatz für Transitous (MOTIS) und die DHL-Sendungsverfolgung in E2E-Tests
export const DHL_KEY = 'demo-dhl-key';
export const DHL_NUMBER = '00340434161234567890';

let stats = { stoptimes: 0, dhl: 0 };

/** @param {number} min */
const at = (min) => new Date(Date.now() + min * 60_000).toISOString();

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown, headers?: Record<string, string>) => void} send
 */
export function handleTransit(url, req, send) {
	if (url.pathname === '/transitous/_state') return (send(200, stats), true);
	if (url.pathname === '/transitous/_reset') {
		stats = { stoptimes: 0, dhl: 0 };
		return (send(200, {}), true);
	}
	if (url.pathname === '/transitous/api/v1/geocode') {
		if (!String(req.headers['user-agent'] ?? '').includes('github.com/kluth/famhub')) {
			return (send(403, { error: 'User-Agent fehlt' }), true);
		}
		const text = (url.searchParams.get('text') ?? '').toLowerCase();
		const list = text.includes('linden')
			? [
					{
						type: 'STOP',
						name: 'Lindenplatz',
						id: 'de-DELFI_de:01234:5678',
						lat: 50.1,
						lon: 8.6,
						areas: [{ name: 'Musterstadt', adminLevel: 8, default: true }],
						modes: ['BUS']
					},
					{ type: 'ADDRESS', name: 'Lindenplatz 1', id: 'addr-1' }
				]
			: [];
		return (send(200, list), true);
	}
	if (url.pathname === '/transitous/api/v6/stoptimes') {
		stats.stoptimes++;
		const stop = (
			/** @type {number} */ plan,
			/** @type {number} */ real,
			/** @type {Record<string, unknown>} */ over
		) => ({
			mode: 'BUS',
			realTime: true,
			headsign: 'Schulzentrum',
			routeShortName: '42',
			displayName: 'Bus 42',
			cancelled: false,
			tripCancelled: false,
			routeColor: '1565C0',
			...over,
			place: { name: 'Lindenplatz', scheduledDeparture: at(plan), departure: at(real), track: null }
		});
		return (
			send(200, {
				place: { name: 'Lindenplatz' },
				stopTimes: [
					stop(6, 8, {}),
					stop(12, 12, { displayName: 'Bus 7', routeShortName: '7', headsign: 'Hauptbahnhof' }),
					stop(25, 25, {}),
					stop(30, 30, { displayName: 'Bus 42', tripCancelled: true })
				]
			}),
			true
		);
	}
	if (url.pathname === '/dhl/track/shipments') {
		stats.dhl++;
		if (req.headers['dhl-api-key'] !== DHL_KEY)
			return (send(401, { status: 401, title: 'Unauthorized' }), true);
		if (url.searchParams.get('trackingNumber') !== DHL_NUMBER) {
			return (
				send(404, { status: 404, title: 'No shipment with given tracking number found.' }),
				true
			);
		}
		return (
			send(200, {
				shipments: [
					{
						id: DHL_NUMBER,
						service: 'parcel-de',
						status: {
							statusCode: 'transit',
							status: 'In Zustellung',
							description: 'Die Sendung wurde in das Zustellfahrzeug geladen.',
							timestamp: at(-30),
							location: { address: { addressLocality: 'Musterstadt' } }
						},
						estimatedDeliveryTimeFrame: { estimatedFrom: at(60), estimatedThrough: at(180) }
					}
				]
			}),
			true
		);
	}
	return false;
}
