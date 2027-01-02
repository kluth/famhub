// Ersatz für marktguru in E2E-Tests: Startseite mit Schlüsseln, Angebotssuche.

export const MG_KEYS = { apiKey: 'mg-api-test', clientKey: 'mg-client-test' };

const day = 24 * 60 * 60 * 1000;
const iso = (/** @type {number} */ offset) => new Date(Date.now() + offset * day).toISOString();

/**
 * @param {number} id @param {string} name @param {string|null} brand
 * @param {string} key @param {string} retailer @param {number} price @param {number|null} oldPrice
 * @param {number} volume @param {string} unit @param {string} category
 */
function offer(id, name, brand, key, retailer, price, oldPrice, volume, unit, category) {
	return {
		id,
		price,
		oldPrice,
		referencePrice: unit === 'g' ? (price / volume) * 1000 : price / volume,
		product: { id: id + 1000, name, description: null },
		brand: brand ? { name: brand } : null,
		advertisers: [{ uniqueName: key, name: retailer }],
		categories: [{ name: category }],
		validityDates: [{ from: iso(-1), to: iso(5) }],
		unit: { shortName: unit, name: unit },
		description: null,
		volume,
		quantity: 1,
		images: { count: 0 }
	};
}

const OFFERS = {
	milch: [
		offer(9001, 'Frische Vollmilch 3,5 %', 'Milbona', 'lidl', 'Lidl', 0.99, 1.19, 1, 'l', 'Milch'),
		offer(9002, 'H-Milch 1,5 %', 'Milsani', 'aldi-sued', 'Aldi Süd', 1.05, null, 1, 'l', 'Milch'),
		offer(9003, 'Milchschokolade', 'Milka', 'penny', 'Penny', 0.79, 1.29, 100, 'g', 'Schokoladen'),
		offer(9005, 'Milch Reis', 'Müller', 'penny', 'Penny', 0.39, null, 200, 'g', 'Desserts')
	],
	kaffee: [
		offer(9010, 'Krönung Kaffee gemahlen', 'Jacobs', 'lidl', 'Lidl', 4.99, 6.99, 500, 'g', 'Kaffee')
	],
	// Nur unter anderen Namen zu finden („Tempos“ über die Regeln, „Schwammerl“ von Hand)
	taschentuecher: [
		offer(9020, 'Papiertaschentücher', 'Tempo', 'lidl', 'Lidl', 1.99, 2.49, 30, 'St', 'Drogerie')
	],
	// Anschaffungen: Prospekt-Angebot für ein bestimmtes Modell und für Waschmaschinen allgemein
	wgg14400: [
		offer(
			9030,
			'Waschmaschine WGG14400 Serie 6',
			'Bosch',
			'mediamarkt',
			'MediaMarkt',
			479,
			649,
			1,
			'St',
			'Haushaltsgeräte'
		)
	],
	waschmaschine: [
		offer(
			9031,
			'Waschmaschine WAN28K40',
			'Bosch',
			'saturn',
			'Saturn',
			399,
			499,
			1,
			'St',
			'Haushaltsgeräte'
		)
	],
	champignons: [
		offer(9021, 'Braune Champignons', null, 'lidl', 'Lidl', 1.49, 1.79, 250, 'g', 'Gemüse')
	]
};

/** Abgelaufen: darf nicht erscheinen */
OFFERS.milch.push({
	...offer(9004, 'Weidemilch', 'Alt', 'rewe', 'Rewe', 0.5, 1.29, 1, 'l', 'Milch'),
	validityDates: [{ from: iso(-9), to: iso(-2) }]
});

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown) => void} send
 * @param {import('node:http').ServerResponse} res
 */
export function handleOffers(url, req, send, res) {
	if (url.pathname === '/mg-web/') {
		res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
		res.end(
			`<!doctype html><html><head><script type="application/json">${JSON.stringify({
				config: MG_KEYS,
				other: 1
			})}</script></head><body></body></html>`
		);
		return true;
	}
	if (url.pathname === '/mg-api/offers/search') {
		if (
			req.headers['x-apikey'] !== MG_KEYS.apiKey ||
			req.headers['x-clientkey'] !== MG_KEYS.clientKey
		) {
			send(401, { message: 'Unauthorized' });
			return true;
		}
		if (!/^\d{5}$/.test(url.searchParams.get('zipCode') ?? '')) {
			send(400, { message: 'zipCode' });
			return true;
		}
		const q = (url.searchParams.get('q') ?? '').toLowerCase();
		const key = Object.keys(OFFERS).find((k) => q.includes(k));
		send(200, {
			totalResults: 0,
			results: key ? OFFERS[/** @type {keyof typeof OFFERS} */ (key)] : []
		});
		return true;
	}
	return false;
}
