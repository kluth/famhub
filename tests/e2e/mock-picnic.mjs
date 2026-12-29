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

/**
 * @type {{ logins: number; cart: { id: string; count: number }[]; codes: number;
 *   delivered: { id: string; count: number }[] | null }}
 */
let state = { logins: 0, cart: [], codes: 0, delivered: null };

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
	champignons: [tile('s5001', 'Champignons braun', '250 g', 149)],
	schokocreme: [tile('s6001', 'Nuss-Nougat-Creme', '400 g', 349)]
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

/** @param {{ id: string; count: number }[]} lines */
function orderLines(lines) {
	const all = Object.values(PRODUCTS).flat();
	let total = 0;
	const items = lines.map((line) => {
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
					unit_quantity: unit?.unit_quantity ?? '',
					price: unit?.display_price ?? 0
				}
			],
			decorators: [{ type: 'QUANTITY', quantity: line.count }],
			display_price: (unit?.display_price ?? 0) * line.count
		};
	});
	return { items, total };
}

/** Lieferfenster morgen 17–18 Uhr, Bestellschluss heute in drei Stunden, Mindestbestellwert 35 € */
function slots() {
	const now = Date.now();
	const start = new Date(now + 24 * 60 * 60 * 1000);
	return [
		{
			slot_id: 'slot-1',
			hub_id: 'h1',
			fc_id: 'f1',
			window_start: start.toISOString(),
			window_end: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
			cut_off_time: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
			is_available: true,
			selected: true,
			reserved: false,
			minimum_order_value: 3500,
			slot_characteristics: []
		}
	];
}

function cartBody() {
	const { items, total } = orderLines(state.cart);
	return {
		type: 'ORDER',
		id: 'cart-1',
		items,
		total_count: state.cart.reduce((n, l) => n + l.count, 0),
		checkout_total_price: total,
		delivery_slots: slots(),
		selected_slot: { slot_id: 'slot-1', state: 'EXPLICIT' }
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
		state = { logins: 0, cart: [], codes: 0, delivered: null };
		return (send(200, {}), true);
	}
	// Test: Der Korb wird bestellt und ist gestern geliefert worden
	if (path === '/_deliver') {
		state.delivered = state.cart;
		state.cart = [];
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
		const wanted = Array.isArray(parsed) ? parsed.map(String) : [];
		const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
		const end = new Date(start.getTime() + 20 * 60 * 1000);
		const yesterday = new Date(Date.now() - 20 * 60 * 60 * 1000);
		const list = [
			{
				delivery_id: 'd1',
				status: 'CURRENT',
				creation_time: new Date().toISOString(),
				slot: { window_start: start.toISOString(), window_end: end.toISOString() },
				orders: []
			},
			...(state.delivered
				? [
						{
							delivery_id: 'd0',
							status: 'COMPLETED',
							creation_time: yesterday.toISOString(),
							slot: {
								window_start: yesterday.toISOString(),
								window_end: new Date(yesterday.getTime() + 3600_000).toISOString()
							},
							orders: []
						}
					]
				: [])
		];
		return (
			send(
				200,
				list.filter((d) => !wanted.length || wanted.includes(d.status))
			),
			true
		);
	}
	if (path === '/deliveries/d0' && state.delivered) {
		const { items, total } = orderLines(state.delivered);
		const yesterday = new Date(Date.now() - 20 * 60 * 60 * 1000);
		return (
			send(200, {
				delivery_id: 'd0',
				status: 'COMPLETED',
				creation_time: yesterday.toISOString(),
				slot: { window_start: yesterday.toISOString() },
				orders: [
					{
						id: 'o0',
						status: 'COMPLETED',
						items,
						total_price: total,
						checkout_total_price: total
					}
				]
			}),
			true
		);
	}
	send(404, { error: { code: 'NOT_FOUND' } });
	return true;
}
