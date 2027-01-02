import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/** Aufgaben-Vorlagen mit Auswahllisten: „{Raum} aufräumen“ – App und Sprache */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.vorlagen@example.test',
	password: 'vorlagen-120-aufraeumen',
	family: 'Familie Ordentlich'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Vorlagen pflegen, daraus Aufgaben anlegen, per Sprache', async ({ browser }) => {
	test.setTimeout(120_000);
	const papa = await createFamily(browser, PAPA);
	await sql`update families set voice_enabled = true, whisper_at_night = false
		where name = ${PAPA.family}`;
	await addChild(papa, 'Ben');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	const chores = async () =>
		(
			await sql<{ title: string; icon: string; points: number }[]>`
				select title, icon, points from chores where family_id = ${fam.id} order by title`
		).map((c) => `${c.icon} ${c.title} ${c.points}`);

	// Vorlagen & Listen: Start-Vorlagen sind da
	await gotoReady(papa, '/app/chores/vorlagen');
	const tpl = papa.getByTestId('templates-card');
	await expect(
		tpl.getByTestId('template-row').filter({ hasText: '{Raum} aufräumen' })
	).toBeVisible();
	const raum = papa.getByTestId('list-Raum');
	await expect(raum).toContainText('Küche');
	await raum.getByLabel('Neu in Raum').fill('Dachboden');
	await raum.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(raum.getByText('Dachboden steht jetzt in „Raum“.')).toBeVisible();
	await raum.getByRole('button', { name: 'Keller entfernen' }).click();
	await expect(raum.getByRole('button', { name: 'Keller entfernen' })).toHaveCount(0);

	// Neue Liste und Vorlage mit Platzhalter-Knopf
	await papa.getByLabel('Name (wird zum Platzhalter)').fill('Fenster');
	await papa.getByLabel('Einträge, mit Komma getrennt').fill('Küchenfenster, Terrassentür');
	await papa.getByRole('button', { name: 'Liste anlegen' }).click();
	await expect(papa.getByTestId('list-Fenster')).toContainText('Terrassentür');
	await tpl.getByLabel('Neue Vorlage').fill('{Zimmer} putzen');
	await tpl.getByRole('button', { name: 'Vorlage speichern' }).click();
	await expect(tpl.getByText(/Keine Auswahlliste „Zimmer“/)).toBeVisible();
	await tpl.getByLabel('Neue Vorlage').fill(' putzen');
	await tpl.getByLabel('Neue Vorlage').press('Home');
	await tpl.getByRole('button', { name: '{Fenster}' }).click();
	await expect(tpl.getByLabel('Neue Vorlage')).toHaveValue('{Fenster} putzen');
	await tpl.getByRole('button', { name: 'Vorlage speichern' }).click();
	await expect(tpl.getByText('Vorlage „{Fenster} putzen“ gespeichert.')).toBeVisible();
	await axe(papa);

	// Aufgabe aus Vorlage: zwei Räume einzeln
	await gotoReady(papa, '/app/chores');
	await papa.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = papa.locator('form[action="?/create"]');
	// Die einfachen Vorlagen sind nach acht eingeklappt
	await expect(form.getByRole('button', { name: 'Pünktlich ins Bett' })).toHaveCount(0);
	await form.getByRole('button', { name: /^Weitere Vorlagen \(\d+\)$/ }).click();
	await expect(form.getByRole('button', { name: 'Pünktlich ins Bett' })).toBeVisible();
	await form.getByRole('button', { name: 'Weniger Vorlagen' }).click();
	await form.getByRole('button', { name: '{Raum} aufräumen' }).click();
	const picker = form.getByTestId('template-picker');
	await expect(picker.getByTestId('template-preview')).toContainText('Bitte oben etwas auswählen');
	await picker.getByText('Bad', { exact: true }).click();
	await picker.getByText('Dachboden', { exact: true }).click();
	await expect(picker.getByTestId('template-preview')).toContainText(
		'Es werden 2 Aufgaben angelegt: Bad aufräumen · Dachboden aufräumen'
	);
	// Farbübergang der gerade gewählten Chips abwarten
	await papa.waitForTimeout(400);
	await axe(papa);
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(papa.getByText('2 Aufgaben angelegt.')).toBeVisible();
	expect(await chores()).toEqual(['🧸 Bad aufräumen 5', '🧸 Dachboden aufräumen 5']);

	// Zusammen als eine Aufgabe
	await papa.getByRole('button', { name: 'Neue Aufgabe' }).click();
	await form.getByRole('button', { name: '{Fenster} putzen' }).click();
	await picker.getByText('Küchenfenster', { exact: true }).click();
	await picker.getByText('Terrassentür', { exact: true }).click();
	await picker.getByLabel(/Als eine Aufgabe zusammen/).check();
	await expect(picker.getByTestId('template-preview')).toContainText(
		'Wird angelegt: Küchenfenster und Terrassentür putzen'
	);
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(papa.getByText('Aufgabe angelegt.')).toBeVisible();
	expect(await chores()).toContain('🛏️ Küchenfenster und Terrassentür putzen 5');

	// Sprache am Tablet
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	const [dad] = await sql<{ id: string }[]>`
		select id from members where family_id = ${fam.id} and display_name = 'Papa'`;
	await sql`update devices set active_member_id = ${dad.id}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${fam.id}`;
	const say = async (text: string) =>
		(
			(await (await tablet.request.post('/kiosk/voice', { data: { text } })).json()) as {
				say: string;
			}
		).say;
	expect(await say('Neue Aufgabe für Ben: Küche und Flur wischen')).toBe(
		'2 neue Aufgaben: Küche wischen, Flur wischen für Ben.'
	);
	expect(await chores()).toEqual(
		expect.arrayContaining(['🪣 Küche wischen 10', '🪣 Flur wischen 10'])
	);
	expect(await say('Neuer Raum: Balkon')).toBe('Balkon steht jetzt in der Liste „Raum“.');
	expect(await say('Welche Aufgaben-Vorlagen gibt es?')).toMatch(
		/^Vorlagen mit Auswahl: Raum aufräumen, Raum saugen, Raum wischen, Ding wegräumen, Fenster putzen\. Raum: Küche, Bad/
	);
});
