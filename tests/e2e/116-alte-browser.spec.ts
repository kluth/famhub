import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'acorn';
import { expect, test, type Page } from '@playwright/test';
import { createFamily, newPage, pairTablet } from './helpers';

/**
 * Ältere Browser (Fernseher ab etwa 2021, Chromium 76): Der Programmcode ist so übersetzt,
 * dass sie ihn verstehen, und sie bekommen vereinfachte Stylesheets. Startet FamHub gar
 * nicht, erklärt ein Hinweis, was man stattdessen tun kann.
 */
const PAPA = {
	name: 'Papa',
	email: 'papa.alt@example.test',
	password: 'alt-116-roehrenfernseher',
	family: 'Familie Röhre'
};
const TV = { width: 1280, height: 720 };
const CLIENT = 'build/client/_app/immutable';

function files(dir: string, ext: string): string[] {
	return readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? files(p, ext) : p.endsWith(ext) ? [p] : [];
	});
}

/** Syntax, die Chromium 76 nicht kennt (?., ??, ||=, private Methoden, static {}) */
function tooNew(node: unknown, found: string[] = []): string[] {
	if (!node || typeof node !== 'object' || found.length > 3) return found;
	const n = node as Record<string, unknown>;
	if (n.type === 'ChainExpression') found.push('?.');
	if (n.type === 'LogicalExpression' && n.operator === '??') found.push('??');
	if (n.type === 'AssignmentExpression' && /^(\|\||&&|\?\?)=$/.test(String(n.operator)))
		found.push(String(n.operator));
	if (n.type === 'StaticBlock') found.push('static {}');
	if (n.type === 'MethodDefinition' && (n.key as { type?: string })?.type === 'PrivateIdentifier')
		found.push('#methode()');
	for (const value of Object.values(n)) {
		if (Array.isArray(value)) for (const v of value) tooNew(v, found);
		else if (value && typeof value === 'object') tooNew(value, found);
	}
	return found;
}

test('Programmcode und Stylesheets sind für Chromium 76 übersetzt', () => {
	const problems: string[] = [];
	for (const file of files(CLIENT, '.js')) {
		const ast = parse(readFileSync(file, 'utf8'), { ecmaVersion: 2022, sourceType: 'module' });
		const found = tooNew(ast);
		if (found.length) problems.push(`${file}: ${found.join(', ')}`);
	}
	expect(problems).toEqual([]);

	const sheets = files(join(CLIENT, 'assets'), '.css').filter((f) => !f.endsWith('.legacy.css'));
	expect(sheets.length).toBeGreaterThan(0);
	for (const sheet of sheets) {
		const legacy = readFileSync(sheet.replace(/\.css$/, '.legacy.css'), 'utf8');
		for (const modern of ['@layer', 'color-mix(', ':where(', ':is(', 'width>=', '@property']) {
			expect(legacy, `${sheet}: ${modern}`).not.toContain(modern);
		}
	}
	// Ohne Daten-URIs (SVG-Pfeil im Auswahlfeld) bleibt kein oklch übrig
	const main = files(join(CLIENT, 'assets'), '.legacy.css').map((f) => readFileSync(f, 'utf8'));
	expect(main.join('').replace(/url\([^)]*\)/g, '')).not.toContain('oklch(');
});

async function sheetsOf(page: Page) {
	return page.evaluate(() =>
		[...document.styleSheets].map((s) => s.href ?? '').filter((h) => h.includes('/_app/'))
	);
}

test('Alt-Browser-Modus: vereinfachte Stylesheets, Startseite am Fernseher bleibt lesbar', async ({
	browser
}) => {
	test.setTimeout(120_000);
	const papa = await createFamily(browser, PAPA);
	const tv = await newPage(browser, TV);
	await tv.goto('/kiosk/pair?famhub-legacy=1');
	await expect(tv.locator('html[data-legacy]')).toBeAttached();
	await pairTablet(papa, tv, 'Ferienwohnung');
	await tv.locator('html[data-hydrated]').waitFor({ state: 'attached' });

	// Nur die .legacy.css-Fassungen sind geladen – auch für nachgeladene Seiten
	await expect.poll(() => sheetsOf(tv)).not.toEqual([]);
	expect((await sheetsOf(tv)).every((h) => h.endsWith('.legacy.css'))).toBe(true);
	await tv.goto('/kiosk/calendar');
	await expect
		.poll(async () => (await sheetsOf(tv)).every((h) => h.endsWith('.legacy.css')))
		.toBe(true);
	await tv.goto('/kiosk');

	// Farben, Kacheln und Kopfzeile sind da (nicht nur nackter Text)
	const look = await tv.evaluate(() => {
		const tile = document.querySelector('main .tile');
		const style = tile ? getComputedStyle(tile) : null;
		return {
			body: getComputedStyle(document.body).backgroundColor,
			tile: style?.backgroundColor ?? '',
			radius: style?.borderTopLeftRadius ?? '',
			sizing: getComputedStyle(document.body).boxSizing,
			width: tile?.getBoundingClientRect().width ?? 0
		};
	});
	expect(look.tile).not.toMatch(/^(rgba\(0, 0, 0, 0\)|transparent|)$/);
	expect(look.radius).not.toBe('0px');
	expect(look.sizing).toBe('border-box');
	expect(look.width).toBeGreaterThan(200);
	expect(look.width).toBeLessThan(TV.width);
	await expect(tv.getByRole('heading', { level: 1 })).toBeVisible();

	// Moderne Browser ohne Schalter bekommen weiter die Originale
	const modern = await newPage(browser, TV);
	await modern.goto('/login');
	expect(await modern.locator('html[data-legacy]').count()).toBe(0);
	expect((await sheetsOf(modern)).some((h) => h.endsWith('.legacy.css'))).toBe(false);
	await modern.close();
	await tv.close();
});

test('Startet FamHub nicht, erklärt ein Hinweis, was man tun kann', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser, TV);
	// So sieht es aus, wenn der Browser den Programmcode nicht ausführen kann
	await page.route('**/_app/immutable/**/*.js', (route) => route.abort());
	await page.goto('/login?famhub-legacy=1');
	const hint = page.getByRole('alertdialog', { name: 'Dieser Browser ist zu alt für FamHub' });
	await expect(hint).toBeVisible({ timeout: 25_000 });
	await expect(hint).toContainText('Bildschirm von Handy, Tablet oder Laptop');
	await expect(hint).toContainText('Mehr → Fernbedienung');
	const go = hint.getByRole('button', { name: 'Trotzdem weiter' });
	await expect(go).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(hint).toBeHidden();
	await page.close();
});
