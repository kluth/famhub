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

/** P13a Übungsmodus: Lernwörter, Diktat und Einmaleins am Tablet */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.lernen@example.test',
	password: 'lernen-ueben-90',
	family: 'Familie Fleißig'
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

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	await addChild(mama, 'Ben');
});

test.afterAll(async () => {
	await sql.end();
});

/** Die gerade gestellte Aufgabe (der Test „rechnet“ mit der gespeicherten Lösung) */
async function currentAnswer() {
	const [row] = await sql<{ round: { tasks: { a: string }[]; index: number } }[]>`
		select s.round from drill_sessions s join families f on f.id = s.family_id
		where f.name = ${MAMA.family}`;
	return row.round.tasks[row.round.index].a;
}

test('Listen in der App anlegen, am Tablet per Sprache und Antippen üben', async ({ browser }) => {
	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Lernen/ }).click();
	await expect(mama.getByRole('heading', { name: '📚 Lernen' })).toBeVisible();

	await mama.getByLabel('Name (optional)').fill('Lernwörter Woche 12');
	await mama.getByLabel('Wörter (eins pro Zeile oder mit Komma)').fill('Fahrrad, Straße, fröhlich');
	await mama.getByRole('button', { name: 'Liste speichern' }).click();
	await expect(mama.getByRole('status')).toContainText('Gespeichert');
	await expect(
		mama.getByTestId('drill-set').filter({ hasText: 'Lernwörter Woche 12' })
	).toContainText('Ben · ');

	await mama.getByLabel('🧮 Einmaleins').check();
	await mama.getByLabel('3er').check();
	await mama.getByRole('button', { name: 'Liste speichern' }).click();
	await expect(mama.getByTestId('drill-set')).toHaveCount(2);
	await axe(mama);

	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const say = async (text: string) => {
		const r = await tablet.request.post('/kiosk/voice', { data: { text } });
		return (await r.json()) as { say: string; show?: string; navigate?: string };
	};

	// Einmaleins: Aufgabe, richtige und falsche Antwort
	let r = await say('Frag mich das Einmaleins');
	expect(r.navigate).toBe('/kiosk/ueben');
	expect(r.say).toMatch(/^Einmaleins, 10 Aufgaben\. Was ist (\d+ mal 3|3 mal \d+)\?$/);
	r = await say(await currentAnswer());
	expect(r.say).toMatch(/^Richtig! /);
	const wrong = String(Number(await currentAnswer()) + 1);
	r = await say(wrong);
	expect(r.say).toMatch(/^Fast\. (\d+ × 3|3 × \d+) ist \d+\. /);

	await gotoReady(tablet, '/kiosk/ueben');
	await expect(tablet.getByTestId('drill-progress')).toContainText('3 / 11');
	await expect(tablet.getByTestId('drill-question')).toContainText('3');
	for (const d of (await currentAnswer()).split('')) {
		await tablet.getByRole('button', { name: d, exact: true }).click();
	}
	await tablet.getByRole('button', { name: 'OK' }).click();
	await expect(tablet.getByTestId('drill-progress')).toContainText('4 / 11');
	await axe(tablet);
	r = await say('Einmaleins beenden');
	expect(r.say).toBe('Gut gemacht! Üben beendet.');

	// Diktat: das Wort wird gesagt, aber nicht angezeigt
	r = await say('Diktat üben');
	expect(r.say).toMatch(/^Diktat mit 3 Wörtern\. Hol Stift und Papier\. Schreib: /);
	expect(r.show).toBe('✏️ Wort 1 von 3 – hör gut zu und schreib es auf.');
	r = await say('Weiter');
	expect(r.show).toBe('✏️ Wort 2 von 3 – hör gut zu und schreib es auf.');
	await say('Weiter');
	r = await say('Weiter');
	expect(r.say).toContain('Fertig – das waren 3 Wörter.');
	await gotoReady(tablet, '/kiosk/ueben');
	await expect(tablet.getByTestId('drill-words')).toContainText('Straße');
	await expect(tablet.getByText('📷 Blatt prüfen')).toBeVisible();

	// Lernwörter: anschauen, verdecken, selbst prüfen; „Falsch“ heißt hier „noch üben“
	r = await say('Lernwörter abfragen');
	expect(r.say).toMatch(/^3 Lernwörter\. .*Schau dir das Wort an: /);
	expect((await say('Verdecken')).say).toBe('Verdeckt. Schreib das Wort auf.');
	r = await say('Falsch');
	expect(r.say).toMatch(/^Kommt gleich nochmal\. Schau dir das Wort an: /);
	await gotoReady(tablet, '/kiosk/ueben');
	await tablet.getByRole('button', { name: 'Verdecken' }).click();
	await expect(tablet.getByTestId('drill-question')).toContainText('Verdeckt');
	await tablet.getByRole('button', { name: 'Aufdecken' }).click();
	await tablet.getByRole('button', { name: '✓ Richtig' }).click();
	await say('Richtig');
	r = await say('Stimmt');
	expect(r.say).toContain('Geschafft! 2 von 3 gleich richtig.');
	await expect(tablet.getByTestId('drill-summary')).toContainText('Geschafft!');
	await tablet.getByRole('button', { name: 'Beenden' }).click();
	await expect(tablet.getByTestId('drill-start')).toHaveCount(3);

	// Was schwer war, kommt beim nächsten Mal zuerst
	await gotoReady(mama, '/app/lernen');
	await expect(mama.getByTestId('drill-tricky')).toContainText('Kommt zuerst dran:');

	// Hausaufgabenhilfe braucht KI
	r = await say('Erklär mir, wie man schriftlich teilt');
	expect(r.say).toContain('nur mit KI');
	await tablet.close();
});

test('Mit KI: Lernwörter vom Foto, Diktat-Blatt prüfen, erklären statt vorsagen', async ({
	browser
}) => {
	const mock = (await browser.newContext()).request;
	await mock.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	// Wörterliste abfotografieren → im Formular prüfen → speichern
	await mock.post(`${MOCK_URL}/mock/anthropic`, {
		data: { words: ['Hase', 'Igel', 'Hase', 'Fuchs'] }
	});
	await gotoReady(mama, '/app/lernen');
	await mama.getByTestId('wordlist-photo').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await expect(mama.getByRole('status')).toContainText('3 Wörter vom Foto gelesen');
	await expect(mama.getByLabel('Wörter (eins pro Zeile oder mit Komma)')).toHaveValue(
		'Hase\nIgel\nFuchs'
	);
	await mama.getByLabel('Name (optional)').fill('Waldtiere');
	await mama.getByRole('button', { name: 'Liste speichern' }).click();
	await expect(mama.getByTestId('drill-set').filter({ hasText: 'Waldtiere' })).toContainText(
		'3 Wörter'
	);

	// Diktat am Tablet, dann Blatt in die Kamera
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet, 'Flur');
	await gotoReady(tablet, '/kiosk/ueben');
	await tablet
		.getByTestId('drill-start')
		.filter({ hasText: 'Waldtiere' })
		.filter({ hasText: 'Diktat' })
		.click();
	for (let i = 0; i < 3; i++) await tablet.getByRole('button', { name: 'Weiter' }).click();
	await expect(tablet.getByTestId('drill-words')).toContainText('Igel');
	await mock.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			items: [
				{ word: 'Hase', written: 'Hase', ok: true, hint: '' },
				{ word: 'Igel', written: 'igel', ok: false, hint: 'Nomen schreibt man groß' },
				{ word: 'Fuchs', written: 'Fuchs', ok: true, hint: '' },
				{ word: 'Elefant', written: 'Elefant', ok: true, hint: '' }
			]
		}
	});
	await tablet.getByTestId('sheet-photo').setInputFiles('tests/e2e/fixtures/foto-strand.jpg');
	const items = tablet.getByTestId('sheet-items');
	await expect(items.getByRole('listitem')).toHaveCount(3);
	await expect(items).toContainText('geschrieben: igel – Nomen schreibt man groß');
	await axe(tablet);

	// Hausaufgabenhilfe: die KI bekommt die Regel „erklären statt vorsagen“
	await mock.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			text: 'Schau mal: 6 durch 2 heißt, 6 Bonbons auf 2 Kinder verteilen. Wie viele hat jedes?'
		}
	});
	const r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Kannst du mir bei der Hausaufgabe helfen, was ist 8 durch 4' }
	});
	expect(((await r.json()) as { say: string }).say).toContain('Wie viele hat jedes?');
	const asked = (await (await mock.get(`${MOCK_URL}/mock/anthropic`)).json()) as {
		asked: { prompt: string }[];
	};
	expect(asked.asked.at(-1)?.prompt).toContain('8 durch 4');
	await tablet.close();
});
