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
		join families f on f.id = m.family_id
		where f.name = 'Familie Fahrdienst' and m.display_name = 'Lina'
		and p.weekday = 1 and p.kind = 'bring'`;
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

test('Fahrgemeinschaft im Wechsel: jede zweite Woche fährt Familie Kaya', async () => {
	await mama.goto('/app/escort');
	await expect(mama.getByTestId('week-letter')).toHaveText(/^[AB]-Woche$/);
	const plan = mama.getByTestId('escort-plan-Lina');
	await plan.locator('summary').click();
	await plan
		.getByLabel('Dienstag: Abholen', { exact: true })
		.selectOption({ label: 'Mama Fahrdienst' });
	await plan
		.getByLabel('Dienstag: Abholen in B-Wochen')
		.selectOption({ label: 'B-Wochen: 🚗 Familie Kaya' });
	await plan.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Wochenplan gespeichert.')).toBeVisible();
	const rows = await sql<{ escort_id: string | null; alt_driver: string | null }[]>`
		select p.escort_id, p.alt_driver from escort_plan p join members m on m.id = p.member_id
		join families f on f.id = m.family_id
		where f.name = 'Familie Fahrdienst' and m.display_name = 'Lina'
		and p.weekday = 2 and p.kind = 'pick'`;
	expect(rows).toHaveLength(1);
	expect(rows[0].escort_id).not.toBeNull();
	expect(rows[0].alt_driver).toBe('Familie Kaya');
	await expect(
		mama.getByTestId('escort-plan-Lina').getByLabel('Dienstag: Abholen in B-Wochen')
	).toHaveValue('ext:Familie Kaya');
});

test('Wieder zu Hause: Mama meldet, dass Oma zurück ist', async () => {
	const today = berlinDay(0);
	const [oma] = await sql<{ id: string; family_id: string }[]>`
		select id, family_id from members where display_name = 'Oma Rita'`;
	const [me] = await sql<{ id: string }[]>`
		select id from members where display_name = ${MAMA.name}`;
	await sql`insert into escort_changes (member_id, family_id, day, kind, status, escort_id, time, note)
		values (${oma.id}, ${oma.family_id}, ${today}, 'pick', 'taken', ${me.id}, '11:30', 'Physio')
		on conflict (member_id, day, kind) do update set status = 'taken', escort_id = ${me.id}`;
	await mama.goto('/app/escort');
	const entry = mama
		.getByTestId('escort-entry')
		.filter({ has: mama.getByText('Oma Rita abholen', { exact: false }) })
		.first();
	await entry.getByRole('button', { name: '🏠 Wieder zu Hause' }).click();
	await expect(entry.getByText(/✓ Wieder zu Hause · \d\d:\d\d/)).toBeVisible();
	const log = await sql`select key from notice_log
		where family_id = ${oma.family_id} and key = ${`home:${oma.id}:${today}:pick`}`;
	expect(log).toHaveLength(1);
	const results = await new AxeBuilder({ page: mama }).analyze();
	expect(results.violations).toEqual([]);
});
