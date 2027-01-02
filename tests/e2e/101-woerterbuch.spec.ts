import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, createFamily, newPage, pairTablet, gotoOpen } from './helpers';

/** P14: Familien-Wörterbuch – Dialekt verstehen und aus Korrekturen lernen */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.woerter@example.test',
	password: 'woerterbuch-101-bruddle',
	family: 'Familie Schwätzle'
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

test('Wörterbuch: eintragen, verstehen, aus Korrekturen lernen', async ({ browser }) => {
	test.setTimeout(120_000);
	const papa = await createFamily(browser, PAPA);
	await sql`update families set voice_enabled = true where name = ${PAPA.family}`;
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	const say = async (text: string) => {
		const r = await tablet.request.post('/kiosk/voice', { data: { text } });
		expect(r.ok()).toBe(true);
		return (await r.json()) as { say: string; understood?: boolean };
	};

	// Papa trägt „Brötle“ ein
	await gotoOpen(papa, '/app/sprachbefehle');
	const card = papa.getByTestId('voice-words');
	await card.getByLabel('Gehört').fill('Brötle');
	await card.getByLabel('Gemeint').fill('Brötchen');
	await card.getByTestId('word-add').click();
	await expect(papa.getByRole('status')).toHaveText('Ins Wörterbuch eingetragen.');
	await expect(card.getByTestId('word')).toContainText('Brötle → Brötchen');
	await axe(papa);

	await say('Schreib Brötle auf die Einkaufsliste');
	await papa.goto('/app/shopping');
	await expect(papa.getByText('Brötchen', { exact: true })).toBeVisible();

	// Nicht verstanden, gleich danach anders gesagt: Vorschlag
	const miss = await say('Wie wird das Wedder heute');
	expect(miss.understood).toBe(false);
	const ok = await say('Wie wird das Wetter heute');
	expect(ok.understood).not.toBe(false);
	await gotoOpen(papa, '/app/sprachbefehle');
	const suggestion = card.getByTestId('word-suggestion');
	await expect(suggestion).toContainText('„wedder“ heißt wohl „wetter“');
	await suggestion.getByRole('button', { name: /^Merken/ }).click();
	await expect(papa.getByRole('status')).toHaveText('Gemerkt – das Tablet versteht es jetzt.');
	await expect(card.getByTestId('word')).toHaveCount(2);
	expect((await say('Wie wird das Wedder heute')).understood).not.toBe(false);
});
