// Ersatz für Open Food Facts in E2E-Tests
/** @type {Record<string, { product_name: string; brands: string; quantity: string }>} */
const PRODUCTS = {
	4006381333931: { product_name: 'Naturjoghurt 3,5%', brands: 'Landliebe', quantity: '500 g' }
};

/**
 * @param {URL} url
 * @param {(status: number, body?: unknown) => void} send
 */
export function handleOpenFoodFacts(url, send) {
	const m = /^\/off\/api\/v2\/product\/(\d+)\.json$/.exec(url.pathname);
	if (!m) return false;
	const product = PRODUCTS[m[1]];
	if (!product) send(404, { status: 0, status_verbose: 'product not found' });
	else send(200, { status: 1, code: m[1], product });
	return true;
}
