import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady } from './helpers';

/** Einzelideen: Festmenü mit Allergen-Prüfung, Garplan rückwärts, Vorbestellungen mit Fristen */
test.describe.configure({ mode: 'serial' });

const OMA = {
	name: 'Oma',
	email: 'oma.festmenue@example.test',
	password: 'festmenue-104-gans',
	family: 'Familie Festtafel'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test.afterAll(async () => {
	await sql.end();
});

test('Festmenü: Allergene gegen Esser, Garplan, Vorbestellung als Frist', async ({ browser }) => {
	test.setTimeout(120_000);
	const oma = await createFamily(browser, OMA);
	await addChild(oma, 'Ben');
	await sql`update members set health_notes = 'Laktoseintoleranz'
		where display_name = 'Ben' and family_id = (select id from families where name = ${OMA.family})`;
	const day = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
	const orderBy = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
	const pickup = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10);

	await gotoReady(oma, '/app/feste');
	await oma.getByLabel('Titel').fill('Weihnachtsessen');
	await oma.getByLabel('Datum').fill(day);
	await oma.getByRole('button', { name: 'Fest anlegen' }).click();
	await expect(oma.getByRole('heading', { name: '🎉 Weihnachtsessen' })).toBeVisible();
	await oma.getByLabel('Gäste hinzufügen (Komma oder je Zeile)').fill('Onkel Jo');
	await oma.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(oma.getByText('1 Gast eingetragen.')).toBeVisible();
	await sql`update party_guests set allergies = 'Nussallergie' where name = 'Onkel Jo'`;

	await oma.getByTestId('party-menu').click();
	await expect(oma.getByRole('heading', { name: '🍽️ Festmenü' })).toBeVisible();
	await expect(oma.getByTestId('feast-allergic')).toContainText('Ben: Milch');
	await expect(oma.getByTestId('feast-allergic')).toContainText('Onkel Jo: Nüsse');

	const menu = oma.getByTestId('feast-menu');
	async function course(
		name: string,
		dish: string,
		ready: string,
		cook: string,
		oven = '',
		temp = ''
	) {
		const add = menu.getByTestId('feast-course-new');
		await add.getByLabel('Gang', { exact: true }).selectOption(name);
		await add.getByLabel('Gericht').fill(dish);
		await add.getByLabel('Servieren um').fill(ready);
		await add.getByLabel('Dauer gesamt (Min.)').fill(cook);
		await add.getByLabel('davon im Ofen (Min.)').fill(oven);
		await add.getByLabel('Ofen °C').fill(temp);
		const before = await menu.getByTestId('feast-course').count();
		await add.getByTestId('feast-course-add').click();
		await expect(oma.getByRole('status')).toHaveText('Gang eingetragen.');
		// Die Meldung steht schon vom letzten Gang da: erst weiter, wenn der neue Gang steht
		await expect(menu.getByTestId('feast-course')).toHaveCount(before + 1);
		await expect(add.getByLabel('Gericht')).toHaveValue('');
	}
	await course('Hauptgang', 'Gänsebraten', '18:00', '240', '180', '160');
	await course('Beilage', 'Kartoffelgratin mit Sahne', '18:00', '60', '45', '200');
	await course('Dessert', 'Mandelpudding', '19:30', '1440');

	const courses = menu.getByTestId('feast-course');
	await expect(courses).toHaveCount(3);
	await expect(courses.nth(0).getByTestId('feast-warning')).toHaveCount(0);
	await expect(courses.nth(1).getByTestId('feast-warning')).toHaveText('⚠️ Nicht für Ben: Milch');
	await expect(courses.nth(2).getByTestId('feast-warning')).toContainText('Ben: Milch');
	await expect(courses.nth(2).getByTestId('feast-warning')).toContainText('Onkel Jo: Nüsse');

	const plan = oma.getByTestId('feast-plan');
	await expect(plan).toContainText('Vortag 19:30 Mandelpudding anfangen');
	await expect(plan).toContainText('14:00 Gänsebraten anfangen');
	await expect(plan).toContainText('15:00 Gänsebraten in den Ofen bei 160°');
	await expect(plan.getByTestId('feast-clash')).toContainText('17:15–18:00');

	// Vorbestellung beim Metzger: zwei Fristen im Fristenwächter
	const orders = oma.getByTestId('feast-orders');
	await orders.getByLabel('Wo').fill('Metzger Kraus');
	await orders.getByLabel('Was').fill('Gans, 5 kg');
	await orders.getByLabel('Bestellen bis').fill(orderBy);
	await orders.getByLabel('Abholen am').fill(pickup);
	await orders.getByLabel('ab', { exact: true }).fill('09:00');
	await orders.getByLabel('bis', { exact: true }).fill('12:00');
	await orders.getByLabel('Wer holt ab').selectOption({ label: 'Oma' });
	await orders.getByTestId('pre-order-add').click();
	await expect(oma.getByRole('status')).toContainText('Vorbestellung eingetragen');
	await expect(orders.getByTestId('pre-order')).toContainText('Abholen');
	await expect(orders.getByTestId('pre-order')).toContainText('09:00–12:00 (Oma)');
	await axe(oma);

	await gotoReady(oma, '/app/deadlines');
	await expect(oma.getByText('Vorbestellen bei Metzger Kraus: Gans, 5 kg')).toBeVisible();
	await expect(
		oma.getByText(/Abholen bei Metzger Kraus: Gans, 5 kg \(09:00–12:00\)/)
	).toBeVisible();

	// Bestellt abhaken erledigt die Bestellfrist
	await oma.goBack();
	await oma.getByTestId('feast-orders').getByRole('button', { name: 'Bestellt' }).click();
	await expect(oma.getByRole('status')).toHaveText('Als bestellt abgehakt.');
	const open = await sql<{ title: string }[]>`select title from deadlines
		where title like '%Metzger Kraus%' and done_at is null`;
	expect(open.map((d) => d.title)).toEqual(['Abholen bei Metzger Kraus: Gans, 5 kg (09:00–12:00)']);

	// Fest löschen nimmt die offenen Fristen mit
	await oma.getByRole('link', { name: 'Weihnachtsessen' }).click();
	await oma.getByRole('button', { name: 'Fest löschen' }).click();
	await expect(oma).toHaveURL(/\/app\/feste$/);
	const left = await sql<
		{ n: number }[]
	>`select count(*)::int as n from deadlines where title like '%Metzger Kraus%'`;
	expect(left[0].n).toBe(0);
});
