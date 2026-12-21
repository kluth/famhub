import { expect, test, type Page } from '@playwright/test';
import {
	TABLET,
	addChild,
	createFamily,
	enterPin,
	newPage,
	pairTablet,
	setOwnPin
} from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.essen@example.test',
	password: 'lecker-essen-123',
	family: 'Familie Löffel'
};

function berlinDate(offsetDays = 0) {
	const d = new Date(Date.now() + offsetDays * 86_400_000);
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
}
const TOMORROW = berlinDate(1);

function berlinHour() {
	return new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		hourCycle: 'h23'
	}).format(new Date());
}

let parent: Page;
let tablet: Page;

async function planInApp(
	page: Page,
	slot: 'Mittag' | 'Abend',
	pick: { dish?: string; title?: string }
) {
	await page.getByRole('button', { name: new RegExp(`^${slot} am Heute.*eintragen$`) }).click();
	const dialog = page.getByRole('dialog', { name: 'Essen eintragen' });
	if (pick.dish) await dialog.getByRole('button', { name: pick.dish }).click();
	if (pick.title) await dialog.getByLabel('Gericht', { exact: true }).fill(pick.title);
	await dialog.getByRole('button', { name: 'Eintragen' }).click();
	await expect(dialog).toBeHidden();
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
	tablet = await newPage(browser, TABLET);
	await addChild(parent, 'Lina');
	await setOwnPin(parent, 'Papa', '1357');
});

test('Lieblingsgericht mit Zutaten anlegen', async () => {
	await parent.goto('/app/meals');
	await parent.getByLabel('Name').fill('Spaghetti Bolognese');
	await parent
		.getByLabel('Zutaten (eine pro Zeile, optional)')
		.fill('500 g Hackfleisch\n- Spaghetti\nTomaten\nspaghetti');
	await parent.getByRole('button', { name: 'Gericht speichern' }).click();
	await expect(parent.getByText('Spaghetti Bolognese gespeichert.')).toBeVisible();
	const dish = parent.getByTestId('dish');
	await expect(dish).toHaveCount(1);
	await expect(dish).toContainText('🍝');
	await expect(dish).toContainText('3 Zutaten');
});

test('Heute planen: Lieblingsgericht antippen oder frei eintippen', async () => {
	await planInApp(parent, 'Abend', { dish: 'Spaghetti Bolognese' });
	await expect(parent.getByText('🍝 Spaghetti Bolognese eingetragen.')).toBeVisible();

	await planInApp(parent, 'Mittag', { title: 'Pfannkuchen' });
	await expect(parent.getByText('🥞 Pfannkuchen eingetragen.')).toBeVisible();

	const today = parent.getByTestId('meal-day').filter({ hasText: 'Heute' });
	await expect(today.getByTestId('meal-title')).toHaveText(['Pfannkuchen', 'Spaghetti Bolognese']);

	await parent.goto('/app');
	await expect(parent.getByTestId('app-meals')).toContainText('Mittag: 🥞 Pfannkuchen');
	await expect(parent.getByTestId('app-meals')).toContainText('Abend: 🍝 Spaghetti Bolognese');
});

test('Zutaten landen auf der Einkaufsliste – ohne Doppelte', async () => {
	await parent.goto('/app/meals');
	await parent.getByRole('button', { name: 'Zutaten auf die Liste' }).click();
	await expect(parent.getByText('3 Zutaten auf die Einkaufsliste gesetzt.')).toBeVisible();

	await parent.getByRole('button', { name: 'Zutaten auf die Liste' }).click();
	await expect(
		parent.getByText('0 Zutaten auf die Einkaufsliste gesetzt (3 standen schon drauf).')
	).toBeVisible();

	await parent.goto('/app/shopping');
	await expect(parent.getByText('Hackfleisch')).toBeVisible();
	await expect(parent.getByText('500 g')).toBeVisible();
	await expect(parent.getByText('Spaghetti', { exact: true })).toBeVisible();
	await expect(parent.getByText('Tomaten')).toBeVisible();
});

test('Tablet zeigt, was es heute gibt, und den Wochenplan', async () => {
	await pairTablet(parent, tablet);
	// Bis 14 Uhr zeigt die Startseite das Mittagessen, danach das Abendessen
	// parseInt: „08 Uhr“ ergibt mit Number() NaN
	const lunchTime = parseInt(berlinHour(), 10) < 14;
	await expect(tablet.getByTestId('today-meal')).toContainText(
		lunchTime ? 'Heute Mittag: Pfannkuchen' : 'Heute Abend: Spaghetti Bolognese'
	);
	await tablet.screenshot({ path: 'test-results/kiosk-start-essen.png' });
	await tablet.getByRole('link', { name: 'Essen' }).click();
	await expect(tablet).toHaveURL(/\/kiosk\/meals$/);
	await expect(tablet.getByTestId('kiosk-meal')).toHaveCount(14);
	await expect(
		tablet.getByRole('button', { name: /^Abend Heute.*Spaghetti Bolognese$/ })
	).toBeVisible();
});

test('Kinder können nicht planen, Eltern am Tablet schon – live in der App', async () => {
	const tomorrowLunch = tablet.getByRole('button', { name: /^Mittag Morgen/ });
	await tomorrowLunch.click();
	await expect(tablet.getByText('Wer plant das Essen? Tippe unten auf dein Bild 👇')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByText('Das Essen planen Mama oder Papa 😊')).toBeVisible();
	await expect(tablet.getByRole('dialog', { name: 'Essen planen' })).toBeHidden();

	await parent.goto(`/app/meals/${TOMORROW}`);
	await tablet.getByTestId('member-Papa').click();
	await enterPin(tablet, '1357');

	await tomorrowLunch.click();
	const dialog = tablet.getByRole('dialog', { name: 'Essen planen' });
	await dialog.getByRole('button', { name: 'Spaghetti Bolognese' }).click();
	await expect(dialog).toBeHidden();
	await expect(tomorrowLunch).toHaveAccessibleName(/Spaghetti Bolognese$/);

	const tomorrowDinner = tablet.getByRole('button', { name: /^Abend Morgen/ });
	await tomorrowDinner.click();
	await dialog.getByLabel('Gericht', { exact: true }).fill('Fischstäbchen');
	await dialog.getByLabel('Gericht', { exact: true }).press('Enter');
	await expect(dialog).toBeHidden();
	await expect(tomorrowDinner).toContainText('🐟');
	await expect(tomorrowDinner).toContainText('Fischstäbchen');

	const day = parent.getByTestId('meal-day').filter({ hasText: 'Morgen' });
	await expect(day.getByTestId('meal-title')).toHaveText(['Spaghetti Bolognese', 'Fischstäbchen']);
	await tablet.screenshot({ path: 'test-results/kiosk-essensplan.png' });

	await tomorrowDinner.click();
	await dialog.getByRole('button', { name: /Fischstäbchen entfernen/ }).click();
	await expect(dialog).toBeHidden();
	await expect(tomorrowDinner).toHaveAccessibleName(/nichts geplant$/);
	await expect(day.getByTestId('meal-title')).toHaveText(['Spaghetti Bolognese']);
});
