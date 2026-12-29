import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage } from './helpers';

/**
 * Große Kinder (P18): Lernheft privat und selbst geteilt, Freunde mit Eltern-Kontakt und
 * Verabredung mit Eltern-Ja, Nachricht von Kind zu Kind, Kinderstimmen nur gezählt, Belohnungen
 * je Kind und Privilegien.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Gross',
	email: 'mama.gross@example.test',
	password: 'grosse-kinder-eigene-welt-8',
	family: 'Familie Gross'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let lina: Page;
let ben: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function phoneFor(browser: Browser, name: string) {
	await mama.goto('/app/members');
	const phone = mama.getByTestId('child-phone').filter({ hasText: name });
	await phone.getByRole('button', { name: `QR-Code fürs Handy von ${name}` }).click();
	const url = await phone.getByTestId('child-qr').getByTestId('invite-url').inputValue();
	const page = await newPage(browser);
	await page.goto(url);
	await expect(page).toHaveURL(/\/app$/);
	return page;
}

async function noAxeViolations(page: Page) {
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await addChild(mama, 'Ben');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	lina = await phoneFor(browser, 'Lina');
	ben = await phoneFor(browser, 'Ben');
});

test.afterAll(async () => {
	await sql.end();
});

test('Lernheft: nur für Lina, bis sie teilt', async () => {
	await lina.goto('/app/more');
	await lina.getByRole('link', { name: /^Lernheft/ }).click();
	await expect(lina).toHaveURL(/\/app\/lernheft$/);
	await lina.getByLabel('Fach').fill('Mathe');
	await lina.getByLabel('Worum ging es?').fill('Bruchrechnung');
	await lina.getByRole('textbox', { name: 'Note' }).fill('2-');
	await lina.getByRole('button', { name: 'Eintragen' }).click();
	await expect(lina.getByTestId('learn-entry')).toContainText('nur für dich');
	await expect(lina.getByTestId('learn-averages')).toContainText('2,25');
	await noAxeViolations(lina);

	await mama.goto('/app/lernheft');
	await expect(mama.getByTestId('learn-shared')).toHaveCount(0);

	await lina.getByRole('button', { name: 'Teilen', exact: true }).click();
	await expect(lina.getByTestId('learn-entry')).toContainText('mit den Eltern geteilt');
	await mama.reload();
	await expect(mama.getByTestId('learn-shared')).toContainText('Lina · Mathe: Bruchrechnung');
});

test('Freunde: Lina fragt, Mama sagt ja, Termin steht im Kalender', async () => {
	await lina.goto('/app/freunde');
	await lina.getByLabel('Name', { exact: true }).fill('Ella');
	await lina.getByLabel('Eltern (Name)').fill('Frau Kern');
	await lina.getByLabel('Telefon der Eltern').fill('0170 1234567');
	await lina.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(lina.getByTestId('friends')).toContainText('Frau Kern');
	await noAxeViolations(lina);

	const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
	await lina.getByLabel('Tag').fill(day);
	await lina.getByRole('button', { name: 'Eltern fragen' }).click();
	await expect(lina.getByRole('status')).toContainText('Gefragt');
	await expect(lina.getByTestId('playdate')).toContainText('gefragt');

	await mama.goto('/app/freunde');
	const date = mama.getByTestId('playdate').filter({ hasText: 'Lina: zu Ella' });
	await date.getByRole('button', { name: 'Ja' }).click();
	await expect(mama.getByRole('status')).toContainText('steht im Kalender');
	const events = await sql<{ title: string; member_ids: string[] }[]>`
		select title, member_ids from events where family_id = ${familyId} and title = 'Bei Ella'`;
	expect(events).toHaveLength(1);
	expect(events[0].member_ids).toEqual([ids.Lina]);
});

test('Nachricht von Lina an Ben – nur die beiden sehen sie', async () => {
	await lina.goto('/app/ich');
	const box = lina.getByTestId('kid-messages');
	await box.getByLabel('Nachricht').fill('Kommst du nachher Fußball spielen?');
	await box.getByRole('button', { name: 'Schicken' }).click();
	await expect(box.getByTestId('kid-message')).toContainText('An Ben');
	await noAxeViolations(lina);

	await ben.goto('/app/ich');
	await expect(ben.getByTestId('kid-message')).toContainText('Von Lina');
	await expect(ben.getByTestId('kid-message')).toContainText('Fußball');

	await mama.goto('/app/ich');
	await expect(mama.getByTestId('kid-messages')).toHaveCount(0);
});

test('Abstimmung: Linas Wahl sieht nur Lina, Mama sieht eine Kinderstimme', async () => {
	const [poll] = await sql<{ id: string }[]>`
		insert into polls (family_id, question, options, created_by)
		values (${familyId}, 'Was essen wir Freitag?', ${['Pizza', 'Nudeln']}, ${ids['Mama Gross']})
		returning id`;
	await sql`insert into poll_votes (poll_id, member_id, choice) values (${poll.id}, ${ids.Lina}, 1)`;

	await mama.goto('/app/family');
	await expect(mama.getByTestId('kid-votes')).toHaveText('🧒 1');
	await expect(mama.getByText('1 von 3 abgestimmt')).toBeVisible();

	await lina.goto('/app/family');
	await expect(lina.getByTestId('kid-votes')).toHaveCount(0);
});

test('Belohnungen: nur für Ben, ab 12 und Privileg', async () => {
	await sql`update members set birthday = '2014-03-01' where id = ${ids.Lina}`;
	await sql`update members set birthday = '2019-03-01' where id = ${ids.Ben}`;
	await sql`insert into rewards (family_id, title, icon, cost, member_ids)
		values (${familyId}, 'Lego-Abend', '🧱', 20, ${[ids.Ben]})`;
	await sql`insert into rewards (family_id, title, icon, cost, min_age)
		values (${familyId}, 'Allein zum Bäcker', '🥐', 0, 12)`;

	await mama.goto('/app/chores/rewards');
	await expect(mama.getByText('nur Ben')).toBeVisible();
	await expect(mama.getByText('ab 12')).toBeVisible();
	await expect(mama.getByTestId('privilege')).toHaveCount(1);

	await lina.goto('/app/chores/rewards');
	await expect(lina.getByText('Allein zum Bäcker')).toBeVisible();
	await expect(lina.getByText('Lego-Abend')).toHaveCount(0);

	await ben.goto('/app/chores/rewards');
	await expect(ben.getByText('Lego-Abend')).toBeVisible();
	await expect(ben.getByText('Allein zum Bäcker')).toHaveCount(0);
});
