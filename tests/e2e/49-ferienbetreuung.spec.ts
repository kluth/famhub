import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady } from './helpers';

/**
 * Ferienbetreuung (P7): je Kind und Ferientag eintragen, wer aufpasst; Urlaub zählt als geregelt;
 * Oma bekommt einen Link ohne Konto und kreuzt an, was sie übernimmt.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Sandburg',
	email: 'mama.ferien@example.test',
	password: 'sonnencreme-und-eimer-7',
	family: 'Familie Sandburg'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let familyId = '';
const ids: Record<string, string> = {};
/** Ferien-Werktage, wie sie der Plan zeigt */
let days: string[] = [];

const berlinDay = (offset: number) =>
	new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});
const openCount = async () =>
	Number(((await mama.getByTestId('care-open').textContent()) ?? '').match(/\d+/)?.[0] ?? 0);
const cell = (day: string, child: string) =>
	mama
		.locator(`[data-testid="care-day"][data-day="${day}"]`)
		.getByTestId('care-cell')
		.nth(child === 'Ben' ? 0 : 1);

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	await addChild(mama, 'Mia');
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${MAMA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	// Ferien in drei Tagen, zwei Wochen lang (Bremen; die Daten kommen sonst aus dem Netz)
	await sql`update families set state = 'HB' where id = ${familyId}`;
	await sql`insert into school_holidays (state, name, start, "end")
		values ('HB', 'Testferien HB', ${berlinDay(3)}, ${berlinDay(16)}) on conflict do nothing`;
});

test.afterAll(async () => {
	await sql`delete from school_holidays where name = 'Testferien HB'`;
	await sql.end();
});

test('Plan: eintragen, „Andere“ mit Namen, Urlaub zählt als geregelt', async () => {
	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Ferienbetreuung/ }).click();
	await expect(mama).toHaveURL(/\/app\/care$/);
	const plan = mama.getByTestId('care-plan');
	await expect(plan.getByLabel('Ferien')).toContainText('Testferien HB');
	days = await mama
		.getByTestId('care-day')
		.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-day') ?? ''));
	expect(days.length).toBeGreaterThanOrEqual(7);
	const before = await openCount();
	expect(before).toBe(days.length * 2);

	// Mama nimmt Ben am ersten Tag
	await cell(days[0], 'Ben').getByRole('combobox').selectOption({ label: MAMA.name });
	await expect(plan.getByText('Eingetragen.')).toBeVisible();
	await expect(cell(days[0], 'Ben')).toHaveAttribute('data-status', 'set');
	await expect.poll(openCount).toBe(before - 1);

	// Mia geht zur Nachbarin
	await cell(days[0], 'Mia').getByRole('combobox').selectOption({ label: 'Andere' });
	await cell(days[0], 'Mia').getByLabel('Wer passt auf?').fill('Nachbarin Uschi');
	await cell(days[0], 'Mia').getByRole('button', { name: 'OK' }).click();
	await expect(cell(days[0], 'Mia')).toHaveAttribute('data-status', 'set');
	await expect(cell(days[0], 'Mia').getByRole('combobox')).toContainText('Nachbarin Uschi');
	await expect.poll(openCount).toBe(before - 2);

	// Ben ist am zweiten Tag im Urlaub (Abwesenheit) – kein Loch im Plan
	await sql`insert into absences (family_id, member_id, from_day, to_day, reason)
		values (${familyId}, ${ids.Ben}, ${days[1]}, ${days[1]}, 'vacation')`;
	await mama.reload();
	await expect(cell(days[1], 'Ben')).toHaveAttribute('data-status', 'away');
	await expect(cell(days[1], 'Ben')).toContainText('Urlaub');
	await expect.poll(openCount).toBe(before - 3);
	await axe(mama);

	// Wieder offen machen geht auch
	await cell(days[0], 'Ben').getByRole('combobox').selectOption({ label: '– offen –' });
	await expect(cell(days[0], 'Ben')).toHaveAttribute('data-status', 'open');
	await cell(days[0], 'Ben').getByRole('combobox').selectOption({ label: MAMA.name });
	await expect(cell(days[0], 'Ben')).toHaveAttribute('data-status', 'set');
});

test('Oma fragen: Link ohne Konto, Häkchen landen im Plan', async ({ browser }) => {
	await gotoReady(mama, '/app/care');
	const ask = mama.getByTestId('care-ask');
	await ask.getByLabel('An wen?').fill('Oma Gerda');
	await ask.getByRole('button', { name: 'Link erstellen' }).click();
	const link = await ask.getByTestId('care-link').inputValue();
	expect(link).toMatch(/\/betreuung\/[A-Za-z0-9_-]{20,}$/);
	await expect(ask.getByTestId('care-request')).toContainText('Oma Gerda');

	// Oma öffnet den Link in einem fremden Browser
	const ctx = await browser.newContext();
	const oma = await ctx.newPage();
	const res = await oma.goto(link);
	expect(res?.headers()['cache-control']).toContain('no-store');
	await expect(oma.getByRole('heading', { name: 'Hallo Oma Gerda!' })).toBeVisible();
	// Schon Geregeltes sieht sie nicht
	await expect(oma.getByTestId('care-open-day')).toHaveCount(days.length - 1);
	await axe(oma);
	const third = oma.getByTestId('care-open-day').nth(1);
	await third.getByLabel('Ben').check();
	await third.getByLabel('Mia').check();
	await oma.getByRole('button', { name: 'Ich übernehme' }).click();
	await expect(oma.getByText('Danke! Ist eingetragen.')).toBeVisible();
	await expect(oma.getByTestId('care-mine')).toContainText('Du übernimmst:');
	await expect(oma.getByTestId('care-open-day')).toHaveCount(days.length - 2);

	// Bei den Eltern steht Oma im Plan, und sie haben eine Mitteilung
	await mama.reload();
	await expect(cell(days[2], 'Ben').getByRole('combobox')).toContainText('Oma Gerda');
	await expect(cell(days[2], 'Mia')).toHaveAttribute('data-status', 'set');

	// Gelöschter Link führt ins Leere
	await mama.getByTestId('care-request').getByRole('button', { name: 'Link löschen' }).click();
	await expect(mama.getByTestId('care-request')).toHaveCount(0);
	const gone = await oma.goto(link);
	expect(gone?.status()).toBe(404);
	await ctx.close();
});
