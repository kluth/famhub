import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { createFamily, gotoReady } from './helpers';

/**
 * Aufgaben mit Rhythmus (P15): alle N Tage, monatlich, Saison, „bis“, bei Regen aussetzen,
 * Projekte mit Fortschritt und „zuletzt erledigt“ – alles in der Weboberfläche.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Rhythmus',
	email: 'mama.rhythmus@example.test',
	password: 'alle-vierzehn-tage-filter-6',
	family: 'Familie Rhythmus'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
const TODAY = berlinDay();
const MONTH = Number(TODAY.slice(5, 7));
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

let mama: Page;
let familyId = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	const [row] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = row.id;
	// Ein Ort fürs Wetter: laut Ersatz-Wetterdienst regnet es heute
	await sql`update families set location_name = 'Regenstadt', latitude = 50.1, longitude = 8.6
		where id = ${familyId}`;
});

test.afterAll(async () => {
	await sql.end();
});

async function newChore(title: string, fill: (form: ReturnType<Page['locator']>) => Promise<void>) {
	await gotoReady(mama, '/app/chores');
	await mama.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = mama.locator('form[action="?/create"]');
	await form.getByLabel('Aufgabe', { exact: true }).fill(title);
	await form.getByText('Wer zuerst kommt').click();
	await fill(form);
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(mama.getByRole('button', { name: 'Neue Aufgabe' })).toBeVisible();
}

const row = (title: string) => mama.getByRole('listitem').filter({ hasText: title }).last();

test('Alle 14 Tage ab heute, nur in diesem Monat, bis in 10 Tagen', async () => {
	await newChore('Filter wechseln', async (form) => {
		await form.getByText('Alle N Tage').click();
		await form.getByLabel('Alle … Tage').fill('14');
		await form.getByLabel('Erstes Mal am').fill(TODAY);
		await form.getByText('Saison, Zeitraum, Wetter, Projekt').click();
		await form.getByText(MONTHS[MONTH - 1], { exact: true }).click();
		await form.getByLabel(/^Bis/).fill(berlinDay(10));
	});
	const until = berlinDay(10);
	await expect(row('Filter wechseln')).toContainText(
		`Alle 14 Tage · nur ${MONTHS[MONTH - 1]} · bis ${Number(until.slice(8))}.${Number(until.slice(5, 7))}.`
	);
	await expect(mama.getByTestId('today-Filter wechseln')).toBeVisible();
	const result = await new AxeBuilder({ page: mama }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
});

test('Monatlich ab morgen ist heute noch nicht dran; Startdatum ist Pflicht', async () => {
	await newChore('Rauchmelder testen', async (form) => {
		await form.getByText('Monatlich').click();
		await form.getByLabel('Ab (Tag im Monat)').fill(berlinDay(1));
	});
	await expect(row('Rauchmelder testen')).toContainText('Monatlich ab dem');
	await expect(mama.getByTestId('today-Rauchmelder testen')).toHaveCount(0);

	await mama.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = mama.locator('form[action="?/create"]');
	await form.getByLabel('Aufgabe', { exact: true }).fill('Ohne Start');
	await form.getByText('Wer zuerst kommt').click();
	await form.getByText('Jährlich').click();
	await form.getByLabel('Jedes Jahr ab').evaluate((el) => {
		(el as HTMLInputElement).required = false;
		(el as HTMLInputElement).value = '';
	});
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(mama.getByText('Ab wann? Bitte einen Starttag wählen.')).toBeVisible();
	await mama.getByRole('button', { name: 'Abbrechen' }).click();
});

test('Bei Regen aussetzen: heute regnet es, also nicht dran', async () => {
	await newChore('Blumen gießen', async (form) => {
		await form.getByText('Saison, Zeitraum, Wetter, Projekt').click();
		await form.getByText('Nicht bei Regen oder Sturm').click();
	});
	await expect(row('Blumen gießen')).toContainText('Täglich · nicht bei Regen');
	await expect(mama.getByTestId('today-Blumen gießen')).toHaveCount(0);
});

test('Projekt mit Fortschritt und „zuletzt erledigt“', async () => {
	for (const title of ['Fenster putzen', 'Keller aufräumen']) {
		await newChore(title, async (form) => {
			await form.getByText('Einmalig').click();
			await form.getByText('Saison, Zeitraum, Wetter, Projekt').click();
			await form.getByLabel(/^Projekt/).fill('Frühjahrsputz');
		});
	}
	const projects = mama.getByTestId('chore-projects');
	await expect(projects).toContainText('📁 Frühjahrsputz');
	await expect(projects).toContainText('0 von 2');

	const [chore] = await sql<{ id: string }[]>`select id from chores
		where family_id = ${familyId} and title = 'Fenster putzen'`;
	const [m] = await sql<{ id: string }[]>`select id from members where family_id = ${familyId}`;
	await sql`insert into chore_completions (family_id, chore_id, period_key, slot, member_id, done_on, points)
		values (${familyId}, ${chore.id}, 'once', 'all', ${m.id}, ${TODAY}, 0)`;
	await mama.reload();
	await expect(mama.getByTestId('chore-projects')).toContainText('1 von 2');
	await expect(row('Fenster putzen').getByTestId('chore-meta')).toContainText(
		`📁 Frühjahrsputz · Zuletzt erledigt: ${Number(TODAY.slice(8))}.${Number(TODAY.slice(5, 7))}.${TODAY.slice(0, 4)}`
	);
});
