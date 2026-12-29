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
 * Kinder-Selbstständig-Modus (P16): Sind beide Eltern krank eingetragen, führt das Tablet die
 * Kinder durch den Tag und nennt den Notfall-Kontakt. Ist ein Elternteil wieder fit, verschwindet
 * die Karte.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Grippe',
	email: 'mama.grippe@example.test',
	password: 'alle-liegen-flach-heute-5',
	family: 'Familie Grippe'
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

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Tilda');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const [row] = await sql<{ family_id: string; id: string }[]>`
		select m.family_id, m.id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family} and m.role = 'parent'`;
	const [papa] = await sql<{ id: string }[]>`
		insert into members (family_id, role, display_name, avatar, color)
		values (${row.family_id}, 'parent', 'Papa Grippe', '🧔', '#3b82f6') returning id`;
	await sql`insert into health_contacts (family_id, kind, name, phone)
		values (${row.family_id}, 'family', 'Oma Rita', '0221 555')`;
	for (const id of [row.id, papa.id]) {
		await sql`insert into absences (family_id, member_id, from_day, to_day, reason)
			values (${row.family_id}, ${id}, ${berlinDay()}, ${berlinDay(1)}, 'sick')`;
	}
});

test.afterAll(async () => {
	await sql.end();
});

test('Beide Eltern krank: das Tablet führt die Kinder durch den Tag', async () => {
	await gotoReady(tablet, '/kiosk');
	const card = focusItem(tablet, 'selfcare');
	await expect(card).toContainText('Mama Grippe und Papa Grippe sind krank – heute helft ihr mit!');
	await expect(card).toContainText('Im Notfall: Oma Rita (0221 555) oder 112');
});

test('Ein Elternteil wieder fit: die Karte verschwindet', async () => {
	await sql`delete from absences where member_id in (
		select id from members where display_name = 'Papa Grippe')`;
	await gotoReady(tablet, '/kiosk');
	await expect(tablet.getByTestId('focus')).toBeVisible();
	await expect(focusItem(tablet, 'selfcare')).toHaveCount(0);
});

test('Wer unterwegs ist, isst nicht mit: Zutaten für die Esser des Tages', async () => {
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	const [papa] = await sql<{ id: string }[]>`
		select id from members where family_id = ${fam.id} and display_name = 'Papa Grippe'`;
	const day = berlinDay(1);
	await sql`insert into absences (family_id, member_id, from_day, to_day, reason, note)
		values (${fam.id}, ${papa.id}, ${day}, ${day}, 'away', 'Dienstreise')`;
	const [dish] = await sql<{ id: string }[]>`
		insert into dishes (family_id, name, icon, ingredients, servings)
		values (${fam.id}, 'Pfannkuchen', '🥞', ${['400 g Mehl', '4 Eier']}, 4) returning id`;
	await sql`insert into meals (family_id, date, slot, title, icon, dish_id)
		values (${fam.id}, ${day}, 'dinner', 'Pfannkuchen', '🥞', ${dish.id})`;

	await mama.goto(`/app/meals/${day}`);
	await mama.getByRole('button', { name: 'Zutaten auf die Liste' }).click();
	await expect(mama.getByText('2 Zutaten auf die Einkaufsliste gesetzt.')).toBeVisible();
	// Mama (krank, aber zu Hause) und Tilda essen – Papa ist unterwegs: 2 von 4 Portionen
	const items = await sql<{ name: string; quantity: string | null }[]>`
		select name, quantity from shopping_items where family_id = ${fam.id} order by name`;
	expect(items).toEqual([
		{ name: 'Eier', quantity: '2' },
		{ name: 'Mehl', quantity: '200 g' }
	]);
});
