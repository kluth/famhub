import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily } from './helpers';

/**
 * Begleitung für jede Person (P16): Fahrer ohne Konto (Fahrgemeinschaft) stehen im Wochenplan
 * zur Auswahl, und für jede Person – auch Oma – lässt sich eine einzelne Fahrt eintragen.
 * Ohne Fahrer ist sie offen und die Eltern werden gefragt.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Fahrdienst',
	email: 'mama.fahrdienst@example.test',
	password: 'oma-muss-zum-arzt-7',
	family: 'Familie Fahrdienst'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);

let mama: Page;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await mama.goto('/app/members');
	const guests = mama.getByTestId('guests');
	await guests.getByLabel('Name des Gastes').fill('Oma Rita');
	await guests.getByLabel('Bis wann?').fill(berlinDay(30));
	await guests.getByRole('button', { name: 'Gast anlegen' }).click();
	await expect(guests.getByTestId('guest').filter({ hasText: 'Oma Rita' })).toBeVisible();
});

test.afterAll(async () => {
	await sql.end();
});

test('Fahrgemeinschaft ohne Konto im Wochenplan', async () => {
	await mama.goto('/app/escort');
	const drivers = mama.getByTestId('escort-drivers');
	await drivers
		.getByLabel('Fahrer ohne Konto (eine Zeile je Fahrer)')
		.fill('Familie Kaya\nfamilie kaya');
	await drivers.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('1 Fahrer ohne Konto gespeichert.')).toBeVisible();
	await expect(drivers.getByRole('textbox')).toHaveValue('Familie Kaya');

	const plan = mama.getByTestId('escort-plan-Lina');
	await plan.locator('summary').click();
	await plan
		.getByLabel('Montag: Bringen', { exact: true })
		.selectOption({ label: '🚗 Familie Kaya' });
	await plan.getByLabel('Montag: Bringen um').fill('07:40');
	await plan.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Wochenplan gespeichert.')).toBeVisible();
	const rows = await sql<{ escort_id: string | null; driver: string | null; time: string }[]>`
		select p.escort_id, p.driver, p.time from escort_plan p join members m on m.id = p.member_id
		where m.display_name = 'Lina' and p.weekday = 1 and p.kind = 'bring'`;
	expect(rows).toEqual([{ escort_id: null, driver: 'Familie Kaya', time: '07:40' }]);
	await expect(
		mama.getByTestId('escort-plan-Lina').getByLabel('Montag: Bringen', { exact: true })
	).toHaveValue('ext:Familie Kaya');
});

test('Oma zum Arzt: offen, dann übernimmt die Fahrgemeinschaft', async () => {
	const day = berlinDay(1);
	await mama.goto('/app/escort');
	const ride = mama.getByTestId('escort-ride');
	await ride.getByLabel('Wer wird gefahren?').selectOption({ label: 'Oma Rita' });
	await ride.getByLabel('Wohin?').fill('Arzt');
	await ride.getByLabel('Tag').fill(day);
	await ride.getByLabel('Uhrzeit').fill('10:00');
	await ride.getByRole('button', { name: 'Fahrt eintragen' }).click();
	await expect(
		mama.getByText('Fahrt eingetragen – die anderen Eltern sind gefragt.')
	).toBeVisible();

	const entry = mama
		.getByTestId('escort-entry')
		.filter({ has: mama.getByText('Oma Rita bringen', { exact: false }) });
	await expect(entry).toContainText('Oma Rita bringen · 10:00 · Arzt');
	await expect(entry.getByTestId('escort-who')).toHaveText('Niemand!');

	await entry.locator('summary').click();
	await entry.getByLabel('Jemand anderes').selectOption({ label: '🚗 Familie Kaya' });
	await entry.getByRole('button', { name: 'Eintragen' }).click();
	await expect(entry.getByTestId('escort-who')).toHaveText('🚗 Familie Kaya übernimmt');
	// Mama kann es trotzdem selbst übernehmen
	await expect(entry.getByRole('button', { name: '🙋 Ich übernehme' })).toBeVisible();

	const results = await new AxeBuilder({ page: mama }).analyze();
	expect(results.violations).toEqual([]);
});
