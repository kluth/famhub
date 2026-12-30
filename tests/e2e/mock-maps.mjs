// Ersatz für Nominatim (Ortssuche) und den OpenStreetMap-Kachelserver in E2E-Tests

let stats = { searches: /** @type {string[]} */ ([]), tiles: 0 };

/** Kleinstes PNG (1×1, grau) */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8+P/ffwAJpgPmRAUaYwAAAABJRU5ErkJggg==',
	'base64'
);

/** Bekannte Orte im Test (rund um Bad Homburg) */
const PLACES = [
	{
		match: 'hallenbad',
		lat: 50.2301,
		lon: 8.6402,
		name: 'Hallenbad, Seedammweg, Bad Homburg, Hessen, Deutschland'
	},
	{
		match: 'am wiesenhang',
		lat: 50.2268,
		lon: 8.6182,
		name: '3, Am Wiesenhang, Kirdorf, Bad Homburg vor der Höhe, Hochtaunuskreis, Hessen, 61352, Deutschland',
		address: {
			house_number: '3',
			road: 'Am Wiesenhang',
			postcode: '61352',
			town: 'Bad Homburg vor der Höhe'
		}
	},
	{
		// Namensvetter weit weg: die „Stadthalle“ in Hamburg
		match: 'stadthalle',
		lat: 53.5511,
		lon: 9.9937,
		name: 'Stadthalle, Hamburg, Deutschland'
	},
	{
		match: 'zoo',
		lat: 50.1162,
		lon: 8.6997,
		name: 'Zoo Frankfurt, Bernhard-Grzimek-Allee, Frankfurt am Main, Hessen, Deutschland'
	}
];

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown, headers?: Record<string, string>) => void} send
 * @param {import('node:http').ServerResponse} res
 */
export function handleMaps(url, req, send, res) {
	if (url.pathname === '/nominatim/_state') return (send(200, stats), true);
	if (url.pathname === '/nominatim/_reset') {
		stats = { searches: [], tiles: 0 };
		return (send(200, {}), true);
	}
	if (url.pathname === '/nominatim/search') {
		if (!String(req.headers['user-agent'] ?? '').includes('github.com/kluth/famhub')) {
			return (send(403, { error: 'User-Agent fehlt' }), true);
		}
		const q = (url.searchParams.get('q') ?? '').toLowerCase();
		stats.searches.push(q);
		const hit = PLACES.find((p) => q.includes(p.match));
		return (
			send(
				200,
				hit
					? [
							{
								lat: String(hit.lat),
								lon: String(hit.lon),
								display_name: hit.name,
								...(hit.address ? { address: hit.address } : {})
							}
						]
					: []
			),
			true
		);
	}
	if (/^\/tiles\/\d+\/\d+\/\d+\.png$/.test(url.pathname)) {
		stats.tiles++;
		res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(PNG.length) });
		res.end(PNG);
		return true;
	}
	return false;
}
