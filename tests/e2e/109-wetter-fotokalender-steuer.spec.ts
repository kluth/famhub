import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { TABLET, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/**
 * Stundenwetter und Kurzfrist-Unwetter (AM-05, JJ-17), Fotokalender (ON-19), Babysitter-
 * Stundenkonto und Steuer-Mappe (FM-16/17). Im Gewitterdorf (Mock 50.500) regnet es jetzt,
 * in zwei Stunden hört es auf, in drei Stunden kommt ein Gewitter.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa Gewitter',
	email: 'papa.gewitter@example.test',
	password: 'blitz-und-donner-9',
	family: 'Familie Gewitter'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlin = (offset = 0) =>
	new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});

let papa: Page;
let tablet: Page;
let familyId = '';

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).disableRules(['meta-viewport']).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

async function say(text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.ok()).toBe(true);
	return ((await res.json()) as { say: string }).say;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	papa = await createFamily(browser, PAPA);
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	const [row] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = row.id;
	await sql`update families set location_name = 'Gewitterdorf', latitude = 50.5, longitude = 8.5,
		voice_enabled = true where id = ${familyId}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Wetter-Fragen nach Stunden und Gewitter', async () => {
	expect(await say('Kommt ein Gewitter?')).toMatch(/Gewitter/);
	expect(await say('Wann hört der Regen auf?')).toMatch(/Der Regen hört .*gegen \d+ Uhr auf/);
	const dry = await say('Wann kann ich Rasen mähen?');
	expect(dry).toMatch(/trocken/i);
	expect(await say('Regnet es morgen um 15 Uhr?')).toMatch(/Morgen um 15 Uhr/);
});

test('Gewitter in der Fokus-Karte und auf der Haussitter-Seite', async ({ browser }) => {
	await gotoReady(tablet, '/kiosk');
	const focus = tablet.getByTestId('focus');
	await expect(focus.getByText(/Gewitter in etwa/).first()).toBeVisible();
	await expect(focus.getByText(/Gartenmöbel/).first()).toBeVisible();

	const token = 'gewitter-haussitter-1234';
	await sql`insert into handover_links (family_id, token, kind, name, from_day, to_day, expires_at)
		values (${familyId}, ${token}, 'sitter', 'Frau Blitz', ${berlin(-1)}, ${berlin(2)},
		now() + interval '3 days')`;
	const ctx = await browser.newContext();
	const guest = await ctx.newPage();
	await guest.goto(`/haus/${token}`);
	const storm = guest.getByTestId('sitter-storm');
	await expect(storm).toContainText('Gewitter');
	await expect(storm).toContainText('Fenster');
	await axe(guest);
	await ctx.close();
});

test('Fotokalender: Daumen hoch, Eltern legen fest, Druckansicht', async () => {
	const jpg = readFileSync(new URL('./fixtures/foto-strand.jpg', import.meta.url));
	await sql`insert into photos (family_id, source, mime, taken_at, data, thumb)
		values (${familyId}, 'upload', 'image/jpeg', '2025-05-10T12:00:00+02:00', ${jpg}, ${jpg}),
		       (${familyId}, 'upload', 'image/jpeg', '2024-05-20T12:00:00+02:00', ${jpg}, ${jpg})`;
	await gotoReady(papa, '/app/fotokalender?jahr=2027&monat=5');
	const cards = papa.getByTestId('calendar-candidate');
	await expect(cards).toHaveCount(2);
	await cards
		.nth(1)
		.getByRole('button', { name: /Daumen für das Foto vom 2024-05-20: 0/ })
		.click();
	await expect(cards.nth(1).getByText('🏆 Vorne')).toBeVisible();
	await cards.nth(0).getByRole('button', { name: 'Festlegen' }).click();
	await expect(
		papa.getByTestId('calendar-candidate').nth(0).getByText('📌 Im Kalender')
	).toBeVisible();
	await axe(papa);

	await gotoReady(papa, '/app/fotokalender/druck?jahr=2027');
	await expect(papa.getByTestId('calendar-sheet')).toHaveCount(12);
	await expect(papa.getByRole('img', { name: 'Foto für Mai' })).toBeVisible();
	await axe(papa);
});

test('Babysitter-Modus zählt mit, Stunden von Hand, Quittung', async () => {
	await gotoReady(papa, '/app/health/babysitter');
	await papa.getByLabel('Wer passt auf?').fill('Lea');
	await papa.getByLabel('Stundenlohn (€)').fill('12');
	await papa.getByLabel('Bis wann?').fill('23:59');
	await papa.getByRole('button', { name: 'Babysitter-Modus starten' }).click();
	await expect
		.poll(
			async () =>
				(
					await sql`select 1 from sitter_shifts where family_id = ${familyId} and source = 'mode'
					and name = 'Lea' and rate_cents = 1200`
				).length
		)
		.toBe(1);

	await papa.getByRole('button', { name: 'Jetzt beenden' }).click();
	await expect(papa.getByRole('button', { name: 'Babysitter-Modus starten' })).toBeVisible();
	// Beenden kürzt die Schicht auf die echte Zeit
	const [ended] = await sql<{ done: boolean }[]>`select end_at <= now() as done from sitter_shifts
		where family_id = ${familyId} and source = 'mode'`;
	expect(ended.done).toBe(true);

	// Gestern: eine Schicht, die heute erst noch kommt, lässt sich noch nicht bezahlen
	await gotoReady(papa, `/app/babysitter-stunden?monat=${berlin(-1).slice(0, 7)}`);
	await papa.getByLabel('Wer', { exact: true }).fill('Lea');
	await papa.getByLabel('Tag', { exact: true }).fill(berlin(-1));
	await papa.getByLabel('Von', { exact: true }).fill('09:00');
	await papa.getByLabel('Bis', { exact: true }).fill('12:00');
	await papa.getByTestId('sitter-add').click();
	await expect(papa.getByTestId('sitter-shift').filter({ hasText: '09:00–12:00' })).toContainText(
		'3 Std.'
	);
	// Stundenlohn wie zuletzt: 12 € × 3 Std.
	await expect(papa.getByTestId('sitter-shift').filter({ hasText: '09:00–12:00' })).toContainText(
		'36,00'
	);
	await papa.getByRole('button', { name: 'Bezahlt: Lea' }).click();
	await expect(papa.getByTestId('sitter-total')).not.toContainText('offen');
	await axe(papa);

	await papa.getByRole('link', { name: 'Quittung' }).click();
	await expect(papa.getByTestId('sitter-receipt')).toContainText('Lea');
	await expect(papa.getByTestId('sitter-receipt')).toContainText('Unterschrift');
	await axe(papa);
});

test('Steuer-Mappe: was fehlt, Beleg ablegen, Frist im Fristenwächter', async () => {
	// Das Jahr der bezahlten Babysitter-Schicht von gestern
	const year = Number(berlin(-1).slice(0, 4));
	await gotoReady(papa, `/app/steuer?jahr=${year}`);
	const missing = papa.getByTestId('tax-missing');
	await expect(missing).toContainText('Lohnsteuerbescheinigung');
	// Bezahlter Babysitter zählt als Kinderbetreuung
	await expect(missing).not.toContainText('⬜ Kinderbetreuung');
	await expect(missing).toContainText('36,00');

	await papa.getByLabel('Kategorie').selectOption('wage');
	await papa.getByLabel('Bezeichnung').fill('Lohnsteuer Papa');
	await papa
		.getByLabel('Datei (PDF oder Foto)')
		.setInputFiles(new URL('./fixtures/foto-wald.jpg', import.meta.url).pathname);
	await papa.getByTestId('tax-add').click();
	await expect(papa.getByTestId('tax-doc')).toContainText('Lohnsteuer Papa');
	await expect(missing).not.toContainText('Lohnsteuerbescheinigung');
	await missing.getByRole('button', { name: 'Brauchen wir nicht: Spenden' }).click();
	await expect(missing).not.toContainText('⬜ Spenden');
	await axe(papa);

	const [d] = await sql<{ due: string }[]>`select due from deadlines
		where family_id = ${familyId} and title = ${`Steuererklärung ${year} abgeben`}`;
	expect(d.due).toBe(`${year + 1}-07-31`);

	const href = await papa.getByRole('link', { name: 'Lohnsteuer Papa' }).getAttribute('href');
	const file = await papa.request.get(href!);
	expect(file.headers()['content-type']).toBe('image/jpeg');
	// Das Tablet (ohne Eltern-Anmeldung) kommt nicht an die Belege
	const blocked = await tablet.request.get(href!, { maxRedirects: 0 });
	expect(blocked.headers()['content-type'] ?? '').not.toContain('image/jpeg');
});
