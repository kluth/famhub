import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/** Einzelideen: Meilensteine je Kind (AM-09), Verträge (AS-18), Listen per Link (AM-23) */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.meilensteine@example.test',
	password: 'erfolge-108-wand',
	family: 'Familie Erfolgswand'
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

test.afterAll(async () => {
	await sql.end();
});

test('Erfolge-Wand, Verträge und Liste per Link', async ({ browser }) => {
	test.setTimeout(150_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Leo');
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	const [{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${PAPA.family}`;
	await sql`update families set voice_enabled = true where id = ${familyId}`;

	// Meilensteine: Vorschlag übernehmen, auf die Wand, Monatsrückblick und per Sprache
	await gotoReady(papa, '/app/meilensteine');
	await expect(papa.getByRole('heading', { name: 'Erfolge-Wand von Leo' })).toBeVisible();
	await papa.getByLabel('Was ist geschafft?').fill('Seepferdchen geschafft');
	await papa.locator('label', { has: papa.getByRole('radio', { name: 'Bild 🏊' }) }).click();
	await expect(papa.getByRole('radio', { name: 'Bild 🏊' })).toBeChecked();
	await papa.getByTestId('milestone-add').click();
	await expect(papa.getByRole('status')).toHaveText('Auf die Wand geklebt! 🎉');
	await expect(papa.getByTestId('milestone')).toContainText('Seepferdchen geschafft');
	await expect(papa.getByTestId('milestone-review')).toContainText('Seepferdchen geschafft');
	await axe(papa);
	const res = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Was hat Leo diesen Monat geschafft?' }
	});
	expect(((await res.json()) as { say: string }).say).toContain('Leo im ');
	expect(((await res.json()) as { say: string }).say).toContain('Seepferdchen geschafft');

	// Verträge: Turnverein jährlich, Streaming monatlich – Summe und „Kündigen bis“ im Fristenwächter
	await gotoReady(papa, '/app/vertraege');
	const add = papa.getByTestId('contract-new');
	await add.getByLabel('Name', { exact: true }).fill('Turnverein');
	await add.getByLabel('Art', { exact: true }).selectOption({ label: '⚽ Verein' });
	await add.getByLabel('Beitrag (€)').fill('120');
	await add.getByLabel('Abbuchung').selectOption({ label: 'jährlich' });
	await papa.getByTestId('contract-add').click();
	await expect(papa.getByRole('status')).toHaveText('Vertrag eingetragen.');
	await add.getByLabel('Name', { exact: true }).fill('Streaming');
	await add.getByLabel('Art', { exact: true }).selectOption({ label: '📺 Abo / Streaming' });
	await add.getByLabel('Beitrag (€)').fill('12,99');
	const [{ end }] = await sql<{ end: string }[]>`
		select to_char((now() at time zone 'Europe/Berlin') + interval '60 days', 'YYYY-MM-DD') as end`;
	await add.getByLabel('Laufzeit bis').fill(end);
	await add.getByLabel('Kündigungsfrist').selectOption({ label: '1 Monat' });
	await add.getByLabel('Ohne Kündigung verlängert er sich').selectOption({ label: 'um 12 Monate' });
	await papa.getByTestId('contract-add').click();
	await expect(papa.getByRole('status')).toHaveText('Vertrag eingetragen.');
	await expect(papa.getByTestId('contracts-total')).toContainText('22,99 €');
	await expect(papa.getByTestId('contract').filter({ hasText: 'Streaming' })).toContainText(
		'Kündigen bis'
	);
	await axe(papa);
	const [due] = await sql<{ title: string }[]>`
		select title from deadlines where family_id = ${familyId} and title like '%Streaming'`;
	expect(due.title).toBe('Kündigen bis heute oder weiterlaufen lassen: Streaming');
	await papa
		.getByTestId('contract')
		.filter({ hasText: 'Streaming' })
		.getByRole('button', { name: 'Gekündigt: Streaming' })
		.click();
	await expect(papa.getByRole('status')).toHaveText('Als gekündigt vermerkt.');
	await expect(papa.getByTestId('contracts-total')).toContainText('10,00 €');
	expect(
		await sql`select 1 from deadlines where family_id = ${familyId} and title like '%Streaming'`
	).toHaveLength(0);

	// Liste per Link: anlegen, von außen übernehmen und ergänzen, die Familie sieht es live
	await gotoReady(papa, '/app/listen-link');
	const neu = papa.getByTestId('shared-new');
	await neu.getByLabel('Titel').fill('Sommerfest Klasse 2b');
	await neu.getByLabel('Was gebraucht wird (eine Zeile je Punkt)').fill('Kuchen\nSalat\nFahrt hin');
	await papa.getByTestId('shared-create').click();
	await expect(papa.getByRole('status')).toContainText('Liste angelegt');
	await expect(papa.getByTestId('shared-item')).toHaveCount(3);
	await axe(papa);
	const url = await papa.getByTestId('shared-list-link').inputValue();
	const otherCtx = await browser.newContext();
	const other = await otherCtx.newPage();
	await gotoReady(other, new URL(url).pathname);
	await expect(other.getByRole('heading', { name: 'Sommerfest Klasse 2b' })).toBeVisible();
	await other.getByLabel('Dein Name').fill('Familie Becker');
	await other.getByRole('button', { name: 'Übernehme ich: Salat' }).click();
	await expect(other.getByRole('status')).toHaveText('Eingetragen – danke!');
	await other.getByLabel('Ich bringe noch etwas anderes mit').fill('Servietten');
	await other.getByRole('button', { name: 'Eintragen' }).click();
	await expect(other.getByRole('status')).toHaveText('Ergänzt – danke!');
	await expect(other.getByTestId('shared-item').filter({ hasText: 'Salat' })).toContainText(
		'Familie Becker'
	);
	await axe(other);
	await papa.reload();
	await expect(papa.getByTestId('shared-item').filter({ hasText: 'Servietten' })).toContainText(
		'Familie Becker'
	);
	// Abgelaufen: Link tot, Liste weg
	await sql`update shared_lists set expires_on = '2000-01-01' where family_id = ${familyId}`;
	const gone = await other.goto(new URL(url).pathname);
	expect(gone?.status()).toBe(404);
	expect(await sql`select 1 from shared_lists where family_id = ${familyId}`).toHaveLength(0);
	await otherCtx.close();
});
