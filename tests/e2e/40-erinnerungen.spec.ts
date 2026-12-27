import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const PAPA = {
	name: 'Papa Erinnerung',
	email: 'papa.erinnerung@example.test',
	password: 'erinnerung-geheim-1',
	family: 'Familie Erinnerung'
};

let papa: Page;
let tablet: Page;
let familyId = '';
const ids: Record<'today' | 'twoYears' | 'threeYears', string> = {
	today: '',
	twoYears: '',
	threeYears: ''
};

async function photo(interval: string) {
	const [row] = await sql<{ id: string }[]>`
		insert into photos (family_id, source, mime, data, thumb, taken_at)
		values (${familyId}, 'upload', 'image/jpeg', '\\x00'::bytea, '\\x00'::bytea, now() - ${interval}::interval)
		returning id`;
	return row.id;
}

async function saverPhotos() {
	const res = await tablet.request.get('/kiosk/screensaver');
	return (await res.json()) as { photos: string[]; memories: { id: string; caption: string }[] };
}

test.beforeAll(async ({ browser }) => {
	// Familie, Mitglieder und Tablet anlegen dauert im vollen Lauf länger
	test.setTimeout(90_000);
	papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet, 'Flur');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	ids.today = await photo('0 days');
	ids.twoYears = await photo('2 years');
	ids.threeYears = await photo('3 years');
});

test.afterAll(async () => {
	await sql.end();
});

test('Personen markieren, Moment merken, Veto der Abgebildeten', async () => {
	const before = await saverPhotos();
	expect(before.photos).toHaveLength(3);
	expect(before.memories.map((m) => m.caption).sort()).toEqual([
		'Heute vor 2 Jahren',
		'Heute vor 3 Jahren'
	]);

	await papa.goto('/app/photos');
	// Das Foto von vor zwei Jahren: Lina und Papa drauf, gemerkt
	const tiles = papa.getByTestId('photo');
	await expect(tiles).toHaveCount(3);
	await papa.locator(`button:has(img[src="/media/photo/${ids.twoYears}?thumb"])`).click();
	const editor = papa.getByTestId('photo-editor');
	await editor.getByLabel('Lina').check();
	await editor.getByLabel(PAPA.name).check();
	await editor.getByLabel(/Moment merken/).check();
	await editor.getByRole('button', { name: 'Foto speichern' }).click();
	await expect(papa.getByText('Foto gespeichert.')).toBeVisible();
	await expect(papa.getByTestId('photo-kept')).toHaveCount(1);
	await expect(papa.getByRole('button', { name: /Foto bearbeiten \(.*Lina.*\)/ })).toBeVisible();

	// Papa ist drauf und möchte es nicht zeigen
	await editor.getByRole('button', { name: 'Bitte nicht zeigen' }).click();
	await expect(papa.getByText('Das Foto wird nicht mehr gezeigt.')).toBeVisible();
	await expect(papa.getByTestId('photo-hidden')).toHaveCount(1);
	const after = await saverPhotos();
	expect(after.photos).not.toContain(ids.twoYears);
	expect(after.memories.map((m) => m.caption)).toEqual(['Heute vor 3 Jahren']);

	// Speichern durch die Eltern hebt das Veto nicht auf
	await editor.getByRole('button', { name: 'Foto speichern' }).click();
	await expect(papa.getByTestId('photo-hidden')).toHaveCount(1);
	await editor.getByRole('button', { name: 'Darf wieder gezeigt werden' }).click();
	await expect(papa.getByTestId('photo-hidden')).toHaveCount(0);
});

test('Daumen runter am Tablet blendet aus', async () => {
	const res = await tablet.request.post('/kiosk/screensaver/hide', { data: { id: ids.today } });
	expect(res.status()).toBe(200);
	expect(
		(await tablet.request.post('/kiosk/screensaver/hide', { data: { id: 'x' } })).status()
	).toBe(404);
	expect((await saverPhotos()).photos).not.toContain(ids.today);
	await papa.goto('/app/photos');
	await expect(papa.getByTestId('photo-hidden')).toHaveCount(1);
});

test('Aufräumen: gemerkte bleiben, Zahlen wandern in den Rückblick', async () => {
	await papa.goto('/app/photos');
	const keep = papa.getByTestId('photo-keep');
	await keep.getByLabel('Fotos behalten').selectOption({ label: '2 Jahre' });
	await keep.getByRole('button', { name: 'Aufbewahrung speichern' }).click();
	await expect(papa.getByText('Aufbewahrung gespeichert.')).toBeVisible();

	const year = new Date().getFullYear();
	papa.once('dialog', (d) => void d.accept());
	await keep.getByLabel('Fotos löschen, aufgenommen vor dem').fill(`${year}-01-01`);
	await keep.getByRole('button', { name: 'Löschen' }).click();
	// Das von vor drei Jahren geht, das gemerkte von vor zwei Jahren bleibt
	await expect(papa.getByText('1 Foto gelöscht.')).toBeVisible();
	await expect(papa.getByTestId('photo')).toHaveCount(2);

	const reviews = await sql<{ year: number; stats: { photos: number; moments: string[] } }[]>`
		select year, stats from year_reviews where family_id = ${familyId} order by year`;
	expect(reviews.map((r) => r.year)).toEqual([year - 3, year - 2, year - 1]);
	expect(reviews[0].stats.photos).toBe(1);
	expect(reviews[1].stats.moments).toEqual([ids.twoYears]);

	await papa.goto('/app/rueckblick');
	const years = papa.getByTestId('year-review');
	await expect(years.first()).toContainText(String(year));
	await expect(years.first()).toContainText('1 Foto gesammelt.');
	const two = years.filter({ hasText: String(year - 2) });
	await expect(two.getByTestId('year-moments').locator('img')).toHaveCount(1);
	await expect(years.filter({ hasText: String(year - 3) })).toContainText('1 Foto gesammelt.');
});

test('Push-Quote: kaum geöffnete Arten fallen auf', async () => {
	const [me] = await sql<{ id: string }[]>`
		select m.id from members m join users u on u.id = m.user_id where u.email = ${PAPA.email}`;
	const month = new Date().toISOString().slice(0, 7);
	await sql`insert into push_stats (member_id, kind, month, sent, opened)
		values (${me.id}, 'waste', ${month}, 14, 0), (${me.id}, 'board', ${month}, 10, 6)`;
	const res = await papa.request.post('/app/notifications/opened', { data: { kind: 'board' } });
	expect(res.status()).toBe(200);
	await papa.request.post('/app/notifications/opened', { data: { kind: 'erfunden' } });

	await papa.goto('/app/notifications');
	await expect(papa.getByTestId('push-quota-waste')).toHaveText(
		'Letzte 3 Monate: 0 von 14 geöffnet (0 %) – kaum geöffnet, vielleicht abbestellen?'
	);
	await expect(papa.getByTestId('push-quota-board')).toHaveText(
		'Letzte 3 Monate: 7 von 10 geöffnet (70 %)'
	);
	await expect(papa.getByTestId('push-quota-calendar')).toHaveCount(0);
});
