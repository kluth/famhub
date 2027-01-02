import { expect, test, type Page } from '@playwright/test';
import { TABLET, addChild, createFamily, newPage, pairTablet, gotoOpen } from './helpers';

/**
 * Essensvorschläge am Tablet: „Was sollen wir diese Woche kochen?“ – vorlesen, und wenn ein
 * Elternteil fragt, auf „Ja“ eintragen und die Zutaten auf die Einkaufsliste setzen.
 */
test.describe.configure({ mode: 'serial' });

const PARENT = {
	name: 'Mama',
	email: 'mama.vorschlag.sprache@example.test',
	password: 'sag-mir-was-1',
	family: 'Familie Zuruf'
};

type Reply = { say: string; pending?: unknown };

let parent: Page;
let tablet: Page;

async function say(text: string, pending?: unknown): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(res.status()).toBe(200);
	return (await res.json()) as Reply;
}

const berlin = (offsetDays: number) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offsetDays * 86_400_000)
	);
/** Geplante Gerichte diese und nächste Woche (Vorschläge ab Samstag reichen über den Montag) */
async function plannedMeals(): Promise<number> {
	let count = 0;
	for (const week of [berlin(0), berlin(7)]) {
		await parent.goto(`/app/meals/${week}`);
		await expect(parent.getByRole('heading', { level: 1 })).toBeVisible();
		count += await parent.getByTestId('meal-title').count();
	}
	return count;
}
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const weekdayIn = (days: number) => WEEKDAYS[new Date(`${berlin(days)}T12:00:00Z`).getUTCDay()];

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PARENT);
	await addChild(parent, 'Juna');
	tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	await gotoOpen(parent, '/app/settings');
	const box = parent.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test('Ohne Rezeptbuch: Hinweis, was zu tun ist', async () => {
	expect((await say('Was sollen wir diese Woche kochen?')).say).toBe(
		'In eurem Rezeptbuch steht noch nichts. Legt in der App ein paar Lieblingsgerichte an, dann mache ich Vorschläge.'
	);
});

test('Vorlesen – eintragen dürfen nur Eltern', async () => {
	await parent.goto('/app/meals');
	for (const [name, ingredients] of [
		['Milchreis', '1 l Milch\nMilchreis'],
		['Linsensuppe', 'Linsen\nKarotten'],
		['Pfannkuchen', 'Mehl\nEier']
	]) {
		await parent.getByLabel('Name').fill(name);
		await parent.getByLabel('Zutaten (eine pro Zeile, optional)').fill(ingredients);
		await parent.getByRole('button', { name: 'Gericht speichern' }).click();
		await expect(parent.getByText(`${name} gespeichert.`)).toBeVisible();
	}

	// Niemand ausgewiesen: vorlesen, aber nichts eintragen
	const anyone = await say('Was sollen wir diese Woche kochen?');
	expect(anyone.say).toMatch(/^Mein Vorschlag: Heute (Milchreis|Linsensuppe|Pfannkuchen)\./);
	expect(anyone.say).toContain('Morgen ');
	expect(anyone.say).toMatch(/Eintragen können eure Eltern in der App unter Essensplan\.$/);
	expect(anyone.pending).toBeUndefined();

	// Ein Kind ohne PIN darf fragen, aber nicht eintragen
	const juna = await say('Ich bin Juna. Hast du Essensvorschläge?');
	expect(juna.say).toContain('Eintragen können eure Eltern');
	expect(juna.pending).toBeUndefined();

	// Mama spricht mit Namen (in der App erlaubt)
	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Mama \(du\)/ }).click();
	await parent.getByTestId('voice-by-name').check();
	await parent
		.getByTestId('voice-by-name')
		.locator('xpath=ancestor::form')
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(parent.getByText('Sprachsteuerung gespeichert.')).toBeVisible();

	const mama = await say('Ich bin Mama, was sollen wir diese Woche kochen?');
	expect(mama.say).toMatch(/Soll ich die in den Essensplan eintragen\?$/);
	expect(mama.pending).toEqual({ need: 'confirm', action: 'mealplan' });

	// Etwas anderes eingeschoben: Rückfrage verfällt
	const other = await say('Wie spät ist es?', mama.pending);
	expect(other.say).toMatch(/^Es ist /);
	expect((await say('Ja', mama.pending)).say).toBe(
		'Das ist mir zu lange her. Frag mich bitte noch einmal.'
	);

	const again = await say('Ich bin Mama, was sollen wir diese Woche kochen?');
	const yes = await say('Ja, gerne', again.pending);
	expect(yes.say).toMatch(
		/^Erledigt, 3 Gerichte stehen jetzt im Essensplan\. Soll ich die Zutaten auf die Liste .+ setzen\?$/
	);
	expect(yes.pending).toEqual({ need: 'confirm', action: 'mealshop' });
	expect((await say('Ja', yes.pending)).say).toBe('6 Zutaten stehen jetzt auf der Einkaufsliste.');

	await expect.poll(plannedMeals).toBe(3);
	await parent.goto('/app/shopping');
	await expect(parent.getByTestId('item').filter({ hasText: 'Linsen' })).toBeVisible();
});

test('Ein bestimmter Tag: schon geplant oder ein Vorschlag mit Nein', async () => {
	expect((await say('Was soll ich heute kochen?')).say).toMatch(
		/^Heute gibt es schon (Milchreis|Linsensuppe|Pfannkuchen)\.$/
	);
	// In drei Tagen ist noch frei
	const day = weekdayIn(3);
	const ask = await say(`Ich bin Mama. Hast du eine Idee für das Abendessen am ${day}?`);
	expect(ask.say).toMatch(
		new RegExp(
			`^Wie wäre es am ${day} mit (Milchreis|Linsensuppe|Pfannkuchen)\\?.* Soll ich das in den Essensplan eintragen\\?$`
		)
	);
	expect((await say('Nein danke', ask.pending)).say).toBe('Okay, dann trage ich nichts ein.');
	await expect.poll(plannedMeals).toBe(3);

	// Manipulierte Rückfrage vom Tablet: nichts passiert
	expect((await say('Ja', { need: 'confirm', action: 'mealplan' })).say).toBe(
		'Das ist mir zu lange her. Frag mich bitte noch einmal.'
	);
	expect((await say('Ja', { need: 'confirm', action: 'löschen' })).say).not.toContain('Erledigt');
});
