import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	createFamily,
	gotoReady,
	loginAdmin,
	MOCK_URL,
	newPage,
	pairTablet,
	TABLET
} from './helpers';

/**
 * Termine mit Ort auf der Karte: FamHub sucht den Ort (Nominatim, hier nachgebaut), zeigt ihn
 * am Termin mit Entfernung und Route, auf einer Übersicht in App und Tablet, und beantwortet
 * „Wo ist der nächste Termin?“. Eltern können die Stelle selbst antippen; ausschaltbar.
 */
const PAPA = {
	name: 'Papa',
	email: 'papa.karte@example.test',
	password: 'karte-113-orte',
	family: 'Familie Karte'
};
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function audit(page: Page, label: string) {
	await page.waitForLoadState('networkidle').catch(() => {});
	let axe = new AxeBuilder({ page }).withTags(TAGS);
	if (new URL(page.url()).pathname.startsWith('/kiosk')) axe = axe.disableRules(['meta-viewport']);
	const { violations } = await axe.analyze();
	const report = violations.map(
		(v) => `${label}: ${v.id} – ${v.help} ${v.nodes[0]?.target.join(' ') ?? ''}`
	);
	expect.soft(report, report.join('\n')).toEqual([]);
}

/** Datum in Berliner Zeit, `n` Tage ab heute */
function berlin(n: number) {
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
	const d = new Date(`${today}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

test('Termine mit Ort erscheinen auf der Karte – App, Tablet, Sprache', async ({ browser }) => {
	test.setTimeout(180_000);
	await fetch(`${MOCK_URL}/nominatim/_reset`);
	const papa = await createFamily(browser, PAPA);
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	// Nur der Wetter-Ort (Ortsmitte Bad Homburg) – noch keine Adresse des Haushalts
	await sql`update families set location_name = 'Bad Homburg', latitude = 50.2268,
		longitude = 8.6182, voice_enabled = true, whisper_at_night = false where id = ${fam.id}`;
	await papa.goto('/app/calendar');
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${fam.id} limit 1`;
	const tomorrow = berlin(1);
	const at = (day: string, hhmm: string) =>
		sql`(${`${day} ${hhmm}`}::timestamp at time zone 'Europe/Berlin')`;
	const [swim] = await sql<{ id: string }[]>`
		insert into events (family_id, calendar_id, title, location, start_at, end_at)
		values (${fam.id}, ${cal.id}, 'Schwimmkurs', 'Hallenbad Seedammweg, Bad Homburg',
			${at(tomorrow, '15:00')}, ${at(tomorrow, '16:00')})
		returning id`;
	const [zoo] = await sql<{ id: string }[]>`
		insert into events (family_id, calendar_id, title, location, start_at, end_at)
		values (${fam.id}, ${cal.id}, 'Zoobesuch', 'Zoo Frankfurt',
			${at(berlin(2), '10:00')}, ${at(berlin(2), '13:00')}),
			(${fam.id}, ${cal.id}, 'Elternabend', 'Turnhalle Irgendwo-Nirgends',
			${at(berlin(3), '19:00')}, ${at(berlin(3), '21:00')}),
			(${fam.id}, ${cal.id}, 'Konzert', 'Stadthalle',
			${at(berlin(4), '20:00')}, ${at(berlin(4), '22:00')}),
			(${fam.id}, ${cal.id}, 'Videocall Oma', 'https://meet.example.test/oma',
			${at(berlin(3), '17:00')}, ${at(berlin(3), '17:30')})
		returning id`;

	// Termin öffnen: FamHub sucht den Ort im Hintergrund, die Seite aktualisiert sich selbst
	await papa.goto(`/app/calendar/${swim.id}`);
	const place = papa.getByTestId('event-place');
	await expect(place.getByRole('heading', { name: 'Wo?' })).toBeVisible();
	await expect(place.getByTestId('map')).toHaveAttribute('data-points', '1', { timeout: 15_000 });
	// Ohne Adresse keine Entfernung von der Ortsmitte – stattdessen der Weg zur Einstellung
	await expect(place.getByTestId('place-distance')).toHaveCount(0);
	await expect(place.getByTestId('place-no-home')).toBeVisible();
	await place.getByRole('link', { name: 'Adresse des Haushalts eintragen' }).click();
	await expect(papa).toHaveURL(/\/app\/settings#zuhause$/);
	const homeCard = papa.getByTestId('home-address');
	await homeCard.getByLabel('Adresse suchen').fill('Am Wiesenhang 3, Bad Homburg');
	await homeCard.getByRole('button', { name: 'Adresse finden' }).click();
	await homeCard
		.getByRole('button', { name: 'Übernehmen: Am Wiesenhang 3, 61352 Bad Homburg vor der Höhe' })
		.click();
	await expect(homeCard.getByRole('status')).toHaveText(
		'Adresse „Am Wiesenhang 3, 61352 Bad Homburg vor der Höhe“ gespeichert.'
	);
	await expect(homeCard.locator('strong')).toBeVisible();
	await audit(papa, 'Einstellungen mit Adresse');
	const [saved] = await sql<{ home_latitude: number; location_name: string }[]>`
		select home_latitude, location_name from families where id = ${fam.id}`;
	expect(saved).toEqual({ home_latitude: 50.2268, location_name: 'Bad Homburg' });

	// Mit Adresse: Entfernung von zu Hause
	await papa.goto(`/app/calendar/${swim.id}`);
	await expect(place.getByTestId('map')).toHaveAttribute('data-points', '1', { timeout: 15_000 });
	await expect(place.getByTestId('place-distance')).toContainText('ca. 1,6 km von zu Hause');
	await expect(place.getByTestId('place-no-home')).toHaveCount(0);
	await expect(place.getByText(/Gefunden: Hallenbad/)).toBeVisible();
	await expect(place.getByRole('link', { name: 'Route planen' })).toHaveAttribute(
		'href',
		/openstreetmap\.org\/directions.*50\.23/
	);
	await expect(place.getByRole('link', { name: 'In Karten-App öffnen' })).toHaveAttribute(
		'href',
		/^geo:50\.23/
	);
	// Kartenbilder kommen über FamHub, nicht direkt vom Kartendienst
	await expect(place.locator('img.leaflet-tile').first()).toHaveAttribute(
		'src',
		/^\/media\/map\/\d+\/\d+\/\d+$/
	);
	await audit(papa, 'Termin mit Karte');

	// Am Handy: Entfernung vom eigenen Standort – erst auf Knopfdruck, ab der Freigabe von selbst
	await expect(place.getByRole('button', { name: 'Entfernung von mir' })).toBeVisible();
	await expect(place.getByTestId('place-here')).toHaveCount(0);
	await papa.context().grantPermissions(['geolocation']);
	await papa.context().setGeolocation({ latitude: 50.1109, longitude: 8.6821 });
	await papa.reload();
	await expect(place.getByTestId('place-here')).toHaveText(/ca\. 14 km von dir \(Luftlinie\)/);
	await expect(place.getByRole('link', { name: 'Route planen' })).toHaveAttribute(
		'href',
		/directions\?from=50\.11090,8\.68210/
	);
	await papa.context().clearPermissions();

	// Gleichnamiger Ort weit weg: FamHub warnt statt „ca. 390 km“ stehen zu lassen
	const [concert] = await sql<{ id: string }[]>`
		select id from events where family_id = ${fam.id} and title = 'Konzert'`;
	await papa.goto(`/app/calendar/${concert.id}`);
	await expect(place.getByTestId('place-far')).toContainText('weit weg von zu Hause', {
		timeout: 15_000
	});
	await expect(place.getByTestId('place-far')).toContainText('Stadthalle, Hamburg');

	// Ort nicht gefunden: Eltern tippen die Stelle selbst an
	const [missing] = await sql<{ id: string }[]>`
		select id from events where family_id = ${fam.id} and title = 'Elternabend'`;
	await papa.goto(`/app/calendar/${missing.id}`);
	await expect(place.getByTestId('place-missing')).toBeVisible();
	await place.getByRole('button', { name: 'Stelle selbst antippen' }).click();
	const box = await place.getByTestId('map').boundingBox();
	if (!box) throw new Error('Karte fehlt');
	await papa.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await expect(place.getByText('Stelle gewählt – passt das?')).toBeVisible();
	await place.getByRole('button', { name: 'Stelle speichern' }).click();
	await expect(place.getByTestId('map')).toHaveAttribute('data-points', '1');
	await expect(place.getByRole('button', { name: 'Wieder suchen lassen' })).toBeVisible();
	const [manual] = await sql<{ manual: boolean; found: boolean }[]>`
		select manual, found from place_geocodes where family_id = ${fam.id}
		and query = 'turnhalle irgendwo-nirgends'`;
	expect(manual).toEqual({ manual: true, found: true });

	// Online-Termine gehören nicht auf die Karte und werden nicht gesucht
	const searches = (await (await fetch(`${MOCK_URL}/nominatim/_state`)).json()) as {
		searches: string[];
	};
	expect(searches.searches.some((q) => q.includes('meet.example'))).toBe(false);

	// Übersicht in der App
	await papa.goto('/app/calendar');
	await papa.getByRole('link', { name: 'Termine auf der Karte' }).click();
	await expect(papa).toHaveURL(/\/app\/calendar\/karte$/);
	// Der Namensvetter in Hamburg kommt nicht auf die Karte, sondern unter „Ort prüfen“
	await expect(papa.getByTestId('map')).toHaveAttribute('data-points', '3', { timeout: 15_000 });
	const stops = papa.getByTestId('map-stops');
	await expect(stops.getByRole('listitem')).toHaveCount(3);
	await expect(papa.getByTestId('map-suspect')).toContainText('Konzert');
	await expect(papa.getByTestId('map-suspect')).toContainText('Stadthalle, Hamburg');
	await expect(stops.getByRole('listitem').first()).toContainText('von zu Hause');
	await expect(stops.getByRole('listitem').first()).toContainText('Schwimmkurs');
	await expect(stops.getByRole('listitem').first()).toContainText(/morgen 15:00/);
	await expect(stops).not.toContainText('Videocall');
	await audit(papa, 'Kartenübersicht');

	// Kartenbilder: nur für angemeldete Familien und gültige Kacheln
	const tile = await papa.request.get('/media/map/12/2145/1387');
	expect(tile.status()).toBe(200);
	expect(tile.headers()['content-type']).toBe('image/png');
	expect((await papa.request.get('/media/map/25/1/1')).status()).toBe(404);
	const stranger = await newPage(browser);
	expect((await stranger.request.get('/media/map/12/2145/1387')).status()).not.toBe(200);
	await stranger.close();

	// Tablet: Karte im Termin und eigene Seite „Wohin geht's?“
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	await gotoReady(tablet, `/kiosk/calendar/week/${tomorrow}`);
	await tablet.getByTestId('event').filter({ hasText: 'Schwimmkurs' }).first().click();
	const dialog = tablet.getByRole('dialog', { name: 'Termin' });
	await expect(dialog.getByTestId('map')).toHaveAttribute('data-points', '1');
	await expect(dialog.getByTestId('kiosk-place-distance')).toBeVisible();

	const reply = await tablet.request.post('/kiosk/voice', { data: { text: 'zeig die karte' } });
	expect(((await reply.json()) as { navigate?: string }).navigate).toBe('/kiosk/karte');
	const where = (await (
		await tablet.request.post('/kiosk/voice', { data: { text: 'wo findet der zoobesuch statt' } })
	).json()) as { say: string; navigateTo?: string };
	expect(where.say).toContain('Zoobesuch');
	expect(where.say).toContain('Zoo Frankfurt');
	expect(where.say).toMatch(/etwa \d+ Kilometer/);
	const next = (await (
		await tablet.request.post('/kiosk/voice', { data: { text: 'wo ist der nächste termin' } })
	).json()) as { say: string };
	expect(next.say).toContain('Schwimmkurs');
	expect(next.say).toContain('um 15:00 Uhr');

	await gotoReady(tablet, '/kiosk/karte');
	await expect(tablet.getByRole('heading', { name: /Wohin geht's/ })).toBeVisible();
	await expect(tablet.getByTestId('map')).toHaveAttribute('data-points', '3');
	await expect(tablet.getByTestId('kiosk-map-suspect')).toContainText('Konzert');
	await expect(tablet.getByTestId('kiosk-map-stops')).toContainText('Zoobesuch');
	await audit(tablet, 'Tablet-Karte');
	void zoo;

	// Ausschalten: keine Karte, keine Suche mehr
	await papa.goto('/app/calendar/settings#karte');
	const setting = papa.getByTestId('maps-setting');
	await setting.getByLabel('Orte von Terminen auf der Karte zeigen').uncheck();
	await setting.getByRole('button', { name: 'Speichern' }).click();
	await expect(setting.getByRole('status')).toHaveText('Karte ist aus.');
	await papa.goto(`/app/calendar/${swim.id}`);
	await expect(papa.locator('input[name="location"]')).toHaveValue(
		'Hallenbad Seedammweg, Bad Homburg'
	);
	await expect(papa.getByTestId('event-place')).toHaveCount(0);
	expect((await papa.request.get('/media/map/12/2145/1387')).status()).not.toBe(200);
	await tablet.close();
});

test('Server-Admin trägt eigene Kartendienste ein', async ({ browser }) => {
	const admin = await newPage(browser);
	await loginAdmin(admin);
	await admin.goto('/admin#karten');
	const section = admin.getByTestId('admin-maps');
	await expect(section.getByRole('heading', { name: 'Karten' })).toBeVisible();
	await section.getByLabel(/Kartenbilder/).fill('https://tiles.example.test/karte.png');
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(section.getByRole('alert')).toContainText('{z}');
	await section.getByLabel(/Kartenbilder/).fill(`${MOCK_URL}/tiles/{z}/{x}/{y}.png`);
	await section.getByLabel('Quellenangabe auf der Karte').fill('© Testkarte');
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(section.getByRole('status')).toHaveText('Kartendienste gespeichert.');
	// Zurück auf die Standardwerte, damit andere Tests nichts davon merken
	await section.getByLabel(/Kartenbilder/).fill('');
	await section.getByLabel('Quellenangabe auf der Karte').fill('');
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(section.getByRole('status')).toHaveText('Kartendienste gespeichert.');
	await admin.close();
});
