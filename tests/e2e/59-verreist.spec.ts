import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	focusItem,
	gotoReady,
	newPage,
	pairTablet
} from './helpers';

/**
 * „Wir sind verreist“ (P16): Mama trägt den Urlaub ein – alle gelten als abwesend, das Tablet
 * zeigt nur die Uhr (oder schwarz), der Rückkehr-Korb landet am Tag vor der Rückkehr auf der
 * Einkaufsliste, und am Rückkehrtag begrüßt die Startseite mit dem Wichtigsten.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Koffer',
	email: 'mama.urlaub@example.test',
	password: 'zwei-wochen-ostsee-bitte-9',
	family: 'Familie Ostsee'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);

let mama: Page;
let tablet: Page;
let familyId = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Jonte');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const [row] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = row.id;
});

test.afterAll(async () => {
	await sql.end();
});

test('Reise eintragen: Rückkehr muss nach der Abreise liegen', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Wir sind verreist/ }).click();
	await expect(mama.getByRole('heading', { name: 'Wir sind verreist' })).toBeVisible();
	await mama.getByLabel('Abreise').fill(berlinDay());
	await mama.getByLabel('Rückkehr', { exact: true }).fill(berlinDay());
	await mama.getByRole('button', { name: 'Reise eintragen' }).click();
	await expect(mama.getByRole('alert')).toContainText('Die Rückkehr liegt nach der Abreise.');
	expect((await new AxeBuilder({ page: mama }).analyze()).violations).toEqual([]);
});

test('Unterwegs: alle abwesend, Tablet zeigt nur die Uhr, Rückkehr-Korb auf der Liste', async () => {
	await mama.getByLabel('Rückkehr', { exact: true }).fill(berlinDay(1));
	await mama.getByLabel('Rückkehr-Korb (eine Zeile je Artikel)').fill('Milch\nBrot');
	await mama.getByRole('button', { name: 'Reise eintragen' }).click();
	await expect(mama.getByRole('status')).toHaveText('Gute Reise! FamHub passt auf.');
	await expect(mama.getByTestId('trip-current')).toContainText('ihr seid unterwegs');
	await expect(mama.getByTestId('trip-current')).toContainText('Rückkehr-Korb: Milch, Brot');

	const away = await sql<{ n: number }[]>`
		select count(*)::int as n from absences where family_id = ${familyId} and trip_id is not null`;
	expect(away[0].n).toBe(2);

	await gotoReady(tablet, '/kiosk');
	const screen = tablet.getByTestId('trip-neutral');
	await expect(screen).toBeVisible();
	await expect(screen).toHaveText(/^\d{1,2}:\d{2}$/);
	await expect(tablet.getByTestId('trip-off')).toHaveCount(0);

	// Am Tag vor der Rückkehr (hier: heute) kommt der Korb auf die erste Einkaufsliste
	await expect
		.poll(
			async () =>
				(
					await sql<{ name: string }[]>`
						select name from shopping_items where family_id = ${familyId} order by name`
				).map((r) => r.name),
			{ timeout: 15_000 }
		)
		.toEqual(['Brot', 'Milch']);
});

test('Schwarzer Bildschirm, wenn gewünscht', async () => {
	await sql`update trips set screen = 'off' where family_id = ${familyId}`;
	await gotoReady(tablet, '/kiosk');
	await expect(tablet.getByTestId('trip-off')).toBeVisible();
	await expect(tablet.getByTestId('trip-off')).toHaveText('');
});

test('Rückkehrtag: Willkommen zurück auf dem Tablet, dann Reise beenden', async () => {
	await sql`update trips set from_day = ${berlinDay(-2)}, to_day = ${berlinDay()}
		where family_id = ${familyId}`;
	await gotoReady(tablet, '/kiosk');
	await expect(tablet.getByTestId('trip-off')).toHaveCount(0);
	const welcome = focusItem(tablet, 'welcome');
	await expect(welcome).toContainText('Willkommen zurück!');
	await expect(welcome).toContainText('2 Artikel aus dem Rückkehr-Korb auf der Einkaufsliste');

	await mama.goto('/app/verreist');
	await expect(mama.getByTestId('trip-current')).toContainText('heute zurück');
	await mama.getByRole('button', { name: 'Wir sind zurück – Reise beenden' }).click();
	await expect(mama.getByRole('status')).toHaveText('Reise beendet.');
	await expect(mama.getByRole('button', { name: 'Reise eintragen' })).toBeVisible();
	const left = await sql<{ n: number }[]>`
		select count(*)::int as n from absences where family_id = ${familyId}`;
	expect(left[0].n).toBe(0);
});
