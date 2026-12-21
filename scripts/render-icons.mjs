// Erzeugt die PNG-Icons der App aus src/lib/assets/favicon.svg.
// Aufruf: node scripts/render-icons.mjs (braucht den Playwright-Chromium)
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const svg = await readFile(new URL('../src/lib/assets/favicon.svg', import.meta.url), 'utf8');
const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
/** @param {string} name */
const out = (name) => new URL(`../static/icons/${name}`, import.meta.url).pathname;

/** Varianten: normal, „maskable“ (Motiv im sicheren Bereich, vollflächig) und Badge (nur Umriss). */
const variants = [
	{ name: 'icon-192.png', size: 192, body: svg },
	{ name: 'icon-512.png', size: 512, body: svg },
	{ name: 'apple-touch-icon.png', size: 180, body: svg.replace('rx="112"', 'rx="0"') },
	{
		name: 'maskable-512.png',
		size: 512,
		body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#1c2621"/><g transform="translate(64 64) scale(.75)">${inner.replace(/<rect[^>]*\/>/, '')}</g></svg>`
	},
	{
		// Android zeigt das Badge einfarbig: weiße Haus-Silhouette, Herz ausgestanzt
		name: 'badge-96.png',
		size: 96,
		body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="60 76 392 392"><mask id="m"><path d="M256 92 76 236a20 20 0 0 0 25 31l19-15v148a28 28 0 0 0 28 28h216a28 28 0 0 0 28-28V252l19 15a20 20 0 0 0 25-31Z" fill="#fff"/><path d="M256 386s-92-52-92-110c0-30 22-50 48-50 20 0 34 11 44 26 10-15 24-26 44-26 26 0 48 20 48 50 0 58-92 110-92 110Z" fill="#000"/></mask><rect x="0" y="0" width="512" height="512" fill="#fff" mask="url(#m)"/></svg>`
	}
];

/** Icons der App-Shortcuts (lange auf das App-Symbol drücken): Lucide-Symbole wie in der App. */
const lucide = async (/** @type {string} */ name) => {
	const src = await readFile(
		new URL(`../node_modules/@lucide/svelte/dist/icons/${name}.svelte`, import.meta.url),
		'utf8'
	);
	/** @type {unknown} */
	const raw = JSON.parse(/"node": (\[.*?\]) \};/s.exec(src)?.[1] ?? '[]');
	const nodes = /** @type {[string, Record<string, string>][]} */ (raw);
	return nodes
		.map(
			([tag, attrs]) =>
				`<${tag} ${Object.entries(attrs)
					.map(([k, v]) => `${k}="${v}"`)
					.join(' ')}/>`
		)
		.join('');
};
for (const [name, icon] of [
	['shortcut-shopping.png', 'shopping-cart'],
	['shortcut-calendar.png', 'calendar-days'],
	['shortcut-chores.png', 'list-checks'],
	['shortcut-board.png', 'sticky-note']
]) {
	variants.push({
		name,
		size: 96,
		body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="48" fill="#1c2621"/><g transform="translate(24 24) scale(2)" fill="none" stroke="#86cfae" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${await lucide(icon)}</g></svg>`
	});
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const v of variants) {
	await page.setViewportSize({ width: v.size, height: v.size });
	await page.setContent(
		`<style>html,body{margin:0;background:transparent}svg{display:block;width:${v.size}px;height:${v.size}px}</style>${v.body}`
	);
	await page.screenshot({ path: out(v.name), omitBackground: true });
	console.log('✓', v.name);
}
await browser.close();
