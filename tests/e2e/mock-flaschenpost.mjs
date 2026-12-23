// Ersatz für den (inoffiziellen) Flaschenpost-Katalog in E2E-Tests: Liefergebiet, Kategoriebaum
// und Artikel im commercetools-Format. Ausgedachte Marken und Preise. Zustand unter /flaschenpost/_state.

export const FP_ZIP = '60311';
const WAREHOUSE = 7;

const stats = { zip: 0, categories: 0, subcategory: 0, byIds: 0 };

/** @param {string} centAmount */
const money = (centAmount) => ({
	centAmount: Number(centAmount),
	currencyCode: 'EUR',
	fractionDigits: 2
});

/**
 * @param {string} sku @param {string} packaging @param {number} price @param {number} deposit
 * @param {boolean} [available]
 */
function variant(sku, packaging, price, deposit, available = true) {
	return {
		sku,
		attributes: [
			{ name: 'ArticleDescription', value: packaging },
			{ name: 'DepositOverall', value: money(String(deposit)) },
			{ name: 'IsAvailable', value: available },
			...(available ? [] : [{ name: 'DeliveryStateInfo', value: 'Bald wieder da!' }])
		],
		price: { value: money(String(price)), custom: { fields: { PricePerUnitText: '(0,80 €/L)' } } },
		images: []
	};
}

/** @param {string} key @param {string} name @param {string} brand @param {ReturnType<typeof variant>[]} variants */
function product(key, name, brand, variants) {
	const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
	return {
		key,
		name: { 'de-DE': name },
		slug: { 'de-DE': slug },
		categories: [
			{
				obj: {
					name: { 'de-DE': brand },
					slug: { 'de-DE': brand.toLowerCase() },
					custom: { type: { key: 'fp-category-brand' } }
				}
			}
		],
		masterVariant: variants[0],
		variants: variants.slice(1)
	};
}

/** @type {Record<string, ReturnType<typeof product>[]>} */
const SUBCATEGORIES = {
	101: [
		product('500', 'Talquelle Spritzig', 'Talquelle', [
			variant('5001', '12 x 1L (PET)', 699, 330),
			variant('5002', '6 x 1L (Glas)', 549, 240)
		]),
		product('501', 'Bergbrunn Classic', 'Bergbrunn', [
			variant('5011', '12 x 0,7L (Glas)', 599, 330, false)
		])
	],
	102: [
		product('510', 'Talquelle Still', 'Talquelle', [variant('5101', '12 x 1L (PET)', 699, 330)])
	],
	201: [
		product('600', 'Kola Cola Classic', 'Kola', [variant('6001', '12 x 1L (PET)', 1299, 330)]),
		product('601', 'Kola Cola Zero', 'Kola', [variant('6011', '12 x 1L (PET)', 1299, 330)])
	],
	301: [product('700', 'Hofmilch frisch 3,8 %', 'Hofmilch', [variant('7001', '1L', 149, 0)])]
};

const CATEGORIES = [
	{
		externalId: '22',
		name: { 'de-DE': 'Wasser' },
		children: [
			{ externalId: '101', name: { 'de-DE': 'Spritzig' } },
			{ externalId: '102', name: { 'de-DE': 'Still' } }
		]
	},
	{
		externalId: '17',
		name: { 'de-DE': 'Limo & Saft' },
		children: [{ externalId: '201', name: { 'de-DE': 'Cola' } }]
	},
	{
		externalId: '33',
		name: { 'de-DE': 'Eier & Molkerei' },
		children: [{ externalId: '301', name: { 'de-DE': 'Milch & Milchdrinks' } }]
	}
];

/**
 * @param {URL} url
 * @param {(status: number, body?: unknown, headers?: Record<string, string>) => void} send
 * @returns {boolean} true, wenn die Anfrage hier beantwortet wurde
 */
export function handleFlaschenpost(url, send) {
	const path = url.pathname;
	if (!path.startsWith('/flaschenpost/')) return false;
	if (path === '/flaschenpost/_state') return (send(200, stats), true);
	const zip = /^\/flaschenpost\/api\/zipcode\/(\d{5})$/.exec(path);
	if (zip) {
		stats.zip++;
		// Wie der Shop: unbekannte Postleitzahlen bekommen eine HTML-Fehlerseite
		if (zip[1] !== FP_ZIP)
			return (send(500, '<html></html>', { 'content-type': 'text/html' }), true);
		send(200, {
			warehouseId: WAREHOUSE,
			zipCode: FP_ZIP,
			cityName: 'Frankfurt',
			hasDeliveryFee: true,
			minimumOrderValue: 29.0,
			deliveryFee: 3.9,
			deliveryFeeReleaseLimit: 49.0,
			deliveryFee2: 1.8,
			deliveryFeeReleaseLimit2: 69.0
		});
		return true;
	}
	if (path === `/flaschenpost/php-product-api/v1/category/warehouse/${WAREHOUSE}`) {
		stats.categories++;
		return (send(200, CATEGORIES), true);
	}
	if (path === `/flaschenpost/php-product-api/v1/products/prv/warehouse/${WAREHOUSE}`) {
		stats.subcategory++;
		return (send(200, SUBCATEGORIES[url.searchParams.get('subcategory_id') ?? ''] ?? []), true);
	}
	if (path === `/flaschenpost/php-product-api/v1/products/pdp/warehouse/${WAREHOUSE}`) {
		stats.byIds++;
		const ids = (url.searchParams.get('ids') ?? '').split(',');
		const all = Object.values(SUBCATEGORIES).flat();
		return (
			send(
				200,
				all.filter((p) => ids.includes(p.key))
			),
			true
		);
	}
	send(404, { error: 'unbekannt' });
	return true;
}
