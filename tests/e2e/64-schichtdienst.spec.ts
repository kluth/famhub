import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import {
	MOCK_URL,
	TABLET,
	createFamily,
	focusItem,
	gotoReady,
	newPage,
	pairTablet,
	gotoOpen
} from './helpers';

/**
 * Schichtdienst (P16): rollierendes Muster je Person. Bringen/Abholen in der Schicht wird als
 * Konflikt mit Vorschlag gezeigt; nach dem Nachtdienst hält das Tablet still.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Dienst',
	email: 'mama.dienst@example.test',
	password: 'papa-hat-nachtdienst-9',
	family: 'Familie Dienst'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
/** Berliner Uhrzeit vor `hours` Stunden („HH:MM“) */
const berlinTime = (hoursAgo: number) =>
	new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(Date.now() - hoursAgo * 3_600_000));

let mama: Page;
let familyId: string;
let papaId: string;
let mamaId: string;
let omaId: string;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	const [row] = await sql<{ family_id: string; id: string }[]>`
		select m.family_id, m.id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family} and m.role = 'parent'`;
	familyId = row.family_id;
	mamaId = row.id;
	const [papa] = await sql<{ id: string }[]>`
		insert into members (family_id, role, display_name, avatar, color)
		values (${familyId}, 'parent', 'Papa Dienst', '🧔', '#3b82f6') returning id`;
	papaId = papa.id;
	const [oma] = await sql<{ id: string }[]>`
		insert into members (family_id, role, display_name, avatar, color, guest_until)
		values (${familyId}, 'guest', 'Oma Dienst', '👵', '#a855f7', now() + interval '30 days') returning id`;
	omaId = oma.id;
	// Papa fährt Oma morgen um 10 zum Arzt
	await sql`insert into escort_changes (member_id, family_id, day, kind, status, escort_id, time, note)
		values (${omaId}, ${familyId}, ${berlinDay(1)}, 'bring', 'taken', ${papaId}, '10:00', 'Arzt')`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Tagdienst kollidiert mit der Arztfahrt – Mama übernimmt mit einem Tipp', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /^Schichtdienst/ }).click();
	await expect(mama).toHaveURL(/\/app\/schicht$/);

	const papa = mama.getByTestId('shift-plan-Papa Dienst');
	await papa.getByText('Schichtmuster eintragen').click();
	await papa.getByLabel('Muster', { exact: true }).fill('Urlaub');
	await papa.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText(/Bitte das Muster mit F \(früh\)/)).toBeVisible();

	await papa.getByLabel('Muster', { exact: true }).fill('t t t t t - -');
	await papa.getByLabel('Erster Tag des Musters').fill(berlinDay(1));
	await papa.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Schichtmuster TTTTT-- gespeichert.')).toBeVisible();
	await expect(papa.getByTestId('shift-day').nth(1)).toContainText('T');

	const conflict = mama.getByTestId('shift-conflict');
	await expect(conflict).toHaveCount(1);
	await expect(conflict).toContainText('Oma Dienst bringen · 10:00');
	await expect(conflict).toContainText('Papa Dienst hat Tagdienst');

	const results = await new AxeBuilder({ page: mama }).analyze();
	expect(results.violations).toEqual([]);

	await conflict.getByRole('button', { name: 'Mama Dienst übernimmt' }).click();
	await expect(mama.getByTestId('shift-conflict')).toHaveCount(0);
	const [change] = await sql<{ escort_id: string }[]>`
		select escort_id from escort_changes where member_id = ${omaId} and day = ${berlinDay(1)}`;
	expect(change.escort_id).toBe(mamaId);
});

test('Nach dem Nachtdienst: Tablet zeigt „schläft bis …“', async ({ browser }) => {
	// Nachtdienst, der vor einer Stunde endete – gerade Tagschlaf (7 Stunden)
	const from = berlinTime(10);
	const to = berlinTime(1);
	const until = berlinTime(-6);
	await mama.goto('/app/schicht');
	const papa = mama.getByTestId('shift-plan-Papa Dienst');
	// Bis die Seite im Browser läuft, kann das Aufklappen wieder zugehen: wiederholen
	const anchor = papa.getByLabel('Erster Tag des Musters');
	await expect(async () => {
		if (!(await anchor.isVisible())) await papa.getByText('Muster ändern').click();
		await expect(anchor).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 15_000 });
	await papa.getByLabel('Muster', { exact: true }).fill('N');
	await papa.getByLabel('Erster Tag des Musters').fill(berlinDay(-1));
	await papa.getByLabel('Nachtdienst von').fill(from);
	await papa.getByLabel('Nachtdienst bis').fill(to);
	await papa.getByLabel('Tagschlaf nach dem Nachtdienst (Stunden)').fill('7');
	await papa.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Schichtmuster N gespeichert.')).toBeVisible();

	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await gotoReady(tablet, '/kiosk');
	const card = focusItem(tablet, 'sleep');
	await expect(card).toContainText(`Papa Dienst schläft bis ${until} – bitte leise`);
	await expect(card).toContainText('Das Tablet antwortet nur auf dem Bildschirm.');
});

test('Dienstplan-Foto: Claude liest, FamHub schlägt das Muster vor', async () => {
	await mama.request.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	const codes = 'FFSSNN--FFSSNN--';
	await mama.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			readable: true,
			days: [...codes].map((code, i) => ({ date: berlinDay(i + 3), code })),
			times: [{ code: 'F', from: '05:45', to: '13:45' }]
		}
	});
	await mama.goto('/app/schicht');
	const own = mama.getByTestId('shift-plan-Mama Dienst');
	await own.getByText('Schichtmuster eintragen').click();
	await own
		.getByLabel('Foto oder PDF vom Dienstplan')
		.setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await own.getByRole('button', { name: 'Muster vorschlagen' }).click();
	await expect(own.getByTestId('shift-suggest')).toContainText(
		'16 Tage gelesen – das Muster FFSSNN-- wiederholt sich.'
	);
	await expect(own.getByLabel('Muster', { exact: true })).toHaveValue('FFSSNN--');
	await expect(own.getByLabel('Erster Tag des Musters')).toHaveValue(berlinDay(3));
	await expect(own.getByLabel('Frühdienst von')).toHaveValue('05:45');

	const res = await mama.request.get(`${MOCK_URL}/mock/anthropic`);
	const { asked } = (await res.json()) as { asked: { prompt: string; format: string }[] };
	expect(asked.at(-1)?.prompt).toContain('Schichten von Mama Dienst');
	expect(asked.at(-1)?.format).toBe('json_schema');

	await own.getByRole('button', { name: 'Speichern' }).click();
	await expect(own.getByText('Schichtmuster FFSSNN-- gespeichert.')).toBeVisible();
	const [row] = await sql<{ pattern: string; times: Record<string, { from: string }> }[]>`
		select pattern, times from shift_plans where member_id = ${mamaId}`;
	expect(row.pattern).toBe('FFSSNN--');
	expect(row.times.F.from).toBe('05:45');
});
