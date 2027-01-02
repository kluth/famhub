import { expect, test, type Page } from '@playwright/test';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	enterPin,
	newPage,
	pairTablet,
	setOwnPin,
	showTile,
	gotoOpen
} from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.live@example.test',
	password: 'live-geheim-123',
	family: 'Familie Live'
};

let parent: Page;
let tablet: Page;

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
	tablet = await newPage(browser, TABLET);
});

test('Standort per Ortssuche festlegen, Wetter erscheint in der App', async () => {
	await parent.goto('/app');
	await expect(parent.getByText('Kein Standort für das Wetter gesetzt.')).toBeVisible();

	await gotoOpen(parent, '/app/settings');
	await parent.getByLabel('Ort suchen').fill('Nirgendwo');
	await parent.getByRole('button', { name: 'Suchen' }).click();
	await expect(parent.getByText('Kein Ort gefunden.')).toBeVisible();

	await parent.getByLabel('Ort suchen').fill('Muster');
	await parent.getByRole('button', { name: 'Suchen' }).click();
	await parent
		.getByRole('listitem')
		.filter({ hasText: 'Musterstadt, Hessen' })
		.getByRole('button', { name: 'Übernehmen' })
		.click();
	await expect(parent.getByText('Standort „Musterstadt, Hessen“ gespeichert.')).toBeVisible();
	// Steht in der Karte und zugeklappt in der Zeile darüber
	await expect(parent.getByText('Musterstadt, Hessen', { exact: true })).toHaveCount(2);

	await parent.goto('/app');
	const weather = parent.getByTestId('weather');
	await expect(weather).toContainText('3°');
	await expect(weather).toContainText('Leichter Regen');
	await expect(parent.getByText('Regenjacke oder Schirm mitnehmen ☔')).toBeVisible();
});

test('Tablet zeigt Wetter, Wetter-API wird dank Cache nur einmal gefragt', async () => {
	await addChild(parent, 'Mia');
	await setOwnPin(parent, 'Papa', '2468');
	await pairTablet(parent, tablet);

	await expect(tablet.getByText('Noch keine Nachrichten – schreib die erste!')).toBeVisible();
	const weather = await showTile(tablet, tablet.getByTestId('weather'));
	await expect(weather).toContainText('3°');
	await expect(weather).toContainText(/Höchstens\s*4°.*tiefstens\s*0°/);

	await tablet.reload();
	await parent.reload();
	const stats = (await (await tablet.request.get(`${MOCK_URL}/stats`)).json()) as {
		forecast: number;
	};
	expect(stats.forecast).toBe(1);
});

test('Nachricht vom Handy erscheint ohne Neuladen auf dem Tablet', async () => {
	await expect(tablet.getByTestId('kiosk-offline')).toBeHidden();

	await parent.goto('/app/board');
	await parent.getByLabel('Nachricht').fill('Abendessen um 18 Uhr 🍝');
	await parent.getByRole('button', { name: 'An die Pinnwand' }).click();
	await expect(parent.getByTestId('note')).toHaveCount(1);
	await expect(parent.getByLabel('Nachricht')).toHaveValue('');

	await expect(tablet.getByTestId('note').filter({ hasText: 'Abendessen um 18 Uhr' })).toBeVisible({
		timeout: 5000
	});
});

test('Neue Daten lassen die Kachel-Seite stehen', async () => {
	const tiles = tablet.getByTestId('tiles');
	await expect(tiles).toHaveAttribute('data-page', '1');
	await tablet.getByTestId('tile-pager').click();
	await expect(tiles).toHaveAttribute('data-page', '2');
	await expect(tablet.getByTestId('tile-shopping')).toContainText('Die Liste ist leer.');
	// Vom Handy etwas auf die Einkaufsliste: das Tablet aktualisiert live und bleibt auf Seite 2
	await parent.goto('/app/shopping');
	await parent.getByLabel('Artikel hinzufügen').fill('Zahnpasta');
	await parent.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(tablet.getByTestId('tile-shopping')).toContainText('Zahnpasta', { timeout: 5000 });
	await expect(tiles).toHaveAttribute('data-page', '2');
	await tablet.goto('/kiosk');
	await parent.goto('/app/board');
});

test('Kind schreibt am Tablet eine Notiz (Anmeldung wird abgefragt)', async () => {
	await tablet.getByRole('button', { name: 'Neue Notiz' }).click();
	await expect(tablet.getByText('Wer schreibt? Tippe unten auf dein Bild')).toBeVisible();

	await tablet.getByTestId('member-Mia').click();
	const composer = tablet.getByRole('dialog', { name: 'Neue Notiz' });
	await expect(composer).toBeVisible();
	await composer.getByLabel('Nachricht').fill('Ich hab euch lieb');
	await composer.getByRole('button', { name: '❤️' }).click();
	await composer.getByText('Nur heute').click();
	await composer.getByRole('button', { name: 'Anheften' }).click();
	await expect(composer).toBeHidden();

	const note = tablet.getByTestId('note').filter({ hasText: 'Ich hab euch lieb ❤️' });
	await expect(note).toBeVisible();
	await expect(note).toContainText('Mia');
	await expect(note.getByTitle('Läuft automatisch ab')).toBeVisible();

	// … und live beim Elternteil
	await expect(parent.getByTestId('note').filter({ hasText: 'Ich hab euch lieb' })).toBeVisible();
});

test('Kind darf fremde Notizen nicht löschen, eigene schon', async () => {
	await tablet.getByTestId('note').filter({ hasText: 'Abendessen' }).click();
	let dialog = tablet.getByRole('dialog', { name: 'Notiz' });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: /Löschen/ })).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Schließen' }).click();

	await tablet.getByTestId('note').filter({ hasText: 'Ich hab euch lieb' }).click();
	dialog = tablet.getByRole('dialog', { name: 'Notiz' });
	await dialog.getByRole('button', { name: /Löschen/ }).click();
	await expect(dialog).toBeHidden();
	await expect(tablet.getByTestId('note')).toHaveCount(1);
	await expect(parent.getByTestId('note')).toHaveCount(1);
});

test('Server lehnt Löschen fremder Notizen auch bei direktem Aufruf ab', async () => {
	// Mia ist noch angemeldet; direkte Action ohne UI
	const postId = await parent.getByTestId('note').first().getAttribute('data-post-id');
	expect(postId).toMatch(/^[0-9a-f-]{36}$/);
	const res = await tablet.request.post('/kiosk?/deletePost', {
		form: { id: postId! },
		headers: {
			origin: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
			'x-sveltekit-action': 'true'
		}
	});
	const body = (await res.json()) as { type: string; data: string };
	expect(body.type).toBe('failure');
	expect(body.data).toContain('nur eigene Nachrichten');
	await expect(parent.getByTestId('note')).toHaveCount(1);
});

test('Anheften und Umbenennen kommen live auf dem Tablet an', async () => {
	await parent.goto('/app/board');
	await parent.getByRole('button', { name: 'Anheften' }).click();
	await expect(tablet.getByTestId('note').getByTitle('Angeheftet')).toBeVisible();

	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Mia/ }).click();
	await parent.getByLabel('Name', { exact: true }).fill('Mia-Sophie');
	await parent.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(parent.getByText('Profil gespeichert.')).toBeVisible();
	await expect(tablet.getByTestId('member-Mia-Sophie')).toBeVisible();
});

test('Elternteil löscht am Tablet jede Notiz', async () => {
	await tablet.getByTestId('member-Papa').click();
	await enterPin(tablet, '2468');
	await tablet.getByTestId('note').first().click();
	await tablet
		.getByRole('dialog', { name: 'Notiz' })
		.getByRole('button', { name: /Löschen/ })
		.click();
	await expect(tablet.getByText('Noch keine Nachrichten – schreib die erste!')).toBeVisible();
	await expect(parent.getByTestId('note')).toHaveCount(0);
});

test('Live-Stream verlangt Anmeldung', async ({ request }) => {
	const res = await request.get('/events');
	expect(res.status()).toBe(401);
});

test('Entkoppeln schickt das Tablet live zurück zur Kopplung', async () => {
	await parent.goto('/app/devices');
	parent.once('dialog', (d) => void d.accept());
	await parent.getByRole('button', { name: 'Entkoppeln' }).click();
	await expect(tablet).toHaveURL(/\/kiosk\/pair$/, { timeout: 10_000 });
});
