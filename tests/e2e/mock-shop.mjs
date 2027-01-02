// Ersatz für Shop- und Produktseiten in E2E-Tests: Preis als JSON-LD, als Meta-Angabe, gar
// nicht oder gesperrt (403). Den Preis legt der Test fest (POST /mock/shop).

/** @type {Record<string, { price: number | null, kind: 'ld' | 'meta' | 'none' | 'blocked' }>} */
const pages = {};
const hits = /** @type {Record<string, number>} */ ({});

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown) => void} send
 * @param {import('node:http').ServerResponse} res
 * @param {() => Promise<unknown>} readBody
 */
export async function handleShop(url, req, send, res, readBody) {
	if (url.pathname === '/mock/shop' && req.method === 'POST') {
		const { slug, price, kind } =
			/** @type {{ slug: string, price: number | null, kind?: 'ld' | 'meta' | 'none' | 'blocked' }} */ (
				await readBody()
			);
		pages[slug] = { price, kind: kind ?? 'ld' };
		send(204);
		return true;
	}
	if (url.pathname === '/mock/shop' && req.method === 'GET') {
		send(200, { hits });
		return true;
	}
	const slug = url.pathname.match(/^\/shop\/([\w-]+)$/)?.[1];
	if (!slug) return false;
	hits[slug] = (hits[slug] ?? 0) + 1;
	const page = pages[slug] ?? { price: null, kind: 'none' };
	if (page.kind === 'blocked') {
		res.writeHead(403, { 'content-type': 'text/html' });
		res.end('<html><title>Sichere Verbindung wird überprüft</title></html>');
		return true;
	}
	const head =
		page.kind === 'ld'
			? `<script type="application/ld+json">${JSON.stringify({
					'@context': 'https://schema.org',
					'@type': 'Product',
					name: slug,
					offers: { '@type': 'Offer', price: page.price?.toFixed(2), priceCurrency: 'EUR' }
				})}</script>`
			: page.kind === 'meta'
				? `<meta property="product:price:amount" content="${page.price}">`
				: '';
	res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
	res.end(
		`<!doctype html><html><head><title>${slug}</title>${head}</head><body>Produkt</body></html>`
	);
	return true;
}
