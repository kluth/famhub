import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	setOwnPin
} from './helpers';
import { PICNIC_LOGIN } from './mock-picnic.mjs';

/**
 * Picnic rund um die Bestellung (P9): Kinderwünsche extra bestätigen, nichts doppelt in den Korb,
 * Korb mit Allergie-Hinweis (auch per Sprache), Lieferabgleich mit Vorrat und Fehlendem.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Korb',
	email: 'mama.korb@example.test',
	password: 'picnic-korb-pruefen-9',
	family: 'Familie Korb'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
let benId = '';
let mamaId = '';

async function addToList(text: string) {
	await mama.getByLabel('Artikel hinzufügen').fill(text);
	await mama.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(mama.getByLabel('Artikel hinzufügen')).toHaveValue('');
}
const cart = async () =>
	(
		(await (await fetch(`${MOCK_URL}/picnic/_state`)).json()) as {
			cart: { id: string; count: number }[];
		}
	).cart;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	await fetch(`${MOCK_URL}/picnic/_reset`, { method: 'POST' });
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	await setOwnPin(mama, MAMA.name, '1357');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	familyId = rows[0].family_id;
	benId = rows.find((r) => r.display_name === 'Ben')!.id;
	mamaId = rows.find((r) => r.display_name === MAMA.name)!.id;
	await sql`update members set health_notes = 'Nussallergie' where id = ${benId}`;
	await sql`update families set voice_enabled = true where id = ${familyId}`;

	await gotoReady(mama, '/app/shopping/picnic');
	await mama.getByLabel('E-Mail bei Picnic').fill(PICNIC_LOGIN.email);
	await mama.getByLabel('Passwort bei Picnic').fill(PICNIC_LOGIN.password);
	await mama.getByRole('button', { name: 'Verbinden' }).click();
	await mama.getByRole('textbox', { name: 'Code aus der SMS' }).fill(PICNIC_LOGIN.otp);
	await mama.getByRole('button', { name: 'Bestätigen' }).click();
	await expect(mama.getByRole('heading', { name: 'Code aus der SMS' })).toHaveCount(0);
});

test.afterAll(async () => {
	await sql.end();
});

test('Kinderwunsch steht als „Wunsch von Ben“ da und geht nur mit Häkchen in den Korb', async () => {
	await gotoReady(mama, '/app/shopping');
	await addToList('Milch');
	await addToList('Schokocreme');
	await sql`update shopping_items set added_by_member_id = ${benId}
		where family_id = ${familyId} and name = 'Schokocreme'`;
	await mama.reload();
	await expect(mama.getByTestId('item-wish')).toHaveText('· Wunsch von Ben');

	await gotoReady(mama, '/app/shopping/picnic');
	await expect(mama.getByTestId('picnic-row')).toHaveCount(2);
	await expect(mama.getByTestId('picnic-wish')).toContainText('Wunsch von Ben – mitbestellen');
	await mama.getByRole('button', { name: 'In den Picnic-Warenkorb' }).click();
	await expect(mama.getByTestId('picnic-filled')).toContainText('1 Artikel im Picnic-Warenkorb');
	expect(await cart()).toEqual([{ id: 's1001', count: 1 }]);
});

test('Nichts doppelt: was schon im Korb liegt, bleibt einmal drin', async () => {
	await gotoReady(mama, '/app/shopping');
	await addToList('Milch');
	await gotoReady(mama, '/app/shopping/picnic');
	await expect(mama.getByTestId('picnic-row')).toHaveCount(2);
	await mama.getByTestId('picnic-wish').getByRole('checkbox').check();
	await mama.getByRole('button', { name: 'In den Picnic-Warenkorb' }).click();
	await expect(mama.getByTestId('picnic-filled')).toContainText('1 Artikel im Picnic-Warenkorb');
	await expect(mama.getByTestId('picnic-skipped')).toHaveText(
		'Lag schon im Korb (nicht doppelt): Milch'
	);
	expect(await cart()).toEqual([
		{ id: 's1001', count: 1 },
		{ id: 's6001', count: 1 }
	]);
	const open =
		await sql`select 1 from shopping_items where family_id = ${familyId} and not checked`;
	expect(open).toHaveLength(0);
});

test('Korb mit Summe, Mindestbestellwert und Allergie-Hinweis – auch per Sprache', async () => {
	await gotoReady(mama, '/app/shopping/picnic');
	const basket = mama.getByTestId('picnic-basket');
	await expect(basket).toContainText('Im Korb: 2 Produkte');
	await expect(basket).toContainText('bis zum Mindestbestellwert');
	await basket.locator('summary').click();
	await expect(basket.getByTestId('picnic-allergy')).toContainText('Ben: Nüsse');

	const login = await tablet.request.post('/kiosk/session', {
		data: { memberId: mamaId, pin: '1357' }
	});
	expect(login.status()).toBe(200);
	const r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Was ist im Picnic-Korb?' }
	});
	const { say } = (await r.json()) as { say: string };
	expect(say).toMatch(
		/^Im Picnic-Korb liegen 2 Sachen für 4,68 Euro: Picnic Frische Vollmilch 3,5%, Nuss-Nougat-Creme\. Bis zum Mindestbestellwert fehlen noch 30,32 Euro\. Achtung, Nuss-Nougat-Creme – Ben: Nüsse\. Bestellschluss ist (heute|morgen) um \d+ Uhr( \d+)?\.$/
	);
});

test('Lieferabgleich: Fehlendes zurück auf die Liste, mit Datum in den Vorrat, Preis gemerkt', async () => {
	await fetch(`${MOCK_URL}/picnic/_deliver`, { method: 'POST' });
	await gotoReady(mama, '/app/shopping/picnic');
	const check = mama.getByTestId('picnic-check');
	await expect(check.getByTestId('picnic-check-row')).toHaveCount(2);
	await expect(check).toContainText('Milch');
	await expect(check).toContainText('Schokocreme');
	await expect(check.getByTestId('picnic-allergy')).toContainText('Ben: Nüsse');
	await check.getByLabel('Haltbar bis Milch').fill('2027-01-10');
	await check
		.getByTestId('picnic-check-row')
		.filter({ hasText: 'Schokocreme' })
		.getByLabel('Fehlt')
		.check();
	await check.getByRole('button', { name: 'Abgleichen' }).click();
	const done = mama.getByTestId('picnic-checked');
	await expect(done).toContainText('Im Vorrat: Milch');
	await expect(done).toContainText('Wieder auf der Liste: Schokocreme');

	const pantry = await sql<{ name: string; expires_on: string }[]>`
		select name, expires_on from pantry_items where family_id = ${familyId}`;
	expect(pantry).toEqual([{ name: 'Milch', expires_on: '2027-01-10' }]);
	const open = await sql<{ name: string }[]>`
		select name from shopping_items where family_id = ${familyId} and not checked`;
	expect(open.map((o) => o.name)).toEqual(['Schokocreme']);
	const [price] = await sql<{ price_cents: number }[]>`
		select price_cents from shopping_catalog where family_id = ${familyId} and name = 'Milch'`;
	expect(price.price_cents).toBe(119);
	// Was wirklich kam, steht im Haushaltsbuch (die fehlende Creme erstattet Picnic)
	const spent = await sql<{ store: string; amount_cents: number; source: string }[]>`
		select store, amount_cents, source from expenses where family_id = ${familyId}`;
	expect(spent).toEqual([{ store: 'Picnic', amount_cents: 119, source: 'picnic' }]);

	await mama.reload();
	await expect(mama.getByTestId('picnic-check')).toHaveCount(0);
});

test('Lieferfenster, „Reicht das Essen?“ mit Gästen, auch per Sprache', async () => {
	const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	await sql`insert into sleep_stays (family_id, guest, arrive, depart)
		values (${familyId}, 'Oma', ${today}, '2099-01-01')`;
	await gotoReady(mama, '/app/shopping/picnic');
	const slots = mama.getByTestId('picnic-slots');
	await slots.locator('summary').click();
	await expect(slots).toContainText('bestellen bis');
	await expect(slots).toContainText('ab 35,00');
	await expect(slots).toContainText('gewählt');
	await expect(mama.getByTestId('picnic-coverage')).toContainText(/nächste.* Lieferung/);

	const login = await tablet.request.post('/kiosk/session', {
		data: { memberId: mamaId, pin: '1357' }
	});
	expect(login.status()).toBe(200);
	const r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Reicht das Essen bis zur nächsten Lieferung?' }
	});
	const { say } = (await r.json()) as { say: string };
	expect(say).toMatch(/nächste.* Lieferung/);
});
