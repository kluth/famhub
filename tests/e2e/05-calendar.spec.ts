import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	gotoReady,
	loginAdmin,
	newPage,
	pairTablet,
	openArea
} from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.kalender@example.test',
	password: 'kalender-geheim-123',
	family: 'Familie Termin'
};
const GOOGLE_PRIMARY = 'papa.kalender@gmail.test';
const GOOGLE_FAMILY = 'familie@group.calendar.google.com';

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

let parent: Page;
let tablet: Page;

function berlinDate(offsetDays = 0) {
	const d = new Date(Date.now() + offsetDays * 86_400_000);
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
}
const TODAY = berlinDate();
const TOMORROW = berlinDate(1);

type MockEvent = { id: string; summary: string; start: { dateTime?: string; date?: string } };

async function googleState(page: Page) {
	const res = await page.request.get(`${MOCK_URL}/mock/google/state`);
	return (await res.json()) as Record<string, MockEvent[]>;
}

async function summaries(page: Page, calendar: string) {
	return (await googleState(page))[calendar].map((e) => e.summary).sort();
}

async function syncNow(page: Page) {
	await page.goto('/app/calendar/settings');
	await page.getByRole('button', { name: 'Jetzt abgleichen' }).click();
	await expect(page.getByText('Abgleich abgeschlossen.')).toBeVisible();
}

async function addEvent(
	page: Page,
	opts: { title: string; date: string; start: string; end: string; who?: string }
) {
	await page.goto('/app/calendar/new');
	await page.getByLabel('Was?').fill(opts.title);
	await page.getByLabel('Datum', { exact: true }).fill(opts.date);
	await page.getByLabel('Beginn', { exact: true }).fill(opts.start);
	await page.getByLabel('Ende', { exact: true }).fill(opts.end);
	if (opts.who)
		await page
			.locator('form')
			.getByText(opts.who, { exact: true })
			.filter({ visible: true })
			.click();
	await page.getByRole('button', { name: 'Termin speichern' }).click();
	await expect(page).toHaveURL(/\/app\/calendar$/);
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
	tablet = await newPage(browser, TABLET);
	await addChild(parent, 'Lina');
});

test('Termin in der App anlegen – erscheint live auf dem Tablet', async () => {
	await pairTablet(parent, tablet);
	await expect(tablet.getByTestId('today-events')).toContainText('Keine Termine.');

	await addEvent(parent, {
		title: 'Turnen',
		date: TOMORROW,
		start: '16:00',
		end: '17:00',
		who: 'Lina'
	});
	const morgen = parent.getByRole('region', { name: /^Morgen/ });
	await expect(morgen.getByTestId('event')).toContainText('16:00–17:00');
	await expect(morgen.getByTestId('event')).toContainText('Turnen');

	await expect(tablet.getByTestId('today-events')).toContainText('Turnen', { timeout: 10_000 });

	await openArea(tablet, /Termine/);
	await expect(tablet).toHaveURL(/\/kiosk\/calendar$/);
	// Morgen kann schon in der nächsten Woche liegen
	await tablet.goto(`/kiosk/calendar/week/${TOMORROW}`);
	await expect(tablet.getByTestId('event').filter({ hasText: 'Turnen' })).toBeVisible();
	await tablet.goto(`/kiosk/calendar/week/${TODAY}`);
});

test('Leeres Formular: Der Fehler steht am Feld, die Eingaben bleiben', async () => {
	await gotoReady(parent, '/app/calendar/new');
	const title = parent.getByLabel('Was?');
	await parent.getByRole('button', { name: 'Termin speichern' }).click();
	await expect(title).toHaveAttribute('aria-invalid', 'true');
	await expect(title).toBeFocused();
	await expect(title).toHaveAccessibleDescription(/Bitte eintragen, worum es geht/);
	await expect(parent).toHaveURL(/\/app\/calendar\/new$/);

	// Beim Korrigieren verschwindet der Hinweis sofort
	await title.fill('Elternabend');
	await expect(title).not.toHaveAttribute('aria-invalid', 'true');
	await expect(parent.getByTestId('field-error')).toHaveCount(0);
	await parent.getByLabel('Ort (optional)').fill('Aula');
	await expect(parent.getByLabel('Ort (optional)')).toHaveValue('Aula');
});

test('Kind trägt am Tablet ein, nur Eltern ändern', async () => {
	await tablet.getByRole('button', { name: 'Neuer Termin' }).click();
	await expect(tablet.getByText('Wer trägt den Termin ein?')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();

	const dialog = tablet.getByRole('dialog', { name: 'Neuer Termin' });
	await dialog.getByLabel('Was?').fill('Oma kommt');
	await dialog.getByText('Ganztägig').click();
	await dialog.getByLabel('Von').fill(TODAY);
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();
	await expect(tablet.getByTestId('event').filter({ hasText: 'Oma kommt' })).toContainText(
		'ganztägig'
	);

	await tablet.getByTestId('event').filter({ hasText: 'Oma kommt' }).click();
	const details = tablet.getByRole('dialog', { name: 'Termin' });
	await expect(details).toContainText('Lina');
	await expect(details.getByRole('button', { name: 'Ändern' })).toHaveCount(0);
	await details.getByRole('button', { name: 'Schließen' }).click();

	// Monatsansicht
	await tablet.getByRole('link', { name: 'Monat' }).click();
	await expect(tablet).toHaveURL(/\/kiosk\/calendar\/month\//);
	await expect(tablet.getByRole('button', { name: /, [12] Termine?\b/ }).first()).toBeVisible();

	await parent.goto('/app/calendar');
	await expect(parent.getByRole('region', { name: /^Heute/ })).toContainText('Oma kommt');
});

test('Server-Admin richtet Google in der Oberfläche ein', async ({ browser }) => {
	// Vorher: Eltern sehen, dass noch nichts eingerichtet ist, und an wen sie sich wenden
	await parent.goto('/app/calendar/settings');
	await expect(parent.getByText('noch nicht eingerichtet')).toBeVisible();
	await expect(parent.getByText('Server-Admin')).toBeVisible();
	await expect(parent.getByRole('button', { name: 'Mit Google verbinden' })).toHaveCount(0);

	// Eltern ohne Admin-Rechte dürfen den Zugang nicht setzen – auch nicht am Formular vorbei
	const sneaky = await parent.request.post('/admin?/saveGoogle', {
		form: { clientId: 'mock-client', clientSecret: 'mock-secret' },
		headers: { origin: new URL(parent.url()).origin },
		maxRedirects: 0
	});
	expect(sneaky.status()).toBe(403);

	const admin = await newPage(browser);
	await loginAdmin(admin);
	await admin.goto('/admin');
	const google = admin.getByRole('region', { name: 'Google Kalender' });
	await expect(google.getByTestId('google-status')).toHaveText('Nicht eingerichtet');
	await expect(google.getByTestId('google-redirect-uri')).toHaveText(
		/^http:\/\/localhost:\d+\/app\/calendar\/google\/callback$/
	);
	const redirectUri = (await google.getByTestId('google-redirect-uri').textContent()) ?? '';

	// Falsches Secret: Google lehnt ab, nichts wird gespeichert
	await google.getByLabel('Client-ID').fill('mock-client');
	await google.getByLabel('Client-Secret').fill('falsch');
	await google.getByRole('button', { name: 'Prüfen und speichern' }).click();
	await expect(google.getByRole('alert')).toContainText('Google kennt diese Zugangsdaten nicht');
	await expect(google.getByTestId('google-status')).toHaveText('Nicht eingerichtet');

	// Die heruntergeladene JSON-Datei – mit einer anderen Weiterleitungs-URI als Warnung
	await google.getByLabel('JSON-Datei von Google').setInputFiles({
		name: 'client_secret_123.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify({
				web: {
					client_id: 'mock-client',
					client_secret: 'mock-secret',
					redirect_uris: ['https://anders.example.de/app/calendar/google/callback']
				}
			})
		)
	});
	await google.getByRole('button', { name: 'Prüfen und speichern' }).click();
	await expect(google.getByText('Google-Zugang gespeichert.')).toBeVisible();
	await expect(
		google.getByText(`In der Datei fehlt die Weiterleitungs-URI ${redirectUri}`)
	).toBeVisible();
	await expect(google.getByTestId('google-status')).toHaveText('Eingerichtet');
	await expect(google.getByLabel('Client-ID')).toHaveValue('mock-client');
	// Das Secret selbst kommt nie zurück in den Browser
	await expect(google.getByLabel('Client-Secret')).toHaveValue('');
	expect(await admin.content()).not.toContain('mock-secret');
	await expect(google.getByTestId('google-stats')).toContainText('Noch hat keine Familie');

	// Abgleich-Abstand und Veröffentlichung
	await google.getByLabel('Termine von Google holen').selectOption({ label: 'alle 10 Minuten' });
	await google.getByLabel(/Die Google-App ist veröffentlicht/).check();
	await google.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(google.getByText('Gespeichert', { exact: true })).toBeVisible();
	await admin.reload();
	await expect(admin.getByLabel('Termine von Google holen')).toHaveValue('10');
	await expect(admin.getByLabel(/Die Google-App ist veröffentlicht/)).toBeChecked();

	// Leeres Secret behält das gespeicherte
	await admin.getByLabel('Client-ID').fill('mock-client');
	await admin.getByRole('button', { name: 'Prüfen und speichern' }).click();
	await expect(admin.getByText('Google-Zugang gespeichert.')).toBeVisible();
	await admin.context().close();

	await parent.goto('/app/calendar/settings');
	await expect(parent.getByRole('button', { name: 'Mit Google verbinden' })).toBeVisible();
	await expect(parent.getByText('Abgleich alle 10 Minuten')).toBeVisible();
	await expect(parent.getByText('Testmodus')).toHaveCount(0);
});

test('Google verbinden: Kalender werden übernommen, Termine geholt', async () => {
	// Vorher in Google vorhanden
	await parent.request.post(`${MOCK_URL}/mock/google/calendars/${GOOGLE_PRIMARY}/events`, {
		data: {
			summary: 'Elternabend',
			start: { dateTime: `${TOMORROW}T19:00:00+01:00` },
			end: { dateTime: `${TOMORROW}T20:30:00+01:00` }
		}
	});
	await parent.request.post(`${MOCK_URL}/mock/google/calendars/${GOOGLE_FAMILY}/events`, {
		data: { summary: 'Schulfest', start: { date: TOMORROW }, end: { date: berlinDate(2) } }
	});

	await parent.goto('/app/calendar/settings');
	await parent.getByRole('button', { name: 'Mit Google verbinden' }).click();
	await expect(parent).toHaveURL(/connected=1/);
	await expect(parent.getByTestId('google-account')).toContainText(GOOGLE_PRIMARY);
	await expect(parent.getByTestId('google-account')).toContainText('verbunden von Papa');

	const primary = parent.getByTestId(`calendar-${GOOGLE_PRIMARY}`);
	await expect(primary.getByLabel('In FamHub anzeigen')).toBeChecked();
	await expect(primary.getByLabel('Gehört zu')).toHaveValue(/.+/);
	await expect(
		parent.getByTestId('calendar-Familie Kalender').getByLabel('In FamHub anzeigen')
	).not.toBeChecked();
	await expect(parent.getByTestId('calendar-Feiertage')).toContainText('nur lesen');

	await expect(async () => {
		await parent.goto('/app/calendar');
		await expect(parent.getByText('Elternabend')).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 10_000 });
	await expect(parent.getByText('Schulfest')).toHaveCount(0);
});

test('Weiteren Kalender einschalten und einer Person zuordnen', async () => {
	// Wochenansicht: im Monat kann ein Feiertag (z. B. am 25.12.) den Platz belegen
	await gotoReady(tablet, `/kiosk/calendar/week/${TOMORROW}`);
	await parent.goto('/app/calendar/settings');
	const fam = parent.getByTestId('calendar-Familie Kalender');
	await fam.getByLabel('In FamHub anzeigen').check();
	await fam.getByLabel('Gehört zu').selectOption({ label: 'Lina' });
	await fam.getByRole('button', { name: 'Speichern' }).click();
	await expect(fam.getByRole('status')).toHaveText('Gespeichert');
	await expect(async () => {
		await parent.goto('/app/calendar');
		await expect(parent.getByText('Schulfest')).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 10_000 });
	await expect(tablet.getByText('Schulfest').first()).toBeVisible({ timeout: 10_000 });
});

test('Termine ausblenden: nur für mich bzw. nur nicht am Tablet', async ({ browser }) => {
	// Zweiter Elternteil in derselben Familie
	await parent.goto('/app/members');
	await parent.getByLabel('Für wen? (optional)').fill('Mama');
	await parent.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const invite = await parent.getByTestId('invite-url').inputValue();
	const mama = await newPage(browser);
	await mama.goto(invite);
	await mama.getByLabel('Dein Name').fill('Mama');
	await mama.getByLabel('E-Mail').fill('mama.kalender@example.test');
	await mama.getByLabel(/^Passwort/).fill('kalender-geheim-456');
	await mama.getByRole('button', { name: /Konto/ }).click();
	await expect(mama).toHaveURL(/\/app$/);

	// Papas Lernzeit in seinem Google-Kalender, ein gleichnamiger Termin im Familienkalender von FamHub
	await parent.request.post(`${MOCK_URL}/mock/google/calendars/${GOOGLE_PRIMARY}/events`, {
		data: {
			summary: 'Coursera: Lernzeit',
			start: { dateTime: `${TOMORROW}T07:00:00+01:00` },
			end: { dateTime: `${TOMORROW}T08:00:00+01:00` }
		}
	});
	await addEvent(parent, {
		title: 'Coursera-Treffen der Familie',
		date: TOMORROW,
		start: '18:00',
		end: '19:00'
	});
	await syncNow(parent);
	await tablet.goto(`/kiosk/calendar/week/${TOMORROW}`);
	const tabletEvent = (title: string) => tablet.getByTestId('event').filter({ hasText: title });
	await expect(tabletEvent('Coursera: Lernzeit')).toBeVisible();

	// Regel „nur für mich“ – mit Vorschau, welche Termine sie trifft
	await parent.goto('/app/calendar/settings');
	const section = parent.getByRole('region', { name: 'Termine ausblenden' });
	await section.getByLabel('Titel enthält').fill('  COURSERA ');
	await section.getByRole('button', { name: 'Ausblenden' }).click();
	await expect(section.getByRole('status')).toHaveText('Regel gespeichert');
	const rule = section.getByTestId('calendar-filter');
	await expect(rule).toContainText('„COURSERA“');
	await expect(rule).toContainText('Nur für mich');
	// Nur Papas eigener Kalender zählt, nicht der Familienkalender
	await expect(rule).toContainText('1 Termin in den nächsten 60 Tagen, z. B. „Coursera: Lernzeit“');

	// Dieselbe Regel noch einmal wird abgelehnt
	await section.getByLabel('Titel enthält').fill('coursera');
	await section.getByRole('button', { name: 'Ausblenden' }).click();
	await expect(section.getByRole('alert')).toHaveText('Diese Regel gibt es schon.');

	// Tablet: Lernzeit weg (live), der Familientermin bleibt
	await expect(tabletEvent('Coursera: Lernzeit')).toHaveCount(0, { timeout: 10_000 });
	await expect(tabletEvent('Coursera-Treffen der Familie')).toBeVisible();

	// Papa sieht sie mit Schloss, Mama gar nicht – auch nicht über den direkten Link
	await parent.goto('/app/calendar');
	const own = parent.getByTestId('event').filter({ hasText: 'Coursera: Lernzeit' });
	await expect(own).toContainText('Nur für dich sichtbar');
	const href = await own.getAttribute('href');
	await mama.goto('/app/calendar');
	await expect(mama.getByText('Elternabend')).toBeVisible();
	await expect(mama.getByText('Coursera-Treffen der Familie')).toBeVisible();
	await expect(mama.getByText('Coursera: Lernzeit')).toHaveCount(0);
	expect((await mama.goto(href!))?.status()).toBe(404);
	// Mama sieht Papas Regeln nicht
	await mama.goto('/app/calendar/settings');
	await expect(mama.getByTestId('calendar-filter')).toHaveCount(0);

	// Regel „nur nicht am Tablet“: alle sehen den Termin in der App, das Tablet nicht
	await parent.goto('/app/calendar/settings');
	await section.getByLabel('Titel enthält').fill('Elternabend');
	await section.getByText('Nur nicht am Tablet').click();
	await section.getByRole('button', { name: 'Ausblenden' }).click();
	await expect(section.getByTestId('calendar-filter')).toHaveCount(2);
	await expect(tabletEvent('Elternabend')).toHaveCount(0, { timeout: 10_000 });
	await mama.goto('/app/calendar');
	await expect(mama.getByTestId('event').filter({ hasText: 'Elternabend' })).not.toContainText(
		'Nur für dich'
	);

	// Mama kann Papas Regel nicht löschen
	const ids = await section
		.locator('input[name="filterId"]')
		.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
	const stolen = await mama.request.post('/app/calendar/settings?/deleteFilter', {
		form: { filterId: ids[1] },
		headers: { origin: `http://localhost:${process.env.E2E_PORT ?? 4174}` }
	});
	expect(await stolen.text()).toContain('Regel nicht gefunden.');
	await expect(section.getByTestId('calendar-filter')).toHaveCount(2);

	// Regel entfernen: Termin ist am Tablet wieder da
	await section
		.getByTestId('calendar-filter')
		.filter({ hasText: 'Elternabend' })
		.getByRole('button', { name: 'Regel „Elternabend“ entfernen' })
		.click();
	await expect(section.getByRole('status')).toHaveText('Regel entfernt');
	await expect(section.getByTestId('calendar-filter')).toHaveCount(1);
	await expect(tabletEvent('Elternabend')).toBeVisible({ timeout: 10_000 });
	// Woche mit „morgen“: sonntags liegt der Elternabend schon in der nächsten Woche
	await tablet.goto(`/kiosk/calendar/week/${TOMORROW}`);
	await mama.context().close();
});

test('Neue Termine landen in Google – Ändern und Löschen auch', async () => {
	await parent.goto('/app/calendar/settings');
	const primary = parent.getByTestId(`calendar-${GOOGLE_PRIMARY}`);
	await primary.getByLabel('Neue Termine hier').check();
	await primary.getByRole('button', { name: 'Speichern' }).click();
	// Erst weiter, wenn der Server gespeichert hat – sonst landet der Termin im alten Kalender
	await expect(primary.getByRole('status')).toHaveText('Gespeichert');
	await expect(primary.getByLabel('Neue Termine hier')).toBeChecked();

	await addEvent(parent, { title: 'Zahnarzt', date: TOMORROW, start: '09:00', end: '09:30' });
	await expect.poll(() => summaries(parent, GOOGLE_PRIMARY)).toContain('Zahnarzt');

	await parent.getByRole('link', { name: /Zahnarzt/ }).click();
	await parent.getByLabel('Was?').fill('Zahnarzt Lina');
	await parent.getByLabel('Beginn', { exact: true }).fill('10:00');
	await parent.getByLabel('Ende', { exact: true }).fill('10:30');
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent).toHaveURL(/\/app\/calendar$/);
	await expect.poll(() => summaries(parent, GOOGLE_PRIMARY)).toContain('Zahnarzt Lina');
	const moved = (await googleState(parent))[GOOGLE_PRIMARY].find(
		(e) => e.summary === 'Zahnarzt Lina'
	);
	expect(new Date(moved!.start.dateTime!).toISOString()).toBe(
		new Date(`${TOMORROW}T10:00:00+01:00`).toISOString()
	);

	await parent.getByRole('link', { name: /Zahnarzt Lina/ }).click();
	parent.once('dialog', (d) => void d.accept());
	await parent.getByRole('button', { name: 'Löschen' }).click();
	await expect(parent).toHaveURL(/\/app\/calendar$/);
	await expect.poll(() => summaries(parent, GOOGLE_PRIMARY)).not.toContain('Zahnarzt Lina');
});

test('Änderungen in Google kommen beim Abgleich an', async () => {
	const state = await googleState(parent);
	const elternabend = state[GOOGLE_PRIMARY].find((e) => e.summary === 'Elternabend')!;
	await parent.request.patch(
		`${MOCK_URL}/mock/google/calendars/${GOOGLE_PRIMARY}/events/${elternabend.id}`,
		{ data: { summary: 'Elternabend (Aula)' } }
	);
	const schulfest = state[GOOGLE_FAMILY].find((e) => e.summary === 'Schulfest')!;
	await parent.request.delete(
		`${MOCK_URL}/mock/google/calendars/${GOOGLE_FAMILY}/events/${schulfest.id}`
	);

	await syncNow(parent);
	await parent.goto('/app/calendar');
	await expect(parent.getByText('Elternabend (Aula)')).toBeVisible();
	await expect(parent.getByText('Schulfest')).toHaveCount(0);
	await expect(tablet.getByText('Elternabend (Aula)').first()).toBeVisible({ timeout: 10_000 });
	await tablet.screenshot({ path: 'test-results/kiosk-monat.png' });
	await tablet.goto(`/kiosk/calendar/week/${TOMORROW}`);
	await tablet.screenshot({ path: 'test-results/kiosk-woche.png' });
	await tablet.goto('/kiosk');
	await tablet.screenshot({ path: 'test-results/kiosk-start.png' });
});

test('Widerrufener Zugriff wird angezeigt, Trennen entfernt die Termine', async () => {
	await parent.request.post(`${MOCK_URL}/mock/google/revoke-all`);
	await parent.goto('/app/calendar/settings');
	await parent.getByRole('button', { name: 'Jetzt abgleichen' }).click();
	await expect(parent.getByTestId('google-account').getByRole('alert')).toContainText(
		'bitte neu verbinden'
	);

	// Neu verbinden mit einem Tipp: danach ist der Fehler weg
	await parent.getByRole('button', { name: 'Neu verbinden' }).click();
	await expect(parent).toHaveURL(/connected=1/);
	await expect(parent.getByTestId('google-account').getByRole('alert')).toHaveCount(0);
	await expect(parent.getByRole('button', { name: 'Neu verbinden' })).toHaveCount(0);

	// Ein Termin von vor einem Jahr (außerhalb des Abgleich-Fensters) aus einem Google-Kalender
	const [cal] = await sql<{ id: string; family_id: string }[]>`
		select c.id, c.family_id from calendars c join families f on f.id = c.family_id
		where f.name = ${PAPA.family} and c.account_id is not null limit 1`;
	await sql`
		insert into events (family_id, calendar_id, google_event_id, title, start_at, end_at)
		values (${cal.family_id}, ${cal.id}, 'alt-1', 'Zoo-Ausflug letztes Jahr',
			now() - interval '365 days', now() - interval '365 days' + interval '3 hours')`;

	parent.once('dialog', (d) => void d.accept());
	await parent.getByRole('button', { name: 'Trennen' }).click();
	await expect(parent.getByTestId('google-account')).toHaveCount(0);
	// … bleibt nach dem Trennen im Familienkalender (für „Heute vor einem Jahr“ und Rückblick)
	const kept = await sql<{ calendar: string; google: string | null }[]>`
		select c.name as calendar, e.google_event_id as google from events e
		join calendars c on c.id = e.calendar_id
		where e.family_id = ${cal.family_id} and e.title = 'Zoo-Ausflug letztes Jahr'`;
	expect(kept).toEqual([{ calendar: 'Familie', google: null }]);
	await expect(
		parent.getByTestId('calendar-Familie').getByLabel('Neue Termine hier')
	).toBeChecked();

	await parent.goto('/app/calendar');
	await expect(parent.getByText('Elternabend')).toHaveCount(0);
	await expect(parent.getByText('Turnen')).toBeVisible();
});
