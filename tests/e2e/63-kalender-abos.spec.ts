import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { MOCK_URL, createFamily } from './helpers';

/**
 * Kalender-Abos (P16): Outlook- oder Dienstplan-Kalender per Link, je Person, nur lesen.
 * „Nur belegt“ zeigt der Familie die Zeiten ohne Titel und Ort.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Schicht',
	email: 'mama.schicht@example.test',
	password: 'fruehdienst-um-sechs-3',
	family: 'Familie Schicht'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;

test.beforeAll(async ({ browser }) => {
	mama = await createFamily(browser, MAMA);
});

test.afterAll(async () => {
	await sql.end();
});

const titles = () => sql<{ title: string; location: string | null; member: string | null }[]>`
	select e.title, e.location, m.display_name as member from events e
	join calendars c on c.id = e.calendar_id
	join families f on f.id = c.family_id
	left join members m on m.id = any(e.member_ids)
	where f.name = ${MAMA.family} and c.ics_url is not null order by e.start_at`;

test('Falsche Adresse: nichts wird gespeichert', async () => {
	await mama.goto('/app/calendar/settings');
	await mama.getByRole('link', { name: 'Kalender abonnieren' }).click();
	await expect(mama).toHaveURL(/\/app\/calendar\/abos$/);
	await mama.getByLabel('Name').fill('Kaputt');
	await mama.getByLabel('Adresse (https:// oder webcal://)').fill(`${MOCK_URL}/mock/no-calendar`);
	await mama.getByRole('button', { name: 'Abonnieren' }).click();
	await expect(mama.getByText('Unter der Adresse liegt kein Kalender (iCal/ICS).')).toBeVisible();
	await expect(mama.getByLabel('Name')).toHaveValue('Kaputt');
	await expect(mama.getByTestId('feed')).toHaveCount(0);
});

test('Dienstplan als „nur belegt“ abonnieren, dann mit Details', async () => {
	await mama.goto('/app/calendar/abos');
	await mama.getByLabel('Name').fill('Mamas Dienstplan');
	await mama.getByLabel('Wessen Kalender?').selectOption({ label: 'Mama Schicht' });
	await mama
		.getByLabel('Adresse (https:// oder webcal://)')
		.fill(`${MOCK_URL}/mock/dienstplan.ics`);
	await mama.getByLabel('Nur „belegt“ (ohne Titel und Ort)').check();
	await mama.getByRole('button', { name: 'Abonnieren' }).click();
	await expect(mama.getByText('„Mamas Dienstplan“ abonniert: 4 Termine.')).toBeVisible();

	const feed = mama.getByTestId('feed');
	await expect(feed).toContainText('Mamas Dienstplan');
	await expect(feed.getByTestId('feed-status')).toContainText('Nur „belegt“');
	await expect(feed.getByTestId('feed-status')).toContainText('zuletzt geladen');
	expect(await titles()).toEqual([
		{ title: 'Belegt', location: null, member: 'Mama Schicht' },
		{ title: 'Belegt', location: null, member: 'Mama Schicht' },
		{ title: 'Belegt', location: null, member: 'Mama Schicht' },
		{ title: 'Belegt', location: null, member: 'Mama Schicht' }
	]);

	await feed.getByRole('button', { name: 'Alle Details zeigen' }).click();
	await expect(mama.getByText('Anzeige geändert.')).toBeVisible();
	const rows = await titles();
	expect(rows.map((r) => r.title)).toEqual([
		'Frühdienst Station 3',
		'Nachtdienst',
		'Nachtdienst',
		'Nachtdienst'
	]);
	expect(rows[0].location).toBe('Klinikum Nord');

	// Frühdienst 6–14 Uhr (Outlook-Zone „W. Europe Standard Time“)
	const [früh] = await sql<{ start: string; end: string }[]>`
		select to_char(start_at at time zone 'Europe/Berlin', 'HH24:MI') as start,
			to_char(end_at at time zone 'Europe/Berlin', 'HH24:MI') as end
		from events where title = 'Frühdienst Station 3'`;
	expect(früh).toEqual({ start: '06:00', end: '14:00' });

	// Das Abo taucht nicht als normaler Kalender in den Einstellungen auf
	await mama.goto('/app/calendar/settings');
	await expect(mama.getByTestId('calendar-Mamas Dienstplan')).toHaveCount(0);

	await mama.goto('/app/calendar/abos');
	const results = await new AxeBuilder({ page: mama }).analyze();
	expect(results.violations).toEqual([]);
});

test('Abo entfernen: Termine sind weg', async () => {
	await mama.goto('/app/calendar/abos');
	await mama.getByRole('button', { name: 'Mamas Dienstplan: Abo entfernen' }).click();
	await expect(mama.getByText('Abo entfernt – seine Termine sind weg.')).toBeVisible();
	await expect(mama.getByTestId('feed')).toHaveCount(0);
	expect(await titles()).toEqual([]);
});
