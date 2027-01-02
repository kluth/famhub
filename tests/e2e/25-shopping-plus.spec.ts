import postgres from 'postgres';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
	MOCK_URL,
	TABLET,
	createFamily,
	focusItem,
	newPage,
	pairTablet,
	gotoOpen
} from './helpers';
import { PICNIC_LOGIN } from './mock-picnic.mjs';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';

test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const MAMA = {
	name: 'Mama',
	email: 'mama.vorrat@example.test',
	password: 'vorrat-geheim-123',
	family: 'Familie Vorratskammer'
};

let mama: Page;
let tablet: Page;
let familyId: string;

function listItem(page: Page, name: string) {
	return page
		.getByRole('listitem')
		.filter({ has: page.getByTestId('item') })
		.filter({ hasText: name });
}

async function addToList(page: Page, text: string) {
	await page.getByLabel('Artikel hinzufügen').fill(text);
	await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(page.getByLabel('Artikel hinzufügen')).toHaveValue('');
}

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

/** Kamera und Strichcode-Leser des Tablets: liest nach kurzer Zeit den Joghurt */
async function fakeScanner(page: Page) {
	await page.addInitScript(() => {
		navigator.mediaDevices.getUserMedia = () => {
			const c = document.createElement('canvas');
			c.width = 640;
			c.height = 360;
			const ctx = c.getContext('2d')!;
			ctx.fillStyle = '#ffffff';
			ctx.fillRect(0, 0, 640, 360);
			return Promise.resolve(c.captureStream(10));
		};
		let calls = 0;
		(window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {
			detect() {
				calls++;
				return Promise.resolve(calls > 2 ? [{ rawValue: '4006381333931' }] : []);
			}
		};
	});
}

test.beforeAll(async ({ browser }) => {
	await fetch(`${MOCK_URL}/picnic/_reset`, { method: 'POST' });
	mama = await createFamily(browser, MAMA);
	tablet = await newPage(browser, TABLET);
	await fakeScanner(tablet);
	await pairTablet(mama, tablet);
	[{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${MAMA.family}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Nachkauf: aus dem Kaufrhythmus wird ein Vorschlag', async () => {
	await mama.goto('/app/shopping');
	// Dreimal Milch gekauft (abgehakt) …
	for (let i = 0; i < 3; i++) {
		await addToList(mama, 'Milch');
		await listItem(mama, 'Milch').getByTestId('item').click();
		await expect(listItem(mama, 'Milch').getByTestId('item')).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await mama.getByRole('button', { name: 'Erledigte entfernen' }).click();
		await expect(listItem(mama, 'Milch')).toHaveCount(0);
	}
	// Versehentlich abgehakt und zurückgenommen zählt nicht
	await addToList(mama, 'Kaffee');
	await listItem(mama, 'Kaffee').getByTestId('item').click();
	await expect(listItem(mama, 'Kaffee').getByTestId('item')).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await listItem(mama, 'Kaffee').getByTestId('item').click();
	await expect(listItem(mama, 'Kaffee').getByTestId('item')).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	const purchases = await sql<{ key: string }[]>`
		select key from shopping_purchases where family_id = ${familyId} order by bought_at`;
	expect(purchases.map((p) => p.key)).toEqual(['milch', 'milch', 'milch']);

	// … vor 12, 8 und 4 Tagen: Rhythmus „alle 4 Tage“, heute wieder fällig
	await sql`
		update shopping_purchases p set bought_at = now() - (x.days || ' days')::interval
		from (select id, (row_number() over (order by bought_at) - 4) * -4 as days
			from shopping_purchases where family_id = ${familyId}) x
		where p.id = x.id`;
	await mama.reload();
	const tip = mama.getByTestId('restock-item');
	await expect(tip).toHaveCount(1);
	await expect(tip).toContainText('Milch');
	await expect(tip).toContainText('alle 4 Tage · zuletzt vor 4 Tagen');
	// Nicht doppelt unter „Oft gekauft“
	await expect(
		mama.getByTestId('suggestions').getByRole('button', { name: 'Milch hinzufügen' })
	).toHaveCount(0);

	// Ein Tipp setzt ihn auf die Liste, dann ist der Vorschlag weg
	await tip.getByRole('button', { name: /Milch hinzufügen/ }).click();
	await expect(listItem(mama, 'Milch')).toBeVisible();
	await expect(mama.getByTestId('restock-item')).toHaveCount(0);

	// „Nicht jetzt“ blendet ihn aus, auch wenn er wieder fehlt
	await listItem(mama, 'Milch').getByRole('button', { name: 'Milch bearbeiten' }).click();
	await mama.getByRole('button', { name: 'Löschen' }).click();
	await expect(mama.getByTestId('restock-item')).toHaveCount(1);
	await mama.getByRole('button', { name: 'Milch: nicht jetzt' }).click();
	await expect(mama.getByTestId('restock-item')).toHaveCount(0);
	const [snooze] = await sql<{ days: number }[]>`
		select round(extract(epoch from until - now()) / 86400)::int as days
		from restock_snoozes where family_id = ${familyId} and key = 'milch'`;
	expect(snooze.days).toBe(2);

	// Am Tablet genauso – nach der Pause wieder da
	await sql`update restock_snoozes set until = now() - interval '1 minute' where family_id = ${familyId}`;
	await tablet.goto('/kiosk/shopping');
	await expect(tablet.getByTestId('restock-item')).toContainText('Milch');
	await listItem(mama, 'Kaffee').getByRole('button', { name: 'Kaffee bearbeiten' }).click();
	await mama.getByRole('button', { name: 'Löschen' }).click();
});

test('Vorrat am Tablet: scannen, Haltbarkeit, Rezept zum Aufbrauchen', async () => {
	await sql`insert into dishes (family_id, name, icon, ingredients)
		values (${familyId}, 'Lasagne', '🍝', ${['500 g Hackfleisch', '200 ml Sahne', 'Nudelplatten']})`;
	await tablet.goto('/kiosk/shopping');
	await tablet.getByTestId('pantry-link').click();
	await expect(tablet).toHaveURL(/\/kiosk\/shopping\/vorrat$/);
	await expect(tablet.getByText('Noch nichts im Vorrat.')).toBeVisible();

	// Strichcode eintippen: falsche Prüfziffer, unbekannt, bekannt bei Open Food Facts
	const code = tablet.getByTestId('pantry-barcode');
	await code.fill('4006381333932');
	await tablet.getByRole('button', { name: 'Nachschlagen' }).click();
	await expect(tablet.getByTestId('pantry-note')).toHaveText(
		'Der Strichcode stimmt nicht – bitte noch einmal.'
	);
	await code.fill('96385074');
	await tablet.getByRole('button', { name: 'Nachschlagen' }).click();
	await expect(tablet.getByTestId('pantry-note')).toContainText('kennen wir noch nicht');
	await code.fill('4006381333931');
	await tablet.getByRole('button', { name: 'Nachschlagen' }).click();
	await expect(tablet.getByLabel('Was?')).toHaveValue('Landliebe Naturjoghurt 3,5%');
	await expect(tablet.getByLabel('Menge (optional)')).toHaveValue('500 g');
	await tablet.getByRole('button', { name: '1 Woche' }).click();
	await expect(tablet.getByRole('button', { name: '1 Woche' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await tablet.getByRole('button', { name: 'In den Vorrat' }).click();
	await expect(tablet.getByTestId('pantry-note')).toHaveText(
		'„Landliebe Naturjoghurt 3,5%“ ist im Vorrat.'
	);
	await expect(tablet.getByTestId('pantry-item')).toContainText('Landliebe Naturjoghurt 3,5%');
	await expect(tablet.getByTestId('pantry-expiry')).toHaveText(/^bis \d\d\.\d\d\./);

	// Mit der Kamera scannen: jetzt kennt FamHub den Code selbst
	await tablet.getByRole('button', { name: 'Strichcode scannen' }).click();
	await expect(tablet.getByTestId('barcode-scanner')).toBeHidden();
	await expect(tablet.getByLabel('Was?')).toHaveValue('Landliebe Naturjoghurt 3,5%');
	await expect(tablet.getByTestId('pantry-barcode')).toHaveValue('4006381333931');
	await tablet.getByLabel('Was?').fill('');

	// Hackfleisch läuft heute ab → Rezept zum Aufbrauchen, Hinweis auf der Startseite
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
	await tablet.getByTestId('pantry-barcode').fill('');
	await tablet.getByLabel('Was?').fill('Hackfleisch gemischt');
	await tablet.getByLabel('Datum (MHD)').fill(today);
	await tablet.getByRole('button', { name: 'In den Vorrat' }).click();
	const hack = tablet.getByTestId('pantry-item').filter({ hasText: 'Hackfleisch' });
	await expect(hack.getByTestId('pantry-expiry')).toHaveText('heute');
	await expect(tablet.getByTestId('pantry-recipes')).toContainText('Lasagne');
	await expect(tablet.getByTestId('pantry-recipes')).toContainText('braucht Hackfleisch gemischt');
	await axe(tablet);

	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, 'pantry')).toContainText('Hackfleisch gemischt');
	await expect(focusItem(tablet, 'pantry')).toContainText('Passt zu 🍝 Lasagne');

	// In der App: Hinweis an der Einkaufsliste, Datum ändern, aufbrauchen
	await mama.goto('/app/shopping');
	await expect(mama.getByTestId('pantry-link')).toContainText('1');
	await mama.getByTestId('pantry-link').click();
	const appHack = mama.getByTestId('pantry-item').filter({ hasText: 'Hackfleisch' });
	await appHack.getByTestId('pantry-expiry').click();
	const later = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
	await mama.getByLabel('Neues Datum für Hackfleisch gemischt').fill(later);
	await mama.getByRole('button', { name: 'Speichern' }).click();
	await expect(appHack.getByTestId('pantry-expiry')).toHaveText(/^bis /);
	await expect(mama.getByTestId('pantry-recipes')).toHaveCount(0);
	await axe(mama);
	await appHack.getByRole('button', { name: 'Hackfleisch gemischt aufgebraucht' }).click();
	await expect(appHack).toHaveCount(0);
	await expect(mama.getByTestId('pantry-item')).toHaveCount(1);

	// Datum außerhalb des Sinnvollen lehnt der Server ab
	const res = await mama.request.post('/app/shopping/vorrat?/add', {
		form: { name: 'Uralt', expiresOn: '1999-01-01', quantity: '', barcode: '' },
		headers: { origin: new URL(mama.url()).origin }
	});
	expect(await res.text()).toContain('Das Datum passt nicht.');
});

test('Picnic: verbinden mit SMS-Code, Warenkorb füllen, Lieferfenster', async () => {
	await mama.goto('/app/shopping');
	await addToList(mama, 'Milch');
	await addToList(mama, '2 Bananen');
	await addToList(mama, 'Zahnseide');
	await addToList(mama, 'Tempos');
	await mama.getByTestId('picnic-link').click();
	await expect(mama.getByRole('heading', { name: 'Picnic-Konto verbinden' })).toBeVisible();

	await mama.getByLabel('E-Mail bei Picnic').fill(PICNIC_LOGIN.email);
	await mama.getByLabel('Passwort bei Picnic').fill('falsch');
	await mama.getByRole('button', { name: 'Verbinden' }).click();
	await expect(mama.getByText('E-Mail oder Passwort stimmt nicht.')).toBeVisible();
	await mama.getByLabel('Passwort bei Picnic').fill(PICNIC_LOGIN.password);
	await mama.getByRole('button', { name: 'Verbinden' }).click();

	await expect(mama.getByRole('heading', { name: 'Code aus der SMS' })).toBeVisible();
	await mama.getByRole('textbox', { name: 'Code aus der SMS' }).fill('000000');
	await mama.getByRole('button', { name: 'Bestätigen' }).click();
	await expect(mama.getByText('Der Code stimmt nicht.')).toBeVisible();
	await mama.getByRole('textbox', { name: 'Code aus der SMS' }).fill(PICNIC_LOGIN.otp);
	await mama.getByRole('button', { name: 'Bestätigen' }).click();

	// Passende Produkte: bester Treffer vorgewählt, Stückzahl aus der Menge
	const rows = mama.getByTestId('picnic-row');
	await expect(rows).toHaveCount(4);
	// Gespeichert ist nur der verschlüsselte Sitzungsschlüssel – kein Passwort
	const [account] = await sql<{ auth_key: string; pending_2fa: boolean }[]>`
		select auth_key, pending_2fa from picnic_accounts where family_id = ${familyId}`;
	expect(account.pending_2fa).toBe(false);
	expect(account.auth_key).toMatch(/^v2\./);
	expect(JSON.stringify(account)).not.toContain('full-auth-key');
	expect(JSON.stringify(account)).not.toContain(PICNIC_LOGIN.password);

	const milk = mama.getByLabel('Picnic-Produkt für Milch');
	await expect(milk.locator('option:checked')).toHaveText(
		/Picnic Frische Vollmilch 3,5% · 1 Liter · 1,19\s€/
	);
	await expect(mama.getByLabel('Anzahl Bananen')).toHaveValue('2');
	await expect(
		mama.getByLabel('Picnic-Produkt für Zahnseide').locator('option:checked')
	).toHaveText('– nicht bei Picnic –');
	// „Tempos“ findet Picnic nur als Taschentücher (Regeln, ohne KI)
	const tempos = rows.filter({ hasText: 'Tempos' });
	await expect(tempos.getByTestId('picnic-searched-as')).toHaveText(
		'Gesucht auch als: Taschentücher'
	);
	await expect(mama.getByLabel('Picnic-Produkt für Tempos').locator('option:checked')).toHaveText(
		/Tempo Taschentücher/
	);
	await mama.getByLabel('Picnic-Produkt für Tempos').selectOption('');
	await milk.selectOption('s1002');
	await axe(mama);
	await mama.getByRole('button', { name: 'In den Picnic-Warenkorb' }).click();

	const done = mama.getByTestId('picnic-filled');
	await expect(done).toContainText('2 Artikel im Picnic-Warenkorb');
	await expect(done).toContainText('Warenkorb jetzt: 3 Produkte · 5,17 €');
	const state = (await (await fetch(`${MOCK_URL}/picnic/_state`)).json()) as {
		cart: { id: string; count: number }[];
	};
	expect(state.cart).toEqual([
		{ id: 's1002', count: 1 },
		{ id: 's2001', count: 2 }
	]);

	// Übertragenes ist abgehakt, der Rest bleibt
	await mama.goto('/app/shopping');
	await expect(listItem(mama, 'Milch').getByTestId('item')).toHaveAttribute('aria-pressed', 'true');
	await expect(listItem(mama, 'Bananen').getByTestId('item')).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(listItem(mama, 'Zahnseide').getByTestId('item')).toHaveAttribute(
		'aria-pressed',
		'false'
	);

	// Lieferfenster: in der App und am Tablet (wird im Hintergrund geholt)
	await expect(async () => {
		await mama.reload();
		await expect(mama.getByTestId('picnic-delivery')).toHaveText(
			/Picnic kommt (heute|morgen) \d\d:\d\d–\d\d:\d\d/,
			{
				timeout: 1000
			}
		);
	}).toPass({ timeout: 15_000 });
	await tablet.goto('/kiosk/shopping');
	await expect(tablet.getByTestId('picnic-delivery')).toContainText('Picnic kommt');

	// Beim nächsten Mal ist die eigene Wahl vorausgewählt
	await mama.getByRole('button', { name: 'Erledigte entfernen' }).click();
	await addToList(mama, 'Milch');
	await mama.getByTestId('picnic-link').click();
	await expect(mama.getByLabel('Picnic-Produkt für Milch').locator('option:checked')).toHaveText(
		/Weihenstephan H-Milch/
	);

	// Preise auf der Liste kommen von Picnic: gemerktes Produkt sofort, der Rest per Suche
	await mama.goto('/app/shopping');
	const milkPrice = listItem(mama, 'Milch').getByTestId('item-price');
	await expect(milkPrice).toHaveText('1,59 €');
	await expect(milkPrice).toHaveAttribute('data-source', 'picnic');
	await expect(milkPrice).toHaveAttribute(
		'title',
		'Bei Picnic: Weihenstephan H-Milch 1,5%, 1 Liter'
	);
	await expect(listItem(mama, 'Tempos').getByTestId('item-price')).toHaveText('2,49 €', {
		timeout: 15_000
	});
	// Nicht bei Picnic und ohne typischen Preis: kein Preis
	await expect(listItem(mama, 'Zahnseide').getByTestId('item-price')).toHaveCount(0);
	await expect(mama.getByTestId('shopping-total')).toContainText('2 mit Picnic-Preis');

	// Angebote aus der Nähe stehen als eigener Eintrag darunter – der Preis bleibt von Picnic
	await mama.getByTestId('offers-link').click();
	await mama.getByTestId('offers-zip').fill('50667');
	await mama.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByRole('button', { name: 'PLZ 50667' })).toBeVisible();
	await mama.goto('/app/shopping');
	const milkOffer = listItem(mama, 'Milch').getByTestId('item-offer-hint');
	await expect(milkOffer).toContainText('Angebot: Lidl 0,99 €', { timeout: 15_000 });
	await expect(milkOffer.getByTestId('item-offer-saving')).toHaveText(
		'· 0,60 € günstiger als Picnic'
	);
	await expect(milkPrice).toHaveText('1,59 €');
	await expect(mama.getByTestId('shopping-total')).toContainText(
		/mit Angeboten [\d,]+\s€ günstiger/
	);
	await mama.getByRole('button', { name: 'Milch bearbeiten' }).click();
	await expect(mama.getByTestId('item-picnic-product')).toHaveText(
		/Bei Picnic: Weihenstephan H-Milch 1,5%, 1 Liter · 1,59\s€/
	);
	await mama
		.getByRole('dialog', { name: 'Artikel bearbeiten' })
		.getByRole('button', { name: 'Abbrechen' })
		.click();

	// Mit KI: andere Namen werden im Hintergrund ergänzt und gespeichert
	await mama.goto('/app/shopping');
	await addToList(mama, 'Schwammerl');
	await gotoOpen(mama, '/app/settings');
	await mama.locator('#verstehen').getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await mama.locator('#verstehen').getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();
	await mama.request.delete(`${MOCK_URL}/mock/anthropic`);
	await mama.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			items: [
				{ name: 'Schwammerl', terms: ['Champignons', 'Pilze', 'Schwammerl'] },
				{ name: 'Tempos', terms: ['Taschentücher', 'Papiertaschentücher'] },
				{ name: 'Zahnseide', terms: [] },
				{ name: 'Milch', terms: [] },
				{ name: 'Nicht angefragt', terms: ['x'] }
			]
		}
	});
	await mama.goto('/app/shopping');
	const aliases = () => sql<{ key: string; terms: string[]; source: string }[]>`
		select key, terms, source from shopping_aliases where family_id = ${familyId} order by key`;
	await expect.poll(aliases).toEqual([
		{ key: 'milch', terms: [], source: 'ai' },
		{ key: 'schwammerl', terms: ['Champignons', 'Pilze'], source: 'ai' },
		{ key: 'tempos', terms: ['Taschentücher', 'Papiertaschentücher'], source: 'ai' },
		{ key: 'zahnseide', terms: [], source: 'ai' }
	]);
	const asked = (await (await mama.request.get(`${MOCK_URL}/mock/anthropic`)).json()) as {
		asked: { prompt: string; format: string }[];
	};
	expect(asked.asked).toHaveLength(1);
	expect(asked.asked[0].prompt).toContain('"Schwammerl"');
	expect(asked.asked[0].format).toBe('json_schema');

	// Picnic sucht mit den Namen der KI
	await mama.getByTestId('picnic-link').click();
	const mushrooms = mama.getByTestId('picnic-row').filter({ hasText: 'Schwammerl' });
	await expect(mushrooms.getByTestId('picnic-searched-as')).toContainText('Champignons');
	await expect(
		mama.getByLabel('Picnic-Produkt für Schwammerl').locator('option:checked')
	).toHaveText(/Champignons braun · 250 g · 1,49\s€/);

	// Von Hand ändern: bleibt, auch wenn die KI neu gefragt würde
	await mama.goto('/app/shopping');
	await mama.getByRole('button', { name: 'Schwammerl bearbeiten' }).click();
	const dialog = mama.getByRole('dialog', { name: 'Artikel bearbeiten' });
	await expect(dialog.getByTestId('item-aliases')).toHaveValue('Champignons, Pilze');
	await expect(dialog.getByTestId('item-aliases-source')).toContainText('Von der KI');
	await dialog.getByTestId('item-aliases').fill('Pilze, Kräuterseitlinge');
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();
	await expect
		.poll(async () => (await aliases()).find((a) => a.key === 'schwammerl'))
		.toEqual({ key: 'schwammerl', terms: ['Pilze', 'Kräuterseitlinge'], source: 'manual' });
	await mama.getByRole('button', { name: 'Schwammerl bearbeiten' }).click();
	await expect(dialog.getByTestId('item-aliases-source')).toContainText('Von euch eingetragen');
	await axe(mama);
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();

	// Trennen
	await mama.getByTestId('picnic-link').click();
	await mama.getByText(/^Verbunden als Paula Picnic/).click();
	await mama.getByRole('button', { name: 'Picnic trennen' }).click();
	await expect(mama.getByRole('heading', { name: 'Picnic-Konto verbinden' })).toBeVisible();
	const left = await sql`select 1 from picnic_accounts where family_id = ${familyId}`;
	expect(left).toHaveLength(0);
});
