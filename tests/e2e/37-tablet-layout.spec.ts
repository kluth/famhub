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

test('Lange Einkaufsliste am Tablet lässt sich bis zum letzten Artikel scrollen', async ({
	browser
}) => {
	const parent = await demoFamily(browser, 'Familie Langliste');
	const sql = postgres(DB, { onnotice: () => {} });
	await sql`update families set voice_enabled = true where name = 'Familie Langliste'`;
	const [fam] = await sql<
		{ id: string }[]
	>`select id from families where name = 'Familie Langliste'`;
	const [list] = await sql<{ id: string }[]>`
		select id from shopping_lists where family_id = ${fam.id} order by created_at limit 1`;
	for (let i = 1; i <= 40; i++) {
		await sql`insert into shopping_items (family_id, list_id, name, category)
			values (${fam.id}, ${list.id}, ${`Artikel ${String(i).padStart(2, '0')}`}, 'sonstiges')`;
	}
	await sql.end();
	const tablet = await newPage(browser, SIZES[0]);
	await pairTablet(parent, tablet);
	await tablet.goto(`/kiosk/shopping/${list.id}`);
	const scroller = tablet.getByTestId('shopping-scroll');
	await expect(scroller).toBeVisible();
	// Die Liste scrollt in sich, nicht die ganze Seite
	const box = await scroller.boundingBox();
	expect(box!.y + box!.height).toBeLessThanOrEqual(SIZES[0].height);
	await scroller.hover();
	for (let i = 0; i < 20; i++) await tablet.mouse.wheel(0, 600);
	const last = tablet.getByText('Artikel 40', { exact: true });
	await expect(last).toBeInViewport();
	// Der Schnellzugriff unten rechts verdeckt den letzten Artikel nicht
	const item = await last.boundingBox();
	const quick = tablet.getByTestId('quick-fab');
	const fab = (await quick.count()) ? await quick.boundingBox() : null;
	if (fab) expect(item!.y + item!.height <= fab.y || item!.x + item!.width <= fab.x).toBe(true);
	expect(await audit(tablet)).toEqual([]);
});
