import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({
	MARKTGURU_WEB_URL: 'https://mg.test',
	MARKTGURU_API_URL: 'https://api.mg.test/api/v1'
}));

const { extractKeys, mapOffer, resetKeys, searchMarktguru, OfferError } =
	await import('./marktguru.js');

const page = (apiKey: string) =>
	`<html><script type="application/json">{"x":1}</script><script type="application/json">${JSON.stringify(
		{ config: { apiKey, clientKey: 'client' } }
	)}</script></html>`;

const RAW = {
	id: 123,
	price: 0.99,
	oldPrice: 1.19,
	referencePrice: 0.99,
	product: { name: 'Frische Vollmilch' },
	brand: { name: 'Milbona' },
	advertisers: [{ uniqueName: 'Lidl', name: 'Lidl' }],
	categories: [{ name: 'Milch' }],
	validityDates: [{ from: '2026-12-20T23:00:00Z', to: '2026-12-26T22:59:59Z' }],
	unit: { shortName: 'l' },
	volume: 1,
	quantity: 1,
	images: { count: 1 }
};

function fakeFetch(handler: (url: string, init?: RequestInit) => Response) {
	const calls: { url: string; headers: Record<string, string> }[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string, init?: RequestInit) => {
			calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
			return Promise.resolve(handler(url, init));
		})
	);
	return calls;
}

beforeEach(() => resetKeys());
afterEach(() => vi.unstubAllGlobals());

describe('marktguru', () => {
	it('liest die Schlüssel aus der Startseite', () => {
		expect(extractKeys(page('abc'))).toEqual({ apiKey: 'abc', clientKey: 'client' });
		expect(extractKeys('<script>var a = {"apiKey": "k", "clientKey": "c"}</script>')).toEqual({
			apiKey: 'k',
			clientKey: 'c'
		});
		expect(extractKeys('<html></html>')).toBe(null);
	});

	it('wandelt Angebote um und verwirft Unbrauchbares', () => {
		const mapped = mapOffer(RAW);
		expect(mapped?.basePrice).toMatch(/^1 l = 0,99\s€$/);
		expect({ ...mapped, basePrice: null }).toEqual({
			id: '123',
			name: 'Frische Vollmilch',
			brand: 'Milbona',
			retailer: 'Lidl',
			retailerKey: 'lidl',
			price: 99,
			oldPrice: 119,
			basePrice: null,
			size: '1 l',
			pack: '1 l',
			description: null,
			category: 'Milch',
			validFrom: '2026-12-20T23:00:00.000Z',
			validTo: '2026-12-26T22:59:59.000Z',
			image: 'https://mg2de.b-cdn.net/api/v1/offers/123/images/default/0/small.jpg',
			url: 'https://www.marktguru.de/offers/123'
		});
		expect(mapOffer({ ...RAW, quantity: 6, volume: 1.5 })?.size).toBe('6 × 1.5 l');
		expect(mapOffer({ ...RAW, quantity: 6, volume: 1.5 })?.pack).toBe('9 l');
		expect(mapOffer({ ...RAW, oldPrice: 0.5 })?.oldPrice).toBe(null);
		expect(mapOffer({ ...RAW, id: '../x' })).toBe(null);
		expect(mapOffer({ ...RAW, price: null })).toBe(null);
		expect(mapOffer({ ...RAW, advertisers: [] })).toBe(null);
		expect(mapOffer(null)).toBe(null);
	});

	it('sucht mit Schlüsseln, holt sie bei 401 einmal neu', async () => {
		let key = 'alt';
		const calls = fakeFetch((url, init) => {
			if (url === 'https://mg.test/') return new Response(page(key));
			const headers = (init?.headers ?? {}) as Record<string, string>;
			if (headers['x-apikey'] !== 'neu') return new Response('', { status: 401 });
			return Response.json({ results: [RAW, RAW, { id: 'kaputt' }] });
		});
		await expect(searchMarktguru('milch', '50667')).rejects.toBeInstanceOf(OfferError);
		key = 'neu';
		const offers = await searchMarktguru('milch', '50667');
		expect(offers.map((o) => o.id)).toEqual(['123']);
		const search = calls.filter((c) => c.url.includes('/offers/search')).at(-1);
		expect(search?.url).toBe(
			'https://api.mg.test/api/v1/offers/search?as=web&q=milch&zipCode=50667&limit=60&offset=0'
		);
		expect(search?.headers['x-clientkey']).toBe('client');
		expect(search?.headers['user-agent']).toMatch(/^FamHub/);
	});

	it('meldet, wenn die Seite keine Schlüssel mehr hat', async () => {
		fakeFetch(() => new Response('<html></html>'));
		await expect(searchMarktguru('milch', '50667')).rejects.toThrow(/umgebaut/);
	});
});
