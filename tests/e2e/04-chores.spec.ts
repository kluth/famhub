import { expect, test, type Page } from '@playwright/test';
import {
	TABLET,
	addChild,
	createFamily,
	focusItem,
	gotoReady,
	newPage,
	pairTablet,
	openArea
} from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.aufgaben@example.test',
	password: 'aufgaben-geheim-123',
	family: 'Familie Fleißig'
};

let parent: Page;
let tablet: Page;

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
	tablet = await newPage(browser, TABLET);
	await addChild(parent, 'Lina');
	await addChild(parent, 'Tom');
});

async function createChore(
	page: Page,
	opts: { template: string; points: number; who: 'each' | 'anyone'; members?: string[] }
) {
	await gotoReady(page, '/app/chores');
	await page.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = page.locator('form[action="?/create"]');
	await form.getByRole('button', { name: opts.template }).click();
	await form.getByRole('button', { name: `⭐ ${opts.points}`, exact: true }).click();
	if (opts.who === 'anyone') {
		await form.getByText('Wer zuerst kommt').click();
		// Kinder sind vorausgewählt – für „alle“ abwählen
		for (const m of ['Lina', 'Tom']) await form.getByText(m, { exact: true }).click();
	}
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(page.getByRole('button', { name: 'Neue Aufgabe' })).toBeVisible();
}

test('Eltern legen Aufgaben aus Vorlagen an', async () => {
	await createChore(parent, { template: '🪥 Zähne putzen', points: 5, who: 'each' });
	await createChore(parent, { template: '🍽️ Tisch decken', points: 2, who: 'anyone' });

	const list = parent.getByRole('listitem').filter({ hasText: 'Zähne putzen' }).last();
	await expect(list).toContainText('Täglich · Jeder für sich · ⭐ 5');
	await expect(parent.getByTestId('today-Zähne putzen').getByRole('button')).toHaveCount(2);
	await expect(parent.getByTestId('today-Tisch decken').getByRole('button')).toHaveCount(3);
});

test('Wochentage und Pflichtfelder werden geprüft', async () => {
	await parent.getByRole('button', { name: 'Neue Aufgabe' }).click();
	await parent.getByLabel('Aufgabe', { exact: true }).fill('Gießen');
	await parent.getByText('An Wochentagen').click();
	for (const d of ['Mo', 'Di', 'Mi', 'Do', 'Fr']) {
		await parent.getByRole('group', { name: 'Wochentage' }).getByText(d, { exact: true }).click();
	}
	await parent.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(parent.getByText('Bitte mindestens einen Wochentag auswählen.')).toBeVisible();
	await parent.getByRole('button', { name: 'Abbrechen' }).click();
});

test('Kind hakt am Tablet ab und bekommt Punkte – live in der App', async () => {
	await pairTablet(parent, tablet);
	await expect(focusItem(tablet, 'chores')).toContainText('3 Aufgaben');
	await expect(focusItem(tablet, 'chores')).toContainText('Lina 1 · Tom 1 · Wer mag 1');
	await expect(tablet.getByTestId('badge-chores')).toHaveText('3');

	await openArea(tablet, /Aufgaben/);
	const lina = tablet.getByRole('region', { name: 'Aufgaben von Lina' });
	await lina.getByRole('button', { name: 'Zähne putzen' }).click();
	await expect(tablet.getByText('Lina, tippe unten auf dein Bild')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();

	await expect(tablet.getByText('+5 ⭐ Super, Lina!')).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();
	await expect(
		lina.getByRole('button', { name: /^Zähne putzen, \d+ Punkte, erledigt von Lina$/ })
	).toBeVisible();
	await expect(lina).toContainText('⭐ 5');
	await expect(tablet.getByTestId('footer-points-Lina')).toHaveText('★ 5');
	await expect(tablet.getByTestId('badge-chores')).toHaveText('2');

	await parent.goto('/app/chores');
	await expect(parent.getByTestId('points-Lina')).toHaveText('⭐ 5');
});

test('Fremde Aufgaben, „wer mag“ und Rückgängig', async () => {
	// Jedes Abhaken fragt neu, wer es war – auch wenn Lina noch angemeldet ist
	const tom = tablet.getByRole('region', { name: 'Aufgaben von Tom' });
	await tom.getByRole('button', { name: 'Zähne putzen' }).click();
	await expect(tablet.getByText('Tom, tippe unten auf dein Bild')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByText('Das ist die Aufgabe von Tom.')).toBeVisible();

	await tablet
		.getByRole('region', { name: 'Aufgaben für alle' })
		.getByRole('button', { name: 'Tisch decken' })
		.click();
	await expect(tablet.getByText('Wer hat es gemacht? Tippe unten auf dein Bild')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByText('+2 ⭐ Super, Lina!')).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();
	await expect(parent.getByTestId('points-Lina')).toHaveText('⭐ 7', { timeout: 10_000 });

	const lina = tablet.getByRole('region', { name: 'Aufgaben von Lina' });
	await lina.getByRole('button', { name: /^Zähne putzen, \d+ Punkte, erledigt von Lina$/ }).click();
	await expect(tablet.getByText('Wer macht das rückgängig?')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	const dialog = tablet.getByRole('dialog', { name: 'Rückgängig machen' });
	await dialog.getByRole('button', { name: 'Rückgängig' }).click();
	await expect(dialog).toBeHidden();
	await expect(lina.getByRole('button', { name: /^Zähne putzen, \d+ Punkte$/ })).toBeVisible();
	await expect(parent.getByTestId('points-Lina')).toHaveText('⭐ 2', { timeout: 10_000 });
});

test('Eltern haken in der App für ein Kind ab', async () => {
	await parent
		.getByTestId('today-Zähne putzen')
		.getByRole('button', { name: 'Erledigt von Tom' })
		.click();
	await expect(parent.getByTestId('points-Tom')).toHaveText('⭐ 5');
	await expect(
		tablet
			.getByRole('region', { name: 'Aufgaben von Tom' })
			.getByRole('button', { name: /^Zähne putzen, \d+ Punkte, erledigt von Tom$/ })
	).toBeVisible({ timeout: 10_000 });
	await tablet.screenshot({ path: 'test-results/kiosk-aufgaben.png' });
});

test('Belohnungen: zu wenig Punkte, Bonus, Einlösen, Erfüllen', async () => {
	await parent.goto('/app/chores/rewards');
	for (const [title, cost] of [
		['Eis essen', '10'],
		['Kino', '100']
	]) {
		await parent.getByLabel('Belohnung').last().fill(title);
		await parent.getByLabel('Kostet Punkte').last().fill(cost);
		await parent.getByRole('button', { name: 'Belohnung anlegen' }).click();
		await expect(parent.getByRole('group').filter({ hasText: title })).toBeVisible();
	}

	await openArea(tablet, /Belohnung/);
	await expect(tablet.getByTestId('my-points')).toHaveText('2');
	// Einlösen fragt jedes Mal, wer es ist
	const ask = tablet.getByText('Wer möchte etwas einlösen?');
	await tablet.getByRole('button', { name: /^Kino, 100/ }).click();
	await expect(ask).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	// Zu teuer: Kinder bekommen das Sparziel angeboten (P12)
	const offer = tablet.getByTestId('goal-offer');
	await expect(offer).toContainText('Kino');
	await offer.getByRole('button', { name: 'Nein, danke' }).click();
	await expect(offer).toHaveCount(0);
	await tablet.screenshot({ path: 'test-results/kiosk-belohnungen.png' });

	// Bonus aus der App
	await parent.getByLabel('Wer').selectOption({ label: 'Lina (⭐ 2)' });
	await parent.getByLabel('Punkte (+/−)').fill('10');
	await parent.getByLabel('Grund').fill('Oma geholfen');
	await parent.getByRole('button', { name: 'Buchen' }).click();
	await expect(parent.getByRole('listitem').filter({ hasText: '➕ Oma geholfen' })).toBeVisible();
	await expect(tablet.getByTestId('my-points')).toHaveText('12', { timeout: 10_000 });

	await tablet.getByRole('button', { name: 'Eis essen, 10 Punkte' }).click();
	await expect(ask).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	const dialog = tablet.getByRole('dialog', { name: 'Belohnung einlösen' });
	await expect(dialog).toContainText('Danach hast du noch 2 Punkte.');
	await dialog.getByRole('button', { name: 'Einlösen' }).click();
	await expect(tablet.getByText('Eingelöst! Mama oder Papa wissen Bescheid.')).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();
	await expect(tablet.getByTestId('my-points')).toHaveText('2');
	await expect(tablet.getByRole('region', { name: 'Eingelöst' })).toContainText('Eis essen');

	const wish = parent.getByTestId('wish').filter({ hasText: 'Eis essen' });
	await expect(wish).toContainText('Lina · 10 Punkte', { timeout: 10_000 });
	await wish.getByRole('button', { name: 'Erfüllt' }).click();
	await expect(parent.getByTestId('wish')).toHaveCount(0);
	await expect(tablet.getByRole('region', { name: 'Eingelöst' })).toContainText('Nichts offen.', {
		timeout: 10_000
	});
});

test('Ohne Anmeldung am Tablet keine Punkte', async () => {
	await tablet.getByRole('button', { name: /Abmelden/ }).click();
	await expect(tablet.getByText('Wer bist du?')).toBeVisible();
	const res = await tablet.request.post('/kiosk/rewards?/redeem', {
		form: { rewardId: '00000000-0000-0000-0000-000000000000' },
		headers: {
			origin: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
			'x-sveltekit-action': 'true'
		}
	});
	const body = (await res.json()) as { type: string; data: string };
	expect(body.type).toBe('failure');
	expect(body.data).toContain('Bitte zuerst unten auf dein Bild tippen');
});
