import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/**
 * P10 Küche (Teil 3): Wer isst mit (Portionen), „war lecker“ per Daumen und Sprache, und das
 * Geburtstagskind sucht das Essen aus.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.esser@example.test',
	password: 'esser-bewertung-86',
	family: 'Familie Tischrunde'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
let dishId = '';
let today = '';
let yesterday = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	await addChild(mama, 'Lia');
	const [f] = await sql<{ id: string; tz: string }[]>`
		select id, timezone as tz from families where name = ${MAMA.family}`;
	familyId = f.id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	today = new Intl.DateTimeFormat('en-CA', { timeZone: f.tz }).format(new Date());
	yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: f.tz }).format(
		new Date(Date.now() - 86_400_000)
	);
	await sql`update members set birthday = ${'2016' + today.slice(4)}
		where family_id = ${familyId} and display_name = 'Ben'`;
	const [lia] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Lia'`;
	await sql`insert into absences (family_id, member_id, from_day, to_day, reason)
		values (${familyId}, ${lia.id}, ${today}, ${today}, 'away')`;
	const [d] = await sql<{ id: string }[]>`
		insert into dishes (family_id, name, icon, ingredients, servings, steps)
		values (${familyId}, 'Spaghetti', '🍝', ${['400 g Spaghetti']}, 4, ${['Kochen.']})
		returning id`;
	dishId = d.id;
	// Gleiches Gericht mittags, abends und gestern abends: „Das war lecker“ trifft zu jeder Uhrzeit
	for (const [date, slot] of [
		[today, 'lunch'],
		[today, 'dinner'],
		[yesterday, 'dinner']
	]) {
		await sql`insert into meals (family_id, date, slot, title, icon, dish_id, guests)
			values (${familyId}, ${date}, ${slot}, 'Spaghetti', '🍝', ${dishId}, ${slot === 'dinner' && date === today ? 2 : 0})`;
	}
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Esser, Geburtstag und Daumen im Essensplan', async () => {
	await gotoReady(mama, '/app/meals');
	await expect(mama.getByTestId('meal-birthday')).toHaveText(
		/Ben hat Geburtstag und darf sich das Essen aussuchen\./
	);
	const dinner = mama.getByTestId(`meal-slot-${today}-dinner`);
	await expect(dinner.getByTestId('meal-eaters')).toHaveText(
		/4 Personen · davon 2 Gäste · ohne Lia \(unterwegs\)/
	);
	await dinner.getByRole('button', { name: 'Lecker: Spaghetti', exact: true }).click();
	await expect(
		dinner.getByRole('button', { name: 'Lecker: Spaghetti', exact: true })
	).toHaveAttribute('aria-pressed', 'true');
	await expect(dinner.getByTestId('meal-rated')).toHaveText('👍 Mama');

	// Gäste im Formular
	await dinner.getByRole('button', { name: /Abend am .* ändern/ }).click();
	await expect(mama.getByLabel('Gäste, die mitessen')).toHaveValue('2');
	await mama.getByLabel('Gäste, die mitessen').fill('0');
	await mama
		.getByRole('dialog', { name: 'Essen eintragen' })
		.getByRole('button', { name: 'Eintragen' })
		.click();
	await expect(dinner.getByTestId('meal-eaters')).toHaveText(/2 Personen · ohne Lia/);
});

test('„Das war lecker“ per Sprache, Portionen am Tablet', async () => {
	const r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Ich bin Ben, das war lecker' }
	});
	expect(((await r.json()) as { say: string }).say).toBe(
		'Danke, Ben! Spaghetti merke ich mir als lecker.'
	);
	const [{ n }] = await sql<{ n: number }[]>`
		select count(*)::int as n from meal_ratings r join members m on m.id = r.member_id
		where r.family_id = ${familyId} and m.display_name = 'Ben' and r.rating = 1`;
	expect(n).toBe(1);

	// Heute essen 2 (Lia ist unterwegs, keine Gäste mehr): so viele Portionen am Tablet
	await gotoReady(tablet, `/kiosk/meals/rezept/${dishId}`);
	await expect(tablet.getByTestId('kiosk-portions')).toHaveText('2 Port.');
});
