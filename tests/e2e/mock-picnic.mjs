// Ersatz für die (inoffizielle) Picnic-API in E2E-Tests: Anmeldung mit SMS-Code, Produktsuche
// als „Fusion“-Seite, Warenkorb und Lieferübersicht. Zustand unter /picnic/_state.
import { createHash } from 'node:crypto';

export const PICNIC_LOGIN = {
	email: 'eltern@example.test',
	password: 'picnic-geheim',
	otp: '123456'
};

const PRE = 'pre-auth-key';
const FULL = 'full-auth-key';

/** @type {{ logins: number; cart: { id: string; count: number }[]; codes: number }} */
let state = { logins: 0, cart: [], codes: 0 };

/** @param {string} id @param {string} name @param {string} qty @param {number} price */
function tile(id, name, qty, price) {
	return {
		type: 'PML',
		id: `tile-${id}`,
		content: {
			type: 'SELLING_UNIT_TILE',
			sellingUnit: { id, name, unit_quantity: qty, display_price: price, image_id: null }
		},
		pml: {}
	};
}

/** @type {Record<string, ReturnType<typeof tile>[]>} */
const PRODUCTS = {
	milch: [
		tile('s1001', 'Picnic Frische Vollmilch 3,5%', '1 Liter', 119),
		tile('s1002', 'Weihenstephan H-Milch 1,5%', '1 Liter', 159)
	],
	bananen: [tile('s2001', 'Bananen', '5 Stück', 179)],
	kaffee: [tile('s3001', 'Jacobs Krönung gemahlen', '500 g', 699)],
	// Nur unter anderen Namen zu finden (Regeln: „Tempos“, KI: „Schwammerl“)
	taschentücher: [tile('s4001', 'Tempo Taschentücher', '30 Stück', 249)],
	champignons: [tile('s5001', 'Champignons braun', '250 g', 149)]
};

/** @param {string} term */
function searchPage(term) {
	const tiles = PRODUCTS[term.toLowerCase()] ?? [];
	return {
		id: 'search-page-results',
		body: {
			type: 'BLOCK',
			id: 'root',
			children: [
				{
					type: 'STATE',
					id: 'searchState',
					state: { selectedEntityType: 'SELLING_UNIT', sections: [{ name: 'main' }] }
				},
				{ type: 'BLOCK', id: 'client-side-filtering-section-wrapper-main', children: tiles }
			]
		}
	};
}

function cartBody() {
	const all = Object.values(PRODUCTS).flat();
	let total = 0;
	const items = state.cart.map((line) => {
		const unit = all.find((t) => t.content.sellingUnit.id === line.id)?.content.sellingUnit;
		total += (unit?.display_price ?? 0) * line.count;
		return {
			type: 'ORDER_LINE',
			id: `line-${line.id}`,
			items: [
				{
					type: 'ORDER_ARTICLE',
					id: line.id,
					name: unit?.name ?? line.id,
					price: unit?.display_price ?? 0
				}
			],
			display_price: (unit?.display_price ?? 0) * line.count
		};
	});
	return {
		type: 'ORDER',
		id: 'cart-1',
		items,
		total_count: state.cart.reduce((n, l) => n + l.count, 0),
		checkout_total_price: total
	};
}

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown, headers?: Record<string, string>) => void} send
 */
export async function handlePicnic(url, req, send) {
	if (!url.pathname.startsWith('/picnic/')) return false;
	const path = url.pathname.slice('/picnic'.length);
	const chunks = [];
	for await (const chunk of req) chunks.push(chunk);
	const text = Buffer.concat(chunks).toString('utf8');
	const parsed = /** @type {unknown} */ (JSON.parse(text || '{}'));
	/** @type {Record<string, unknown>} */
	const body = parsed && typeof parsed === 'object' ? { ...parsed } : {};
	const auth = req.headers['x-picnic-auth'];

	if (path === '/_state') return (send(200, state), true);
	if (path === '/_reset') {
		state = { logins: 0, cart: [], codes: 0 };
		return (send(200, {}), true);
	}
	if (path === '/user/login' && req.method === 'POST') {
		state.logins++;
		const secret = createHash('md5').update(PICNIC_LOGIN.password).digest('hex');
		if (body.key !== PICNIC_LOGIN.email || body.secret !== secret) {
			return (send(401, { error: { code: 'AUTH_INVALID_CRED' } }), true);
		}
		send(
			200,
			{ user_id: 'u1', second_factor_authentication_required: true },
			{ 'x-picnic-auth': PRE }
		);
		return true;
	}
	if (path === '/user/2fa/generate') {
		if (auth !== PRE) return (send(401, {}), true);
		state.codes++;
		return (send(200, {}), true);
	}
	if (path === '/user/2fa/verify') {
		if (auth !== PRE) return (send(401, {}), true);
		if (body.otp !== PICNIC_LOGIN.otp) return (send(400, { error: { code: 'OTP_INVALID' } }), true);
		send(204, undefined, { 'x-picnic-auth': FULL });
		return true;
	}
	if (auth !== FULL) return (send(401, { error: { code: 'AUTH_ERROR' } }), true);
	if (path === '/user') return (send(200, { firstname: 'Paula', lastname: 'Picnic' }), true);
	if (path === '/user/logout') return (send(200, {}), true);
	if (path === '/pages/search-page-results') {
		return (send(200, searchPage(url.searchParams.get('search_term') ?? '')), true);
	}
	if (path === '/cart/add_product') {
		const id = String(body.product_id);
		const count = Number(body.count) || 1;
		const line = state.cart.find((l) => l.id === id);
		if (line) line.count += count;
		else state.cart.push({ id, count });
		return (send(200, cartBody()), true);
	}
	if (path === '/cart') return (send(200, cartBody()), true);
	if (path === '/deliveries/summary') {
		const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
		const end = new Date(start.getTime() + 20 * 60 * 1000);
		return (
			send(200, [
				{
					delivery_id: 'd1',
					status: 'CURRENT',
					creation_time: new Date().toISOString(),
					slot: { window_start: start.toISOString(), window_end: end.toISOString() },
					orders: []
				}
			]),
			true
		);
	}
	send(404, { error: { code: 'NOT_FOUND' } });
	return true;
}
