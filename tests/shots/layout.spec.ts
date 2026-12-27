import { mkdirSync, writeFileSync } from 'node:fs';
import postgres from 'postgres';
import { test } from '@playwright/test';
import { demoFamily } from '../e2e/demo';
import { newPage, pairTablet } from '../e2e/helpers';
import { audit, SIZES, VIEWS, type Finding } from '../e2e/layout-audit';

/**
 * Layout-Prüfung am Tablet (Galaxy Tab A11+ in Fully Kiosk): jede Ansicht in den exakten
 * Maßen, mit und ohne Android-Navigationsleiste. Sucht nach Dingen, die man am Gerät sieht:
 * seitliches Scrollen, Seite scrollt als Ganzes, feste Knöpfe über Bedienelementen,
 * abgeschnittener Text, zu kleine Tippflächen.
 *
 *   npm run build && npx playwright test -c playwright.shots.config.ts layout
 *
 * Ergebnis: test-results/shots/layout/report.json und je Ansicht ein Bild.
 */

const DIR = `${process.env.SHOTS_DIR ?? 'test-results/shots'}/layout`;

test('Layout am Tablet', async ({ browser }) => {
	test.setTimeout(600_000);
	mkdirSync(DIR, { recursive: true });
	const parent = await demoFamily(browser);
	// Wie am echten Tablet: Sprache an (Mikrofon oben, Timer), Schnellzugriff unten
	const sql = postgres(
		process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
		{ onnotice: () => {} }
	);
	await sql`update families set voice_enabled = true where name = 'Familie Berger'`;
	await sql.end();
	const tablet = await newPage(browser, SIZES[0]);
	await pairTablet(parent, tablet);
	const report: Record<string, Finding[]> = {};

	async function check(name: string) {
		await tablet.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
		await tablet.waitForTimeout(500);
		report[name] = await audit(tablet);
		await tablet.screenshot({ path: `${DIR}/${name}.png`, animations: 'disabled' });
		writeFileSync(`${DIR}/report.json`, JSON.stringify(report, null, '\t'));
	}

	for (const size of SIZES) {
		await tablet.setViewportSize(size);
		for (const [path, name] of VIEWS) {
			await tablet.goto(path);
			await check(`${size.name}-${name}`);
		}
		// Zustände: angemeldet, Timer läuft, Schnellzugriff offen, Sprach-Fenster offen
		await tablet.goto('/kiosk');
		await tablet.getByTestId('member-Mama').click();
		await tablet.waitForTimeout(300);
		await check(`${size.name}-start-angemeldet`);
		await tablet.goto('/kiosk/shopping');
		await check(`${size.name}-einkauf-angemeldet`);
		await tablet.goto('/kiosk');
		await tablet
			.waitForFunction(() => 'famhubVoice' in window, null, { timeout: 15_000 })
			.catch(() => {});
		await tablet.evaluate(async () => {
			const v = (window as unknown as { famhubVoice?: { sendText(t: string): Promise<void> } })
				.famhubVoice;
			await v?.sendText('Stell einen Timer auf 5 Minuten');
		});
		await tablet.waitForTimeout(1500);
		await check(`${size.name}-start-timer`);
		// Timer lebt im Tablet: ohne Neuladen weiter
		await tablet.locator('nav a[href="/kiosk/chores"]').click();
		await tablet.waitForURL('**/kiosk/chores');
		await check(`${size.name}-aufgaben-timer`);
		// Nach ein paar Sekunden klappt der Timer von selbst in den Schnellzugriff
		await tablet.getByTestId('timer').waitFor({ state: 'detached', timeout: 15_000 });
		await check(`${size.name}-aufgaben-timer-klein`);
		const quick = tablet.getByTestId('quick-fab');
		await quick.click();
		await check(`${size.name}-aufgaben-schnellzugriff`);
		await quick.click();
		await tablet.evaluate(() => {
			const v = (window as unknown as { famhubVoice?: { sendText(t: string): Promise<void> } })
				.famhubVoice;
			void v?.sendText('Was gibt es heute zu essen?');
		});
		await tablet.waitForTimeout(1200);
		await check(`${size.name}-sprache`);
		await tablet.reload();
	}
});
