import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/** P11 Fest-Planer: Fest anlegen, Gäste, Zusage-Link ohne Konto, Überblick, Sprache, Aufräumen */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.fest@example.test',
	password: 'fest-planer-87',
	family: 'Familie Luftballon'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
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

let mama: Page;
let tablet: Page;
let partyUrl = '';
let day = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Fest anlegen, Gäste einladen, Zusage per Link', async ({ browser }) => {
	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Feste/ }).click();
	await expect(mama).toHaveURL(/\/app\/feste$/);
	await mama.getByLabel('Titel').fill('Bens Geburtstag');
	await mama.getByLabel('Datum').fill(day);
	await mama.getByLabel('Von').fill('15:00');
	await mama.getByLabel('Bis').fill('18:00');
	await mama.getByLabel('Für').selectOption({ label: 'Ben' });
	await mama.getByRole('button', { name: 'Fest anlegen' }).click();
	await expect(mama.getByRole('heading', { name: '🎉 Bens Geburtstag' })).toBeVisible();
	partyUrl = mama.url();

	await mama.getByLabel('Gäste hinzufügen (Komma oder je Zeile)').fill('Emma, Paul\nLea');
	await mama.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByText('3 Gäste eingetragen.')).toBeVisible();

	// Ablauf und Mitgebsel
	await mama.getByText('Bearbeiten').click();
	await mama.getByRole('textbox', { name: /^Ablauf / }).fill('16:30 Kuchen\n15:00 Ankommen');
	await mama.getByLabel('Mitgebsel').fill('Tütchen mit Seifenblasen');
	await mama.getByRole('button', { name: 'Speichern' }).last().click();
	await expect(mama.getByTestId('party-steps')).toHaveText(/15:00 Ankommen\s*16:30 Kuchen/);

	// Emmas Eltern sagen über den Link zu – ohne Konto
	const emma = mama.getByTestId('guest-Emma');
	await emma.locator('summary').click();
	const link = await emma.getByTestId('guest-link').inputValue();
	const parent = await newPage(browser);
	await gotoReady(parent, link);
	await expect(parent.getByRole('heading', { name: '🎉 Bens Geburtstag' })).toBeVisible();
	await expect(parent.getByTestId('invite-when')).toContainText('15:00–18:00 Uhr');
	await axe(parent);
	await parent.getByLabel('Ja', { exact: true }).check();
	await parent.getByLabel(/Allergien/).fill('Nüsse');
	await parent.getByLabel('Wer holt ab?').fill('Papa von Emma');
	await parent.getByLabel('Um wie viel Uhr?').fill('18:00');
	await parent.getByRole('button', { name: 'Antwort senden' }).click();
	await expect(parent.getByText('Danke! Die Antwort ist angekommen.')).toBeVisible();
	await parent.close();

	// Paul sagt ab (Mama trägt es ein), Lea sagt zu ohne Abholer
	const paul = mama.getByTestId('guest-Paul');
	await paul.locator('summary').click();
	await paul.getByRole('combobox', { name: 'Zusage' }).selectOption('no');
	await paul.getByRole('button', { name: 'Speichern' }).click();
	await expect(paul.getByTestId('guest-status')).toHaveText('❌ kommt nicht');
	const lea = mama.getByTestId('guest-Lea');
	await lea.locator('summary').click();
	await lea.getByRole('combobox', { name: 'Zusage' }).selectOption('yes');
	await lea.getByRole('button', { name: 'Speichern' }).click();

	await gotoReady(mama, partyUrl);
	await expect(mama.getByTestId('party-yes')).toHaveText('✅ Kommen: Emma, Lea');
	await axe(mama);
	await expect(mama.getByTestId('party-allergies')).toHaveText('⚠️ Allergien: Nüsse (Emma)');
	await expect(mama.getByTestId('party-nopickup')).toHaveText('🚗 Noch ohne Abholer: Lea');
	await expect(mama.getByTestId('party-favors')).toHaveText(
		'🎁 Mitgebsel: 3× Tütchen mit Seifenblasen'
	);
});

test('Sprache, Einkaufsliste und Gastdaten löschen', async () => {
	const r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Wer kommt zum Geburtstag?' }
	});
	const say = ((await r.json()) as { say: string }).say;
	expect(say).toContain('Es kommen Emma und Lea. Abgesagt: Paul. Achtung: Nüsse (Emma).');

	await mama.getByTestId('party-list').click();
	await expect(mama).toHaveURL(/\/app\/shopping\//);
	await expect(mama.getByText('Tütchen mit Seifenblasen')).toBeVisible();

	await gotoReady(mama, partyUrl);
	await mama.getByRole('button', { name: 'Gastdaten jetzt löschen' }).click();
	await expect(mama.getByTestId('party-cleaned')).toHaveText(/2 Kinder waren da/);
	const [{ n }] = await sql<{ n: number }[]>`
		select count(*)::int as n from party_guests g join parties p on p.id = g.party_id
		where p.title = 'Bens Geburtstag'`;
	expect(n).toBe(0);
});
