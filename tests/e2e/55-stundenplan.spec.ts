import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady } from './helpers';

/**
 * Stundenplan von Hand mit Hortzeiten, Untis-Wächter und Schuljahres-Assistent (P15) –
 * alles unter Mehr → Stundenplan.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa Ranzen',
	email: 'papa.ranzen@example.test',
	password: 'neues-schuljahr-mit-hort-5',
	family: 'Familie Ranzen'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset: number) =>
	new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});
const HOLIDAY = 'Sommerferien Test MV';

let papa: Page;
let familyId = '';
const ids: Record<string, string> = {};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Lina');
	await addChild(papa, 'Tom');
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${PAPA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	// Sommerferien beginnen in sechs Tagen und enden in zehn: das neue Schuljahr ist in Sicht
	await sql`update families set state = 'MV' where id = ${familyId}`;
	await sql`delete from school_holidays where state = 'MV'`;
	await sql`insert into school_holidays (state, name, start, "end")
		values ('MV', ${HOLIDAY}, ${berlinDay(6)}, ${berlinDay(10)})`;
});

test.afterAll(async () => {
	await sql`delete from school_holidays where name = ${HOLIDAY}`;
	await sql.end();
});

test('Plan von Hand: Stunde an allen Tagen und Hort zeigen sich in der Woche', async () => {
	await gotoReady(papa, '/app/school');
	const section = papa.locator('#von-hand');
	await section.getByLabel('Kind').selectOption({ label: 'Lina' });
	for (const d of ['Mo', 'Di', 'Mi', 'Do', 'Fr']) {
		await section.getByRole('group', { name: 'Schultage' }).getByText(d, { exact: true }).click();
	}
	await section.getByLabel('Beginn').fill('08:00');
	await section.getByLabel('Ende').fill('08:45');
	await section.getByLabel('Fach').fill('Mathe');
	await section.getByRole('button', { name: 'Eintragen' }).click();
	await expect(section.getByText('5 Tage eingetragen.')).toBeVisible();

	await section.getByText('Hort', { exact: true }).click();
	await section.getByRole('group', { name: 'Schultage' }).getByText('Mo', { exact: true }).click();
	await section.getByLabel('Beginn').fill('12:00');
	await section.getByLabel('Ende').fill('16:00');
	await section.getByRole('button', { name: 'Eintragen' }).click();
	await expect(section.getByText('Eingetragen.', { exact: true })).toBeVisible();

	const plan = section.getByRole('list', { name: 'Plan von Lina' });
	await expect(plan.getByRole('listitem')).toHaveCount(6);
	await expect(plan).toContainText('🏡 Hort');
	const week = papa.getByRole('region', { name: 'Woche' });
	await expect(week).toContainText('Lina');
	await expect(papa.getByTestId('care-times')).toHaveText('🏡 Hort: Mo 12:00–16:00');

	// Ende vor Beginn wird abgelehnt
	await section.getByText('Unterricht', { exact: true }).click();
	await section.getByRole('group', { name: 'Schultage' }).getByText('Di', { exact: true }).click();
	await section.getByLabel('Beginn').fill('10:00');
	await section.getByLabel('Ende').fill('09:00');
	await section.getByLabel('Fach').fill('Kunst');
	await section.getByRole('button', { name: 'Eintragen' }).click();
	await expect(papa.getByText('Bitte Beginn und Ende angeben (Ende nach Beginn).')).toBeVisible();

	await plan.getByRole('button', { name: 'Hort am Mo löschen' }).click();
	await expect(plan.getByRole('listitem')).toHaveCount(5);
	await expect(papa.getByTestId('care-times')).toHaveCount(0);

	const result = await new AxeBuilder({ page: papa }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
});

test('Untis-Wächter: zugeordnet, aber keine Stunden – Hinweis an die Eltern', async () => {
	const [account] = await sql<{ id: string }[]>`
		insert into untis_accounts (family_id, server, school, school_name, username, password)
		values (${familyId}, 'invalid.example', 'test', 'Teststadtschule', 'tom', 'x') returning id`;
	await sql`insert into untis_links (member_id, family_id, account_id, element_type, element_id, element_name)
		values (${ids.Tom}, ${familyId}, ${account.id}, 5, 42, 'Tom T.')`;
	await gotoReady(papa, '/app/school');
	await expect(papa.getByTestId('untis-empty')).toContainText('Für Tom liefert WebUntis');
});

test('Schuljahres-Assistent: Liste je Kind, Haken bleiben', async () => {
	await gotoReady(papa, '/app/school');
	const year = papa.getByTestId('school-year');
	await expect(year).toContainText('Erster Schultag');
	const item = year
		.getByRole('button', { name: /Schülerticket, Bücher und Material bestellt/ })
		.first();
	await expect(item).toHaveAttribute('aria-pressed', 'false');
	await item.click();
	await expect(item).toHaveAttribute('aria-pressed', 'true');
	await papa.reload();
	await expect(
		papa
			.getByTestId('school-year')
			.getByRole('button', { name: /Schülerticket, Bücher und Material bestellt/ })
			.first()
	).toHaveAttribute('aria-pressed', 'true');
	const [row] = await sql<{ n: number }[]>`select count(*)::int as n from school_year_checks
		where family_id = ${familyId} and item = 'ticket'`;
	expect(row.n).toBe(1);
});
