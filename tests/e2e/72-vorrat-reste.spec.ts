import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import { TABLET, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/**
 * Reste, Angebrochenes und Grundvorrat (P9): per Sprache mit geschätzter Haltbarkeit,
 * Grundvorrat mit Füllstand und Bestand, der knapp auf die Liste kommt und abgehakt wieder
 * voll ist, Besuch zieht den Nachkauf vor, Einräum-Modus scannt Packung für Packung.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Speisekammer',
	email: 'mama.vorrat@example.test',
	password: 'mehl-reis-nudeln-9',
	family: 'Familie Speisekammer'
};
const TZ = 'Europe/Berlin';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
function plus(n: number) {
	const d = new Date(`${today}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';

const send = async (text: string) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(r.status()).toBe(200);
	return (await r.json()) as { say: string; undoId?: string };
};
const onList = async () =>
	(
		await sql<{ name: string }[]>`
		select name from shopping_items where family_id = ${familyId} and checked = false
		order by name`
	).map((r) => r.name);

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

/** Kamera und Strichcode-Leser: Joghurt (zweimal im Bild, zählt einmal), dann etwas Neues */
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
		const frames = [[], ['4006381333931'], ['4006381333931'], [], ['5901234123457']];
		let calls = 0;
		(window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {
			detect() {
				const codes = frames[Math.min(calls++, frames.length - 1)] ?? [];
				return Promise.resolve(
					calls > frames.length ? [] : codes.map((rawValue) => ({ rawValue }))
				);
			}
		};
	});
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	tablet = await newPage(browser, TABLET);
	await fakeScanner(tablet);
	await pairTablet(mama, tablet);
	[{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${MAMA.family}`;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	// Den Joghurt kennt die Familie schon
	await sql`insert into barcode_names (family_id, barcode, name, quantity)
		values (${familyId}, '4006381333931', 'Joghurt Natur', '500 g')`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Reste und Angebrochenes per Sprache – mit geschätzter Haltbarkeit', async () => {
	const rest = await send('Reste Bolognese');
	expect(rest.say).toContain('Reste Bolognese');
	expect(rest.say).toContain('aufessen');
	expect(rest.undoId).toBeTruthy();
	const opened = await send('Die Sahne ist angebrochen');
	expect(opened.say).toContain('Sahne (offen)');
	const rows = await sql<{ name: string; kind: string; expires_on: string }[]>`
		select name, kind, expires_on from pantry_items where family_id = ${familyId} order by name`;
	expect(rows).toEqual([
		{ name: 'Reste Bolognese', kind: 'leftover', expires_on: plus(2) },
		{ name: 'Sahne (offen)', kind: 'opened', expires_on: plus(3) }
	]);
	const what = await send('Was ist noch übrig?');
	expect(what.say).toContain('Reste Bolognese bis übermorgen');
	expect(what.say).toContain('Sahne (offen)');
	expect(what.say).toContain('Zuerst weg sollte Reste Bolognese');

	// Am Tablet stehen sie unter „Grundvorrat & Reste“
	await gotoReady(tablet, '/kiosk/shopping/vorrat');
	await tablet.getByRole('button', { name: 'Grundvorrat & Reste' }).click();
	await expect(tablet.getByTestId('stock-item')).toHaveCount(2);
	await expect(tablet.getByTestId('stock-item').first()).toContainText('Reste Bolognese');
});

test('Grundvorrat: Bestand, knapp per Sprache, abgehakt ist wieder voll', async () => {
	await gotoReady(mama, '/app/shopping/vorrat');
	const extras = mama.getByTestId('stock-extras');
	await extras.getByText('Zum Grundvorrat hinzufügen').click();
	await extras.getByLabel('Was?').last().fill('Klopapier');
	await extras.getByLabel('Bestand').last().fill('5');
	await extras.getByLabel('Nachkaufen ab').last().fill('2');
	await extras.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByTestId('stock-note')).toContainText('Klopapier ist gespeichert');
	await expect(mama.getByTestId('staple')).toContainText('noch 5 (ab 2 nachkaufen)');
	expect(await onList()).toEqual([]);

	// Bestand per Sprache: bei 2 ist Schluss
	const count = await send('Wir haben noch 2 Rollen Klopapier');
	expect(count.say).toContain('noch 2 Klopapier');
	expect(count.say).toContain('Steht jetzt auf der Liste');
	expect(await onList()).toEqual(['Klopapier']);

	// Unbekanntes knapp: wird angelegt und kommt auf die Liste
	const low = await send('Mehl wird knapp');
	expect(low.say).toContain('Mehl wird knapp');
	expect(await onList()).toEqual(['Klopapier', 'Mehl']);
	// Unbekannter Bestand: lieber nachfragen als raten
	expect((await send('Noch 3 Packungen Windeln')).say).toContain('steht noch nicht im Grundvorrat');

	// Abgehakt auf der Liste heißt: wieder voll
	await gotoReady(mama, '/app/shopping');
	const mehl = mama
		.getByRole('listitem')
		.filter({ has: mama.getByTestId('item') })
		.filter({ hasText: 'Mehl' });
	await mehl.getByTestId('item').click();
	await expect(mehl.getByTestId('item')).toHaveAttribute('aria-pressed', 'true');
	await expect
		.poll(async () => {
			const [row] = await sql<{ level: string }[]>`
				select level from staples where family_id = ${familyId} and name = 'Mehl'`;
			return row?.level;
		})
		.toBe('full');

	// „Der Kaffee ist alle“ setzt einen Grundvorrat auf leer
	await sql`insert into staples (family_id, name, level) values (${familyId}, 'Kaffee', 'full')`;
	expect((await send('Der Kaffee ist alle')).say).toContain('Kaffee');
	const [kaffee] = await sql<{ level: string }[]>`
		select level from staples where family_id = ${familyId} and name = 'Kaffee'`;
	expect(kaffee.level).toBe('empty');
});

test('Füllstand antippen; Besuch zieht „halb voll“ vor', async () => {
	await sql`insert into staples (family_id, name, level) values (${familyId}, 'Nudeln', 'full')`;
	await gotoReady(mama, '/app/shopping/vorrat');
	const nudeln = mama.getByTestId('staple').filter({ hasText: 'Nudeln' });
	await nudeln.getByRole('button', { name: 'halb' }).click();
	await expect(nudeln.getByRole('button', { name: 'halb' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(nudeln.getByTestId('staple-needs')).toHaveCount(0);
	expect(await onList()).not.toContain('Nudeln');

	// Besuch ist da (Besuchsmodus)
	await sql`update families set visitors_until = now() + interval '3 hours' where id = ${familyId}`;
	await mama.reload();
	await expect(mama.getByTestId('staples-guests')).toBeVisible();
	await expect(nudeln.getByTestId('staple-needs')).toBeVisible();
	await nudeln.getByRole('button', { name: 'halb' }).click();
	await expect.poll(onList).toContain('Nudeln');
	await axe(mama);
});

test('Einräum-Modus am Tablet: Packung für Packung, am Ende alles auf einmal', async () => {
	await gotoReady(tablet, '/kiosk/shopping/vorrat');
	await tablet.getByTestId('bulk-start').click();
	const scanner = tablet.getByTestId('barcode-scanner');
	await expect(scanner).toBeVisible();
	await expect(scanner.getByTestId('scan-seen')).toContainText('Joghurt Natur');
	await expect(scanner.getByRole('button', { name: 'Fertig (2)' })).toBeVisible();
	await scanner.getByRole('button', { name: 'Fertig (2)' }).click();

	const queue = tablet.getByTestId('bulk-queue');
	await expect(queue.getByTestId('bulk-row')).toHaveCount(2);
	await expect(queue.getByLabel('Name für Packung 1')).toHaveValue('Joghurt Natur');
	await queue.getByLabel('Name für Packung 2').fill('Haferdrink');
	const save = queue.getByRole('button', { name: 'Alle einräumen (2)' });
	await expect(save).toBeDisabled();
	await queue.getByRole('group', { name: 'Haltbar für Packung 1' }).getByText('1 Woche').click();
	await queue.getByRole('group', { name: 'Haltbar für Packung 2' }).getByText('1 Monat').click();
	await save.click();
	await expect(tablet.getByTestId('pantry-note')).toContainText('2 Packungen sind im Vorrat');
	await expect(queue).toHaveCount(0);

	const rows = await sql<{ name: string; barcode: string | null; expires_on: string }[]>`
		select name, barcode, expires_on from pantry_items
		where family_id = ${familyId} and kind = 'item' order by name`;
	expect(rows).toEqual([
		{ name: 'Haferdrink', barcode: '5901234123457', expires_on: plus(30) },
		{ name: 'Joghurt Natur', barcode: '4006381333931', expires_on: plus(7) }
	]);
	// Der neue Code ist jetzt gelernt
	const [learned] = await sql<{ name: string }[]>`
		select name from barcode_names where family_id = ${familyId} and barcode = '5901234123457'`;
	expect(learned.name).toBe('Haferdrink');
});
