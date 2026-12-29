import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET } from './helpers';

/**
 * Gesundheit im Jahreslauf (P20a): Hausapotheke mit Ablauf und Nachkaufen, Behandlungsplan mit
 * Tagesmuster (Läuse Tag 1 und 9) und „Darf Ben wieder in die Schule?“ aus dem Fieberprotokoll.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Apo',
	email: 'mama.apo@example.test',
	password: 'hausapotheke-76',
	family: 'Familie Apotheke'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

const say = async (text: string) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(r.status()).toBe(200);
	return ((await r.json()) as { say: string }).say;
};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Hausapotheke: eintragen, Ablauf sehen, nachkaufen, am Tablet fragen', async () => {
	await mama.goto('/app/health');
	await mama.getByRole('link', { name: /Hausapotheke/ }).click();
	await expect(mama.getByRole('heading', { name: 'Hausapotheke', level: 1 })).toBeVisible();
	await mama.getByLabel('Was').fill('Fiebersaft');
	await mama.getByLabel('Menge (optional)').fill('1 Flasche');
	await mama.getByLabel('Haltbar bis').fill('2030-06-30');
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByText('In die Hausapotheke eingetragen.')).toBeVisible();
	await mama.getByText('+ Eintragen').click();
	await mama.getByLabel('Was').fill('Nasenspray');
	await mama.getByLabel('Haltbar bis').fill('2020-01-31');
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	const items = mama.getByTestId('cabinet-item');
	await expect(items).toHaveCount(2);
	// Abgelaufenes zuerst
	await expect(items.first()).toContainText('Nasenspray');
	await expect(items.first()).toContainText('abgelaufen – entsorgen');
	await expect(items.nth(1)).toContainText('haltbar bis 30.06.2030');
	await axe(mama);

	await items.first().getByRole('button', { name: '🛒 Nachkaufen' }).click();
	await expect(mama.getByText(/Steht jetzt auf der Liste „Drogerie“/)).toBeVisible();
	const [item] = await sql<{ name: string }[]>`
		select i.name from shopping_items i join shopping_lists l on l.id = i.list_id
		where l.family_id = ${familyId} and l.name = 'Drogerie'`;
	expect(item.name).toBe('Nasenspray');

	await items.nth(1).getByRole('button', { name: 'Fast leer' }).click();
	await expect(items.filter({ hasText: 'Fiebersaft' })).toContainText('fast leer');

	expect(await say('Haben wir noch Fiebersaft?')).toBe('Fiebersaft ist fast leer.');
	expect(await say('Ist noch Nasenspray da?')).toBe(
		'Nasenspray ist abgelaufen – bitte entsorgen und neu kaufen.'
	);
	expect(await say('Haben wir noch Fieberzäpfchen?')).toBe(
		'Fieberzäpfchen steht nicht in der Hausapotheke.'
	);
});

test('Behandlungsplan: Läuse-Vorlage gilt an Tag 1 und 9', async () => {
	await mama.goto('/app/health');
	// Ohne Medikamente ist das Formular schon offen
	await mama.getByRole('button', { name: '🪮 Läuse' }).click();
	await expect(mama.getByLabel('Medikament', { exact: true })).toHaveValue('Läusemittel');
	await expect(mama.getByLabel('Nur an diesen Tagen (optional)')).toHaveValue('1, 9');
	await mama.getByLabel('Für wen?').last().selectOption({ label: 'Ben' });
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	const med = mama.getByTestId('medication').filter({ hasText: 'Läusemittel' });
	await expect(med.getByTestId('med-pattern')).toContainText('Behandlungstage 1, 9');
	const [row] = await sql<{ days: number[]; start_on: string; end_on: string }[]>`
		select days, start_on, end_on from medications where family_id = ${familyId}`;
	expect(row.days).toEqual([1, 9]);
	const end = new Date(`${row.start_on}T12:00:00Z`);
	end.setUTCDate(end.getUTCDate() + 8);
	expect(row.end_on).toBe(end.toISOString().slice(0, 10));
});

test('„Darf Ben wieder in die Schule?“ aus dem Fieberprotokoll', async () => {
	await sql`insert into symptom_notes (family_id, member_id, at, temperature)
		values (${familyId}, ${ids.Ben}, now() - interval '3 hours', 389)`;
	await mama.goto('/app/health/hausapotheke');
	const ben = mama.getByTestId('back-Ben');
	await expect(ben).toContainText('Noch nicht');
	await expect(ben).toContainText('24 Stunden ohne Fieber');
	expect(await say('Darf Ben wieder in die Schule?')).toMatch(
		/^Noch nicht: 24 Stunden ohne Fieber\. Frühestens (morgen|heute) um \d\d:\d\d Uhr\.$/
	);

	// Die Kita verlangt nur 2 Stunden: dann geht es schon
	await mama.getByText('Regeln eurer Schule oder Kita').click();
	await mama.getByLabel('Stunden fieberfrei').fill('2');
	await mama.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Regeln gespeichert.')).toBeVisible();
	await expect(ben).toContainText('Ja');
	expect(await say('Darf Ben wieder in die Kita?')).toBe(
		'Ja, Ben darf wieder hin. 2 Stunden ohne Fieber – geschafft.'
	);
	await axe(mama);
});
