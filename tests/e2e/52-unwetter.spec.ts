import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, createFamily, gotoReady, newPage, pairTablet, gotoOpen } from './helpers';
import { ALERT_LAT, ALERT_LON } from './mock-brightsky.mjs';

/**
 * Amtliche Wetterwarnungen (P8): Am Testort meldet der DWD Glätte. Das Tablet zeigt sie, die
 * Erwachsenen bekommen genau eine Mitteilung, und mit Räumpflicht gibt es einmal am Tag die
 * Aufgabe „Gehweg räumen und streuen“. Alles in der Weboberfläche abschaltbar.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Streusalz',
	email: 'mama.streusalz@example.test',
	password: 'gehweg-vor-sieben-frei-8',
	family: 'Familie Streusalz'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const UTC_DAY = () => new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 - 3_600_000);

let mama: Page;
let tablet: Page;
let familyId = '';

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).disableRules(['meta-viewport']).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const [row] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = row.id;
	await sql`update families set location_name = 'Testort', latitude = ${ALERT_LAT},
		longitude = ${ALERT_LON} where id = ${familyId}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Räumpflicht in den Einstellungen einschalten', async () => {
	await gotoOpen(mama, '/app/settings');
	const box = mama.getByTestId('warning-settings');
	await expect(box.getByLabel(/Amtliche Warnungen/)).toBeChecked();
	await expect(box.getByLabel(/Räumpflicht/)).not.toBeChecked();
	await box.getByLabel(/Räumpflicht/).check();
	await box.getByRole('button', { name: 'Speichern' }).click();
	await expect(box.getByText('Gespeichert.', { exact: true })).toBeVisible();
	await mama.reload();
	await expect(mama.getByTestId('warning-settings').getByLabel(/Räumpflicht/)).toBeChecked();
	await axe(mama);
});

test('Glätte: Hinweis am Tablet, eine Mitteilung, eine Räum-Aufgabe', async () => {
	await gotoReady(tablet, '/kiosk');
	const focus = tablet.getByTestId('focus');
	await expect(focus.getByText('Amtliche Wetterwarnung').first()).toBeVisible();
	await expect(focus.getByText('Glätte', { exact: true }).first()).toBeVisible();
	await axe(tablet);

	const key = `alert:test.glaette.${UTC_DAY().toISOString().slice(0, 10)}`;
	await expect
		.poll(
			async () =>
				(await sql`select 1 from notice_log where family_id = ${familyId} and key = ${key}`).length,
			{ timeout: 15_000 }
		)
		.toBe(1);
	const chores = async () =>
		(
			await sql`select 1 from chores where family_id = ${familyId}
				and title = 'Gehweg räumen und streuen'`
		).length;
	await expect.poll(chores, { timeout: 15_000 }).toBe(1);
	// Der Hintergrund läuft weiter – es bleibt bei einer Aufgabe und einer Mitteilung
	await tablet.waitForTimeout(5_000);
	expect(await chores()).toBe(1);
	expect(
		(await sql`select 1 from notice_log where family_id = ${familyId} and key like 'alert:%'`)
			.length
	).toBe(1);
});

test('Warnungen aus: das Tablet zeigt nichts mehr', async () => {
	await gotoOpen(mama, '/app/settings');
	const box = mama.getByTestId('warning-settings');
	await box.getByLabel(/Amtliche Warnungen/).uncheck();
	await box.getByRole('button', { name: 'Speichern' }).click();
	await expect(box.getByText('Gespeichert.', { exact: true })).toBeVisible();
	await gotoReady(tablet, '/kiosk');
	await expect(tablet.getByTestId('focus')).toBeVisible();
	await expect(tablet.getByText('Amtliche Wetterwarnung')).toHaveCount(0);
});
