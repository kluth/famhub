import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { MOCK_URL, addChild, createFamily, gotoOpen } from './helpers';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';

/**
 * Essensvorschläge für die Woche: aus dem Rezeptbuch, mit Angeboten (marktguru-Ersatz:
 * Milch bei Lidl 0,99 € statt 1,19 €), bald ablaufenden Vorräten und – mit KI – Wünschen.
 */
test.describe.configure({ mode: 'serial' });

const PARENT = {
	name: 'Mama',
	email: 'mama.wochenplan@example.test',
	password: 'was-essen-wir-1',
	family: 'Familie Wochenplan'
};

const DISHES: [string, string][] = [
	['Milchreis', '1 l Milch\nMilchreis\nZucker'],
	['Spaghetti Bolognese', '500 g Hackfleisch\nSpaghetti'],
	['Kartoffelsuppe', '1 kg Kartoffeln\n200 ml Sahne\nLauch'],
	['Pfannkuchen', 'Mehl\nEier\n500 ml Milch']
];

let parent: Page;

const berlin = (offsetDays: number) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offsetDays * 86_400_000)
	);

/** Montag der nächsten Woche (Ortszeit) */
function nextMonday() {
	const today = berlin(0);
	const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // Mo = 0
	return berlin(7 - weekday);
}

const section = () => parent.getByTestId('suggest');
const rows = () => parent.getByTestId('suggest-row');

test.beforeAll(async ({ browser }) => {
	await (await browser.newContext()).request.delete(`${MOCK_URL}/mock/anthropic`);
	parent = await createFamily(browser, PARENT);
	await addChild(parent, 'Lotta');
});

test('Ohne Rezeptbuch: freundlicher Hinweis', async () => {
	await parent.goto('/app/meals');
	await section().getByTestId('suggest-run').click();
	await expect(
		parent.getByText('Im Rezeptbuch steht noch nichts.', { exact: false })
	).toBeVisible();
	// Ohne KI: Hinweis, dass Wünsche nur mit KI zählen
	await expect(section()).toContainText('Wünsche berücksichtigt nur die KI');
	await expect(section().getByTestId('suggest-ai')).toHaveCount(0);
});

test('Vorschlag nach Regeln: Vorrat, Angebote, tauschen, übernehmen', async () => {
	for (const [name, ingredients] of DISHES) {
		await parent.getByLabel('Name').fill(name);
		await parent.getByLabel('Zutaten (eine pro Zeile, optional)').fill(ingredients);
		await parent.getByRole('button', { name: 'Gericht speichern' }).click();
		await expect(parent.getByText(`${name} gespeichert.`)).toBeVisible();
	}
	// Postleitzahl für Angebote
	await parent.goto('/app/shopping/angebote');
	await parent.getByTestId('offers-zip').fill('50667');
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByRole('button', { name: 'PLZ 50667' })).toBeVisible();
	// Sahne läuft übermorgen ab
	const res = await parent.request.post('/app/shopping/vorrat?/add', {
		form: { name: 'Sahne', expiresOn: berlin(2), quantity: '', barcode: '' },
		headers: { origin: new URL(parent.url()).origin }
	});
	expect(res.ok()).toBe(true);

	await parent.goto('/app/meals');
	// Mittag und Abend: auch an einem Sonntag gibt es zwei freie Plätze
	await section().getByLabel('Für').selectOption('both');
	await section().getByTestId('suggest-run').click();
	await expect(rows().first()).toBeVisible({ timeout: 20_000 });
	await expect(section()).toContainText('Nach euren Rezepten geplant');
	const count = await rows().count();
	expect(count).toBeGreaterThanOrEqual(2);
	expect(count).toBeLessThanOrEqual(4);

	// Jedes Gericht höchstens einmal
	const names = await parent.getByTestId('suggest-dish').allTextContents();
	expect(new Set(names.map((n) => n.trim())).size).toBe(names.length);
	// Gründe: Sahne aufbrauchen, Milch im Angebot (mit Ersparnis)
	const reasons = (await parent.getByTestId('suggest-reason').allTextContents()).join(' | ');
	expect(reasons).toMatch(/Verbraucht Sahne \(bis \d+\.\d+\.\)/);
	expect(reasons.replace(/\u00a0/g, ' ')).toContain('Im Angebot: Milch (Lidl 0,99 €)');
	await expect(parent.getByTestId('suggest-savings')).toContainText('Spart laut Prospekt ca.');

	await new AxeBuilder({ page: parent })
		.include('[data-testid="suggest"]')
		.withTags(['wcag2a', 'wcag2aa'])
		.analyze()
		.then((r) => expect(r.violations).toEqual([]));

	// Tauschen: ein anderes Gericht – stehen alle schon da, tauschen zwei Tage
	const first = rows().first();
	const before = (await first.getByTestId('suggest-dish').textContent())?.trim();
	await first.getByRole('button', { name: /Anderes Gericht/ }).click();
	await expect(first.getByTestId('suggest-dish')).not.toHaveText(before!);
	const after = (await first.getByTestId('suggest-dish').textContent())?.trim();
	const now = (await parent.getByTestId('suggest-dish').allTextContents()).map((n) => n.trim());
	expect(new Set(now).size).toBe(now.length);

	// Den letzten nicht übernehmen
	await rows().last().getByRole('checkbox').uncheck();
	await expect(parent.getByTestId('suggest-apply')).toHaveText(
		`${count - 1} in den Plan übernehmen`
	);
	await parent.getByTestId('suggest-apply').click();
	await expect(
		parent.getByText(
			`${count - 1} ${count - 1 === 1 ? 'Gericht' : 'Gerichte'} in den Plan übernommen.`
		)
	).toBeVisible();
	await expect(rows()).toHaveCount(0);
	const planned = (await parent.getByTestId('meal-title').allTextContents()).map((t) => t.trim());
	expect(planned).toContain(after);
	expect(planned).toHaveLength(count - 1);

	// Gleich noch einmal übernehmen (alter Stand): belegte Plätze bleiben, wie sie sind
	const day = berlin(0);
	const again = await parent.request.post('/app/meals?/applySuggest', {
		form: { pick: `${day}|dinner|Überschrieben?` },
		headers: { origin: new URL(parent.url()).origin }
	});
	expect(await again.text()).toMatch(
		/0 Gerichte in den Plan übernommen \(1 schon belegt\)|1 Gericht in den Plan übernommen/
	);
});

test('Mit KI: Wünsche zählen, neue Ideen sind möglich, Antwort wird geprüft', async () => {
	await gotoOpen(parent, '/app/settings');
	await parent.locator('#verstehen').getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await parent.locator('#verstehen').getByRole('button', { name: 'Speichern' }).click();
	await expect(
		parent.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	// IDs aus dem Rezeptbuch (Link steckt im eingeklappten Eintrag)
	await parent.goto('/app/meals');
	const link = parent
		.getByTestId('dish')
		.filter({ hasText: 'Spaghetti Bolognese' })
		.locator('a[href*="/rezeptbuch/"]');
	const boloId = (await link.getAttribute('href'))!.split('/').at(-1)!;
	const monday = nextMonday();
	const friday = new Date(`${monday}T12:00:00Z`);
	friday.setUTCDate(friday.getUTCDate() + 4);
	const fri = friday.toISOString().slice(0, 10);
	await parent.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			plan: [
				{
					date: monday,
					slot: 'dinner',
					dish_id: boloId,
					title: null,
					reason: 'Nudeln zum Wochenstart'
				},
				{
					date: fri,
					slot: 'dinner',
					dish_id: null,
					title: 'Fisch mit Kartoffeln',
					reason: 'Freitag gibt es Fisch'
				},
				// Nicht angefragt: wird verworfen
				{ date: '2020-01-01', slot: 'dinner', dish_id: boloId, title: null, reason: 'x' }
			]
		}
	});

	await parent.goto(`/app/meals/${monday}`);
	await expect(section().getByTestId('suggest-ai')).toBeChecked();
	await section().getByLabel('Wünsche (optional)').fill('Freitag Fisch');
	await section().getByTestId('suggest-run').click();
	await expect(section()).toContainText('Geplant mit KI', { timeout: 20_000 });
	// Montag bis Sonntag abends: KI für zwei Tage, die übrigen nach Regeln, bis die Gerichte
	// ausgehen (drei übrig) – nichts doppelt
	await expect(rows()).toHaveCount(5);
	await expect(rows().first()).toContainText('Spaghetti Bolognese');
	await expect(rows().first()).toContainText('Nudeln zum Wochenstart');
	const idea = rows().filter({ hasText: 'Fisch mit Kartoffeln' });
	await expect(idea).toContainText('(neue Idee)');
	await expect(idea).toContainText('Freitag gibt es Fisch');
	const names = (await parent.getByTestId('suggest-dish').allTextContents()).map((n) =>
		n.replace('(neue Idee)', '').trim()
	);
	expect(new Set(names).size).toBe(5);

	const asked = (
		(await (await parent.request.get(`${MOCK_URL}/mock/anthropic`)).json()) as {
			asked: { prompt: string; format: unknown }[];
		}
	).asked.at(-1)!;
	expect(asked.format).toBe('json_schema');
	expect(asked.prompt).toContain('<wuensche>\nFreitag Fisch\n</wuensche>');
	expect(asked.prompt).toContain(`dish_id=${boloId} | Spaghetti Bolognese`);
	expect(asked.prompt).toContain('Lotta (Kind)');

	await parent.getByTestId('suggest-apply').click();
	await expect(parent.getByText('5 Gerichte in den Plan übernommen.')).toBeVisible();
	await expect(
		parent.getByTestId('meal-title').filter({ hasText: 'Fisch mit Kartoffeln' })
	).toBeVisible();

	// Antwortet die KI nicht brauchbar: Vorschläge nach Regeln mit Hinweis
	await parent.goto(`/app/meals/${berlin(14)}`);
	await section().getByTestId('suggest-run').click();
	await expect(parent.getByTestId('suggest-note')).toContainText(
		'Die KI hat gerade nicht geantwortet',
		{
			timeout: 20_000
		}
	);
	await expect(section()).toContainText('Nach euren Rezepten geplant');
});
