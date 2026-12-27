import { test, expect } from '@playwright/test';
import postgres from 'postgres';
import { demoFamily } from './demo';
import { newPage, pairTablet } from './helpers';
import { audit, SIZES, VIEWS } from './layout-audit';

// Jede Tablet-Ansicht in den exakten Maßen des Geräts (mit und ohne Android-Leiste):
// nichts scrollt seitlich, keine Seite scrollt als Ganzes, nichts liegt über Knöpfen,
// kein Text ist abgeschnitten, jede Tippfläche ist mindestens 44 px groß.

const DB = process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test';

test('Tablet-Ansichten passen genau auf den Bildschirm', async ({ browser }) => {
	test.setTimeout(240_000);
	const parent = await demoFamily(browser, 'Familie Layout');
	// Wie am echten Tablet: Sprache an (Mikrofon oben, Timer, Schnellzugriff)
	const sql = postgres(DB, { onnotice: () => {} });
	await sql`update families set voice_enabled = true where name = 'Familie Layout'`;
	await sql.end();
	const tablet = await newPage(browser, SIZES[0]);
	await pairTablet(parent, tablet);

	const problems: string[] = [];
	async function check(name: string) {
		await tablet.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
		await tablet.waitForTimeout(300);
		for (const f of await audit(tablet)) problems.push(`${name}: ${f.kind} – ${f.detail}`);
	}

	for (const size of SIZES) {
		await tablet.setViewportSize(size);
		for (const [path, name] of VIEWS) {
			await tablet.goto(path);
			await check(`${size.name} ${name}`);
		}
		await tablet.goto('/kiosk');
		await tablet.getByTestId('member-Mama').click();
		await check(`${size.name} angemeldet`);
		await tablet.goto('/kiosk/shopping');
		await check(`${size.name} einkauf angemeldet`);
	}
	expect(problems).toEqual([]);
});

test('Sprach-Timer klappt von selbst in den Schnellzugriff, der sich wieder schließen lässt', async ({
	browser
}) => {
	const parent = await demoFamily(browser, 'Familie Timerlayout');
	const sql = postgres(DB, { onnotice: () => {} });
	await sql`update families set voice_enabled = true where name = 'Familie Timerlayout'`;
	await sql.end();
	const tablet = await newPage(browser, SIZES[0]);
	await pairTablet(parent, tablet);
	await tablet.goto('/kiosk/chores');
	await tablet.waitForFunction(() => 'famhubVoice' in window);
	await tablet.evaluate(async () => {
		const v = (window as unknown as { famhubVoice: { sendText(t: string): Promise<void> } })
			.famhubVoice;
		await v.sendText('Stell einen Timer auf 5 Minuten');
	});
	const timer = tablet.getByTestId('timer');
	await expect(timer).toBeVisible();
	await tablet.keyboard.press('Escape');
	// Nach ein paar Sekunden gibt der Timer die Aufgaben wieder frei
	await expect(timer).toBeHidden({ timeout: 15_000 });
	const fab = tablet.getByTestId('quick-fab');
	await fab.click();
	await expect(tablet.getByTestId('quick-timer')).toContainText(/noch/);
	expect(await audit(tablet)).toEqual([]);
	// Das X auf dem Knopf schließt die Liste wieder
	await fab.click();
	await expect(tablet.getByTestId('quick-list')).toBeHidden();
});
