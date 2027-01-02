import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import {
	addChild,
	createFamily,
	gotoReady,
	MOCK_URL,
	newPage,
	pairTablet,
	TABLET,
	gotoOpen
} from './helpers';

/** P13 „Hör mir zu“: Buchseite fotografieren, vorlesen, Lob und Übungswörter – nichts gespeichert */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.vorlesen@example.test',
	password: 'vorlesen-hoer-92',
	family: 'Familie Leseratte'
};
const PAGE =
	'Der kleine Drache Fridolin wohnte in einer Höhle. Jeden Morgen flog er über den Wald.';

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

test('Buchseite vorlesen: Lob, markierte Wörter, Übungswörter', async ({ browser }) => {
	test.setTimeout(120_000);
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	await addChild(mama, 'Ben');
	const mock = (await browser.newContext()).request;
	await mock.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await tablet.addInitScript(() => {
		window.__famhubRecorder = {
			start: async () => {},
			stop: () => {
				const bytes = new Uint8Array(4096).fill(7);
				bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
				return Promise.resolve(new Blob([bytes], { type: 'audio/webm' }));
			}
		};
	});

	// Per Sprache auf die Lese-Seite
	const r = await tablet.request.post('/kiosk/voice', { data: { text: 'Hör mir zu' } });
	const said = (await r.json()) as { say: string; navigate?: string };
	expect(said.navigate).toBe('/kiosk/lesen');
	expect(said.say).toMatch(/^Super, ich höre dir gern zu!/);

	await gotoReady(tablet, '/kiosk/ueben');
	await tablet.getByTestId('to-reading').click();
	await expect(tablet.getByRole('heading', { name: '📖 Hör mir zu' })).toBeVisible();
	await axe(tablet);

	await mock.post(`${MOCK_URL}/mock/anthropic`, {
		// strukturierte Antwort: das JSON selbst als Text
		data: { text: JSON.stringify({ text: PAGE }) }
	});
	await tablet.getByTestId('book-photo').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await expect(tablet.getByTestId('book-text')).toHaveText(PAGE);

	// Ben liest vor, lässt „Fridolin“ aus und verliest sich bei „Höhle“ (Reste früherer Tests weg)
	await mock.delete(`${MOCK_URL}/mock/stt`);
	await mock.post(`${MOCK_URL}/mock/stt`, {
		data: { text: 'Der kleine Drache wohnte in einer Hülle. Jeden Morgen flog er über den Wald.' }
	});
	await tablet.getByRole('button', { name: 'Ich lese vor' }).click();
	await tablet.waitForTimeout(900);
	await tablet.getByRole('button', { name: /Aufnahme läuft – tippen: Fertig/ }).click();
	const result = tablet.getByTestId('reading-result');
	await expect(result).toContainText(
		'Toll gelesen! Diese Wörter üben wir noch: „Fridolin“ und „Höhle“.'
	);
	await expect(tablet.getByTestId('practice-words').getByRole('button')).toHaveText([
		'Fridolin',
		'Höhle'
	]);
	await expect(tablet.getByTestId('book-text').locator('[data-ok="false"]')).toHaveText([
		'Fridolin',
		'Höhle.'
	]);
	await expect(result).toContainText('Ich speichere nichts davon.');
	await axe(tablet);

	// Neue Seite: alles weg
	await tablet.getByRole('button', { name: '📷 Neue Seite' }).click();
	await expect(tablet.getByTestId('book-photo')).toBeAttached();
	await tablet.close();
});
