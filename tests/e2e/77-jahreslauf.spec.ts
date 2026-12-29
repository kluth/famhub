import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET } from './helpers';

/**
 * Gesundheit im Jahreslauf (P20b): Vorsorge für alle, Zeckenstich-Nachschau, Pollen- und
 * Hitzetag-Schritte, Heuschnupfen-Tagebuch, Gesundheitsbogen und diskrete Medikamente am Tablet.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Jahr',
	email: 'mama.jahr@example.test',
	password: 'jahreslauf-77',
	family: 'Familie Jahreslauf'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};
const day = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Vorsorge für alle: Zahnarzt eintragen, Grippe, Zeckenstich nachsehen', async () => {
	await mama.goto('/app/health');
	await mama.getByRole('link', { name: /Vorsorge & Jahreslauf/ }).click();
	await expect(
		mama.getByRole('heading', { name: 'Vorsorge & Jahreslauf', level: 1 })
	).toBeVisible();
	await axe(mama);

	const me = mama.getByTestId(`routine-${MAMA.name}`);
	const dentist = me.getByTestId('routine-zahn');
	await expect(dentist).toContainText('noch nicht eingetragen');
	await dentist.getByLabel(`Zahnarzt-Kontrolle bei ${MAMA.name} war am`).fill('2025-01-15');
	await dentist.getByRole('button', { name: 'Erledigt' }).click();
	await expect(dentist).toContainText('zuletzt 15.01.2025');
	await expect(dentist).toContainText('wieder dran');

	// Grippe: jeden Herbst erinnern, heute geimpft
	const flu = me.getByTestId('flu');
	await flu.getByLabel('Jeden Herbst erinnern').check();
	await expect
		.poll(
			async () =>
				(
					await sql<
						{ on: boolean }[]
					>`select flu_opt_in as on from members where id = ${ids[MAMA.name]}`
				)[0].on
		)
		.toBe(true);
	await flu.getByRole('button', { name: 'Heute geimpft' }).click();
	await expect(flu).toContainText(`zuletzt ${day().split('-').reverse().join('.')}`);

	// Zeckenstich heute: Nachschau-Tage stehen da
	await mama.getByLabel('Wer?').selectOption({ label: 'Ben' });
	await mama.getByLabel('Stelle (optional)').fill('Kniekehle');
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByText(/Zeckenstich bei Ben eingetragen/)).toBeVisible();
	const bites = mama.getByTestId('tick-bite');
	await expect(bites).toHaveCount(1);
	await expect(bites.first()).toContainText('Kniekehle');
	await expect(bites.first()).toContainText('Nachsehen am');

	// Eine Woche später ist heute Nachschau
	await sql`update tick_bites set bitten_on = ${day(-7)} where family_id = ${familyId}`;
	await mama.reload();
	await expect(mama.getByTestId('tick-bite').first()).toContainText('Heute nachsehen!');
	await mama.getByRole('button', { name: 'Alles gut – abschließen' }).click();
	await expect(mama.getByTestId('tick-bite')).toHaveCount(0);
});

test('Pollen- und Hitzetag-Schritte, Heuschnupfen-Tagebuch, Gesundheitsbogen', async () => {
	await mama.goto('/app/health/vorsorge');
	await mama
		.getByLabel('Pollentag (eine Zeile je Schritt)')
		.fill('Fenster zu\nAbends Haare waschen');
	await mama.getByRole('button', { name: 'Schritte speichern' }).click();
	await expect(mama.getByTestId('steps').getByText('Gespeichert.')).toBeVisible();
	const [fam] = await sql`select pollen_steps, heat_steps from families where id = ${familyId}`;
	expect(fam.pollen_steps).toEqual(['Fenster zu', 'Abends Haare waschen']);
	expect(fam.heat_steps).toEqual([]);

	// Heuschnupfen-Tagebuch für alle mit Pollenallergie
	await sql`update members set pollen_allergies = '{Birke}', health_notes = 'Nuss-Allergie'
		where id = ${ids.Ben}`;
	await mama.goto('/app/health');
	const diary = mama.getByTestId('hayfever-Ben');
	await diary.getByRole('button', { name: 'mittel' }).click();
	await expect(diary).toContainText('😐');

	// Gesundheitsbogen aus vorhandenen Daten
	await mama.goto('/app/health/vorsorge');
	await mama.getByRole('link', { name: 'Bogen für Ben' }).click();
	const sheet = mama.getByTestId('sheet');
	await expect(sheet).toHaveValue(/Gesundheitsbogen Ben/);
	await expect(sheet).toHaveValue(/Allergien: Birkenpollen/);
	await expect(sheet).toHaveValue(/Hinweise: Nuss-Allergie/);
	await axe(mama);
});

test('Diskret: am Tablet nur 🩺 und Uhrzeit, in der App mit Namen', async () => {
	await sql`insert into medications (family_id, member_id, name, dose, times, start_on, discreet)
		values (${familyId}, ${ids[MAMA.name]}, 'Geheimtablette', '50 mg', '{23:59}', ${day()}, true)`;
	await sql`update families set babysitter_until = now() + interval '2 hours' where id = ${familyId}`;
	await tablet.goto('/kiosk/health');
	const meds = tablet.getByRole('region', { name: /Medizin heute/ });
	await expect(meds).toContainText('🩺');
	await expect(meds).toContainText('23:59');
	await expect(tablet.locator('body')).not.toContainText('Geheimtablette');
	await expect(tablet.locator('body')).not.toContainText('50 mg');

	await mama.goto('/app/health');
	await expect(mama.getByText('Geheimtablette').first()).toBeVisible();
	await expect(mama.getByText('🔒 Am Tablet diskret')).toBeVisible();
});
